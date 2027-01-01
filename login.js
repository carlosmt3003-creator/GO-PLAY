"use strict";

/* =====================================
   CONFIGURAÇÕES
===================================== */

const USERS_KEY = "goplay_users";
const SESSION_KEY = "goplay_session";
const REMEMBER_KEY = "goplay_remember_email";

/* =====================================
   ELEMENTOS
===================================== */

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const page = $("#page");
const pageTransition = $("#pageTransition");

const loginForm = $("#loginForm");
const registerForm = $("#registerForm");
const formsBox = $("#forms");

const loginTab = $("#loginTab");
const registerTab = $("#registerTab");
const createAccountLink = $("#createAccountLink");
const backToLogin = $("#backToLogin");

const loginMessage = $("#message");
const registerMessage = $("#registerMessage");

const loginUser = $("#loginUser");
const loginPassword = $("#loginPassword");
const rememberMe = $("#rememberMe");

const registerUser = $("#registerUser");
const registerEmail = $("#registerEmail");
const registerPassword = $("#registerPassword");
const confirmPassword = $("#confirmPassword");
const forgotPasswordLink = $("#forgotPasswordLink");

const userNote = $("#userNote");
const confirmNote = $("#confirmNote");
const loginCaps = $("#loginCaps");
const registerCaps = $("#registerCaps");
const registerPolicyHint = $("#registerPolicyHint");
const legacyLoginUsername = $("#legacyLoginUsername");
const legacyLoginPassword = $("#legacyLoginPassword");
const legacyAccountVerify = $("#legacyAccountVerify");
const legacyAccountMessage = $("#legacyAccountMessage");

const meter = $("#meter");
const meterLabel = $("#meterLabel");

const visualArt = $("#visualArt");
const visualFrame = $("#visualFrame");

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

/* =====================================
   USUÁRIOS
===================================== */

function getUsers() {
    try {
        return JSON.parse(localStorage.getItem(USERS_KEY)) || [];
    } catch (error) {
        console.error("Erro ao carregar usuários:", error);
        return [];
    }
}

/* =====================================
   PROTEÇÃO DA SENHA
===================================== */

async function hashPassword(password) {
    if (!window.crypto?.subtle) {
        throw new Error("Recurso de segurança indisponível neste navegador.");
    }

    const data = new TextEncoder().encode(password);
    const hash = await crypto.subtle.digest("SHA-256", data);

    return Array.from(new Uint8Array(hash))
        .map(byte => byte.toString(16).padStart(2, "0"))
        .join("");
}

/* =====================================
   MENSAGENS E DICAS
===================================== */

function showMessage(element, text, type = "") {
    if (!element) return;

    element.textContent = text;
    element.className = "form-message" + (type ? " " + type : "");

    if (text) {
        void element.offsetWidth; // reinicia a animação
        element.classList.add("show");
    }
}

function setNote(element, text, type = "") {
    if (!element) return;

    if (!text) {
        element.className = "field-note";
        return;
    }

    element.querySelector("span").textContent = text;
    element.querySelector("use").setAttribute("href", type === "ok" ? "#i-check" : "#i-alert");
    element.className = `field-note show ${type}`;
}

function markField(input, state) {
    const wrap = input.closest(".input-wrap");
    wrap.classList.toggle("valid", state === "valid");
    wrap.classList.toggle("invalid", state === "invalid");
}

function shake(form) {
    form.classList.remove("shake");
    void form.offsetWidth;
    form.classList.add("shake");
}

[loginForm, registerForm].forEach(form => {
    form.addEventListener("animationend", event => {
        if (event.animationName === "shake") form.classList.remove("shake");
    });
});

function setLoading(button, loading) {
    button.classList.toggle("loading", loading);
    button.disabled = loading;
}

/* =====================================
   ALTURA ANIMADA DO FORMULÁRIO
===================================== */

let mode = "login";

function syncHeight() {
    const active = mode === "register" ? registerForm : loginForm;
    formsBox.style.height = active.offsetHeight + "px";
}

if ("ResizeObserver" in window) {
    const observer = new ResizeObserver(syncHeight);
    observer.observe(loginForm);
    observer.observe(registerForm);
}

