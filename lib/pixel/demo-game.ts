/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * DEMO REJIM uchun Pixel Olami "serveri" — brauzer ichida. Faqat ko'rsatish uchun:
 * haqiqiy saytda hamma narsa Supabase'dagi funksiyalarda (20261213_pixel_olami.sql).
 * Demo'da ekinlar tez pishadi (1 soat = 10 soniya), sinfdoshlar — botlar.
 */
import { buildClassWorld, buildSchoolWorld, CROPS, walkable } from "./world";
import { character } from "./art";

const UID = "demo-user-0001";
const SCHOOL = 1;
const CLASS = "9-A";
const H = 10_000; // demo: 1 soat = 10 soniya

type P = { id: string; name: string; class: string; avatar: any; sprite: string | null; sprite_status: string; house: any; pet: string | null; placed: any[]; plots: any[]; police: boolean; jail_until: string | null; muted_until: string | null; xp: number; online: boolean };

const iso = (ms: number) => new Date(ms).toISOString();
const now = () => Date.now();
const rnd = (n: number) => Math.floor(Math.random() * n);

function plotsFor(seed: number) {
  const crops = ["sabzi", "qulupnay", "qovoq"];
  return Array.from({ length: 6 }, (_, slot) => {
    const r = (seed * 7 + slot * 3) % 5;
    if (r === 0) return { slot, crop: null, golden: false, planted_at: null, ready_at: null, watered: false, last_crop: crops[slot % 3] };
    const c = crops[(seed + slot) % 3];
    const dur = CROPS[c].hours * H;
    const start = now() - dur * (r === 1 ? 1.2 : r * 0.22);
    return { slot, crop: c, golden: seed % 4 === 0 && slot === 1, planted_at: iso(start), ready_at: iso(start + dur), watered: r % 2 === 0, last_crop: null };
  });
}

const NAMES = ["Sardor Qodirov", "Malika Saidova", "Javohir Nazarov", "Nilufar Rasulova", "Bobur Tursunov", "Zarina Ahmedova", "Otabek Yo'ldoshev", "Madina Yusupova"];
const ROOFS = ["red", "blue", "green", "purple"], WALLS = ["cream", "mint", "sky", "rose"];
const PETS = [null, "mushuk", null, "kuchuk", null, "tipratikan", null, "mushuk"];
const ITEMS = ["gul_tuvak", "nihol", "skameyka", "chiroq", "qush_uychasi", "ahlat_paqir"];

const S: { players: Map<string, P>; me: any; chat: any[]; violations: any[]; jail: any[]; events: any[]; picked: number[]; decrees: any[]; rewards: number; xpLog: { id: string; xp: number }[]; nextId: number } = {
  players: new Map(),
  me: null,
  chat: [],
  violations: [],
  jail: [],
  events: [],
  picked: [3, 7],
  decrees: [],
  rewards: 1,
  xpLog: [],
  nextId: 1000,
};

