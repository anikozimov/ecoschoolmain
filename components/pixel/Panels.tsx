/* eslint-disable react/no-unescaped-entities */
"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Flag, Send, X } from "lucide-react";
import timoImg from "@/public/timo-sm.webp";
import * as A from "@/lib/pixel/art";
import { CROPS, LAWS, SHOP, type Resident, type Title } from "@/lib/pixel/world";
import type { ChatRow } from "@/lib/pixel/net";

// ─────────────── UMUMIY PANEL ───────────────
export function Panel({ title, onClose, children, wide = false, top = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean; top?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    window.addEventListener("keydown", k);
    if (!ref.current?.contains(document.activeElement)) ref.current?.focus();
    return () => window.removeEventListener("keydown", k);
  }, []);
  return (
    <div
      className={`absolute inset-0 z-30 flex justify-center bg-[#0b1f1a]/45 p-0 sm:items-center sm:p-4 ${top ? "items-start pt-2" : "items-end"}`}
      onPointerDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-label={title}
        className={`pixel-panel w-full overflow-y-auto outline-none sm:rounded-2xl ${top ? "max-h-[60%] rounded-2xl mx-2" : "max-h-[85%] rounded-t-2xl"} ${wide ? "sm:max-w-2xl" : "sm:max-w-md"}`}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b-2 border-[#12302a] bg-[#f6efd9] px-4 py-3">
          <h2 className="font-display text-lg font-semibold">{title}</h2>
          <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded-lg border-2 border-[#12302a] bg-white hover:bg-[#fff6dc]" aria-label="Yopish">
            <X size={16} />
          </button>
        </div>
        <div className="p-4">{children}</div>
      </div>
    </div>
  );
}

export function PixBtn({ children, onClick, disabled, tone = "green", className = "", title }: { children: ReactNode; onClick?: () => void; disabled?: boolean; tone?: "green" | "gold" | "plain" | "red" | "blue"; className?: string; title?: string }) {
  const bg = { green: "bg-[#2f8f4e] text-white", gold: "bg-[#e0a92e] text-[#2b1d14]", plain: "bg-white text-[#12302a]", red: "bg-[#c8402a] text-white", blue: "bg-[#2d6fc4] text-white" }[tone];
  return (
    <button onClick={onClick} disabled={disabled} title={title} className={`pixel-btn ${bg} ${className}`}>
      {children}
    </button>
  );
}

// ─────────────── QAHRAMON KO'RINISHI ───────────────
export function CharPreview({ avatar, sprite, size = 64, gold = false, dir = 0 }: { avatar: A.Avatar; sprite?: string | null; size?: number; gold?: boolean; dir?: A.Dir }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const x = c.getContext("2d")!;
    x.imageSmoothingEnabled = false;
    const draw = (src: CanvasImageSource) => {
      x.clearRect(0, 0, 16, 24);
      x.drawImage(gold ? A.golden(src, `prev${JSON.stringify(avatar)}${sprite?.length ?? 0}`, 16, 24) : src, 0, 0);
    };
    if (sprite) {
      const im = new window.Image();
      im.onload = () => draw(im);
      im.src = sprite;
    } else draw(A.character(avatar, dir, 0));
  }, [avatar, sprite, gold, dir]);
  return <canvas ref={ref} width={16} height={24} style={{ width: size, height: size * 1.5, imageRendering: "pixelated" }} aria-hidden />;
}

// ─────────────── RASMDAN QAHRAMON ───────────────
// Rasm serverga yuborilmaydi: qurilmaning o'zida teri, soch, kiyim ranglari, soch uzunligi,
// ko'zoynak va soqol aniqlanadi. Ranglar aniq (#rrggbb) olinadi — palitraga yaxlitlanmaydi.
type RGB = [number, number, number];
const toHex = (c: RGB) => `#${c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("")}`;
const dist = (p: RGB, q: RGB) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]);
const lum = (p: RGB) => p[0] * 0.3 + p[1] * 0.59 + p[2] * 0.11;
function median(px: RGB[]): RGB | null {
  if (px.length < 4) return null;
  const m = (k: 0 | 1 | 2) => px.map((p) => p[k]).sort((a, b) => a - b)[Math.floor(px.length / 2)];
  return [m(0), m(1), m(2)];
}
// Ikki asosiy rang (k-means, k=2)
function twoColors(px: RGB[]): { a: RGB; b: RGB; share: number } | null {
  if (px.length < 8) return null;
  let a = px[0], b = px[px.length - 1];
  for (let it = 0; it < 8; it++) {
    const A: RGB[] = [], B: RGB[] = [];
    for (const p of px) (dist(p, a) <= dist(p, b) ? A : B).push(p);
    a = median(A) ?? a;
    b = median(B) ?? b;
  }
  const na = px.filter((p) => dist(p, a) <= dist(p, b)).length;
  return na >= px.length / 2 ? { a, b, share: 1 - na / px.length } : { a: b, b: a, share: na / px.length };
}

