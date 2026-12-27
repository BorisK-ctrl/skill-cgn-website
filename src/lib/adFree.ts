/* Werbefreie Seiten beim Seitenwechsel in der App (Liste und Prüfung: AD_FREE_PATHS und adFreePath in src/lib/pixel.ts, Boris 20.12.2026).
   Auf diesen Seiten laden Meta-Pixel, Google-Tag und OpenAI-Pixel nicht, und kein Ereignis geht raus. Das reicht beim direkten Aufruf. Die
   Website ist aber eine Single-Page-App: Ein Skript, das auf einer früheren Seite nach der Zustimmung geladen wurde, bliebe beim Wechsel in der
   App im Dokument und liefe auf der werbefreien Seite weiter (das OpenAI-Pixel kann Formulare lesen). Deshalb:
   1. Klick auf einen Link zu einer werbefreien Seite, während schon ein Werbe-Skript geladen ist: abfangen, bevor der Router ihn übernimmt
      (Capture-Phase am window, guardAdFreeLinks aus src/main.tsx), und die Seite ganz neu laden (reloadAt in src/lib/urlSecrets.ts).
   2. Zurück und Vor im Verlauf auf eine werbefreie Seite: popstate ebenso in der Capture-Phase am window, also vor dem Router und vor den
      Skripten, sofort verstummen und nach dem nächsten Bild und einem Task neu laden. Erst nach popstate stellt der Browser die Scroll-Position des Eintrags her
      (so im HTML-Standard, geprüft in Chromium), und das Neuladen behält die Position, die das Dokument in dem Moment hat. Sofort neu
      geladen öffnete /kuendigung so weit unten, wie die verlassene Seite stand. Mit scroll-behavior smooth (src/styles/index.css) stellt
      Chromium sie weich über mehrere Bilder her, einen Task später stünde sie noch nicht. Deshalb noch in popstate sofort statt weich
      (instantScroll in src/lib/urlSecrets.ts). Zwei Dinge verfälschten die Stelle sonst: Ist die verlassene Seite kürzer als die Stelle des
      Eintrags, kürzt der Browser die Stelle auf das Ende dieser Seite. Und Chromium stellt sie nach dem Neuladen über ein Anker-Element her,
      das es sich im alten Dokument gemerkt hat, also auf der verlassenen Seite. Deshalb bekommt das alte Dokument noch in popstate eine große Mindesthöhe und
      overflow-anchor none (roomForRestore in src/lib/urlSecrets.ts). Das neue Dokument behält die Stelle (index.html und
      smoothScrollAfterLoad, ScrollManager in src/App.tsx mit keepRestoredView). Lädt es oberhalb der Stelle danach noch Inhalt nach (der Plan
      auf /kursplan am Handy), rückt der Browser die Ansicht um dessen Höhe weiter. Der Challenge-Hub stellt seine Stelle selbst her, denn dort
      erscheinen Schritte, Plan und Ergebnis erst nach dem Lesen des Zugangs (keepView in src/lib/holdView.ts). Sicherheitsnetz für Wechsel ohne Link (navigate im Code):
      src/App.tsx lädt neu, bevor die Seite angezeigt wird.
   3. Zurück von einer werbefreien auf eine normale Seite in der App: resumeAds lädt, was beim Laden dieser Seite geladen worden wäre, mit
      denselben Bedingungen (Zustimmung zum aktuellen Bannertext, geräumte Adresse, kein Studio-Gerät, kein Testmodus für Ereignisse). Ihr
      erster PageView und page_viewed kommen dann wie beim Laden von den Skripten selbst.
   Neu geladen wird als "reload" (Eintrag im Verlauf anlegen, dann neu laden): src/lib/urlSecrets.ts vergisst die Werte einer Seite nur bei
   einem neuen Aufruf, nicht beim Neuladen. Werte aus handOver und aus einem früheren Link dieser Seite (etwa der persönliche Link in den
   Challenge-Hub) bleiben so wie beim Wechsel in der App. Geheime Werte kommen dabei nicht zurück in die Adresse: Ziel ist die Adresse des
   Links, die schon beim ersten Laden aufgeräumt wurde, und falls doch etwas Geheimes drinsteht, nimmt cleanAddress es vor allem anderen heraus.
   Bis das neue Dokument da ist, läuft das alte weiter, und seine Skripte könnten noch Befehle aus ihrer Warteschlange senden, mit der Adresse
   der werbefreien Seite. Deshalb verstummt es vorher (silenceForReload), und die Quelle des Besuchs geht an das neue Dokument (events.ts).
   Verstummen ersetzt nur die eigenen Einstiege. Was ein geladenes SDK schon übernommen hat (etwa ein Ereignis, das fbevents.js bis zu seiner
   Konfiguration festhält), liegt im SDK. Deshalb verwirft ein stummes Dokument zusätzlich jede Anfrage an Meta, Google Ads und OpenAI, die über
   sendBeacon, fetch, XMLHttpRequest, src und setAttribute("src") von img, script und iframe oder submit und requestSubmit eines Formulars
   läuft (blockAdRequests in src/lib/adRequests.ts). Das gilt nur für Aufrufe über diese globalen Funktionen und Element-Eigenschaften ab dem
   Verstummen. Eine Referenz, die sich ein SDK vorher genommen hat, erreicht die Sperre nicht, das Neuladen beendet das Dokument ohnehin.
   Ohne beschreibbaren Speicher (reloadKeepsState) wird nicht neu geladen: Werte aus Links, handOver und die Wahl im Banner stünden dann nur im
   Arbeitsspeicher und gingen verloren. Der Router wechselt wie bisher, und dieses Dokument bleibt stumm bis zum nächsten ganzen Laden, auch
   zurück auf normalen Seiten. Das ist so gewollt, ohne Speicher misst die Website danach eben erst wieder nach dem nächsten Laden. Weil eine
   vorher genommene Referenz die Sperre nicht erreicht, zeigen /challenge/hub und /challenge/coach in so einem Dokument keinen Zugang
   (adScriptsLoaded unten, src/pages/ChallengeHub.tsx und ChallengeCoach.tsx), Gesundheitsdaten nur frisch geladen.
   Test: npm run test:werbefrei. */
