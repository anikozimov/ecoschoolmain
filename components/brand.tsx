import { Emblem } from "./Emblem";

export const NAV = [
  { href: "/challenges", label: "Challenge'lar", icon: "🎯" },
  { href: "/game", label: "Timo · Pixel Olami", icon: "🐢" },
  { href: "/lessons", label: "Eko-darslar", icon: "📖" },
  { href: "/recycling", label: "Recycling", icon: "♻️" },
  { href: "/research", label: "Tadqiqotlar", icon: "📚" },
  { href: "/leaderboard", label: "Reyting", icon: "🏆" },
  { href: "/shop", label: "EcoShop", icon: "🛍️" },
  { href: "/impact", label: "Natijalar", icon: "🌍" },
];

/** Asosiy menyudan chiqarilgan, lekin "Ko'proq" va pastki qismda turadigan bo'limlar */
export const NAV_EXTRA = [
  { href: "/calendar", label: "Taqvim", icon: "📅" },
  { href: "/mentors", label: "Mentorlar", icon: "🎓" },
];

export const TELEGRAM_URL = "https://t.me/ecofutureandijan";

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <span className="group/logo flex items-center gap-2.5">
      <Emblem variant="mini" className="h-11 w-11 shrink-0 drop-shadow-[0_6px_14px_rgb(31_95_62/0.55)] transition-transform duration-500 group-hover/logo:rotate-[-8deg] group-hover/logo:scale-105" />
      <span className="leading-none">
        <span className={`block whitespace-nowrap font-display text-lg font-bold tracking-tight ${light ? "text-white" : "text-accent"}`}>
          ECO SCHOOL
        </span>
        <span className={`mt-1 hidden whitespace-nowrap text-[9px] font-extrabold tracking-[0.22em] min-[400px]:block ${light ? "text-leaf-300" : "text-accent"}`}>
          MEASURE · ACT · IMPROVE
        </span>
      </span>
    </span>
  );
}

