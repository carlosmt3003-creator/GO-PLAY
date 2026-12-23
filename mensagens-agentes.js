(() => {
    "use strict";

    const STORAGE_KEY = "goplay_agent_saved_messages_v1";
    const AGENTS = [
        { name: "Nova", id: "nova" },
        { name: "Orion", id: "orion" },
        { name: "Apollo", id: "apollo" },
        { name: "Ultran", id: "ultran" }
    ];
    const agentNames = new Set(AGENTS.map(agent => agent.name));
    const labels = ["SEM GALE", "G1"];
    const robotIcon = '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 7V4M5 14H3v6h2M27 14h2v6h-2M11 26v3M21 26v3"/><circle cx="16" cy="3" r="1.5" fill="currentColor"/><rect x="5.5" y="8" width="21" height="18" rx="7" fill="currentColor" fill-opacity=".2"/><rect x="8.5" y="12" width="15" height="7" rx="3.5" fill="#06101f" stroke="none"/><circle cx="12.5" cy="15.5" r="1.6" fill="currentColor" stroke="none"/><circle cx="19.5" cy="15.5" r="1.6" fill="currentColor" stroke="none"/><path d="M12.5 22q3.5 2 7 0"/></svg>';

    const form = document.getElementById("agentMessageForm");
    const agentSelect = document.getElementById("agentMessageAgent");
    const messageInput = document.getElementById("agentMessageText");
    const agentsList = document.getElementById("agentsList");
    const status = document.getElementById("agentMessagesStatus");

    if (!form || !agentSelect || !messageInput || !agentsList || !status) return;

    function loadMessages() {
        try {
            const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
            if (!Array.isArray(parsed)) return [];
            return parsed.filter(item => item && agentNames.has(item.agent) &&
                typeof item.text === "string" && labels.includes(item.label));
        } catch {
            return [];
        }
    }

    function saveMessages(messages) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
    }

    function createElement(tag, className, text) {
        const element = document.createElement(tag);
        if (className) element.className = className;
        if (text !== undefined) element.textContent = text;
        return element;
    }

    function createMessageCard(message) {
        const card = createElement("article", "agent-saved-message");
        const top = createElement("div", "agent-saved-message__top");
        const tagClass = message.label === "G1"
            ? "agent-saved-message__tag agent-saved-message__tag--g1"
            : "agent-saved-message__tag";
        const tag = createElement("span", tagClass, message.label);
        const text = createElement("p", "agent-saved-message__text", message.text);
        const remove = createElement("button", "agent-saved-message__remove", "Remover mensagem");

        remove.type = "button";
        remove.setAttribute("aria-label", `Remover mensagem de ${message.agent}`);
        remove.addEventListener("click", () => {
            const latest = loadMessages();
            const index = latest.findIndex(item => item.id === message.id);
            if (index < 0) return;
            latest.splice(index, 1);
            try {
                saveMessages(latest);
                status.textContent = `Mensagem de ${message.agent} removida.`;
                renderAgents();
            } catch {
                status.textContent = "Não foi possível atualizar as mensagens salvas neste aparelho.";
            }
        });

        top.append(tag);
        card.append(top, text, remove);
        return card;
    }

    function renderAgents() {
        const messages = loadMessages();
        agentsList.replaceChildren();

        AGENTS.forEach(agent => {
            const agentMessages = messages.filter(message => message.agent === agent.name);
            const card = createElement("article", "agents-card");
            card.dataset.agentCard = agent.id;

            const header = createElement("header", "agents-card__head");
            const avatar = createElement("span", "agents-card__avatar");
            avatar.setAttribute("aria-hidden", "true");
            avatar.innerHTML = robotIcon;
            const identity = createElement("div", "agents-card__identity");
            const title = createElement("h3", "", agent.name);
            const countText = agentMessages.length === 1 ? "1 mensagem salva" : `${agentMessages.length} mensagens salvas`;
            const count = createElement("p", "", countText);
            const choose = createElement("button", "agents-card__toggle", "Escrever");
            choose.type = "button";
            choose.setAttribute("aria-label", `Selecionar ${agent.name} para escrever uma mensagem`);
            choose.addEventListener("click", () => {
                agentSelect.value = agent.name;
                messageInput.focus();
                status.textContent = `${agent.name} selecionado para a nova mensagem.`;
            });

            identity.append(title, count);
            header.append(avatar, identity, choose);

            const result = createElement("div", "agents-card__result");
            result.setAttribute("aria-label", `Mensagens salvas de ${agent.name}`);
            if (!agentMessages.length) {
                result.append(createElement("p", "agent-messages-empty", "Nenhuma mensagem salva."));
            } else {
                agentMessages.forEach(message => result.append(createMessageCard(message)));
            }

            card.append(header, result);
            agentsList.append(card);
        });
    }

    form.addEventListener("submit", event => {
        event.preventDefault();
        const agent = agentSelect.value;
        const text = messageInput.value.trim();
        if (!agentNames.has(agent) || !text) {
            status.textContent = "Escolha um agente e escreva a mensagem.";
            return;
        }

        const label = labels[Math.floor(Math.random() * labels.length)];
        const messages = loadMessages();
        const id = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`;
        messages.unshift({ id, agent, text, label });

        try {
            saveMessages(messages);
            messageInput.value = "";
            status.textContent = `Mensagem de ${agent} salva com a etiqueta ${label}.`;
            renderAgents();
        } catch {
            status.textContent = "Não foi possível salvar. Confira o espaço disponível no navegador.";
        }
    });

    renderAgents();
})();
