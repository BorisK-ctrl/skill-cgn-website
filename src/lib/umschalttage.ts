/*
 * Umschalttage und Neubau (Auftrag Tarife 2027, D19, Prüfung 29.11.2026). Das vorgerenderte HTML zeigt den Stand des Build-Tags
 * (src/routes.ts, scripts/prerender.mjs): Titel, Description, robots und JSON-LD im Kopf und den Seiteninhalt, bis JavaScript geladen ist.
 * Ein Build vor einem Umschalttag liefert danach den alten Stand an Crawler, Linkvorschauen und Nutzer ohne JavaScript, im Browser schaltet
 * erst die Hydrierung um. Deshalb baut netlify/functions/datum-neubau.mts an jedem Umschalttag kurz nach 00:00 Berliner Zeit neu.
 * Umschalttage (Berliner Datum): TARIFE_START (1.12.2026, Tag nach dem Ende der Black Week, src/config/offers.ts) und der Tag nach dem Ende
 * von START 39, von BACK 39 und des Neujahrsangebots GYM 29 (src/lib/campaigns.ts). Wird ein Ende verschoben, wandert der Neubau mit.
 * Ohne BUILD_HOOK_URL baut nichts von selbst, dann von Hand.
 * Rein: keine Deno-, Node- oder Browser-APIs, Imports mit Dateiendung. Test: npm run test:redirects.
 */
import { START39, BACK39, GYM_DEAL_END } from "./campaigns.ts";
import { TARIFE_START } from "../config/offers.ts";

/** Folgetag als JJJJ-MM-TT, etwa 2026-12-01 nach 2026-11-30 */
export const nextDay = (iso: string) => new Date(Date.parse(iso + "T12:00:00Z") + 86400000).toISOString().slice(0, 10);

/** Alle Umschalttage, sortiert und ohne Doppelte */
export const SWITCH_DAYS: readonly string[] = [...new Set([TARIFE_START, nextDay(START39.end), nextDay(BACK39.end), nextDay(GYM_DEAL_END)])].sort();

/** Heute (Berliner Datum JJJJ-MM-TT) neu bauen? */
export const rebuildDue = (today: string, days: readonly string[] = SWITCH_DAYS) => days.includes(today);

/** Build Hook aus der Netlify-Variable BUILD_HOOK_URL. Nur https://api.netlify.com/build_hooks/<id>, sonst leer (dann kein Aufruf). */
export function buildHookUrl(raw: unknown): string {
  const v = typeof raw === "string" ? raw.trim() : "";
  return /^https:\/\/api\.netlify\.com\/build_hooks\/[A-Za-z0-9]+$/.test(v) ? v : "";
}
