/* Google Ads Conversion-Messung mit Consent Mode v2 im Basis-Modus: Das Google Tag lädt erst nach "Marketing akzeptieren".
   EINGESCHALTET seit 20.12.2026 (GADS_BANNERSTAND unten = 3, Auftrag Boris, Anwalt hat laut Boris zugestimmt): zusammen mit dem Bannertext
   und dem Abschnitt 4a der Datenschutzerklärung, die Google Ads nennen. Wäre GADS_BANNERSTAND leer, lüde das Tag nie, auch nicht mit
   Zustimmung, und weder Conversion noch Ereignis ginge an Google.
   Ohne Zustimmung (keine Wahl oder "Nur notwendige") gibt es kein Skript von googletagmanager.com, keinen gtag-Befehl und keine Anfrage an
   Google, auf jeder Seite, auch beim Seitenwechsel in der App und im Testmodus. Mit Zustimmung (Klick im Banner, gespeichert beim Laden, aus
   einem anderen Tab oder nach der Rückkehr aus dem Zurück-Speicher, beides über CONSENT_EVENT aus src/lib/pixel.ts) lädt es genau einmal: erst
   consent default denied, gleich danach consent update granted für ad_storage, ad_user_data und ad_personalization (analytics_storage bleibt
   denied), dann js und config. Kein url_passthrough.
   Nur mit geräumter Seitenadresse (addressClean, src/lib/urlSecrets.ts), wie Meta-Pixel und OpenAI-Pixel: Schlüssel und Codes nimmt
   src/lib/cleanAddress.ts beim Laden heraus. Steht noch einer drin (Adresse nicht änderbar), lädt das Tag in diesem Dokument nicht, auch nicht
   nach einer Zustimmung. Kaufkennungen (transaction_id) bekommt Google nur pseudonym (trackerId, src/lib/trackerId.ts).
   Widerruf (in diesem oder einem anderen Tab, auch nachgeholt nach der Rückkehr aus dem Zurück-Speicher, REVOKE_EVENT): consent update denied,
   die Werbe-Cookies löscht src/lib/pixel.ts. Danach erreicht in diesem Dokument kein gtag-Befehl mehr Google (stopGads): window.gtag verwirft
   alles, window.dataLayer ist neu und leer, die eigenen Aufrufe hier, in src/lib/events.ts und im WhatsApp-Knopf prüfen gadsLive. Eine erneute
   Zustimmung im selben Dokument lädt das Tag deshalb erst beim nächsten Laden wieder. Nach dem Neuladen ohne Zustimmung lädt es nicht.
   IDs aus .env: VITE_GADS_ID (AW-XXXXXXXXX), VITE_GADS_LABEL (Aktion "Kauf") und VITE_GADS_LABEL_PROBETRAINING (Aktion "Probetraining
   Anfrage", steht in Netlify bzw. für den Deploy von Hand in .env.production.local, siehe .env.example). Solange Platzhalter oder leer,
   passiert nichts, für jede Aktion einzeln.
   Zwei Aktionen, beide nur mit Zustimmung: "Kauf" (gadsPurchase) am echten Erfolgspunkt mit Wert. "Probetraining Anfrage" (gadsLead,
   Kategorie Lead-Formular, eine Conversion pro Klick) nach einem erfolgreichen Probetraining-Lead: Kalender-Buchung und Wunschtermin
   (src/components/ProbetrainingBooking.tsx, auch Startmonat), Rückfall-Formular nur, wenn Magicline rechtzeitig mit ok antwortet
   (src/components/ProbetrainingFallback.tsx). ok heißt dort wie in createLead auch 409 (Person schon in Magicline), das zählt bewusst,
   Begründung in ProbetrainingFallback. Die Weiterleitung zu Google wartet dann aufs Senden, höchstens etwa 1 s. Nie bei Onboarding und
   Personal Training, nie im Testmodus (Netlify-Vorschauen, lokal mit Flag, siehe gadsLead). Ohne Wert im Code, siehe gadsLead.
   Zustimmung erst nach dem Erfolgspunkt: "Kauf" wartet darauf, solange die Dankeseite offen ist (wie afterConsent für Meta Purchase und
   oaiqAfterConsent für OpenAI order_created), und geht beim Erteilen auf dieser Seite einmal raus. Nach dem Verlassen der Seite (Aufräumen im
   useEffect) nicht mehr. "Probetraining Anfrage" zählt dagegen nur im Moment der Anfrage, wie Meta Lead und OpenAI lead_created: Ohne
   Zustimmung in dem Moment geht nichts raus, auch nicht nachträglich.
   Erweiterte Conversions (E-Mail und Telefon, normalisiert in src/lib/userdata.ts) sind vorbereitet, aber aus: ENHANCED_CONVERSIONS.
   Kassen-Tab /vor-ort und Studio-Geräte (trackingOff in src/lib/pixel.ts): Das Tag lädt dort nie, auch nicht mit gespeicherter Zustimmung, und
   es gibt keine Conversion. Wird ein Tab mit geladenem Tag zum Studio-Gerät (TRACKING_OFF_EVENT), stoppt es wie beim Widerruf. Ohne
   Zustimmung wird das Studio-Kennzeichen dafür nicht gelesen, das Tag lädt dann ohnehin nicht. */
