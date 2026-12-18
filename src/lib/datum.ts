/*
 * Kalenderdatum in Berlin, eine Quelle für alle Datumsschalter der Aktionen (Black Week, START 39, BACK 39).
 *
 * Vorschau für die Abnahme (Boris, 28.11.2026): ?datum=JJJJ-MM-TT stellt das Datum für diesen Tab ein (sessionStorage), etwa
 * ?datum=2026-12-01 für den Stand nach dem Ende von START 39. Das geht nur lokal (localhost, 127.0.0.1) und in Netlify-Vorschauen
 * (deploy-preview-…, …--….netlify.app), nie auf skill-studios.com, www.skill-studios.com oder stellular-lokum-05d42f.netlify.app.
 * Es gilt immer das spätere Datum von heute und Vorschau: ein beendetes Angebot kommt so nie zurück. ?datum= ohne gültiges Datum
 * beendet die Vorschau im Tab. Solange sie gilt, zeigt src/components/PreviewDate.tsx einen kleinen Hinweis.
 *
 * Keine Imports und kein Zugriff auf window beim Laden: die Netlify Functions bündeln diese Datei mit (netlify/functions/checkout-reminder.mts)
 * und rechnen dort nur mit berlinToday(), die Vorschau gibt es dort nicht.
 */

/** Heutiges Datum in Berlin als JJJJ-MM-TT (Geräteuhr bzw. Serveruhr). */
export const berlinToday = (d: Date = new Date()) => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });

/** TT.MM.JJJJ aus JJJJ-MM-TT, z. B. 30.11.2026. */
export const fmtDatum = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;

const PROD_HOSTS = ["skill-studios.com", "www.skill-studios.com", "stellular-lokum-05d42f.netlify.app"];
/** Vorschau-Datum erlaubt? Nur lokal und in Netlify-Vorschauen, nie in Produktion. */
export function previewAllowed(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (PROD_HOSTS.includes(h)) return false;
  return h === "localhost" || h === "127.0.0.1" || h.startsWith("deploy-preview-") || (h.endsWith(".netlify.app") && h.includes("--"));
}

const PREVIEW_KEY = "skill-vorschau-datum";
const validIso = (s: string) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false; const t = Date.parse(s + "T12:00:00Z"); return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === s; };

/** Vorschau-Datum (JJJJ-MM-TT) oder null. Liest ?datum= aus der Adresse und merkt es im Tab. */
export function previewDatum(): string | null {
  if (typeof window === "undefined" || !previewAllowed(window.location.hostname)) return null;
  let param: string | null = null;
  try { param = new URLSearchParams(window.location.search).get("datum"); } catch { /* ohne Adresse keine Vorschau */ }
  if (param != null) {
    const v = validIso(param) ? param : null;
    try { if (v) sessionStorage.setItem(PREVIEW_KEY, v); else sessionStorage.removeItem(PREVIEW_KEY); } catch { /* Speicher gesperrt: gilt nur für diese Adresse */ }
    return v;
  }
  try { const s = sessionStorage.getItem(PREVIEW_KEY); return s && validIso(s) ? s : null; } catch { return null; }
}

/** Datum für die Aktionsschalter: heute in Berlin, in einer Vorschau das spätere von heute und ?datum=. */
export function campaignToday(): string {
  const today = berlinToday(); const p = previewDatum();
  return p && p > today ? p : today;
}

/** Vorschau als Verschiebung der Uhr um ganze Tage (Countdown der Black Week). Ohne Vorschau 0. */
export function previewShiftMs(): number {
  const today = berlinToday(); const p = previewDatum();
  return p && p > today ? Date.parse(p + "T12:00:00Z") - Date.parse(today + "T12:00:00Z") : 0;
}

/** Text der Tage bis zu einem Enddatum (JJJJ-MM-TT, Berliner Kalendertag): "noch 14 Tage", "nur noch bis morgen", "nur noch heute",
 *  danach leer. Zahl und "Tage" mit geschütztem Leerzeichen, damit "14" nie allein am Zeilenende steht. */
export function daysLeftText(end: string, today: string): string {
  const days = Math.round((Date.parse(end + "T12:00:00Z") - Date.parse(today + "T12:00:00Z")) / 86400000);
  return days > 1 ? `noch ${days}\u00a0Tage` : days === 1 ? "nur noch bis morgen" : days === 0 ? "nur noch heute" : "";
}
