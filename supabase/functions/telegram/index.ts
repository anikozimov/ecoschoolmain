// ECO SCHOOL Telegram bot — Supabase Edge Function "telegram" (bitta fayl).
// Joylash: Supabase → Edge Functions → Deploy a new function → Via Editor → nomi: telegram → shu faylni to'liq qo'ying.
// "Verify JWT" O'CHIQ bo'lsin (Telegram JWT yubormaydi — o'rniga maxfiy sarlavhalar tekshiriladi). Batafsil: O'QING.txt
//
// Uch xil so'rov keladi:
//  1) Telegram webhook  — sarlavha: X-Telegram-Bot-Api-Secret-Token = TELEGRAM_WEBHOOK_SECRET
//     /start <KOD>  → hisobni bog'laydi;  /stop → shu chatdagi barcha bog'lanishlarni uzadi
//  2) Bazadagi trigger  — sarlavha: X-Eco-Hook = ECO_HOOK_SECRET,  body {type:"notification", id}
//  3) Haftalik cron     — sarlavha: X-Eco-Hook = ECO_HOOK_SECRET,  body {type:"weekly"}
// Maxfiy kalitlar faqat Supabase "Edge Function Secrets"da saqlanadi, saytda emas.

export type Env = {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  TELEGRAM_BOT_TOKEN: string;
  TELEGRAM_WEBHOOK_SECRET: string;
  ECO_HOOK_SECRET: string;
  SITE_URL?: string;
};

