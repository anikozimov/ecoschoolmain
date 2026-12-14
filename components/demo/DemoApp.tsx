"use client";

/**
 * DEMO REJIM uchun bitta sahifali ilova: claude.ai havolasida sahifalar
 * `#/yo'l` orqali almashadi. Haqiqiy saytda ishlatilmaydi.
 */
import { useEffect, useState } from "react";
import type { ComponentType } from "react";
import { hashPath, navigate } from "@/lib/nav";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import BottomDock from "@/components/BottomDock";
import TimoBuddy from "@/components/timo/TimoBuddy";
import TimoPage from "@/app/(site)/timo/page";
import { ScrollProgress } from "@/components/effects";
import AdminShell from "@/components/admin/AdminShell";

import Home from "@/app/(site)/page";
import Challenges from "@/app/(site)/challenges/page";
import Recycling from "@/app/(site)/recycling/page";
import Research from "@/app/(site)/research/page";
import Leaderboard from "@/app/(site)/leaderboard/page";
import ClassLeaderboard from "@/app/(site)/class-leaderboard/page";
import Impact from "@/app/(site)/impact/page";
import Calendar from "@/app/(site)/calendar/page";
import Mentors from "@/app/(site)/mentors/page";
import Profile from "@/app/(site)/profile/page";
import Shop from "@/app/(site)/shop/page";
import League from "@/app/(site)/league/page";
import GreenFlag from "@/app/(site)/green-flag/page";
import Certificate from "@/app/(site)/certificate/page";
import Game from "@/app/(site)/game/page";
import Volunteer from "@/app/(site)/volunteer/page";
import Lessons from "@/app/(site)/lessons/page";
import Teacher from "@/app/(site)/teacher/page";
import Parent from "@/app/(site)/parent/page";
import Privacy from "@/app/(site)/privacy/page";
import SchoolLeague from "@/app/(site)/school-league/page";
import AdminLessons from "@/app/admin/lessons/page";
import AdminBroadcast from "@/app/admin/broadcast/page";
import AdminPrivacy from "@/app/admin/privacy/page";
import AdminErrors from "@/app/admin/errors/page";
import ConsentGate from "@/components/ConsentGate";
import Login from "@/app/login/page";
import AdminHome from "@/app/admin/page";
import AdminChallenges from "@/app/admin/challenges/page";
import AdminRecycling from "@/app/admin/recycling/page";
import AdminResearch from "@/app/admin/research/page";
import AdminEvents from "@/app/admin/events/page";
import AdminMentors from "@/app/admin/mentors/page";
import AdminChallengeList from "@/app/admin/challenge-list/page";
import AdminStudents from "@/app/admin/students/page";
import AdminContent from "@/app/admin/content/page";
import AdminAudit from "@/app/admin/audit/page";
import AdminGameMonitor from "@/app/admin/game-monitor/page";
import AdminSchools from "@/app/admin/schools/page";
import AdminShop from "@/app/admin/shop/page";
import AdminBatches from "@/app/admin/batches/page";
import AdminGreenFlag from "@/app/admin/greenflag/page";
import AdminReport from "@/app/admin/report/page";
import AdminVolunteers from "@/app/admin/volunteers/page";

const SITE: Record<string, ComponentType> = {
  "/": Home,
  "/challenges": Challenges,
  "/recycling": Recycling,
  "/research": Research,
  "/leaderboard": Leaderboard,
  "/class-leaderboard": ClassLeaderboard,
  "/impact": Impact,
  "/calendar": Calendar,
  "/mentors": Mentors,
  "/profile": Profile,
  "/shop": Shop,
  "/league": League,
  "/green-flag": GreenFlag,
  "/certificate": Certificate,
  "/timo": TimoPage,
  "/game": Game,
  "/volunteer": Volunteer,
  "/lessons": Lessons,
  "/teacher": Teacher,
  "/parent": Parent,
  "/privacy": Privacy,
  "/school-league": SchoolLeague,
};
const ADMIN: Record<string, ComponentType> = {
  "/admin": AdminHome,
  "/admin/challenges": AdminChallenges,
  "/admin/recycling": AdminRecycling,
  "/recycling-admin": AdminRecycling,
  "/admin/research": AdminResearch,
  "/admin/events": AdminEvents,
  "/admin/mentors": AdminMentors,
  "/admin/challenge-list": AdminChallengeList,
  "/admin/students": AdminStudents,
  "/admin/content": AdminContent,
  "/admin/audit": AdminAudit,
  "/admin/game-monitor": AdminGameMonitor,
  "/admin/schools": AdminSchools,
  "/admin/shop": AdminShop,
  "/admin/batches": AdminBatches,
  "/admin/greenflag": AdminGreenFlag,
  "/admin/report": AdminReport,
  "/admin/volunteers": AdminVolunteers,
  "/admin/lessons": AdminLessons,
  "/admin/broadcast": AdminBroadcast,
  "/admin/privacy": AdminPrivacy,
  "/admin/errors": AdminErrors,
};

export default function DemoApp() {
  const [path, setPath] = useState<string | null>(null);

  useEffect(() => {
    const update = () => setPath(hashPath().replace(/\/+$/, "") || "/");
    update();
    window.addEventListener("hashchange", update);

    // Ichki havolalarni (/challenges) hash navigatsiyaga aylantiramiz
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      const href = a?.getAttribute("href");
      if (!a || !href || a.target === "_blank" || !href.startsWith("/")) return;
      e.preventDefault();
      e.stopPropagation();
      navigate(href);
    };
    window.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("hashchange", update);
      window.removeEventListener("click", onClick, true);
    };
  }, []);

  if (path === null) return <div className="min-h-screen" />;

  if (path === "/login") return <Login key={path} />;

  const AdminPage = ADMIN[path];
  if (AdminPage) {
    return (
      <AdminShell>
        <div className="page-enter" key={path}>
          <AdminPage />
        </div>
      </AdminShell>
    );
  }

  const Page = SITE[path] ?? Home;
  return (
    <>
      <ScrollProgress />
      <SiteHeader />
      <main className="flex-1">
        <div className="page-enter" key={path}>
          <Page />
        </div>
      </main>
      <SiteFooter />
      <BottomDock />
      <TimoBuddy />
      <ConsentGate />
    </>
  );
}
