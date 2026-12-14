"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { DEMO, navigate } from "@/lib/nav";
import { queryParam, rpcMessage } from "@/lib/platform";
import { Alert, EmptyState, LoginRequired, PageHero, Skeleton } from "@/components/ui";
import { Reveal, confetti } from "@/components/effects";

type LessonRow = {
  id: number; title: string; emoji: string; category: string; summary: string; minutes: number; xp: number;
  questions: number; attempts: number; best_score: number; passed: boolean;
};
type Question = { id: number; question: string; options: string[] };
type Lesson = {
  id: number; title: string; emoji: string; category: string; summary: string; body: string; minutes: number; xp: number;
  passed: boolean; attempts: number; questions: Question[];
};
type Result = { score: number; total: number; passed: boolean; xp: number; first_pass: boolean; results: { id: number; ok: boolean; right?: number; explain?: string | null }[] };

/** ?id= ni o'qiydi va brauzer "orqaga" tugmasi bilan sinxron saqlaydi */
function useLessonId(): [number | null, (id: number | null) => void] {
  const read = () => {
    const v = Number(queryParam("id"));
    return Number.isSafeInteger(v) && v > 0 ? v : null;
  };
  const [id, setId] = useState<number | null>(null);
  useEffect(() => {
    setId(read());
    const sync = () => setId(read());
    window.addEventListener("popstate", sync);
    window.addEventListener("hashchange", sync);
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener("hashchange", sync);
    };
  }, []);
  const open = useCallback((next: number | null) => {
    const path = next ? `/lessons?id=${next}` : "/lessons";
    if (DEMO) navigate(path);
    else {
      window.history.pushState(null, "", path);
      setId(next);
      window.scrollTo({ top: 0 });
    }
  }, []);
  return [id, open];
}