async function avatarFromPhoto(file: File, cur: A.Avatar): Promise<A.Avatar> {
  const url = URL.createObjectURL(file);
  try {
    const im = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new window.Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error("Rasmni o'qib bo'lmadi"));
      i.src = url;
    });
    const full = im.height > im.width * 1.6; // bo'yi uzun rasm — butun gavda
    const W = 60, H = full ? 120 : 80;
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const x = c.getContext("2d", { willReadFrequently: true })!;
    const ratio = W / H, s = Math.min(im.width, im.height * ratio);
    x.drawImage(im, (im.width - s) / 2, (im.height - s / ratio) / 2, s, s / ratio, 0, 0, W, H);
    const d = x.getImageData(0, 0, W, H).data;
    const region = (x0: number, y0: number, x1: number, y1: number, ok: (p: RGB) => boolean = () => true) => {
      const out: RGB[] = [];
      for (let y = Math.floor(y0 * H); y < y1 * H; y++)
        for (let xx = Math.floor(x0 * W); xx < x1 * W; xx++) {
          const i = (y * W + xx) * 4;
          const p: RGB = [d[i], d[i + 1], d[i + 2]];
          if (ok(p)) out.push(p);
        }
      return out;
    };
    // kadr ulushlari: portret yoki butun gavda
    const F = full
      ? { hair: [0.32, 0.01, 0.68, 0.07], face: [0.38, 0.09, 0.62, 0.18], eyes: [0.36, 0.1, 0.64, 0.13], jaw: [0.4, 0.16, 0.6, 0.2], top: [0.25, 0.27, 0.75, 0.5], legs: [0.3, 0.6, 0.7, 0.85], feet: [0.25, 0.92, 0.75, 0.99], side: [0.12, 0.18, 0.28, 0.3] }
      : { hair: [0.3, 0.04, 0.7, 0.2], face: [0.38, 0.32, 0.62, 0.55], eyes: [0.34, 0.34, 0.66, 0.42], jaw: [0.4, 0.55, 0.6, 0.64], top: [0.2, 0.8, 0.8, 0.99], legs: null, feet: null, side: [0.12, 0.5, 0.28, 0.72] };
    const bgs = [region(0, 0, 0.12, 0.1), region(0.88, 0, 1, 0.1)].map(median).filter(Boolean) as RGB[];
    const notBg = (p: RGB) => bgs.every((b) => dist(p, b) > 55);
    const skinLike = (p: RGB) => p[0] > 60 && p[0] > p[2] + 8 && p[0] >= p[1] && p[0] - p[1] < 90;
    const r4 = (k: number[] | null, ok?: (p: RGB) => boolean) => (k ? region(k[0], k[1], k[2], k[3], ok) : []);
    const skin = median(r4(F.face, skinLike)) ?? median(r4(F.face));
    const hairPx = r4(F.hair, (p) => notBg(p) && (!skin || dist(p, skin) > 60));
    const hair = median(hairPx);
    const out: A.Avatar = { ...cur, acc: [...(cur.acc ?? []).filter((a) => !["kozoynak", "soqol", "moylov"].includes(a))] };
    if (skin) out.skin = toHex(skin);
    if (hair && hairPx.length > 20) out.hair = toHex(hair);
    else if (skin) out.base = 11; // soch ko'rinmayapti — kalta
    // soch uzunligi
    if (hair && out.base !== 11) {
      const side = [...r4(F.side), ...r4(F.side ? [1 - F.side[2], F.side[1], 1 - F.side[0], F.side[3]] : null)];
      const longH = side.length > 0 && side.filter((p) => dist(p, hair) < 70).length / side.length > 0.45;
      if (cur.base !== 4 && cur.base !== 5) out.base = longH ? 1 : cur.base === 1 ? 0 : cur.base;
    }
    // ko'zoynak: ko'z chizig'ida qora ramka ko'p
    if (skin) {
      const band = r4(F.eyes);
      const dark = band.filter((p) => lum(p) < lum(skin) * 0.45).length / Math.max(1, band.length);
      if (dark > 0.28) out.acc!.push("kozoynak");
      const jaw = r4(F.jaw);
      const beard = jaw.filter((p) => lum(p) < lum(skin) * 0.6 && dist(p, skin) > 80).length / Math.max(1, jaw.length);
      if (beard > 0.45) out.acc!.push("soqol");
    }
    // ustki kiyim: ikki asosiy rang
    const torso = r4(F.top, notBg);
    const tc = twoColors(torso);
    if (tc) {
      out.topC = toHex(tc.a);
      if (tc.share > 0.12 && dist(tc.a, tc.b) > 90) {
        out.top2C = toHex(tc.b);
        // markazda ikkinchi rang — ochiq kurtka; qatorlab almashsa — sviter
        const mid = r4(full ? [0.44, 0.28, 0.56, 0.48] : [0.44, 0.82, 0.56, 0.98], notBg);
        const midB = mid.filter((p) => dist(p, tc.b) < dist(p, tc.a)).length / Math.max(1, mid.length);
        let flips = 0, prev = -1;
        const rows = full ? [0.3, 0.34, 0.38, 0.42, 0.46] : [0.83, 0.87, 0.91, 0.95];
        for (const ry of rows) {
          const row = region(0.3, ry, 0.7, ry + 0.02, notBg);
          const k = row.filter((p) => dist(p, tc.b) < dist(p, tc.a)).length > row.length / 2 ? 1 : 0;
          if (prev >= 0 && k !== prev) flips++;
          prev = k;
        }
        if (flips >= 2) out.top = 2;
        else if (midB > 0.55) out.top = 4;
        else if (lum(tc.b) > 200 && (cur.top ?? 0) === 0) out.top = 1;
      } else if ((cur.top ?? 0) === 4 || (cur.top ?? 0) === 2) out.top = 0;
    }
    if (full) {
      const legs = median(r4(F.legs, notBg));
      if (legs) {
        out.bottomC = toHex(legs);
        if (skin && dist(legs, skin) < 60) out.bottom = 2;
        else if (legs[2] > legs[0] + 25 && legs[2] > 90) out.bottom = 1; // ko'kish — jinsi
      }
      const feet = median(r4(F.feet, notBg));
      if (feet) {
        out.shoesC = toHex(feet);
        out.shoes = lum(feet) > 200 ? 0 : 1;
      }
    }
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ─────────────── GARDEROB ───────────────
function Swatches({ value, onChange, colors, label }: { value: string | number | undefined; onChange: (c: string) => void; colors: string[]; label: string }) {
  const cur = typeof value === "string" ? value.toLowerCase() : "";
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={label}>
      {colors.map((c) => (
        <button key={c} onClick={() => onChange(c)} aria-label={`${label}: ${c}`} className={`h-7 w-7 rounded-md border-2 ${cur === c.toLowerCase() ? "border-[#12302a] ring-2 ring-[#e0a92e]" : "border-[#12302a]/25"}`} style={{ background: c }} />
      ))}
      <label className="relative grid h-7 w-7 cursor-pointer place-items-center overflow-hidden rounded-md border-2 border-dashed border-[#12302a]/40 bg-white text-xs" title="Istalgan rang">
        🎨
        <input type="color" value={cur && /^#[0-9a-f]{6}$/.test(cur) ? cur : "#888888"} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" aria-label={`${label}: istalgan rang`} />
      </label>
    </div>
  );
}

function OptionGrid({ items, value, owned, base, apply, onPick, onBuy, size = 26 }: {
  items: { i: number; name: string; price?: number; key?: string }[]; value: number; owned: string[]; base: A.Avatar;
  apply: (av: A.Avatar, i: number) => A.Avatar; onPick: (i: number) => void; onBuy: (key: string, price: number, name: string) => void; size?: number;
}) {
  return (
    <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
      {items.map((it) => {
        const locked = !!it.key && !owned.includes(it.key);
        return (
          <button
            key={it.i}
            onClick={() => (locked ? onBuy(it.key!, it.price ?? 0, it.name) : onPick(it.i))}
            className={`relative flex flex-col items-center rounded-lg border-2 bg-[#e9f4ec] px-0.5 pb-1 pt-0.5 ${value === it.i ? "border-[#12302a] ring-2 ring-[#e0a92e]" : "border-transparent"}`}
            title={locked ? `${it.name} — 🪙${it.price} (Eko-bozor)` : it.name}
          >
            <CharPreview avatar={apply(base, it.i)} size={size} />
            <span className="mt-0.5 line-clamp-1 text-[10px] font-semibold leading-tight">{it.name}</span>
            {locked && <span className="absolute right-0.5 top-0.5 rounded bg-[#e0a92e] px-1 text-[9px] font-bold">🔒{it.price}</span>}
          </button>
        );
      })}
    </div>
  );
}

