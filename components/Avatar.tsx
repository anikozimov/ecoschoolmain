/* eslint-disable @next/next/no-img-element */
import { initials } from "@/lib/session";

/** Profil rasmi yoki ism bosh harflari */
export function Avatar({ name, url, className = "h-8 w-8 text-xs" }: { name?: string | null; url?: string | null; className?: string }) {
  // https — Supabase Storage; blob — faqat demo rejimida (shu brauzerdagi fayl)
  const safe = url && /^(https:\/\/|blob:)/.test(url) ? url : null;
  if (safe) {
    return <img src={safe} alt={name ? `${name} rasmi` : ""} className={`shrink-0 rounded-full object-cover ${className}`} loading="lazy" referrerPolicy="no-referrer" />;
  }
  return <span className={`grid shrink-0 place-items-center rounded-full bg-leaf-300 font-black text-forest-950 ${className}`}>{initials(name)}</span>;
}
