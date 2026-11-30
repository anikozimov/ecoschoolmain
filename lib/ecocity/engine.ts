/**
 * "Timo: Eko-shahar" — o‘yin mexanikasi (sof funksiyalar, React‘siz).
 * Har bir harakat yangi holat qaytaradi — eski holat o‘zgarmaydi.
 */
import {
  BUILD_ORDER,
  BUILDINGS,
  CASES,
  CLEAN_COST,
  COLS,
  DISTRICTS,
  FIXES,
  GOAL,
  MILESTONES,
  MODERNIZE_COST,
  ROWS,
  SOURCES,
  START_COINS,
  STEPS_PER_CASE,
  TERRAIN_CHAR,
  TERRAIN_START,
  type BuildingKey,
  type CaseId,
  type DistrictId,
  type Terrain,
} from "./data";

export type Tile = { t: Terrain; b: BuildingKey | null; p: number; lv?: number };
export type DistrictState = { tiles: Tile[]; waste: number; eco: number; done: boolean };
export type CaseState = { found: number[]; tries: number; stars: number; solved: boolean };
export type News = { day: number; icon: string; text: string; tone?: "good" | "bad" | "info" };
export type EventId = "dust" | "sunny" | "volunteers" | "grant" | "rain";

export type QuestKind = "build" | "clean" | "upgrade" | "clue" | "eco";
export type Quest = { kind: QuestKind; key?: BuildingKey; goal: number; progress: number; reward: number; done: boolean };

export type GameState = {
  v: 1;
  /** Kunlik tergov kuchi */
  focus: number;
  quests: Quest[];
  coins: number;
  day: number;
  eco: number;
  seed: number;
  milestone: number;
  sunny: number;
  districts: Partial<Record<DistrictId, DistrictState>>;
  cases: Partial<Record<CaseId, CaseState>>;
  news: News[];
  built: number;
  cleaned: number;
  updatedAt: number;
};

const N = COLS * ROWS;
const BUILD_KEYS = BUILD_ORDER;
/** Eski ko‘mir tarmog‘i beradigan energiya (ifloslantiradi) */
const GRID_CAP = 15;
/** Shahar xizmati har mavzedan kuniga olib ketadigan chiqindi */
const CITY_PICKUP = 4;
/** Shuncha chiqindi yig‘ilsa — yangi uyum */
const TRASH_AT = 10;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const round1 = (v: number) => Math.round(v * 10) / 10;

/* ───────── tasodif (o‘yin holatiga bog‘langan, qayta yuklashda bir xil) ───────── */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ───────── geometriya ───────── */
export const colOf = (i: number) => i % COLS;
export const rowOf = (i: number) => Math.floor(i / COLS);
export const idx = (c: number, r: number) => r * COLS + c;

/** Chebyshev masofa (diagonal ham 1) */
export const dist = (a: number, b: number) => Math.max(Math.abs(colOf(a) - colOf(b)), Math.abs(rowOf(a) - rowOf(b)));

export function around(i: number, radius: number, includeSelf = false) {
  const out: number[] = [];
  const c0 = colOf(i);
  const r0 = rowOf(i);
  for (let r = r0 - radius; r <= r0 + radius; r++) {
    for (let c = c0 - radius; c <= c0 + radius; c++) {
      if (c < 0 || r < 0 || c >= COLS || r >= ROWS) continue;
      const j = idx(c, r);
      if (j === i && !includeSelf) continue;
      out.push(j);
    }
  }
  return out;
}

const isEdge = (i: number) => colOf(i) === 0 || rowOf(i) === 0 || colOf(i) === COLS - 1 || rowOf(i) === ROWS - 1;

/* ───────── yaratish ───────── */
export function initDistrict(id: DistrictId): DistrictState {
  const def = DISTRICTS.find((d) => d.id === id)!;
  const tiles: Tile[] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const ch = def.map[r]?.[c] ?? ".";
      const kind = TERRAIN_CHAR[ch] ?? "ground";
      if (kind === "oldhome") tiles.push({ t: "ground", b: "oldhome", p: 52 });
      else tiles.push({ t: kind, b: null, p: TERRAIN_START[kind] });
    }
  }
  return { tiles, waste: 0, eco: 0, done: false };
}

export function newGame(seed = Date.now() % 2147483647): GameState {
  const s: GameState = {
    v: 1,
    coins: START_COINS,
    day: 1,
    eco: 0,
    seed,
    milestone: 0,
    sunny: 0,
    districts: { d1: initDistrict("d1") },
    cases: {},
    news: [{ day: 1, icon: "🐢", text: "Timo: «Salom! Bu mavze tashlandiq holatda. Keling, uni birga gullab-yashnatamiz!»", tone: "info" }],
    built: 0,
    cleaned: 0,
    focus: 3,
    quests: [],
    updatedAt: Date.now(),
  };
  s.quests = makeQuests(s);
  return s;
}

