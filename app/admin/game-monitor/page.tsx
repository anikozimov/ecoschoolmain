"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { AdminTitle } from "@/components/admin/AdminShell";
import { Alert, CardsSkeleton } from "@/components/ui";
import Spectator from "@/components/pixel/Spectator";
import { call, roomOf } from "@/lib/pixel/net";
import { LAWS } from "@/lib/pixel/world";

type Overview = {
  players: any[]; violations: any[]; jail: any[]; chat: any[];
  settings: { quiet_enabled: boolean } | null; online: number; played_today: number; school: number | null;
};

const ago = (iso: string, now: number) => {
  const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60000));
  return m < 1 ? "hozir" : m < 60 ? `${m} daq oldin` : m < 1440 ? `${Math.floor(m / 60)} soat oldin` : `${Math.floor(m / 1440)} kun oldin`;
};
const roomLabel = (r: string) => {
  const p = r.split(":");
  return p[1] === "class" ? `${p[3]} ko‘chasi` : "Maktab maydoni";
};

function Section({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <section className="card p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg font-semibold">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

function SpriteImg({ src }: { src: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" width={48} height={72} className="rounded-md bg-[#cfe9d6]" style={{ imageRendering: "pixelated" }} />;
}

export default function GameMonitorPage() {
  const { isStaff, isAdmin, loading } = useSession();
  const sb = useMemo(() => createClient(), []);
  const [ov, setOv] = useState<Overview | null>(null);
  const [err, setErr] = useState("");
  const [radar, setRadar] = useState<any>(null);
  const [matrix, setMatrix] = useState<any[]>([]);
  const [room, setRoom] = useState("");
  const [rt, setRt] = useState({ s: "", n: 0 });
  const [latency, setLatency] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [msg, setMsg] = useState("");
  const seenEsc = useRef(new Set<number>());

  const load = useCallback(async () => {
    const t0 = performance.now();
    try {
      const [o, r, m] = await Promise.all([call<Overview>(sb, "game_admin_overview"), call<any>(sb, "game_radar"), call<any[]>(sb, "game_class_matrix")]);
      setLatency(Math.round(performance.now() - t0));
      setOv(o);
      setRadar(r);
      setMatrix(m ?? []);
      setErr("");
      setNow(Date.now());
      setRoom((cur) => cur || (o.school != null ? roomOf("school", o.school, null) : ""));
      // 5 daqiqada ko'rilmagan signallar
      const esc = (o.violations ?? []).filter((v: any) => v.status === "open" && Date.now() - Date.parse(v.created_at) > 5 * 60000);
      const fresh = esc.filter((v: any) => !seenEsc.current.has(v.id));
      fresh.forEach((v: any) => seenEsc.current.add(v.id));
      if (fresh.length) setMsg(`⚠️ ${fresh.length} ta signal 5 daqiqadan beri ko‘rilmadi — politsiya o‘rniga siz qaror qiling.`);
    } catch (e) {
      setErr((e as Error).message);
    }
  }, [sb]);

  useEffect(() => {
    if (!isStaff) return;
    const t0 = setTimeout(load, 0);
    const t = setInterval(load, 15_000);
    const c = setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      clearTimeout(t0);
      clearInterval(t);
      clearInterval(c);
    };
  }, [isStaff, load]);

  const act = async (action: string, target?: string | null, arg?: string) => {
    try {
      await call(sb, "game_admin", { p_action: action, p_target: target ?? null, p_arg: arg ?? null });
      setMsg("✅ Bajarildi");
      load();
    } catch (e) {
      setMsg(`❌ ${(e as Error).message}`);
    }
  };
  const police = async (id: number, action: "jail" | "dismiss", minutes = 5) => {
    try {
      await call(sb, "game_police_act", { p_violation: id, p_action: action, p_minutes: minutes });
      setMsg("✅ Qaror qabul qilindi");
      load();
    } catch (e) {
      setMsg(`❌ ${(e as Error).message}`);
    }
  };

  const classes = useMemo(() => [...new Set((ov?.players ?? []).map((p) => (p.class_name ?? "").toUpperCase()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "uz", { numeric: true })), [ov]);

  if (loading) return <CardsSkeleton count={3} />;
  if (!isStaff) return <Alert tone="error">Bu sahifa faqat Eco Team uchun.</Alert>;

  const pending = (ov?.players ?? []).filter((p) => p.sprite_status === "pending" && p.sprite);
  const recommended = (ov?.players ?? []).filter((p) => p.police_recommended && !p.is_police);
  const cops = (ov?.players ?? []).filter((p) => p.is_police);
  const open = (ov?.violations ?? []).filter((v) => v.status === "open");
  const escalated = open.filter((v) => now - Date.parse(v.created_at) > 5 * 60000);
  const muted = (ov?.players ?? []).filter((p) => p.muted_until && Date.parse(p.muted_until) > now);

  return (
    <div className="space-y-5">
      <AdminTitle
        title="Pixel Olami monitori"
        icon="🎮"
        text="Jonli kuzatuv, chat, qoidabuzarliklar, avatar tasdiqlash va tizim holati — bir joyda. O‘quvchilar sizni ko‘rmaydi."
        action={<Link href="/game" className="btn btn-lime">O‘yinga kirish</Link>}
      />
      {err && <Alert tone="error">{err}</Alert>}
      {msg && (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-sand-100 px-4 py-2 text-sm font-semibold">
          <span>{msg}</span>
          <button onClick={() => setMsg("")} className="text-xs underline">yopish</button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {[
          ["Hozir onlayn", ov?.online ?? "—"],
          ["Bugun o‘ynadi", ov?.played_today ?? "—"],
          ["Ochiq signallar", open.length],
          ["Eskalatsiya (5+ daq)", escalated.length],
          ["Avatar navbati", pending.length],
        ].map(([l, v], i) => (
          <div key={String(l)} className={`card px-4 py-3 ${i === 3 && escalated.length ? "ring-2 ring-coral-500" : ""}`}>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">{l}</p>
            <p className="font-display text-2xl font-semibold">{v}</p>
          </div>
        ))}
      </div>

      <Section
        title="Jonli kuzatuv"
        right={
          <select value={room} onChange={(e) => setRoom(e.target.value)} className="input max-w-[220px] py-1.5 text-sm" aria-label="Xona">
            {ov?.school != null && <option value={roomOf("school", ov.school, null)}>Maktab maydoni</option>}
            {ov?.school != null && classes.map((c) => <option key={c} value={roomOf("class", ov.school!, c)}>{c} ko‘chasi</option>)}
          </select>
        }
      >
        {room ? <Spectator key={room} sb={sb} room={room} onStatus={(s, n) => setRt({ s, n })} /> : <p className="text-sm text-muted">Maktab tanlanmagan (profilingizda maktab yo‘q).</p>}
        <p className="mt-2 text-xs text-muted">Xonada: {rt.n} o‘quvchi · aloqa: {rt.s === "SUBSCRIBED" ? "🟢 ulangan" : rt.s ? `🟠 ${rt.s}` : "…"}</p>
      </Section>

      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="Signallar (politsiya navbati)" right={<span className="text-xs text-muted">5 daqiqadan oshgani — qizil</span>}>
          {open.length === 0 && <p className="text-sm text-muted">🌿 Ochiq signal yo‘q.</p>}
          <div className="space-y-2">
            {open.map((v) => {
              const late = now - Date.parse(v.created_at) > 5 * 60000;
              return (
                <div key={v.id} className={`rounded-xl border p-3 ${late ? "border-coral-500 bg-coral-100" : "border-line"}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <b>{v.name} <span className="font-normal text-muted">{v.class_name}</span></b>
                    <span className="text-xs text-muted">{LAWS[v.law - 1]?.title ?? `${v.law}-qonun`} · {ago(v.created_at, now)}</span>
                  </div>
                  <p className="mt-1 break-words rounded bg-cream p-2 text-sm">{v.evidence}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button onClick={() => police(v.id, "jail", 5)} className="btn btn-danger btn-sm">Qamoq 5 daq</button>
                    <button onClick={() => police(v.id, "jail", 15)} className="btn btn-danger btn-sm">15 daq</button>
                    <button onClick={() => act("mute24", v.player)} className="btn btn-ghost btn-sm">🔇 24 soat</button>
                    <button onClick={() => police(v.id, "dismiss")} className="btn btn-ghost btn-sm">Rad etish</button>
                  </div>
                </div>
              );
            })}
          </div>
          {(ov?.violations ?? []).some((v) => v.status !== "open") && (
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer font-semibold">So‘nggi 24 soatda hal qilinganlar</summary>
              <ul className="mt-2 space-y-1">
                {(ov?.violations ?? []).filter((v) => v.status !== "open").map((v) => (
                  <li key={v.id} className="text-muted">
                    {v.name}: {v.status} {v.handled_name ? `(${v.handled_name})` : ""} — {v.evidence}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </Section>

        <Section title="Jonli chat (butun maktab)" right={<span className="text-xs text-muted">yashirilganlar ham ko‘rinadi</span>}>
          <div className="max-h-[420px] space-y-1 overflow-y-auto pr-1 text-sm">
            {(ov?.chat ?? []).map((c) => (
              <div key={c.id} className={`group flex items-start gap-2 rounded-lg px-2 py-1 ${c.hidden ? "bg-coral-100" : "hover:bg-cream"}`}>
                <span className="w-24 shrink-0 truncate text-xs text-muted" title={roomLabel(c.room)}>{roomLabel(c.room)}</span>
                <p className="min-w-0 flex-1 break-words">
                  <b>{(c.author_name ?? "").split(" ")[0]}:</b> {c.text} {c.hidden && <span className="text-xs font-semibold text-coral-500">[yashirin]</span>}
                  {c.reports > 0 && <span className="ml-1 text-xs text-coral-500">🚩{c.reports}</span>}
                </p>
                <button onClick={() => act("mute24", c.author)} className="shrink-0 text-xs font-semibold text-coral-500 opacity-60 group-hover:opacity-100" title="24 soatga chatni yopish">🔇</button>
              </div>
            ))}
            {!ov?.chat?.length && <p className="text-muted">Hali xabar yo‘q.</p>}
          </div>
        </Section>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="Avatar tasdiqlash navbati" right={<span className="text-xs text-muted">7-qonun</span>}>
          {pending.length === 0 && <p className="text-sm text-muted">Navbat bo‘sh.</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            {pending.map((p) => (
              <div key={p.student_id} className="flex items-center gap-3 rounded-xl border border-line p-3">
                <SpriteImg src={p.sprite} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">{p.full_name}</p>
                  <p className="text-xs text-muted">{p.class_name}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <button onClick={() => act("approve_sprite", p.student_id)} className="btn btn-primary btn-sm">Tasdiqlash</button>
                    <button onClick={() => act("reject_sprite", p.student_id)} className="btn btn-ghost btn-sm">Rad</button>
                    <button onClick={() => act("reject_sprite", p.student_id, "law7")} className="btn btn-danger btn-sm" title="Boshqa odamning rasmi">Rad + ogohlantirish</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Section>

        <Section title="Politsiya">
          {recommended.length > 0 && (
            <div className="mb-3 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">Prezident tavsiyasi</p>
              {recommended.map((p) => (
                <div key={p.student_id} className="flex items-center justify-between gap-2 rounded-xl bg-sky-100 px-3 py-2 text-sm">
                  <span><b>{p.full_name}</b> · {p.class_name}</span>
                  <button onClick={() => act("make_police", p.student_id)} className="btn btn-primary btn-sm">Nishon berish</button>
                </div>
              ))}
            </div>
          )}
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">Faol politsiyachilar</p>
          {cops.length === 0 && <p className="mt-1 text-sm text-muted">Hali yo‘q.</p>}
          <ul className="mt-1 space-y-1 text-sm">
            {cops.map((p) => (
              <li key={p.student_id} className="flex items-center justify-between gap-2">
                <span>👮 {p.full_name} <span className="text-muted">{p.class_name}{p.false_arrests ? ` · ${p.false_arrests} xato` : ""}</span></span>
                <button onClick={() => act("strip_police", p.student_id)} className="text-xs font-semibold text-coral-500">Nishonni olish</button>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-muted">Qamoq jurnali (3 kun)</p>
          <ul className="mt-1 space-y-1 text-sm">
            {(ov?.jail ?? []).map((j) => (
              <li key={j.id} className="flex items-center justify-between gap-2">
                <span className={j.overturned ? "text-muted line-through" : ""}>
                  🔒 {j.name} · {j.minutes} daq · {j.by_name ?? "admin"} · {ago(j.created_at, now)}
                </span>
                {!j.overturned && <button onClick={() => act("overturn", null, String(j.id))} className="text-xs font-semibold text-accent">Bekor qilish</button>}
              </li>
            ))}
            {!ov?.jail?.length && <li className="text-muted">Bo‘sh.</li>}
          </ul>
          {muted.length > 0 && (
            <>
              <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-muted">Chati yopilganlar</p>
              <ul className="mt-1 space-y-1 text-sm">
                {muted.map((p) => (
                  <li key={p.student_id} className="flex items-center justify-between gap-2">
                    <span>🔇 {p.full_name}</span>
                    <button onClick={() => act("unmute", p.student_id)} className="text-xs font-semibold text-accent">Ochish</button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Section>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="Anti-cheat radari" right={<span className="text-xs text-muted">faqat belgi — avtomatik jazo yo‘q</span>}>
          <div className="space-y-3 text-sm">
            <div>
              <p className="font-semibold">📱 Bir qurilmada bir nechta akkaunt (14 kun)</p>
              {(radar?.shared_devices ?? []).length === 0 ? <p className="text-muted">Topilmadi.</p> : (radar.shared_devices as any[]).map((d, i) => <p key={i} className="text-muted">Qurilma {d.device}…: {(d.students ?? []).join(", ")}</p>)}
              <p className="mt-1 text-xs text-muted">Eslatma: aka-uka bitta telefondan o‘ynashi mumkin — avval suhbatlashing.</p>
            </div>
            <div>
              <p className="font-semibold">📈 Kunlik XP sakrashi (60+ o‘yindan)</p>
              {(radar?.xp_spikes ?? []).length === 0 ? <p className="text-muted">Topilmadi.</p> : (radar.xp_spikes as any[]).map((s) => (
                <div key={s.student_id} className="flex items-center justify-between gap-2">
                  <span className="text-muted">{s.name} ({s.class}): {s.xp} XP</span>
                  <button onClick={() => confirm(`${s.name}: haftalik XP nolga tushirilsinmi? (4-qonun)`) && act("reset_week_xp", s.student_id, "Radar: XP sakrashi")} className="text-xs font-semibold text-coral-500">4-qonun</button>
                </div>
              ))}
            </div>
            <div>
              <p className="font-semibold">🌙 Tungi o‘yin (22:00–06:00, 7 kun)</p>
              {(radar?.late_night ?? []).length === 0 ? <p className="text-muted">Yo‘q — yaxshi!</p> : (radar.late_night as any[]).map((s) => <p key={s.student_id} className="text-muted">{s.name} ({s.class}): {s.minutes} daq — ota-onasi bilan gaplashish mumkin</p>)}
            </div>
          </div>
        </Section>

        <Section title="Sinflar faolligi (7 kun)">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-muted">
                  <th className="py-1">Sinf</th><th>O‘yinchi</th><th>O‘yin vaqti</th><th>Haqiqiy vazifa</th><th>XP</th>
                </tr>
              </thead>
              <tbody>
                {matrix.map((m) => {
                  const ratio = m.minutes > 0 ? m.tasks / (m.minutes / 60) : m.tasks;
                  return (
                    <tr key={m.class_name} className="border-t border-line">
                      <td className="py-1.5 font-semibold">{m.class_name}</td>
                      <td>{m.players}</td>
                      <td>{Math.round(m.minutes / 60)} soat</td>
                      <td>{m.tasks} {m.minutes > 300 && ratio < 0.5 && <span className="text-xs text-coral-500" title="Ko‘p o‘yin, kam haqiqiy ish">⚠️</span>}</td>
                      <td>{m.xp}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-muted">⚠️ — o‘yin vaqti ko‘p, haqiqiy eko-vazifa kam: sinf rahbariga eslatish mumkin.</p>
        </Section>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="Global hodisalar">
          <div className="flex flex-wrap gap-2">
            <button onClick={() => act("event_rain")} className="btn btn-ghost">🌧 Yomg‘ir (hamma ekin sug‘oriladi)</button>
            <button onClick={() => act("event_festival")} className="btn btn-ghost">🎉 Eko-bayram</button>
            <button onClick={() => act("event_energy")} className="btn btn-ghost">⚡ +10 energiya sovg‘asi</button>
          </div>
          {isAdmin && (
            <label className="mt-4 flex items-center gap-2 text-sm">
              <input type="checkbox" checked={ov?.settings?.quiet_enabled ?? true} onChange={(e) => act(e.target.checked ? "quiet_on" : "quiet_off")} />
              Tungi rejim (22:00–06:00 dehqonchilik yopiq) — tavsiya etiladi
            </label>
          )}
        </Section>

        <Section title="Tizim holati">
          <ul className="space-y-1.5 text-sm">
            <li>Jonli aloqa (Realtime): {rt.s === "SUBSCRIBED" ? "🟢 ishlayapti" : rt.s ? `🟠 ${rt.s}` : "… tekshirilmoqda"}</li>
            <li>Server javobi: {latency == null ? "…" : `${latency} ms ${latency < 600 ? "🟢" : latency < 1500 ? "🟠" : "🔴"}`}</li>
            <li>Ma’lumot yangilanadi: har 15 soniyada</li>
            <li>
              Zaxira nusxa: Supabase o‘zi saqlaydi (tarifga bog‘liq). Holatini o‘zingiz tekshiring:{" "}
              <a href="https://supabase.com/dashboard/project/_/database/backups/scheduled" target="_blank" rel="noopener noreferrer" className="font-semibold text-accent underline">
                Supabase → Database → Backups
              </a>
            </li>
          </ul>
        </Section>
      </div>
    </div>
  );
}
