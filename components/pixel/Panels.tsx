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
export function Panel({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    ref.current?.focus();
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="absolute inset-0 z-30 flex items-end justify-center bg-[#0b1f1a]/45 p-0 sm:items-center sm:p-4" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-label={title}
        className={`pixel-panel max-h-[85%] w-full overflow-y-auto rounded-t-2xl outline-none sm:rounded-2xl ${wide ? "sm:max-w-2xl" : "sm:max-w-md"}`}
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

// ─────────────── AVATAR ───────────────
const PRESETS: A.Avatar[] = [
  { base: 0, skin: 1, hair: 0, shirt: 0, pants: 0 },
  { base: 1, skin: 0, hair: 2, shirt: 7, pants: 3 },
  { base: 2, skin: 2, hair: 4, shirt: 1, pants: 0 },
  { base: 3, skin: 1, hair: 3, shirt: 3, pants: 5 },
  { base: 4, skin: 3, hair: 0, shirt: 6, pants: 2 },
  { base: 5, skin: 1, hair: 0, shirt: 4, pants: 3 },
];

async function pixelate(file: File, body: A.Avatar): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const im = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new window.Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error("Rasmni o'qib bo'lmadi"));
      i.src = url;
    });
    // yuz qismi: markazdan kvadrat → 8×8
    const face = document.createElement("canvas");
    face.width = 8;
    face.height = 8;
    const f = face.getContext("2d")!;
    const s = Math.min(im.width, im.height) * 0.72;
    f.imageSmoothingEnabled = true;
    f.drawImage(im, (im.width - s) / 2, (im.height - s) / 2 - s * 0.06, s, s, 0, 0, 8, 8);
    const fd = f.getImageData(0, 0, 8, 8);
    for (let i = 0; i < fd.data.length; i += 4) for (let k = 0; k < 3; k++) fd.data[i + k] = Math.round(fd.data[i + k] / 36) * 36;
    f.putImageData(fd, 0, 0);
    const c = document.createElement("canvas");
    c.width = 16;
    c.height = 24;
    const x = c.getContext("2d")!;
    x.imageSmoothingEnabled = false;
    const bodyImg = A.character(body, 0, 0);
    x.drawImage(bodyImg, 0, 0);
    x.drawImage(face, 4, 3);
    x.drawImage(bodyImg, 0, 0, 16, 3, 0, 0, 16, 3);
    return c.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function AvatarPanel({ initial, sprite, status, onSave, onClearSprite, onClose }: {
  initial: A.Avatar; sprite: string | null; status: string;
  onSave: (av: A.Avatar, sprite: string | null) => Promise<void>; onClearSprite: () => Promise<void>; onClose: () => void;
}) {
  const [av, setAv] = useState<A.Avatar>({ base: 0, skin: 0, hair: 0, shirt: 0, pants: 0, ...initial });
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const row = (label: string, key: keyof A.Avatar, colors: string[] | null, n: number) => (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm font-semibold">{label}</span>
      <div className="flex flex-wrap justify-end gap-1.5">
        {Array.from({ length: n }, (_, i) => (
          <button
            key={i}
            onClick={() => setAv((a) => ({ ...a, [key]: i }))}
            aria-label={`${label} ${i + 1}`}
            className={`h-7 min-w-7 rounded-md border-2 px-1 text-[11px] font-bold ${av[key] === i ? "border-[#12302a] ring-2 ring-[#e0a92e]" : "border-[#12302a]/30"}`}
            style={colors ? { background: colors[i] } : undefined}
          >
            {colors ? "" : A.HAIR_STYLES[i]}
          </button>
        ))}
      </div>
    </div>
  );
  return (
    <Panel title="Avatarim" onClose={onClose} wide>
      <div className="grid gap-5 sm:grid-cols-[150px_1fr]">
        <div className="flex flex-col items-center gap-2">
          <div className="grid place-items-center rounded-xl border-2 border-[#12302a] bg-[#cfe9d6] p-3">
            <CharPreview avatar={av} sprite={photo ?? null} size={84} />
          </div>
          {sprite && !photo && (
            <div className="text-center text-xs">
              <p className="font-semibold">Rasmli avatar: {status === "approved" ? "✅ tasdiqlangan" : status === "pending" ? "⏳ Eco Team tekshirmoqda" : status === "rejected" ? "❌ rad etilgan" : ""}</p>
              <button className="mt-1 underline" onClick={() => onClearSprite()}>
                Rasmni olib tashlash
              </button>
            </div>
          )}
        </div>
        <div className="space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-[#5b6e69]">Tayyor qahramonlar</p>
          <div className="grid grid-cols-6 gap-1.5">
            {PRESETS.map((p, i) => (
              <button key={i} onClick={() => setAv(p)} className={`grid place-items-center rounded-lg border-2 bg-[#e9f4ec] py-1 ${av.base === p.base && av.shirt === p.shirt ? "border-[#12302a]" : "border-transparent"}`} aria-label={`Qahramon ${i + 1}`}>
                <CharPreview avatar={p} size={26} />
              </button>
            ))}
          </div>
          {row("Soch turi", "base", null, 6)}
          {row("Teri", "skin", A.SKIN, 5)}
          {row("Soch rangi", "hair", A.HAIR, 8)}
          {row("Ko'ylak", "shirt", A.SHIRT, 8)}
          {row("Shim", "pants", A.PANTS, 6)}
          <div className="rounded-xl border-2 border-dashed border-[#12302a]/40 p-3 text-sm">
            <p className="font-semibold">📷 O'z rasmingizdan pixel avatar</p>
            <p className="mt-1 text-xs text-[#5b6e69]">Rasm qurilmangizning o'zida 16×24 pikselga aylantiriladi — serverga asl rasm yuborilmaydi. Faqat o'z rasmingizni tanlang (7-qonun); Eco Team tasdiqlagach boshqalarga ko'rinadi.</p>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="mt-2 block w-full text-xs"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                if (f.size > 8 * 1024 * 1024) return setErr("Rasm 8 MB dan kichik bo'lsin");
                try {
                  setPhoto(await pixelate(f, av));
                  setErr("");
                } catch (x) {
                  setErr((x as Error).message);
                }
              }}
            />
            {photo && (
              <button className="mt-1 text-xs underline" onClick={() => setPhoto(null)}>
                Rasmsiz davom etish
              </button>
            )}
          </div>
          {err && <p className="text-sm font-semibold text-[#c8402a]">{err}</p>}
          <PixBtn
            disabled={busy}
            className="w-full"
            onClick={async () => {
              setBusy(true);
              try {
                await onSave(av, photo);
                onClose();
              } catch (x) {
                setErr((x as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Saqlanmoqda…" : photo ? "Saqlash va tasdiqlashga yuborish" : "Saqlash"}
          </PixBtn>
        </div>
      </div>
    </Panel>
  );
}

// ─────────────── DO'KON ───────────────
export function ShopPanel({ coins, upgrades, pet, house, inClass, onBuy, onClose }: {
  coins: number; upgrades: string[]; pet: string | null; house: { roof: string; wall: string }; inClass: boolean;
  onBuy: (key: string, cat: string) => void; onClose: () => void;
}) {
  const [tab, setTab] = useState<"place" | "upgrade" | "look" | "pet">("place");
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
            ] as const
          ).map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} className={`rounded-lg border-2 px-3 py-1 text-sm font-bold ${tab === k ? "border-[#12302a] bg-[#e0a92e]" : "border-[#12302a]/25 bg-white"}`}>
              {l}
            </button>
          ))}
        </div>
        <span className="rounded-lg border-2 border-[#12302a] bg-[#fff6dc] px-2 py-1 text-sm font-bold">🪙 {coins}</span>
      </div>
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
      <div className="rounded-xl border-2 border-[#e0a92e] bg-gradient-to-b from-[#fff6dc] to-white p-3">
        <p className="text-xs font-bold uppercase tracking-wider text-[#9a6307]">Maktab Prezidenti · shu oy</p>
        {prez ? (
          <div className="mt-2 flex items-center gap-3">
            <CharPreview avatar={prez.avatar ?? {}} sprite={prez.sprite} size={36} gold />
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
            <CharPreview avatar={h.avatar ?? {}} sprite={h.sprite} size={22} gold />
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
          <input value={text} onChange={(e) => setText(e.target.value.slice(0, 60))} maxLength={60} placeholder="Xabar (60 belgi)…" className="min-w-0 flex-1 rounded-md border-2 border-[#12302a]/30 bg-white px-2 py-1 text-sm outline-none focus:border-[#2f8f4e]" aria-label="Chat xabari" />
          <span className="self-center text-[10px] tabular-nums text-[#5b6e69]">{60 - text.length}</span>
          <button disabled={cool > 0 || !text.trim()} className="pixel-btn bg-[#2f8f4e] px-2 text-white" aria-label="Yuborish">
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
    <div className="pointer-events-none absolute inset-x-2 top-[12.5rem] z-20 flex justify-center sm:bottom-6 sm:top-auto">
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
        <CharPreview avatar={r.avatar} sprite={r.sprite} size={40} />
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
