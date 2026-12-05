/*
 * Edge Function: persönliche WhatsApp-Vorschau für den Startmonat. Unter /s/<code> liefert Netlify die vorgerenderte /startmonat
 * (Umschreibung in netlify.toml). WhatsApp liest nur das HTML, kein JavaScript: deshalb setzt diese Funktion Titel und Vorschau-Text
 * mit dem Namen aus dem Link ein, etwa "Sanja schenkt dir einen Monat bei SKILL CGN". Name nur aus Buchstaben (src/lib/startmonat.ts).
 * Dazu Seitenname, Typ und Bildgröße: WhatsApp baut die Vorschau damit zuverlässiger (Test 5.12.2026, WhatsApp Web zeigte nur die Domain).
 * Wirft nie: bei jedem Fehler geht die Seite unverändert raus, onError "bypass" fängt den Rest.
 */
import { codeFromPath } from "../../src/lib/startmonat.ts";

interface EdgeContext { next: () => Promise<Response> }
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
    const html = personalize(await res.text(), g.name, `${url.origin}/s/${encodeURIComponent(g.code)}`);
    const headers = new Headers(res.headers); headers.delete("content-length");
    return new Response(html, { status: res.status, headers });
  } catch { return res; }
}

export const config = { path: "/s/*", onError: "bypass" };