syncHeight();
window.addEventListener("load", syncHeight);
window.addEventListener("resize", syncHeight);
if (document.fonts?.ready) document.fonts.ready.then(syncHeight);

/* =====================================
   CONTADORES ANIMADOS
===================================== */

function formatValue(element, value) {
    const prefix = element.dataset.prefix || "";
    const suffix = element.dataset.suffix || "";
    return prefix + Math.round(value).toLocaleString("pt-BR") + suffix;
}

function animateCount(element, target, duration = 1500, delay = 0) {
    cancelAnimationFrame(element._raf);

    if (reduceMotion) {
        element.textContent = formatValue(element, target);
        return;
    }

    element._busy = true;
    const start = performance.now() + delay;

    const step = now => {
        const t = Math.min(Math.max((now - start) / duration, 0), 1);
        const eased = 1 - Math.pow(1 - t, 3);

        element.textContent = formatValue(element, target * eased);

        if (t < 1) {
            element._raf = requestAnimationFrame(step);
        } else {
            element._busy = false;
        }
    };

    element._raf = requestAnimationFrame(step);
}

function runCounters() {
    $$("[data-count]").forEach((element, index) => {
        if (element._value === undefined) element._value = Number(element.dataset.count);
        animateCount(element, element._value, 1500, 350 + index * 120);
    });
}

// Dados "ao vivo": os números sobem de vez em quando
setInterval(() => {
    if (document.hidden || reduceMotion) return;

    $$("[data-live]").forEach(element => {
        if (element._busy) return;

        element._value += Math.ceil(Math.random() * Number(element.dataset.live));
        element.textContent = formatValue(element, element._value);

        element.classList.remove("tick");
        void element.offsetWidth;
        element.classList.add("tick");
    });
}, 3200);

/* =====================================
   REINICIAR ANIMAÇÕES DO PAINEL
===================================== */

function replayVisual() {
    visualArt.classList.remove("animate");
    void visualArt.offsetWidth;
    visualArt.classList.add("animate");
    runCounters();
}

/* =====================================
   ALTERNAR LOGIN / CADASTRO
===================================== */

function setMode(next, { focus = true } = {}) {
    if (next === mode) return;

    mode = next;
    const isRegister = next === "register";

    page.dataset.mode = next;

    loginTab.classList.toggle("active", !isRegister);
    registerTab.classList.toggle("active", isRegister);
    loginTab.setAttribute("aria-selected", String(!isRegister));
    registerTab.setAttribute("aria-selected", String(isRegister));

    loginForm.classList.toggle("is-active", !isRegister);
    registerForm.classList.toggle("is-active", isRegister);
    loginForm.inert = isRegister;
    registerForm.inert = !isRegister;

    showMessage(loginMessage, "");
    showMessage(registerMessage, "");

    document.title = isRegister ? "GO PLAY | Criar conta" : "GO PLAY | Acesso";

    try {
        history.replaceState(null, "", isRegister ? "#cadastro" : location.pathname + location.search);
    } catch (error) { /* ignora */ }

    syncHeight();
    replayVisual();

    if (focus) {
        setTimeout(() => {
            (isRegister ? registerUser : loginUser).focus({ preventScroll: true });
        }, 560);
    }
}

loginTab.addEventListener("click", () => setMode("login"));
registerTab.addEventListener("click", () => setMode("register"));
createAccountLink.addEventListener("click", () => setMode("register"));
backToLogin.addEventListener("click", () => setMode("login"));

/* =====================================
   MOSTRAR / OCULTAR SENHA
===================================== */

$$(".toggle-pass").forEach(button => {
    button.addEventListener("click", () => {
        const input = document.getElementById(button.dataset.target);
        const show = input.type === "password";

        input.type = show ? "text" : "password";
        button.classList.toggle("on", show);
        button.setAttribute("aria-label", show ? "Ocultar senha" : "Mostrar senha");

        input.focus();
    });
});

/* =====================================
   AVISO DE CAPS LOCK
===================================== */

