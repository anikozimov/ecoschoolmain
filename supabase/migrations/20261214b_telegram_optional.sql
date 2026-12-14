-- ═══════════════════════════════════════════════════════════════════════════
--  IXTIYORIY: Telegram bildirishnomalari va ota-onaga haftalik hisobot
--  Avval O'QING.txt dagi "Telegram bot" bo'limini bajaring (bot + Edge Function).
--  Keyin pastdagi 2 ta qiymatni O'ZINGIZNIKIGA almashtirib, SQL Editor'da ishga tushiring:
--    <PROJECT_REF>   → Supabase loyiha kodi (masalan: jsafyeybebvtqvmicxcv)
--    <HOOK_SECRET>   → Edge Function'ga ECO_HOOK_SECRET qilib yozgan maxfiy so'zingiz
--  Bu fayl GitHub'ga yuklanmasin yoki <HOOK_SECRET> joyi bo'sh qolsin (maxfiy!).
-- ═══════════════════════════════════════════════════════════════════════════

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

-- Maxfiy qiymatlar Vault'da shifrlangan holda saqlanadi
select vault.create_secret('https://<PROJECT_REF>.supabase.co/functions/v1/telegram', 'eco_tg_url')
 where not exists (select 1 from vault.secrets where name = 'eco_tg_url');
select vault.create_secret('<HOOK_SECRET>', 'eco_hook_secret')
 where not exists (select 1 from vault.secrets where name = 'eco_hook_secret');

-- Yangi bildirishnoma → Telegram'i ulangan foydalanuvchiga yuboriladi (asinxron, saytni sekinlashtirmaydi)
create or replace function public.notify_telegram()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare
  v_url text;
  v_secret text;
begin
  if not exists (select 1 from public.telegram_links where user_id = new.user_id and kind = 'self') then
    return new;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'eco_tg_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'eco_hook_secret';
  if v_url is null or v_secret is null then return new; end if;
  perform net.http_post(
    url := v_url,
    body := jsonb_build_object('type', 'notification', 'id', new.id),
    headers := jsonb_build_object('content-type', 'application/json', 'x-eco-hook', v_secret),
    timeout_milliseconds := 5000
  );
  return new;
exception when others then
  return new; -- Telegram ishlamasa ham saytdagi bildirishnoma saqlanadi
end $$;
revoke all on function public.notify_telegram() from public, anon, authenticated;

drop trigger if exists zz_notify_telegram on public.notifications;
create trigger zz_notify_telegram after insert on public.notifications
  for each row execute function public.notify_telegram();

-- Har yakshanba 19:00 (Toshkent) = 14:00 UTC — ota-onalarga haftalik hisobot
select cron.unschedule('eco-weekly-report') where exists (select 1 from cron.job where jobname = 'eco-weekly-report');
select cron.schedule('eco-weekly-report', '0 14 * * 0', $cron$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'eco_tg_url'),
    body := '{"type":"weekly"}'::jsonb,
    headers := jsonb_build_object('content-type', 'application/json',
                 'x-eco-hook', (select decrypted_secret from vault.decrypted_secrets where name = 'eco_hook_secret')),
    timeout_milliseconds := 60000
  );
$cron$);
