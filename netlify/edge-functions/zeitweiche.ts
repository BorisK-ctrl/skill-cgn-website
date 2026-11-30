/*
 * Zeitgesteuerte Weiterleitungen (Tarife 2027). Redirects in netlify.toml wirken ab dem Deploy sofort und kennen keine Uhrzeit,
 * deshalb hier als Edge Function. Edge Functions laufen vor den Redirects aus netlify.toml: vor dem Stichtag geht die Anfrage
 * unverändert weiter (context.next(), also auch die bestehenden Regeln /blackmonth -> /blackweek, /onlygym29 -> /blackweek).
 *
 * Cyber Week (Entscheidung Boris 30.11.2026), alles 302:
 *   bis 30.11.2026 23:59: /cyberweek -> /blackweek (nichts vorzeitig sichtbar), /blackweek usw. unverändert.
 *   1.12.2026 00:00 bis 6.12.2026 23:59: /blackweek, /onlygym29, /blackmonth -> /cyberweek, /cyberweek wird ausgeliefert.
 *   ab 7.12.2026 00:00: /cyberweek, /blackweek, /onlygym29, /blackmonth -> /mitgliedschaft.
 *   /blackweek/danke und /cyberweek/danke sind nicht betroffen (laufende Bestellungen).
 *   angebot.skill-studios.com/* zeigt per netlify.toml auf /blackweek und folgt damit derselben Kette.
 * Ab 1.12.2026 00:00 Berlin (Entscheidung Boris 30.11.): /start39 -> /mitgliedschaft (302), /start39 fliegt aus der sitemap.xml.
 * Gleiche Zeitpunkte im Browser: src/lib/zeitplan.ts.
 *
 * Test in der Deploy Preview (nur *.netlify.app, nie auf skill-studios.com): ?zeitweiche=2027-01-01T00:00:00%2B01:00 simuliert das Datum.
 */
const BLACK_WEEK_OFF_AT = Date.parse("2026-12-01T00:00:00+01:00");
const CYBER_WEEK_START_AT = Date.parse("2026-12-01T00:00:00+01:00");
const CYBER_WEEK_OFF_AT = Date.parse("2026-12-07T00:00:00+01:00");
const CYBER_WEEK_PATHS = new Set(["/cyberweek", "/cyberweek.html"]);
const START39_OFF_AT = Date.parse("2026-12-01T00:00:00+01:00");
const BLACK_WEEK_PATHS = new Set(["/blackweek", "/blackweek.html", "/onlygym29", "/blackmonth", "/blackmonth.html"]);
const START39_PATHS = new Set(["/start39", "/start39.html"]);

/** Ziel der Weiterleitung oder null. Reine Funktion, damit sie sich ohne Netlify testen lässt. */
export function target(pathname: string, now: number): string | null {
  const p = pathname.replace(/\/+$/, "") || "/";
  if (BLACK_WEEK_PATHS.has(p) && now >= BLACK_WEEK_OFF_AT) return now >= CYBER_WEEK_START_AT && now < CYBER_WEEK_OFF_AT ? "/cyberweek" : "/mitgliedschaft";
  if (CYBER_WEEK_PATHS.has(p)) return now < CYBER_WEEK_START_AT ? "/blackweek" : now >= CYBER_WEEK_OFF_AT ? "/mitgliedschaft" : null;
  if (START39_PATHS.has(p) && now >= START39_OFF_AT) return "/mitgliedschaft";
  return null;
}
export const sitemapWithoutStart39 = (xml: string) => xml.split("\n").filter(l => !/<loc>[^<]*\/start39<\/loc>/.test(l)).join("\n");

function nowFor(url: URL): number {
  const sim = url.searchParams.get("zeitweiche");
  if (sim && url.hostname.endsWith(".netlify.app")) { const t = Date.parse(sim); if (Number.isFinite(t)) return t; }
  return Date.now();
}

export default async (request: Request, context: { next: () => Promise<Response> }) => {
  const url = new URL(request.url);
  const now = nowFor(url);
  if (url.pathname === "/sitemap.xml") {
    if (now < START39_OFF_AT) return context.next();
    const res = await context.next();
    return new Response(sitemapWithoutStart39(await res.text()), { status: res.status, headers: res.headers });
  }
  const to = target(url.pathname, now);
  if (!to) return context.next();
  const dest = new URL(to, url);
  url.searchParams.delete("zeitweiche");
  dest.search = url.search; // UTM und Klick-IDs mitnehmen
  return new Response(null, { status: 302, headers: { Location: dest.pathname + dest.search, "Cache-Control": "no-store" } });
};

export const config = {
  path: ["/blackweek", "/blackweek/", "/blackweek.html", "/onlygym29", "/onlygym29/", "/blackmonth", "/blackmonth/", "/blackmonth.html", "/start39", "/start39/", "/start39.html", "/cyberweek", "/cyberweek/", "/cyberweek.html", "/sitemap.xml"],
};
