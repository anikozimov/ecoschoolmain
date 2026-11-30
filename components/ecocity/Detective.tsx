"use client";

import { useState } from "react";
import { CASES, DISTRICTS, type CaseId } from "@/lib/ecocity/data";
import { caseStatus, stepsFor, type GameState, type Verdict } from "@/lib/ecocity/engine";

const KIND_ICON = { Kuzatuv: "👁️", Guvoh: "🗣️", Namuna: "🧪", Hujjat: "📄", "O‘lchov": "📏" } as const;

export function CaseList({ s, onOpen }: { s: GameState; onOpen: (id: CaseId) => void }) {
  return (
    <div className="space-y-2">
      {CASES.map((c, n) => {
        const st = caseStatus(s, c.id);
        const cs = s.cases[c.id];
        const district = DISTRICTS.find((d) => d.id === c.district)!;
        return (
          <button
            key={c.id}
            type="button"
            disabled={st.state === "locked"}
            onClick={() => onOpen(c.id)}
            className={`flex w-full items-center gap-3 rounded-2xl p-3 text-left ring-1 transition ${
              st.state === "available" ? "bg-white ring-[#1f7a45]/40 hover:ring-[#1f7a45]" : st.state === "solved" ? "bg-leaf-100 ring-line" : "bg-cream ring-line opacity-70"
            }`}
          >
            <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl text-lg font-bold ${st.state === "available" ? "bg-[#12302a] text-white" : "bg-white text-ink/60 ring-1 ring-line"}`}>
              {st.state === "solved" ? "✓" : st.state === "locked" ? "🔒" : n + 1}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">{c.title}</span>
              <span className="block truncate text-xs text-muted">
                {st.state === "locked" ? st.reason : st.state === "solved" ? `${district.name} · ${"★".repeat(cs?.stars ?? 0)}${"☆".repeat(3 - (cs?.stars ?? 0))}` : `${district.name} · ${cs?.found.length ?? 0} ta dalil`}
              </span>
            </span>
            {st.state === "available" && <span className="chip bg-[#e3f1e8] text-[#17603a]">Yangi</span>}
          </button>
        );
      })}
    </div>
  );
}

export function CaseFile({
  s,
  id,
  onBack,
  onAccuse,
}: {
  s: GameState;
  id: CaseId;
  onBack: () => void;
  onAccuse: () => void;
}) {
  const c = CASES.find((x) => x.id === id)!;
  const cs = s.cases[id];
  const found = cs?.found ?? [];
  const steps = stepsFor(s);
  const solved = cs?.solved;
  return (
    <div>
      <button type="button" onClick={onBack} className="mb-2 text-sm font-semibold text-muted hover:text-ink">← Barcha tergovlar</button>
      <div className="rounded-2xl bg-[#12302a] p-4 text-white">
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#b4e6c4]">Tergov ishi · {DISTRICTS.find((d) => d.id === c.district)!.name}</p>
        <h3 className="mt-1 font-display text-xl font-semibold">{c.title}</h3>
        <p className="mt-1.5 text-sm leading-relaxed text-white/80">{c.brief}</p>
        {!solved && (
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            <span className="rounded-lg bg-white/10 px-2.5 py-1">🔎 Qadam: {found.length}/{steps}</span>
            <span className="rounded-lg bg-white/10 px-2.5 py-1">⚡ Bugungi kuch: {s.focus}</span>
            {(cs?.tries ?? 0) > 0 && <span className="rounded-lg bg-white/10 px-2.5 py-1">Urinish: {cs!.tries}</span>}
          </div>
        )}
      </div>
      {!solved && <p className="mt-3 text-xs text-muted">Xaritadagi 🔍 belgilarini bosib dalil to‘plang. Diqqat: ba‘zi izlar chalg‘itadi!</p>}
      <h4 className="mb-2 mt-4 text-sm font-semibold">Daftar ({found.length})</h4>
      {found.length === 0 ? (
        <p className="rounded-xl bg-cream p-3 text-sm text-muted ring-1 ring-line">Hali dalil yo‘q.</p>
      ) : (
        <ul className="space-y-2">
          {found.map((k) => {
            const sp = c.spots[k];
            return (
              <li key={k} className="ec-clue rounded-xl bg-white p-3 ring-1 ring-line">
                <p className="text-xs font-semibold text-muted">
                  {KIND_ICON[sp.kind]} {sp.kind} · {sp.name}
                </p>
                <p className="mt-1 text-sm leading-snug">{sp.clue}</p>
              </li>
            );
          })}
        </ul>
      )}
      {solved ? (
        <div className="mt-4 rounded-2xl bg-leaf-100 p-4 ring-1 ring-[#1f7a45]/20">
          <p className="font-semibold text-accent">Yechildi {"★".repeat(cs!.stars)}</p>
          <p className="mt-1 text-sm leading-relaxed">{c.explain}</p>
        </div>
      ) : (
        <button type="button" onClick={onAccuse} disabled={found.length < 2} className="btn btn-primary mt-4 w-full">
          {found.length < 2 ? "Kamida 2 ta dalil kerak" : "Xulosa chiqarish"}
        </button>
      )}
    </div>
  );
}

export function Deduction({
  id,
  onSubmit,
  onCancel,
  verdict,
}: {
  id: CaseId;
  onSubmit: (cause: string, picks: string[]) => void;
  onCancel: () => void;
  verdict: Verdict | null;
}) {
  const c = CASES.find((x) => x.id === id)!;
  const [cause, setCause] = useState<string | null>(null);
  const [picks, setPicks] = useState<string[]>([]);

  if (verdict?.correct) {
    return (
      <div className="text-center">
        <p className="text-5xl">🏅</p>
        <p className="mt-2 font-display text-2xl font-semibold">Tergov yechildi!</p>
        <p className="mt-1 text-3xl tracking-widest text-[#d99a1e]">
          {"★".repeat(verdict.stars)}
          <span className="text-ink/15">{"★".repeat(3 - verdict.stars)}</span>
        </p>
        <p className="mt-2 text-sm font-semibold text-accent">+{verdict.reward} eko-tanga · +{verdict.stars * 40} eko-ball</p>
        <p className="mt-4 rounded-2xl bg-cream p-4 text-left text-sm leading-relaxed ring-1 ring-line">{c.explain}</p>
        <p className="mt-3 text-sm font-semibold">{c.unlockText}</p>
        <button type="button" onClick={onCancel} className="btn btn-primary mt-5 w-full">Davom etish</button>
      </div>
    );
  }

  const toggle = (sid: string) => setPicks((p) => (p.includes(sid) ? p.filter((x) => x !== sid) : p.length >= 2 ? [p[1], sid] : [...p, sid]));

  return (
    <div>
      {verdict && !verdict.correct && (
        <div className="mb-4 rounded-2xl bg-[#fdf0ec] p-3.5 text-sm ring-1 ring-[#c84026]/20">
          <p className="font-semibold text-coral-500">Timo: «Hmm, nimadir to‘g‘ri kelmayapti.»</p>
          <p className="mt-1 text-ink/80">
            {!verdict.causeOk
              ? "Sabab noto‘g‘ri. Dalillarni qayta o‘qing — qaysi biri haqiqatan isbotlangan?"
              : verdict.solutionsOk === 1
                ? "Sabab to‘g‘ri! Lekin yechimlardan biri muammoni hal qilmaydi."
                : "Sabab to‘g‘ri, lekin tanlangan yechimlar muammoni hal qilmaydi."}
          </p>
        </div>
      )}
      <p className="text-sm font-semibold">1. Asosiy sabab nima?</p>
      <div className="mt-2 grid gap-2">
        {c.causes.map((x) => (
          <button
            key={x.id}
            type="button"
            onClick={() => setCause(x.id)}
            className={`rounded-xl px-3.5 py-2.5 text-left text-sm ring-1 transition ${cause === x.id ? "bg-[#12302a] text-white ring-[#12302a]" : "bg-white ring-line hover:ring-ink/30"}`}
          >
            {x.text}
          </button>
        ))}
      </div>
      <p className="mt-5 text-sm font-semibold">2. Ikkita eng to‘g‘ri yechimni tanlang ({picks.length}/2)</p>
      <div className="mt-2 grid gap-2">
        {c.solutions.map((x) => (
          <button
            key={x.id}
            type="button"
            onClick={() => toggle(x.id)}
            className={`flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-sm ring-1 transition ${picks.includes(x.id) ? "bg-[#e3f1e8] ring-[#1f7a45]" : "bg-white ring-line hover:ring-ink/30"}`}
          >
            <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-md text-xs ${picks.includes(x.id) ? "bg-[#1f7a45] text-white" : "ring-1 ring-ink/25"}`}>{picks.includes(x.id) ? "✓" : ""}</span>
            {x.text}
          </button>
        ))}
      </div>
      <div className="mt-5 flex gap-2">
        <button type="button" onClick={onCancel} className="btn btn-ghost">Yana dalil izlash</button>
        <button type="button" disabled={!cause || picks.length !== 2} onClick={() => cause && onSubmit(cause, picks)} className="btn btn-primary flex-1">
          Ayblash
        </button>
      </div>
    </div>
  );
}
