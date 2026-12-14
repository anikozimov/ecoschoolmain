-- ═══════════════════════════════════════════════════════════════════════════
--  ECO SCHOOL — 14-dekabr: "Platforma+" yangilanishi
--  • Bildirishnomalar (🔔) + Telegram uchun tayyor jadval/funksiyalar
--  • Maxfiylik: rozilik, ota-ona tasdig‘i, ma’lumotlarni yuklab olish / o‘chirish so‘rovi
--  • Eko-darslar va testlar (javoblar faqat serverda tekshiriladi)
--  • Sinf rahbari (teacher) paneli, ota-onaga haftalik hisobot
--  • Maktablararo liga, sayt xatolari jurnali
--  • Xavfsizlik tuzatishlari (mentor doirasi, o‘zini o‘zi tasdiqlash taqiqi va h.k.)
--  Supabase → SQL Editor'da bir marta ishga tushiring (qayta ishga tushirish xavfsiz).
-- ═══════════════════════════════════════════════════════════════════════════
begin;

-- ───────────────────────── 19.0 Rollar va profil ustunlari ─────────────────────────
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('student', 'mentor', 'admin', 'volunteer', 'teacher'));

alter table public.profiles add column if not exists privacy_accepted_at timestamptz;
alter table public.profiles add column if not exists parent_ack boolean not null default false;
alter table public.profiles add column if not exists parent_confirmed_at timestamptz;
alter table public.profiles add column if not exists parent_token text;
create unique index if not exists profiles_parent_token_key on public.profiles (parent_token) where parent_token is not null;

create or replace function public.is_teacher()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'teacher');
$$;
revoke all on function public.is_teacher() from public, anon;
grant execute on function public.is_teacher() to authenticated;

-- Foydalanuvchi maxfiylik ustunlarini to‘g‘ridan-to‘g‘ri o‘zgartira olmaydi (faqat RPC orqali)
create or replace function public.protect_privacy_fields()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or coalesce(current_setting('eco.privacy_rpc', true), '') = '1' then
    return new;
  end if;
  new.privacy_accepted_at := old.privacy_accepted_at;
  new.parent_ack          := old.parent_ack;
  new.parent_confirmed_at := old.parent_confirmed_at;
  new.parent_token        := old.parent_token;
  return new;
end $$;
drop trigger if exists protect_privacy_fields on public.profiles;
create trigger protect_privacy_fields before update on public.profiles
  for each row execute function public.protect_privacy_fields();

-- ───────────────────────── 19.1 Xavfsizlik tuzatishlari ─────────────────────────

