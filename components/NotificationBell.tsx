"use client";

import Link from "next/link";
import { Bell } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { isMissingFn, safeInternalLink, timeAgo } from "@/lib/platform";

type Notif = { id: number; kind: string; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string };

/** 🔔 Bildirishnomalar: har daqiqada va sahifaga qaytganda yangilanadi */
export default function NotificationBell() {
  const { user } = useSession();
  const [supabase] = useState(() => createClient());
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<Notif[] | null>(null);
  const [open, setOpen] = useState(false);
  const [disabled, setDisabled] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const lastFetch = useRef(0);

  const loadCount = useCallback(async () => {
    if (!user || disabled) return;
    if (Date.now() - lastFetch.current < 5000) return;
    lastFetch.current = Date.now();
    const { data, error } = await supabase.rpc("notif_unread");
    if (error) {
      if (isMissingFn(error)) setDisabled(true);
      return;
    }
    setUnread(Number(data) || 0);
  }, [supabase, user, disabled]);

  const loadList = useCallback(async () => {
    const { data, error } = await supabase.rpc("notif_list", { p_limit: 30 });
    if (!error) setItems((data as Notif[]) ?? []);
  }, [supabase]);

  useEffect(() => {
    if (!user) {
      setUnread(0);
      setItems(null);
      return;
    }
    loadCount();
    const t = window.setInterval(() => document.visibilityState === "visible" && loadCount(), 60_000);
    const onFocus = () => loadCount();
    window.addEventListener("focus", onFocus);
    window.addEventListener("eco-notif-refresh", onFocus);
    return () => {
      window.clearInterval(t);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("eco-notif-refresh", onFocus);
    };
  }, [user, loadCount]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next) await loadList();
  };

  const markAll = async () => {
    await supabase.rpc("notif_read", { p_id: null });
    setUnread(0);
    setItems((p) => p?.map((n) => ({ ...n, read_at: n.read_at ?? new Date().toISOString() })) ?? p);
  };

  const markOne = async (n: Notif) => {
    setOpen(false);
    if (n.read_at) return;
    setUnread((u) => Math.max(0, u - 1));
    setItems((p) => p?.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x)) ?? p);
    await supabase.rpc("notif_read", { p_id: n.id });
  };

  if (!user || disabled) return null;

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-label={unread ? `Bildirishnomalar: ${unread} ta yangi` : "Bildirishnomalar"}
        aria-expanded={open}
        className="relative grid h-10 w-10 place-items-center rounded-full border border-line bg-surface transition hover:border-forest-500/40"
      >
        <Bell className={`h-[18px] w-[18px] ${unread ? "animate-[wiggle_1.2s_ease-in-out_2]" : ""}`} strokeWidth={2} aria-hidden />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-coral-500 px-1 text-[10px] font-black text-white ring-2 ring-cream">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Bildirishnomalar"
          className="fixed inset-x-3 top-[76px] z-[60] max-h-[70vh] overflow-hidden rounded-3xl border border-line bg-surface shadow-[var(--shadow-lift)] animate-rise sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-[380px]"
        >
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="font-extrabold">🔔 Bildirishnomalar</p>
            {unread > 0 && (
              <button onClick={markAll} className="text-xs font-bold text-accent hover:underline">
                Hammasini o‘qildi deb belgilash
              </button>
            )}
          </div>
          <div className="max-h-[calc(70vh-52px)] overflow-y-auto">
            {items === null ? (
              <p className="p-6 text-center text-sm text-muted">Yuklanmoqda…</p>
            ) : items.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-4xl">🌱</p>
                <p className="mt-2 text-sm font-bold">Hozircha xabar yo‘q</p>
                <p className="mt-1 text-xs text-muted">Challenge tasdiqlansa yoki yangi tadbir bo‘lsa — shu yerda ko‘rasiz.</p>
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {items.map((n) => {
                  const href = safeInternalLink(n.link);
                  const inner = (
                    <div className={`flex gap-3 px-4 py-3 transition hover:bg-cream ${n.read_at ? "" : "bg-leaf-100/40"}`}>
                      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read_at ? "bg-transparent" : "bg-coral-500"}`} />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold leading-5">{n.title}</p>
                        {n.body && <p className="mt-0.5 line-clamp-3 text-xs leading-5 text-muted">{n.body}</p>}
                        <p className="mt-1 text-[11px] text-muted">{timeAgo(n.created_at)}</p>
                      </div>
                    </div>
                  );
                  return (
                    <li key={n.id}>
                      {href ? (
                        <Link href={href} onClick={() => markOne(n)} className="block">
                          {inner}
                        </Link>
                      ) : (
                        <button type="button" onClick={() => markOne(n)} className="block w-full text-left">
                          {inner}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
