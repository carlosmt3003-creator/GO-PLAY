-- GO PLAY: foto de perfil persistente e privada por conta autenticada.
-- Nenhum dado de localStorage é migrado ou associado automaticamente.

ALTER TABLE public.perfil
    ADD COLUMN avatar_path text,
    ADD CONSTRAINT perfil_avatar_path_owner_check
    CHECK (
        avatar_path IS NULL
        OR (
            split_part(avatar_path, '/', 1) = user_id::text
            AND split_part(avatar_path, '/', 2) ~ '^avatar-[A-Za-z0-9-]+[.]jpg$'
            AND array_length(string_to_array(avatar_path, '/'), 1) = 2
        )
    );

GRANT SELECT (avatar_path) ON TABLE public.perfil TO authenticated;
GRANT UPDATE (avatar_path) ON TABLE public.perfil TO authenticated;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('goplay-avatars', 'goplay-avatars', false, 2097152, ARRAY['image/jpeg']::text[])
ON CONFLICT (id) DO NOTHING;

CREATE POLICY goplay_avatars_select_own
    ON storage.objects
    FOR SELECT TO authenticated
    USING (
        bucket_id = 'goplay-avatars'
        AND split_part(name, '/', 1) = (SELECT auth.uid()::text)
        AND split_part(name, '/', 2) ~ '^avatar-[A-Za-z0-9-]+[.]jpg$'
        AND array_length(string_to_array(name, '/'), 1) = 2
    );

CREATE POLICY goplay_avatars_insert_own
    ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (
        bucket_id = 'goplay-avatars'
        AND split_part(name, '/', 1) = (SELECT auth.uid()::text)
        AND split_part(name, '/', 2) ~ '^avatar-[A-Za-z0-9-]+[.]jpg$'
        AND array_length(string_to_array(name, '/'), 1) = 2
    );

CREATE POLICY goplay_avatars_update_own
    ON storage.objects
    FOR UPDATE TO authenticated
    USING (
        bucket_id = 'goplay-avatars'
        AND split_part(name, '/', 1) = (SELECT auth.uid()::text)
        AND split_part(name, '/', 2) ~ '^avatar-[A-Za-z0-9-]+[.]jpg$'
        AND array_length(string_to_array(name, '/'), 1) = 2
    )
    WITH CHECK (
        bucket_id = 'goplay-avatars'
        AND split_part(name, '/', 1) = (SELECT auth.uid()::text)
        AND split_part(name, '/', 2) ~ '^avatar-[A-Za-z0-9-]+[.]jpg$'
        AND array_length(string_to_array(name, '/'), 1) = 2
    );

CREATE POLICY goplay_avatars_delete_own
    ON storage.objects
    FOR DELETE TO authenticated
    USING (
        bucket_id = 'goplay-avatars'
        AND split_part(name, '/', 1) = (SELECT auth.uid()::text)
        AND split_part(name, '/', 2) ~ '^avatar-[A-Za-z0-9-]+[.]jpg$'
        AND array_length(string_to_array(name, '/'), 1) = 2
    );
