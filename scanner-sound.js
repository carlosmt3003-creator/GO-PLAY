"use strict";

const scannerSound = (() => {
    let audio = null;
    let isPlaying = false;
    let userVolume = 0.7;
    let onEndCallback = null;

    const loadAudio = () => {
        if (!audio) {
            audio = new Audio("scanner-sound.mp3");
            audio.loop = false; // Toca apenas uma vez
            audio.preload = "auto";
            audio.load();
            
            // Quando o áudio terminar naturalmente, avisa o sistema
            audio.addEventListener("ended", () => {
                isPlaying = false;
                if (onEndCallback) onEndCallback();
            });
        }
        return audio;
    };

    const start = (callback) => {
        if (isPlaying) return;
        
        const a = loadAudio();
        a.volume = userVolume;
        a.currentTime = 0;
        onEndCallback = callback; // Guarda a função que avisa o final
        
        a.play().then(() => {
            isPlaying = true;
        }).catch(err => {
            console.warn("Áudio bloqueado ou não encontrado:", err);
            if (onEndCallback) onEndCallback();
        });
    };

    const stop = () => {
        if (!audio || !isPlaying) return;
        
        // Fade-out suave caso o usuário cancele
        const fadeOut = setInterval(() => {
            if (audio.volume > 0.05) {
                audio.volume -= 0.05;
            } else {
                audio.pause();
                audio.currentTime = 0;
                audio.volume = userVolume;
                isPlaying = false;
                clearInterval(fadeOut);
            }
        }, 50);
    };

    const setVolume = (v) => {
        userVolume = Math.max(0, Math.min(1, Number(v) || 0));
        if (audio) audio.volume = userVolume;
    };

    // NOVO: Função para o script.js pegar a duração do áudio
    const getDuration = () => {
        if (audio && !isNaN(audio.duration)) {
            return audio.duration;
        }
        return 7; // Padrão de 7s caso o áudio ainda não tenha carregado
    };

    // Pré-carrega o áudio assim que a página abre (evita atraso no primeiro clique)
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", loadAudio);
    } else {
        loadAudio();
    }

    return { start, stop, setVolume, getDuration };
})();