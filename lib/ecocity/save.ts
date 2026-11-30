import type { createClient } from "../supabase";
import { parseState, type GameState } from "./engine";

type Client = ReturnType<typeof createClient>;

export const localKey = (uid: string | null) => `eco-city-v1-${uid ?? "guest"}`;

export function loadLocal(uid: string | null): GameState | null {
  try {
    const raw = localStorage.getItem(localKey(uid));
    return raw ? parseState(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function saveLocal(uid: string | null, s: GameState) {
  try {
    localStorage.setItem(localKey(uid), JSON.stringify(s));
  } catch {
    /* xotira to'la yoki yopiq — server saqlaydi */
  }
}

export function clearLocal(uid: string | null) {
  try {
    localStorage.removeItem(localKey(uid));
  } catch {
    /* e'tiborsiz */
  }
}

/** Serverdagi saqlangan o'yin (yo'q bo'lsa null). ready=false — jadval hali yaratilmagan */
export async function loadServer(supabase: Client): Promise<{ state: GameState | null; ready: boolean }> {
  const { data, error } = await supabase.from("game_saves").select("data").maybeSingle();
  if (error) return { state: null, ready: false };
  return { state: data ? parseState((data as { data: unknown }).data) : null, ready: true };
}

export async function saveServer(supabase: Client, uid: string, s: GameState) {
  const { error } = await supabase.from("game_saves").upsert({ student_id: uid, data: s, updated_at: new Date().toISOString() });
  return !error;
}

export async function deleteServer(supabase: Client, uid: string) {
  await supabase.from("game_saves").delete().eq("student_id", uid);
}

/** Ikki nusxadan yangisini tanlash */
export function newest(a: GameState | null, b: GameState | null) {
  if (!a) return b;
  if (!b) return a;
  return (b.updatedAt ?? 0) > (a.updatedAt ?? 0) ? b : a;
}