type Fetch = typeof fetch;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** Vaqtga bog'liq bo'lmagan taqqoslash (sirni taxmin qilishni qiyinlashtiradi) */
export function safeEqual(a: string | null | undefined, b: string | null | undefined) {
  if (!a || !b || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export function esc(s: unknown) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Toshkent vaqti bilan 22:00–07:00 — bolalarga xabar yubormaymiz (saytda baribir ko'rinadi) */
export function isQuietHour(now = new Date()) {
  const h = (now.getUTCHours() + 5) % 24;
  return h >= 22 || h < 7;
}

type Report = {
  name: string; class_name?: string | null; school?: string | null; points: number; week_xp: number;
  challenges: number; recycling_kg: number; lessons: number; volunteer_hours: number;
  game_minutes: number; late_minutes: number; parent_confirmed?: boolean;
};

export function formatWeekly(r: Report, site: string) {
  const lines = [
    `🌿 <b>ECO SCHOOL — haftalik hisobot</b>`,
    `👤 ${esc(r.name)}${r.class_name ? ` · ${esc(r.class_name)}` : ""}${r.school ? `\n🏫 ${esc(r.school)}` : ""}`,
    ``,
    `⭐ Shu hafta: <b>+${r.week_xp} XP</b> (jami ${r.points})`,
    `🎯 Challenge: ${r.challenges} ta`,
    `📖 Eko-dars: ${r.lessons} ta`,
    `♻️ Recycling: ${Number(r.recycling_kg)} kg`,
  ];
  if (Number(r.volunteer_hours) > 0) lines.push(`🤝 Volontyorlik: ${Number(r.volunteer_hours)} soat`);
  const h = Math.floor(r.game_minutes / 60), m = r.game_minutes % 60;
  lines.push(`🎮 O‘yinda: ${h ? `${h} soat ` : ""}${m} daqiqa`);
  if (r.late_minutes > 0) lines.push(`🌙 Shundan kechki (22:00 dan keyin): ${r.late_minutes} daqiqa`);
  if (r.week_xp === 0) lines.push(``, `💡 Bu hafta faollik bo‘lmadi — birga bitta eko-dars o‘qib ko‘ring!`);
  if (site) lines.push(``, `🔗 ${esc(site)}`);
  return lines.join("\n");
}

export function makeHandler(env: Env, f: Fetch = fetch) {
  const rest = (path: string, init: RequestInit = {}) =>
    f(`${env.SUPABASE_URL}/rest/v1/${path}`, {
      ...init,
      headers: {
        apikey: env.SUPABASE_SERVICE_ROLE_KEY,
        authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
        "content-type": "application/json",
        ...(init.headers ?? {}),
      },
    });
  const rpc = async (name: string, args: Record<string, unknown>) => {
    const r = await rest(`rpc/${name}`, { method: "POST", body: JSON.stringify(args) });
    if (!r.ok) throw new Error(`rpc ${name}: ${r.status}`);
    return r.json();
  };
  const send = (chat: number | string, text: string) =>
    f(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: chat, text, parse_mode: "HTML", disable_web_page_preview: true }),
    });
  const site = (env.SITE_URL ?? "https://ecoschool.uz").replace(/\/+$/, "");

  return async function handle(req: Request): Promise<Response> {
    if (req.method !== "POST") return json(405, { error: "method" });
    const len = Number(req.headers.get("content-length") ?? 0);
    if (len > 64_000) return json(413, { error: "too large" });

    // ── 1) Telegram webhook
    if (req.headers.has("x-telegram-bot-api-secret-token")) {
      if (!safeEqual(req.headers.get("x-telegram-bot-api-secret-token"), env.TELEGRAM_WEBHOOK_SECRET)) return json(401, { error: "secret" });
      const upd = await req.json().catch(() => null);
      const msg = upd?.message;
      const chat = msg?.chat?.id;
      const text: string = typeof msg?.text === "string" ? msg.text.trim() : "";
      if (!chat || msg?.chat?.type !== "private") return json(200, { ok: true });

      if (/^\/stop\b/i.test(text)) {
        await rpc("tg_unlink_chat", { p_chat: chat });
        await send(chat, "🔕 Bildirishnomalar o‘chirildi. Qayta ulash uchun saytdagi profilingizdan yangi havola oling.");
        return json(200, { ok: true });
      }
      const m = text.match(/^\/start\s+([SPsp][0-9A-Fa-f]{12})\s*$/);
      if (!m) {
        await send(chat, `🐢 Salom! Men <b>ECO SCHOOL</b> botiman.\n\nHisobni ulash uchun saytda <b>Profil → Telegram</b> bo‘limidagi tugmani bosing.\n${esc(site)}/profile\n\nO‘chirish: /stop`);
        return json(200, { ok: true });
      }
      const res: string = await rpc("tg_link_complete", { p_code: m[1].toUpperCase(), p_chat: chat });
      if (res === "expired" || res === "bad") {
        await send(chat, "⏳ Havola eskirgan. Saytda yangi havola olib, qayta bosing.");
      } else if (res.startsWith("parent:")) {
        const name = esc(res.slice(7) || "farzandingiz");
        await send(chat, `👨‍👩‍👧 Ulandi! Endi har yakshanba <b>${name}</b>ning haftalik eko-hisobotini shu yerga yuboraman.\n\nO‘chirish: /stop`);
      } else {
        const name = esc(res.slice(5));
        await send(chat, `✅ ${name ? name + ", h" : "H"}isobingiz ulandi! Challenge tasdiqlansa, mukofot berilsa yoki yangi tadbir bo‘lsa — shu yerga xabar keladi.\n\nO‘chirish: /stop`);
      }
      return json(200, { ok: true });
    }

    // ── 2) va 3) Bazadan keladigan ichki so'rovlar
    if (!safeEqual(req.headers.get("x-eco-hook"), env.ECO_HOOK_SECRET)) return json(401, { error: "secret" });
    const body = await req.json().catch(() => null);

    if (body?.type === "notification") {
      const id = Number(body.id);
      if (!Number.isSafeInteger(id) || id <= 0) return json(400, { error: "id" });
      if (isQuietHour()) return json(200, { skipped: "quiet" });
      const nr = await rest(`notifications?id=eq.${id}&select=user_id,title,body,link`);
      const [n] = nr.ok ? await nr.json() : [];
      if (!n) return json(200, { skipped: "none" });
      const lr = await rest(`telegram_links?user_id=eq.${encodeURIComponent(n.user_id)}&kind=eq.self&select=chat_id`);
      const links: { chat_id: number }[] = lr.ok ? await lr.json() : [];
      const text = `<b>${esc(n.title)}</b>${n.body ? `\n${esc(n.body)}` : ""}${n.link ? `\n\n🔗 ${esc(site + n.link)}` : ""}`;
      let sent = 0;
      for (const l of links.slice(0, 6)) {
        const r = await send(l.chat_id, text);
        if (r.ok) sent++;
        else if (r.status === 403) await rpc("tg_unlink_chat", { p_chat: l.chat_id }); // foydalanuvchi botni bloklagan
      }
      return json(200, { sent });
    }

    if (body?.type === "weekly") {
      const rows: { chat_id: number; report: Report | null }[] = await rpc("weekly_report_batch", {});
      let sent = 0;
      for (const row of rows) {
        if (!row.report) continue;
        const r = await send(row.chat_id, formatWeekly(row.report, site));
        if (r.ok) sent++;
        else if (r.status === 403) await rpc("tg_unlink_chat", { p_chat: row.chat_id });
        await new Promise((ok) => setTimeout(ok, 40)); // Telegram cheklovi: ~25 xabar/soniya
      }
      return json(200, { sent, total: rows.length });
    }

    return json(400, { error: "type" });
  };
}

// ───────────────────────── Ishga tushirish (Supabase Edge Function) ─────────────────────────
declare const Deno: { env: { get(k: string): string | undefined }; serve(h: (r: Request) => Promise<Response>): void };

const need = (k: string) => {
  const v = Deno.env.get(k);
  if (!v) throw new Error(`${k} sozlanmagan`);
  return v;
};

const handle = makeHandler({
  SUPABASE_URL: need("SUPABASE_URL"),
  SUPABASE_SERVICE_ROLE_KEY: need("SUPABASE_SERVICE_ROLE_KEY"),
  TELEGRAM_BOT_TOKEN: need("TELEGRAM_BOT_TOKEN"),
  TELEGRAM_WEBHOOK_SECRET: need("TELEGRAM_WEBHOOK_SECRET"),
  ECO_HOOK_SECRET: need("ECO_HOOK_SECRET"),
  SITE_URL: Deno.env.get("SITE_URL") ?? "https://ecoschool.uz",
});

Deno.serve(async (req) => {
  try {
    return await handle(req);
  } catch (e) {
    console.error("telegram function error", e instanceof Error ? e.message : e);
    return new Response(JSON.stringify({ error: "internal" }), { status: 500, headers: { "content-type": "application/json" } });
  }
});
