(() => {
    "use strict";
    const auth = window.GOPlayAuth;
    const $ = id => document.getElementById(id);
    const status = $("accountStatus");
    const loginPanel = $("accountLogin");
    const profilePanel = $("accountProfile");
    const passwordPanel = $("accountPassword");
    const actions = $("accountActions");
    let currentUser = null;
    let currentProfile = null;
    let recoveryMode = auth?.lastAuthEvent === "PASSWORD_RECOVERY";

    window.GOPlayAccountSnapshot = { userId: null, avatarPath: null };
    function publishAccountState() {
        const state = currentUser && currentProfile
            ? { userId: currentUser.id, avatarPath: currentProfile.avatar_path || null }
            : { userId: null, avatarPath: null };
        window.GOPlayAccountSnapshot = state;
        window.dispatchEvent(new CustomEvent("goplay:account-ready", { detail: state }));
    }

    function showStatus(text, type = "") {
        status.textContent = text;
        status.hidden = !text;
        status.className = "account-status" + (type ? ` is-${type}` : "");
    }

    function showRecoveryMode() {
        recoveryMode = true;
        passwordPanel.hidden = false;
        $("passwordHeading").textContent = "Redefinir senha";
        $("passwordExplanation").textContent = "Escolha uma nova senha para sua conta.";
        $("newPassword").focus({ preventScroll: true });
    }

    function paintAccount() {
        const hasProfile = Boolean(currentUser && currentProfile);
        loginPanel.hidden = Boolean(hasProfile);
        profilePanel.hidden = !hasProfile;
        actions.hidden = !hasProfile;
        if (hasProfile) {
            $("profileUsername").textContent = currentProfile.nome_usuario;
            $("profileEmail").textContent = currentUser.email || "E-mail não disponível";
            $("newUsername").value = currentProfile.nome_usuario;
            if (!recoveryMode) {
                passwordPanel.hidden = false;
                $("passwordHeading").textContent = "Alterar senha";
                $("passwordExplanation").textContent = "Defina uma nova senha para sua conta.";
            }
        }
    }

    async function refreshAccount() {
        if (!auth?.client) {
            showStatus("Serviço de contas indisponível. Atualize a página e tente novamente.", "error");
            loginPanel.hidden = false;
            return;
        }
        const result = await auth.getAuthenticatedProfile();
        currentUser = result.user;
        currentProfile = result.profile;
        if (!currentUser || !currentProfile) {
            paintAccount();
            publishAccountState();
            if (recoveryMode) showStatus("O link não abriu uma sessão válida. Solicite uma nova recuperação de senha.", "error");
            return;
        }
        paintAccount();
        publishAccountState();
    }

    function passwordErrors(value) {
        const missing = [];
        if (Array.from(value).length < 6) missing.push("mínimo de 6 caracteres");
        if (!/\p{Ll}/u.test(value)) missing.push("uma letra minúscula");
        if (!/\p{Lu}/u.test(value)) missing.push("uma letra maiúscula");
        if (!/\p{N}/u.test(value)) missing.push("um número");
        if (!/[\p{P}\p{S}]/u.test(value)) missing.push("um caractere especial");
        return missing;
    }

    $("profileForm").addEventListener("submit", async event => {
        event.preventDefault();
        if (!currentUser || !currentProfile) return showStatus("Entre novamente para atualizar seu perfil.", "error");
        const input = $("newUsername");
        const name = input.value.trim();
        const button = $("saveProfileButton");
        if (name.length < 3) return showStatus("O nome de usuário precisa ter pelo menos 3 caracteres.", "error");
        if (name === currentProfile.nome_usuario) return showStatus("Seu nome de usuário não foi alterado.");
        button.disabled = true;
        showStatus("");
        const available = await auth.checkUsernameAvailability(name);
        if (available.error) {
            button.disabled = false;
            return showStatus("Não foi possível verificar esse nome agora. Tente novamente.", "error");
        }
        if (!available.available) {
            button.disabled = false;
            return showStatus("Esse nome de usuário já está cadastrado exatamente com essa combinação de maiúsculas e minúsculas.", "error");
        }
        const { data, error } = await auth.client.from("perfil")
            .update({ nome_usuario: name })
            .eq("user_id", currentUser.id)
            .select("id,created_at,user_id,nome_usuario,avatar_path")
            .maybeSingle();
        button.disabled = false;
        if (error || !data) return showStatus("Não foi possível atualizar o perfil. Tente novamente.", "error");
        currentProfile = data;
        auth.cacheCompatibilitySession(currentUser, currentProfile);
        paintAccount();
        publishAccountState();
        showStatus("Nome de usuário atualizado com sucesso.");
    });

    $("passwordForm").addEventListener("submit", async event => {
        event.preventDefault();
        if (!currentUser) return showStatus("Sua sessão expirou. Solicite um novo link de recuperação.", "error");
        const password = $("newPassword").value;
        const confirmation = $("confirmNewPassword").value;
        const missing = passwordErrors(password);
        if (missing.length) return showStatus(`A senha precisa conter ${missing.join(", ")}.`, "error");
        if (password !== confirmation) return showStatus("As senhas não são iguais.", "error");
        const button = $("savePasswordButton");
        button.disabled = true;
        const { error } = await auth.client.auth.updateUser({ password });
        button.disabled = false;
        if (error) {
            const message = String(error.message || "").toLowerCase();
            if (message.includes("weak password")) return showStatus("O Supabase recusou a senha. Confira os requisitos configurados e tente outra.", "error");
            return showStatus("Não foi possível atualizar a senha. Talvez o link tenha expirado; solicite outro.", "error");
        }
        $("passwordForm").reset();
        recoveryMode = false;
        $("passwordHeading").textContent = "Alterar senha";
        $("passwordExplanation").textContent = "Defina uma nova senha para sua conta.";
        showStatus("Senha atualizada com sucesso.");
    });

    $("logoutButton").addEventListener("click", async () => {
        const button = $("logoutButton");
        button.disabled = true;
        const { error } = await auth.signOut();
        if (error) {
            button.disabled = false;
            return showStatus("Não foi possível encerrar a sessão. Tente novamente.", "error");
        }
        window.location.replace("index.html");
    });

    auth?.client?.auth.onAuthStateChange(event => {
        if (event === "PASSWORD_RECOVERY") {
            showRecoveryMode();
            window.setTimeout(() => refreshAccount().catch(() => showStatus("Não foi possível carregar sua conta.", "error")), 0);
        } else if (event === "SIGNED_OUT") {
            currentUser = null;
            currentProfile = null;
            paintAccount();
            publishAccountState();
        }
    });

    window.addEventListener("goplay:avatar-path-updated", event => {
        if (currentUser?.id !== event.detail?.userId || !currentProfile) return;
        currentProfile = { ...currentProfile, avatar_path: event.detail.avatarPath || null };
        window.GOPlayAccountSnapshot = { userId: currentUser.id, avatarPath: currentProfile.avatar_path };
    });

    const url = new URL(window.location.href);
    recoveryMode = recoveryMode || url.searchParams.get("flow") === "recovery" || new URLSearchParams(url.hash.slice(1)).get("type") === "recovery";
    if (recoveryMode) showRecoveryMode();
    refreshAccount().then(() => {
        if (recoveryMode) showRecoveryMode();
    }).catch(() => showStatus("Não foi possível carregar sua conta. Verifique sua conexão e tente novamente.", "error"));
})();