function init() {
  if (S.me) return;
  S.me = { coins: 140, xp: 640, day_xp: 12, day_coins: 6, energy_used: 8, bonus: 0, golden: 1, carrying: 0, upgrades: [] as string[], wardrobe: [] as string[], tutorial: false, last_decree: null as string | null, chat_at: 0 };
  S.players.set(UID, { id: UID, name: "Dilnoza Rahimova", class: CLASS, avatar: { base: 1, skin: 0, hair: 1, shirt: 0, pants: 3 }, sprite: null, sprite_status: "none", house: { roof: "green", wall: "cream" }, pet: "mushuk", placed: [{ id: 1, item: "gul_tuvak", dx: 0, dy: 0 }, { id: 2, item: "chiroq", dx: 4, dy: 0 }], plots: plotsFor(3), police: false, jail_until: null, muted_until: null, xp: 640, online: true });
  NAMES.forEach((n, i) => {
    const id = `bot-${i}`;
    S.players.set(id, {
      id, name: n, class: i === 7 ? CLASS : i < 6 ? CLASS : "8-B",
      avatar: { base: i % 6, skin: i % 5, hair: (i * 3) % 8, shirt: (i * 5 + 1) % 8, pants: i % 6 }, sprite: null, sprite_status: i === 2 ? "pending" : "none",
      house: { roof: ROOFS[i % 4], wall: WALLS[(i + 1) % 4] }, pet: PETS[i],
      placed: i % 2 ? [{ id: 10 + i, item: ITEMS[i % 6], dx: 1, dy: 0 }, { id: 20 + i, item: ITEMS[(i + 2) % 6], dx: 3, dy: 1 }] : [{ id: 30 + i, item: ITEMS[(i + 4) % 6], dx: 2, dy: 1 }],
      plots: plotsFor(i), police: i === 1, jail_until: null, muted_until: null, xp: 900 - i * 90, online: i < 5,
    });
  });
  try {
    const c = document.createElement("canvas");
    c.width = 16;
    c.height = 24;
    const x = c.getContext("2d")!;
    x.drawImage(character({ base: 2, skin: 2, hair: 4, shirt: 1, pants: 0 }, 0, 0), 0, 0);
    x.fillStyle = "#c98a5a";
    x.fillRect(5, 5, 6, 5);
    x.fillStyle = "#2b1d14";
    x.fillRect(6, 7, 1, 1);
    x.fillRect(9, 7, 1, 1);
    const b = S.players.get("bot-2")!;
    b.sprite = c.toDataURL("image/png");
  } catch {
    /* e'tiborsiz */
  }
  S.xpLog = [...S.players.values()].map((p) => ({ id: p.id, xp: p.id === UID ? 310 : 420 - Number(p.id.slice(4)) * 40 }));
  S.chat = [
    { id: 1, room: `game:class:${SCHOOL}:${CLASS}`, author: "bot-0", author_name: "Sardor Qodirov", text: "Salom hammaga! 🌱", created_at: iso(now() - 600000), hidden: false },
    { id: 2, room: `game:class:${SCHOOL}:${CLASS}`, author: "bot-1", author_name: "Malika Saidova", text: "Kim qovoq ekdi? Sug'orib qo'yaman", created_at: iso(now() - 400000), hidden: false },
    { id: 3, room: `game:school:${SCHOOL}:1`, author: "bot-3", author_name: "Nilufar Rasulova", text: "Ko'lda o'rdaklar paydo bo'ldi!", created_at: iso(now() - 300000), hidden: false },
  ];
  S.violations = [{ id: 1, school_id: SCHOOL, player: "bot-4", law: 1, source: "filter", evidence: "Filtr: «sen ahmoq»", status: "open", created_at: iso(now() - 7 * 60000) }];
}

function me() {
  init();
  return S.players.get(UID)!;
}
function energyLeft() {
  return Math.max(0, 50 + S.me.bonus - S.me.energy_used);
}
function spend(n: number) {
  if (energyLeft() < n) throw new Error("Bugungi energiya tugadi — ertaga yoki haqiqiy eko-vazifa bajarib to'ldiring");
  S.me.energy_used += n;
}
function grant(xp: number, coins: number, bypass: boolean) {
  const gx = bypass ? xp : Math.min(xp, Math.max(0, 50 - S.me.day_xp));
  const gc = bypass ? coins : Math.min(coins, Math.max(0, 30 - S.me.day_coins));
  S.me.xp += gx;
  S.me.coins += gc;
  if (!bypass) {
    S.me.day_xp += gx;
    S.me.day_coins += gc;
  }
  const l = S.xpLog.find((x) => x.id === UID);
  if (l) l.xp += gx;
  return { xp: gx, coins: gc };
}
function guard(farm: boolean) {
  const m = me();
  if (m.jail_until && Date.parse(m.jail_until) > now()) throw new Error("Siz hozir qamoqdasiz");
  if (farm && false) throw new Error("Tun");
}
function residents(cls: string) {
  return [...S.players.values()].filter((p) => p.class === cls).sort((a, b) => a.name.localeCompare(b.name)).map((p) => ({
    id: p.id, name: p.name, avatar: p.avatar, sprite: p.sprite_status === "approved" || p.id === UID ? p.sprite : null, house: p.house, pet: p.pet,
    jailed: !!p.jail_until && Date.parse(p.jail_until) > now(), police: p.police, plots: p.plots, placed: p.placed,
  }));
}
function titles() {
  init();
  const byClass = new Map<string, { id: string; xp: number }>();
  for (const l of S.xpLog) {
    const p = S.players.get(l.id)!;
    const cur = byClass.get(p.class);
    if (!cur || l.xp > cur.xp) byClass.set(p.class, l);
  }
  const t = (kind: string, l: { id: string; xp: number }) => {
    const p = S.players.get(l.id)!;
    return { kind, class_name: p.class, student_id: p.id, full_name: p.name, xp: l.xp, avatar: p.avatar, sprite: p.sprite_status === "approved" ? p.sprite : null, impeached_name: null };
  };
  const top = [...S.xpLog].sort((a, b) => b.xp - a.xp)[0];
  return [...[...byClass.values()].map((l) => t("hokim", l)), t("prezident", top)];
}