/** Saqlangan holatni tekshirish (buzilgan yoki eski bo‘lsa — null) */
export function parseState(raw: unknown): GameState | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as GameState;
  if (s.v !== 1 || typeof s.coins !== "number" || typeof s.day !== "number" || !s.districts?.d1) return null;
  for (const d of Object.values(s.districts)) {
    if (!d || !Array.isArray(d.tiles) || d.tiles.length !== N) return null;
  }
  return {
    ...s,
    news: Array.isArray(s.news) ? s.news.slice(0, 40) : [],
    cases: s.cases ?? {},
    focus: typeof s.focus === "number" ? s.focus : 3,
    quests: Array.isArray(s.quests) ? s.quests.slice(0, 3) : [],
  };
}

const clone = (s: GameState): GameState => JSON.parse(JSON.stringify(s));

/* ───────── darajalar ───────── */
export const MAX_LV = 3;
const LV_MULT = [1, 1, 1.6, 2.3];
export const lvOf = (t: Tile) => t.lv ?? 1;
export const mult = (t: Tile) => LV_MULT[lvOf(t)] ?? 1;
export function upgradeCost(key: BuildingKey, lv: number) {
  return Math.round(BUILDINGS[key].cost * (lv <= 1 ? 1.2 : 2));
}
export function canUpgrade(t: Tile) {
  return !!t.b && !BUILDINGS[t.b].fixed && lvOf(t) < MAX_LV;
}

/* ───────── Timo topshiriqlari ───────── */
export function maxFocus(s: GameState) {
  const lab = Object.values(s.districts).some((d) => d?.tiles.some((t) => t.b === "lab"));
  return 3 + (lab ? 1 : 0);
}

function makeQuests(s: GameState): Quest[] {
  const rand = rng(s.seed * 31 + s.day * 977);
  const pool: Quest[] = [];
  const keys = BUILD_KEYS.filter((k) => buildingUnlocked(s, k) && k !== "tower");
  const k1 = keys[Math.floor(rand() * keys.length)];
  pool.push({ kind: "build", key: k1, goal: k1 === "tree" || k1 === "meadow" ? 3 : 2, progress: 0, reward: 45, done: false });
  const hasTrash = Object.values(s.districts).some((d) => d?.tiles.some((t) => t.t === "trash"));
  if (hasTrash) pool.push({ kind: "clean", goal: 2, progress: 0, reward: 35, done: false });
  if (s.built >= 3) pool.push({ kind: "upgrade", goal: 1, progress: 0, reward: 50, done: false });
  if (CASES.some((c) => caseStatus(s, c.id).state === "available")) pool.push({ kind: "clue", goal: 2, progress: 0, reward: 40, done: false });
  pool.push({ kind: "eco", goal: 15 + Math.floor(rand() * 3) * 5, progress: 0, reward: 55, done: false });
  // 3 tasini tanlash (tartibni aralashtirib)
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, 3);
}

export function questText(q: Quest) {
  switch (q.kind) {
    case "build":
      return `${q.goal} ta ${BUILDINGS[q.key!].name.toLowerCase()} quring`;
    case "clean":
      return `${q.goal} ta chiqindi uyumini tozalang`;
    case "upgrade":
      return "Bitta binoni yaxshilang";
    case "clue":
      return `${q.goal} ta dalil to‘plang`;
    default:
      return `${q.goal} eko-ball to‘plang`;
  }
}

function bump(s: GameState, kind: QuestKind, amount = 1, key?: BuildingKey) {
  for (const q of s.quests ?? []) {
    if (q.done || q.kind !== kind || (q.key && q.key !== key)) continue;
    q.progress = Math.min(q.goal, q.progress + amount);
    if (q.progress >= q.goal) {
      q.done = true;
      s.coins += q.reward;
      s.eco += 10;
      addNews(s, "✅", `Timo topshirig‘i bajarildi: ${questText(q)} — +${q.reward} tanga`, "good");
    }
  }
}

function addNews(s: GameState, icon: string, text: string, tone: News["tone"] = "info") {
  s.news.unshift({ day: s.day, icon, text, tone });
  s.news = s.news.slice(0, 40);
}

/* ───────── tergov va qulflar ───────── */
export const solved = (s: GameState, id: CaseId) => !!s.cases[id]?.solved;

export function buildingUnlocked(s: GameState, key: BuildingKey) {
  const b = BUILDINGS[key];
  return !b.fixed && (!b.unlock || solved(s, b.unlock));
}

