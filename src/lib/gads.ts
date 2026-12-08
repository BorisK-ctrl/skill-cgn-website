/* Google Ads Conversion-Messung mit Consent Mode v2.
   Das Google Tag lädt immer, aber mit Standard "denied" für alle vier Zustimmungsarten. Nach Cookie-Zustimmung "accepted" wird auf "granted"
   aktualisiert. Ohne Zustimmung schickt Google nur cookielose Pings (keine Cookies, keine Personalisierung), die Conversion wird modelliert.
   IDs aus .env: VITE_GADS_ID (AW-XXXXXXXXX), VITE_GADS_LABEL (Aktion "Kauf") und VITE_GADS_LABEL_PROBETRAINING (Aktion "Probetraining
   Anfrage", steht in Netlify bzw. für den Deploy von Hand in .env.production.local, siehe .env.example). Solange Platzhalter oder leer,
   passiert nichts, für jede Aktion einzeln.
   Zwei Aktionen: "Kauf" (gadsConversion) am echten Erfolgspunkt mit Wert. "Probetraining Anfrage" (gadsLead, Kategorie Lead-Formular, eine
   Conversion pro Klick) nach einem erfolgreichen Probetraining-Lead: Kalender-Buchung und Wunschtermin (src/components/ProbetrainingBooking.tsx,
   auch Startmonat), Rückfall-Formular nur, wenn Magicline rechtzeitig mit ok antwortet (src/components/ProbetrainingFallback.tsx). ok heißt
   dort wie in createLead auch 409 (Person schon in Magicline), das zählt bewusst, Begründung in ProbetrainingFallback. Die Weiterleitung zu
   Google wartet dann aufs Senden, höchstens etwa 1 s. Nie bei Onboarding und Personal Training, nie im Testmodus (Netlify-Vorschauen, lokal
   mit Flag, siehe gadsLead). Ohne Wert im Code, siehe gadsLead.
   Erweiterte Conversions (E-Mail und Telefon, normalisiert in src/lib/userdata.ts) sind vorbereitet, aber aus: ENHANCED_CONVERSIONS.
   Kassen-Tab /vor-ort und Studio-Geräte (trackingOff in src/lib/pixel.ts): Google bleibt auf abgelehnt, auch mit gespeicherter Zustimmung, und
   bekommt dort nach einer Zustimmung keine Conversion. Ohne Zustimmung gilt das Gerät wie jedes andere (Ping ohne Cookies), das
   Studio-Kennzeichen wird dafür nicht gelesen. */
import { consent, CONSENT_EVENT, TRACKING_OFF_EVENT, marketingAllowed, trackingOff } from "./pixel";
import { testModeActive, testModeSilent } from "./testmode";
import { normEmail, normPhone } from "./userdata";

declare global { interface Window { dataLayer?: any[]; gtag?: (...args: any[]) => void } }

const PLACEHOLDER = /X{4,}/i;

export const GADS_ID = (import.meta.env.VITE_GADS_ID || "").trim();
export const GADS_LABEL = (import.meta.env.VITE_GADS_LABEL || "").trim();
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

export function gadsConfigured() { return /^AW-\d+$/.test(GADS_ID) && !PLACEHOLDER.test(GADS_ID); }
function labelConfigured() { return GADS_LABEL.length > 0 && !PLACEHOLDER.test(GADS_LABEL); }

let loaded = false;
const GRANTED = { ad_storage: "granted", ad_user_data: "granted", ad_personalization: "granted", analytics_storage: "denied" } as const;
const DENIED = { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "denied" } as const;