export const demoGameRpc: Record<string, (p: any) => any> = {
  game_state: () => {
    const m = me();
    return {
      me: {
        id: UID, name: m.name, class: CLASS, school: SCHOOL, role: "admin", avatar: m.avatar, sprite: m.sprite, sprite_status: m.sprite_status, house: m.house, pet: m.pet,
        upgrades: S.me.upgrades, wardrobe: S.me.wardrobe, coins: S.me.coins, xp: S.me.xp, energy: energyLeft(), energy_max: 50 + S.me.bonus, day_xp: S.me.day_xp, day_coins: S.me.day_coins,
        golden: S.me.golden, carrying: S.me.carrying, muted_until: m.muted_until, jail_until: m.jail_until, police: m.police, tutorial: S.me.tutorial,
        decreed_today: !!S.me.last_decree, rewards: S.rewards,
      },
      plots: m.plots,
      quiet: false,
      server_now: iso(now()),
    };
  },
  game_world: ({ p_room }) => {
    init();
    const parts = String(p_room).split(":");
    const ev = S.events.filter((e) => Date.parse(e.ends_at) > now());
    if (parts[1] === "class") {
      const t = titles().find((x) => x.kind === "hokim" && x.class_name === parts[3]);
      return { kind: "class", school: SCHOOL, class: parts[3], residents: residents(parts[3]), hokim: t ?? null, decrees: S.decrees, events: ev, eco: 620 };
    }
    const tt = titles();
    return {
      kind: "school", school: SCHOOL, prezident: tt.find((x) => x.kind === "prezident"), hokims: tt.filter((x) => x.kind === "hokim"), picked: S.picked,
      jailed: [...S.players.values()].filter((p) => p.jail_until && Date.parse(p.jail_until) > now()).map((p) => ({ id: p.id, until: p.jail_until })),
      decrees: S.decrees.filter((d) => d.scope === "school"), events: ev, eco: 2700,
    };
  },
  game_people: ({ p_ids }) => (p_ids as string[]).map((id) => S.players.get(id)).filter(Boolean).map((p) => ({ id: p!.id, name: p!.name, class_name: p!.class, avatar: p!.avatar, sprite: p!.sprite_status === "approved" ? p!.sprite : null, police: p!.police, jailed: false, staff: false })),
  game_plant: ({ p_slot, p_crop, p_golden }) => {
    guard(true);
    const pl = me().plots.find((x) => x.slot === p_slot);
    const c = CROPS[p_crop];
    if (!pl || !c) throw new Error("Bunday urug' yo'q");
    if (pl.crop) throw new Error("Bu paykal band");
    if (p_golden && S.me.golden < 1) throw new Error("Oltin urug' yo'q");
    if (!p_golden && S.me.coins < c.seed) throw new Error(`Urug' uchun ${c.seed} tanga kerak`);
    spend(4);
    if (p_golden) S.me.golden--;
    else S.me.coins -= c.seed;
    const auto = S.me.upgrades.includes("quyosh") || S.events.some((e) => e.kind === "rain" && Date.parse(e.ends_at) > now());
    Object.assign(pl, { crop: p_crop, golden: !!p_golden, planted_at: iso(now()), ready_at: iso(now() + c.hours * H * (auto ? 0.75 : 1)), watered: auto });
    return { ok: true, watered: auto };
  },
  game_water: ({ p_owner, p_slot }) => {
    guard(true);
    const p = S.players.get(p_owner);
    const pl = p?.plots.find((x) => x.slot === p_slot);
    if (!pl?.crop) throw new Error("Bu paykalda ekin yo'q");
    if (pl.watered) throw new Error("Allaqachon sug'orilgan");
    spend(2);
    const left = Date.parse(pl.ready_at) - now();
    pl.watered = true;
    pl.ready_at = iso(now() + Math.max(1000, left * 0.75));
    if (p_owner !== UID) grant(15, 0, false);
    return { ok: true };
  },
  game_harvest: ({ p_slot }) => {
    guard(true);
    const pl = me().plots.find((x) => x.slot === p_slot);
    if (!pl?.crop || Date.parse(pl.ready_at) > now()) throw new Error("Hosil hali pishmagan");
    spend(3);
    const c = CROPS[pl.crop];
    const rot = !!pl.last_crop && CROPS[pl.last_crop]?.next === pl.crop;
    let xp = c.xp;
    if (rot) xp = Math.ceil(xp * 1.25);
    if (S.me.upgrades.includes("kompost")) xp *= 2;
    if (pl.golden) xp *= 5;
    const r = grant(xp, c.coins, pl.golden);
    const crop = pl.crop;
    Object.assign(pl, { crop: null, golden: false, planted_at: null, ready_at: null, watered: false, last_crop: crop });
    return { ok: true, crop, xp: r.xp, coins: r.coins, rotation: rot, capped: r.xp < xp || r.coins < c.coins };
  },
  game_buy: ({ p_item, p_dx, p_dy }) => {
    const SHOPP: Record<string, [string, number]> = {
      ahlat_paqir: ["place", 20], qush_uychasi: ["place", 35], gul_tuvak: ["place", 12], skameyka: ["place", 25], chiroq: ["place", 30], nihol: ["place", 15],
      kompost: ["upgrade", 120], quyosh: ["upgrade", 150], pet_mushuk: ["pet", 80], pet_kuchuk: ["pet", 80], pet_tipratikan: ["pet", 120],
      w_top6: ["wear", 60], w_top7: ["wear", 45], w_shoes2: ["wear", 35], w_hat2: ["wear", 40], w_quyosh: ["wear", 40], w_quloqchin: ["wear", 50], w_ryukzak: ["wear", 30],
    };
    const [cat, price] = SHOPP[p_item] ?? (p_item.startsWith("roof_") ? ["roof", 20] : p_item.startsWith("wall_") ? ["wall", 20] : [null, 0]);
    if (!cat) throw new Error("Bunday mahsulot yo'q");
    if (S.me.coins < price) throw new Error(`${price} tanga kerak`);
    const m = me();
    if (cat === "place") {
      if (m.placed.some((x) => x.dx === p_dx && x.dy === p_dy)) throw new Error("Bu joy band");
      m.placed.push({ id: S.nextId++, item: p_item, dx: p_dx, dy: p_dy });
    } else if (cat === "upgrade") {
      if (S.me.upgrades.includes(p_item)) throw new Error("Bu yaxshilash allaqachon bor");
      S.me.upgrades.push(p_item);
    } else if (cat === "wear") {
      if (S.me.wardrobe.includes(p_item)) throw new Error("Bu kiyim allaqachon garderobingizda");
      S.me.wardrobe.push(p_item);
    } else if (cat === "roof") m.house = { ...m.house, roof: p_item.slice(5) };
    else if (cat === "wall") m.house = { ...m.house, wall: p_item.slice(5) };
    else m.pet = p_item.slice(4);
    S.me.coins -= price;
    return { ok: true };
  },
  game_set_avatar: ({ p_avatar, p_sprite }) => {
    const m = me();
    const a = p_avatar ?? {};
    const need = [a.top === 6 && "w_top6", a.top === 7 && "w_top7", a.shoes === 2 && "w_shoes2", a.hat === 2 && "w_hat2", ...(a.acc ?? []).filter((x: string) => ["quyosh", "quloqchin", "ryukzak"].includes(x)).map((x: string) => "w_" + x)].filter(Boolean);
    if (need.some((k) => !S.me.wardrobe.includes(k))) throw new Error("Bu kiyim sizda yo'q — avval Eko-bozordan oling");
    m.avatar = p_avatar;
    if (p_sprite) {
      m.sprite = p_sprite;
      m.sprite_status = "pending";
    }
    return { ok: true, pending: !!p_sprite };
  },
  game_clear_sprite: () => {
    const m = me();
    m.sprite = null;
    m.sprite_status = "none";
  },
  game_tutorial_done: () => {
    S.me.tutorial = true;
  },
  game_claim_rewards: () => {
    const n = S.rewards;
    S.rewards = 0;
    for (let i = 0; i < n; i++) {
      grant(100, 60, true);
      S.me.bonus += 30;
      S.me.golden += 1;
    }
    return { count: n, xp: 100 * n, coins: 60 * n, energy: 30 * n, golden: n };
  },
  game_pick_trash: ({ p_spot }) => {
    if (S.me.carrying >= 3) throw new Error("Qo'lingiz to'la — avval axlat qutisiga tashlang");
    if (S.picked.includes(p_spot)) throw new Error("Bu chiqindini kimdir allaqachon yig'di");
    spend(1);
    S.picked.push(p_spot);
    S.me.carrying++;
    return { ok: true, carrying: S.me.carrying };
  },
  game_deposit_trash: () => {
    if (S.me.carrying < 1) throw new Error("Qo'lingizda chiqindi yo'q");
    const r = grant(3 * S.me.carrying, 2 * S.me.carrying, false);
    S.me.carrying = 0;
    return { ok: true, ...r };
  },
  game_say: ({ p_room, p_text }) => {
    const t = String(p_text).trim();
    if (!t || t.length > 60) throw new Error("Xabar 1–60 belgi bo'lsin");
    if (now() - S.me.chat_at < 3000) throw new Error("Sekinroq — 3 soniya kuting");
    S.me.chat_at = now();
    if (/[0-9][0-9 -]{6,}[0-9]|https?:|t\.me|@[a-z0-9_]{3,}/i.test(t)) throw new Error("Telefon raqam, havola va @username yozish mumkin emas");
    if (/ahmoq|axmoq|tentak|jalab|blyat|suka/i.test(t.replace(/[^a-zа-я]/gi, "").replace(/0/g, "o"))) {
      S.violations.push({ id: S.nextId++, school_id: SCHOOL, player: UID, law: 1, source: "filter", evidence: `Filtr: «${t}»`, status: "open", created_at: iso(now()) });
      return { ok: false, violation: true, message: "Bu xabar odob qoidasini buzadi va yuborilmadi. Politsiyaga xabar berildi." };
    }
    const row = { id: S.nextId++, room: p_room, author: UID, author_name: me().name, text: t, created_at: iso(now()), hidden: false, reports: 0 };
    S.chat.push(row);
    for (const ch of channels) if (ch.topic === p_room) ch.chat(row);
    return { ok: true, id: row.id };
  },
  game_report: ({ p_chat }) => {
    const m = S.chat.find((x) => x.id === p_chat);
    if (!m) throw new Error("Xabar topilmadi");
    m.reports = (m.reports ?? 0) + 1;
    return { ok: true, reports: m.reports, hidden: false };
  },
  game_titles: () => titles(),
  game_decree: ({ p_kind }) => {
    if (S.me.last_decree) throw new Error("Bugun farmon chiqargansiz");
    const t = titles();
    const amH = t.some((x) => x.kind === "hokim" && x.student_id === UID), amP = t.some((x) => x.kind === "prezident" && x.student_id === UID);
    if (["energy", "water_day", "clean_day"].includes(p_kind) && !amH) throw new Error("Farmonni faqat sinf hokimi chiqaradi");
    if (["mission", "fair"].includes(p_kind) && !amP) throw new Error("Buni faqat maktab prezidenti qila oladi");
    S.me.last_decree = "today";
    const text = { energy: "Hokim farmoni: bugun har bir sinfdoshga +5 energiya!", water_day: "Hokim farmoni: bugun bir-biringizning fermangizni sug'oring!", clean_day: "Hokim farmoni: bugun maktab maydonini tozalaymiz!", mission: "Prezident missiyasi!", fair: "Eko-yarmarka!" }[p_kind as string] ?? "";
    S.decrees.push({ id: S.nextId++, kind: p_kind, text, class_name: CLASS, scope: "class" });
    return { ok: true, text };
  },
  game_claim_decree: () => {
    S.me.bonus += 5;
    return { ok: true };
  },
  game_recommend_police: () => ({ ok: true }),
  game_police_act: ({ p_violation, p_action, p_minutes }) => {
    const v = S.violations.find((x) => x.id === p_violation);
    if (!v || v.status !== "open") throw new Error("Bu signal allaqachon ko'rib chiqilgan");
    v.status = p_action === "jail" ? "jailed" : "dismissed";
    if (p_action === "jail") {
      const p = S.players.get(v.player);
      if (p) p.jail_until = iso(now() + Math.min(15, p_minutes ?? 5) * 60000);
      S.jail.unshift({ id: S.nextId++, player: v.player, by_user: UID, violation_id: v.id, minutes: p_minutes ?? 5, overturned: false, created_at: iso(now()) });
    }
    return { ok: true };
  },
  game_admin: ({ p_action, p_target, p_arg }) => {
    init();
    const p = p_target ? S.players.get(p_target) : null;
    if (p_action === "mute24" && p) p.muted_until = iso(now() + 86400000);
    if (p_action === "unmute" && p) p.muted_until = null;
    if (p_action === "release" && p) p.jail_until = null;
    if (p_action === "approve_sprite" && p) p.sprite_status = "approved";
    if (p_action === "reject_sprite" && p) {
      p.sprite_status = "rejected";
      p.sprite = null;
    }
    if (p_action === "make_police" && p) p.police = true;
    if (p_action === "strip_police" && p) p.police = false;
    if (p_action === "overturn") {
      const j = S.jail.find((x) => String(x.id) === String(p_arg));
      if (j) {
        j.overturned = true;
        const q = S.players.get(j.player);
        if (q) q.jail_until = null;
      }
    }
    if (p_action.startsWith("event_")) {
      const kind = { event_rain: "rain", event_festival: "festival", event_energy: "energy_gift" }[p_action as string]!;
      const ev = { id: S.nextId++, school_id: SCHOOL, kind, text: kind === "rain" ? "Yomg'irli kun — barcha ekinlar sug'orildi!" : kind === "festival" ? "Eko-bayram!" : "Eco Team sovg'asi: +10 energiya!", starts_at: iso(now()), ends_at: iso(now() + 3600000) };
      S.events.push(ev);
      if (kind === "rain") for (const q of S.players.values()) for (const pl of q.plots) if (pl.crop && !pl.watered) pl.watered = true;
      for (const ch of channels) ch.event(ev);
    }
    return { ok: true };
  },
  game_radar: () => ({
    shared_devices: [{ device: "a1b2c3d4", students: ["Bobur Tursunov", "Zarina Ahmedova"], count: 2 }],
    xp_spikes: [{ student_id: "bot-4", name: "Bobur Tursunov", class: CLASS, xp: 85 }],
    late_night: [{ student_id: "bot-6", name: "Otabek Yo'ldoshev", class: "8-B", minutes: 34 }],
  }),
  game_class_matrix: () => [
    { class_name: "8-B", players: 6, minutes: 410, tasks: 3, xp: 820 },
    { class_name: "9-A", players: 9, minutes: 780, tasks: 7, xp: 1640 },
    { class_name: "10-A", players: 4, minutes: 120, tasks: 9, xp: 1310 },
  ],
  game_heartbeat: () => ({ minutes: 12, quiet: false }),
  game_admin_overview: () => {
    init();
    return {
      players: [...S.players.values()].map((p) => ({ student_id: p.id, full_name: p.name, class_name: p.class, sprite: p.sprite, sprite_status: p.sprite_status, is_police: p.police, police_recommended: p.id === "bot-3", muted_until: p.muted_until, jail_until: p.jail_until, last_seen: p.online ? iso(now() - 20000) : iso(now() - 86400000) })),
      violations: S.violations.map((v) => ({ ...v, name: S.players.get(v.player)?.name })),
      jail: S.jail.map((j) => ({ ...j, name: S.players.get(j.player)?.name, by_name: S.players.get(j.by_user)?.name })),
      chat: [...S.chat].reverse().slice(0, 60),
      settings: { quiet_enabled: true },
      school: SCHOOL,
      played_today: 14,
      online: [...S.players.values()].filter((p) => p.online).length,
    };
  },
};

