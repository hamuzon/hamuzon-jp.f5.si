(function (global) {
    "use strict";

    const STORAGE_KEY = "coc-dice-sound";
    let soundOn = true;
    let audioContext = null;
    let noiseBuffer = null;

    try {
        soundOn = global.localStorage.getItem(STORAGE_KEY) !== "off";
    } catch (error) {
        soundOn = true;
    }

    function supported() {
        return !!(global.AudioContext || global.webkitAudioContext);
    }

    function saveSetting() {
        try {
            global.localStorage.setItem(STORAGE_KEY, soundOn ? "on" : "off");
        } catch (error) {
        }
    }

    function setEnabled(value) {
        soundOn = !!value;
        saveSetting();
    }

    function isEnabled() {
        return soundOn;
    }

    function toggle() {
        setEnabled(!soundOn);
        return soundOn;
    }

    function ensureAudio() {
        const AudioCtor = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtor) return null;
        if (!audioContext) {
            try {
                audioContext = new AudioCtor();
            } catch (error) {
                return null;
            }
        }
        if (audioContext.state === "suspended") {
            audioContext.resume().catch(function () {});
        }
        return audioContext;
    }

    function getNoiseBuffer(ctx) {
        if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer;
        const length = Math.floor(ctx.sampleRate * 0.3);
        const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i += 1) {
            data[i] = Math.random() * 2 - 1;
        }
        noiseBuffer = buffer;
        return buffer;
    }

    function playTone(ctx, destination, frequency, when, length, type, volume) {
        const oscillator = ctx.createOscillator();
        const gain = ctx.createGain();
        oscillator.type = type;
        oscillator.frequency.setValueAtTime(frequency, when);
        gain.gain.setValueAtTime(0.0001, when);
        gain.gain.exponentialRampToValueAtTime(volume, when + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, when + length);
        oscillator.connect(gain);
        gain.connect(destination);
        oscillator.start(when);
        oscillator.stop(when + length + 0.05);
    }

    function playDice(duration) {
        if (!soundOn) return;
        const ctx = ensureAudio();
        if (!ctx) return;

        const start = ctx.currentTime + 0.01;
        const master = ctx.createGain();
        master.gain.value = 0.55;
        master.connect(ctx.destination);

        const noise = getNoiseBuffer(ctx);
        const hits = 16;

        for (let i = 0; i < hits; i += 1) {
            const progress = i / hits;
            const when = start + duration * Math.pow(progress, 1.5) + Math.random() * 0.012;
            const source = ctx.createBufferSource();
            source.buffer = noise;
            source.playbackRate.value = 0.85 + Math.random() * 0.6;

            const filter = ctx.createBiquadFilter();
            filter.type = "bandpass";
            filter.frequency.value = 900 + Math.random() * 3000;
            filter.Q.value = 1.4 + Math.random() * 2.4;

            const gain = ctx.createGain();
            const volume = (0.15 + Math.random() * 0.2) * (1 - progress * 0.6);
            gain.gain.setValueAtTime(0.0001, when);
            gain.gain.exponentialRampToValueAtTime(volume, when + 0.004);
            gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.05 + Math.random() * 0.05);

            source.connect(filter);
            filter.connect(gain);

            if (ctx.createStereoPanner) {
                const panner = ctx.createStereoPanner();
                panner.pan.value = Math.random() * 1.3 - 0.65;
                gain.connect(panner);
                panner.connect(master);
            } else {
                gain.connect(master);
            }

            source.start(when, Math.random() * 0.1);
            source.stop(when + 0.14);
        }
    }

    function playResult(rank) {
        if (!soundOn) return;
        const ctx = ensureAudio();
        if (!ctx) return;

        const now = ctx.currentTime + 0.02;
        const master = ctx.createGain();
        master.gain.value = 0.7;
        master.connect(ctx.destination);

        if (rank === "critical") {
            [1046.5, 1318.5, 1568].forEach(function (frequency, index) {
                playTone(ctx, master, frequency, now + index * 0.085, 0.55, "sine", 0.07);
            });
            return;
        }

        if (rank === "regular" || rank === "hard" || rank === "extreme") {
            playTone(ctx, master, 880, now, 0.3, "sine", 0.06);
            playTone(ctx, master, 1320, now + 0.075, 0.4, "sine", 0.045);
            return;
        }

        if (rank === "fumble") {
            playTone(ctx, master, 110, now, 0.55, "sine", 0.11);
            playTone(ctx, master, 116, now, 0.55, "triangle", 0.07);
            playTone(ctx, master, 73.4, now + 0.12, 0.6, "sine", 0.09);
            return;
        }

        playTone(ctx, master, 220, now, 0.28, "sine", 0.055);
        playTone(ctx, master, 164.8, now + 0.08, 0.34, "sine", 0.05);
    }

    function playConfirm() {
        const ctx = ensureAudio();
        if (!ctx) return;
        const master = ctx.createGain();
        master.gain.value = 0.7;
        master.connect(ctx.destination);
        const now = ctx.currentTime + 0.01;
        playTone(ctx, master, 660, now, 0.14, "sine", 0.05);
        playTone(ctx, master, 990, now + 0.1, 0.2, "sine", 0.04);
    }

    global.CoCSound = {
        supported: supported,
        isEnabled: isEnabled,
        setEnabled: setEnabled,
        toggle: toggle,
        playDice: playDice,
        playResult: playResult,
        playConfirm: playConfirm
    };
})(typeof globalThis !== "undefined" ? globalThis : this);
