"use client";

import { useCallback, useEffect, useState } from "react";
import { Globe, Laptop, Monitor, Smartphone, Tablet } from "lucide-react";
import { createClient } from "@/lib/supabase";
import { Alert, ConfirmDialog, Skeleton } from "@/components/ui";

type Row = { id: string; created_at: string; last_active: string; user_agent: string | null; ip: string | null; current: boolean };

/** User-Agent'dan qurilma va brauzer nomi */
export function describeDevice(ua: string | null | undefined) {
  const s = ua || "";
  const kind = /iPad|Tablet/i.test(s) ? "tablet" : /iPhone|Android.*Mobile|Mobile/i.test(s) ? "phone" : /Windows|Macintosh|Linux|CrOS/i.test(s) ? "desktop" : "other";
  const os = /iPhone/.test(s)
    ? "iPhone"
    : /iPad/.test(s)
      ? "iPad"
      : /Android/.test(s)
        ? "Android"
        : /Windows/.test(s)
          ? "Windows"
          : /Mac OS X|Macintosh/.test(s)
            ? "Mac"
            : /CrOS/.test(s)
              ? "Chromebook"
              : /Linux/.test(s)
                ? "Linux"
                : "Noma’lum qurilma";
  const browser = /Telegram/i.test(s)
    ? "Telegram"
    : /YaBrowser/.test(s)
      ? "Yandex"
      : /Edg\//.test(s)
        ? "Edge"
        : /OPR\//.test(s)
          ? "Opera"
          : /Firefox\//.test(s)
            ? "Firefox"
            : /Chrome\//.test(s)
              ? "Chrome"
              : /Safari\//.test(s)
                ? "Safari"
                : "";
  return { kind, label: browser ? `${os} · ${browser}` : os };
}

function ago(iso: string) {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 2) return "hozir faol";
  if (m < 60) return `${m} daqiqa oldin`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} soat oldin`;
  return `${Math.round(h / 24)} kun oldin`;
}

const ICON = { phone: Smartphone, tablet: Tablet, desktop: Laptop, other: Globe } as const;

export function Devices() {
  const [supabase] = useState(() => createClient());
  const [rows, setRows] = useState<Row[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [allOpen, setAllOpen] = useState(false);
  const [msg, setMsg] = useState<{ text: string; error: boolean } | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc("my_sessions");
    if (error) {
      setMissing(true);
      setRows([]);
      return;
    }
    setRows((data as Row[]) || []);
  }, [supabase]);

  useEffect(() => {
    load();
  }, [load]);

  async function revoke(r: Row) {
    setBusy(r.id);
    const { error } = await supabase.rpc("revoke_my_session", { p_id: r.id });
    setBusy(null);
    setMsg(error ? { text: "Chiqarib bo‘lmadi.", error: true } : { text: `${describeDevice(r.user_agent).label} — akkauntdan chiqarildi.`, error: false });
    load();
  }

  async function revokeAll() {
    setBusy("all");
    const { error } = await supabase.auth.signOut({ scope: "others" });
    setBusy(null);
    setAllOpen(false);
    setMsg(error ? { text: "Chiqarib bo‘lmadi.", error: true } : { text: "Boshqa barcha qurilmalardan chiqildi.", error: false });
    load();
  }

  const others = (rows ?? []).filter((r) => !r.current).length;

  return (
    <section className="card p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-semibold">
            <Monitor className="h-5 w-5 text-accent" strokeWidth={1.8} /> Qurilmalarim
          </h2>
          <p className="mt-0.5 text-sm text-muted">
            {rows === null ? "Yuklanmoqda…" : missing ? "—" : `Akkauntingiz ${rows.length} ta qurilmada ochiq`}
          </p>
        </div>
        {others > 0 && (
          <button type="button" onClick={() => setAllOpen(true)} className="btn btn-ghost btn-sm">Boshqa qurilmalardan chiqish</button>
        )}
      </div>
      {msg && <div className="mt-4"><Alert tone={msg.error ? "error" : "success"} onClose={() => setMsg(null)}>{msg.text}</Alert></div>}
      {missing ? (
        <p className="mt-4 text-sm text-muted">Qurilmalar ro‘yxati hali sozlanmagan (administrator yangi SQL faylni ishga tushirishi kerak).</p>
      ) : rows === null ? (
        <div className="mt-4 space-y-2"><Skeleton className="h-14" /><Skeleton className="h-14" /></div>
      ) : (
        <ul className="mt-4 divide-y divide-line">
          {rows.map((r) => {
            const d = describeDevice(r.user_agent);
            const Icon = ICON[d.kind as keyof typeof ICON];
            return (
              <li key={r.id} className="flex items-center gap-3 py-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-cream ring-1 ring-line">
                  <Icon className="h-5 w-5 text-ink/70" strokeWidth={1.8} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">
                    {d.label}
                    {r.current && <span className="ml-2 rounded-md bg-[#e3f1e8] px-1.5 py-0.5 text-[11px] font-semibold text-[#17603a]">Shu qurilma</span>}
                  </span>
                  <span className="block text-xs text-muted">
                    {ago(r.last_active)}
                    {r.ip ? ` · IP ${r.ip}` : ""}
                  </span>
                </span>
                {!r.current && (
                  <button type="button" onClick={() => revoke(r)} disabled={busy === r.id} className="btn btn-ghost btn-sm text-coral-500">
                    {busy === r.id ? "…" : "Chiqarish"}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-3 text-xs text-muted">Tanimagan qurilmani ko‘rsangiz — uni chiqaring va parolingizni o‘zgartirish uchun administratorga murojaat qiling.</p>
      <ConfirmDialog
        open={allOpen}
        busy={busy === "all"}
        tone="danger"
        title="Boshqa qurilmalardan chiqasizmi?"
        text="Faqat shu qurilmada akkauntingiz ochiq qoladi."
        confirmLabel="Ha, chiqish"
        onConfirm={revokeAll}
        onCancel={() => setAllOpen(false)}
      />
    </section>
  );
}