-- (a) Mentor faqat o‘z maktabi bilan ishlaydi (admin — hamma maktab, avvalgidek)
create or replace function public.staff_can_student(p_student uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin()
      or (public.is_staff() and p_student is distinct from auth.uid() and exists (
            select 1 from public.profiles s
             where s.id = p_student and s.school_id is not null and s.school_id = public.my_school_id()));
$$;
create or replace function public.staff_can_school(p_school bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or (public.is_staff() and p_school is not null and p_school = public.my_school_id());
$$;
revoke all on function public.staff_can_student(uuid), public.staff_can_school(bigint) from public, anon;
grant execute on function public.staff_can_student(uuid), public.staff_can_school(bigint) to authenticated;

drop policy if exists eco_profiles_staff_read on public.profiles;
create policy eco_profiles_staff_read on public.profiles for select to authenticated
  using (public.is_admin() or (public.is_staff() and school_id = public.my_school_id()));

drop policy if exists eco_chsub_staff on public.challenge_submissions;
create policy eco_chsub_staff on public.challenge_submissions for all to authenticated
  using (public.staff_can_student(student_id)) with check (public.staff_can_student(student_id));

drop policy if exists eco_rec_staff on public.recycling_submissions;
create policy eco_rec_staff on public.recycling_submissions for all to authenticated
  using (public.staff_can_school(school_id) and (student_id is null or student_id <> auth.uid() or public.is_admin()))
  with check (public.staff_can_school(school_id) and (student_id is null or student_id <> auth.uid() or public.is_admin()));

drop policy if exists eco_research_staff on public.eco_research;
create policy eco_research_staff on public.eco_research for all to authenticated
  using (public.staff_can_student(student_id)) with check (public.staff_can_student(student_id));

-- (b) Hech kim (bosh admindan tashqari) o‘z ishini o‘zi tasdiqlay olmaydi
create or replace function public.no_self_review()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_student uuid := (to_jsonb(new) ->> 'student_id')::uuid;
begin
  if auth.uid() is null or v_student is null or v_student <> auth.uid() or public.is_owner() then
    return new;
  end if;
  if new.status in ('approved', 'published')
     and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    raise exception 'O‘z ishingizni o‘zingiz tasdiqlay olmaysiz — boshqa xodim tekshirsin' using errcode = '42501';
  end if;
  return new;
end $$;
do $$
declare t text;
begin
  foreach t in array array['challenge_submissions', 'recycling_submissions', 'eco_research', 'volunteer_logs'] loop
    execute format('drop trigger if exists zz_no_self_review on public.%I', t);
    execute format('create trigger zz_no_self_review before insert or update on public.%I for each row execute function public.no_self_review()', t);
  end loop;
end $$;

-- (c) Maktabsiz foydalanuvchi boshqa maktab volontyorlarini ko‘rmasin
create or replace function public.get_volunteer_board()
returns table (student_id uuid, full_name text, hours numeric, entries bigint, points bigint)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name,
         coalesce(sum(v.approved_hours), 0),
         count(v.id),
         coalesce(sum(v.awarded_points), 0)::bigint
  from public.profiles p
  left join public.volunteer_logs v on v.student_id = p.id and v.status = 'approved'
  where p.role = 'volunteer'
    and auth.uid() is not null
    and (p.school_id = public.my_school_id() or public.is_owner())
  group by p.id, p.full_name
  order by 3 desc, 2;
$$;

-- (d) Ichki (trigger/yordamchi) funksiyalarni mehmon (anon) chaqira olmasin
do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as f, p.prorettype = 'trigger'::regtype as trg
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and (p.prorettype = 'trigger'::regtype
            or p.proname in ('game_rain_now', 'game_quiet_now', 'game_now_local', 'game_today', 'game_week_start',
                             'game_month_start', 'game_energy_left', 'game_guard', 'game_crop', 'game_rotation_ok',
                             'game_normalize', 'game_chat_check', 'game_item'))
  loop
    execute format('revoke execute on function %s from public, anon', r.f);
    if not r.trg then
      execute format('grant execute on function %s to authenticated', r.f);
    end if;
  end loop;
end $$;

-- ───────────────────────── 19.2 Bildirishnomalar ─────────────────────────
create table if not exists public.notifications (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  kind        text not null default 'system'
              check (kind in ('approved', 'rejected', 'shop', 'lesson', 'event', 'broadcast', 'system')),
  title       text not null check (char_length(title) between 1 and 140),
  body        text check (body is null or char_length(body) <= 600),
  link        text check (link is null or (char_length(link) <= 120 and link ~ '^/[A-Za-z0-9/_?=&.-]*$')),
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
create index if not exists notifications_unread_idx on public.notifications (user_id) where read_at is null;
alter table public.notifications enable row level security;
drop policy if exists notif_own_read on public.notifications;
create policy notif_own_read on public.notifications for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.notifications from anon, authenticated;

-- Ichki: bitta bildirishnoma yozish (90 kundan eskilari tozalanadi)
create or replace function public.notify(p_user uuid, p_kind text, p_title text, p_body text default null, p_link text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_user is null then return; end if;
  insert into public.notifications (user_id, kind, title, body, link)
  values (p_user, p_kind, left(p_title, 140), left(p_body, 600), p_link);
  delete from public.notifications where user_id = p_user and created_at < now() - interval '90 days';
end $$;
revoke all on function public.notify(uuid, text, text, text, text) from public, anon, authenticated;

-- Tekshiruv natijalari haqida avtomatik xabar
create or replace function public.notify_on_review()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  n jsonb := to_jsonb(new);
  o jsonb := to_jsonb(old);
  v_user uuid := (n ->> 'student_id')::uuid;
  v_status text := n ->> 'status';
  v_pts int := coalesce((n ->> 'awarded_points')::int, 0);
  v_title text;
  v_fb text := nullif(btrim(coalesce(n ->> 'reviewer_feedback', '')), '');
begin
  if v_user is null or v_status is not distinct from (o ->> 'status') then
    return new;
  end if;
  if tg_table_name = 'challenge_submissions' then
    select title into v_title from public.challenges where id = (n ->> 'challenge_id')::bigint;
    if v_status = 'approved' then
      perform public.notify(v_user, 'approved', '✅ Challenge tasdiqlandi: ' || coalesce(v_title, ''), '+' || v_pts || ' XP qo‘shildi. Barakalla!', '/challenges');
    elsif v_status = 'rejected' then
      perform public.notify(v_user, 'rejected', '❌ Challenge qabul qilinmadi: ' || coalesce(v_title, ''), 'Isbotni aniqroq qilib qayta yuboring.', '/challenges');
    end if;
  elsif tg_table_name = 'recycling_submissions' then
    if v_status = 'approved' then
      perform public.notify(v_user, 'approved', '♻️ Recycling tasdiqlandi', coalesce(n ->> 'verified_amount_kg', n ->> 'amount_kg') || ' kg · +' || v_pts || ' XP', '/recycling');
    elsif v_status = 'rejected' then
      perform public.notify(v_user, 'rejected', '❌ Recycling yozuvi rad etildi', null, '/recycling');
    end if;
  elsif tg_table_name = 'eco_research' then
    if v_status = 'published' then
      perform public.notify(v_user, 'approved', '📚 Tadqiqotingiz chop etildi: ' || coalesce(n ->> 'title', ''), coalesce(v_fb, '+' || v_pts || ' XP'), '/research');
    elsif v_status = 'rejected' then
      perform public.notify(v_user, 'rejected', '📚 Tadqiqot qaytarildi: ' || coalesce(n ->> 'title', ''), v_fb, '/research');
    end if;
  elsif tg_table_name = 'volunteer_logs' then
    if v_status = 'approved' then
      perform public.notify(v_user, 'approved', '🤝 Volontyorlik soati tasdiqlandi', coalesce(n ->> 'approved_hours', n ->> 'hours') || ' soat · ' || coalesce(n ->> 'title', ''), '/profile');
    elsif v_status = 'rejected' then
      perform public.notify(v_user, 'rejected', '🤝 Volontyorlik yozuvi rad etildi', v_fb, '/profile');
    end if;
  elsif tg_table_name = 'shop_orders' then
    if v_status = 'delivered' then
      perform public.notify(v_user, 'shop', '🎁 Mukofotingiz topshirildi: ' || coalesce(n ->> 'item_title', ''), null, '/shop');
    elsif v_status = 'rejected' then
      perform public.notify(v_user, 'shop', '🛍️ Buyurtma bekor qilindi: ' || coalesce(n ->> 'item_title', ''), 'EcoCoin hisobingizga qaytarildi.', '/shop');
    end if;
  end if;
  return new;
end $$;
do $$
declare t text;
begin
  foreach t in array array['challenge_submissions', 'recycling_submissions', 'eco_research', 'volunteer_logs', 'shop_orders'] loop
    execute format('drop trigger if exists zz_notify_review on public.%I', t);
    execute format('create trigger zz_notify_review after update on public.%I for each row execute function public.notify_on_review()', t);
  end loop;
end $$;

-- Yangi tadbir — maktab o‘quvchilariga xabar
create or replace function public.notify_on_event()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.start_date < current_date then return new; end if;
  insert into public.notifications (user_id, kind, title, body, link)
  select p.id, 'event', '📅 Yangi tadbir: ' || left(new.title, 120),
         to_char(new.start_date, 'DD.MM.YYYY') || coalesce(' · ' || left(new.location, 80), ''), '/calendar'
    from public.profiles p
   where new.school_id is null or p.school_id = new.school_id;
  return new;
end $$;
drop trigger if exists zz_notify_event on public.eco_events;
create trigger zz_notify_event after insert on public.eco_events for each row execute function public.notify_on_event();

create or replace function public.notif_list(p_limit integer default 30)
returns table (id bigint, kind text, title text, body text, link text, read_at timestamptz, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select n.id, n.kind, n.title, n.body, n.link, n.read_at, n.created_at
    from public.notifications n
   where n.user_id = auth.uid()
   order by n.created_at desc
   limit least(greatest(coalesce(p_limit, 30), 1), 100);
$$;

create or replace function public.notif_unread()
returns integer language sql stable security definer set search_path = public as $$
  select count(*)::int from public.notifications where user_id = auth.uid() and read_at is null;
$$;

create or replace function public.notif_read(p_id bigint default null)
returns void language sql security definer set search_path = public as $$
  update public.notifications set read_at = now()
   where user_id = auth.uid() and read_at is null and (p_id is null or id = p_id);
$$;

-- Xodim/sinf rahbari e'loni
create table if not exists public.notif_broadcasts (
  id         bigint generated always as identity primary key,
  sender     uuid references public.profiles(id) on delete set null,
  scope      text not null,
  school_id  bigint,
  class_name text,
  title      text not null,
  recipients integer not null default 0,
  created_at timestamptz not null default now()
);
alter table public.notif_broadcasts enable row level security;
drop policy if exists notif_bc_staff on public.notif_broadcasts;
create policy notif_bc_staff on public.notif_broadcasts for select to authenticated
  using (sender = auth.uid() or public.is_admin());
revoke insert, update, delete on public.notif_broadcasts from anon, authenticated;

create or replace function public.staff_broadcast(p_scope text, p_school bigint, p_class text, p_title text, p_body text, p_link text default null)
returns integer language plpgsql security definer set search_path = public as $$
declare
  me public.profiles;
  v_school bigint := p_school;
  v_class text := upper(btrim(coalesce(p_class, '')));
  v_title text := btrim(coalesce(p_title, ''));
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_link text := nullif(btrim(coalesce(p_link, '')), '');
  n int;
begin
  select * into me from public.profiles where id = auth.uid();
  if me.id is null or me.role not in ('admin', 'mentor', 'teacher') then
    raise exception 'Ruxsat yo‘q' using errcode = '42501';
  end if;
  if char_length(v_title) < 3 or char_length(v_title) > 120 then raise exception 'Sarlavha 3–120 belgi bo‘lsin'; end if;
  if char_length(coalesce(v_body, '')) > 500 then raise exception 'Matn 500 belgidan oshmasin'; end if;
  if v_link is not null and v_link !~ '^/[A-Za-z0-9/_?=&.-]{0,100}$' then raise exception 'Havola sayt ichidagi sahifa bo‘lsin (masalan /lessons)'; end if;
  if p_scope not in ('class', 'school', 'all') then raise exception 'Noto‘g‘ri qamrov'; end if;

  if me.role = 'teacher' then
    if p_scope <> 'class' then raise exception 'Sinf rahbari faqat o‘z sinfiga yozadi' using errcode = '42501'; end if;
    v_school := me.school_id; v_class := upper(coalesce(me.class_name, ''));
  elsif me.role = 'mentor' then
    if p_scope = 'all' then raise exception 'Ruxsat yo‘q' using errcode = '42501'; end if;
    v_school := me.school_id;
  else
    if p_scope = 'all' and not me.is_owner then raise exception 'Barcha maktablarga faqat bosh admin yozadi' using errcode = '42501'; end if;
    v_school := coalesce(v_school, me.school_id);
  end if;
  if p_scope <> 'all' and v_school is null then raise exception 'Maktab tanlanmagan'; end if;
  if p_scope = 'class' and v_class = '' then raise exception 'Sinf tanlanmagan'; end if;

  if (select count(*) from public.notif_broadcasts where sender = me.id and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'Bir soatda ko‘pi bilan 10 ta e''lon yuborish mumkin';
  end if;

  insert into public.notifications (user_id, kind, title, body, link)
  select p.id, 'broadcast', '📣 ' || v_title, v_body, v_link
    from public.profiles p
   where p.id <> me.id
     and (p_scope = 'all'
          or (p.school_id = v_school and (p_scope = 'school' or upper(coalesce(p.class_name, '')) = v_class)));
  get diagnostics n = row_count;
  insert into public.notif_broadcasts (sender, scope, school_id, class_name, title, recipients)
  values (me.id, p_scope, case when p_scope = 'all' then null else v_school end, nullif(v_class, ''), v_title, n);
  return n;
end $$;

-- ───────────────────────── 19.3 Telegram (bot alohida Edge Function'da) ─────────────────────────
create table if not exists public.telegram_links (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  chat_id    bigint not null,
  kind       text not null check (kind in ('self', 'parent')),
  created_at timestamptz not null default now(),
  primary key (user_id, chat_id)
);
create index if not exists telegram_links_chat_idx on public.telegram_links (chat_id);
create table if not exists public.telegram_codes (
  code       text primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  kind       text not null check (kind in ('self', 'parent')),
  expires_at timestamptz not null
);
alter table public.telegram_links enable row level security;
alter table public.telegram_codes enable row level security;
revoke all on public.telegram_links, public.telegram_codes from anon, authenticated;

create or replace function public.tg_new_code(p_kind text)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare v text;
begin
  if auth.uid() is null then raise exception 'Avval kiring' using errcode = '42501'; end if;
  if p_kind not in ('self', 'parent') then raise exception 'Noto‘g‘ri tur'; end if;
  if (select count(*) from public.telegram_links where user_id = auth.uid()) >= 6 then
    raise exception 'Ulangan Telegram hisoblar juda ko‘p — avval birini uzing';
  end if;
  delete from public.telegram_codes where user_id = auth.uid() and kind = p_kind;
  delete from public.telegram_codes where expires_at < now();
  v := upper(substr(encode(extensions.gen_random_bytes(9), 'hex'), 1, 12));
  insert into public.telegram_codes (code, user_id, kind, expires_at) values (v, auth.uid(), p_kind, now() + interval '15 minutes');
  return (case when p_kind = 'parent' then 'P' else 'S' end) || v;
end $$;

create or replace function public.tg_status()
returns table (self_linked boolean, parents integer)
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.telegram_links where user_id = auth.uid() and kind = 'self'),
         (select count(*)::int from public.telegram_links where user_id = auth.uid() and kind = 'parent');
$$;

create or replace function public.tg_unlink(p_kind text)
returns void language sql security definer set search_path = public as $$
  delete from public.telegram_links where user_id = auth.uid() and kind = p_kind;
$$;

-- Faqat bot (service_role) chaqiradi
create or replace function public.tg_link_complete(p_code text, p_chat bigint)
returns text language plpgsql security definer set search_path = public as $$
declare
  c public.telegram_codes;
  v_name text;
  v_code text := upper(btrim(coalesce(p_code, '')));
begin
  if v_code !~ '^[SP][0-9A-F]{12}$' then return 'bad'; end if;
  select * into c from public.telegram_codes
   where code = substr(v_code, 2) and kind = case when left(v_code, 1) = 'P' then 'parent' else 'self' end
     and expires_at > now()
   for update;
  if c.code is null then return 'expired'; end if;
  delete from public.telegram_codes where code = c.code;
  insert into public.telegram_links (user_id, chat_id, kind) values (c.user_id, p_chat, c.kind)
  on conflict (user_id, chat_id) do update set kind = excluded.kind;
  select split_part(coalesce(full_name, ''), ' ', 1) into v_name from public.profiles where id = c.user_id;
  return c.kind || ':' || coalesce(v_name, '');
end $$;

create or replace function public.tg_unlink_chat(p_chat bigint)
returns integer language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from public.telegram_links where chat_id = p_chat;
  get diagnostics n = row_count;
  return n;
end $$;

-- ───────────────────────── 19.4 Eko-darslar va testlar ─────────────────────────
create table if not exists public.eco_lessons (
  id          bigint generated always as identity primary key,
  title       text not null check (char_length(btrim(title)) between 3 and 120),
  emoji       text not null default '🌱' check (char_length(emoji) <= 16),
  category    text not null default 'Umumiy' check (char_length(category) <= 40),
  summary     text not null default '' check (char_length(summary) <= 300),
  body        text not null default '' check (char_length(body) <= 8000),
  minutes     smallint not null default 3 check (minutes between 1 and 30),
  xp          integer not null default 20 check (xp between 5 and 100),
  sort_order  integer not null default 0,
  published   boolean not null default true,
  created_at  timestamptz not null default now()
);
create table if not exists public.eco_quiz_questions (
  id          bigint generated always as identity primary key,
  lesson_id   bigint not null references public.eco_lessons(id) on delete cascade,
  question    text not null check (char_length(btrim(question)) between 3 and 300),
  options     text[] not null check (array_length(options, 1) between 2 and 5),
  correct     smallint not null check (correct >= 0),
  explain     text check (explain is null or char_length(explain) <= 400),
  sort_order  integer not null default 0,
  check (correct < array_length(options, 1))
);
create index if not exists eco_quiz_lesson_idx on public.eco_quiz_questions (lesson_id, sort_order, id);
create table if not exists public.eco_lesson_progress (
  student_id      uuid not null references public.profiles(id) on delete cascade,
  lesson_id       bigint not null references public.eco_lessons(id) on delete cascade,
  attempts        integer not null default 0,
  best_score      integer not null default 0,
  total           integer not null default 0,
  passed_at       timestamptz,
  xp_awarded      integer not null default 0,
  last_attempt_at timestamptz,
  primary key (student_id, lesson_id)
);
create index if not exists eco_lesson_progress_passed_idx on public.eco_lesson_progress (passed_at) where passed_at is not null;

-- Variant matnlari uzunligini tekshirish
create or replace function public.check_quiz_options()
returns trigger language plpgsql as $$
begin
  if exists (select 1 from unnest(new.options) o where o is null or char_length(btrim(o)) = 0 or char_length(o) > 150) then
    raise exception 'Har bir variant 1–150 belgi bo‘lsin';
  end if;
  return new;
end $$;
drop trigger if exists check_quiz_options on public.eco_quiz_questions;
create trigger check_quiz_options before insert or update on public.eco_quiz_questions
  for each row execute function public.check_quiz_options();

alter table public.eco_lessons enable row level security;
alter table public.eco_quiz_questions enable row level security;
alter table public.eco_lesson_progress enable row level security;
drop policy if exists lessons_read on public.eco_lessons;
create policy lessons_read on public.eco_lessons for select to authenticated using (published or public.is_admin());
drop policy if exists lessons_admin on public.eco_lessons;
create policy lessons_admin on public.eco_lessons for all to authenticated using (public.is_admin()) with check (public.is_admin());
-- Savollar (to‘g‘ri javob bilan) faqat adminga; o‘quvchi RPC orqali javobsiz oladi
drop policy if exists quiz_admin on public.eco_quiz_questions;
create policy quiz_admin on public.eco_quiz_questions for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists lesson_progress_read on public.eco_lesson_progress;
create policy lesson_progress_read on public.eco_lesson_progress for select to authenticated
  using (student_id = auth.uid() or public.is_admin());
revoke insert, update, delete on public.eco_lesson_progress from anon, authenticated;

create or replace function public.lessons_list()
returns table (id bigint, title text, emoji text, category text, summary text, minutes smallint, xp integer,
               questions integer, attempts integer, best_score integer, passed boolean)
language sql stable security definer set search_path = public as $$
  select l.id, l.title, l.emoji, l.category, l.summary, l.minutes, l.xp,
         (select count(*)::int from public.eco_quiz_questions q where q.lesson_id = l.id),
         coalesce(p.attempts, 0), coalesce(p.best_score, 0), p.passed_at is not null
    from public.eco_lessons l
    left join public.eco_lesson_progress p on p.lesson_id = l.id and p.student_id = auth.uid()
   where auth.uid() is not null and l.published
   order by l.sort_order, l.id;
$$;

create or replace function public.lesson_get(p_id bigint)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when auth.uid() is null then null else (
    select jsonb_build_object(
      'id', l.id, 'title', l.title, 'emoji', l.emoji, 'category', l.category, 'summary', l.summary,
      'body', l.body, 'minutes', l.minutes, 'xp', l.xp,
      'passed', exists (select 1 from public.eco_lesson_progress p where p.lesson_id = l.id and p.student_id = auth.uid() and p.passed_at is not null),
      'attempts', coalesce((select p.attempts from public.eco_lesson_progress p where p.lesson_id = l.id and p.student_id = auth.uid()), 0),
      'questions', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'question', q.question, 'options', to_jsonb(q.options)) order by q.sort_order, q.id)
                               from public.eco_quiz_questions q where q.lesson_id = l.id), '[]'::jsonb))
      from public.eco_lessons l where l.id = p_id and (l.published or public.is_admin()))
  end;
$$;

-- Test topshirish: ball serverda hisoblanadi; XP faqat birinchi muvaffaqiyatda (80%+)
create or replace function public.lesson_submit(p_id bigint, p_answers integer[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  l public.eco_lessons;
  pr public.eco_lesson_progress;
  qs public.eco_quiz_questions[];
  q public.eco_quiz_questions;
  n int;
  i int;
  score int := 0;
  passed boolean;
  first_pass boolean := false;
  v_xp int := 0;
  res jsonb := '[]'::jsonb;
  ans int;
begin
  if auth.uid() is null then raise exception 'Avval kiring' using errcode = '42501'; end if;
  select * into l from public.eco_lessons where id = p_id and published;
  if l.id is null then raise exception 'Dars topilmadi'; end if;
  select array_agg(x order by x.sort_order, x.id) into qs from public.eco_quiz_questions x where x.lesson_id = p_id;
  n := coalesce(array_length(qs, 1), 0);
  if n = 0 then raise exception 'Bu darsda test yo‘q'; end if;
  if p_answers is null or coalesce(array_length(p_answers, 1), 0) <> n then
    raise exception 'Barcha savollarga javob bering';
  end if;

  insert into public.eco_lesson_progress (student_id, lesson_id) values (auth.uid(), p_id)
  on conflict do nothing;
  select * into pr from public.eco_lesson_progress where student_id = auth.uid() and lesson_id = p_id for update;
  if pr.last_attempt_at is not null and pr.last_attempt_at > now() - interval '20 seconds' then
    raise exception 'Biroz kuting — keyingi urinish 20 soniyadan keyin';
  end if;
  if pr.attempts >= 30 then raise exception 'Urinishlar soni tugadi'; end if;

  for i in 1..n loop
    q := qs[i];
    ans := p_answers[i];
    if ans = q.correct then score := score + 1; end if;
  end loop;
  passed := score * 100 >= n * 80;

  if passed and pr.passed_at is null then
    first_pass := true;
    -- 1-urinishda to‘liq XP, 2-da 75%, keyin 50%
    v_xp := greatest(1, round(l.xp * case when pr.attempts = 0 then 1.0 when pr.attempts = 1 then 0.75 else 0.5 end))::int;
    perform set_config('eco.points_sync', '1', true);
    update public.profiles set points = points + v_xp where id = auth.uid();
    perform set_config('eco.points_sync', '', true);
    perform public.notify(auth.uid(), 'lesson', '📖 Dars tugatildi: ' || l.title, '+' || v_xp || ' XP · ' || score || '/' || n || ' to‘g‘ri', '/lessons');
  end if;

  update public.eco_lesson_progress
     set attempts = attempts + 1,
         best_score = greatest(best_score, score),
         total = n,
         last_attempt_at = now(),
         passed_at = case when first_pass then now() else passed_at end,
         xp_awarded = xp_awarded + v_xp
   where student_id = auth.uid() and lesson_id = p_id;

  -- O‘tgan bo‘lsa — to‘liq tahlil; o‘tmagan bo‘lsa — faqat qaysi biri xato (to‘g‘ri javob ochilmaydi)
  for i in 1..n loop
    q := qs[i];
    if passed or pr.passed_at is not null then
      res := res || jsonb_build_object('id', q.id, 'ok', p_answers[i] = q.correct, 'right', q.correct, 'explain', q.explain);
    else
      res := res || jsonb_build_object('id', q.id, 'ok', p_answers[i] = q.correct);
    end if;
  end loop;

  return jsonb_build_object('score', score, 'total', n, 'passed', passed, 'xp', v_xp, 'first_pass', first_pass, 'results', res);
end $$;

-- ───────────────────────── 19.5b XP davr bo‘yicha (reyting, hisobot uchun) ─────────────────────────
create or replace function public.xp_since(p_from timestamptz)
returns table (student_id uuid, xp bigint)
language sql stable security definer set search_path = public as $$
  select x.student_id, sum(x.pts)::bigint
    from (
      select c.student_id, c.awarded_points pts from public.challenge_submissions c
       where c.status = 'approved' and coalesce(c.reviewed_at, c.submitted_at) >= p_from
      union all
      select r.student_id, r.awarded_points from public.recycling_submissions r
       where r.status = 'approved' and r.student_id is not null and coalesce(r.reviewed_at, r.submitted_at) >= p_from
      union all
      select e.student_id, e.awarded_points from public.eco_research e
       where e.status = 'published' and coalesce(e.reviewed_at, e.submitted_at) >= p_from
      union all
      select v.student_id, v.awarded_points from public.volunteer_logs v
       where v.status = 'approved' and coalesce(v.reviewed_at, v.submitted_at) >= p_from
      union all
      select l.student_id, l.xp_awarded from public.eco_lesson_progress l
       where l.passed_at is not null and l.passed_at >= p_from
    ) x
   group by x.student_id;
$$;

-- ───────────────────────── 19.6 Maxfiylik va ota-ona ─────────────────────────
create or replace function public.accept_privacy(p_parent boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Avval kiring' using errcode = '42501'; end if;
  perform set_config('eco.privacy_rpc', '1', true);
  update public.profiles
     set privacy_accepted_at = coalesce(privacy_accepted_at, now()),
         parent_ack = parent_ack or coalesce(p_parent, false)
   where id = auth.uid();
  perform set_config('eco.privacy_rpc', '', true);
end $$;

create or replace function public.my_privacy()
returns table (privacy_accepted_at timestamptz, parent_ack boolean, parent_confirmed_at timestamptz, has_parent_link boolean)
language sql stable security definer set search_path = public as $$
  select privacy_accepted_at, parent_ack, parent_confirmed_at, parent_token is not null
    from public.profiles where id = auth.uid();
$$;

-- Ota-ona havolasi (o‘quvchi o‘zi yaratadi/yangilaydi). Eski havola darhol ishlamay qoladi.
create or replace function public.parent_link_token()
returns text language plpgsql security definer set search_path = public, extensions as $$
declare v text;
begin
  if auth.uid() is null then raise exception 'Avval kiring' using errcode = '42501'; end if;
  v := encode(extensions.gen_random_bytes(16), 'hex');
  perform set_config('eco.privacy_rpc', '1', true);
  update public.profiles set parent_token = v where id = auth.uid();
  perform set_config('eco.privacy_rpc', '', true);
  return v;
end $$;

create or replace function public.parent_link_revoke()
returns void language plpgsql security definer set search_path = public as $$
begin
  perform set_config('eco.privacy_rpc', '1', true);
  update public.profiles set parent_token = null where id = auth.uid();
  perform set_config('eco.privacy_rpc', '', true);
  delete from public.telegram_links where user_id = auth.uid() and kind = 'parent';
end $$;

-- Ichki: bitta o‘quvchining haftalik hisoboti
create or replace function public.student_week_report(p_user uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  with w as (select (date_trunc('day', now() at time zone 'Asia/Tashkent') - interval '6 days') at time zone 'Asia/Tashkent' as since),
       p as (select pr.*, s.name as school_name from public.profiles pr left join public.schools s on s.id = pr.school_id where pr.id = p_user)
  select jsonb_build_object(
    'name', split_part(coalesce(p.full_name, ''), ' ', 1),
    'class_name', p.class_name,
    'school', p.school_name,
    'points', p.points,
    'week_xp', coalesce((select x.xp from public.xp_since((select since from w)) x where x.student_id = p_user), 0),
    'challenges', (select count(*) from public.challenge_submissions c where c.student_id = p_user and c.status = 'approved' and coalesce(c.reviewed_at, c.submitted_at) >= (select since from w)),
    'recycling_kg', (select coalesce(sum(coalesce(r.verified_amount_kg, r.amount_kg)), 0) from public.recycling_submissions r where r.student_id = p_user and r.status = 'approved' and coalesce(r.reviewed_at, r.submitted_at) >= (select since from w)),
    'lessons', (select count(*) from public.eco_lesson_progress l where l.student_id = p_user and l.passed_at >= (select since from w)),
    'volunteer_hours', (select coalesce(sum(v.approved_hours), 0) from public.volunteer_logs v where v.student_id = p_user and v.status = 'approved' and coalesce(v.reviewed_at, v.submitted_at) >= (select since from w)),
    'game_minutes', (select coalesce(sum(g.minutes), 0) from public.game_playtime g where g.student_id = p_user and g.day >= (now() at time zone 'Asia/Tashkent')::date - 6),
    'late_minutes', (select coalesce(sum(g.late_minutes), 0) from public.game_playtime g where g.student_id = p_user and g.day >= (now() at time zone 'Asia/Tashkent')::date - 6),
    'days', (select coalesce(jsonb_agg(jsonb_build_object('day', g.day, 'minutes', g.minutes) order by g.day), '[]'::jsonb)
               from public.game_playtime g where g.student_id = p_user and g.day >= (now() at time zone 'Asia/Tashkent')::date - 6),
    'parent_confirmed', p.parent_confirmed_at is not null
  ) from p;
$$;
revoke all on function public.student_week_report(uuid) from public, anon, authenticated;

-- Ota-ona sahifasi (kirishsiz, maxfiy havola orqali)
create or replace function public.parent_report(p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_id uuid;
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{32}$' then return null; end if;
  select id into v_id from public.profiles where parent_token = p_token;
  if v_id is null then return null; end if;
  return public.student_week_report(v_id);
end $$;

create or replace function public.parent_confirm(p_token text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{32}$' then return false; end if;
  perform set_config('eco.privacy_rpc', '1', true);
  update public.profiles set parent_confirmed_at = coalesce(parent_confirmed_at, now()) where parent_token = p_token;
  perform set_config('eco.privacy_rpc', '', true);
  return found;
end $$;

-- Haftalik hisobot (faqat bot — service_role)
create or replace function public.weekly_report_batch()
returns table (chat_id bigint, report jsonb)
language sql stable security definer set search_path = public as $$
  select t.chat_id, public.student_week_report(t.user_id)
    from public.telegram_links t where t.kind = 'parent';
$$;

-- O‘z ma’lumotlarini yuklab olish
create or replace function public.my_data_export()
returns jsonb language sql stable security definer set search_path = public as $$
  select case when auth.uid() is null then null else jsonb_build_object(
    'exported_at', now(),
    'profile', (select to_jsonb(p) - 'parent_token' from public.profiles p where p.id = auth.uid()),
    'challenge_submissions', coalesce((select jsonb_agg(to_jsonb(c)) from public.challenge_submissions c where c.student_id = auth.uid()), '[]'),
    'recycling_submissions', coalesce((select jsonb_agg(to_jsonb(r)) from public.recycling_submissions r where r.student_id = auth.uid()), '[]'),
    'eco_research', coalesce((select jsonb_agg(to_jsonb(e)) from public.eco_research e where e.student_id = auth.uid()), '[]'),
    'volunteer_logs', coalesce((select jsonb_agg(to_jsonb(v)) from public.volunteer_logs v where v.student_id = auth.uid()), '[]'),
    'shop_orders', coalesce((select jsonb_agg(to_jsonb(o)) from public.shop_orders o where o.student_id = auth.uid()), '[]'),
    'lessons', coalesce((select jsonb_agg(to_jsonb(l)) from public.eco_lesson_progress l where l.student_id = auth.uid()), '[]'),
    'notifications', coalesce((select jsonb_agg(to_jsonb(n)) from public.notifications n where n.user_id = auth.uid()), '[]'),
    'game_chat', coalesce((select jsonb_agg(jsonb_build_object('text', g.text, 'at', g.created_at)) from public.game_chat g where g.author = auth.uid()), '[]'),
    'game_playtime', coalesce((select jsonb_agg(to_jsonb(g)) from public.game_playtime g where g.student_id = auth.uid()), '[]')
  ) end;
$$;

-- Ma’lumotni o‘chirish so‘rovi
create table if not exists public.data_requests (
  id          bigint generated always as identity primary key,
  user_id     uuid references public.profiles(id) on delete set null,
  user_label  text,
  kind        text not null default 'delete' check (kind in ('delete', 'correct')),
  note        text check (note is null or char_length(note) <= 500),
  status      text not null default 'pending' check (status in ('pending', 'done', 'rejected')),
  created_at  timestamptz not null default now(),
  handled_at  timestamptz,
  handled_by  uuid references public.profiles(id) on delete set null
);
alter table public.data_requests enable row level security;
drop policy if exists data_req_own on public.data_requests;
create policy data_req_own on public.data_requests for select to authenticated using (user_id = auth.uid() or public.is_admin());
drop policy if exists data_req_admin on public.data_requests;
create policy data_req_admin on public.data_requests for update to authenticated using (public.is_admin()) with check (public.is_admin());
revoke insert, delete on public.data_requests from anon, authenticated;

create or replace function public.request_data_change(p_kind text, p_note text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Avval kiring' using errcode = '42501'; end if;
  if p_kind not in ('delete', 'correct') then raise exception 'Noto‘g‘ri tur'; end if;
  if exists (select 1 from public.data_requests where user_id = auth.uid() and status = 'pending' and kind = p_kind) then
    raise exception 'So‘rovingiz allaqachon ko‘rib chiqilmoqda';
  end if;
  insert into public.data_requests (user_id, user_label, kind, note)
  select auth.uid(), coalesce(full_name, '') || coalesce(' · ' || class_name, '') || coalesce(' · @' || username, ''), p_kind, left(nullif(btrim(p_note), ''), 500)
    from public.profiles where id = auth.uid();
end $$;

-- Foydalanuvchini butunlay o‘chirish (faqat bosh admin). Barcha bog‘liq ma’lumotlar kaskad o‘chadi.
create or replace function public.owner_delete_user(p_user uuid)
returns void language plpgsql security definer set search_path = public, auth as $$
declare t public.profiles;
begin
  if not public.is_owner() then raise exception 'Faqat bosh admin' using errcode = '42501'; end if;
  select * into t from public.profiles where id = p_user;
  if t.id is null then raise exception 'Foydalanuvchi topilmadi'; end if;
  if t.is_owner or p_user = auth.uid() then raise exception 'Bosh adminni o‘chirib bo‘lmaydi' using errcode = '42501'; end if;
  perform public.audit_write('DELETE', 'profiles', p_user::text, jsonb_build_object('_label', t.full_name, 'username', t.username, 'reason', 'data_request'), null);
  update public.data_requests set status = 'done', handled_at = now(), handled_by = auth.uid(), user_id = null
   where user_id = p_user and status = 'pending';
  delete from auth.users where id = p_user;
end $$;

-- ───────────────────────── 19.7 Sinf rahbari paneli ─────────────────────────
create or replace function public.teacher_overview(p_school bigint default null, p_class text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  me public.profiles;
  v_school bigint;
  v_class text;
  v_week timestamptz := (date_trunc('day', now() at time zone 'Asia/Tashkent') - interval '6 days') at time zone 'Asia/Tashkent';
  v_day0 date := (now() at time zone 'Asia/Tashkent')::date - 6;
begin
  select * into me from public.profiles where id = auth.uid();
  if me.id is null or me.role not in ('teacher', 'admin', 'mentor') then
    raise exception 'Ruxsat yo‘q' using errcode = '42501';
  end if;
  if me.role = 'teacher' then
    v_school := me.school_id; v_class := upper(coalesce(me.class_name, ''));
  elsif me.role = 'mentor' then
    v_school := me.school_id; v_class := upper(coalesce(p_class, ''));
  else
    v_school := coalesce(p_school, me.school_id); v_class := upper(coalesce(p_class, ''));
  end if;
  if v_school is null or v_class = '' then
    return jsonb_build_object('school_id', v_school, 'class_name', nullif(v_class, ''), 'students', '[]'::jsonb,
      'classes', coalesce((select jsonb_agg(c.class_name order by c.class_name) from public.school_classes c where c.school_id = v_school), '[]'::jsonb));
  end if;

  return jsonb_build_object(
    'school_id', v_school,
    'school', (select name from public.schools where id = v_school),
    'class_name', v_class,
    'classes', case when me.role = 'teacher' then '[]'::jsonb else
                 coalesce((select jsonb_agg(c.class_name order by c.class_name) from public.school_classes c where c.school_id = v_school), '[]'::jsonb) end,
    'pending', (select count(*) from public.challenge_submissions c join public.profiles s on s.id = c.student_id
                 where c.status = 'pending' and s.school_id = v_school and upper(coalesce(s.class_name, '')) = v_class),
    'students', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'full_name', s.full_name, 'role', s.role, 'points', s.points,
        'week_xp', coalesce(x.xp, 0),
        'challenges_week', (select count(*) from public.challenge_submissions c where c.student_id = s.id and c.status = 'approved' and coalesce(c.reviewed_at, c.submitted_at) >= v_week),
        'lessons', (select count(*) from public.eco_lesson_progress l where l.student_id = s.id and l.passed_at is not null),
        'recycling_kg', (select coalesce(sum(coalesce(r.verified_amount_kg, r.amount_kg)), 0) from public.recycling_submissions r where r.student_id = s.id and r.status = 'approved'),
        'game_minutes_week', (select coalesce(sum(g.minutes), 0) from public.game_playtime g where g.student_id = s.id and g.day >= v_day0),
        'late_minutes_week', (select coalesce(sum(g.late_minutes), 0) from public.game_playtime g where g.student_id = s.id and g.day >= v_day0),
        'last_seen', (select gp.last_seen from public.game_players gp where gp.student_id = s.id),
        'privacy_ok', s.privacy_accepted_at is not null,
        'parent_ok', s.parent_confirmed_at is not null
      ) order by s.points desc, s.full_name)
        from public.profiles s
        left join public.xp_since(v_week) x on x.student_id = s.id
       where s.school_id = v_school and upper(coalesce(s.class_name, '')) = v_class
         and s.role in ('student', 'volunteer')), '[]'::jsonb)
  );
end $$;

-- ───────────────────────── 19.8 Maktablararo liga ─────────────────────────
create or replace function public.school_league(p_period text default 'month')
returns table (school_id bigint, name text, students integer, active integer, xp bigint, score numeric,
               recycling_kg numeric, lessons integer, is_mine boolean)
language sql stable security definer set search_path = public as $$
  with since as (
    select case p_period
             when 'week'  then (date_trunc('day', now() at time zone 'Asia/Tashkent') - interval '6 days') at time zone 'Asia/Tashkent'
             when 'month' then date_trunc('month', now() at time zone 'Asia/Tashkent') at time zone 'Asia/Tashkent'
             else '-infinity'::timestamptz end as t
  ),
  xp as (select x.student_id, x.xp from public.xp_since((select t from since)) x),
  st as (
    select p.school_id, count(*)::int n,
           count(*) filter (where coalesce(xp.xp, 0) > 0)::int active,
           coalesce(sum(xp.xp), 0)::bigint xp
      from public.profiles p left join xp on xp.student_id = p.id
     where p.role in ('student', 'volunteer') and p.school_id is not null
     group by p.school_id
  ),
  rec as (
    select r.school_id, sum(coalesce(r.verified_amount_kg, r.amount_kg)) kg
      from public.recycling_submissions r
     where r.status = 'approved' and coalesce(r.reviewed_at, r.submitted_at) >= (select t from since)
     group by r.school_id
  ),
  les as (
    select p.school_id, count(*)::int n from public.eco_lesson_progress l join public.profiles p on p.id = l.student_id
     where l.passed_at >= (select t from since) group by p.school_id
  )
  select s.id, s.name, coalesce(st.n, 0), coalesce(st.active, 0), coalesce(st.xp, 0),
         round(coalesce(st.xp, 0)::numeric / greatest(coalesce(st.n, 0), 10), 1),
         round(coalesce(rec.kg, 0), 1), coalesce(les.n, 0), s.id = public.my_school_id()
    from public.schools s
    left join st on st.school_id = s.id
    left join rec on rec.school_id = s.id
    left join les on les.school_id = s.id
   where auth.uid() is not null
   order by 6 desc, 5 desc, 2;
$$;

-- ───────────────────────── 19.9 Sayt xatolari jurnali ─────────────────────────
create table if not exists public.client_errors (
  id        bigint generated always as identity primary key,
  fp        text not null,
  day       date not null default current_date,
  message   text not null,
  stack     text,
  path      text,
  ua        text,
  user_id   uuid,
  count     integer not null default 1,
  first_at  timestamptz not null default now(),
  last_at   timestamptz not null default now(),
  unique (fp, day)
);
alter table public.client_errors enable row level security;
drop policy if exists client_errors_admin_read on public.client_errors;
create policy client_errors_admin_read on public.client_errors for select to authenticated using (public.is_admin());
drop policy if exists client_errors_admin_del on public.client_errors;
create policy client_errors_admin_del on public.client_errors for delete to authenticated using (public.is_admin());
revoke insert, update on public.client_errors from anon, authenticated;

create or replace function public.log_client_error(p_message text, p_stack text, p_path text, p_ua text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_msg text := left(btrim(coalesce(p_message, '')), 300);
  v_stack text := left(coalesce(p_stack, ''), 2000);
  -- So‘rov parametrlari (masalan, ota-ona tokeni) hech qachon saqlanmaydi
  v_path text := left(split_part(split_part(coalesce(p_path, ''), '?', 1), '#', 1), 200);
  v_fp text;
begin
  if v_msg = '' then return; end if;
  v_fp := md5(v_msg || '|' || split_part(v_stack, E'\n', 2) || '|' || v_path);
  update public.client_errors set count = least(count + 1, 1000000), last_at = now()
   where fp = v_fp and day = current_date;
  if found then return; end if;
  -- Kuniga ko‘pi bilan 300 xil xato (spamdan himoya)
  if (select count(*) from public.client_errors where day = current_date) >= 300 then return; end if;
  insert into public.client_errors (fp, message, stack, path, ua, user_id)
  values (v_fp, v_msg, nullif(v_stack, ''), v_path, left(coalesce(p_ua, ''), 200), auth.uid())
  on conflict (fp, day) do update set count = public.client_errors.count + 1, last_at = now();
  delete from public.client_errors where day < current_date - 30;
end $$;

-- ───────────────────────── 19.10 Ruxsatlar ─────────────────────────
do $$
declare f text;
begin
  foreach f in array array[
    'notif_list(integer)', 'notif_unread()', 'notif_read(bigint)', 'staff_broadcast(text, bigint, text, text, text, text)',
    'tg_new_code(text)', 'tg_status()', 'tg_unlink(text)',
    'lessons_list()', 'lesson_get(bigint)', 'lesson_submit(bigint, integer[])',
    'accept_privacy(boolean)', 'my_privacy()', 'parent_link_token()', 'parent_link_revoke()',
    'my_data_export()', 'request_data_change(text, text)', 'owner_delete_user(uuid)',
    'teacher_overview(bigint, text)', 'school_league(text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  -- Kirishsiz (ota-ona sahifasi, xatolar jurnali)
  foreach f in array array['parent_report(text)', 'parent_confirm(text)', 'log_client_error(text, text, text, text)'] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
  -- Faqat server (Telegram bot) — service_role
  foreach f in array array['tg_link_complete(text, bigint)', 'tg_unlink_chat(bigint)', 'weekly_report_batch()', 'xp_since(timestamptz)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    if exists (select 1 from pg_roles where rolname = 'service_role') then
      execute format('grant execute on function public.%s to service_role', f);
    end if;
  end loop;
end $$;

-- Xodim amallari jurnalga yozilsin
do $$
declare t text;
begin
  if exists (select 1 from pg_proc where proname = 'audit_row') then
    foreach t in array array['eco_lessons', 'eco_quiz_questions', 'data_requests'] loop
      execute format('drop trigger if exists zz_audit on public.%I', t);
      execute format('create trigger zz_audit after insert or update or delete on public.%I for each row execute function public.audit_row()', t);
    end loop;
  end if;
end $$;

-- ───────────────────────── 19.11 Namuna darslar (faqat jadval bo‘sh bo‘lsa) ─────────────────────────
do $$
declare
  lid bigint;
begin
  if exists (select 1 from public.eco_lessons) then return; end if;

  insert into public.eco_lessons (title, emoji, category, summary, body, minutes, xp, sort_order) values (
    'Plastik qayerga ketadi?', '🧴', 'Chiqindilar',
    'Bir martalik plastik tabiatda yuzlab yil yo‘qolmaydi. Uni qanday kamaytirish mumkin?',
    $b$Plastik — arzon va qulay, lekin u tabiatda deyarli parchalanmaydi. Oddiy plastik butilka yerda yoki suvda 400 yildan ko‘proq saqlanishi mumkin.

Vaqt o‘tishi bilan plastik mayda bo‘laklarga — mikroplastikka aylanadi. Ular suvga, tuproqqa va hatto baliqlar orqali ovqatimizga tushadi.

Eng yaxshi yechim — «3R» qoidasi:
• Reduce (kamaytir) — bir martalik idish, paket va trubochkadan voz kech.
• Reuse (qayta ishlat) — o‘z suv idishing va matoli sumkangni olib yur.
• Recycle (qayta ishla) — plastikni alohida yig‘ib, qabul punktiga topshir.

Butilkadagi uchburchak belgi ichidagi raqam plastik turini bildiradi: 1 (PET) va 2 (HDPE) eng oson qayta ishlanadi.

Kichik qadam: bugun bitta bir martalik narsadan voz kech!$b$, 3, 20, 1)
  returning id into lid;
  insert into public.eco_quiz_questions (lesson_id, question, options, correct, explain, sort_order) values
    (lid, 'Plastik butilka tabiatda taxminan qancha vaqt saqlanadi?', array['1–2 yil', '10 yil', '400 yildan ko‘p', '1 oy'], 2, 'Plastik juda sekin parchalanadi — yuzlab yil.', 1),
    (lid, 'Mikroplastik nima?', array['Plastikning mayda bo‘laklari', 'Yangi turdagi qog‘oz', 'Organik o‘g‘it', 'Shisha turi'], 0, 'Katta plastik vaqt o‘tib mayda zarrachalarga bo‘linadi.', 2),
    (lid, '«3R» ichida eng birinchi va eng muhim qadam qaysi?', array['Recycle — qayta ishlash', 'Reduce — kamaytirish', 'Reuse — qayta ishlatish', 'Hammasi bir xil'], 1, 'Chiqindi umuman paydo bo‘lmasa — eng yaxshisi.', 3),
    (lid, 'Qaysi raqamli plastik eng oson qayta ishlanadi?', array['7', '3', '1 (PET)', '6'], 2, 'PET (1) va HDPE (2) eng ko‘p qayta ishlanadi.', 4),
    (lid, 'Qaysi odat plastikni eng ko‘p kamaytiradi?', array['Har kuni yangi butilka olish', 'O‘z suv idishingni olib yurish', 'Paketni yerga tashlash', 'Plastikni yoqish'], 1, 'Qayta ishlatiladigan idish yuzlab butilkani tejaydi.', 5);

  insert into public.eco_lessons (title, emoji, category, summary, body, minutes, xp, sort_order) values (
    'Suvni asraymiz', '💧', 'Suv',
    'O‘zbekiston suv tanqis hududda joylashgan. Har bir tomchi muhim.',
    $b$Yer yuzidagi suvning faqat taxminan 2,5 foizi chuchuk suv, uning katta qismi esa muzliklarda. Ichish uchun yaroqli suv juda kam.

O‘zbekiston quruq iqlimli hudud. Orol dengizining qurishi — suvdan noto‘g‘ri foydalanishning og‘ir oqibati.

Uyda suv tejash yo‘llari:
• Tish yuvayotganda jo‘mrakni yop — daqiqasiga 6 litrgacha tejaysan.
• Vannadan ko‘ra qisqa dush yaxshiroq.
• Oqayotgan jo‘mrakni darhol tuzattir — sutkasiga o‘nlab litr isrof bo‘ladi.
• Sabzavot yuvilgan suvni gullarga quy.

Bog‘ va ekinlarni ertalab yoki kechqurun sug‘or — kunduzi suv tez bug‘lanib ketadi.$b$, 3, 20, 2)
  returning id into lid;
  insert into public.eco_quiz_questions (lesson_id, question, options, correct, explain, sort_order) values
    (lid, 'Yerdagi suvning qancha qismi chuchuk suv?', array['Yarmi', 'Taxminan 2,5%', '30%', '90%'], 1, 'Suvning asosiy qismi sho‘r okean suvi.', 1),
    (lid, 'Tish yuvayotganda jo‘mrakni yopsang, daqiqasiga taxminan qancha suv tejaladi?', array['6 litrgacha', '100 ml', '50 litr', 'Hech qancha'], 0, 'Ochiq jo‘mrakdan daqiqasiga bir necha litr oqadi.', 2),
    (lid, 'Qaysi biri suvni ko‘proq tejaydi?', array['To‘la vanna', 'Qisqa dush', 'Ikki marta vanna', 'Jo‘mrakni ochiq qoldirish'], 1, 'Qisqa dush vannaga qaraganda ancha kam suv sarflaydi.', 3),
    (lid, 'Ekinlarni qachon sug‘orish yaxshiroq?', array['Peshinda', 'Ertalab yoki kechqurun', 'Faqat yomg‘irda', 'Farqi yo‘q'], 1, 'Salqin vaqtda suv kamroq bug‘lanadi.', 4),
    (lid, 'Orol dengizining qurishiga asosiy sabab nima?', array['Zilzila', 'Daryo suvlarining haddan ziyod sug‘orishga olinishi', 'Ko‘p yomg‘ir', 'Baliqlar'], 1, 'Amudaryo va Sirdaryo suvi ko‘p yillar sug‘orishga sarflandi.', 5);

  insert into public.eco_lessons (title, emoji, category, summary, body, minutes, xp, sort_order) values (
    'Energiyani tejash sirlari', '💡', 'Energiya',
    'Elektr energiyasi qayerdan keladi va uni qanday tejash mumkin?',
    $b$Elektrning katta qismi hali ham gaz va ko‘mir yoqib olinadi. Bu havoga karbonat angidrid (CO₂) chiqaradi va iqlim o‘zgarishini tezlashtiradi.

Quyosh, shamol va suv — qayta tiklanadigan energiya manbalari. Ular tugamaydi va havoni ifloslantirmaydi.

Har kim qila oladigan ishlar:
• Xonadan chiqayotganda chiroqni o‘chir.
• Oddiy lampochka o‘rniga LED ishlat — u 5–8 barobar kam tok sarflaydi.
• Zaryadlovchini ishlatmayotganda rozetkadan sug‘urib qo‘y.
• Kunduzi parda ochib, tabiiy yorug‘likdan foydalan.

Maktabda: tanaffusda sinf chiroqlarini o‘chirish odat qilinsa, yiliga katta miqdorda tok tejaladi.$b$, 3, 20, 3)
  returning id into lid;
  insert into public.eco_quiz_questions (lesson_id, question, options, correct, explain, sort_order) values
    (lid, 'Qaysi biri qayta tiklanadigan energiya manbai?', array['Ko‘mir', 'Quyosh', 'Neft', 'Tabiiy gaz'], 1, 'Quyosh energiyasi tugamaydi.', 1),
    (lid, 'LED lampochka oddiy lampochkaga nisbatan qanday?', array['Ko‘proq tok sarflaydi', 'Ancha kam tok sarflaydi', 'Bir xil', 'Faqat kunduzi ishlaydi'], 1, 'LED 5–8 barobar tejamkor.', 2),
    (lid, 'Gaz va ko‘mir yoqilganda havoga asosan nima chiqadi?', array['Kislorod', 'Karbonat angidrid (CO₂)', 'Suv bug‘i xolos', 'Hech narsa'], 1, 'CO₂ issiqxona gazi hisoblanadi.', 3),
    (lid, 'Zaryadlovchini ishlatmayotganda nima qilish kerak?', array['Rozetkada qoldirish', 'Rozetkadan sug‘urish', 'Suvga solish', 'Farqi yo‘q'], 1, 'Bo‘sh turgan zaryadlovchi ham ozgina tok tortadi.', 4),
    (lid, 'Kunduzi xonani yoritishning eng eko usuli?', array['Barcha chiroqlarni yoqish', 'Pardani ochib tabiiy yorug‘lik', 'Televizorni yoqish', 'Shamlar'], 1, 'Tabiiy yorug‘lik bepul va toza.', 5);

  insert into public.eco_lessons (title, emoji, category, summary, body, minutes, xp, sort_order) values (
    'Chiqindini to‘g‘ri saralash', '♻️', 'Chiqindilar',
    'Qog‘oz, plastik, shisha va oziq-ovqat qoldiqlarini qanday ajratamiz?',
    $b$Aralash tashlangan chiqindi poligonga ketadi va u yerda yillab chiriydi. Saralangan chiqindi esa yangi mahsulotga aylanadi.

Asosiy guruhlar:
• Qog‘oz va karton — quruq va toza bo‘lishi kerak. Yog‘li pitsa qutisi qayta ishlanmaydi.
• Plastik — idishni chayib, siqib, qopqog‘ini alohida qo‘y.
• Shisha — cheksiz marta qayta eritilishi mumkin.
• Organik (ovqat qoldiqlari) — kompostga aylantirsa bo‘ladi, bu ajoyib o‘g‘it.
• Batareyka — oddiy axlatga tashlanmaydi! Ichidagi moddalar tuproqni zaharlaydi, maxsus qutiga topshiriladi.

1 tonna qog‘ozni qayta ishlash taxminan 17 ta daraxtni asraydi.$b$, 4, 25, 4)
  returning id into lid;
  insert into public.eco_quiz_questions (lesson_id, question, options, correct, explain, sort_order) values
    (lid, 'Yog‘ bilan bulg‘angan pitsa qutisini qayerga tashlash kerak?', array['Qog‘oz qayta ishlashga', 'Oddiy (aralash) chiqindiga', 'Shishaga', 'Batareykaga'], 1, 'Yog‘li qog‘oz qayta ishlash jarayonini buzadi.', 1),
    (lid, 'Batareykani qanday tashlash to‘g‘ri?', array['Oddiy axlatga', 'Maxsus yig‘ish qutisiga', 'Ariqqa', 'Yoqib yuborish'], 1, 'Batareyka ichidagi moddalar zaharli.', 2),
    (lid, 'Qaysi material cheksiz marta qayta eritilishi mumkin?', array['Shisha', 'Qog‘oz', 'Mato', 'Yog‘och'], 0, 'Shisha sifatini yo‘qotmasdan qayta ishlanadi.', 3),
    (lid, 'Ovqat qoldiqlaridan nima qilish mumkin?', array['Kompost (o‘g‘it)', 'Plastik', 'Shisha', 'Hech narsa'], 0, 'Kompost tuproqni boyitadi.', 4),
    (lid, '1 tonna qog‘ozni qayta ishlash taxminan nechta daraxtni asraydi?', array['1 ta', '17 ta', '1000 ta', 'Hech qancha'], 1, 'Taxminan 17 ta daraxt.', 5);

  insert into public.eco_lessons (title, emoji, category, summary, body, minutes, xp, sort_order) values (
    'Toza havo uchun', '🌬️', 'Havo',
    'Havo ifloslanishi qayerdan keladi va biz nima qila olamiz?',
    $b$Shaharlarda havoning asosiy ifloslantiruvchilari — avtomobillar, zavodlar, qishda pechka va gaz yoqish hamda chiqindini ochiq yoqish.

Havoda PM2.5 deb ataladigan juda mayda zarrachalar bo‘ladi. Ular o‘pkaga chuqur kirib, sog‘liqqa zarar yetkazadi.

Nima qilish mumkin:
• Yaqin masofaga piyoda yoki velosipedda bor.
• Barg va chiqindini hech qachon yoqma — kompost qil.
• Daraxt ek: bitta katta daraxt yiliga ko‘p chang va gazlarni ushlaydi.
• Havo juda ifloslangan kunlari ko‘chada uzoq yugurma.

Havo sifati indeksini (AQI) telefon ilovalarida kuzatib borish mumkin: 0–50 — yaxshi, 150 dan yuqori — zararli.$b$, 3, 20, 5)
  returning id into lid;
  insert into public.eco_quiz_questions (lesson_id, question, options, correct, explain, sort_order) values
    (lid, 'PM2.5 nima?', array['Havodagi juda mayda zarrachalar', 'Daraxt turi', 'Suv o‘lchovi', 'Telefon modeli'], 0, 'Ular o‘pkaga chuqur kiradi.', 1),
    (lid, 'Kuzgi barglarni nima qilish eng to‘g‘ri?', array['Yoqish', 'Kompostga solish', 'Ariqqa tashlash', 'Ko‘chaga sochish'], 1, 'Yoqish havoni ifloslantiradi, kompost esa foydali.', 2),
    (lid, 'AQI qiymati qancha bo‘lsa havo yaxshi hisoblanadi?', array['0–50', '150–200', '300 dan yuqori', '500'], 0, '0–50 — toza havo.', 3),
    (lid, 'Yaqin masofaga borishning eng eko usuli?', array['Taksi', 'Piyoda yoki velosiped', 'Shaxsiy mashina', 'Avtobusni kutib turish'], 1, 'Hech qanday chiqindi gaz yo‘q.', 4),
    (lid, 'Daraxtlar havoga qanday foyda keltiradi?', array['Chang va gazlarni ushlaydi', 'Havoni isitadi', 'Shovqin chiqaradi', 'Foydasi yo‘q'], 0, 'Daraxtlar tabiiy filtr.', 5);

  insert into public.eco_lessons (title, emoji, category, summary, body, minutes, xp, sort_order) values (
    'Daraxtlar va tabiat xilma-xilligi', '🌳', 'Tabiat',
    'Nega har bir daraxt, qush va hasharot muhim?',
    $b$Bioxilma-xillik — bu tabiatdagi barcha tirik mavjudotlar xilma-xilligi: o‘simliklar, hayvonlar, qushlar, hasharotlar.

Har bir tur tabiat zanjirining bir halqasi. Masalan, asalarilar gullarni changlatadi — ularsiz ko‘plab meva va sabzavotlar hosil bermaydi.

Daraxtlarning foydasi:
• Kislorod chiqaradi va CO₂ ni yutadi.
• Yozda soya beradi va havoni salqinlatadi.
• Qushlar va hasharotlarga uy bo‘ladi.
• Ildizlari tuproqni yuvilib ketishdan saqlaydi.

Ko‘chat ekish uchun eng yaxshi vaqt — erta bahor yoki kuz. Yosh ko‘chatni birinchi yillarda muntazam sug‘orish kerak.

Mahalliy turlar (o‘rik, tut, chinor, archa) iqlimga yaxshi moslashgan va kam parvarish talab qiladi.$b$, 4, 25, 6)
  returning id into lid;
  insert into public.eco_quiz_questions (lesson_id, question, options, correct, explain, sort_order) values
    (lid, 'Bioxilma-xillik nima?', array['Tirik mavjudotlar xilma-xilligi', 'Bir xil daraxtlar', 'Plastik turi', 'Ob-havo'], 0, 'Barcha tirik organizmlarning turli-tumanligi.', 1),
    (lid, 'Asalarilar tabiatda qanday rol o‘ynaydi?', array['Gullarni changlatadi', 'Daraxtni kesadi', 'Suvni ifloslaydi', 'Hech qanday'], 0, 'Changlatuvchilarsiz ko‘p mevalar bo‘lmaydi.', 2),
    (lid, 'Ko‘chat ekish uchun eng qulay vaqt?', array['Yozning eng issig‘ida', 'Erta bahor yoki kuz', 'Qahraton qishda', 'Farqi yo‘q'], 1, 'Bu paytda ko‘chat yaxshi tutadi.', 3),
    (lid, 'Daraxt ildizlari nimadan saqlaydi?', array['Tuproqni yuvilib ketishdan', 'Yomg‘irdan', 'Quyoshdan', 'Shamoldan xolos'], 0, 'Ildizlar tuproqni mahkam ushlaydi.', 4),
    (lid, 'Qaysi biri mahalliy (iqlimga mos) daraxt?', array['O‘rik', 'Palma', 'Kokos', 'Banan'], 0, 'O‘rik iqlimimizga yaxshi moslashgan.', 5);
end $$;

commit;
