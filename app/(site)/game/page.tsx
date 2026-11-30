"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import timoImg from "@/public/timo-sm.webp";
import { createClient } from "@/lib/supabase";
import { formatNumber, initials, useSession } from "@/lib/session";
import { BUILD_ORDER, BUILDINGS, CASES, CLEAN_COST, DISTRICTS, GOAL, MODERNIZE_COST, SOURCES, TERRAIN_NAME, type BuildingKey, type CaseId, type DistrictId, type Terrain } from "@/lib/ecocity/data";
import {
  accuse,
  build,
  buildingUnlocked,
  canBuild,
  canUpgrade,
  caseStatus,
  cleanTile,
  colOf,
  demolish,
  districtStats,
  endDay,
  energy,
  idx,
  investigate,
  lvOf,
  maxFocus,
  modernize,
  newGame,
  placementScore,
  questText,
  solved,
  timoTip,
  totalStars,
  upgrade,
  upgradeCost,
  rowOf,
  type DayReport,
  type GameState,
  type Verdict,
} from "@/lib/ecocity/engine";
import { clearLocal, deleteServer, loadLocal, loadServer, newest, saveLocal, saveServer } from "@/lib/ecocity/save";
import { CityMap, type MapMode } from "@/components/ecocity/CityMap";
import { BuildingArt } from "@/components/ecocity/Art";
import { CaseFile, CaseList, Deduction } from "@/components/ecocity/Detective";
import { confetti } from "@/components/effects";
import { ConfirmDialog, Modal, Skeleton } from "@/components/ui";

type Tab = "build" | "case" | "quests" | "news";
type TopRow = { student_id: string; full_name: string | null; class_name: string | null; best: number };
const TUTORIAL_KEY = "eco-city-tutorial";

function Stat({ label, value, tone, hint }: { label: string; value: string; tone?: "good" | "bad"; hint?: string }) {
  return (
    <div className="min-w-0 rounded-xl bg-white px-3 py-2 ring-1 ring-line" title={hint}>
      <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-muted">{label}</p>
      <p className={`font-display text-lg font-semibold leading-tight ${tone === "good" ? "text-accent" : tone === "bad" ? "text-coral-500" : ""}`}>{value}</p>
    </div>
  );
}

function Meter({ label, value, goal, icon }: { label: string; value: number; goal: number; icon: string }) {
  const ok = value >= goal;
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-1 text-xs">
        <span className="truncate font-semibold">
          {icon} {label}
        </span>
        <span className={`font-semibold ${ok ? "text-accent" : "text-ink/70"}`}>{value}%</span>
      </div>
      <div className="relative mt-1 h-2 overflow-hidden rounded-full bg-ink/[0.07]">
        <div className={`h-full rounded-full transition-all duration-700 ${ok ? "bg-accent" : value < 40 ? "bg-[#c84026]" : "bg-[#d99a1e]"}`} style={{ width: `${value}%` }} />
        <span className="absolute top-0 h-full w-0.5 bg-ink/40" style={{ left: `${goal}%` }} />
      </div>
    </div>
  );
}

