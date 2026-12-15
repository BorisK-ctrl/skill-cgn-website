/* Prerendering: schreibt für jede Route dist/<pfad>/index.html mit gerendertem HTML, Titel, Description, Robots, Canonical.
   Läuft nach `vite build` (Client) und `vite build --ssr` (Server-Bundle in dist-ssr). */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const root = path.resolve(import.meta.dirname, "..");
const dist = path.join(root, process.env.DIST_DIR || "dist");
const ssrDir = path.join(root, "dist-ssr");
const template = fs.readFileSync(path.join(dist, "index.html"), "utf8");
const { render } = await import(pathToFileURL(path.join(ssrDir, "entry-server.js")).href);
const { ROUTES, SITE_URL } = await import(pathToFileURL(path.join(ssrDir, "entry-server.js")).href);

const esc = s => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
function fill(html, appHtml, r, jsonLd = []) {
  const ld = jsonLd.map(j => `<script type="application/ld+json">${j.replace(/<\//g, "<\\/")}</script>`).join("\n");
  const url = SITE_URL + (r.path === "/404" ? "/" : r.path);
  return html
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(r.title)}</title>`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(r.description)}">`)
    .replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(r.title)}">`)
    .replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(r.description)}">`)
    .replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${url}">`)
    .replace(/<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="${SITE_URL}${r.image || "/img/og.jpg"}">`)
    .replace('<meta name="theme-color"', `<meta name="robots" content="${r.robots || "index,follow"}">\n<link rel="canonical" href="${url}">\n<meta name="theme-color"`)
    .replace('</head>', `${ld ? ld + "\n" : ""}</head>`)
    .replace('<div id="root"></div>', `<div id="root">${appHtml}</div>`);
}

/* Seite ohne Angebot (RouteMeta.redirect, derzeit nur /gym29 ohne VITE_BUNDLE_GYM29_1M beim Build, Auftrag vom 15.12.2026, B-D5): leere
   Seite, die sofort weiterleitet. public/js/weiter.js im Kopf, gleich nach der Referrer-Regel, vor allem anderen (CSP ohne Inline-Skripte),
   ohne JavaScript das meta refresh. Kein Seiteninhalt, also kein Zwischenbild und nie die Startseite. */
const weiter = r => `<script src="/js/weiter.js" data-ziel="${esc(r.redirect)}"></script>\n<noscript><meta http-equiv="refresh" content="0; url=${esc(r.redirect)}"></noscript>\n`;

let n = 0;
for (const r of ROUTES) {
  const { html: rendered, jsonLd } = r.redirect ? { html: "", jsonLd: [] } : await render(r.path === "/404" ? "/__not_found__" : r.path);
  const filled = fill(template, rendered, r, jsonLd);
  const html = r.redirect ? filled.replace('<meta name="theme-color"', `${weiter(r)}<meta name="theme-color"`) : filled;
  // Als <route>.html schreiben: Netlify liefert /start39 dann ohne Trailing-Slash-Redirect aus
  const out = r.path === "/" ? path.join(dist, "index.html") : path.join(dist, r.path.slice(1) + ".html");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
  n++;
}
fs.rmSync(ssrDir, { recursive: true, force: true });
console.log(`prerendered ${n} routes`);
