/**
 * PIXEL OLAMI — o'yin dvigateli (Canvas 2D).
 * Dunyo 1× pikselda alohida "ko'rinish" canvas'iga chiziladi va butun songa kattalashtiriladi —
 * shuning uchun grafika aniq, xira emas. Matnlar (ismlar, pufakchalar) ekran o'lchamida.
 */
import * as A from "./art";
import { collides, cropStage, findPath, G, type Obj, type Resident, type Spot, type Title, type World } from "./world";
import { sfx } from "./sfx";

export type Me = { id: string; name: string; avatar: A.Avatar; sprite: string | null; police: boolean };
type Peer = { id: string; name: string; avatar: A.Avatar; sprite: string | null; police: boolean; x: number; y: number; rx: number; ry: number; d: A.Dir; m: boolean; seen: number; fall?: number };
type Particle = { x: number; y: number; vx: number; vy: number; life: number; max: number; kind: "dust" | "ripple" | "spark" | "drop" | "leaf" | "text" | "heart" | "smoke" | "fall" | "print" | "petal" | "fly" | "item" | "glint"; text?: string; color?: string; img?: CanvasImageSource };
type Critter = { kind: string; x: number; y: number; tx: number; ty: number; vx: number; vy: number; t: number; flee: number; home?: { x: number; y: number } };
type Bubble = { text: string; until: number };

export type GameOpts = {
  spectator?: boolean;
  onNear?: (s: Spot | null) => void;
  onInteract?: (s: Spot) => void;
  onPortal?: () => void;
  onMove?: (x: number, y: number, d: number, moving: boolean) => void;
  onTapPeer?: (id: string) => void;
  onPlace?: (dx: number, dy: number) => void;
  /** Boshqalarga ham ko'rinadigan effekt (masalan, yiqilish) */
  onEffect?: (k: string, d?: number) => void;
};

export type WorldData = {
  residents?: Resident[];
  hokim?: Title | null;
  hokims?: Title[];
  prezident?: Title | null;
  picked?: number[];
  jailedIds?: string[];
  eco?: number;
  rain?: boolean;
  festival?: boolean;
};

const SPEED = 66; // piksel/soniya

export class Game {
  private ctx: CanvasRenderingContext2D;
  private view: HTMLCanvasElement;
  private vctx: CanvasRenderingContext2D;
  private light: HTMLCanvasElement;
  private lctx: CanvasRenderingContext2D;
  private groundCache: HTMLCanvasElement | null = null;
  private raf = 0;
  private last = 0;
  private t = 0;
  private scale = 3;
  private vw = 0;
  private vh = 0;
  private cam = { x: 0, y: 0 };
  private dragging: { x: number; y: number; cx: number; cy: number; moved: boolean } | null = null;
  world: World | null = null;
  data: WorldData = {};
  me: (Me & { x: number; y: number; d: A.Dir; moving: boolean; path: [number, number][]; then?: Spot | null; frozen?: boolean; fall?: number; moveT?: number }) | null = null;
  private peers = new Map<string, Peer>();
  private online = new Set<string>();
  private bubbles = new Map<string, Bubble>();
  private parts: Particle[] = [];
  private critters: Critter[] = [];
  private keys = new Set<string>();
  private pad = { x: 0, y: 0 };
  private nearSpot: Spot | null = null;
  private sendT = 0;
  private wasMoving = false;
  private dustT = 0;
  private ambT = 0;
  private portalCd = 0;
  private stuckT = 0;
  private obst = new Map<number, { kind: string; o?: Obj }>();
  private shakes = new Map<Obj, number>();
  private quake = 0;
  private bumpCd = 0;
  private idleT = 0;
  private petCd = 0;
  private padT = 0;
  private stepSide = 1;
  private reduced = typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  private clouds = [0, 1, 2, 3].map((i) => ({ x: i * 230 + Math.random() * 80, y: Math.random() * 400, r: 50 + Math.random() * 40 }));
  private zoom = 0;
  private baseScale = 3;
  private touches = new Map<number, { x: number; y: number }>();
  private pinch = 0;
  onZoom?: (level: number, min: number, max: number) => void;
  private vig: { w: number; h: number; g: CanvasGradient } | null = null;
  private placing = false;
  private target: { tx: number; ty: number; t: number } | null = null;
  private serverOffset = 0;
  private quiet = false;
  private destroyed = false;
  private onKeyDown = (e: KeyboardEvent) => this.key(e, true);
  private onKeyUp = (e: KeyboardEvent) => this.key(e, false);
  private ro: ResizeObserver;

  constructor(private canvas: HTMLCanvasElement, private opts: GameOpts = {}) {
    this.ctx = canvas.getContext("2d")!;
    this.view = document.createElement("canvas");
    this.vctx = this.view.getContext("2d")!;
    this.light = document.createElement("canvas");
    this.lctx = this.light.getContext("2d")!;
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    canvas.addEventListener("pointerdown", this.pDown);
    canvas.addEventListener("pointermove", this.pMove);
    canvas.addEventListener("pointerup", this.pUp);
    canvas.addEventListener("pointercancel", (e) => {
      this.dragging = null;
      this.touches.delete(e.pointerId);
    });
    canvas.addEventListener("wheel", this.onWheel, { passive: false });
    try {
      const z = Number(localStorage.getItem("pixel-zoom"));
      if (Number.isFinite(z)) this.zoom = Math.max(-6, Math.min(6, Math.round(z)));
    } catch {
      /* e'tiborsiz */
    }
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    this.resize();
    this.raf = requestAnimationFrame(this.loop);
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    this.canvas.removeEventListener("pointerdown", this.pDown);
    this.canvas.removeEventListener("pointermove", this.pMove);
    this.canvas.removeEventListener("pointerup", this.pUp);
    this.canvas.removeEventListener("wheel", this.onWheel);
    this.ro.disconnect();
  }

  // ─────────────── TASHQI API ───────────────
  setServerTime(iso: string) {
    const s = Date.parse(iso);
    if (Number.isFinite(s)) this.serverOffset = s - Date.now();
  }
  now() {
    return Date.now() + this.serverOffset;
  }
  setQuiet(q: boolean) {
    this.quiet = q;
  }

  setWorld(w: World, keepPos = false) {
    const prev = this.world;
    this.world = w;
    this.buildObstacles();
    this.groundCache = null;
    if (this.me && (!keepPos || !prev || prev.kind !== w.kind)) {
      this.me.x = w.spawn.tx * 16 + 8;
      this.me.y = w.spawn.ty * 16 + 12;
      this.me.path = [];
      this.cam.x = this.me.x - this.vw / 2;
      this.cam.y = this.me.y - this.vh / 2;
    } else if (!this.me && (!prev || prev.kind !== w.kind)) {
      this.cam.x = w.spawn.tx * 16 - this.vw / 2;
      this.cam.y = w.spawn.ty * 16 - this.vh / 2;
    }
    if (!prev || prev.kind !== w.kind) {
      this.peers.clear();
      this.critters = [];
      this.parts = [];
    }
  }

  private buildObstacles() {
    const w = this.world!;
    const m = new Map<number, { kind: string; o?: Obj }>();
    const put = (tx: number, ty: number, kind: string, o?: Obj) => tx >= 0 && ty >= 0 && tx < w.w && ty < w.h && m.set(ty * w.w + tx, { kind, o });
    for (const o of w.objs) {
      if (o.kind === "tree") put(Math.round((o.x + 8) / 16), Math.round((o.y + 24) / 16), "tree", o);
      else if (o.kind === "bush") put(Math.round(o.x / 16), Math.round(o.y / 16), "bush", o);
      else if (o.kind === "rock") put(Math.round(o.x / 16), Math.round(o.y / 16), "rock", o);
      else if (o.kind === "fence") put(Math.round(o.x / 16), Math.round((o.y + 4) / 16), "fence", o);
    }
    for (let i = 0; i < w.ground.length; i++) if (w.ground[i] === G.water && !m.has(i)) m.set(i, { kind: "water" });
    this.obst = m;
  }

  setData(d: WorldData) {
    const ecoChanged = d.eco !== this.data.eco || !this.critters.length;
    this.data = d;
    if (ecoChanged) this.spawnCritters();
  }

  setMe(m: Me | null) {
    if (!m) {
      this.me = null;
      return;
    }
    if (this.me) Object.assign(this.me, m);
    else {
      const w = this.world;
      this.me = { ...m, x: (w?.spawn.tx ?? 2) * 16 + 8, y: (w?.spawn.ty ?? 2) * 16 + 12, d: 0, moving: false, path: [] };
    }
  }

  freezeAt(x: number, y: number) {
    if (!this.me) return;
    this.me.x = x;
    this.me.y = y;
    this.me.frozen = true;
    this.me.path = [];
  }
  unfreeze() {
    if (this.me) this.me.frozen = false;
  }

  setOnline(ids: string[], info: (id: string) => { name: string; avatar: A.Avatar; sprite: string | null; police: boolean } | null) {
    this.online = new Set(ids);
    for (const id of ids) {
      if (id === this.me?.id) continue;
      const i = info(id);
      const p = this.peers.get(id);
      if (p && i) Object.assign(p, i);
      else if (!p && i) {
        const s = this.world?.lots.find((l) => l.owner === id);
        const x = s ? s.door.tx * 16 + 8 : (this.world?.spawn.tx ?? 2) * 16 + 8, y = s ? (s.door.ty + 1) * 16 : (this.world?.spawn.ty ?? 2) * 16 + 12;
        this.peers.set(id, { id, ...i, x, y, rx: x, ry: y, d: 0, m: false, seen: performance.now() });
      }
    }
    for (const id of [...this.peers.keys()]) if (!this.online.has(id)) this.peers.delete(id);
  }