function watchCaps(input, note) {
    const check = event => {
        if (event.getModifierState && event.getModifierState("CapsLock")) {
            setNote(note, "Caps Lock está ativado", "warn");
        } else if (note.classList.contains("warn")) {
            setNote(note, "");
        }
    };

    input.addEventListener("keydown", check);
    input.addEventListener("keyup", check);
    input.addEventListener("blur", () => {
        if (note.classList.contains("warn")) setNote(note, "");
    });
}

watchCaps(loginPassword, loginCaps);
watchCaps(registerPassword, registerCaps);

/* =====================================
   VALIDAÇÕES EM TEMPO REAL (CADASTRO)
===================================== */

registerUser.addEventListener("input", () => {
    const value = registerUser.value.trim();

    if (!value) {
        markField(registerUser, "");
        return setNote(userNote, "");
    }

    if (value.length < 3) {
        markField(registerUser, "invalid");
        return setNote(userNote, "Use pelo menos 3 caracteres", "bad");
    }

    markField(registerUser, "valid");
    setNote(userNote, "Será verificado ao criar a conta", "ok");
});

function passwordStrength(password) {
    if (!password) return 0;

    let score = 0;

    if (Array.from(password).length >= 6) score++;
    if (password.length >= 10) score++;
    if (/\p{Ll}/u.test(password)) score++;
    if (/\p{Lu}/u.test(password)) score++;
    if (/\p{N}/u.test(password)) score++;
    if (/[\p{P}\p{S}]/u.test(password)) score++;

    return Math.max(1, Math.min(4, Math.ceil(score * 4 / 6)));
}

function passwordRequirementErrors(password) {
    const missing = [];
    if (Array.from(password).length < 6) missing.push("mínimo de 6 caracteres");
    if (!/\p{Ll}/u.test(password)) missing.push("uma letra minúscula");
    if (!/\p{Lu}/u.test(password)) missing.push("uma letra maiúscula");
    if (!/\p{N}/u.test(password)) missing.push("um número");
    if (!/[\p{P}\p{S}]/u.test(password)) missing.push("um caractere especial");
    return missing;
}

const strengthLabels = ["", "Fraca", "Razoável", "Boa", "Excelente"];

function checkConfirmation() {
    if (!confirmPassword.value) {
        markField(confirmPassword, "");
        return setNote(confirmNote, "");
    }

    if (confirmPassword.value === registerPassword.value) {
        markField(confirmPassword, "valid");
        setNote(confirmNote, "As senhas coincidem", "ok");
    } else {
        markField(confirmPassword, "invalid");
        setNote(confirmNote, "As senhas não são iguais", "bad");
    }
}

registerPassword.addEventListener("input", () => {
    const level = passwordStrength(registerPassword.value);

    meter.dataset.level = level;
    meterLabel.textContent = strengthLabels[level];

    if (registerPassword.value) {
        const missing = passwordRequirementErrors(registerPassword.value);
        setNote(registerPolicyHint, missing.length ? `Falta: ${missing.join(", ")}.` : "Requisitos de senha atendidos.", missing.length ? "bad" : "ok");
    } else {
        setNote(registerPolicyHint, "Senha: mínimo 6 caracteres, minúscula, maiúscula, número e símbolo.");
    }

    if (confirmPassword.value) checkConfirmation();
});

confirmPassword.addEventListener("input", checkConfirmation);

function resetRegisterUI() {
    markField(registerUser, "");
    markField(confirmPassword, "");
    setNote(userNote, "");
    setNote(confirmNote, "");
    setNote(registerCaps, "");
    setNote(registerPolicyHint, "Senha: mínimo 6 caracteres, minúscula, maiúscula, número e símbolo.");
    meter.dataset.level = 0;
    meterLabel.textContent = "";

    $$(".toggle-pass", registerForm).forEach(button => {
        button.classList.remove("on");
        document.getElementById(button.dataset.target).type = "password";
    });
}

/* =====================================
   EFEITO RIPPLE NOS BOTÕES
===================================== */

