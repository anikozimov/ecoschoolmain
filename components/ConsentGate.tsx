"use client";

import Link from "next/link";
import { useState } from "react";
import { createClient } from "@/lib/supabase";
import { useAppPathname } from "@/lib/nav";
import { useSession } from "@/lib/session";
import { rpcMessage } from "@/lib/platform";
import Portal from "./Portal";

/**
 * Maxfiylik roziligi: kirgan foydalanuvchi siyosatga rozilik bermaguncha saytdan foydalana olmaydi.
 * (Ustun hali bazada bo'lmasa — privacy_accepted_at === undefined — hech narsa ko'rsatilmaydi.)
 */
export default function ConsentGate() {
  const { user, profile, refresh } = useSession();
  const pathname = useAppPathname();
  const [supabase] = useState(() => createClient());
  const [agree, setAgree] = useState(false);
  const [parent, setParent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!user || !profile || profile.privacy_accepted_at !== null) return null;
  if (pathname.startsWith("/privacy") || pathname.startsWith("/parent")) return null;

  const isStudent = !profile.role || ["student", "volunteer"].includes(profile.role);
  const ok = agree && (!isStudent || parent);

  const accept = async () => {
    if (!ok) return;
    setBusy(true);
    setError("");
    const { error: err } = await supabase.rpc("accept_privacy", { p_parent: parent });
    if (err) {
      setError(rpcMessage(err, "Saqlab bo‘lmadi. Qayta urinib ko‘ring."));
      setBusy(false);
      return;
    }
    await refresh();
    setBusy(false);
  };

  return (
    <Portal>
      <div className="fixed inset-0 z-[90] grid place-items-center overflow-y-auto bg-[#0c1f1b]/60 p-4 backdrop-blur-sm">
        <div role="dialog" aria-modal="true" aria-labelledby="consent-title" className="card w-full max-w-lg p-6 animate-rise sm:p-8">
          <p className="text-4xl">🔒</p>
          <h2 id="consent-title" className="mt-3 text-2xl font-semibold">Ma’lumotlaringiz xavfsiz</h2>
          <p className="mt-2 text-sm leading-6 text-muted">
            ECO SCHOOL ismingiz, sinfingiz, ballaringiz va sayt/o‘yindagi faolligingizni saqlaydi — faqat maktab ekologik
            dasturi uchun. Ma’lumotlar sotilmaydi va reklamaga berilmaydi. Istalgan vaqtda ularni yuklab olishingiz yoki
            o‘chirishni so‘rashingiz mumkin.
          </p>
          <Link href="/privacy" className="mt-2 inline-block text-sm font-bold text-accent underline" target="_blank">
            To‘liq maxfiylik siyosatini o‘qish →
          </Link>

          <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-2xl bg-cream p-3.5 ring-1 ring-line">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 h-5 w-5 accent-[#1f7a45]" />
            <span className="text-sm leading-6">Maxfiylik siyosatini o‘qidim va roziman.</span>
          </label>
          {isStudent && (
            <label className="mt-2.5 flex cursor-pointer items-start gap-3 rounded-2xl bg-cream p-3.5 ring-1 ring-line">
              <input type="checkbox" checked={parent} onChange={(e) => setParent(e.target.checked)} className="mt-1 h-5 w-5 accent-[#1f7a45]" />
              <span className="text-sm leading-6">
                Ota-onam (yoki vasiyim) bu saytdan foydalanishimni biladi va rozi. <span className="text-muted">Profilda ularga maxsus havola yuborib, roziligini tasdiqlatishingiz mumkin.</span>
              </span>
            </label>
          )}
          {error && <p className="mt-3 text-sm font-bold text-coral-500">{error}</p>}
          <button onClick={accept} disabled={!ok || busy} className="btn btn-primary mt-5 w-full disabled:opacity-50">
            {busy ? "Saqlanmoqda…" : "Davom etish"}
          </button>
        </div>
      </div>
    </Portal>
  );
}
