-- ═══════════════════════════════════════════════════════════════════════════
--  ECO SCHOOL — YANGI (BO'SH) SUPABASE LOYIHASI UCHUN TO'LIQ BAZA
--
--  Supabase → SQL Editor → New query → shu faylni TO'LIQ qo'ying → Run.
--  Bitta fayl hammasini yaratadi. migrations/ papkasidagi fayllarni bunga
--  qo'shimcha ishga tushirish SHART EMAS (ular eski bazalar uchun).
--
--  Yaratiladi:
--    • maktablar, sinflar, profillar, challenge'lar, topshiriqlar, recycling,
--      tadqiqotlar, tadbirlar, sahifa matnlari
--    • ro'yxatdan o'tganda profil avtomatik yaratilishi
--    • ballarning avtomatik va xavfsiz hisoblanishi (faqat admin tasdiqlaganda)
--    • reyting va statistika funksiyalari
--    • xavfsizlik (RLS) — o'quvchi faqat o'zinikini ko'radi va o'ziga ball yoza olmaydi
--    • rasm saqlash joylari (private)
--    • boshlang'ich maktab: kod ECOIXMI (admin paneldan o'zgartirasiz)
--
--  Qayta ishga tushirish xavfsiz (mavjud ma'lumot o'chirilmaydi).
-- ═══════════════════════════════════════════════════════════════════════════

begin;

-- ───────────────────────────── 1. JADVALLAR ─────────────────────────────

create table if not exists public.schools (
  id          bigint generated always as identity primary key,
  name        text not null check (char_length(name) between 2 and 120),
  code        text not null unique check (code ~ '^[A-Z0-9_-]{3,32}$'),
  created_at  timestamptz not null default now()
);

create table if not exists public.school_classes (
  id          bigint generated always as identity primary key,
  school_id   bigint not null references public.schools(id) on delete cascade,
  class_name  text not null check (char_length(class_name) between 1 and 20),
  created_at  timestamptz not null default now(),
  unique (school_id, class_name)
);

create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text check (char_length(full_name) <= 80),
  class_name  text check (char_length(class_name) <= 20),
  school_code text,
  school_id   bigint references public.schools(id) on delete set null,
  points      integer not null default 0 check (points >= 0),
  role        text not null default 'student' check (role in ('student', 'admin')),
  created_at  timestamptz not null default now()
);

create table if not exists public.challenges (
  id          bigint generated always as identity primary key,
  title       text not null check (char_length(title) between 3 and 150),
  description text not null default '' check (char_length(description) <= 1000),
  category    text not null default 'Boshqa' check (char_length(category) <= 60),
  points      integer not null default 20 check (points between 1 and 500),
  end_date    date,
  created_at  timestamptz not null default now()
);

create table if not exists public.challenge_submissions (
  id             bigint generated always as identity primary key,
  challenge_id   bigint not null references public.challenges(id) on delete cascade,
  student_id     uuid not null references public.profiles(id) on delete cascade,
  proof_text     text check (char_length(proof_text) <= 2000),
  proof_url      text,
  status         text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  awarded_points integer not null default 0 check (awarded_points >= 0),
  reviewed_by    uuid references auth.users(id) on delete set null,
  reviewed_at    timestamptz,
  submitted_at   timestamptz not null default now()
);

create table if not exists public.recycling_submissions (
  id                 bigint generated always as identity primary key,
  school_id          bigint references public.schools(id) on delete set null,
  student_id         uuid not null references public.profiles(id) on delete cascade,
  material           text not null check (material in ('paper', 'plastic')),
  amount_kg          numeric(6,2) not null check (amount_kg > 0 and amount_kg <= 500),
  verified_amount_kg numeric(6,2) check (verified_amount_kg is null or (verified_amount_kg > 0 and verified_amount_kg <= 500)),
  proof_image        text,
  status             text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  awarded_points     integer not null default 0 check (awarded_points >= 0),
  reviewed_by        uuid references auth.users(id) on delete set null,
  reviewed_at        timestamptz,
  submitted_at       timestamptz not null default now()
);

create table if not exists public.eco_research (
  id                bigint generated always as identity primary key,
  student_id        uuid not null references public.profiles(id) on delete cascade,
  team_name         text check (char_length(team_name) <= 120),
  team_members      text check (char_length(team_members) <= 500),
  title             text not null check (char_length(title) between 3 and 200),
  summary           text not null check (char_length(summary) <= 1000),
  content           text not null check (char_length(content) <= 20000),
  sources           text check (char_length(sources) <= 3000),
  status            text not null default 'pending' check (status in ('pending', 'published', 'rejected')),
  awarded_points    integer not null default 0 check (awarded_points between 0 and 100),
  reviewer_feedback text check (char_length(reviewer_feedback) <= 1000),
  reviewed_at       timestamptz,
  submitted_at      timestamptz not null default now()
);

create table if not exists public.eco_events (
  id          bigint generated always as identity primary key,
  title       text not null check (char_length(title) between 2 and 200),
  description text check (char_length(description) <= 2000),
  event_type  text not null default 'event' check (event_type in ('event', 'challenge', 'eco_day')),
  start_date  date not null,
  end_date    date check (end_date is null or end_date >= start_date),
  location    text check (char_length(location) <= 200),
  school_id   bigint references public.schools(id) on delete cascade,
  created_at  timestamptz not null default now()
);

create table if not exists public.site_content (
  key         text primary key,
  value       text not null default '',
  updated_at  timestamptz not null default now(),
  updated_by  uuid references auth.users(id) on delete set null
);

create index if not exists idx_profiles_school      on public.profiles (school_id, class_name);
create index if not exists idx_ch_sub_student       on public.challenge_submissions (student_id);
create index if not exists idx_ch_sub_status        on public.challenge_submissions (status);
create index if not exists idx_rec_sub_student      on public.recycling_submissions (student_id);
create index if not exists idx_rec_sub_school       on public.recycling_submissions (school_id, status);
create index if not exists idx_research_student     on public.eco_research (student_id);
create index if not exists idx_research_status      on public.eco_research (status);
create index if not exists idx_events_start         on public.eco_events (start_date);

-- ───────────────────────────── 2. YORDAMCHI FUNKSIYALAR ─────────────────────────────

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.my_school_id()
returns bigint language sql stable security definer set search_path = public as $$
  select school_id from public.profiles where id = auth.uid();
$$;

-- Ro'yxatdan o'tganda profil avtomatik yaratiladi
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_code   text := upper(trim(coalesce(new.raw_user_meta_data ->> 'school_code', '')));
  v_school bigint;
begin
  select id into v_school from public.schools where code = v_code;
  insert into public.profiles (id, full_name, class_name, school_code, school_id)
  values (
    new.id,
    left(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 80),
    left(upper(trim(coalesce(new.raw_user_meta_data ->> 'class_name', ''))), 20),
    nullif(v_code, ''),
    v_school
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Oddiy foydalanuvchi o'z roli, bali va maktabini o'zgartira olmaydi
create or replace function public.protect_profile_fields()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('eco.points_sync', true), '') = '1' then
    return new;                         -- ball triggeri (ichki) o'zgartirmoqda
  end if;
  if auth.uid() is not null and not public.is_admin() then
    new.role      := old.role;
    new.points    := old.points;
    new.school_id := old.school_id;
  end if;
  return new;
end $$;

drop trigger if exists protect_profile_fields on public.profiles;
create trigger protect_profile_fields
  before update on public.profiles
  for each row execute function public.protect_profile_fields();

-- ───────────────────────────── 3. BALLAR (avtomatik) ─────────────────────────────

-- 3a. Topshiriq yaratilganda/tasdiqlanganda ballni HISOBLASH
create or replace function public.prepare_challenge_submission()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    if tg_op = 'INSERT' then
      new.status := 'pending'; new.awarded_points := 0; new.reviewed_by := null; new.reviewed_at := null;
    end if;
    return new;
  end if;
  if new.status = 'approved' then
    if tg_op = 'INSERT' or old.status <> 'approved' then
      select points into new.awarded_points from public.challenges where id = new.challenge_id;
    end if;
  else
    new.awarded_points := 0;
  end if;
  if tg_op = 'UPDATE' and new.status <> old.status then
    new.reviewed_at := now(); new.reviewed_by := coalesce(new.reviewed_by, auth.uid());
  end if;
  return new;
end $$;

create or replace function public.prepare_recycling_submission()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    if tg_op = 'INSERT' then
      new.status := 'pending'; new.awarded_points := 0; new.verified_amount_kg := null;
      new.reviewed_by := null; new.reviewed_at := null;
      new.school_id := public.my_school_id();
    end if;
    return new;
  end if;
  if new.status = 'approved' then
    new.awarded_points := round(coalesce(new.verified_amount_kg, new.amount_kg) * 25);
  else
    new.awarded_points := 0;
  end if;
  if tg_op = 'UPDATE' and new.status <> old.status then
    new.reviewed_at := now(); new.reviewed_by := coalesce(new.reviewed_by, auth.uid());
  end if;
  return new;
end $$;

create or replace function public.prepare_research()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    if tg_op = 'INSERT' then
      new.status := 'pending'; new.awarded_points := 0; new.reviewer_feedback := null; new.reviewed_at := null;
    end if;
    return new;
  end if;
  new.awarded_points := case when new.status = 'published' then least(100, greatest(0, coalesce(new.awarded_points, 0))) else 0 end;
  if tg_op = 'UPDATE' and new.status <> old.status then
    new.reviewed_at := now();
  end if;
  return new;
end $$;

-- 3b. Ballni profilga YOZISH (tasdiqlash, qaytarish, tahrirlash, o'chirish — hammasi hisobga olinadi)
create or replace function public.sync_points()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  old_pts int := 0;
  new_pts int := 0;
begin
  if tg_op in ('UPDATE', 'DELETE') and old.status in ('approved', 'published') then
    old_pts := coalesce(old.awarded_points, 0);
  end if;
  if tg_op in ('INSERT', 'UPDATE') and new.status in ('approved', 'published') then
    new_pts := coalesce(new.awarded_points, 0);
  end if;

  perform set_config('eco.points_sync', '1', true);
  if tg_op = 'DELETE' then
    update public.profiles set points = greatest(0, points - old_pts) where id = old.student_id and old_pts <> 0;
  elsif tg_op = 'UPDATE' and old.student_id is distinct from new.student_id then
    update public.profiles set points = greatest(0, points - old_pts) where id = old.student_id;
    update public.profiles set points = points + new_pts where id = new.student_id;
  elsif new_pts <> old_pts then
    update public.profiles set points = greatest(0, points + new_pts - old_pts) where id = new.student_id;
  end if;
  perform set_config('eco.points_sync', '', true);

  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

drop trigger if exists prepare_points on public.challenge_submissions;
create trigger prepare_points before insert or update on public.challenge_submissions
  for each row execute function public.prepare_challenge_submission();
drop trigger if exists sync_points on public.challenge_submissions;
create trigger sync_points after insert or update or delete on public.challenge_submissions
  for each row execute function public.sync_points();

drop trigger if exists prepare_points on public.recycling_submissions;
create trigger prepare_points before insert or update on public.recycling_submissions
  for each row execute function public.prepare_recycling_submission();
drop trigger if exists sync_points on public.recycling_submissions;
create trigger sync_points after insert or update or delete on public.recycling_submissions
  for each row execute function public.sync_points();

drop trigger if exists prepare_points on public.eco_research;
create trigger prepare_points before insert or update on public.eco_research
  for each row execute function public.prepare_research();
drop trigger if exists sync_points on public.eco_research;
create trigger sync_points after insert or update or delete on public.eco_research
  for each row execute function public.sync_points();

-- ───────────────────────────── 4. SAYT FUNKSIYALARI (RPC) ─────────────────────────────

-- Ro'yxatdan o'tishda maktab kodi bo'yicha sinflar
create or replace function public.get_school_classes_by_code(input_school_code text)
returns table (class_name text)
language sql stable security definer set search_path = public as $$
  select c.class_name
  from public.school_classes c
  join public.schools s on s.id = c.school_id
  where s.code = upper(trim(input_school_code))
  order by nullif(regexp_replace(c.class_name, '\D', '', 'g'), '')::int nulls last, c.class_name;
$$;

-- Umumiy natijalar (tizimga kirgan bo'lsa — o'z maktabi, aks holda barcha maktablar)
create or replace function public.get_school_overall_impact()
returns table (
  paper_kg numeric, plastic_kg numeric, recycling_kg numeric, recycling_points bigint,
  approved_challenges bigint, challenge_points bigint, total_points bigint, active_students bigint
)
language sql stable security definer set search_path = public as $$
  with scope as (select public.my_school_id() as sid),
  rec as (
    select r.* from public.recycling_submissions r, scope
    where r.status = 'approved' and (scope.sid is null or r.school_id = scope.sid)
  ),
  ch as (
    select cs.* from public.challenge_submissions cs
    join public.profiles p on p.id = cs.student_id, scope
    where cs.status = 'approved' and (scope.sid is null or p.school_id = scope.sid)
  ),
  st as (
    select p.* from public.profiles p, scope
    where p.role = 'student' and (scope.sid is null or p.school_id = scope.sid)
  )
  select
    coalesce((select sum(coalesce(verified_amount_kg, amount_kg)) from rec where material = 'paper'), 0),
    coalesce((select sum(coalesce(verified_amount_kg, amount_kg)) from rec where material = 'plastic'), 0),
    coalesce((select sum(coalesce(verified_amount_kg, amount_kg)) from rec), 0),
    coalesce((select sum(awarded_points) from rec), 0)::bigint,
    (select count(*) from ch),
    coalesce((select sum(awarded_points) from ch), 0)::bigint,
    coalesce((select sum(points) from st), 0)::bigint,
    (select count(*) from st where points > 0);
$$;

-- O'quvchilar reytingi (o'z maktabi)
create or replace function public.get_school_leaderboard()
returns table (student_id uuid, full_name text, class_name text, points integer)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, p.class_name, p.points
  from public.profiles p
  where auth.uid() is not null
    and p.role = 'student'
    and p.school_id = public.my_school_id()
  order by p.points desc, p.full_name
  limit 500;
$$;