// ─────────────── SOXTA REALTIME (botlar) ───────────────
const channels = new Set<DemoChannel>();
const BOT_LINES = ["Salom! 👋", "Kim sabzi ekdi?", "Qovoq pishdi 🎃", "Fermangni sug'orib qo'ydim", "Ko'lga boramizmi?", "Bugun daraxt ekdik 🌳", "Hokimga ovoz! 😄", "Chiqindini qutiga tashlang ♻️"];

export class DemoChannel {
  private handlers: { type: string; filter: any; cb: (x: any) => void }[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;
  private bots: { id: string; x: number; y: number; tx: number; ty: number; d: number }[] = [];
  constructor(readonly topic: string) {}
  on(type: string, filter: any, cb: (x: any) => void) {
    this.handlers.push({ type, filter, cb });
    return this;
  }
  private emit(type: string, pred: (f: any) => boolean, payload: any) {
    for (const h of this.handlers) if (h.type === type && pred(h.filter)) h.cb(payload);
  }
  chat(row: any) {
    this.emit("postgres_changes", (f) => f.table === "game_chat", { new: row });
  }
  event(ev: any) {
    this.emit("postgres_changes", (f) => f.table === "game_events", { new: ev });
  }
  subscribe(cb?: (s: string) => void) {
    init();
    channels.add(this);
    const parts = this.topic.split(":");
    if (parts[1] === "class" || parts[1] === "school") {
      const ids = parts[1] === "class" ? [...S.players.values()].filter((p) => p.online && p.class === parts[3] && p.id !== UID).map((p) => p.id) : ["bot-3", "bot-4", "bot-6"];
      const w = parts[1] === "class" ? buildClassWorld(residents(parts[3]) as any, UID) : buildSchoolWorld();
      this.bots = ids.map((id) => {
        const lot = w.lots.find((l) => l.owner === id);
        const tx = lot ? lot.door.tx : w.spawn.tx + rnd(6), ty = lot ? lot.door.ty + 1 : w.spawn.ty;
        return { id, x: tx * 16 + 8, y: ty * 16 + 12, tx: tx * 16 + 8, ty: ty * 16 + 12, d: 0 };
      });
      let k = 0;
      this.timer = setInterval(() => {
        k++;
        for (const b of this.bots) {
          const dx = b.tx - b.x, dy = b.ty - b.y, dist = Math.hypot(dx, dy);
          if (dist < 3) {
            if (Math.random() < 0.25) {
              for (let i = 0; i < 20; i++) {
                const nx = Math.floor(b.x / 16) + rnd(11) - 5, ny = Math.floor(b.y / 16) + rnd(7) - 3;
                if (walkable(w, nx, ny) && walkable(w, nx, Math.floor(b.y / 16)) && walkable(w, Math.floor(b.x / 16), ny)) {
                  b.tx = nx * 16 + 8;
                  b.ty = ny * 16 + 12;
                  break;
                }
              }
            }
            this.emit("broadcast", (f) => f.event === "p", { payload: { id: b.id, x: b.x, y: b.y, d: b.d, m: false } });
          } else {
            const st = Math.min(dist, 13);
            const nx = b.x + (dx / dist) * st, ny = b.y + (dy / dist) * st;
            if (walkable(w, Math.floor(nx / 16), Math.floor((ny - 2) / 16))) {
              b.x = nx;
              b.y = ny;
            } else {
              b.tx = b.x;
              b.ty = b.y;
            }
            b.d = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 2 : 3) : dy < 0 ? 1 : 0;
            this.emit("broadcast", (f) => f.event === "p", { payload: { id: b.id, x: Math.round(b.x), y: Math.round(b.y), d: b.d, m: true } });
          }
        }
        if (k % 45 === 0 && this.bots.length) {
          const b = this.bots[rnd(this.bots.length)];
          const p = S.players.get(b.id)!;
          const row = { id: S.nextId++, room: this.topic, author: b.id, author_name: p.name, text: BOT_LINES[rnd(BOT_LINES.length)], created_at: iso(now()), hidden: false };
          S.chat.push(row);
          this.chat(row);
        }
      }, 200);
    }
    setTimeout(() => {
      cb?.("SUBSCRIBED");
      this.emit("presence", (f) => f.event === "sync", {});
    }, 150);
    return this;
  }
  presenceState() {
    const st: Record<string, any[]> = {};
    for (const b of this.bots) {
      const p = S.players.get(b.id)!;
      st[b.id] = [{ id: b.id, name: p.name, avatar: p.avatar, sprite: null, police: p.police }];
    }
    st[UID] = [{ id: UID, name: me().name, avatar: me().avatar }];
    return st;
  }
  async track() {
    return "ok";
  }
  send() {
    return Promise.resolve("ok");
  }
  unsubscribe() {
    if (this.timer) clearInterval(this.timer);
    channels.delete(this);
  }
}

export function demoTables() {
  init();
  return {
    game_chat: S.chat,
    game_violations: S.violations,
  };
}
