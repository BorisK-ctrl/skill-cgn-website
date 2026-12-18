/*
 * Zähler GYM 29 auf dem Server (Auftrag Boris vom 15.12.2026, Teil B, B-D4). Rein, ohne Speicher, Netz und process.env, damit
 * npm run test:gym29 jeden Fall prüft. Lesen und Schreiben macht netlify/functions/gym29-plaetze.mts über lib/store.ts.
 * Keine Personendaten: gespeichert ist nur die Zahl der verkauften Mitgliedschaften GYM 29 mit dem Zeitpunkt der Meldung.
 * Die Zahl der Plätze (500) steht in src/config/offers.ts (GYM29.places), sie ist kein Preis.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { GYM29 } from "../../../src/config/offers.ts";

/** Älter als 8 Tage: Die Zahl gilt als veraltet, die Seite blendet den Zähler aus (B-D4). */
export const MAX_AGE_MS = 8 * 24 * 3600 * 1000;
/** Größte Zahl, die eine Meldung haben darf */
export const MAX_MEMBERS = 100000;

/** Zahl aus einer Meldung: ganze Zahl von 0 bis 100000, sonst undefined (auch keine Zahl als Text). */
export const cleanMembers = (v: unknown): number | undefined =>
  typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= MAX_MEMBERS ? v : undefined;

export interface PlacesBody { frei: number | null; gesamt?: number; stand?: string }
/** Antwort für GET /api/gym29-plaetze aus dem gespeicherten Eintrag: frei = Plätze minus Mitglieder, nie unter 0, dazu gesamt und stand
 *  (Zeitpunkt der Meldung). Ohne Eintrag, mit unlesbarem Eintrag oder älter als 8 Tage { frei: null }, dann ist der Zähler aus. */
export function placesBody(rec: unknown, now: number, places: number = GYM29.places): PlacesBody {
  const r = rec && typeof rec === "object" ? (rec as { mitglieder?: unknown; at?: unknown }) : null;
  const n = r ? cleanMembers(r.mitglieder) : undefined;
  const at = r && typeof r.at === "string" ? Date.parse(r.at) : NaN;
  if (n === undefined || !Number.isFinite(at) || now - at > MAX_AGE_MS) return { frei: null };
  return { frei: Math.max(0, places - n), gesamt: places, stand: new Date(at).toISOString() };
}

/* Vergleich in konstanter Zeit: beide Seiten erst hashen, dann gleich lange Puffer vergleichen (wie hasApiToken in lib/skilltool2.ts auf dem
   Zweig feat/skilltool2) */
const same = (a: string, b: string) => timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());
/** Token eingerichtet? Mindestens 32 Zeichen, sonst gilt die Route als nicht eingerichtet (503). */
export const tokenReady = (token: unknown): boolean => typeof token === "string" && token.length >= 32;
/** Kopfzeile Authorization: "Bearer <SKILLTOOL2_API_TOKEN>"? Ohne eingerichteten Token immer false. */
export function bearerOk(header: string | null | undefined, token: unknown): boolean {
  if (!tokenReady(token)) return false;
  const m = /^Bearer\s+(\S{1,200})$/.exec(String(header || ""));
  return !!m && same(m[1], token as string);
}