const PRESETS: A.Avatar[] = [
  { base: 0, skin: 1, hair: 0, top: 0, topC: "#2f8f4e", bottom: 1, bottomC: "#3a5a8a", shoes: 0, shoesC: "#2d6fc4" },
  { base: 8, skin: 0, hair: 2, top: 2, topC: "#e46aa0", top2C: "#f2efe6", bottom: 3, bottomC: "#1f2a44", shoes: 1 },
  { base: 2, skin: 2, hair: 4, top: 3, topC: "#2d6fc4", top2C: "#f2efe6", bottom: 4, bottomC: "#3b3b3b", shoes: 0, shoesC: "#c8402a" },
  { base: 9, skin: 1, hair: 3, top: 1, topC: "#e0a92e", top2C: "#ffffff", bottom: 0, bottomC: "#2f5a3a", shoes: 1, acc: ["kozoynak"] },
  { base: 7, skin: 3, hair: 0, top: 5, topC: "#1f2a44", top2C: "#c8402a", bottom: 0, bottomC: "#2a3550", shoes: 1 },
  { base: 5, skin: 1, hair: 0, top: 4, topC: "#7d4fb5", top2C: "#f2efe6", bottom: 3, bottomC: "#2a3550", shoes: 1 },
];
const HAIR_COLORS = ["#1c1c1c", "#2b1d14", "#5a3a22", "#8b5a2b", "#d9a441", "#f1e2b0", "#a33b20", "#6b6b6b"];