import { consent, CONSENT_EVENT, REVOKE_EVENT, TRACKING_OFF_EVENT, marketingAllowed, trackingOff, adFreePath } from "./pixel";
import { consentVersion } from "./oaiq";
import { testModeActive, testModeSilent } from "./testmode";
import { addressClean } from "./urlSecrets";
import { normEmail, normPhone } from "./userdata";

declare global { interface Window { dataLayer?: any[]; gtag?: (...args: any[]) => void } }

const PLACEHOLDER = /X{4,}/i;

/* Konto und Aktion "Kauf" des Google-Ads-Kontos von SKILL CGN (189-243-0344, angelegt 18.09.2026). Beide Werte stehen ohnehin im Quelltext
   jeder Seite, die das Tag lädt, sie sind keine Geheimnisse. Sie gelten, solange die Netlify-Variablen leer sind, eine gesetzte Variable
   geht vor (Boris 20.12.2026). Die Aktion "Probetraining Anfrage" hat noch kein Label, sie bleibt aus. */
const DEFAULT_GADS_ID = "AW-18459895304", DEFAULT_GADS_LABEL = "cXO3CMLmq_wcEIjMruJE";
export const GADS_ID = (import.meta.env.VITE_GADS_ID || "").trim() || DEFAULT_GADS_ID;
export const GADS_LABEL = (import.meta.env.VITE_GADS_LABEL || "").trim() || DEFAULT_GADS_LABEL;
/* Label einer Aktion: der Teil nach dem Schrägstrich in send_to (Buchstaben, Ziffern, - und _). Steht das ganze send_to in der Variable
   (AW-18459895304/abc…), gilt der Teil nach dem Schrägstrich, wenn die Konto-ID davor genau VITE_GADS_ID ist. Leerzeichen am Rand fallen weg.
   Platzhalter oder anderes zählt als leer. Dieselbe Regel prüft scripts/check-deploy-env.mjs vor dem Deploy von Hand. */
const cleanLabel = (v?: string) => {
  const parts = (v || "").split("/").map(x => x.trim());
  const s = parts.length === 1 ? parts[0] : parts.length === 2 && parts[0] === GADS_ID ? parts[1] : "";
  /* Verwechslungen aus Google Ads abfangen: Conversion-ID oder Konto-ID statt Label (nur Ziffern, AW-…) und das Label der Aktion Kauf.
     Sonst gingen Probetraining-Anfragen still verloren oder zählten als Kauf. Gleiche Regel in scripts/check-deploy-env.mjs. */
  if (/^(AW-)?\d+$/i.test(s) || (GADS_LABEL && s === GADS_LABEL)) return "";
  return s && !PLACEHOLDER.test(s) && /^[\w-]+$/.test(s) ? s : "";
};
/** Label der Aktion "Probetraining Anfrage". Leer, solange nicht gesetzt oder Platzhalter: dann feuert gadsLead nicht. */
export const GADS_LABEL_PROBETRAINING = cleanLabel(import.meta.env.VITE_GADS_LABEL_PROBETRAINING);