import { adFreePath, marketingAllowed, loadPixel, pixelLoaded, silenceAds, consentStored } from "./pixel";
import { syncOaiq, oaiqLoaded, silenceOaiq } from "./oaiq";
import { syncGads, gadsLoaded, silenceGads } from "./gads";
import { reloadAt, sessionWritable, instantScroll, roomForRestore, undoRoom } from "./urlSecrets";
import { handOverLandingSource } from "./events";
import { blockAdRequests } from "./adRequests";

/** Hat die Website in diesem Dokument schon ein Werbe-Skript eingefügt (Meta-Pixel, OpenAI-Pixel, Google-Tag)? Nach einem Widerruf bleiben
 *  sie stumm im Dokument, auch dann zählt es als geladen. Nur die eigenen Merker der Lader, nicht window.fbq oder window.dataLayer: Die
 *  kann auch eine Erweiterung im Browser anlegen, dann lüde eine werbefreie Seite sonst immer wieder neu. */
export function adScriptsLoaded(): boolean {
  if (typeof window === "undefined") return false;
  return pixelLoaded() || oaiqLoaded() || gadsLoaded();
}

/** Dieses Dokument verstummt, ohne Browser-Speicher und Cookies anzufassen (niemand hat widerrufen): Anfragen an Werbe-Endpunkte fallen ab
 *  jetzt weg (blockAdRequests, zuerst, damit auch das Verstummen selbst nichts mehr sendet), Meta consent revoke und wartende Ereignisse
 *  weg (silenceAds), OpenAI ohne Warteschlange und mit leerem window.oaiq, aber ohne consent false (silenceOaiq), Google mit ersetztem gtag
 *  und dataLayer, ohne consent update (silenceGads). Danach sendet bis zum nächsten Laden keine eigene Funktion mehr etwas (adFreePath() ist
 *  dann true). Vor jedem Neuladen für eine werbefreie Seite und ohne Neuladen bei gesperrtem Speicher. */
export function silenceForReload() {
  blockAdRequests();
  silenceAds();
  silenceOaiq();
  silenceGads();
}

/** Übersteht ein Neuladen, was dieser Tab sich merkt? sessionStorage beschreibbar (Werte aus Links und handOver, Übergabe der Quelle) und die
 *  Wahl im Banner gespeichert (sonst stünde sie nur im Arbeitsspeicher, und der Banner käme nach dem Neuladen wieder). */
export function reloadKeepsState(): boolean { return sessionWritable() && consentStored(); }

/* Läuft gerade ein eigenes reloadAt (go unten)? Ein navigateerror in dem Moment meldet ein früheres Neuladen, das dieses ersetzt, nicht
   den Abbruch von diesem (so in Chromium nach zweimal Zurück vor dem ersten Zeitgeber), und nimmt den Platz dann nicht zurück
   (guardAdFreeLinks unten). */
