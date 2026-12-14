/**
 * PIXEL OLAMI — xaritalar: sinf ko'chasi (har bir o'quvchiga uy + ferma) va
 * maktab maydoni (bog', issiqxona, ko'l, bozor, politsiya, maydon).
 * Toʻqnashuv (solid) to'ri va A* yo'l topish shu yerda.
 */
import type { Avatar } from "./art";
import { hash } from "./art";

export const G = { grass: 0, path: 1, stone: 2, water: 3, bridge: 4, flowers: 5, soil: 6, sand: 7 } as const;

export type Plot = { slot: number; crop: string | null; golden: boolean; planted_at: string | null; ready_at: string | null; watered: boolean; last_crop?: string | null };
export type Placed = { id: number; item: string; dx: number; dy: number };
export type Resident = {
  id: string; name: string | null; avatar: Avatar; sprite: string | null;
  house: { roof: string; wall: string }; pet: string | null; jailed: boolean; police: boolean; plots: Plot[]; placed: Placed[];
};
export type Title = { kind: string; class_name: string | null; student_id: string; full_name: string | null; xp: number; avatar: Avatar | null; sprite: string | null; impeached_name: string | null };

export type Obj = { kind: string; x: number; y: number; data?: Record<string, unknown> };
export type Spot = { kind: string; tx: number; ty: number; data?: Record<string, unknown> };
export type Lot = {
  owner: string; ox: number; oy: number;
  door: { tx: number; ty: number }; bench: { tx: number; ty: number }; sign: { tx: number; ty: number };
  plots: { slot: number; tx: number; ty: number }[];
  yard: (dx: number, dy: number) => { tx: number; ty: number };
};

export type World = {
  kind: "class" | "school";
  w: number; h: number;
  ground: Uint8Array; solid: Uint8Array;
  objs: Obj[]; spots: Spot[];
  spawn: { tx: number; ty: number };
  lots: Lot[];
  portal: { tx: number; ty: number };
  jail?: { x: number; y: number };
  trash?: { spot: number; tx: number; ty: number }[];
  statues: { tx: number; ty: number; kind: "hokim" | "prezident"; idx: number }[];
};

function blank(kind: World["kind"], w: number, h: number): World {
  return {
    kind, w, h,
    ground: new Uint8Array(w * h), solid: new Uint8Array(w * h),
    objs: [], spots: [], spawn: { tx: 2, ty: 2 }, lots: [], portal: { tx: 1, ty: 1 }, statues: [],
  };
}

function fill(wd: World, x: number, y: number, w: number, h: number, g: number) {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i >= 0 && j >= 0 && i < wd.w && j < wd.h) wd.ground[j * wd.w + i] = g;
}
function block(wd: World, x: number, y: number, w = 1, h = 1) {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i >= 0 && j >= 0 && i < wd.w && j < wd.h) wd.solid[j * wd.w + i] = 1;
}
const at = (wd: World, x: number, y: number) => wd.ground[y * wd.w + x];

function treeAt(wd: World, tx: number, ty: number, kind = "oak", v = 0) {
  wd.objs.push({ kind: "tree", x: tx * 16 - 8, y: ty * 16 - 24, data: { t: kind, v } });
  block(wd, tx, ty);
}

function border(wd: World, top = 1) {
  for (let i = 0; i < wd.w; i += 1) {
    for (let k = 0; k < top; k++) treeAt(wd, i, k, hash(i, k, 9) < 0.3 ? "pine" : "oak", i);
    treeAt(wd, i, wd.h - 1, hash(i, 7, 9) < 0.3 ? "pine" : "oak", i + 3);
  }
  for (let j = top; j < wd.h - 1; j++) {
    treeAt(wd, 0, j, hash(0, j, 9) < 0.4 ? "pine" : "oak", j);
    treeAt(wd, wd.w - 1, j, hash(1, j, 9) < 0.4 ? "pine" : "oak", j + 1);
  }
}

