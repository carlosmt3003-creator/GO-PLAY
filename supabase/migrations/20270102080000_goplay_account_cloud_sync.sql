-- GO PLAY: dados pessoais por conta autenticada.
-- A tabela não concede escrita direta; o RPC valida auth.uid() e mescla documentos
-- atomicamente por entidades versionadas (updatedAt/updatedBy), preservando registros
-- existentes e tombstones enviados por exclusões entre dispositivos.

CREATE TABLE public.goplay_user_documents (
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    document_type text NOT NULL CHECK (document_type IN ('history', 'qia', 'wallet', 'preferences')),
    document jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(document) = 'object'),
    revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0),
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, document_type)
);

ALTER TABLE public.goplay_user_documents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.goplay_user_documents FROM anon, authenticated;
GRANT SELECT ON TABLE public.goplay_user_documents TO authenticated;

CREATE POLICY goplay_user_documents_select_own
    ON public.goplay_user_documents
    FOR SELECT TO authenticated
    USING ((SELECT auth.uid()) = user_id);

CREATE OR REPLACE FUNCTION public.goplay_merge_versioned_jsonb(p_existing jsonb, p_incoming jsonb)
RETURNS jsonb
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
    v_result jsonb;
    v_pair record;
    v_old_at numeric;
    v_new_at numeric;
    v_old_by text;
    v_new_by text;
BEGIN
    IF p_existing IS NULL THEN RETURN COALESCE(p_incoming, '{}'::jsonb); END IF;
    IF p_incoming IS NULL THEN RETURN p_existing; END IF;

    IF jsonb_typeof(p_existing) = 'object' AND jsonb_typeof(p_incoming) = 'object' THEN
        -- Uma entidade versionada substitui a antiga apenas se for mais nova.
        -- Isso também preserva tombstones com updatedAt posterior ao registro removido.
        IF (p_existing ? 'updatedAt' OR p_existing ? '_updatedAt' OR p_existing ? 'deletedAt')
           AND (p_incoming ? 'updatedAt' OR p_incoming ? '_updatedAt' OR p_incoming ? 'deletedAt') THEN
            v_old_at := COALESCE(NULLIF(p_existing->>'updatedAt', '')::numeric,
                                 NULLIF(p_existing->>'_updatedAt', '')::numeric,
                                 NULLIF(p_existing->>'deletedAt', '')::numeric, 0);
            v_new_at := COALESCE(NULLIF(p_incoming->>'updatedAt', '')::numeric,
                                 NULLIF(p_incoming->>'_updatedAt', '')::numeric,
                                 NULLIF(p_incoming->>'deletedAt', '')::numeric, 0);
            v_old_by := COALESCE(p_existing->>'updatedBy', p_existing->>'_updatedBy', '');
            v_new_by := COALESCE(p_incoming->>'updatedBy', p_incoming->>'_updatedBy', '');
            IF v_new_at < v_old_at OR (v_new_at = v_old_at AND v_new_by < v_old_by) THEN
                RETURN p_existing;
            END IF;
            RETURN p_incoming;
        END IF;

        v_result := p_existing;
        FOR v_pair IN SELECT key, value FROM jsonb_each(p_incoming) LOOP
            IF v_result ? v_pair.key THEN
                v_result := jsonb_set(v_result, ARRAY[v_pair.key],
                    public.goplay_merge_versioned_jsonb(v_result->v_pair.key, v_pair.value), true);
            ELSE
                v_result := jsonb_set(v_result, ARRAY[v_pair.key], v_pair.value, true);
            END IF;
        END LOOP;
        RETURN v_result;
    END IF;

    RETURN p_incoming;
END;
$$;

REVOKE ALL ON FUNCTION public.goplay_merge_versioned_jsonb(jsonb, jsonb) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.goplay_merge_user_document(
    p_expected_user_id uuid,
    p_document_type text,
    p_document jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id uuid := auth.uid();
    v_document jsonb;
BEGIN
    IF v_user_id IS NULL OR p_expected_user_id IS DISTINCT FROM v_user_id THEN
        RAISE EXCEPTION 'GO_PLAY_AUTH_REQUIRED' USING ERRCODE = '42501';
    END IF;
    IF p_document_type NOT IN ('history', 'qia', 'wallet', 'preferences') THEN
        RAISE EXCEPTION 'GO_PLAY_INVALID_DOCUMENT_TYPE' USING ERRCODE = '22023';
    END IF;
    IF p_document IS NULL OR jsonb_typeof(p_document) <> 'object' OR pg_column_size(p_document) > 4194304 THEN
        RAISE EXCEPTION 'GO_PLAY_INVALID_DOCUMENT' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.goplay_user_documents AS current_document
        (user_id, document_type, document, revision, updated_at)
    VALUES
        (v_user_id, p_document_type, p_document, 1, clock_timestamp())
    ON CONFLICT (user_id, document_type) DO UPDATE
        SET document = public.goplay_merge_versioned_jsonb(current_document.document, EXCLUDED.document),
            revision = current_document.revision + 1,
            updated_at = clock_timestamp()
    RETURNING document INTO v_document;

    RETURN v_document;
END;
$$;

REVOKE ALL ON FUNCTION public.goplay_merge_user_document(uuid, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.goplay_merge_user_document(uuid, text, jsonb) TO authenticated;