let reloading = false;
/* Quelle übergeben und verstummen immer sofort. later (Zurück und Vor, onAdFreePop unten): noch in popstate sofort statt weich scrollen,
   damit der Browser die Position des Eintrags gleich danach in einem Schritt herstellt und nicht weich über mehrere Bilder, und Platz
   ohne Anker schaffen (roomForRestore), damit er sie nicht auf das Ende einer kürzeren verlassenen Seite kürzt und das Neuladen sie nicht
   über ein Element der verlassenen Seite herstellt. Dann erst nach dem nächsten Bild und einem Task neu laden (afterRestore). Bleibt das Dokument, nimmt undoRoom den Platz
   nur in drei Fällen zurück: gleich, wenn location.reload wirft (undo unten), zu Beginn jedes popstate in diesem Dokument (onAdFreePop),
   etwa wenn Vor oder ein zweites Zurück das Neuladen abgebrochen hat, und bei navigateerror, wo der Browser die Navigation API hat
   (guardAdFreeLinks unten, geprüft in Chromium, auch beim Stopp mit Esc oder Stopp-Knopf, nicht während eines eigenen reloadAt, dort nur
   die Mindesthöhe, overflow-anchor none bleibt bis zum nächsten popstate oder ganzen Laden, undoRoom in src/lib/urlSecrets.ts). Ohne
   diese API bleibt er nach einem Stopp bis zum nächsten Zurück oder Vor oder bis zum nächsten ganzen Laden. Platz ohne Anker nie beim
   Link und nie beim Sicherheitsnetz in src/App.tsx. */
function reloadForAdFree(to?: string, top?: boolean, later = false) {
  handOverLandingSource();
  silenceForReload();
  let undo = () => {};
  const go = () => { reloading = true; try { if (!reloadAt(to, top)) undo(); } finally { reloading = false; } };
  if (!later) { go(); return; }
  instantScroll();
  undo = roomForRestore();
  afterRestore(go);
}

/* So lange höchstens wartet Zurück und Vor auf das Herstellen der Stelle, wenn kein Bild kommt (Tab im Hintergrund) */
export const RESTORE_WAIT_MS = 250;
/* Erst neu laden, wenn der Browser die Stelle des Eintrags nach popstate hergestellt hat: nach dem nächsten Bild und einem Task. Ein Task
   allein reichte am Handy nicht immer (nach dem Logo auf die Startseite und schnellem Zurück öffnete /kuendigung oben statt bei 600, geprüft
   in Chromium). Ohne requestAnimationFrame wie bisher einen Task später. */
function afterRestore(go: () => void): void {
  let done = false;
  const run = () => { if (done) return; done = true; go(); };
  if (typeof window.requestAnimationFrame !== "function") { window.setTimeout(run, 0); return; }
  window.requestAnimationFrame(() => { window.setTimeout(run, 0); });
  window.setTimeout(run, RESTORE_WAIT_MS);
}

/** Wechsel auf eine werbefreie Seite ohne Link, die Adresse ist schon die neue (Sicherheitsnetz in src/App.tsx, popstate unten), und ein
 *  Werbe-Skript ist geladen. top: oben öffnen (neuer Eintrag im Verlauf ohne Sprungmarke, nicht bei Zurück und Vor). later: Zurück und
 *  Vor (onAdFreePop), mit Platz für die Stelle des Eintrags und erst nach dem nächsten Bild neu laden. true: lädt neu. false: Speicher gesperrt,
 *  kein Neuladen, dieses Dokument ist jetzt stumm und zeigt die Seite selbst, in seiner Höhe. */
export function leaveForAdFree(top: boolean, later = false): boolean {
  if (!reloadKeepsState()) { silenceForReload(); return false; }
  reloadForAdFree(undefined, top, later);
  return true;
}

type ClickLike = { defaultPrevented?: boolean; button?: number; metaKey?: boolean; ctrlKey?: boolean; shiftKey?: boolean; altKey?: boolean;
  target?: unknown; preventDefault: () => void; stopImmediatePropagation?: () => void; stopPropagation?: () => void };
/** Klick-Prüfung (eigene Funktion für den Test). Nur ein normaler Klick (linke Taste, ohne Zusatztaste) auf einen Link in diesem Fenster
 *  zu einer werbefreien Seite der eigenen Domain, und nur, wenn schon ein Werbe-Skript geladen ist. Ohne Skript wechselt der Router wie
 *  bisher, auf der werbefreien Seite lädt dann nichts. Mit Skript, aber ohne Speicher (reloadKeepsState) wechselt der Router ebenso, und
 *  dieses Dokument verstummt. true: abgefangen und neu geladen. */
