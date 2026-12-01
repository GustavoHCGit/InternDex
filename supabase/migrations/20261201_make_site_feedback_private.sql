-- Aplicado ao projeto Supabase ypoynxcspxcojuijbamb em 2026-12-01.
-- Mantém as submissões anônimas; visitantes não podem ler os registros.
drop policy if exists "Public can read site feedback" on public.site_feedback;
revoke select on table public.site_feedback from anon, authenticated;
drop function if exists public.get_site_feedback_summary();
