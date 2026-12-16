import { Suspense, type ReactNode } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import MobileContactBar from "@/components/MobileContactBar";
import CookieConsent from "@/components/CookieConsent";
import BlackMonthBanner from "@/components/BlackMonthBanner";
import { useBlackMonthActive } from "@/lib/blackmonth";
import { chromeHidden, normPath } from "@/lib/path";

/* Navbar, Footer und feste Leiste je in eigener Suspense-Grenze. Weicht ihr Stand vom vorgerenderten HTML ab (HTML von einem Build vor
   dem Ende eines Angebots, src/lib/campaigns.ts, etwa "Black Week" statt "Probetraining buchen"), rendert React nur sie neu. Ohne eigene
   Grenze verwirft React beim Hydrieren die ganze Seite und zeigt bis zum Laden des Seiten-Chunks den leeren Fallback aus src/App.tsx.
   Keiner der drei lädt etwas nach, der Fallback null erscheint also nie. */
const Own = ({ children }: { children: ReactNode }) => <Suspense fallback={null}>{children}</Suspense>;

/* Welche Seiten ohne Navbar, Footer und Mobile-Leiste sind (/start39, /gym29, /vor-ort und weitere), regelt chromeHidden in src/lib/path.ts,
   für jede Schreibweise des Pfads (/GYM29, /Vor-Ort/). Auf /vor-ort auch ohne Cookie-Banner.
   Black-Month-Banner auf allen Seiten mit Navbar (bis 30.11.2026); er sitzt unter der festen Navbar und ersetzt so lange das pt-20 der Seite. */
export default function Layout() {
  const pathname = normPath(useLocation().pathname);
  const hideChrome = chromeHidden(pathname);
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
