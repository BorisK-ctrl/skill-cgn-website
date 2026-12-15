/*
 * OpenAI Measurement Pixel (ChatGPT Ads) nach der IT-Anweisung vom 6.12.2026. Gleiche Einwilligung wie das Meta-Pixel (src/lib/pixel.ts,
 * Knopf "Marketing akzeptieren" im Banner src/components/CookieConsent.tsx), kein eigenes Banner.
 * Lädt https://bzrcdn.openai.com/sdk/oaiq.min.js als externes Skript mit derselben Warteschlange wie das offizielle Snippet. Das Snippet
 * selbst steht nicht in index.html, weil die CSP in netlify.toml keine Inline-Skripte erlaubt.
 * Geladen wird nur, wenn VITE_OPENAI_PIXEL_ID gesetzt ist UND consent() "accepted" ist, und zwar zum aktuellen Bannertext (Einwilligung
 * unten). Sonst keine Anfrage an OpenAI, kein Ereignis und
 * keine Warteschlange, die später nachsendet: Ereignisse vor der Zustimmung verfallen. Reihenfolge laut Doku: consent true, dann init, dann
 * der erste page_viewed (ein automatischer Seitenaufruf ist nicht dokumentiert, die Anweisung verlangt ihn selbst auszulösen). Weitere
 * page_viewed bei jedem Seitenwechsel (src/App.tsx).
 * Widerruf ("Nur notwendige", auch aus einem anderen Tab): oaiq("consent", false), das Pixel entfernt dann __oppref und __obref. src/lib/pixel.ts
 * löscht beide zusätzlich selbst, beim Widerruf und auf dem Studio-Gerät (studioStop), wo das Pixel nie lädt.
 * Ereignisse und Datenformen laut Supported Events: page_viewed (contents), lead_created und appointment_scheduled (customer_action),
 * checkout_started und order_created (contents), subscription_created (plan_enrollment, Abschluss GYM 29 auf /gym29/danke). Beträge als
 * ganze Cent, currency "EUR". Nur dokumentierte Felder, sonst verwirft OpenAI still.
 * Testmodus (src/lib/testmode.ts): Pixel bereit, aber kein Ereignis, wie beim Meta-Pixel. Prerendering (ohne window): nichts.
 * Automatische erweiterte Zuordnung: bleibt beim Standard des Pixels, so wie der Datenschutz-Entwurf (Abschnitt 4) sie beschreibt. Laut
 * Hilfeseiten von OpenAI (Recherche 6.12.2026, Wortlaut nicht am Original geprüft) ist sie für Web-Pixel an und außerhalb Japans ohne Schalter.
 * Kein Aufruf im Code schaltet sie ein oder aus, eigene Kundendaten (init mit user) schicken wir nicht.
 * Einwilligung (Prüfung 6.12.2026): Es zählt nur eine Zustimmung zum Bannertext, der die ChatGPT-Ads-Messung nennt (Stand 2, siehe
 * CONSENT_VERSION). Ältere Zustimmungen laden weiter Meta und Google, OpenAI erst nach einem neuen Klick, der Banner kommt dafür einmal neu.
 * Mit der Attrappe nicht prüfbar, deshalb vor dem Live-Gang im Test Pixel des Ads Managers (mit debug) nachsehen: kommen checkout_started
 * (src/pages/Shop.tsx) und lead_created im Rückfall-Formular (src/components/ProbetrainingFallback.tsx, für /probetraining und /hyrox) trotz
 * der folgenden Weiterleitung an? Dort wartet die Weiterleitung nur mit Google-Ads-Label und Lead ok auf das Senden an Google (bis etwa 1 s),
 * sonst geht sie direkt nach lead_created weiter. Kommt lead_created ohne diese Wartezeit nicht an, die Weiterleitung dort auch ohne Label kurz
 * verzögern. Ebenso offen: Schickt das SDK die volle Adresse mit (Gutscheincode in /weihnachten/danke?code= und
 * /gutschein/<code>)? Was nimmt die erweiterte Zuordnung aus Formularen (E-Mail des Beschenkten auf /weihnachten, /kuendigung)? Setzt es
 * __oppref und __obref wie beschrieben?
 */
import { consent, CONSENT_EVENT, REVOKE_EVENT, TRACKING_OFF_EVENT, trackingOff, revokedSince } from "./pixel";
import { testModeSilent } from "./testmode";
import { addressClean } from "./urlSecrets";

type OaiqFn = ((...args: unknown[]) => void) & { q?: unknown[] };
declare global { interface Window { oaiq?: OaiqFn } }