function sourceActive(s: GameState, t: Terrain, tile: Tile) {
  const src = SOURCES[t];
  if (!src) return null;
  if (src.until && solved(s, src.until)) return null;
  if (t === "factory" && tile.b === "factory2") return null;
  return src;
}

/* ───────── ko‘rsatkichlar ───────── */
const LAND_EXCLUDE: Terrain[] = ["water"];

export function energy(s: GameState) {
  const efficient = solved(s, "c6");
  let clean = 0;
  let use = 0;
  for (const d of Object.values(s.districts)) {
    if (!d) continue;
    d.tiles.forEach((tile, i) => {
      if (!tile.b) return;
      const b = BUILDINGS[tile.b];
      if (tile.b === "solar") {
        const shade = around(i, 1).filter((j) => d.tiles[j].b === "tree").length;
        clean += Math.max(1.5, 3 - shade * 0.5) * mult(tile) * (s.sunny > 0 ? 2 : 1);
      } else if (tile.b === "turbine") {
        clean += (6 + (isEdge(i) || around(i, 1).some((j) => d.tiles[j].t === "rock") ? 2 : 0)) * mult(tile);
      } else if (b.energy > 0) clean += b.energy * mult(tile);
      else if (b.energy < 0) {
        const home = tile.b === "oldhome" || tile.b === "ecohome";
        use += home && efficient ? -b.energy / 2 : -b.energy;
      }
    });
  }
  const grid = Math.min(GRID_CAP, Math.max(0, use - clean));
  const deficit = Math.max(0, use - clean - GRID_CAP);
  return { clean: round1(clean), use: round1(use), grid: round1(grid), deficit: round1(deficit) };
}

export function homeHappiness(s: GameState, d: DistrictState, i: number, deficit: boolean) {
  let h = 66 - d.tiles[i].p * 0.38;
  for (const j of around(i, 2)) {
    const b = d.tiles[j].b;
    const t = d.tiles[j].t;
    const near = dist(i, j) === 1;
    if (b === "park") h += 8 * mult(d.tiles[j]);
    if (b === "tower") h += 14;
    if (b === "bike") h += 4;
    if (near && (b === "tree" || b === "meadow")) h += 2.5;
    if (near && (b === "recycle" || b === "turbine")) h -= 9;
    if (near && (t === "landfill" || t === "boiler" || (t === "factory" && d.tiles[j].b !== "factory2")) && sourceActive(s, t, d.tiles[j])) h -= 10;
    if (near && t === "trash") h -= 4;
  }
  if (deficit) h -= 12;
  return clamp(Math.round(h), 0, 100);
}

export function districtStats(s: GameState, id: DistrictId) {
  const d = s.districts[id];
  if (!d) return null;
  const e = energy(s);
  let land = 0;
  let landN = 0;
  let water = 0;
  let waterN = 0;
  let happySum = 0;
  let homes = 0;
  let pop = 0;
  d.tiles.forEach((tile, i) => {
    if (LAND_EXCLUDE.includes(tile.t)) {
      water += tile.p;
      waterN++;
    } else {
      land += tile.p;
      landN++;
    }
    if (tile.b === "oldhome" || tile.b === "ecohome") {
      const h = homeHappiness(s, d, i, e.deficit > 0);
      happySum += h;
      homes++;
      pop += Math.round(BUILDINGS[tile.b].pop * mult(tile) * (h < 30 ? 0.7 : 1));
    }
  });
  return {
    air: Math.round(100 - land / Math.max(1, landN)),
    water: waterN ? Math.round(100 - water / waterN) : null,
    happy: homes ? Math.round(happySum / homes) : 0,
    homes,
    pop,
    waste: round1(d.waste),
  };
}

export function goalMet(st: NonNullable<ReturnType<typeof districtStats>>) {
  return st.air >= GOAL.air && (st.water === null || st.water >= GOAL.water) && st.happy >= GOAL.happy;
}

/* ───────── qurilish ───────── */
export type BuildCheck = { ok: true } | { ok: false; reason: string };

export function canBuild(s: GameState, id: DistrictId, i: number, key: BuildingKey): BuildCheck {
  const d = s.districts[id];
  if (!d) return { ok: false, reason: "Mavze hali ochilmagan" };
  const tile = d.tiles[i];
  const b = BUILDINGS[key];
  if (!buildingUnlocked(s, key)) return { ok: false, reason: "Bu bino hali ochilmagan" };
  if (tile.b) return { ok: false, reason: "Bu joy band" };
  if (tile.t === "trash") return { ok: false, reason: "Avval chiqindini tozalang" };
  if (tile.t !== "ground" && tile.t !== "grass") return { ok: false, reason: "Bu yerga qurib bo‘lmaydi" };
  if (b.needsWater && !around(i, 1).some((j) => d.tiles[j].t === "water")) return { ok: false, reason: "Suv yonida qurilishi kerak" };
  if (s.coins < b.cost) return { ok: false, reason: `${b.cost - s.coins} tanga yetmaydi` };
  return { ok: true };
}

