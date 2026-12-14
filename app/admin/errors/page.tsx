"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase";
import { AdminTitle } from "@/components/admin/AdminShell";
import { Alert, ConfirmDialog, EmptyState, Skeleton } from "@/components/ui";
import { SETUP_HINT, timeAgo } from "@/lib/platform";

type Err = { id: number; day: string; message: string; stack: string | null; path: string | null; ua: string | null; count: number; first_at: string; last_at: string };

function browser(ua: string | null) {
  if (!ua) return "—";
  const os = /Android/i.test(ua) ? "Android" : /iPhone|iPad/i.test(ua) ? "iOS" : /Windows/i.test(ua) ? "Windows" : /Mac OS/i.test(ua) ? "Mac" : /Linux/i.test(ua) ? "Linux" : "";
  const br = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /YaBrowser/.test(ua) ? "Yandex" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Brauzer";
  return `${br}${os ? " · " + os : ""}`;
}

export default function AdminErrorsPage() {
  const [supabase] = useState(() => createClient());
  const [rows, setRows] = useState<Err[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const [clearOpen, setClearOpen] = useState(false);
  const [loadedAt, setLoadedAt] = useState(0);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("client_errors").select("id, day, message, stack, path, ua, count, first_at, last_at").order("last_at", { ascending: false }).limit(200);
    if (error) {
      setMissing(true);
      setRows([]);
    } else setRows((data as Err[]) ?? []);
    setLoadedAt(Date.now());
  }, [supabase]);

  useEffect(() => {
    load();
  }, [load]);

  const clearAll = async () => {
    await supabase.from("client_errors").delete().gte("id", 0);
    setClearOpen(false);
    load();
  };

  const today = (rows ?? []).filter((r) => loadedAt - new Date(r.last_at).getTime() < 86400_000);
  const total = today.reduce((a, r) => a + r.count, 0);

  return (
    <>
      <AdminTitle
        icon="🩺"
        title="Sayt xatolari"
        text="Foydalanuvchilar brauzerida yuz bergan xatolar avtomatik shu yerga yoziladi (30 kun saqlanadi). Shaxsiy ma’lumot va havola parametrlari yozilmaydi."
        action={rows && rows.length > 0 ? <button onClick={() => setClearOpen(true)} className="btn btn-ghost bg-white/10 text-white">Tozalash</button> : undefined}
      />
      {missing && <Alert tone="warning">{SETUP_HINT}</Alert>}
      {rows && rows.length > 0 && (
        <p className="mb-4 text-sm">
          So‘nggi 24 soatda: <b>{today.length}</b> xil xato, jami <b>{total}</b> marta.
        </p>
      )}
      {rows === null ? (
        <Skeleton className="h-60" />
      ) : rows.length === 0 ? (
        <EmptyState icon="✅" title="Xato yo‘q" text="Sayt muammosiz ishlayapti." />
      ) : (
        <div className="card divide-y divide-line">
          {rows.map((r) => (
            <div key={r.id} className="p-4">
              <button type="button" onClick={() => setOpen(open === r.id ? null : r.id)} className="flex w-full items-start gap-3 text-left">
                <span className={`mt-0.5 grid h-8 min-w-8 place-items-center rounded-lg px-1.5 text-xs font-black ${r.count >= 10 ? "bg-coral-100 text-coral-500" : "bg-sand-100 text-sand-400"}`}>×{r.count}</span>
                <span className="min-w-0 flex-1">
                  <span className="block break-words font-mono text-sm font-bold">{r.message}</span>
                  <span className="mt-0.5 block text-[11px] text-muted">{r.path || "/"} · {browser(r.ua)} · oxirgi: {timeAgo(r.last_at)}</span>
                </span>
              </button>
              {open === r.id && r.stack && (
                <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap rounded-xl bg-ink/[0.04] p-3 text-[11px] leading-5">{r.stack}</pre>
              )}
            </div>
          ))}
        </div>
      )}
      <ConfirmDialog open={clearOpen} title="Barcha xatolarni o‘chirasizmi?" confirmLabel="Tozalash" tone="danger" onConfirm={clearAll} onCancel={() => setClearOpen(false)} />
    </>
  );
}