/* Erweiterte Conversions (E-Mail und Telefon an Google, nur mit Marketing-Zustimmung). Erst einschalten, wenn die Datenschutzerklärung einen
   Abschnitt zu Google Ads und erweiterten Conversions hat und Boris mit seinem Anwalt zugestimmt hat, beides im selben Commit.
   Solange aus, setzt der Code keine Nutzerdaten und das Tag erlaubt keine erweiterten Conversions (allow_enhanced_conversions in loadGads).
   Die Einstellung in Google Ads (Conversions, erweiterte Conversions) erst dann ebenfalls einschalten. */
export const ENHANCED_CONVERSIONS: boolean = false;

/* Stand des Bannertextes (CONSENT_VERSION in src/lib/oaiq.ts), der Google Ads nennt. Leer: keiner, das Tag bleibt aus.
   Einschalten nur zusammen mit dem freigegebenen Bannertext, der Google Ads nennt (src/components/CookieConsent.tsx), und dem Abschnitt in der
   Datenschutzerklärung (src/pages/Datenschutz.tsx), alles im selben Commit: CONSENT_VERSION in src/lib/oaiq.ts eins höher setzen und denselben
   Wert hier eintragen. Dann gilt nur eine Zustimmung zu genau diesem Text, ältere laden das Tag nicht, und der Banner kommt dafür einmal neu
   (gadsNeedsConsent). npm run test:messung prüft beides: aus, solange der Banner Google nicht nennt, und mit Wert nur zu diesem Stand. */
export const GADS_BANNERSTAND: string = "3";

export function gadsConfigured() { return /^AW-\d+$/.test(GADS_ID) && !PLACEHOLDER.test(GADS_ID); }
/** Zustimmung, die für Google gilt: "Marketing akzeptieren" zum Bannertext GADS_BANNERSTAND, und sie gilt hier (marketingAllowed: nicht im
 *  Kassen-Tab, nicht auf dem Studio-Gerät, und keine werbefreie Seite, adFreePath in src/lib/pixel.ts). Solange GADS_BANNERSTAND leer ist, nie.
 *  Damit lädt das Tag auf werbefreien Seiten nicht, und weder Ereignis noch Conversion geht dort an Google. */
function gadsConsent() { return GADS_BANNERSTAND !== "" && consentVersion() === GADS_BANNERSTAND && marketingAllowed() && !adFreePath(); }
/** Gespeicherte Zustimmung zu einem älteren Bannertext, Google eingeschaltet und eingerichtet: Banner noch einmal zeigen (CookieConsent). */
export function gadsNeedsConsent() { return typeof window !== "undefined" && GADS_BANNERSTAND !== "" && gadsConfigured() && consent() === "accepted" && consentVersion() !== GADS_BANNERSTAND; }
function labelConfigured() { return GADS_LABEL.length > 0 && !PLACEHOLDER.test(GADS_LABEL); }

/* loaded: Tag in diesem Dokument geladen. stopped: danach widerrufen oder Studio-Gerät geworden, bis zum nächsten Laden kommt nichts mehr. */
let loaded = false;
let stopped = false;
const GRANTED = { ad_storage: "granted", ad_user_data: "granted", ad_personalization: "granted", analytics_storage: "denied" } as const;
const DENIED = { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "denied" } as const;

/** Google-Tag in diesem Dokument eingefügt (src/lib/adFree.ts), auch nach einem Widerruf. */
export function gadsLoaded() { return loaded; }
/** Tag geladen, nicht gestoppt und die Zustimmung gilt hier (gadsConsent: zum Bannertext GADS_BANNERSTAND, nicht im Kassen-Tab, nicht auf
 *  dem Studio-Gerät). Nur dann bekommt Google eigene Befehle, auch Klick-Ereignisse (src/lib/events.ts) und den WhatsApp-Knopf. */
export function gadsLive() { return typeof window !== "undefined" && loaded && !stopped && !!window.gtag && gadsConsent(); }