export type ScorePart = { i: number; v: number };

/** Joylashtirish bali: qo‘shnilarga qarab (oldindan ko‘rsatiladi) */
export function placementScore(s: GameState, id: DistrictId, i: number, key: BuildingKey): { total: number; parts: ScorePart[]; base: number } {
  const d = s.districts[id]!;
  const parts: ScorePart[] = [];
  const add = (j: number, v: number) => {
    if (v) parts.push({ i: j, v });
  };
  const n1 = around(i, 1);
  const n2 = around(i, 2);
  const B = (j: number) => d.tiles[j].b;
  const T = (j: number) => d.tiles[j].t;
  const isHome = (j: number) => B(j) === "oldhome" || B(j) === "ecohome";
  const dirty = (j: number) => !!sourceActive(s, T(j), d.tiles[j]) && T(j) !== "trash" && T(j) !== "farm" && T(j) !== "saline";
  let base = 0;
  switch (key) {
    case "tree":
      base = 1;
      n1.forEach((j) => add(j, B(j) === "tree" || B(j) === "park" ? 2 : B(j) === "meadow" ? 2 : isHome(j) ? 1 : dirty(j) ? -1 : 0));
      break;
    case "park":
      base = 2;
      n1.forEach((j) => add(j, isHome(j) ? 3 : B(j) === "tree" ? 1 : B(j) === "turbine" || B(j) === "recycle" || dirty(j) ? -3 : 0));
      break;
    case "ecohome":
      base = 2;
      n1.forEach((j) => add(j, B(j) === "park" ? 2 : B(j) === "tree" || B(j) === "meadow" ? 1 : B(j) === "bike" ? 1 : B(j) === "recycle" || B(j) === "turbine" || dirty(j) ? -3 : T(j) === "trash" ? -1 : 0));
      break;
    case "solar":
      base = 1;
      n1.forEach((j) => add(j, isHome(j) ? 2 : B(j) === "tree" ? -1 : 0));
      break;
    case "turbine":
      base = 3 + (isEdge(i) || n1.some((j) => T(j) === "rock") ? 3 : 0);
      n1.forEach((j) => add(j, isHome(j) ? -3 : 0));
      break;
    case "sorting":
      base = 1;
      n1.forEach((j) => add(j, isHome(j) ? 2 : 0));
      n2.forEach((j) => add(j, B(j) === "recycle" ? 3 : 0));
      break;
    case "recycle":
      base = 4;
      n2.forEach((j) => add(j, B(j) === "sorting" ? 3 : 0));
      n1.forEach((j) => add(j, isHome(j) ? -3 : 0));
      break;
    case "bike":
      base = 1;
      n1.forEach((j) => add(j, isHome(j) || B(j) === "park" ? 1 : 0));
      break;
    case "filter":
      base = 2;
      n1.forEach((j) => add(j, T(j) === "water" ? 2 : 0));
      break;
    case "lab":
      base = 3;
      n1.forEach((j) => add(j, B(j) === "tree" ? 1 : 0));
      break;
    case "meadow":
      base = 2;
      n1.forEach((j) => add(j, B(j) === "tree" || B(j) === "park" ? 2 : T(j) === "orchard" ? 3 : B(j) === "meadow" ? 1 : 0));
      break;
    case "tower":
      base = 10;
      n2.forEach((j) => add(j, isHome(j) ? 2 : B(j) === "park" ? 1 : 0));
      break;
    default:
      base = 0;
  }
  const total = base + parts.reduce((a, p) => a + p.v, 0);
  return { total: Math.max(0, total), parts, base };
}

function applyEco(s: GameState, id: DistrictId, v: number) {
  s.eco += v;
  if (v > 0) bump(s, "eco", v);
  const d = s.districts[id];
  if (d) d.eco += v;
  while (s.milestone < MILESTONES.length && s.eco >= MILESTONES[s.milestone]) {
    const gift = 40 + s.milestone * 15;
    s.coins += gift;
    s.milestone += 1;
    addNews(s, "🎁", `Timo sovg‘asi: ${MILESTONES[s.milestone - 1]} eko-ballga yetdingiz! +${gift} tanga`, "good");
  }
}

