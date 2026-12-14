"use client";

/* eslint-disable @typescript-eslint/no-explicit-any, react/no-unescaped-entities */
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Award, BookOpen, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Crown, Home, MessageCircle, Shield, ShoppingBag, Sparkles, User as UserIcon, Map as MapIcon, ZoomIn, ZoomOut, Volume2, VolumeX } from "lucide-react";
import timoImg from "@/public/timo-sm.webp";
import { createClient } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Game } from "@/lib/pixel/engine";
import { buildClassWorld, buildSchoolWorld, CROPS, cropStage, level, type Resident, type Spot, type Title, type World } from "@/lib/pixel/world";
import { call, deviceId, Room, roomOf, type ChatRow } from "@/lib/pixel/net";
import { autoAvatar, crop as cropArt, type Avatar } from "@/lib/pixel/art";
import { isMuted, setMuted, sfx, unlock } from "@/lib/pixel/sfx";
import { confetti } from "@/components/effects";
import { LoginRequired } from "@/components/ui";
import { AvatarPanel, ChatBox, CropIcon, HouseCard, LawsPanel, Panel, PixBtn, PolicePanel, SeedPanel, ShopPanel, TitlesPanel, Tutorial, type Violation } from "./Panels";

type MeState = {
  id: string; name: string | null; class: string | null; school: number | null; role: string;
  avatar: Avatar; sprite: string | null; sprite_status: string; house: { roof: string; wall: string }; pet: string | null; upgrades: string[]; wardrobe?: string[];
  coins: number; xp: number; energy: number; energy_max: number; day_xp: number; day_coins: number; golden: number; carrying: number;
  muted_until: string | null; jail_until: string | null; police: boolean; tutorial: boolean; decreed_today: boolean | null; rewards: number;
};
type GState = { me: MeState; plots: any[]; quiet: boolean; server_now: string };
type Person = { name: string; avatar: Avatar; sprite: string | null; police: boolean };
type PanelState =
  | { k: "seed"; owner: string; slot: number; last?: string | null }
  | { k: "shop" } | { k: "avatar" } | { k: "laws" } | { k: "titles" } | { k: "police" } | { k: "tasks" } | { k: "greenhouse" } | { k: "jail" } | { k: "chat" }
  | { k: "house"; owner: string } | { k: "peer"; id: string; person: Person | null } | { k: "rewards" };
type Toast = { id: number; text: string; tone: "ok" | "bad" | "info" };

const fmtTime = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("uz-UZ", { hour: "2-digit", minute: "2-digit" }) : "");
const dayIcon = (offset: number, now: number) => {
  const h = new Date((now || Date.now()) + offset + 5 * 3600_000).getUTCHours();
  return h >= 7 && h < 18 ? "☀️" : h >= 18 && h < 20 ? "🌇" : h >= 6 && h < 7 ? "🌅" : "🌙";
};
const tashkentClock = (offset: number) => {
  const d = new Date(Date.now() + offset + 5 * 3600_000);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
};

