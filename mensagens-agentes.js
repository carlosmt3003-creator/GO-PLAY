(() => {
    "use strict";

    const STORAGE_KEY = "goplay_agent_saved_messages_v1";
    const agents = new Set(["Nova", "Orion", "Apollo", "Ultran"]);
    const labels = ["SEM GALE", "G1"];
    const form = document.getElementById("agentMessageForm");
    const agentSelect = document.getElementById("agentMessageAgent");
    const messageInput = document.getElementById("agentMessageText");
    const messageList = document.getElementById("agentMessagesList");
    const status = document.getElementById("agentMessagesStatus");

    if (!form || !agentSelect || !messageInput || !messageList || !status) return;

    function loadMessages() {
        try {
            const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
            if (!Array.isArray(parsed)) return [];
            return parsed.filter(item => item && agents.has(item.agent) &&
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

    function renderMessages() {
        const messages = loadMessages();
        messageList.replaceChildren();

        if (!messages.length) {
            messageList.append(createElement("p", "agent-messages-empty", "Nenhuma mensagem cadastrada ainda."));
            return;
        }

        messages.forEach((message, index) => {
            const card = createElement("article", "agent-saved-message");
            const top = createElement("div", "agent-saved-message__top");
            const name = createElement("strong", "agent-saved-message__name", message.agent);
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
                latest.splice(index, 1);
                try {
                    saveMessages(latest);
                    status.textContent = "Mensagem removida.";
                    renderMessages();
                } catch {
                    status.textContent = "Não foi possível atualizar as mensagens salvas neste aparelho.";
                }
            });

            top.append(name, tag);
            card.append(top, text, remove);
            messageList.append(card);
        });
    }

    form.addEventListener("submit", event => {
        event.preventDefault();
        const agent = agentSelect.value;
        const text = messageInput.value.trim();
        if (!agents.has(agent) || !text) {
            status.textContent = "Escolha um agente e escreva a mensagem.";
            return;
        }

        const label = labels[Math.floor(Math.random() * labels.length)];
        const messages = loadMessages();
        messages.unshift({ id: crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`, agent, text, label });

        try {
            saveMessages(messages);
            messageInput.value = "";
            status.textContent = `Mensagem de ${agent} salva com a etiqueta ${label}.`;
            renderMessages();
        } catch {
            status.textContent = "Não foi possível salvar. Confira o espaço disponível no navegador.";
        }
    });

    renderMessages();
})();