function polluteAround(d: DistrictState, i: number, self: number, ring: number) {
  d.tiles[i].p = clamp(d.tiles[i].p + self, 0, 100);
  for (const j of around(i, 1)) if (d.tiles[j].t !== "water") d.tiles[j].p = clamp(d.tiles[j].p + ring, 0, 100);
}

export function build(s0: GameState, id: DistrictId, i: number, key: BuildingKey): { state: GameState; gained: number } | { error: string } {
  const check = canBuild(s0, id, i, key);
  if (!check.ok) return { error: check.reason };
  const s = clone(s0);
  const d = s.districts[id]!;
  const b = BUILDINGS[key];
  const score = placementScore(s0, id, i, key).total;
  s.coins -= b.cost;
  d.tiles[i].b = key;
  polluteAround(d, i, b.onPlace[0], b.onPlace[1]);
  s.built += 1;
  applyEco(s, id, score);
  bump(s, "build", 1, key);
  s.updatedAt = Date.now();
  return { state: s, gained: score };
}

export function cleanTile(s0: GameState, id: DistrictId, i: number): { state: GameState } | { error: string } {
  const d0 = s0.districts[id];
  if (!d0 || d0.tiles[i].t !== "trash") return { error: "Bu yerda chiqindi yo‘q" };
  if (s0.coins < CLEAN_COST) return { error: `${CLEAN_COST} tanga kerak` };
  const s = clone(s0);
  const d = s.districts[id]!;
  s.coins -= CLEAN_COST;
  d.tiles[i].t = "ground";
  polluteAround(d, i, -30, -5);
  s.cleaned += 1;
  applyEco(s, id, 3);
  bump(s, "clean");
  s.updatedAt = Date.now();
  return { state: s };
}

export function demolish(s0: GameState, id: DistrictId, i: number): { state: GameState; refund: number } | { error: string } {
  const tile = s0.districts[id]?.tiles[i];
  if (!tile?.b || tile.b === "factory2") return { error: "Buzib bo‘lmaydi" };
  const s = clone(s0);
  const refund = Math.floor(BUILDINGS[tile.b].cost * 0.4 * lvOf(tile));
  s.districts[id]!.tiles[i].b = null;
  delete s.districts[id]!.tiles[i].lv;
  s.coins += refund;
  s.updatedAt = Date.now();
  return { state: s, refund };
}

export function upgrade(s0: GameState, id: DistrictId, i: number): { state: GameState; gained: number } | { error: string } {
  const tile = s0.districts[id]?.tiles[i];
  if (!tile || !canUpgrade(tile)) return { error: "Bu binoni yaxshilab bo‘lmaydi" };
  const cost = upgradeCost(tile.b!, lvOf(tile));
  if (s0.coins < cost) return { error: `${cost - s0.coins} tanga yetmaydi` };
  const s = clone(s0);
  const d = s.districts[id]!;
  const t = d.tiles[i];
  s.coins -= cost;
  t.lv = lvOf(t) + 1;
  const b = BUILDINGS[t.b!];
  polluteAround(d, i, b.onPlace[0] * 0.5, b.onPlace[1] * 0.5);
  const gained = 4 * t.lv;
  applyEco(s, id, gained);
  bump(s, "upgrade");
  s.updatedAt = Date.now();
  return { state: s, gained };
}

export function modernize(s0: GameState, id: DistrictId, i: number): { state: GameState } | { error: string } {
  const tile = s0.districts[id]?.tiles[i];
  if (!tile || tile.t !== "factory" || tile.b === "factory2") return { error: "Bu zavod emas" };
  if (!solved(s0, "c5")) return { error: "Avval «Qora tutun» tergovini yeching" };
  if (s0.coins < MODERNIZE_COST) return { error: `${MODERNIZE_COST} tanga kerak` };
  const s = clone(s0);
  const d = s.districts[id]!;
  s.coins -= MODERNIZE_COST;
  d.tiles[i].b = "factory2";
  polluteAround(d, i, -30, -10);
  applyEco(s, id, 12);
  addNews(s, "🏭", "Eski zavod modernizatsiya qilindi — endi toza ishlaydi va daromad beradi.", "good");
  s.updatedAt = Date.now();
  return { state: s };
}

/* ───────── kunni yakunlash (simulyatsiya) ───────── */
export type DayReport = {
  income: number;
  recycled: number;
  spawned: number;
  events: News[];
  energy: ReturnType<typeof energy>;
};

function buildable(t: Tile) {
  return !t.b && (t.t === "ground" || t.t === "grass");
}

