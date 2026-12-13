-- ═══════════════════════════════════════════════════════════════════════════
--  ECO SCHOOL — "PIXEL OLAMI" (16-bit ko'p o'yinchili pixel o'yin)
--
--  Supabase → SQL Editor → New query → shu faylni to'liq qo'ying → Run.
--  Qayta ishga tushirish xavfsiz. 20261130_audit_devices_profile.sql dan keyin.
--
--  ASOSIY TAMOYIL — SERVER HAKAM:
--  • Tanga, XP, energiya, hosil, xarid, saylov, qamoq — faqat shu yerdagi
--    funksiyalarda, qator qulfi (FOR UPDATE) bilan hisoblanadi. Brauzer
--    soati, DevTools yoki ikki marta bosish natijani o'zgartira olmaydi.
--  • Realtime (jonli harakat va chat) faqat o'z sinfi/maktabi xonasida;
--    xodimlar har qanday xonani ko'rinmas holda kuzatadi.
--  • Kunlik chegaralar: 50 energiya, o'yindan 50 XP va 30 tanga.
--    Haqiqiy eko-vazifalar (challenge, volontyorlik, tadqiqot) chegarani
--    chetlab o'tadigan katta mukofot beradi.
--  • Tungi soatlar (22:00–06:00, Toshkent) — dehqonchilik yopiq.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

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

commit;

notify pgrst, 'reload schema';
