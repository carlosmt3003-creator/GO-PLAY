/* GO PLAY · Supabase Auth. O cache goplay_session serve apenas aos recursos locais
   legados; rotas protegidas sempre validam a sessão com Supabase Auth. */
(() => {
    "use strict";

    const config = window.GOPLAY_SUPABASE_CONFIG;
    const sdk = window.supabase;
    const SESSION_CACHE_KEY = "goplay_session";
    const client = config && sdk?.createClient
        ? sdk.createClient(config.url, config.publishableKey, {
            auth: {
                persistSession: true,
                autoRefreshToken: true,
                detectSessionInUrl: true,
                flowType: "pkce"
            }
        })
        : null;

    function clearCompatibilitySession() {
        try { localStorage.removeItem(SESSION_CACHE_KEY); } catch (_) { /* armazenamento indisponível */ }
        window.dispatchEvent(new CustomEvent("goplay:session-updated", { detail: { authenticated: false } }));
    }

    function cacheCompatibilitySession(user, profile) {
        if (!user || !profile) return false;
        try {
            localStorage.setItem(SESSION_CACHE_KEY, JSON.stringify({
                username: profile.nome_usuario,
                userId: user.id,
                loggedAt: Date.now(),
                provider: "supabase"
            }));
            window.dispatchEvent(new CustomEvent("goplay:session-updated", {
                detail: { authenticated: true, username: profile.nome_usuario }
            }));
            return true;
        } catch (_) {
            return false;
        }
    }

    async function readOwnProfile(user, { repair = true } = {}) {
        if (!client || !user?.id) return { profile: null, error: new Error("Sessão Supabase ausente.") };
        const fields = "id,created_at,user_id,nome_usuario,avatar_path";
        let result = await client.from("perfil").select(fields).eq("user_id", user.id).maybeSingle();
        if (result.error || result.data || !repair) return { profile: result.data || null, error: result.error || null };

        const candidate = String(user.user_metadata?.username || "").trim();
        if (candidate.length < 3) return { profile: null, error: new Error("Perfil não encontrado para esta conta.") };

        result = await client.from("perfil")
            .insert({ user_id: user.id, nome_usuario: candidate })
            .select(fields)
            .single();
        if (!result.error && result.data) return { profile: result.data, error: null };

        // O trigger pode ter criado o perfil no mesmo intervalo; releia somente o perfil próprio.
        const retry = await client.from("perfil").select(fields).eq("user_id", user.id).maybeSingle();
        return { profile: retry.data || null, error: retry.error || result.error || null };
    }

    let identityGeneration = 0;
    async function getAuthenticatedProfile() {
        const generation = identityGeneration;
        if (!client) {
            clearCompatibilitySession();
            return { user: null, profile: null, error: new Error("Cliente Supabase indisponível.") };
        }
        const { data, error } = await client.auth.getUser();
        if (generation !== identityGeneration) return { user: null, profile: null, error: new Error("A sessão mudou durante a validação.") };
        const user = data?.user || null;
        if (error || !user) {
            clearCompatibilitySession();
            return { user: null, profile: null, error: error || null };
        }
        const own = await readOwnProfile(user, { repair: false });
        if (generation !== identityGeneration) return { user: null, profile: null, error: new Error("A sessão mudou durante a validação.") };
        if (!own.profile || own.error) {
            clearCompatibilitySession();
            return { user, profile: own.profile, error: own.error || new Error("Não foi possível carregar seu perfil.") };
        }
        cacheCompatibilitySession(user, own.profile);
        return { user, profile: own.profile, error: null };
    }

    async function checkUsernameAvailability(username) {
        if (!client) return { available: false, error: new Error("Cliente Supabase indisponível.") };
        const value = String(username || "").trim();
        if (value.length < 3) return { available: false, error: null };
        const { data, error } = await client.rpc("goplay_username_available", { p_nome_usuario: value });
        return { available: error ? null : Boolean(data), error: error || null };
    }

    function redirectUrl(relativePath) {
        return new URL(relativePath, window.location.href).href;
    }

    async function signOut() {
        if (!client) return { error: new Error("Cliente Supabase indisponível.") };
        const { error } = await client.auth.signOut();
        if (!error) clearCompatibilitySession();
        return { error: error || null };
    }

    let lastAuthEvent = "";
    client?.auth.onAuthStateChange(event => {
        lastAuthEvent = event;
        identityGeneration += 1;
        window.dispatchEvent(new CustomEvent("goplay:supabase-auth-state", { detail: { event } }));
        if (event === "SIGNED_OUT") clearCompatibilitySession();
    });

    window.GOPlayAuth = Object.freeze({
        client,
        get lastAuthEvent() { return lastAuthEvent; },
        clearCompatibilitySession,
        cacheCompatibilitySession,
        readOwnProfile,
        getAuthenticatedProfile,
        checkUsernameAvailability,
        redirectUrl,
        signOut
    });
})();