export function endDay(s0: GameState): { state: GameState; report: DayReport } {
  const s = clone(s0);
  const rand = rng(s.seed + s.day * 7919);
  const before = s.news.length;
  const e = energy(s);
  const deficit = e.deficit > 0;
  let income = 0;
  let recycled = 0;
  let spawned = 0;

  for (const def of DISTRICTS) {
    const d = s.districts[def.id];
    if (!d) continue;
    const delta = new Array(N).fill(0);

    // 1) Ifloslanish manbalari
    d.tiles.forEach((tile, i) => {
      const src = sourceActive(s, tile.t, tile);
      if (src) {
        const [a0, a1, a2] = src.add;
        if (src.water) {
          for (const j of around(i, 2)) if (d.tiles[j].t === "water") delta[j] += dist(i, j) === 1 ? a1 : a2;
          delta[i] += a0;
        } else {
          delta[i] += a0;
          for (const j of around(i, 2)) delta[j] += dist(i, j) === 1 ? a1 : a2;
        }
      }
      if (tile.b) {
        const b = BUILDINGS[tile.b];
        const m = b.daily[0] < 0 ? mult(tile) : 1;
        delta[i] += b.daily[0] * m;
        if (b.daily[1]) for (const j of around(i, 1)) delta[j] += b.daily[1] * m;
        if (tile.b === "filter") for (const j of around(i, 2)) if (d.tiles[j].t === "water") delta[j] -= 6 * mult(tile);
      }
    });

    // 2) Ko‘mir tarmog‘i va tabiiy tiklanish
    const gridDirt = e.grid * 0.04;
    d.tiles.forEach((tile, i) => {
      if (tile.t !== "water") delta[i] += gridDirt;
      delta[i] -= 0.5;
    });

    // 3) Qo‘llash va tarqalish (suv — suv bilan, yer — yer bilan)
    const next = d.tiles.map((t, i) => clamp(t.p + delta[i], 0, 100));
    d.tiles.forEach((t, i) => {
      const same = around(i, 1).filter((j) => Math.abs(colOf(j) - colOf(i)) + Math.abs(rowOf(j) - rowOf(i)) === 1 && (d.tiles[j].t === "water") === (t.t === "water"));
      if (same.length) {
        const avg = same.reduce((a, j) => a + next[j], 0) / same.length;
        t.p = round1(clamp(next[i] + (avg - next[i]) * 0.12, 0, 100));
      } else t.p = round1(next[i]);
    });

    // 4) Chiqindi oqimi
    let produced = 0;
    let sorting = 0;
    let recyclers = 0;
    d.tiles.forEach((t) => {
      if (t.b) produced += BUILDINGS[t.b].waste;
      if (t.b === "sorting") sorting += mult(t);
      if (t.b === "recycle") recyclers += mult(t);
    });
    const pool = produced + d.waste;
    const handled = Math.min(pool, CITY_PICKUP + sorting * 3 + (recyclers ? 2 : 0));
    const sold = recyclers ? Math.min(Math.max(0, handled - CITY_PICKUP) + 2, recyclers * 8) : 0;
    recycled += sold;
    income += sold * 3;
    d.waste = round1(Math.max(0, pool - handled));
    while (d.waste >= TRASH_AT) {
      const free = d.tiles.map((t, i) => (buildable(t) ? i : -1)).filter((i) => i >= 0);
      if (!free.length) break;
      const at = free[Math.floor(rand() * free.length)];
      d.tiles[at].t = "trash";
      d.tiles[at].p = Math.max(d.tiles[at].p, 80);
      d.waste -= TRASH_AT;
      spawned++;
      addNews(s, "🗑️", `${def.name}: chiqindi qayta ishlanmadi — yangi uyum paydo bo‘ldi. Saralash punkti kerak!`, "bad");
    }

    // 5) Daromad
    d.tiles.forEach((t, i) => {
      if (!t.b) return;
      const b = BUILDINGS[t.b];
      if (t.b === "oldhome" || t.b === "ecohome") {
        const h = homeHappiness(s, d, i, deficit);
        income += b.income * mult(t) * clamp(h / 60, 0.5, 1.5) * (deficit ? 0.75 : 1);
      } else income += b.income * mult(t);
    });

    // 6) Maqsad
    const st = districtStats(s, def.id)!;
    if (!d.done && goalMet(st)) {
      d.done = true;
      s.coins += 300;
      applyEco(s, def.id, 150);
      addNews(s, "🌸", `${def.name} gullab-yashnadi! +300 tanga, +150 eko-ball`, "good");
    }
  }

  // 7) Tasodifiy hodisalar
  if (s.sunny > 0) s.sunny -= 1;
  if (rand() < 0.24) {
    const pick = (["dust", "sunny", "volunteers", "grant", "rain"] as EventId[])[Math.floor(rand() * 5)];
    if (pick === "dust") {
      for (const id of ["d1", "d3"] as DistrictId[]) s.districts[id]?.tiles.forEach((t) => t.t !== "water" && (t.p = clamp(t.p + 4, 0, 100)));
      addNews(s, "🌪️", "Changli shamol esdi — havo biroz yomonlashdi. Daraxtlar changni ushlab qoladi.", "bad");
    } else if (pick === "sunny") {
      s.sunny = 2;
      addNews(s, "☀️", "Quyoshli kunlar! 2 kun davomida quyosh panellari 2 barobar ko‘p energiya beradi.", "good");
    } else if (pick === "volunteers") {
      let n = 0;
      for (const d of Object.values(s.districts)) {
        const i = d?.tiles.findIndex((t) => t.t === "trash") ?? -1;
        if (d && i >= 0) {
          d.tiles[i].t = "ground";
          d.tiles[i].p = clamp(d.tiles[i].p - 25, 0, 100);
          n++;
        }
      }
      if (n) addNews(s, "🙌", `Ko‘ngillilar shanbaligi: ${n} ta chiqindi uyumi bepul tozalandi!`, "good");
    } else if (pick === "grant") {
      const best = Math.max(...DISTRICTS.map((d) => districtStats(s, d.id)?.air ?? 0));
      if (best >= 55) {
        s.coins += 80;
        addNews(s, "💶", "Ekologik grant: havoni tozalaganingiz uchun +80 tanga.", "good");
      }
    } else {
      for (const d of Object.values(s.districts)) d?.tiles.forEach((t) => (t.p = clamp(t.p - (t.t === "water" ? 2 : 3), 0, 100)));
      addNews(s, "🌧️", "Yomg‘ir yog‘di — havo tozalandi.", "good");
    }
  }

  income = Math.round(income);
  s.coins += income;
  s.day += 1;
  s.focus = Math.min(maxFocus(s), (s.focus ?? 0) + 2);
  s.quests = makeQuests(s);
  if (deficit) addNews(s, "⚡", `Energiya yetmadi (${e.deficit} birlik) — uylar norozi, daromad kamaydi. Quyosh paneli quring!`, "bad");
  s.updatedAt = Date.now();
  return { state: s, report: { income, recycled, spawned, events: s.news.slice(0, s.news.length - before), energy: e } };
}

