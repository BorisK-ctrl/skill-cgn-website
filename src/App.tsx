import { Suspense, useEffect, useLayoutEffect, useRef } from "react";
import { page } from "@/pages/registry";
import { track, CONSENT_EVENT, adFreePath } from "@/lib/pixel";
import { adScriptsLoaded, leaveForAdFree, resumeAds } from "@/lib/adFree";
import { oaiqPageView } from "@/lib/oaiq";
import { utmParams, captureLandingSource, persistLandingSource } from "@/lib/events";
import { keepRestoredView, leftFirstView } from "@/lib/urlSecrets";
import { toTopNow } from "@/lib/holdView";
import { Routes, Route, useLocation, useNavigationType } from "react-router-dom";
import Layout from "@/components/Layout";
import ErrorBoundary from "@/components/ErrorBoundary";
import PreviewDate from "@/components/PreviewDate";
import DateRedirect from "@/components/DateRedirect";

/* Vor dem Anzeigen der Seite prüfen (useLayoutEffect), beim Vorrendern ohne window wie useEffect (sonst warnt React) */
const useBeforePaint = typeof window !== "undefined" ? useLayoutEffect : useEffect;

/** Bei Seitenwechsel über Links nach oben, sofort und nie weich (scroll-behavior smooth in src/styles/index.css): Weich lief der Weg nach
 *  oben noch, wenn jemand gleich wieder Zurück drückte, und überschrieb die Stelle, die der Browser für den Eintrag herstellte. Zurück und
 *  Vor in der App wie bisher weich nach oben. Bei Ankerlinks sofort zum Ziel.
 *  Nach Neuladen und Zurück oder Vor aus einem anderen Dokument beim ersten Anzeigen weder nach oben noch zur Sprungmarke: Die alte Stelle
 *  stellt der Browser selbst her (keepRestoredView und smoothScrollAfterLoad in src/lib/urlSecrets.ts), im Challenge-Hub die Seite selbst
 *  (keepView in src/lib/holdView.ts). Ausnahme: das Neuladen, das src/lib/adFree.ts für einen Link mit Sprungmarke startet (etwa Schritt 3
 *  der Challenge-Dankeseite in den Hub), springt einmal zur Sprungmarke. */