-- Sinflar reytingi (o'z maktabi)
create or replace function public.get_school_class_leaderboard()
returns table (class_name text, student_count bigint, total_points bigint, recycling_kg numeric, approved_challenges bigint)
language sql stable security definer set search_path = public as $$
  select
    p.class_name,
    count(*) as student_count,
    coalesce(sum(p.points), 0)::bigint as total_points,
    coalesce((select sum(coalesce(r.verified_amount_kg, r.amount_kg))
              from public.recycling_submissions r
              join public.profiles q on q.id = r.student_id
              where r.status = 'approved' and q.school_id = public.my_school_id() and q.class_name = p.class_name), 0) as recycling_kg,
    (select count(*) from public.challenge_submissions cs
       join public.profiles q on q.id = cs.student_id
       where cs.status = 'approved' and q.school_id = public.my_school_id() and q.class_name = p.class_name) as approved_challenges
  from public.profiles p
  where auth.uid() is not null
    and p.role = 'student'
    and p.school_id = public.my_school_id()
    and coalesce(p.class_name, '') <> ''
  group by p.class_name
  order by total_points desc;
$$;

-- ───────────────────────────── 5. ADMIN: MAKTAB VA SINFLAR ─────────────────────────────

create or replace function public.admin_list_schools()
returns table (id text, name text, code text, students bigint, classes bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Ruxsat yo''q'; end if;
  return query
    select s.id::text, s.name, s.code,
           (select count(*) from public.profiles p where p.school_id = s.id),
           (select count(*) from public.school_classes c where c.school_id = s.id)
    from public.schools s order by s.name;
end $$;

create or replace function public.admin_save_school(p_id text, p_name text, p_code text)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_id   bigint;
  v_name text := trim(coalesce(p_name, ''));
  v_code text := upper(trim(coalesce(p_code, '')));
begin
  if not public.is_admin() then raise exception 'Ruxsat yo''q'; end if;
  if char_length(v_name) < 3 then raise exception 'Maktab nomini kiriting (kamida 3 belgi).'; end if;
  if v_code !~ '^[A-Z0-9_-]{3,32}$' then
    raise exception 'Kod 3–32 belgidan iborat bo''lsin: lotin harflari, raqamlar, - yoki _.';
  end if;
  if exists (select 1 from public.schools where code = v_code and (p_id is null or id::text <> p_id)) then
    raise exception 'Bu kod boshqa maktabda band.';
  end if;
  if p_id is null then
    insert into public.schools (name, code) values (v_name, v_code) returning id into v_id;
  else
    update public.schools set name = v_name, code = v_code where id::text = p_id returning id into v_id;
    if v_id is null then raise exception 'Maktab topilmadi.'; end if;
    update public.profiles set school_code = v_code where school_id = v_id;
  end if;
  return v_id::text;
end $$;

create or replace function public.admin_delete_school(p_id text)
returns void language plpgsql security definer set search_path = public as $$
declare n bigint;
begin
  if not public.is_admin() then raise exception 'Ruxsat yo''q'; end if;
  select count(*) into n from public.profiles where school_id::text = p_id;
  if n > 0 then raise exception 'Bu maktabda % ta foydalanuvchi bor — avval ularni boshqa maktabga o''tkazing.', n; end if;
  delete from public.schools where id::text = p_id;
  if not found then raise exception 'Maktab topilmadi.'; end if;
end $$;

create or replace function public.admin_list_classes(p_school_id text)
returns table (id text, class_name text, students bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Ruxsat yo''q'; end if;
  return query
    select c.id::text, c.class_name,
           (select count(*) from public.profiles p where p.school_id = c.school_id and p.class_name = c.class_name)
    from public.school_classes c
    where c.school_id::text = p_school_id
    order by nullif(regexp_replace(c.class_name, '\D', '', 'g'), '')::int nulls last, c.class_name;
end $$;

create or replace function public.admin_add_classes(p_school_id text, p_names text)
returns int language plpgsql security definer set search_path = public as $$
declare v text; v_school bigint; added int := 0;
begin
  if not public.is_admin() then raise exception 'Ruxsat yo''q'; end if;
  select id into v_school from public.schools where id::text = p_school_id;
  if v_school is null then raise exception 'Maktab topilmadi.'; end if;
  foreach v in array regexp_split_to_array(coalesce(p_names, ''), '[,;\n]+') loop
    v := upper(trim(v));
    continue when v = '';
    if char_length(v) > 20 then raise exception 'Sinf nomi juda uzun: %', v; end if;
    insert into public.school_classes (school_id, class_name) values (v_school, v) on conflict do nothing;
    if found then added := added + 1; end if;
  end loop;
  return added;
end $$;

create or replace function public.admin_rename_class(p_id text, p_name text)
returns void language plpgsql security definer set search_path = public as $$
declare v_new text := upper(trim(coalesce(p_name, ''))); v_old text; v_school bigint;
begin
  if not public.is_admin() then raise exception 'Ruxsat yo''q'; end if;
  if v_new = '' or char_length(v_new) > 20 then raise exception 'Sinf nomi 1–20 belgi bo''lsin.'; end if;
  select class_name, school_id into v_old, v_school from public.school_classes where id::text = p_id;
  if v_old is null then raise exception 'Sinf topilmadi.'; end if;
  if v_old = v_new then return; end if;
  if exists (select 1 from public.school_classes where school_id = v_school and class_name = v_new) then
    raise exception 'Bu maktabda % sinfi allaqachon bor.', v_new;
  end if;
  update public.school_classes set class_name = v_new where id::text = p_id;
  update public.profiles set class_name = v_new where school_id = v_school and class_name = v_old;
end $$;

create or replace function public.admin_delete_class(p_id text)
returns void language plpgsql security definer set search_path = public as $$
declare v_name text; v_school bigint; n bigint;
begin
  if not public.is_admin() then raise exception 'Ruxsat yo''q'; end if;
  select class_name, school_id into v_name, v_school from public.school_classes where id::text = p_id;
  if v_name is null then raise exception 'Sinf topilmadi.'; end if;
  select count(*) into n from public.profiles where school_id = v_school and class_name = v_name;
  if n > 0 then raise exception 'Bu sinfda % ta o''quvchi bor — avval ularni boshqa sinfga o''tkazing.', n; end if;
  delete from public.school_classes where id::text = p_id;
end $$;

-- Funksiyalarga ruxsat
revoke all on function public.is_admin(), public.my_school_id(), public.handle_new_user(),
  public.admin_list_schools(), public.admin_save_school(text, text, text), public.admin_delete_school(text),
  public.admin_list_classes(text), public.admin_add_classes(text, text), public.admin_rename_class(text, text),
  public.admin_delete_class(text), public.get_school_leaderboard(), public.get_school_class_leaderboard()
  from public, anon;
grant execute on function public.is_admin(), public.my_school_id(),
  public.admin_list_schools(), public.admin_save_school(text, text, text), public.admin_delete_school(text),
  public.admin_list_classes(text), public.admin_add_classes(text, text), public.admin_rename_class(text, text),
  public.admin_delete_class(text), public.get_school_leaderboard(), public.get_school_class_leaderboard()
  to authenticated;
grant execute on function public.get_school_classes_by_code(text), public.get_school_overall_impact() to anon, authenticated;

-- ───────────────────────────── 6. XAVFSIZLIK (RLS) ─────────────────────────────

alter table public.schools               enable row level security;
alter table public.school_classes        enable row level security;
alter table public.profiles              enable row level security;
alter table public.challenges            enable row level security;
alter table public.challenge_submissions enable row level security;
alter table public.recycling_submissions enable row level security;
alter table public.eco_research          enable row level security;
alter table public.eco_events            enable row level security;
alter table public.site_content          enable row level security;

grant select on public.site_content to anon;
grant select, insert, update, delete on all tables in schema public to authenticated;

do $$
declare r record;
begin
  -- shu fayl yaratgan eski siyosatlarni tozalaymiz (qayta ishga tushirish uchun)
  for r in select schemaname, tablename, policyname from pg_policies
           where schemaname = 'public' and policyname like 'eco_%' loop
    execute format('drop policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;

-- Maktab va sinflar: tizimga kirganlar ko'radi, admin boshqaradi
create policy eco_schools_read   on public.schools        for select to authenticated using (true);
create policy eco_schools_admin  on public.schools        for all    to authenticated using (public.is_admin()) with check (public.is_admin());
create policy eco_classes_read   on public.school_classes for select to authenticated using (true);
create policy eco_classes_admin  on public.school_classes for all    to authenticated using (public.is_admin()) with check (public.is_admin());

-- Profil: o'zinikini ko'radi; admin hammasini ko'radi va tahrirlaydi
create policy eco_profiles_own   on public.profiles for select to authenticated using (id = auth.uid());
create policy eco_profiles_admin on public.profiles for all    to authenticated using (public.is_admin()) with check (public.is_admin());

-- Challenge'lar: hamma ko'radi, admin boshqaradi
create policy eco_challenges_read  on public.challenges for select to authenticated using (true);
create policy eco_challenges_admin on public.challenges for all    to authenticated using (public.is_admin()) with check (public.is_admin());

-- Challenge topshiriqlari: o'zinikini ko'radi va yuboradi; tasdiqlash faqat admin
create policy eco_chsub_own_read   on public.challenge_submissions for select to authenticated using (student_id = auth.uid());
create policy eco_chsub_own_insert on public.challenge_submissions for insert to authenticated with check (student_id = auth.uid());
create policy eco_chsub_admin      on public.challenge_submissions for all    to authenticated using (public.is_admin()) with check (public.is_admin());

-- Recycling: o'zinikini ko'radi va yuboradi; tasdiqlash faqat admin
create policy eco_rec_own_read   on public.recycling_submissions for select to authenticated using (student_id = auth.uid());
create policy eco_rec_own_insert on public.recycling_submissions for insert to authenticated with check (student_id = auth.uid());
create policy eco_rec_admin      on public.recycling_submissions for all    to authenticated using (public.is_admin()) with check (public.is_admin());

-- Tadqiqotlar: nashr qilinganlarni hamma ko'radi; o'zinikini ko'radi va yuboradi; admin boshqaradi
create policy eco_research_read       on public.eco_research for select to authenticated using (status = 'published' or student_id = auth.uid());
create policy eco_research_own_insert on public.eco_research for insert to authenticated with check (student_id = auth.uid());
create policy eco_research_admin      on public.eco_research for all    to authenticated using (public.is_admin()) with check (public.is_admin());

-- Tadbirlar: hamma ko'radi, admin boshqaradi
create policy eco_events_read  on public.eco_events for select to authenticated using (true);
create policy eco_events_admin on public.eco_events for all    to authenticated using (public.is_admin()) with check (public.is_admin());

-- Sahifa matnlari: hamma ko'radi (kirmaganlar ham), admin o'zgartiradi
create policy eco_content_read  on public.site_content for select to anon, authenticated using (true);
create policy eco_content_admin on public.site_content for all    to authenticated using (public.is_admin()) with check (public.is_admin());

-- ───────────────────────────── 7. RASMLAR (Storage) ─────────────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('challenge-proofs', 'challenge-proofs', false, 15728640, array['image/jpeg', 'image/png', 'image/webp']),
  ('recycling-proofs', 'recycling-proofs', false, 5242880,  array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists eco_proofs_insert on storage.objects;
drop policy if exists eco_proofs_read   on storage.objects;
drop policy if exists eco_proofs_delete on storage.objects;

-- O'quvchi faqat o'z papkasiga (user-id/...) yuklaydi
create policy eco_proofs_insert on storage.objects for insert to authenticated
  with check (bucket_id in ('challenge-proofs', 'recycling-proofs') and (storage.foldername(name))[1] = auth.uid()::text);
-- O'zinikini yoki admin hammasini ko'radi
create policy eco_proofs_read on storage.objects for select to authenticated
  using (bucket_id in ('challenge-proofs', 'recycling-proofs') and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
-- O'zinikini (xato bo'lsa) yoki admin o'chiradi
create policy eco_proofs_delete on storage.objects for delete to authenticated
  using (bucket_id in ('challenge-proofs', 'recycling-proofs') and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- ───────────────────────────── 8. BOSHLANG'ICH MA'LUMOTLAR ─────────────────────────────

-- Birinchi maktab (nomi va kodini keyin admin paneldan o'zgartirasiz)
insert into public.schools (name, code) values ('ECO SCHOOL', 'ECOIXMI') on conflict (code) do nothing;

insert into public.school_classes (school_id, class_name)
select s.id, g || '-' || l
from public.schools s, generate_series(5, 11) g, unnest(array['A', 'B']) l
where s.code = 'ECOIXMI'
on conflict do nothing;

-- Namuna challenge'lar (faqat jadval bo'sh bo'lsa)
insert into public.challenges (title, description, category, points)
select * from (values
  ('Plastiksiz bir hafta', 'Bir hafta davomida bir martalik plastik idishlardan foydalanmang — suvni o‘z idishingizda olib yuring.', 'Chiqindilar', 30),
  ('Chiroqni o‘chir!', 'Tanaffusda va darsdan keyin sinf chiroqlari hamda proyektor o‘chirilishini nazorat qiling.', 'Energiya', 15),
  ('Qog‘ozni asraymiz', 'Bir oy davomida daftarning ikki tomoniga yozing va eski qog‘ozni recyclingga topshiring.', 'Resurslar', 20)
) as v(title, description, category, points)
where not exists (select 1 from public.challenges);

-- ───────────────────────────── 9. LOGIN, MENTOR, BOSH ADMIN ─────────────────────────────

-- ── 1. Ustunlar va cheklovlar ──
alter table public.profiles add column if not exists username text;
alter table public.profiles add column if not exists is_owner boolean not null default false;

alter table public.profiles drop constraint if exists profiles_username_check;
alter table public.profiles add constraint profiles_username_check
  check (username is null or username ~ '^[a-z0-9_.]{3,24}$');
create unique index if not exists profiles_username_key on public.profiles (username);

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('student', 'mentor', 'admin'));

-- ── 2. Yordamchi funksiyalar ──
create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role in ('admin', 'mentor'));
$$;

create or replace function public.is_owner()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and is_owner and role = 'admin');
$$;

-- Ro'yxatdan o'tganda profil + login yoziladi
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_code   text := upper(trim(coalesce(new.raw_user_meta_data ->> 'school_code', '')));
  v_user   text := lower(trim(coalesce(new.raw_user_meta_data ->> 'username', '')));
  v_school bigint;
begin
  select id into v_school from public.schools where code = v_code;
  if v_user !~ '^[a-z0-9_.]{3,24}$' then v_user := null; end if;
  insert into public.profiles (id, full_name, class_name, school_code, school_id, username)
  values (
    new.id,
    left(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 80),
    left(upper(trim(coalesce(new.raw_user_meta_data ->> 'class_name', ''))), 20),
    nullif(v_code, ''),
    v_school,
    v_user
  )
  on conflict (id) do nothing;
  return new;
end $$;

-- Profil himoyasi:
--  • oddiy foydalanuvchi o'z roli, bali, maktabini o'zgartira olmaydi
--  • login va "bosh admin" belgisini sayt orqali hech kim o'zgartira olmaydi
--  • bosh adminning rolini sayt orqali hech kim (o'zi ham) o'zgartira olmaydi
--  • adminlarning rolini faqat bosh admin o'zgartiradi
--  (SQL Editor'da auth.uid() bo'sh — u yerdan hammasi mumkin)
create or replace function public.protect_profile_fields()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('eco.points_sync', true), '') = '1' then
    return new;
  end if;
  if auth.uid() is null then
    return new;
  end if;
  new.is_owner := old.is_owner;
  new.username := old.username;
  if new.role is distinct from old.role then
    if old.is_owner then
      raise exception 'Bosh adminning rolini o''zgartirib bo''lmaydi' using errcode = '42501';
    end if;
    if (old.role = 'admin' or new.role = 'admin') and not public.is_owner() then
      raise exception 'Adminlarni faqat bosh admin tayinlaydi yoki olib tashlaydi' using errcode = '42501';
    end if;
  end if;
  if not public.is_admin() then
    new.role      := old.role;
    new.points    := old.points;
    new.school_id := old.school_id;
  end if;
  return new;
end $$;

-- Bosh admin profilini sayt orqali o'chirib bo'lmaydi
create or replace function public.protect_owner_delete()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.is_owner and auth.uid() is not null then
    raise exception 'Bosh adminni o''chirib bo''lmaydi' using errcode = '42501';
  end if;
  return old;
end $$;

drop trigger if exists protect_owner_delete on public.profiles;
create trigger protect_owner_delete
  before delete on public.profiles
  for each row execute function public.protect_owner_delete();

-- ── 3. Tekshiruv: admin VA mentor ball bera oladi ──
create or replace function public.prepare_challenge_submission()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.is_staff() then
    if tg_op = 'INSERT' then
      new.status := 'pending'; new.awarded_points := 0; new.reviewed_by := null; new.reviewed_at := null;
    end if;
    return new;
  end if;
  if new.status = 'approved' then
    if tg_op = 'INSERT' or old.status <> 'approved' then
      select points into new.awarded_points from public.challenges where id = new.challenge_id;
    end if;
  else
    new.awarded_points := 0;
  end if;
  if tg_op = 'UPDATE' and new.status <> old.status then
    new.reviewed_at := now(); new.reviewed_by := coalesce(new.reviewed_by, auth.uid());
  end if;
  return new;
end $$;

create or replace function public.prepare_recycling_submission()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.is_staff() then
    if tg_op = 'INSERT' then
      new.status := 'pending'; new.awarded_points := 0; new.verified_amount_kg := null;
      new.reviewed_by := null; new.reviewed_at := null;
      new.school_id := public.my_school_id();
    end if;
    return new;
  end if;
  if new.status = 'approved' then
    new.awarded_points := round(coalesce(new.verified_amount_kg, new.amount_kg) * 25);
  else
    new.awarded_points := 0;
  end if;
  if tg_op = 'UPDATE' and new.status <> old.status then
    new.reviewed_at := now(); new.reviewed_by := coalesce(new.reviewed_by, auth.uid());
  end if;
  return new;
end $$;

create or replace function public.prepare_research()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.is_staff() then
    if tg_op = 'INSERT' then
      new.status := 'pending'; new.awarded_points := 0; new.reviewer_feedback := null; new.reviewed_at := null;
    end if;
    return new;
  end if;
  new.awarded_points := case when new.status = 'published' then least(100, greatest(0, coalesce(new.awarded_points, 0))) else 0 end;
  if tg_op = 'UPDATE' and new.status <> old.status then
    new.reviewed_at := now();
  end if;
  return new;
end $$;

-- ── 4. Parolni tiklash (email yo'qligi uchun) ──
--  • admin — o'quvchi va mentor parolini tiklaydi
--  • bosh admin — adminlar parolini ham (boshqa bosh adminnikini emas)
create or replace function public.admin_set_password(p_user uuid, p_password text)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare
  t public.profiles;
begin
  if not public.is_admin() then
    raise exception 'Ruxsat yo''q' using errcode = '42501';
  end if;
  if char_length(coalesce(p_password, '')) < 8 or char_length(p_password) > 72 then
    raise exception 'Parol 8–72 ta belgidan iborat bo''lishi kerak';
  end if;
  select * into t from public.profiles where id = p_user;
  if not found then
    raise exception 'Foydalanuvchi topilmadi';
  end if;
  if t.is_owner and p_user <> auth.uid() then
    raise exception 'Bosh adminning parolini o''zgartirib bo''lmaydi' using errcode = '42501';
  end if;
  if t.role = 'admin' and p_user <> auth.uid() and not public.is_owner() then
    raise exception 'Admin parolini faqat bosh admin tiklaydi' using errcode = '42501';
  end if;
  update auth.users
     set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')),
         updated_at = now()
   where id = p_user;
end $$;

revoke all on function public.is_staff(), public.is_owner(), public.admin_set_password(uuid, text),
  public.protect_owner_delete() from public, anon;
grant execute on function public.is_staff(), public.is_owner(), public.admin_set_password(uuid, text) to authenticated;

-- ── 5. Ruxsatlar (RLS): mentor tekshiruv bo'limlarini ko'radi ──
drop policy if exists eco_profiles_staff_read on public.profiles;
create policy eco_profiles_staff_read on public.profiles for select to authenticated using (public.is_staff());

drop policy if exists eco_chsub_staff on public.challenge_submissions;
create policy eco_chsub_staff on public.challenge_submissions for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

drop policy if exists eco_rec_staff on public.recycling_submissions;
create policy eco_rec_staff on public.recycling_submissions for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

drop policy if exists eco_research_staff on public.eco_research;
create policy eco_research_staff on public.eco_research for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

drop policy if exists eco_proofs_read on storage.objects;
create policy eco_proofs_read on storage.objects for select to authenticated
  using (bucket_id in ('challenge-proofs', 'recycling-proofs')
         and ((storage.foldername(name))[1] = auth.uid()::text or public.is_staff()));


-- ───────────────────────────── 10. SINF RECYCLING ─────────────────────────────

-- ── 1. Jadval: sinf yozuvi uchun ustunlar ──
alter table public.recycling_submissions alter column student_id drop not null;
alter table public.recycling_submissions add column if not exists class_name text;
alter table public.recycling_submissions add column if not exists note text;

alter table public.recycling_submissions drop constraint if exists recycling_owner_check;
alter table public.recycling_submissions add constraint recycling_owner_check
  check (student_id is not null or char_length(coalesce(class_name, '')) between 1 and 20);
alter table public.recycling_submissions drop constraint if exists recycling_note_check;
alter table public.recycling_submissions add constraint recycling_note_check
  check (note is null or char_length(note) <= 300);

create index if not exists idx_rec_sub_class on public.recycling_submissions (school_id, class_name);

-- ── 2. Ruxsatlar: o'quvchi yubora olmaydi, maktab natijalarini ko'radi ──
drop policy if exists eco_rec_own_insert on public.recycling_submissions;

drop policy if exists eco_rec_school_read on public.recycling_submissions;
create policy eco_rec_school_read on public.recycling_submissions for select to authenticated
  using (status = 'approved' and student_id is null and school_id = public.my_school_id());

-- ── 3. Kiritishdagi qoidalar ──
create or replace function public.prepare_recycling_submission()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- Saytdan faqat admin yoki mentor kiritadi (SQL Editor'da auth.uid() bo'sh — ruxsat)
  if auth.uid() is not null and not public.is_staff() then
    if tg_op = 'INSERT' then
      raise exception 'Recyclingni faqat Eco Team (admin yoki mentor) kiritadi' using errcode = '42501';
    end if;
    return new;
  end if;

  if new.class_name is not null then
    new.class_name := upper(trim(new.class_name));
  end if;
  new.note := nullif(trim(coalesce(new.note, '')), '');

  if tg_op = 'INSERT' then
    new.school_id := coalesce(public.my_school_id(), new.school_id);
    -- Admin hech qaysi maktabga bog'lanmagan bo'lsa va maktab bitta bo'lsa — o'sha
    if new.school_id is null and (select count(*) from public.schools) = 1 then
      select id into new.school_id from public.schools limit 1;
    end if;
    if new.student_id is null then
      if not exists (select 1 from public.school_classes c
                     where c.school_id = new.school_id and c.class_name = new.class_name) then
        raise exception 'Bunday sinf topilmadi: %', new.class_name;
      end if;
      -- Eco Team o'zi o'lchab kiritadi — darhol tasdiqlangan
      new.status := 'approved';
      new.verified_amount_kg := coalesce(new.verified_amount_kg, new.amount_kg);
      new.reviewed_at := now();
      new.reviewed_by := coalesce(new.reviewed_by, auth.uid());
    end if;
  end if;

  if new.status = 'approved' then
    new.awarded_points := round(coalesce(new.verified_amount_kg, new.amount_kg) * 25);
  else
    new.awarded_points := 0;
  end if;
  if tg_op = 'UPDATE' and new.status <> old.status then
    new.reviewed_at := now(); new.reviewed_by := coalesce(new.reviewed_by, auth.uid());
  end if;
  return new;
end $$;

-- ── 4. Sinflar ro'yxati (admin va mentor formasi uchun) ──
create or replace function public.get_my_school_classes()
returns table (class_name text)
language sql stable security definer set search_path = public as $$
  select c.class_name
  from public.school_classes c
  where auth.uid() is not null and c.school_id = public.my_school_id()
  order by nullif(regexp_replace(c.class_name, '\D', '', 'g'), '')::int nulls last, c.class_name;
$$;

-- ── 5. Sinflar bo'yicha recycling natijalari (sayt sahifasi uchun) ──
create or replace function public.get_class_recycling()
returns table (class_name text, paper_kg numeric, plastic_kg numeric, total_kg numeric, points bigint, entries bigint)
language sql stable security definer set search_path = public as $$
  select x.cls,
         coalesce(sum(x.kg) filter (where x.material = 'paper'), 0),
         coalesce(sum(x.kg) filter (where x.material = 'plastic'), 0),
         coalesce(sum(x.kg), 0),
         coalesce(sum(x.pts), 0)::bigint,
         count(*)
  from (
    select coalesce(r.class_name, q.class_name) as cls, r.material,
           coalesce(r.verified_amount_kg, r.amount_kg) as kg, r.awarded_points as pts
    from public.recycling_submissions r
    left join public.profiles q on q.id = r.student_id
    where auth.uid() is not null and r.status = 'approved' and r.school_id = public.my_school_id()
  ) x
  where coalesce(x.cls, '') <> ''
  group by x.cls
  order by 4 desc, 1;
$$;

-- ── 6. Sinflar reytingi: sinfga yozilgan recycling ballari ham qo'shiladi ──
create or replace function public.get_school_class_leaderboard()
returns table (class_name text, student_count bigint, total_points bigint, recycling_kg numeric, approved_challenges bigint)
language sql stable security definer set search_path = public as $$
  with sid as (select public.my_school_id() as id),
  cls as (
    select c.class_name as cn from public.school_classes c, sid where c.school_id = sid.id
    union
    select p.class_name from public.profiles p, sid
    where p.school_id = sid.id and p.role = 'student' and coalesce(p.class_name, '') <> ''
  ),
  st as (
    select p.class_name as cn, count(*) as n, coalesce(sum(p.points), 0) as pts
    from public.profiles p, sid
    where p.school_id = sid.id and p.role = 'student'
    group by p.class_name
  ),
  rec as (
    select coalesce(r.class_name, q.class_name) as cn,
           sum(coalesce(r.verified_amount_kg, r.amount_kg)) as kg,
           sum(case when r.student_id is null then r.awarded_points else 0 end) as cls_pts
    from public.recycling_submissions r
    left join public.profiles q on q.id = r.student_id
    cross join sid
    where r.status = 'approved' and r.school_id = sid.id
    group by 1
  ),
  ch as (
    select q.class_name as cn, count(*) as n
    from public.challenge_submissions cs
    join public.profiles q on q.id = cs.student_id
    cross join sid
    where cs.status = 'approved' and q.school_id = sid.id
    group by q.class_name
  )
  select cls.cn,
         coalesce(st.n, 0)::bigint,
         (coalesce(st.pts, 0) + coalesce(rec.cls_pts, 0))::bigint,
         coalesce(rec.kg, 0),
         coalesce(ch.n, 0)::bigint
  from cls
  left join st  on st.cn  = cls.cn
  left join rec on rec.cn = cls.cn
  left join ch  on ch.cn  = cls.cn
  where auth.uid() is not null
  order by 3 desc, 1;
$$;

-- ── 7. Umumiy natijalar: sinf recycling ballari ham hisobga olinadi ──
create or replace function public.get_school_overall_impact()
returns table (
  paper_kg numeric, plastic_kg numeric, recycling_kg numeric, recycling_points bigint,
  approved_challenges bigint, challenge_points bigint, total_points bigint, active_students bigint
)
language sql stable security definer set search_path = public as $$
  with scope as (select public.my_school_id() as sid),
  rec as (
    select r.* from public.recycling_submissions r, scope
    where r.status = 'approved' and (scope.sid is null or r.school_id = scope.sid)
  ),
  ch as (
    select cs.* from public.challenge_submissions cs
    join public.profiles p on p.id = cs.student_id, scope
    where cs.status = 'approved' and (scope.sid is null or p.school_id = scope.sid)
  ),
  st as (
    select p.* from public.profiles p, scope
    where p.role = 'student' and (scope.sid is null or p.school_id = scope.sid)
  )
  select
    coalesce((select sum(coalesce(verified_amount_kg, amount_kg)) from rec where material = 'paper'), 0),
    coalesce((select sum(coalesce(verified_amount_kg, amount_kg)) from rec where material = 'plastic'), 0),
    coalesce((select sum(coalesce(verified_amount_kg, amount_kg)) from rec), 0),
    coalesce((select sum(awarded_points) from rec), 0)::bigint,
    (select count(*) from ch),
    coalesce((select sum(awarded_points) from ch), 0)::bigint,
    (coalesce((select sum(points) from st), 0)
     + coalesce((select sum(awarded_points) from rec where student_id is null), 0))::bigint,
    (select count(*) from st where points > 0);
$$;

revoke all on function public.get_my_school_classes(), public.get_class_recycling() from public, anon;
grant execute on function public.get_my_school_classes(), public.get_class_recycling(),
  public.get_school_class_leaderboard(), public.get_school_overall_impact() to authenticated;
grant execute on function public.get_school_overall_impact() to anon;



-- ───────────────────────────── 11. MENTORLAR (domlalar) ─────────────────────────────

create table if not exists public.mentors (
  id          bigint generated always as identity primary key,
  full_name   text not null check (char_length(trim(full_name)) between 2 and 80),
  subject     text check (subject is null or char_length(subject) <= 80),
  bio         text check (bio is null or char_length(bio) <= 500),
  photo_url   text check (photo_url is null or (char_length(photo_url) <= 500 and photo_url ~ '^https://')),
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now()
);

alter table public.mentors enable row level security;

drop policy if exists eco_mentors_read  on public.mentors;
drop policy if exists eco_mentors_admin on public.mentors;
create policy eco_mentors_read  on public.mentors for select to anon, authenticated using (true);
create policy eco_mentors_admin on public.mentors for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

grant select on public.mentors to anon, authenticated;
grant insert, update, delete on public.mentors to authenticated;

-- Rasmlar: ochiq papka, yuklash/o'chirish faqat admin
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('mentor-photos', 'mentor-photos', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists eco_mentor_photos_insert on storage.objects;
drop policy if exists eco_mentor_photos_update on storage.objects;
drop policy if exists eco_mentor_photos_delete on storage.objects;
create policy eco_mentor_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'mentor-photos' and public.is_admin());
create policy eco_mentor_photos_update on storage.objects for update to authenticated
  using (bucket_id = 'mentor-photos' and public.is_admin());
create policy eco_mentor_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'mentor-photos' and public.is_admin());


-- ───────────────────────────── 12. O'YIN, RECYCLING PARTIYALARI, GREEN FLAG ─────────────────────────────

-- ── Umumiy: yozuvga maktabni avtomatik qo'yish ──
create or replace function public.set_school_id()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.school_id is null then
    new.school_id := public.my_school_id();
  end if;
  if new.school_id is null and (select count(*) from public.schools) = 1 then
    select id into new.school_id from public.schools limit 1;
  end if;
  -- Admin boshqa maktab yozuvini o'zgartira olmasin (bitta maktab bo'lsa ham xavfsiz)
  if tg_op = 'UPDATE' then
    new.school_id := old.school_id;
  end if;
  return new;
end $$;

-- ═════════ 1. ECOSHOP ═════════
create table if not exists public.shop_items (
  id          bigint generated always as identity primary key,
  school_id   bigint references public.schools(id) on delete cascade,
  title       text not null check (char_length(trim(title)) between 2 and 80),
  description text check (description is null or char_length(description) <= 300),
  icon        text not null default '🎁' check (char_length(icon) <= 16),
  price       integer not null check (price between 1 and 100000),
  stock       integer check (stock is null or stock >= 0),
  for_class   boolean not null default false,
  active      boolean not null default true,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now()
);

create table if not exists public.shop_orders (
  id          bigint generated always as identity primary key,
  school_id   bigint references public.schools(id) on delete cascade,
  item_id     bigint references public.shop_items(id) on delete set null,
  item_title  text not null,
  student_id  uuid not null references public.profiles(id) on delete cascade,
  price       integer not null check (price > 0),
  status      text not null default 'pending' check (status in ('pending', 'delivered', 'rejected')),
  created_at  timestamptz not null default now(),
  handled_at  timestamptz
);
create index if not exists shop_orders_student_idx on public.shop_orders (student_id);

drop trigger if exists shop_items_school on public.shop_items;
create trigger shop_items_school before insert or update on public.shop_items
  for each row execute function public.set_school_id();

-- Hamyon: XP (daraja uchun) va EcoCoin (do'kon uchun) alohida
create or replace function public.my_wallet()
returns table (xp integer, earned integer, spent integer, balance integer)
language sql stable security definer set search_path = public as $$
  with p as (select coalesce(points, 0) as pts from public.profiles where id = auth.uid()),
       s as (select coalesce(sum(price), 0)::int as sp from public.shop_orders
             where student_id = auth.uid() and status <> 'rejected')
  select p.pts, p.pts, s.sp, greatest(p.pts - s.sp, 0) from p, s;
$$;

create or replace function public.buy_shop_item(p_item bigint)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  v_uid   uuid := auth.uid();
  v_pts   integer;
  v_sch   bigint;
  v_spent integer;
  it      public.shop_items;
  v_id    bigint;
begin
  if v_uid is null then raise exception 'Avval tizimga kiring' using errcode = '42501'; end if;
  -- Bir vaqtdagi ikki xaridni ketma-ket qilish uchun profilni qulflaymiz
  select coalesce(points, 0), school_id into v_pts, v_sch from public.profiles where id = v_uid for update;
  select * into it from public.shop_items where id = p_item for update;
  if not found or not it.active then raise exception 'Mahsulot topilmadi'; end if;
  if it.school_id is not null and it.school_id is distinct from v_sch then raise exception 'Mahsulot topilmadi'; end if;
  if it.stock is not null and it.stock <= 0 then raise exception 'Mahsulot tugagan'; end if;
  select coalesce(sum(price), 0) into v_spent from public.shop_orders where student_id = v_uid and status <> 'rejected';
  if v_pts - v_spent < it.price then raise exception 'EcoCoin yetarli emas'; end if;
  insert into public.shop_orders (school_id, item_id, item_title, student_id, price)
  values (coalesce(it.school_id, v_sch), it.id, it.title, v_uid, it.price) returning id into v_id;
  if it.stock is not null then
    update public.shop_items set stock = stock - 1 where id = it.id;
  end if;
  return v_id;
end $$;

-- Rad etilgan buyurtma: tanga qaytadi (spent hisobidan chiqadi), qoldiq ham qaytadi
create or replace function public.shop_order_status()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status then
    new.handled_at := now();
    if new.status = 'rejected' and old.status <> 'rejected' and new.item_id is not null then
      update public.shop_items set stock = stock + 1 where id = new.item_id and stock is not null;
    elsif old.status = 'rejected' and new.status <> 'rejected' then
      raise exception 'Rad etilgan buyurtmani qayta tiklab bo''lmaydi';
    end if;
  end if;
  -- Narx, mahsulot va egasini o'zgartirib bo'lmaydi
  new.price := old.price; new.student_id := old.student_id; new.item_id := old.item_id;
  new.item_title := old.item_title; new.school_id := old.school_id;
  return new;
end $$;
drop trigger if exists shop_order_status on public.shop_orders;
create trigger shop_order_status before update on public.shop_orders
  for each row execute function public.shop_order_status();

-- ═════════ 2. ECO LEAGUE ═════════
create or replace function public.get_league(p_month date default current_date)
returns table (class_name text, students bigint, points bigint, per_student numeric,
               recycling_kg numeric, challenges bigint, research bigint)
language sql stable security definer set search_path = public as $$
  with sid as (select public.my_school_id() as id),
  rng as (select date_trunc('month', p_month)::timestamptz as a,
                 (date_trunc('month', p_month) + interval '1 month')::timestamptz as b),
  cls as (
    select c.class_name as cn from public.school_classes c, sid where c.school_id = sid.id
    union
    select p.class_name from public.profiles p, sid
    where p.school_id = sid.id and p.role = 'student' and coalesce(p.class_name, '') <> ''
  ),
  st as (
    select p.class_name as cn, count(*) as n from public.profiles p, sid
    where p.school_id = sid.id and p.role = 'student' group by 1
  ),
  ch as (
    select q.class_name as cn, count(*) as n, sum(cs.awarded_points) as pts
    from public.challenge_submissions cs join public.profiles q on q.id = cs.student_id, sid, rng
    where cs.status = 'approved' and q.school_id = sid.id and cs.reviewed_at >= rng.a and cs.reviewed_at < rng.b
    group by 1
  ),
  rs as (
    select q.class_name as cn, count(*) as n, sum(r.awarded_points) as pts
    from public.eco_research r join public.profiles q on q.id = r.student_id, sid, rng
    where r.status = 'published' and q.school_id = sid.id and r.reviewed_at >= rng.a and r.reviewed_at < rng.b
    group by 1
  ),
  rc as (
    select coalesce(r.class_name, q.class_name) as cn,
           sum(coalesce(r.verified_amount_kg, r.amount_kg)) as kg, sum(r.awarded_points) as pts
    from public.recycling_submissions r left join public.profiles q on q.id = r.student_id, sid, rng
    where r.status = 'approved' and r.school_id = sid.id
      and coalesce(r.reviewed_at, r.submitted_at) >= rng.a and coalesce(r.reviewed_at, r.submitted_at) < rng.b
    group by 1
  )
  select cls.cn,
         coalesce(st.n, 0)::bigint,
         (coalesce(ch.pts, 0) + coalesce(rs.pts, 0) + coalesce(rc.pts, 0))::bigint as total,
         round((coalesce(ch.pts, 0) + coalesce(rs.pts, 0) + coalesce(rc.pts, 0))::numeric / greatest(coalesce(st.n, 0), 1), 1),
         coalesce(rc.kg, 0),
         coalesce(ch.n, 0)::bigint,
         coalesce(rs.n, 0)::bigint
  from cls
  left join st on st.cn = cls.cn
  left join ch on ch.cn = cls.cn
  left join rs on rs.cn = cls.cn
  left join rc on rc.cn = cls.cn
  where auth.uid() is not null
  order by 3 desc, 1;
$$;

-- ═════════ 3. RECYCLING PARTIYALARI VA ECO FUND ═════════
create table if not exists public.recycling_batches (
  id          bigint generated always as identity primary key,
  school_id   bigint references public.schools(id) on delete cascade,
  title       text not null check (char_length(trim(title)) between 2 and 120),
  paper_kg    numeric(8,2) not null default 0 check (paper_kg between 0 and 100000),
  plastic_kg  numeric(8,2) not null default 0 check (plastic_kg between 0 and 100000),
  stage       smallint not null default 1 check (stage between 1 and 6),
  income      bigint not null default 0 check (income between 0 and 1000000000),
  receipt_url text check (receipt_url is null or (char_length(receipt_url) <= 500 and receipt_url ~ '^https://')),
  note        text check (note is null or char_length(note) <= 500),
  history     jsonb not null default '[]'::jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create or replace function public.batch_history()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.history := jsonb_build_array(jsonb_build_object('stage', new.stage, 'at', now()));
  elsif new.stage is distinct from old.stage then
    new.history := coalesce(old.history, '[]'::jsonb) || jsonb_build_object('stage', new.stage, 'at', now());
  else
    new.history := old.history;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists batches_school on public.recycling_batches;
create trigger batches_school before insert or update on public.recycling_batches
  for each row execute function public.set_school_id();
drop trigger if exists batches_history on public.recycling_batches;
create trigger batches_history before insert or update on public.recycling_batches
  for each row execute function public.batch_history();

create table if not exists public.fund_projects (
  id          bigint generated always as identity primary key,
  school_id   bigint references public.schools(id) on delete cascade,
  title       text not null check (char_length(trim(title)) between 2 and 120),
  description text check (description is null or char_length(description) <= 400),
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);
drop trigger if exists fund_projects_school on public.fund_projects;
create trigger fund_projects_school before insert or update on public.fund_projects
  for each row execute function public.set_school_id();

-- Har bir o'quvchining bitta ovozi (fikrini o'zgartirishi mumkin)
create table if not exists public.fund_votes (
  student_id  uuid primary key references public.profiles(id) on delete cascade,
  project_id  bigint not null references public.fund_projects(id) on delete cascade,
  voted_at    timestamptz not null default now()
);

create or replace function public.get_fund_summary()
returns table (project_id bigint, title text, description text, votes bigint, mine boolean)
language sql stable security definer set search_path = public as $$
  select fp.id, fp.title, fp.description,
         (select count(*) from public.fund_votes v where v.project_id = fp.id),
         exists (select 1 from public.fund_votes v where v.project_id = fp.id and v.student_id = auth.uid())
  from public.fund_projects fp
  where auth.uid() is not null and fp.active and fp.school_id = public.my_school_id()
  order by 4 desc, fp.id;
$$;

create or replace function public.vote_fund_project(p_project bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Avval tizimga kiring' using errcode = '42501'; end if;
  if not exists (select 1 from public.fund_projects
                 where id = p_project and active and school_id = public.my_school_id()) then
    raise exception 'Loyiha topilmadi';
  end if;
  insert into public.fund_votes (student_id, project_id) values (auth.uid(), p_project)
  on conflict (student_id) do update set project_id = excluded.project_id, voted_at = now();
end $$;

create or replace function public.admin_reset_fund_votes()
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Ruxsat yo''q' using errcode = '42501'; end if;
  delete from public.fund_votes v using public.fund_projects fp
  where fp.id = v.project_id and fp.school_id = public.my_school_id();
end $$;

-- Kvitansiya rasmlari: ochiq (o'quvchilar ko'radi), yuklash faqat admin
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('batch-receipts', 'batch-receipts', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists eco_receipts_insert on storage.objects;
drop policy if exists eco_receipts_delete on storage.objects;
create policy eco_receipts_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'batch-receipts' and public.is_admin());
create policy eco_receipts_delete on storage.objects for delete to authenticated
  using (bucket_id = 'batch-receipts' and public.is_admin());

-- ═════════ 4. GREEN FLAG ═════════
create table if not exists public.eco_goals (
  id          bigint generated always as identity primary key,
  school_id   bigint references public.schools(id) on delete cascade,
  title       text not null check (char_length(trim(title)) between 2 and 120),
  unit        text not null default '' check (char_length(unit) <= 20),
  target      numeric(12,2) not null default 0 check (target >= 0),
  current     numeric(12,2) not null default 0 check (current >= 0),
  auto        text check (auto is null or auto in ('active_pct', 'classes_pct', 'paper_kg', 'plastic_kg', 'research')),
  sort_order  integer not null default 0
);
drop trigger if exists goals_school on public.eco_goals;
create trigger goals_school before insert or update on public.eco_goals
  for each row execute function public.set_school_id();

create or replace function public.get_goal_auto()
returns table (active_pct numeric, classes_pct numeric, paper_kg numeric, plastic_kg numeric, research bigint)
language sql stable security definer set search_path = public as $$
  with sid as (select public.my_school_id() as id),
  stu as (select p.id, p.points, p.class_name from public.profiles p, sid where p.school_id = sid.id and p.role = 'student'),
  cls as (select c.class_name from public.school_classes c, sid where c.school_id = sid.id),
  rec as (
    select r.material, coalesce(r.class_name, q.class_name) as cn, coalesce(r.verified_amount_kg, r.amount_kg) as kg
    from public.recycling_submissions r left join public.profiles q on q.id = r.student_id, sid
    where r.status = 'approved' and r.school_id = sid.id
  ),
  activec as (
    select distinct class_name as cn from stu where points > 0
    union select distinct cn from rec where cn is not null
  )
  select
    round(100.0 * (select count(*) from stu where points > 0) / greatest((select count(*) from stu), 1), 1),
    round(100.0 * (select count(*) from cls where class_name in (select cn from activec)) / greatest((select count(*) from cls), 1), 1),
    coalesce((select sum(kg) from rec where material = 'paper'), 0),
    coalesce((select sum(kg) from rec where material = 'plastic'), 0),
    (select count(*) from public.eco_research r join stu on stu.id = r.student_id where r.status = 'published')
  where auth.uid() is not null;
$$;

create table if not exists public.committee_members (
  id          bigint generated always as identity primary key,
  school_id   bigint references public.schools(id) on delete cascade,
  full_name   text not null check (char_length(trim(full_name)) between 2 and 80),
  role_title  text check (role_title is null or char_length(role_title) <= 80),
  class_name  text check (class_name is null or char_length(class_name) <= 20),
  sort_order  integer not null default 0
);
create table if not exists public.committee_meetings (
  id          bigint generated always as identity primary key,
  school_id   bigint references public.schools(id) on delete cascade,
  meet_date   date not null,
  title       text not null check (char_length(trim(title)) between 2 and 160),
  minutes     text check (minutes is null or char_length(minutes) <= 5000),
  decisions   text check (decisions is null or char_length(decisions) <= 3000)
);
create table if not exists public.action_tasks (
  id          bigint generated always as identity primary key,
  school_id   bigint references public.schools(id) on delete cascade,
  step        text not null default 'action' check (step in ('committee', 'review', 'curriculum', 'action', 'monitoring', 'inform', 'ecocode')),
  title       text not null check (char_length(trim(title)) between 2 and 200),
  owner_name  text check (owner_name is null or char_length(owner_name) <= 80),
  deadline    date,
  status      text not null default 'todo' check (status in ('todo', 'doing', 'done')),
  created_at  timestamptz not null default now()
);
drop trigger if exists cm_school on public.committee_members;
create trigger cm_school before insert or update on public.committee_members for each row execute function public.set_school_id();
drop trigger if exists cmt_school on public.committee_meetings;
create trigger cmt_school before insert or update on public.committee_meetings for each row execute function public.set_school_id();
drop trigger if exists at_school on public.action_tasks;
create trigger at_school before insert or update on public.action_tasks for each row execute function public.set_school_id();

-- ═════════ RUXSATLAR (RLS) ═════════
do $$
declare t text;
begin
  foreach t in array array['shop_items', 'recycling_batches', 'fund_projects', 'eco_goals',
                           'committee_members', 'committee_meetings', 'action_tasks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists eco_%s_read on public.%I', t, t);
    execute format('drop policy if exists eco_%s_admin on public.%I', t, t);
    execute format('create policy eco_%s_read on public.%I for select to authenticated using (school_id = public.my_school_id() or public.is_admin())', t, t);
    execute format('create policy eco_%s_admin on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t, t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

alter table public.shop_orders enable row level security;
drop policy if exists eco_orders_own on public.shop_orders;
drop policy if exists eco_orders_admin on public.shop_orders;
create policy eco_orders_own on public.shop_orders for select to authenticated using (student_id = auth.uid());
create policy eco_orders_admin on public.shop_orders for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select, update, delete on public.shop_orders to authenticated;

alter table public.fund_votes enable row level security;
drop policy if exists eco_votes_own on public.fund_votes;
create policy eco_votes_own on public.fund_votes for select to authenticated using (student_id = auth.uid());
grant select on public.fund_votes to authenticated;

revoke all on function public.set_school_id(), public.batch_history(), public.shop_order_status() from public, anon, authenticated;
revoke all on function public.my_wallet(), public.buy_shop_item(bigint), public.get_league(date), public.get_fund_summary(),
  public.vote_fund_project(bigint), public.admin_reset_fund_votes(), public.get_goal_auto() from public, anon;
grant execute on function public.my_wallet(), public.buy_shop_item(bigint), public.get_league(date), public.get_fund_summary(),
  public.vote_fund_project(bigint), public.admin_reset_fund_votes(), public.get_goal_auto() to authenticated;

-- ═════════ BOSHLANG'ICH MA'LUMOT (faqat bo'sh bo'lsa) ═════════
insert into public.shop_items (school_id, title, description, icon, price, for_class, sort_order)
select s.id, x.t, x.d, x.i, x.p, x.c, x.o
from public.schools s
cross join (values
  ('Eco Hero nishoni', 'Profilingizga maxsus nishon', '🏅', 100, false, 1),
  ('Timo profil bezagi', 'Timo bilan profil ramkasi', '🐢', 150, false, 2),
  ('Ekologik bloknot', 'Qayta ishlangan qog‘ozdan', '📒', 300, false, 3),
  ('Kitob', 'Tabiat haqida kitob', '📚', 500, false, 4),
  ('Sinf uchun o‘simlik', 'Sinf xonasiga gul', '🌱', 600, true, 5),
  ('Sinf uchun kubok', 'Eng faol sinfga', '🏆', 1500, true, 6)
) as x(t, d, i, p, c, o)
where s.code = 'ECOIXMI' and not exists (select 1 from public.shop_items);

insert into public.eco_goals (school_id, title, unit, target, auto, sort_order)
select s.id, x.t, x.u, x.v, x.a, x.o
from public.schools s
cross join (values
  ('Faol o‘quvchilar', '%', 70, 'active_pct', 1),
  ('Ishtirok etuvchi sinflar', '%', 100, 'classes_pct', 2),
  ('Qog‘oz recycling', 'kg', 500, 'paper_kg', 3),
  ('Plastik recycling', 'kg', 200, 'plastic_kg', 4),
  ('Aralash chiqindilarni kamaytirish', '%', 30, null, 5),
  ('Elektr sarfini kamaytirish', '%', 10, null, 6),
  ('Ekologik tadqiqotlar', 'ta', 15, 'research', 7),
  ('Fanlarga integratsiya', 'fan', 5, null, 8),
  ('Hamkor tashkilotlar', 'ta', 3, null, 9),
  ('Eco Committee yig‘ilishlari', 'ta', 9, null, 10),
  ('O‘quvchilar tashabbuslari', 'ta', 20, null, 11)
) as x(t, u, v, a, o)
where s.code = 'ECOIXMI' and not exists (select 1 from public.eco_goals);


-- ───────────────────────────── 13. VOLONTYORLAR, TIMO DUNYOSI O'YINI ─────────────────────────────
-- ═════════ 1. VOLONTYOR ROLI ═════════
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('student', 'mentor', 'admin', 'volunteer'));

create or replace function public.is_volunteer()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'volunteer');
$$;

create table if not exists public.volunteer_logs (
  id                bigint generated always as identity primary key,
  student_id        uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  school_id         bigint references public.schools(id) on delete cascade,
  work_date         date not null default current_date,
  title             text not null check (char_length(trim(title)) between 3 and 160),
  description       text check (description is null or char_length(description) <= 2000),
  hours             numeric(5,2) not null check (hours > 0 and hours <= 12),
  approved_hours    numeric(5,2) check (approved_hours is null or (approved_hours >= 0 and approved_hours <= 12)),
  proof_url         text check (proof_url is null or char_length(proof_url) <= 300),
  status            text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  awarded_points    integer not null default 0 check (awarded_points between 0 and 100),
  reviewer_feedback text check (reviewer_feedback is null or char_length(reviewer_feedback) <= 1000),
  reviewed_by       uuid references public.profiles(id) on delete set null,
  reviewed_at       timestamptz,
  submitted_at      timestamptz not null default now()
);
create index if not exists volunteer_logs_student_idx on public.volunteer_logs (student_id);
create index if not exists volunteer_logs_status_idx on public.volunteer_logs (status);

-- Yozish qoidalari: volontyor faqat "kutilmoqda" holatida, o'z nomidan yozadi
create or replace function public.prepare_volunteer_log()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    new.student_id := old.student_id;
    new.school_id  := old.school_id;
    new.submitted_at := old.submitted_at;
  end if;

  if not public.is_admin() then
    if tg_op = 'INSERT' then
      if not public.is_volunteer() then
        raise exception 'Faqat volontyorlar ish soatini yubora oladi' using errcode = '42501';
      end if;
      new.student_id := auth.uid();
      new.school_id  := public.my_school_id();
      new.submitted_at := now();
    elsif old.status <> 'pending' then
      raise exception 'Tekshirilgan yozuvni o''zgartirib bo''lmaydi' using errcode = '42501';
    end if;
    if new.work_date > current_date then
      raise exception 'Kelajakdagi sana kiritib bo''lmaydi';
    end if;
    new.status := 'pending';
    new.awarded_points := 0;
    new.approved_hours := null;
    new.reviewer_feedback := null;
    new.reviewed_by := null;
    new.reviewed_at := null;
    return new;
  end if;

  -- Admin
  if new.school_id is null then
    new.school_id := (select school_id from public.profiles where id = new.student_id);
  end if;
  if new.status = 'approved' then
    new.approved_hours := least(new.hours, coalesce(new.approved_hours, new.hours));
    new.awarded_points := least(100, greatest(0, coalesce(new.awarded_points, 0)));
  else
    new.approved_hours := null;
    new.awarded_points := 0;
  end if;
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    new.reviewed_at := case when new.status = 'pending' then null else now() end;
    new.reviewed_by := case when new.status = 'pending' then null else auth.uid() end;
  end if;
  return new;
end $$;

drop trigger if exists prepare_volunteer on public.volunteer_logs;
create trigger prepare_volunteer before insert or update on public.volunteer_logs
  for each row execute function public.prepare_volunteer_log();
-- Ball profilga mavjud umumiy funksiya orqali yoziladi (tasdiq/qaytarish/o'chirish)
drop trigger if exists sync_points on public.volunteer_logs;
create trigger sync_points after insert or update or delete on public.volunteer_logs
  for each row execute function public.sync_points();

alter table public.volunteer_logs enable row level security;
drop policy if exists eco_vol_own_read on public.volunteer_logs;
drop policy if exists eco_vol_own_insert on public.volunteer_logs;
drop policy if exists eco_vol_own_update on public.volunteer_logs;
drop policy if exists eco_vol_own_delete on public.volunteer_logs;
drop policy if exists eco_vol_admin on public.volunteer_logs;
create policy eco_vol_own_read on public.volunteer_logs for select to authenticated
  using (student_id = auth.uid() or public.is_admin());
create policy eco_vol_own_insert on public.volunteer_logs for insert to authenticated
  with check (student_id = auth.uid() and public.is_volunteer());
create policy eco_vol_own_update on public.volunteer_logs for update to authenticated
  using (student_id = auth.uid() and status = 'pending') with check (student_id = auth.uid());
create policy eco_vol_own_delete on public.volunteer_logs for delete to authenticated
  using (student_id = auth.uid() and status = 'pending');
create policy eco_vol_admin on public.volunteer_logs for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.volunteer_logs to authenticated;

-- Ish rasmlari (yopiq papka: faqat egasi va admin ko'radi)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('volunteer-proofs', 'volunteer-proofs', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists eco_vol_proofs_insert on storage.objects;
drop policy if exists eco_vol_proofs_read on storage.objects;
drop policy if exists eco_vol_proofs_delete on storage.objects;
create policy eco_vol_proofs_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'volunteer-proofs' and (storage.foldername(name))[1] = auth.uid()::text);
create policy eco_vol_proofs_read on storage.objects for select to authenticated
  using (bucket_id = 'volunteer-proofs' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
create policy eco_vol_proofs_delete on storage.objects for delete to authenticated
  using (bucket_id = 'volunteer-proofs' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- Volontyorlar reytingi (faqat tasdiqlangan soatlar)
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
    and (p.school_id = public.my_school_id() or public.my_school_id() is null)
    and auth.uid() is not null
  group by p.id, p.full_name
  order by 3 desc, 2;
$$;

-- Bitta volontyorning jami tasdiqlangan soati (profil va sertifikat uchun)
create or replace function public.my_volunteer_hours(p_user uuid default null)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(sum(approved_hours), 0) from public.volunteer_logs
  where status = 'approved'
    and student_id = coalesce(p_user, auth.uid())
    and (coalesce(p_user, auth.uid()) = auth.uid() or public.is_staff());
$$;

-- ═════════ 2. TIMO DUNYOSI O'YINI ═════════
create table if not exists public.game_scores (
  student_id       uuid primary key references public.profiles(id) on delete cascade,
  best             integer not null default 0 check (best between 0 and 100000),
  plays            integer not null default 0,
  last_reward_date date,
  updated_at       timestamptz not null default now()
);
alter table public.game_scores enable row level security;
drop policy if exists eco_game_own on public.game_scores;
create policy eco_game_own on public.game_scores for select to authenticated using (student_id = auth.uid());
grant select on public.game_scores to authenticated;

-- O'yin natijasini saqlash. Qaytaradi: eng yaxshi natija, bugungi mukofot (0 — berilmagan)
create or replace function public.submit_game_score(p_score integer)
returns table (best integer, reward integer, rewarded_today boolean)
language plpgsql security definer set search_path = public as $$
declare
  v_score  integer := least(greatest(coalesce(p_score, 0), 0), 20000);
  v_reward integer := 0;
  v_row    public.game_scores;
begin
  if auth.uid() is null then
    raise exception 'Avval kiring' using errcode = '42501';
  end if;

  insert into public.game_scores (student_id) values (auth.uid()) on conflict (student_id) do nothing;
  select * into v_row from public.game_scores where student_id = auth.uid() for update;

  -- Kuniga bir marta: 100 ochkoga 1 ball, ko'pi bilan 10 ball (kamida 100 ochko kerak)
  if v_score >= 100 and (v_row.last_reward_date is null or v_row.last_reward_date < current_date) then
    v_reward := least(10, v_score / 100);
  end if;

  update public.game_scores g
     set best = greatest(g.best, v_score),
         plays = g.plays + 1,
         last_reward_date = case when v_reward > 0 then current_date else g.last_reward_date end,
         updated_at = now()
   where g.student_id = auth.uid()
  returning * into v_row;

  if v_reward > 0 then
    perform set_config('eco.points_sync', '1', true);
    update public.profiles set points = points + v_reward where id = auth.uid();
    perform set_config('eco.points_sync', '', true);
  end if;

  return query select v_row.best, v_reward, (v_row.last_reward_date = current_date);
end $$;

-- Maktab bo'yicha eng yaxshi o'yinchilar
create or replace function public.get_game_top()
returns table (student_id uuid, full_name text, class_name text, best integer)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, p.class_name, g.best
  from public.game_scores g
  join public.profiles p on p.id = g.student_id
  where g.best > 0
    and auth.uid() is not null
    and (p.school_id = public.my_school_id() or public.my_school_id() is null)
  order by g.best desc, g.updated_at
  limit 10;
$$;

revoke all on function public.is_volunteer(), public.get_volunteer_board(), public.my_volunteer_hours(uuid),
  public.submit_game_score(integer), public.get_game_top() from public, anon;
grant execute on function public.is_volunteer(), public.get_volunteer_board(), public.my_volunteer_hours(uuid),
  public.submit_game_score(integer), public.get_game_top() to authenticated;

-- ───────────────────────────── 14. TIMO: SHAXSIY YORDAMCHI VA VIRTUAL BOG' ─────────────────────────────


create table if not exists public.timo_profiles (
  student_id uuid primary key default auth.uid() references public.profiles(id) on delete cascade,
  outfit     text not null default 'none' check (outfit in ('none', 'leaf', 'cap', 'explorer', 'grad', 'crown')),
  updated_at timestamptz not null default now()
);

alter table public.timo_profiles enable row level security;
drop policy if exists eco_timo_own on public.timo_profiles;
create policy eco_timo_own on public.timo_profiles for select to authenticated using (student_id = auth.uid());
-- Yozish faqat set_timo_outfit() orqali (to'g'ridan-to'g'ri insert/update yo'q)
revoke insert, update, delete on public.timo_profiles from authenticated, anon;
grant select on public.timo_profiles to authenticated;

-- Kiyim uchun kerakli XP (lib/timo.ts bilan bir xil)
create or replace function public.timo_outfit_min(p_outfit text)
returns integer language sql immutable as $$
  select case p_outfit
    when 'none' then 0 when 'leaf' then 100 when 'cap' then 300
    when 'explorer' then 700 when 'grad' then 1500 when 'crown' then 3000
    else null end;
$$;

-- Timo holati: ishlar soni, XP va tanlangan kiyim
create or replace function public.get_timo_state()
returns table (tasks integer, challenges integer, research integer, volunteer integer, xp integer, outfit text)
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_ch  integer := 0;
  v_rs  integer := 0;
  v_vol integer := 0;
  v_xp  integer := 0;
  v_out text := 'none';
begin
  if v_uid is null then
    raise exception 'Avval kiring' using errcode = '42501';
  end if;
  select count(*) into v_ch from public.challenge_submissions where student_id = v_uid and status = 'approved';
  select count(*) into v_rs from public.eco_research where student_id = v_uid and status = 'published';
  if to_regclass('public.volunteer_logs') is not null then
    execute 'select count(*) from public.volunteer_logs where student_id = $1 and status = ''approved'''
      into v_vol using v_uid;
  end if;
  select coalesce(points, 0) into v_xp from public.profiles where id = v_uid;
  select t.outfit into v_out from public.timo_profiles t where t.student_id = v_uid;
  -- Daraja keyinroq tushgan bo'lsa (ball qaytarilgan), kiyim ko'rinmaydi, lekin saqlanib qoladi
  if v_out is null or public.timo_outfit_min(v_out) > v_xp then
    v_out := 'none';
  end if;
  return query select v_ch + v_rs + v_vol, v_ch, v_rs, v_vol, v_xp, v_out;
end $$;

-- Kiyimni tanlash (faqat ochilgan bo'lsa)
create or replace function public.set_timo_outfit(p_outfit text)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_min integer := public.timo_outfit_min(p_outfit);
  v_xp  integer;
begin
  if auth.uid() is null then
    raise exception 'Avval kiring' using errcode = '42501';
  end if;
  if v_min is null then
    raise exception 'Bunday kiyim yo''q';
  end if;
  select coalesce(points, 0) into v_xp from public.profiles where id = auth.uid();
  if v_xp < v_min then
    raise exception 'Bu kiyim hali ochilmagan' using errcode = '42501';
  end if;
  insert into public.timo_profiles (student_id, outfit, updated_at)
  values (auth.uid(), p_outfit, now())
  on conflict (student_id) do update set outfit = excluded.outfit, updated_at = now();
  return p_outfit;
end $$;

revoke all on function public.get_timo_state(), public.set_timo_outfit(text), public.timo_outfit_min(text) from public, anon;
grant execute on function public.get_timo_state(), public.set_timo_outfit(text), public.timo_outfit_min(text) to authenticated;


-- ───────────────────────────── 15. TIMO: EKO-SHAHAR — SAQLANGAN O'YINLAR ─────────────────────────────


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


-- ───────────────────────────── 16. AMALLAR JURNALI, QURILMALAR, PROFIL TAHRIRI ─────────────────────────────


-- ─────────────── 1. AMALLAR JURNALI ───────────────
create table if not exists public.audit_log (
  id          bigint generated always as identity primary key,
  at          timestamptz not null default now(),
  actor       uuid,
  actor_name  text,
  actor_role  text,
  action      text not null check (action in ('INSERT', 'UPDATE', 'DELETE', 'PASSWORD')),
  table_name  text not null,
  record_id   text,
  old_data    jsonb,
  new_data    jsonb
);
create index if not exists audit_log_at_idx on public.audit_log (at desc);
create index if not exists audit_log_actor_idx on public.audit_log (actor, at desc);

alter table public.audit_log enable row level security;
drop policy if exists eco_audit_owner_read on public.audit_log;
create policy eco_audit_owner_read on public.audit_log for select to authenticated using (public.is_owner());
revoke all on public.audit_log from anon;
revoke insert, update, delete, truncate on public.audit_log from authenticated;
grant select on public.audit_log to authenticated;

-- Jurnal yozuvlarini hech kim o'zgartira olmaydi (SQL Editor'dan ham faqat ataylab)
create or replace function public.audit_log_readonly()
returns trigger language plpgsql as $$
begin
  if auth.uid() is not null then
    raise exception 'Amallar jurnalini o''zgartirib bo''lmaydi' using errcode = '42501';
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists audit_log_readonly on public.audit_log;
create trigger audit_log_readonly before update or delete on public.audit_log
  for each row execute function public.audit_log_readonly();

-- Bitta yozuv qo'shish (ichki yordamchi)
create or replace function public.audit_write(p_action text, p_table text, p_record text, p_old jsonb, p_new jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_name text;
  v_role text;
begin
  if v_uid is null then
    return;
  end if;
  select full_name, role into v_name, v_role from public.profiles where id = v_uid;
  insert into public.audit_log (actor, actor_name, actor_role, action, table_name, record_id, old_data, new_data)
  values (v_uid, v_name, v_role, p_action, p_table, p_record, p_old, p_new);
end $$;
revoke all on function public.audit_write(text, text, text, jsonb, jsonb) from public, anon, authenticated;

-- Jadvallardagi o'zgarishlarni yozuvchi trigger
create or replace function public.audit_row()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_old jsonb;
  v_new jsonb;
  v_id text;
  k text;
  d_old jsonb := '{}'::jsonb;
  d_new jsonb := '{}'::jsonb;
begin
  -- Faqat sayt orqali ishlagan xodimlar (admin/mentor) amallari.
  -- Ballarni avtomatik qayta hisoblash yozilmaydi.
  if auth.uid() is null or not public.is_staff() then
    return coalesce(new, old);
  end if;
  if coalesce(current_setting('eco.points_sync', true), '') = '1' then
    return coalesce(new, old);
  end if;

  if tg_op = 'INSERT' then
    v_new := to_jsonb(new);
    v_id := coalesce(v_new ->> 'id', v_new ->> 'key', v_new ->> 'student_id');
    perform public.audit_write('INSERT', tg_table_name, v_id, null, v_new);
  elsif tg_op = 'DELETE' then
    v_old := to_jsonb(old);
    v_id := coalesce(v_old ->> 'id', v_old ->> 'key', v_old ->> 'student_id');
    perform public.audit_write('DELETE', tg_table_name, v_id, v_old, null);
  else
    v_old := to_jsonb(old);
    v_new := to_jsonb(new);
    for k in select jsonb_object_keys(v_new) loop
      if (v_new -> k) is distinct from (v_old -> k) and k not in ('updated_at') then
        d_old := d_old || jsonb_build_object(k, v_old -> k);
        d_new := d_new || jsonb_build_object(k, v_new -> k);
      end if;
    end loop;
    if d_new = '{}'::jsonb then
      return new;
    end if;
    -- Kimga tegishli ekanini ko'rsatish uchun nom/sarlavhani ham saqlaymiz
    for k in select unnest(array['full_name', 'title', 'name', 'item_title']) loop
      if v_new ? k and not d_new ? k then
        d_new := d_new || jsonb_build_object('_label', v_new -> k);
        exit;
      end if;
    end loop;
    v_id := coalesce(v_new ->> 'id', v_new ->> 'key', v_new ->> 'student_id');
    perform public.audit_write('UPDATE', tg_table_name, v_id, d_old, d_new);
  end if;
  return coalesce(new, old);
end $$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'schools', 'school_classes', 'challenges', 'challenge_submissions', 'recycling_submissions',
    'eco_research', 'eco_events', 'site_content', 'mentors', 'shop_items', 'shop_orders', 'recycling_batches',
    'fund_projects', 'eco_goals', 'committee_members', 'committee_meetings', 'action_tasks', 'volunteer_logs'
  ] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists zz_audit on public.%I', t);
      execute format('create trigger zz_audit after insert or update or delete on public.%I for each row execute function public.audit_row()', t);
    end if;
  end loop;
end $$;

-- Parol tiklash ham jurnalga yoziladi (parolning o'zi emas!)
create or replace function public.admin_set_password(p_user uuid, p_password text)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare
  t public.profiles;
begin
  if not public.is_admin() then
    raise exception 'Ruxsat yo''q' using errcode = '42501';
  end if;
  if char_length(coalesce(p_password, '')) < 8 or char_length(p_password) > 72 then
    raise exception 'Parol 8–72 ta belgidan iborat bo''lishi kerak';
  end if;
  select * into t from public.profiles where id = p_user;
  if not found then
    raise exception 'Foydalanuvchi topilmadi';
  end if;
  if t.is_owner and p_user <> auth.uid() then
    raise exception 'Bosh adminning parolini o''zgartirib bo''lmaydi' using errcode = '42501';
  end if;
  if t.role = 'admin' and p_user <> auth.uid() and not public.is_owner() then
    raise exception 'Admin parolini faqat bosh admin tiklaydi' using errcode = '42501';
  end if;
  update auth.users
     set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')),
         updated_at = now()
   where id = p_user;
  perform public.audit_write('PASSWORD', 'profiles', p_user::text, null,
    jsonb_build_object('_label', t.full_name, 'username', t.username));
end $$;
revoke all on function public.admin_set_password(uuid, text) from public, anon;
grant execute on function public.admin_set_password(uuid, text) to authenticated;

-- ─────────────── 2. QURILMALAR (SESSIYALAR) ───────────────
-- Faol sessiya: muddati o'tmagan va so'nggi 30 kunda ishlatilgan
create or replace function public.my_sessions()
returns table (id uuid, created_at timestamptz, last_active timestamptz, user_agent text, ip text, current boolean)
language plpgsql stable security definer set search_path = public, auth as $$
declare
  v_cur text := coalesce(auth.jwt() ->> 'session_id', '');
begin
  if auth.uid() is null then
    raise exception 'Avval kiring' using errcode = '42501';
  end if;
  return query
    select (j ->> 'id')::uuid,
           (j ->> 'created_at')::timestamptz,
           coalesce((j ->> 'refreshed_at')::timestamptz, (j ->> 'updated_at')::timestamptz, (j ->> 'created_at')::timestamptz),
           left(j ->> 'user_agent', 300),
           j ->> 'ip',
           (j ->> 'id') = v_cur
      from (select to_jsonb(s) j from auth.sessions s where s.user_id = auth.uid()) x
     where ((j ->> 'not_after') is null or (j ->> 'not_after')::timestamptz > now())
       and coalesce((j ->> 'refreshed_at')::timestamptz, (j ->> 'updated_at')::timestamptz, (j ->> 'created_at')::timestamptz) > now() - interval '30 days'
     order by 3 desc;
end $$;

-- O'z qurilmalaridan birini chiqarish (joriy qurilmani emas)
create or replace function public.revoke_my_session(p_id uuid)
returns boolean language plpgsql security definer set search_path = public, auth as $$
declare
  n integer;
begin
  if auth.uid() is null then
    raise exception 'Avval kiring' using errcode = '42501';
  end if;
  if p_id::text = coalesce(auth.jwt() ->> 'session_id', '') then
    raise exception 'Joriy qurilmadan «Chiqish» tugmasi orqali chiqing';
  end if;
  delete from auth.sessions where id = p_id and user_id = auth.uid();
  get diagnostics n = row_count;
  return n > 0;
end $$;

-- Admin uchun: har bir foydalanuvchining faol qurilmalari soni
create or replace function public.admin_device_counts()
returns table (user_id uuid, devices integer, last_active timestamptz)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.is_admin() then
    raise exception 'Ruxsat yo''q' using errcode = '42501';
  end if;
  return query
    select (j ->> 'user_id')::uuid,
           count(*)::integer,
           max(coalesce((j ->> 'refreshed_at')::timestamptz, (j ->> 'updated_at')::timestamptz, (j ->> 'created_at')::timestamptz))
      from (select to_jsonb(s) j from auth.sessions s) x
     where ((j ->> 'not_after') is null or (j ->> 'not_after')::timestamptz > now())
       and coalesce((j ->> 'refreshed_at')::timestamptz, (j ->> 'updated_at')::timestamptz, (j ->> 'created_at')::timestamptz) > now() - interval '30 days'
     group by 1;
end $$;

revoke all on function public.my_sessions(), public.revoke_my_session(uuid), public.admin_device_counts() from public, anon;
grant execute on function public.my_sessions(), public.revoke_my_session(uuid), public.admin_device_counts() to authenticated;

-- ─────────────── 3. PROFIL: ISM VA RASM ───────────────
alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles drop constraint if exists profiles_avatar_url_check;
alter table public.profiles add constraint profiles_avatar_url_check
  check (avatar_url is null or (avatar_url ~ '^https://' and char_length(avatar_url) <= 500));

create or replace function public.update_my_profile(p_full_name text, p_avatar_url text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_name text := regexp_replace(btrim(coalesce(p_full_name, '')), '\s+', ' ', 'g');
  v_url text := nullif(btrim(coalesce(p_avatar_url, '')), '');
begin
  if auth.uid() is null then
    raise exception 'Avval kiring' using errcode = '42501';
  end if;
  if char_length(v_name) < 3 or char_length(v_name) > 60 then
    raise exception 'Ism 3–60 ta belgidan iborat bo''lsin';
  end if;
  -- Raqam va maxsus belgilar taqiqlangan (lotin, kirill va tutuq belgilari ruxsat)
  if v_name ~ '[0-9<>{}@#$%^&*=+_/\|~"!?;:()]' or v_name ~ '[\[\]]' then
    raise exception 'Ismda faqat harflar, bo''shliq va tutuq belgisi bo''lsin';
  end if;
  -- Rasm faqat o'zining "avatars/<id>/" papkasidan bo'lishi mumkin
  if v_url is not null and (v_url !~ '^https://' or position(('/storage/v1/object/public/avatars/' || auth.uid()::text || '/') in v_url) = 0) then
    raise exception 'Rasm manzili noto''g''ri' using errcode = '42501';
  end if;
  update public.profiles set full_name = v_name, avatar_url = v_url where id = auth.uid();
end $$;
revoke all on function public.update_my_profile(text, text) from public, anon;
grant execute on function public.update_my_profile(text, text) to authenticated;

-- Rasmlar uchun ochiq bucket: har kim faqat o'z papkasiga yozadi
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars', 'avatars', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists eco_avatars_insert on storage.objects;
drop policy if exists eco_avatars_update on storage.objects;
drop policy if exists eco_avatars_delete on storage.objects;
create policy eco_avatars_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy eco_avatars_update on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy eco_avatars_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));


-- ───────────────────────────── 17. PIXEL OLAMI (ko'p o'yinchili pixel o'yin) ─────────────────────────────


-- ─────────────── YORDAMCHILAR ───────────────
create or replace function public.game_now_local()
returns timestamp language sql stable as $$ select (now() at time zone 'Asia/Tashkent') $$;

create or replace function public.game_today()
returns date language sql stable as $$ select (now() at time zone 'Asia/Tashkent')::date $$;

-- Hafta dushanba 00:00 dan, oy 1-kun 00:00 dan (Toshkent)
create or replace function public.game_week_start()
returns timestamptz language sql stable as $$
  select (date_trunc('week', now() at time zone 'Asia/Tashkent')) at time zone 'Asia/Tashkent'
$$;
create or replace function public.game_month_start()
returns timestamptz language sql stable as $$
  select (date_trunc('month', now() at time zone 'Asia/Tashkent')) at time zone 'Asia/Tashkent'
$$;

create or replace function public.game_quiet_now()
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  return coalesce((select quiet_enabled from public.game_settings where id = 1), true)
     and (extract(hour from now() at time zone 'Asia/Tashkent') >= 22
          or extract(hour from now() at time zone 'Asia/Tashkent') < 6);
end $$;

-- ─────────────── SOZLAMALAR ───────────────
create table if not exists public.game_settings (
  id            integer primary key default 1 check (id = 1),
  quiet_enabled boolean not null default true,
  updated_at    timestamptz not null default now()
);
insert into public.game_settings (id) values (1) on conflict (id) do nothing;

-- ─────────────── O'YINCHILAR ───────────────
create table if not exists public.game_players (
  student_id     uuid primary key references public.profiles(id) on delete cascade,
  school_id      bigint,
  avatar         jsonb not null default '{"base":0}'::jsonb,
  sprite         text,              -- 16×24 pixel sprayt (data:image/png;base64), tasdiqlansa ko'rinadi
  sprite_status  text not null default 'none' check (sprite_status in ('none', 'pending', 'approved', 'rejected')),
  house          jsonb not null default '{"roof":"red","wall":"cream"}'::jsonb,
  pet            text,
  upgrades       text[] not null default '{}',
  coins          integer not null default 20 check (coins >= 0),
  xp_total       integer not null default 0,
  day            date not null default public.game_today(),
  energy_used    integer not null default 0,
  bonus_energy   integer not null default 0,
  day_xp         integer not null default 0,
  day_coins      integer not null default 0,
  golden_seeds   integer not null default 0 check (golden_seeds >= 0),
  carrying       integer not null default 0 check (carrying between 0 and 3),
  last_chat_at   timestamptz,
  muted_until    timestamptz,
  jail_until     timestamptz,
  is_police      boolean not null default false,
  police_recommended boolean not null default false,
  false_arrests  integer not null default 0,
  police_ignored integer not null default 0,
  last_decree_on date,
  tutorial_done  boolean not null default false,
  last_seen      timestamptz,
  created_at     timestamptz not null default now(),
  constraint game_sprite_size check (sprite is null or (sprite ~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' and char_length(sprite) < 6000))
);
create index if not exists game_players_school_idx on public.game_players (school_id);

create table if not exists public.game_plots (
  owner      uuid not null references public.game_players(student_id) on delete cascade,
  slot       smallint not null check (slot between 0 and 5),
  crop       text check (crop in ('sabzi', 'qulupnay', 'qovoq')),
  golden     boolean not null default false,
  planted_at timestamptz,
  ready_at   timestamptz,
  watered    boolean not null default false,
  last_crop  text,
  primary key (owner, slot)
);

create table if not exists public.game_waterings (
  plot_owner uuid not null,
  slot       smallint not null,
  helper     uuid not null,
  device     text,
  day        date not null default public.game_today(),
  at         timestamptz not null default now(),
  primary key (helper, plot_owner, day)
);
create index if not exists game_waterings_owner_idx on public.game_waterings (plot_owner, day);

create table if not exists public.game_placed (
  id    bigint generated always as identity primary key,
  owner uuid not null references public.game_players(student_id) on delete cascade,
  item  text not null,
  dx    smallint not null check (dx between 0 and 4),
  dy    smallint not null check (dy between 0 and 1),
  created_at timestamptz not null default now(),
  unique (owner, dx, dy)
);

-- XP jurnali (saylovlar haftalik/oylik XP bo'yicha)
create table if not exists public.game_xp_log (
  id      bigint generated always as identity primary key,
  student_id uuid not null references public.game_players(student_id) on delete cascade,
  school_id bigint,
  amount  integer not null,
  source  text not null,
  at      timestamptz not null default now()
);
create index if not exists game_xp_log_idx on public.game_xp_log (school_id, at);
create index if not exists game_xp_log_student_idx on public.game_xp_log (student_id, at);

-- Haqiqiy eko-vazifa mukofotlari (o'yinda «olish» kerak)
create table if not exists public.game_rewards (
  id         bigint generated always as identity primary key,
  student_id uuid not null references public.profiles(id) on delete cascade,
  source     text not null,
  source_id  text not null,
  xp         integer not null default 100,
  coins      integer not null default 60,
  energy     integer not null default 30,
  golden     integer not null default 1,
  claimed    boolean not null default false,
  created_at timestamptz not null default now(),
  unique (source, source_id)
);

-- ─────────────── CHAT, SHIKOYAT, QOIDABUZARLIK ───────────────
create table if not exists public.game_chat (
  id         bigint generated always as identity primary key,
  room       text not null,
  school_id  bigint,
  author     uuid not null references public.profiles(id) on delete cascade,
  author_name text,
  text       text not null check (char_length(text) between 1 and 60),
  hidden     boolean not null default false,
  reports    integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists game_chat_room_idx on public.game_chat (room, created_at desc);

create table if not exists public.game_reports (
  id       bigint generated always as identity primary key,
  chat_id  bigint not null references public.game_chat(id) on delete cascade,
  reporter uuid not null references public.profiles(id) on delete cascade,
  reason   text,
  created_at timestamptz not null default now(),
  unique (chat_id, reporter)
);

-- 7 qonun bo'yicha qoidabuzarliklar (= politsiya signallari)
create table if not exists public.game_violations (
  id         bigint generated always as identity primary key,
  school_id  bigint,
  player     uuid not null references public.profiles(id) on delete cascade,
  law        smallint not null check (law between 1 and 7),
  source     text not null check (source in ('filter', 'report', 'litter', 'admin', 'radar', 'photo')),
  evidence   text not null,
  chat_id    bigint,
  status     text not null default 'open' check (status in ('open', 'jailed', 'fined', 'dismissed', 'overturned')),
  handled_by uuid,
  handled_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists game_violations_open_idx on public.game_violations (school_id, status, created_at);

create table if not exists public.game_jail_log (
  id           bigint generated always as identity primary key,
  player       uuid not null references public.profiles(id) on delete cascade,
  by_user      uuid,
  violation_id bigint references public.game_violations(id) on delete set null,
  minutes      integer not null,
  overturned   boolean not null default false,
  created_at   timestamptz not null default now()
);

-- ─────────────── SAYLOVLAR, FARMONLAR, HODISALAR ───────────────
create table if not exists public.game_decrees (
  id         bigint generated always as identity primary key,
  school_id  bigint,
  class_name text,
  scope      text not null check (scope in ('class', 'school')),
  author     uuid not null references public.profiles(id) on delete cascade,
  kind       text not null,
  text       text not null,
  day        date not null default public.game_today(),
  created_at timestamptz not null default now()
);

create table if not exists public.game_decree_claims (
  decree_id  bigint not null references public.game_decrees(id) on delete cascade,
  student_id uuid not null,
  primary key (decree_id, student_id)
);

create table if not exists public.game_elections (
  id         bigint generated always as identity primary key,
  school_id  bigint,
  kind       text not null check (kind in ('hokim', 'prezident')),
  class_name text,
  period     date not null,
  winner     uuid,
  winner_name text,
  xp         integer,
  impeached  uuid,
  created_at timestamptz not null default now(),
  unique (school_id, kind, class_name, period)
);

create table if not exists public.game_events (
  id         bigint generated always as identity primary key,
  school_id  bigint,
  kind       text not null check (kind in ('rain', 'festival', 'energy_gift', 'fair', 'mission')),
  text       text,
  starts_at  timestamptz not null default now(),
  ends_at    timestamptz not null,
  created_by uuid,
  created_at timestamptz not null default now()
);

create table if not exists public.game_event_claims (
  event_id   bigint not null references public.game_events(id) on delete cascade,
  student_id uuid not null,
  primary key (event_id, student_id)
);

-- O'yin vaqti va qurilmalar (o'yinga qaramlikning oldini olish, anti-cheat)
create table if not exists public.game_playtime (
  student_id uuid not null references public.profiles(id) on delete cascade,
  day        date not null,
  minutes    integer not null default 0,
  late_minutes integer not null default 0,
  last_beat  timestamptz,
  primary key (student_id, day)
);

create table if not exists public.game_devices (
  device     text not null,
  student_id uuid not null references public.profiles(id) on delete cascade,
  last_seen  timestamptz not null default now(),
  primary key (device, student_id)
);

-- Maktab maydonidagi kunlik chiqindilar (birinchi yig'ganga)
create table if not exists public.game_trash_picked (
  school_id bigint not null,
  day       date not null,
  spot      smallint not null,
  by_user   uuid not null,
  primary key (school_id, day, spot)
);

-- ─────────────── RLS ───────────────
do $$
declare t text;
begin
  foreach t in array array['game_settings','game_players','game_plots','game_waterings','game_placed','game_xp_log','game_rewards',
    'game_chat','game_reports','game_violations','game_jail_log','game_decrees','game_decree_claims','game_elections','game_events',
    'game_event_claims','game_playtime','game_devices','game_trash_picked'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke insert, update, delete, truncate on public.%I from authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;

-- O'qish: o'z maktabi doirasida (xodimlar — hammasi). Yozish — faqat funksiyalar orqali.
drop policy if exists game_settings_read on public.game_settings;
create policy game_settings_read on public.game_settings for select to authenticated using (true);
drop policy if exists game_players_read on public.game_players;
-- Boshqalarning qatori (tasdiqlanmagan rasm, mute va h.k.) ko'rinmaydi: sinfdoshlar ma'lumoti faqat game_world / game_people orqali
create policy game_players_read on public.game_players for select to authenticated using (student_id = auth.uid() or public.is_staff());
drop policy if exists game_plots_read on public.game_plots;
create policy game_plots_read on public.game_plots for select to authenticated
  using (exists (select 1 from public.game_players p where p.student_id = owner and (p.school_id = public.my_school_id() or public.is_staff())));
drop policy if exists game_placed_read on public.game_placed;
create policy game_placed_read on public.game_placed for select to authenticated
  using (exists (select 1 from public.game_players p where p.student_id = owner and (p.school_id = public.my_school_id() or public.is_staff())));
drop policy if exists game_waterings_read on public.game_waterings;
create policy game_waterings_read on public.game_waterings for select to authenticated using (helper = auth.uid() or plot_owner = auth.uid() or public.is_staff());
drop policy if exists game_xp_read on public.game_xp_log;
create policy game_xp_read on public.game_xp_log for select to authenticated using (student_id = auth.uid() or public.is_staff());
drop policy if exists game_rewards_read on public.game_rewards;
create policy game_rewards_read on public.game_rewards for select to authenticated using (student_id = auth.uid() or public.is_staff());
drop policy if exists game_reports_read on public.game_reports;
create policy game_reports_read on public.game_reports for select to authenticated using (reporter = auth.uid() or public.is_staff());
drop policy if exists game_violations_read on public.game_violations;
create policy game_violations_read on public.game_violations for select to authenticated
  using (player = auth.uid() or public.is_staff()
         or (school_id = public.my_school_id() and exists (select 1 from public.game_players gp where gp.student_id = auth.uid() and gp.is_police)));
drop policy if exists game_jail_read on public.game_jail_log;
create policy game_jail_read on public.game_jail_log for select to authenticated using (player = auth.uid() or by_user = auth.uid() or public.is_staff());
drop policy if exists game_decrees_read on public.game_decrees;
create policy game_decrees_read on public.game_decrees for select to authenticated using (school_id = public.my_school_id() or public.is_staff());
drop policy if exists game_decree_claims_read on public.game_decree_claims;
create policy game_decree_claims_read on public.game_decree_claims for select to authenticated using (student_id = auth.uid() or public.is_staff());
drop policy if exists game_elections_read on public.game_elections;
create policy game_elections_read on public.game_elections for select to authenticated using (school_id = public.my_school_id() or public.is_staff());
drop policy if exists game_events_read on public.game_events;
create policy game_events_read on public.game_events for select to authenticated using (school_id = public.my_school_id() or public.is_staff());
drop policy if exists game_event_claims_read on public.game_event_claims;
create policy game_event_claims_read on public.game_event_claims for select to authenticated using (student_id = auth.uid() or public.is_staff());
drop policy if exists game_playtime_read on public.game_playtime;
create policy game_playtime_read on public.game_playtime for select to authenticated using (student_id = auth.uid() or public.is_staff());
drop policy if exists game_devices_read on public.game_devices;
create policy game_devices_read on public.game_devices for select to authenticated using (public.is_admin());
drop policy if exists game_trash_read on public.game_trash_picked;
create policy game_trash_read on public.game_trash_picked for select to authenticated using (school_id = public.my_school_id() or public.is_staff());

-- Xona nomlari: game:class:<maktab>:<sinf>  va  game:school:<maktab>:<n>
create or replace function public.game_room_ok(p_room text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  me public.profiles;
  parts text[];
begin
  if auth.uid() is null or p_room is null then return false; end if;
  select * into me from public.profiles where id = auth.uid();
  if not found then return false; end if;
  parts := string_to_array(p_room, ':');
  -- Faqat kanonik nom: game:class:<maktab>:<SINF> yoki game:school:<maktab>:1
  if array_length(parts, 1) <> 4 or parts[1] <> 'game' or parts[3] !~ '^[0-9]{1,18}$' then return false; end if;
  if parts[2] = 'school' then
    if parts[4] <> '1' then return false; end if;
  elsif parts[2] = 'class' then
    if parts[4] = '' or parts[4] <> upper(parts[4]) then return false; end if;
  else
    return false;
  end if;
  if public.is_owner() then return true; end if;
  if me.school_id is null or parts[3] <> me.school_id::text then return false; end if;
  if public.is_staff() then return true; end if;
  if parts[2] = 'class' then return parts[4] = upper(coalesce(me.class_name, '')); end if;
  return true;
end $$;

drop policy if exists game_chat_read on public.game_chat;
create policy game_chat_read on public.game_chat for select to authenticated
  using (public.is_staff() or (not hidden and public.game_room_ok(room)));

-- Chat jonli kelishi uchun (Realtime publication mavjud bo'lsa)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'game_chat') then
    execute 'alter publication supabase_realtime add table public.game_chat';
  end if;
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'game_events') then
    execute 'alter publication supabase_realtime add table public.game_events';
  end if;
end $$;

-- Realtime "private" kanallar: faqat o'z xonasiga ulanish va xabar yuborish.
-- Xodimlar istalgan xonani kuzatadi (presence'ga qo'shilmaydi — ko'rinmas).
do $$
begin
  if to_regclass('realtime.messages') is not null then
    execute 'drop policy if exists game_rt_read on realtime.messages';
    execute 'drop policy if exists game_rt_write on realtime.messages';
    execute $p$create policy game_rt_read on realtime.messages for select to authenticated
      using (realtime.topic() like 'game:%' and public.game_room_ok(realtime.topic()))$p$;
    execute $p$create policy game_rt_write on realtime.messages for insert to authenticated
      with check (realtime.topic() like 'game:%' and public.game_room_ok(realtime.topic())
                  and (public.is_staff() or not exists (select 1 from public.game_players g where g.student_id = auth.uid() and g.jail_until > now() and realtime.topic() like 'game:class:%')))$p$;
  end if;
end $$;

-- ─────────────── ICHKI: o'yinchini tayyorlash va kunlik qayta o'rnatish ───────────────
create or replace function public.game_me_locked()
returns public.game_players language plpgsql security definer set search_path = public as $$
declare
  g public.game_players;
  me public.profiles;
begin
  if auth.uid() is null then raise exception 'Avval kiring' using errcode = '42501'; end if;
  select * into me from public.profiles where id = auth.uid();
  if not found then raise exception 'Profil topilmadi'; end if;
  insert into public.game_players (student_id, school_id) values (auth.uid(), me.school_id)
  on conflict (student_id) do nothing;
  select * into g from public.game_players where student_id = auth.uid() for update;
  if g.day <> public.game_today() then
    update public.game_players set day = public.game_today(), energy_used = 0, day_xp = 0, day_coins = 0, bonus_energy = 0,
      school_id = me.school_id
     where student_id = auth.uid() returning * into g;
  elsif g.school_id is distinct from me.school_id then
    update public.game_players set school_id = me.school_id where student_id = auth.uid() returning * into g;
  end if;
  insert into public.game_plots (owner, slot) select auth.uid(), s from generate_series(0, 5) s on conflict do nothing;
  return g;
end $$;
revoke all on function public.game_me_locked() from public, anon, authenticated;

create or replace function public.game_energy_left(g public.game_players)
returns integer language sql immutable as $$ select greatest(0, 50 + g.bonus_energy - g.energy_used) $$;

-- XP/tanga berish (kunlik chegara bilan; p_bypass — haqiqiy vazifa / oltin urug')
create or replace function public.game_grant(p_uid uuid, p_xp integer, p_coins integer, p_source text, p_bypass boolean)
returns table (xp integer, coins integer) language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  g public.game_players;
  gx integer;
  gc integer;
begin
  select * into g from public.game_players where student_id = p_uid for update;
  if p_bypass then
    gx := greatest(0, p_xp);
    gc := greatest(0, p_coins);
  else
    gx := least(greatest(0, p_xp), greatest(0, 50 - g.day_xp));
    gc := least(greatest(0, p_coins), greatest(0, 30 - g.day_coins));
  end if;
  update public.game_players
     set xp_total = xp_total + gx,
         coins = coins + gc,
         day_xp = day_xp + case when p_bypass then 0 else gx end,
         day_coins = day_coins + case when p_bypass then 0 else gc end
   where student_id = p_uid;
  if gx > 0 then
    insert into public.game_xp_log (student_id, school_id, amount, source) values (p_uid, g.school_id, gx, p_source);
  end if;
  return query select gx, gc;
end $$;
revoke all on function public.game_grant(uuid, integer, integer, text, boolean) from public, anon, authenticated;

create or replace function public.game_spend_energy(g public.game_players, p_cost integer)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.game_energy_left(g) < p_cost then
    raise exception 'Bugungi energiya tugadi — ertaga yoki haqiqiy eko-vazifa bajarib to''ldiring';
  end if;
  update public.game_players set energy_used = energy_used + p_cost where student_id = g.student_id;
end $$;
revoke all on function public.game_spend_energy(public.game_players, integer) from public, anon, authenticated;

create or replace function public.game_guard(g public.game_players, p_farm boolean)
returns void language plpgsql stable as $$
begin
  if g.jail_until is not null and g.jail_until > now() then
    raise exception 'Siz hozir qamoqdasiz (% gacha)', to_char(g.jail_until at time zone 'Asia/Tashkent', 'HH24:MI');
  end if;
  if p_farm and public.game_quiet_now() then
    raise exception 'Hozir tun — o''yin dam olmoqda (22:00–06:00). Yaxshi uxlang!';
  end if;
end $$;

-- ─────────────── EKINLAR ───────────────
create or replace function public.game_crop(p_crop text, out seed integer, out grow integer, out xp integer, out coins integer)
language sql immutable as $$
  select s, g, x, c from (values
    ('sabzi', 3, 240, 8, 5),
    ('qulupnay', 6, 480, 15, 10),
    ('qovoq', 10, 720, 25, 18)
  ) v(k, s, g, x, c) where k = p_crop
$$;

-- Almashlab ekish: sabzi → qulupnay → qovoq → sabzi (+25% XP)
create or replace function public.game_rotation_ok(p_last text, p_crop text)
returns boolean language sql immutable as $$
  select (p_last, p_crop) in (('sabzi', 'qulupnay'), ('qulupnay', 'qovoq'), ('qovoq', 'sabzi'))
$$;

create or replace function public.game_rain_now(p_school bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.game_events where school_id = p_school and kind = 'rain' and now() between starts_at and ends_at)
$$;

create or replace function public.game_plant(p_slot integer, p_crop text, p_golden boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g public.game_players;
  c record;
  pl public.game_plots;
  v_water boolean;
begin
  g := public.game_me_locked();
  perform public.game_guard(g, true);
  select * into c from public.game_crop(p_crop);
  if c.seed is null then raise exception 'Bunday urug'' yo''q'; end if;
  select * into pl from public.game_plots where owner = g.student_id and slot = p_slot for update;
  if not found then raise exception 'Bunday paykal yo''q'; end if;
  if pl.crop is not null then raise exception 'Bu paykal band'; end if;
  if p_golden and g.golden_seeds < 1 then raise exception 'Oltin urug'' yo''q'; end if;
  if not p_golden and g.coins < c.seed then raise exception 'Urug'' uchun % tanga kerak', c.seed; end if;
  perform public.game_spend_energy(g, 4);
  update public.game_players
     set coins = coins - case when p_golden then 0 else c.seed end,
         golden_seeds = golden_seeds - case when p_golden then 1 else 0 end
   where student_id = g.student_id;
  v_water := 'quyosh' = any(g.upgrades) or public.game_rain_now(g.school_id);
  update public.game_plots
     set crop = p_crop, golden = p_golden, planted_at = now(), watered = v_water,
         ready_at = now() + make_interval(mins => case when v_water then (c.grow * 3 / 4) else c.grow end)
   where owner = g.student_id and slot = p_slot;
  return jsonb_build_object('ok', true, 'watered', v_water);
end $$;

-- Sug'orish: o'zi yoki sinfdoshi. Sinfdosh: kuniga 1 marta shu fermaga, fermaga kuniga ko'pi bilan 3 yordamchi,
-- bir qurilmadan bir fermaga bitta yordam. Ikkalasi +15 XP. Sug'orilgan ekin 25% tez pishadi.
create or replace function public.game_water(p_owner uuid, p_slot integer, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g public.game_players;
  o public.game_players;
  me public.profiles;
  op public.profiles;
  pl public.game_plots;
  c record;
  helpers integer;
  left_min numeric;
begin
  g := public.game_me_locked();
  perform public.game_guard(g, true);
  select * into pl from public.game_plots where owner = p_owner and slot = p_slot for update;
  if not found or pl.crop is null then raise exception 'Bu paykalda ekin yo''q'; end if;
  if pl.watered then raise exception 'Allaqachon sug''orilgan'; end if;
  if pl.ready_at <= now() then raise exception 'Hosil pishgan — sug''orish shart emas'; end if;
  if p_owner <> g.student_id then
    select * into me from public.profiles where id = g.student_id;
    select * into op from public.profiles where id = p_owner;
    if op.school_id is distinct from me.school_id or upper(coalesce(op.class_name, '')) <> upper(coalesce(me.class_name, '')) then
      raise exception 'Faqat sinfdoshlar fermasini sug''orish mumkin';
    end if;
    perform 1 from public.game_players where student_id = p_owner for update;
    if exists (select 1 from public.game_waterings where helper = g.student_id and plot_owner = p_owner and day = public.game_today()) then
      raise exception 'Bugun bu fermaga yordam berdingiz';
    end if;
    select count(*) into helpers from public.game_waterings where plot_owner = p_owner and day = public.game_today();
    if helpers >= 3 then raise exception 'Bu fermaga bugun 3 kishi yordam berdi'; end if;
    if p_device is not null and exists (select 1 from public.game_waterings where plot_owner = p_owner and day = public.game_today() and device = left(p_device, 64)) then
      raise exception 'Bu qurilmadan bugun shu fermaga yordam berilgan';
    end if;
  end if;
  perform public.game_spend_energy(g, 2);
  select * into c from public.game_crop(pl.crop);
  left_min := extract(epoch from (pl.ready_at - now())) / 60.0;
  update public.game_plots set watered = true, ready_at = now() + make_interval(mins => greatest(1, (left_min * 0.75))::integer)
   where owner = p_owner and slot = p_slot;
  if p_owner <> g.student_id then
    insert into public.game_waterings (plot_owner, slot, helper, device) values (p_owner, p_slot, g.student_id, left(p_device, 64));
    perform public.game_me_locked_for(p_owner);
    perform public.game_grant(g.student_id, 15, 0, 'yordam', false);
    perform public.game_grant(p_owner, 15, 0, 'yordam', false);
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Boshqa o'yinchining kunlik hisoblagichlarini yangilash (yordam berilganda)
create or replace function public.game_me_locked_for(p_uid uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.game_players set day = public.game_today(), energy_used = 0, day_xp = 0, day_coins = 0, bonus_energy = 0
   where student_id = p_uid and day <> public.game_today();
end $$;
revoke all on function public.game_me_locked_for(uuid) from public, anon, authenticated;

create or replace function public.game_harvest(p_slot integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g public.game_players;
  pl public.game_plots;
  c record;
  v_xp integer;
  v_coins integer;
  r record;
  rot boolean;
begin
  g := public.game_me_locked();
  perform public.game_guard(g, true);
  -- Qator qulfi + shart: faqat pishgan ekin, faqat bir marta
  select * into pl from public.game_plots where owner = g.student_id and slot = p_slot and crop is not null and ready_at <= now() for update;
  if not found then raise exception 'Hosil hali pishmagan'; end if;
  perform public.game_spend_energy(g, 3);
  select * into c from public.game_crop(pl.crop);
  rot := coalesce(public.game_rotation_ok(pl.last_crop, pl.crop), false);
  v_xp := c.xp;
  if rot then v_xp := ceil(v_xp * 1.25); end if;
  if 'kompost' = any(g.upgrades) then v_xp := v_xp * 2; end if;
  v_coins := c.coins;
  if exists (select 1 from public.game_events e where e.school_id = g.school_id and e.kind = 'fair' and now() between e.starts_at and e.ends_at) then
    v_coins := v_coins + 2;
  end if;
  if pl.golden then v_xp := v_xp * 5; end if;
  update public.game_plots set crop = null, golden = false, planted_at = null, ready_at = null, watered = false, last_crop = pl.crop
   where owner = g.student_id and slot = p_slot;
  select * into r from public.game_grant(g.student_id, v_xp, v_coins, case when pl.golden then 'oltin hosil' else 'hosil' end, pl.golden);
  return jsonb_build_object('ok', true, 'crop', pl.crop, 'xp', r.xp, 'coins', r.coins, 'rotation', rot, 'capped', (r.xp < v_xp or r.coins < v_coins));
end $$;

-- ─────────────── DO'KON ───────────────
create or replace function public.game_item(p_key text, out category text, out price integer)
language sql immutable as $$
  select c, p from (values
    ('ahlat_paqir', 'place', 20), ('qush_uychasi', 'place', 35), ('gul_tuvak', 'place', 12),
    ('skameyka', 'place', 25), ('chiroq', 'place', 30), ('nihol', 'place', 15),
    ('kompost', 'upgrade', 120), ('quyosh', 'upgrade', 150),
    ('roof_red', 'roof', 20), ('roof_blue', 'roof', 20), ('roof_green', 'roof', 20), ('roof_purple', 'roof', 20),
    ('wall_cream', 'wall', 20), ('wall_mint', 'wall', 20), ('wall_sky', 'wall', 20), ('wall_rose', 'wall', 20),
    ('pet_mushuk', 'pet', 80), ('pet_kuchuk', 'pet', 80), ('pet_tipratikan', 'pet', 120)
  ) v(k, c, p) where k = p_key
$$;

create or replace function public.game_buy(p_item text, p_dx integer default null, p_dy integer default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g public.game_players;
  it record;
begin
  g := public.game_me_locked();
  perform public.game_guard(g, false);
  select * into it from public.game_item(p_item);
  if it.price is null then raise exception 'Bunday mahsulot yo''q'; end if;
  if g.coins < it.price then raise exception '% tanga kerak', it.price; end if;
  if it.category = 'place' then
    if p_dx is null or p_dy is null or p_dx not between 0 and 4 or p_dy not between 0 and 1 then raise exception 'Hovlidan joy tanlang'; end if;
    if exists (select 1 from public.game_placed where owner = g.student_id and dx = p_dx and dy = p_dy) then raise exception 'Bu joy band'; end if;
    insert into public.game_placed (owner, item, dx, dy) values (g.student_id, p_item, p_dx, p_dy);
  elsif it.category = 'upgrade' then
    if p_item = any(g.upgrades) then raise exception 'Bu yaxshilash allaqachon bor'; end if;
    update public.game_players set upgrades = array_append(upgrades, p_item) where student_id = g.student_id;
  elsif it.category = 'roof' then
    update public.game_players set house = house || jsonb_build_object('roof', substr(p_item, 6)) where student_id = g.student_id;
  elsif it.category = 'wall' then
    update public.game_players set house = house || jsonb_build_object('wall', substr(p_item, 6)) where student_id = g.student_id;
  elsif it.category = 'pet' then
    update public.game_players set pet = substr(p_item, 5) where student_id = g.student_id;
  end if;
  update public.game_players set coins = coins - it.price where student_id = g.student_id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.game_remove_placed(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.game_me_locked();
  delete from public.game_placed where id = p_id and owner = auth.uid();
end $$;

-- ─────────────── AVATAR ───────────────
create or replace function public.game_set_avatar(p_avatar jsonb, p_sprite text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g public.game_players;
  v jsonb;
begin
  g := public.game_me_locked();
  -- Faqat ruxsat etilgan kalitlar va kichik raqamlar
  v := jsonb_build_object(
    'base', least(5, greatest(0, coalesce((p_avatar ->> 'base')::int, 0))),
    'skin', least(4, greatest(0, coalesce((p_avatar ->> 'skin')::int, 0))),
    'hair', least(7, greatest(0, coalesce((p_avatar ->> 'hair')::int, 0))),
    'shirt', least(7, greatest(0, coalesce((p_avatar ->> 'shirt')::int, 0))),
    'pants', least(5, greatest(0, coalesce((p_avatar ->> 'pants')::int, 0))));
  if p_sprite is not null then
    if p_sprite !~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' or char_length(p_sprite) >= 6000 then
      raise exception 'Rasm noto''g''ri (16×24 pixel PNG bo''lishi kerak)';
    end if;
    declare b bytea;
    begin
      b := decode(substr(p_sprite, 23), 'base64');
      if length(b) < 24 or substr(b, 1, 8) <> '\x89504e470d0a1a0a'::bytea
         or (get_byte(b, 16) << 24 | get_byte(b, 17) << 16 | get_byte(b, 18) << 8 | get_byte(b, 19)) <> 16
         or (get_byte(b, 20) << 24 | get_byte(b, 21) << 16 | get_byte(b, 22) << 8 | get_byte(b, 23)) <> 24 then
        raise exception 'Rasm 16×24 pikselli PNG bo''lishi kerak';
      end if;
    exception when invalid_parameter_value then
      raise exception 'Rasm noto''g''ri (16×24 pixel PNG bo''lishi kerak)';
    end;
    update public.game_players set avatar = v, sprite = p_sprite, sprite_status = 'pending' where student_id = g.student_id;
  else
    update public.game_players set avatar = v where student_id = g.student_id;
  end if;
  return jsonb_build_object('ok', true, 'pending', p_sprite is not null);
end $$;

create or replace function public.game_clear_sprite()
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.game_me_locked();
  update public.game_players set sprite = null, sprite_status = 'none' where student_id = auth.uid();
end $$;

create or replace function public.game_tutorial_done()
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.game_me_locked();
  update public.game_players set tutorial_done = true where student_id = auth.uid();
end $$;

-- ─────────────── HAQIQIY VAZIFA MUKOFOTLARI ───────────────
create or replace function public.game_reward_trigger()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid;
  v_ok boolean := false;
  v_src text := tg_table_name;
begin
  if tg_table_name = 'eco_research' then
    v_ok := new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published');
  else
    v_ok := new.status = 'approved' and (tg_op = 'INSERT' or old.status is distinct from 'approved');
  end if;
  if v_ok then
    v_uid := new.student_id;
    insert into public.game_rewards (student_id, source, source_id) values (v_uid, v_src, new.id::text)
    on conflict (source, source_id) do nothing;
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['challenge_submissions', 'volunteer_logs', 'eco_research'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists zz_game_reward on public.%I', t);
      execute format('create trigger zz_game_reward after insert or update on public.%I for each row execute function public.game_reward_trigger()', t);
    end if;
  end loop;
end $$;

create or replace function public.game_claim_rewards()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g public.game_players;
  r record;
  n integer := 0;
  tx integer := 0; tc integer := 0; te integer := 0; tg integer := 0;
begin
  g := public.game_me_locked();
  for r in select * from public.game_rewards where student_id = g.student_id and not claimed for update loop
    update public.game_rewards set claimed = true where id = r.id;
    perform public.game_grant(g.student_id, r.xp, r.coins, 'eko-vazifa', true);
    update public.game_players set bonus_energy = bonus_energy + r.energy, golden_seeds = golden_seeds + r.golden where student_id = g.student_id;
    n := n + 1; tx := tx + r.xp; tc := tc + r.coins; te := te + r.energy; tg := tg + r.golden;
  end loop;
  return jsonb_build_object('count', n, 'xp', tx, 'coins', tc, 'energy', te, 'golden', tg);
end $$;

-- ─────────────── CHIQINDI YIG'ISH (2-qonun) ───────────────
create or replace function public.game_pick_trash(p_spot integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g public.game_players;
begin
  g := public.game_me_locked();
  perform public.game_guard(g, true);
  if p_spot not between 0 and 11 then raise exception 'Noto''g''ri joy'; end if;
  if g.carrying >= 3 then raise exception 'Qo''lingiz to''la — avval axlat qutisiga tashlang'; end if;
  begin
    insert into public.game_trash_picked (school_id, day, spot, by_user) values (g.school_id, public.game_today(), p_spot, g.student_id);
  exception when unique_violation then
    raise exception 'Bu chiqindini kimdir allaqachon yig''di';
  end;
  perform public.game_spend_energy(g, 1);
  update public.game_players set carrying = carrying + 1 where student_id = g.student_id;
  return jsonb_build_object('ok', true, 'carrying', g.carrying + 1);
end $$;

create or replace function public.game_deposit_trash()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g public.game_players;
  r record;
begin
  g := public.game_me_locked();
  if g.carrying < 1 then raise exception 'Qo''lingizda chiqindi yo''q'; end if;
  update public.game_players set carrying = 0 where student_id = g.student_id;
  select * into r from public.game_grant(g.student_id, 3 * g.carrying, 2 * g.carrying, 'tozalik', false);
  return jsonb_build_object('ok', true, 'xp', r.xp, 'coins', r.coins);
end $$;

-- Yerga tashlash = 2-qonun buzilishi (jarima + XP kamayishi)
create or replace function public.game_litter()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g public.game_players;
begin
  g := public.game_me_locked();
  if g.carrying < 1 then raise exception 'Qo''lingizda chiqindi yo''q'; end if;
  update public.game_players set carrying = carrying - 1, coins = greatest(0, coins - 5), xp_total = greatest(0, xp_total - 5) where student_id = g.student_id;
  insert into public.game_xp_log (student_id, school_id, amount, source) values (g.student_id, g.school_id, -5, 'jarima: chiqindi');
  insert into public.game_violations (school_id, player, law, source, evidence, status, handled_at)
  values (g.school_id, g.student_id, 2, 'litter', 'Chiqindini yerga tashladi (avtomatik: −5 tanga, −5 XP)', 'fined', now());
  return jsonb_build_object('ok', true, 'fine', 5);
end $$;

-- ─────────────── CHAT (1-qonun) ───────────────
-- Normallashtirish: kichik harf, leetspeak → harf, bo'shliq/belgilarni olib tashlash
create or replace function public.game_normalize(p text)
returns text language sql immutable as $$
  select regexp_replace(
           translate(lower(coalesce(p, '')), '0134578@$!|ʻʼ‘’''`', 'oieastbasii'),
           '[^a-zа-яёўқғҳ]', '', 'g')
$$;

create or replace function public.game_chat_check(p text, out verdict text, out reason text)
language plpgsql immutable as $$
declare
  n text := public.game_normalize(p);
  raw text := lower(coalesce(p, ''));
  w text;
  bad text[] := array[
    -- so'kinish va haqorat (o'zbek/rus/ingliz — ildizlar)
    'jalab','qanjiq','haromi','skotina','itvachcha','onangni','onasini','sikay','sikaman','sik','dalbayob','dalbayop','tentak','ahmoq','axmoq',
    'blyat','bljat','suka','pizd','xuy','huy','ebat','ebal','nahuy','pidor','pidar','gandon','mudak','debil','idiot','tupoy',
    'fuck','shit','bitch','bastard','dick','slut','whore','nigg',
    'блят','бля','сука','хуй','пизд','ебат','ебал','мудак','дебил','пидор','гандон','тупой',
    -- noo'rin munosabat (bolalar uchun)
    'senisevaman','siznisevaman','sevgilim','iloveyou','loveyou','sexy','seksi','sex','kiss','tanishaylik','nomeringni','nomeringiz','raqamingni'
  ];
begin
  -- Telefon raqam, havola, @username, Telegram/Instagram — reklama va xavfsizlik uchun
  if raw ~ '[0-9][0-9 \-]{6,}[0-9]' or raw ~ '(https?://|www\.|\.uz\y|\.com\y|\.ru\y|t\.me|telegram|instagram|insta\y|@[a-z0-9_]{3,})' then
    verdict := 'block'; reason := 'Telefon raqam, havola va @username yozish mumkin emas'; return;
  end if;
  foreach w in array bad loop
    if length(w) >= 3 and position(w in n) > 0 then
      -- qisqa so'zlar ("sik", "shit") faqat alohida so'z bo'lsa: "eshitdim" — oddiy so'z
      if length(w) <= 4 and raw !~ ('(^|[^a-zа-яё])' || w || '([^a-zа-яё]|$)') then continue; end if;
      verdict := 'violation'; reason := 'Odob qoidasi (1-qonun)'; return;
    end if;
  end loop;
  -- Spam: bitta belgi 6+ marta ketma-ket
  if raw ~ '(.)\1{5,}' then
    verdict := 'block'; reason := 'Spam (takroriy belgilar)'; return;
  end if;
  verdict := 'ok'; reason := null;
end $$;

create or replace function public.game_say(p_room text, p_text text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g public.game_players;
  me public.profiles;
  v text := btrim(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g'));
  chk record;
  cid bigint;
begin
  g := public.game_me_locked();
  if not public.game_room_ok(p_room) then raise exception 'Bu xonaga yozib bo''lmaydi' using errcode = '42501'; end if;
  if char_length(v) < 1 or char_length(v) > 60 then raise exception 'Xabar 1–60 belgi bo''lsin'; end if;
  if g.muted_until is not null and g.muted_until > now() then
    raise exception 'Chatingiz % gacha yopiq', to_char(g.muted_until at time zone 'Asia/Tashkent', 'DD.MM HH24:MI');
  end if;
  if g.last_chat_at is not null and g.last_chat_at > now() - interval '3 seconds' then
    raise exception 'Sekinroq — 3 soniya kuting';
  end if;
  update public.game_players set last_chat_at = now() where student_id = g.student_id;
  select * into chk from public.game_chat_check(v);
  if chk.verdict = 'block' then raise exception '%', chk.reason; end if;
  select * into me from public.profiles where id = g.student_id;
  if chk.verdict = 'violation' then
    insert into public.game_chat (room, school_id, author, author_name, text, hidden) values (p_room, me.school_id, g.student_id, me.full_name, v, true) returning id into cid;
    insert into public.game_violations (school_id, player, law, source, evidence, chat_id)
    values (me.school_id, g.student_id, 1, 'filter', 'Filtr: «' || v || '»', cid);
    -- Xato chiqarmaymiz: aks holda dalil (yozuv) ham bekor bo'lib ketadi
    return jsonb_build_object('ok', false, 'violation', true, 'message', 'Bu xabar odob qoidasini buzadi va yuborilmadi. Politsiyaga xabar berildi.');
  end if;
  insert into public.game_chat (room, school_id, author, author_name, text) values (p_room, me.school_id, g.student_id, me.full_name, v) returning id into cid;
  return jsonb_build_object('ok', true, 'id', cid);
end $$;

-- 3 xil o'quvchi shikoyat qilsa — xabar yashiriladi va signal politsiyaga
create or replace function public.game_report(p_chat bigint, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  m public.game_chat;
  n integer;
begin
  perform public.game_me_locked();
  select * into m from public.game_chat where id = p_chat for update;
  if not found or not public.game_room_ok(m.room) then raise exception 'Xabar topilmadi'; end if;
  if m.author = auth.uid() then raise exception 'O''z xabaringizga shikoyat qilib bo''lmaydi'; end if;
  begin
    insert into public.game_reports (chat_id, reporter, reason) values (p_chat, auth.uid(), left(p_reason, 100));
  exception when unique_violation then
    raise exception 'Siz allaqachon shikoyat qilgansiz';
  end;
  select count(*) into n from public.game_reports where chat_id = p_chat;
  update public.game_chat set reports = n, hidden = hidden or n >= 3 where id = p_chat;
  if n = 3 then
    insert into public.game_violations (school_id, player, law, source, evidence, chat_id)
    values (m.school_id, m.author, 1, 'report', '3 ta shikoyat: «' || m.text || '»', p_chat);
  end if;
  return jsonb_build_object('ok', true, 'reports', n, 'hidden', n >= 3);
end $$;

-- ─────────────── SAYLOVLAR: SINF HOKIMI (haftalik) va MAKTAB PREZIDENTI (oylik) ───────────────
-- Muddat ichida 2 marta qamalgan — unvondan mahrum, keyingisi oladi (impichment)
create or replace function public.game_titles(p_school bigint default null)
returns table (kind text, class_name text, student_id uuid, full_name text, xp bigint, avatar jsonb, sprite text, impeached_name text)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_school bigint := coalesce(p_school, public.my_school_id());
begin
  if not (public.is_staff() or v_school = public.my_school_id()) then raise exception 'Ruxsat yo''q' using errcode = '42501'; end if;
  return query
  with wk as (
    select l.student_id, sum(l.amount) xp from public.game_xp_log l
     where l.school_id = v_school and l.at >= public.game_week_start() group by l.student_id
  ), wk_rank as (
    select pr.class_name, w.student_id, w.xp,
           (select count(*) from public.game_jail_log j where j.player = w.student_id and not j.overturned and j.created_at >= public.game_week_start()) jails,
           row_number() over (partition by upper(pr.class_name) order by w.xp desc, w.student_id) rn
      from wk w join public.profiles pr on pr.id = w.student_id
     where pr.role = 'student' and pr.class_name is not null and w.xp > 0
  ), hokim as (
    select distinct on (upper(r.class_name)) r.class_name, r.student_id, r.xp,
           (select r2.student_id from wk_rank r2 where upper(r2.class_name) = upper(r.class_name) and r2.jails >= 2 order by r2.rn limit 1) imp
      from wk_rank r where r.jails < 2 order by upper(r.class_name), r.rn
  ), mo as (
    select l.student_id, sum(l.amount) xp,
           (select count(*) from public.game_jail_log j where j.player = l.student_id and not j.overturned and j.created_at >= public.game_month_start()) jails
      from public.game_xp_log l join public.profiles pr on pr.id = l.student_id
     where l.school_id = v_school and l.at >= public.game_month_start() and pr.role = 'student'
     group by l.student_id having sum(l.amount) > 0
  ), prez as (
    select m.student_id, m.xp,
           (select m2.student_id from mo m2 where m2.jails >= 2 order by m2.xp desc limit 1) imp
      from mo m where m.jails < 2 order by m.xp desc, m.student_id limit 1
  )
  select 'hokim'::text, h.class_name, h.student_id, p.full_name, h.xp, gp.avatar, case when gp.sprite_status = 'approved' then gp.sprite end,
         (select full_name from public.profiles where id = h.imp)
    from hokim h join public.profiles p on p.id = h.student_id left join public.game_players gp on gp.student_id = h.student_id
  union all
  select 'prezident'::text, p.class_name, z.student_id, p.full_name, z.xp, gp.avatar, case when gp.sprite_status = 'approved' then gp.sprite end,
         (select full_name from public.profiles where id = z.imp)
    from prez z join public.profiles p on p.id = z.student_id left join public.game_players gp on gp.student_id = z.student_id;
end $$;

-- Hokim farmoni (kuniga 1 marta) — sinfga bonus; Prezident — maktab missiyasi / Eko-yarmarka
create or replace function public.game_decree(p_kind text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g public.game_players;
  me public.profiles;
  t record;
  v_text text;
  v_scope text;
begin
  g := public.game_me_locked();
  perform public.game_guard(g, false);
  select * into me from public.profiles where id = g.student_id;
  if g.last_decree_on = public.game_today() then raise exception 'Bugun farmon chiqargansiz'; end if;
  if p_kind in ('energy', 'water_day', 'clean_day') then
    select * into t from public.game_titles(me.school_id) x where x.kind = 'hokim' and upper(x.class_name) = upper(me.class_name) and x.student_id = g.student_id;
    if not found then raise exception 'Farmonni faqat sinf hokimi chiqaradi'; end if;
    v_scope := 'class';
    v_text := case p_kind when 'energy' then 'Hokim farmoni: bugun har bir sinfdoshga +5 energiya!'
                          when 'water_day' then 'Hokim farmoni: bugun bir-biringizning fermangizni sug''oring!'
                          else 'Hokim farmoni: bugun maktab maydonini tozalaymiz!' end;
  elsif p_kind in ('mission', 'fair') then
    select * into t from public.game_titles(me.school_id) x where x.kind = 'prezident' and x.student_id = g.student_id;
    if not found then raise exception 'Buni faqat maktab prezidenti qila oladi'; end if;
    v_scope := 'school';
    if p_kind = 'fair' then
      insert into public.game_events (school_id, kind, text, starts_at, ends_at, created_by)
      values (me.school_id, 'fair', 'Prezident Eko-yarmarka e''lon qildi!', now(), now() + interval '24 hours', g.student_id);
      v_text := 'Prezident farmoni: 24 soatlik Eko-yarmarka! Hosil uchun +2 tanga bonus.';
    else
      insert into public.game_events (school_id, kind, text, starts_at, ends_at, created_by)
      values (me.school_id, 'mission', 'Maktab missiyasi: maydondagi barcha chiqindini yig''amiz!', now(), now() + interval '24 hours', g.student_id);
      v_text := 'Prezident missiyasi: bugun maktab maydonidagi barcha chiqindini yig''amiz!';
    end if;
  else
    raise exception 'Noma''lum farmon';
  end if;
  insert into public.game_decrees (school_id, class_name, scope, author, kind, text) values (me.school_id, me.class_name, v_scope, g.student_id, p_kind, v_text);
  update public.game_players set last_decree_on = public.game_today() where student_id = g.student_id;
  return jsonb_build_object('ok', true, 'text', v_text);
end $$;

-- Hokim "+5 energiya" farmonini olish (sinfdoshlar, bir marta)
create or replace function public.game_claim_decree(p_decree bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g public.game_players;
  me public.profiles;
  d public.game_decrees;
begin
  g := public.game_me_locked();
  select * into me from public.profiles where id = g.student_id;
  select * into d from public.game_decrees where id = p_decree;
  if not found or d.kind <> 'energy' or d.day <> public.game_today() or d.school_id <> me.school_id or upper(d.class_name) <> upper(coalesce(me.class_name, '')) then
    raise exception 'Bu farmon sizga tegishli emas';
  end if;
  begin
    insert into public.game_decree_claims (decree_id, student_id) values (p_decree, g.student_id);
  exception when unique_violation then raise exception 'Allaqachon olgansiz';
  end;
  update public.game_players set bonus_energy = bonus_energy + 5 where student_id = g.student_id;
  return jsonb_build_object('ok', true);
end $$;

-- Prezident politsiyaga nomzod tavsiya qiladi (admin tasdiqlaydi)
create or replace function public.game_recommend_police(p_student uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me public.profiles;
  t record;
begin
  perform public.game_me_locked();
  select * into me from public.profiles where id = auth.uid();
  select * into t from public.game_titles(me.school_id) x where x.kind = 'prezident' and x.student_id = auth.uid();
  if not found then raise exception 'Faqat prezident tavsiya qiladi'; end if;
  update public.game_players set police_recommended = true where student_id = p_student and school_id = me.school_id and not is_police;
  if not found then raise exception 'O''quvchi topilmadi yoki allaqachon politsiya'; end if;
  return jsonb_build_object('ok', true);
end $$;

-- Hodisa sovg'asi (+10 energiya) — bir marta
create or replace function public.game_claim_event(p_event bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g public.game_players;
  e public.game_events;
begin
  g := public.game_me_locked();
  select * into e from public.game_events where id = p_event;
  if not found or e.kind <> 'energy_gift' or e.school_id <> g.school_id or now() not between e.starts_at and e.ends_at then
    raise exception 'Sovg''a mavjud emas';
  end if;
  begin
    insert into public.game_event_claims (event_id, student_id) values (p_event, g.student_id);
  exception when unique_violation then raise exception 'Allaqachon olgansiz';
  end;
  update public.game_players set bonus_energy = bonus_energy + 10 where student_id = g.student_id;
  return jsonb_build_object('ok', true);
end $$;

-- ─────────────── POLITSIYA (3, 5-qonunlar) ───────────────
-- Faqat qayd etilgan dalil (signal) bo'yicha; o'zini yoki boshqa maktabni emas; qamoq ≤ 15 daqiqa
create or replace function public.game_police_act(p_violation bigint, p_action text, p_minutes integer default 5)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g public.game_players;
  v public.game_violations;
  staff boolean := public.is_staff();
  mins integer := least(15, greatest(1, coalesce(p_minutes, 5)));
begin
  if not staff then
    g := public.game_me_locked();
    if not g.is_police then raise exception 'Siz politsiya emassiz' using errcode = '42501'; end if;
    perform public.game_guard(g, false);
  end if;
  select * into v from public.game_violations where id = p_violation for update;
  if not found then raise exception 'Signal topilmadi'; end if;
  if v.status <> 'open' then raise exception 'Bu signal allaqachon ko''rib chiqilgan'; end if;
  if not staff and (v.school_id is distinct from g.school_id) then raise exception 'Boshqa maktab signali' using errcode = '42501'; end if;
  if staff and not public.is_owner() and v.school_id is distinct from public.my_school_id() then raise exception 'Boshqa maktab signali' using errcode = '42501'; end if;
  if v.player = auth.uid() then raise exception 'O''z ishingizni ko''ra olmaysiz' using errcode = '42501'; end if;
  if p_action = 'jail' then
    perform public.game_me_locked_for(v.player);
    insert into public.game_players (student_id, school_id) values (v.player, v.school_id) on conflict do nothing;
    update public.game_players set jail_until = greatest(coalesce(jail_until, now()), now()) + make_interval(mins => mins),
           coins = greatest(0, coins - 10)
     where student_id = v.player;
    insert into public.game_jail_log (player, by_user, violation_id, minutes) values (v.player, auth.uid(), v.id, mins);
    update public.game_violations set status = 'jailed', handled_by = auth.uid(), handled_at = now() where id = v.id;
  elsif p_action = 'dismiss' then
    update public.game_violations set status = 'dismissed', handled_by = auth.uid(), handled_at = now() where id = v.id;
  else
    raise exception 'Noma''lum amal';
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ─────────────── ADMIN (Eco Team) ───────────────
create or replace function public.game_admin(p_action text, p_target uuid default null, p_arg text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me public.profiles;
  j public.game_jail_log;
  v_school bigint;
begin
  if not public.is_staff() then raise exception 'Ruxsat yo''q' using errcode = '42501'; end if;
  select * into me from public.profiles where id = auth.uid();
  v_school := coalesce(me.school_id, (select school_id from public.profiles where id = p_target));
  -- Bosh admindan boshqa xodim faqat o'z maktabi o'quvchilariga ta'sir qiladi
  if not public.is_owner() then
    if p_target is not null and (select school_id from public.profiles where id = p_target) is distinct from me.school_id then
      raise exception 'Bu o''quvchi boshqa maktabda' using errcode = '42501';
    end if;
    if p_action = 'overturn' and (select pr.school_id from public.game_jail_log j join public.profiles pr on pr.id = j.player where j.id = p_arg::bigint) is distinct from me.school_id then
      raise exception 'Bu yozuv boshqa maktabda' using errcode = '42501';
    end if;
    if p_action like 'event_%' and me.school_id is null then raise exception 'Profilingizda maktab yo''q'; end if;
  end if;
  if p_action = 'mute24' then
    update public.game_players set muted_until = now() + interval '24 hours' where student_id = p_target;
  elsif p_action = 'unmute' then
    update public.game_players set muted_until = null where student_id = p_target;
  elsif p_action = 'release' then
    update public.game_players set jail_until = null where student_id = p_target;
  elsif p_action = 'approve_sprite' then
    update public.game_players set sprite_status = 'approved' where student_id = p_target and sprite is not null;
  elsif p_action = 'reject_sprite' then
    update public.game_players set sprite_status = 'rejected', sprite = null where student_id = p_target;
    if p_arg = 'law7' then
      insert into public.game_violations (school_id, player, law, source, evidence, status, handled_by, handled_at)
      values ((select school_id from public.profiles where id = p_target), p_target, 7, 'photo', 'Boshqa odamning rasmi — rad etildi, ogohlantirish', 'fined', auth.uid(), now());
    end if;
  elsif p_action = 'make_police' then
    update public.game_players set is_police = true, police_recommended = false, false_arrests = 0, police_ignored = 0 where student_id = p_target;
  elsif p_action = 'strip_police' then
    update public.game_players set is_police = false where student_id = p_target;
  elsif p_action = 'warn_police' then
    update public.game_players set police_ignored = police_ignored + 1 where student_id = p_target;
    update public.game_players set is_police = false where student_id = p_target and police_ignored >= 3;
  elsif p_action = 'overturn' then
    -- Noto'g'ri qamash: jazo bekor, politsiyaga "xato" belgisi; 2 ta xato — nishon olinadi (3-qonun)
    select * into j from public.game_jail_log where id = p_arg::bigint for update;
    if not found or j.overturned then raise exception 'Topilmadi'; end if;
    update public.game_jail_log set overturned = true where id = j.id;
    update public.game_players set jail_until = null, coins = coins + 10 where student_id = j.player;
    update public.game_violations set status = 'overturned' where id = j.violation_id;
    if j.by_user is not null and j.by_user <> auth.uid() then
      update public.game_players set false_arrests = false_arrests + 1 where student_id = j.by_user;
      update public.game_players set is_police = false where student_id = j.by_user and false_arrests >= 2;
    end if;
  elsif p_action = 'reset_week_xp' then
    -- 4-qonun: multi-akkaunt/boost — haftalik XP nolga (saylovda hisobga olinmaydi)
    insert into public.game_xp_log (student_id, school_id, amount, source)
    select p_target, (select school_id from public.profiles where id = p_target), -coalesce(sum(amount), 0), 'jarima: 4-qonun'
      from public.game_xp_log where student_id = p_target and at >= public.game_week_start() having coalesce(sum(amount), 0) > 0;
    insert into public.game_violations (school_id, player, law, source, evidence, status, handled_by, handled_at)
    values ((select school_id from public.profiles where id = p_target), p_target, 4, 'admin', coalesce(p_arg, 'Boost/multi-akkaunt'), 'fined', auth.uid(), now());
  elsif p_action in ('event_rain', 'event_festival', 'event_energy') then
    insert into public.game_events (school_id, kind, text, starts_at, ends_at, created_by)
    values (v_school,
            case p_action when 'event_rain' then 'rain' when 'event_festival' then 'festival' else 'energy_gift' end,
            case p_action when 'event_rain' then 'Yomg''irli kun — barcha ekinlar sug''orildi!'
                          when 'event_festival' then 'Eko-bayram! Bugun hamma uchun quvnoq kun.'
                          else 'Eco Team sovg''asi: +10 energiya!' end,
            now(), now() + case when p_action = 'event_rain' then interval '6 hours' else interval '24 hours' end, auth.uid());
    if p_action = 'event_rain' then
      update public.game_plots pl set watered = true,
             ready_at = now() + make_interval(mins => greatest(1, (extract(epoch from (pl.ready_at - now())) / 60.0 * 0.75)::integer))
        from public.game_players p
       where p.student_id = pl.owner and p.school_id = v_school and pl.crop is not null and not pl.watered and pl.ready_at > now();
    end if;
  elsif p_action = 'quiet_on' then
    if not public.is_admin() then raise exception 'Faqat admin' using errcode = '42501'; end if;
    update public.game_settings set quiet_enabled = true, updated_at = now() where id = 1;
  elsif p_action = 'quiet_off' then
    if not public.is_admin() then raise exception 'Faqat admin' using errcode = '42501'; end if;
    update public.game_settings set quiet_enabled = false, updated_at = now() where id = 1;
  else
    raise exception 'Noma''lum amal';
  end if;
  -- Amallar jurnaliga (bosh admin ko'radi)
  if to_regprocedure('public.audit_write(text,text,text,jsonb,jsonb)') is not null then
    execute 'select public.audit_write($1, $2, $3, $4, $5)'
      using 'UPDATE', 'game_admin', coalesce(p_target::text, p_arg), null::jsonb,
            jsonb_build_object('_label', coalesce((select full_name from public.profiles where id = p_target), p_action), 'action', p_action, 'arg', p_arg);
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Admin: shubhali faollik radari (bir qurilmada bir nechta akkaunt, XP sakrashi, tungi o'yin)
create or replace function public.game_radar()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_school bigint := public.my_school_id();
  r jsonb;
begin
  if not public.is_staff() then raise exception 'Ruxsat yo''q' using errcode = '42501'; end if;
  select jsonb_build_object(
    'shared_devices', coalesce((
      select jsonb_agg(jsonb_build_object('device', left(d.device, 8), 'students', d.names, 'count', d.n))
        from (select gd.device, count(*) n, jsonb_agg(p.full_name order by p.full_name) names
                from public.game_devices gd join public.profiles p on p.id = gd.student_id
               where (public.is_owner() or p.school_id = v_school) and gd.last_seen > now() - interval '14 days'
               group by gd.device having count(*) > 1) d), '[]'::jsonb),
    'xp_spikes', coalesce((
      select jsonb_agg(jsonb_build_object('student_id', s.student_id, 'name', p.full_name, 'class', p.class_name, 'xp', s.xp))
        from (select student_id, sum(amount) xp from public.game_xp_log
               where at > now() - interval '1 day' and source not in ('eko-vazifa', 'oltin hosil') group by student_id having sum(amount) > 60) s
        join public.profiles p on p.id = s.student_id where public.is_owner() or p.school_id = v_school), '[]'::jsonb),
    'late_night', coalesce((
      select jsonb_agg(jsonb_build_object('student_id', t.student_id, 'name', p.full_name, 'class', p.class_name, 'minutes', t.m))
        from (select student_id, sum(late_minutes) m from public.game_playtime where day > public.game_today() - 7 group by student_id having sum(late_minutes) > 0) t
        join public.profiles p on p.id = t.student_id where public.is_owner() or p.school_id = v_school), '[]'::jsonb)
  ) into r;
  return r;
end $$;

-- Admin: sinflar faolligi — o'yin vaqti va haqiqiy eko-vazifalar (7 kun)
create or replace function public.game_class_matrix()
returns table (class_name text, players integer, minutes bigint, tasks bigint, xp bigint)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not public.is_staff() then raise exception 'Ruxsat yo''q' using errcode = '42501'; end if;
  return query
  select p.class_name, count(distinct gp.student_id)::integer,
         coalesce(sum((select sum(t.minutes) from public.game_playtime t where t.student_id = p.id and t.day > public.game_today() - 7)), 0)::bigint,
         coalesce(sum((select count(*) from public.game_rewards r where r.student_id = p.id and r.created_at > now() - interval '7 days')), 0)::bigint,
         coalesce(sum((select sum(l.amount) from public.game_xp_log l where l.student_id = p.id and l.at > now() - interval '7 days')), 0)::bigint
    from public.profiles p left join public.game_players gp on gp.student_id = p.id
   where p.role = 'student' and p.class_name is not null and (public.is_owner() or p.school_id = public.my_school_id())
   group by p.class_name order by p.class_name;
end $$;

-- ─────────────── YURAK URISHI (o'yin vaqti, qurilma) ───────────────
create or replace function public.game_heartbeat(p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g public.game_players;
  t public.game_playtime;
  late boolean := extract(hour from now() at time zone 'Asia/Tashkent') >= 22 or extract(hour from now() at time zone 'Asia/Tashkent') < 6;
begin
  g := public.game_me_locked();
  update public.game_players set last_seen = now() where student_id = g.student_id;
  insert into public.game_playtime (student_id, day) values (g.student_id, public.game_today()) on conflict do nothing;
  select * into t from public.game_playtime where student_id = g.student_id and day = public.game_today() for update;
  if t.last_beat is null or t.last_beat < now() - interval '50 seconds' then
    update public.game_playtime set minutes = minutes + 1, late_minutes = late_minutes + case when late then 1 else 0 end, last_beat = now()
     where student_id = g.student_id and day = public.game_today();
  end if;
  if p_device ~ '^[A-Za-z0-9-]{8,64}$' then
    insert into public.game_devices (device, student_id) values (p_device, g.student_id)
    on conflict (device, student_id) do update set last_seen = now();
  end if;
  return jsonb_build_object('minutes', coalesce(t.minutes, 0) + 1, 'quiet', public.game_quiet_now());
end $$;

-- ─────────────── O'YIN HOLATI (bitta so'rov) ───────────────
create or replace function public.game_state()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g public.game_players;
  me public.profiles;
begin
  g := public.game_me_locked();
  select * into me from public.profiles where id = g.student_id;
  return jsonb_build_object(
    'me', jsonb_build_object(
      'id', g.student_id, 'name', me.full_name, 'class', me.class_name, 'school', me.school_id, 'role', me.role,
      'avatar', g.avatar, 'sprite', g.sprite, 'sprite_status', g.sprite_status, 'house', g.house, 'pet', g.pet,
      'upgrades', g.upgrades, 'coins', g.coins, 'xp', g.xp_total, 'energy', public.game_energy_left(g),
      'energy_max', 50 + g.bonus_energy, 'day_xp', g.day_xp, 'day_coins', g.day_coins, 'golden', g.golden_seeds,
      'carrying', g.carrying, 'muted_until', g.muted_until, 'jail_until', g.jail_until, 'police', g.is_police,
      'tutorial', g.tutorial_done, 'decreed_today', g.last_decree_on = public.game_today(),
      'rewards', (select count(*) from public.game_rewards r where r.student_id = g.student_id and not r.claimed)),
    'plots', (select coalesce(jsonb_agg(jsonb_build_object('slot', slot, 'crop', crop, 'golden', golden, 'planted_at', planted_at, 'ready_at', ready_at, 'watered', watered, 'last_crop', last_crop) order by slot), '[]') from public.game_plots where owner = g.student_id),
    'quiet', public.game_quiet_now(),
    'server_now', now()
  );
end $$;

-- Xona dunyosi: sinf ko'chasi yoki maktab maydoni
create or replace function public.game_world(p_room text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  parts text[] := string_to_array(p_room, ':');
  v_school bigint;
  v_class text;
  res jsonb;
begin
  if not public.game_room_ok(p_room) then raise exception 'Bu xonaga kirish mumkin emas' using errcode = '42501'; end if;
  v_school := parts[3]::bigint;
  if parts[2] = 'class' then
    v_class := parts[4];
    select jsonb_build_object(
      'kind', 'class', 'school', v_school, 'class', v_class,
      'residents', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', p.id, 'name', p.full_name,
                 'avatar', coalesce(gp.avatar, '{"base":0}'::jsonb),
                 'sprite', case when gp.sprite_status = 'approved' or p.id = auth.uid() then gp.sprite end,
                 'house', coalesce(gp.house, '{"roof":"red","wall":"cream"}'::jsonb), 'pet', gp.pet,
                 'jailed', gp.jail_until > now(), 'police', coalesce(gp.is_police, false),
                 'plots', coalesce((select jsonb_agg(jsonb_build_object('slot', pl.slot, 'crop', pl.crop, 'golden', pl.golden, 'planted_at', pl.planted_at, 'ready_at', pl.ready_at, 'watered', pl.watered) order by pl.slot) from public.game_plots pl where pl.owner = p.id), '[]'),
                 'placed', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'item', x.item, 'dx', x.dx, 'dy', x.dy)) from public.game_placed x where x.owner = p.id), '[]'))
               order by p.full_name, p.id)
          from public.profiles p left join public.game_players gp on gp.student_id = p.id
         where p.school_id = v_school and upper(coalesce(p.class_name, '')) = upper(v_class) and p.role in ('student', 'volunteer')), '[]'),
      'hokim', (select to_jsonb(t) from public.game_titles(v_school) t where t.kind = 'hokim' and upper(t.class_name) = upper(v_class) limit 1),
      'decrees', coalesce((select jsonb_agg(to_jsonb(d) order by d.id desc) from public.game_decrees d where d.school_id = v_school and d.day = public.game_today() and (d.scope = 'school' or upper(d.class_name) = upper(v_class))), '[]'),
      'events', coalesce((select jsonb_agg(to_jsonb(e)) from public.game_events e where e.school_id = v_school and now() between e.starts_at and e.ends_at), '[]'),
      'eco', (select coalesce(sum(l.amount), 0) from public.game_xp_log l join public.profiles p2 on p2.id = l.student_id where l.school_id = v_school and upper(coalesce(p2.class_name, '')) = upper(v_class) and l.at > now() - interval '7 days')
    ) into res;
  else
    select jsonb_build_object(
      'kind', 'school', 'school', v_school,
      'prezident', (select to_jsonb(t) from public.game_titles(v_school) t where t.kind = 'prezident' limit 1),
      'hokims', coalesce((select jsonb_agg(to_jsonb(t)) from public.game_titles(v_school) t where t.kind = 'hokim'), '[]'),
      'picked', coalesce((select jsonb_agg(spot) from public.game_trash_picked where school_id = v_school and day = public.game_today()), '[]'),
      'jailed', coalesce((select jsonb_agg(jsonb_build_object('id', gp.student_id, 'until', gp.jail_until)) from public.game_players gp where gp.school_id = v_school and gp.jail_until > now()), '[]'),
      'decrees', coalesce((select jsonb_agg(to_jsonb(d) order by d.id desc) from public.game_decrees d where d.school_id = v_school and d.day = public.game_today() and d.scope = 'school'), '[]'),
      'events', coalesce((select jsonb_agg(to_jsonb(e)) from public.game_events e where e.school_id = v_school and now() between e.starts_at and e.ends_at), '[]'),
      'eco', (select coalesce(sum(amount), 0) from public.game_xp_log where school_id = v_school and at > now() - interval '7 days')
    ) into res;
  end if;
  return res;
end $$;

-- Onlayn o'yinchilar haqida ishonchli ma'lumot (presence'dagi ism/rasmga ishonilmaydi)
create or replace function public.game_people(p_ids uuid[])
returns table (id uuid, name text, class_name text, avatar jsonb, sprite text, police boolean, jailed boolean, staff boolean)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if auth.uid() is null then raise exception 'Avval kiring' using errcode = '42501'; end if;
  return query
  select p.id, p.full_name, p.class_name, coalesce(gp.avatar, '{"base":0}'::jsonb),
         case when gp.sprite_status = 'approved' then gp.sprite end,
         coalesce(gp.is_police, false), coalesce(gp.jail_until > now(), false), p.role in ('admin', 'mentor')
    from public.profiles p left join public.game_players gp on gp.student_id = p.id
   where p.id = any(p_ids[1:100]) and (public.is_staff() or p.school_id = public.my_school_id());
end $$;

-- Admin monitori uchun bitta so'rov: o'yinchilar, signallar, qamoq, chat, sozlamalar
create or replace function public.game_admin_overview()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_school bigint := public.my_school_id();
  v_all boolean := public.is_owner();
begin
  if not public.is_staff() then raise exception 'Ruxsat yo''q' using errcode = '42501'; end if;
  return jsonb_build_object(
    'players', coalesce((
      select jsonb_agg(x order by x.last_seen desc nulls last) from (
        select gp.student_id, p.full_name, p.class_name, gp.sprite, gp.sprite_status, gp.is_police, gp.police_recommended,
               gp.muted_until, gp.jail_until, gp.last_seen, gp.false_arrests, gp.xp_total
          from public.game_players gp join public.profiles p on p.id = gp.student_id
         where (v_all or gp.school_id = v_school)
           and (gp.last_seen > now() - interval '7 days' or gp.sprite_status = 'pending' or gp.police_recommended or gp.is_police
                or gp.muted_until > now() or gp.jail_until > now())
         order by gp.last_seen desc nulls last limit 400) x), '[]'::jsonb),
    'violations', coalesce((
      select jsonb_agg(x order by x.created_at desc) from (
        select v.id, v.player, p.full_name as name, p.class_name, v.law, v.source, v.evidence, v.status, v.created_at, v.handled_at,
               (select full_name from public.profiles where id = v.handled_by) as handled_name
          from public.game_violations v join public.profiles p on p.id = v.player
         where (v_all or v.school_id = v_school) and (v.status = 'open' or v.created_at > now() - interval '24 hours')
         order by v.created_at desc limit 80) x), '[]'::jsonb),
    'jail', coalesce((
      select jsonb_agg(x order by x.created_at desc) from (
        select j.id, j.player, p.full_name as name, j.minutes, j.overturned, j.created_at, (select full_name from public.profiles where id = j.by_user) as by_name
          from public.game_jail_log j join public.profiles p on p.id = j.player
         where (v_all or p.school_id = v_school) and j.created_at > now() - interval '3 days'
         order by j.created_at desc limit 50) x), '[]'::jsonb),
    'chat', coalesce((
      select jsonb_agg(x order by x.id desc) from (
        select c.id, c.room, c.author, c.author_name, c.text, c.hidden, c.reports, c.created_at
          from public.game_chat c where v_all or c.school_id = v_school order by c.id desc limit 80) x), '[]'::jsonb),
    'settings', (select to_jsonb(s) from public.game_settings s where id = 1),
    'online', (select count(*) from public.game_players gp where (v_all or gp.school_id = v_school) and gp.last_seen > now() - interval '2 minutes'),
    'played_today', (select count(*) from public.game_playtime t join public.profiles p on p.id = t.student_id where t.day = public.game_today() and (v_all or p.school_id = v_school)),
    'school', v_school
  );
end $$;

-- ─────────────── HUQUQLAR ───────────────
do $$
declare f text;
begin
  foreach f in array array[
    'game_plant(integer, text, boolean)', 'game_water(uuid, integer, text)', 'game_harvest(integer)', 'game_buy(text, integer, integer)',
    'game_remove_placed(bigint)', 'game_set_avatar(jsonb, text)', 'game_clear_sprite()', 'game_tutorial_done()', 'game_claim_rewards()',
    'game_pick_trash(integer)', 'game_deposit_trash()', 'game_litter()', 'game_say(text, text)', 'game_report(bigint, text)',
    'game_titles(bigint)', 'game_decree(text)', 'game_claim_decree(bigint)', 'game_recommend_police(uuid)', 'game_claim_event(bigint)',
    'game_police_act(bigint, text, integer)', 'game_admin(text, uuid, text)', 'game_radar()', 'game_class_matrix()',
    'game_heartbeat(text)', 'game_state()', 'game_world(text)', 'game_room_ok(text)', 'game_people(uuid[])', 'game_admin_overview()'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- Amallar jurnaliga ham yozilsin (xodim amallari)
do $$
declare t text;
begin
  if exists (select 1 from pg_proc where proname = 'audit_row') then
    foreach t in array array['game_violations', 'game_jail_log', 'game_settings'] loop
      execute format('drop trigger if exists zz_audit on public.%I', t);
      execute format('create trigger zz_audit after insert or update or delete on public.%I for each row execute function public.audit_row()', t);
    end loop;
  end if;
end $$;

-- ───────────────────────────── 18. PIXEL OLAMI: GARDEROB ─────────────────────────────

-- Garderob: sotib olingan pullik kiyimlar
alter table public.game_players add column if not exists wardrobe text[] not null default '{}';

create or replace function public.game_item(p_key text, out category text, out price integer)
language sql immutable as $$
  select c, p from (values
    ('ahlat_paqir', 'place', 20), ('qush_uychasi', 'place', 35), ('gul_tuvak', 'place', 12),
    ('skameyka', 'place', 25), ('chiroq', 'place', 30), ('nihol', 'place', 15),
    ('kompost', 'upgrade', 120), ('quyosh', 'upgrade', 150),
    ('roof_red', 'roof', 20), ('roof_blue', 'roof', 20), ('roof_green', 'roof', 20), ('roof_purple', 'roof', 20),
    ('wall_cream', 'wall', 20), ('wall_mint', 'wall', 20), ('wall_sky', 'wall', 20), ('wall_rose', 'wall', 20),
    ('pet_mushuk', 'pet', 80), ('pet_kuchuk', 'pet', 80), ('pet_tipratikan', 'pet', 120),
    ('w_top6', 'wear', 60), ('w_top7', 'wear', 45), ('w_shoes2', 'wear', 35), ('w_hat2', 'wear', 40),
    ('w_quyosh', 'wear', 40), ('w_quloqchin', 'wear', 50), ('w_ryukzak', 'wear', 30)
  ) v(k, c, p) where k = p_key
$$;

create or replace function public.game_buy(p_item text, p_dx integer default null, p_dy integer default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g public.game_players;
  it record;
begin
  g := public.game_me_locked();
  perform public.game_guard(g, false);
  select * into it from public.game_item(p_item);
  if it.price is null then raise exception 'Bunday mahsulot yo''q'; end if;
  if g.coins < it.price then raise exception '% tanga kerak', it.price; end if;
  if it.category = 'place' then
    if p_dx is null or p_dy is null or p_dx not between 0 and 4 or p_dy not between 0 and 1 then raise exception 'Hovlidan joy tanlang'; end if;
    if exists (select 1 from public.game_placed where owner = g.student_id and dx = p_dx and dy = p_dy) then raise exception 'Bu joy band'; end if;
    insert into public.game_placed (owner, item, dx, dy) values (g.student_id, p_item, p_dx, p_dy);
  elsif it.category = 'upgrade' then
    if p_item = any(g.upgrades) then raise exception 'Bu yaxshilash allaqachon bor'; end if;
    update public.game_players set upgrades = array_append(upgrades, p_item) where student_id = g.student_id;
  elsif it.category = 'roof' then
    update public.game_players set house = house || jsonb_build_object('roof', substr(p_item, 6)) where student_id = g.student_id;
  elsif it.category = 'wall' then
    update public.game_players set house = house || jsonb_build_object('wall', substr(p_item, 6)) where student_id = g.student_id;
  elsif it.category = 'wear' then
    if p_item = any(g.wardrobe) then raise exception 'Bu kiyim allaqachon garderobingizda'; end if;
    update public.game_players set wardrobe = array_append(wardrobe, p_item) where student_id = g.student_id;
  elsif it.category = 'pet' then
    update public.game_players set pet = substr(p_item, 5) where student_id = g.student_id;
  end if;
  update public.game_players set coins = coins - it.price where student_id = g.student_id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.game_state()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g public.game_players;
  me public.profiles;
begin
  g := public.game_me_locked();
  select * into me from public.profiles where id = g.student_id;
  return jsonb_build_object(
    'me', jsonb_build_object(
      'id', g.student_id, 'name', me.full_name, 'class', me.class_name, 'school', me.school_id, 'role', me.role,
      'avatar', g.avatar, 'sprite', g.sprite, 'sprite_status', g.sprite_status, 'house', g.house, 'pet', g.pet,
      'upgrades', g.upgrades, 'wardrobe', g.wardrobe, 'coins', g.coins, 'xp', g.xp_total, 'energy', public.game_energy_left(g),
      'energy_max', 50 + g.bonus_energy, 'day_xp', g.day_xp, 'day_coins', g.day_coins, 'golden', g.golden_seeds,
      'carrying', g.carrying, 'muted_until', g.muted_until, 'jail_until', g.jail_until, 'police', g.is_police,
      'tutorial', g.tutorial_done, 'decreed_today', g.last_decree_on = public.game_today(),
      'rewards', (select count(*) from public.game_rewards r where r.student_id = g.student_id and not r.claimed)),
    'plots', (select coalesce(jsonb_agg(jsonb_build_object('slot', slot, 'crop', crop, 'golden', golden, 'planted_at', planted_at, 'ready_at', ready_at, 'watered', watered, 'last_crop', last_crop) order by slot), '[]') from public.game_plots where owner = g.student_id),
    'quiet', public.game_quiet_now(),
    'server_now', now()
  );
end $$;

create or replace function public.game_set_avatar(p_avatar jsonb, p_sprite text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g public.game_players;
  v jsonb;
  a jsonb := coalesce(p_avatar, '{}'::jsonb);
  acc text[];
  need text[] := '{}';
  missing text;
  hexre constant text := '^#[0-9a-fA-F]{6}$';
  fint constant text := '^[0-9]{1,3}$';
begin
  g := public.game_me_locked();
  if jsonb_typeof(a) <> 'object' then a := '{}'::jsonb; end if;
  -- Faqat ruxsat etilgan kalitlar; raqamlar chegarada, ranglar faqat #rrggbb
  select coalesce(array_agg(distinct x), '{}') into acc
    from (select jsonb_array_elements_text(case when jsonb_typeof(a -> 'acc') = 'array' then a -> 'acc' else '[]'::jsonb end) x limit 10) q
   where x in ('kozoynak', 'sepkil', 'soat', 'sharf', 'moylov', 'soqol', 'quyosh', 'quloqchin', 'ryukzak');
  acc := acc[1:5];
  v := jsonb_build_object(
    'base', least(11, greatest(0, case when (a ->> 'base') ~ fint then (a ->> 'base')::int else 0 end)),
    'skin', case when (a ->> 'skin') ~ hexre then to_jsonb(lower(a ->> 'skin')) else to_jsonb(least(9, greatest(0, case when (a ->> 'skin') ~ fint then (a ->> 'skin')::int else 0 end))) end,
    'hair', case when (a ->> 'hair') ~ hexre then to_jsonb(lower(a ->> 'hair')) else to_jsonb(least(7, greatest(0, case when (a ->> 'hair') ~ fint then (a ->> 'hair')::int else 0 end))) end,
    'top', least(7, greatest(0, case when (a ->> 'top') ~ fint then (a ->> 'top')::int else 0 end)),
    'topC', case when (a ->> 'topC') ~ hexre then lower(a ->> 'topC') else '#2f8f4e' end,
    'top2C', case when (a ->> 'top2C') ~ hexre then lower(a ->> 'top2C') else '#f2efe6' end,
    'bottom', least(4, greatest(0, case when (a ->> 'bottom') ~ fint then (a ->> 'bottom')::int else 0 end)),
    'bottomC', case when (a ->> 'bottomC') ~ hexre then lower(a ->> 'bottomC') else '#2a3550' end,
    'shoes', least(2, greatest(0, case when (a ->> 'shoes') ~ fint then (a ->> 'shoes')::int else 0 end)),
    'shoesC', case when (a ->> 'shoesC') ~ hexre then lower(a ->> 'shoesC') else '#3a2a22' end,
    'hat', least(3, greatest(0, case when (a ->> 'hat') ~ fint then (a ->> 'hat')::int else 0 end)),
    'hatC', case when (a ->> 'hatC') ~ hexre then lower(a ->> 'hatC') else '#2d6fc4' end,
    'acc', to_jsonb(acc));
  -- Pullik kiyimlar faqat sotib olingan bo'lsa
  if (v ->> 'top')::int in (6, 7) then need := need || ('w_top' || (v ->> 'top')); end if;
  if (v ->> 'shoes')::int = 2 then need := need || 'w_shoes2'::text; end if;
  if (v ->> 'hat')::int = 2 then need := need || 'w_hat2'::text; end if;
  if 'quyosh' = any(acc) then need := need || 'w_quyosh'::text; end if;
  if 'quloqchin' = any(acc) then need := need || 'w_quloqchin'::text; end if;
  if 'ryukzak' = any(acc) then need := need || 'w_ryukzak'::text; end if;
  select x into missing from unnest(need) x where not (x = any(g.wardrobe)) limit 1;
  if missing is not null then raise exception 'Bu kiyim sizda yo''q — avval Eko-bozordan oling'; end if;
  if p_sprite is not null then
    if p_sprite !~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' or char_length(p_sprite) >= 6000 then
      raise exception 'Rasm noto''g''ri (16×24 pixel PNG bo''lishi kerak)';
    end if;
    declare b bytea;
    begin
      b := decode(substr(p_sprite, 23), 'base64');
      if length(b) < 24 or substr(b, 1, 8) <> '\x89504e470d0a1a0a'::bytea
         or (get_byte(b, 16) << 24 | get_byte(b, 17) << 16 | get_byte(b, 18) << 8 | get_byte(b, 19)) <> 16
         or (get_byte(b, 20) << 24 | get_byte(b, 21) << 16 | get_byte(b, 22) << 8 | get_byte(b, 23)) <> 24 then
        raise exception 'Rasm 16×24 pikselli PNG bo''lishi kerak';
      end if;
    exception when invalid_parameter_value then
      raise exception 'Rasm noto''g''ri (16×24 pixel PNG bo''lishi kerak)';
    end;
    update public.game_players set avatar = v, sprite = p_sprite, sprite_status = 'pending' where student_id = g.student_id;
  else
    update public.game_players set avatar = v where student_id = g.student_id;
  end if;
  return jsonb_build_object('ok', true, 'pending', p_sprite is not null, 'avatar', v);
end $$;


-- ───────────────────────────── 19. PLATFORMA+ (14-dekabr) ─────────────────────────────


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

-- Supabase API yangi jadval va funksiyalarni darhol ko'rishi uchun
notify pgrst, 'reload schema';

-- ═══════════════════════════════════════════════════════════════════════════
--  BIRINCHI (BOSH) ADMINNI TAYINLASH — saytda ro'yxatdan o'tganingizdan KEYIN, alohida.
--  Login bilan ro'yxatdan o'tgan bo'lsangiz (masalan "naiden"):
--
--    update public.profiles set role = 'admin', is_owner = true where username = 'naiden';
--
--  Bosh adminni sayt orqali hech kim adminlikdan ololmaydi va o'chira olmaydi.
-- ═══════════════════════════════════════════════════════════════════════════