/** Pixel-ID aus dem Ads Manager (ads.openai.com, Conversions). Nur als Umgebungsvariable, nie im Repo. */
export const OAIQ_PIXEL_ID = (import.meta.env.VITE_OPENAI_PIXEL_ID || "").trim();
/* SDK-Logs in der Browser-Konsole nur zum Testen: VITE_OPENAI_PIXEL_DEBUG=1 beim Build. In Produktion nicht gesetzt, also aus. */
const DEBUG = (import.meta.env.VITE_OPENAI_PIXEL_DEBUG || "").trim() === "1";
const SDK = "https://bzrcdn.openai.com/sdk/oaiq.min.js";

/** Gesetzt und kein Platzhalter wie XXXX oder <YOUR-PIXEL-ID>. */
export function oaiqConfigured() { return OAIQ_PIXEL_ID.length > 0 && !/^[x-]+$/i.test(OAIQ_PIXEL_ID) && !/[<>\s"']/.test(OAIQ_PIXEL_ID); }

/* Stand des Bannertextes, zu dem die gespeicherte Wahl gehört (localStorage, neben skill-cgn-cookie-consent aus src/lib/pixel.ts).
   "2": Text nennt die ChatGPT-Ads-Messung (ab diesem Release). Bis dahin nannte er nur Meta-Pixel und Werbemessung, eine Zustimmung von damals
   nennt OpenAI also nicht. Ob sie trotzdem reicht, entscheidet der Anwalt. Wenn ja: oaiqConsent nur noch consent() === "accepted" prüfen lassen
   und oaiqNeedsConsent false liefern lassen, dann gilt die alte Zustimmung auch für OpenAI und der Banner kommt nicht neu. */
export const CONSENT_VERSION_KEY = "skill-cgn-consent-version";
/* Google Ads (src/lib/gads.ts GADS_BANNERSTAND) hängt am selben Stand: Nennt ein neuer Bannertext Google, hier eins höher und dort derselbe Wert. */
export const CONSENT_VERSION = "2";
/** Wahl im Banner mit dem aktuellen Text merken. CookieConsent ruft es bei jedem Klick nach setConsent auf (Grund steht dort). */
export function markConsentVersion() { try { localStorage.setItem(CONSENT_VERSION_KEY, CONSENT_VERSION); } catch { /* Speicher gesperrt: dann auch keine Zustimmung für OpenAI */ } }
/** Stand des Bannertextes zur gespeicherten Wahl, leer ohne oder bei gesperrtem Speicher. */
export function consentVersion() { try { return localStorage.getItem(CONSENT_VERSION_KEY) || ""; } catch { return ""; } }
function consentVersionCurrent() { return consentVersion() === CONSENT_VERSION; }
/** Zustimmung, die für OpenAI gilt: "Marketing akzeptieren" zum aktuellen Bannertext. */
function oaiqConsent() { return consent() === "accepted" && consentVersionCurrent(); }
/** Gespeicherte Zustimmung von vor der ChatGPT-Ads-Messung und eine Pixel-ID ist gesetzt: Banner noch einmal zeigen. */
export function oaiqNeedsConsent() { return typeof window !== "undefined" && oaiqConfigured() && consent() === "accepted" && !consentVersionCurrent(); }

/* oppref (Klick-Kennung einer ChatGPT-Anzeige) liest das SDK beim Start aus der Adresse. Es startet erst nach der Zustimmung. Wer vorher in
   der App die Seite wechselt, hat ihn dann nicht mehr in der Adresse, weil die Links der App die Query nicht mitnehmen. Deshalb beim Laden der
   Seite nur im Arbeitsspeicher merken (nichts im Browser speichern, nichts senden) und direkt vor dem Einfügen des SDK wieder an die Adresse
   hängen, wie src/lib/cleanAddress.ts die Adresse mit replaceState ändert. Ein Wechsel mit ganzem Neuladen der Seite verliert ihn weiterhin. Ein Widerruf
   vergisst ihn (REVOKE_EVENT unten), wie src/lib/events.ts Klick-IDs und Quelle, danach zählt nur noch die aktuelle Adresse. Einen Widerruf,
   den diese Seite verpasst hat (Zurück-Speicher, angehaltener Tab), holt src/lib/pixel.ts beim storage-Ereignis der Wahl nach. Das Ereignis
   eines anderen Schlüssels (unten), etwa des Widerrufs-Merkers selbst, kann aber vorher kommen und das SDK laden: restoreOppref prüft deshalb
   selbst den Zeitpunkt des letzten Widerrufs gegen den der Landung (revokedSince, src/lib/pixel.ts). */
const landingAt = Date.now();
let landingOppref = (() => {
  if (typeof window === "undefined") return "";
  try { const v = new URLSearchParams(window.location.search).get("oppref") || ""; return v.length <= 512 ? v : ""; } catch { return ""; }
})();
function restoreOppref() {
  if (!landingOppref) return;
  if (revokedSince(landingAt)) { landingOppref = ""; return; }
  try {
    const u = new URL(window.location.href);
    if (u.searchParams.get("oppref")) return;
    u.searchParams.set("oppref", landingOppref);
    window.history.replaceState(window.history.state, "", u.pathname + u.search + u.hash);
  } catch { /* Adresse nicht änderbar: SDK startet ohne oppref */ }
}

let loaded = false;  // Skript angefordert, init gelaufen
let granted = false; // zuletzt consent true an das Pixel gegeben
/* Intern: OpenAI ist eben bereit geworden (geladen oder nach einem Widerruf wieder freigegeben). oaiqAfterConsent wartet darauf, denn die
   Zustimmung für OpenAI kann ohne CONSENT_EVENT gültig werden: neuer Bannertext-Stand aus einem anderen Tab bei schon gespeicherter
   Zustimmung, Rückkehr aus dem Zurück-Speicher. */
const READY_EVENT = "skill:oaiq-ready";

function call(...args: unknown[]) { window.oaiq?.(...args); }
/* Widerruf an das Pixel. Ist das SDK noch nicht geladen, stehen die Befehle noch in der Warteschlange des Snippets (window.oaiq.q), und das SDK
   arbeitet sie beim Laden der Reihe nach ab: page_viewed und andere Ereignisse gingen dann noch vor consent false raus. Deshalb die Ereignisse
   (measure) vorher aus der Warteschlange nehmen. consent und init bleiben, eine erneute Zustimmung gibt consent true. */
function revokeOaiq() {
  try { const q = window.oaiq?.q; if (Array.isArray(q)) { const keep = q.filter(a => (a as ArrayLike<unknown>)[0] !== "measure"); q.splice(0, q.length, ...keep); } } catch {}
  call("consent", false); granted = false;
}

/** Pixel an die gespeicherte Wahl anpassen. Zustimmung zum aktuellen Bannertext: laden (beim ersten Mal mit page_viewed) oder nach einem
 *  Widerruf wieder freigeben. Sonst: Widerruf, falls geladen. Aufruf beim Start (gespeicherte Wahl), nach jedem Klick im Banner und bei einer
 *  Wahl in einem anderen Tab (unten). Kassen-Tab /vor-ort und Studio-Geräte (trackingOff in src/lib/pixel.ts): wie ohne Zustimmung. */
export function syncOaiq() {
  if (typeof window === "undefined" || !oaiqConfigured()) return;
  /* Steht noch ein Schlüssel oder Code in der Adresse (nicht änderbar, src/lib/urlSecrets.ts), startet das Pixel nicht */
  if (oaiqConsent() && !trackingOff() && addressClean()) {
    if (!loaded) load();
    else if (!granted) { call("consent", true); granted = true; }
    else return;
    window.dispatchEvent(new Event(READY_EVENT));
  } else if (loaded && granted) revokeOaiq();
}

function load() {
  loaded = true; granted = true;
  /* Wie das offizielle Snippet: Warteschlange anlegen, SDK asynchron vor das erste Skript setzen. Das SDK arbeitet die Warteschlange ab. */
  if (!window.oaiq) {
    restoreOppref();
    const q = function () { q.q!.push(arguments); } as OaiqFn;
    q.q = [];
    window.oaiq = q;
    const js = document.createElement("script");
    js.async = true; js.src = SDK;
    const first = document.getElementsByTagName("script")[0];
    if (first?.parentNode) first.parentNode.insertBefore(js, first); else document.head.appendChild(js);
  }
  call("consent", true);
  call("init", DEBUG ? { pixelId: OAIQ_PIXEL_ID, debug: true } : { pixelId: OAIQ_PIXEL_ID });
  pageView(window.location.pathname, true);
}
/* Wahl in einem anderen Tab und Rückkehr aus dem Zurück-Speicher: src/lib/pixel.ts wendet sie hier an und meldet CONSENT_EVENT, ein neuer
   Bannertext-Stand kommt als storage-Ereignis, ebenso das Studio-Kennzeichen (TRACKING_OFF_EVENT). Alles hier nachziehen, auch wenn das Pixel
   noch nicht geladen ist. Bei der Rückkehr aus dem Zurück-Speicher selbst nachsehen: Ein neuer Bannertext-Stand aus der Zwischenzeit kommt
   dann weder als storage-Ereignis noch als CONSENT_EVENT an. Sonst fehlte order_created auf der Dankeseite (oaiqAfterConsent wartet auf
   READY_EVENT). Nach einem Klick im Banner dieses Tabs ruft CookieConsent syncOaiq zusätzlich auf, doppelt schadet nicht. */
if (typeof window !== "undefined") {
  /* Widerruf, auch ein nachgeholter (syncStored in src/lib/pixel.ts): dem Pixel consent false geben wie in einem offenen Tab, auch wenn schon
     wieder eine neue Zustimmung im Speicher steht. Die gibt syncOaiq gleich danach mit consent true weiter (CONSENT_EVENT). */
  window.addEventListener(REVOKE_EVENT, () => { landingOppref = ""; if (loaded && granted) revokeOaiq(); });
  window.addEventListener(CONSENT_EVENT, () => syncOaiq());
  window.addEventListener(TRACKING_OFF_EVENT, () => syncOaiq());
  window.addEventListener("storage", () => syncOaiq());
  window.addEventListener("pageshow", (e) => { if ((e as PageTransitionEvent).persisted) syncOaiq(); });
}

/** Bereit zum Senden: geladen, freigegeben und die Zustimmung steht noch im Browser. */
export function oaiqReady() { return typeof window !== "undefined" && loaded && granted && oaiqConsent() && !trackingOff(); }

/* Ereignisse und Felder nach https://developers.openai.com/ads/supported-events (Prüfdatum 15.12.2026). Die Seite selbst war aus der
   Arbeitsumgebung nicht erreichbar, geprüft am Wortlaut der Referenz im Repo openai/plugins (openai-ads-conversions, measurement-pixel.md
   und conversions-api.md, Stand 14.12.2026), die Live-Doku geht vor. subscription_created gehört zur Datenform plan_enrollment: type
   (Pflicht), plan_id (eigene Kennung), amount in der kleinsten Einheit (Cent), currency (Pflicht mit amount), contents. Für den Abschluss
   GYM 29 auf /gym29/danke (Auftrag Boris vom 15.12.2026, B-D8). content_type "plan" (Beispiele der Doku: product, plan, page) für
   checkout_started auf /gym29. */
export type OaiqEvent = "page_viewed" | "lead_created" | "appointment_scheduled" | "checkout_started" | "order_created" | "subscription_created";
interface OaiqItem { id: string; name: string; content_type: "page" | "product" | "plan"; quantity?: number; amount?: number; currency?: "EUR" }
export type OaiqData =
  | { type: "contents"; amount?: number; currency?: "EUR"; contents?: OaiqItem[] }
  | { type: "customer_action"; amount?: number; currency?: "EUR" }
  | { type: "plan_enrollment"; plan_id?: string; amount?: number; currency?: "EUR"; contents?: OaiqItem[] };

/** Ereignis senden: nur nach Zustimmung und außerhalb des Testmodus, sonst verworfen (nichts wird gemerkt). event_id im 4. Argument. */
export function oaiqMeasure(event: OaiqEvent, data: OaiqData, options?: { event_id: string }): boolean {
  if (!oaiqReady() || testModeSilent()) return false;
  if (options) call("measure", event, data, options); else call("measure", event, data);
  return true;
}

/** Einmal je Sitzung (sessionStorage, eigenes Präfix "skill-oaiq-"). Der Schlüssel wird erst beim wirklichen Senden gesetzt. */
export function oaiqMeasureOnce(key: string, event: OaiqEvent, data: OaiqData, options?: { event_id: string }): boolean {
  if (!oaiqReady() || testModeSilent()) return false;
  const k = "skill-oaiq-" + key;
  try { if (sessionStorage.getItem(k)) return false; sessionStorage.setItem(k, "1"); } catch { /* Speicher gesperrt: wie beim Meta-Pixel trotzdem senden */ }
  return oaiqMeasure(event, data, options);
}

/** Pfad für page_viewed: ohne Query und ohne Personenbezug. /s/<vorname-nummer> wird /s, /gutschein/<code> wird /gutschein. */
export function oaiqPagePath(pathname: string): string {
  const p = String(pathname || "/").replace(/\/+$/, "") || "/";
  if (/^\/s\//i.test(p)) return "/s";
  if (/^\/gutschein\//i.test(p)) return "/gutschein";
  return p.slice(0, 100);
}
let lastPage = ""; // Pfad des letzten page_viewed, gesendet oder verworfen (ohne Zustimmung, Testmodus)
function pageView(pathname: string, initial: boolean) {
  const id = oaiqPagePath(pathname);
  /* Weiterleitung im Browser (src/components/DateRedirect.tsx, etwa /memberships): load() meldet beim Start schon das Ziel, der Seitenwechsel
     in src/App.tsx gleich danach denselben Pfad noch einmal. Derselbe Pfad direkt hintereinander zählt deshalb nur einmal. Der erste nach dem
     Laden des Pixels (load) geht immer raus, auch wenn vor der Zustimmung schon dieser Pfad verworfen wurde. */
  if (!initial && id === lastPage) return false;
  lastPage = id;
  return oaiqMeasure("page_viewed", { type: "contents", contents: [{ id, name: id, content_type: "page" }] });
}
/** page_viewed beim Seitenwechsel in der App (src/App.tsx). */
export function oaiqPageView(pathname: string) { return pageView(pathname, false); }

/** Ein Produkt mit Menge 1: Event-Betrag und Stückpreis in Cent, EUR. */
export function oaiqProduct(id: string, name: string, cents: number): OaiqData {
  const amount = Math.round(cents);
  return { type: "contents", amount, currency: "EUR", contents: [{ id, name, content_type: "product", quantity: 1, amount, currency: "EUR" }] };
}
/** Ein Tarif mit Menge 1 (checkout_started auf /gym29): Monatsbeitrag in Cent, EUR, content_type "plan". Ohne Preis ohne Betrag, nie ein
 *  Ersatzbetrag. */
export function oaiqPlan(id: string, name: string, cents?: number): OaiqData {
  if (cents === undefined || !Number.isFinite(cents) || cents <= 0) return { type: "contents", contents: [{ id, name, content_type: "plan", quantity: 1 }] };
  const amount = Math.round(cents);
  return { type: "contents", amount, currency: "EUR", contents: [{ id, name, content_type: "plan", quantity: 1, amount, currency: "EUR" }] };
}
/** Bezahltes Abo beginnt (subscription_created, Datenform plan_enrollment): eigene Kennung des Tarifs, Monatsbeitrag in Cent, EUR. */
export function oaiqEnrollment(planId: string, cents: number): OaiqData {
  return { type: "plan_enrollment", plan_id: planId, amount: Math.round(cents), currency: "EUR" };
}

/** Wie afterConsent in src/lib/pixel.ts, nur für dieses Pixel: send läuft sofort bei gespeicherter Zustimmung (zum aktuellen Bannertext), nach
 *  dem Klick auf "Marketing akzeptieren" auf dieser Seite oder sobald OpenAI hier anders bereit wird (READY_EVENT: Zustimmung oder neuer
 *  Bannertext-Stand aus einem anderen Tab, Rückkehr aus dem Zurück-Speicher), sobald das Pixel bereit ist (bis 6 s), höchstens einmal. Ohne ID
 *  passiert nichts. Rückgabe zum Aufräumen (useEffect). */
export function oaiqAfterConsent(send: () => void): () => void {
  if (typeof window === "undefined" || !oaiqConfigured()) return () => {};
  let fired = false, stopped = false, timer = 0;
  const fire = () => {
    if (fired || stopped) return; fired = true;
    let tries = 0;
    /* Nach 6 s ohne bereites Pixel wieder offen: Eine spätere Zustimmung (READY_EVENT) sendet dann noch, gesendet wird trotzdem höchstens einmal */
    const go = () => { if (stopped) return; if (oaiqReady()) send(); else if (++tries < 20) timer = window.setTimeout(go, 300); else fired = false; };
    go();
  };
  const later = () => { if (fired || stopped) return; window.clearTimeout(timer); timer = window.setTimeout(fire, 300); };
  /* Alte Zustimmung (oaiqNeedsConsent): noch nicht, erst mit dem neuen Klick im Banner (hier oder in einem anderen Tab) */
  if (oaiqConsent()) fire();
  const onConsent = (e: Event) => { if ((e as CustomEvent).detail === "accepted") later(); };
  window.addEventListener(CONSENT_EVENT, onConsent);
  window.addEventListener(READY_EVENT, later);
  return () => { stopped = true; window.clearTimeout(timer); window.removeEventListener(CONSENT_EVENT, onConsent); window.removeEventListener(READY_EVENT, later); };
}