export default function PixelGame() {
  const { user, loading, isStaff } = useSession();
  const sb = useMemo(() => createClient(), []);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const roomRef = useRef<Room | null>(null);
  const worldRef = useRef<World | null>(null);
  const sigRef = useRef("");
  const people = useRef(new Map<string, Person>());
  const [st, setSt] = useState<GState | null>(null);
  const stRef = useRef<GState | null>(null);
  const [fatal, setFatal] = useState("");
  const [kind, setKind] = useState<"class" | "school">("class");
  const [wd, setWd] = useState<any>(null);
  const wdRef = useRef<any>(null);
  const [onlineN, setOnlineN] = useState(0);
  const [chat, setChat] = useState<{ class: ChatRow[]; school: ChatRow[] }>({ class: [], school: [] });
  const [chatCh, setChatCh] = useState<"class" | "school">("class");
  const [near, setNear] = useState<Spot | null>(null);
  const [panel, setPanel] = useState<PanelState | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [placing, setPlacing] = useState<string | null>(null);
  const [tut, setTut] = useState(false);
  const [tutProg, setTutProg] = useState({ moved: false, planted: false });
  const [conn, setConn] = useState("");
  const [violations, setViolations] = useState<Violation[]>([]);
  const [titles, setTitles] = useState<Title[]>([]);
  const breakRef = useRef(false);
  const [chatMin, setChatMin] = useState(() => {
    try {
      return typeof window !== "undefined" && localStorage.getItem("pixel-chat-min") === "1";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem("pixel-chat-min", chatMin ? "1" : "0");
    } catch {
      /* e'tiborsiz */
    }
  }, [chatMin]);
  const [clock, setClock] = useState("");
  const [offset, setOffset] = useState(0);
  const [nowMs, setNowMs] = useState(0);
  const [hasLot, setHasLot] = useState(false);
  const [names, setNames] = useState<Record<string, string>>({});
  const busy = useRef(false);

  const me = st?.me;
  const hasClass = !!me?.class && !!me?.school;
  const jailed = !!me?.jail_until && nowMs > 0 && Date.parse(me.jail_until) > nowMs + offset;
  const roomKind: "class" | "school" = jailed || !hasClass ? "school" : kind;
  const topic = me?.school ? roomOf(roomKind, me.school, me.class) : null;
  const mutedLabel = me?.muted_until && nowMs > 0 && Date.parse(me.muted_until) > nowMs + offset ? fmtTime(me.muted_until) : null;

  const toast = useCallback((text: string, tone: Toast["tone"] = "info") => {
    if (tone === "bad") sfx.error();
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === "bad" ? 4500 : 3000);
  }, []);

  // ─────────────── HOLAT ───────────────
  const loadState = useCallback(async () => {
    try {
      const s = await call<GState>(sb, "game_state");
      const first = !stRef.current;
      const prevLv = stRef.current ? level(stRef.current.me.xp).lv : 0;
      stRef.current = s;
      const newLv = level(s.me.xp).lv;
      if (!first && newLv > prevLv) {
        gameRef.current?.celebrate(`${newLv}-daraja!`);
        toast(`Tabriklaymiz! Siz ${newLv}-darajaga chiqdingiz 🎉`, "ok");
      }
      setSt(s);
      setNowMs(Date.now());
      if (first && !s.me.tutorial && !sessionStorage.getItem("pixel-tut-skip")) setTut(true);
      const off = Date.parse(s.server_now) - Date.now();
      if (Number.isFinite(off)) setOffset(off);
      gameRef.current?.setServerTime(s.server_now);
      gameRef.current?.setQuiet(s.quiet);
      return s;
    } catch (e) {
      if (!stRef.current) setFatal((e as Error).message);
      return null;
    }
  }, [sb, toast]);

  useEffect(() => {
    if (!user) return;
    const t = setTimeout(() => loadState(), 0);
    return () => clearTimeout(t);
  }, [user, loadState]);

  // ─────────────── O'YIN DVIGATELI ───────────────
  const handlers = useRef<any>({});
  useEffect(() => {
    if (!canvasRef.current || gameRef.current || !st) return;
    const g = new Game(canvasRef.current, {
      onNear: (s) => setNear(s),
      onInteract: (s) => handlers.current.interact?.(s),
      onPortal: () => handlers.current.portal?.(),
      onMove: (x, y, d, m) => {
        const s = stRef.current;
        if (!s) return;
        roomRef.current?.pos({ id: s.me.id, x, y, d, m });
        if (m) setTutProg((p) => (p.moved ? p : { ...p, moved: true }));
      },
      onTapPeer: (id) => setPanel({ k: "peer", id, person: people.current.get(id) ?? null }),
      onPlace: (dx, dy) => handlers.current.place?.(dx, dy),
      onEffect: (k, d) => {
        const s = stRef.current;
        if (s) roomRef.current?.fx({ id: s.me.id, k, tx: d });
      },
    });
    g.setServerTime(st.server_now);
    g.setQuiet(st.quiet);
    gameRef.current = g;
    if (process.env.NEXT_PUBLIC_DEMO === "1") (window as any).__pixel = g; // faqat demo sinovlari uchun
    return () => {
      g.destroy();
      gameRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!st]);

  useEffect(() => {
    const g = gameRef.current;
    if (!g || !me) return;
    g.setMe({ id: me.id, name: me.name ?? "", avatar: me.avatar, sprite: me.sprite, police: me.police });
    roomRef.current?.retrack({ id: me.id, name: me.name ?? "", avatar: me.avatar, sprite: null, police: me.police });
  }, [me?.id, me?.name, me?.avatar, me?.sprite, me?.police]); // eslint-disable-line react-hooks/exhaustive-deps

  // ─────────────── DUNYO ───────────────
  const resolvePeople = useCallback(
    async (ids: string[]) => {
      const missing = ids.filter((i) => !people.current.has(i));
      if (missing.length) {
        try {
          const rows = await call<any[]>(sb, "game_people", { p_ids: missing });
          for (const r of rows ?? []) people.current.set(r.id, { name: r.name ?? "O'quvchi", avatar: r.avatar ?? {}, sprite: r.sprite ?? null, police: !!r.police });
          setNames((n) => ({ ...n, ...Object.fromEntries((rows ?? []).map((r) => [r.id, r.name ?? "O'quvchi"])) }));
        } catch {
          /* keyinroq */
        }
      }
      // ro'yxatda bo'lmagan (boshqa maktab yoki soxta) id'lar ko'rsatilmaydi
      gameRef.current?.setOnline(ids, (id) => people.current.get(id) ?? null);
    },
    [sb]
  );

  const loadWorld = useCallback(async () => {
    const s = stRef.current;
    if (!s || !topic) return;
    try {
      const data = await call<any>(sb, "game_world", { p_room: topic });
      wdRef.current = data;
      setWd(data);
      const g = gameRef.current;
      let w = worldRef.current;
      if (data.kind === "class") {
        const res: Resident[] = data.residents ?? [];
        for (const r of res) people.current.set(r.id, { name: r.name ?? "O'quvchi", avatar: r.avatar ?? {}, sprite: r.sprite, police: r.police });
        const sig = JSON.stringify(res.map((r) => [r.id, r.placed?.map((p) => [p.item, p.dx, p.dy])]));
        if (!w || w.kind !== "class" || sig !== sigRef.current) {
          const keep = !!w && w.kind === "class";
          w = buildClassWorld(res, s.me.id);
          sigRef.current = sig;
          worldRef.current = w;
          g?.setWorld(w, keep);
        }
        setHasLot(res.some((r) => r.id === s.me.id));
        setNames((n) => ({ ...n, ...Object.fromEntries(res.map((r) => [r.id, r.name ?? "O'quvchi"])) }));
      } else if (!w || w.kind !== "school") {
        w = buildSchoolWorld();
        worldRef.current = w;
        sigRef.current = "";
        g?.setWorld(w);
      }
      const evs: any[] = data.events ?? [];
      g?.setData({
        residents: data.residents ?? [],
        hokim: data.hokim ?? null,
        hokims: data.hokims ?? [],
        prezident: data.prezident ?? null,
        picked: data.picked ?? [],
        jailedIds: (data.jailed ?? []).map((j: any) => j.id),
        eco: Number(data.eco ?? 0),
        rain: evs.some((e) => e.kind === "rain"),
        festival: evs.some((e) => e.kind === "festival" || e.kind === "fair"),
      });
    } catch (e) {
      toast((e as Error).message, "bad");
    }
  }, [sb, topic, toast]);

  const loadChat = useCallback(
    async (which: "class" | "school") => {
      const s = stRef.current;
      if (!s?.me.school || (which === "class" && !s.me.class)) return;
      const room = roomOf(which, s.me.school, s.me.class);
      const { data } = await sb.from("game_chat").select("id, room, author, author_name, text, created_at").eq("room", room).eq("hidden", false).order("id", { ascending: false }).limit(40);
      if (data) setChat((c) => ({ ...c, [which]: (data as ChatRow[]).reverse() }));
    },
    [sb]
  );

  const wTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastWorld = useRef(0);
  const scheduleWorld = useCallback(() => {
    // boshqa o'yinchilar signali ko'p kelsa ham bazani ko'pi bilan 3 soniyada bir so'raymiz
    if (wTimer.current) return;
    const wait = Math.max(700, 3000 - (Date.now() - lastWorld.current));
    wTimer.current = setTimeout(() => {
      wTimer.current = null;
      lastWorld.current = Date.now();
      handlers.current.loadWorld?.();
    }, wait);
  }, []);

  // Xonaga ulanish
  useEffect(() => {
    const s = stRef.current;
    if (!s || !topic || !gameRef.current) return;
    let alive = true;
    const rk = roomKind;
    const room = new Room(
      sb,
      topic,
      { id: s.me.id, name: s.me.name ?? "", avatar: s.me.avatar, sprite: null, police: s.me.police },
      {
        onPos: (m) => gameRef.current?.peerPos(m.id, m.x, m.y, m.d, m.m),
        onFx: (m) => {
          const w = worldRef.current;
          if (m.k === "emote") return gameRef.current?.emote(m.id);
          if (m.k === "trip") return gameRef.current?.peerTrip(m.id, typeof m.tx === "number" ? m.tx : undefined);
          if (m.k === "farm" && typeof m.tx === "number" && typeof m.ty === "number") gameRef.current?.fx(m.owner === s.me.id ? "heart" : "water", m.tx, m.ty);
          if (w) scheduleWorld();
        },
        onPresence: (list) => {
          if (!alive) return;
          const ids = [...new Set(list.map((p) => p.id))].filter((i) => i !== s.me.id);
          setOnlineN(ids.length + 1);
          resolvePeople(ids);
          // yangi kelganlar bizni eshik oldida emas, haqiqiy joyimizda ko'rsin
          const meNow = gameRef.current?.me;
          if (meNow) room.pos({ id: s.me.id, x: Math.round(meNow.x), y: Math.round(meNow.y), d: meNow.d, m: false });
        },
        onChat: (row) => {
          if (!alive || row.hidden) return;
          setChat((c) => (c[rk].some((r) => r.id === row.id) ? c : { ...c, [rk]: [...c[rk].slice(-60), row] }));
          if (row.author !== s.me.id) {
            gameRef.current?.say(row.author, row.text);
            sfx.chat();
          }
        },
        onEvent: (ev) => {
          toast(ev.text ?? "Yangi hodisa!", "info");
          scheduleWorld();
        },
        onStatus: (x) => alive && setConn(x),
      },
      s.me.school ?? undefined
    );
    roomRef.current = room;
    room.join();
    const t = setTimeout(() => {
      loadWorld();
      loadChat(rk);
      setChatCh(rk);
    }, 0);
    return () => {
      clearTimeout(t);
      alive = false;
      room.leave();
      if (roomRef.current === room) roomRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topic, !!st]);


  // Unvon egalarining maxsus kiyimi uchun
  const loadTitles = useCallback(async () => {
    try {
      const t = await call<Title[]>(sb, "game_titles", {});
      setTitles(t ?? []);
      gameRef.current?.setTitles(t ?? []);
    } catch {
      /* keyinroq */
    }
  }, [sb]);
  useEffect(() => {
    if (!st) return;
    const t0 = setTimeout(loadTitles, 0);
    const t = setInterval(loadTitles, 120_000);
    return () => {
      clearTimeout(t0);
      clearInterval(t);
    };
  }, [!!st, loadTitles]); // eslint-disable-line react-hooks/exhaustive-deps

  // Davriy yangilash, yurak urishi
  useEffect(() => {
    if (!st) return;
    const dev = deviceId();
    const beat = async () => {
      try {
        const r = await call<any>(sb, "game_heartbeat", { p_device: dev });
        if ((r?.minutes ?? 0) >= 45 && !breakRef.current) {
          breakRef.current = true;
          toast("Timo: 45 daqiqa o'ynadingiz — ko'zlaringizga dam bering, suv iching 💧", "info");
        }
        gameRef.current?.setQuiet(!!r?.quiet);
      } catch {
        /* tarmoq */
      }
    };
    beat();
    const a = setInterval(beat, 60_000);
    const b = setInterval(() => handlers.current.loadWorld?.(), 30_000);
    const c = setInterval(() => loadState(), 45_000);
    return () => [a, b, c].forEach(clearInterval);
  }, [!!st]); // eslint-disable-line react-hooks/exhaustive-deps

  // Soat va boshqa chat kanalini yangilash (yurak urishidan alohida)
  useEffect(() => {
    if (!st) return;
    const d = setInterval(() => {
      setClock(tashkentClock(offset));
      setNowMs(Date.now());
    }, 1000);
    const e = setInterval(() => loadChat(chatCh === "class" ? "school" : "class"), 12_000);
    return () => [d, e].forEach(clearInterval);
  }, [!!st, offset, chatCh]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(
    () => () => {
      if (wTimer.current) clearTimeout(wTimer.current);
    },
    []
  );

  // Qamoq: joyida ushlab turish
  useEffect(() => {
    const g = gameRef.current, w = worldRef.current;
    if (!g) return;
    if (jailed && w?.kind === "school" && w.jail) g.freezeAt(w.jail.x, w.jail.y);
    else g.unfreeze();
  }, [jailed, wd]);
  useEffect(() => {
    if (!jailed || !me?.jail_until) return;
    const ms = Date.parse(me.jail_until) - Date.now() - offset + 500;
    const t = setTimeout(() => loadState(), Math.max(1000, ms));
    return () => clearTimeout(t);
  }, [jailed, me?.jail_until, offset, loadState]);


  // Ovoz: brauzer faqat birinchi bosishdan keyin ruxsat beradi
  const [muted, setMutedState] = useState(() => isMuted());
  useEffect(() => {
    const on = () => unlock();
    window.addEventListener("pointerdown", on);
    window.addEventListener("keydown", on);
    return () => {
      window.removeEventListener("pointerdown", on);
      window.removeEventListener("keydown", on);
    };
  }, []);

  // Sahifa aylantirishni to'xtatish (o'yin butun ekranda)
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  // ─────────────── AMALLAR ───────────────
  const run = useCallback(
    async <T,>(fn: string, args: Record<string, unknown> | undefined, ok?: (r: T) => void) => {
      if (busy.current) return null;
      busy.current = true;
      try {
        const r = await call<T>(sb, fn, args);
        ok?.(r);
        loadState();
        return r;
      } catch (e) {
        toast((e as Error).message, "bad");
        return null;
      } finally {
        busy.current = false;
      }
    },
    [sb, toast, loadState]
  );

  // Politsiya signallari
  const loadViolations = useCallback(async () => {
    const { data } = await sb.from("game_violations").select("id, player, law, source, evidence, created_at").eq("status", "open").order("created_at").limit(50);
    const list = (data ?? []) as Violation[];
    const ids = [...new Set(list.map((v) => v.player))];
    if (ids.length) {
      try {
        const ppl = await call<any[]>(sb, "game_people", { p_ids: ids });
        const m = new Map(ppl.map((p) => [p.id, p.name]));
        list.forEach((v) => (v.name = m.get(v.player) ?? "O'quvchi"));
      } catch {
        /* ism bo'lmasa ham ko'rsatamiz */
      }
    }
    setViolations(list);
  }, [sb]);
  const open = useCallback(
    (p: PanelState) => {
      setPanel(p);
      if (p.k === "police") loadViolations();
      if (p.k === "titles")
        call<Title[]>(sb, "game_titles", {})
          .then((t) => {
            setTitles(t);
            gameRef.current?.setTitles(t);
          })
          .catch((e) => toast(e.message, "bad"));
    },
    [loadViolations, sb, toast]
  );

  const farmFx = (owner: string, tx: number, ty: number) => roomRef.current?.fx({ id: stRef.current!.me.id, k: "farm", owner, tx, ty });

  const plotAction = useCallback(
    (owner: string, slot: number) => {
      const s = stRef.current, w = worldRef.current, d = wdRef.current;
      if (!s || !w) return;
      if (s.quiet) return toast("Hozir tun — dehqonchilik 06:00 da ochiladi. Yaxshi uxlang! 🌙", "info");
      const res: Resident | undefined = d?.residents?.find((r: Resident) => r.id === owner);
      const p = res?.plots?.find((q) => q.slot === slot);
      const lot = w.lots.find((l) => l.owner === owner);
      const cell = lot?.plots.find((q) => q.slot === slot);
      if (!p || !cell) return;
      const stage = cropStage(p, gameRef.current?.now() ?? Date.now());
      const mine = owner === s.me.id;
      if (mine && !p.crop) return setPanel({ k: "seed", owner, slot, last: (p as any).last_crop });
      if (mine && stage === 3)
        return run<any>("game_harvest", { p_slot: slot }, (r) => {
          gameRef.current?.fx("harvest", cell.tx, cell.ty, `+${r.xp} XP  +${r.coins}🪙`);
          gameRef.current?.pop(cropArt(r.crop, 3, !!p.golden), cell.tx, cell.ty);
          sfx.harvest();
          if (r.rotation) toast("Almashlab ekish bonusi: +25% XP 🌱", "ok");
          if (r.capped) toast("Bugungi o'yin chegarasiga yetdingiz. Haqiqiy eko-vazifalar chegarasiz! 🌍", "info");
          farmFx(owner, cell.tx, cell.ty);
          loadWorld();
        });
      if (p.crop && !p.watered && stage < 3)
        return run<any>("game_water", { p_owner: owner, p_slot: slot, p_device: deviceId() }, () => {
          gameRef.current?.fx("water", cell.tx, cell.ty, mine ? "Sug'orildi" : "+15 XP 🤝");
          sfx.water();
          farmFx(owner, cell.tx, cell.ty);
          loadWorld();
        });
      if (p.crop) {
        const left = Math.max(0, Date.parse(p.ready_at!) - (gameRef.current?.now() ?? Date.now()));
        const h = Math.floor(left / 3600_000), m = Math.ceil((left % 3600_000) / 60_000);
        toast(`${CROPS[p.crop]?.name}${p.golden ? " (oltin)" : ""}: ${stage === 3 ? "pishgan" : `${h ? h + " soat " : ""}${m} daqiqada pishadi`}${p.watered ? " · sug'orilgan" : ""}`, "info");
      } else toast(`${(res?.name ?? "").split(" ")[0]}ning bo'sh paykali`, "info");
    },
    [run, toast, loadWorld]
  );

  const portal = useCallback(() => {
    const s = stRef.current;
    if (!s) return;
    if (jailed) return toast("Qamoq muddati tugaguncha kuting", "bad");
    if (roomKind === "school" && !s.me.class) return toast("Sinf ko'changiz yo'q — profilingizda sinfni ko'rsating", "info");
    setKind(roomKind === "class" ? "school" : "class");
  }, [roomKind, jailed, toast]);

  const interact = useCallback(
    (sp: Spot) => {
      const s = stRef.current;
      if (!s) return;
      switch (sp.kind) {
        case "plot":
          return plotAction(String(sp.data?.owner), Number(sp.data?.slot));
        case "house":
          return setPanel({ k: "house", owner: String(sp.data?.owner) });
        case "board":
          return open({ k: "titles" });
        case "portal":
          return portal();
        case "bin":
          if (s.me.carrying < 1) return toast("Qutiga tashlash uchun avval maydondan chiqindi yig'ing ♻️", "info");
          return run<any>("game_deposit_trash", undefined, (r) => {
            gameRef.current?.fx("spark", sp.tx, sp.ty, `+${r.xp} XP ♻️`);
            sfx.coin();
          });
        case "trash":
          return run<any>("game_pick_trash", { p_spot: Number(sp.data?.spot) }, (r) => {
            gameRef.current?.fx("spark", sp.tx, sp.ty, `Qo'lda: ${r.carrying}/3`);
            sfx.pop();
            roomRef.current?.fx({ id: s.me.id, k: "trash" });
            loadWorld();
          });
        case "market":
          return setPanel({ k: "shop" });
        case "school":
          return setPanel({ k: "tasks" });
        case "greenhouse":
          return setPanel({ k: "greenhouse" });
        case "police":
          return s.me.police ? open({ k: "police" }) : toast("Politsiya bo'limi. Qoidabuzarlikni chatdagi 🚩 tugmasi bilan xabar qiling.", "info");
        case "jail":
          return setPanel({ k: "jail" });
        case "laws":
          return setPanel({ k: "laws" });
      }
    },
    [plotAction, portal, run, toast, loadWorld, open]
  );

  const place = useCallback(
    (dx: number, dy: number) => {
      if (!placing) return;
      const item = placing;
      run("game_buy", { p_item: item, p_dx: dx, p_dy: dy }, () => {
        toast("Hovlingizga qo'yildi! 🏡", "ok");
        sfx.buy();
        setPlacing(null);
        gameRef.current?.setPlacing(false);
        loadWorld();
      });
    },
    [placing, run, toast, loadWorld]
  );

  useEffect(() => {
    handlers.current = { interact, portal, place, loadWorld };
  });

  const sendChat = async (text: string) => {
    const s = stRef.current;
    if (!s?.me.school) return false;
    const room = roomOf(chatCh, s.me.school, s.me.class);
    try {
      const r = await call<any>(sb, "game_say", { p_room: room, p_text: text });
      if (r?.violation) {
        toast(r.message, "bad");
        return true;
      }
      if (chatCh === roomKind) gameRef.current?.say(s.me.id, text);
      setChat((c) => (c[chatCh].some((x) => x.id === r.id) ? c : { ...c, [chatCh]: [...c[chatCh], { id: r.id, room, author: s.me.id, author_name: s.me.name, text, created_at: new Date().toISOString() }] }));
      return true;
    } catch (e) {
      toast((e as Error).message, "bad");
      return false;
    }
  };

  const report = async (id: number) => {
    try {
      const r = await call<any>(sb, "game_report", { p_chat: id });
      toast(r.hidden ? "Rahmat! Xabar yashirildi va politsiyaga yuborildi." : "Rahmat! Shikoyatingiz qabul qilindi.", "ok");
      if (r.hidden) setChat((c) => ({ class: c.class.filter((x) => x.id !== id), school: c.school.filter((x) => x.id !== id) }));
    } catch (e) {
      toast((e as Error).message, "bad");
    }
  };

  const goHome = useCallback(() => {
    const s = stRef.current;
    if (!s) return;
    if (roomKind !== "class") {
      if (!s.me.class) return toast("Sinf ko'changiz yo'q", "info");
      setKind("class");
      return;
    }
    const lot = worldRef.current?.lots.find((l) => l.owner === s.me.id);
    if (lot) gameRef.current?.walkTo(lot.door.tx, lot.door.ty + 1);
    else toast("Uylar faqat o'quvchilarga beriladi — siz bu yerda mehmonsiz 🙂", "info");
  }, [roomKind, toast]);

  const focusHome = useCallback(() => {
    const lot = worldRef.current?.lots.find((l) => l.owner === stRef.current?.me.id);
    if (lot) gameRef.current?.walkTo(lot.plots[0].tx, lot.plots[0].ty + 1 < (worldRef.current?.h ?? 0) ? lot.plots[0].ty + 2 : lot.plots[0].ty);
  }, []);

  // ─────────────── KO'RINISH ───────────────
  if (loading) return <div className="grid h-[70vh] place-items-center text-muted">Yuklanmoqda…</div>;
  if (!user)
    return (
      <div className="container-page py-10">
        <LoginRequired text="Pixel Olamiga kirish uchun ECO SCHOOL akkauntingiz bilan kiring — sinfdoshlaringiz sizni kutmoqda!" />
      </div>
    );
  if (fatal)
    return (
      <div className="container-page py-10">
        <div className="card mx-auto max-w-lg p-6 text-center">
          <Image src={timoImg} alt="" width={72} height={72} className="mx-auto" />
          <h1 className="mt-3 text-xl font-semibold">Pixel Olami ochilmadi</h1>
          <p className="mt-2 text-sm text-muted">{fatal}</p>
          <button onClick={() => { setFatal(""); loadState(); }} className="btn btn-primary mt-4">Qayta urinish</button>
        </div>
      </div>
    );

  if (st && !st.me.school)
    return (
      <div className="container-page py-10">
        <div className="card mx-auto max-w-lg p-6 text-center">
          <Image src={timoImg} alt="" width={72} height={72} className="mx-auto" />
          <h1 className="mt-3 text-xl font-semibold">Profilingizda maktab ko'rsatilmagan</h1>
          <p className="mt-2 text-sm text-muted">Pixel Olami maktab va sinf bo'yicha ishlaydi. Admin "Foydalanuvchilar" bo'limida maktabingizni belgilasa, o'yin ochiladi.</p>
          <Link href="/profile" className="btn btn-primary mt-4">Profilim</Link>
        </div>
      </div>
    );

  const lv = level(me?.xp ?? 0);
  const energyPct = me ? Math.round((me.energy / Math.max(1, me.energy_max)) * 100) : 0;
  const rain = (wd?.events ?? []).some((e: any) => e.kind === "rain");
  const nearLabel: Record<string, string> = {
    plot: "Paykal", house: "Uy", board: "Farmonlar", bin: "Axlat qutisi", trash: "Chiqindini olish", market: "Eko-bozor", school: "Maktab", greenhouse: "Issiqxona", police: "Politsiya", jail: "Qamoqxona", laws: "Qonunlar",
  };
  const nearText = (sp: Spot) => {
    if (sp.kind !== "plot") return nearLabel[sp.kind] ?? "Ko'rish";
    const owner = String(sp.data?.owner), mine = owner === me?.id;
    const pl = (wd?.residents as Resident[] | undefined)?.find((r) => r.id === owner)?.plots?.find((q) => q.slot === Number(sp.data?.slot));
    const stg = pl ? cropStage(pl, (nowMs || 0) + offset) : -1;
    const ps = !pl?.crop ? "empty" : stg === 3 ? "ready" : pl.watered || rain ? "grow" : "water";
    if (ps === "ready") return mine ? "🧺 Hosilni yig'ish" : "Pishgan hosil";
    if (ps === "water") return mine ? "💧 Sug'orish" : "💧 Sug'orish (+15 XP)";
    if (ps === "empty") return mine ? "🌱 Ekish" : "Bo'sh paykal";
    return "O'smoqda…";
  };
  const decrees: any[] = wd?.decrees ?? [];
  const residents: Resident[] = wd?.residents ?? [];
  const houseOwner = panel?.k === "house" ? residents.find((r) => r.id === panel.owner) : null;
  const peer = panel?.k === "peer" ? panel.person : null;

  return (
    <div className="fixed inset-x-0 bottom-0 top-[72px] z-[55] select-none overflow-hidden bg-[#2f6b3a] text-[#12302a]">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full touch-none" style={{ imageRendering: "pixelated" }} aria-label="Pixel Olami o'yin maydoni" />

      {!st && (
        <div className="absolute inset-0 grid place-items-center">
          <div className="pixel-panel rounded-2xl px-6 py-4 text-center">
            <Image src={timoImg} alt="" width={56} height={56} className="mx-auto animate-bounce" />
            <p className="mt-2 font-semibold">Pixel Olami yuklanmoqda…</p>
          </div>
        </div>
      )}

      {me && (
        <>
          {/* YUQORI HUD */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-wrap items-start gap-2 p-2">
            <div className="pixel-panel pointer-events-auto flex items-center gap-3 rounded-xl px-3 py-2">
              <div className="w-24 sm:w-32" title="Bugungi energiya">
                <div className="flex justify-between text-[11px] font-bold">
                  <span>⚡ Energiya</span>
                  <span>
                    {me.energy}/{me.energy_max}
                  </span>
                </div>
                <div className="mt-0.5 h-2.5 overflow-hidden rounded-sm border-2 border-[#12302a] bg-[#12302a]/10">
                  <div className="h-full bg-[#e0a92e] transition-all" style={{ width: `${energyPct}%` }} />
                </div>
              </div>
              <div className="hidden text-[11px] font-bold leading-4 sm:block" title="O'yindan bugungi chegaralar">
                <p>XP bugun: {me.day_xp}/50</p>
                <p>🪙 bugun: {me.day_coins}/30</p>
              </div>
              <div className="text-sm font-bold leading-4">
                <p title="Tanga">🪙 {me.coins}</p>
                <p className="text-[11px]" title={`${lv.into}/${lv.need} XP`}>⭐ {lv.lv}-daraja</p>
              </div>
              {me.golden > 0 && <p className="text-sm font-bold" title="Oltin urug'">🌟{me.golden}</p>}
              {me.carrying > 0 && <p className="text-sm font-bold" title="Qo'lingizdagi chiqindi">♻️{me.carrying}/3</p>}
            </div>
            <div className="pixel-panel pointer-events-auto flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold">
              <span>{roomKind === "class" ? `🏘 ${me.class ?? ""} ko'chasi` : "🏫 Maktab maydoni"}</span>
              <span className="text-[#5b6e69]">·</span>
              <span title="Toshkent vaqti">{clock || tashkentClock(offset)}</span>
              <span title={rain ? "Yomg'ir" : "Ob-havo"}>{rain ? "🌧" : dayIcon(offset, nowMs)}</span>
              <span className="text-[#5b6e69]" title="Onlayn">👥{onlineN || 1}</span>
              {conn && conn !== "SUBSCRIBED" && <span className="text-[11px] text-[#c8402a]" title={conn}>● aloqa…</span>}
            </div>
            <span className="flex-1" />
            {isStaff && (
              <Link href="/admin/game-monitor" className="pixel-btn pointer-events-auto hidden bg-[#1f2a44] text-white sm:inline-flex">
                Monitor
              </Link>
            )}
          </div>

          {/* TUGMALAR */}
          <div className="absolute right-2 top-[12.5rem] z-10 grid grid-flow-row grid-cols-2 gap-1.5 sm:top-16 sm:flex sm:flex-col">
            {(
              [
                ["chat", MessageCircle, "Chat", false],
                ["shop", ShoppingBag, "Eko-bozor", false],
                ["avatar", UserIcon, "Avatar", false],
                ["rewards", Award, "Mukofotlar", me.rewards > 0],
                ["titles", Crown, "Unvonlar", false],
                ["laws", BookOpen, "Qonunlar", false],
              ] as const
            ).map(([k, Icon, label, badge]) => (
              <button key={k} onClick={() => open({ k } as PanelState)} className={`hud-btn relative ${k === "chat" ? "lg:hidden" : ""}`} title={label} aria-label={label}>
                <Icon size={18} />
                {badge && <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-[#c8402a] px-1 text-[10px] font-bold text-white">{me.rewards}</span>}
              </button>
            ))}
            {me.police && (
              <button onClick={() => open({ k: "police" })} className="hud-btn bg-[#d3e5f5]" title="Politsiya" aria-label="Politsiya">
                <Shield size={18} />
              </button>
            )}
            <button onClick={() => gameRef.current?.zoomBy(1)} className="hud-btn" title="Yaqinlashtirish (+ yoki g'ildirak)" aria-label="Yaqinlashtirish">
              <ZoomIn size={18} />
            </button>
            <button onClick={() => gameRef.current?.zoomBy(-1)} className="hud-btn" title="Uzoqlashtirish (− yoki g'ildirak)" aria-label="Uzoqlashtirish">
              <ZoomOut size={18} />
            </button>
            <button
              onClick={() => {
                setMuted(!muted);
                setMutedState(!muted);
                if (muted) {
                  unlock();
                  setTimeout(() => sfx.pop(), 50);
                }
              }}
              className="hud-btn"
              title={muted ? "Ovozni yoqish" : "Ovozni o'chirish"}
              aria-label={muted ? "Ovozni yoqish" : "Ovozni o'chirish"}
            >
              {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
            <Link href="/timo" className="hud-btn" title="Timo bog'i" aria-label="Timo bog'i">
              🐢
            </Link>
            <button onClick={goHome} className="hud-btn" title="Uyim" aria-label="Uyim">
              <Home size={18} />
            </button>
            <button onClick={portal} className="hud-btn" title={roomKind === "class" ? "Maktab maydoniga" : "Sinf ko'chasiga"} aria-label="Portal">
              <MapIcon size={18} />
            </button>
          </div>

          {/* KOMPYUTER: CHAT */}
          {chatMin ? (
            <button onClick={() => setChatMin(false)} className="pixel-btn absolute bottom-3 left-3 z-10 hidden bg-[#f6efd9] lg:inline-flex" aria-label="Chatni ochish">
              <MessageCircle size={16} /> Chat
            </button>
          ) : (
          <div className="pixel-panel absolute bottom-3 left-3 z-10 hidden w-80 rounded-xl lg:block">
            <button onClick={() => setChatMin(true)} className="absolute -top-0 right-1 z-10 grid h-5 w-7 -translate-y-1/2 place-items-center rounded-md border-2 border-[#12302a] bg-white text-xs font-bold" aria-label="Chatni yig'ish" title="Yig'ish">
              –
            </button>
            <ChatBox rows={chat[chatCh]} myId={me.id} muted={mutedLabel} channel={chatCh} setChannel={(c) => { setChatCh(c); loadChat(c); }} onSend={sendChat} onReport={report} />
          </div>
          )}

          {/* YAQIN NUQTA */}
          {near && !panel && (
            <button onClick={() => interact(near)} className="pixel-btn absolute bottom-40 left-1/2 z-10 -translate-x-1/2 bg-[#c8f56f] text-[#12302a] lg:bottom-6">
              {nearText(near)} <span className="ml-1 hidden rounded bg-[#12302a]/15 px-1 text-[10px] sm:inline">E</span>
            </button>
          )}

          {/* TELEFON BOSHQARUVI */}
          <div className="absolute bottom-4 left-4 z-10 grid grid-cols-3 gap-1 lg:hidden" aria-label="Yo'nalish tugmalari">
            {(
              [
                [null, null],
                [ChevronUp, [0, -1]],
                [null, null],
                [ChevronLeft, [-1, 0]],
                [null, null],
                [ChevronRight, [1, 0]],
                [null, null],
                [ChevronDown, [0, 1]],
                [null, null],
              ] as const
            ).map(([Icon, v], i) =>
              Icon && v ? (
                <button
                  key={i}
                  className="dpad-btn"
                  aria-label={["Yuqoriga", "Chapga", "O'ngga", "Pastga"][[1, 3, 5, 7].indexOf(i)]}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    gameRef.current?.setPad(v[0], v[1]);
                  }}
                  onPointerUp={() => gameRef.current?.setPad(0, 0)}
                  onPointerCancel={() => gameRef.current?.setPad(0, 0)}
                >
                  <Icon size={22} />
                </button>
              ) : (
                <span key={i} />
              )
            )}
          </div>
          <button onClick={() => gameRef.current?.interact()} className="dpad-btn absolute bottom-8 right-6 z-10 h-16 w-16 rounded-full bg-[#c8f56f] text-lg font-black lg:hidden" aria-label="Harakat">
            A
          </button>

          {/* BANNERLAR */}
          <div className="pointer-events-none absolute inset-x-0 top-[12.5rem] z-20 flex flex-col items-center gap-1.5 pl-3 pr-28 sm:top-16 sm:px-14">
            {toasts.map((t) => (
              <div key={t.id} className={`pixel-panel max-w-md rounded-xl px-3 py-2 text-center text-sm font-semibold ${t.tone === "bad" ? "!bg-[#fde3dc]" : t.tone === "ok" ? "!bg-[#e2f5d8]" : ""}`} role="status">
                {t.text}
              </div>
            ))}
            {jailed && (
              <div className="pixel-panel rounded-xl !bg-[#d9dde1] px-3 py-2 text-center text-sm font-semibold">
                🔒 Qamoqdasiz — {fmtTime(me.jail_until)} da ozod bo'lasiz. Qonunlarni qayta o'qib chiqing.
              </div>
            )}
            {st?.quiet && !jailed && <div className="pixel-panel rounded-xl !bg-[#d6dcf5] px-3 py-2 text-center text-sm font-semibold">🌙 Tun (22:00–06:00): dehqonchilik yopiq. Ertaga ko'rishamiz!</div>}
            {placing && (
              <div className="pixel-panel pointer-events-auto flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold">
                Hovlingizdagi yashil katakchaga bosing
                <PixBtn tone="plain" onClick={() => { setPlacing(null); gameRef.current?.setPlacing(false); }}>Bekor</PixBtn>
              </div>
            )}
          </div>

          {tut && (
            <Tutorial
              progress={tutProg}
              onFocusHome={focusHome}
              onDone={() => {
                setTut(false);
                sessionStorage.setItem("pixel-tut-skip", "1");
                call(sb, "game_tutorial_done").catch(() => undefined);
              }}
            />
          )}

          {/* PANELLAR */}
          {panel?.k === "seed" && (
            <SeedPanel
              coins={me.coins}
              golden={me.golden}
              lastCrop={panel.last}
              onClose={() => setPanel(null)}
              onPlant={(crop, golden) => {
                const slot = panel.slot;
                setPanel(null);
                const cell = worldRef.current?.lots.find((l) => l.owner === me.id)?.plots.find((p) => p.slot === slot);
                run<any>("game_plant", { p_slot: slot, p_crop: crop, p_golden: golden }, (r) => {
                  if (cell) gameRef.current?.fx("plant", cell.tx, cell.ty, r?.watered ? "Ekildi · avto-sug'orildi" : "Ekildi 🌱");
                  sfx.plant();
                  setTutProg((p) => ({ ...p, planted: true }));
                  if (cell) farmFx(me.id, cell.tx, cell.ty);
                  loadWorld();
                });
              }}
            />
          )}
          {panel?.k === "shop" && (
            <ShopPanel
              coins={me.coins}
              upgrades={me.upgrades}
              pet={me.pet}
              house={me.house}
              inClass={roomKind === "class" && hasLot}
              onClose={() => setPanel(null)}
              onWardrobe={() => setPanel({ k: "avatar" })}
              onBuy={(key, cat) => {
                if (cat === "place") {
                  setPanel(null);
                  setPlacing(key);
                  gameRef.current?.setPlacing(true);
                  const lot = worldRef.current?.lots.find((l) => l.owner === me.id);
                  if (lot) gameRef.current?.walkTo(lot.door.tx + 3, lot.door.ty);
                  return;
                }
                run("game_buy", { p_item: key }, () => {
                  toast("Xarid qilindi! ✨", "ok");
                  sfx.buy();
                  confetti({ count: 40 });
                  loadWorld();
                });
              }}
            />
          )}
          {panel?.k === "avatar" && (
            <AvatarPanel
              initial={autoAvatar(me.id, me.avatar)}
              sprite={me.sprite}
              status={me.sprite_status}
              wardrobe={me.wardrobe ?? []}
              coins={me.coins}
              onBuy={async (key) => {
                try {
                  await call(sb, "game_buy", { p_item: key });
                  sfx.buy();
                  toast("Garderobingizga qo'shildi! 👕", "ok");
                  await loadState();
                  return true;
                } catch (e) {
                  toast((e as Error).message, "bad");
                  return false;
                }
              }}
              onClose={() => setPanel(null)}
              onSave={async (av, sprite) => {
                const r = await call<any>(sb, "game_set_avatar", { p_avatar: av, p_sprite: sprite });
                toast(r.pending ? "Saqlandi! Rasm Eco Team tekshiruvidan so'ng boshqalarga ko'rinadi." : "Avatar saqlandi ✨", "ok");
                await loadState();
                loadWorld();
              }}
              onClearSprite={async () => {
                await call(sb, "game_clear_sprite");
                await loadState();
                loadWorld();
              }}
            />
          )}
          {panel?.k === "laws" && <LawsPanel onClose={() => setPanel(null)} />}
          {panel?.k === "titles" && (
            <TitlesPanel
              titles={titles}
              myId={me.id}
              myClass={me.class}
              decrees={decrees}
              candidates={residents.map((r) => ({ id: r.id, name: r.name ?? "" }))}
              onClose={() => setPanel(null)}
              onDecree={(k) => run<any>("game_decree", { p_kind: k }, (r) => { toast(r.text, "ok"); loadWorld(); })}
              onClaim={(id) => run("game_claim_decree", { p_decree: id }, () => toast("+5 energiya olindi ⚡", "ok"))}
              onRecommend={(id) => run("game_recommend_police", { p_student: id }, () => toast("Tavsiya adminga yuborildi 👮", "ok"))}
            />
          )}
          {panel?.k === "police" && (
            <PolicePanel
              list={violations}
              onClose={() => setPanel(null)}
              onAct={(id, action, minutes) => run("game_police_act", { p_violation: id, p_action: action, p_minutes: minutes ?? 5 }, () => { toast(action === "jail" ? "Qaror qabul qilindi" : "Signal rad etildi", "ok"); loadViolations(); })}
            />
          )}
          {panel?.k === "rewards" && (
            <Panel title="Mukofotlar" onClose={() => setPanel(null)}>
              <div className="text-center">
                <Image src={timoImg} alt="" width={64} height={64} className="mx-auto" />
                {me.rewards > 0 ? (
                  <>
                    <p className="mt-2 font-semibold">Haqiqiy eko-vazifalaringiz tasdiqlandi! 🎉</p>
                    <p className="text-sm text-[#5b6e69]">{me.rewards} ta mukofot: har biri +100 XP, +60 tanga, +30 energiya va 🌟 Oltin urug'.</p>
                    <PixBtn
                      tone="gold"
                      className="mt-3"
                      onClick={() =>
                        run<any>("game_claim_rewards", undefined, (r) => {
                          confetti({ count: 80 });
                          sfx.reward();
                          toast(`+${r.xp} XP, +${r.coins} tanga, +${r.energy} energiya, 🌟${r.golden}`, "ok");
                          setPanel(null);
                        })
                      }
                    >
                      Hammasini olish
                    </PixBtn>
                  </>
                ) : (
                  <>
                    <p className="mt-2 font-semibold">Hozircha yangi mukofot yo'q</p>
                    <p className="text-sm text-[#5b6e69]">Haqiqiy eko-vazifa bajaring — tasdiqlangach shu yerda katta mukofot paydo bo'ladi.</p>
                    <Link href="/challenges" className="pixel-btn mt-3 inline-flex bg-[#2f8f4e] text-white">Eko-vazifalar</Link>
                  </>
                )}
              </div>
            </Panel>
          )}
          {panel?.k === "tasks" && (
            <Panel title="Maktab — haqiqiy eko-vazifalar" onClose={() => setPanel(null)}>
              <p className="text-sm">O'yindagi eng katta mukofotlar haqiqiy hayotdagi ishlaringiz uchun beriladi:</p>
              <ul className="mt-2 space-y-1 text-sm">
                <li>🌳 Tasdiqlangan eko-vazifa — +100 XP, +60 🪙, +30 ⚡, 🌟</li>
                <li>🤝 Volontyorlik soatlari — xuddi shunday</li>
                <li>🔬 Chop etilgan tadqiqot — xuddi shunday</li>
              </ul>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link href="/challenges" className="pixel-btn bg-[#2f8f4e] text-white">Eko-vazifalar</Link>
                <Link href="/recycling" className="pixel-btn bg-white">Qayta ishlash</Link>
                <Link href="/research" className="pixel-btn bg-white">Tadqiqot</Link>
              </div>
            </Panel>
          )}
          {panel?.k === "greenhouse" && (
            <Panel title="Issiqxona — ekinlar qo'llanmasi" onClose={() => setPanel(null)}>
              <div className="space-y-2">
                {Object.entries(CROPS).map(([k, c]) => (
                  <div key={k} className="flex items-center gap-3 rounded-xl border-2 border-[#12302a]/15 bg-white p-2">
                    <CropIcon crop={k} />
                    <div className="text-sm">
                      <p className="font-bold">{c.name}</p>
                      <p className="text-xs text-[#5b6e69]">
                        {c.hours} soat · urug' {c.seed}🪙 · +{c.xp} XP, +{c.coins}🪙 · keyin: {CROPS[c.next].name}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-3 rounded-lg bg-[#e9f4ec] p-2 text-xs leading-5">🔄 Sabzi → Qulupnay → Qovoq tartibida eksangiz +25% XP (tuproq dam oladi). 💧 Sug'orilgan ekin 25% tez pishadi. 🌧 Yomg'ir hamma ekinni sug'oradi.</p>
            </Panel>
          )}
          {panel?.k === "jail" && (
            <Panel title="Qamoqxona" onClose={() => setPanel(null)}>
              {(wd?.jailed ?? []).length === 0 ? <p className="text-sm">Bo'sh. Hamma qonunga amal qilyapti 🌿</p> : (
                <ul className="space-y-1 text-sm">
                  {(wd?.jailed ?? []).map((j: any) => (
                    <li key={j.id}>🔒 {names[j.id] ?? "O'quvchi"} — {fmtTime(j.until)} gacha</li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-xs text-[#5b6e69]">Qamoq qisqa (1–15 daqiqa) va faqat dalil asosida. Admin noto'g'ri qarorni bekor qiladi.</p>
            </Panel>
          )}
          {panel?.k === "chat" && (
            <Panel title="Chat" onClose={() => setPanel(null)} top>
              <ChatBox rows={chat[chatCh]} myId={me.id} muted={mutedLabel} channel={chatCh} setChannel={(c) => { setChatCh(c); loadChat(c); }} onSend={sendChat} onReport={report} />
            </Panel>
          )}
          {houseOwner && (
            <HouseCard
              r={houseOwner}
              mine={houseOwner.id === me.id}
              onClose={() => setPanel(null)}
              onShop={() => setPanel({ k: "shop" })}
              onAvatar={() => setPanel({ k: "avatar" })}
            />
          )}
          {panel?.k === "peer" && (
            <Panel title={peer?.name ?? "O'quvchi"} onClose={() => setPanel(null)}>
              <p className="text-sm">{peer?.police ? "👮 Maktab politsiyasi. " : ""}Salom deb chatga yozing yoki fermasini sug'oring!</p>
              <PixBtn className="mt-3" onClick={() => { gameRef.current?.emote(me.id); roomRef.current?.fx({ id: me.id, k: "emote" }); setPanel(null); }}>
                <Sparkles size={14} className="mr-1 inline" /> Salomlashish
              </PixBtn>
            </Panel>
          )}
        </>
      )}
    </div>
  );
}
