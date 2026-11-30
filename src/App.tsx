import { Suspense, useEffect, useRef } from "react";
import { page } from "@/pages/registry";
import { track } from "@/lib/pixel";
import { utmParams, captureLandingSource } from "@/lib/events";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import Layout from "@/components/Layout";
import ErrorBoundary from "@/components/ErrorBoundary";
import { useBlackWeekOver, useStart39Active, useCyberWeekPhase } from "@/lib/zeitplan";

/* Zeitsteuerung im Browser (Links innerhalb der App). Der Server leitet zusätzlich per Edge Function um (netlify/edge-functions/zeitweiche.ts). */
/* Black Week (bis 30.11.), danach Cyber Week (1. bis 6.12.): /blackweek und /blackmonth leiten in der Cyber Week auf /cyberweek, ab 7.12. auf /mitgliedschaft */
function BlackWeekGate({ children }: { children: JSX.Element }) { const loc = useLocation(); const cyber = useCyberWeekPhase(); return useBlackWeekOver() ? <Navigate to={(cyber === "active" ? "/cyberweek" : "/mitgliedschaft") + loc.search} replace /> : children; }
/* /cyberweek vor dem 1.12. auf /blackweek (nichts vorzeitig sichtbar), ab 7.12. auf /mitgliedschaft. Beim Prerendering immer die Seite,
   damit das vorgerenderte HTML zur Cyber Week passt, egal wann gebaut wird (der Server leitet außerhalb der Zeit vorher per Edge Function um). */
function CyberWeekGate({ children }: { children: JSX.Element }) { const loc = useLocation(); const phase = useCyberWeekPhase(); return phase === "active" || import.meta.env.SSR ? children : <Navigate to={(phase === "before" ? "/blackweek" : "/mitgliedschaft") + loc.search} replace />; }
function Start39Gate({ children }: { children: JSX.Element }) { const loc = useLocation(); return useStart39Active() ? children : <Navigate to={"/mitgliedschaft" + loc.search} replace />; }

/** Bei Seitenwechsel nach oben, bei Ankerlinks zum Ziel. */
function ScrollManager() {
  const { pathname, hash } = useLocation();
  /* PageView je Seitenwechsel innerhalb der App (der erste PageView kommt beim Laden des Pixels) */
  const first = useRef(true);
  /* Klick-IDs, UTM und Quelle fürs Team beim ersten Aufruf sichern (Punkt 9), bevor ein Link der Startseite die URL ändert */
  useEffect(() => { utmParams(); captureLandingSource(); }, []);
  useEffect(() => { if (first.current) { first.current = false; return; } track("PageView"); }, [pathname]);
  useEffect(() => {
    if (!hash) { window.scrollTo(0, 0); return; }
    /* Seiten laden nachträglich (Code-Splitting): bis zu zwei Sekunden auf das Ankerziel warten. */
    let tries = 0; let t = 0;
    const jump = () => { const el = document.getElementById(hash.slice(1)); if (el) { el.scrollIntoView({ behavior: "instant" as ScrollBehavior }); return; } if (++tries < 40) t = window.setTimeout(jump, 50); };
    jump();
    return () => window.clearTimeout(t);
  }, [pathname, hash]);
  return null;
}

export default function App() {
  const Home = page("Home"), Start39 = page("Start39"), Back39 = page("Back39"), VorOrt = page("VorOrt"), Shop = page("Shop"), Kursplan = page("Kursplan"), ShopDanke = page("ShopDanke"), Mitgliedschaft = page("Mitgliedschaft"), MitgliedschaftForm = page("MitgliedschaftForm"), MitgliedschaftDanke = page("MitgliedschaftDanke"), Classes = page("Classes"), Probetraining = page("Probetraining"), Danke = page("Danke"), Kuendigung = page("Kuendigung"), KuendigungBestaetigt = page("KuendigungBestaetigt"), Impressum = page("Impressum"), Datenschutz = page("Datenschutz"), Agb = page("Agb"), Brand = page("Brand"), NotFound = page("NotFound"), Scan = page("Scan"), ScanDanke = page("ScanDanke"), PersonalTraining = page("PersonalTraining"), BlackMonth = page("BlackMonth"), BlackMonthDanke = page("BlackMonthDanke"), BlackWeek = page("BlackWeek"), BlackWeekDanke = page("BlackWeekDanke"), CyberWeek = page("CyberWeek"), CyberWeekDanke = page("CyberWeekDanke"), Onboarding = page("Onboarding");
  return (
    <>
      <ScrollManager />
      <ErrorBoundary>
      <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/start39" element={<Start39Gate><Start39 /></Start39Gate>} />
          <Route path="/back39" element={<Back39 />} />
          <Route path="/vor-ort" element={<VorOrt />} />
          <Route path="/scan" element={<Scan />} />
          <Route path="/scan/danke" element={<ScanDanke />} />
          <Route path="/mitgliedschaft" element={<Mitgliedschaft />} />
          <Route path="/mitgliedschaft/danke" element={<MitgliedschaftDanke />} />
          <Route path="/mitgliedschaft/:tarif" element={<MitgliedschaftForm />} />
          {/* Alte Tarifseiten (bis 30.11.2026), Server leitet per netlify.toml weiter, hier für Links innerhalb der App */}
          <Route path="/memberships" element={<Navigate to="/mitgliedschaft" replace />} />
          <Route path="/checkout" element={<Navigate to="/mitgliedschaft" replace />} />
          <Route path="/classes" element={<Classes />} />
          <Route path="/probetraining" element={<Probetraining />} />
          <Route path="/shop" element={<Shop />} />
          <Route path="/personal-training" element={<PersonalTraining />} />
          <Route path="/blackmonth" element={<BlackWeekGate><BlackMonth /></BlackWeekGate>} />
          <Route path="/blackmonth/danke" element={<BlackMonthDanke />} />
          <Route path="/blackweek" element={<BlackWeekGate><BlackWeek /></BlackWeekGate>} />
          <Route path="/blackweek/danke" element={<BlackWeekDanke />} />
          <Route path="/cyberweek" element={<CyberWeekGate><CyberWeek /></CyberWeekGate>} />
          <Route path="/cyberweek/danke" element={<CyberWeekDanke />} />
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="/kursplan" element={<Kursplan />} />
          <Route path="/shop/danke" element={<ShopDanke />} />
          <Route path="/danke" element={<Danke />} />
          <Route path="/kuendigung" element={<Kuendigung />} />
          <Route path="/kuendigung-bestaetigt" element={<KuendigungBestaetigt />} />
          <Route path="/impressum" element={<Impressum />} />
          <Route path="/datenschutz" element={<Datenschutz />} />
          <Route path="/agb" element={<Agb />} />
          <Route path="/brand" element={<Brand />} />
          <Route path="/404" element={<NotFound />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
      </Suspense>
      </ErrorBoundary>
    </>
  );
}
