"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase";
import { formatNumber, useSession } from "@/lib/session";
import { rpcMessage, timeAgo } from "@/lib/platform";
import { Avatar } from "@/components/Avatar";
import { Alert, EmptyState, LoginRequired, PageHero, Skeleton, StatCard } from "@/components/ui";

type Student = {
  id: string; full_name: string | null; role: string; points: number; week_xp: number; challenges_week: number; lessons: number;
  recycling_kg: number; game_minutes_week: number; late_minutes_week: number; last_seen: string | null; privacy_ok: boolean; parent_ok: boolean;
};
type Overview = { school_id: number | null; school?: string; class_name: string | null; classes: string[]; pending?: number; students: Student[] };
type Sort = "week" | "points" | "name" | "game";

export default function TeacherPage() {
  const { user, profile, isTeacher, isStaff, loading: sessionLoading } = useSession();
  const [supabase] = useState(() => createClient());
  const [data, setData] = useState<Overview | null>(null);
  const [cls, setCls] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [sort, setSort] = useState<Sort>("week");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<{ text: string; error?: boolean } | null>(null);

  const allowed = isTeacher || isStaff;

  const load = useCallback(async (c: string) => {
    setLoading(true);
    const { data: d, error: err } = await supabase.rpc("teacher_overview", { p_school: null, p_class: c || null });
    if (err) {
      setError(rpcMessage(err, "Ma’lumotlarni yuklab bo‘lmadi."));
      setData(null);
    } else {
      setError("");
      const o = d as Overview;
      setData({ ...o, students: (o.students ?? []).map((s) => ({ ...s, points: Number(s.points), week_xp: Number(s.week_xp), recycling_kg: Number(s.recycling_kg) })) });
      if (!c && o.class_name) setCls(o.class_name);
    }
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    if (sessionLoading) return;
    if (!user || !allowed) {
      setLoading(false);
      return;
    }
    load(isTeacher ? "" : (profile?.class_name ?? ""));
  }, [sessionLoading, user, allowed, isTeacher, profile?.class_name, load]);

  const students = useMemo(() => {
    const list = [...(data?.students ?? [])];
    const by: Record<Sort, (a: Student, b: Student) => number> = {
      week: (a, b) => b.week_xp - a.week_xp || b.points - a.points,
      points: (a, b) => b.points - a.points,
      name: (a, b) => (a.full_name ?? "").localeCompare(b.full_name ?? ""),
      game: (a, b) => b.game_minutes_week - a.game_minutes_week,
    };
    return list.sort(by[sort]);
  }, [data, sort]);

  const totals = useMemo(() => {
    const s = data?.students ?? [];
    return {
      active: s.filter((x) => x.week_xp > 0).length,
      weekXp: s.reduce((a, x) => a + x.week_xp, 0),
      lessons: s.reduce((a, x) => a + x.lessons, 0),
      noConsent: s.filter((x) => !x.parent_ok).length,
    };
  }, [data]);

  const send = async () => {
    if (!data?.class_name) return;
    setSending(true);
    const { data: n, error: err } = await supabase.rpc("staff_broadcast", {
      p_scope: "class", p_school: data.school_id, p_class: data.class_name, p_title: title, p_body: body, p_link: null,
    });
    setSending(false);
    if (err) setSent({ text: rpcMessage(err, "Yuborib bo‘lmadi."), error: true });
    else {
      setSent({ text: `✓ ${n} ta o‘quvchiga yuborildi.` });
      setTitle("");
      setBody("");
    }
  };

  const csv = () => {
    const head = ["Ism", "XP jami", "Shu hafta XP", "Challenge (hafta)", "Darslar", "Recycling kg", "O'yin (daq/hafta)", "Kechki o'yin (daq)", "Ota-ona tasdig'i"];
    const rows = students.map((s) => [s.full_name ?? "", s.points, s.week_xp, s.challenges_week, s.lessons, s.recycling_kg, s.game_minutes_week, s.late_minutes_week, s.parent_ok ? "ha" : "yo'q"]);
    const text = "﻿" + [head, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `sinf-${data?.class_name ?? ""}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  return (
    <>
      <PageHero
        eyebrow="Sinf rahbari paneli"
        tone="sky"
        title={
          <>
            {data?.class_name ? `${data.class_name}-sinf` : "Sinfim"} <span className="text-gradient-anim italic">faolligi</span>
          </>
        }
        text="O‘quvchilaringiz bu hafta nima qildi, kim faol, kim o‘yinga haddan ziyod berilib ketgan — hammasi bir sahifada."
        emoji="🧑‍🏫"
      />
      <div className="container-page pb-24">
        {!sessionLoading && !user ? (
          <LoginRequired />
        ) : !sessionLoading && !allowed ? (
          <EmptyState icon="🔒" title="Bu sahifa sinf rahbarlari uchun" text="Agar siz sinf rahbari bo‘lsangiz, administratordan rolingizni “Sinf rahbari” qilib qo‘yishini so‘rang." />
        ) : (
          <>
            {!isTeacher && (
              <div className="mb-5 flex flex-wrap items-center gap-3">
                <select
                  value={cls}
                  onChange={(e) => {
                    setCls(e.target.value);
                    load(e.target.value);
                  }}
                  className="input w-auto py-2.5 font-bold"
                  aria-label="Sinf"
                >
                  <option value="">Sinfni tanlang</option>
                  {(data?.classes ?? []).map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <span className="text-xs text-muted">Admin/tekshiruvchi sifatida istalgan sinfni ko‘rasiz.</span>
              </div>
            )}
            {error && <Alert tone="error">{error}</Alert>}
            {isTeacher && !profile?.class_name && (
              <Alert tone="warning">Profilingizda sinf ko‘rsatilmagan. Administrator “Foydalanuvchilar” bo‘limida sinfingizni belgilasin.</Alert>
            )}

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard icon="👥" label="O‘quvchilar" value={data?.students.length ?? 0} loading={loading} />
              <StatCard icon="🔥" label="Shu hafta faol" value={totals.active} tone="sand" loading={loading} />
              <StatCard icon="⭐" label="Hafta XP" value={formatNumber(totals.weekXp)} tone="sky" loading={loading} />
              <StatCard icon="📖" label="O‘tilgan darslar" value={totals.lessons} tone="coral" loading={loading} />
            </div>

            {!!data?.pending && data.pending > 0 && (
              <p className="mt-4 rounded-2xl bg-sand-100 px-4 py-3 text-sm font-bold">
                ⏳ Sinfingizdan {data.pending} ta challenge tekshiruvni kutmoqda.
              </p>
            )}

            <section className="card mt-6 overflow-hidden">
              <div className="flex flex-wrap items-center gap-2 border-b border-line p-4">
                <h2 className="mr-auto text-xl font-semibold">O‘quvchilar</h2>
                <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="input w-auto py-2 text-sm" aria-label="Tartib">
                  <option value="week">Shu hafta faolligi</option>
                  <option value="points">Jami XP</option>
                  <option value="game">O‘yin vaqti</option>
                  <option value="name">Ism</option>
                </select>
                {students.length > 0 && <button onClick={csv} className="btn btn-ghost btn-sm">⬇️ Excel (CSV)</button>}
              </div>
              {loading ? (
                <div className="space-y-2 p-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}</div>
              ) : students.length === 0 ? (
                <p className="p-8 text-center text-sm text-muted">{data?.class_name ? "Bu sinfda hali o‘quvchi yo‘q." : "Sinfni tanlang."}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-sm">
                    <thead className="bg-cream text-left text-[11px] font-extrabold uppercase tracking-wider text-muted">
                      <tr>
                        <th className="px-4 py-3">O‘quvchi</th>
                        <th className="px-3 py-3 text-right">Hafta XP</th>
                        <th className="px-3 py-3 text-right">Jami</th>
                        <th className="px-3 py-3 text-right">🎯</th>
                        <th className="px-3 py-3 text-right">📖</th>
                        <th className="px-3 py-3 text-right">♻️ kg</th>
                        <th className="px-3 py-3 text-right">🎮 hafta</th>
                        <th className="px-3 py-3">Holat</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {students.map((s) => {
                        const heavy = s.game_minutes_week > 600 || s.late_minutes_week > 60;
                        return (
                          <tr key={s.id} className="hover:bg-cream/60">
                            <td className="px-4 py-2.5">
                              <div className="flex items-center gap-2.5">
                                <Avatar name={s.full_name} className="h-8 w-8 text-[10px]" />
                                <div className="min-w-0">
                                  <p className="truncate font-bold">{s.full_name || "Nomsiz"}{s.role === "volunteer" && " 🤝"}</p>
                                  <p className="text-[11px] text-muted">{s.last_seen ? `O‘yinda: ${timeAgo(s.last_seen)}` : "O‘yinga kirmagan"}</p>
                                </div>
                              </div>
                            </td>
                            <td className={`px-3 text-right font-extrabold ${s.week_xp > 0 ? "text-accent" : "text-muted"}`}>{s.week_xp > 0 ? `+${s.week_xp}` : "0"}</td>
                            <td className="px-3 text-right">{formatNumber(s.points)}</td>
                            <td className="px-3 text-right">{s.challenges_week}</td>
                            <td className="px-3 text-right">{s.lessons}</td>
                            <td className="px-3 text-right">{formatNumber(s.recycling_kg, 1)}</td>
                            <td className={`px-3 text-right ${heavy ? "font-extrabold text-coral-500" : ""}`} title={s.late_minutes_week ? `Shundan 22:00 dan keyin: ${s.late_minutes_week} daq` : undefined}>
                              {Math.floor(s.game_minutes_week / 60)}s {s.game_minutes_week % 60}d{heavy && " ⚠️"}
                            </td>
                            <td className="px-3">
                              <div className="flex flex-wrap gap-1">
                                {!s.privacy_ok && <span className="chip bg-coral-100 text-[10px] text-coral-500">rozilik yo‘q</span>}
                                {s.parent_ok ? (
                                  <span className="chip bg-leaf-100 text-[10px] text-accent">ota-ona ✓</span>
                                ) : (
                                  <span className="chip bg-sand-100 text-[10px] text-sand-400">ota-ona —</span>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="border-t border-line px-4 py-3 text-[11px] text-muted">
                ⚠️ — haftasiga 10 soatdan ko‘p yoki kechasi 1 soatdan ko‘p o‘ynagan. “Ota-ona ✓” — ota-ona maxsus havola orqali tasdiqlagan.
                {totals.noConsent > 0 && ` ${totals.noConsent} ta o‘quvchining ota-onasi hali tasdiqlamagan — o‘quvchilar Profil → “Ota-ona uchun” bo‘limidan havola yuborishi mumkin.`}
              </p>
            </section>

            {data?.class_name && (
              <section className="card mt-6 p-6">
                <h2 className="text-xl font-semibold">📣 Sinfga e’lon</h2>
                <p className="mt-1 text-xs text-muted">O‘quvchilaringizga saytda 🔔 (va Telegram ulagan bo‘lsa — Telegram’da) xabar boradi. Soatiga 10 tagacha.</p>
                <input value={title} onChange={(e) => setTitle(e.target.value.slice(0, 120))} placeholder="Sarlavha (masalan: Ertaga daraxt ekamiz!)" className="input mt-4" />
                <textarea value={body} onChange={(e) => setBody(e.target.value.slice(0, 500))} placeholder="Batafsil (ixtiyoriy)" rows={3} className="input mt-2" />
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <button onClick={send} disabled={sending || title.trim().length < 3} className="btn btn-primary disabled:opacity-50">
                    {sending ? "Yuborilmoqda…" : `${data.class_name}-sinfga yuborish`}
                  </button>
                  {sent && <span className={`text-sm font-bold ${sent.error ? "text-coral-500" : "text-accent"}`}>{sent.text}</span>}
                </div>
              </section>
            )}

            <p className="mt-6 text-center text-xs text-muted">
              Eko-darslar ro‘yxati: <Link href="/lessons" className="font-bold text-accent underline">/lessons</Link>
            </p>
          </>
        )}
      </div>
    </>
  );
}