/* Seitenadresse für Google ohne die Klick-Kennungen anderer Plattformen (fbclid für Meta, oppref für OpenAI, msclkid, ttclid). gclid, wbraid,
   gbraid und utm_* bleiben, Schlüssel und Codes sind schon heraus (addressClean). Vor jedem Befehl, der einen Treffer auslöst (config, event),
   neu gesetzt, denn die Adresse ändert sich beim Seitenwechsel in der App. */
const FOREIGN_CLICK_IDS = ["fbclid", "oppref", "msclkid", "ttclid"];
export function gadsPageLocation(href: string = window.location.href): string {
  try { const u = new URL(href); for (const k of FOREIGN_CLICK_IDS) u.searchParams.delete(k); u.hash = ""; return u.toString(); }
  catch { return window.location.origin + window.location.pathname; }
}

/* Nur mit Zustimmung, nur mit geräumter Adresse (siehe oben) und höchstens einmal je Dokument. Standard denied vor allem anderen, dann sofort
   update granted: Google wertet so nur ab der Zustimmung, die hier schon vorliegt. analytics_storage bleibt denied (kein Google Analytics). */
function loadGads() {
  if (loaded || stopped || typeof window === "undefined" || !gadsConfigured() || !gadsConsent() || !addressClean()) return;
  loaded = true;
  window.dataLayer = window.dataLayer || [];
  const push = function (..._args: unknown[]) { window.dataLayer!.push(arguments); };
  window.gtag = function () { if (arguments[0] === "config" || arguments[0] === "event") push("set", { page_location: gadsPageLocation() }); window.dataLayer!.push(arguments); };
  window.gtag("consent", "default", DENIED);
  window.gtag("consent", "update", GRANTED);
  window.gtag("js", new Date());
  /* Testmodus auf den Tarif-Formularen und der Dankeseite (src/lib/testmode.ts): ohne den automatischen Seitenaufruf, in Produktion wie bisher */
  window.gtag("config", GADS_ID, { allow_enhanced_conversions: ENHANCED_CONVERSIONS, ...(testModeSilent() ? { send_page_view: false } : {}) });
  const s = document.createElement("script");
  s.async = true; s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GADS_ID)}`;
  document.head.appendChild(s);
}

/* Widerruf oder Studio-Gerät: Google auf denied, danach verwirft window.gtag jeden Befehl. Die Warteschlange wird ersetzt, nicht geleert: Lädt
   gtag.js erst danach, findet es nichts mehr vor, und nichts aus der Zeit vor dem Widerruf geht noch raus. ads_data_redaction zur Sicherheit
   für Treffer, die gtag.js schon unterwegs hat. Wartende Käufe (gadsPurchase) verfallen. */
function stopGads() {
  if (!loaded || stopped) return;
  stopped = true;
  pending.clear();
  try { window.gtag?.("set", "ads_data_redaction", true); window.gtag?.("consent", "update", DENIED); } catch {}
  window.gtag = () => {};
  window.dataLayer = [];
}
/** Vor dem Neuladen für eine werbefreie Seite und bei gesperrtem Speicher ohne Neuladen (silenceForReload in src/lib/adFree.ts): wie stopGads
 *  gtag und dataLayer ersetzen und wartende Käufe verwerfen, aber ohne consent update. Das Update wäre selbst ein Befehl, den gtag.js mit der
 *  Adresse des Augenblicks weitergeben kann, und die ist dann oft schon die der werbefreien Seite. Bis zum nächsten Laden kommt nichts mehr.
 *  Käufe, die gtag.js noch nicht bestätigt hat (unconfirmed unten), verwirft das mit dem dataLayer, ihre Sperre im sessionStorage fällt
 *  deshalb wieder weg: Ein späterer Besuch ihrer Dankeseite in diesem Tab meldet sie erneut, Google zählt dieselbe transaction_id einmal. */
export function silenceGads() {
  if (!loaded || stopped) return;
  stopped = true;
  pending.clear();
  for (const k of unconfirmed) { try { sessionStorage.removeItem(k); } catch { /* gesperrt */ } }
  unconfirmed.clear();
  window.gtag = () => {};
  window.dataLayer = [];
}

type Purchase = { value?: number; currency?: string; transactionId?: string };
/* Gemeldete Käufe dieses Dokuments. Mit Zustimmung (marketingAllowed, also nie auf dem Studio-Gerät) steht die Sperre zusätzlich im
   sessionStorage (§ 25 TDDDG), damit ein Neuladen nichts doppelt zählt. Google zählt dieselbe transaction_id je Aktion ohnehin nur einmal. */
const convMemo = new Set<string>();
/* Käufe, die auf die Zustimmung warten, solange ihre Dankeseite offen ist */
const pending = new Map<number, { key: string; p: Purchase }>();
/* Gemeldete Käufe, deren Treffer gtag.js noch nicht bestätigt hat (event_callback): Lädt gtag.js langsam, stehen sie bis dahin nur im
   dataLayer (silenceGads oben) */
const unconfirmed = new Set<string>();
let pendingSeq = 0;
/* Zustimmung auf einem Studio-Gerät oder im Kassen-Tab: keine Conversion (siehe oben) */
const studioWithConsent = () => consent() === "accepted" && trackingOff();

/* "sent": eben gemeldet. "never": nie mehr in diesem Dokument (schon gemeldet, Sperre, Testmodus, Studio-Gerät, gestoppt). "later": wartet auf
   die Zustimmung. Ohne Zustimmung wird weder das Studio-Kennzeichen (trackingOff) noch der sessionStorage gelesen. */
function sendPurchase(key: string, p: Purchase): "sent" | "never" | "later" {
  /* Werbefreie Seite (adFreePath): keine Conversion, auch nicht später auf der nächsten Seite */
  if (stopped || convMemo.has(key) || testModeSilent() || adFreePath()) return "never";
  if (consent() !== "accepted") return "later";
  if (studioWithConsent()) return "never";
  if (!gadsLive()) return "later";
  try { if (sessionStorage.getItem(key)) { convMemo.add(key); return "never"; } sessionStorage.setItem(key, "1"); } catch {}
  convMemo.add(key);
  unconfirmed.add(key);
  window.gtag!("event", "conversion", { send_to: `${GADS_ID}/${GADS_LABEL}`, value: p.value, currency: p.currency || "EUR", transaction_id: p.transactionId, event_callback: () => { unconfirmed.delete(key); } });
  return "sent";
}

/** Conversion "Kauf" melden: am echten Erfolgspunkt (/danke mit Vertragsnummer, /shop/danke mit Stripe-Sitzung …). transaction_id sperrt
 *  Doppelzählung bei Reload (Sperre siehe convMemo). Nur mit Zustimmung: sofort, wenn sie schon gilt, sonst beim Erteilen auf dieser Seite
 *  (siehe oben), höchstens einmal je transaction_id. Rückgabe zum Aufräumen (useEffect): Danach wartet der Kauf nicht mehr. */
export function gadsPurchase(p: Purchase = {}): () => void {
  if (typeof window === "undefined" || !GADS_BANNERSTAND || !gadsConfigured() || !labelConfigured()) return () => {};
  const key = "skill-gads-conv-" + (p.transactionId || "last");
  if (sendPurchase(key, p) !== "later") return () => {};
  const id = ++pendingSeq;
  pending.set(id, { key, p });
  return () => { pending.delete(id); };
}
function flushPending() { for (const [id, x] of pending) if (sendPurchase(x.key, x.p) !== "later") pending.delete(id); }

/** Tag an die gespeicherte Wahl anpassen, wenn sie für Google gilt (gadsConsent): laden und wartende Käufe melden. Nach jedem Klick im Banner
 *  (CookieConsent, nach markConsentVersion: Erst dann steht der neue Bannertext-Stand im Speicher) und bei einem neuen Stand aus einem anderen
 *  Tab oder nach der Rückkehr aus dem Zurück-Speicher (initGads). Widerruf und Studio-Gerät laufen über die Ereignisse in initGads. */
export function syncGads() { if (typeof window !== "undefined" && gadsConsent()) { loadGads(); flushPending(); } }

/** Conversion "Probetraining Anfrage" melden, direkt nach einem erfolgreichen Probetraining-Lead und nur mit Zustimmung in diesem Moment
 *  (gadsLive, siehe oben). Jeder Aufruf bekommt eine eigene transaction_id. Eine eigene Sperre im Browser gibt es nicht und braucht es nicht:
 *  Die Formulare melden je Absenden höchstens einmal (ProbetrainingBooking über leadRef und phase, ProbetrainingFallback über den gesperrten
 *  Knopf), und die Aktion zählt in Google Ads ohnehin nur eine Conversion pro Klick.
 *  Kein value und keine currency: die Aktion nutzt in Google Ads immer ihren festen Standardwert (40 EUR), so steht der Wert an einer Stelle.
 *  Testmodus (testModeActive in src/lib/testmode.ts, nicht nur testModeSilent): in Netlify-Vorschauen und lokal mit Flag nie, auf jeder Seite.
 *  Sonst ginge ein Durchklicken von /probetraining oder /hyrox in einer Vorschau als echte Conversion an das Konto. Produktion bleibt unberührt.
 *  email und phone gehen nur mit ENHANCED_CONVERSIONS und Marketing-Zustimmung mit, als normalisierter Klartext (Google hasht selbst).
 *  opts.onSent läuft genau einmal: wenn Google den Treffer bestätigt (event_callback), spätestens nach timeoutMs (Standard 1000), sofort,
 *  wenn nichts gesendet wird (Rückgabe false, etwa ohne Zustimmung). Wirft selbst nicht, auch wenn gtag scheitert (dann false). */
export function gadsLead(p: { email?: string; phone?: string }, opts?: { onSent?: () => void; timeoutMs?: number }): boolean {
  let done = false;
  const finish = () => { if (done) return; done = true; opts?.onSent?.(); };
  if (!gadsLive() || !GADS_LABEL_PROBETRAINING || testModeActive()) { finish(); return false; }
  const id = "pt-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  try {
    if (ENHANCED_CONVERSIONS) {
      const email = normEmail(p.email), phone = normPhone(p.phone);
      if (email) window.gtag!("set", "user_data", { email, ...(phone ? { phone_number: phone } : {}) });
    }
    window.gtag!("event", "conversion", { send_to: `${GADS_ID}/${GADS_LABEL_PROBETRAINING}`, transaction_id: id, ...(opts?.onSent ? { event_callback: finish } : {}) });
  } catch { finish(); return false; }
  if (opts?.onSent) window.setTimeout(finish, opts.timeoutMs ?? 1000);
  return true;
}

/** Einmal beim Start aufrufen (src/main.tsx). */
export function initGads() {
  if (typeof window === "undefined") return;
  loadGads();
  window.addEventListener(CONSENT_EVENT, (e) => {
    /* Nur laden, wenn die Zustimmung auch gespeichert ist (oder bei gesperrtem Speicher im Arbeitsspeicher steht) und hier gilt
       (marketingAllowed liest consent() selbst). Doppelte Absicherung zum storage-Zuhörer in src/lib/pixel.ts, der nach der Rückkehr aus dem
       Zurück-Speicher alte Werte nachgeliefert bekommt. Kassen-Tab und Studio-Gerät: nie. */
    if ((e as CustomEvent).detail === "accepted" && marketingAllowed()) syncGads();
    else stopGads();
  });
  /* Neuer Bannertext-Stand aus einem anderen Tab (storage-Ereignis nach dem der Wahl) und Rückkehr aus dem Zurück-Speicher */
  window.addEventListener("storage", () => syncGads());
  window.addEventListener("pageshow", (e) => { if ((e as PageTransitionEvent).persisted) syncGads(); });
  /* Widerruf, auch ein nachgeholter (syncStored in src/lib/pixel.ts), selbst wenn schon wieder eine neue Zustimmung im Speicher steht */
  window.addEventListener(REVOKE_EVENT, stopGads);
  /* Browser ist eben Studio-Gerät geworden (/vor-ort in einem anderen Tab) oder kommt als solches aus dem Zurück-Speicher (src/lib/pixel.ts) */
  window.addEventListener(TRACKING_OFF_EVENT, stopGads);
}
