/*
 * Ist der Cookie-Banner gerade offen? Für die feste Leiste auf /gym29 (Auftrag Boris vom 15.12.2026, B3 Punkt 10): Sie darf den Banner nie
 * verdecken und bleibt weg, solange er offen ist. src/components/CookieConsent.tsx meldet jeden Wechsel, Text und Ablauf des Banners
 * bleiben unverändert. Ohne window (Prerendering) immer zu.
 */
export const COOKIE_BANNER_EVENT = "skill-cookie-banner";
let open = false;

/** Banner jetzt offen? */
export const cookieBannerOpen = (): boolean => open;

/** Nur src/components/CookieConsent.tsx: neuen Stand melden. */
export function setCookieBannerOpen(next: boolean): void {
  if (open === next) return;
  open = next;
  try { window.dispatchEvent(new CustomEvent(COOKIE_BANNER_EVENT, { detail: next })); } catch { /* ohne window: nichts zu melden */ }
}
