"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { TELEGRAM_BOT, downloadJson, isMissingFn, rpcMessage } from "@/lib/platform";
import { usePwaInstall } from "@/components/PwaRegister";
import { ConfirmDialog, Modal } from "@/components/ui";

type Privacy = { privacy_accepted_at: string | null; parent_ack: boolean; parent_confirmed_at: string | null; has_parent_link: boolean };

/** Profil: Telegram, ota-ona havolasi, maxfiylik va ilovani o'rnatish */
export function PlatformPanel() {
  const { user, isTeacher, isStaff } = useSession();
  const [supabase] = useState(() => createClient());
  const [ready, setReady] = useState<boolean | null>(null);
  const [tg, setTg] = useState<{ self_linked: boolean; parents: number } | null>(null);
  const [privacy, setPrivacy] = useState<Privacy | null>(null);
  const [parentUrl, setParentUrl] = useState("");
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteNote, setDeleteNote] = useState("");
  const [revokeOpen, setRevokeOpen] = useState(false);
  const pwa = usePwaInstall();

  const load = useCallback(async () => {
    const [p, t] = await Promise.all([supabase.rpc("my_privacy"), supabase.rpc("tg_status")]);
    if (isMissingFn(p.error)) {
      setReady(false);
      return;
    }
    setReady(true);
    const row = Array.isArray(p.data) ? p.data[0] : p.data;
    setPrivacy((row as Privacy) ?? null);
    const tr = Array.isArray(t.data) ? t.data[0] : t.data;
    if (tr) setTg({ self_linked: !!tr.self_linked, parents: Number(tr.parents) || 0 });
  }, [supabase]);

  useEffect(() => {
    if (user) load();
  }, [user, load]);

  const flash = (text: string, error = false) => {
    setMsg({ text, error });
    window.setTimeout(() => setMsg(null), 6000);
  };

  const connectTelegram = async (kind: "self" | "parent") => {
    setBusy("tg-" + kind);
    // Oynani oldindan ochamiz (aks holda telefon brauzeri "popup"ni bloklaydi)
    const win = window.open("about:blank", "_blank");
    const { data, error } = await supabase.rpc("tg_new_code", { p_kind: kind });
    setBusy("");
    if (error || !data) {
      win?.close();
      flash(rpcMessage(error, "Havola yaratib bo‘lmadi."), true);
      return;
    }
    const url = `https://t.me/${TELEGRAM_BOT}?start=${encodeURIComponent(String(data))}`;
    if (kind === "parent") {
      win?.close();
      setParentUrl(url);
      return;
    }
    if (win) win.location.href = url;
    else window.location.href = url;
    flash("Telegram’da “Start” tugmasini bosing — so‘ng shu sahifaga qayting.");
    window.setTimeout(load, 8000);
  };

  const unlink = async (kind: "self" | "parent") => {
    await supabase.rpc("tg_unlink", { p_kind: kind });
    flash("Telegram uzildi.");
    load();
  };

  const makeParentLink = async () => {
    setBusy("parent");
    const { data, error } = await supabase.rpc("parent_link_token");
    setBusy("");
    if (error || !data) {
      flash(rpcMessage(error, "Havola yaratib bo‘lmadi."), true);
      return;
    }
    const base = window.location.origin + (process.env.NEXT_PUBLIC_DEMO === "1" ? window.location.pathname + "#" : "");
    setParentUrl(`${base}/parent?t=${data}`);
    load();
  };

  const revokeParent = async () => {
    await supabase.rpc("parent_link_revoke");
    setParentUrl("");
    setRevokeOpen(false);
    flash("Ota-ona havolasi bekor qilindi. Eski havola endi ochilmaydi.");
    load();
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      flash("Nusxa olindi ✓");
    } catch {
      flash("Nusxa olib bo‘lmadi — havolani qo‘lda belgilang.", true);
    }
  };

  const share = async (url: string) => {
    const text = "Farzandingizning ECO SCHOOL’dagi haftalik eko-faolligi:";
    if (navigator.share) {
      await navigator.share({ title: "ECO SCHOOL", text, url }).catch(() => undefined);
    } else copy(url);
  };

  const exportData = async () => {
    setBusy("export");
    const { data, error } = await supabase.rpc("my_data_export");
    setBusy("");
    if (error || !data) {
      flash(rpcMessage(error, "Yuklab bo‘lmadi."), true);
      return;
    }
    downloadJson(`ecoschool-malumotlarim-${new Date().toISOString().slice(0, 10)}.json`, data);
  };

  const requestDelete = async () => {
    setBusy("delete");
    const { error } = await supabase.rpc("request_data_change", { p_kind: "delete", p_note: deleteNote });
    setBusy("");
    setDeleteOpen(false);
    if (error) flash(rpcMessage(error, "So‘rov yuborilmadi."), true);
    else flash("So‘rovingiz yuborildi. Bosh admin ko‘rib chiqadi va hisobingizni o‘chiradi.");
  };

  if (!user || ready === null) return null;

  const isStudent = !isTeacher && !isStaff;

  return (
    <section className="card p-6 sm:p-7">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-2xl font-semibold">Sozlamalar va xavfsizlik</h2>
        <Link href="/privacy" className="text-sm font-bold text-accent underline">Maxfiylik siyosati</Link>
      </div>
      {msg && (
        <p role="status" className={`mt-4 rounded-2xl px-4 py-3 text-sm font-bold ${msg.error ? "bg-coral-100 text-coral-500" : "bg-leaf-100 text-accent"}`}>
          {msg.text}
        </p>
      )}
      {ready === false ? (
        <p className="mt-4 rounded-2xl bg-sand-100 p-4 text-sm">Bu bo‘lim tez orada ishga tushadi (administrator yangi bazani yangilashi kerak).</p>
      ) : (
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {/* Telegram */}
          <div className="rounded-2xl bg-cream p-4 ring-1 ring-line">
            <p className="font-extrabold">✈️ Telegram bildirishnomalari</p>
            <p className="mt-1 text-xs leading-5 text-muted">Challenge tasdiqlansa, mukofot berilsa yoki yangi tadbir bo‘lsa — Telegram’ga xabar keladi (22:00–07:00 da yuborilmaydi).</p>
            {!TELEGRAM_BOT ? (
              <p className="mt-3 text-xs font-bold text-muted">Hozircha faqat saytdagi 🔔 orqali. Telegram bot tez orada ulanadi.</p>
            ) : tg?.self_linked ? (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="chip bg-leaf-100 text-accent">✓ Ulangan</span>
                <button onClick={() => unlink("self")} className="text-xs font-bold text-coral-500 underline">Uzish</button>
              </div>
            ) : (
              <button onClick={() => connectTelegram("self")} disabled={busy === "tg-self"} className="btn btn-primary btn-sm mt-3">
                {busy === "tg-self" ? "…" : "Telegram’ni ulash"}
              </button>
            )}
          </div>

          {/* Ota-ona */}
          {isStudent && (
            <div className="rounded-2xl bg-cream p-4 ring-1 ring-line">
              <p className="font-extrabold">👨‍👩‍👧 Ota-ona uchun</p>
              <p className="mt-1 text-xs leading-5 text-muted">
                Ota-onangiz haftalik hisobotingizni (XP, darslar, o‘yinda o‘tkazilgan vaqt) ko‘radi va roziligini tasdiqlaydi.
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-bold">
                {privacy?.parent_confirmed_at ? (
                  <span className="chip bg-leaf-100 text-accent">✓ Ota-ona tasdiqlagan</span>
                ) : (
                  <span className="chip bg-sand-100 text-sand-400">Ota-ona hali tasdiqlamagan</span>
                )}
                {!!tg?.parents && <span className="chip bg-sky-100 text-sky-500">✈️ Telegram: {tg.parents}</span>}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={makeParentLink} disabled={busy === "parent"} className="btn btn-primary btn-sm">
                  {privacy?.has_parent_link ? "Yangi havola olish" : "Havola yaratish"}
                </button>
                {TELEGRAM_BOT && (
                  <button onClick={() => connectTelegram("parent")} disabled={busy === "tg-parent"} className="btn btn-ghost btn-sm">
                    Ota-ona Telegram’i
                  </button>
                )}
                {(privacy?.has_parent_link || !!tg?.parents) && (
                  <button onClick={() => setRevokeOpen(true)} className="text-xs font-bold text-coral-500 underline">Bekor qilish</button>
                )}
              </div>
            </div>
          )}

          {/* Ilova */}
          <div className="rounded-2xl bg-cream p-4 ring-1 ring-line">
            <p className="font-extrabold">📲 Telefonga o‘rnatish</p>
            {pwa.installed ? (
              <p className="mt-1 text-xs leading-5 text-muted">✓ ECO SCHOOL ilova sifatida ochilgan.</p>
            ) : pwa.canInstall ? (
              <>
                <p className="mt-1 text-xs leading-5 text-muted">Ekraningizda belgi paydo bo‘ladi, sayt ilova kabi tez ochiladi.</p>
                <button onClick={() => pwa.install()} className="btn btn-primary btn-sm mt-3">Ilovani o‘rnatish</button>
              </>
            ) : pwa.ios ? (
              <p className="mt-1 text-xs leading-5 text-muted">Safari’da pastdagi <b>“Ulashish” ⬆️</b> → <b>“Bosh ekranga qo‘shish”</b> ni bosing.</p>
            ) : (
              <p className="mt-1 text-xs leading-5 text-muted">Chrome menyusi (⋮) → <b>“Ilovani o‘rnatish”</b> yoki <b>“Bosh ekranga qo‘shish”</b>.</p>
            )}
          </div>

          {/* Maxfiylik */}
          <div className="rounded-2xl bg-cream p-4 ring-1 ring-line">
            <p className="font-extrabold">🔒 Ma’lumotlarim</p>
            <p className="mt-1 text-xs leading-5 text-muted">
              {privacy?.privacy_accepted_at ? `Rozilik berilgan: ${new Date(privacy.privacy_accepted_at).toLocaleDateString("uz-UZ")}` : "Rozilik hali berilmagan"}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button onClick={exportData} disabled={busy === "export"} className="btn btn-ghost btn-sm">
                {busy === "export" ? "…" : "⬇️ Yuklab olish (JSON)"}
              </button>
              <button onClick={() => setDeleteOpen(true)} className="btn btn-sm bg-coral-100 text-coral-500 hover:bg-coral-100/70">
                Hisobni o‘chirishni so‘rash
              </button>
            </div>
          </div>
        </div>
      )}

      <Modal open={!!parentUrl} onClose={() => setParentUrl("")} title="Ota-ona uchun havola">
        <p className="text-sm leading-6 text-muted">
          {parentUrl.includes("t.me/")
            ? "Bu havolani ota-onangizga yuboring. Ular Telegram’da “Start”ni bossa, har yakshanba hisobot oladi. Havola 15 daqiqa amal qiladi."
            : "Bu havolani faqat ota-onangizga yuboring — u orqali haftalik hisobotingiz kirishsiz ko‘rinadi. Yangi havola olsangiz, eskisi ishlamay qoladi."}
        </p>
        <div className="mt-4 break-all rounded-2xl bg-cream p-3 font-mono text-xs ring-1 ring-line">{parentUrl}</div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button onClick={() => copy(parentUrl)} className="btn btn-primary btn-sm">📋 Nusxa olish</button>
          <button onClick={() => share(parentUrl)} className="btn btn-ghost btn-sm">↗️ Ulashish</button>
        </div>
      </Modal>

      <Modal open={deleteOpen} onClose={() => setDeleteOpen(false)} title="Hisobni o‘chirish so‘rovi">
        <p className="text-sm leading-6 text-muted">
          Bosh admin so‘rovingizni ko‘rib chiqadi. O‘chirilgach barcha ballaringiz, ishlaringiz, o‘yin ma’lumotlaringiz va xabarlaringiz butunlay o‘chadi — qaytarib bo‘lmaydi.
        </p>
        <label className="mt-4 block text-sm font-bold" htmlFor="del-note">Sabab (ixtiyoriy)</label>
        <textarea id="del-note" value={deleteNote} onChange={(e) => setDeleteNote(e.target.value.slice(0, 500))} rows={3} className="input mt-2" />
        <div className="mt-4 flex gap-2">
          <button onClick={requestDelete} disabled={busy === "delete"} className="btn btn-sm bg-coral-500 text-white">So‘rov yuborish</button>
          <button onClick={() => setDeleteOpen(false)} className="btn btn-ghost btn-sm">Bekor</button>
        </div>
      </Modal>

      <ConfirmDialog
        open={revokeOpen}
        onCancel={() => setRevokeOpen(false)}
        onConfirm={revokeParent}
        tone="danger"
        title="Ota-ona havolasini bekor qilasizmi?"
        text="Eski havola ochilmaydi va ota-onangizning Telegram’i uziladi. Keyin yangisini yaratishingiz mumkin."
        confirmLabel="Ha, bekor qilish"
      />
    </section>
  );
}