export function onAdFreeClick(e: ClickLike): boolean {
  if (typeof window === "undefined" || e.defaultPrevented || (e.button ?? 0) !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return false;
  const t = e.target as { closest?: (s: string) => unknown } | null | undefined;
  const a = (t && typeof t.closest === "function" ? t.closest("a[href]") : null) as { href?: string; getAttribute?: (n: string) => string | null; hasAttribute?: (n: string) => boolean } | null;
  if (!a || !a.href) return false;
  const target = a.getAttribute?.("target");
  if ((target && target !== "_self") || a.hasAttribute?.("download")) return false;
  let u: URL;
  try { u = new URL(a.href, window.location.href); } catch { return false; }
  if (u.origin !== window.location.origin || !adFreePath(u.pathname) || !adScriptsLoaded()) return false;
  if (!reloadKeepsState()) { silenceForReload(); return false; }
  e.preventDefault();
  if (e.stopImmediatePropagation) e.stopImmediatePropagation(); else e.stopPropagation?.();
  /* Oben öffnen, außer das Ziel hat eine Sprungmarke, dann springt die Seite selbst dorthin (ScrollManager in src/App.tsx) */
  reloadForAdFree(u.pathname + u.search + u.hash, !u.hash);
  return true;
}

/** Zurück oder Vor auf eine werbefreie Seite (eigene Funktion für den Test): Die Adresse ist schon die neue. Sofort stumm, und weder der
 *  Router noch ein Skript sieht popstate (stopImmediatePropagation). Vor der Rückkehr bekommt das Dokument Platz für die Stelle des
 *  Eintrags (roomForRestore), neu geladen wird erst nach dem nächsten Bild und einem Task, wenn der Browser sie hergestellt hat, die das Neuladen dann behält
 *  (siehe oben). Ohne Speicher sehen Router und Skripte popstate wie bisher, das Dokument ist dann schon stumm. true: lädt neu.
 *  Zuerst, vor allen Prüfungen, nimmt jedes popstate den Platz eines früheren Zurück oder Vor zurück, dessen Neuladen nicht kam (undoRoom,
 *  etwa weil Vor oder ein zweites Zurück es abgebrochen hat). Auf einen normalen Eintrag zeigt der Router ihn dann in seiner Höhe, auf
 *  einen werbefreien gibt reloadForAdFree den Platz neu. Mit Navigation API kommt navigateerror des abgebrochenen Neuladens vor diesem
 *  popstate (geprüft in Chromium) und hat den Platz dann schon zurückgenommen, bevor dieses popstate neuen gibt. */
export function onAdFreePop(e: { stopImmediatePropagation?: () => void }): boolean {
  undoRoom();
  if (typeof window === "undefined" || !adFreePath(window.location.pathname) || !adScriptsLoaded()) return false;
  if (!leaveForAdFree(false, true)) return false;
  e.stopImmediatePropagation?.();
  return true;
}

let guarded = false;
/** Einmal beim Start (src/main.tsx): Klicks und popstate am window in der Capture-Phase prüfen, also vor dem Router (React hört Klicks erst
 *  am Wurzelelement, React Router popstate ohne Capture) und vor den Werbe-Skripten, die sich erst nach der Zustimmung anmelden.
 *  Wo der Browser die Navigation API hat (window.navigation mit addEventListener), nimmt navigateerror die Mindesthöhe des Platzes
 *  zurück (undoRoom mit keepAnchor, ohne Platz tut es nichts, overflow-anchor none bleibt bis zum nächsten popstate oder ganzen Laden): Chromium meldet so den Stopp eines ausstehenden Neuladens (Esc, Stopp-Knopf), der kein popstate hat, ebenso Vor
 *  oder ein zweites Zurück, dann vor deren popstate. Auch ein Link in der App während des Neuladens löst es aus, das Neuladen kommt dann
 *  trotzdem. Nicht während eines eigenen reloadAt (reloading oben). Ohne diese API bleibt der Platz nach einem Stopp bis zum nächsten
 *  Zurück oder Vor oder bis zum nächsten ganzen Laden. */
export function guardAdFreeLinks() {
  if (guarded || typeof window === "undefined") return;
  guarded = true;
  window.addEventListener("click", (e) => { onAdFreeClick(e as unknown as ClickLike); }, true);
  window.addEventListener("popstate", (e) => { onAdFreePop(e); }, true);
  const nav = (window as unknown as { navigation?: EventTarget }).navigation;
  if (nav && typeof nav.addEventListener === "function") nav.addEventListener("navigateerror", () => { if (!reloading) undoRoom(true); });
}

/** Zurück von einer werbefreien Seite auf eine normale (src/App.tsx): Meta-Pixel, OpenAI-Pixel und Google-Tag laden wie beim Laden einer
 *  normalen Seite (src/components/CookieConsent.tsx und src/main.tsx). Die Bedingungen prüfen die Lader selbst. Auf einer werbefreien Seite
 *  und in einem stummen Dokument (silenceForReload) tut es nichts. */
export function resumeAds() {
  if (typeof window === "undefined" || adFreePath()) return;
  if (marketingAllowed()) loadPixel();
  syncOaiq();
  syncGads();
}