function decorate(wd: World, reserved: Uint8Array, density: number, seed: number) {
  for (let y = 1; y < wd.h - 1; y++)
    for (let x = 1; x < wd.w - 1; x++) {
      const k = y * wd.w + x;
      if (reserved[k] || wd.solid[k] || at(wd, x, y) !== G.grass) continue;
      const r = hash(x, y, seed);
      if (r < density * 0.25) wd.ground[k] = G.flowers;
      else if (r < density * 0.32) {
        wd.objs.push({ kind: "bush", x: x * 16, y: y * 16, data: { v: Math.floor(r * 100) } });
        block(wd, x, y);
      } else if (r < density * 0.35) {
        wd.objs.push({ kind: "rock", x: x * 16, y: y * 16 });
        block(wd, x, y);
      }
    }
}

// ─────────────── SINF KO'CHASI ───────────────
export const LOT_W = 9;
const SQUARE = 12;

export function buildClassWorld(residents: Resident[], meId: string | null): World {
  const perRow = Math.max(3, Math.ceil(residents.length / 2));
  const W = SQUARE + perRow * LOT_W + 2, H = 21;
  const wd = blank("class", W, H);
  const res = new Uint8Array(W * H);
  const reserve = (x: number, y: number, w = 1, h = 1) => {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i < W && j < H) res[j * W + i] = 1;
  };
  border(wd);
  // yo'l
  fill(wd, 1, 9, W - 2, 3, G.path);
  reserve(1, 9, W - 2, 3);
  // maydon
  fill(wd, 1, 5, SQUARE - 1, 11, G.stone);
  reserve(1, 4, SQUARE, 13);
  // hokim haykali
  wd.statues.push({ tx: 6, ty: 6, kind: "hokim", idx: 0 });
  block(wd, 5, 5, 3, 2);
  // portal (maktab maydoniga)
  wd.portal = { tx: 2, ty: 13 };
  wd.objs.push({ kind: "portal", x: 2 * 16 - 8, y: 13 * 16 - 24 });
  block(wd, 1, 13);
  block(wd, 3, 13);
  wd.spots.push({ kind: "portal", tx: 2, ty: 13 });
  // farmonlar taxtasi
  wd.objs.push({ kind: "board", x: 9 * 16, y: 5 * 16 });
  block(wd, 9, 6, 2, 1);
  wd.spots.push({ kind: "board", tx: 9, ty: 7 });
  wd.spots.push({ kind: "board", tx: 10, ty: 7 });
  // chiroqlar va skameykalar
  for (let x = SQUARE + 4; x < W - 2; x += 9) {
    wd.objs.push({ kind: "placed", x: x * 16, y: 8 * 16 - 8, data: { item: "chiroq", lamp: true } });
    wd.objs.push({ kind: "placed", x: (x + 4) * 16, y: 12 * 16 - 8, data: { item: "chiroq", lamp: true } });
  }
  wd.objs.push({ kind: "placed", x: 2 * 16, y: 6 * 16 - 8, data: { item: "skameyka" } });
  wd.objs.push({ kind: "placed", x: 8 * 16, y: 15 * 16 - 8, data: { item: "skameyka" } });
  for (const [x, y] of [[1, 5], [11, 5], [11, 15]]) treeAt(wd, x, y, "fruit", x + y);
  for (const [x, y] of [[4, 8], [8, 8], [4, 12], [8, 12]]) fill(wd, x, y, 1, 1, G.flowers);
  wd.objs.push({ kind: "placed", x: 5 * 16, y: 14 * 16 - 8, data: { item: "gul_tuvak" } });
  wd.objs.push({ kind: "placed", x: 7 * 16, y: 14 * 16 - 8, data: { item: "gul_tuvak" } });
  wd.objs.push({ kind: "placed", x: 2 * 16, y: 15 * 16 - 8, data: { item: "bin" } });
  wd.spots.push({ kind: "bin", tx: 2, ty: 15 });
  // uchastkalar
  residents.forEach((r, i) => {
    const north = i % 2 === 0;
    const ox = SQUARE + Math.floor(i / 2) * LOT_W, oy = north ? 1 : 12;
    const lot: Lot = {
      owner: r.id, ox, oy,
      door: { tx: ox + 2, ty: oy + 3 },
      bench: { tx: ox + 4, ty: oy + 3 },
      sign: { tx: ox, ty: oy + 3 },
      plots: [],
      yard: (dx, dy) => ({ tx: ox + 4 + dx, ty: oy + 1 + dy }),
    };
    reserve(ox, oy, LOT_W, 7);
    // uy
    wd.objs.push({ kind: "house", x: (ox + 1) * 16, y: oy * 16 - 8, data: { owner: r.id, roof: r.house?.roof, wall: r.house?.wall } });
    block(wd, ox + 1, oy, 3, 3);
    wd.spots.push({ kind: "house", tx: ox + 2, ty: oy + 3, data: { owner: r.id } });
    // nom taxtasi
    wd.objs.push({ kind: "placed", x: ox * 16, y: (oy + 3) * 16 - 8, data: { item: "sign", owner: r.id } });
    // skameyka (oflayn o'quvchi shu yerda uxlaydi)
    wd.objs.push({ kind: "placed", x: (ox + 4) * 16, y: (oy + 3) * 16 - 8, data: { item: "skameyka", bench: r.id } });
    // paykallar 3×2
    for (let s = 0; s < 6; s++) {
      const tx = ox + 2 + (s % 3), ty = oy + 4 + Math.floor(s / 3);
      fill(wd, tx, ty, 1, 1, G.soil);
      lot.plots.push({ slot: s, tx, ty });
      wd.spots.push({ kind: "plot", tx, ty, data: { owner: r.id, slot: s } });
    }
    // hovli buyumlari
    for (const pl of r.placed ?? []) {
      const { tx, ty } = lot.yard(pl.dx, pl.dy);
      wd.objs.push({ kind: "placed", x: tx * 16, y: ty * 16 - 8, data: { item: pl.item, lamp: pl.item === "chiroq", owner: r.id, id: pl.id } });
    }
    // to'siq
    for (let x = ox + 1; x <= ox + 5; x++) wd.objs.push({ kind: "fence", x: x * 16, y: (oy + 6) * 16 - 4 });
    block(wd, ox + 1, oy + 6, 5, 1);
    wd.lots.push(lot);
  });
  // bo'sh uchastkalar — bog'
  for (let i = residents.length; i < perRow * 2; i++) {
    const ox = SQUARE + Math.floor(i / 2) * LOT_W, oy = i % 2 === 0 ? 1 : 12;
    treeAt(wd, ox + 2, oy + 2, "fruit", i);
    treeAt(wd, ox + 6, oy + 3, "oak", i);
  }
  decorate(wd, res, 0.5, 3);
  const mine = wd.lots.find((l) => l.owner === meId);
  wd.spawn = mine ? { tx: mine.door.tx, ty: mine.door.ty + 1 } : { tx: 5, ty: 10 };
  return wd;
}

