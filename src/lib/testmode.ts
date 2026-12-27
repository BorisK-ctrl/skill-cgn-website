/*
 * Testmodus der Tarif-Formulare /mitgliedschaft/gym und /skill (Auftrag Tarife 2027, D16).
 * Aktiv in Netlify-Vorschauen (deploy-preview-…, …--….netlify.app, wie previewAllowed in src/lib/datum.ts, aber ohne localhost und
 * 127.0.0.1) und lokal nur mit localStorage "skill-testmodus" = "1". Nie auf skill-studios.com, www.skill-studios.com oder
 * stellular-lokum-05d42f.netlify.app.
 * Im Testmodus sendet das Formular nichts: kein createLead, kein createContract, kein /api/checkout-lead, kein /api/checkout-log, kein Meta
 * Pixel und kein Google Ads. Nach dem letzten Schritt geht es auf /mitgliedschaft/danke mit der Vertragsnummer TEST, auch dort wird nichts
 * gemessen und kein Termin gebucht. Geprüft wird bei jedem Absenden neu (src/components/StartCheckout.tsx, Prop testMode).
 * Auf den Formularen und der Dankeseite misst im Testmodus auch die übrige Seite nichts (testModeSilent): kein PageView und kein anderes
 * Meta-Ereignis (src/lib/pixel.ts), keine Klick-Ereignisse (src/lib/events.ts), nichts an Google Ads (src/lib/gads.ts).
 * Ohne Zugriff auf window beim Laden: im Prerendering ist der Testmodus immer aus.
 */
import { previewAllowed } from "./datum.ts"; // mit Endung: Node-Test scripts/test-tariff-checkout.mjs lädt die Datei direkt
import { TARIFF_KEYS } from "../config/offers.ts";

export const TEST_CONTRACT = "TEST";
export const TEST_LABEL = "Testmodus, es wird nichts gesendet";
export const TEST_FLAG = "skill-testmodus";

const PROD_HOSTS = ["skill-studios.com", "www.skill-studios.com", "stellular-lokum-05d42f.netlify.app"];
const LOCAL_HOSTS = ["localhost", "127.0.0.1"];

/** Entscheidung ohne Browser: Hostname und Wert von localStorage "skill-testmodus". */
export function testModeFor(hostname: string, flag: string | null | undefined): boolean {
  const h = String(hostname || "").toLowerCase();
  if (!h || PROD_HOSTS.includes(h)) return false;
  if (LOCAL_HOSTS.includes(h)) return flag === "1";
  return previewAllowed(h);
}

/** Testmodus jetzt aktiv? Im Browser bei jedem Aufruf neu, ohne window immer false. Den Merker im localStorage liest es nur auf localhost und
 *  127.0.0.1, nur dort zählt er. Auf allen anderen Adressen entscheidet der Hostname allein, die Website liest dafür also nichts aus dem
 *  Browser-Speicher, auch nicht vor einer Zustimmung (etwa src/pages/ChallengeDanke.tsx beim Laden). */
export function testModeActive(): boolean {
  if (typeof window === "undefined") return false;
  let host = "";
  try { host = String(window.location.hostname || "").toLowerCase(); } catch { return false; }
  let flag: string | null = null;
  if (LOCAL_HOSTS.includes(host)) { try { flag = window.localStorage.getItem(TEST_FLAG); } catch { /* Speicher gesperrt: lokal kein Testmodus */ } }
  try { return testModeFor(host, flag); } catch { return false; }
}

/** Seiten des Testmodus: die Formulare /mitgliedschaft/gym und /skill (TARIFF_KEYS) und die Dankeseite /mitgliedschaft/danke. */
export function isTestModePath(pathname: string): boolean {
  const m = /^\/mitgliedschaft\/([a-z]+)\/?$/i.exec(String(pathname || ""));
  const key = m ? m[1].toLowerCase() : "";
  return key === "danke" || (TARIFF_KEYS as readonly string[]).includes(key);
}
/** Testmodus und eine seiner Seiten: dann keine Messung, auch kein PageView. In Produktion immer false, ohne window ebenfalls. */
export function testModeSilent(): boolean {
  if (typeof window === "undefined") return false;
  try { return isTestModePath(window.location.pathname) && testModeActive(); } catch { return false; }
}
