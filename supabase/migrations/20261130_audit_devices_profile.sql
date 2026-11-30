-- ═══════════════════════════════════════════════════════════════════════════
--  ECO SCHOOL — AMALLAR JURNALI, QURILMALAR, PROFIL TAHRIRI
--
--  Supabase → SQL Editor → New query → shu faylni to'liq qo'ying → Run.
--  Qayta ishga tushirish xavfsiz. Mavjud ma'lumotlar o'chirilmaydi.
--
--  1) Amallar jurnali: admin va mentorlarning har bir o'zgarishi (qo'shish,
--     o'zgartirish, o'chirish, parol tiklash) avtomatik yoziladi.
--     Jurnalni FAQAT bosh admin ko'radi. Hech kim (bosh admin ham) uni
--     sayt orqali o'zgartira yoki o'chira olmaydi.
--  2) Qurilmalar: har kim o'z akkaunti qaysi qurilmalarda ochiq ekanini
--     ko'radi va keraksizidan chiqib keta oladi. Adminlar foydalanuvchilar
--     ro'yxatida qurilmalar sonini ko'radi.
--  3) Profil: foydalanuvchi o'z ismini tuzatadi va rasm qo'yadi.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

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

commit;

notify pgrst, 'reload schema';
