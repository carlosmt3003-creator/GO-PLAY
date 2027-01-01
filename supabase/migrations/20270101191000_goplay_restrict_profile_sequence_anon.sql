-- GO PLAY: remover privilégios herdados da sequência de perfil.
-- Usuários autenticados precisam apenas de USAGE/SELECT para inserts próprios.
REVOKE ALL ON SEQUENCE public.perfil_id_seq FROM PUBLIC, anon, authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.perfil_id_seq TO authenticated;