function ScrollManager() {
  const { pathname, hash } = useLocation();
  const navType = useNavigationType();
  /* PageView (Meta) und page_viewed (OpenAI, src/lib/oaiq.ts) je Seitenwechsel innerhalb der App. Den ersten sendet jeweils das Pixel
     beim Laden, deshalb hier nicht beim ersten Aufruf. Ohne Zustimmung verwerfen beide Helfer das Ereignis. */
  const first = useRef(true);
  const prev = useRef(pathname);
  /* Klick-IDs, UTM und Quelle fürs Team beim ersten Aufruf sichern (Punkt 9), bevor ein Link der Startseite die URL ändert. Ohne Zustimmung
     nur im Arbeitsspeicher (src/lib/events.ts). Kommt die Zustimmung später (Banner nach dem Landen), sofort in den Browser-Speicher, damit
     ein Abschluss nach Neuladen oder an einem anderen Tag der Anzeige zugeordnet bleibt. Die Quelle fürs Team nur, wenn in diesem Tab schon
     ein Formular abgeschickt wurde (persistLandingSource). */
  useEffect(() => {
    utmParams(); captureLandingSource();
    const onConsent = (e: Event) => { if ((e as CustomEvent).detail === "accepted") { utmParams(); persistLandingSource(); } };
    window.addEventListener(CONSENT_EVENT, onConsent);
    return () => window.removeEventListener(CONSENT_EVENT, onConsent);
  }, []);
  /* Werbefreie Seite (adFreePath in src/lib/pixel.ts) mit schon geladenem Werbe-Skript, erreicht ohne Link (navigate im Code): ganz neu laden,
     bevor die Seite angezeigt wird, dann läuft dort kein Skript mit, ohne Sprungmarke oben wie jeder Seitenwechsel. Links und Zurück oder Vor
     fängt src/lib/adFree.ts schon vor dem Router ab (guardAdFreeLinks in src/main.tsx). Zurück und Vor öffnen dann an der Stelle, die der
     Eintrag hatte, auch von einer kürzeren Seite aus, denn onAdFreePop lädt erst neu, wenn der Browser sie nach popstate hergestellt hat, und
     gibt dem alten Dokument vorher Platz dafür, ohne Anker auf der verlassenen Seite (roomForRestore). Lädt die Seite oberhalb der Stelle
     danach noch Inhalt nach (der Plan auf /kursplan am Handy), rückt die Ansicht um dessen Höhe weiter. Ohne beschreibbaren Speicher bleibt
     das Dokument und ist dann stumm (leaveForAdFree). */
  useBeforePaint(() => { if (adFreePath(pathname) && adScriptsLoaded()) leaveForAdFree(navType !== "POP" && !hash); }, [pathname]);
  useEffect(() => {
    const from = prev.current; prev.current = pathname;
    if (first.current) { first.current = false; return; }
    /* Werbefreie Seite: kein PageView, kein page_viewed (die Helfer prüfen es ohnehin selbst) */
    if (adFreePath(pathname)) return;
    /* Zurück von einer werbefreien Seite: Skripte laden wie beim Laden einer normalen Seite (resumeAds). Ein eben geladenes Meta-Pixel sendet
       seinen ersten PageView selbst, das OpenAI-Pixel ebenso (page_viewed zählt derselbe Pfad nur einmal). */
    const metaBefore = typeof window !== "undefined" && !!window.fbq;
    if (adFreePath(from)) resumeAds();
    if (metaBefore) track("PageView");
    oaiqPageView(pathname);
  }, [pathname]);
  const restored = useRef(keepRestoredView());
  useEffect(() => {
    const keep = restored.current; restored.current = false;
    /* Ab dem ersten Seitenwechsel in der App (oder gleich, wenn der Browser nichts herstellt) gilt keepRestoredView nicht mehr */
    if (!keep) leftFirstView();
    if (keep) return;
    /* Zurück und Vor in der App wie bisher: weich nach oben, der Browser stellt dabei oft noch die Stelle des Eintrags her, und viele kommen
       so dorthin zurück, wo sie waren. Links und navigate sofort (toTopNow in src/lib/holdView.ts), damit bei einem schnellen Zurück kein Weg
       nach oben mehr läuft, der die Stelle des Eintrags überschreibt. */
    if (!hash) { if (navType === "POP") window.scrollTo(0, 0); else toTopNow(); return; }
    /* Seiten laden nachträglich (Code-Splitting): bis zu zwei Sekunden auf das Ankerziel warten. */
    let tries = 0; let t = 0;
    const jump = () => { const el = document.getElementById(hash.slice(1)); if (el) { el.scrollIntoView({ behavior: "instant" as ScrollBehavior }); return; } if (++tries < 40) t = window.setTimeout(jump, 50); };
    jump();
    return () => window.clearTimeout(t);
  }, [pathname, hash]);
  return null;
}

