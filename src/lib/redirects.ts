/*
 * Weiterleitungen nach Datum (Auftrag Tarife 2027, D11 und D14). Eine Entscheidung für Server und Browser:
 * die Edge Function netlify/edge-functions/datum-weiterleitungen.ts fragt hier bei jedem Aufruf, src/components/DateRedirect.tsx bei jedem
 * Seitenwechsel in der App. So hängt nichts am Zeitpunkt des Deploys, und offene Tabs verhalten sich wie ein neuer Aufruf.
 *
 * Ab 1.12.2026 00:00 Berliner Zeit (TARIFE_START in src/config/offers.ts) per 302 auf /mitgliedschaft:
 *   /blackweek (nicht /blackweek/danke), /onlygym29, /blackmonth (auch /blackmonth.html), /memberships, /pricing, /checkout,
 *   /start39 nach dem Ende von START 39 und /back39 nach dem Ende von BACK 39 (Enddaten in src/lib/campaigns.ts, einschließlich).
 * Vorher nichts, dann gelten die Regeln in netlify.toml wie bisher. Endet START 39 vor dem 1.12., zeigt /start39 bis dahin weiter
 * "beendet" (src/components/CampaignEnded.tsx). /danke, /blackweek/danke und /blackmonth/danke bleiben erreichbar.
 *
 * Rein: keine Deno- oder Node-APIs, keine Browser-APIs, Imports mit Dateiendung (Deno und Node verlangen sie). Test: npm run test:redirects.
 */
import { START39, BACK39 } from "./campaigns.ts";
import { TARIFE_START } from "../config/offers.ts";

export const TARIFE_TARGET = "/mitgliedschaft";
/** Ab TARIFE_START immer auf /mitgliedschaft */
const FROM_TARIFE_START = ["/blackweek", "/onlygym29", "/blackmonth", "/memberships", "/pricing", "/checkout"] as const;

export interface RedirectDates { tarifeStart: string; start39End: string; back39End: string }
export const REDIRECT_DATES: RedirectDates = { tarifeStart: TARIFE_START, start39End: START39.end, back39End: BACK39.end };

/** Vergleichbarer Pfad: klein, ohne Schrägstrich am Ende, ohne .html. "/BlackMonth.html" und "/blackmonth/" werden "/blackmonth". */
export function normPath(pathname: string): string {
  let p = String(pathname || "/");
  try { p = decodeURIComponent(p); } catch { /* kaputte Kodierung: Pfad wie er ist */ }
  p = p.toLowerCase().replace(/\/+$/, "") || "/";
  return p.endsWith(".html") ? p.slice(0, -5) || "/" : p;
}

/** Ziel der Weiterleitung oder null. today = Berliner Datum JJJJ-MM-TT (Server: berlinToday, Browser: campaignToday mit Vorschau). */
/* Cyber Week 1. bis 6.12.2026 (Boris 30.11.): alte Deal-Adressen führen auf /cyberweek, /cyberweek nach dem 6.12. auf /mitgliedschaft */
export const CYBER_WEEK_DAYS = { start: "2026-12-01", end: "2026-12-06" } as const;
const TO_CYBER = ["/blackweek", "/onlygym29", "/blackmonth"];
export function redirectTarget(pathname: string, today: string, dates: RedirectDates = REDIRECT_DATES): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) return null;
  const p = normPath(pathname);
  if (p === "/cyberweek") return today > CYBER_WEEK_DAYS.end ? TARIFE_TARGET : null;
  if (today < dates.tarifeStart) return null;
  if (TO_CYBER.includes(p) && today >= CYBER_WEEK_DAYS.start && today <= CYBER_WEEK_DAYS.end) return "/cyberweek";
  if ((FROM_TARIFE_START as readonly string[]).includes(p)) return TARIFE_TARGET;
  if (p === "/start39" && today > dates.start39End) return TARIFE_TARGET;
  if (p === "/back39" && today > dates.back39End) return TARIFE_TARGET;
  return null;
}

/** Ziel mit der Query der alten Adresse (UTM, fbclid, gclid und ?datum= in Vorschauen gehen mit), wie bei den Regeln in netlify.toml. */
export const withSearch = (target: string, search: string) => target + (search && search !== "?" ? (search.startsWith("?") ? search : "?" + search) : "");

/** Alle Pfade, auf denen die Edge Function läuft, je mit Schrägstrich am Ende und als .html. Die Edge Function führt die Liste wörtlich
 *  (Netlify liest ihre Konfiguration beim Build), npm run test:redirects prüft, dass beide gleich sind. */
export const REDIRECT_PATHS: readonly string[] = [...FROM_TARIFE_START, "/start39", "/back39", "/cyberweek"].flatMap(p => [p, `${p}/`, `${p}.html`]);