// ─────────────── MAKTAB MAYDONI ───────────────
export const TRASH_SPOTS: [number, number][] = [
  [8, 13], [12, 23], [5, 30], [10, 34], [14, 28], [33, 10], [38, 23], [47, 23], [52, 19], [20, 31], [24, 36], [16, 11],
];
export const HOKIM_SPOTS: [number, number][] = [
  [20, 15], [23, 15], [32, 15], [35, 15], [20, 25], [23, 25], [32, 25], [35, 25], [19, 20], [36, 20],
];

export function buildSchoolWorld(): World {
  const W = 56, H = 40;
  const wd = blank("school", W, H);
  const res = new Uint8Array(W * H);
  const reserve = (x: number, y: number, w = 1, h = 1) => {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i < W && j < H) res[j * W + i] = 1;
  };
  border(wd);
  // yo'llar
  fill(wd, 1, 20, W - 2, 2, G.path);
  reserve(1, 20, W - 2, 2);
  fill(wd, 27, 8, 2, H - 9, G.path);
  reserve(27, 8, 2, H - 9);
  fill(wd, 8, 9, 2, 11, G.path);
  reserve(8, 9, 2, 11);
  fill(wd, 44, 9, 2, 11, G.path);
  reserve(44, 9, 2, 11);
  fill(wd, 8, 22, 2, 5, G.path);
  reserve(8, 22, 2, 5);
  // markaziy maydon
  fill(wd, 18, 13, 20, 15, G.stone);
  reserve(17, 12, 22, 17);
  wd.objs.push({ kind: "fountain", x: 26 * 16 - 8, y: 18 * 16 });
  block(wd, 26, 19, 3, 2);
  // prezident haykali
  wd.statues.push({ tx: 27.5, ty: 14, kind: "prezident", idx: 0 });
  block(wd, 26, 13, 4, 2);
  HOKIM_SPOTS.forEach(([x, y], i) => {
    wd.statues.push({ tx: x, ty: y, kind: "hokim", idx: i });
    block(wd, x - 1, y - 1, 2, 1);
  });
  // maktab binosi
  wd.objs.push({ kind: "building", x: 22 * 16 + 8, y: 2 * 16 - 8, data: { b: "school" } });
  block(wd, 23, 2, 10, 5);
  block(wd, 23, 6, 3, 1);
  block(wd, 30, 6, 3, 1);
  reserve(22, 1, 12, 8);
  wd.spots.push({ kind: "school", tx: 27, ty: 8 });
  wd.spots.push({ kind: "school", tx: 28, ty: 8 });
  // issiqxona
  wd.objs.push({ kind: "building", x: 5 * 16, y: 4 * 16, data: { b: "greenhouse" } });
  block(wd, 5, 5, 6, 3);
  block(wd, 5, 8, 2, 1);
  block(wd, 9, 8, 2, 1);
  reserve(4, 3, 8, 7);
  wd.spots.push({ kind: "greenhouse", tx: 8, ty: 9 });
  // bozor
  [40, 45, 50].forEach((x, i) => {
    wd.objs.push({ kind: "building", x: x * 16 - 8, y: 5 * 16, data: { b: "market" } });
    block(wd, x - 1, 6, 3, 1);
    reserve(x - 1, 4, 4, 5);
    wd.spots.push({ kind: "market", tx: x, ty: 8, data: { i } });
  });
  // politsiya va qamoqxona
  wd.objs.push({ kind: "building", x: 38 * 16, y: 12 * 16 - 8, data: { b: "police" } });
  block(wd, 38, 13, 5, 3);
  block(wd, 38, 16, 1, 1);
  block(wd, 42, 16, 1, 1);
  reserve(37, 11, 7, 7);
  wd.spots.push({ kind: "police", tx: 40, ty: 17 });
  wd.objs.push({ kind: "building", x: 48 * 16, y: 13 * 16 - 8, data: { b: "jail" } });
  block(wd, 48, 13, 4, 3);
  reserve(47, 12, 6, 6);
  wd.jail = { x: 50 * 16, y: 15 * 16 };
  wd.spots.push({ kind: "jail", tx: 50, ty: 16 });
  // ko'l
  for (let y = 27; y <= 37; y++)
    for (let x = 34; x <= 53; x++) {
      const dx = (x - 43.5) / 10, dy = (y - 32) / 5.6;
      if (dx * dx + dy * dy <= 1) {
        fill(wd, x, y, 1, 1, G.water);
        block(wd, x, y);
      } else if (dx * dx + dy * dy <= 1.25 && y < H - 1) fill(wd, x, y, 1, 1, G.sand);
    }
  for (let x = 33; x <= 54; x++) {
    if (at(wd, x, 31) === G.water) {
      fill(wd, x, 31, 1, 2, G.bridge);
      wd.solid[31 * W + x] = 0;
      wd.solid[32 * W + x] = 0;
    }
  }
  for (let y = 26; y <= 38; y++) if (at(wd, 43, y) === G.water) {
    fill(wd, 43, y, 1, 1, G.bridge);
    wd.solid[y * W + 43] = 0;
  }
  fill(wd, 29, 31, 5, 2, G.path);
  reserve(29, 31, 5, 2);
  reserve(33, 25, 22, 14);
  // mevali bog'
  for (let y = 25; y <= 36; y += 3) for (let x = 3; x <= 15; x += 3) if (!(x === 9 && y < 28)) treeAt(wd, x, y, "fruit", x + y);
  reserve(2, 24, 15, 14);
  // qonunlar taxtasi
  wd.objs.push({ kind: "building", x: 14 * 16, y: 16 * 16, data: { b: "board" } });
  block(wd, 14, 17, 2, 1);
  wd.spots.push({ kind: "laws", tx: 14, ty: 18 });
  wd.spots.push({ kind: "laws", tx: 15, ty: 18 });
  reserve(13, 15, 4, 4);
  // portal (sinf ko'chasiga)
  wd.portal = { tx: 4, ty: 19 };
  wd.objs.push({ kind: "portal", x: 4 * 16 - 8, y: 19 * 16 - 24 });
  block(wd, 3, 19);
  block(wd, 5, 19);
  wd.spots.push({ kind: "portal", tx: 4, ty: 19 });
  reserve(2, 16, 5, 4);
  // axlat qutilari
  for (const [x, y] of [[17, 14], [12, 31], [31, 33], [46, 18]]) {
    wd.objs.push({ kind: "placed", x: x * 16, y: y * 16 - 8, data: { item: "bin" } });
    block(wd, x, y);
    wd.spots.push({ kind: "bin", tx: x, ty: y });
    reserve(x - 1, y - 1, 3, 3);
  }
  // chiroqlar, skameykalar
  for (const [x, y] of [[18, 13], [37, 13], [18, 27], [37, 27], [12, 19], [44, 19], [26, 9], [30, 9], [30, 30]])
    wd.objs.push({ kind: "placed", x: x * 16, y: y * 16 - 8, data: { item: "chiroq", lamp: true } });
  for (const [x, y] of [[21, 18], [33, 18], [21, 22], [33, 22], [31, 29]])
    wd.objs.push({ kind: "placed", x: x * 16, y: y * 16 - 8, data: { item: "skameyka" } });
  // chiqindilar joylari
  wd.trash = TRASH_SPOTS.map(([tx, ty], spot) => {
    reserve(tx, ty);
    return { spot, tx, ty };
  });
  for (const t of wd.trash) wd.spots.push({ kind: "trash", tx: t.tx, ty: t.ty, data: { spot: t.spot } });
  decorate(wd, res, 0.55, 11);
  wd.spawn = { tx: 7, ty: 21 };
  return wd;
}