/* ───────── tergov ───────── */
export type CaseStatus = { state: "locked" | "available" | "solved"; reason?: string };

export function caseStatus(s: GameState, id: CaseId): CaseStatus {
  const c = CASES.find((x) => x.id === id)!;
  if (solved(s, id)) return { state: "solved" };
  if (!s.districts[c.district]) return { state: "locked", reason: "Mavze hali ochilmagan" };
  const r = c.requires;
  if (r?.case && !solved(s, r.case)) return { state: "locked", reason: `Avval «${CASES.find((x) => x.id === r.case)!.title}» tergovini yeching` };
  const st = districtStats(s, c.district)!;
  if (r?.air && st.air < r.air) return { state: "locked", reason: `${DISTRICTS.find((d) => d.id === c.district)!.name} havosi ${r.air}% bo‘lsin (hozir ${st.air}%)` };
  if (r?.water && (st.water ?? 0) < r.water) return { state: "locked", reason: `Suv sifati ${r.water}% bo‘lsin (hozir ${st.water ?? 0}%)` };
  return { state: "available" };
}

export function stepsFor(s: GameState) {
  const lab = Object.values(s.districts).some((d) => d?.tiles.some((t) => t.b === "lab"));
  return STEPS_PER_CASE + (lab ? 1 : 0);
}

export function investigate(s0: GameState, id: CaseId, spot: number): { state: GameState } | { error: string } {
  if (caseStatus(s0, id).state !== "available") return { error: "Tergov hozir mavjud emas" };
  const c = CASES.find((x) => x.id === id)!;
  if (spot < 0 || spot >= c.spots.length) return { error: "Noto‘g‘ri joy" };
  const cs = s0.cases[id] ?? { found: [], tries: 0, stars: 0, solved: false };
  if (cs.found.includes(spot)) return { error: "Bu joy allaqachon tekshirilgan" };
  if (cs.found.length >= stepsFor(s0)) return { error: "Tergov qadamlari tugadi — xulosa chiqaring" };
  if ((s0.focus ?? 0) < 1) return { error: "Bugungi tergov kuchi tugadi — kunni yakunlang" };
  const s = clone(s0);
  s.focus -= 1;
  s.cases[id] = { ...cs, found: [...cs.found, spot] };
  bump(s, "clue");
  s.updatedAt = Date.now();
  return { state: s };
}

