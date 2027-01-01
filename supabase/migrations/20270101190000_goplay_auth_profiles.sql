-- GO PLAY: perfil Supabase Auth e políticas próprias.
-- Preserva public.perfil.created_at e as restrições existentes; tabela auditada vazia.

ALTER TABLE public.perfil
    ALTER COLUMN user_id SET NOT NULL;

ALTER TABLE public.perfil
    ADD CONSTRAINT perfil_user_id_unique UNIQUE (user_id);

ALTER TABLE public.perfil
    ADD CONSTRAINT perfil_nome_usuario_trim_check
    CHECK (nome_usuario = btrim(nome_usuario) AND char_length(nome_usuario) >= 3);

ALTER TABLE public.perfil ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.perfil FROM anon, authenticated;
GRANT SELECT ON TABLE public.perfil TO authenticated;
GRANT INSERT (user_id, nome_usuario) ON TABLE public.perfil TO authenticated;
GRANT UPDATE (nome_usuario) ON TABLE public.perfil TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.perfil_id_seq TO authenticated;

CREATE POLICY perfil_select_own
    ON public.perfil
    FOR SELECT TO authenticated
    USING ((SELECT auth.uid()) = user_id);

CREATE POLICY perfil_insert_own
    ON public.perfil
    FOR INSERT TO authenticated
    WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY perfil_update_own
    ON public.perfil
    FOR UPDATE TO authenticated
    USING ((SELECT auth.uid()) = user_id)
    WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE OR REPLACE FUNCTION public.goplay_username_available(p_nome_usuario text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT p_nome_usuario IS NOT NULL
       AND char_length(btrim(p_nome_usuario)) >= 3
       AND NOT EXISTS (
           SELECT 1
           FROM public.perfil AS p
           WHERE p.nome_usuario COLLATE "C" = btrim(p_nome_usuario) COLLATE "C"
       );
$$;

REVOKE ALL ON FUNCTION public.goplay_username_available(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.goplay_username_available(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.goplay_handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_nome_usuario text;
BEGIN
    v_nome_usuario := btrim(COALESCE(NEW.raw_user_meta_data ->> 'username', ''));
    IF char_length(v_nome_usuario) < 3 THEN
        RAISE EXCEPTION 'GO_PLAY_USERNAME_REQUIRED' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.perfil (user_id, nome_usuario)
    VALUES (NEW.id, v_nome_usuario);

    RETURN NEW;
EXCEPTION
    WHEN unique_violation THEN
        RAISE EXCEPTION 'GO_PLAY_USERNAME_TAKEN' USING ERRCODE = '23505';
END;
$$;

REVOKE ALL ON FUNCTION public.goplay_handle_new_auth_user() FROM PUBLIC;

CREATE TRIGGER goplay_on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.goplay_handle_new_auth_user();