export function AvatarPanel({ initial, sprite, status, wardrobe, coins, onSave, onClearSprite, onBuy, onClose }: {
  initial: A.Avatar; sprite: string | null; status: string; wardrobe: string[]; coins: number;
  onSave: (av: A.Avatar, sprite: string | null) => Promise<void>; onClearSprite: () => Promise<void>;
  onBuy: (key: string) => Promise<boolean>; onClose: () => void;
}) {
  const [av, setAv] = useState<A.Avatar>(() => {
    const r = A.resolveAvatar(initial);
    return { ...initial, top: r.top, topC: r.topC, top2C: r.top2C, bottom: r.bottom, bottomC: r.bottomC, shoes: r.shoes, shoesC: r.shoesC, hat: r.hat, hatC: r.hatC, acc: [...r.acc] };
  });
  const [tab, setTab] = useState<"rasm" | "yuz" | "soch" | "ust" | "past" | "aks">("rasm");
  const [fromPhoto, setFromPhoto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [dir, setDir] = useState<A.Dir>(0);
  const set = (patch: Partial<A.Avatar>) => setAv((a) => ({ ...a, ...patch }));
  const hasAcc = (k: string) => (av.acc ?? []).includes(k);
  const toggleAcc = (k: string) => set({ acc: hasAcc(k) ? (av.acc ?? []).filter((x) => x !== k) : [...(av.acc ?? []), k].slice(-5) });
  const buy = async (key: string, price: number, name: string) => {
    if (coins < price) return setErr(`${name} uchun 🪙${price} kerak (sizda ${coins}). Tanga dehqonchilik va eko-vazifalardan keladi.`);
    if (!window.confirm(`${name} — 🪙${price}. Sotib olasizmi?`)) return;
    setErr("");
    await onBuy(key);
  };
  useEffect(() => {
    const t = setInterval(() => setDir((d) => ([0, 2, 1, 3] as A.Dir[])[([0, 2, 1, 3].indexOf(d) + 1) % 4]), 2500);
    return () => clearInterval(t);
  }, []);
  const tabs = [
    ["rasm", "📷 Rasmdan"],
    ["yuz", "Yuz"],
    ["soch", "Soch"],
    ["ust", "Ustki kiyim"],
    ["past", "Pastki / oyoq"],
    ["aks", "Aksessuar"],
  ] as const;
  return (
    <Panel title="Garderob" onClose={onClose} wide>
      <div className="grid gap-4 sm:grid-cols-[160px_1fr]">
        <div className="flex flex-row items-center gap-3 sm:flex-col">
          <div className="grid place-items-center rounded-xl border-2 border-[#12302a] bg-gradient-to-b from-[#cfe9d6] to-[#9fd27f] p-3">
            <CharPreview avatar={av} size={84} dir={dir} />
          </div>
          <div className="flex gap-1 sm:justify-center">
            {([0, 2, 1] as A.Dir[]).map((dd) => (
              <CharPreview key={dd} avatar={av} size={22} dir={dd} />
            ))}
          </div>
          <p className="text-center text-xs font-semibold">🪙 {coins}</p>
          {sprite && <p className="text-center text-[11px] text-[#5b6e69]">Eski rasmli avatar ({status === "approved" ? "tasdiqlangan" : status === "pending" ? "tekshiruvda" : "rad etilgan"}) saqlaganda olib tashlanadi.</p>}
        </div>
        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap gap-1">
            {tabs.map(([k, l]) => (
              <button key={k} onClick={() => setTab(k)} className={`rounded-lg border-2 px-2.5 py-1 text-xs font-bold ${tab === k ? "border-[#12302a] bg-[#e0a92e]" : "border-[#12302a]/20 bg-white"}`}>
                {l}
              </button>
            ))}
          </div>

          {tab === "rasm" && (
            <>
              <label className="block cursor-pointer rounded-xl border-2 border-dashed border-[#2f8f4e] bg-[#e9f4ec] p-3 text-sm hover:bg-[#dff0e4]">
                <p className="font-bold">📷 Rasmimdan qahramon yasash</p>
                <p className="mt-1 text-xs text-[#5b6e69]">Yuzingiz va kiyimingiz ko'rinadigan rasm tanlang (butun bo'yingiz tushgan rasm bo'lsa — shim va oyoq kiyim ham olinadi). Teri, soch, kiyim ranglari, soch uzunligi, ko'zoynak, soqol aniqlanadi. Rasm serverga yuborilmaydi.</p>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (!f) return;
                    if (f.size > 12 * 1024 * 1024) return setErr("Rasm 12 MB dan kichik bo'lsin");
                    try {
                      setAv(await avatarFromPhoto(f, av));
                      setFromPhoto(true);
                      setErr("");
                    } catch (x) {
                      setErr((x as Error).message);
                    }
                  }}
                />
              </label>
              {fromPhoto && <p className="rounded-lg bg-[#fff6dc] p-2 text-xs">✨ Qahramon rasmingizga qarab yasaldi. Boshqa bo'limlarda soch turi, kiyim turini aniqlashtiring yoki garderobdan boshqa kiyim tanlang.</p>}
              <p className="text-xs font-bold uppercase tracking-wider text-[#5b6e69]">Yoki tayyor qahramon</p>
              <div className="grid grid-cols-6 gap-1.5">
                {PRESETS.map((p, i) => (
                  <button key={i} onClick={() => setAv({ ...p })} className="grid place-items-center rounded-lg border-2 border-transparent bg-[#e9f4ec] py-1 hover:border-[#12302a]/40" aria-label={`Qahramon ${i + 1}`}>
                    <CharPreview avatar={p} size={26} />
                  </button>
                ))}
              </div>
            </>
          )}

          {tab === "yuz" && (
            <>
              <p className="text-sm font-semibold">Teri rangi</p>
              <Swatches value={typeof av.skin === "number" ? A.SKIN[av.skin] : av.skin} onChange={(c) => set({ skin: c })} colors={A.SKIN} label="Teri" />
              <p className="text-sm font-semibold">Yuz</p>
              <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
                {A.ACCESSORIES.filter((a) => ["sepkil", "kozoynak", "quyosh", "moylov", "soqol"].includes(a.key)).map((a) => {
                  const locked = !!a.wkey && !wardrobe.includes(a.wkey);
                  return (
                    <button key={a.key} onClick={() => (locked ? buy(a.wkey!, a.price ?? 0, a.name) : toggleAcc(a.key))} className={`relative flex flex-col items-center rounded-lg border-2 bg-[#e9f4ec] px-0.5 pb-1 pt-0.5 ${hasAcc(a.key) ? "border-[#12302a] ring-2 ring-[#e0a92e]" : "border-transparent"}`}>
                      <CharPreview avatar={{ ...av, acc: [...(av.acc ?? []).filter((x) => x !== a.key), a.key] }} size={26} />
                      <span className="mt-0.5 line-clamp-1 text-[10px] font-semibold">{a.name}</span>
                      {locked && <span className="absolute right-0.5 top-0.5 rounded bg-[#e0a92e] px-1 text-[9px] font-bold">🔒{a.price}</span>}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {tab === "soch" && (
            <>
              <OptionGrid items={A.HAIR_STYLES.map((n, i) => ({ i, name: n }))} value={av.base ?? 0} owned={wardrobe} base={{ ...av, hat: 0 }} apply={(a, i) => ({ ...a, base: i })} onPick={(i) => set({ base: i })} onBuy={buy} />
              <p className="text-sm font-semibold">Soch rangi</p>
              <Swatches value={typeof av.hair === "number" ? A.HAIR[av.hair] : av.hair} onChange={(c) => set({ hair: c })} colors={HAIR_COLORS} label="Soch rangi" />
            </>
          )}

          {tab === "ust" && (
            <>
              <OptionGrid items={A.TOPS} value={av.top ?? 0} owned={wardrobe} base={av} apply={(a, i) => ({ ...a, top: i })} onPick={(i) => set({ top: i })} onBuy={buy} />
              <p className="text-sm font-semibold">Asosiy rang</p>
              <Swatches value={av.topC} onChange={(c) => set({ topC: c })} colors={A.PALETTE} label="Ustki kiyim rangi" />
              <p className="text-sm font-semibold">Ikkinchi rang <span className="font-normal text-[#5b6e69]">(yo'l-yo'l, ichki ko'ylak, galstuk)</span></p>
              <Swatches value={av.top2C} onChange={(c) => set({ top2C: c })} colors={A.PALETTE} label="Ikkinchi rang" />
            </>
          )}

          {tab === "past" && (
            <>
              <OptionGrid items={A.BOTTOMS} value={av.bottom ?? 0} owned={wardrobe} base={av} apply={(a, i) => ({ ...a, bottom: i })} onPick={(i) => set({ bottom: i })} onBuy={buy} />
              <Swatches value={av.bottomC} onChange={(c) => set({ bottomC: c })} colors={["#2a3550", "#3a5a8a", "#5b6e8a", "#3b3b3b", "#4a3b2a", "#2f5a3a", "#6a2f2f", "#c9b48a", "#f2efe6", "#1f2a44"]} label="Pastki kiyim rangi" />
              <p className="text-sm font-semibold">Oyoq kiyim</p>
              <OptionGrid items={A.SHOES} value={av.shoes ?? 0} owned={wardrobe} base={av} apply={(a, i) => ({ ...a, shoes: i })} onPick={(i) => set({ shoes: i })} onBuy={buy} />
              <Swatches value={av.shoesC} onChange={(c) => set({ shoesC: c })} colors={["#3a2a22", "#1c1c1c", "#f2efe6", "#2d6fc4", "#c8402a", "#2f8f4e", "#8a5a2f"]} label="Oyoq kiyim rangi" />
            </>
          )}

          {tab === "aks" && (
            <>
              <p className="text-sm font-semibold">Bosh kiyim</p>
              <OptionGrid items={A.HATS} value={av.hat ?? 0} owned={wardrobe} base={av} apply={(a, i) => ({ ...a, hat: i })} onPick={(i) => set({ hat: i })} onBuy={buy} />
              <Swatches value={av.hatC} onChange={(c) => set({ hatC: c })} colors={A.PALETTE} label="Bosh kiyim va sharf rangi" />
              <p className="text-sm font-semibold">Aksessuarlar</p>
              <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
                {A.ACCESSORIES.filter((a) => ["soat", "sharf", "quloqchin", "ryukzak"].includes(a.key)).map((a) => {
                  const locked = !!a.wkey && !wardrobe.includes(a.wkey);
                  return (
                    <button key={a.key} onClick={() => (locked ? buy(a.wkey!, a.price ?? 0, a.name) : toggleAcc(a.key))} className={`relative flex flex-col items-center rounded-lg border-2 bg-[#e9f4ec] px-0.5 pb-1 pt-0.5 ${hasAcc(a.key) ? "border-[#12302a] ring-2 ring-[#e0a92e]" : "border-transparent"}`}>
                      <CharPreview avatar={{ ...av, acc: [...(av.acc ?? []).filter((x) => x !== a.key), a.key] }} size={26} dir={a.key === "ryukzak" ? 1 : 0} />
                      <span className="mt-0.5 line-clamp-1 text-[10px] font-semibold">{a.name}</span>
                      {locked && <span className="absolute right-0.5 top-0.5 rounded bg-[#e0a92e] px-1 text-[9px] font-bold">🔒{a.price}</span>}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-[#5b6e69]">Ko'pi bilan 5 ta aksessuar. 🔒 belgili kiyimlar Eko-bozordan o'yin tangasiga olinadi.</p>
            </>
          )}

          {err && <p className="text-sm font-semibold text-[#c8402a]">{err}</p>}
          <PixBtn
            disabled={busy}
            className="w-full"
            onClick={async () => {
              setBusy(true);
              try {
                if (sprite) await onClearSprite();
                await onSave(av, null);
                onClose();
              } catch (x) {
                setErr((x as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Saqlanmoqda…" : "Kiyinish va saqlash"}
          </PixBtn>
        </div>
      </div>
    </Panel>
  );
}

// ─────────────── DO'KON ───────────────
export function ShopPanel({ coins, upgrades, pet, house, inClass, onBuy, onClose, onWardrobe }: {
  coins: number; upgrades: string[]; pet: string | null; house: { roof: string; wall: string }; inClass: boolean;
  onBuy: (key: string, cat: string) => void; onClose: () => void; onWardrobe?: () => void;
}) {
  const [tab, setTab] = useState<"place" | "upgrade" | "look" | "pet" | "wear">("place");
  const items = SHOP.filter((s) => (tab === "look" ? s.cat === "roof" || s.cat === "wall" : s.cat === tab));
  const owned = (k: string, cat: string) => (cat === "upgrade" && upgrades.includes(k)) || (cat === "pet" && pet === k.slice(4)) || (cat === "roof" && house.roof === k.slice(5)) || (cat === "wall" && house.wall === k.slice(5));
  return (
    <Panel title="Eko-bozor" onClose={onClose} wide>
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1">
          {(
            [
              ["place", "Hovli"],
              ["upgrade", "Yaxshilash"],
              ["look", "Uy ko'rinishi"],
              ["pet", "Uy hayvoni"],
              ["wear", "👕 Kiyim"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} className={`rounded-lg border-2 px-3 py-1 text-sm font-bold ${tab === k ? "border-[#12302a] bg-[#e0a92e]" : "border-[#12302a]/25 bg-white"}`}>
              {l}
            </button>
          ))}
        </div>
        <span className="rounded-lg border-2 border-[#12302a] bg-[#fff6dc] px-2 py-1 text-sm font-bold">🪙 {coins}</span>
      </div>
      {tab === "wear" && (
        <div className="rounded-xl border-2 border-[#12302a]/15 bg-white p-3 text-sm">
          <p className="font-bold">Garderobda 40 dan ortiq kiyim va aksessuar</p>
          <p className="mt-1 text-[#5b6e69]">Futbolka, ko'ylak, sviter, xudi, kurtka, maktab formasi, jinsi, yubka, qalpoq, ko'zoynak, sharf va boshqalar — bepul. Maxsus kiyimlar o'yin tangasiga:</p>
          <ul className="mt-2 grid grid-cols-2 gap-1 text-xs">
            <li>🧥 Chopon — 🪙60</li>
            <li>⚽ Sport formasi — 🪙45</li>
            <li>🎧 Quloqchin — 🪙50</li>
            <li>🕶 Quyosh ko'zoynagi — 🪙40</li>
            <li>🎩 Shlyapa — 🪙40</li>
            <li>🥾 Etik — 🪙35</li>
            <li>🎒 Ryukzak — 🪙30</li>
          </ul>
          <PixBtn tone="gold" className="mt-3 w-full" onClick={onWardrobe}>Garderobni ochish</PixBtn>
        </div>
      )}
      {tab === "place" && !inClass && <p className="mb-3 rounded-lg bg-[#fff6dc] p-2 text-xs">Hovli buyumlarini qo'yish uchun sinf ko'changizdagi uyingizga boring.</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        {items.map((it) => {
          const has = owned(it.key, it.cat);
          return (
            <div key={it.key} className="flex items-center gap-3 rounded-xl border-2 border-[#12302a]/20 bg-white p-2">
              <ItemIcon item={it.key} cat={it.cat} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold">{it.name}</p>
                {it.desc && <p className="text-xs leading-4 text-[#5b6e69]">{it.desc}</p>}
              </div>
              <PixBtn tone={has ? "plain" : "gold"} disabled={has || coins < it.price || (it.cat === "place" && !inClass)} onClick={() => onBuy(it.key, it.cat)}>
                {has ? "Bor" : `🪙${it.price}`}
              </PixBtn>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-[#5b6e69]">Tanga dehqonchilik, chiqindi yig'ish va eng ko'p — haqiqiy eko-vazifalar orqali keladi.</p>
    </Panel>
  );
}

function ItemIcon({ item, cat }: { item: string; cat: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const x = c.getContext("2d")!;
    x.imageSmoothingEnabled = false;
    x.clearRect(0, 0, 24, 24);
    if (cat === "place") x.drawImage(A.placeable(item), 4, 0);
    else if (cat === "pet") x.drawImage(A.pet(item.slice(4), 0), 5, 8);
    else if (cat === "roof") {
      x.fillStyle = A.ROOF[item.slice(5)]?.[0] ?? "#c8402a";
      x.beginPath();
      x.moveTo(2, 14);
      x.lineTo(12, 4);
      x.lineTo(22, 14);
      x.fill();
      x.fillStyle = "#efe3c6";
      x.fillRect(5, 14, 14, 8);
    } else if (cat === "wall") {
      x.fillStyle = A.WALL[item.slice(5)]?.[0] ?? "#efe3c6";
      x.fillRect(4, 8, 16, 14);
      x.fillStyle = "#7a4a2a";
      x.fillRect(10, 14, 4, 8);
    } else if (item === "kompost") {
      x.fillStyle = "#7a4a2a";
      x.fillRect(4, 8, 16, 14);
      x.fillStyle = "#58b45a";
      x.fillRect(6, 5, 12, 4);
    } else {
      x.fillStyle = "#1f2a44";
      x.fillRect(3, 6, 18, 11);
      x.fillStyle = "#5ab8e6";
      x.fillRect(4, 7, 8, 4);
      x.fillRect(13, 7, 7, 4);
      x.fillRect(4, 12, 8, 4);
      x.fillRect(13, 12, 7, 4);
      x.fillStyle = "#8a8f99";
      x.fillRect(11, 17, 2, 6);
    }
  }, [item, cat]);
  return <canvas ref={ref} width={24} height={24} className="shrink-0 rounded-lg bg-[#e9f4ec]" style={{ width: 48, height: 48, imageRendering: "pixelated" }} aria-hidden />;
}

// ─────────────── EKISH ───────────────
export function SeedPanel({ coins, golden, lastCrop, onPlant, onClose }: { coins: number; golden: number; lastCrop: string | null | undefined; onPlant: (crop: string, golden: boolean) => void; onClose: () => void }) {
  const [useGold, setUseGold] = useState(false);
  const best = lastCrop ? CROPS[lastCrop]?.next : null;
  return (
    <Panel title="Nima ekamiz?" onClose={onClose}>
      {best && <p className="mb-3 rounded-lg bg-[#e9f4ec] p-2 text-xs">💡 Almashlab ekish: bu paykalda oldin <b>{CROPS[lastCrop!].name}</b> bo'lgan — endi <b>{CROPS[best].name}</b> eksangiz +25% XP.</p>}
      <div className="space-y-2">
        {Object.entries(CROPS).map(([k, c]) => (
          <button key={k} disabled={!useGold && coins < c.seed} onClick={() => onPlant(k, useGold)} className={`flex w-full items-center gap-3 rounded-xl border-2 bg-white p-2 text-left disabled:opacity-50 ${best === k ? "border-[#2f8f4e]" : "border-[#12302a]/20"}`}>
            <CropIcon crop={k} golden={useGold} />
            <div className="flex-1">
              <p className="font-bold">
                {c.name} {best === k && <span className="ml-1 rounded bg-[#2f8f4e] px-1.5 py-0.5 text-[10px] text-white">+25%</span>}
              </p>
              <p className="text-xs text-[#5b6e69]">
                {c.hours} soat · +{useGold ? c.xp * 5 : c.xp} XP · +{c.coins} tanga · hech qachon chirimaydi
              </p>
            </div>
            <span className="font-bold">{useGold ? "🌟1" : `🪙${c.seed}`}</span>
          </button>
        ))}
      </div>
      <label className={`mt-3 flex items-center gap-2 rounded-lg border-2 p-2 text-sm ${golden ? "border-[#e0a92e] bg-[#fff6dc]" : "border-[#12302a]/15 opacity-60"}`}>
        <input type="checkbox" disabled={!golden} checked={useGold} onChange={(e) => setUseGold(e.target.checked)} />
        <span>
          🌟 Oltin urug' ishlatish ({golden} ta) — <b>5× XP</b>, kunlik chegaraga kirmaydi. Haqiqiy eko-vazifa uchun beriladi.
        </span>
      </label>
    </Panel>
  );
}

export function CropIcon({ crop, golden = false, stage = 3 }: { crop: string; golden?: boolean; stage?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const x = ref.current?.getContext("2d");
    if (!x) return;
    x.imageSmoothingEnabled = false;
    x.clearRect(0, 0, 16, 16);
    x.drawImage(A.soilTile(true), 0, 0);
    x.drawImage(A.crop(crop, stage, golden), 0, 0);
  }, [crop, golden, stage]);
  return <canvas ref={ref} width={16} height={16} className="shrink-0 rounded-md" style={{ width: 40, height: 40, imageRendering: "pixelated" }} aria-hidden />;
}

// ─────────────── QONUNLAR ───────────────
export function LawsPanel({ onClose }: { onClose: () => void }) {
  return (
    <Panel title="Pixel Olami qonunlari" onClose={onClose} wide>
      <ol className="space-y-2">
        {LAWS.map((l) => (
          <li key={l.n} className="rounded-xl border-2 border-[#12302a]/15 bg-white p-3">
            <p className="font-bold">
              {l.n}. {l.title}
            </p>
            <p className="mt-0.5 text-sm">{l.text}</p>
            <p className="mt-1 text-xs font-semibold text-[#9c2f1e]">⚖️ {l.penalty}</p>
          </li>
        ))}
      </ol>
      <div className="mt-3 rounded-xl bg-[#fff6dc] p-3 text-xs leading-5">
        <p>🔒 <b>Qamoqxona:</b> 1–15 daqiqa, faqat qayd etilgan dalil bo'yicha. Admin har qanday qamashni bekor qila oladi.</p>
        <p>🏛 <b>Impichment:</b> muddat davomida 2 marta qamalgan Hokim yoki Prezident unvonidan mahrum bo'ladi.</p>
        <p>🌙 <b>Tun (22:00–06:00):</b> dehqonchilik yopiq — yaxshi uxlang!</p>
        <p>⏱ <b>Kunlik chegara:</b> 50 energiya, o'yindan 50 XP va 30 tanga. Haqiqiy eko-vazifalar chegarasiz mukofot beradi.</p>
      </div>
    </Panel>
  );
}

// ─────────────── UNVONLAR VA SAYLOV ───────────────
export function TitlesPanel({ titles, myId, myClass, decrees, candidates, onDecree, onClaim, onRecommend, onClose }: {
  titles: Title[]; myId: string; myClass: string | null; decrees: { id: number; kind: string; text: string; class_name: string | null; scope: string }[];
  candidates: { id: string; name: string }[];
  onDecree: (k: string) => void; onClaim: (id: number) => void; onRecommend: (id: string) => void; onClose: () => void;
}) {
  const prez = titles.find((t) => t.kind === "prezident");
  const hokims = titles.filter((t) => t.kind === "hokim").sort((a, b) => (a.class_name ?? "").localeCompare(b.class_name ?? "", "uz", { numeric: true }));
  const amHokim = hokims.some((h) => h.student_id === myId);
  const amPrez = prez?.student_id === myId;
  const [cand, setCand] = useState("");
  const energy = decrees.find((d) => d.kind === "energy" && (d.class_name ?? "").toUpperCase() === (myClass ?? "").toUpperCase());
  return (
    <Panel title="Unvonlar va saylov" onClose={onClose} wide>
      <div className="mb-4 rounded-xl border-2 border-[#12302a]/15 bg-white p-3">
        <p className="text-xs font-bold uppercase tracking-wider text-[#5b6e69]">📜 Bugungi farmonlar</p>
        {decrees.length === 0 ? (
          <p className="mt-1 text-sm text-[#5b6e69]">Bugun hali farmon chiqmagan.</p>
        ) : (
          <ul className="mt-1 space-y-1 text-sm">
            {decrees.map((d) => (
              <li key={d.id}>{d.scope === "school" ? "👑" : "🏛"} {d.text}</li>
            ))}
          </ul>
        )}
      </div>
      <div className="rounded-xl border-2 border-[#e0a92e] bg-gradient-to-b from-[#fff6dc] to-white p-3">
        <p className="text-xs font-bold uppercase tracking-wider text-[#9a6307]">Maktab Prezidenti · shu oy</p>
        {prez ? (
          <div className="mt-2 flex items-center gap-3">
            <CharPreview avatar={A.autoAvatar(prez.student_id, prez.avatar)} sprite={prez.sprite} size={36} gold />
            <div>
              <p className="font-display text-lg font-semibold">{prez.full_name}</p>
              <p className="text-xs text-[#5b6e69]">{prez.class_name} · {prez.xp} XP shu oy</p>
              {prez.impeached_name && <p className="text-xs text-[#9c2f1e]">⚖️ {prez.impeached_name} impichment qilingan</p>}
            </div>
          </div>
        ) : (
          <p className="mt-1 text-sm">Hali hech kim yo'q — shu oy eng ko'p XP to'plagan o'quvchi Prezident bo'ladi.</p>
        )}
      </div>
      <p className="mt-4 text-xs font-bold uppercase tracking-wider text-[#5b6e69]">Sinf hokimlari · shu hafta</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {hokims.length === 0 && <p className="text-sm">Shu hafta hali XP to'plangan emas.</p>}
        {hokims.map((h) => (
          <div key={h.class_name} className="flex items-center gap-2 rounded-xl border-2 border-[#12302a]/15 bg-white p-2">
            <CharPreview avatar={A.autoAvatar(h.student_id, h.avatar)} sprite={h.sprite} size={22} gold />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">
                {h.class_name}: {h.full_name}
              </p>
              <p className="text-xs text-[#5b6e69]">
                {h.xp} XP{h.impeached_name ? ` · ${h.impeached_name} impichment` : ""}
              </p>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-[#5b6e69]">Hokim — har dushanbadan haftalik eng ko'p XP; Prezident — oylik. 2 marta qamalgan unvondan mahrum bo'ladi.</p>
      <p className="mt-1 text-xs text-[#5b6e69]">👑 Prezident o'yinda toj, qizil plash va oltin lenta kiyadi; 🧢 hokim — o'zbek do'ppisi va yashil lenta; 👮 politsiya — furajka va nishon.</p>
      {energy && !amHokim && (
        <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-[#e9f4ec] p-3 text-sm">
          <span>{energy.text}</span>
          <PixBtn onClick={() => onClaim(energy.id)}>Olish</PixBtn>
        </div>
      )}
      {amHokim && (
        <div className="mt-4 rounded-xl border-2 border-[#2f8f4e] bg-[#e9f4ec] p-3">
          <p className="font-bold">🏛 Siz sinf hokimisiz! Kuniga bitta farmon:</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <PixBtn onClick={() => onDecree("energy")}>+5 energiya sinfga</PixBtn>
            <PixBtn tone="blue" onClick={() => onDecree("water_day")}>Sug'orish kuni</PixBtn>
            <PixBtn tone="plain" onClick={() => onDecree("clean_day")}>Tozalik kuni</PixBtn>
          </div>
        </div>
      )}
      {amPrez && (
        <div className="mt-4 rounded-xl border-2 border-[#e0a92e] bg-[#fff6dc] p-3">
          <p className="font-bold">👑 Siz maktab Prezidentisiz!</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <PixBtn tone="gold" onClick={() => onDecree("fair")}>Eko-yarmarka (24 soat)</PixBtn>
            <PixBtn onClick={() => onDecree("mission")}>Maktab missiyasi</PixBtn>
          </div>
          <div className="mt-3 flex gap-2">
            <select value={cand} onChange={(e) => setCand(e.target.value)} className="min-w-0 flex-1 rounded-lg border-2 border-[#12302a]/30 bg-white px-2 text-sm" aria-label="Politsiyaga nomzod">
              <option value="">Politsiyaga nomzod…</option>
              {candidates.filter((c) => c.id !== myId).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <PixBtn tone="blue" disabled={!cand} onClick={() => cand && onRecommend(cand)}>
              Tavsiya
            </PixBtn>
          </div>
          <p className="mt-1 text-xs text-[#5b6e69]">Admin tasdiqlagach o'quvchi politsiya nishonini oladi.</p>
        </div>
      )}
    </Panel>
  );
}

// ─────────────── POLITSIYA ───────────────
export type Violation = { id: number; player: string; law: number; source: string; evidence: string; created_at: string; name?: string };
export function PolicePanel({ list, onAct, onClose }: { list: Violation[]; onAct: (id: number, action: "jail" | "dismiss", minutes?: number) => void; onClose: () => void }) {
  return (
    <Panel title="Politsiya bo'limi" onClose={onClose} wide>
      <p className="mb-3 rounded-lg bg-[#d3e5f5] p-2 text-xs leading-5">
        Siz faqat <b>tizim qayd etgan dalil</b> bo'yicha qaror qabul qilasiz. Shubhali bo'lsa — rad eting. Noto'g'ri qamash admin tomonidan bekor qilinadi va 2 ta xatodan keyin nishon olinadi (3-qonun). 5 daqiqada ko'rilmagan signal adminga o'tadi.
      </p>
      {list.length === 0 && <p className="py-6 text-center text-sm">🌿 Ochiq signallar yo'q. Maktab tinch!</p>}
      <div className="space-y-2">
        {list.map((v) => (
          <div key={v.id} className="rounded-xl border-2 border-[#12302a]/15 bg-white p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="font-bold">{v.name ?? "O'quvchi"}</p>
              <span className="text-xs text-[#5b6e69]">
                {v.law}-qonun · {new Date(v.created_at).toLocaleTimeString("uz-UZ", { hour: "2-digit", minute: "2-digit" })}
              </span>
            </div>
            <p className="mt-1 break-words rounded bg-[#f6efd9] p-2 text-sm">{v.evidence}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <PixBtn tone="red" onClick={() => onAct(v.id, "jail", 5)}>Qamoq 5 daq</PixBtn>
              <PixBtn tone="red" onClick={() => onAct(v.id, "jail", 15)}>15 daq</PixBtn>
              <PixBtn tone="plain" onClick={() => onAct(v.id, "dismiss")}>Rad etish</PixBtn>
            </div>
          </div>
        ))}
      </div>
    </Panel>
  );
}

// ─────────────── CHAT ───────────────
export function ChatBox({ rows, myId, muted, channel, setChannel, onSend, onReport, compact = false }: {
  rows: ChatRow[]; myId: string; muted: string | null; channel: "class" | "school"; setChannel: (c: "class" | "school") => void;
  onSend: (t: string) => Promise<boolean>; onReport: (id: number) => void; compact?: boolean;
}) {
  const [text, setText] = useState("");
  const [cool, setCool] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [rows.length, channel]);
  useEffect(() => {
    if (cool <= 0) return;
    const t = setTimeout(() => setCool((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cool]);
  const send = async () => {
    const t = text.trim();
    if (!t || cool > 0) return;
    if (await onSend(t)) setText("");
    setCool(3);
    inputRef.current?.focus(); // telefonda klaviatura yopilib qolmasin
  };
  return (
    <div className={`flex min-h-0 flex-col ${compact ? "h-full" : "h-72"}`}>
      <div className="flex gap-1 p-1.5">
        {(["class", "school"] as const).map((c) => (
          <button key={c} onClick={() => setChannel(c)} className={`flex-1 rounded-md border-2 py-1 text-xs font-bold ${channel === c ? "border-[#12302a] bg-[#e0a92e]" : "border-[#12302a]/20 bg-white"}`}>
            {c === "class" ? "Sinf ko'chasi" : "Maktab maydoni"}
          </button>
        ))}
      </div>
      <div ref={list} className="min-h-0 flex-1 space-y-1 overflow-y-auto px-2 pb-2" aria-live="polite">
        {rows.length === 0 && <p className="py-4 text-center text-xs text-[#5b6e69]">Hali xabar yo'q. Salom yozing!</p>}
        {rows.map((m) => (
          <div key={m.id} className="group flex items-start gap-1 text-[13px] leading-5">
            <p className="min-w-0 flex-1 break-words">
              <b className={m.author === myId ? "text-[#1f7a45]" : ""}>{(m.author_name ?? "O'quvchi").split(" ")[0]}:</b> {m.text}
            </p>
            {m.author !== myId && (
              <button onClick={() => onReport(m.id)} className="shrink-0 rounded p-0.5 text-[#5b6e69] opacity-60 hover:bg-[#fde3dc] hover:text-[#c8402a] hover:opacity-100" title="Shikoyat qilish" aria-label="Shikoyat qilish">
                <Flag size={12} />
              </button>
            )}
          </div>
        ))}
      </div>
      {muted ? (
        <p className="border-t-2 border-[#12302a]/15 p-2 text-center text-xs font-semibold text-[#9c2f1e]">🔇 Chat {muted} gacha yopiq</p>
      ) : (
        <form
          className="flex gap-1 border-t-2 border-[#12302a]/15 p-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <input
            ref={inputRef}
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, 60))}
            maxLength={60}
            placeholder="Xabar (60 belgi)…"
            enterKeyHint="send"
            autoComplete="off"
            autoCorrect="off"
            className="min-w-0 flex-1 rounded-md border-2 border-[#12302a]/30 bg-white px-2 py-1.5 text-base outline-none focus:border-[#2f8f4e] sm:py-1 sm:text-sm"
            aria-label="Chat xabari"
          />
          <span className="self-center text-[10px] tabular-nums text-[#5b6e69]">{60 - text.length}</span>
          <button disabled={cool > 0 || !text.trim()} onPointerDown={(e) => e.preventDefault()} className="pixel-btn bg-[#2f8f4e] px-3 text-white" aria-label="Yuborish">
            {cool > 0 ? cool : <Send size={14} />}
          </button>
        </form>
      )}
    </div>
  );
}

// ─────────────── TIMO O'RGATUVCHI (60 soniya) ───────────────
const STEPS = [
  { t: "Salom! Men Timo 🌱 Pixel Olamiga xush kelibsiz! Bu yerda sinfdoshlaringiz bilan birga yashaysiz.", wait: null },
  { t: "Yurish: klaviaturada WASD / strelkalar, telefonda pastdagi tugmalar yoki ekranga bosing. Qani, biroz yuring!", wait: "move" },
  { t: "Bu — sizning uyingiz va 6 ta paykalingiz. Bo'sh paykalga bosing va urug' eking. Ekinlar 4–12 soatda pishadi va hech qachon chirimaydi.", wait: "plant" },
  { t: "Sinfdoshlaringiz fermasini sug'orsangiz — ikkalangizga +15 XP! Bu do'stlik o'yini, raqobat emas.", wait: null },
  { t: "Eng muhimi: haqiqiy eko-vazifa (daraxt ekish, chiqindi saralash…) tasdiqlansa — +100 XP, +60 tanga, +30 energiya va 🌟 Oltin urug'!", wait: null },
  { t: "Portal orqali maktab maydoniga o'tasiz: bozor, ko'l, bog' va Prezident haykali o'sha yerda. Qonunlarni o'qing — odob hammadan muhim. Omad!", wait: null },
];

export function Tutorial({ progress, onDone, onFocusHome }: { progress: { moved: boolean; planted: boolean }; onDone: () => void; onFocusHome: () => void }) {
  const [i, setI] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const step = STEPS[i];
  const dur = step.wait === "plant" ? 20 : 10;
  const waitOk = !step.wait || (step.wait === "move" && progress.moved) || (step.wait === "plant" && progress.planted);
  const go = (n: number) => {
    if (n >= STEPS.length) return;
    setI(n);
    setElapsed(0);
    if (n === 2) onFocusHome();
  };
  useEffect(() => {
    const t = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const shouldAdvance = i < STEPS.length - 1 && ((step.wait && waitOk && elapsed >= 2) || elapsed >= dur);
  useEffect(() => {
    if (!shouldAdvance) return;
    const t = setTimeout(() => go(i + 1), 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldAdvance, i]);
  return (
    <div className="pointer-events-none absolute inset-x-2 bottom-[13rem] z-20 flex justify-center sm:bottom-6">
      <div className="pixel-panel pointer-events-auto flex max-w-lg items-start gap-3 rounded-2xl p-3">
        <Image src={timoImg} alt="Timo" width={56} height={56} className="h-14 w-14 shrink-0" />
        <div className="min-w-0">
          <p className="text-sm leading-5">{step.t}</p>
          <div className="mt-2 flex items-center gap-2">
            <div className="flex gap-1">
              {STEPS.map((_, k) => (
                <span key={k} className={`h-1.5 w-4 rounded-full ${k <= i ? "bg-[#2f8f4e]" : "bg-[#12302a]/15"}`} />
              ))}
            </div>
            <span className="flex-1" />
            {i < STEPS.length - 1 ? (
              <>
                <button onClick={onDone} className="text-xs underline">
                  O'tkazib yuborish
                </button>
                <PixBtn onClick={() => go(i + 1)}>Keyingi</PixBtn>
              </>
            ) : (
              <PixBtn onClick={onDone}>Boshladik!</PixBtn>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function HouseCard({ r, mine, onClose, onShop, onAvatar }: { r: Resident; mine: boolean; onClose: () => void; onShop: () => void; onAvatar: () => void }) {
  const growing = r.plots.filter((p) => p.crop).length;
  return (
    <Panel title={mine ? "Uyim" : `${(r.name ?? "").split(" ")[0]}ning uyi`} onClose={onClose}>
      <div className="flex items-center gap-3">
        <CharPreview avatar={A.autoAvatar(r.id, r.avatar)} sprite={r.sprite} size={40} />
        <div>
          <p className="font-display text-lg font-semibold">{r.name}</p>
          <p className="text-sm text-[#5b6e69]">
            {growing}/6 paykalda ekin{r.pet ? ` · uy hayvoni: ${r.pet}` : ""}
            {r.police ? " · 👮 politsiya" : ""}
          </p>
        </div>
      </div>
      {mine ? (
        <div className="mt-4 flex flex-wrap gap-2">
          <PixBtn tone="gold" onClick={onShop}>Eko-bozor</PixBtn>
          <PixBtn tone="plain" onClick={onAvatar}>Avatarni o'zgartirish</PixBtn>
        </div>
      ) : (
        <p className="mt-3 text-sm">Sinfdoshingiz fermasini sug'orib yordam bering — ikkalangiz ham +15 XP olasiz (kuniga bir marta).</p>
      )}
    </Panel>
  );
}
