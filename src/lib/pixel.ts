import { PIXEL_ID } from "./magicline";
import { testModeSilent } from "./testmode";
import { studioDevice, STUDIO_KEY } from "./studio";
import { addressClean } from "./urlSecrets";
declare global { interface Window { fbq?: any; _fbq?: any } }
const KEY = "skill-cgn-cookie-consent";
/* Wahl auch im Arbeitsspeicher, falls der Browser-Speicher gesperrt ist (Cookies und Website-Daten blockiert): sonst stünde die Zustimmung
   nach dem Klick zwar für Google (CONSENT_EVENT), aber nicht für track und trackEvent fest. Gespeichert wird sie dann nicht, der Banner kommt
   beim nächsten Laden wieder. */
type Choice = "accepted" | "denied";
let consentMemo: Choice | null = null;
export function consent(): Choice | null { try { return (localStorage.getItem(KEY) as any) ?? consentMemo; } catch { return consentMemo; } }
export const CONSENT_EVENT = "skill:consent-changed";
/** Nur beim Widerruf einer erteilten Zustimmung (in diesem oder einem anderen Tab): src/lib/events.ts vergisst Klick-IDs und UTM dann auch im Arbeitsspeicher. */
export const REVOKE_EVENT = "skill:marketing-revoked";
export const OPEN_COOKIE_SETTINGS_EVENT = "skill:open-cookie-settings";
/** Mit gespeicherter Zustimmung ist dieser Browser eben Studio-Gerät geworden oder kommt als solches aus dem Zurück-Speicher (studioStop
 *  unten): src/lib/gads.ts stoppt ein geladenes Google-Tag, src/lib/oaiq.ts gleicht OpenAI ab. */
export const TRACKING_OFF_EVENT = "skill:tracking-off";
/** Dieses Dokument ist eben verstummt (silenceAds unten, für eine werbefreie Seite, src/lib/adFree.ts), einmal je Dokument:
 *  src/pages/ChallengeDanke.tsx gibt dann die Sperre eines Kaufs zurück, den Meta vielleicht noch festhielt. */
export const SILENCE_EVENT = "skill:ads-silenced";

/** Keine Messung im Kassen-Tab /vor-ort und auf Studio-Geräten (src/lib/studio.ts), auch nicht mit gespeicherter Zustimmung: Dort kaufen und
 *  buchen nacheinander verschiedene Kunden, eine gespeicherte Zustimmung stammt also nicht vom jeweiligen Kunden. Gilt für Meta, Google (das
 *  Tag lädt nicht, keine Conversion), OpenAI, die eigenen Klick-Ereignisse und den Werbe-Speicher im Browser (Klick-IDs, UTM, Quelle, Sperren,
 *  siehe studioStop). Nur nach einer Zustimmung abfragen (wie marketingAllowed): Ohne Zustimmung misst die Website ohnehin nicht und liest
 *  dafür auch das Studio-Kennzeichen nicht. */
export function trackingOff(): boolean {
  if (typeof window === "undefined") return false;
  try { if ((window.location.pathname.replace(/\/+$/, "") || "/") === "/vor-ort") return true; } catch {}
  return studioDevice();
}
/* Werbefreie Seiten (Boris 20.12.2026): Auf diesen Pfaden läuft keine Werbemessung, auch nicht mit gespeicherter Zustimmung. Dort stehen
   Daten Dritter (die Beschenkten auf /weihnachten, Kundendaten, die das Team auf /challenge/coach eintippt), Gesundheitsdaten (Challenge-Hub
   mit den Angaben für den Ernährungsplan) oder Formulare mit eigenem Zweck (/kuendigung, /widerruf mit Name, E-Mail und Vertragsnummer, die
   Buchung im /kursplan). Weder das Meta-Pixel noch das Google-Tag noch das OpenAI-Pixel laden auf diesen Pfaden, kein Befehl und kein
   Ereignis geht an Meta, Google oder OpenAI. Gilt nur für genau diese Pfade, in jeder Schreibweise, unter der der Router sie zeigt
   (routerPath unten). /weihnachten/danke, /kuendigung-bestaetigt, /challenge/danke und alle anderen Seiten messen wie bisher. Die Dankeseite
   der Challenge misst den Kauf (Boris 21.12.2026), die Angaben für den Ernährungsplan zeigt sie deshalb nicht, Schritt 3 führt in den Hub
   (src/components/ChallengeSteps.tsx, formInHub). Was die Website mit Zustimmung im eigenen Browser-Speicher ablegt (Klick-IDs, UTM,
   Quelle, src/lib/events.ts), bleibt wie bisher, es geht erst auf einer normalen Seite mit. Wechsel in der App auf eine werbefreie Seite
   mit schon geladenem Skript: ganzes Neuladen, zurück auf eine normale Seite: Skripte laden wie beim Laden (src/lib/adFree.ts). */
