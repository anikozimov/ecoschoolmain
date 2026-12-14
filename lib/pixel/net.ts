/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * PIXEL OLAMI — tarmoq: server funksiyalari (RPC) va jonli xonalar (Supabase Realtime).
 * Harakat faqat yurganda ~5 marta/soniya yuboriladi; qolgani — server funksiyalari.
 */
import type { Avatar } from "./art";
import type { SupabaseClient } from "@supabase/supabase-js";

export type PeerInfo = { id: string; name: string; avatar: Avatar; sprite: string | null; police: boolean };
export type PosMsg = { id: string; x: number; y: number; d: number; m: boolean };
export type FxMsg = { id: string; k: string; tx?: number; ty?: number; owner?: string };
export type ChatRow = { id: number; room: string; author: string; author_name: string | null; text: string; created_at: string; hidden?: boolean; reports?: number };

export function deviceId() {
  try {
    let d = localStorage.getItem("eco-device");
    if (!d || !/^[A-Za-z0-9-]{8,64}$/.test(d)) {
      d = (crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`).replace(/[^A-Za-z0-9-]/g, "");
      localStorage.setItem("eco-device", d);
    }
    return d;
  } catch {
    return null;
  }
}

export function roomOf(kind: "class" | "school", school: number | string, cls: string | null) {
  return kind === "class" ? `game:class:${school}:${(cls ?? "").toUpperCase()}` : `game:school:${school}:1`;
}

export async function call<T = any>(sb: SupabaseClient, fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await sb.rpc(fn, args);
  if (error) throw new Error(cleanError(error.message));
  return data as T;
}

export function cleanError(m: string) {
  if (/Failed to fetch|NetworkError|network/i.test(m)) return "Internet aloqasi yo'q — qayta urinib ko'ring";
  if (/function .* does not exist|Could not find the function/i.test(m)) return "O'yin bazasi hali sozlanmagan (Supabase'da 20261213_pixel_olami.sql ni ishga tushiring)";
  return m.replace(/^.*?ERROR:\s*/, "");
}

type Handlers = {
  onPos: (m: PosMsg) => void;
  onFx: (m: FxMsg) => void;
  onPresence: (peers: PeerInfo[]) => void;
  onChat: (row: ChatRow) => void;
  onEvent?: (row: any) => void;
  onStatus?: (s: string) => void;
};

export class Room {
  private ch: any = null;
  constructor(private sb: SupabaseClient, readonly topic: string, private me: PeerInfo | null, private h: Handlers, private school?: number | string) {}

  async join() {
    try {
      await (this.sb as any).realtime?.setAuth?.();
    } catch {
      /* demo yoki eski versiya */
    }
    const key = this.me?.id ?? `kuzatuvchi-${Math.random().toString(36).slice(2, 8)}`;
    const ch = this.sb.channel(this.topic, { config: { private: true, broadcast: { self: false }, presence: { key } } });
    ch.on("broadcast", { event: "p" }, ({ payload }: any) => payload && typeof payload.id === "string" && this.h.onPos(payload));
    ch.on("broadcast", { event: "fx" }, ({ payload }: any) => payload && typeof payload.id === "string" && this.h.onFx(payload));
    ch.on("presence", { event: "sync" }, () => {
      const st = ch.presenceState() as Record<string, any[]>;
      const list: PeerInfo[] = [];
      for (const k of Object.keys(st)) {
        const p = st[k]?.[0];
        if (p && typeof p.id === "string") list.push({ id: p.id, name: String(p.name ?? "").slice(0, 40), avatar: p.avatar ?? {}, sprite: typeof p.sprite === "string" && p.sprite.startsWith("data:image/png;base64,") ? p.sprite : null, police: !!p.police });
      }
      this.h.onPresence(list);
    });
    (ch as any).on("postgres_changes", { event: "INSERT", schema: "public", table: "game_chat", filter: `room=eq.${this.topic}` }, ({ new: row }: any) => row && this.h.onChat(row));
    if (this.school != null && this.h.onEvent)
      (ch as any).on("postgres_changes", { event: "INSERT", schema: "public", table: "game_events", filter: `school_id=eq.${this.school}` }, ({ new: row }: any) => row && this.h.onEvent!(row));
    this.ch = ch;
    ch.subscribe(async (status: string) => {
      this.h.onStatus?.(status);
      if (status === "SUBSCRIBED" && this.me) await ch.track(this.me);
    });
  }

  retrack(me: PeerInfo) {
    this.me = me;
    this.ch?.track(me);
  }

  pos(m: PosMsg) {
    this.ch?.send({ type: "broadcast", event: "p", payload: m });
  }

  fx(m: FxMsg) {
    this.ch?.send({ type: "broadcast", event: "fx", payload: m });
  }

  async leave() {
    try {
      if (this.ch) await this.sb.removeChannel(this.ch);
    } catch {
      /* e'tiborsiz */
    }
    this.ch = null;
  }
}
