"use strict";

(() => {
    const $ = id => document.getElementById(id);
    const api = window.GOPlayLimits;
    const card = $("dailyLoginCard");
    const claimButton = $("dailyLoginClaim");
    const message = $("dailyLoginMessage");
    if (!api || !claimButton || !message) return;

    const roman = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
    const ranks = [
        "Recruta", "Bronze", "Prata", "Ouro", "Platina",
        "Diamante", "Mestre", "Grão-Mestre", "Lenda", "Supremo"
    ];
    const weekDays = ["SEG", "TER", "QUA", "QUI", "SEX", "SÁB", "DOM"];
    const storageKey = "goplay_limits_v1";

    function currentUser() {
        try {
            const session = JSON.parse(localStorage.getItem("goplay_session") || "{}");
            return String(session.username || "").trim().toLowerCase();
        } catch {
            return "";
        }
    }

    function dayKey(date) {
        const pad = value => String(value).padStart(2, "0");
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    }

    function rankName(level) {
        if (level >= 100) return "Elite";
        const tier = Math.min(9, Math.floor((level - 1) / 10));
        const division = (level - 1) % 10;
        return `${ranks[tier]} ${roman[division]}`;
    }

    function renderWeek(claimDates) {
        const container = $("dailyLoginWeek");
        if (!container) return;
        const claimed = new Set(claimDates || []);
        const now = new Date();
        const mondayOffset = (now.getDay() + 6) % 7;
        const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - mondayOffset);
        container.replaceChildren();

        for (let i = 0; i < 7; i++) {
            const date = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
            const key = dayKey(date);
            const isClaimed = claimed.has(key);
            const isToday = key === dayKey(now);
            const cell = document.createElement("div");
            cell.className = "daily-login-day" + (isClaimed ? " is-claimed" : "") + (isToday ? " is-today" : "");
            cell.setAttribute("aria-label", `${weekDays[i]} ${date.getDate()}${isClaimed ? ", login resgatado" : ""}${isToday ? ", hoje" : ""}`);

            const day = document.createElement("span");
            day.className = "daily-login-day-name";
            day.textContent = weekDays[i];
            const marker = document.createElement("strong");
            marker.className = "daily-login-day-marker";
            marker.textContent = isClaimed ? "✓" : String(date.getDate());
            cell.append(day, marker);
            container.appendChild(cell);
        }
    }

    function render(notice = "") {
        const username = currentUser();
        const status = api.obterLoginDiario(username);
        const total = Math.max(0, Number(status.totalLogins) || 0);
        const level = total === 0 ? 1 : Math.min(100, total);
        const progress = Math.min(100, total);
        const rank = rankName(level);

        const rankEl = $("dailyLoginRank");
        const levelEl = $("dailyLoginLevel");
        const totalEl = $("dailyLoginTotal");
        const streakEl = $("dailyLoginStreak");
        const progressText = $("dailyLoginProgressText");
        const nextRank = $("dailyLoginNextRank");
        const progressBar = $("dailyLoginProgressBar");
        const progressFill = $("dailyLoginProgressFill");

        if (rankEl) rankEl.textContent = rank;
        if (levelEl) levelEl.textContent = String(level);
        if (totalEl) totalEl.textContent = String(total);
        if (streakEl) streakEl.textContent = `${Number(status.currentStreak) || 0} ${Number(status.currentStreak) === 1 ? "dia" : "dias"}`;
        if (progressText) progressText.textContent = `${progress} de 100 resgates contabilizados para Elite`;
        if (nextRank) nextRank.textContent = level < 100 ? `Próxima patente: ${rankName(level + 1)}` : "Patente máxima alcançada";
        if (progressFill) progressFill.style.width = `${progress}%`;
        if (progressBar) progressBar.setAttribute("aria-valuenow", String(progress));
        renderWeek(status.claimDates);

        if (card) card.hidden = Boolean(username && status.claimedToday);
        claimButton.disabled = !username || status.claimedToday;
        claimButton.textContent = status.claimedToday ? "LOGIN PEGADO HOJE" : "PEGAR LOGIN · +10 ENTRADAS";
        message.dataset.state = notice ? "notice" : status.claimedToday ? "claimed" : "ready";
        message.textContent = notice || (!username
            ? "Entre na sua conta para registrar e salvar seu progresso neste aparelho."
            : status.claimedToday
                ? "Resgate concluído. Seu próximo login diário poderá ser pego amanhã."
                : "Seu login diário está disponível. As entradas não usadas ficam salvas no seu saldo.");
    }

    claimButton.addEventListener("click", () => {
        const username = currentUser();
        if (!username) {
            render("Entre na sua conta antes de pegar o login diário.");
            return;
        }
        claimButton.disabled = true;
        claimButton.textContent = "RESGATANDO...";
        const result = api.resgatarLoginDiario(username);
        render(result.message || "");
    });

    window.addEventListener("storage", event => {
        if (event.key === storageKey || event.key === "goplay_session") render();
    });

    render();
    window.setInterval(render, 30_000);
})();
