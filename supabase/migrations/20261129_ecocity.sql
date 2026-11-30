-- ═══════════════════════════════════════════════════════════════════════════
--  ECO SCHOOL — "TIMO: EKO-SHAHAR" O'YINI: SAQLANGAN O'YINLAR
--
--  Supabase → SQL Editor → New query → shu faylni to'liq qo'ying → Run.
--  Qayta ishga tushirish xavfsiz. 20261127_volunteers_game.sql dan keyin.
--
--  • Har o'quvchining bitta saqlangan shahri bor (telefon ↔ kompyuter).
--  • Faqat egasi o'qiydi va yozadi. Hajmi cheklangan (200 KB).
--  • Profil ballari avvalgidek submit_game_score() orqali — kuniga ko'pi bilan 10 ball.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

create table if not exists public.game_saves (
  student_id uuid primary key default auth.uid() references public.profiles(id) on delete cascade,
  data       jsonb not null,
  updated_at timestamptz not null default now(),
  constraint game_saves_size check (octet_length(data::text) < 200000),
  constraint game_saves_object check (jsonb_typeof(data) = 'object')
);

alter table public.game_saves enable row level security;

drop policy if exists eco_saves_select on public.game_saves;
drop policy if exists eco_saves_insert on public.game_saves;
drop policy if exists eco_saves_update on public.game_saves;
drop policy if exists eco_saves_delete on public.game_saves;
create policy eco_saves_select on public.game_saves for select to authenticated using (student_id = auth.uid());
create policy eco_saves_insert on public.game_saves for insert to authenticated with check (student_id = auth.uid());
create policy eco_saves_update on public.game_saves for update to authenticated using (student_id = auth.uid()) with check (student_id = auth.uid());
create policy eco_saves_delete on public.game_saves for delete to authenticated using (student_id = auth.uid());

revoke all on public.game_saves from anon;
grant select, insert, update, delete on public.game_saves to authenticated;

commit;

notify pgrst, 'reload schema';
