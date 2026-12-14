"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase";
import { AdminTitle } from "@/components/admin/AdminShell";
import { Alert, CardsSkeleton, ConfirmDialog, EmptyState, Modal, Spinner } from "@/components/ui";
import { SETUP_HINT } from "@/lib/platform";

type Lesson = { id: number; title: string; emoji: string; category: string; summary: string; body: string; minutes: number; xp: number; sort_order: number; published: boolean };
type Q = { id?: number; question: string; options: string[]; correct: number; explain: string; sort_order: number };

const EMPTY: Lesson = { id: 0, title: "", emoji: "🌱", category: "Umumiy", summary: "", body: "", minutes: 3, xp: 20, sort_order: 0, published: true };
const NEW_Q = (): Q => ({ question: "", options: ["", ""], correct: 0, explain: "", sort_order: 0 });

export default function AdminLessonsPage() {
  const [supabase] = useState(() => createClient());
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [counts, setCounts] = useState<Record<number, number>>({});
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [editing, setEditing] = useState<Lesson | null>(null);
  const [questions, setQuestions] = useState<Q[]>([]);
  const [removedQ, setRemovedQ] = useState<number[]>([]);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<Lesson | null>(null);

  const load = useCallback(async () => {
    const [l, q] = await Promise.all([
      supabase.from("eco_lessons").select("id, title, emoji, category, summary, body, minutes, xp, sort_order, published").order("sort_order").order("id"),
      supabase.from("eco_quiz_questions").select("id, lesson_id"),
    ]);
    if (l.error) {
      setMissing(l.error.code === "42P01" || l.error.code === "PGRST205");
      if (!(l.error.code === "42P01" || l.error.code === "PGRST205")) setMessage({ text: "Darslarni yuklab bo‘lmadi.", error: true });
    } else {
      setLessons((l.data as Lesson[]) ?? []);
      const c: Record<number, number> = {};
      ((q.data as { lesson_id: number }[]) ?? []).forEach((x) => (c[x.lesson_id] = (c[x.lesson_id] ?? 0) + 1));
      setCounts(c);
    }
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    load();
  }, [load]);

  const openEdit = async (l: Lesson | null) => {
    setFormError("");
    setRemovedQ([]);
    if (!l) {
      setEditing({ ...EMPTY, sort_order: (lessons.at(-1)?.sort_order ?? 0) + 1 });
      setQuestions([NEW_Q()]);
      return;
    }
    setEditing({ ...l });
    const { data } = await supabase.from("eco_quiz_questions").select("id, question, options, correct, explain, sort_order").eq("lesson_id", l.id).order("sort_order");
    setQuestions(((data as Q[]) ?? []).map((q) => ({ ...q, explain: q.explain ?? "" })));
  };

  const setQ = (i: number, patch: Partial<Q>) => setQuestions((qs) => qs.map((q, j) => (j === i ? { ...q, ...patch } : q)));

  const validate = (): string => {
    if (!editing) return "";
    if (editing.title.trim().length < 3) return "Sarlavha kamida 3 belgi bo‘lsin.";
    if (editing.body.trim().length < 20) return "Dars matni juda qisqa.";
    for (const [i, q] of questions.entries()) {
      if (q.question.trim().length < 3) return `${i + 1}-savol matnini yozing.`;
      const opts = q.options.map((o) => o.trim());
      if (opts.length < 2 || opts.some((o) => !o)) return `${i + 1}-savol: barcha variantlarni to‘ldiring (kamida 2 ta).`;
      if (q.correct >= opts.length) return `${i + 1}-savol: to‘g‘ri javobni belgilang.`;
    }
    return "";
  };

  const save = async () => {
    if (!editing) return;
    const err = validate();
    if (err) {
      setFormError(err);
      return;
    }
    setSaving(true);
    setFormError("");
    const row = {
      title: editing.title.trim(), emoji: editing.emoji.trim() || "🌱", category: editing.category.trim() || "Umumiy",
      summary: editing.summary.trim(), body: editing.body.trim(), minutes: Math.min(30, Math.max(1, Number(editing.minutes) || 3)),
      xp: Math.min(100, Math.max(5, Number(editing.xp) || 20)), sort_order: Number(editing.sort_order) || 0, published: editing.published,
    };
    let id = editing.id;
    if (id) {
      const { error } = await supabase.from("eco_lessons").update(row).eq("id", id);
      if (error) return fail(error.message);
    } else {
      const { data, error } = await supabase.from("eco_lessons").insert(row).select("id").single();
      if (error || !data) return fail(error?.message);
      id = (data as { id: number }).id;
    }
    if (removedQ.length) await supabase.from("eco_quiz_questions").delete().in("id", removedQ);
    for (const [i, q] of questions.entries()) {
      const qrow = { lesson_id: id, question: q.question.trim(), options: q.options.map((o) => o.trim()), correct: q.correct, explain: q.explain.trim() || null, sort_order: i + 1 };
      const { error } = q.id ? await supabase.from("eco_quiz_questions").update(qrow).eq("id", q.id) : await supabase.from("eco_quiz_questions").insert(qrow);
      if (error) return fail(error.message);
    }
    setSaving(false);
    setEditing(null);
    setMessage({ text: "✓ Dars saqlandi.", error: false });
    load();
  };

  const fail = (m?: string) => {
    console.error(m);
    setSaving(false);
    setFormError("Saqlab bo‘lmadi. Matnlar uzunligini tekshiring (variant — 150, savol — 300 belgigacha).");
  };

  const remove = async () => {
    if (!toDelete) return;
    const { error } = await supabase.from("eco_lessons").delete().eq("id", toDelete.id);
    setToDelete(null);
    setMessage(error ? { text: "O‘chirib bo‘lmadi.", error: true } : { text: "Dars o‘chirildi.", error: false });
    load();
  };

  return (
    <>
      <AdminTitle
        icon="📖"
        title="Eko-darslar"
        text="Qisqa darslar va testlar. O‘quvchi 80% to‘g‘ri javob bersa — XP oladi (bir marta). To‘g‘ri javoblar o‘quvchilarga ko‘rinmaydi."
        action={<button onClick={() => openEdit(null)} className="btn btn-lime">+ Yangi dars</button>}
      />
      {missing && <Alert tone="warning">{SETUP_HINT}</Alert>}
      {message && <div className="mb-5"><Alert tone={message.error ? "error" : "success"} onClose={() => setMessage(null)}>{message.text}</Alert></div>}
      {loading ? (
        <CardsSkeleton count={3} />
      ) : lessons.length === 0 && !missing ? (
        <EmptyState icon="📖" title="Darslar yo‘q" text="Birinchi darsni qo‘shing." />
      ) : (
        <div className="card overflow-hidden">
          <ul className="divide-y divide-line">
            {lessons.map((l) => (
              <li key={l.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-leaf-100 text-2xl">{l.emoji}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-extrabold">
                    {l.title}
                    {!l.published && <span className="chip ml-2 bg-sand-100 align-middle text-sand-400">Yashirin</span>}
                  </p>
                  <p className="truncate text-xs text-muted">{l.category} · {l.minutes} daq · {l.xp} XP · {counts[l.id] ?? 0} savol</p>
                </div>
                <button onClick={() => openEdit(l)} className="btn btn-ghost btn-sm">Tahrirlash</button>
                <button onClick={() => setToDelete(l)} className="btn btn-sm bg-coral-100 text-coral-500" aria-label="O‘chirish">🗑</button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="mt-4 text-xs text-muted">O‘quvchilar ko‘rinishi: <Link href="/lessons" className="font-bold text-accent underline">/lessons</Link></p>

      <Modal open={!!editing} onClose={() => !saving && setEditing(null)} title={editing?.id ? "Darsni tahrirlash" : "Yangi dars"}>
        {editing && (
          <div className="space-y-3">
            <div className="grid grid-cols-[80px_1fr] gap-2">
              <input value={editing.emoji} onChange={(e) => setEditing({ ...editing, emoji: e.target.value.slice(0, 8) })} className="input text-center text-2xl" aria-label="Emoji" />
              <input value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value.slice(0, 120) })} placeholder="Sarlavha" className="input" />
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <input value={editing.category} onChange={(e) => setEditing({ ...editing, category: e.target.value.slice(0, 40) })} placeholder="Bo‘lim" className="input col-span-2" />
              <label className="text-xs font-bold text-muted">Daqiqa<input type="number" min={1} max={30} value={editing.minutes} onChange={(e) => setEditing({ ...editing, minutes: Number(e.target.value) })} className="input mt-1" /></label>
              <label className="text-xs font-bold text-muted">XP<input type="number" min={5} max={100} value={editing.xp} onChange={(e) => setEditing({ ...editing, xp: Number(e.target.value) })} className="input mt-1" /></label>
            </div>
            <input value={editing.summary} onChange={(e) => setEditing({ ...editing, summary: e.target.value.slice(0, 300) })} placeholder="Qisqa tavsif (kartada ko‘rinadi)" className="input" />
            <textarea value={editing.body} onChange={(e) => setEditing({ ...editing, body: e.target.value.slice(0, 8000) })} rows={9} placeholder={"Dars matni. Bo‘sh qator — yangi xatboshi.\n• bilan boshlangan qatorlar — ro‘yxat."} className="input font-[inherit]" />
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" checked={editing.published} onChange={(e) => setEditing({ ...editing, published: e.target.checked })} className="h-4 w-4" /> O‘quvchilarga ko‘rinsin</label>
              <label className="flex items-center gap-2 text-sm font-bold">Tartib <input type="number" value={editing.sort_order} onChange={(e) => setEditing({ ...editing, sort_order: Number(e.target.value) })} className="input w-20 py-1.5" /></label>
            </div>

            <h3 className="pt-3 text-lg font-semibold">🧠 Test savollari</h3>
            {questions.map((q, i) => (
              <div key={q.id ?? `n${i}`} className="rounded-2xl bg-cream p-3.5 ring-1 ring-line">
                <div className="flex items-start gap-2">
                  <span className="mt-2.5 text-sm font-black">{i + 1}.</span>
                  <input value={q.question} onChange={(e) => setQ(i, { question: e.target.value.slice(0, 300) })} placeholder="Savol" className="input flex-1" />
                  <button
                    type="button"
                    onClick={() => {
                      if (q.id) setRemovedQ((r) => [...r, q.id!]);
                      setQuestions((qs) => qs.filter((_, j) => j !== i));
                    }}
                    className="mt-1.5 rounded-lg p-1.5 text-coral-500 hover:bg-coral-100"
                    aria-label="Savolni o‘chirish"
                  >
                    ✕
                  </button>
                </div>
                <div className="mt-2 space-y-1.5 pl-5">
                  {q.options.map((o, oi) => (
                    <div key={oi} className="flex items-center gap-2">
                      <input type="radio" name={`c${i}`} checked={q.correct === oi} onChange={() => setQ(i, { correct: oi })} className="h-4 w-4 accent-[#1f7a45]" aria-label="To‘g‘ri javob" />
                      <input value={o} onChange={(e) => setQ(i, { options: q.options.map((x, k) => (k === oi ? e.target.value.slice(0, 150) : x)) })} placeholder={`${oi + 1}-variant`} className={`input flex-1 py-2 ${q.correct === oi ? "ring-2 ring-forest-500/50" : ""}`} />
                      {q.options.length > 2 && (
                        <button type="button" onClick={() => setQ(i, { options: q.options.filter((_, k) => k !== oi), correct: q.correct === oi ? 0 : q.correct > oi ? q.correct - 1 : q.correct })} className="text-xs text-muted hover:text-coral-500" aria-label="Variantni o‘chirish">✕</button>
                      )}
                    </div>
                  ))}
                  {q.options.length < 5 && (
                    <button type="button" onClick={() => setQ(i, { options: [...q.options, ""] })} className="text-xs font-bold text-accent">+ variant</button>
                  )}
                  <input value={q.explain} onChange={(e) => setQ(i, { explain: e.target.value.slice(0, 400) })} placeholder="Izoh (o‘quvchi testdan o‘tgach ko‘radi)" className="input py-2 text-sm" />
                </div>
              </div>
            ))}
            {questions.length < 15 && (
              <button type="button" onClick={() => setQuestions((qs) => [...qs, NEW_Q()])} className="btn btn-ghost btn-sm">+ Savol qo‘shish</button>
            )}
            <p className="text-xs text-muted">Radio tugma — to‘g‘ri javob. 4–6 ta savol yetarli.</p>
            {formError && <p className="text-sm font-bold text-coral-500">{formError}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setEditing(null)} disabled={saving} className="btn btn-ghost">Bekor</button>
              <button onClick={save} disabled={saving} className="btn btn-primary">{saving && <Spinner />} Saqlash</button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!toDelete}
        tone="danger"
        title={`“${toDelete?.title ?? ""}” darsini o‘chirasizmi?`}
        text="Savollar va o‘quvchilar natijalari ham o‘chadi (berilgan XP saqlanib qoladi)."
        confirmLabel="O‘chirish"
        onConfirm={remove}
        onCancel={() => setToDelete(null)}
      />
    </>
  );
}
