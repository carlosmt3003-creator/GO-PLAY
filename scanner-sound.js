"use strict";

const SCANNER_SOUND_BASE = document.currentScript && document.currentScript.src
    ? document.currentScript.src.replace(/scanner-sound\.js(\?.*)?$/, "")
    : "";

const scannerSound = (() => {
    const MASTER_AUDIO_STORAGE_KEY = "goplay_master_audio_muted";
    let audio = null;
    let isPlaying = false;
    let isMuted = readMutedPreference();
    let userVolume = 0.7;
    let onEndCallback = null;
    let fadeOutTimer = null;

    function readMutedPreference() {
        try { return localStorage.getItem(MASTER_AUDIO_STORAGE_KEY) === "true"; }
        catch (_) { return false; }
    }

    function loadAudio() {
        if (!audio) {
            audio = new Audio(SCANNER_SOUND_BASE + "scanner-sound.mp3");
            audio.loop = false;
            audio.preload = "auto";
            audio.load();
            audio.addEventListener("ended", () => {
                isPlaying = false;
                if (onEndCallback) onEndCallback();
            });
        }
        return audio;
    }

    function clearFade() {
        if (fadeOutTimer !== null) {
            clearInterval(fadeOutTimer);
            fadeOutTimer = null;
        }
    }

    function start(callback) {
        if (isMuted) return false;
        const item = loadAudio();
        if (fadeOutTimer !== null) {
            clearFade();
            item.volume = userVolume;
        }
        if (isPlaying) return false;

        item.volume = userVolume;
        item.currentTime = 0;
        onEndCallback = callback;
        item.play().then(() => {
            if (isMuted) {
                item.pause();
                item.currentTime = 0;
                isPlaying = false;
                return;
            }
            isPlaying = true;
        }).catch(error => {
            console.warn("Áudio bloqueado ou não encontrado:", error);
            if (!isMuted && onEndCallback) onEndCallback();
        });
        return true;
    }

    function stop() {
        if (!audio) return;
        clearFade();

        if (!isPlaying) {
            audio.pause();
            audio.currentTime = 0;
            audio.volume = userVolume;
            return;
        }

        fadeOutTimer = setInterval(() => {
            if (!audio || audio.volume <= 0.05) {
                if (audio) {
                    audio.pause();
                    audio.currentTime = 0;
                    audio.volume = userVolume;
                }
                isPlaying = false;
                clearFade();
                return;
            }
            audio.volume = Math.max(0, audio.volume - 0.05);
        }, 50);
    }

    function setMuted(value) {
        isMuted = Boolean(value);
        if (isMuted) stop();
    }

    function setVolume(value) {
        userVolume = Math.max(0, Math.min(1, Number(value) || 0));
        if (audio) audio.volume = userVolume;
    }

    function getDuration() {
        return audio && !Number.isNaN(audio.duration) ? audio.duration : 7;
    }

    window.addEventListener("storage", event => {
        if (event.key === MASTER_AUDIO_STORAGE_KEY) setMuted(event.newValue === "true");
    });

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", loadAudio);
    } else {
        loadAudio();
    }

    return { start, stop, setMuted, isMuted: () => isMuted, setVolume, getDuration };
})();
