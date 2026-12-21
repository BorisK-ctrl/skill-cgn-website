/* Klick-Ereignisse für Meta und Google, benannt nach Ziel (cta_probetraining_hero …). Einmal je Sitzung, mit UTM-Parametern der Sitzung.
   Nur nach Cookie-Zustimmung ("Marketing akzeptieren"). Das Meta-Pixel und das Google-Tag (src/lib/gads.ts) laden erst dann. trackEvent
   prüft die Zustimmung trotzdem selbst, und an Google geht ein Ereignis nur, solange das Tag läuft (gadsLive): Nach einem Widerruf bleibt es
   im selben Dokument gestoppt, auch bei erneuter Zustimmung, und die Einmal-Sperre für Google wird dann nicht verbraucht. */
import { marketingAllowed, trackCustomOnce, REVOKE_EVENT, adFreePath } from "./pixel";
import { testModeSilent } from "./testmode";
import { gadsLive } from "./gads";
import { navType } from "./urlSecrets";

/** UTM-Parameter und Klick-IDs beim ersten Aufruf merken, damit spätere Klicks die Quelle behalten.
 *  Ohne Cookie-Zustimmung nur im Arbeitsspeicher (übersteht den Seitenwechsel im selben Tab, nicht das Neuladen), der Browser-Speicher wird
 *  dann weder gelesen noch beschrieben (§ 25 TDDDG). Ebenso im Kassen-Tab und auf dem Studio-Gerät (marketingAllowed in src/lib/pixel.ts):
 *  Eine dort gespeicherte Zustimmung stammt nicht vom jeweiligen Kunden, sonst landeten Kennungen eines Kunden in der Anfrage des nächsten.
 *  Mit Zustimmung wie bisher: in der Sitzung (sessionStorage), Klick-IDs auch darüber hinaus (localStorage), damit ein späterer Abschluss
 *  der Anzeige zugeordnet werden kann, aber höchstens 90 Tage ab dem Klick (wie die Cookies _fbc und _gcl_aw). Ein neuer Klick ersetzt den
 *  gemerkten ganz, Lesen verlängert ihn nicht.
 *  Jede Klick-ID nur an ihre Plattform: utmParams("meta") (Standard, für Meta-Ereignisse) mit fbclid, utmParams("google") mit gclid, wbraid
 *  und gbraid, beide mit den UTM-Parametern, nie mit der Kennung der anderen Plattform. */
let utmMemo: Record<string, string> = {};
const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"];
const CLICK_IDS = { meta: ["fbclid"], google: ["gclid", "wbraid", "gbraid"] } as const;
const ALL_CLICK_IDS: string[] = [...CLICK_IDS.meta, ...CLICK_IDS.google];
const CLICK_KEY = "skill-click-ids";
export const CLICK_TTL_MS = 90 * 24 * 3600 * 1000;
/* Widerruf (src/lib/pixel.ts): auch die Kopie im Arbeitsspeicher vergessen, sonst schriebe eine erneute Zustimmung im selben Tab alte Kennungen zurück */
if (typeof window !== "undefined") window.addEventListener(REVOKE_EVENT, () => { utmMemo = {}; });
export function utmParams(platform: keyof typeof CLICK_IDS = "meta"): Record<string, string> {
  const keep = [...UTM_KEYS, ...CLICK_IDS[platform]];
  return Object.fromEntries(Object.entries(collectParams()).filter(([k]) => keep.includes(k)));
}
function collectParams(): Record<string, string> {
  try {
    const allowed = marketingAllowed();
    /* Jeder Zugriff auf den Browser-Speicher einzeln abgesichert: Ist er gesperrt, gilt der Arbeitsspeicher weiter (sonst fehlten gclid und UTM) */
    if (allowed) { try { const stored = sessionStorage.getItem("skill-utm-params"); if (stored) return (utmMemo = JSON.parse(stored)); } catch {} }
    if (!Object.keys(utmMemo).length) {
      const p = new URLSearchParams(window.location.search); const fresh: Record<string, string> = {};
      for (const k of [...UTM_KEYS, ...ALL_CLICK_IDS]) { const v = p.get(k); if (v) fresh[k] = v.slice(0, 200); }
      utmMemo = fresh;
    }
    const out = { ...utmMemo };
    if (!allowed) return out;
    try {
      /* Gemerkter Klick: abgelaufen (älter als 90 Tage, ohne Zeitpunkt oder mit einem in der Zukunft) weg. Neuer Klick in dieser Sitzung (eine
         Klick-ID, die nicht schon gemerkt ist): ersetzt den Eintrag mit neuem Zeitpunkt. Sonst fehlende Werte aus dem gemerkten Klick ergänzen,
         ohne ihn zu verlängern. */
      const now = Date.now(), saved = JSON.parse(localStorage.getItem(CLICK_KEY) || "null"), at = Number(saved?.at);
      const old = saved && at > 0 && at <= now + 86400000 && now - at < CLICK_TTL_MS ? saved : null;
      if (saved && !old) localStorage.removeItem(CLICK_KEY);
      const keys = [...ALL_CLICK_IDS, "utm_source", "utm_campaign"];
      if (ALL_CLICK_IDS.some(k => out[k] && out[k] !== old?.[k])) localStorage.setItem(CLICK_KEY, JSON.stringify({ ...Object.fromEntries(keys.filter(k => out[k]).map(k => [k, out[k]])), at: now }));
      else if (old) for (const k of keys) if (!out[k] && typeof old[k] === "string" && old[k]) out[k] = old[k];
    } catch {}
    try { if (Object.keys(out).length) sessionStorage.setItem("skill-utm-params", JSON.stringify(out)); } catch {}
    return (utmMemo = out);
  } catch { return { ...utmMemo }; }
}