export const AD_FREE_PATHS = ["/weihnachten", "/kuendigung", "/widerruf", "/kursplan", "/challenge/hub", "/challenge/coach"] as const;
const AD_FREE = new Set<string>(AD_FREE_PATHS);
/* Pfad so, wie React Router ihn findet (decodePath und die Pfadsuche ohne Groß- und Kleinschreibung): jeder Abschnitt dekodiert, ein
   dekodiertes "/" bleibt Teil seines Abschnitts (%2F trennt nicht), Schrägstriche am Ende fallen weg. Sonst zeigten /kurspl%61n, /KURSPLAN/
   oder /challenge/%68ub dieselbe Seite mit voller Messung. Ein Abschnitt, der sich nicht dekodieren lässt, bleibt wie er ist. */
function routerPath(p: string): string {
  const s = String(p || "/").split("/").map(x => { try { return decodeURIComponent(x).replace(/\//g, "%2F"); } catch { return x; } }).join("/");
  return (s.replace(/\/+$/, "") || "/").toLowerCase();
}
/* Dieses Dokument ist stumm, bis zum nächsten Laden (silenceAds unten, aufgerufen von silenceForReload in src/lib/adFree.ts) */
let silenced = false;
/** Werbefreie Seite? Mit Angabe nur dieser Pfad. Ohne Angabe die aktuelle Adresse, und dann auch true, solange dieses Dokument stumm ist
 *  (silenceAds): So halten alle Lader und Ereignis-Funktionen still, die adFreePath() fragen, auch auf normalen Seiten. Beim Vorrendern
 *  (ohne window) nie. */
export function adFreePath(pathname?: string): boolean {
  let p = pathname;
  if (p === undefined) {
    if (typeof window === "undefined") return false;
    if (silenced) return true;
    try { p = window.location.pathname; } catch { return false; }
  }
  return AD_FREE.has(routerPath(p));
}
/** "Marketing akzeptieren" gewählt und weder Kassen-Tab noch Studio-Gerät. */
export function marketingAllowed(): boolean { return consent() === "accepted" && !trackingOff(); }
/** Wahl, wie sie an den Server geht (checkout-lead.mts, stripe-express.mts, die Meta-Meldung hängt daran): Auf einem Studio-Gerät und im
 *  Kassen-Tab gilt eine gespeicherte Zustimmung nicht, dort "denied". */
export function consentForServer(): Choice | null { const c = consent(); return c === "accepted" && trackingOff() ? "denied" : c; }
/** Steht die Wahl im Browser-Speicher, übersteht sie also ein Neuladen? Bei gesperrtem Speicher nicht, dann gilt sie nur im Arbeitsspeicher
 *  (consentMemo). src/lib/adFree.ts lädt für eine werbefreie Seite nur dann neu. */
export function consentStored(): boolean { try { return localStorage.getItem(KEY) !== null; } catch { return false; } }

/* Zuletzt in diesem Tab angewendete Wahl. Beim Laden die gespeicherte: CookieConsent lädt dann das Pixel, src/lib/gads.ts das Google-Tag. */
let applied: Choice | null = typeof window !== "undefined" ? consent() : null;
/* Widerruf auch in Tabs umsetzen, die dabei nicht auf der Website waren (Zahlung bei Stripe, Kalender bei Google, ein vom Handy verworfener Tab,
   Seiten im Zurück-Speicher des Browsers): Deren sessionStorage erreicht der Widerruf nicht, und die storage-Ereignisse aus der Zeit kommen
   erst nach der Rückkehr (Chromium liefert sie dann mit den Werten von damals nach, siehe syncStored) oder gar nicht.
   Deshalb merkt sich der Widerruf seinen Zeitpunkt (REVOKED im localStorage, gehört wie die Wahl selbst zur Cookie-Verwaltung). Jeder Tab räumt
   beim Laden und bei der Rückkehr aus dem Zurück-Speicher nach (cleanAfterRevoke), wenn er diesen Widerruf noch nicht umgesetzt hat. Umgesetzt
   heißt: REVOKED_ACK im sessionStorage des Tabs, geschrieben nur mit Zustimmung. Ohne früheren Widerruf wird nur REVOKED gelesen, sonst nichts. */
const REVOKED = "skill-cgn-consent-revoked";
const REVOKED_ACK = "skill-cgn-revoked-ack";
/* Dasselbe je Dokument (missedRevoke): Klick-IDs, UTM und Quelle stehen auch im Arbeitsspeicher (src/lib/events.ts, der oppref in
   src/lib/oaiq.ts), und REVOKED_ACK gilt für den ganzen Tab, kann also von einem anderen Dokument desselben Tabs stammen. Bis zu diesem
   Zeitpunkt hat dieses Dokument jeden Widerruf umgesetzt: beim Laden gab es nichts Älteres, danach setzt revokeMarketing ihn weiter. */
let revokeSeen = Date.now();
/* skill-src-reload: Quelle des Besuchs, übergeben an das Dokument nach dem Neuladen für eine werbefreie Seite (src/lib/events.ts). Ein
   Widerruf und das Studio-Gerät löschen sie mit wie die Quelle selbst. */
const SESSION_KEYS = ["skill-utm-params", "skill-src", "skill-src-content", "skill-src-reload"];
/* Werbe-Cookies auf dieser Domain: Google (_gcl_*), Meta (_fbp, _fbc) und das OpenAI-Pixel (__oppref, __obref, Datenschutzerklärung). Die
   von OpenAI entfernt das Pixel beim Widerruf selbst, aber nur, wenn es in diesem Tab geladen ist. Auf dem Studio-Gerät lädt es nie.
   Steht vor dem Aufruf von studioStop beim Laden (unten), sonst wäre die Konstante dort noch nicht belegt. */
const adCookie = (n: string) => n.startsWith("_gcl_") || n === "_fbp" || n === "_fbc" || n === "__oppref" || n === "__obref";
export function setConsent(v: Choice) {
  const prev = applied;
  consentMemo = v;
  /* Widerruf einer Zustimmung: Zeitpunkt vor der Wahl speichern, damit andere Tabs ihn beim storage-Ereignis der Wahl schon lesen können */
  if (v === "denied" && prev === "accepted") { try { localStorage.setItem(REVOKED, String(Date.now())); } catch {} }
  try { localStorage.setItem(KEY, v); } catch {}
  applyConsent(v, prev);
}
function applyConsent(v: Choice, prev: Choice | null) {
  applied = v;
  if (v === "accepted") { ackRevoke(); loadPixel(); } else if (prev === "accepted") revokeMarketing();
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: v }));
}
/* Zustimmung in diesem Tab: Alles von vor dem letzten Widerruf ist hier schon weg (revokeMarketing oder cleanAfterRevoke), was ab jetzt
   gespeichert wird, ist neu und bleibt beim nächsten Laden. */
function ackRevoke() { try { const r = localStorage.getItem(REVOKED); if (r) sessionStorage.setItem(REVOKED_ACK, r); } catch {} }
/** Seit dem Zeitpunkt t (Date.now()) eine Zustimmung widerrufen, in diesem oder einem anderen Tab? Liest nur den Merker der Cookie-Verwaltung.
 *  src/lib/oaiq.ts verwirft damit den oppref einer Landung von vor dem Widerruf, bevor es das SDK lädt. Einen verpassten Widerruf holt
 *  syncStored zwar nach, aber erst beim storage-Ereignis der Wahl, und das eines anderen Schlüssels kann vorher kommen. */
export function revokedSince(t: number): boolean { try { return Number(localStorage.getItem(REVOKED) || 0) >= t; } catch { return false; } }
/* Widerruf nachholen, den dieser Tab verpasst hat. Ohne Zustimmung: gespeicherte UTM und Quelle sind dann sicher alt und gehen weg. Mit
   Zustimmung (nach dem Widerruf erneut erteilt): alles von vor dem Widerruf, also bis dieser Tab ihn bestätigt hat. Den Arbeitsspeicher des
   Dokuments räumt syncStored (REVOKE_EVENT), beim Laden ist er ohnehin leer. */
function cleanAfterRevoke() {
  let c: string | null = null, r: string | null = null;
  try { c = localStorage.getItem(KEY); if (c !== "accepted" && c !== "denied") return; r = localStorage.getItem(REVOKED); } catch { return; }
  if (!r) return;
  try {
    if (c === "accepted" && sessionStorage.getItem(REVOKED_ACK) === r) return;
    for (const k of SESSION_KEYS) sessionStorage.removeItem(k);
    if (c === "accepted") sessionStorage.setItem(REVOKED_ACK, r);
  } catch {}
}
/* Seit revokeSeen widerrufen, ohne dass dieses Dokument es umgesetzt hat? Dann gilt der Widerruf ab jetzt als gesehen. */
function missedRevoke(): boolean {
  let r = 0;
  try { r = Number(localStorage.getItem(REVOKED) || 0); } catch {}
  if (!(r > revokeSeen)) return false;
  revokeSeen = r;
  return true;
}
/* Gespeicherte Wahl übernehmen, die ein anderer Tab oder ein anderes Dokument dieses Tabs getroffen hat (storage-Ereignis, Rückkehr aus dem
   Zurück-Speicher). Immer den gespeicherten Wert, nie e.newValue: Nach der Rückkehr aus dem Zurück-Speicher liefert Chromium die
   storage-Ereignisse der Pause mit den Werten von damals nach, etwa erst accepted, dann denied. Mit dem Wert aus dem Ereignis lüde Meta dann
   kurz und Google stünde kurz auf granted, obwohl längst widerrufen ist.
   Einen Widerruf dazwischen kann das Dokument dabei verpasst haben (Zurück-Speicher, angehaltener Tab im Hintergrund, Widerruf und neue
   Zustimmung schneller als das storage-Ereignis): Dann steht schon wieder accepted im Speicher, aber Klick-IDs, UTM und Quelle von vor dem
   Widerruf noch im Arbeitsspeicher. Deshalb erst den Widerruf nachholen wie ein offener Tab (mit Zustimmung im Dokument revokeMarketing, sonst
   nur Tab und Arbeitsspeicher räumen), dann die gespeicherte Wahl anwenden. Umgekehrt sicherte die Zustimmung (CONSENT_EVENT, src/App.tsx)
   die alten Werte wieder und gäbe sie mit dem nächsten Klick an Google und Meta. */
function syncStored() {
  let v: string | null = null;
  try { v = localStorage.getItem(KEY); } catch {}
  if (v !== "accepted" && v !== "denied") return;
  /* Die Wahl steht im Speicher, den Ersatz im Arbeitsspeicher braucht es nicht. Er bliebe sonst stehen, wenn die Website-Daten später
     gelöscht werden, und die Seite hielte eine Zustimmung, die es nicht mehr gibt. */
  consentMemo = null;
  if (missedRevoke()) {
    if (applied === "accepted") applyConsent("denied", "accepted");
    else { cleanAfterRevoke(); window.dispatchEvent(new Event(REVOKE_EVENT)); }
  }
  if (v !== applied) applyConsent(v, applied);
}
if (typeof window !== "undefined") {
  /* Wahl in einem anderen Tab dieser Seite (zum Beispiel Datenschutz im neuen Tab, dort Cookie-Einstellungen): hier genauso anwenden. Sonst
     bliebe Google in diesem Tab auf granted, das Meta-Pixel frei, und die eben gelöschten Werbe-Cookies kämen zurück. */
  window.addEventListener("storage", (e) => {
    /* Ein anderer Tab öffnet /vor-ort und macht den Browser zum Studio-Gerät: auch hier sofort aus, nicht erst beim Neuladen. Den Wert des
       Kennzeichens liest erst studioStop, und nur nach einer Zustimmung (hier nur der Name des geänderten Schlüssels). */
    if (e.key === STUDIO_KEY) { studioStop(); return; }
    if (e.key === KEY) syncStored();
  });
  /* Rückkehr aus dem Zurück-Speicher (bfcache, etwa Zurück-Knopf nach Stripe): Die Seite lief nicht und hat eine Wahl in einem anderen Tab
     verpasst. Jetzt nachziehen, sonst blieben Google auf granted und das Meta-Pixel frei, obwohl längst widerrufen ist. Die nachgelieferten
     storage-Ereignisse der Pause ändern danach nichts mehr. */
  window.addEventListener("pageshow", (e) => {
    if (!(e as PageTransitionEvent).persisted) return;
    syncStored();
    /* Inzwischen Studio-Gerät geworden (/vor-ort in einem anderen Tab): Was diese Seite freigegeben hatte, wieder stoppen */
    studioStop();
  });
  /* Beim Laden, bevor die App UTM und Quelle aus dem sessionStorage liest (src/App.tsx, src/lib/events.ts) */
  cleanAfterRevoke();
  studioStop();
}
/** Studio-Gerät oder Kassen-Tab mit gespeicherter Zustimmung (trackingOff): Meta stoppen (fbq consent revoke, falls in diesem Tab schon
 *  geladen), ein geladenes Google-Tag stoppen und OpenAI abgleichen (TRACKING_OFF_EVENT, src/lib/gads.ts und src/lib/oaiq.ts), und den Werbe-Speicher
 *  früherer Kunden auf diesem Gerät löschen:
 *  Klick-IDs, UTM, die gesicherte Quelle und die Werbe-Cookies (adCookie). Beim Laden, wenn ein anderer Tab /vor-ort öffnet
 *  (storage-Ereignis für skill-pos-staff), bei der Rückkehr aus dem Zurück-Speicher und beim Öffnen von /vor-ort (src/pages/VorOrt.tsx).
 *  Ohne Zustimmung nichts: Dann liest die Website weder das Studio-Kennzeichen noch diesen Speicher (§ 25 TDDDG), gespeichert hat sie dann
 *  ohnehin nichts davon. Kein REVOKE_EVENT und kein Widerrufs-Merker: Die Wahl bleibt gespeichert, und was ein offener Tab im Arbeitsspeicher
 *  hat, gehört zum Kunden in diesem Tab (seine Anfrage behält ihre Quelle), gespeichert wird davon nichts mehr (marketingAllowed). */
export function studioStop() {
  if (typeof window === "undefined" || consent() !== "accepted" || !trackingOff()) return;
  dropQueuedEvents();
  try { window.fbq?.("consent", "revoke"); } catch {}
  try { localStorage.removeItem("skill-click-ids"); } catch {}
  try { for (const k of SESSION_KEYS) sessionStorage.removeItem(k); } catch {}
  try { dropCookies(adCookie); } catch {}
  window.dispatchEvent(new Event(TRACKING_OFF_EVENT));
}
/** Widerruf über "Cookie-Einstellungen" nach einer Zustimmung: Das schon geladene Meta-Pixel sendet nichts mehr (fbq consent revoke, dazu prüfen
 *  track und trackCustom die Zustimmung). Gespeicherte Klick-IDs und UTM (src/lib/events.ts, auch die Kopie im Arbeitsspeicher) und die daraus
 *  abgeleitete Quelle des Besuchs (skill-src) werden gelöscht,
 *  ebenso die Werbe-Cookies von Google (_gcl_*), Meta (_fbp, _fbc) und OpenAI (__oppref, __obref) auf dieser Domain. Die Einmal-Sperren skill-ev-* (ohne Kennung, nur bis zum
 *  Schließen des Tabs) bleiben, damit eine erneute Zustimmung nichts doppelt zählt. Google (src/lib/gads.ts, stoppt das Tag bis zum nächsten
 *  Laden) und OpenAI (src/lib/oaiq.ts) reagieren selbst auf REVOKE_EVENT und CONSENT_EVENT. Tabs, die dabei nicht auf der Website waren, räumen beim nächsten Laden nach (cleanAfterRevoke), Dokumente, die
 *  ihn verpasst haben, sobald sie wieder laufen (syncStored).
 *  Bei "Nur notwendige" ohne vorherige Zustimmung läuft das nicht: Diese Version speichert ohne Zustimmung nichts davon und greift dann auch zum
 *  Löschen nicht auf den Browser-Speicher zu (§ 25 TDDDG). Klick-IDs, die die frühere Version der Website ohne Zustimmung gespeichert hat
 *  (skill-click-ids), bleiben deshalb liegen, bis der Besucher zustimmt oder seine Browserdaten löscht. Gelesen werden sie nur mit Zustimmung. */
function revokeMarketing() {
  revokeSeen = Date.now();
  dropQueuedEvents();
  try { window.fbq?.("consent", "revoke"); } catch {}
  try { localStorage.removeItem("skill-click-ids"); } catch {}
  try { for (const k of SESSION_KEYS) sessionStorage.removeItem(k); } catch {}
  try { dropCookies(adCookie); } catch {}
  window.dispatchEvent(new Event(REVOKE_EVENT));
}
/* Widerruf oder Studio-Gerät, bevor fbevents.js geladen ist: Bis dahin sammelt das Snippet jeden Befehl in fbq.queue, das Skript arbeitet sie
   beim Laden der Reihe nach ab, also den PageView noch vor dem consent revoke. Deshalb Ereignisse (track, trackCustom, trackSingle...) aus
   der Warteschlange nehmen. set und init bleiben, damit eine erneute Zustimmung im selben Tab (consent grant in loadPixel) wieder messen kann.
   evenLoaded (silenceAds): auch, wenn fbevents.js schon da ist. Es kann die Warteschlange erst nach seiner Konfiguration abarbeiten, dann
   ginge ein PageView von vorher noch mit der Adresse der werbefreien Seite raus. */
function dropQueuedEvents(evenLoaded = false) {
  try {
    const f = window.fbq as unknown as { callMethod?: unknown; queue?: ArrayLike<unknown>[] } | undefined;
    if (!f || (f.callMethod && !evenLoaded) || !Array.isArray(f.queue)) return;
    const keep = f.queue.filter(a => !/^track/.test(String(a[0])));
    f.queue.splice(0, f.queue.length, ...keep);
  } catch {}
}
/* Werbe-Cookies können auf der Hauptdomain (.skill-studios.com, so setzen es Google und Meta) oder nur auf dem Host stehen, deshalb mit und
   ohne domain löschen */
function dropCookies(match: (name: string) => boolean) {
  const names = document.cookie.split(";").map(c => c.split("=")[0].trim()).filter(n => n && match(n));
  const parts = window.location.hostname.split(".");
  const domains = [""]; for (let i = 0; i < parts.length - 1; i++) domains.push("; domain=." + parts.slice(i).join("."));
  for (const n of names) for (const d of domains) document.cookie = `${n}=; Max-Age=0; path=/${d}`;
}
export function openCookieSettings() { window.dispatchEvent(new Event(OPEN_COOKIE_SETTINGS_EVENT)); }
/* Hat loadPixel das Meta-Pixel in diesem Dokument eingefügt? Für src/lib/adFree.ts: nur die eigenen Skripte zählen, nicht ein fbq, das eine
   Erweiterung im Browser anlegt (sonst lüde eine werbefreie Seite immer wieder neu). */
let pixelInDoc = false;
export function pixelLoaded() { return pixelInDoc; }
/** Dieses Dokument verstummt bis zum nächsten Laden (silenceForReload in src/lib/adFree.ts: vor dem Neuladen für eine werbefreie Seite, bei
 *  gesperrtem Speicher ohne Neuladen). adFreePath() ist ab jetzt immer true, kein Lader und keine Ereignis-Funktion sendet mehr, auch nicht
 *  zurück auf einer normalen Seite. Das eigene Meta-Pixel bekommt consent revoke, wartende Ereignisse fallen aus der Warteschlange. Anders
 *  als beim Widerruf bleiben Wahl, Browser-Speicher und Cookies unberührt: Niemand hat widerrufen, nur die Seite wechselt. Danach einmal
 *  SILENCE_EVENT (oben). */
export function silenceAds() {
  /* Einmal genügt: Danach lädt und grantet loadPixel in diesem Dokument nichts mehr */
  if (silenced) return;
  silenced = true;
  if (pixelInDoc && window.fbq) {
    dropQueuedEvents(true);
    try { window.fbq("consent", "revoke"); } catch {}
  }
  try { window.dispatchEvent(new Event(SILENCE_EVENT)); } catch { /* ohne Ereignis */ }
}
export function loadPixel() {
  /* Werbefreie Seite (adFreePath oben): nie, auch nicht mit Zustimmung. Zurück auf einer normalen Seite lädt src/lib/adFree.ts nach. */
  if (adFreePath()) return;
  /* Kassen-Tab /vor-ort und Studio-Geräte: nie, auch nicht mit gespeicherter Zustimmung (trackingOff, nur nach Zustimmung aufgerufen) */
  if (trackingOff()) return;
  /* Steht noch ein Schlüssel oder Code in der Adresse (nicht änderbar, src/lib/urlSecrets.ts), lädt das Pixel nicht: Es schickt die Adresse mit */
  if (!addressClean()) return;
  /* Schon geladen (Zustimmung nach einem Widerruf im selben Tab): wieder freigeben statt neu laden */
  if (window.fbq) { try { window.fbq("consent", "grant"); } catch {} return; }
  pixelInDoc = true;
  /* eslint-disable */
  (function(f: any,b: any,e: any,v: any,n?: any,t?: any,s?: any){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)})(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
  /* Nur unsere eigenen Ereignisse (PageView, ViewContent, InitiateCheckout, Lead, Purchase ...): Vor init schaltet autoConfig das automatische
     Erfassen von Knopf-Klicks samt Knopftexten und von Seiten-Angaben (Titel, Meta-Tags, strukturierte Daten) ab, disablePushState die
     automatischen PageViews bei Seitenwechseln in der App (die sendet src/App.tsx selbst, einmal je Seite). */
  window.fbq.disablePushState = true;
  window.fbq("set", "autoConfig", false, PIXEL_ID);
  /* Testmodus auf den Tarif-Formularen und der Dankeseite (src/lib/testmode.ts): Pixel bereit, aber kein PageView */
  window.fbq("init", PIXEL_ID); if (!testModeSilent()) window.fbq("track", "PageView");
}
/* Im Testmodus auf den Tarif-Formularen und der Dankeseite geht kein Ereignis raus (testModeSilent), in Produktion nie betroffen.
   Nur mit Zustimmung: nach einem Widerruf bleibt fbq im selben Tab geladen, sendet aber nichts mehr. Kassen-Tab, Studio-Gerät und werbefreie
   Seiten (adFreePath): nie. */
const allowed = () => marketingAllowed() && !testModeSilent() && !adFreePath();
export function track(event: string, params?: Record<string, any>, opts?: Record<string, any>) { if (window.fbq && allowed()) window.fbq("track", event, params, opts); }
export function trackCustom(event: string, params?: Record<string, any>) { if (window.fbq && allowed()) window.fbq("trackCustom", event, params); }

/* Einmal je Sitzung: Schlüssel in sessionStorage, damit Reload oder Zurück nichts doppelt zählt. */
function once(key: string) { try { const k = "skill-ev-" + key; if (sessionStorage.getItem(k)) return false; sessionStorage.setItem(k, "1"); } catch {} return true; }
export function trackOnce(key: string, event: string, params?: Record<string, any>) { if (!window.fbq || !allowed()) return; if (once(key)) track(event, params); }
export function trackCustomOnce(key: string, event: string, params?: Record<string, any>) { if (!window.fbq || !allowed()) return; if (once(key)) trackCustom(event, params); }

/** Meta-Ereignis erst nach Cookie-Zustimmung: sofort, wenn sie schon erteilt ist, sonst beim Erteilen auf dieser Seite. Der Pixel lädt
 *  asynchron, send läuft deshalb erst, wenn fbq da ist (bis 6 s), und höchstens einmal. Rückgabe zum Aufräumen (useEffect), danach nichts mehr.
 *  send läuft nur mit marketingAllowed: nicht im Kassen-Tab, nicht auf dem Studio-Gerät (auch wenn dieser Tab erst später eines wurde und fbq
 *  schon geladen ist) und nicht nach einem Widerruf. Dann auch keine Sperre im Browser-Speicher, die send setzen würde (MitgliedschaftDanke). */
export function afterConsent(send: () => void): () => void {
  let fired = false, stopped = false, timer = 0;
  const fire = () => {
    if (fired || stopped) return; fired = true;
    let tries = 0;
    /* Werbefreie Seite (adFreePath): nie, auch wenn die Zustimmung dort erteilt wird */
    const go = () => { if (stopped || !marketingAllowed() || adFreePath()) return; if (window.fbq) send(); else if (++tries < 20) timer = window.setTimeout(go, 300); };
    go();
  };
  if (consent() === "accepted") fire();
  const onConsent = (e: Event) => { if ((e as CustomEvent).detail === "accepted") timer = window.setTimeout(fire, 300); };
  window.addEventListener(CONSENT_EVENT, onConsent);
  return () => { stopped = true; window.clearTimeout(timer); window.removeEventListener(CONSENT_EVENT, onConsent); };
}
