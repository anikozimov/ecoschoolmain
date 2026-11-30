"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { AdminTitle } from "@/components/admin/AdminShell";
import { Alert, CardsSkeleton, EmptyState } from "@/components/ui";

type Log = {
  id: number;
  at: string;
  actor: string | null;
  actor_name: string | null;
  actor_role: string | null;
  action: "INSERT" | "UPDATE" | "DELETE" | "PASSWORD";
  table_name: string;
  record_id: string | null;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
};

const PAGE = 50;

const TABLES: Record<string, string> = {
  profiles: "Foydalanuvchi",
  schools: "Maktab",
  school_classes: "Sinf",
  challenges: "Challenge",
  challenge_submissions: "Challenge topshirig‘i",
  recycling_submissions: "Recycling yozuvi",
  eco_research: "Tadqiqot",
  eco_events: "Tadbir",
  site_content: "Sayt matni",
  mentors: "Mentor",
  shop_items: "Do‘kon mahsuloti",
  shop_orders: "Do‘kon buyurtmasi",
  recycling_batches: "Recycling partiyasi",
  fund_projects: "Eco Fund loyihasi",
  eco_goals: "Green Flag maqsadi",
  committee_members: "Eco Committee a’zosi",
  committee_meetings: "Yig‘ilish",
  action_tasks: "Action Plan vazifasi",
  volunteer_logs: "Volontyor ishi",
};

const FIELDS: Record<string, string> = {
  role: "Rol",
  full_name: "Ism",
  class_name: "Sinf",
  points: "Ball",
  status: "Holat",
  awarded_points: "Berilgan ball",
  title: "Nomi",
  description: "Tavsif",
  value: "Matn",
  price: "Narx",
  stock: "Qoldiq",
  active: "Faol",
  approved_hours: "Tasdiqlangan soat",
  reviewer_feedback: "Izoh",
  stage: "Bosqich",
  income: "Tushum",
  target: "Maqsad",
  current: "Hozirgi",
  name: "Nomi",
  end_date: "Tugash sanasi",
  paper_kg: "Qog‘oz (kg)",
  plastic_kg: "Plastik (kg)",
};

const ROLES: Record<string, string> = { student: "o‘quvchi", admin: "admin", mentor: "mentor", volunteer: "volontyor" };
const STATUS: Record<string, string> = { pending: "kutilmoqda", approved: "tasdiqlandi", rejected: "rad etildi", published: "nashr qilindi", delivered: "topshirildi" };

function show(k: string, v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (k === "role" && typeof v === "string") return ROLES[v] ?? v;
  if (k === "status" && typeof v === "string") return STATUS[v] ?? v;
  if (typeof v === "boolean") return v ? "ha" : "yo‘q";
  if (typeof v === "object") return JSON.stringify(v).slice(0, 120);
  const s = String(v);
  return s.length > 140 ? s.slice(0, 140) + "…" : s;
}

function label(l: Log) {
  const d = (l.new_data ?? l.old_data ?? {}) as Record<string, unknown>;
  const v = d._label ?? d.full_name ?? d.title ?? d.name ?? d.item_title ?? d.key;
  return v ? `«${String(v).slice(0, 60)}»` : l.record_id ? `#${l.record_id.slice(0, 8)}` : "";
}

/** Bir qatorda inson tilida: "Ali Vali'ning rolini o'quvchi → mentor qildi" */
function sentence(l: Log) {
  const what = TABLES[l.table_name] ?? l.table_name;
  const who = label(l);
  if (l.action === "PASSWORD") return `${who} parolini tikladi`;
  if (l.action === "INSERT") return `${what} qo‘shdi ${who}`;
  if (l.action === "DELETE") return `${what} o‘chirdi ${who}`;
  const nd = l.new_data ?? {};
  if (l.table_name === "profiles" && "role" in nd) return `${who} rolini ${show("role", l.old_data?.role)} → ${show("role", nd.role)} qildi`;
  if ("status" in nd) return `${what} ${who}: ${show("status", nd.status)}`;
  return `${what} o‘zgartirdi ${who}`;
}