export type Verdict = { correct: boolean; causeOk: boolean; solutionsOk: number; stars: number; reward: number };

export function accuse(s0: GameState, id: CaseId, cause: string, picks: string[]): { state: GameState; verdict: Verdict } | { error: string } {
  if (caseStatus(s0, id).state !== "available") return { error: "Tergov hozir mavjud emas" };
  const c = CASES.find((x) => x.id === id)!;
  const cs = s0.cases[id] ?? { found: [], tries: 0, stars: 0, solved: false };
  if (cs.found.length < 2) return { error: "Kamida 2 ta dalil to‘plang" };
  const unique = Array.from(new Set(picks));
  if (unique.length !== 2 || !unique.every((p) => c.solutions.some((x) => x.id === p))) return { error: "Aynan 2 ta yechim tanlang" };
  const causeOk = cause === c.cause;
  const solutionsOk = unique.filter((p) => c.solutions.find((x) => x.id === p)?.good).length;
  const correct = causeOk && solutionsOk === 2;
  const s = clone(s0);
  if (!correct) {
    s.cases[id] = { ...cs, tries: cs.tries + 1 };
    s.updatedAt = Date.now();
    return { state: s, verdict: { correct, causeOk, solutionsOk, stars: 0, reward: 0 } };
  }
  const stars = cs.tries === 0 ? 3 : cs.tries === 1 ? 2 : 1;
  const reward = Math.round(c.reward * (stars === 3 ? 1 : stars === 2 ? 0.8 : 0.6));
  s.cases[id] = { ...cs, solved: true, stars };
  s.coins += reward;
  applyEco(s, c.district, stars * 40);

  // Xaritadagi muammoni tuzatish
  const fix = FIXES[id] ?? [];
  for (const d of Object.values(s.districts)) {
    d?.tiles.forEach((t, i) => {
      if (!fix.includes(t.t)) return;
      if (t.t === "site" || t.t === "landfill") {
        t.t = "grass";
        polluteAround(d, i, -45, -12);
      } else polluteAround(d, i, -20, -6);
    });
  }
  // Yangi mavze
  for (const def of DISTRICTS) {
    if (def.unlock === id && !s.districts[def.id]) {
      s.districts[def.id] = initDistrict(def.id);
      addNews(s, def.icon, `Yangi hudud ochildi: ${def.name}! ${def.text}`, "good");
    }
  }
  addNews(s, "🔎", `«${c.title}» yechildi! ${"★".repeat(stars)} +${reward} tanga. ${c.unlockText}.`, "good");
  s.updatedAt = Date.now();
  return { state: s, verdict: { correct, causeOk, solutionsOk, stars, reward } };
}

/** Timo maslahati — hozirgi holatga qarab bitta eng muhim qadam */
export function timoTip(s: GameState, id: DistrictId): string {
  const d = s.districts[id];
  const st = districtStats(s, id);
  const e = energy(s);
  if (!d || !st) return "Yangi hududni ochish uchun tergovlarni yeching!";
  const open = CASES.find((c) => c.district === id && caseStatus(s, c.id).state === "available");
  if (e.deficit > 0) return `Energiya ${e.deficit} birlik yetmayapti — uylar yonida quyosh panellari quring.`;
  if (d.waste >= 5) return "Chiqindi yig‘ilib qolyapti! Uylar yoniga saralash punkti qo‘ying, aks holda yangi uyum paydo bo‘ladi.";
  if (open && !s.cases[open.id]?.found.length) return `Yangi tergov kutmoqda: «${open.title}». «Tergov» bo‘limini oching.`;
  if (d.tiles.some((t) => t.t === "trash") && s.coins >= CLEAN_COST) return "Chiqindi uyumini bosing va tozalang — havo darhol yaxshilanadi.";
  if (st.happy < GOAL.happy && st.homes) return "Aholi kayfiyati past. Uylar orasiga bog‘ quring — har bir qo‘shni uy uchun +3 ball!";
  if (st.air < GOAL.air) return "Daraxtlarni bir-biriga yaqin eking: o‘rmon bonus beradi va havoni tezroq tozalaydi.";
  if (e.grid > 0) return `Ko‘mir tarmog‘idan ${e.grid} birlik olyapmiz — u havoni ifloslaydi. Toza energiya qo‘shing.`;
  if (d.done) return "Bu mavze gullab-yashnadi! Boshqa hududlarga e‘tibor bering.";
  return "Ajoyib! Kunni yakunlang va natijani kuzating.";
}

export function totalStars(s: GameState) {
  return Object.values(s.cases).reduce((a, c) => a + (c?.stars ?? 0), 0);
}