  peerPos(id: string, x: number, y: number, d: number, m: boolean) {
    const p = this.peers.get(id);
    if (!p || !this.world) return;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const nx = Math.max(0, Math.min(this.world.w * 16, x)), ny = Math.max(0, Math.min(this.world.h * 16, y));
    // tezlik chegarasi: teleportga o'xshash sakrashlarni silliq qilamiz
    const dt = Math.max(0.05, (performance.now() - p.seen) / 1000);
    const dist = Math.hypot(nx - p.x, ny - p.y);
    if (dist > SPEED * 3 * dt + 48) {
      p.rx = nx;
      p.ry = ny;
    }
    p.x = nx;
    p.y = ny;
    p.d = ((d | 0) & 3) as A.Dir;
    p.m = !!m;
    p.seen = performance.now();
  }

  say(id: string, text: string) {
    this.bubbles.set(id, { text, until: performance.now() + 5500 });
  }

  fx(kind: string, tx: number, ty: number, text?: string) {
    const x = tx * 16 + 8, y = ty * 16 + 8;
    if (kind === "water") for (let i = 0; i < 10; i++) this.parts.push({ x: x + (Math.random() - 0.5) * 10, y: y - 10, vx: (Math.random() - 0.5) * 20, vy: 20 + Math.random() * 30, life: 0, max: 0.6, kind: "drop" });
    if (kind === "harvest" || kind === "plant" || kind === "spark") for (let i = 0; i < 12; i++) this.parts.push({ x, y, vx: (Math.random() - 0.5) * 60, vy: -30 - Math.random() * 40, life: 0, max: 0.8, kind: kind === "plant" ? "leaf" : "spark", color: kind === "harvest" ? "#f5c542" : "#7fd65a" });
    if (kind === "heart") this.parts.push({ x, y: y - 20, vx: 0, vy: -14, life: 0, max: 1.4, kind: "heart" });
    if (text) this.parts.push({ x, y: y - 14, vx: 0, vy: -18, life: 0, max: 1.6, kind: "text", text, color: kind === "bad" ? "#c8402a" : "#1f7a45" });
  }

  /** Boshqa o'yinchi yiqildi (tarmoqdan) */
  peerTrip(id: string, d?: number) {
    const p = this.peers.get(id);
    if (!p) return;
    p.fall = performance.now();
    if (d !== undefined) p.d = ((d | 0) & 3) as A.Dir;
    this.burst(p.rx, p.ry, 8, "dust");
    if (Math.hypot((this.me?.x ?? 0) - p.rx, (this.me?.y ?? 0) - p.ry) < 160) sfx.trip();
  }

  /** O'zi yiqilish: toshga qoqilganda */
  private trip() {
    const me = this.me!;
    me.fall = performance.now();
    me.path = [];
    this.target = null;
    this.burst(me.x, me.y, 10, "dust");
    this.parts.push({ x: me.x, y: me.y - 30, vx: 0, vy: -14, life: 0, max: 1.3, kind: "text", text: ["Voy!", "Uh!", "Oyog'im!", "Ehtiyot bo'l!"][Math.floor(Math.random() * 4)], color: "#c8402a" });
    if (!this.reduced) this.quake = 0.3;
    sfx.trip();
    this.opts.onEffect?.("trip", me.d);
  }

