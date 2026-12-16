/*
 * Edge Function: Weiterleitungen nach Datum, unabhängig vom Zeitpunkt des Deploys (Auftrag Tarife 2027, D11).
 * Ab 1.12.2026 00:00 Berliner Zeit per 302 auf /mitgliedschaft: /blackweek, /onlygym29, /blackmonth, /blackmonth.html, /memberships,
 * /pricing, /checkout, dazu /start39 nach dem Ende von START 39 und /back39 nach dem Ende von BACK 39 (src/lib/campaigns.ts).
 * Unabhängig vom Datum: /cyberweek und /mitgliedschaft/performance (PERFORMANCE wird seit 15.12.2026 nicht mehr verkauft).
 * Die Entscheidung steht in src/lib/redirects.ts (rein, mit Test: npm run test:redirects), dieselbe nutzt der Browser.
 * Vorher und bei jedem anderen Pfad: context.next(), also alles wie bisher (Regeln in netlify.toml, vorgerenderte Seiten).
 * Wirft nie: jeder Fehler führt zu context.next(). onError "bypass" fängt ab, was trotzdem schiefgeht.
 * Die Query der alten Adresse geht mit (UTM, fbclid, gclid). Vorschau (deploy-preview-…, …--….netlify.app, lokal), nie in Produktion:
 * ?datum=JJJJ-MM-TT stellt das Datum vor wie im Browser (src/lib/datum.ts), etwa /blackweek?datum=2026-12-01.
 * Ohne Typ-Import von @netlify/edge-functions: das Paket ist nicht installiert, Netlify braucht ihn nicht.
 */
import { redirectTarget, withSearch } from "../../src/lib/redirects.ts";
import { berlinToday, previewAllowed } from "../../src/lib/datum.ts";

interface EdgeContext { next: () => Promise<Response> }

const validIso = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + "T12:00:00Z")) && new Date(Date.parse(s + "T12:00:00Z")).toISOString().slice(0, 10) === s;

/** Berliner Datum, in Vorschauen das spätere von heute und ?datum= (nur vorwärts, wie campaignToday im Browser). */
export function edgeToday(url: URL, now: Date = new Date()): string {
  const today = berlinToday(now);
  if (!previewAllowed(url.hostname)) return today;
  const d = url.searchParams.get("datum") || "";
  return validIso(d) && d > today ? d : today;
}

/** Ziel mit Query oder "" (keine Weiterleitung). */
export function locationFor(request: Request, now: Date = new Date()): string {
  if (request.method !== "GET" && request.method !== "HEAD") return "";
  const url = new URL(request.url);
  const to = redirectTarget(url.pathname, edgeToday(url, now));
  return to ? withSearch(to, url.search) : "";
}

export default async function datumWeiterleitungen(request: Request, context: EdgeContext): Promise<Response> {
  let location = "";
  try { location = locationFor(request); } catch { location = ""; }
  if (location) {
    try { return new Response(null, { status: 302, headers: { location, "cache-control": "no-store" } }); } catch { /* weiter wie bisher */ }
  }
  return context.next();
}

/* Pfade wörtlich (Netlify liest die Konfiguration beim Build). Gleich REDIRECT_PATHS in src/lib/redirects.ts, der Test prüft das. */
export const config = {
  path: [
    "/blackweek", "/blackweek/", "/blackweek.html",
    "/onlygym29", "/onlygym29/", "/onlygym29.html",
    "/blackmonth", "/blackmonth/", "/blackmonth.html",
    "/memberships", "/memberships/", "/memberships.html",
    "/pricing", "/pricing/", "/pricing.html",
    "/checkout", "/checkout/", "/checkout.html",
    "/start39", "/start39/", "/start39.html",
    "/back39", "/back39/", "/back39.html",
    "/cyberweek", "/cyberweek/", "/cyberweek.html",
    "/mitgliedschaft/performance", "/mitgliedschaft/performance/", "/mitgliedschaft/performance.html",
  ],
  onError: "bypass",
};