/* Quelle des Besuchs fürs Team (Magicline-Notiz, Mail "Neuer Vertrag", Tagesbericht). Bestimmt bei jedem Laden der Seite (App-Start), denn die
   Links der Startseite zu /blackweek nehmen die UTM-Parameter nicht mit. Format: "utm_source / utm_medium / utm_campaign[ / utm_content]
   · Google-Anzeige · Einstieg /". Ohne UTM: Kanal aus der Klick-ID (gclid, wbraid, gbraid = Google-Anzeige; fbclid = Instagram/Facebook,
   bezahlt oder nicht) oder aus dem Referrer, sonst "direkt".
   Datenschutz: beim Laden nur im Arbeitsspeicher (übersteht den Wechsel Startseite → /blackweek). In den sessionStorage erst beim Absenden
   eines Formulars (persist) oder für ein Neuladen für eine werbefreie Seite (handOverLandingSource), beides nur mit Cookie-Zustimmung,
   gelesen wird er auch nur dann (§ 25 TDDDG), im Kassen-Tab und auf dem
   Studio-Gerät nie (marketingAllowed). Ohne Zustimmung gilt nach dem Neuladen die Quelle der neuen Adresse. Eine neue Anzeige oder Kampagne
   im selben Tab ersetzt die alte Quelle, ein späterer direkter Aufruf nicht. Ein Widerruf vergisst sie auch im Arbeitsspeicher, danach gilt
   die Quelle der aktuellen Adresse wie nach einem Neuladen. */