export function loadGads() {
  if (loaded || typeof window === "undefined" || !gadsConfigured()) return;
  loaded = true;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer!.push(arguments); };
  /* Consent Mode v2: Standard vor dem Laden setzen; bei bereits erteilter Zustimmung direkt granted */
  window.gtag("consent", "default", { ...(marketingAllowed() ? GRANTED : DENIED), wait_for_update: 500 });
  window.gtag("set", "ads_data_redaction", true);
  window.gtag("set", "url_passthrough", true);
  window.gtag("js", new Date());
  /* Testmodus auf den Tarif-Formularen und der Dankeseite (src/lib/testmode.ts): ohne den automatischen Seitenaufruf, in Produktion wie bisher */
  window.gtag("config", GADS_ID, { allow_enhanced_conversions: ENHANCED_CONVERSIONS, ...(testModeSilent() ? { send_page_view: false } : {}) });
  const s = document.createElement("script");
  s.async = true; s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GADS_ID)}`;
  document.head.appendChild(s);
}
function updateConsent(v: "accepted" | "denied") { if (window.gtag) window.gtag("consent", "update", v === "accepted" && !trackingOff() ? GRANTED : DENIED); }
/* Zustimmung auf einem Studio-Gerät oder im Kassen-Tab: keine Conversion (siehe oben) */
const studioWithConsent = () => consent() === "accepted" && trackingOff();

/** Conversion "Kauf" melden: am echten Erfolgspunkt (/danke mit Vertragsnummer, /shop/danke mit Stripe-Sitzung). transaction_id sperrt Doppelzählung bei Reload.
 *  Die Sperre steht nur mit Cookie-Zustimmung (marketingAllowed, also nie auf dem Studio-Gerät) im sessionStorage (§ 25 TDDDG), sonst nur im
 *  Arbeitsspeicher. Kommt die Zustimmung erst danach, sichert initGads sie nach. Google zählt dieselbe transaction_id je Aktion ohnehin nur einmal. */
const convMemo = new Set<string>();
export function gadsConversion(p: { value?: number; currency?: string; transactionId?: string } = {}) {
  if (!loaded || !window.gtag || !labelConfigured() || testModeSilent() || studioWithConsent()) return false;
  const key = "skill-gads-conv-" + (p.transactionId || "last");
  if (convMemo.has(key)) return false;
  if (marketingAllowed()) { try { if (sessionStorage.getItem(key)) return false; sessionStorage.setItem(key, "1"); } catch {} }
  convMemo.add(key);
  window.gtag("event", "conversion", { send_to: `${GADS_ID}/${GADS_LABEL}`, value: p.value, currency: p.currency || "EUR", transaction_id: p.transactionId });
  return true;
}

/** Conversion "Probetraining Anfrage" melden, direkt nach einem erfolgreichen Probetraining-Lead. Jeder Aufruf bekommt eine eigene
 *  transaction_id. Eine eigene Sperre im Browser gibt es nicht und braucht es nicht: Die Formulare melden je Absenden höchstens einmal
 *  (ProbetrainingBooking über leadRef und phase, ProbetrainingFallback über den gesperrten Knopf), und die Aktion zählt in Google Ads
 *  ohnehin nur eine Conversion pro Klick.
 *  Kein value und keine currency: die Aktion nutzt in Google Ads immer ihren festen Standardwert (40 EUR), so steht der Wert an einer Stelle.
 *  Testmodus (testModeActive in src/lib/testmode.ts, nicht nur testModeSilent): in Netlify-Vorschauen und lokal mit Flag nie, auf jeder Seite.
 *  Sonst ginge ein Durchklicken von /probetraining oder /hyrox in einer Vorschau als echte Conversion an das Konto. Produktion bleibt unberührt.
 *  email und phone gehen nur mit ENHANCED_CONVERSIONS und Marketing-Zustimmung mit, als normalisierter Klartext (Google hasht selbst).
 *  opts.onSent läuft genau einmal: wenn Google den Treffer bestätigt (event_callback), spätestens nach timeoutMs (Standard 1000), sofort,
 *  wenn nichts gesendet wird (Rückgabe false). Wirft selbst nicht, auch wenn gtag scheitert (dann false). */
export function gadsLead(p: { email?: string; phone?: string }, opts?: { onSent?: () => void; timeoutMs?: number }): boolean {
  let done = false;
  const finish = () => { if (done) return; done = true; opts?.onSent?.(); };
  if (!loaded || !window.gtag || !gadsConfigured() || !GADS_LABEL_PROBETRAINING || testModeActive() || studioWithConsent()) { finish(); return false; }
  const id = "pt-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  try {
    if (ENHANCED_CONVERSIONS && marketingAllowed()) {
      const email = normEmail(p.email), phone = normPhone(p.phone);
      if (email) window.gtag("set", "user_data", { email, ...(phone ? { phone_number: phone } : {}) });
    }
    window.gtag("event", "conversion", { send_to: `${GADS_ID}/${GADS_LABEL_PROBETRAINING}`, transaction_id: id, ...(opts?.onSent ? { event_callback: finish } : {}) });
  } catch { finish(); return false; }
  if (opts?.onSent) window.setTimeout(finish, opts.timeoutMs ?? 1000);
  return true;
}

/** Einmal beim Start aufrufen. */
export function initGads() {
  if (typeof window === "undefined") return;
  loadGads();
  window.addEventListener(CONSENT_EVENT, (e) => {
    /* Nur granted, wenn die Zustimmung auch gespeichert ist (oder bei gesperrtem Speicher im Arbeitsspeicher steht, consent()). Doppelte
       Absicherung zum storage-Zuhörer in src/lib/pixel.ts, der nach der Rückkehr aus dem Zurück-Speicher alte Werte nachgeliefert bekommt. */
    const ok = (e as CustomEvent).detail === "accepted" && consent() === "accepted";
    updateConsent(ok ? "accepted" : "denied");
    /* Zustimmung erst nach dem Kauf (Dankeseite): Sperren aus dem Arbeitsspeicher sichern, sonst zählte ein Neuladen doppelt. Nicht im
       Kassen-Tab und nicht auf dem Studio-Gerät: Dort gilt die Zustimmung nicht für den Kunden, Google bleibt denied (updateConsent). */
    if (ok && marketingAllowed()) for (const k of convMemo) { try { sessionStorage.setItem(k, "1"); } catch {} }
  });
  /* Browser ist eben Studio-Gerät geworden (/vor-ort in einem anderen Tab) oder kommt als solches aus dem Zurück-Speicher (src/lib/pixel.ts) */
  window.addEventListener(TRACKING_OFF_EVENT, () => updateConsent("denied"));
}
