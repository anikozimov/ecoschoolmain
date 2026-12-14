-- ═══════════════════════════════════════════════════════════════════════════
--  ECO SCHOOL — PIXEL OLAMI: GARDEROB (kiyimlar inventari)
--
--  Supabase → SQL Editor → New query → shu faylni to'liq qo'ying → Run.
--  20261213_pixel_olami.sql dan KEYIN. Qayta ishga tushirish xavfsiz.
--
--  • Avatar endi to'liq kiyim to'plami: ustki/pastki kiyim, oyoq kiyim, bosh kiyim,
--    aksessuarlar va ixtiyoriy ranglar (#rrggbb) — rasmga o'xshash qahramon uchun.
--  • Pullik kiyimlar (chopon, sport formasi, etik, shlyapa, quyosh ko'zoynagi,
--    quloqchin, ryukzak) faqat Eko-bozordan o'yin tangasiga olingandan keyin kiyiladi —
--    bu server tomonida tekshiriladi.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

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

commit;

notify pgrst, 'reload schema';