// ─────────────── YO'L TOPISH (A*) ───────────────
export function walkable(wd: World, tx: number, ty: number) {
  return tx >= 0 && ty >= 0 && tx < wd.w && ty < wd.h && !wd.solid[ty * wd.w + tx];
}

export function findPath(wd: World, sx: number, sy: number, gx: number, gy: number, limit = 6000): [number, number][] | null {
  if (!walkable(wd, gx, gy)) {
    // eng yaqin yuriladigan qo'shni
    let best: [number, number] | null = null, bd = 1e9;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!walkable(wd, gx + dx, gy + dy)) continue;
      const d = Math.abs(gx + dx - sx) + Math.abs(gy + dy - sy);
      if (d < bd) { bd = d; best = [gx + dx, gy + dy]; }
    }
    if (!best) return null;
    [gx, gy] = best;
  }
  const W = wd.w, start = sy * W + sx, goal = gy * W + gx;
  if (start === goal) return [];
  const g = new Map<number, number>([[start, 0]]), from = new Map<number, number>();
  // ikkilik uyum (binary heap) — katta ko'chalarda ham tez
  const heap: [number, number][] = [];
  const push = (f: number, k: number) => {
    heap.push([f, k]);
    let i = heap.length - 1;
    while (i > 0) {
      const pi = (i - 1) >> 1;
      if (heap[pi][0] <= heap[i][0]) break;
      [heap[pi], heap[i]] = [heap[i], heap[pi]];
      i = pi;
    }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  push(0, start);
  const closed = new Set<number>();
  const hcost = (k: number) => {
    const dx = Math.abs((k % W) - gx), dy = Math.abs(Math.floor(k / W) - gy);
    return dx + dy + (Math.SQRT2 - 2) * Math.min(dx, dy);
  };
  let n = 0;
  while (heap.length && n++ < limit) {
    const [, cur] = pop();
    if (closed.has(cur)) continue;
    closed.add(cur);
    if (cur === goal) {
      const path: [number, number][] = [];
      let k = goal;
      while (k !== start) {
        path.push([k % W, Math.floor(k / W)]);
        k = from.get(k)!;
      }
      return path.reverse();
    }
    const cx = cur % W, cy = Math.floor(cur / W);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = cx + dx, ny = cy + dy;
      if (!walkable(wd, nx, ny)) continue;
      if (dx && dy && (!walkable(wd, cx + dx, cy) || !walkable(wd, cx, cy + dy))) continue;
      const nk = ny * W + nx, ng = g.get(cur)! + (dx && dy ? Math.SQRT2 : 1);
      if (ng < (g.get(nk) ?? 1e9)) {
        g.set(nk, ng);
        from.set(nk, cur);
        push(ng + hcost(nk), nk);
      }
    }
  }
  return null;
}