  private burst(x: number, y: number, n: number, kind: "dust" | "leaf" | "spark", color?: string) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = 15 + Math.random() * 30;
      this.parts.push({ x: x + Math.cos(a) * 3, y: y - 2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.5 - (kind === "dust" ? 6 : 20), life: 0, max: 0.5 + Math.random() * 0.4, kind, color });
    }
  }

  /** Unvon egalari: Prezident, Hokim, Politsiya */
  private titles = new Map<string, "prezident" | "hokim">();
  setTitles(list: { kind: string; student_id: string }[]) {
    this.titles.clear();
    for (const t of list) if (t.kind === "hokim" && !this.titles.has(t.student_id)) this.titles.set(t.student_id, "hokim");
    for (const t of list) if (t.kind === "prezident") this.titles.set(t.student_id, "prezident");
  }

  /** Maxsus kiyim: Prezident — toj va qizil plash, Hokim — do'ppi va yashil lenta, Politsiya — furajka */
  private costume(v: CanvasRenderingContext2D, role: string, X: number, Y: number, b: number, d: A.Dir, layer: "back" | "front") {
    const p = (x: number, y: number, w: number, h: number, c: string) => {
      v.fillStyle = c;
      v.fillRect(X + x, Y + y, w, h);
    };
    const hy = 1 + b, ty = 12 + b;
    const side = d === 2 || d === 3, flip = d === 3;
    const sx = (x: number, w = 1) => (flip ? 16 - x - w : x);
    if (role === "prezident") {
      const R = "#b8241c", RD = "#7e140f", G = "#f5c542", GD = "#c9921a";
      if (layer === "back") {
        // plash tana orqasida
        if (side) {
          p(sx(9, 4), ty, 4, 9, R);
          p(sx(12), ty + 1, 1, 8, RD);
          p(sx(9, 4), ty + 8, 4, 1, G);
        } else {
          p(2, ty, 2, 9, R);
          p(12, ty, 2, 9, RD);
          p(2, ty + 8, 2, 1, G);
          p(12, ty + 8, 2, 1, G);
        }
        return;
      }
      if (d === 1) {
        p(3, ty, 10, 9, R);
        p(10, ty, 3, 9, RD);
        p(3, ty + 8, 10, 1, G);
        p(5, ty + 1, 1, 6, "#d8443a");
      } else if (!side) {
        // oltin lenta
        for (let i = 0; i < 5; i++) p(5 + i, ty + i, 1, 1, i % 2 ? GD : G);
        p(8, ty + 1, 1, 1, G);
      }
      // toj
      p(4, hy - 2, 8, 2, G);
      p(4, hy - 1, 8, 1, GD);
      p(4, hy - 4, 1, 2, G);
      p(7, hy - 5, 2, 3, G);
      p(11, hy - 4, 1, 2, G);
      p(7, hy - 2, 2, 1, "#e2412f");
      p(5, hy - 2, 1, 1, "#4f8ad8");
      p(10, hy - 2, 1, 1, "#4f8ad8");
      p(7, hy - 5, 1, 1, "#fff6c8");
    } else if (role === "hokim") {
      if (layer === "back") return;
      // do'ppi (o'zbek bosh kiyimi): qora, oq naqshli
      const K = "#1c1a20", W = "#f2efe6";
      p(4, hy - 2, 8, 3, K);
      p(5, hy - 3, 6, 1, K);
      p(5, hy - 1, 1, 1, W);
      p(8, hy - 1, 1, 1, W);
      p(10, hy - 1, 1, 1, W);
      p(6, hy - 2, 1, 1, W);
      p(9, hy - 2, 1, 1, W);
      p(4, hy, 8, 1, "#3a3640");
      if (!side && d !== 1) {
        for (let i = 0; i < 5; i++) p(5 + i, ty + i, 1, 1, i % 2 ? "#1f6636" : "#3fbf6a");
        p(9, ty + 1, 2, 2, "#f5c542");
      }
    } else if (role === "police") {
      if (layer === "back") return;
      const B = "#1f3f86", BD = "#142a5c";
      p(3, hy - 2, 10, 3, B);
      p(4, hy - 3, 8, 1, B);
      p(3, hy, 10, 1, BD);
      if (side) p(sx(1, 4), hy + 1, 4, 1, "#0d1a3a");
      else if (d === 0) p(4, hy + 1, 8, 1, "#0d1a3a");
      if (d !== 1) {
        p(7, hy - 2, 2, 2, "#f5c542");
        if (!side) p(10, ty + 1, 1, 2, "#f5c542");
      }
    }
  }

  /** Yangi daraja: rangli mushaklar */
  celebrate(text = "Yangi daraja!") {
    const me = this.me;
    if (!me) return;
    const cols = ["#f5c542", "#f08bb4", "#7fd65a", "#9fc2ff", "#ff9a5a", "#ffffff"];
    for (let k = 0; k < 3; k++)
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * Math.PI * 2, sp = 40 + k * 22;
        this.parts.push({ x: me.x, y: me.y - 14 - k * 6, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30, life: -k * 0.15, max: 1.2, kind: "spark", color: cols[(i + k) % cols.length] });
      }
    this.parts.push({ x: me.x, y: me.y - 34, vx: 0, vy: -10, life: 0, max: 2.2, kind: "text", text: `⭐ ${text}`, color: "#1f7a45" });
    sfx.reward();
  }

  /** Hosil yoki buyum yuqoriga sakrab chiqadi */
  pop(img: CanvasImageSource, tx: number, ty: number) {
    this.parts.push({ x: tx * 16 + 8, y: ty * 16 + 6, vx: (Math.random() - 0.5) * 20, vy: -70, life: 0, max: 1.1, kind: "item", img });
  }

  emote(id: string) {
    const p = id === this.me?.id ? { x: this.me.x, y: this.me.y } : this.peers.get(id) ? { x: this.peers.get(id)!.rx, y: this.peers.get(id)!.ry } : null;
    if (p) this.parts.push({ x: p.x, y: p.y - 30, vx: 0, vy: -14, life: 0, max: 1.4, kind: "heart" });
  }

  setPad(x: number, y: number) {
    this.pad.x = x;
    this.pad.y = y;
    if ((x || y) && this.me) this.me.path = [];
  }

  setPlacing(on: boolean) {
    this.placing = on;
  }

  walkTo(tx: number, ty: number, then: Spot | null = null) {
    if (!this.me || !this.world || this.me.frozen) return;
    const sx = Math.floor(this.me.x / 16), sy = Math.floor((this.me.y - 2) / 16);
    const p = findPath(this.world, sx, sy, tx, ty);
    if (p) {
      this.me.path = p;
      this.me.then = then;
      this.target = { tx, ty, t: performance.now() };
      if (!p.length && then) this.opts.onInteract?.(then);
    }
  }

  /** Paykalning hozirgi holati: "empty" | "grow" | "water" | "ready" */
  plotState(owner: string, slot: number): string {
    const r = this.data.residents?.find((x) => x.id === owner);
    const p = r?.plots?.find((q) => q.slot === slot);
    if (!p?.crop) return "empty";
    const st = cropStage(p, this.now());
    if (st === 3) return "ready";
    return p.watered || this.data.rain ? "grow" : "water";
  }

  interact() {
    if (this.nearSpot) this.opts.onInteract?.(this.nearSpot);
  }

  centerOn(tx: number, ty: number) {
    this.cam.x = tx * 16 - this.vw / 2;
    this.cam.y = ty * 16 - this.vh / 2;
  }

  // ─────────────── KIRITISH ───────────────
  private key(e: KeyboardEvent, down: boolean) {
    const el = e.target as HTMLElement | null;
    if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
    const k = e.key.toLowerCase();
    if (k === "shift") {
      if (down) this.keys.add(k);
      else this.keys.delete(k);
    }
    if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) {
      e.preventDefault();
      if (down) {
        this.keys.add(k);
        if (this.me) this.me.path = [];
      } else this.keys.delete(k);
    }
    if (down && (k === "+" || k === "=")) this.zoomBy(1);
    if (down && (k === "-" || k === "_")) this.zoomBy(-1);
    if (down && (k === "e" || k === " " || k === "enter")) {
      if (k === " ") e.preventDefault();
      this.interact();
    }
  }

  private toWorld(ev: PointerEvent) {
    const r = this.canvas.getBoundingClientRect();
    const sx = ((ev.clientX - r.left) / r.width) * this.canvas.width, sy = ((ev.clientY - r.top) / r.height) * this.canvas.height;
    return { x: sx / this.scale + this.cam.x, y: sy / this.scale + this.cam.y, sx, sy };
  }

  private pDown = (ev: PointerEvent) => {
    this.touches.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (this.touches.size === 2) {
      const [a, b] = [...this.touches.values()];
      this.pinch = Math.hypot(a.x - b.x, a.y - b.y);
      if (this.dragging) this.dragging.moved = true; // ikki barmoq — bosish emas
      return;
    }
    const p = this.toWorld(ev);
    this.dragging = { x: p.sx, y: p.sy, cx: this.cam.x, cy: this.cam.y, moved: false };
    this.canvas.setPointerCapture?.(ev.pointerId);
  };
  private pMove = (ev: PointerEvent) => {
    if (this.touches.has(ev.pointerId)) this.touches.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (this.touches.size === 2) {
      const [a, b] = [...this.touches.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (Math.abs(dist - this.pinch) > 60) {
        this.zoomBy(dist > this.pinch ? 1 : -1);
        this.pinch = dist;
      }
      return;
    }
    if (!this.dragging) return;
    const p = this.toWorld(ev);
    const dx = p.sx - this.dragging.x, dy = p.sy - this.dragging.y;
    if (Math.hypot(dx, dy) > 12) this.dragging.moved = true;
    if (this.dragging.moved && !this.me) {
      this.cam.x = this.dragging.cx - dx / this.scale;
      this.cam.y = this.dragging.cy - dy / this.scale;
    }
  };
  private pUp = (ev: PointerEvent) => {
    const multi = this.touches.size > 1;
    this.touches.delete(ev.pointerId);
    if (multi) {
      this.dragging = null;
      return;
    }
    const d = this.dragging;
    this.dragging = null;
    if (!d || d.moved || !this.world) return;
    const p = this.toWorld(ev);
    const tx = Math.floor(p.x / 16), ty = Math.floor(p.y / 16);
    if (this.placing && this.me) {
      const lot = this.world.lots.find((l) => l.owner === this.me!.id);
      if (lot) for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 5; dx++) {
        const c = lot.yard(dx, dy);
        if (c.tx === tx && c.ty === ty) {
          this.opts.onPlace?.(dx, dy);
          return;
        }
      }
      return;
    }
    // o'yinchiga bosildi?
    for (const pr of this.peers.values()) {
      if (Math.abs(p.x - pr.rx) < 8 && p.y > pr.ry - 24 && p.y < pr.ry + 2) {
        this.opts.onTapPeer?.(pr.id);
        return;
      }
    }
    if (!this.me) return;
    const spot = this.world.spots.find((s) => s.tx === tx && s.ty === ty) ?? this.world.spots.find((s) => s.kind === "house" && Math.abs(s.tx - tx) <= 1 && ty >= s.ty - 3 && ty < s.ty);
    if (spot) {
      const near = Math.hypot(this.me.x - (spot.tx * 16 + 8), this.me.y - (spot.ty * 16 + 8)) < 26;
      if (near) this.opts.onInteract?.(spot);
      else this.walkTo(spot.tx, spot.kind === "plot" || spot.kind === "trash" || spot.kind === "portal" ? spot.ty : spot.ty, spot.kind === "portal" ? null : spot);
      return;
    }
    this.walkTo(tx, ty);
  };

  // ─────────────── O'LCHAM ───────────────
  private resize() {
    const r = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.max(1, Math.round(r.width * dpr)), H = Math.max(1, Math.round(r.height * dpr));
    this.canvas.width = W;
    this.canvas.height = H;
    // Eni ham, bo'yi ham hisobga olinadi — keng ekranda ham juda yaqin bo'lib qolmaydi
    const tw = r.width < 520 ? 11 : r.width < 900 ? 15 : 22, th = r.height < 560 ? 9 : 13;
    this.baseScale = Math.max(1, Math.min(Math.floor(W / (tw * 16)), Math.floor(H / (th * 16))));
    this.scale = Math.max(1, Math.min(10, this.baseScale + this.zoom));
    this.vw = Math.ceil(W / this.scale);
    this.vh = Math.ceil(H / this.scale);
    this.view.width = this.vw;
    this.view.height = this.vh;
    this.light.width = this.vw;
    this.light.height = this.vh;
    this.ctx.imageSmoothingEnabled = false;
    this.vctx.imageSmoothingEnabled = false;
    this.onZoom?.(this.scale, 1, 10);
  }

  // ─────────────── YAQINLASHTIRISH / UZOQLASHTIRISH ───────────────
  setZoom(z: number) {
    const target = Math.max(1, Math.min(10, this.baseScale + Math.round(z)));
    this.zoom = target - this.baseScale;
    const cx = this.cam.x + this.vw / 2, cy = this.cam.y + this.vh / 2;
    this.resize();
    this.cam.x = cx - this.vw / 2;
    this.cam.y = cy - this.vh / 2;
    try {
      localStorage.setItem("pixel-zoom", String(this.zoom));
    } catch {
      /* e'tiborsiz */
    }
  }
  zoomBy(d: number) {
    this.setZoom(this.zoom + d);
  }
  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    if (Math.abs(e.deltaY) < 4) return;
    const now = performance.now();
    if (now - this.wheelT < 120) return;
    this.wheelT = now;
    this.zoomBy(e.deltaY < 0 ? 1 : -1);
  };
  private wheelT = 0;

  // ─────────────── TABIAT ───────────────
  private spawnCritters() {
    const w = this.world;
    if (!w) return;
    const eco = this.data.eco ?? 0;
    const list: Critter[] = [];
    const rnd = (k: string) => {
      for (let i = 0; i < 40; i++) {
        const tx = 2 + Math.floor(Math.random() * (w.w - 4)), ty = 2 + Math.floor(Math.random() * (w.h - 4));
        const g = w.ground[ty * w.w + tx];
        const okWater = k === "duck";
        if (okWater ? g === G.water : !w.solid[ty * w.w + tx] && g !== G.water) return { x: tx * 16 + 8, y: ty * 16 + 8 };
      }
      return { x: w.spawn.tx * 16, y: w.spawn.ty * 16 };
    };
    const add = (k: string, n: number) => {
      for (let i = 0; i < n; i++) {
        const p = rnd(k);
        list.push({ kind: k, x: p.x, y: p.y, tx: p.x, ty: p.y, vx: 0, vy: 0, t: Math.random() * 3, flee: 0, home: p });
      }
    };
    const s = w.kind === "school" ? 3 : 1;
    add("butterfly", 3 + Math.min(5, Math.floor(eco / (120 * s))));
    if (eco >= 150 * s) add("bird", 2 + Math.min(4, Math.floor(eco / (300 * s))));
    if (eco >= 400 * s) add("rabbit", 2);
    if (w.kind === "school" && eco >= 500) add("duck", 3 + Math.min(3, Math.floor(eco / 1500)));
    if (eco >= 800 * s) add("fox", 1);
    if (w.kind === "school" && eco >= 2500) {
      const pd = { x: 36 * 16, y: 29 * 16 };
      list.push({ kind: "heron", x: pd.x, y: pd.y, tx: pd.x, ty: pd.y, vx: 0, vy: 0, t: 0, flee: 0, home: pd });
    }
    this.critters = list;
  }

  private updateCritters(dt: number) {
    const w = this.world!;
    for (const c of this.critters) {
      c.t -= dt;
      const near = this.me && Math.hypot(this.me.x - c.x, this.me.y - c.y) < 28;
      if (near && (c.kind === "bird" || c.kind === "rabbit" || c.kind === "fox")) {
        c.flee = 1.2;
        const a = Math.atan2(c.y - this.me!.y, c.x - this.me!.x);
        c.tx = c.x + Math.cos(a) * 60;
        c.ty = c.y + Math.sin(a) * 60;
      }
      if (c.kind === "butterfly" && this.me && this.idleT > 4 && Math.hypot(this.me.x - c.x, this.me.y - c.y) < 90) {
        c.tx = this.me.x + 3;
        c.ty = this.me.y - 18;
        c.t = 1;
      } else if (c.t <= 0) {
        c.t = 1 + Math.random() * 3;
        const r = c.kind === "butterfly" ? 40 : c.kind === "duck" ? 50 : 70;
        c.tx = (c.home?.x ?? c.x) + (Math.random() - 0.5) * r * 2;
        c.ty = (c.home?.y ?? c.y) + (Math.random() - 0.5) * r * 2;
      }
      const sp = c.kind === "butterfly" ? 22 : c.kind === "bird" ? (c.flee > 0 ? 90 : 18) : c.kind === "rabbit" ? (c.flee > 0 ? 70 : 20) : c.kind === "duck" ? 10 : c.kind === "heron" ? 4 : 26;
      const dx = c.tx - c.x, dy = c.ty - c.y, d = Math.hypot(dx, dy);
      c.flee = Math.max(0, c.flee - dt);
      if (d > 1) {
        const nx = c.x + (dx / d) * sp * dt;
        let ny = c.y + (dy / d) * sp * dt;
        if (c.kind === "butterfly") ny += Math.sin(this.t * 6 + c.x) * 0.6;
        const tx = Math.floor(nx / 16), ty = Math.floor(ny / 16);
        const g = w.ground[ty * w.w + tx];
        const ok = c.kind === "butterfly" || (c.kind === "bird" && c.flee > 0) ? tx > 0 && ty > 0 && tx < w.w - 1 && ty < w.h - 1 : c.kind === "duck" ? g === G.water : !w.solid[ty * w.w + tx];
        if (ok) {
          c.vx = nx - c.x;
          c.x = nx;
          c.y = ny;
        } else c.t = 0;
      }
    }
  }

  // ─────────────── ASOSIY SIKL ───────────────
  private loop = (ts: number) => {
    if (this.destroyed) return;
    const dt = Math.min(0.05, (ts - (this.last || ts)) / 1000);
    this.last = ts;
    this.t += dt;
    if (this.world) {
      this.update(dt);
      this.render();
    }
    this.raf = requestAnimationFrame(this.loop);
  };

  private update(dt: number) {
    const w = this.world!;
    const me = this.me;
    if (me) {
      let vx = 0, vy = 0;
      const falling = me.fall !== undefined && performance.now() - me.fall < 1150;
      if (!falling) me.fall = undefined;
      if (!me.frozen && !falling) {
        if (this.keys.has("a") || this.keys.has("arrowleft")) vx -= 1;
        if (this.keys.has("d") || this.keys.has("arrowright")) vx += 1;
        if (this.keys.has("w") || this.keys.has("arrowup")) vy -= 1;
        if (this.keys.has("s") || this.keys.has("arrowdown")) vy += 1;
        vx += this.pad.x;
        vy += this.pad.y;
        if (!vx && !vy && me.path.length) {
          const [nx, ny] = me.path[0];
          const gx = nx * 16 + 8, gy = ny * 16 + 12;
          const dx = gx - me.x, dy = gy - me.y, d = Math.hypot(dx, dy);
          if (d < 2) {
            me.path.shift();
            if (!me.path.length) {
              this.target = null;
              if (me.then) {
                const s = me.then;
                me.then = null;
                this.opts.onInteract?.(s);
              }
            }
          } else {
            vx = dx / d;
            vy = dy / d;
          }
        }
      }
      const len = Math.hypot(vx, vy);
      me.moving = len > 0.05;
      this.padT = this.pad.x || this.pad.y ? this.padT + dt : 0;
      const running = me.moving && (this.keys.has("shift") || this.padT > 1.2);
      me.moveT = me.moving ? (me.moveT ?? 0) + dt : 0;
      this.idleT = me.moving ? 0 : this.idleT + dt;
      this.bumpCd = Math.max(0, this.bumpCd - dt);
      if (me.moving) {
        const sp = SPEED * Math.min(1, len) * (this.data.festival ? 1.15 : 1) * (running ? 1.55 : 1);
        const mx = (vx / Math.max(1, len)) * sp * dt, my = (vy / Math.max(1, len)) * sp * dt;
        const x0 = me.x, y0 = me.y;
        if (!collides(w, me.x + mx, me.y)) me.x += mx;
        if (!collides(w, me.x, me.y + my)) me.y += my;
        // to'siqqa urilish: tosh — yiqitadi, daraxt/buta — silkinadi, suv — chayqaladi
        if (this.bumpCd <= 0 && Math.abs(me.x - x0) + Math.abs(me.y - y0) < Math.hypot(mx, my) * 0.3) {
          const fx = me.x + Math.sign(vx) * 8 * (Math.abs(vx) > 0.3 ? 1 : 0), fy = me.y - 2 + Math.sign(vy) * 7 * (Math.abs(vy) > 0.3 ? 1 : 0);
          const hit = this.obst.get(Math.floor(fy / 16) * w.w + Math.floor(fx / 16));
          if (hit) {
            this.bumpCd = 0.9;
            if (hit.kind === "rock" && (me.moveT ?? 0) > 0.25) this.trip();
            else if (hit.kind === "tree" || hit.kind === "bush") {
              if (hit.o) this.shakes.set(hit.o, 0.6);
              const ox = hit.o ? hit.o.x + (hit.kind === "tree" ? 16 : 8) : fx, oy = hit.o ? hit.o.y + (hit.kind === "tree" ? 10 : 6) : fy;
              const fruit = hit.o?.data?.t === "fruit";
              for (let i = 0; i < (hit.kind === "tree" ? 6 : 4); i++) this.parts.push({ x: ox + (Math.random() - 0.5) * 20, y: oy + Math.random() * 8, vx: 0, vy: 10 + Math.random() * 8, life: 0, max: 2.5, kind: "fall", color: fruit && i === 0 ? (Number(hit.o?.data?.v) % 2 ? "#f0b43a" : "#e2412f") : i % 3 ? "#5cb85a" : "#3f9a47" });
              sfx.leaves();
            } else if (hit.kind === "water") {
              for (let i = 0; i < 8; i++) this.parts.push({ x: fx, y: fy, vx: (Math.random() - 0.5) * 40, vy: -30 - Math.random() * 30, life: 0, max: 0.6, kind: "spark", color: "#bfe4fb" });
              this.parts.push({ x: fx, y: fy + 4, vx: 0, vy: 0, life: 0, max: 1.2, kind: "ripple" });
              sfx.splash();
            } else {
              this.parts.push({ x: me.x + Math.sign(vx) * 6, y: me.y - 18, vx: 0, vy: -10, life: 0, max: 0.6, kind: "glint" });
              sfx.bonk();
            }
          }
        }
        if (me.path.length) {
          // burchakka ishqalansa ham yo'l davom etadi; 0,6 soniya joyidan siljimasa — to'xtaydi
          if (Math.abs(me.x - x0) + Math.abs(me.y - y0) < 0.05) {
            this.stuckT += dt;
            if (this.stuckT > 0.6) {
              me.path = [];
              this.stuckT = 0;
            }
          } else this.stuckT = 0;
        }
        me.d = Math.abs(vx) > Math.abs(vy) ? (vx < 0 ? 2 : 3) : vy < 0 ? 1 : 0;
        this.dustT -= dt;
        if (this.dustT <= 0) {
          this.dustT = running ? 0.12 : 0.22;
          const g = w.ground[Math.floor(me.y / 16) * w.w + Math.floor(me.x / 16)];
          this.stepSide = -this.stepSide;
          if (g === G.path || g === G.sand || g === G.soil) this.parts.push({ x: me.x + this.stepSide * 2, y: me.y, vx: 0, vy: 0, life: 0, max: 4, kind: "print", color: g === G.soil ? "rgba(40,20,10,.35)" : "rgba(120,90,50,.28)" });
          if (g === G.flowers || (g === G.grass && Math.random() < 0.15)) this.parts.push({ x: me.x, y: me.y - 2, vx: (Math.random() - 0.5) * 20, vy: -18, life: 0, max: 0.9, kind: "petal", color: g === G.flowers ? ["#f08bb4", "#f7e26b", "#ffffff", "#9fc2ff"][Math.floor(Math.random() * 4)] : "#86d05a" });
          if (g === G.path || g === G.sand || g === G.soil) this.parts.push({ x: me.x + (Math.random() - 0.5) * 6, y: me.y, vx: (Math.random() - 0.5) * 8, vy: -6, life: 0, max: 0.5, kind: "dust" });
          if (g === G.bridge) this.parts.push({ x: me.x, y: me.y + 6, vx: 0, vy: 0, life: 0, max: 1, kind: "ripple" });
        }
      }
      // portal
      const ptx = Math.floor(me.x / 16), pty = Math.floor((me.y - 2) / 16);
      this.portalCd = Math.max(0, this.portalCd - dt);
      if (ptx === w.portal.tx && pty === w.portal.ty && !me.frozen && this.portalCd <= 0) {
        me.path = [];
        this.portalCd = 2; // har kadrda qayta ishga tushmasin
        sfx.portal();
        this.opts.onPortal?.();
      }
      // yaqin nuqta
      let best: Spot | null = null, bd = 22;
      for (const s of w.spots) {
        if (s.kind === "portal") continue;
        if (s.kind === "trash" && this.data.picked?.includes(Number(s.data?.spot))) continue;
        const d = Math.hypot(me.x - (s.tx * 16 + 8), me.y - 4 - (s.ty * 16 + 8));
        if (d < bd) {
          bd = d;
          best = s;
        }
      }
      if (best !== this.nearSpot) {
        this.nearSpot = best;
        this.opts.onNear?.(best);
      }
      // tarmoq
      this.sendT -= dt;
      if ((me.moving && this.sendT <= 0) || (!me.moving && this.wasMoving)) {
        this.sendT = 0.2;
        this.opts.onMove?.(Math.round(me.x), Math.round(me.y), me.d, me.moving);
      }
      this.wasMoving = me.moving;
      // kamera
      const tx = me.x - this.vw / 2, ty = me.y - 10 - this.vh / 2;
      this.cam.x += (tx - this.cam.x) * Math.min(1, dt * 6);
      this.cam.y += (ty - this.cam.y) * Math.min(1, dt * 6);
    } else {
      const sp = 220 * dt;
      if (this.keys.has("a") || this.keys.has("arrowleft")) this.cam.x -= sp;
      if (this.keys.has("d") || this.keys.has("arrowright")) this.cam.x += sp;
      if (this.keys.has("w") || this.keys.has("arrowup")) this.cam.y -= sp;
      if (this.keys.has("s") || this.keys.has("arrowdown")) this.cam.y += sp;
      this.cam.x += this.pad.x * sp;
      this.cam.y += this.pad.y * sp;
    }
    const maxX = w.w * 16 - this.vw, maxY = w.h * 16 - this.vh;
    this.cam.x = maxX < 0 ? maxX / 2 : Math.max(0, Math.min(maxX, this.cam.x));
    this.cam.y = maxY < 0 ? maxY / 2 : Math.max(0, Math.min(maxY, this.cam.y));
    // boshqa o'yinchilar (silliq)
    for (const p of this.peers.values()) {
      const k = Math.min(1, dt * 10);
      p.rx += (p.x - p.rx) * k;
      p.ry += (p.y - p.ry) * k;
      if (performance.now() - p.seen > 1500) p.m = false;
    }
    for (const [o, t] of this.shakes) {
      if (t - dt <= 0) this.shakes.delete(o);
      else this.shakes.set(o, t - dt);
    }
    // uy hayvoni yoniga borsangiz — yurakcha
    if (this.me && w.kind === "class") {
      this.petCd = Math.max(0, this.petCd - dt);
      for (const lot of w.lots) {
        const r = this.data.residents?.find((x) => x.id === lot.owner);
        if (!r?.pet || this.petCd > 0) continue;
        const ph = A.hash(lot.ox, lot.oy);
        const px = (lot.ox + 1.5 + Math.sin(this.t * 0.4 + ph * 6) * 2.5 + 2.5) * 16 + 7, py = (lot.oy + 3) * 16 + 12 + Math.cos(this.t * 0.3 + ph * 4) * 4;
        if (Math.hypot(this.me.x - px, this.me.y - py) < 14) {
          this.petCd = 2.5;
          this.parts.push({ x: px, y: py - 14, vx: 0, vy: -14, life: 0, max: 1.4, kind: "heart" });
          sfx.pop();
        }
      }
    }
    this.quake = Math.max(0, this.quake - dt);
    for (const c of this.clouds) {
      c.x += dt * 6;
      if (c.x - c.r > w.w * 16) c.x = -c.r * 2;
    }
    if (Math.random() < 0.25) {
      const pp = w.portal;
      this.parts.push({ x: pp.tx * 16 + 2 + Math.random() * 12, y: pp.ty * 16 - 16 + Math.random() * 20, vx: 0, vy: -12, life: 0, max: 0.9, kind: "spark", color: ["#a68be6", "#7fd6c4", "#ffffff"][Math.floor(Math.random() * 3)] });
    }
    for (const o of w.objs)
      if (o.kind === "fountain" && Math.random() < 0.5) this.parts.push({ x: o.x + 22 + Math.random() * 4, y: o.y + 6, vx: (Math.random() - 0.5) * 30, vy: -25 - Math.random() * 15, life: 0, max: 0.9, kind: "spark", color: "#cfeeff" });
    const dk = this.dark();
    if (dk.a > 0.25 && this.parts.filter((p) => p.kind === "fly").length < 14 && Math.random() < 0.2)
      this.parts.push({ x: this.cam.x + Math.random() * this.vw, y: this.cam.y + Math.random() * this.vh, vx: (Math.random() - 0.5) * 8, vy: (Math.random() - 0.5) * 8, life: 0, max: 5 + Math.random() * 4, kind: "fly" });
    // mo'ridan tutun, daraxtdan barglar
    this.ambT -= dt;
    if (this.ambT <= 0) {
      this.ambT = 0.3;
      const vis = w.objs.filter((o) => o.x > this.cam.x - 60 && o.x < this.cam.x + this.vw + 20 && o.y > this.cam.y - 60 && o.y < this.cam.y + this.vh + 20);
      for (const o of vis) {
        if (o.kind === "house" && Math.random() < 0.7) this.parts.push({ x: o.x + 35 + Math.random() * 2, y: o.y + 2, vx: 3 + Math.random() * 3, vy: -9 - Math.random() * 4, life: 0, max: 2.6, kind: "smoke" });
        if (o.kind === "tree" && Math.random() < 0.05) this.parts.push({ x: o.x + 6 + Math.random() * 20, y: o.y + 12 + Math.random() * 8, vx: 0, vy: 9 + Math.random() * 5, life: 0, max: 3.2, kind: "fall", color: Math.random() < 0.7 ? "#5cb85a" : "#e0a92e" });
      }
    }
    // zarrachalar
    for (const p of this.parts) {
      p.life += dt;
      if (p.kind === "fall") p.vx = Math.sin(p.life * 3 + p.y * 0.1) * 12;
      if (p.kind === "fly") {
        p.vx += (Math.random() - 0.5) * 30 * dt;
        p.vy += (Math.random() - 0.5) * 30 * dt;
      }
      if (p.kind === "item" || p.kind === "petal") p.vy += 140 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === "spark" || p.kind === "leaf") p.vy += 120 * dt;
    }
    this.parts = this.parts.filter((p) => p.life < p.max);
    if (this.data.rain) {
      for (let i = 0; i < 6; i++) this.parts.push({ x: this.cam.x + Math.random() * (this.vw + 40), y: this.cam.y - 10 + Math.random() * 20, vx: -30, vy: 260, life: 0, max: this.vh / 260 + 0.1, kind: "drop" });
      if (Math.random() < 0.3) this.ambientRipple();
    } else if (Math.random() < 0.04) this.ambientRipple();
    if (this.data.festival && Math.random() < 0.15) this.parts.push({ x: this.cam.x + Math.random() * this.vw, y: this.cam.y - 4, vx: (Math.random() - 0.5) * 20, vy: 30 + Math.random() * 20, life: 0, max: 3, kind: "leaf", color: ["#f08bb4", "#f7e26b", "#7fd65a", "#9fc2ff"][Math.floor(Math.random() * 4)] });
    if (this.parts.length > 500) this.parts.splice(0, this.parts.length - 500);
    this.updateCritters(dt);
  }

  private ambientRipple() {
    const w = this.world!;
    const tx = Math.floor((this.cam.x + Math.random() * this.vw) / 16), ty = Math.floor((this.cam.y + Math.random() * this.vh) / 16);
    if (tx >= 0 && ty >= 0 && tx < w.w && ty < w.h && w.ground[ty * w.w + tx] === G.water) this.parts.push({ x: tx * 16 + Math.random() * 16, y: ty * 16 + Math.random() * 16, vx: 0, vy: 0, life: 0, max: 1.2, kind: "ripple" });
  }

  // ─────────────── CHIZISH ───────────────
  private buildGround() {
    const w = this.world!;
    const c = document.createElement("canvas");
    c.width = w.w * 16;
    c.height = w.h * 16;
    const x = c.getContext("2d")!;
    for (let ty = 0; ty < w.h; ty++)
      for (let tx = 0; tx < w.w; tx++) {
        const g = w.ground[ty * w.w + tx], v = Math.floor(A.hash(tx, ty) * 6);
        const img =
          g === G.path ? A.pathTile(v) : g === G.stone ? A.stoneTile(v) : g === G.bridge ? A.bridgeTile() : g === G.flowers ? A.flowersTile(v) : g === G.soil ? A.soilTile(false) : g === G.water ? A.waterTile(0) : A.grass(v);
        if (g === G.sand) {
          x.fillStyle = "#e6d39b";
          x.fillRect(tx * 16, ty * 16, 16, 16);
          x.fillStyle = "#d9c384";
          x.fillRect(tx * 16 + (v * 3) % 13, ty * 16 + (v * 5) % 13, 2, 1);
        } else x.drawImage(img, tx * 16, ty * 16);
      }
    // o't chetlari yo'l/tosh ustiga "o'sib" chiqadi — plitkalar tutashgan joy tabiiy ko'rinadi
    const grassy = (gx: number, gy: number) => gx >= 0 && gy >= 0 && gx < w.w && gy < w.h && (w.ground[gy * w.w + gx] === G.grass || w.ground[gy * w.w + gx] === G.flowers);
    const blade = (i: number, k: number) => (i % 3 === 0 ? A.GRASS[1] : k === 0 ? A.GRASS[2] : A.GRASS[0]);
    for (let ty = 0; ty < w.h; ty++)
      for (let tx = 0; tx < w.w; tx++) {
        const g = w.ground[ty * w.w + tx];
        if (g !== G.path && g !== G.stone && g !== G.sand) continue;
        const X = tx * 16, Y = ty * 16;
        for (let i = 0; i < 16; i++) {
          const hgt = 1 + Math.floor(A.hash(tx * 16 + i, ty, 13) * 3);
          if (grassy(tx, ty - 1)) {
            for (let k = 0; k < hgt; k++) { x.fillStyle = blade(i, hgt - 1 - k); x.fillRect(X + i, Y + k, 1, 1); }
            x.fillStyle = "rgba(40,30,10,.13)";
            x.fillRect(X + i, Y + hgt, 1, 1);
          }
          if (grassy(tx, ty + 1)) for (let k = 0; k < hgt; k++) { x.fillStyle = blade(i, k); x.fillRect(X + i, Y + 15 - k, 1, 1); }
          const hv = 1 + Math.floor(A.hash(tx, ty * 16 + i, 17) * 3);
          if (grassy(tx - 1, ty)) {
            for (let k = 0; k < hv; k++) { x.fillStyle = blade(i, hv - 1 - k); x.fillRect(X + k, Y + i, 1, 1); }
            x.fillStyle = "rgba(40,30,10,.10)";
            x.fillRect(X + hv, Y + i, 1, 1);
          }
          if (grassy(tx + 1, ty)) for (let k = 0; k < hv; k++) { x.fillStyle = blade(i, k); x.fillRect(X + 15 - k, Y + i, 1, 1); }
        }
      }
    this.groundCache = c;
  }

  private dark() {
    const d = new Date(this.now() + 5 * 3600_000); // Toshkent UTC+5
    const h = d.getUTCHours() + d.getUTCMinutes() / 60;
    if (h >= 7 && h < 18) return { a: 0, tint: null as string | null, h };
    if (h >= 18 && h < 20) return { a: ((h - 18) / 2) * 0.28, tint: "rgba(255,140,60,.10)", h };
    if (h >= 20 && h < 22) return { a: 0.28 + ((h - 20) / 2) * 0.27, tint: null, h };
    if (h >= 6 && h < 7) return { a: 0.55 * (7 - h), tint: "rgba(255,170,120,.08)", h };
    return { a: 0.55, tint: null, h };
  }

  private render() {
    const w = this.world!;
    if (!this.groundCache) this.buildGround();
    const v = this.vctx;
    const qk = this.quake > 0 ? Math.round((Math.random() - 0.5) * 4 * (this.quake / 0.3)) : 0;
    const cx = Math.round(this.cam.x) + qk, cy = Math.round(this.cam.y) + (this.quake > 0 ? Math.round((Math.random() - 0.5) * 3) : 0);
    v.setTransform(1, 0, 0, 1, 0, 0);
    v.fillStyle = "#2f6b3a";
    v.fillRect(0, 0, this.vw, this.vh);
    v.drawImage(this.groundCache!, -cx, -cy);
    v.translate(-cx, -cy);
    const x0 = Math.max(0, Math.floor(cx / 16) - 1), y0 = Math.max(0, Math.floor(cy / 16) - 1);
    const x1 = Math.min(w.w, x0 + Math.ceil(this.vw / 16) + 3), y1 = Math.min(w.h, y0 + Math.ceil(this.vh / 16) + 3);
    const wf = Math.floor(this.t * 2) % 4;
    for (let ty = y0; ty < y1; ty++)
      for (let tx = x0; tx < x1; tx++) {
        if (w.ground[ty * w.w + tx] === G.water) {
          const X = tx * 16, Y = ty * 16;
          v.drawImage(A.waterTile(wf), X, Y);
          const land = (gx: number, gy: number) => gx >= 0 && gy >= 0 && gx < w.w && gy < w.h && w.ground[gy * w.w + gx] !== G.water && w.ground[gy * w.w + gx] !== G.bridge;
          const fo = Math.floor(this.t * 3) % 4;
          v.fillStyle = "#2a68a6";
          if (land(tx, ty - 1)) v.fillRect(X, Y, 16, 3);
          v.fillStyle = "rgba(225,245,255,.9)";
          if (land(tx, ty - 1)) for (let i = (fo % 2) * 2; i < 16; i += 4) v.fillRect(X + i, Y + 3, 3, 1);
          if (land(tx, ty + 1)) for (let i = fo; i < 16; i += 4) v.fillRect(X + i, Y + 15, 2, 1);
          if (land(tx - 1, ty)) for (let i = fo; i < 16; i += 4) v.fillRect(X, Y + i, 1, 2);
          if (land(tx + 1, ty)) for (let i = (fo + 2) % 4; i < 16; i += 4) v.fillRect(X + 15, Y + i, 1, 2);
        }
      }
    const dk = this.dark();
    const night = dk.a > 0.2;
    const now = this.now();
    // paykallar
    const resById = new Map((this.data.residents ?? []).map((r) => [r.id, r]));
    for (const lot of w.lots) {
      const r = resById.get(lot.owner);
      for (const pl of lot.plots) {
        if (pl.tx < x0 - 1 || pl.tx > x1 || pl.ty < y0 - 1 || pl.ty > y1) continue;
        const p = r?.plots?.find((q) => q.slot === pl.slot);
        const wet = !!p?.crop && (p.watered || !!this.data.rain);
        v.drawImage(A.soilTile(wet), pl.tx * 16, pl.ty * 16);
        const st = p ? cropStage(p, now) : -1;
        if (p?.crop && st >= 0) {
          v.drawImage(A.crop(p.crop, st, p.golden), pl.tx * 16, pl.ty * 16 - (st >= 2 ? 2 : 0));
          if (st === 3 && Math.floor(this.t * 2) % 2 === 0) {
            v.fillStyle = "#fff6c8";
            v.fillRect(pl.tx * 16 + 13, pl.ty * 16 + 1, 1, 1);
          }
        }
      }
    }
    // joylashtirish rejimi
    if (this.placing && this.me) {
      const lot = w.lots.find((l) => l.owner === this.me!.id);
      if (lot) {
        const taken = new Set((resById.get(lot.owner)?.placed ?? []).map((p) => `${p.dx},${p.dy}`));
        for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 5; dx++) {
          const c = lot.yard(dx, dy);
          v.fillStyle = taken.has(`${dx},${dy}`) ? "rgba(200,64,38,.35)" : `rgba(127,214,90,${0.35 + Math.sin(this.t * 5) * 0.15})`;
          v.fillRect(c.tx * 16 + 1, c.ty * 16 + 1, 14, 14);
          v.strokeStyle = "#ffffff";
          v.strokeRect(c.tx * 16 + 1.5, c.ty * 16 + 1.5, 13, 13);
        }
      }
    }
    if (this.target && this.me?.path.length) {
      const s = 3 + Math.sin(this.t * 8);
      v.strokeStyle = "rgba(255,255,255,.8)";
      v.strokeRect(this.target.tx * 16 + 8 - s, this.target.ty * 16 + 8 - s / 2, s * 2, s);
    }
    // obyektlar (y bo'yicha tartib)
    type D = { y: number; f: () => void };
    const list: D[] = [];
    const vis = (x: number, y: number, ww = 48, hh = 96) => x + ww > cx - 16 && x < cx + this.vw + 16 && y + hh > cy - 16 && y < cy + this.vh + 64;
    for (const o of w.objs) {
      if (!vis(o.x, o.y, 170, 110)) continue;
      const d = o.data ?? {};
      switch (o.kind) {
        case "tree": {
          const img = A.tree(d.t as "oak", Number(d.v) % 4);
          const sk = this.shakes.get(o) ?? 0;
          const sway = sk ? Math.round(Math.sin(this.t * 45) * 2 * sk) : 0;
          list.push({ y: o.y + 38, f: () => {
            if (!sway) return v.drawImage(img, o.x, o.y);
            v.drawImage(img, 0, 0, 32, 26, o.x + sway, o.y, 32, 26);
            v.drawImage(img, 0, 26, 32, 14, o.x, o.y + 26, 32, 14);
          } });
          break;
        }
        case "bush": {
          const sk = this.shakes.get(o) ?? 0;
          const sway = sk ? Math.round(Math.sin(this.t * 50) * 1.5 * sk) : 0;
          list.push({ y: o.y + 14, f: () => v.drawImage(A.bush(Number(d.v)), o.x + sway, o.y) });
          break;
        }
        case "rock":
          list.push({ y: o.y + 13, f: () => v.drawImage(A.rock(), o.x, o.y) });
          break;
        case "fence":
          list.push({ y: o.y + 12, f: () => v.drawImage(A.fence(), o.x, o.y) });
          break;
        case "house": {
          const r = resById.get(String(d.owner));
          const img = A.house(r?.house?.roof ?? "red", r?.house?.wall ?? "cream", night);
          list.push({ y: o.y + 54, f: () => v.drawImage(img, o.x, o.y) });
          break;
        }
        case "placed":
          list.push({ y: o.y + 22, f: () => v.drawImage(A.placeable(String(d.item)), o.x, o.y) });
          break;
        case "portal":
          list.push({ y: o.y + 38, f: () => v.drawImage(A.portal(Math.floor(this.t * 6) % 4), o.x, o.y) });
          break;
        case "fountain":
          list.push({ y: o.y + 44, f: () => v.drawImage(A.fountain(Math.floor(this.t * 5) % 3), o.x, o.y) });
          break;
        case "board":
          list.push({ y: o.y + 30, f: () => v.drawImage(A.building("board"), o.x, o.y) });
          break;
        case "building": {
          const img = A.building(d.b as "school", night);
          list.push({ y: o.y + img.height - 4, f: () => v.drawImage(img, o.x, o.y) });
          break;
        }
      }
    }
    // chiqindilar
    if (w.trash) for (const tr of w.trash) {
      if (this.data.picked?.includes(tr.spot)) continue;
      list.push({ y: tr.ty * 16 + 12, f: () => v.drawImage(A.trash(tr.spot), tr.tx * 16, tr.ty * 16) });
    }
    // haykallar
    for (const s of w.statues) {
      const t = s.kind === "prezident" ? this.data.prezident : w.kind === "class" ? this.data.hokim : this.data.hokims?.[s.idx];
      if (!t && s.kind === "hokim" && w.kind === "school") continue;
      const px = s.tx * 16 - 6, py = s.ty * 16;
      list.push({
        y: py + 14,
        f: () => {
          v.drawImage(A.pedestal(), px - 6, py);
          if (t) {
            const tav = A.autoAvatar(t.student_id, t.avatar);
            const im = this.charImg(tav, t.sprite, 0, 0, `st${t.student_id}`);
            const g = A.golden(im, `${t.student_id}${t.sprite ? "s" : JSON.stringify(tav)}`, 16, 24);
            const big = s.kind === "prezident" ? 1.5 : 1;
            v.drawImage(g, px + 8 - 8 * big, py - 23 * big + 2, 16 * big, 24 * big);
            // haykalda ham unvon belgisi: Prezidentga toj, Hokimga do'ppi
            const cx0 = px + 8 - 8 * big, cy0 = py - 23 * big + 2;
            const q = (x: number, y: number, w: number, h: number, c: string) => {
              v.fillStyle = c;
              v.fillRect(Math.round(cx0 + x * big), Math.round(cy0 + y * big), Math.ceil(w * big), Math.ceil(h * big));
            };
            if (s.kind === "prezident") {
              q(4, -1, 8, 2, "#ffd84a");
              q(4, -3, 1, 2, "#ffd84a");
              q(7, -4, 2, 3, "#ffd84a");
              q(11, -3, 1, 2, "#ffd84a");
              q(7, -1, 2, 1, "#e2412f");
            } else {
              q(4, -1, 8, 2, "#c9921a");
              q(5, -2, 6, 1, "#c9921a");
            }
            if (Math.floor(this.t * 3 + s.idx) % 5 === 0) {
              v.fillStyle = "#fff6c8";
              v.fillRect(px + 3 + ((this.t * 7) % 10), py - 12, 1, 1);
            }
          }
        },
      });
    }
    // uy hayvonlari
    for (const lot of w.lots) {
      const r = resById.get(lot.owner);
      if (!r?.pet) continue;
      const ph = A.hash(lot.ox, lot.oy);
      const px = (lot.ox + 1.5 + Math.sin(this.t * 0.4 + ph * 6) * 2.5 + 2.5) * 16, py = (lot.oy + 3) * 16 + 6 + Math.cos(this.t * 0.3 + ph * 4) * 4;
      const moving = Math.abs(Math.cos(this.t * 0.4 + ph * 6)) > 0.2;
      const img = A.pet(r.pet, moving ? Math.floor(this.t * 6) : 0);
      const flip = Math.cos(this.t * 0.4 + ph * 6) < 0;
      list.push({
        y: py + 10,
        f: () => {
          if (flip) {
            v.save();
            v.translate(px + 14, py);
            v.scale(-1, 1);
            v.drawImage(img, 0, 0);
            v.restore();
          } else v.drawImage(img, px, py);
        },
      });
    }
    // uxlayotganlar (oflayn)
    if (w.kind === "class") for (const lot of w.lots) {
      const r = resById.get(lot.owner);
      if (!r || r.jailed || lot.owner === this.me?.id || this.online.has(lot.owner)) continue;
      const bx = lot.bench.tx * 16, by = lot.bench.ty * 16 - 8;
      list.push({
        y: by + 23,
        f: () => {
          const img = r.sprite && A.spriteImage(r.sprite) ? this.charImg(r.avatar, r.sprite, 0, 0, r.id) : A.sleeping(A.autoAvatar(r.id, r.avatar));
          v.save();
          v.globalAlpha = 0.95;
          v.drawImage(img, 0, 0, 16, 18, bx, by - 3, 16, 18);
          v.restore();
          const zz = Math.floor(this.t * 1.5) % 3;
          v.globalAlpha = 0.85;
          v.drawImage(A.bubbleIcon("zzz"), bx + 10 + zz * 2, by - 10 - zz * 3);
          v.globalAlpha = 1;
        },
      });
    }
    // o'yinchilar
    const drawChar = (id: string, av: A.Avatar, sprite: string | null, x: number, y: number, d: A.Dir, moving: boolean, police: boolean, fall?: number) => {
      const fr = moving ? [1, 0, 2, 0][Math.floor(this.t * 8) % 4] : 0;
      const ft = fall !== undefined ? (performance.now() - fall) / 1000 : -1;
      list.push({
        y,
        f: () => {
          if (ft >= 0 && ft < 1.15) {
            // yiqilish: oldinga ag'darilib, yulduzchalar, keyin turadi
            const s = d === 2 ? -1 : 1;
            const a = ft < 0.22 ? (ft / 0.22) * (Math.PI / 2) : ft < 0.85 ? Math.PI / 2 : (1 - (ft - 0.85) / 0.3) * (Math.PI / 2);
            const img = this.charImg(av, sprite, d === 1 ? 0 : d, 0, id);
            v.save();
            v.translate(Math.round(x), Math.round(y));
            v.rotate(s * a);
            v.drawImage(img, -8, -22, 16, 24);
            v.restore();
            if (ft > 0.2 && ft < 0.95) {
              const hx = x + s * 15 * Math.sin(a), hy = y - 15 * Math.cos(a) - 6;
              for (let i = 0; i < 3; i++) {
                const ang = this.t * 6 + (i * Math.PI * 2) / 3;
                v.fillStyle = i === 1 ? "#ffffff" : "#f5c542";
                const sx = Math.round(hx + Math.cos(ang) * 7), sy = Math.round(hy + Math.sin(ang) * 2.5);
                v.fillRect(sx, sy - 1, 1, 3);
                v.fillRect(sx - 1, sy, 3, 1);
              }
            }
            return;
          }
          // ko'z qisish: turganda vaqti-vaqti bilan
          const blink = !moving && !sprite && d === 0 && (this.t + A.hash(id.length, id.charCodeAt(0) || 1) * 5) % 3.4 < 0.12;
          const img = blink ? A.sleeping(A.autoAvatar(id, av)) : this.charImg(av, sprite, d, fr, id);
          const role = this.titles.get(id) ?? (police ? "police" : null);
          const X = Math.round(x - 8), Y = Math.round(y - 22), b = fr ? 1 : 0;
          if (role && d !== 1) this.costume(v, role, X, Y, b, d, "back");
          v.drawImage(img, X, Y, 16, 24);
          if (role) this.costume(v, role, X, Y, b, d, "front");
        },
      });
    };
    for (const p of this.peers.values()) {
      if (!vis(p.rx - 8, p.ry - 24, 16, 26)) continue;
      if (p.fall !== undefined && performance.now() - p.fall > 1200) p.fall = undefined;
      drawChar(p.id, p.avatar, p.sprite, p.rx, p.ry, p.d, p.m && p.fall === undefined, p.police, p.fall);
    }
    if (this.me) drawChar(this.me.id, this.me.avatar, this.me.sprite, this.me.x, this.me.y, this.me.d, this.me.moving, this.me.police, this.me.fall);
    // hayvonlar
    for (const c of this.critters) {
      if (!vis(c.x - 7, c.y - 14, 14, 14)) continue;
      const fr = Math.floor(this.t * (c.kind === "butterfly" ? 10 : 4));
      const img = A.critter(c.kind, fr);
      const flying = c.kind === "butterfly" || (c.kind === "bird" && c.flee > 0);
      list.push({
        y: flying ? c.y + 30 : c.y,
        f: () => {
          if (c.vx < 0) {
            v.save();
            v.translate(Math.round(c.x) + 7, Math.round(c.y) - 12 - (flying ? 8 : 0));
            v.scale(-1, 1);
            v.drawImage(img, 0, 0);
            v.restore();
          } else v.drawImage(img, Math.round(c.x) - 7, Math.round(c.y) - 12 - (flying ? 8 : 0));
        },
      });
    }
    list.sort((a, b) => a.y - b.y);
    for (const d of list) d.f();
    // bulut soyalari (kunduzi)
    if (!dk.a && !this.data.rain) {
      v.fillStyle = "rgba(20,40,30,.07)";
      for (const c of this.clouds) {
        v.beginPath();
        v.ellipse(c.x, c.y, c.r, c.r * 0.45, 0, 0, Math.PI * 2);
        v.ellipse(c.x + c.r * 0.6, c.y + 8, c.r * 0.6, c.r * 0.3, 0, 0, Math.PI * 2);
        v.fill();
      }
    }
    // zarrachalar
    for (const p of this.parts) {
      const k = p.life / p.max;
      if (p.kind === "dust") {
        v.fillStyle = `rgba(216,183,122,${0.7 * (1 - k)})`;
        v.fillRect(Math.round(p.x), Math.round(p.y - k * 4), 2 + Math.round(k * 2), 2);
      } else if (p.kind === "ripple") {
        v.strokeStyle = `rgba(220,240,255,${0.7 * (1 - k)})`;
        v.beginPath();
        v.ellipse(p.x, p.y, 2 + k * 7, 1 + k * 3, 0, 0, Math.PI * 2);
        v.stroke();
      } else if (p.kind === "drop") {
        v.fillStyle = "rgba(190,220,255,.75)";
        v.fillRect(Math.round(p.x), Math.round(p.y), 1, 4);
      } else if (p.kind === "spark" || p.kind === "leaf") {
        v.fillStyle = p.color ?? "#f5c542";
        v.globalAlpha = 1 - k;
        v.fillRect(Math.round(p.x), Math.round(p.y), 2, 2);
        v.globalAlpha = 1;
      } else if (p.kind === "print") {
        v.globalAlpha = 1 - k;
        v.fillStyle = p.color ?? "rgba(120,90,50,.3)";
        v.fillRect(Math.round(p.x) - 1, Math.round(p.y), 2, 1);
        v.globalAlpha = 1;
      } else if (p.kind === "petal") {
        v.globalAlpha = 1 - k;
        v.fillStyle = p.color ?? "#f08bb4";
        v.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
        v.globalAlpha = 1;
      } else if (p.kind === "item" && p.img) {
        v.globalAlpha = k > 0.75 ? (1 - k) * 4 : 1;
        v.drawImage(p.img, Math.round(p.x) - 6, Math.round(p.y) - 6, 12, 12);
        v.globalAlpha = 1;
      } else if (p.kind === "glint") {
        v.globalAlpha = 1 - k;
        v.fillStyle = "#ffffff";
        v.fillRect(Math.round(p.x), Math.round(p.y) - 2, 1, 5);
        v.fillRect(Math.round(p.x) - 2, Math.round(p.y), 5, 1);
        v.globalAlpha = 1;
      } else if (p.kind === "smoke") {
        v.fillStyle = `rgba(236,236,242,${0.45 * (1 - k)})`;
        const r = 1 + k * 3.5;
        v.beginPath();
        v.arc(p.x, p.y, r, 0, Math.PI * 2);
        v.fill();
      } else if (p.kind === "fall") {
        v.globalAlpha = Math.min(1, (1 - k) * 2);
        v.fillStyle = p.color ?? "#5cb85a";
        v.fillRect(Math.round(p.x), Math.round(p.y), 2, 1);
        v.fillRect(Math.round(p.x) + (Math.sin(p.life * 6) > 0 ? 1 : 0), Math.round(p.y) + 1, 1, 1);
        v.globalAlpha = 1;
      } else if (p.kind === "heart") {
        v.globalAlpha = 1 - k;
        v.drawImage(A.bubbleIcon("heart"), Math.round(p.x) - 5, Math.round(p.y));
        v.globalAlpha = 1;
      }
    }
    // tun va chiroqlar
    if (dk.a > 0.01 || dk.tint) {
      const l = this.lctx;
      l.globalCompositeOperation = "source-over";
      l.clearRect(0, 0, this.vw, this.vh);
      if (dk.tint) {
        l.fillStyle = dk.tint;
        l.fillRect(0, 0, this.vw, this.vh);
      }
      if (dk.a > 0.01) {
        l.fillStyle = `rgba(16,24,58,${dk.a})`;
        l.fillRect(0, 0, this.vw, this.vh);
        l.globalCompositeOperation = "destination-out";
        const glow = (x: number, y: number, r: number, s = 1) => {
          const g = l.createRadialGradient(x - cx, y - cy, 1, x - cx, y - cy, r);
          g.addColorStop(0, `rgba(0,0,0,${0.85 * s})`);
          g.addColorStop(1, "rgba(0,0,0,0)");
          l.fillStyle = g;
          l.fillRect(x - cx - r, y - cy - r, r * 2, r * 2);
        };
        for (const o of w.objs) {
          if (o.kind === "placed" && o.data?.lamp) glow(o.x + 8, o.y + 4, 46 + Math.sin(this.t * 3 + o.x) * 2);
          if (o.kind === "house") glow(o.x + 24, o.y + 40, 34, 0.6);
          if (o.kind === "portal") glow(o.x + 16, o.y + 20, 38, 0.8);
          if (o.kind === "building") glow(o.x + 40, o.y + 50, 60, 0.5);
          if (o.kind === "fountain") glow(o.x + 24, o.y + 24, 40, 0.5);
        }
        if (this.me) glow(this.me.x, this.me.y - 8, 40, 0.5);
        l.globalCompositeOperation = "source-over";
        // derazalar nuri
        l.fillStyle = "rgba(255,210,110,.06)";
        l.fillRect(0, 0, this.vw, this.vh);
      }
      v.setTransform(1, 0, 0, 1, 0, 0);
      v.drawImage(this.light, 0, 0);
    }
    // o't chiroqlari (kechasi) — qorong'ilik ustidan yaltiraydi
    if (dk.a > 0.2) {
      v.setTransform(1, 0, 0, 1, -cx, -cy);
      for (const p of this.parts) {
        if (p.kind !== "fly") continue;
        const k = p.life / p.max, b = Math.sin(k * Math.PI) * (0.6 + 0.4 * Math.sin(this.t * 7 + p.x));
        v.fillStyle = `rgba(220,255,120,${0.25 * b})`;
        v.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 1, 3, 3);
        v.fillStyle = `rgba(240,255,170,${b})`;
        v.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
      }
    }
    if (this.data.rain) {
      v.setTransform(1, 0, 0, 1, 0, 0);
      v.fillStyle = "rgba(40,60,90,.15)";
      v.fillRect(0, 0, this.vw, this.vh);
    }
    v.setTransform(1, 0, 0, 1, 0, 0);
    // ekranga
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.view, 0, 0, this.vw * this.scale, this.vh * this.scale);
    this.renderOverlay(cx, cy);
  }

  private charCache = new Map<string, HTMLCanvasElement>();
  private charImg(av0: A.Avatar, sprite: string | null, d: A.Dir, fr: number, id: string): CanvasImageSource {
    const av = A.autoAvatar(id, av0);
    if (sprite) {
      const im = A.spriteImage(sprite);
      if (im) {
        if (!fr && d !== 3) return im;
        const key = `${id}${sprite.length}${d}${fr}`;
        let c = this.charCache.get(key);
        if (!c) {
          c = document.createElement("canvas");
          c.width = 16;
          c.height = 24;
          const x = c.getContext("2d")!;
          x.imageSmoothingEnabled = false;
          if (d === 3) {
            x.translate(16, 0);
            x.scale(-1, 1);
          }
          x.drawImage(im, 0, fr ? -1 : 0);
          if (this.charCache.size > 300) this.charCache.clear();
          this.charCache.set(key, c);
        }
        return c;
      }
    }
    return A.character(av, d, fr);
  }

  private renderOverlay(cx: number, cy: number) {
    const ctx = this.ctx, s = this.scale;
    const fs = Math.max(11, Math.round(s * 3.6));
    ctx.font = `600 ${fs}px Onest, system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    const tag = (x: number, y: number, text: string, color = "#ffffff", bg = "rgba(18,48,42,.72)") => {
      const sx = (x - cx) * s, sy = (y - cy) * s;
      const w = ctx.measureText(text).width + fs * 0.7;
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(sx - w / 2, sy - fs * 1.35, w, fs * 1.3, fs * 0.4);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.fillText(text, sx, sy - fs * 0.22);
    };
    const bubble = (x: number, y: number, text: string) => {
      const sx = (x - cx) * s, sy = (y - cy) * s;
      const w = Math.min(fs * 16, ctx.measureText(text).width + fs);
      const h = fs * 1.6;
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "#12302a";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(sx - w / 2, sy - h - fs * 0.6, w, h, fs * 0.5);
      ctx.moveTo(sx - fs * 0.35, sy - fs * 0.6);
      ctx.lineTo(sx, sy - fs * 0.05);
      ctx.lineTo(sx + fs * 0.35, sy - fs * 0.6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#12302a";
      ctx.save();
      ctx.beginPath();
      ctx.rect(sx - w / 2 + 4, sy - h - fs * 0.6, w - 8, h);
      ctx.clip();
      ctx.fillText(text, sx, sy - fs * 0.6 - fs * 0.32);
      ctx.restore();
    };
    const nowp = performance.now();
    const w = this.world!;
    // ismlar
    for (const p of this.peers.values()) {
      tag(p.rx, p.ry - 25, p.name.split(" ")[0] || "O'quvchi", p.police ? "#bcd4ff" : "#ffffff");
      const b = this.bubbles.get(p.id);
      if (b && b.until > nowp) bubble(p.rx, p.ry - 25 - fs / s * 1.5, b.text);
    }
    if (this.me) {
      const b = this.bubbles.get(this.me.id);
      if (b && b.until > nowp) bubble(this.me.x, this.me.y - 26, b.text);
    }
    // uy egalari nomi (taxtachada)
    if (w.kind === "class") {
      const res = new Map((this.data.residents ?? []).map((r) => [r.id, r]));
      for (const lot of w.lots) {
        const r = res.get(lot.owner);
        if (!r) continue;
        const x = lot.sign.tx * 16 + 8, y = lot.sign.ty * 16 + 2;
        if (x < cx - 40 || x > cx + this.vw + 40 || y < cy - 10 || y > cy + this.vh + 30) continue;
        tag(x, y, (r.name ?? "").split(" ")[0] || "—", r.id === this.me?.id ? "#c8f56f" : "#ffffff", "rgba(122,74,42,.85)");
      }
    }
    // haykal yozuvlari
    for (const st of w.statues) {
      const t = st.kind === "prezident" ? this.data.prezident : w.kind === "class" ? this.data.hokim : this.data.hokims?.[st.idx];
      const x = st.tx * 16 - 6 + 8, y = st.ty * 16 + 22;
      if (x < cx - 60 || x > cx + this.vw + 60 || y < cy - 10 || y > cy + this.vh + 40) continue;
      if (t) tag(x, y, `${st.kind === "prezident" ? "Prezident" : w.kind === "school" ? t.class_name ?? "Hokim" : "Hokim"}: ${(t.full_name ?? "").split(" ")[0]}`, "#ffe08a", "rgba(60,40,10,.8)");
      else if (st.kind !== "hokim" || w.kind === "class") tag(x, y, st.kind === "prezident" ? "Prezident — bo'sh o'rin" : "Hokim — bo'sh o'rin", "#ffffff", "rgba(60,40,10,.6)");
    }
    // suzuvchi matn
    for (const p of this.parts) {
      if (p.kind !== "text" || !p.text) continue;
      const k = p.life / p.max;
      ctx.globalAlpha = 1 - k * k;
      tag(p.x, p.y, p.text, "#ffffff", p.color === "#c8402a" ? "rgba(200,64,38,.9)" : "rgba(31,122,69,.92)");
      ctx.globalAlpha = 1;
    }
    // yaqin nuqta belgisi
    if (this.nearSpot && this.me) {
      const sx = (this.nearSpot.tx * 16 + 8 - cx) * s, sy = (this.nearSpot.ty * 16 - 2 - cy) * s + Math.sin(this.t * 6) * 3;
      ctx.fillStyle = "#c8f56f";
      ctx.beginPath();
      ctx.moveTo(sx - s * 2.5, sy - s * 3);
      ctx.lineTo(sx + s * 2.5, sy - s * 3);
      ctx.lineTo(sx, sy);
      ctx.fill();
    }
    // yumshoq vinyetka — ko'z markazga tortiladi
    const W = this.canvas.width, Hh = this.canvas.height;
    if (!this.vig || this.vig.w !== W || this.vig.h !== Hh) {
      const g = ctx.createRadialGradient(W / 2, Hh / 2, Math.min(W, Hh) * 0.35, W / 2, Hh / 2, Math.max(W, Hh) * 0.75);
      g.addColorStop(0, "rgba(10,30,20,0)");
      g.addColorStop(1, "rgba(10,30,20,.32)");
      this.vig = { w: W, h: Hh, g };
    }
    ctx.fillStyle = this.vig.g;
    ctx.fillRect(0, 0, W, Hh);
    if (this.quiet) {
      ctx.fillStyle = "rgba(12,18,44,.25)";
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }
  }
}