$$(".submit-button").forEach(button => {
    button.addEventListener("click", event => {
        if (reduceMotion) return;

        const rect = button.getBoundingClientRect();
        const size = Math.max(rect.width, rect.height);

        const ripple = document.createElement("span");
        ripple.className = "ripple";
        ripple.style.width = ripple.style.height = size + "px";
        ripple.style.left = event.clientX - rect.left - size / 2 + "px";
        ripple.style.top = event.clientY - rect.top - size / 2 + "px";

        button.appendChild(ripple);
        ripple.addEventListener("animationend", () => ripple.remove());
    });
});

/* =====================================
   CADASTRO
===================================== */

registerForm.addEventListener("submit", async event => {
    event.preventDefault();

    const button = $(".submit-button", registerForm);

    const username = registerUser.value.trim();
    const email = registerEmail.value.trim();
    const password = registerPassword.value;
    const confirmation = confirmPassword.value;
    const auth = window.GOPlayAuth;

    const fail = text => {
        showMessage(registerMessage, text, "error");
        shake(registerForm);
    };

    if (!auth?.client) return fail("Não foi possível conectar ao serviço de contas. Tente novamente.");
    if (username.length < 3) {
        return fail("O usuário precisa ter pelo menos 3 caracteres.");
    }

    if (!email) return fail("Informe um e-mail válido.");

    const missing = passwordRequirementErrors(password);
    if (missing.length) {
        return fail(`A senha precisa conter ${missing.join(", ")}.`);
    }

    if (password !== confirmation) {
        return fail("As senhas não são iguais.");
    }

    showMessage(registerMessage, "");
    setLoading(button, true);

    try {
        const availability = await auth.checkUsernameAvailability(username);
        if (availability.error) {
            setLoading(button, false);
            return fail("Não foi possível verificar esse usuário agora. Tente novamente.");
        }
        if (!availability.available) {
            setLoading(button, false);
            return fail("Esse nome de usuário já está cadastrado exatamente com essa combinação de maiúsculas e minúsculas.");
        }

        const { data, error } = await auth.client.auth.signUp({
            email,
            password,
            options: { data: { username }, emailRedirectTo: auth.redirectUrl("conta.html") }
        });
        if (error) {
            const recheck = await auth.checkUsernameAvailability(username);
            setLoading(button, false);
            if (!recheck.error && !recheck.available) {
                return fail("Esse nome de usuário já está cadastrado exatamente com essa combinação de maiúsculas e minúsculas.");
            }
            const message = String(error.message || "").toLowerCase();
            if (message.includes("weak password")) return fail("A política de senha do Supabase recusou a senha. Verifique os requisitos e tente outra.");
            if (message.includes("already registered") || message.includes("already been registered")) return fail("Esse e-mail já possui uma conta. Tente entrar ou recuperar a senha.");
            return fail("Não foi possível criar a conta. Confira o e-mail e tente novamente.");
        }

        button.classList.remove("loading");
        button.classList.add("success");
        showMessage(registerMessage, data.session ? "Conta criada com sucesso!" : "Conta criada. Confirme o e-mail enviado para ativar o acesso.", "success");

        await wait(950);

        registerForm.reset();
        resetRegisterUI();
        button.classList.remove("success");
        button.disabled = false;

        loginUser.value = email;
        loginPassword.value = "";

        setMode("login", { focus: false });
        showMessage(loginMessage, data.session ? "Conta pronta. Entrando..." : "Confira sua caixa de entrada e confirme o e-mail antes de entrar.", "success");

        if (data.session) {
            const own = await auth.getAuthenticatedProfile();
            if (own.user && own.profile) window.location.replace("escolha-jogo.html");
            else showMessage(loginMessage, "Conta criada, mas não foi possível carregar o perfil. Entre novamente.", "error");
        } else {
            setTimeout(() => loginPassword.focus({ preventScroll: true }), 750);
        }

    } catch (error) {
        console.error("Erro no cadastro:", error);
        setLoading(button, false);
        fail("Não foi possível criar a conta neste navegador.");
    }
});

/* =====================================
   LOGIN
===================================== */

