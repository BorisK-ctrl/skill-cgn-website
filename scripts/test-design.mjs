/* Test Gestaltung (Auftrag Boris vom 15.12.2026, Teil C, DESIGN.md) in Node, ohne Browser und ohne Netz:
   - 6-Wochen-Challenge (src/config/challenge.ts): eingeschaltet nur vollständig, kein Preis in der Datei, auf der Startseite nur hinter
     challengeOn und ohne Preis. Solange sie aus ist, fehlt sie auch im vorgerenderten HTML.
   - Startseite (src/pages/Home.tsx): nur die Abschnitte aus C4 in dieser Reihenfolge (data-home), jeder Abschnitt trägt data-home, die
     Flächenliste SECTIONS in derselben Reihenfolge. Liegt ein Build in dist/, prüft der Test auch dist/index.html.
   - Farben nur aus der Palette (DESIGN.md): Hex, rgb und Tailwind-Klassen in src, index.html und tailwind.config.js. Ältere Seiten mit
     eigenen Farben stehen in LEGACY mit ihrer Anzahl, dort darf es nur weniger werden, nie mehr.
   - Gelb mit Deckkraft (bg-primary/10, rgb(251 255 0 / 0.045) und so weiter) nur in den Stufen aus DESIGN.md, ältere Seiten mit weiteren
     Stufen in TINT_LEGACY mit ihrer Anzahl.
   - Keine Rundungen, keine Schatten, kein Glas-Effekt: keine Klassen rounded-, shadow-, drop-shadow, backdrop-blur, in CSS kein
     box-shadow, text-shadow oder border-radius außer none und 0.
   - prefers-reduced-motion: die Regel in src/styles/index.css schaltet Animationen, Übergänge und Einblendungen ab, src/lib/reveal.ts
     fragt die Einstellung ab und blendet dann nichts ein.
   Aufruf: npm run test:design */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir, stat } from "node:fs/promises";
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = p => readFile(path.join(root, p), "utf8");
const rel = p => path.relative(root, p).split(path.sep).join("/");

async function walk(dir, out = []) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) await walk(p, out);
    else out.push(p);
  }
  return out;
}
const sourceFiles = async () => [
  ...(await walk(path.join(root, "src"))).filter(p => /\.(tsx?|css|m?js|html)$/.test(p)),
  path.join(root, "index.html"),
  path.join(root, "tailwind.config.js"),
];

/* Kommentare entfernen (JS, TS, CSS), damit Beschreibungen nicht als Inhalt zählen. Zeichenketten mit // (Adressen) bleiben erhalten. */
const stripComments = s => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");

// ─── Challenge ────────────────────────────────────────────────────────────────

const { CHALLENGE, challengeMissing, challengeOn } = await import(pathToFileURL(path.join(root, "src/config/challenge.ts")).href);

const FULL = {
  enabled: true, start: "2027-01-11", eyebrow: "Dachzeile", title: ["Zeile eins", "Zeile zwei"], text: "Text.",
  points: ["Punkt eins", "Punkt zwei"], cta: "Knopf", path: "/beispiel",
};

test("Challenge: eingeschaltet nur mit allen Inhalten", () => {
  if (CHALLENGE.enabled) assert.deepEqual(challengeMissing(CHALLENGE), [], `Challenge ist eingeschaltet, es fehlt: ${challengeMissing(CHALLENGE).join(", ")}`);
  else assert.equal(challengeOn(CHALLENGE), false);
});

test("Challenge: Schalter und Pflichtfelder (challengeOn, challengeMissing)", () => {
  assert.equal(challengeOn(FULL), true);
  assert.equal(challengeOn({ ...FULL, enabled: false }), false, "aus bleibt aus, auch mit Inhalt");
  const empty = { enabled: true, start: "2027-01-11", eyebrow: "", title: ["", ""], text: "", points: [], cta: "", path: "" };
  assert.equal(challengeOn(empty), false, "eingeschaltet ohne Inhalt zeigt nichts");
  assert.deepEqual(challengeMissing(empty), ["eyebrow", "title", "text", "points", "cta", "path"]);
  assert.deepEqual(challengeMissing({ ...FULL, start: "11.01.2027" }), ["start"]);
  assert.deepEqual(challengeMissing({ ...FULL, title: ["Zeile eins", " "] }), ["title"]);
  assert.deepEqual(challengeMissing({ ...FULL, points: ["Punkt", ""] }), ["points"]);
  for (const p of ["/", "https://example.com", "beispiel", "/Beispiel"]) assert.deepEqual(challengeMissing({ ...FULL, path: p }), ["path"], p);
});

test("Challenge: kein Preis in src/config/challenge.ts", async () => {
  const code = stripComments(await read("src/config/challenge.ts"));
  for (const [what, re] of [
    ["Eurozeichen", /€/],
    ["EUR, Euro oder Cent", /\b(eur|euro|cent)\b/i],
    ["Betrag mit Nachkommastellen", /\d+[,.]\d{2}(?!\d)/],
    ["Betrag mit ,-", /\d+\s*,-/],
    ["Feld für einen Preis", /\b(price|prices|preis\w*|kosten|fee|fees|geb(ü|ue)hr\w*|betrag|amount|rate)\b/i],
  ]) assert.doesNotMatch(code, re, `${what} in src/config/challenge.ts. Preise stehen nie im Code (CLAUDE.md).`);
});

// ─── Startseite ───────────────────────────────────────────────────────────────

/* Reihenfolge nach C4. aktion ist die Aktionsleiste, challenge steht nur bei eingeschalteter Challenge auf der Seite. */
const ORDER = ["aktion", "hero", "reviews", "tarife", "start", "challenge", "fotos", "pt", "standort", "faq", "schluss"];
const homeKeys = s => [...s.matchAll(/data-home="([^"]+)"/g)].map(m => m[1]);

