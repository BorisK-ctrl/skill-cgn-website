/* Pfadregeln für Layout und feste Leiste unten (src/components/Layout.tsx, src/components/MobileContactBar.tsx). React Router zeigt eine Seite
   auch mit Großbuchstaben (/Shop), mit Schrägstrichen am Ende (/shop//) und mit kodierten Zeichen (/sh%6Fp). normPath macht daraus einen
   Pfad, die Regeln greifen dann für alle Schreibweisen gleich. Rein, ohne Browser- oder React-APIs. Test npm run test:design (Tabelle und,
   wenn frisch gebaut, die Seiten in dist). */

/** Wie React Router jeden Abschnitt dekodieren, ein kodierter Schrägstrich bleibt kodiert (%2F), eine kaputte Kodierung bleibt, wie sie ist. */
const decode = (p: string) => { try { return p.split("/").map(s => decodeURIComponent(s).replace(/\//g, "%2F")).join("/"); } catch { return p; } };

/** Pfad dekodiert, A bis Z klein, ohne Schrägstriche am Ende, die Startseite als "/". Nur A bis Z, wie React Router (RegExp mit i, ohne u).
    toLowerCase machte aus dem Kelvin-Zeichen (U+212A) ein k, React Router zeigt dort die Fehlerseite. */
export const normPath = (pathname: string) => decode(pathname).replace(/[A-Z]+/g, s => s.toLowerCase()).replace(/\/+$/, "") || "/";

/* Seiten ohne Navbar, Footer und feste Leiste. Wie in manus-src/client/src/App.tsx auf /start39, ebenso die übrigen beendeten Kampagnenseiten
   (eigene Leiste in src/components/CampaignLanding.tsx), Studio-iPad, Scan und Onboarding. GYM 29 (/gym29 und /gym29/danke, Auftrag vom
   15.12.2026, B-D5) ohne Menü, WhatsApp-Knopf und Mobile-Leiste, der Cookie-Banner bleibt. Beide GYM-29-Seiten haben einen eigenen Fuß mit
   den Rechtstexten und den Cookie-Einstellungen (src/components/Gym29Footer.tsx). */
export const NO_CHROME: ReadonlySet<string> = new Set(["/start39", "/back39", "/blackmonth", "/blackmonth/danke", "/blackweek", "/blackweek/danke", "/cyberweek", "/cyberweek/danke",
  "/vor-ort", "/scan", "/scan/danke", "/onboarding", "/gym29", "/gym29/danke"]);
/** Seite ohne Navbar, Footer und feste Leiste? p aus normPath. */
export const chromeHidden = (p: string) => NO_CHROME.has(p);

/** Welche feste Leiste unten am Handy (MobileContactBar) erscheint, keine, WhatsApp für Personal Training oder der Knopf zum aktuellen Angebot.
    p aus normPath. */
export type MobileBar = "none" | "pt" | "promo";
export function mobileBarFor(p: string): MobileBar {
  if (chromeHidden(p)) return "none"; // Seiten ohne Navbar und Footer, Layout zeigt die Leiste dort gar nicht erst, die Regel hält auch ohne
  if (p.startsWith("/checkout") || p.startsWith("/danke") || p.startsWith("/probetraining") || p === "/personal-training-buchen" || p.startsWith("/personal-training-buchen/")) return "none"; // Probetraining und die ungelistete PT-Buchung: gelbe Leiste sähe aus wie der Buchen-Knopf
  if (p.startsWith("/s/") || p === "/startmonat") return "none"; // Startmonat (Boris 6.12.2026): nichts lenkt vom Geschenk ab, nie ein Knopf zu Probetraining oder Aktion
  if (p.startsWith("/mitgliedschaft/")) return "none"; // Formular je Tarif und Dankeseite (Tarifleiter ab 1.12.2026): kein zweiter Knopf zu SKILL
  if (p === "/shop") return "none"; // eigener gelber Kaufknopf unten (Shop.tsx), die Leiste lag darüber und verdeckte ihn am Handy zu zwei Dritteln (16.12.2026)
  if (p.startsWith("/personal-training")) return "pt"; // WhatsApp an Boris statt Angebot
  return "promo";
}
