"use client";

import { createClient } from "@/lib/supabase";

/**
 * Brauzerdagi xatolarni Supabase'dagi "client_errors" jurnaliga yuboradi (admin panel → Sayt xatolari).
 * Shaxsiy ma'lumot yuborilmaydi: manzildagi ?parametr va #qism olib tashlanadi, matn qisqartiriladi.
 */
const seen = new Set<string>();
let sent = 0;
const MAX_PER_PAGE = 5;

const IGNORE = [
  /ResizeObserver loop/i,
  /^Script error\.?$/i,
  /chrome-extension:|moz-extension:|safari-extension:/i,
  /Load failed|Failed to fetch|NetworkError|network request failed/i, // internet uzilishi — bizning xato emas
  /AbortError|The operation was aborted/i,
];

export function reportError(err: unknown, extra?: string) {
  try {
    if (typeof window === "undefined" || sent >= MAX_PER_PAGE) return;
    const e = err instanceof Error ? err : new Error(typeof err === "string" ? err : JSON.stringify(err)?.slice(0, 200) ?? "unknown");
    const message = `${e.name && e.name !== "Error" ? e.name + ": " : ""}${e.message || "unknown"}${extra ? ` [${extra}]` : ""}`.slice(0, 300);
    const stack = (e.stack ?? "").slice(0, 2000);
    if (IGNORE.some((re) => re.test(message) || re.test(stack))) return;
    const key = message + stack.split("\n")[1];
    if (seen.has(key)) return;
    seen.add(key);
    sent++;
    const path = window.location.pathname + (window.location.hash.startsWith("#/") ? window.location.hash.split("?")[0] : "");
    createClient()
      .rpc("log_client_error", { p_message: message, p_stack: stack, p_path: path, p_ua: navigator.userAgent.slice(0, 200) })
      .then(() => undefined, () => undefined);
  } catch {
    /* hisobot yuborishning o'zi hech qachon saytni buzmasin */
  }
}
