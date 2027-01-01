(function (global) {
    "use strict";

    const MAX_DICE = 10000;
    const MAX_SIDES = 1000;
    const MIN_SIDES = 2;

    function clamp(value, min, max) {
        return Math.min(Math.max(value, min), max);
    }

    function secureRandomInt(maxExclusive) {
        if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
            throw new Error("乱数の範囲が不正です。");
        }

        if (global.crypto && typeof global.crypto.getRandomValues === "function") {
            const range = 0x100000000;
            const limit = range - (range % maxExclusive);
            const buffer = new Uint32Array(1);
            let n;
            do {
                global.crypto.getRandomValues(buffer);
                n = buffer[0];
            } while (n >= limit);
            return n % maxExclusive;
        }

        return Math.floor(Math.random() * maxExclusive);
    }

    function rollDie(sides) {
        return secureRandomInt(sides) + 1;
    }

    function rollD100(modifier) {
        const mod = clamp(Math.trunc(Number(modifier) || 0), -2, 2);
        const tensDice = [];
        for (let i = 0; i < Math.abs(mod) + 1; i += 1) {
            tensDice.push(secureRandomInt(10));
        }
        const units = secureRandomInt(10);

        let tens = tensDice[0];
        if (mod > 0) tens = Math.min.apply(null, tensDice);
        if (mod < 0) tens = Math.max.apply(null, tensDice);

        const value = tens === 0 && units === 0 ? 100 : tens * 10 + units;

        return { value: value, tens: tens, units: units, tensDice: tensDice, modifier: mod };
    }

    function judge7th(value, skill) {
        const s = clamp(Math.trunc(Number(skill) || 0), 1, 1000);
        const extreme = Math.floor(s / 5);
        const hard = Math.floor(s / 2);
        const fumbleFloor = s <= 50 ? 96 : 100;

        if (value === 1) {
            return { rank: "critical", label: "クリティカル", success: true };
        }
        if (value >= fumbleFloor) {
            return { rank: "fumble", label: "ファンブル", success: false };
        }
        if (value <= extreme) {
            return { rank: "extreme", label: "エクストリーム成功", success: true };
        }
        if (value <= hard) {
            return { rank: "hard", label: "ハード成功", success: true };
        }
        if (value <= s) {
            return { rank: "regular", label: "レギュラー成功", success: true };
        }
        return { rank: "failure", label: "失敗", success: false };
    }

    function judge6th(value, skill) {
        const s = clamp(Math.trunc(Number(skill) || 0), 1, 1000);

        if (value <= 5) {
            return { rank: "critical", label: "クリティカル", success: true };
        }
        if (value >= 96) {
            return { rank: "fumble", label: "ファンブル", success: false };
        }
        if (value <= s) {
            return { rank: "regular", label: "成功", success: true };
        }
        return { rank: "failure", label: "失敗", success: false };
    }

    function judge(value, skill, edition) {
        return edition === "6" ? judge6th(value, skill) : judge7th(value, skill);
    }

    function thresholds(skill, edition) {
        const s = clamp(Math.trunc(Number(skill) || 0), 1, 1000);
        if (edition === "6") {
            return { skill: s };
        }
        return {
            skill: s,
            hard: Math.floor(s / 2),
            extreme: Math.floor(s / 5)
        };
    }

    function normalizeExpression(input) {
        return String(input == null ? "" : input)
            .replace(/[０-９]/g, function (c) {
                return String.fromCharCode(c.charCodeAt(0) - 0xfee0);
            })
            .replace(/[＋]/g, "+")
            .replace(/[－ー−]/g, "-")
            .replace(/[ｄＤ]/g, "d")
            .replace(/\s+/g, "")
            .toLowerCase();
    }

    function parseExpression(input) {
        const source = normalizeExpression(input);
        if (!source) throw new Error("ダイス式を入力してください。");

        const termPattern = /([+-]?)(?:(\d*)d(\d+)|(\d+))/y;
        const terms = [];
        let diceCount = 0;
        let index = 0;

        while (index < source.length) {
            termPattern.lastIndex = index;
            const match = termPattern.exec(source);
            if (!match) {
                throw new Error("ダイス式を読み取れません。例: 1D6+1D4+2");
            }

            const sign = match[1] === "-" ? -1 : 1;

            if (match[3] !== undefined) {
                const count = match[2] === "" ? 1 : parseInt(match[2], 10);
                const sides = parseInt(match[3], 10);

                if (count < 1 || count > MAX_DICE) {
                    throw new Error("ダイスの個数は1〜" + MAX_DICE + "個にしてください。");
                }
                if (sides < MIN_SIDES || sides > MAX_SIDES) {
                    throw new Error("面数は" + MIN_SIDES + "〜" + MAX_SIDES + "にしてください。");
                }

                diceCount += count;
                if (diceCount > MAX_DICE) {
                    throw new Error("ダイスの合計は" + MAX_DICE + "個までです。");
                }

                terms.push({ type: "dice", sign: sign, count: count, sides: sides });
            } else {
                const value = parseInt(match[4], 10);
                if (value > 1000000) {
                    throw new Error("固定値が大きすぎます。");
                }
                terms.push({ type: "flat", sign: sign, value: value });
            }

            index = termPattern.lastIndex;
        }

        if (!terms.some(function (term) { return term.type === "dice"; })) {
            throw new Error("ダイス（例: 1D6）を含めてください。");
        }

        return terms;
    }

    function formatPart(part) {
        if (part.type === "flat") {
            return (part.sign < 0 ? "-" : "+") + part.value;
        }
        return (part.sign < 0 ? "-" : "") + part.count + "D" + part.sides +
            "[" + part.rolls.join(", ") + "]";
    }

    function rollExpression(input) {
        const terms = parseExpression(input);
        const parts = [];
        let total = 0;

        terms.forEach(function (term) {
            if (term.type === "flat") {
                const subtotal = term.sign * term.value;
                total += subtotal;
                parts.push({
                    type: "flat",
                    sign: term.sign,
                    value: term.value,
                    subtotal: subtotal,
                    text: formatPart(term)
                });
                return;
            }

            const rolls = [];
            for (let i = 0; i < term.count; i += 1) {
                rolls.push(rollDie(term.sides));
            }
            const sum = rolls.reduce(function (a, b) { return a + b; }, 0);
            const subtotal = term.sign * sum;
            total += subtotal;

            parts.push({
                type: "dice",
                sign: term.sign,
                count: term.count,
                sides: term.sides,
                rolls: rolls,
                subtotal: subtotal,
                text: formatPart({
                    type: "dice",
                    sign: term.sign,
                    count: term.count,
                    sides: term.sides,
                    rolls: rolls
                })
            });
        });

        return {
            total: total,
            parts: parts,
            expression: terms.map(function (term, i) {
                const sign = term.sign < 0 ? "-" : (i > 0 ? "+" : "");
                if (term.type === "flat") return sign + term.value;
                return sign + term.count + "D" + term.sides;
            }).join("")
        };
    }

    global.CoCDice = {
        clamp: clamp,
        rollD100: rollD100,
        judge: judge,
        thresholds: thresholds,
        rollExpression: rollExpression
    };
})(typeof globalThis !== "undefined" ? globalThis : this);
