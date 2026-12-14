"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { AdminTitle } from "@/components/admin/AdminShell";
import { Alert, Spinner } from "@/components/ui";
import { rpcMessage, timeAgo } from "@/lib/platform";

type Scope = "class" | "school" | "all";
type School = { id: number; name: string };
type Sent = { id: number; scope: string; class_name: string | null; title: string; recipients: number; created_at: string };

const LINKS = [
  { value: "", label: "Havolasiz" },
  { value: "/challenges", label: "🎯 Challenge’lar" },
  { value: "/lessons", label: "📖 Eko-darslar" },
  { value: "/calendar", label: "📅 Taqvim" },
  { value: "/recycling", label: "♻️ Recycling" },
  { value: "/game", label: "🐢 Pixel Olami" },
  { value: "/shop", label: "🛍️ EcoShop" },
];

export default function AdminBroadcastPage() {
  const { profile, isOwner, isAdmin } = useSession();
  const [supabase] = useState(() => createClient());
  const [scope, setScope] = useState<Scope>("school");
  const [schools, setSchools] = useState<School[]>([]);
  const [school, setSchool] = useState<number | null>(null);
  const [classes, setClasses] = useState<string[]>([]);
  const [cls, setCls] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; error: boolean } | null>(null);
  const [history, setHistory] = useState<Sent[]>([]);

  const loadHistory = useCallback(async () => {
    const { data } = await supabase.from("notif_broadcasts").select("id, scope, class_name, title, recipients, created_at").order("created_at", { ascending: false }).limit(15);
    setHistory((data as Sent[]) ?? []);
  }, [supabase]);

  useEffect(() => {
    supabase.from("schools").select("id, name").order("name").then(({ data }: { data: unknown }) => setSchools(((data as School[]) ?? []).map((s) => ({ ...s, id: Number(s.id) }))));
    loadHistory();
  }, [supabase, loadHistory]);

  useEffect(() => {
    if (school === null && profile?.school_id) setSchool(Number(profile.school_id));
  }, [profile?.school_id, school]);

  useEffect(() => {
    if (!school) return;
    supabase.from("school_classes").select("class_name").eq("school_id", school).then(({ data }: { data: unknown }) =>
      setClasses((((data as { class_name: string }[]) ?? []).map((c) => c.class_name)).sort((a, b) => a.localeCompare(b, "uz", { numeric: true })))
    );
  }, [supabase, school]);

  const send = async () => {
    setBusy(true);
    setMsg(null);
    const { data, error } = await supabase.rpc("staff_broadcast", {
      p_scope: scope, p_school: scope === "all" ? null : school, p_class: scope === "class" ? cls : null, p_title: title, p_body: body, p_link: link || null,
    });
    setBusy(false);
    if (error) setMsg({ text: rpcMessage(error, "Yuborib bo‘lmadi."), error: true });
    else {
      setMsg({ text: `✓ ${data} ta foydalanuvchiga yuborildi.`, error: false });
      setTitle("");
      setBody("");
      loadHistory();
    }
  };

  const ready = title.trim().length >= 3 && (scope !== "class" || cls) && (scope === "all" || school);

  return (
    <>
      <AdminTitle icon="📣" title="E’lon yuborish" text="Saytdagi 🔔 bildirishnoma (Telegram ulaganlarga — Telegram’da ham). Soatiga 10 tagacha e’lon." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className="card space-y-4 p-6">
          <div className="flex flex-wrap gap-2">
            {(["school", "class", ...(isOwner ? ["all"] : [])] as Scope[]).map((s) => (
              <button key={s} onClick={() => setScope(s)} className={`rounded-full px-4 py-2 text-sm font-bold ring-1 ${scope === s ? "bg-glow text-forest-950 ring-transparent" : "ring-line"}`}>
                {s === "school" ? "🏫 Butun maktab" : s === "class" ? "👥 Bitta sinf" : "🌍 Barcha maktablar"}
              </button>
            ))}
          </div>
          {scope !== "all" && (
            <div className="grid gap-2 sm:grid-cols-2">
              <select value={school ?? ""} onChange={(e) => setSchool(Number(e.target.value) || null)} disabled={!isAdmin} className="input" aria-label="Maktab">
                <option value="">Maktabni tanlang</option>
                {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              {scope === "class" && (
                <select value={cls} onChange={(e) => setCls(e.target.value)} className="input" aria-label="Sinf">
                  <option value="">Sinfni tanlang</option>
                  {classes.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              )}
            </div>
          )}
          <input value={title} onChange={(e) => setTitle(e.target.value.slice(0, 120))} placeholder="Sarlavha (masalan: Shanba kuni subbotnik!)" className="input" />
          <textarea value={body} onChange={(e) => setBody(e.target.value.slice(0, 500))} placeholder="Matn (ixtiyoriy, 500 belgigacha)" rows={4} className="input" />
          <select value={link} onChange={(e) => setLink(e.target.value)} className="input" aria-label="Havola">
            {LINKS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
          </select>
          {msg && <Alert tone={msg.error ? "error" : "success"} onClose={() => setMsg(null)}>{msg.text}</Alert>}
          <button onClick={send} disabled={busy || !ready} className="btn btn-primary disabled:opacity-50">{busy && <Spinner />} Yuborish</button>
        </section>
        <aside className="card p-5">
          <h2 className="font-extrabold">Oxirgi e’lonlar</h2>
          {history.length === 0 ? (
            <p className="mt-3 text-sm text-muted">Hali e’lon yuborilmagan.</p>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {history.map((h) => (
                <li key={h.id} className="rounded-xl bg-cream p-3 text-sm">
                  <p className="font-bold">{h.title}</p>
                  <p className="mt-0.5 text-[11px] text-muted">
                    {h.scope === "all" ? "Barcha maktablar" : h.scope === "class" ? `${h.class_name}-sinf` : "Maktab"} · {h.recipients} kishi · {timeAgo(h.created_at)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </>
  );
}
