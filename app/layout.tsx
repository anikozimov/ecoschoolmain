import type { Metadata, Viewport } from "next";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/onest";
import "./globals.css";
import { SessionProvider } from "@/lib/session";
import Ambient from "@/components/Ambient";
import DemoRoot from "@/components/demo/DemoRoot";
import SetupNotice from "@/components/SetupNotice";
import { PERF_SCRIPT } from "@/lib/perf";
import ErrorReporter from "@/components/ErrorReporter";
import PwaRegister from "@/components/PwaRegister";

const DEMO = process.env.NEXT_PUBLIC_DEMO === "1";
// Kalitlar yo'q bo'lsa sayt qulamasdan, sozlash yo'riqnomasini ko'rsatadi
const CONFIGURED = DEMO || Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);

export const metadata: Metadata = {
  title: {
    default: "ECO SCHOOL — Kichik harakatlar, katta o‘zgarishlar",
    template: "%s · ECO SCHOOL",
  },
  description:
    "ECO SCHOOL — maktab o‘quvchilari uchun ekologik platforma: challenge'lar, recycling, tadqiqotlar, reyting va eko-taqvim.",
  icons: {
    icon: [{ url: "/eco-logo.svg", type: "image/svg+xml" }, { url: "/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: "/eco-logo-apple.png",
  },
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "ECO SCHOOL", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#060f14",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="uz" className="h-full antialiased" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        {/* Qurilma kuchini birinchi chizishdan oldin aniqlash (telefon og'ir rejimda ochilmasin) */}
        <script dangerouslySetInnerHTML={{ __html: PERF_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">
        <Ambient />
        {CONFIGURED && <ErrorReporter />}
        <PwaRegister />
        {CONFIGURED ? <SessionProvider>{DEMO ? <DemoRoot /> : children}</SessionProvider> : <SetupNotice />}
      </body>
    </html>
  );
}