// Oyoq qutisi bilan to'qnashuv (piksel koordinatalarida)
export function collides(wd: World, x: number, y: number) {
  const pts = [[x - 5, y - 4], [x + 5, y - 4], [x - 5, y + 1], [x + 5, y + 1]];
  return pts.some(([px, py]) => !walkable(wd, Math.floor(px / 16), Math.floor(py / 16)));
}

// O'sish bosqichi (server vaqti bilan)
export function cropStage(p: Plot, now: number) {
  if (!p.crop || !p.planted_at || !p.ready_at) return -1;
  const a = Date.parse(p.planted_at), b = Date.parse(p.ready_at);
  if (now >= b) return 3;
  const f = (now - a) / Math.max(1, b - a);
  return f < 0.15 ? 0 : f < 0.55 ? 1 : 2;
}

export const CROPS: Record<string, { name: string; seed: number; hours: number; xp: number; coins: number; next: string }> = {
  sabzi: { name: "Sabzi", seed: 3, hours: 4, xp: 8, coins: 5, next: "qulupnay" },
  qulupnay: { name: "Qulupnay", seed: 6, hours: 8, xp: 15, coins: 10, next: "qovoq" },
  qovoq: { name: "Qovoq", seed: 10, hours: 12, xp: 25, coins: 18, next: "sabzi" },
};