test("Startseite: Abschnitte nur aus C4, in dieser Reihenfolge", async () => {
  const src = await read("src/pages/Home.tsx");
  assert.deepEqual(homeKeys(src), ORDER, "data-home in src/pages/Home.tsx weicht von C4 ab");
  const sections = [...src.matchAll(/<section\b[^>]*>/g)].map(m => m[0]);
  assert.ok(sections.length >= ORDER.length - 1, "zu wenige Abschnitte");
  for (const s of sections) assert.match(s, /\bdata-home="/, `Abschnitt ohne data-home: ${s.slice(0, 80)}`);
  /* Flächen: SECTIONS (Abschnitte nach dem Hero) in derselben Reihenfolge, sonst stimmt der Wechsel Schwarz und Anthrazit nicht */
  const list = src.match(/const SECTIONS\b[^=]*=\s*\[([\s\S]*?)\];/);
  assert.ok(list, "SECTIONS fehlt in src/pages/Home.tsx");
  assert.deepEqual([...list[1].matchAll(/"([a-z]+)"/g)].map(m => m[1]), ORDER.slice(2), "SECTIONS weicht von C4 ab");
});

test("Startseite: Challenge nur hinter challengeOn, ohne Preis", async () => {
  const src = await read("src/pages/Home.tsx");
  const gate = src.match(/\{\s*([\w.()]+)\s*&&\s*\(?\s*<section\s+data-home="challenge"/);
  assert.ok(gate, "der Abschnitt der Challenge steht nicht hinter einer Bedingung");
  const cond = gate[1];
  assert.ok(cond === "challengeOn()" || new RegExp(`const\\s+${cond.replace(/[.()]/g, "\\$&")}\\s*=\\s*challengeOn\\(\\)`).test(src), `Bedingung ${cond} ist nicht challengeOn()`);
  const start = src.indexOf('data-home="challenge"');
  const block = src.slice(start, src.indexOf("</section>", start));
  assert.doesNotMatch(block, /€|fmtPrice|offerPrice|price|Preis/i, "Preis im Abschnitt der Challenge");
});

test("Startseite: vorgerendertes HTML (dist/index.html) in der Reihenfolge aus C4", async t => {
  const file = path.join(root, "dist/index.html");
  if (!existsSync(file)) return t.skip("kein Build in dist/");
  const html = await readFile(file, "utf8");
  const keys = homeKeys(html);
  if (!keys.length) return t.skip("dist/index.html ist älter als die Abschnitte mit data-home, erst npm run build");
  const expected = ORDER.filter(k => k !== "challenge" || challengeOn(CHALLENGE));
  assert.deepEqual(keys.filter(k => k !== "aktion"), expected.filter(k => k !== "aktion"), "Abschnitte im HTML weichen von C4 ab");
  if (!challengeOn(CHALLENGE)) assert.ok(!keys.includes("challenge") && !html.includes('id="challenge"'), "Challenge im HTML, obwohl sie aus ist");
});

// ─── Farben ───────────────────────────────────────────────────────────────────

/* Palette aus DESIGN.md: Schwarz, Anthrazit, Gelb, Grau (zwei), Weiß und die Linie */
const PALETTE = ["000000", "2a3133", "fbff00", "b0b8bc", "d4d9db", "ffffff", "3a4547"];
/* Ältere Seiten und Abschnitte mit eigenen Farben, Stand 16.12.2026 (vor Teil C). Nur weniger, nie mehr. Brand.tsx zeigt Farben aus dem
   Brand Book als Inhalt. */
const LEGACY = {
  "src/components/CampaignLanding.tsx": { "111516": 3 },
  "src/pages/Back39.tsx": { "1a2224": 1 },
  "src/pages/BlackMonth.tsx": { "111516": 1 },
  "src/pages/BlackMonthDanke.tsx": { "1a2224": 1 },
  "src/pages/Brand.tsx": { "f1fe57": 1, "ffe000": 1 },
  "src/pages/Checkout.tsx": { "33403f": 1 },
  "src/pages/Startmonat.tsx": { "1f272a": 1, "45525a": 1, "56656b": 1, "e6ea00": 2, "c9cc00": 1, "d9dcdd": 1, "07090a": 5, "2a2a12": 1, "11140f": 1, "1b2224": 1 },
};
const norm = h => {
  h = h.toLowerCase();
  if (h.length === 3 || h.length === 4) h = [...h.slice(0, 3)].map(c => c + c).join("");
  return h.slice(0, 6);
};
const rgbHex = (r, g, b) => [r, g, b].map(n => Number(n).toString(16).padStart(2, "0")).join("");

test("Farben: nur die Palette aus DESIGN.md", async () => {
  const bad = [];
  for (const file of await sourceFiles()) {
    const name = rel(file);
    const s = await readFile(file, "utf8");
    const count = {};
    for (const m of s.matchAll(/(?<![&\w])#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/g)) {
      const h = norm(m[1]);
      if (!PALETTE.includes(h)) count[h] = (count[h] || 0) + 1;
    }
    for (const m of s.matchAll(/%23([0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![\w])/g)) {
      const h = norm(m[1]);
      if (!PALETTE.includes(h)) count[h] = (count[h] || 0) + 1;
    }
    for (const [h, n] of Object.entries(count)) {
      const allowed = LEGACY[name]?.[h] ?? 0;
      if (n > allowed) bad.push(`${name}: #${h} (${n}×${allowed ? `, erlaubt ${allowed}` : ""})`);
    }
    for (const m of s.matchAll(/rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/g)) {
      const h = rgbHex(m[1], m[2], m[3]);
      if (!PALETTE.includes(h)) bad.push(`${name}: ${m[0]})`);
    }
    for (const m of s.matchAll(/hsla?\((?!\s*var\()[^)]*\)/g)) bad.push(`${name}: ${m[0]}`);
    for (const m of s.matchAll(/\b(?:bg|text|border|from|via|to|ring|fill|stroke|outline|decoration|divide|placeholder|accent|caret|shadow)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/g)) bad.push(`${name}: ${m[0]}`);
  }
  assert.deepEqual(bad, [], `Farben außerhalb der Palette:\n${bad.join("\n")}`);
});

/* Gelb mit Deckkraft, Stufen aus DESIGN.md (Farben): Fläche 5, 10 und 20 %, Rahmen 60 %, in CSS die Linien des Rasters im Hero
   (.campaign-grid) mit 4,5 %. Ältere Seiten mit weiteren Stufen, Stand 16.12.2026, nur weniger, nie mehr. */
const TINT_OK = ["bg/5", "bg/10", "bg/20", "border/60", "rgb/0.045"];
const TINT_LEGACY = {
  "src/pages/Classes.tsx": { "bg/15": 1, "bg/25": 1, "bg/90": 1, "border/30": 4, "text/30": 1, "text/60": 2, "text/80": 1 },
  "src/pages/Kursplan.tsx": { "bg/90": 2, "text/80": 1 },
  "src/pages/Memberships.tsx": { "text/80": 1 },
  "src/pages/NotFound.tsx": { "bg/90": 1 },
  "src/pages/PersonalTraining.tsx": { "border/40": 2 },
  "src/pages/Shop.tsx": { "bg/90": 1, "border/50": 1, "text/80": 1 },
  "src/pages/ShopDanke.tsx": { "bg/90": 1 },
  "src/styles/index.css": { "rgb/0.55": 1, "rgb/0.72": 1 },
  /* Cookie-Banner wie im Live-Stand, er ist die Einwilligung, eine Änderung nur mit dem Anwalt (Test Cookie-Banner unten) */
  "src/components/CookieConsent.tsx": { "bg/90": 1 },
};

test("Farben: Gelb mit Deckkraft nur in den Stufen aus DESIGN.md", async () => {
  const bad = [];
  for (const file of await sourceFiles()) {
    const name = rel(file);
    const s = stripComments(await readFile(file, "utf8"));
    const count = {};
    const add = k => { if (!TINT_OK.includes(k)) count[k] = (count[k] || 0) + 1; };
    for (const m of s.matchAll(/\b(bg|text|border|from|via|to|ring|outline|fill|stroke|decoration|divide|placeholder|accent|caret)(?:-[trblxy])?-(?:primary|yellow|accent|ring|destructive|\[#fbff00\])\/(\[[^\]]+\]|[\d.]+)/gi)) add(`${m[1].toLowerCase()}/${m[2]}`);
    for (const m of s.matchAll(/rgba?\(\s*251[\s,]+255[\s,]+0\s*[,/]\s*([\d.]+%?)\s*\)/g)) add(`rgb/${m[1]}`);
    for (const [k, n] of Object.entries(count)) {
      const allowed = TINT_LEGACY[name]?.[k] ?? 0;
      if (n > allowed) bad.push(`${name}: Gelb ${k} (${n}×${allowed ? `, erlaubt ${allowed}` : ""})`);
    }
  }
  assert.deepEqual(bad, [], `Gelb mit Deckkraft außerhalb der Stufen aus DESIGN.md (Fläche 5, 10 und 20 %, Rahmen 60 %):\n${bad.join("\n")}`);
});

// ─── Kanten, Schatten, Glas ───────────────────────────────────────────────────

/* Cookie-Banner wie im Live-Stand, er ist die Einwilligung, eine Änderung nur mit dem Anwalt (Test Cookie-Banner unten) */
const SHADOW_LEGACY = { "src/components/CookieConsent.tsx": ["shadow-[0_-4px_20px_rgba(0,0,0,0.5)]"] };

test("Keine Rundungen, keine Schatten, kein Glas-Effekt", async () => {
  const bad = [];
  for (const file of await sourceFiles()) {
    const name = rel(file);
    const raw = await readFile(file, "utf8");
    const s = stripComments(raw);
    const allow = [...(SHADOW_LEGACY[name] ?? [])];
    for (const m of s.matchAll(/(?:^|[\s"'`:!{(,])((?:rounded|shadow|drop-shadow)(?:-[\w[\]#.,()/%-]*)?)(?=$|[\s"'`},)])/gm)) {
      const i = allow.indexOf(m[1]);
      if (i >= 0) allow.splice(i, 1); else bad.push(`${name}: Klasse ${m[1]}`);
    }
    for (const m of s.matchAll(/\bbackdrop-(?:blur|filter)\b[^\s"'`;]*/g)) bad.push(`${name}: ${m[0]}`);
    if (name.endsWith(".css")) {
      for (const m of s.matchAll(/\.(?:rounded|shadow)[\w-]*/g)) bad.push(`${name}: Selektor ${m[0]}`);
      for (const m of s.matchAll(/(box-shadow|text-shadow)\s*:\s*([^;}]+)/g)) if (!/^none(\s*!important)?$/.test(m[2].trim())) bad.push(`${name}: ${m[1]}: ${m[2].trim()}`);
      for (const m of s.matchAll(/border(?:-[a-z]+)*-radius\s*:\s*([^;}]+)/g)) if (!/^0(px)?(\s*!important)?$/.test(m[1].trim())) bad.push(`${name}: border-radius: ${m[1].trim()}`);
      for (const m of s.matchAll(/drop-shadow\(/g)) bad.push(`${name}: ${m[0]}`);
    }
  }
  assert.deepEqual(bad, [], `Rundung, Schatten oder Glas:\n${bad.join("\n")}`);
});

// ─── Bewegung ─────────────────────────────────────────────────────────────────

/* Inhalte aller @media-Blöcke, deren Bedingung passt (Klammern gezählt) */
function mediaBlocks(css, cond) {
  const out = [];
  for (const m of css.matchAll(new RegExp(cond.source, "g"))) {
    const open = css.indexOf("{", m.index);
    let depth = 0;
    for (let i = open; i < css.length; i++) {
      if (css[i] === "{") depth++;
      else if (css[i] === "}" && --depth === 0) { out.push(css.slice(open + 1, i)); break; }
    }
  }
  return out;
}

/* Cookie-Banner: Er ist die Einwilligung. Elemente, Klassen, Texte, Links und Knöpfe (samt ihrer Wahl) stehen hier wie im Live-Stand
   (src/components/CookieConsent.tsx auf main am 16.12.2026). Neu und erlaubt sind nur ref und data-cookie-banner, die man nicht sieht. Eine
   Änderung nur mit dem Anwalt, dann diese Liste im selben Commit anpassen. */
const COOKIE_BANNER = [
  "<div className=\"fixed bottom-0 left-0 right-0 z-50 animate-slide-in-from-bottom\">",
  "<div className=\"border-t-2 border-[#FBFF00] bg-[#2A3133] px-4 py-4 shadow-[0_-4px_20px_rgba(0,0,0,0.5)] md:px-8 md:py-5\">",
  "<div className=\"mx-auto flex max-w-6xl flex-col items-start gap-4 md:flex-row md:items-center\">",
  "<div className=\"min-w-0 flex-1\">",
  "<p className=\"text-xs leading-relaxed text-white/90 md:text-sm\">",
  "Notwendige Funktionen laufen ohne Marketing-Cookies. Meta-Pixel, die ChatGPT-Ads-Messung von OpenAI und personalisierte Werbemessung werden erst nach deiner Zustimmung geladen.",
  "{\" \"}",
  "<Link to=\"/datenschutz\" className=\"font-medium text-[#FBFF00] hover:underline\">",
  "Datenschutz",
  "</Link>",
  "{\" · \"}",
  "<Link to=\"/impressum\" className=\"font-medium text-[#FBFF00] hover:underline\">",
  "Impressum",
  "</Link>",
  "</p>",
  "</div>",
  "<div className=\"flex w-full flex-shrink-0 items-center gap-3 md:w-auto\">",
  "<button type=\"button\" onClick={() => choose(\"denied\")} className=\"flex-1 border border-white/20 px-5 py-2.5 text-[11px] font-black uppercase tracking-wider text-white/80 transition-colors hover:border-white/40 md:flex-none\">",
  "Nur notwendige",
  "</button>",
  "<button type=\"button\" onClick={() => choose(\"accepted\")} className=\"flex-1 bg-[#FBFF00] px-5 py-2.5 text-[11px] font-black uppercase tracking-wider text-black transition-colors hover:bg-[#FBFF00]/90 md:flex-none\">",
  "Marketing akzeptieren",
  "</button>",
  "<button type=\"button\" onClick={() => choose(\"denied\")} className=\"p-2 text-white/50 transition-colors hover:text-white md:hidden\" aria-label=\"Cookie-Banner schließen und nur notwendige Cookies verwenden\">",
  "<X className=\"h-4 w-4\" />",
  "</button>",
  "</div>",
  "</div>",
  "</div>",
  "</div>"
];

test("Cookie-Banner: Elemente, Klassen, Texte und Knöpfe wie im Live-Stand (Änderung nur mit dem Anwalt)", async () => {
  const sf = ts.createSourceFile("CookieConsent.tsx", await read("src/components/CookieConsent.tsx"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const fn = sf.statements.find(st => ts.isFunctionDeclaration(st) && st.name?.text === "CookieConsent");
  assert.ok(fn?.body, "CookieConsent nicht gefunden");
  const returns = [];
  const find = n => { if (ts.isFunctionLike(n) && n !== fn) return; if (ts.isReturnStatement(n) && n.expression) returns.push(n.expression); ts.forEachChild(n, find); };
  ts.forEachChild(fn.body, find);
  const jsx = returns.map(e => { while (ts.isParenthesizedExpression(e)) e = e.expression; return e; }).filter(e => ts.isJsxElement(e) || ts.isJsxSelfClosingElement(e) || ts.isJsxFragment(e));
  assert.equal(jsx.length, 1, "CookieConsent gibt nicht genau einmal JSX zurück");
  const flat = x => x.getText(sf).replace(/\s+/g, " ").trim();
  const val = v => !v ? "" : ts.isStringLiteral(v) ? JSON.stringify(v.text) : ts.isJsxExpression(v) && v.expression && ts.isStringLiteral(v.expression) ? JSON.stringify(v.expression.text) : `{${flat(v.expression ?? v)}}`;
  const out = [];
  const go = n => {
    if (ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n)) {
      const o = ts.isJsxElement(n) ? n.openingElement : n;
      const attrs = o.attributes.properties.filter(a => !(ts.isJsxAttribute(a) && ["ref", "data-cookie-banner"].includes(a.name.getText(sf))))
        .map(a => (ts.isJsxAttribute(a) ? `${a.name.getText(sf)}=${val(a.initializer)}` : `{${flat(a)}}`));
      out.push(`<${o.tagName.getText(sf)}${attrs.length ? " " + attrs.join(" ") : ""}${ts.isJsxElement(n) ? "" : " /"}>`);
      if (ts.isJsxElement(n)) { n.children.forEach(go); out.push(`</${o.tagName.getText(sf)}>`); }
      return;
    }
    if (ts.isJsxText(n)) { const t = n.text.replace(/\s+/g, " ").trim(); if (t) out.push(t); return; }
    if (ts.isJsxExpression(n)) { if (n.expression) out.push(ts.isStringLiteral(n.expression) ? `{${JSON.stringify(n.expression.text)}}` : `{${flat(n.expression)}}`); return; }
    ts.forEachChild(n, go);
  };
  go(jsx[0]);
  assert.deepEqual(out, COOKIE_BANNER, "Cookie-Banner anders als im Live-Stand. Er ist die Einwilligung, eine Änderung nur mit dem Anwalt");
  /* die Hülle außen trägt ref und data-cookie-banner (Platz unter der Seite, Fokus nicht hinter dem Banner) */
  const outer = ts.isJsxElement(jsx[0]) ? jsx[0].openingElement : jsx[0];
  const names = outer.attributes.properties.filter(ts.isJsxAttribute).map(a => a.name.getText(sf));
  assert.ok(names.includes("ref") && names.includes("data-cookie-banner"), "Cookie-Banner außen ohne ref oder data-cookie-banner");
  /* Umbruch wie im Live-Stand: Die Regel für ausgewogene Zeilen (text-wrap-style pretty an p und button) gilt im Banner nicht, sonst
     brechen Text und Links dort auf manchen Breiten anders um (gemessen 16.12.2026, 345 bis 365 px und weitere) */
  const css = (await read("src/styles/index.css")).replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(css, /\[data-cookie-banner\]\s*:is\(\s*p\s*,\s*button\s*\)\s*\{\s*text-wrap-style\s*:\s*auto\s*;?\s*\}/, "Cookie-Banner ohne text-wrap-style auto für p und button, er bräche anders um als im Live-Stand");
});

test("prefers-reduced-motion: alle Bewegungen aus", async () => {
  const css = stripComments(await read("src/styles/index.css"));
  const blocks = mediaBlocks(css, /@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)/);
  assert.ok(blocks.length, "Regel für prefers-reduced-motion fehlt in src/styles/index.css");
  /* Der Block, der für alle Elemente gilt (*, *::before, *::after) */
  const block = blocks.find(b => /\*\s*,\s*\*::before\s*,\s*\*::after\s*\{/.test(b));
  assert.ok(block, "keine Regel für alle Elemente (*, *::before, *::after) bei prefers-reduced-motion");
  const all = block.match(/\*\s*,\s*\*::before\s*,\s*\*::after\s*\{([^}]*)\}/);
  assert.match(all[1], /animation\s*:\s*none\s*!important/, "Animationen bleiben an");
  assert.match(all[1], /transition\s*:\s*none\s*!important/, "Übergänge bleiben an");
  const reveal = block.match(/\[data-reveal-state\]\s*\{([^}]*)\}/);
  assert.ok(reveal, "Einblendungen (data-reveal-state) fehlen in der Regel");
  assert.match(reveal[1], /opacity\s*:\s*1\s*!important/);
  assert.match(reveal[1], /transform\s*:\s*none\s*!important/);
  const revealTs = await read("src/lib/reveal.ts");
  assert.match(revealTs, /reducedMotion\(\)/, "src/lib/reveal.ts fragt prefers-reduced-motion nicht ab");
  assert.match(await read("src/lib/motion.ts"), /prefers-reduced-motion:\s*reduce/);
  /* Jede Animation der Website kommt aus CSS: keine Animationsbibliothek */
  const pkg = JSON.parse(await read("package.json"));
  const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
  for (const lib of ["framer-motion", "motion", "gsap", "animejs", "react-spring", "@react-spring/web", "aos", "lottie-web"]) assert.ok(!deps.includes(lib), `Animationsbibliothek ${lib} im Projekt`);
});

// ─── Umbruch, Platzhalter, feste Leisten unten (DESIGN.md, Schrift und Fokus) ──────────

const ts = (await import("typescript")).default;
const { EINHEITEN, zusammen, ohneEinzelwort } = await import(pathToFileURL(path.join(root, "src/lib/umbruch.ts")).href);
const NB = String.fromCharCode(0xa0);
const parse = (file, text) => ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
const lineOf = (sf, n) => sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;

test("Umbruch: zusammen() und ohneEinzelwort() aus src/lib/umbruch.ts", () => {
  assert.equal(zusammen("Check-up alle 8 Wochen. 30 Minuten 1:1"), `Check-up alle 8${NB}Wochen. 30${NB}Minuten 1:1`);
  assert.equal(zusammen("Extra-Kurs, normal 20 €"), `Extra-Kurs, normal 20${NB}€`);
  assert.equal(zusammen("12 Monate, 1 Monat geschenkt"), `12${NB}Monate, 1${NB}Monat geschenkt`);
  assert.equal(zusammen("07:00 bis 22:00 Uhr, gültig 3 Jahre"), `07:00 bis 22:00${NB}Uhr, gültig 3${NB}Jahre`);
  assert.equal(zusammen("4 Kurse im Monat, 3 Tagebuch"), "4 Kurse im Monat, 3 Tagebuch", "nur ganze Einheiten nach einer Zahl");
  assert.equal(ohneEinzelwort("1 Mal im Monat"), `1${NB}Mal im${NB}Monat`);
  assert.equal(ohneEinzelwort("normal 20 €"), `normal 20${NB}€`);
});

/* Seiten, die nicht mehr ausgeliefert werden (beendete Aktionen), und Rechtstexte (ändern nur Boris und der Anwalt) */
const UMBRUCH_SKIP = /^src\/(pages\/(Impressum|Datenschutz|Agb|Start39|Back39|BlackWeek|BlackMonth|Checkout|Memberships)\.tsx|components\/(CampaignLanding|Start39Notice)\.tsx)$/;
const ZAHL_LEER_EINHEIT = new RegExp(`\\d (?:${EINHEITEN})(?![\\p{L}\\d])`, "u");
const LEER_EINHEIT = new RegExp(`^ (?:${EINHEITEN})(?![\\p{L}\\d])`, "u");
/* Texte, die nicht auf der Seite stehen: Kopf der Seite (usePageMeta, dieselben Texte stehen in src/routes.ts), Notizen an Magicline (notes,
   note), Vertrag (contract), Vorlagen für Mails (Variable mit MAIL im Namen), Vorlesetexte (aria-*), strukturierte Daten (…JsonLd). */
function notShown(n) {
  for (let p = n.parent; p; p = p.parent) {
    if (ts.isImportDeclaration(p) || ts.isExportDeclaration(p)) return true;
    if (ts.isCallExpression(p) && p.expression.getText() === "usePageMeta") return true;
    if (ts.isPropertyAssignment(p) && /^(notes|note|contract)$/.test(p.name.getText())) return true;
    if (ts.isVariableDeclaration(p) && /MAIL/.test(p.name.getText())) return true;
    if (ts.isJsxAttribute(p) && /^aria-/.test(p.name.getText())) return true;
    if ((ts.isJsxOpeningElement(p) || ts.isJsxSelfClosingElement(p)) && /JsonLd$/.test(p.tagName.getText())) return true;
  }
  return false;
}

test("Umbruch: Zahl und Einheit mit geschütztem Leerzeichen in den Texten der Seiten und Komponenten", async () => {
  const files = (await walk(path.join(root, "src"))).filter(p => /^src\/(pages|components)\/.+\.tsx?$/.test(rel(p)) && !UMBRUCH_SKIP.test(rel(p)));
  assert.ok(files.length > 40, "Seiten und Komponenten gefunden");
  const hits = [];
  for (const file of files) {
    const text = await readFile(file, "utf8"), sf = parse(file, text);
    const visit = n => {
      let raw = null, lead = false;
      if (n.kind === ts.SyntaxKind.JsxText) {
        raw = text.slice(n.pos, n.end);
        const sib = n.parent.children, i = sib ? sib.indexOf(n) : -1;
        lead = i > 0 && sib[i - 1].kind === ts.SyntaxKind.JsxExpression;
      } else if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateHead(n)) raw = n.text;
      else if (ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) { raw = n.text; lead = true; }
      if (raw && (ZAHL_LEER_EINHEIT.test(raw) || (lead && LEER_EINHEIT.test(raw))) && !notShown(n)) hits.push(`${rel(file)}:${lineOf(sf, n)} ${raw.trim().slice(0, 70)}`);
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  assert.deepEqual(hits, [], "Zwischen Zahl und Einheit ein geschütztes Leerzeichen: &nbsp; in JSX, U+00A0 als Escape in Zeichenketten, zusammen() für Texte aus Daten");
});

test("Platzhalter: nur die Regeln in src/styles/index.css (Weiß 55 %), keine Klassen placeholder: in den Seiten", async () => {
  const bad = [];
  for (const f of (await walk(path.join(root, "src"))).filter(p => /\.(tsx?|m?js)$/.test(p))) {
    const t = stripComments(await readFile(f, "utf8"));
    for (const m of t.matchAll(/(?<![\w-])placeholder:[\w[]/g)) bad.push(`${rel(f)}: ${t.slice(m.index, m.index + 40)}`);
  }
  assert.deepEqual(bad, [], "Klasse placeholder: überschreibt die Regel aus index.css");
  const css = stripComments(await read("src/styles/index.css"));
  const rules = [...css.matchAll(/::placeholder\s*\{([^}]*)\}/g)].map(m => m[1]);
  assert.ok(rules.length >= 2, "Regeln für ::placeholder fehlen");
  for (const r of rules) assert.match(r, /color:\s*rgb\(255 255 255 \/ 0\.55\)/, "Platzhalter nicht Weiß 55 %");
});

/* ─── Leisten unten (DESIGN.md, Knöpfe): Jede Leiste meldet ihre Höhe, damit der Fokus nicht dahinter landet ───
   Was diese Tests sehen: im Syntaxbaum jede Leiste unten in src (Tailwind-Klassen auch mit Präfix und !, style, beides auch über Konstanten,
   ...Spread und Hilfsfunktionen derselben Datei, Schlüssel in cx({ … }), CSS-Module und Regeln aus den CSS-Dateien in src mit position fixed
   oder sticky über Klasse, Attribut oder id), welche Seiten eine eigene Leiste oder einen eigenen Kaufknopf unten haben (data-mobile-bar ohne
   den Wert kontakt, data-buy-bar, über die Routen in src/App.tsx und die Importe), Scrollbereiche über einer klebenden Leiste (Klassen auch
   mit Präfix und in Klammern, CSS über Klasse, Attribut, id, Tag und Tag in einer Klasse, auch in @media, style, Hüllen, die {children} in
   einen Scrollbereich legen, aus derselben oder einer anderen Datei, und jede Stelle, an der eine Komponente mit Leiste steht), Dialoge über
   der ganzen Seite, bottomBar.ts im Verhalten in einer nachgebauten Seite, die CSS-Regeln, die Pfadregeln aus src/lib/path.ts als Tabelle,
   die Hooks aller Komponenten und, wenn frisch gebaut, die vorgerenderten Seiten in dist. Was sie nicht sehen: Klassen aus anderen Dateien
   (importierte Konstanten und Funktionen), Inhalte aus {children} oder Render-Props in einer Leiste, CSS mit Verschachtelung (&), Leisten, die
   erst im Browser entstehen, und ob im Browser wirklich nichts verdeckt ist (nachgemessen mit Playwright in Chromium, nicht im Repo). */

/* Tailwind-Klassen zerlegen, "md:!fixed" ist { variants: ["md"], base: "fixed" }. Doppelpunkte in [ … ] trennen nicht, ! vorn oder hinten
   (wichtig) zählt nicht. */
const tokens = cls => cls.split(/\s+/).filter(Boolean).map(raw => {
  const variants = [];
  let depth = 0, cur = "";
  for (const ch of raw) {
    if (ch === "[") depth++; else if (ch === "]") depth--;
    if (ch === ":" && depth === 0) { variants.push(cur); cur = ""; } else cur += ch;
  }
  return { raw, variants, base: cur.replace(/^!|!$/g, "") };
});
/* Varianten, die nicht das Element selbst treffen: Kinder (*:, [&>div]:, [&_a]:) und Pseudo-Elemente (after:, before: und weitere) */
const OTHER_VARIANT = v => v === "*" || v === "**" || /^(before|after|first-letter|first-line|marker|selection|file|placeholder|backdrop)$/.test(v)
  || (v.startsWith("[") && /&\s*[>+~_*]|::/.test(v));
const selfTokens = cls => tokens(cls).filter(t => !t.variants.some(OTHER_VARIANT));
const hasSelf = (cls, re) => selfTokens(cls).some(t => re.test(t.base));
const POS_BASE = /^(fixed|sticky|\[position:(fixed|sticky)\])$/;
const FIXED_BASE = /^(fixed|\[position:fixed\])$/;
const EDGE_BASE = /^(-?bottom-(?!auto$)\S+|\[bottom:(?!auto\])\S+\])$/;
const OVERLAY_BASE = /^inset-(0|y-\S+)$/;
const AT_END_BASE = /^(items-end|justify-end|content-end|place-content-end|place-items-end)$/;
/* Scrollbereiche. "own" scrollt senkrecht mit Absicht (overflow-auto, overflow-y-auto, -scroll, das Fenster auf /kursplan): Darin klebt eine
   Zeile mit sticky in diesem Bereich, sie ist keine Leiste der Seite. "acc" scrollt nur nebenbei (overflow-hidden, overflow-x-…,
   overflow-y-hidden, auch aus CSS wie .campaign-page): Darin klebt sticky gar nicht. Gilt die Art nur auf manchen Breiten oder in manchen
   Lagen (Präfix wie lg: oder hover:, Regel in @media, teils überschrieben), heißt sie "part-own" oder "part-acc": Bei "part-own" prüft der
   Test die Leiste wie eine Leiste der Seite, bei "part-acc" klebt sie auf manchen Breiten nicht. overflow-clip und -visible sind kein
   Scrollbereich. */
const overflowKind = (x, y) => /^(auto|scroll)$/.test(y ?? "") ? "own" : [x, y].some(v => /^(hidden|auto|scroll)$/.test(v ?? "")) ? "acc" : null;
/* overflow-x-hidden, overflow-y-auto und die Form mit Klammern [overflow-x:hidden], [overflow:hidden_auto] */
const twScroll = base => {
  let m = base.match(/^overflow-(x-|y-)?([a-z]+)$/);
  if (m) return m[1] === "x-" ? overflowKind(m[2], null) : m[1] === "y-" ? overflowKind(null, m[2]) : overflowKind(m[2], m[2]);
  m = base.match(/^\[overflow(-x|-y|-block|-inline)?:([a-z_]+)\]$/);
  if (!m) return null;
  const v = m[2].split("_");
  return !m[1] ? overflowKind(v[0], v[1] ?? v[0]) : /^-(x|inline)$/.test(m[1]) ? overflowKind(v[0], null) : overflowKind(null, v[0]);
};
const part = k => (!k || k.startsWith("part-") ? k : `part-${k}`);
/* mehrere Quellen am selben Element (Klassen, CSS, style, Hülle): "own" vor "acc", eine Teilart macht beide zur Teilart */
const mergeKinds = ks => {
  const h = k => ks.includes(k);
  if (h("own")) return h("part-acc") ? "part-acc" : h("part-own") ? "part-own" : "own";
  if (h("acc")) return h("part-own") ? "part-acc" : "acc";
  return h("part-acc") ? "part-acc" : h("part-own") ? "part-own" : null;
};
const clsScroll = cls => {
  const t = selfTokens(cls).filter(x => /^(overflow-|\[overflow)/.test(x.base)).map(x => ({ k: twScroll(x.base), cond: x.variants.length > 0 }));
  const plain = t.filter(x => !x.cond).map(x => x.k), cond = t.filter(x => x.cond).map(x => x.k);
  if (plain.includes("own")) return !cond.length ? "own" : cond.includes("acc") ? "part-acc" : "part-own";
  if (plain.includes("acc")) return cond.every(k => k === "acc") ? "acc" : "part-acc";
  return cond.includes("acc") ? "part-acc" : cond.includes("own") ? "part-own" : null;
};
/* Leiste unten: fixed oder sticky mit bottom-… am Element selbst */
const BAR = s => hasSelf(s, POS_BASE) && hasSelf(s, EDGE_BASE);
/* Leiste über eine Variante für Kinder: fixed oder sticky und bottom-… beide mit Kinder-Variante. Eine klebende erste Spalte oder Kopfzeile
   (sticky left-0, sticky top-0) ist keine Leiste unten. */
const childTok = (s, re) => tokens(s).some(t => t.variants.some(OTHER_VARIANT) && re.test(t.base));
const childPos = s => childTok(s, POS_BASE) && childTok(s, EDGE_BASE);
const noneCls = s => hasSelf(s, /^pointer-events-none$/);
const autoCls = s => tokens(s).some(t => !t.variants.length && t.base === "pointer-events-auto");
const has = (s, cls) => s.split(/\s+/).includes(cls);

/* CSS-Regeln einer Datei: Selektor, Deklarationen ohne verschachtelte Regeln und ob die Regel nur bedingt gilt (in @media, @container,
   @supports). @keyframes, @font-face und andere @-Regeln ohne Selektor zählen nicht. */
function cssRules(css) {
  const out = [], stack = [];
  let buf = "";
  for (const ch of css) {
    if (ch === "{") { stack.push({ prelude: buf.trim(), body: "" }); buf = ""; }
    else if (ch === "}") {
      const b = stack.pop();
      if (b && !b.prelude.startsWith("@") && !stack.some(x => /^@(-\w+-)?keyframes\b/.test(x.prelude)))
        out.push({ sel: b.prelude, body: b.body + buf, cond: stack.some(x => /^@(media|container|supports)\b/.test(x.prelude)) });
      buf = "";
    } else if (ch === ";") { if (stack.length) stack[stack.length - 1].body += `${buf};`; buf = ""; }
    else buf += ch;
  }
  return out;
}
/* Selektoren an Kommas trennen und in Teile zwischen Kombinatoren zerlegen, beides nur außerhalb von ( ) und [ ] */
const splitTop = s => {
  const out = [];
  let d = 0, cur = "";
  for (const ch of s) { if (ch === "(" || ch === "[") d++; else if (ch === ")" || ch === "]") d--; if (ch === "," && !d) { out.push(cur); cur = ""; } else cur += ch; }
  out.push(cur);
  return out.map(x => x.trim()).filter(Boolean);
};
const compounds = sel => {
  const out = [];
  let d = 0, cur = "", comb = null;
  const flush = () => { if (cur) { out.push({ text: cur, comb: out.length ? comb ?? " " : null }); cur = ""; comb = null; } };
  for (const ch of sel) {
    if (ch === "(" || ch === "[") d++; else if (ch === ")" || ch === "]") d--;
    if (!d && /[\s>+~]/.test(ch)) { flush(); if (!/\s/.test(ch)) comb = ch; } else cur += ch;
  }
  flush();
  return out;
};
/* letzter Teil eines Selektors ohne :has(), :not(), :is() und :where(), für die Prüfung der CSS-Regeln unten */
const subjectOf = sel => sel.replace(/:(has|not|is|where)\([^()]*\)/g, "").trim().split(/\s*[>+~]\s*|\s+/).pop() || "";
const bareSel = s => { let prev; do { prev = s; s = s.replace(/:(?:not|is|where|has)\([^()]*\)/g, ""); } while (s !== prev); return s; };
const selKeys = s => [...[...s.matchAll(/\.([\w-]+)/g)].map(x => "." + x[1]), ...[...s.matchAll(/\[([\w-]+)/g)].map(x => `[${x[1]}]`), ...[...s.matchAll(/#([\w-]+)/g)].map(x => "#" + x[1])];

/* Regeln aus den CSS-Dateien in src mit position fixed oder sticky (auch über @apply), mit bottom und inset oder mit overflow (Scrollbereich,
   Art wie oben, in @media, mit Zustand wie :hover oder unter einem Vorfahren im Selektor nur als Teilart). Gemerkt wird, was das Element
   trifft: Klasse, Attribut oder id, für Scrollbereiche auch ein Tag allein (section) und ein Tag direkt in oder unter einer Klasse
   (.bento > div). Eine Regel mit position fixed oder sticky ohne Klasse, Attribut oder id kann der Test keinem Element zuordnen, sie zählt als
   unbekannt, ebenso overflow über andere Selektoren (main > div, *, html, body). Pseudo-Elemente (::after) sind keine Leisten. */
async function cssPositions() {
  const pos = new Map(), edge = new Set(), scroll = new Map(), tags = new Map(), relScroll = [], unknown = [], scrollUnknown = [];
  const add = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
  for (const f of (await walk(path.join(root, "src"))).filter(p => p.endsWith(".css"))) {
    for (const rule of cssRules(stripComments(await readFile(f, "utf8")))) {
      const body = rule.body, applied = [...body.matchAll(/@apply\s+([^;]+);?/g)].map(x => x[1]).join(" ");
      const p = body.match(/(?:^|[\s;])position\s*:\s*(fixed|sticky)/)?.[1] || (hasSelf(applied, POS_BASE) ? (hasSelf(applied, FIXED_BASE) ? "fixed" : "sticky") : null);
      const e = /(?:^|[\s;])(bottom|inset|inset-block|inset-block-end)\s*:\s*(?!auto\b)/.test(body) || hasSelf(applied, EDGE_BASE);
      const ov = {};
      for (const o of body.matchAll(/(?:^|[\s;])overflow(-x|-y|-block|-inline)?\s*:\s*([^;!]+)/g)) {
        const v = o[2].trim().split(/\s+/);
        if (!o[1]) { ov.x = v[0]; ov.y = v[1] ?? v[0]; } else if (o[1] === "-x" || o[1] === "-inline") ov.x = v[0]; else ov.y = v[0];
      }
      let k = mergeKinds([overflowKind(ov.x, ov.y), clsScroll(applied)].filter(Boolean));
      /* in @media: Scrollbereich nur auf manchen Breiten, overflow visible dort macht einen Scrollbereich zur Teilart */
      if (rule.cond) k = k ? part(k) : "x" in ov || "y" in ov ? "part-own" : null;
      if (!p && !e && !k) continue;
      for (const sel of splitTop(rule.sel)) {
        const comps = compounds(sel), subj = comps.at(-1);
        if (!subj || /::|:(before|after)\b/.test(subj.text)) continue;
        const s = bareSel(subj.text), keys = selKeys(s), tag = s.match(/^([a-zA-Z][\w-]*|\*)/)?.[1]?.toLowerCase() ?? null, state = /:[\w-]/.test(s);
        if (keys.length) { for (const key of keys) { if (p) pos.set(key, p); if (e) edge.add(key); if (k) add(scroll, key, state || comps.length > 1 ? part(k) : k); } continue; }
        if (p) unknown.push(`${rel(f)}: ${sel}`);
        if (!k) continue;
        const pkeys = comps.length === 2 ? selKeys(bareSel(comps[0].text)) : [];
        if (tag && tag !== "*" && !/^(html|body)$/.test(tag) && comps.length === 1) add(tags, tag, state ? part(k) : k);
        else if (tag && tag !== "*" && pkeys.length && /^[ >]$/.test(subj.comb)) relScroll.push({ parent: pkeys, direct: subj.comb === ">", tag, kind: state ? part(k) : k });
        else scrollUnknown.push(`${rel(f)}: ${sel}`);
      }
    }
  }
  const merged = m => new Map([...m].map(([key, v]) => [key, mergeKinds(v)]));
  return { pos, edge, scroll: merged(scroll), tags: merged(tags), relScroll, unknown, scrollUnknown };
}

/* Alle TS- und TSX-Dateien in src, einmal gelesen und geparst */
let srcCache;
const srcFiles = () => (srcCache ??= (async () => {
  const out = new Map();
  for (const file of (await walk(path.join(root, "src"))).filter(p => /\.tsx?$/.test(p))) { const text = await readFile(file, "utf8"); out.set(file, { text, sf: parse(file, text) }); }
  return out;
})());
/* Import eines Moduls aus src auflösen (@/…, ./…, ../…), sonst null */
function resolveImport(from, spec) {
  const base = spec.startsWith("@/") ? path.join(root, "src", spec.slice(2)) : spec.startsWith(".") ? path.resolve(path.dirname(from), spec) : null;
  if (!base) return null;
  for (const ext of ["", ".ts", ".tsx", ".js", ".mjs", "/index.ts", "/index.tsx"]) { const p = base + ext; if (existsSync(p) && statSync(p).isFile()) return p; }
  return null;
}
const importsOf = (file, sf) => sf.statements.filter(st => (ts.isImportDeclaration(st) || ts.isExportDeclaration(st)) && st.moduleSpecifier && ts.isStringLiteral(st.moduleSpecifier))
  .map(st => resolveImport(file, st.moduleSpecifier.text)).filter(Boolean);
/* alle Dateien aus src, die eine Datei über statische Importe erreicht, sie selbst eingeschlossen */
async function reachable(start) {
  const files = await srcFiles(), seen = new Set(), stack = [start];
  while (stack.length) { const f = stack.pop(); if (seen.has(f) || !files.has(f)) continue; seen.add(f); stack.push(...importsOf(f, files.get(f).sf)); }
  return seen;
}
/* Routen aus src/App.tsx mit den Dateien ihrer Seiten (const Shop = page("Shop") und die Lader in src/pages/registry.ts) */
async function appRoutes() {
  const files = await srcFiles(), appFile = path.join(root, "src/App.tsx"), regFile = path.join(root, "src/pages/registry.ts");
  const app = files.get(appFile).sf, reg = files.get(regFile).sf;
  const loader = new Map(), pageVar = new Map(), routes = [];
  const visitReg = n => {
    if (ts.isPropertyAssignment(n) && ts.isArrowFunction(n.initializer) && ts.isCallExpression(n.initializer.body) && n.initializer.body.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const a = n.initializer.body.arguments[0];
      if (a && ts.isStringLiteral(a)) loader.set(n.name.getText(reg), resolveImport(regFile, a.text));
    }
    ts.forEachChild(n, visitReg);
  };
  visitReg(reg);
  const visit = n => {
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer && ts.isCallExpression(n.initializer) && n.initializer.expression.getText(app) === "page") {
      const a = n.initializer.arguments[0];
      if (a && ts.isStringLiteral(a)) pageVar.set(n.name.text, a.text);
    }
    if ((ts.isJsxSelfClosingElement(n) || ts.isJsxOpeningElement(n)) && n.tagName.getText(app) === "Route") {
      const attr = name => n.attributes.properties.find(a => ts.isJsxAttribute(a) && a.name.getText(app) === name)?.initializer;
      const p = attr("path"), el = attr("element");
      if (p && ts.isStringLiteral(p) && el) {
        const tags = [];
        const go = x => { if (ts.isJsxOpeningElement(x) || ts.isJsxSelfClosingElement(x)) tags.push(x.tagName.getText(app)); ts.forEachChild(x, go); };
        go(el);
        routes.push({ path: p.text, tags });
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(app);
  return routes.map(r => ({ path: r.path, files: r.tags.map(t => loader.get(pageVar.get(t))).filter(Boolean) }));
}

/* Zwei Leisten mit demselben ref schließen sich aus, wenn sie in verschiedenen return stehen oder in verschiedenen Zweigen von ? : und if */
function exclusive(a, b) {
  const up = n => { const out = []; for (let p = n; p; p = p.parent) out.push(p); return out; };
  const ua = up(a), ub = up(b), inB = new Set(ub);
  const common = ua.find(p => inB.has(p));
  const below = list => list[list.indexOf(common) - 1];
  const ca = below(ua), cb = below(ub);
  if (ts.isConditionalExpression(common)) return ca !== cb && ca !== common.condition && cb !== common.condition;
  if (ts.isIfStatement(common)) return ca !== cb && ca !== common.expression && cb !== common.expression;
  const ra = ua.find(ts.isReturnStatement), rb = ub.find(ts.isReturnStatement);
  return !!ra && !!rb && ra !== rb && !ua.slice(0, ua.indexOf(common)).some(ts.isFunctionLike);
}

const BOTTOM_BAR_FILE = path.join(root, "src/lib/bottomBar.ts");
const MOBILE_BAR_FILE = path.join(root, "src/components/MobileContactBar.tsx");
const WRAP_CALL = /^(React\.)?(memo|forwardRef)$/;
const splitKey = key => { const i = key.lastIndexOf("#"); return [key.slice(0, i), key.slice(i + 1)]; };
/* von schlecht nach gut für eine klebende Leiste: hält sie fest, hält sie auf manchen Breiten fest, zählt nicht, klebt im Bereich */
const RANK = ["acc", "part-acc", "part-own", "own"];
const worse = (a, b) => (b && (!a || RANK.indexOf(b) < RANK.indexOf(a)) ? b : a);
/* Ein Durchgang über alle Dateien, die Tests unten lesen das Ergebnis. Funktionen und Komponenten heißen Datei#Name (auch über Importe,
   default, export { A as B }, memo und forwardRef), so finden die Tests, wo eine Komponente steht und was um sie herum liegt. */
let scanCache;
const scanBars = () => (scanCache ??= (async () => {
  const CSS = await cssPositions(), SRC = await srcFiles();
  const r = { CSS, bars: [], missing: [], notHtml: [], loose: [], blocked: [], twice: [], childBars: [], shared: [], buyBars: [], ownBars: [], usages: [], outletUp: [],
    stuck: [], sticky: [], kontakt: [], dialogs: [], barZ: [] };
  const ctxs = new Map(), wrapCache = new Map(), radioCache = new Map();
  const keyOf = (file, name, seen = new Set()) => {
    const c = ctx(file);
    if (!c) return null;
    if (c.locals.has(name)) return `${file}#${name}`;
    const imp = c.imports.get(name);
    return imp ? exportKey(imp.from, imp.name, seen) : null;
  };
  const exportKey = (file, name, seen) => {
    const id = `${file}#${name}`, x = ctx(file)?.exportsMap.get(name);
    if (seen.has(id) || x === undefined) return null;
    seen.add(id);
    return typeof x === "string" ? keyOf(file, x, seen) : exportKey(x.from, x.name, seen);
  };
  /* Hülle: Komponente, die {children} in einen Scrollbereich legt. Ergebnis ist die Art, die ein Kind darin erlebt, die schlechteste über
     alle Stellen mit {children}. */
  const wrapsScroll = key => {
    if (wrapCache.has(key)) return wrapCache.get(key);
    wrapCache.set(key, null);
    const [f, name] = splitKey(key), c = ctx(f), node = c?.locals.get(name);
    let kind = null;
    const go = n => { if (ts.isJsxExpression(n) && n.expression && c.isChildren(n.expression)) kind = worse(kind, c.walkKind(c.jsxUp(n))); ts.forEachChild(n, go); };
    if (node) go(node);
    wrapCache.set(key, kind);
    return kind;
  };
  /* Komponente oder Hilfsfunktion mit role="radiogroup" (Block mit den Karten auf /shop), auch über weitere Komponenten und Funktionen */
  const radioComp = key => {
    if (radioCache.has(key)) return radioCache.get(key);
    radioCache.set(key, false);
    const [f, name] = splitKey(key), c = ctx(f), node = c?.locals.get(name), hit = !!node && c.hasRadiogroup(node);
    radioCache.set(key, hit);
    return hit;
  };
  function ctx(file) {
    if (ctxs.has(file)) return ctxs.get(file);
    const src = SRC.get(file);
    if (!src) { ctxs.set(file, null); return null; }
    const { sf } = src, c = { file };
    ctxs.set(file, c);
    const where = n => `${rel(file)}:${lineOf(sf, n)}`;
    const unwrap = e => { while (e && (ts.isAsExpression(e) || ts.isParenthesizedExpression(e) || ts.isNonNullExpression(e) || (ts.isSatisfiesExpression && ts.isSatisfiesExpression(e)))) e = e.expression; return e; };
    const fnOf = e => { e = unwrap(e); while (e && ts.isCallExpression(e) && WRAP_CALL.test(e.expression.getText(sf)) && e.arguments.length) e = unwrap(e.arguments[0]); return e && (ts.isArrowFunction(e) || ts.isFunctionExpression(e)) ? e : null; };
    /* Konstanten, Funktionen der Datei (Komponenten und Hilfsfunktionen, auch in memo und forwardRef) und Klassen mit render, für Klassen und
       style aus Konstanten und Hilfsfunktionen und für die Namen Datei#Name */
    const consts = new Map(), fns = new Map(), locals = new Map();
    const collect = n => {
      if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer && ts.isVariableDeclarationList(n.parent) && (n.parent.flags & ts.NodeFlags.Const)) {
        const fn = fnOf(n.initializer);
        if (fn) { fns.set(n.name.text, fn); locals.set(n.name.text, fn); } else consts.set(n.name.text, n.initializer);
      }
      if (ts.isFunctionDeclaration(n) && n.body) { const nm = n.name?.text ?? "default"; fns.set(nm, n); locals.set(nm, n); }
      if (ts.isClassDeclaration(n)) { const render = n.members.find(m => ts.isMethodDeclaration(m) && m.name.getText(sf) === "render" && m.body); if (render) locals.set(n.name?.text ?? "default", render); }
      ts.forEachChild(n, collect);
    };
    collect(sf);
    /* Exporte: Name nach außen → Name in der Datei, oder { from, name } bei export { … } from */
    const exportsMap = new Map();
    for (const st of sf.statements) {
      const mods = (ts.canHaveModifiers(st) && ts.getModifiers(st)) || [];
      const exp = mods.some(m => m.kind === ts.SyntaxKind.ExportKeyword), def = mods.some(m => m.kind === ts.SyntaxKind.DefaultKeyword);
      if (exp && (ts.isFunctionDeclaration(st) || ts.isClassDeclaration(st))) { const nm = st.name?.text ?? "default"; exportsMap.set(def ? "default" : nm, nm); }
      if (exp && ts.isVariableStatement(st)) for (const d of st.declarationList.declarations) if (ts.isIdentifier(d.name)) exportsMap.set(d.name.text, d.name.text);
      if (ts.isExportAssignment(st) && !st.isExportEquals) {
        let e = unwrap(st.expression);
        while (e && ts.isCallExpression(e) && WRAP_CALL.test(e.expression.getText(sf)) && e.arguments.length) e = unwrap(e.arguments[0]);
        if (e && ts.isIdentifier(e)) exportsMap.set("default", e.text);
        else if (e && (ts.isArrowFunction(e) || ts.isFunctionExpression(e))) { fns.set("default", e); locals.set("default", e); exportsMap.set("default", "default"); }
      }
      if (ts.isExportDeclaration(st) && st.exportClause && ts.isNamedExports(st.exportClause)) {
        const from = st.moduleSpecifier && ts.isStringLiteral(st.moduleSpecifier) ? resolveImport(file, st.moduleSpecifier.text) : null;
        for (const el of st.exportClause.elements) { const orig = (el.propertyName ?? el.name).text; exportsMap.set(el.name.text, from ? { from, name: orig } : orig); }
      }
    }
    /* CSS-Module (import styles from "./x.module.css"), Namen für useBottomBar (auch umbenannt, auch über einen relativen Pfad), Importe aus
       anderen Dateien in src */
    const cssModules = new Set(), hookNames = new Set(), imports = new Map();
    for (const st of sf.statements) {
      if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier)) continue;
      const spec = st.moduleSpecifier.text, clause = st.importClause, target = resolveImport(file, spec);
      if (/\.module\.(css|scss|sass|less)$/.test(spec)) {
        if (clause?.name) cssModules.add(clause.name.text);
        if (clause?.namedBindings && ts.isNamespaceImport(clause.namedBindings)) cssModules.add(clause.namedBindings.name.text);
      }
      if (!target || !clause) continue;
      if (clause.name) imports.set(clause.name.text, { from: target, name: "default" });
      if (clause.namedBindings && ts.isNamedImports(clause.namedBindings))
        for (const el of clause.namedBindings.elements) {
          const orig = (el.propertyName ?? el.name).text;
          imports.set(el.name.text, { from: target, name: orig });
          if (target === BOTTOM_BAR_FILE && orig === "useBottomBar") hookNames.add(el.name.text);
        }
    }
    const resolveConst = e => { e = unwrap(e); const seen = new Set(); while (e && ts.isIdentifier(e) && consts.has(e.text) && !seen.has(e.text)) { seen.add(e.text); e = unwrap(consts.get(e.text)); } return e; };
    const strNode = x => ts.isStringLiteral(x) || ts.isNoSubstitutionTemplateLiteral(x) || ts.isTemplateHead(x) || ts.isTemplateMiddle(x) || ts.isTemplateTail(x);
    /* alle Texte eines Ausdrucks: Zeichenketten und Vorlagen (auch in cn(…), Listen, Bedingungen), Schlüssel in Objekten (cx({ fixed: true })),
       Klassen aus CSS-Modulen (styles.bar), Konstanten der Datei über ihren Namen, Hilfsfunktionen der Datei über ihren Aufruf */
    const texts = (n, seen = new Set()) => {
      const out = [];
      const go = x => {
        if (strNode(x)) out.push(x);
        if (ts.isPropertyAssignment(x) && ts.isIdentifier(x.name)) out.push({ text: x.name.text });
        if (ts.isPropertyAccessExpression(x) && ts.isIdentifier(x.expression) && cssModules.has(x.expression.text)) out.push({ text: x.name.text });
        if (ts.isIdentifier(x) && consts.has(x.text) && !seen.has(x.text) && !(ts.isPropertyAccessExpression(x.parent) && x.parent.name === x)
          && !((ts.isPropertyAssignment(x.parent) || ts.isVariableDeclaration(x.parent)) && x.parent.name === x)) { seen.add(x.text); out.push(...texts(consts.get(x.text), seen)); }
        if (ts.isCallExpression(x) && ts.isIdentifier(x.expression) && fns.has(x.expression.text) && !seen.has(`${x.expression.text}()`)) {
          seen.add(`${x.expression.text}()`);
          out.push(...texts(fns.get(x.expression.text).body, seen));
        }
        ts.forEachChild(x, go);
      };
      if (n) go(n);
      return out;
    };
    const attrOf = (o, name) => o.attributes.properties.find(a => ts.isJsxAttribute(a) && a.name.getText(sf) === name);
    const classText = o => texts(attrOf(o, "className")?.initializer).map(t => t.text).join(" ");
    /* style als Liste [Name, Wert], direkt, über Konstanten und über ...Spread aus Konstanten */
    const styleEntries = o => {
      const out = [], seen = new Set();
      const go = e => {
        e = resolveConst(e);
        if (!e || seen.has(e) || !ts.isObjectLiteralExpression(e)) return;
        seen.add(e);
        for (const p of e.properties) {
          if (ts.isSpreadAssignment(p)) go(p.expression);
          else if (ts.isPropertyAssignment(p)) out.push([p.name.getText(sf).replace(/["'`]/g, ""), p.initializer]);
          else if (ts.isShorthandPropertyAssignment(p)) out.push([p.name.text, p.name]);
        }
      };
      const e = attrOf(o, "style")?.initializer;
      if (e && ts.isJsxExpression(e)) go(e.expression);
      return out;
    };
    const valText = v => { v = resolveConst(v); return !v ? "" : ts.isStringLiteral(v) || ts.isNoSubstitutionTemplateLiteral(v) ? v.text : v.getText(sf); };
    const styleVal = (o, name) => { const hit = styleEntries(o).filter(([k]) => k === name).pop(); return hit ? valText(hit[1]) : ""; };
    const styleEdge = o => styleEntries(o).some(([k, v]) => ["bottom", "inset", "insetBlock", "insetBlockEnd"].includes(k) && valText(v) !== "auto");
    const keysOf = (o, cls) => {
      const id = attrOf(o, "id")?.initializer;
      return [...tokens(cls).filter(t => !t.variants.length).map(t => "." + t.base), ...o.attributes.properties.filter(ts.isJsxAttribute).map(a => `[${a.name.getText(sf)}]`),
        ...(id && ts.isStringLiteral(id) ? ["#" + id.text] : [])];
    };
    /* Lage (fixed, sticky oder null) und Kante unten, aus Klassen, CSS-Regeln und style zusammen */
    const posOf = o => {
      const cls = classText(o), keys = keysOf(o, cls);
      if (hasSelf(cls, FIXED_BASE) || keys.some(k => CSS.pos.get(k) === "fixed") || styleVal(o, "position") === "fixed") return "fixed";
      if (hasSelf(cls, POS_BASE) || keys.some(k => CSS.pos.has(k)) || styleVal(o, "position") === "sticky") return "sticky";
      return null;
    };
    const edgeOf = o => { const cls = classText(o); return hasSelf(cls, EDGE_BASE) || keysOf(o, cls).some(k => CSS.edge.has(k)) || styleEdge(o); };
    const noPointer = o => noneCls(classText(o)) || styleVal(o, "pointerEvents") === "none";
    const autoPointer = o => autoCls(classText(o)) || styleVal(o, "pointerEvents") === "auto";
    /* z-index aus Klassen (z-50, z-[60], auch mit Präfix) und style, die Leisten nehmen den höchsten Wert, Dialoge den niedrigsten */
    const zOf = (o, pick) => {
      const zs = selfTokens(classText(o)).map(t => t.base.match(/^(-?)z-(?:(\d+)|\[(-?\d+)\])$/)).filter(Boolean).map(m => Number(m[2] ?? m[3]) * (m[1] ? -1 : 1));
      const st = styleVal(o, "zIndex");
      if (st !== "" && Number.isFinite(Number(st))) zs.push(Number(st));
      return zs.length ? pick(...zs) : 0;
    };
    const ROLES = /^(button|link|radio|checkbox|switch|tab|menuitem|option|slider|spinbutton|textbox|combobox)$/;
    const tagOf = o => o.tagName.getText(sf);
    const htmlTag = o => /^[a-z]/.test(tagOf(o));
    const interactive = o => /^(button|a|input|select|textarea|label|summary|Link|NavLink|motion\.(button|a))$/.test(tagOf(o))
      || ["onClick", "tabIndex", "href", "to"].some(a => attrOf(o, a))
      || (x => !!x && ts.isStringLiteral(x) && ROLES.test(x.text))(attrOf(o, "role")?.initializer);
    /* Unter einer Hülle mit pointer-events-none brauchen Bedienelemente und eigene Komponenten (der Test sieht nicht in sie hinein)
       pointer-events-auto, am Element oder an einer Hülle darunter, ohne Präfix. Keine Stufe darf pointer-events-none tragen, auch nicht
       mit Präfix wie max-md: oder per style. */
    const blockedIn = open => {
      const out = [], inner = [], el = open.parent;
      if (!ts.isJsxElement(el)) return { out, inner };
      const go = (x, auto) => {
        if (ts.isJsxElement(x) || ts.isJsxSelfClosingElement(x)) {
          const o = ts.isJsxElement(x) ? x.openingElement : x;
          const ok = noPointer(o) ? false : auto || autoPointer(o);
          if (interactive(o)) inner.push(o);
          if ((interactive(o) || !htmlTag(o)) && !ok) out.push(where(o));
          if (ts.isJsxElement(x)) x.children.forEach(c => go(c, ok));
          return;
        }
        ts.forEachChild(x, c => go(c, auto));
      };
      el.children.forEach(c => go(c, false));
      return { out, inner };
    };
    /* öffnende Elemente über einem Element, bis zur Grenze der Funktion. Rückruffunktionen in einem Aufruf ({items.map(p => …)}) sind keine
       Grenze, Komponenten und Hilfsfunktionen schon (dort gelten ihre Stellen, siehe usages). */
    const inlineFn = p => (ts.isArrowFunction(p) || ts.isFunctionExpression(p)) && ts.isCallExpression(p.parent) && p.parent.arguments.includes(p)
      && !/^(React\.)?(memo|forwardRef|useCallback|useMemo)$/.test(p.parent.expression.getText(sf));
    const edgeFn = p => ts.isFunctionLike(p) && !inlineFn(p);
    const jsxUp = n => { const out = []; for (let p = (ts.isJsxOpeningElement(n) ? n.parent : n).parent; p && !edgeFn(p); p = p.parent) if (ts.isJsxElement(p)) out.push(p.openingElement); return out; };
    /* das Element, in dem eine Leiste klebt: das nächste JSX-Element darüber */
    const parentEl = o => { for (let p = (ts.isJsxOpeningElement(o) ? o.parent : o).parent; p && !edgeFn(p); p = p.parent) if (ts.isJsxElement(p)) return p; return null; };
    /* Komponente, in der const name = useBottomBar() steht */
    const hookOf = (n, name) => {
      for (let p = n.parent; p; p = p.parent) {
        if (!(ts.isFunctionDeclaration(p) || ts.isFunctionExpression(p) || ts.isArrowFunction(p)) || !p.body || !ts.isBlock(p.body)) continue;
        for (const st of p.body.statements) {
          if (!ts.isVariableStatement(st) || !(st.declarationList.flags & ts.NodeFlags.Const)) continue;
          for (const d of st.declarationList.declarations) {
            const init = d.initializer;
            if (ts.isIdentifier(d.name) && d.name.text === name && init && ts.isCallExpression(init) && ts.isIdentifier(init.expression)
              && hookNames.has(init.expression.text) && init.arguments.length === 0) return p;
          }
        }
      }
      return null;
    };
    /* Namen, die als ref ankommen: ref={barRef}, ref={el => { barRef(el); … }}, ref={mergeRefs(barRef, …)} oder mergeRefs([barRef, …]) und
       ref={setBar} mit const setBar = useCallback(el => { barRef(el); … }, […]) oder einer Funktion der Datei */
    const refNames = o => {
      const x = attrOf(o, "ref")?.initializer, e = x && ts.isJsxExpression(x) ? unwrap(x.expression) : null, out = [];
      if (!e) return out;
      const fromFn = fn => {
        if (fn.parameters.length !== 1 || !ts.isIdentifier(fn.parameters[0].name) || !fn.body) return;
        const param = fn.parameters[0].name.text;
        const go = y => {
          if (ts.isCallExpression(y) && ts.isIdentifier(y.expression) && y.arguments.length === 1 && ts.isIdentifier(y.arguments[0]) && y.arguments[0].text === param) out.push(y.expression.text);
          ts.forEachChild(y, go);
        };
        go(fn.body);
      };
      if (ts.isIdentifier(e)) {
        out.push(e.text);
        const init = unwrap(consts.get(e.text));
        const fn = init && ts.isCallExpression(init) && /^(React\.)?useCallback$/.test(init.expression.getText(sf)) ? unwrap(init.arguments[0]) : fns.get(e.text);
        if (fn && (ts.isArrowFunction(fn) || ts.isFunctionExpression(fn) || ts.isFunctionDeclaration(fn))) fromFn(fn);
        return out;
      }
      if (ts.isArrowFunction(e) || ts.isFunctionExpression(e)) fromFn(e);
      if (ts.isCallExpression(e)) for (const a of e.arguments.flatMap(a => (ts.isArrayLiteralExpression(a) ? [...a.elements] : [a]))) if (ts.isIdentifier(a)) out.push(a.text);
      return out;
    };
    /* Scrollbereich über Klassen, CSS-Regeln (Klasse, Attribut, id, Tag, Tag in einer Klasse), style oder eine Hülle, die {children} in
       einen Scrollbereich legt, mit Art wie oben, sonst null */
    const styleScroll = o => {
      const v = k => styleVal(o, k).trim(), ov = v("overflow").split(/\s+/);
      return overflowKind(v("overflowX") || v("overflowInline") || ov[0] || null, v("overflowY") || v("overflowBlock") || ov[1] || ov[0] || null);
    };
    const kindCache = new Map();
    const scrollKind = o => {
      if (kindCache.has(o)) return kindCache.get(o);
      kindCache.set(o, null);
      const cls = classText(o), ks = [clsScroll(cls), ...keysOf(o, cls).map(k => CSS.scroll.get(k)), styleScroll(o)];
      if (htmlTag(o)) {
        const tag = tagOf(o).replace(/^motion\./, "");
        ks.push(CSS.tags.get(tag));
        for (const x of CSS.relScroll) {
          if (x.tag !== tag) continue;
          const above = x.direct ? [parentEl(o)?.openingElement].filter(Boolean) : jsxUp(o);
          if (above.some(a => x.parent.every(k => keysOf(a, classText(a)).includes(k)))) ks.push(x.kind);
        }
      } else { const key = keyOf(file, tagOf(o)); if (key) ks.push(wrapsScroll(key)); }
      const k = mergeKinds(ks.filter(Boolean));
      kindCache.set(o, k);
      return k;
    };
    /* was ein Kind unter diesen Elementen erlebt (nächstes zuerst): der erste Scrollbereich, der auf allen Breiten scrollt, entscheidet */
    const walkKind = up => {
      let partAcc = false, partOwn = false;
      for (const a of up) {
        const k = scrollKind(a);
        if (k === "own" || k === "acc") return k;
        if (k === "part-acc") partAcc = true; else if (k === "part-own") partOwn = true;
      }
      return partAcc ? "part-acc" : partOwn ? "part-own" : null;
    };
    /* sticky klebt im nächsten Scrollbereich darüber: In "own" klebt die Zeile dort und ist keine Leiste der Seite, in "acc" klebt sie gar
       nicht, ein "part-acc" dazwischen hält sie auf manchen Breiten fest, ein "part-own" zählt nicht (auf den anderen Breiten ist es eine
       Leiste der Seite) */
    const place = up => {
      let stuck = null;
      for (const a of up) {
        const k = scrollKind(a);
        if (k === "own") return { own: a, stuck: null };
        if (k === "acc") return { own: null, stuck: a };
        if (k === "part-acc") stuck ??= a;
      }
      return { own: null, stuck };
    };
    /* role="radiogroup" im Teilbaum, auch über Hilfsfunktionen ({grid(tickets)}) und Komponenten (<ProductGrid />), aus dieser oder einer
       anderen Datei */
    const hasRadiogroup = x => {
      let hit = false;
      const go = y => {
        if (hit) return;
        if (ts.isJsxAttribute(y) && y.name.getText(sf) === "role" && y.initializer && ts.isStringLiteral(y.initializer) && y.initializer.text === "radiogroup") { hit = true; return; }
        const name = ts.isCallExpression(y) && ts.isIdentifier(y.expression) ? y.expression.text : (ts.isJsxOpeningElement(y) || ts.isJsxSelfClosingElement(y)) && !htmlTag(y) ? tagOf(y) : null;
        const key = name && keyOf(file, name);
        if (key && radioComp(key)) { hit = true; return; }
        ts.forEachChild(y, go);
      };
      go(x);
      return hit;
    };
    /* Kaufknopf über allen Karten: im Element darüber stehen Karten (role="radiogroup") davor und keine danach */
    const spansAt = (pe, node) => {
      if (!pe) return false;
      const kids = [...pe.children], i = kids.findIndex(k => k.pos <= node.pos && node.end <= k.end);
      return i >= 0 && kids.slice(0, i).some(hasRadiogroup) && !kids.slice(i + 1).some(hasRadiogroup);
    };
    const isChildren = e => {
      e = unwrap(e);
      if (ts.isBinaryExpression(e) && [ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(e.operatorToken.kind)) return isChildren(e.right);
      if (ts.isConditionalExpression(e)) return isChildren(e.whenTrue) || isChildren(e.whenFalse);
      return /^(this\.)?(props\.)?children$/.test(e.getText(sf));
    };
    /* Name einer Funktion der Datei (function X, const X = …, memo und forwardRef, render einer Klasse, export default) */
    const nameOfFn = p => {
      if (ts.isFunctionDeclaration(p)) return p.name?.text ?? "default";
      if (ts.isMethodDeclaration(p)) return ts.isClassDeclaration(p.parent) ? p.parent.name?.text ?? "default" : null;
      let x = p;
      for (let q = x.parent; q && (ts.isParenthesizedExpression(q) || ts.isAsExpression(q) || ts.isNonNullExpression(q) || (ts.isSatisfiesExpression && ts.isSatisfiesExpression(q))
        || (ts.isCallExpression(q) && WRAP_CALL.test(q.expression.getText(sf)))); q = q.parent) x = q;
      if (x.parent && ts.isVariableDeclaration(x.parent) && ts.isIdentifier(x.parent.name)) return x.parent.name.text;
      return x.parent && ts.isExportAssignment(x.parent) ? "default" : null;
    };
    /* Komponente oder Hilfsfunktion, in der ein Element steht */
    const ownerKey = n => {
      for (let p = n.parent; p; p = p.parent) if (ts.isFunctionLike(p)) { const nm = nameOfFn(p); if (nm && locals.get(nm) === p) return `${file}#${nm}`; }
      return null;
    };
    /* Stelle, an der eine Komponente oder Hilfsfunktion steht: Scrollbereiche darüber (nächster zuerst), ob sie über allen Karten steht und
       in welcher Funktion */
    const usage = (n, key) => ({ key, file, where: where(n), owner: ownerKey(n), root: !parentEl(n), spans: spansAt(parentEl(n), n),
      scroll: jsxUp(n).map(a => ({ where: where(a), kind: scrollKind(a) })).filter(x => x.kind) });
    const scan = () => {
      const used = new Set(), refs = [];
      const visit = n => {
        if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && locals.has(n.expression.text) && parentEl(n)) r.usages.push(usage(n, `${file}#${n.expression.text}`));
        if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) {
          const parts = texts(attrOf(n, "className")?.initializer), cls = parts.map(p => p.text).join(" ");
          parts.forEach(p => { if (p.kind !== undefined) used.add(p); });
          const name = refNames(n).find(x => hookOf(n, x)) ?? null, hook = name ? hookOf(n, name) : null, up = jsxUp(n);
          /* derselbe ref an einem Element in der Leiste, die Leiste zählte dann ohne ihren Innenabstand */
          if (hook && up.some(a => refNames(a).includes(name))) r.twice.push(where(n));
          if (childPos(cls)) r.childBars.push(where(n));
          if (!htmlTag(n)) { const key = keyOf(file, tagOf(n)); if (key) r.usages.push(usage(n, key)); }
          /* Scrollbereiche über allen Seiten: um <Outlet> in Layout, um <Routes> in App, um <App> beim Start */
          if (/^(Outlet|Routes|App)$/.test(tagOf(n))) r.outletUp.push(...up.filter(a => scrollKind(a)).map(where));
          /* data-mobile-bar="kontakt" trägt nur die MobileContactBar, an ihr lesen index.css, die Pfadregeln und der Test in dist ab, ob sie da ist */
          const mb = attrOf(n, "data-mobile-bar"), kontakt = !!mb?.initializer && ts.isStringLiteral(mb.initializer) && mb.initializer.text === "kontakt";
          if (kontakt && file !== MOBILE_BAR_FILE) r.kontakt.push(where(n));
          const pos = posOf(n), pl = pos === "sticky" ? place(up) : { own: null, stuck: null };
          /* Dialog über die ganze Seite: muss über allen Leisten unten liegen, sonst deckt die Leiste am Handy seine Knöpfe ab */
          const role = attrOf(n, "role")?.initializer;
          if (pos === "fixed" && ((role && ts.isStringLiteral(role) && /^(dialog|alertdialog)$/.test(role.text)) || attrOf(n, "aria-modal"))) r.dialogs.push({ where: where(n), z: zOf(n, Math.min) });
          const bar = !!pos && edgeOf(n) && !pl.own;
          if (bar && pl.stuck) r.stuck.push(`${where(n)} (Scrollbereich ${where(pl.stuck)})`);
          else if (bar && pos === "sticky") r.sticky.push({ where: where(n), owner: ownerKey(n) });
          const overlay = !!pos && hasSelf(cls, OVERLAY_BASE) && hasSelf(cls, AT_END_BASE) && noPointer(n) && ts.isJsxOpeningElement(n) && blockedIn(n).inner.length > 0;
          /* absolute unten in einer festen Hülle über den ganzen Bildschirm, mit Bedienelementen: auch eine Leiste */
          const absBar = hasSelf(cls, /^absolute$/) && hasSelf(cls, EDGE_BASE) && up.some(a => posOf(a) === "fixed")
            && (interactive(n) || (ts.isJsxOpeningElement(n) && blockedIn(n).inner.length > 0));
          if (bar || overlay || absBar) {
            r.bars.push(where(n));
            r.barZ.push({ where: where(n), z: zOf(n, Math.max) });
            if (!htmlTag(n)) r.notHtml.push(where(n));
            if (hook && (mb || attrOf(n, "data-cookie-banner") || attrOf(n, "data-buy-bar"))) refs.push({ n, name, hook });
            else r.missing.push(where(n));
            if (noPointer(n) && ts.isJsxOpeningElement(n)) r.blocked.push(...blockedIn(n).out);
            if (attrOf(n, "data-buy-bar")) r.buyBars.push({ file, where: where(n), cls, mobile: !!mb, owner: ownerKey(n), root: !parentEl(n), spans: spansAt(parentEl(n), n),
              scrollUp: up.filter(a => scrollKind(a)).map(where) });
            /* eigene Leiste einer Seite (/gym29, /scan, Kampagnenseiten): data-mobile-bar, außer der MobileContactBar selbst */
            if (mb && !(kontakt && file === MOBILE_BAR_FILE)) r.ownBars.push({ file, where: where(n) });
          }
        }
        ts.forEachChild(n, visit);
      };
      visit(sf);
      /* derselbe ref an zwei Leisten, die zugleich erscheinen können */
      const byRef = new Map();
      for (const x of refs) { const k = `${x.name}@${x.hook.pos}`; if (!byRef.has(k)) byRef.set(k, []); byRef.get(k).push(x.n); }
      for (const list of byRef.values()) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++)
        if (!exclusive(list[i], list[j])) r.shared.push(`${where(list[i])} und ${where(list[j])}`);
      /* fixed oder sticky und bottom-… in einem Text oder einer Liste, die an keinem className ankommt (anderer Name, Hilfsfunktion aus einer
         anderen Datei), der ref ist dann nicht prüfbar */
      const loose = n => {
        if (strNode(n) && BAR(n.text) && !used.has(n)) r.loose.push(where(n));
        if (ts.isArrayLiteralExpression(n)) { const s = n.elements.filter(e => strNode(e) && !used.has(e)); if (s.length > 1 && BAR(s.map(e => e.text).join(" "))) r.loose.push(where(n)); }
        ts.forEachChild(n, loose);
      };
      loose(sf);
    };
    Object.assign(c, { locals, imports, exportsMap, isChildren, walkKind, jsxUp, hasRadiogroup, scan });
    return c;
  }
  for (const file of SRC.keys()) ctx(file).scan();
  /* sticky am Anfang einer Komponente: Scrollbereiche an den Stellen, an denen sie steht, und weiter hinauf */
  const viaUse = (key, seen = new Set()) => {
    if (!key || seen.has(key)) return [];
    seen.add(key);
    const out = [];
    for (const u of r.usages.filter(x => x.key === key)) {
      /* der erste Scrollbereich, der auf allen Breiten scrollt, entscheidet: "own" (ein Dialog) heißt keine Leiste der Seite */
      const stop = u.scroll.find(s => s.kind === "own" || s.kind === "acc");
      if (stop?.kind === "own") continue;
      out.push(...u.scroll.slice(0, stop ? u.scroll.indexOf(stop) + 1 : u.scroll.length).filter(s => s.kind === "acc" || s.kind === "part-acc").map(s => s.where));
      if (!stop) out.push(...viaUse(u.owner, seen));
    }
    return out;
  };
  for (const b of r.sticky) r.stuck.push(...viaUse(b.owner).map(w => `${b.where} (Scrollbereich ${w})`));
  return r;
})());

test("Leisten unten: jede Leiste meldet ihre Höhe (useBottomBar), Bedienelemente darin lassen sich antippen", async () => {
  const r = await scanBars();
  assert.deepEqual(r.CSS.unknown, [], "position fixed oder sticky in CSS über einen Selektor ohne Klasse, Attribut oder id, der Test kann die Leiste keinem Element zuordnen");
  assert.deepEqual(r.CSS.scrollUnknown, [], "overflow in CSS über einen Selektor, den der Test keinem Element zuordnen kann (main > div, *, html, body), darin klebte keine Leiste mehr. Eine Klasse vergeben");
  assert.ok(r.bars.length >= 7, `Leisten unten gefunden: ${r.bars.join(", ")}`);
  assert.deepEqual(r.childBars, [], "fixed oder sticky über eine Variante für Kindelemente ([&>div]:, *:), der ref säße am falschen Element. Klassen an die Leiste selbst");
  assert.deepEqual(r.loose, [], "Klassen fixed oder sticky und bottom-… nicht an einem Element, der Test kann den ref nicht prüfen");
  assert.deepEqual(r.notHtml, [], "Leiste als eigene Komponente, ohne forwardRef kommt der ref nie an. Klassen, ref und data-… an ein HTML-Element (div, nav, footer)");
  assert.deepEqual(r.missing, [], "Leiste unten ohne ref aus const … = useBottomBar() in derselben Komponente, oder ohne data-mobile-bar, data-cookie-banner oder data-buy-bar");
  assert.deepEqual(r.twice, [], "ref aus useBottomBar an einem Element in der Leiste selbst, die Leiste zählte dann ohne ihren Innenabstand");
  assert.deepEqual(r.shared, [], "derselbe ref aus useBottomBar an zwei Leisten, die zugleich erscheinen können, es zählte nur die zuletzt angemeldete. Jede Leiste braucht ihr eigenes useBottomBar()");
  assert.deepEqual(r.blocked, [], "Bedienelement oder eigene Komponente in einer Leiste mit pointer-events-none ohne pointer-events-auto, Tipps gingen hindurch");
  assert.deepEqual(r.kontakt, [], "data-mobile-bar=\"kontakt\" an einem anderen Element als der MobileContactBar, die Pfadregeln und der Platz unten gingen dann von ihr aus. Eigene Leisten tragen data-mobile-bar ohne Wert");
  assert.deepEqual(r.stuck, [], "Leiste mit sticky in einem Scrollbereich, der nur nebenbei scrollt (overflow-hidden, overflow-x-…, auch aus CSS wie .campaign-page, auch nur auf manchen Breiten), sie klebt dort nicht. Leiste außerhalb des Scrollbereichs oder overflow-x-clip statt hidden (in .campaign-page hilft die Klasse nicht, index.css setzt dort overflow-x: hidden nach Tailwind)");
  /* Dialog über die ganze Seite (role="dialog" oder aria-modal mit fixed) über allen Leisten unten */
  const top = Math.max(0, ...r.barZ.map(b => b.z));
  assert.ok(r.dialogs.length >= 1, "Dialog auf /kursplan nicht gefunden");
  assert.deepEqual(r.dialogs.filter(d => d.z <= top).map(d => `${d.where} (z ${d.z})`), [], `Dialog nicht über allen Leisten unten (höchste z ${top}), am Handy läge eine Leiste über seinen Knöpfen und ein Tipp ginge an die Leiste. z-index höher, etwa z-[60]`);
});

test("Leisten unten: Seiten mit eigener Leiste oder eigenem Kaufknopf unten ohne MobileContactBar, der Kaufknopf auf /shop klebt auf jeder Breite", async () => {
  const { buyBars, ownBars, usages, outletUp } = await scanBars();
  const { normPath, mobileBarFor } = await import(pathToFileURL(path.join(root, "src/lib/path.ts")).href);
  const routes = await appRoutes();
  assert.ok(routes.length > 30 && routes.some(x => x.path === "/shop" && x.files.some(f => rel(f) === "src/pages/Shop.tsx")), "Routen aus src/App.tsx nicht gefunden");
  /* jede Route, deren Seite eine eigene Leiste (data-mobile-bar, /gym29, /scan, Kampagnenseiten) oder einen Kaufknopf unten (data-buy-bar)
     erreicht, in der Seite selbst oder in einer importierten Komponente, auch Routen mit Parametern (/shop/:produkt) und weitere Pfade zur
     selben Seite */
  assert.ok(ownBars.length >= 3, `eigene Leisten der Seiten nicht gefunden: ${ownBars.map(b => b.where).join(", ")}`);
  const ownFiles = new Set([...buyBars, ...ownBars].map(b => b.file)), wrong = [];
  for (const x of routes) {
    if (x.path === "*") continue;
    const reach = new Set();
    for (const f of x.files) for (const g of await reachable(f)) reach.add(g);
    const hit = [...ownFiles].filter(f => reach.has(f));
    if (hit.length && mobileBarFor(normPath(x.path.replace(/:[^/]+/g, "x"))) !== "none") wrong.push(`${x.path} (${hit.map(rel).join(", ")})`);
  }
  assert.deepEqual(wrong, [], "Seite mit eigener Leiste oder eigenem Kaufknopf unten zeigt auch die MobileContactBar, die läge am Handy darüber. Pfad in src/lib/path.ts auf none stellen");
  assert.deepEqual(buyBars.filter(b => b.mobile).map(b => b.where), [], "Kaufknopf mit data-mobile-bar, der Ersatzwert in index.css gälte dann nur bis 1023 px");
  /* Kaufknopf auf /shop: klebt auf jeder Breite (sticky ohne Präfix, 16 px über dem Rand), der Abstand zur Home-Leiste als Innenabstand
     (so misst useBottomBar ihn mit) und als negativer Außenabstand (der Abstand zum Text darunter bleibt), nie ausgeblendet, kein Präfix,
     das Lage oder Abstand ab einer Breite ändert, kein Scrollbereich darüber (overflow-hidden oder -auto hielte ihn fest) */
  const shopReach = await reachable(path.join(root, "src/pages/Shop.tsx"));
  const shop = buyBars.filter(b => shopReach.has(b.file));
  assert.equal(shop.length, 1, `genau ein Kaufknopf unten auf /shop erwartet, gefunden: ${shop.map(b => b.where).join(", ") || "keiner"}`);
  const { cls } = shop[0], inShop = u => shopReach.has(u.file);
  /* sticky klebt nur innerhalb des Elements darüber: Das muss der Block mit den Karten sein (role="radiogroup"), und dort steht der
     Kaufknopf nach allen Karten. Sonst endet er schon nach seiner eigenen Hülle (etwa einer Hülle mit dem Hinweis zur Zahlung) oder vor den
     letzten Karten und läge dort still. Steht er als eigene Komponente allein, zählt jede Stelle, an der sie auf /shop steht. */
  const spansVia = (key, seen = new Set()) => {
    if (!key || seen.has(key)) return false;
    seen.add(key);
    const uses = usages.filter(u => u.key === key && inShop(u));
    return uses.length > 0 && uses.every(u => u.spans || (u.root && spansVia(u.owner, seen)));
  };
  assert.ok(shop[0].spans || (shop[0].root && spansVia(shop[0].owner)), "Kaufknopf auf /shop nicht im Block mit den Karten (role=radiogroup) nach allen Karten, in einer eigenen Hülle oder davor klebt er nicht über allen Karten");
  for (const c of ["sticky", "bottom-4", "pb-[env(safe-area-inset-bottom)]", "pointer-events-none"]) assert.ok(has(cls, c), `Kaufknopf auf /shop ohne ${c}`);
  assert.ok(has(cls, "mb-[calc(env(safe-area-inset-bottom)*-1)]") || has(cls, "-mb-[env(safe-area-inset-bottom)]"), "Kaufknopf auf /shop ohne negativen Außenabstand in Höhe der Home-Leiste");
  const overrides = tokens(cls).filter(t => t.variants.length && /^(static|relative|absolute|fixed|sticky|-?(bottom|top|inset|inset-y)-\S+|\[(position|bottom|top|inset):\S+\])$/.test(t.base)).map(t => t.raw);
  assert.deepEqual(overrides, [], "Kaufknopf auf /shop mit Präfix für Lage oder Abstand, ab dieser Breite klebt er nicht mehr");
  assert.ok(!tokens(cls).some(t => /^(hidden|invisible|collapse|\[display:none\]|\[visibility:hidden\])$/.test(t.base)), "Kaufknopf auf /shop ausgeblendet");
  const chain = (key, seen = new Set()) => {
    if (!key || seen.has(key)) return [];
    seen.add(key);
    return usages.filter(u => u.key === key && inShop(u)).flatMap(u => [...u.scroll.map(s => s.where), ...chain(u.owner, seen)]);
  };
  assert.deepEqual([...shop[0].scrollUp, ...chain(shop[0].owner), ...outletUp], [], "Scrollbereich (overflow-hidden, -auto, -scroll, auch mit Präfix) über dem Kaufknopf auf /shop, er klebte dann nicht mehr am Bildschirm");
});

/* bottomBar.ts in einer nachgebauten Seite: React-Hooks und motion.ts ersetzt, Browser-Funktionen als Attrappen. Jeder Aufruf lädt das
   Modul neu, mit eigenem Zustand. */
let bbRun = 0;
async function loadBottomBar() {
  const data = code => "data:text/javascript," + encodeURIComponent(code);
  let js = ts.transpileModule(await read("src/lib/bottomBar.ts"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  assert.deepEqual([...js.matchAll(/^import\s[^;]*?from\s+["']([^"']+)["']/gm)].map(m => m[1]).sort(), ["@/lib/motion", "react"], "bottomBar.ts importiert mehr als react und @/lib/motion, der Test bildet das nicht nach");
  js = js.replace(/from\s+["']react["']/, `from "${data("export const useCallback = f => f; export const useRef = v => ({ current: v });")}"`)
    .replace(/from\s+["']@\/lib\/motion["']/, `from "${data("export const scrollMotion = () => globalThis.__scrollMotion;")}"`);
  return import(data(`${js}\n// Lauf ${++bbRun}`));
}
function fakePage() {
  const env = { props: new Map(), frames: new Map(), scrolls: [], observed: [], unobserved: [], observers: [], active: null, height: 844, next: 1 };
  class El {
    constructor({ h = 0, bottom = "0px", top = 0, height = 0, focusVisible = false } = {}) { Object.assign(this, { offsetHeight: h, bottom, top, height, focusVisible, inside: [] }); }
    contains(x) { return x === this || this.inside.includes(x); }
    matches(sel) { if (sel !== ":focus-visible") throw new Error(`unbekannter Selektor ${sel}`); return this.focusVisible; }
    getBoundingClientRect() { return { top: this.top, bottom: this.top + this.height }; }
    scrollIntoView(opts) { env.scrolls.push({ el: this, opts }); }
  }
  const keys = ["window", "HTMLElement", "document", "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame", "ResizeObserver", "innerHeight"];
  const saved = keys.map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  const def = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  def("window", globalThis);
  def("HTMLElement", El);
  def("document", { documentElement: { style: { setProperty: (k, v) => env.props.set(k, v), removeProperty: k => env.props.delete(k) } }, get activeElement() { return env.active; } });
  def("getComputedStyle", el => ({ bottom: el.bottom, getPropertyValue: k => (k === "bottom" ? el.bottom : "") }));
  def("requestAnimationFrame", cb => { const id = env.next++; env.frames.set(id, cb); return id; });
  def("cancelAnimationFrame", id => { env.frames.delete(id); });
  def("ResizeObserver", class { constructor(cb) { this.cb = cb; env.observers.push(this); } observe(el, opts) { env.observed.push({ el, opts }); } unobserve(el) { env.unobserved.push(el); } disconnect() {} });
  Object.defineProperty(globalThis, "innerHeight", { get: () => env.height, configurable: true });
  env.El = El;
  env.flush = () => { const cbs = [...env.frames.values()]; env.frames.clear(); cbs.forEach(cb => cb(0)); };
  env.resize = () => env.observers.forEach(o => o.cb([], o));
  env.restore = () => { for (const [k, d] of saved) { if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; } };
  return env;
}

test("Leisten unten: bottomBar.ts im Verhalten (Höhe, Abstand zum Rand, keepFocus), in einer nachgebauten Seite", async () => {
  const env = fakePage();
  globalThis.__scrollMotion = "auto";
  try {
    const { useBottomBar } = await loadBottomBar();
    const bar = () => env.props.get("--bottom-bar");
    /* Leiste angemeldet: sofort gemessen, Höhe plus 14 px, die ganze Box beobachtet (samt Innenabstand für die Home-Leiste) */
    const a = new env.El({ h: 58 }), refA = useBottomBar();
    refA(a);
    assert.equal(bar(), "72px", "Höhe der Leiste plus 14 px, gleich nach dem Anmelden");
    assert.deepEqual(env.observed.map(o => [o.el === a, o.opts]), [[true, { box: "border-box" }]], "ResizeObserver beobachtet nicht die ganze Box samt Innenabstand");
    env.flush();
    assert.equal(env.scrolls.length, 0, "ohne Fokus scrollt nichts");
    /* zweite Leiste 16 px über dem Rand (Kaufknopf auf /shop): Es zählt die höchste, samt Abstand zum Rand */
    const b = new env.El({ h: 64, bottom: "16px" }), refB = useBottomBar();
    refB(b);
    assert.equal(bar(), "94px", "höchste Leiste samt Abstand zum Rand (64 + 16) plus 14 px");
    env.flush();
    /* Leiste wächst (zweite Zeile im Kaufknopf), der Fokus per Tastatur liegt jetzt zum Teil in ihrem Platz: zurück darüber */
    const card = new env.El({ top: 700, height: 60, focusVisible: true });
    env.active = card;
    b.offsetHeight = 84; env.resize();
    assert.equal(bar(), "114px", "neue Höhe nach dem Wachsen");
    env.flush();
    assert.equal(env.scrolls.length, 1, "nach dem Wachsen rückt der Fokus per Tastatur nicht über die Leiste");
    assert.ok(env.scrolls[0].el === card, "falsches Element gescrollt");
    assert.deepEqual(env.scrolls[0].opts, { block: "nearest", behavior: "auto" }, "scrollIntoView nicht mit nearest und scrollMotion()");
    env.resize(); env.flush();
    assert.equal(env.scrolls.length, 1, "ohne Wachsen scrollt nichts");
    /* Fokus ohne sichtbaren Rahmen (nach Tippen oder Klicken auf Karten und Knöpfe): Die Seite bleibt stehen */
    card.focusVisible = false; b.offsetHeight = 104; env.resize(); env.flush();
    assert.equal(env.scrolls.length, 1, "nach Tippen oder Klicken scrollt die Seite von selbst");
    /* Fokus in einer Leiste selbst, über dem Platz der Leisten oder ganz unter dem Bildschirm: bleibt, wo er ist */
    const link = new env.El({ top: 760, height: 50, focusVisible: true });
    b.inside.push(link); env.active = link; b.offsetHeight = 110; env.resize(); env.flush();
    assert.equal(env.scrolls.length, 1, "Fokus in der Leiste wird verschoben");
    env.active = new env.El({ top: 100, height: 60, focusVisible: true }); b.offsetHeight = 116; env.resize(); env.flush();
    assert.equal(env.scrolls.length, 1, "Fokus über den Leisten wird verschoben");
    env.active = new env.El({ top: 900, height: 40, focusVisible: true }); b.offsetHeight = 120; env.resize(); env.flush();
    assert.equal(env.scrolls.length, 1, "Fokus unter dem Bildschirm wird verschoben");
    /* jedes weitere Wachsen prüft neu, zweimal Wachsen im selben Bild scrollt einmal */
    const card2 = new env.El({ top: 650, height: 60, focusVisible: true });
    env.active = card2; b.offsetHeight = 130; env.resize(); env.flush();
    assert.equal(env.scrolls.length, 2, "ein weiteres Wachsen prüft den Fokus nicht neu");
    b.offsetHeight = 134; env.resize(); b.offsetHeight = 138; env.resize(); env.flush();
    assert.equal(env.scrolls.length, 3, "zweimal Wachsen im selben Bild scrollt nicht genau einmal");
    /* abgemeldet: nicht mehr beobachtet, ohne Leiste fällt --bottom-bar weg (index.css nimmt 14 px) */
    refA(null); refB(null);
    assert.ok(env.unobserved.includes(a) && env.unobserved.includes(b), "abgemeldete Leisten werden weiter beobachtet");
    assert.equal(env.props.has("--bottom-bar"), false, "ohne Leiste bleibt --bottom-bar stehen");
    /* ausgeblendete Leiste (Höhe 0, md:hidden) zählt nicht, auch ihr Abstand zum Rand nicht */
    const hidden = new env.El({ h: 0, bottom: "16px" }), refH = useBottomBar();
    refH(hidden);
    assert.equal(bar(), "14px", "ausgeblendete Leiste zählt mit");
    refH(null);
    const css = flatCss(await read("src/styles/index.css"));
    assert.equal(css.match(/html\{[^}]*scroll-padding-bottom:var\(--bottom-bar,(\d+)px\)/)?.[1], "14", "Ersatzwert in index.css nicht gleich dem Platz für den Rahmen in bottomBar.ts");
  } finally { env.restore(); delete globalThis.__scrollMotion; }
});

test("Leisten unten: bottomBar.ts zählt die höchste Leiste in jeder Reihenfolge, jede für sich, und den Platz für den Fokusrahmen", async () => {
  const env = fakePage();
  globalThis.__scrollMotion = "smooth";
  try {
    const { useBottomBar } = await loadBottomBar();
    const bar = () => env.props.get("--bottom-bar");
    /* höhere Leiste zuerst, dann eine niedrigere: Es zählt weiter die höhere. Jede Leiste hat ihren eigenen ref, Abmelden der einen lässt
       die andere stehen */
    const hi = new env.El({ h: 64, bottom: "16px" }), lo = new env.El({ h: 58 }), refHi = useBottomBar(), refLo = useBottomBar();
    refHi(hi); refLo(lo);
    assert.equal(bar(), "94px", "es zählt die zuletzt angemeldete statt der höchsten Leiste");
    refHi(null);
    assert.equal(bar(), "72px", "Abmelden einer Leiste nimmt eine andere mit, der ref gehört nicht zu seiner Leiste");
    refLo(null);
    assert.equal(env.props.has("--bottom-bar"), false);
    env.flush();
    /* nach dem Abmelden aller Leisten zählt eine neue wieder als Wachsen von 0: Fokus in ihrem Platz rückt darüber */
    const f1 = new env.El({ top: 800, height: 30, focusVisible: true });
    env.active = f1;
    const c = new env.El({ h: 58 }), refC = useBottomBar();
    refC(c); env.flush();
    assert.equal(env.scrolls.length, 1, "nach dem Abmelden aller Leisten gilt eine neue Leiste nicht als Wachsen");
    assert.deepEqual(env.scrolls[0].opts, { block: "nearest", behavior: "smooth" }, "scrollIntoView nicht mit scrollMotion()");
    /* Rahmen im Streifen von 14 px über der Leiste (Unterkante 780, Leiste ab 784, Streifen ab 770): rückt darüber */
    env.active = new env.El({ top: 740, height: 40, focusVisible: true }); c.offsetHeight = 60; env.resize(); env.flush();
    assert.equal(env.scrolls.length, 2, "Fokus mit Rahmen knapp über der Leiste rückt nicht, der Platz für den Rahmen fehlt");
    /* genau an der Grenze des Streifens (Unterkante 768 bei Leiste ab 782): bleibt */
    env.active = new env.El({ top: 700, height: 68, focusVisible: true }); c.offsetHeight = 62; env.resize(); env.flush();
    assert.equal(env.scrolls.length, 2, "Fokus über dem Streifen für den Rahmen wird verschoben");
    /* ganz unter der Leiste (800 bis 830, Leiste ab 780): rückt darüber */
    env.active = new env.El({ top: 800, height: 30, focusVisible: true }); c.offsetHeight = 64; env.resize(); env.flush();
    assert.equal(env.scrolls.length, 3, "Fokus ganz unter der Leiste rückt nicht darüber");
    refC(null);
  } finally { env.restore(); delete globalThis.__scrollMotion; }
});

test("Leisten unten: scrollMotion springt bei reduzierter Bewegung (src/lib/motion.ts)", async () => {
  const { scrollMotion } = await import(pathToFileURL(path.join(root, "src/lib/motion.ts")).href);
  const saved = Object.getOwnPropertyDescriptor(globalThis, "window");
  const win = w => Object.defineProperty(globalThis, "window", { value: w, configurable: true, writable: true });
  try {
    win({ matchMedia: q => ({ matches: q === "(prefers-reduced-motion: reduce)" }) });
    assert.equal(scrollMotion(), "auto", "mit Bewegung reduzieren gleitet der Sprung");
    win({ matchMedia: () => ({ matches: false }) });
    assert.equal(scrollMotion(), "smooth");
    win({});
    assert.equal(scrollMotion(), "smooth", "ohne matchMedia");
  } finally { if (saved) Object.defineProperty(globalThis, "window", saved); else delete globalThis.window; }
});

/* CSS ohne Kommentare, Leerraum zusammengefasst, ohne Leerzeichen um { } ; : , > und innen an Klammern (so gleich, wie auch immer die Datei
   formatiert ist) */
const flatCss = s => stripComments(s).replace(/\s+/g, " ").replace(/\s*([{};:,>])\s*/g, "$1").replace(/\(\s+/g, "(").replace(/\s+\)/g, ")").trim();
const cssDecls = body => [...body.matchAll(/(?:^|;)([\w-]+):([^;]*)/g)].map(m => [m[1].toLowerCase(), m[2].trim()]);
const toPx = v => { const m = String(v).match(/(-?\d*\.?\d+)(px|rem|em)?/); return m ? +m[1] * (m[2] === "rem" || m[2] === "em" ? 16 : 1) : null; };

test("Leisten unten: CSS (Platz aus --bottom-bar, Ersatzwerte, Platz unter dem Cookie-Banner, Fokusrahmen passt hinein)", async () => {
  const bad = [], rings = [];
  let pads = 0;
  for (const f of (await walk(path.join(root, "src"))).filter(p => p.endsWith(".css"))) {
    const css = flatCss(await readFile(f, "utf8")), index = rel(f) === "src/styles/index.css";
    for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const sel = m[1].trim(), body = m[2], subjects = sel.split(",").map(subjectOf);
      /* scroll-padding der Seite steht an html (oder :root), auch mit :has(…) */
      const isRoot = subjects.some(s => /^(html|:root)(?![\w-])/.test(s));
      const applied = tokens([...body.matchAll(/@apply ([^;]+)/g)].map(x => x[1]).join(" "));
      for (const [k, v] of cssDecls(body)) {
        if (k === "--bottom-bar") bad.push(`${rel(f)}: ${sel} { --bottom-bar } (nur src/lib/bottomBar.ts setzt den Wert)`);
        if (isRoot && /^scroll-padding(-block|-block-end)?$/.test(k)) bad.push(`${rel(f)}: ${sel} { ${k}: ${v} } setzt auch den Platz unten`);
        if (isRoot && k === "scroll-padding-bottom") { pads++; if (!index || !v.startsWith("var(--bottom-bar,")) bad.push(`${rel(f)}: ${sel} { scroll-padding-bottom: ${v} } ohne --bottom-bar`); }
        if (/^overflow(-x|-y)?$/.test(k) && /^(hidden|auto|scroll)$/.test(v) && subjects.some(s => /^(html|:root|#root|main)$/.test(s))) bad.push(`${rel(f)}: ${sel} { ${k}: ${v} } hält den Kaufknopf auf /shop fest`);
      }
      if (isRoot && applied.some(t => /^scroll-(p|py|pb)-/.test(t.base))) bad.push(`${rel(f)}: ${sel} @apply scroll-p… setzt den Platz unten`);
      /* jeder Fokusrahmen samt Abstand und 8 px Luft passt in die 14 px, Breite und Abstand auch in rem und in jeder Reihenfolge */
      if (/:focus-visible/.test(sel)) {
        let w = null, o = null;
        for (const [k, v] of cssDecls(body)) {
          if (k === "outline") w = /\bnone\b/.test(v) ? 0 : /-?\d*\.?\d+(px|rem|em)/.test(v) ? toPx(v.match(/-?\d*\.?\d+(px|rem|em)/)[0]) : /\bthin\b/.test(v) ? 1 : /\bthick\b/.test(v) ? 5 : 3;
          if (k === "outline-width") w = toPx(v);
          if (k === "outline-offset") o = toPx(v);
        }
        if (w !== null || o !== null) rings.push({ where: `${rel(f)}: ${sel}`, w: w ?? 3, o: o ?? 3 });
      }
    }
  }
  assert.deepEqual(bad, [], "Platz unten nicht aus --bottom-bar (scroll-padding an html nur in index.css mit var(--bottom-bar, …)), oder Überlauf an html, :root, #root oder main");
  assert.ok(pads >= 3, "scroll-padding-bottom an html fehlt");
  assert.ok(rings.length >= 3, "Fokusrahmen nicht gefunden");
  for (const x of rings) assert.ok(x.w + Math.max(0, x.o) + 8 <= 14, `Fokusrahmen größer als der Platz von 14 px: ${x.where} (${x.w} px, Abstand ${x.o} px)`);
  const css = flatCss(await read("src/styles/index.css"));
  assert.match(css, /(^|\})html\{[^}]*scroll-padding-bottom:var\(--bottom-bar,14px\)/, "ohne Leiste fehlt der Platz für den Fokusrahmen");
  assert.match(css, /@media \(max-width:1023px\)\{html:has\(\[data-mobile-bar\]\)\{scroll-padding-bottom:var\(--bottom-bar,calc\(90px \+ env\(safe-area-inset-bottom\)\)\);?\}\}/, "Ersatzwert für Seiten mit Leiste am Handy fehlt, bis das Skript misst");
  assert.match(css, /html:has\(\[data-buy-bar\]\)\{scroll-padding-bottom:var\(--bottom-bar,calc\(94px \+ env\(safe-area-inset-bottom\)\)\);?\}/, "Ersatzwert für den Kaufknopf auf /shop fehlt, bis das Skript misst");
  assert.match(css, /body:has\(\[data-cookie-banner\]\)\{padding-bottom:var\(--bottom-bar,0px\);?\}/, "unter dem offenen Cookie-Banner fehlt der Platz, der Footer bliebe dahinter");
  /* Komponenten und Seiten: Platz unten nur in einem eigenen Scrollbereich (Dialog mit overflow-y-auto), nie für die Seite, --bottom-bar setzt
     nur bottomBar.ts, Fokusrahmen aus Klassen passt in die 14 px */
  const other = [], writers = [], ringCls = [];
  for (const [file, { text, sf }] of await srcFiles()) {
    const plain = stripComments(text), where = n => `${rel(file)}:${lineOf(sf, n)}`;
    if (file !== BOTTOM_BAR_FILE) for (const m of plain.matchAll(/(?<!var\(\s*)--bottom-bar/g)) writers.push(`${rel(file)}: ${plain.slice(Math.max(0, m.index - 30), m.index + 20).replace(/\s+/g, " ")}`);
    const inAttr = (n, names) => { for (let p = n.parent; p; p = p.parent) if (ts.isJsxAttribute(p)) return names.includes(p.name.getText(sf)); return false; };
    const visit = n => {
      if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) {
        const attr = name => n.attributes.properties.find(a => ts.isJsxAttribute(a) && a.name.getText(sf) === name)?.initializer;
        const strs = x => { const out = []; const go = y => { if (ts.isStringLiteral(y) || ts.isNoSubstitutionTemplateLiteral(y) || ts.isTemplateHead(y) || ts.isTemplateMiddle(y) || ts.isTemplateTail(y)) out.push(y.text); ts.forEachChild(y, go); }; if (x) go(x); return out.join(" "); };
        const cls = strs(attr("className")), style = attr("style")?.getText(sf) ?? "", toks = tokens(cls);
        const scroller = hasSelf(cls, /^overflow-(y-)?(auto|scroll)$/) || /overflow(Y)?\s*:\s*["'](auto|scroll)["']/.test(style);
        const pad = toks.some(t => /^(scroll-(p|py|pb)-\S+|\[scroll-padding(-bottom|-block|-block-end)?:\S+\])$/.test(t.base)) || /scrollPadding(Bottom|Block|BlockEnd)?\s*:/.test(style);
        if (pad && !scroller) other.push(where(n));
        const num = (re, t) => { const m = t.base.match(re); return m ? (t.base.startsWith("-") ? -1 : 1) * toPx(m[1].replace(/^\[|\]$/g, "") + (/^\d+$/.test(m[1]) ? "px" : "")) : null; };
        let w = null, o = null;
        for (const t of toks) {
          const ow = num(/^outline-(\d+|\[[\d.]+(?:px|rem)\])$/, t), oo = num(/^-?outline-offset-(\d+|\[-?[\d.]+(?:px|rem)\])$/, t);
          if (ow !== null) w = Math.max(w ?? 0, ow);
          if (oo !== null) o = Math.max(o ?? -99, oo);
        }
        if ((w !== null || o !== null) && (w ?? 3) + Math.max(0, o ?? 3) + 8 > 14) ringCls.push(`${where(n)} (${w ?? 3} px, Abstand ${o ?? 3} px)`);
      }
      /* Platz unten aus dem Code (document.documentElement.style.scrollPadding…, setProperty("scroll-padding-bottom", …)) */
      if (ts.isPropertyAccessExpression(n) && /^scrollPadding/.test(n.name.text)) other.push(where(n));
      if ((ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) && /scroll-padding/.test(n.text) && !inAttr(n, ["className"])) other.push(where(n));
      if (ts.isPropertyAssignment(n) && /^["']?scrollPadding/.test(n.name.getText(sf)) && !inAttr(n, ["style"])) other.push(where(n));
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  assert.deepEqual(other, [], "Platz unten außerhalb von index.css für die Seite gesetzt, das überschreibt --bottom-bar (in einem eigenen Scrollbereich mit overflow-y-auto erlaubt)");
  assert.deepEqual(writers, [], "--bottom-bar außerhalb von src/lib/bottomBar.ts gesetzt, das überschreibt die gemessene Höhe");
  assert.deepEqual(ringCls, [], "Fokusrahmen aus Klassen (outline-…, outline-offset-…) größer als der Platz von 14 px");
  /* Footer am Handy: Platz für die Leiste am Seitenende */
  assert.match(stripComments(await read("src/components/Footer.tsx")), /pb-\[calc\(3\.5rem\+env\(safe-area-inset-bottom\)\)\] lg:pb-0/, "Footer am Handy ohne Platz für die Leiste");
});

test("Leisten unten: Pfadregeln (src/lib/path.ts) als Tabelle, jede Schreibweise des Pfads", async () => {
  const { normPath, chromeHidden, mobileBarFor, NO_CHROME } = await import(pathToFileURL(path.join(root, "src/lib/path.ts")).href);
  for (const [raw, want] of [["/", "/"], ["", "/"], ["//", "/"], ["/Shop", "/shop"], ["/SHOP/", "/shop"], ["/shop//", "/shop"], ["/Mitgliedschaft/", "/mitgliedschaft"], ["/GYM29", "/gym29"],
    ["/s/ABC", "/s/abc"], ["/sh%6Fp", "/shop"], ["/%53HOP/", "/shop"], ["/gym29%2Fdanke", "/gym29%2fdanke"], ["/%E0%A4%A", "/%e0%a4%a"],
    /* nur A bis Z werden klein, wie in React Router: Das Kelvin-Zeichen (U+212A) bleibt, toLowerCase machte daraus ein k */
    ["/chec%E2%84%AAout", "/chec\u212Aout"], ["/SHOP\u212A", "/shop\u212A"], ["/Ärger", "/Ärger"]])
    assert.equal(normPath(raw), want, `normPath(${raw})`);
  const bar = raw => mobileBarFor(normPath(raw));
  for (const [raw, want] of [
    ["/", "promo"], ["/mitgliedschaft", "promo"], ["/mitgliedschaft/", "promo"], ["/Mitgliedschaft", "promo"], ["/weihnachten", "promo"], ["/classes", "promo"], ["/kursplan", "promo"],
    ["/chec%E2%84%AAout", "promo"], ["/bac%E2%84%AA39", "promo"],
    ["/shop/danke", "promo"], ["/weihnachten/danke", "promo"],
    ["/shop", "none"], ["/Shop", "none"], ["/shop/", "none"], ["/SHOP//", "none"], ["/sh%6Fp", "none"],
    ["/mitgliedschaft/gym", "none"], ["/mitgliedschaft/skill/", "none"], ["/mitgliedschaft/danke", "none"], ["/Mitgliedschaft/GYM", "none"],
    ["/checkout", "none"], ["/Checkout", "none"], ["/danke", "none"], ["/probetraining", "none"], ["/Probetraining/", "none"],
    ["/personal-training-buchen", "none"], ["/Personal-Training-Buchen/", "none"], ["/startmonat", "none"], ["/Startmonat/", "none"], ["/s/abc", "none"],
    ["/personal-training", "pt"], ["/Personal-Training", "pt"], ["/personal-training/", "pt"],
  ]) assert.equal(bar(raw), want, `Leiste auf ${raw}`);
  /* Seiten ohne Navbar, Footer und Leiste, unabhängig von der Liste in path.ts aufgeschrieben: Fehlt dort eine oder kommt eine dazu, fällt
     es hier auf. Dort zeigt auch mobileBarFor keine Leiste, selbst wenn Layout sie einmal ohne Bedingung zeigte. */
  const WANT = ["/start39", "/back39", "/blackmonth", "/blackmonth/danke", "/blackweek", "/blackweek/danke", "/cyberweek", "/cyberweek/danke",
    "/vor-ort", "/scan", "/scan/danke", "/onboarding", "/gym29", "/gym29/danke"];
  assert.deepEqual([...NO_CHROME].sort(), [...WANT].sort(), "Seiten ohne Navbar in src/lib/path.ts geändert, die Tabelle hier mit anpassen");
  for (const p of WANT) for (const raw of [p, p.toUpperCase(), `${p}/`, `${p}//`]) {
    assert.equal(chromeHidden(normPath(raw)), true, `ohne Navbar ${raw}`);
    assert.equal(bar(raw), "none", `Leiste auf ${raw}, einer Seite ohne Navbar`);
  }
  for (const raw of ["/shop", "/", "/mitgliedschaft", "/gym29x", "/scan/x", "/gym29%2Fdanke", "/bac%E2%84%AA39"]) assert.equal(chromeHidden(normPath(raw)), false, `ohne Navbar ${raw}`);
});

/* Ausdruck liefert den Pfad aus React Router: useLocation().pathname direkt, über const { pathname } = useLocation() (auch umbenannt) oder
   über const loc = useLocation() und loc.pathname */
function routerPathname(e, statements, sf) {
  const flat = x => x.getText(sf).replace(/\s/g, "");
  if (flat(e) === "useLocation().pathname") return true;
  const decls = statements.flatMap(s => (ts.isVariableStatement(s) ? [...s.declarationList.declarations] : []));
  if (ts.isIdentifier(e)) return decls.some(d => d.initializer && flat(d.initializer) === "useLocation()" && ts.isObjectBindingPattern(d.name)
    && d.name.elements.some(b => b.name.getText(sf) === e.text && (b.propertyName ?? b.name).getText(sf) === "pathname"))
    || decls.some(d => ts.isIdentifier(d.name) && d.name.text === e.text && d.initializer && flat(d.initializer) === "useLocation().pathname");
  if (ts.isPropertyAccessExpression(e) && e.name.text === "pathname" && ts.isIdentifier(e.expression))
    return decls.some(d => ts.isIdentifier(d.name) && d.name.text === e.expression.text && d.initializer && flat(d.initializer) === "useLocation()");
  return false;
}

test("Leisten unten: MobileContactBar und Layout fragen die Pfadregeln, Layout zeigt die Leiste ohne weitere Bedingung", async () => {
  const files = await srcFiles();
  const component = (file, name) => {
    const { sf } = files.get(path.join(root, file));
    const fn = sf.statements.find(st => ts.isFunctionDeclaration(st) && st.name?.text === name);
    assert.ok(fn?.body, `${name} nicht gefunden`);
    const st = [...fn.body.statements];
    const init = v => st.flatMap(s => (ts.isVariableStatement(s) ? [...s.declarationList.declarations] : [])).find(d => ts.isIdentifier(d.name) && d.name.text === v)?.initializer;
    const callOf = (v, fnName) => { const e = init(v); return e && ts.isCallExpression(e) && e.expression.getText(sf) === fnName && e.arguments.length === 1 ? e.arguments[0] : null; };
    return { sf, fn, st, init, callOf };
  };
  const m = component("src/components/MobileContactBar.tsx", "MobileContactBar");
  const mp = m.callOf("p", "normPath");
  assert.ok(mp && routerPathname(mp, m.st, m.sf), "MobileContactBar: p ist nicht normPath(Pfad aus useLocation())");
  assert.equal(m.init("bar")?.getText(m.sf).replace(/\s/g, ""), "mobileBarFor(p)", "MobileContactBar fragt nicht mobileBarFor");
  const firstReturn = m.st.find(s => { let hit = false; const go = x => { if (hit || ts.isFunctionLike(x)) return; if (ts.isReturnStatement(x)) { hit = true; return; } ts.forEachChild(x, go); }; go(s); return hit; });
  assert.equal(firstReturn?.getText(m.sf).replace(/[\s{};]/g, "").replace(/'/g, '"'), 'if(bar==="none")returnnull', "MobileContactBar: Das erste return ist nicht die Regel aus src/lib/path.ts");
  const l = component("src/components/Layout.tsx", "Layout");
  const lp = l.callOf("pathname", "normPath");
  assert.ok(lp && routerPathname(lp, l.st, l.sf), "Layout: pathname ist nicht normPath(Pfad aus useLocation())");
  assert.equal(l.init("hideChrome")?.getText(l.sf).replace(/\s/g, ""), "chromeHidden(pathname)", "Layout fragt nicht chromeHidden");
  /* Layout zeigt die MobileContactBar genau einmal und höchstens hinter !hideChrome. Jede weitere Regel gehört nach src/lib/path.ts, sonst
     wüssten Test und vorgerenderte Seiten nichts davon */
  const conds = [];
  let found = 0;
  const go = n => {
    if ((ts.isJsxSelfClosingElement(n) || ts.isJsxOpeningElement(n)) && n.tagName.getText(l.sf) === "MobileContactBar") {
      found++;
      for (let c = n, p = n.parent; p && p !== l.fn; c = p, p = p.parent) {
        if (ts.isBinaryExpression(p) && p.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken && c === p.right) conds.push(p.left.getText(l.sf));
        if (ts.isConditionalExpression(p) && c !== p.condition) conds.push(`${c === p.whenFalse ? "nicht " : ""}${p.condition.getText(l.sf)}`);
        if (ts.isIfStatement(p) && c !== p.expression) conds.push(`if ${p.expression.getText(l.sf)}`);
        if (ts.isBinaryExpression(p) && [ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(p.operatorToken.kind) && c === p.right) conds.push(`sonst ${p.left.getText(l.sf)}`);
      }
    }
    ts.forEachChild(n, go);
  };
  go(l.fn);
  assert.equal(found, 1, "Layout zeigt die MobileContactBar nicht genau einmal");
  assert.ok(conds.every(c => c.replace(/\s/g, "") === "!hideChrome"), `Layout zeigt die MobileContactBar nur unter weiteren Bedingungen (${conds.join(", ")}), Regeln gehören nach src/lib/path.ts`);
});

/* Regeln für Hooks wie in React (eslint-plugin-react-hooks, ohne das Paket): ein Hook (useX(…) oder React.useX(…)) steht in einer Komponente
   (Name mit Großbuchstaben, auch in memo und forwardRef, auch als export default ohne Namen) oder einem eigenen Hook (Name use…), dort oben,
   nicht nach einem return, nicht in einer Bedingung, Schleife, try, catch, finally oder einer Funktion darin. Ausdrücke, die eine Schleife
   nur einmal vor dem ersten Durchlauf auswertet (die Liste in for … of und for … in, der Start in for), zählen nicht als Schleife. Sonst zählt
   React die Hooks beim Seitenwechsel anders und bricht ab. */
const HOOK = /^use[A-Z0-9]/;
function hookOwner(fn) {
  if ((ts.isFunctionDeclaration(fn) || ts.isFunctionExpression(fn)) && fn.name) return fn.name.text;
  /* export default function () {…} und export default () => … ohne Namen: Komponente der Datei */
  if (ts.isFunctionDeclaration(fn) && fn.modifiers?.some(m => m.kind === ts.SyntaxKind.DefaultKeyword)) return "Komponente";
  /* Klammern, as, satisfies und ! um die Funktion, auch um memo(…) und forwardRef(…) */
  const up = n => { let p = n.parent; while (p && (ts.isParenthesizedExpression(p) || ts.isAsExpression(p) || ts.isNonNullExpression(p) || (ts.isSatisfiesExpression && ts.isSatisfiesExpression(p)))) p = p.parent; return p; };
  let p = up(fn);
  if (p && ts.isCallExpression(p) && /^(React\.)?(memo|forwardRef)$/.test(p.expression.getText())) {
    const q = up(p);
    return q && ts.isVariableDeclaration(q) && ts.isIdentifier(q.name) ? q.name.text : "Komponente";
  }
  if (p && ts.isExportAssignment(p)) return "Komponente";
  if (p && ts.isVariableDeclaration(p) && ts.isIdentifier(p.name)) return p.name.text;
  if (p && ts.isPropertyAssignment(p) && ts.isIdentifier(p.name)) return p.name.text;
  return "";
}
function hookProblem(call) {
  let fn = null;
  for (let c = call, p = call.parent; p; c = p, p = p.parent) {
    if (ts.isFunctionLike(p) && p.body) { fn = p; break; }
    if (ts.isIfStatement(p) && c !== p.expression) return "in einer Bedingung (if)";
    if (ts.isConditionalExpression(p) && c !== p.condition) return "in einer Bedingung (? :)";
    if (ts.isBinaryExpression(p) && c === p.right && [ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken,
      ts.SyntaxKind.AmpersandAmpersandEqualsToken, ts.SyntaxKind.BarBarEqualsToken, ts.SyntaxKind.QuestionQuestionEqualsToken].includes(p.operatorToken.kind)) return "in einer Bedingung (&&, ||, ??)";
    if (ts.isCaseClause(p) || ts.isDefaultClause(p)) return "in einer Bedingung (switch)";
    if (ts.isIterationStatement(p, false) && !((ts.isForOfStatement(p) || ts.isForInStatement(p)) && c === p.expression) && !(ts.isForStatement(p) && c === p.initializer)) return "in einer Schleife";
    if (ts.isCatchClause(p)) return "in catch";
    if (ts.isTryStatement(p)) return c === p.finallyBlock ? "in finally" : "in try";
  }
  if (!fn) return "außerhalb einer Funktion";
  const owner = hookOwner(fn);
  if (!/^[A-Z]/.test(owner) && !HOOK.test(owner)) return `in ${owner || "einer Funktion ohne Namen"}, weder Komponente noch Hook`;
  const start = call.getStart();
  let early = false;
  const scan = n => { if (early || ts.isFunctionLike(n)) return; if (ts.isReturnStatement(n) && n.getEnd() <= start) { early = true; return; } ts.forEachChild(n, scan); };
  ts.forEachChild(fn.body, scan);
  return early ? "nach einem return" : null;
}

test("Hooks: nur oben in Komponenten und eigenen Hooks, nie nach einem return, in Bedingungen, Schleifen oder Rückruffunktionen (alle Dateien in src)", async () => {
  const bad = [];
  let count = 0;
  for (const [file, { sf }] of await srcFiles()) {
    const visit = n => {
      if (ts.isCallExpression(n)) {
        const name = ts.isIdentifier(n.expression) ? n.expression.text : ts.isPropertyAccessExpression(n.expression) ? n.expression.name.text : "";
        if (HOOK.test(name)) { count++; const why = hookProblem(n); if (why) bad.push(`${rel(file)}:${lineOf(sf, n)} ${name} ${why}`); }
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  assert.ok(count > 100, `nur ${count} Hooks gefunden`);
  assert.deepEqual(bad, [], "Hook nicht oben in einer Komponente oder einem eigenen Hook. React zählte die Hooks dann je nach Seite anders und bräche beim Seitenwechsel ab (Fehler 300 und 310)");
  /* die Regel selbst, an kleinen Beispielen */
  const probe = code => {
    const sf = ts.createSourceFile("probe.tsx", code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX), out = [];
    const go = n => { if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && HOOK.test(n.expression.text)) out.push(hookProblem(n)); ts.forEachChild(n, go); };
    go(sf);
    return out;
  };
  for (const ok of ["export default function () { useState(); }", "export default () => { useState(); };", "const A = (() => { useState(); }) as FC;",
    "const A = memo((() => { useState(); }) as FC);", "function A() { for (const x of useItems()) f(x); }", "function A() { for (const k in useMap()) f(k); }",
    "function A() { for (let i = useStart(); i < 3; i++) f(i); }", "function useX() { const a = useState(); return a; }"])
    assert.deepEqual(probe(ok), [null], `Hook-Regel meldet fälschlich: ${ok}`);
  for (const [bad1, why] of [["function A() { try { useState(); } catch {} }", "in try"], ["function A() { try {} finally { useState(); } }", "in finally"],
    ["function A() { try {} catch { useState(); } }", "in catch"], ["function A() { for (let i = 0; i < useN(); i++) f(); }", "in einer Schleife"],
    ["function A() { for (const x of l) useX(x); }", "in einer Schleife"], ["function A() { if (a) return null; useState(); }", "nach einem return"],
    ["const f = () => { useState(); };", "in f, weder Komponente noch Hook"]])
    assert.deepEqual(probe(bad1), [why], `Hook-Regel übersieht: ${bad1}`);
});

test("Leisten unten: vorgerenderte Seiten in dist zeigen die MobileContactBar nach den Pfadregeln", async t => {
  const dist = path.join(root, "dist");
  if (!existsSync(path.join(dist, "index.html"))) return t.skip("kein Build in dist, erst npm run build");
  /* frisch heißt: jünger als jede Datei in src und alles, was den Build sonst bestimmt */
  const built = (await stat(path.join(dist, "index.html"))).mtimeMs;
  const inputs = [...(await walk(path.join(root, "src"))), ...["index.html", "vite.config.ts", "tailwind.config.js", "postcss.config.js", "package.json", "scripts/prerender.mjs"].map(f => path.join(root, f)).filter(f => existsSync(f))];
  const newer = [];
  for (const f of inputs) if ((await stat(f)).mtimeMs > built) newer.push(rel(f));
  if (newer.length) return t.skip(`Build in dist älter als ${newer.slice(0, 3).join(", ")}${newer.length > 3 ? ` und ${newer.length - 3} weitere` : ""}, erst npm run build`);
  const { normPath, chromeHidden, mobileBarFor } = await import(pathToFileURL(path.join(root, "src/lib/path.ts")).href);
  const wrong = [], both = [];
  let checked = 0, hidden = 0;
  for (const f of (await walk(dist)).filter(p => p.endsWith(".html"))) {
    const r = path.relative(dist, f).split(path.sep).join("/");
    if (/^google\w*\.html$/.test(r) || r.startsWith("__manus__/")) continue;
    const p = normPath("/" + r.replace(/\.html$/, "").replace(/(^|\/)index$/, ""));
    const html = await readFile(f, "utf8");
    /* nur vorgerenderte Seiten der App (im root zuerst die Marken der Suspense-Grenzen, dann HTML), keine statischen Dateien */
    if (!/<div id="root">(<!--[^>]*-->)*<[a-z]/.test(html)) continue;
    checked++;
    if (chromeHidden(p)) hidden++;
    /* die MobileContactBar trägt data-mobile-bar="kontakt", die eigenen Leisten auf /gym29, /scan und den Kampagnenseiten data-mobile-bar
       ohne Wert (im HTML data-mobile-bar="true") */
    const want = mobileBarFor(p) !== "none", got = html.includes('data-mobile-bar="kontakt"');
    if (want !== got) wrong.push(`${p}: ${want ? "Leiste fehlt" : "Leiste da"}`);
    if (got && (html.includes("data-buy-bar") || /data-mobile-bar(?!="kontakt")/.test(html) || html.split('data-mobile-bar="kontakt"').length > 2)) both.push(p);
  }
  assert.ok(checked >= 30 && hidden >= 5, `nur ${checked} vorgerenderte Seiten gefunden, davon ${hidden} ohne Navbar`);
  assert.deepEqual(wrong, [], "MobileContactBar im vorgerenderten HTML anders als mobileBarFor");
  assert.deepEqual(both, [], "MobileContactBar und eigene Leiste oder Kaufknopf unten auf derselben Seite, oder data-mobile-bar=\"kontakt\" zweimal, die Leisten lägen am Handy übereinander");
  const shop = await readFile(path.join(dist, "shop.html"), "utf8");
  assert.ok(shop.includes("data-buy-bar") && !shop.includes("data-mobile-bar"), "/shop im vorgerenderten HTML ohne Kaufknopf unten oder mit Leiste");
});