/** Dars matni: bo'sh qator — yangi xatboshi, "• " bilan boshlangan qatorlar — ro'yxat */
function LessonBody({ text }: { text: string }) {
  const blocks = text.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  return (
    <div className="space-y-4 text-[15.5px] leading-7 text-ink/85">
      {blocks.map((b, i) => {
        const lines = b.split("\n");
        const bullets = lines.filter((l) => /^[•\-–]\s/.test(l.trim()));
        const head = lines.filter((l) => !/^[•\-–]\s/.test(l.trim()));
        return (
          <div key={i}>
            {head.length > 0 && <p>{head.join(" ")}</p>}
            {bullets.length > 0 && (
              <ul className="mt-2 space-y-1.5">
                {bullets.map((l, j) => (
                  <li key={j} className="flex gap-2.5">
                    <span className="mt-[11px] h-1.5 w-1.5 shrink-0 rounded-full bg-forest-500" />
                    <span>{l.trim().replace(/^[•\-–]\s/, "")}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}

function LessonView({ id, onBack, onDone }: { id: number; onBack: () => void; onDone: () => void }) {
  const [supabase] = useState(() => createClient());
  const [lesson, setLesson] = useState<Lesson | null | undefined>(undefined);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [wait, setWait] = useState(0);

  useEffect(() => {
    supabase.rpc("lesson_get", { p_id: id }).then(({ data, error: err }: { data: unknown; error: { message?: string; code?: string } | null }) => {
      if (err) setError(rpcMessage(err, "Darsni yuklab bo‘lmadi."));
      const l = (data as Lesson) ?? null;
      setLesson(l);
      setAnswers(l ? l.questions.map(() => null) : []);
    });
  }, [supabase, id]);

  useEffect(() => {
    if (wait <= 0) return;
    const t = window.setTimeout(() => setWait((w) => w - 1), 1000);
    return () => window.clearTimeout(t);
  }, [wait]);

  const submit = async (e: React.MouseEvent) => {
    if (!lesson || answers.some((a) => a === null)) return;
    setBusy(true);
    setError("");
    const { data, error: err } = await supabase.rpc("lesson_submit", { p_id: lesson.id, p_answers: answers });
    setBusy(false);
    if (err) {
      setError(rpcMessage(err, "Javoblarni yuborib bo‘lmadi."));
      return;
    }
    const r = data as Result;
    setResult(r);
    if (r.passed) {
      confetti({ x: e.clientX, y: e.clientY, count: 90 });
      if (r.xp > 0) window.dispatchEvent(new Event("eco-notif-refresh"));
      onDone();
    } else setWait(20);
    window.setTimeout(() => document.getElementById("quiz-result")?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
  };

  const retry = () => {
    setResult(null);
    if (lesson) setAnswers(lesson.questions.map(() => null));
    document.getElementById("quiz")?.scrollIntoView({ behavior: "smooth" });
  };

  if (lesson === undefined) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-72" />
      </div>
    );
  }
  if (!lesson) {
    return (
      <EmptyState
        icon="📖"
        title="Dars topilmadi"
        text={error || "Bu dars o‘chirilgan yoki hali chop etilmagan."}
        action={<button onClick={onBack} className="btn btn-primary">← Barcha darslar</button>}
      />
    );
  }

  const byId = new Map(result?.results.map((r) => [r.id, r]) ?? []);
  const answered = answers.filter((a) => a !== null).length;

  return (
    <div className="mx-auto max-w-3xl">
      <button onClick={onBack} className="text-sm font-bold text-accent hover:underline">← Barcha darslar</button>
      <article className="card mt-4 p-6 sm:p-9">
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          <span className="chip bg-leaf-100 text-accent">{lesson.category}</span>
          <span className="chip bg-cream text-muted">⏱ {lesson.minutes} daqiqa</span>
          <span className="chip bg-sand-100 text-sand-400">⭐ {lesson.xp} XP</span>
          {lesson.passed && <span className="chip bg-glow text-forest-950">✓ O‘tilgan</span>}
        </div>
        <h1 className="mt-4 text-3xl font-semibold leading-tight sm:text-4xl">
          <span className="mr-2">{lesson.emoji}</span>
          {lesson.title}
        </h1>
        {lesson.summary && <p className="mt-3 text-base font-semibold leading-7 text-muted">{lesson.summary}</p>}
        <div className="mt-6">
          <LessonBody text={lesson.body} />
        </div>
      </article>

      {lesson.questions.length > 0 && (
        <section id="quiz" className="card mt-6 scroll-mt-24 p-6 sm:p-9">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h2 className="text-2xl font-semibold">🧠 Bilimingizni sinang</h2>
            <span className="text-xs font-bold text-muted">{lesson.questions.length} savol · 80% to‘g‘ri bo‘lsa — o‘tasiz</span>
          </div>
          {!lesson.passed && lesson.attempts === 0 && (
            <p className="mt-2 text-xs text-muted">💡 Birinchi urinishda to‘liq XP, ikkinchisida 75%, keyin 50% beriladi.</p>
          )}
          <ol className="mt-6 space-y-6">
            {lesson.questions.map((q, qi) => {
              const r = byId.get(q.id);
              return (
                <li key={q.id}>
                  <p className="font-extrabold leading-6">
                    {qi + 1}. {q.question}
                    {r && <span className={`ml-2 ${r.ok ? "text-accent" : "text-coral-500"}`}>{r.ok ? "✓" : "✗"}</span>}
                  </p>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label={`${qi + 1}-savol`}>
                    {q.options.map((opt, oi) => {
                      const picked = answers[qi] === oi;
                      const isRight = r?.right === oi;
                      const wrongPick = r && picked && !r.ok;
                      return (
                        <button
                          key={oi}
                          type="button"
                          role="radio"
                          aria-checked={picked}
                          disabled={!!result}
                          onClick={() => setAnswers((a) => a.map((x, i) => (i === qi ? oi : x)))}
                          className={`rounded-2xl px-4 py-3 text-left text-sm font-semibold ring-1 transition ${
                            isRight
                              ? "bg-leaf-100 text-accent ring-forest-500"
                              : wrongPick
                                ? "bg-coral-100 text-coral-500 ring-coral-500/50"
                                : picked
                                  ? "bg-accent text-white ring-accent"
                                  : "bg-cream ring-line hover:ring-forest-500/50"
                          } disabled:cursor-default`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  {r?.explain && <p className="mt-2 rounded-xl bg-sky-100/60 px-3 py-2 text-xs leading-5 text-sky-500">💡 {r.explain}</p>}
                </li>
              );
            })}
          </ol>

          {error && <div className="mt-5"><Alert tone="error">{error}</Alert></div>}

          {!result ? (
            <button onClick={submit} disabled={busy || answered < lesson.questions.length} className="btn btn-primary mt-7 w-full sm:w-auto disabled:opacity-50">
              {busy ? "Tekshirilmoqda…" : answered < lesson.questions.length ? `Javob bering (${answered}/${lesson.questions.length})` : "Javoblarni tekshirish"}
            </button>
          ) : (
            <div id="quiz-result" className={`mt-7 rounded-3xl p-6 text-center ${result.passed ? "bg-glow text-forest-950" : "bg-sand-100"}`}>
              <p className="text-5xl">{result.passed ? "🎉" : "💪"}</p>
              <p className="mt-2 font-display text-3xl font-semibold">{result.score} / {result.total}</p>
              <p className="mt-1 font-bold">
                {result.passed
                  ? result.xp > 0
                    ? `Barakalla! +${result.xp} XP qo‘shildi`
                    : "Barakalla! (XP avval berilgan)"
                  : "Biroz yetmadi — xato javoblarni qayta o‘ylab ko‘ring."}
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {result.passed ? (
                  <button onClick={onBack} className="btn btn-primary">Keyingi dars →</button>
                ) : (
                  <button onClick={retry} disabled={wait > 0} className="btn btn-primary disabled:opacity-60">
                    {wait > 0 ? `Qayta urinish (${wait})` : "Qayta urinish"}
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

export default function LessonsPage() {
  const { user, isAdmin, loading: sessionLoading } = useSession();
  const [supabase] = useState(() => createClient());
  const [rows, setRows] = useState<LessonRow[] | null>(null);
  const [error, setError] = useState("");
  const [cat, setCat] = useState("Hammasi");
  const [id, open] = useLessonId();

  const load = useCallback(async () => {
    const { data, error: err } = await supabase.rpc("lessons_list");
    if (err) {
      setError(rpcMessage(err, "Darslarni yuklab bo‘lmadi."));
      setRows([]);
      return;
    }
    setError("");
    setRows(((data as LessonRow[]) ?? []).map((r) => ({ ...r, questions: Number(r.questions), attempts: Number(r.attempts), best_score: Number(r.best_score) })));
  }, [supabase]);

  useEffect(() => {
    if (!sessionLoading && user) load();
  }, [sessionLoading, user, load]);

  const cats = useMemo(() => ["Hammasi", ...Array.from(new Set((rows ?? []).map((r) => r.category)))], [rows]);
  const visible = (rows ?? []).filter((r) => cat === "Hammasi" || r.category === cat);
  const done = (rows ?? []).filter((r) => r.passed).length;
  const total = rows?.length ?? 0;
  const xpLeft = (rows ?? []).filter((r) => !r.passed).reduce((a, r) => a + r.xp, 0);

  if (id && user) {
    return (
      <div className="container-page pb-24 pt-8">
        <LessonView key={id} id={id} onBack={() => open(null)} onDone={load} />
      </div>
    );
  }

  return (
    <>
      <PageHero
        eyebrow="Bilim · Eko-darslar"
        title={
          <>
            3 daqiqalik <span className="text-gradient-anim italic">eko-darslar</span>
          </>
        }
        text="Qisqa o‘qing, testni yeching va XP oling. Har bir dars tabiatni asrashning bitta oddiy sirini o‘rgatadi."
        emoji="📖"
      />
      <div className="container-page pb-24">
        {!sessionLoading && !user ? (
          <LoginRequired text="Darslarni o‘qish va XP olish uchun akkauntingizga kiring." />
        ) : (
          <>
            {total > 0 && (
              <Reveal>
                <div className="card flex flex-wrap items-center gap-4 p-5">
                  <div className="flex-1">
                    <p className="text-sm font-bold text-muted">Mening yo‘lim</p>
                    <p className="font-display text-2xl font-semibold text-accent">{done} / {total} dars</p>
                    <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-cream">
                      <div className="h-full rounded-full bg-gradient-to-r from-forest-500 to-leaf-400 transition-all duration-700" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
                    </div>
                  </div>
                  {xpLeft > 0 && <span className="chip bg-sand-100 text-sand-400">⭐ Yana {xpLeft} XP olish mumkin</span>}
                  {isAdmin && <Link href="/admin/lessons" className="btn btn-ghost btn-sm">✍️ Darslarni boshqarish</Link>}
                </div>
              </Reveal>
            )}

            {cats.length > 2 && (
              <div className="mt-5 flex flex-wrap gap-2">
                {cats.map((c) => (
                  <button key={c} onClick={() => setCat(c)} className={`rounded-full px-4 py-2 text-sm font-bold ring-1 transition ${cat === c ? "bg-glow text-forest-950 ring-transparent" : "bg-surface text-muted ring-line hover:text-ink"}`}>
                    {c}
                  </button>
                ))}
              </div>
            )}

            {error && <div className="mt-5"><Alert tone="error">{error}</Alert></div>}

            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {rows === null
                ? [0, 1, 2].map((i) => <Skeleton key={i} className="h-52" />)
                : visible.map((l, i) => (
                    <Reveal key={l.id} delay={i * 60} className="h-full">
                      <button
                        type="button"
                        onClick={() => open(l.id)}
                        className={`card card-hover group relative flex h-full w-full flex-col p-6 text-left ${l.passed ? "ring-2 ring-forest-500/40" : ""}`}
                      >
                        {l.passed && <span className="chip absolute right-4 top-4 bg-glow text-forest-950">✓ O‘tildi</span>}
                        <span className="grid h-14 w-14 place-items-center rounded-2xl bg-leaf-100 text-3xl transition group-hover:scale-110">{l.emoji}</span>
                        <p className="mt-4 text-[11px] font-extrabold uppercase tracking-wider text-muted">{l.category}</p>
                        <h3 className="mt-1 text-xl font-semibold leading-snug">{l.title}</h3>
                        <p className="mt-2 line-clamp-2 flex-1 text-sm leading-6 text-muted">{l.summary}</p>
                        <div className="mt-4 flex flex-wrap gap-2 text-[11px] font-bold">
                          <span className="chip bg-cream text-muted">⏱ {l.minutes} daq</span>
                          <span className="chip bg-cream text-muted">🧠 {l.questions} savol</span>
                          <span className={`chip ${l.passed ? "bg-leaf-100 text-accent" : "bg-sand-100 text-sand-400"}`}>⭐ {l.xp} XP</span>
                          {!l.passed && l.attempts > 0 && <span className="chip bg-cream text-muted">eng yaxshi: {l.best_score}/{l.questions}</span>}
                        </div>
                      </button>
                    </Reveal>
                  ))}
            </div>
            {rows !== null && rows.length === 0 && !error && (
              <EmptyState icon="📖" title="Hozircha dars yo‘q" text="Tez orada yangi darslar qo‘shiladi." />
            )}
          </>
        )}
      </div>
    </>
  );
}