const TONE: Record<Log["action"], string> = {
  INSERT: "bg-[#e3f1e8] text-[#17603a]",
  UPDATE: "bg-sky-100 text-sky-500",
  DELETE: "bg-coral-100 text-coral-500",
  PASSWORD: "bg-sand-100 text-sand-400",
};
const ACT: Record<Log["action"], string> = { INSERT: "Qo‘shdi", UPDATE: "O‘zgartirdi", DELETE: "O‘chirdi", PASSWORD: "Parol" };

function when(iso: string) {
  return new Date(iso).toLocaleString("uz-UZ", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export default function AdminAuditPage() {
  const { isOwner, loading: sessionLoading } = useSession();
  const [supabase] = useState(() => createClient());
  const [logs, setLogs] = useState<Log[]>([]);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [more, setMore] = useState(false);
  const [actor, setActor] = useState("");
  const [table, setTable] = useState("");
  const [action, setAction] = useState("");
  const [open, setOpen] = useState<number | null>(null);
  const [actors, setActors] = useState<{ id: string; name: string }[]>([]);

  const load = useCallback(
    async (before?: number) => {
      let q = supabase.from("audit_log").select("*").order("id", { ascending: false }).limit(PAGE);
      if (actor) q = q.eq("actor", actor);
      if (table) q = q.eq("table_name", table);
      if (action) q = q.eq("action", action);
      if (before) q = q.lt("id", before);
      const { data, error } = await q;
      if (error) {
        setMissing(true);
        setLoading(false);
        return;
      }
      const rows = (data as Log[]) || [];
      setLogs((prev) => (before ? [...prev, ...rows] : rows));
      setMore(rows.length === PAGE);
      setLoading(false);
    },
    [supabase, actor, table, action]
  );

  useEffect(() => {
    if (sessionLoading || !isOwner) return;
    setLoading(true);
    load();
  }, [sessionLoading, isOwner, load]);

  // Filtr uchun xodimlar ro'yxati
  useEffect(() => {
    if (sessionLoading || !isOwner) return;
    supabase
      .from("profiles")
      .select("id, full_name, role")
      .in("role", ["admin", "mentor"])
      .order("full_name")
      .then(({ data }) => setActors(((data as { id: string; full_name: string | null }[]) || []).map((p) => ({ id: p.id, name: p.full_name || "—" }))));
  }, [sessionLoading, isOwner, supabase]);

  const today = useMemo(() => logs.filter((l) => new Date(l.at).toDateString() === new Date().toDateString()).length, [logs]);

  if (!sessionLoading && !isOwner) {
    return (
      <>
        <AdminTitle icon="🛡️" title="Amallar jurnali" text="Adminlar va mentorlar amallari" />
        <Alert tone="error">Bu bo‘limni faqat bosh admin ko‘ra oladi.</Alert>
      </>
    );
  }

  return (
    <>
      <AdminTitle
        icon="🛡️"
        title="Amallar jurnali"
        text="Qaysi admin yoki mentor qachon nima qilgani: qo‘shish, o‘zgartirish, o‘chirish, rol va parol. Jurnalni hech kim — siz ham — o‘zgartira yoki o‘chira olmaydi."
        action={
          <div className="rounded-2xl bg-white/10 px-4 py-3 ring-1 ring-white/15">
            <p className="text-[11px] font-bold uppercase tracking-wider text-white/55">Bugun</p>
            <p className="font-display text-2xl font-semibold">{today} amal</p>
          </div>
        }
      />

      {missing ? (
        <Alert tone="error">Avval Supabase’da <b>20261130_audit_devices_profile.sql</b> faylini ishga tushiring, so‘ng sahifani yangilang.</Alert>
      ) : (
        <>
          <div className="mb-4 grid gap-2 sm:grid-cols-3">
            <select value={actor} onChange={(e) => setActor(e.target.value)} className="input" aria-label="Kim">
              <option value="">Barcha xodimlar</option>
              {actors.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
            <select value={table} onChange={(e) => setTable(e.target.value)} className="input" aria-label="Bo‘lim">
              <option value="">Barcha bo‘limlar</option>
              {Object.entries(TABLES).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
            <select value={action} onChange={(e) => setAction(e.target.value)} className="input" aria-label="Amal">
              <option value="">Barcha amallar</option>
              <option value="INSERT">Qo‘shish</option>
              <option value="UPDATE">O‘zgartirish</option>
              <option value="DELETE">O‘chirish</option>
              <option value="PASSWORD">Parol tiklash</option>
            </select>
          </div>

          {loading ? (
            <CardsSkeleton count={5} className="h-16" />
          ) : logs.length === 0 ? (
            <EmptyState icon="🛡️" title="Hozircha amal yo‘q" text="Adminlar biror narsani o‘zgartirsa, shu yerda paydo bo‘ladi." />
          ) : (
            <div className="card divide-y divide-line overflow-hidden">
              {logs.map((l) => {
                const diff = l.action === "UPDATE" ? Object.keys(l.new_data ?? {}).filter((k) => k !== "_label") : [];
                const isOpen = open === l.id;
                return (
                  <div key={l.id} className="p-4">
                    <button type="button" onClick={() => setOpen(isOpen ? null : l.id)} className="flex w-full items-start gap-3 text-left" aria-expanded={isOpen}>
                      <span className={`mt-0.5 shrink-0 rounded-lg px-2 py-1 text-[11px] font-bold ${TONE[l.action]}`}>{ACT[l.action]}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm">
                          <b>{l.actor_name || "Noma’lum"}</b>
                          <span className="text-muted"> ({ROLES[l.actor_role ?? ""] ?? l.actor_role})</span> {sentence(l)}
                        </span>
                        <span className="mt-0.5 block text-xs text-muted">
                          {when(l.at)} · {TABLES[l.table_name] ?? l.table_name}
                          {diff.length > 0 && ` · ${diff.map((k) => FIELDS[k] ?? k).join(", ")}`}
                        </span>
                      </span>
                      <span className="text-muted">{isOpen ? "▴" : "▾"}</span>
                    </button>
                    {isOpen && (
                      <div className="mt-3 overflow-x-auto rounded-xl bg-cream p-3 text-xs ring-1 ring-line">
                        {l.action === "UPDATE" ? (
                          <table className="w-full">
                            <thead>
                              <tr className="text-left text-muted">
                                <th className="pb-1 pr-3 font-semibold">Maydon</th>
                                <th className="pb-1 pr-3 font-semibold">Oldin</th>
                                <th className="pb-1 font-semibold">Keyin</th>
                              </tr>
                            </thead>
                            <tbody>
                              {diff.map((k) => (
                                <tr key={k} className="align-top">
                                  <td className="py-1 pr-3 font-semibold">{FIELDS[k] ?? k}</td>
                                  <td className="py-1 pr-3 text-coral-500 line-through decoration-coral-500/40">{show(k, l.old_data?.[k])}</td>
                                  <td className="py-1 text-accent">{show(k, l.new_data?.[k])}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        ) : (
                          <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[160px_1fr]">
                            {Object.entries((l.action === "DELETE" ? l.old_data : l.new_data) ?? {})
                              .filter(([k]) => !["school_id", "created_at", "updated_at", "_label"].includes(k))
                              .slice(0, 14)
                              .map(([k, v]) => (
                                <div key={k} className="contents">
                                  <dt className="font-semibold text-muted">{FIELDS[k] ?? k}</dt>
                                  <dd className="break-words">{show(k, v)}</dd>
                                </div>
                              ))}
                          </dl>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {more && !loading && (
            <button type="button" onClick={() => load(logs[logs.length - 1]?.id)} className="btn btn-ghost mt-4 w-full">Ko‘proq yuklash</button>
          )}
        </>
      )}
    </>
  );
}