const SRC_KEYS = ["skill-src", "skill-src-content"] as const;
const CAMPAIGN_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "gclid", "wbraid", "gbraid", "fbclid", "msclkid", "ttclid"];
const srcMemo: Record<string, string> = {};
const srcClean = (v: string) => v.replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
/** Kanal aus Hostname oder Android-Paket (android-app://com.google.android.gm). Gleiche Regeln im Tagesbericht (lib/sales-report.ts). */
export function channelOf(host: string, app = false): string {
  const h = host.replace(/^www\./, "").toLowerCase();
  if (/^com\.google\.android\.(googlequicksearchbox|apps\.maps)$/.test(h)) return "Google Suche/Maps";
  if (h === "com.google.android.gm" || h === "mail.google.com") return "E-Mail (Gmail)";
  if (h === "com.google.android.apps.messaging") return "SMS";
  if (h === "com.google.android.youtube" || /(^|\.)youtube\.com$/.test(h)) return "YouTube";
  if (/^com\.instagram\./.test(h) || /(^|\.)instagram\.com$/.test(h)) return "Instagram";
  if (/^com\.facebook\./.test(h) || /(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/.test(h)) return "Facebook";
  if (/^com\.whatsapp/.test(h) || /(^|\.)whatsapp\.com$/.test(h)) return "WhatsApp";
  if (/^(com\.zhiliaoapp\.musically|com\.ss\.android\.)/.test(h) || /(^|\.)tiktok\.com$/.test(h)) return "TikTok";
  if (/^(maps\.)?google\.[a-z]{2,3}(\.[a-z]{2})?$/.test(h)) return "Google Suche/Maps";
  if (h === "skill-studios.com" || h.endsWith(".skill-studios.com")) return "intern";
  return (app ? "App " : "Referrer ") + h;
}
function refChannel(ref: string): string {
  let u: URL; try { u = new URL(ref); } catch { return "direkt"; }
  if (u.protocol === "android-app:") { const pkg = (u.hostname || u.pathname.replace(/^\/+/, "").split("/")[0]).toLowerCase(); return pkg ? channelOf(srcClean(pkg), true) : "direkt"; }
  if (u.protocol !== "http:" && u.protocol !== "https:") return "direkt";
  const host = u.hostname.toLowerCase();
  if (!host) return "direkt";
  if (host.replace(/^www\./, "") === location.hostname.replace(/^www\./, "")) return "intern";
  return channelOf(host);
}
function computeSource(withContent: boolean): string {
  try {
    const p = new URLSearchParams(window.location.search);
    const utm = ["utm_source", "utm_medium", "utm_campaign", ...(withContent ? ["utm_content"] : [])].map(k => srcClean(p.get(k) || "")).filter(Boolean);
    const ref = refChannel(document.referrer);
    const ad = p.get("gclid") || p.get("wbraid") || p.get("gbraid") ? "Google-Anzeige" : p.get("msclkid") ? "Microsoft-Anzeige" : p.get("ttclid") ? "TikTok-Anzeige"
      : p.get("fbclid") ? (ref === "Instagram" || ref === "Facebook" ? ref : "Instagram/Facebook") : "";
    const head = utm.length ? utm.join(" / ") + (ad ? " · " + ad : "") : ad || ref;
    return `${head} · Einstieg ${srcClean(window.location.pathname) || "/"}`.slice(0, 160); // Magicline-Notiz bleibt unter 300 Zeichen
  } catch { return "unbekannt"; }
}
const storedSource = (key: string) => { if (!marketingAllowed()) return ""; try { return sessionStorage.getItem(key) || ""; } catch { return ""; } };
const weakSource = (v: string) => /^(direkt|intern|unbekannt)( · |$)/.test(v);
/* Übergabe an das nächste Dokument, wenn eine werbefreie Seite die Seite ganz neu lädt (src/lib/adFree.ts): Danach wäre der Referrer die
   eigene Seite und die Adresse ohne UTM, die Quelle hieße "intern", und Anzeige und Kampagne der Landung fehlten in späteren Anfragen. Neu
   geladen wird nur mit schon geladenem Skript, übergeben wird nur mit Zustimmung (marketingAllowed). Gilt für genau dieses eine Neuladen:
   captureLandingSource nimmt die Übergabe einmal und löscht sie, und sie zählt nur, wenn das Dokument wirklich als reload geladen wurde.
   Ein Widerruf und das Studio-Gerät löschen sie mit (SESSION_KEYS in src/lib/pixel.ts). */
const RELOAD_KEY = "skill-src-reload";
/** Vor dem Neuladen für eine werbefreie Seite (src/lib/adFree.ts): Quelle dieses Dokuments für das nächste ablegen. */
export function handOverLandingSource() {
  if (!marketingAllowed()) return;
  const v: Record<string, string> = {};
  for (const k of SRC_KEYS) if (srcMemo[k]) v[k] = srcMemo[k];
  if (!Object.keys(v).length) return;
  try { sessionStorage.setItem(RELOAD_KEY, JSON.stringify(v)); } catch {}
}
function takeHandedSource() {
  if (!marketingAllowed()) return;
  let raw: string | null = null;
  try { raw = sessionStorage.getItem(RELOAD_KEY); if (raw !== null) sessionStorage.removeItem(RELOAD_KEY); } catch { return; }
  if (!raw || navType() !== "reload") return;
  try { const v = JSON.parse(raw); for (const k of SRC_KEYS) if (typeof v?.[k] === "string" && v[k]) srcMemo[k] = v[k]; } catch {}
}
/** App-Start, bei jedem Laden: Quelle im Arbeitsspeicher festhalten, bevor ein Link der Startseite die URL ändert. Schreibt nichts in den Browser.
    Gespeichert ist eine Quelle nur, wenn in diesem Tab schon ein Formular abgeschickt wurde (mit Zustimmung); eine neue Kampagne ersetzt sie.
    Nach dem Neuladen für eine werbefreie Seite gilt die übergebene Quelle wie die eines früheren Seitenwechsels (handOverLandingSource). */
export function captureLandingSource() {
  takeHandedSource();
  let campaign = false;
  try { const p = new URLSearchParams(window.location.search); campaign = CAMPAIGN_KEYS.some(k => p.get(k)); } catch {}
  for (const key of SRC_KEYS) {
    const fresh = computeSource(key === SRC_KEYS[1]);
    const prev = srcMemo[key] || storedSource(key);
    srcMemo[key] = !prev || campaign || (weakSource(prev) && !weakSource(fresh)) ? fresh : prev;
  }
}
/* Sichern gewünscht (Formular abgeschickt), die Zustimmung kam aber erst danach: persistLandingSource holt das nach. Ein Widerruf vergisst den
   Wunsch und die Quelle im Arbeitsspeicher (src/lib/pixel.ts löscht sie im Browser), danach sichert erst das nächste Absenden wieder. */
const persistWanted = new Set<string>();
if (typeof window !== "undefined") window.addEventListener(REVOKE_EVENT, () => { persistWanted.clear(); for (const k of SRC_KEYS) delete srcMemo[k]; });
/** Quelle der Sitzung. withContent: mit utm_content (welche Anzeige). persist: beim Absenden eines Formulars im Tab sichern (übersteht Neuladen). */
export function landingSource(withContent = false, persist = false): string {
  const key = SRC_KEYS[withContent ? 1 : 0];
  const v = srcMemo[key] || storedSource(key) || computeSource(withContent);
  srcMemo[key] = v;
  if (persist) { persistWanted.add(key); if (marketingAllowed()) { try { sessionStorage.setItem(key, v); } catch {} } }
  return v;
}
/** Zustimmung erst nach dem Absenden eines Formulars (src/App.tsx bei CONSENT_EVENT): Quelle jetzt sichern, damit sie ein Neuladen bis zum
 *  Abschluss übersteht. Ohne vorheriges Absenden nichts. */
export function persistLandingSource() {
  if (!marketingAllowed()) return;
  for (const key of persistWanted) { const v = srcMemo[key]; if (v) { try { sessionStorage.setItem(key, v); } catch {} } }
}
/** Rückkehr über die Erinnerungsmail: Quelle aus Schritt 1 behalten. Nur Arbeitsspeicher, gesichert wird beim nächsten Absenden. */
export function setSessionSource(v: string) { for (const k of SRC_KEYS) srcMemo[k] = v; }

function onceKey(name: string) { try { const k = "skill-ev-" + name; if (sessionStorage.getItem(k)) return false; sessionStorage.setItem(k, "1"); } catch {} return true; }

/** Ereignis an Meta (benutzerdefiniert) und Google (gtag event). */
export function trackEvent(name: string, params: Record<string, unknown> = {}) {
  /* Testmodus auf den Tarif-Formularen und der Dankeseite (src/lib/testmode.ts): weder Meta noch Google. Ohne Zustimmung ebenso nichts
     (siehe oben), das gilt auch für onceKey im sessionStorage. Kassen-Tab und Studio-Gerät (trackingOff in src/lib/pixel.ts): auch nichts. */
  /* Werbefreie Seite (adFreePath in src/lib/pixel.ts): kein Ereignis an Meta oder Google */
  if (typeof window === "undefined" || testModeSilent() || !marketingAllowed() || adFreePath()) return;
  trackCustomOnce(name, name, { ...utmParams("meta"), ...params });
  if (gadsLive() && onceKey("g-" + name)) window.gtag!("event", name, { ...utmParams("google"), ...params });
}
/** Klick auf einen Knopf: cta_<ziel>_<ort> */
export const trackCta = (name: string) => trackEvent(name, { event_category: "cta" });
