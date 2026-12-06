/*
 * Edge Function: persönliche WhatsApp-Vorschau für den Startmonat. Unter /s/<code> liefert Netlify die vorgerenderte /startmonat
 * (Umschreibung in netlify.toml). WhatsApp liest nur das HTML, kein JavaScript: deshalb setzt diese Funktion Titel und Vorschau-Text
 * mit dem Namen aus dem Link ein, etwa "Sanja schenkt dir einen Monat bei SKILL CGN". Name nur aus Buchstaben (src/lib/startmonat.ts).
 * Dazu Seitenname, Typ und Bildgröße: WhatsApp baut die Vorschau damit zuverlässiger (Test 5.12.2026, WhatsApp Web zeigte nur die Domain).
 * Wirft nie: bei jedem Fehler geht die Seite unverändert raus, onError "bypass" fängt den Rest.
 * Zähler (Boris 6.12.2026, "sehen wir, wie oft das weitergeleitet wird?"): je Aufruf ein leerer Eintrag im Blob-Store "startmonat"
 * unter e/<code>/<art>/<zeit>-<zufall>. Art "geteilt" = eine App holt die Vorschau (WhatsApp und Co., also wurde der Link verschickt),
 * "geoeffnet" = ein Mensch öffnet den Link. Suchmaschinen und andere Bots zählen nicht. Keine IP, kein Gerät, keine Besucherdaten,
 * nur Code und Zeit. Ein Eintrag je Aufruf statt eines Zählers: kein Verlust, wenn zwei gleichzeitig kommen. Auswertung: startmonat-report.
 */
import { getStore } from "@netlify/blobs";
import { codeFromPath } from "../../src/lib/startmonat.ts";

interface EdgeContext { next: () => Promise<Response>; waitUntil?: (p: Promise<unknown>) => void }
const PREVIEW = /whatsapp|facebookexternalhit|facebot|telegrambot|twitterbot|slackbot|discordbot|linkedinbot|skypeuripreview|signal|viber|snapchat|pinterest|embedly|iframely/i;
const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|curl|wget|python|node-fetch|axios|go-http|java\//i;
/** Art des Aufrufs aus dem User-Agent: Vorschau einer App (= geteilt), Mensch (= geöffnet) oder sonstiger Bot (null, zählt nicht). */
export function visitKind(ua: string | null): "geteilt" | "geoeffnet" | null {
  const u = ua || "";
  if (PREVIEW.test(u)) return "geteilt";
  if (!u || BOT.test(u)) return null;
  return "geoeffnet";
}
async function count(code: string, kind: string) {
  try {
    const key = `e/${code}/${kind}/${new Date().toISOString().replace(/[:.]/g, "")}-${crypto.randomUUID().slice(0, 8)}`;
    await getStore("startmonat").set(key, "");
  } catch (e) { console.log("startmonat zaehler", String(e)); }
}
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

export function personalize(html: string, name: string, url: string): string {
  const title = esc(`${name} schenkt dir einen Monat bei SKILL CGN`);
  const desc = esc(`Ein Geschenk von ${name}: ein Monat Training mit Coach, 3D-Körperscan und Plan nach Maß. Schon im Dezember zusammen starten.`);
  return html
    .replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`)
    .replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${title}">`)
    .replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${desc}">`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${desc}">`)
    .replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${esc(url)}">`
      + `\n<meta property="og:type" content="website">\n<meta property="og:site_name" content="SKILL CGN">\n<meta property="og:locale" content="de_DE">`
      + `\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n<meta property="og:image:type" content="image/jpeg">`
      + `\n<meta property="og:image:alt" content="${esc(`Geschenk von ${name}: ein Monat bei SKILL CGN`)}">\n<meta name="twitter:card" content="summary_large_image">`);
}

export default async function startmonatVorschau(request: Request, context: EdgeContext): Promise<Response> {
  const res = await context.next();
  try {
    const url = new URL(request.url);
    const g = codeFromPath(url.pathname);
    if (!g || !(res.headers.get("content-type") || "").includes("text/html")) return res;
    const kind = request.method === "GET" ? visitKind(request.headers.get("user-agent")) : null;
    if (kind) { const job = count(g.code, kind); if (context.waitUntil) context.waitUntil(job); else await job; }
    const html = personalize(await res.text(), g.name, `${url.origin}/s/${encodeURIComponent(g.code)}`);
    const headers = new Headers(res.headers); headers.delete("content-length");
    return new Response(html, { status: res.status, headers });
  } catch { return res; }
}

export const config = { path: "/s/*", onError: "bypass" };
