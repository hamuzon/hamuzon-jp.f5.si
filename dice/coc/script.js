(function () {
    "use strict";

    const Dice = window.CoCDice;
    const Sound = window.CoCSound;
    const Log = window.CoCLog;

    const skillInput = document.getElementById("skill");
    const modifierFieldset = document.getElementById("modifierFieldset");
    const editionNote = document.getElementById("editionNote");
    const checkBtn = document.getElementById("checkBtn");
    const checkResult = document.getElementById("checkResult");
    const copyCheck = document.getElementById("copyCheck");
    const clearCheckBtn = document.getElementById("clearCheck");
    const exprInput = document.getElementById("expression");
    const rollExprBtn = document.getElementById("rollExprBtn");
    const exprResult = document.getElementById("exprResult");
    const copyExpr = document.getElementById("copyExpr");
    const clearExprBtn = document.getElementById("clearExpr");
    const quickDice = document.getElementById("quickDice");
    const soundToggle = document.getElementById("soundToggle");

    let lastCheckText = "";
    let lastExprText = "";
    let checkRolling = false;
    let exprRolling = false;
    let checkToken = 0;
    let exprToken = 0;

    function getEdition() {
        const checked = document.querySelector('input[name="edition"]:checked');
        return checked ? checked.value : "7";
    }

    function getModifier() {
        if (getEdition() === "6") return 0;
        const checked = document.querySelector('input[name="modifier"]:checked');
        return checked ? Number(checked.value) : 0;
    }

    function updateEdition() {
        const is6 = getEdition() === "6";
        modifierFieldset.disabled = is6;
        editionNote.textContent = is6
            ? "6版: 01〜05がクリティカル、96〜00がファンブルです。ボーナス／ペナルティ・ダイスは使いません。"
            : "7版: 01がクリティカル。技能値50以下なら96〜100、51以上なら00がファンブルです。";
    }

    function readSkill() {
        const raw = Number(skillInput.value);
        const skill = Number.isFinite(raw) && raw !== 0 ? Dice.clamp(Math.trunc(raw), 1, 1000) : 50;
        skillInput.value = skill;
        return skill;
    }

    function pop(element) {
        element.classList.remove("pop");
        void element.offsetWidth;
        element.classList.add("pop");
    }

    function copyText(text, button) {
        if (!text) return;

        function done(ok) {
            const original = button.textContent;
            button.textContent = ok ? "コピーしました" : "コピーできませんでした";
            setTimeout(function () { button.textContent = original; }, 1400);
        }

        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text)
                .then(function () { done(true); })
                .catch(function () { fallbackCopy(text, done); });
            return;
        }

        fallbackCopy(text, done);
    }

    function fallbackCopy(text, done) {
        const area = document.createElement("textarea");
        area.value = text;
        area.setAttribute("readonly", "");
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();

        let ok = false;
        try {
            ok = document.execCommand("copy");
        } catch (error) {
            ok = false;
        }
        document.body.removeChild(area);
        done(ok);
    }

    function renderCheck(roll, skill, edition, verdict) {
        const th = Dice.thresholds(skill, edition);
        const thresholdText = edition === "6"
            ? "技能 " + th.skill + " ／ クリティカル 01–05 ／ ファンブル 96–00"
            : "技能 " + th.skill + " ／ ハード " + th.hard + " ／ エクストリーム " + th.extreme;

        let html = '<div class="roll-line">' +
            '<span class="roll-value rank-' + verdict.rank + '">' + roll.value + '</span>' +
            '<span class="verdict rank-' + verdict.rank + '">' + verdict.label + '</span>' +
            '</div>' +
            '<p class="checks">' + thresholdText + '</p>';

        if (roll.modifier !== 0) {
            html += '<p class="checks">十の位 ' + roll.tensDice.join("・") +
                ' → 採用 ' + roll.tens + ' ／ 一の位 ' + roll.units + '</p>';
        }

        checkResult.innerHTML = html;
        pop(checkResult);

        let modText = "";
        if (roll.modifier > 0) modText = " ／ ボーナス×" + roll.modifier;
        if (roll.modifier < 0) modText = " ／ ペナルティ×" + Math.abs(roll.modifier);

        lastCheckText = "【" + edition + "版】1D100 → " + roll.value + " " + verdict.label +
            "（技能 " + skill + modText + "）";
        copyCheck.hidden = false;

        Log.add({
            main: roll.value + " " + verdict.label,
            sub: edition + "版 / 技能 " + skill + modText
        });
    }

    function renderExpression(result) {
        const multi = result.parts.length > 1;
        const rows = result.parts.map(function (part) {
            const label = part.type === "dice"
                ? part.count + "D" + part.sides
                : "固定値";
            const rolls = part.type === "dice"
                ? "[" + part.rolls.join(", ") + "]"
                : "";
            const value = multi
                ? (part.subtotal >= 0 ? "+" + part.subtotal : String(part.subtotal))
                : String(part.subtotal);

            return '<li>' +
                '<span class="part-label">' + label + '</span>' +
                '<span class="part-rolls">' + rolls + '</span>' +
                '<span class="part-value">' + value + '</span>' +
            '</li>';
        }).join("");

        exprResult.innerHTML = '<div class="roll-line">' +
            '<span class="roll-value">' + result.total + '</span>' +
            '<span class="verdict">合計</span>' +
            '</div>' +
            '<ul class="parts">' + rows + '</ul>';
        pop(exprResult);

        lastExprText = result.expression + " → " + result.total +
            "（" + result.parts.map(function (part) { return part.text; }).join(" ") + "）";
        copyExpr.hidden = false;

        Log.add({
            main: String(result.total),
            sub: result.expression + "（" + result.parts.map(function (part) { return part.text; }).join(" ") + "）"
        });
    }

    function showExpressionError(message) {
        exprResult.innerHTML = "";
        const line = document.createElement("p");
        line.className = "error";
        line.textContent = message;
        exprResult.appendChild(line);
        copyExpr.hidden = true;
        lastExprText = "";
    }

    function rollCheck() {
        if (checkRolling) return;
        const skill = readSkill();
        const edition = getEdition();
        const roll = Dice.rollD100(getModifier());
        const verdict = Dice.judge(roll.value, skill, edition);
        const token = ++checkToken;

        checkRolling = true;
        checkBtn.disabled = true;
        checkResult.innerHTML = '<p class="placeholder">ダイスを振っています…</p>';
        Sound.playDice(0.55);

        window.setTimeout(function () {
            if (token !== checkToken) return;
            renderCheck(roll, skill, edition, verdict);
            Sound.playResult(verdict.rank);
            checkRolling = false;
            checkBtn.disabled = false;
        }, Sound.supported() && Sound.isEnabled() ? 500 : 80);
    }

    function clearCheck() {
        checkToken += 1;
        checkRolling = false;
        checkBtn.disabled = false;
        skillInput.value = 50;
        document.querySelector('input[name="edition"][value="7"]').checked = true;
        document.querySelector('input[name="modifier"][value="0"]').checked = true;
        updateEdition();
        checkResult.classList.remove("pop");
        checkResult.innerHTML = '<p class="placeholder">技能値を入れて「判定する」を押してください。</p>';
        copyCheck.hidden = true;
        lastCheckText = "";
    }

    function rollExpr() {
        if (exprRolling) return;

        let result;
        try {
            result = Dice.rollExpression(exprInput.value);
        } catch (error) {
            showExpressionError(error.message);
            return;
        }

        const token = ++exprToken;

        exprRolling = true;
        rollExprBtn.disabled = true;
        exprResult.innerHTML = '<p class="placeholder">ダイスを振っています…</p>';
        Sound.playDice(0.5);

        window.setTimeout(function () {
            if (token !== exprToken) return;
            renderExpression(result);
            exprRolling = false;
            rollExprBtn.disabled = false;
        }, Sound.supported() && Sound.isEnabled() ? 460 : 80);
    }

    function clearExpr() {
        exprToken += 1;
        exprRolling = false;
        rollExprBtn.disabled = false;
        exprInput.value = "";
        exprResult.classList.remove("pop");
        exprResult.innerHTML = '<p class="placeholder">ダイス式を入れて「振る」を押してください。</p>';
        copyExpr.hidden = true;
        lastExprText = "";
        exprInput.focus();
    }

    function updateSoundButton() {
        const on = Sound.isEnabled();
        soundToggle.textContent = on ? "🔊 音 ON" : "🔇 音 OFF";
        soundToggle.setAttribute("aria-pressed", on ? "true" : "false");
        soundToggle.setAttribute("aria-label", on ? "サウンドをオフにする" : "サウンドをオンにする");
        soundToggle.classList.toggle("off", !on);
    }

    checkBtn.addEventListener("click", rollCheck);

    skillInput.addEventListener("keydown", function (event) {
        if (event.key === "Enter") {
            event.preventDefault();
            rollCheck();
        }
    });

    rollExprBtn.addEventListener("click", rollExpr);

    exprInput.addEventListener("keydown", function (event) {
        if (event.key === "Enter") {
            event.preventDefault();
            rollExpr();
        }
    });

    quickDice.addEventListener("click", function (event) {
        const button = event.target.closest("button[data-dice]");
        if (!button) return;
        exprInput.value = button.getAttribute("data-dice");
        exprInput.focus();
    });

    document.querySelectorAll('input[name="edition"]').forEach(function (input) {
        input.addEventListener("change", updateEdition);
    });

    clearCheckBtn.addEventListener("click", clearCheck);
    clearExprBtn.addEventListener("click", clearExpr);

    copyCheck.addEventListener("click", function () {
        copyText(lastCheckText, copyCheck);
    });

    copyExpr.addEventListener("click", function () {
        copyText(lastExprText, copyExpr);
    });

    document.getElementById("year").textContent = new Date().getFullYear();

    if (Sound.supported()) {
        updateSoundButton();
        soundToggle.addEventListener("click", function () {
            const on = Sound.toggle();
            updateSoundButton();
            if (on) Sound.playConfirm();
        });
    } else {
        soundToggle.hidden = true;
    }

    updateEdition();
})();