loginForm.addEventListener("submit", async event => {
    event.preventDefault();

    const button = $(".submit-button", loginForm);

    const email = loginUser.value.trim();
    const password = loginPassword.value;
    const auth = window.GOPlayAuth;

    const fail = text => {
        showMessage(loginMessage, text, "error");
        shake(loginForm);
    };

    if (!auth?.client) return fail("Não foi possível conectar ao serviço de contas. Tente novamente.");
    if (!email || !password) {
        return fail("Preencha o e-mail e a senha.");
    }

    showMessage(loginMessage, "");
    setLoading(button, true);

    try {
        const { error } = await auth.client.auth.signInWithPassword({ email, password });

        if (error) {
            setLoading(button, false);
            const message = String(error.message || "").toLowerCase();
            if (message.includes("email not confirmed")) return fail("Confirme seu e-mail antes de entrar.");
            return fail("E-mail ou senha incorretos.");
        }

        const own = await auth.getAuthenticatedProfile();
        if (!own.user || !own.profile) {
            await auth.signOut();
            setLoading(button, false);
            return fail("Não foi possível carregar seu perfil. Tente novamente.");
        }

        try {
            if (rememberMe.checked) {
                localStorage.setItem(REMEMBER_KEY, email);
            } else {
                localStorage.removeItem(REMEMBER_KEY);
            }
        } catch (error) { /* ignora */ }

        button.classList.remove("loading");
        button.classList.add("success");
        showMessage(loginMessage, "Acesso autorizado. Entrando...", "success");

        const rect = button.getBoundingClientRect();
        pageTransition.style.setProperty("--x", rect.left + rect.width / 2 + "px");
        pageTransition.style.setProperty("--y", rect.top + rect.height / 2 + "px");

        await wait(650);
        pageTransition.classList.add("active");
        await wait(reduceMotion ? 0 : 850);

        window.location.href = "escolha-jogo.html";

    } catch (error) {
        console.error("Erro no login:", error);
        setLoading(button, false);
        fail("Não foi possível realizar o login.");
    }
});

forgotPasswordLink?.addEventListener("click", async () => {
    const auth = window.GOPlayAuth;
    const email = loginUser.value.trim();
    if (!email) {
        showMessage(loginMessage, "Informe seu e-mail para receber o link de recuperação.", "error");
        loginUser.focus();
        return;
    }
    if (!auth?.client) {
        showMessage(loginMessage, "Não foi possível conectar ao serviço de contas. Tente novamente.", "error");
        return;
    }
    forgotPasswordLink.disabled = true;
    const { error } = await auth.client.auth.resetPasswordForEmail(email, { redirectTo: auth.redirectUrl("conta.html") });
    forgotPasswordLink.disabled = false;
    showMessage(loginMessage, error
        ? "Não foi possível enviar o link agora. Tente novamente mais tarde."
        : "Se o e-mail corresponder a uma conta, enviaremos um link para redefinir a senha.", error ? "error" : "success");
});

legacyAccountVerify?.addEventListener("click", async () => {
    const username = legacyLoginUsername?.value || "";
    const password = legacyLoginPassword?.value || "";
    if (!username || !password) {
        showMessage(legacyAccountMessage, "Informe o usuário e a senha antiga neste dispositivo.", "error");
        return;
    }
    legacyAccountVerify.disabled = true;
    try {
        const legacyUser = getUsers().find(user => user && user.username === username);
        const verified = Boolean(legacyUser && typeof legacyUser.passwordHash === "string" && await hashPassword(password) === legacyUser.passwordHash);
        legacyLoginPassword.value = "";
        if (!verified) {
            showMessage(legacyAccountMessage, "Não foi possível validar essa conta local neste navegador.", "error");
            return;
        }
        registerUser.value = username;
        registerEmail.value = "";
        registerPassword.value = "";
        confirmPassword.value = "";
        resetRegisterUI();
        setMode("register", { focus: false });
        showMessage(registerMessage, "Conta local reconhecida neste navegador. Informe um e-mail que você controla e crie uma senha nova para Supabase; a senha antiga e o histórico não serão enviados nem vinculados.", "success");
        setTimeout(() => registerEmail.focus({ preventScroll: true }), 100);
    } catch (_) {
        legacyLoginPassword.value = "";
        showMessage(legacyAccountMessage, "A verificação local não está disponível neste navegador.", "error");
    } finally {
        legacyAccountVerify.disabled = false;
    }
});

