"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase";
import { formatNumber } from "@/lib/session";
import { queryParam, rpcMessage } from "@/lib/platform";
import { Alert, Skeleton } from "@/components/ui";

type Report = {
  name: string; class_name: string | null; school: string | null; points: number; week_xp: number; challenges: number;
  recycling_kg: number; lessons: number; volunteer_hours: number; game_minutes: number; late_minutes: number;
  days: { day: string; minutes: number }[]; parent_confirmed: boolean;
};

const WEEK = ["Ya", "Du", "Se", "Cho", "Pa", "Ju", "Sha"];

/** Ota-ona sahifasi: kirishsiz, farzand bergan maxfiy havola orqali */
export default function ParentPage() {
  const [supabase] = useState(() => createClient());
  const [token, setToken] = useState<string | null>(null);
  const [report, setReport] = useState<Report | null | undefined>(undefined);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [now, setNow] = useState(0);

  useEffect(() => {
    const loadReport = () => {
      const t = queryParam("t");
      setNow(Date.now());
      setToken(t);
      setError("");
      if (!t || !/^[0-9a-f]{32}$/.test(t)) {
        setReport(null);
        return;
      }
      setReport(undefined);
      supabase.rpc("parent_report", { p_token: t }).then(({ data, error: err }: { data: unknown; error: { message?: string; code?: string } | null }) => {
        if (err) setError(rpcMessage(err, "Hisobotni yuklab bo‘lmadi."));
        setReport((data as Report) ?? null);
      });
    };
    loadReport();
    // Demo rejimda havola #/parent?t=… ko'rinishida — o'zgarsa qayta yuklaymiz
    window.addEventListener("hashchange", loadReport);
    return () => window.removeEventListener("hashchange", loadReport);
  }, [supabase]);

  const confirm = async () => {
    if (!token) return;
    setConfirming(true);
    const { data } = await supabase.rpc("parent_confirm", { p_token: token });
    setConfirming(false);
    if (data) setReport((r) => (r ? { ...r, parent_confirmed: true } : r));
  };

  // So'nggi 7 kun (bugun ham) bo'yicha o'yin daqiqalari
  const days = (() => {
    const out: { label: string; minutes: number }[] = [];
    const map = new Map((report?.days ?? []).map((d) => [String(d.day).slice(0, 10), Number(d.minutes)]));
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now + 5 * 3600_000 - i * 86400_000); // Toshkent kuni
      const key = d.toISOString().slice(0, 10);
      out.push({ label: WEEK[d.getUTCDay()], minutes: map.get(key) ?? 0 });
    }
    return out;
  })();
  const maxMin = Math.max(60, ...days.map((d) => d.minutes));

  return (
    <div className="container-page max-w-3xl pb-24 pt-8">
      <div className="text-center">
        <p className="eyebrow justify-center"><span className="h-px w-6 bg-forest-500" />Ota-onalar uchun</p>
        <h1 className="mt-3 text-3xl font-semibold sm:text-4xl">Haftalik eko-hisobot</h1>
      </div>

      {report === undefined ? (
        <div className="mt-8 space-y-4">
          <Skeleton className="h-32" />
          <Skeleton className="h-56" />
        </div>
      ) : !report ? (
        <div className="card mt-8 p-8 text-center">
          <p className="text-5xl">🔗</p>
          <h2 className="mt-3 text-xl font-semibold">Havola noto‘g‘ri yoki eskirgan</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-muted">
            {error || "Farzandingizdan yangi havola so‘rang: u saytda Profil → “Ota-ona uchun” bo‘limidan yaratadi."}
          </p>
        </div>
      ) : (
        <>
          <section className="card mt-8 p-6 sm:p-8">
            <p className="text-sm font-bold text-muted">
              {report.school ?? "ECO SCHOOL"}{report.class_name ? ` · ${report.class_name}-sinf` : ""}
            </p>
            <h2 className="mt-1 text-3xl font-semibold">{report.name || "Farzandingiz"} 🌱</h2>
            <p className="mt-2 text-sm text-muted">So‘nggi 7 kun natijalari</p>
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {[
                { icon: "⭐", label: "Shu hafta XP", value: `+${formatNumber(report.week_xp)}` },
                { icon: "🏅", label: "Jami XP", value: formatNumber(report.points) },
                { icon: "🎯", label: "Challenge", value: report.challenges },
                { icon: "📖", label: "Eko-darslar", value: report.lessons },
                { icon: "♻️", label: "Recycling", value: `${formatNumber(report.recycling_kg, 1)} kg` },
                { icon: "🤝", label: "Volontyorlik", value: `${formatNumber(report.volunteer_hours, 1)} soat` },
              ].map((c) => (
                <div key={c.label} className="rounded-2xl bg-cream p-4 ring-1 ring-line">
                  <p className="text-xl">{c.icon}</p>
                  <p className="mt-1 text-xs font-bold text-muted">{c.label}</p>
                  <p className="font-display text-2xl font-semibold text-accent">{c.value}</p>
                </div>
              ))}
            </div>
            {report.week_xp === 0 && (
              <p className="mt-4 rounded-2xl bg-sand-100 p-3 text-sm">💡 Bu hafta faollik bo‘lmadi. Birga bitta 3 daqiqalik eko-darsni o‘qib ko‘ring — farzandingiz XP oladi!</p>
            )}
          </section>

          <section className="card mt-6 p-6 sm:p-8">
            <h3 className="text-xl font-semibold">🎮 O‘yinda o‘tkazilgan vaqt</h3>
            <p className="mt-1 text-sm text-muted">
              Jami: <b>{Math.floor(report.game_minutes / 60)} soat {report.game_minutes % 60} daqiqa</b>
              {report.late_minutes > 0 && <> · shundan <b className="text-coral-500">{report.late_minutes} daqiqa kechki</b> (22:00 dan keyin)</>}
            </p>
            <div className="mt-6 flex h-40 items-end gap-2" role="img" aria-label="Kunlik o‘yin vaqti">
              {days.map((d, i) => (
                <div key={i} className="flex flex-1 flex-col items-center gap-1.5">
                  <span className="text-[10px] font-bold text-muted">{d.minutes ? `${d.minutes}d` : ""}</span>
                  <div className="w-full rounded-t-lg bg-gradient-to-t from-forest-500 to-leaf-400" style={{ height: `${Math.max(3, (d.minutes / maxMin) * 110)}px`, opacity: d.minutes ? 1 : 0.25 }} />
                  <span className="text-[11px] font-bold text-muted">{d.label}</span>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs leading-5 text-muted">
              O‘yin 22:00–06:00 oralig‘ida mukofot bermaydi va kuniga cheklangan — bolalar haddan ziyod o‘ynamasligi uchun.
            </p>
          </section>

          <section className="card mt-6 p-6 sm:p-8">
            <h3 className="text-xl font-semibold">✅ Ota-ona roziligi</h3>
            {report.parent_confirmed ? (
              <p className="mt-2 text-sm font-bold text-accent">Rahmat! Siz farzandingizning ECO SCHOOL’dan foydalanishiga rozilik bergansiz.</p>
            ) : (
              <>
                <p className="mt-2 text-sm leading-6 text-muted">
                  ECO SCHOOL farzandingizning ismi, sinfi, ballari va saytdagi faolligini faqat maktab ekologik dasturi uchun saqlaydi.
                  Ma’lumotlar sotilmaydi va reklamaga berilmaydi. <Link href="/privacy" className="font-bold text-accent underline">Batafsil</Link>
                </p>
                <button onClick={confirm} disabled={confirming} className="btn btn-primary mt-4">
                  {confirming ? "…" : "Roziman — tasdiqlayman"}
                </button>
              </>
            )}
          </section>
          {error && <div className="mt-4"><Alert tone="error">{error}</Alert></div>}
          <p className="mt-6 text-center text-xs text-muted">Bu havolani boshqalarga bermang. Farzandingiz uni istalgan vaqtda bekor qila oladi.</p>
        </>
      )}
    </div>
  );
}
