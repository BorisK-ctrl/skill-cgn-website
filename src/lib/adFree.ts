/* Werbefreie Seiten beim Seitenwechsel in der App (Liste und Prüfung: AD_FREE_PATHS und adFreePath in src/lib/pixel.ts, Boris 20.12.2026).
   Auf diesen Seiten laden Meta-Pixel, Google-Tag und OpenAI-Pixel nicht, und kein Ereignis geht raus. Das reicht beim direkten Aufruf. Die
   Website ist aber eine Single-Page-App: Ein Skript, das auf einer früheren Seite nach der Zustimmung geladen wurde, bliebe beim Wechsel in der
   App im Dokument und liefe auf der werbefreien Seite weiter (das OpenAI-Pixel kann Formulare lesen). Deshalb:
   1. Klick auf einen Link zu einer werbefreien Seite, während schon ein Werbe-Skript geladen ist: abfangen, bevor der Router ihn übernimmt
      (Capture-Phase am window, guardAdFreeLinks aus src/main.tsx), und die Seite ganz neu laden (reloadAt in src/lib/urlSecrets.ts).
   2. Sicherheitsnetz für Wechsel ohne Link (navigate im Code, Zurück und Vor im Verlauf): src/App.tsx lädt neu, bevor die Seite angezeigt wird.
   3. Zurück von einer werbefreien auf eine normale Seite in der App: resumeAds lädt, was beim Laden dieser Seite geladen worden wäre, mit
      denselben Bedingungen (Zustimmung zum aktuellen Bannertext, geräumte Adresse, kein Studio-Gerät, kein Testmodus für Ereignisse). Ihr
      erster PageView und page_viewed kommen dann wie beim Laden von den Skripten selbst.
   Neu geladen wird als "reload" (Eintrag im Verlauf anlegen, dann neu laden): src/lib/urlSecrets.ts vergisst die Werte einer Seite nur bei
   einem neuen Aufruf, nicht beim Neuladen. Werte aus handOver und aus einem früheren Link dieser Seite (etwa der persönliche Link in den
   Challenge-Hub) bleiben so wie beim Wechsel in der App. Geheime Werte kommen dabei nicht zurück in die Adresse: Ziel ist die Adresse des
   Links, die schon beim ersten Laden aufgeräumt wurde, und falls doch etwas Geheimes drinsteht, nimmt cleanAddress es vor allem anderen heraus.
   Test: npm run test:werbefrei. */
import { adFreePath, marketingAllowed, loadPixel, pixelLoaded } from "./pixel";
import { syncOaiq, oaiqLoaded } from "./oaiq";
import { syncGads, gadsLoaded } from "./gads";
import { reloadAt } from "./urlSecrets";

/** Hat die Website in diesem Dokument schon ein Werbe-Skript eingefügt (Meta-Pixel, OpenAI-Pixel, Google-Tag)? Nach einem Widerruf bleiben
 *  sie stumm im Dokument, auch dann zählt es als geladen. Nur die eigenen Merker der Lader, nicht window.fbq oder window.dataLayer: Die
 *  kann auch eine Erweiterung im Browser anlegen, dann lüde eine werbefreie Seite sonst immer wieder neu. */
export function adScriptsLoaded(): boolean {
  if (typeof window === "undefined") return false;
  return pixelLoaded() || oaiqLoaded() || gadsLoaded();
}


type ClickLike = { defaultPrevented?: boolean; button?: number; metaKey?: boolean; ctrlKey?: boolean; shiftKey?: boolean; altKey?: boolean;
  target?: unknown; preventDefault: () => void; stopImmediatePropagation?: () => void; stopPropagation?: () => void };
/** Klick-Prüfung (eigene Funktion für den Test). Nur ein normaler Klick (linke Taste, ohne Zusatztaste) auf einen Link in diesem Fenster
 *  zu einer werbefreien Seite der eigenen Domain, und nur, wenn schon ein Werbe-Skript geladen ist. Ohne Skript wechselt der Router wie
 *  bisher, auf der werbefreien Seite lädt dann nichts. true: abgefangen und neu geladen. */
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
  e.preventDefault();
  if (e.stopImmediatePropagation) e.stopImmediatePropagation(); else e.stopPropagation?.();
  reloadAt(u.pathname + u.search + u.hash);
  return true;
}

let guarded = false;
/** Einmal beim Start (src/main.tsx): Klicks am window in der Capture-Phase prüfen, also vor dem Router (React hört erst am Wurzelelement). */
export function guardAdFreeLinks() {
  if (guarded || typeof window === "undefined") return;
  guarded = true;
  window.addEventListener("click", (e) => { onAdFreeClick(e as unknown as ClickLike); }, true);
}

/** Zurück von einer werbefreien Seite auf eine normale (src/App.tsx): Meta-Pixel, OpenAI-Pixel und Google-Tag laden wie beim Laden einer
 *  normalen Seite (src/components/CookieConsent.tsx und src/main.tsx). Die Bedingungen prüfen die Lader selbst. Auf einer werbefreien Seite
 *  tut es nichts. */
export function resumeAds() {
  if (typeof window === "undefined" || adFreePath()) return;
  if (marketingAllowed()) loadPixel();
  syncOaiq();
  syncGads();
}