export const SHOP: { key: string; name: string; cat: "place" | "upgrade" | "roof" | "wall" | "pet"; price: number; desc: string }[] = [
  { key: "gul_tuvak", name: "Gul tuvak", cat: "place", price: 12, desc: "Hovlingizga rang qo'shadi." },
  { key: "nihol", name: "Daraxt nihol", cat: "place", price: 15, desc: "Kichik daraxt — qushlarni chaqiradi." },
  { key: "ahlat_paqir", name: "Saralash qutisi", cat: "place", price: 20, desc: "Plastik va qog'ozni ajratish uchun." },
  { key: "skameyka", name: "Skameyka", cat: "place", price: 25, desc: "Mehmonlar uchun o'rindiq." },
  { key: "chiroq", name: "Quyosh chirog'i", cat: "place", price: 30, desc: "Kechasi hovlini yoritadi." },
  { key: "qush_uychasi", name: "Qush uychasi", cat: "place", price: 35, desc: "Qushlar ko'proq keladi." },
  { key: "kompost", name: "Kompost qutisi", cat: "upgrade", price: 120, desc: "Hosildan 2× XP (kunlik chegara saqlanadi)." },
  { key: "quyosh", name: "Quyosh paneli + tomchilatib sug'orish", cat: "upgrade", price: 150, desc: "Yangi ekinlar avtomatik sug'oriladi." },
  { key: "roof_red", name: "Qizil tom", cat: "roof", price: 20, desc: "" },
  { key: "roof_blue", name: "Ko'k tom", cat: "roof", price: 20, desc: "" },
  { key: "roof_green", name: "Yashil tom", cat: "roof", price: 20, desc: "" },
  { key: "roof_purple", name: "Binafsha tom", cat: "roof", price: 20, desc: "" },
  { key: "wall_cream", name: "Krem devor", cat: "wall", price: 20, desc: "" },
  { key: "wall_mint", name: "Yalpiz devor", cat: "wall", price: 20, desc: "" },
  { key: "wall_sky", name: "Osmon devor", cat: "wall", price: 20, desc: "" },
  { key: "wall_rose", name: "Pushti devor", cat: "wall", price: 20, desc: "" },
  { key: "pet_mushuk", name: "Mushukcha", cat: "pet", price: 80, desc: "Uyingiz atrofida yuradi." },
  { key: "pet_kuchuk", name: "Kuchukcha", cat: "pet", price: 80, desc: "Sizga ergashadi." },
  { key: "pet_tipratikan", name: "Tipratikan", cat: "pet", price: 120, desc: "Kamyob va yoqimtoy." },
];

