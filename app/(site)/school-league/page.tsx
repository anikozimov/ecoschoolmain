"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase";
import { formatNumber, useSession } from "@/lib/session";
import { rpcMessage } from "@/lib/platform";
import { Alert, EmptyState, LoginRequired, PageHero, Skeleton, Tabs } from "@/components/ui";
import { LeaderboardSwitch } from "@/components/Podium";
import { Reveal } from "@/components/effects";

type Row = { school_id: number; name: string; students: number; active: number; xp: number; score: number; recycling_kg: number; lessons: number; is_mine: boolean };
type Period = "week" | "month" | "all";

const MEDALS = ["🥇", "🥈", "🥉"];

export default function SchoolLeaguePage() {
  const { user, loading: sessionLoading } = useSession();
  const [supabase] = useState(() => createClient());
  const [period, setPeriod] = useState<Period>("month");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setRows(null);
    const { data, error: err } = await supabase.rpc("school_league", { p_period: period });
    if (err) {
      setError(rpcMessage(err, "Natijalarni yuklab bo‘lmadi."));
      setRows([]);
      return;
    }
    setError("");
    setRows(((data as Row[]) ?? []).map((r) => ({ ...r, xp: Number(r.xp), score: Number(r.score), recycling_kg: Number(r.recycling_kg), students: Number(r.students), active: Number(r.active), lessons: Number(r.lessons) })));
  }, [supabase, period]);

  useEffect(() => {
    if (!sessionLoading && user) load();
  }, [sessionLoading, user, load]);

  const max = Math.max(1, ...(rows ?? []).map((r) => r.score));
  const leader = rows?.[0] && rows[0].score > 0 ? rows[0] : null;

  return (
    <>
      <PageHero
        eyebrow="Reyting · Maktablar"
        tone="sand"
        title={
          <>
            Maktablararo <span className="text-gradient-anim italic">eko-liga</span>
          </>
        }
        text="Andijon maktablari bellashadi! Ball — o‘quvchi boshiga o‘rtacha XP, shuning uchun kichik maktablar ham g‘olib bo‘la oladi."
        emoji="🏫"
      >
        <LeaderboardSwitch active="schools" />
      </PageHero>
      <div className="container-page pb-24">
        {!sessionLoading && !user ? (
          <LoginRequired text="Maktablar ligasini ko‘rish uchun akkauntingizga kiring." />
        ) : (
          <>
            <Tabs<Period>
              value={period}
              onChange={setPeriod}
              items={[
                { value: "week", label: "Shu hafta" },
                { value: "month", label: "Shu oy" },
                { value: "all", label: "Barcha vaqt" },
              ]}
            />
            <p className="mt-2 text-xs text-muted">Ball = maktab o‘quvchilari to‘plagan XP ÷ o‘quvchilar soni (kamida 10 deb olinadi).</p>
            {error && <div className="mt-5"><Alert tone="error">{error}</Alert></div>}

            {leader && (
              <Reveal>
                <div className="relative mt-6 overflow-hidden rounded-[1.75rem] bg-glow p-6 text-forest-950 sm:p-8">
                  <span className="absolute -right-4 -top-6 text-[9rem] opacity-15">🏆</span>
                  <p className="text-xs font-extrabold uppercase tracking-wider text-forest-950/60">Yetakchi maktab</p>
                  <p className="mt-1 font-display text-3xl font-semibold sm:text-4xl">{leader.name}</p>
                  <p className="mt-2 text-sm font-bold">
                    {formatNumber(leader.score, 1)} ball · {formatNumber(leader.xp)} XP · {leader.active} faol o‘quvchi
                  </p>
                </div>
              </Reveal>
            )}

            <div className="card mt-6 p-4 sm:p-6">
              {rows === null ? (
                <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20" />)}</div>
              ) : rows.length === 0 ? (
                <EmptyState icon="🏫" title="Maktablar yo‘q" />
              ) : (
                <ol className="space-y-2.5">
                  {rows.map((r, i) => (
                    <li key={r.school_id} className={`rounded-2xl p-3.5 ring-1 ${r.is_mine ? "bg-leaf-100/60 ring-forest-500" : "bg-ink/[0.02] ring-line"}`}>
                      <div className="flex items-center gap-3">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-ink/[0.06] text-sm font-black">{r.score > 0 ? MEDALS[i] ?? i + 1 : i + 1}</span>
                        <span className="min-w-0 flex-1 font-extrabold">
                          <span className="line-clamp-1">{r.name}</span>
                          {r.is_mine && <span className="chip mt-1 bg-glow text-forest-950">Sizning maktab</span>}
                        </span>
                        <span className="whitespace-nowrap font-display text-lg font-semibold">{formatNumber(r.score, 1)}</span>
                      </div>
                      <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-ink/[0.06]">
                        <div className="h-full rounded-full bg-accent transition-all duration-700" style={{ width: `${(r.score / max) * 100}%` }} />
                      </div>
                      <p className="mt-1.5 text-[11px] text-muted">
                        👥 {r.students} o‘quvchi ({r.active} faol) · ⭐ {formatNumber(r.xp)} XP · ♻️ {formatNumber(r.recycling_kg, 1)} kg · 📖 {r.lessons} dars
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </>
        )}
      </div>
    </>
  );
}
