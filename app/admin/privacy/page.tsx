"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase";
import { formatDate, useSession } from "@/lib/session";
import { AdminTitle } from "@/components/admin/AdminShell";
import { Alert, ConfirmDialog, EmptyState, Skeleton, StatCard } from "@/components/ui";
import { SETUP_HINT, rpcMessage } from "@/lib/platform";

type Req = { id: number; user_id: string | null; user_label: string | null; kind: string; note: string | null; status: string; created_at: string; handled_at: string | null };

export default function AdminPrivacyPage() {
  const { isOwner } = useSession();
  const [supabase] = useState(() => createClient());
  const [rows, setRows] = useState<Req[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [stats, setStats] = useState<{ total: number; noConsent: number; parentOk: number } | null>(null);
  const [msg, setMsg] = useState<{ text: string; error: boolean } | null>(null);
  const [toDelete, setToDelete] = useState<Req | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("data_requests").select("id, user_id, user_label, kind, note, status, created_at, handled_at").order("created_at", { ascending: false }).limit(200);
    if (error) {
      setMissing(true);
      setRows([]);
      return;
    }
    setRows((data as Req[]) ?? []);
    const [t, n, p] = await Promise.all([
      supabase.from("profiles").select("id", { count: "exact", head: true }),
      supabase.from("profiles").select("id", { count: "exact", head: true }).is("privacy_accepted_at", null),
      supabase.from("profiles").select("id", { count: "exact", head: true }).not("parent_confirmed_at", "is", null),
    ]);
    setStats({ total: t.count ?? 0, noConsent: n.count ?? 0, parentOk: p.count ?? 0 });
  }, [supabase]);

  useEffect(() => {
    load();
  }, [load]);

  const setStatus = async (r: Req, status: "done" | "rejected") => {
    const { error } = await supabase.from("data_requests").update({ status, handled_at: new Date().toISOString() }).eq("id", r.id);
    setMsg(error ? { text: "Saqlab bo‘lmadi.", error: true } : { text: "✓ Saqlandi.", error: false });
    load();
  };

  const deleteUser = async () => {
    if (!toDelete?.user_id) return;
    setBusy(true);
    const { error } = await supabase.rpc("owner_delete_user", { p_user: toDelete.user_id });
    setBusy(false);
    setToDelete(null);
    setMsg(error ? { text: rpcMessage(error, "O‘chirib bo‘lmadi."), error: true } : { text: "✓ Foydalanuvchi va uning barcha ma’lumotlari o‘chirildi.", error: false });
    load();
  };

  const pending = (rows ?? []).filter((r) => r.status === "pending");

  return (
    <>
      <AdminTitle icon="🔒" title="Maxfiylik va so‘rovlar" text="Ma’lumotni o‘chirish so‘rovlari va rozilik holati. Foydalanuvchini butunlay o‘chirishni faqat bosh admin bajaradi." />
      {missing && <Alert tone="warning">{SETUP_HINT}</Alert>}
      {msg && <div className="mb-5"><Alert tone={msg.error ? "error" : "success"} onClose={() => setMsg(null)}>{msg.text}</Alert></div>}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard icon="👥" label="Foydalanuvchilar" value={stats?.total ?? "…"} />
        <StatCard icon="⚠️" label="Rozilik bermagan" value={stats?.noConsent ?? "…"} tone="coral" />
        <StatCard icon="👨‍👩‍👧" label="Ota-ona tasdiqlagan" value={stats?.parentOk ?? "…"} tone="sky" />
      </div>
      <p className="mt-2 text-xs text-muted">Rozilik bermaganlar saytga kirganda rozilik oynasini ko‘radi va rozilik bermaguncha foydalana olmaydi.</p>

      <h2 className="mt-8 text-xl font-semibold">So‘rovlar {pending.length > 0 && <span className="chip ml-2 bg-coral-100 text-coral-500">{pending.length} ta yangi</span>}</h2>
      <div className="mt-3">
        {rows === null ? (
          <Skeleton className="h-40" />
        ) : rows.length === 0 ? (
          <EmptyState icon="📭" title="So‘rovlar yo‘q" />
        ) : (
          <div className="card divide-y divide-line">
            {rows.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="font-extrabold">{r.kind === "delete" ? "🗑 Hisobni o‘chirish" : "✏️ Tuzatish"} — {r.user_label || "o‘chirilgan foydalanuvchi"}</p>
                  {r.note && <p className="mt-0.5 text-sm text-muted">“{r.note}”</p>}
                  <p className="mt-0.5 text-[11px] text-muted">{formatDate(r.created_at, true)}{r.handled_at ? ` · ko‘rildi: ${formatDate(r.handled_at)}` : ""}</p>
                </div>
                {r.status === "pending" ? (
                  <div className="flex flex-wrap gap-2">
                    {isOwner && r.kind === "delete" && r.user_id && (
                      <button onClick={() => setToDelete(r)} className="btn btn-sm bg-coral-500 text-white">Butunlay o‘chirish</button>
                    )}
                    <button onClick={() => setStatus(r, "done")} className="btn btn-ghost btn-sm">Bajarildi</button>
                    <button onClick={() => setStatus(r, "rejected")} className="btn btn-ghost btn-sm">Rad etish</button>
                  </div>
                ) : (
                  <span className={`chip ${r.status === "done" ? "bg-leaf-100 text-accent" : "bg-ink/[0.06] text-muted"}`}>{r.status === "done" ? "Bajarildi" : "Rad etildi"}</span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={!!toDelete}
        tone="danger"
        busy={busy}
        title="Foydalanuvchini butunlay o‘chirasizmi?"
        text={`${toDelete?.user_label ?? ""} — barcha ishlari, ballari, o‘yin ma’lumotlari va xabarlari o‘chadi. Qaytarib bo‘lmaydi.`}
        confirmLabel="Ha, o‘chirish"
        onConfirm={deleteUser}
        onCancel={() => setToDelete(null)}
      />
    </>
  );
}
