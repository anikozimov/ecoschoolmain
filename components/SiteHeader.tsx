"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSession } from "@/lib/session";
import { Avatar } from "./Avatar";
import { Logo } from "./brand";
import EffectsToggle from "./EffectsToggle";
import NotificationBell from "./NotificationBell";

export default function SiteHeader() {
  const { user, profile, loading } = useSession();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`sticky top-0 z-50 transition-all duration-300 ${
        scrolled ? "border-b border-line/80 bg-cream/85 backdrop-blur-xl" : "bg-transparent"
      }`}
    >
      <div className="container-page flex h-[72px] items-center justify-between gap-4">
        <Link href="/" aria-label="ECO SCHOOL bosh sahifa">
          <Logo />
        </Link>

        <div className="flex items-center gap-2">
          {/* Telefonda bu tugma "Ko‘proq" menyusida bor — sarlavha siqilib qolmasin */}
          <span className="hidden sm:contents"><EffectsToggle /></span>
          {!loading && user && <NotificationBell />}
          {loading ? (
            <span className="h-10 w-24 animate-pulse rounded-full bg-line/70" />
          ) : user ? (
            <Link
              href="/profile"
              className="flex items-center gap-2 rounded-full border border-line bg-surface py-1 pl-1 pr-3 text-sm font-bold transition hover:border-forest-500/40"
            >
              <Avatar name={profile?.full_name} url={profile?.avatar_url} className="h-8 w-8 text-xs" />
              <span className="whitespace-nowrap">{profile?.points ?? 0}<span className="hidden min-[400px]:inline"> ball</span></span>
            </Link>
          ) : (
            <Link href="/login" className="btn btn-primary btn-sm">
              Kirish
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