export default function EcoCityPage() {
  const { user, refresh } = useSession();
  const [supabase] = useState(() => createClient());
  const [s, setS] = useState<GameState | null>(null);
  const [serverReady, setServerReady] = useState(true);
  const [district, setDistrict] = useState<DistrictId>("d1");
  const [tab, setTab] = useState<Tab>("build");
  const [pick, setPick] = useState<BuildingKey | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [openCase, setOpenCase] = useState<CaseId | null>(null);
  const [deduce, setDeduce] = useState(false);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [report, setReport] = useState<DayReport | null>(null);
  const [reward, setReward] = useState<number | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: "good" | "bad" | "info" } | null>(null);
  const [clue, setClue] = useState<{ name: string; kind: string; text: string } | null>(null);
  const [tutorial, setTutorial] = useState(0);
  const [resetOpen, setResetOpen] = useState(false);
  const [top, setTop] = useState<TopRow[]>([]);
  const uid = user?.id ?? null;
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const say = useCallback((text: string, tone: "good" | "bad" | "info" = "info") => {
    setToast({ text, tone });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }, []);

  // Yuklash: brauzer + server, yangisi tanlanadi
  useEffect(() => {
    let alive = true;
    (async () => {
      const local = loadLocal(uid);
      let remote: GameState | null = null;
      if (uid) {
        const r = await loadServer(supabase);
        remote = r.state;
        if (alive) setServerReady(r.ready);
      }
      if (!alive) return;
      const g = newest(local, remote) ?? newGame();
      setS(g);
      try {
        if (!localStorage.getItem(TUTORIAL_KEY)) setTutorial(1);
      } catch {
        /* e‘tiborsiz */
      }
    })();
    return () => {
      alive = false;
    };
  }, [uid, supabase]);

  useEffect(
    () => () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    []
  );

  const commit = useCallback(
    (next: GameState) => {
      setS(next);
      saveLocal(uid, next);
      if (uid && serverReady) {
        if (saveTimer.current) clearTimeout(saveTimer.current);
        saveTimer.current = setTimeout(() => saveServer(supabase, uid, next), 2500);
      }
    },
    [uid, serverReady, supabase]
  );

  const loadTop = useCallback(async () => {
    if (!uid) return;
    const { data } = await supabase.rpc("get_game_top");
    setTop(((data as TopRow[]) || []).slice(0, 8));
  }, [uid, supabase]);

  useEffect(() => {
    if (tab === "news") loadTop();
  }, [tab, loadTop]);

  const d = s?.districts[district];
  const isFixed = useCallback((t: Terrain) => !!s && !!SOURCES[t]?.until && solved(s, SOURCES[t]!.until!), [s]);
  const stats = useMemo(() => (s ? districtStats(s, district) : null), [s, district]);
  const en = useMemo(() => (s ? energy(s) : null), [s]);

  // Xarita rejimi
  const mode: MapMode = useMemo(() => {
    if (!s || !d) return { kind: "idle" };
    if (tab === "case" && openCase) {
      const c = CASES.find((x) => x.id === openCase)!;
      if (c.district === district && !s.cases[openCase]?.solved) {
        const found = s.cases[openCase]?.found ?? [];
        return { kind: "case", spots: c.spots.map((sp, k) => ({ i: idx(sp.col, sp.row), found: found.includes(k), label: sp.name })) };
      }
    }
    if (tab === "build" && pick) {
      const valid = new Set<number>();
      d.tiles.forEach((_, i) => {
        const r = canBuild({ ...s, coins: 1e9 }, district, i, pick);
        if (r.ok) valid.add(i);
      });
      const sc = target !== null && valid.has(target) ? placementScore(s, district, target, pick) : null;
      return { kind: "build", key: pick, valid, target: sc ? target : null, parts: sc?.parts ?? [], total: sc?.total ?? 0 };
    }
    return { kind: "idle" };
  }, [s, d, tab, pick, target, openCase, district]);

  function tap(i: number) {
    if (!s || !d) return;
    if (mode.kind === "case" && openCase) {
      const c = CASES.find((x) => x.id === openCase)!;
      const k = c.spots.findIndex((sp) => idx(sp.col, sp.row) === i);
      if (k < 0) return;
      const sp = c.spots[k];
      if (s.cases[openCase]?.found.includes(k)) {
        setClue({ name: sp.name, kind: sp.kind, text: sp.clue });
        return;
      }
      const r = investigate(s, openCase, k);
      if ("error" in r) return say(r.error, "bad");
      commit(r.state);
      setClue({ name: sp.name, kind: sp.kind, text: sp.clue });
      return;
    }
    if (mode.kind === "build" && pick) {
      if (!mode.valid.has(i)) {
        const why = canBuild({ ...s, coins: 1e9 }, district, i, pick);
        if (!why.ok) say(why.reason, "bad");
        return;
      }
      if (target === i) return confirmBuild();
      setTarget(i);
      return;
    }
    setSelected(selected === i ? null : i);
  }

  function confirmBuild() {
    if (!s || !pick || target === null) return;
    const r = build(s, district, target, pick);
    if ("error" in r) return say(r.error, "bad");
    commit(r.state);
    say(`${BUILDINGS[pick].name} qurildi · +${r.gained} eko-ball`, "good");
    setTarget(null);
    if (r.state.coins < BUILDINGS[pick].cost) setPick(null);
  }

  function act(kind: "clean" | "upgrade" | "demolish" | "modernize") {
    if (!s || selected === null) return;
    const r =
      kind === "clean" ? cleanTile(s, district, selected) : kind === "upgrade" ? upgrade(s, district, selected) : kind === "demolish" ? demolish(s, district, selected) : modernize(s, district, selected);
    if ("error" in r) return say(r.error, "bad");
    commit(r.state);
    say(kind === "clean" ? "Tozalandi! Havo yaxshilandi" : kind === "upgrade" ? `Yaxshilandi · +${"gained" in r ? r.gained : 0} eko-ball` : kind === "demolish" ? `Buzildi · +${"refund" in r ? r.refund : 0} tanga qaytdi` : "Zavod yashil zavodga aylandi!", "good");
    if (kind !== "upgrade") setSelected(null);
  }

  async function nextDay() {
    if (!s) return;
    const doneBefore = Object.values(s.districts).filter((x) => x?.done).length;
    const r = endDay(s);
    commit(r.state);
    setReport(r.report);
    setSelected(null);
    setTarget(null);
    if (Object.values(r.state.districts).filter((x) => x?.done).length > doneBefore) confetti({ count: 120 });
    if (uid) {
      const { data, error } = await supabase.rpc("submit_game_score", { p_score: Math.min(20000, r.state.eco) });
      const row = (Array.isArray(data) ? data[0] : data) as { reward: number } | null;
      if (!error && row && Number(row.reward) > 0) {
        setReward(Number(row.reward));
        refresh();
      }
    }
  }

  function submitAccuse(cause: string, picks: string[]) {
    if (!s || !openCase) return;
    const r = accuse(s, openCase, cause, picks);
    if ("error" in r) return say(r.error, "bad");
    commit(r.state);
    setVerdict(r.verdict);
    if (r.verdict.correct) confetti({ count: 140 });
  }

  function openCaseFile(id: CaseId) {
    setOpenCase(id);
    setVerdict(null);
    const c = CASES.find((x) => x.id === id)!;
    if (s?.districts[c.district]) setDistrict(c.district);
  }

  function finishTutorial() {
    setTutorial(0);
    try {
      localStorage.setItem(TUTORIAL_KEY, "1");
    } catch {
      /* e‘tiborsiz */
    }
  }

  async function resetGame() {
    const g = newGame();
    clearLocal(uid);
    if (uid) await deleteServer(supabase, uid);
    commit(g);
    setDistrict("d1");
    setOpenCase(null);
    setResetOpen(false);
    say("Yangi shahar boshlandi!", "info");
  }

  if (!s || !d || !stats || !en) {
    return (
      <div className="container-page pb-28 pt-8">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="mt-6 aspect-[9/7] max-w-3xl" />
      </div>
    );
  }

  const tile = selected !== null ? d.tiles[selected] : null;
  const defD = DISTRICTS.find((x) => x.id === district)!;
  const availableCases = CASES.filter((c) => caseStatus(s, c.id).state === "available").length;
  const questsLeft = s.quests.filter((q) => !q.done).length;

  return (
    <div className="container-page pb-28 pt-6 sm:pt-8">
      {/* Sarlavha */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/timo" className="text-sm font-semibold text-muted hover:text-ink">← Timo bog‘i</Link>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">Timo: Eko-shahar</h1>
          <p className="mt-1 max-w-xl text-sm text-muted">Tergov qilib sabablarni toping, tangalarga shaharni qayta quring. Har bir bino qo‘shnilariga ta’sir qiladi.</p>
        </div>
        <button type="button" onClick={() => setTutorial(1)} className="btn btn-ghost btn-sm">❔ Qanday o‘ynaladi</button>
      </div>

      {/* HUD */}
      <div className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-6">
        <Stat label="Eko-tanga" value={`🪙 ${formatNumber(s.coins)}`} />
        <Stat label="Kun" value={`${s.day}`} />
        <Stat label="Eko-ball" value={formatNumber(s.eco)} tone="good" />
        <Stat label="Energiya" value={`${en.clean}/${en.use}`} tone={en.deficit > 0 ? "bad" : en.grid > 0 ? undefined : "good"} hint={`Toza: ${en.clean}, iste‘mol: ${en.use}, ko‘mir tarmog‘i: ${en.grid}`} />
        <Stat label="Tergov kuchi" value={`🔎 ${s.focus}/${maxFocus(s)}`} />
        <Stat label="Yulduzlar" value={`★ ${totalStars(s)}/24`} />
      </div>

      {/* Mavzelar */}
      <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
        {DISTRICTS.map((x) => {
          const open = !!s.districts[x.id];
          const done = s.districts[x.id]?.done;
          return (
            <button
              key={x.id}
              type="button"
              disabled={!open}
              onClick={() => {
                setDistrict(x.id);
                setSelected(null);
                setTarget(null);
              }}
              className={`flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold ring-1 transition ${
                district === x.id ? "bg-[#12302a] text-white ring-[#12302a]" : open ? "bg-white ring-line hover:ring-ink/30" : "bg-cream text-muted ring-line"
              }`}
            >
              <span>{open ? x.icon : "🔒"}</span>
              {x.name}
              {done && <span title="Gullab-yashnadi">🌸</span>}
            </button>
          );
        })}
      </div>

      <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        {/* ═══ Xarita ustuni ═══ */}
        <div className="min-w-0">
          <div className="mb-3 flex items-center gap-3 rounded-2xl bg-white p-2.5 pr-4 ring-1 ring-line">
            <Image src={timoImg} alt="" width={44} height={44} className="h-11 w-11 shrink-0 object-contain" />
            <p className="text-sm leading-snug">
              <b>Timo:</b> {timoTip(s, district)}
            </p>
          </div>

          {/* Telefon: binolar lentasi xarita ustida */}
          {tab === "build" && (
            <div className="-mx-1 mb-2 flex gap-2 overflow-x-auto px-1 pb-1 lg:hidden">
              {BUILD_ORDER.filter((k) => buildingUnlocked(s, k)).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    setPick(pick === k ? null : k);
                    setTarget(null);
                    setSelected(null);
                  }}
                  className={`flex shrink-0 items-center gap-1.5 rounded-xl py-1 pl-1 pr-2.5 text-xs font-semibold ring-1 ${pick === k ? "bg-[#e3f1e8] ring-[#1f7a45]" : "bg-white ring-line"}`}
                >
                  <svg viewBox="0 -22 100 122" className="h-9 w-9 overflow-visible" aria-hidden>
                    <BuildingArt b={k} />
                  </svg>
                  <span className="text-left leading-tight">
                    {BUILDINGS[k].name}
                    <span className={`block ${s.coins < BUILDINGS[k].cost ? "text-coral-500" : "text-muted"}`}>🪙 {BUILDINGS[k].cost}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
          <CityMap d={d} isFixed={isFixed} mode={mode} selected={selected} onTap={tap} />

          {/* Ko‘rsatkichlar */}
          <div className="mt-3 grid grid-cols-2 gap-x-5 gap-y-3 rounded-2xl bg-white p-4 ring-1 ring-line sm:grid-cols-4">
            <Meter label="Havo" value={stats.air} goal={GOAL.air} icon="🌬️" />
            {stats.water !== null ? <Meter label="Suv" value={stats.water} goal={GOAL.water} icon="💧" /> : <Meter label="Baxt" value={stats.happy} goal={GOAL.happy} icon="😊" />}
            {stats.water !== null && <Meter label="Baxt" value={stats.happy} goal={GOAL.happy} icon="😊" />}
            <div className="text-xs">
              <p className="font-semibold">👥 Aholi: {stats.pop}</p>
              <p className="mt-1 text-muted">
                🗑️ Chiqindi: {stats.waste}/10{" "}
                {stats.waste >= 6 && <span className="font-semibold text-coral-500">— uyum yaqin!</span>}
              </p>
            </div>
            {stats.water === null && (
              <div className="text-xs text-muted">
                <p>
                  {defD.icon} {d.done ? <b className="text-accent">Gullab-yashnadi</b> : `Maqsad: havo ${GOAL.air}%, baxt ${GOAL.happy}%`}
                </p>
              </div>
            )}
          </div>

          {/* Harakat paneli */}
          <div className="mt-3">
            {mode.kind === "build" && pick ? (
              <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-[#12302a] p-3 pl-4 text-white">
                <span className="min-w-0 flex-1 text-sm">
                  <b>{BUILDINGS[pick].name}</b> · 🪙 {BUILDINGS[pick].cost}
                  <span className="block text-xs text-white/70">{target === null ? "Oq chiziqli katakni tanlang — qo‘shnilarga ta’siri ko‘rinadi" : `Ball: +${mode.total}. Yana bir bosing yoki «Qurish».`}</span>
                </span>
                <button type="button" onClick={() => (setPick(null), setTarget(null))} className="btn btn-sm bg-white/10 text-white hover:bg-white/20">Bekor</button>
                <button type="button" disabled={target === null || s.coins < BUILDINGS[pick].cost} onClick={confirmBuild} aria-label="Qurilishni tasdiqlash" className="btn btn-sm bg-white text-[#12302a] hover:bg-white/90">
                  Qurish
                </button>
              </div>
            ) : tile && selected !== null ? (
              <div className="rounded-2xl bg-white p-4 ring-1 ring-line">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      {tile.b ? BUILDINGS[tile.b].name : TERRAIN_NAME[tile.t]}
                      {tile.b && lvOf(tile) > 1 && <span className="ml-1.5 text-[#d99a1e]">{"★".repeat(lvOf(tile) - 1)}</span>}
                    </p>
                    <p className="text-xs text-muted">
                      Ifloslanish: {Math.round(tile.p)}% · katak {colOf(selected) + 1}:{rowOf(selected) + 1}
                    </p>
                    {tile.b && <p className="mt-1 text-sm text-ink/80">{BUILDINGS[tile.b].text}</p>}
                    {!tile.b && SOURCES[tile.t] && !isFixed(tile.t) && tile.t !== "trash" && <p className="mt-1 text-sm text-coral-500">Ifloslanish manbai. Sababini tergov qilib toping.</p>}
                  </div>
                  <button type="button" onClick={() => setSelected(null)} className="text-muted hover:text-ink" aria-label="Yopish">✕</button>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {tile.t === "trash" && (
                    <button type="button" onClick={() => act("clean")} className="btn btn-primary btn-sm">🧹 Tozalash · 🪙 {CLEAN_COST}</button>
                  )}
                  {tile.b && canUpgrade(tile) && (
                    <button type="button" onClick={() => act("upgrade")} className="btn btn-primary btn-sm">⬆️ Yaxshilash · 🪙 {upgradeCost(tile.b, lvOf(tile))}</button>
                  )}
                  {tile.t === "factory" && tile.b !== "factory2" && (
                    <button type="button" onClick={() => act("modernize")} disabled={!solved(s, "c5")} className="btn btn-primary btn-sm">
                      🏭 Modernizatsiya · 🪙 {MODERNIZE_COST}
                    </button>
                  )}
                  {tile.b && tile.b !== "factory2" && (
                    <button type="button" onClick={() => act("demolish")} className="btn btn-ghost btn-sm">Buzish</button>
                  )}
                </div>
              </div>
            ) : (
              <button type="button" onClick={nextDay} className="ec-nextday btn w-full py-3.5 text-base">
                🌙 Kunni yakunlash <span className="font-normal opacity-80">· {s.day}-kun</span>
              </button>
            )}
          </div>
        </div>

        {/* ═══ Yon panel ═══ */}
        <aside className="min-w-0">
          <div className="grid grid-cols-4 gap-1 rounded-2xl bg-white p-1 ring-1 ring-line">
            {(
              [
                ["build", "Qurish", null],
                ["case", "Tergov", availableCases],
                ["quests", "Vazifa", questsLeft],
                ["news", "Gazeta", null],
              ] as [Tab, string, number | null][]
            ).map(([k, label, n]) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setTab(k);
                  setPick(null);
                  setTarget(null);
                  setSelected(null);
                }}
                className={`relative rounded-xl py-2 text-sm font-semibold transition ${tab === k ? "bg-[#12302a] text-white" : "text-ink/70 hover:bg-ink/[0.04]"}`}
              >
                {label}
                {!!n && <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-[#c84026] px-1 text-[10px] text-white">{n}</span>}
              </button>
            ))}
          </div>

          <div className="mt-3 rounded-2xl bg-white p-4 ring-1 ring-line">
            {tab === "build" && (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-3">
                {BUILD_ORDER.map((k) => {
                  const b = BUILDINGS[k];
                  const open = buildingUnlocked(s, k);
                  const afford = s.coins >= b.cost;
                  return (
                    <button
                      key={k}
                      type="button"
                      disabled={!open}
                      onClick={() => {
                        setPick(pick === k ? null : k);
                        setTarget(null);
                        setSelected(null);
                      }}
                      title={open ? b.text : `«${CASES.find((c) => c.id === b.unlock)?.title}» tergovi yechilganda ochiladi`}
                      className={`relative flex flex-col items-center rounded-xl p-2 pb-2.5 text-center ring-1 transition ${
                        pick === k ? "bg-[#e3f1e8] ring-[#1f7a45]" : "bg-cream ring-line hover:ring-ink/30"
                      } ${!open ? "opacity-45" : ""}`}
                    >
                      <svg viewBox="0 -22 100 122" className="h-14 w-14 overflow-visible" aria-hidden>
                        <BuildingArt b={k} />
                      </svg>
                      <span className="mt-0.5 text-[11px] font-semibold leading-tight">{open ? b.name : "🔒 " + b.name}</span>
                      <span className={`text-[11px] font-semibold ${open && !afford ? "text-coral-500" : "text-muted"}`}>🪙 {b.cost}</span>
                    </button>
                  );
                })}
              </div>
            )}
            {tab === "build" && pick && <p className="mt-3 text-xs leading-relaxed text-muted">{BUILDINGS[pick].text}</p>}
            {tab === "build" && !pick && <p className="mt-3 text-xs leading-relaxed text-muted">Binoni tanlang, keyin xaritada joyini tanlang. Qo‘shni kataklardagi raqamlar — ball qanday hosil bo‘lishi. Katakni bossangiz — tozalash, yaxshilash yoki buzish.</p>}

            {tab === "case" &&
              (openCase ? (
                <CaseFile s={s} id={openCase} onBack={() => setOpenCase(null)} onAccuse={() => (setVerdict(null), setDeduce(true))} />
              ) : (
                <CaseList s={s} onOpen={openCaseFile} />
              ))}

            {tab === "quests" && (
              <div>
                <p className="text-sm font-semibold">Timoning bugungi topshiriqlari</p>
                <p className="text-xs text-muted">Har kuni yangilanadi. Bajarilsa — tanga va eko-ball.</p>
                <ul className="mt-3 space-y-2">
                  {s.quests.map((q, k) => (
                    <li key={k} className={`rounded-xl p-3 ring-1 ${q.done ? "bg-leaf-100 ring-[#1f7a45]/20" : "bg-cream ring-line"}`}>
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <span className={q.done ? "font-semibold text-accent" : "font-semibold"}>{q.done ? "✓ " : ""}{questText(q)}</span>
                        <span className="shrink-0 text-xs font-semibold text-muted">🪙 {q.reward}</span>
                      </div>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink/[0.07]">
                        <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${(q.progress / q.goal) * 100}%` }} />
                      </div>
                      <p className="mt-1 text-[11px] text-muted">{q.progress}/{q.goal}</p>
                    </li>
                  ))}
                </ul>
                <div className="mt-5 rounded-xl bg-cream p-3 text-xs leading-relaxed text-muted ring-1 ring-line">
                  <b className="text-ink">Mavze maqsadi:</b> havo ≥ {GOAL.air}%, suv ≥ {GOAL.water}% (bo‘lsa), aholi baxti ≥ {GOAL.happy}%. Erishsangiz — +300 tanga va 🌸.
                </div>
              </div>
            )}

            {tab === "news" && (
              <div>
                <p className="text-sm font-semibold">📰 Eko-gazeta</p>
                <ul className="mt-3 max-h-[340px] space-y-2 overflow-y-auto pr-1">
                  {s.news.map((n, k) => (
                    <li key={k} className="flex gap-2.5 rounded-xl bg-cream p-2.5 text-sm ring-1 ring-line">
                      <span className="text-lg leading-none">{n.icon}</span>
                      <span className="min-w-0">
                        <span className={n.tone === "bad" ? "text-coral-500" : n.tone === "good" ? "text-ink" : "text-ink/80"}>{n.text}</span>
                        <span className="block text-[11px] text-muted">{n.day}-kun</span>
                      </span>
                    </li>
                  ))}
                </ul>
                {uid ? (
                  top.length > 0 && (
                    <>
                      <p className="mt-5 text-sm font-semibold">🏆 Maktab bo‘yicha eng yaxshi shaharlar</p>
                      <ol className="mt-2 space-y-1.5">
                        {top.map((r, k) => (
                          <li key={r.student_id} className={`flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-sm ${r.student_id === uid ? "bg-[#e3f1e8]" : ""}`}>
                            <span className="w-5 text-center font-semibold text-muted">{k + 1}</span>
                            <span className="grid h-7 w-7 place-items-center rounded-full bg-[#12302a] text-[10px] font-bold text-white">{initials(r.full_name)}</span>
                            <span className="min-w-0 flex-1 truncate">{r.full_name}</span>
                            <span className="font-semibold">{formatNumber(r.best)}</span>
                          </li>
                        ))}
                      </ol>
                    </>
                  )
                ) : (
                  <p className="mt-4 rounded-xl bg-cream p-3 text-xs text-muted ring-1 ring-line">
                    <Link href="/login" className="font-semibold text-accent underline">Kiring</Link> — shahringiz serverda saqlanadi, profilingizga kuniga 10 tagacha ball tushadi.
                  </p>
                )}
                {uid && !serverReady && <p className="mt-3 text-xs text-coral-500">Server saqlash hali sozlanmagan — o‘yin shu qurilmada saqlanmoqda.</p>}
                <button type="button" onClick={() => setResetOpen(true)} className="mt-5 text-xs font-semibold text-muted underline hover:text-coral-500">Shaharni boshidan boshlash</button>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Bildirishnoma */}
      {toast && (
        <div className="pointer-events-none fixed inset-x-0 top-20 z-[90] flex justify-center px-4">
          <div className={`ec-toast rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-xl ${toast.tone === "bad" ? "bg-[#c84026]" : toast.tone === "good" ? "bg-[#1f7a45]" : "bg-[#12302a]"}`}>{toast.text}</div>
        </div>
      )}

      {/* Dalil */}
      <Modal open={!!clue} onClose={() => setClue(null)} title="Yangi dalil">
        {clue && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              {clue.kind} · {clue.name}
            </p>
            <p className="mt-2 text-lg leading-relaxed">{clue.text}</p>
            <p className="mt-4 text-xs text-muted">Hamma dalil ham haqiqiy sababga ishora qilmaydi. O‘ylab ko‘ring!</p>
            <button type="button" onClick={() => setClue(null)} className="btn btn-primary mt-5 w-full">Daftarga yozildi</button>
          </div>
        )}
      </Modal>

      {/* Xulosa */}
      <Modal open={deduce && !!openCase} onClose={() => setDeduce(false)} title={openCase ? CASES.find((c) => c.id === openCase)!.title : ""} size="lg">
        {openCase && <Deduction key={`${openCase}-${s.cases[openCase]?.tries ?? 0}`} id={openCase} verdict={verdict} onSubmit={submitAccuse} onCancel={() => setDeduce(false)} />}
      </Modal>

      {/* Kun hisoboti */}
      <Modal open={!!report} onClose={() => (setReport(null), setReward(null))} title={`${s.day - 1}-kun yakuni`}>
        {report && (
          <div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-cream p-3 ring-1 ring-line">
                <p className="font-display text-xl font-semibold text-accent">+{report.income}</p>
                <p className="text-[11px] text-muted">tanga</p>
              </div>
              <div className="rounded-xl bg-cream p-3 ring-1 ring-line">
                <p className="font-display text-xl font-semibold">{report.recycled}</p>
                <p className="text-[11px] text-muted">qayta ishlandi</p>
              </div>
              <div className="rounded-xl bg-cream p-3 ring-1 ring-line">
                <p className={`font-display text-xl font-semibold ${report.energy.deficit ? "text-coral-500" : ""}`}>{report.energy.clean}/{report.energy.use}</p>
                <p className="text-[11px] text-muted">toza energiya</p>
              </div>
            </div>
            {report.energy.grid > 0 && <p className="mt-3 text-xs text-muted">Ko‘mir tarmog‘idan {report.energy.grid} birlik olindi — bu havoni biroz ifloslaydi.</p>}
            {report.events.length > 0 && (
              <ul className="mt-4 space-y-2">
                {report.events.map((n, k) => (
                  <li key={k} className="flex gap-2.5 rounded-xl bg-cream p-2.5 text-sm ring-1 ring-line">
                    <span className="text-lg leading-none">{n.icon}</span>
                    <span className={n.tone === "bad" ? "text-coral-500" : ""}>{n.text}</span>
                  </li>
                ))}
              </ul>
            )}
            {reward !== null && <p className="mt-4 rounded-xl bg-[#e3f1e8] p-3 text-sm font-semibold text-[#17603a]">🎉 Profilingizga +{reward} eco ball qo‘shildi!</p>}
            <p className="mt-4 text-xs text-muted">Yangi kun: tergov kuchi tiklandi, Timo yangi topshiriqlar berdi.</p>
            <button type="button" onClick={() => (setReport(null), setReward(null))} className="btn btn-primary mt-4 w-full">☀️ Yangi kun</button>
          </div>
        )}
      </Modal>

      {/* Qo‘llanma */}
      <Modal open={tutorial > 0} onClose={finishTutorial} title="Timo: Eko-shahar">
        {tutorial > 0 && (
          <div>
            {[
              { icon: "🏙️", t: "Shahringiz tashlandiq", x: "Chang, chiqindi va tutun. Vazifangiz — uni gullab-yashnagan eko-shaharga aylantirish. 4 ta mavze bor, har biri o‘z muammosi bilan." },
              { icon: "🧩", t: "Joy tanlash — eng muhimi", x: "Har bir bino qo‘shnilariga ta’sir qiladi: bog‘ uylar yonida ko‘p ball beradi, quyosh paneli daraxt soyasida yomon ishlaydi, zavod uy yonida aholini norozi qiladi. Oldindan ko‘rib, keyin quring." },
              { icon: "🔎", t: "Eko-detektiv", x: "Tergov bo‘limida ifloslanish sabablarini toping: xaritadagi 🔍 belgilarini bosib dalil to‘plang (kuniga 3 ta), chalg‘ituvchi izlarga aldanmang, keyin sabab va 2 ta yechimni tanlang. To‘g‘ri xulosa — tangalar, yangi binolar va yangi hududlar." },
              { icon: "🌙", t: "Kunni yakunlang", x: "Kun oxirida shahar «yashaydi»: uylar daromad beradi, chiqindi yig‘iladi, ifloslanish tarqaladi, tasodifiy hodisalar bo‘ladi. Energiya va chiqindini nazorat qiling!" },
            ].map((step, k) =>
              tutorial === k + 1 ? (
                <div key={k} className="text-center">
                  <p className="text-5xl">{step.icon}</p>
                  <p className="mt-3 font-display text-xl font-semibold">{step.t}</p>
                  <p className="mt-2 text-sm leading-relaxed text-ink/80">{step.x}</p>
                </div>
              ) : null
            )}
            <div className="mt-5 flex items-center justify-between">
              <span className="text-xs text-muted">{tutorial}/4</span>
              <div className="flex gap-2">
                {tutorial > 1 && <button type="button" onClick={() => setTutorial(tutorial - 1)} className="btn btn-ghost btn-sm">Orqaga</button>}
                {tutorial < 4 ? (
                  <button type="button" onClick={() => setTutorial(tutorial + 1)} className="btn btn-primary btn-sm">Keyingi</button>
                ) : (
                  <button type="button" onClick={finishTutorial} className="btn btn-primary btn-sm">Boshladik!</button>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={resetOpen}
        tone="danger"
        title="Shaharni boshidan boshlaysizmi?"
        text="Barcha binolar, tergovlar va tangalar o‘chadi. Profilingizdagi ballar saqlanib qoladi."
        confirmLabel="Ha, boshidan"
        onConfirm={resetGame}
        onCancel={() => setResetOpen(false)}
      />
    </div>
  );
}
