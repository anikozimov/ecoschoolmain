"use client";

import { DEMO, hashQuery } from "@/lib/nav";

/** Telegram bot foydalanuvchi nomi (masalan: ecoschool_uz_bot). Bo'sh bo'lsa Telegram tugmalari yashiriladi. */
export const TELEGRAM_BOT = (process.env.NEXT_PUBLIC_TELEGRAM_BOT || "").replace(/^@/, "").trim();

/** Sahifa manzilidagi ?parametr (demo rejimda #/yo'l?parametr) */
export function queryParam(name: string): string | null {
  if (typeof window === "undefined") return null;
  const params = DEMO ? hashQuery() : new URLSearchParams(window.location.search);
  return params.get(name);
}

/** RPC hali bazada yo'q (yangi SQL ishga tushirilmagan) */
export function isMissingFn(error: { code?: string; message?: string } | null | undefined) {
  if (!error) return false;
  return error.code === "PGRST202" || error.code === "42883" || /could not find the function/i.test(error.message ?? "");
}

export const SETUP_HINT = "Bu bo‘lim hali sozlanmagan — administrator 20261214_platform_plus.sql faylini Supabase’da ishga tushirishi kerak.";

/** Bazadan kelgan tushunarli (o'zbekcha) xatoni ko'rsatamiz, texnik xatoni — yo'q */
export function rpcMessage(error: { code?: string; message?: string } | null | undefined, fallback: string) {
  if (!error) return "";
  if (isMissingFn(error)) return SETUP_HINT;
  const m = error.message ?? "";
  // O'zbekcha matnli raise exception xabarlari foydalanuvchiga mo'ljallangan
  const technical = /relation|column|syntax|function|violates|permission|null value|duplicate|constraint/i.test(m);
  const ours = /[‘’]/.test(m) || /^(Avval|Ruxsat|Biroz|Barcha|Bu |Sarlavha|Matn|Havola|Maktab|Sinf|Bir soatda|Urinish|Dars|Noto|Faqat|Ulangan)/.test(m);
  if (!technical && ours && m.length < 200) return m;
  return fallback;
}

export function timeAgo(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "hozirgina";
  if (s < 3600) return `${Math.floor(s / 60)} daqiqa oldin`;
  if (s < 86400) return `${Math.floor(s / 3600)} soat oldin`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} kun oldin`;
  const d = new Date(iso);
  return `${d.getDate()}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`;
}

/** Faqat sayt ichidagi havolaga ruxsat (bildirishnoma havolasi) */
export function safeInternalLink(link: string | null | undefined) {
  return link && /^\/[A-Za-z0-9/_?=&.-]*$/.test(link) && !link.startsWith("//") ? link : null;
}

export function downloadJson(name: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
