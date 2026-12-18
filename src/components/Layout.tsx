import { Suspense, type ReactNode } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import MobileContactBar from "@/components/MobileContactBar";
import CookieConsent from "@/components/CookieConsent";
import BlackMonthBanner from "@/components/BlackMonthBanner";
import { useBlackMonthActive } from "@/lib/blackmonth";

/* Navbar, Footer und feste Leiste je in eigener Suspense-Grenze. Weicht ihr Stand vom vorgerenderten HTML ab (HTML von einem Build vor
   dem Ende eines Angebots, src/lib/campaigns.ts, etwa "Black Week" statt "Probetraining buchen"), rendert React nur sie neu. Ohne eigene
   Grenze verwirft React beim Hydrieren die ganze Seite und zeigt bis zum Laden des Seiten-Chunks den leeren Fallback aus src/App.tsx.
   Keiner der drei lädt etwas nach, der Fallback null erscheint also nie. */
const Own = ({ children }: { children: ReactNode }) => <Suspense fallback={null}>{children}</Suspense>;

/* Wie in manus-src/client/src/App.tsx: auf /start39 ohne Navbar, Footer und Mobile-Leiste. Ebenso GYM 29 (/gym29 und /gym29/danke, Auftrag vom
   15.12.2026, B-D5): ohne Menü, WhatsApp-Knopf und Mobile-Leiste, der Cookie-Banner bleibt. Beide Seiten haben einen eigenen Fuß mit den
   Rechtstexten und den Cookie-Einstellungen (src/components/Gym29Footer.tsx).
   Black-Month-Banner auf allen Seiten mit Navbar (bis 30.11.2026); er sitzt unter der festen Navbar und ersetzt so lange das pt-20 der Seite. */
export default function Layout() {
  const pathname = useLocation().pathname.replace(/\/+$/, "") || "/";
  const hideChrome = pathname === "/start39" || pathname === "/back39" || pathname === "/blackmonth" || pathname === "/blackmonth/danke" || pathname === "/blackweek" || pathname === "/blackweek/danke" || pathname === "/gym29" || pathname === "/gym29/danke" || pathname === "/cyberweek" || pathname === "/cyberweek/danke" || pathname === "/vor-ort" || pathname === "/scan" || pathname === "/scan/danke" || pathname === "/onboarding";
  const blackMonth = useBlackMonthActive();
  const ownTopPadding = pathname === "/" || hideChrome || blackMonth;
  return (
    <>
      {!hideChrome && <Own><Navbar /></Own>}
      {!hideChrome && blackMonth && <BlackMonthBanner />}
      {hideChrome ? <Outlet /> : <main className={ownTopPadding ? "" : "pt-20"}><Outlet /></main>}
      {!hideChrome && <Own><Footer /></Own>}
      {!hideChrome && <Own><MobileContactBar /></Own>}
      {pathname !== "/vor-ort" && <CookieConsent />}
    </>
  );
}
