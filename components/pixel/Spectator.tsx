"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Game } from "@/lib/pixel/engine";
import { buildClassWorld, buildSchoolWorld, type Resident } from "@/lib/pixel/world";
import { call, Room } from "@/lib/pixel/net";

/**
 * Admin uchun ko'rinmas kuzatuvchi: xonaga ulanadi, lekin presence'ga qo'shilmaydi —
 * o'quvchilar uni ko'rmaydi. Kamera sichqoncha/barmoq bilan suriladi.
 */
export default function Spectator({ sb, room, onStatus }: { sb: SupabaseClient; room: string; onStatus?: (s: string, online: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [err, setErr] = useState("");
  const statusRef = useRef(onStatus);
  useEffect(() => {
    statusRef.current = onStatus;
  });

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const g = new Game(c, { spectator: true });
    const people = new Map<string, any>();
    let online = 0, st = "", alive = true;
    const load = async () => {
      try {
        const d = await call<any>(sb, "game_world", { p_room: room });
        if (!alive) return;
        if (d.kind === "class") {
          const res: Resident[] = d.residents ?? [];
          res.forEach((r) => people.set(r.id, { name: r.name ?? "", avatar: r.avatar, sprite: r.sprite, police: r.police }));
          g.setWorld(buildClassWorld(res, null), true);
        } else g.setWorld(buildSchoolWorld(), true);
        const ev: any[] = d.events ?? [];
        g.setData({ residents: d.residents ?? [], hokim: d.hokim, hokims: d.hokims, prezident: d.prezident, picked: d.picked ?? [], eco: Number(d.eco ?? 0), rain: ev.some((e) => e.kind === "rain"), festival: ev.some((e) => e.kind === "festival" || e.kind === "fair") });
        setErr("");
      } catch (e) {
        setErr((e as Error).message);
      }
    };
    load();
    const r = new Room(sb, room, null, {
      onPos: (m) => g.peerPos(m.id, m.x, m.y, m.d, m.m),
      onFx: (m) => m.k === "emote" && g.emote(m.id),
      onPresence: async (list) => {
        const ids = [...new Set(list.map((p) => p.id))];
        const miss = ids.filter((i) => !people.has(i));
        if (miss.length) {
          try {
            const rows = await call<any[]>(sb, "game_people", { p_ids: miss });
            rows.forEach((p) => people.set(p.id, { name: p.name ?? "", avatar: p.avatar, sprite: p.sprite, police: p.police }));
          } catch {
            /* e'tiborsiz */
          }
        }
        online = ids.length;
        g.setOnline(ids, (id) => people.get(id) ?? null);
        statusRef.current?.(st, online);
      },
      onChat: (row) => !row.hidden && g.say(row.author, row.text),
      onStatus: (s) => {
        st = s;
        statusRef.current?.(s, online);
      },
    });
    r.join();
    const t = setInterval(load, 30_000);
    return () => {
      alive = false;
      clearInterval(t);
      r.leave();
      g.destroy();
    };
  }, [sb, room]);

  return (
    <div className="relative h-[420px] overflow-hidden rounded-2xl border border-line bg-[#2f6b3a]">
      <canvas ref={ref} className="absolute inset-0 h-full w-full cursor-grab touch-none" style={{ imageRendering: "pixelated" }} aria-label="Jonli kuzatuv" />
      <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-black/55 px-3 py-1 text-xs font-semibold text-white">👁 Ko‘rinmas kuzatuv · surib ko‘ring · g‘ildirak — yaqinlashtirish</span>
      {err && <p className="absolute inset-x-3 bottom-3 rounded-lg bg-white/90 p-2 text-sm text-coral-500">{err}</p>}
    </div>
  );
}