export default function App() {
  const Home = page("Home"), Widerruf = page("Widerruf"), Challenge = page("Challenge"), ChallengeHub = page("ChallengeHub"), ChallengeCoach = page("ChallengeCoach"), Gym29 = page("Gym29"), Gym29Danke = page("Gym29Danke"), ChallengeDanke = page("ChallengeDanke"), ChallengeBedingungen = page("ChallengeBedingungen"), Start39 = page("Start39"), Back39 = page("Back39"), VorOrt = page("VorOrt"), Shop = page("Shop"), Kursplan = page("Kursplan"), ShopDanke = page("ShopDanke"), Memberships = page("Memberships"), Classes = page("Classes"), Probetraining = page("Probetraining"), Checkout = page("Checkout"), Danke = page("Danke"), Kuendigung = page("Kuendigung"), KuendigungBestaetigt = page("KuendigungBestaetigt"), Impressum = page("Impressum"), Datenschutz = page("Datenschutz"), Agb = page("Agb"), Brand = page("Brand"), NotFound = page("NotFound"), Scan = page("Scan"), ScanDanke = page("ScanDanke"), PersonalTraining = page("PersonalTraining"), PersonalTrainingBuchen = page("PersonalTrainingBuchen"), BlackMonth = page("BlackMonth"), BlackMonthDanke = page("BlackMonthDanke"), BlackWeek = page("BlackWeek"), BlackWeekDanke = page("BlackWeekDanke"), CyberWeekDanke = page("CyberWeekDanke"), Onboarding = page("Onboarding"), Startmonat = page("Startmonat"), Mitgliedschaft = page("Mitgliedschaft"), MitgliedschaftTarif = page("MitgliedschaftTarif"), MitgliedschaftDanke = page("MitgliedschaftDanke"), Weihnachten = page("Weihnachten"), WeihnachtenDanke = page("WeihnachtenDanke"), Gutschein = page("Gutschein"), Einloesen = page("Einloesen");
  return (
    <>
      <ScrollManager />
      {/* Hinweis "Vorschau mit Datum …" nur mit ?datum= in Vorschauen (src/lib/datum.ts) */}
      <PreviewDate />
      <ErrorBoundary>
      <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <Routes>
        {/* Ab 1.12.2026 leiten alte Angebotsseiten auf /mitgliedschaft (DateRedirect, gleiche Regeln wie die Edge Function, src/lib/redirects.ts) */}
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/start39" element={<DateRedirect><Start39 /></DateRedirect>} />
          <Route path="/back39" element={<DateRedirect><Back39 /></DateRedirect>} />
          <Route path="/vor-ort" element={<VorOrt />} />
          <Route path="/scan" element={<Scan />} />
          <Route path="/scan/danke" element={<ScanDanke />} />
          <Route path="/memberships" element={<DateRedirect><Memberships /></DateRedirect>} />
          <Route path="/mitgliedschaft" element={<Mitgliedschaft />} />
          <Route path="/mitgliedschaft/danke" element={<MitgliedschaftDanke />} />
          {/* PERFORMANCE wird seit 15.12.2026 nicht mehr verkauft: immer auf /mitgliedschaft (GONE in src/lib/redirects.ts) */}
          <Route path="/mitgliedschaft/performance" element={<DateRedirect><NotFound /></DateRedirect>} />
          <Route path="/mitgliedschaft/:tarif" element={<MitgliedschaftTarif />} />
          <Route path="/challenge" element={<Challenge />} />
          <Route path="/challenge/hub" element={<ChallengeHub />} />
          <Route path="/challenge/coach" element={<ChallengeCoach />} />
          <Route path="/challenge/danke" element={<ChallengeDanke />} />
          <Route path="/challenge/teilnahmebedingungen" element={<ChallengeBedingungen />} />
          <Route path="/classes" element={<Classes />} />
          <Route path="/probetraining" element={<Probetraining />} />
          <Route path="/shop" element={<Shop />} />
          <Route path="/personal-training" element={<PersonalTraining />} />
          <Route path="/personal-training-buchen" element={<PersonalTrainingBuchen />} />
          <Route path="/blackmonth" element={<DateRedirect><BlackMonth /></DateRedirect>} />
          <Route path="/blackmonth/danke" element={<BlackMonthDanke />} />
          <Route path="/blackweek" element={<DateRedirect><BlackWeek /></DateRedirect>} />
          <Route path="/blackweek/danke" element={<BlackWeekDanke />} />
          <Route path="/gym29" element={<Gym29 />} />
          <Route path="/gym29/danke" element={<Gym29Danke />} />
          <Route path="/cyberweek" element={<DateRedirect><NotFound /></DateRedirect>} />
          <Route path="/cyberweek/danke" element={<CyberWeekDanke />} />
          <Route path="/weihnachten" element={<Weihnachten />} />
          <Route path="/weihnachten/danke" element={<WeihnachtenDanke />} />
          {/* /gutschein/<code> heißt nach dem Laden /gutschein, der Code steht in src/lib/urlSecrets.ts */}
          <Route path="/gutschein" element={<Gutschein />} />
          <Route path="/gutschein/:code" element={<Gutschein />} />
          <Route path="/einloesen" element={<Einloesen />} />
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="/startmonat" element={<Startmonat />} />
          <Route path="/s/:code" element={<Startmonat />} />
          <Route path="/kursplan" element={<Kursplan />} />
          <Route path="/shop/danke" element={<ShopDanke />} />
          <Route path="/checkout" element={<DateRedirect><Checkout /></DateRedirect>} />
          <Route path="/danke" element={<Danke />} />
          <Route path="/kuendigung" element={<Kuendigung />} />
          <Route path="/widerruf" element={<Widerruf />} />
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