/* =====================================
   PARTÍCULAS BRANCAS
===================================== */

(function createSparks() {
    const container = $("#sparks");
    if (!container || reduceMotion) return;

    for (let i = 0; i < 26; i++) {
        const spark = document.createElement("i");
        const size = 2 + Math.random() * 3;

        spark.style.cssText = `
            left: ${Math.random() * 100}%;
            top: ${Math.random() * 100}%;
            width: ${size}px;
            height: ${size}px;
            animation-duration: ${6 + Math.random() * 8}s;
            animation-delay: ${-Math.random() * 10}s;
        `;

        container.appendChild(spark);
    }
})();

/* =====================================
   PARALLAX + HOLOFOTE NO PAINEL
===================================== */

(function setupParallax() {
    if (reduceMotion || !window.matchMedia("(hover: hover)").matches) return;

    const cards = $$(".data-card");
    let tx = 0;
    let ty = 0;
    let raf = 0;

    function apply() {
        raf = 0;

        cards.forEach(card => {
            const depth = Number(card.dataset.depth || 1);
            card.style.setProperty("--px", `${(-tx * depth * 14).toFixed(1)}px`);
            card.style.setProperty("--py", `${(-ty * depth * 10).toFixed(1)}px`);
        });
    }

    visualFrame.addEventListener("pointermove", event => {
        const rect = visualFrame.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;

        tx = (x / rect.width - 0.5) * 2;
        ty = (y / rect.height - 0.5) * 2;

        visualFrame.style.setProperty("--mx", x + "px");
        visualFrame.style.setProperty("--my", y + "px");

        if (!raf) raf = requestAnimationFrame(apply);
    });

    visualFrame.addEventListener("pointerleave", () => {
        tx = 0;
        ty = 0;
        apply();
    });
})();

/* =====================================
   INICIALIZAÇÃO
===================================== */

async function resumeSavedSession() {
    const auth = window.GOPlayAuth;
    if (!auth?.client) return false;
    let current;
    try { current = await auth.getAuthenticatedProfile(); }
    catch (_) { return false; }
    if (!current.user || !current.profile) return false;

    const intro = document.getElementById("goplayIntro");
    let redirected = false;
    let redirectTimer;
    const goToPanel = () => {
        if (redirected) return;
        redirected = true;
        window.clearTimeout(redirectTimer);
        window.location.replace("escolha-jogo.html");
    };

    if (!intro) {
        goToPanel();
        return true;
    }

    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
        goToPanel();
        return true;
    }

    intro.addEventListener("animationend", event => {
        if (event.target === intro && event.animationName === "goplay-intro-exit") {
            goToPanel();
        }
    });
    redirectTimer = window.setTimeout(goToPanel, 3500);
    return true;
}

(async function init() {
    if (await resumeSavedSession()) return;

    try {
        const remembered = localStorage.getItem(REMEMBER_KEY);

        if (remembered) {
            loginUser.value = remembered;
            rememberMe.checked = true;
        }
    } catch (error) { /* ignora */ }

    try {
        const notice = sessionStorage.getItem("goplay_auth_message");
        if (notice) {
            sessionStorage.removeItem("goplay_auth_message");
            showMessage(loginMessage, notice, "error");
        }
    } catch (error) { /* ignora */ }

    runCounters();

    if (location.hash === "#cadastro") {
        setMode("register", { focus: false });
    }
})();

/* =====================================
   INTERAÇÃO DOS DADOS 3D
===================================== */
(function setupDice() {
    const dice = $$(".floating-die");
    dice.forEach((die, index) => {
        die.addEventListener("click", () => {
            if (reduceMotion) {
                die.classList.toggle("rolling");
                return;
            }
            die.classList.remove("rolling");
            void die.offsetWidth;
            die.classList.add("rolling");
            die.addEventListener("animationend", event => {
                if (event.animationName === "dieRoll") die.classList.remove("rolling");
            }, { once: true });
        });
    });
})();