export const LAWS: { n: number; title: string; text: string; penalty: string }[] = [
  { n: 1, title: "Odob", text: "Haqorat, so'kinish va noo'rin gaplar taqiqlanadi. Chat filtri ularni o'zi ushlaydi; 3 ta shikoyat olgan xabar yashiriladi.", penalty: "Politsiyaga signal → qamoq (1–15 daqiqa) yoki admin 24 soatlik chat yopishi." },
  { n: 2, title: "Tozalik", text: "Chiqindini yerga tashlamang — axlat qutisiga olib boring.", penalty: "Avtomatik: −5 tanga, −5 XP." },
  { n: 3, title: "Politsiya halolligi", text: "Politsiya faqat tizim qayd etgan dalil bo'yicha ish ko'radi. O'zini yoki do'stini himoya qilish taqiqlanadi.", penalty: "Noto'g'ri qamash bekor qilinadi; 2 ta xato — nishon olib qo'yiladi." },
  { n: 4, title: "Halol o'yin", text: "Bir nechta akkaunt, boshqaning qurilmasidan o'ynash yoki XP «boost» qilish taqiqlanadi.", penalty: "Haftalik XP nolga tushiriladi (saylovda hisobga olinmaydi)." },
  { n: 5, title: "Shaxsiy xavfsizlik", text: "Telefon raqam, manzil, havola va @username yozib bo'lmaydi — tizim o'zi bloklaydi.", penalty: "Xabar yuborilmaydi." },
  { n: 6, title: "Hurmat", text: "Boshqaning fermasi va uyi daxlsiz: faqat sug'orib yordam berish mumkin. Yo'l to'sish imkonsiz — o'yinchilar bir-biridan o'tib ketadi.", penalty: "Texnik jihatdan imkonsiz." },
  { n: 7, title: "Haqiqiy avatar", text: "Rasmli avatar uchun faqat o'z rasmingizni qo'ying. Har bir rasmni Eco Team tasdiqlaydi.", penalty: "Rasm rad etiladi va ogohlantirish yoziladi." },
];

export function level(xp: number) {
  // 0, 100, 250, 450, 700 … (har daraja +50 qo'shimcha)
  let lv = 1, need = 100, acc = 0;
  while (xp >= acc + need) {
    acc += need;
    need += 50;
    lv++;
  }
  return { lv, into: xp - acc, need };
}
