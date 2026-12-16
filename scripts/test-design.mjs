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
import { existsSync } from "node:fs";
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

test("Keine Rundungen, keine Schatten, kein Glas-Effekt", async () => {
  const bad = [];
  for (const file of await sourceFiles()) {
    const name = rel(file);
    const raw = await readFile(file, "utf8");
    const s = stripComments(raw);
    for (const m of s.matchAll(/(?:^|[\s"'`:!{(,])((?:rounded|shadow|drop-shadow)(?:-[\w[\]#.,()/%-]*)?)(?=$|[\s"'`},)])/gm)) bad.push(`${name}: Klasse ${m[1]}`);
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
   Was diese Tests sehen: im Syntaxbaum jede Leiste unten (Klassen und style, auch über Konstanten derselben Datei, Schlüssel in cx({ … })
   und CSS-Klassen aus src mit fixed oder sticky und bottom), bottomBar.ts im Verhalten in einer nachgebauten Seite, die CSS-Regeln, die
   Pfadregeln aus src/lib/path.ts als Tabelle und, wenn gebaut, die vorgerenderten Seiten in dist. Was sie nicht sehen: Klassen aus anderen
   Dateien oder aus Funktionen, Leisten, die erst im Browser entstehen, und ob im Browser wirklich nichts verdeckt ist (nachgemessen mit
   Playwright in Chromium, nicht im Repo). */
const POS = /(^|\s)(\S+:)?(fixed|sticky|\[position:(fixed|sticky)\])(?=\s|$)/;
const EDGE = /(^|\s)(\S+:)?(-?bottom-\S|\[bottom:\S)/;
const OVERLAY = /(^|\s)(\S+:)?inset-(0|y-\S+)(?=\s|$)/;
const AT_END = /(^|\s)(\S+:)?(items-end|justify-end|content-end|place-content-end|place-items-end)(?=\s|$)/;
const NONE = /(^|\s)(\S+:)?pointer-events-none(?=\s|$)/;
const AUTO = /(^|\s)pointer-events-auto(?=\s|$)/;
/* Leiste unten: fixed oder sticky mit bottom-…. Eine Hülle über den ganzen Bildschirm (inset-0) mit pointer-events-none zählt mit, wenn
   sie ihren Inhalt nach unten schiebt (items-end, justify-end) und Bedienelemente trägt. */
const BAR = s => POS.test(s) && EDGE.test(s);
const has = (s, cls) => s.split(/\s+/).includes(cls);

/* CSS-Klassen aus src, die selbst eine Leiste unten machen: position fixed oder sticky mit bottom oder inset, oder @apply mit solchen Klassen */
async function cssBarClasses() {
  const out = new Map();
  for (const f of (await walk(path.join(root, "src"))).filter(p => p.endsWith(".css"))) {
    const css = stripComments(await readFile(f, "utf8"));
    for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const body = m[2], applied = [...body.matchAll(/@apply\s+([^;]+);?/g)].map(x => x[1]).join(" ");
      const decl = /(^|[\s;])position:\s*(fixed|sticky)/.test(body) && /(^|[\s;])(bottom|inset|inset-block|inset-block-end):/.test(body);
      if (decl || BAR(applied)) for (const c of m[1].matchAll(/\.([\w-]+)/g)) out.set(c[1], rel(f));
    }
  }
  return out;
}

test("Leisten unten: jede Leiste meldet ihre Höhe (useBottomBar), Bedienelemente darin lassen sich antippen", async () => {
  const CSS_BARS = await cssBarClasses();
  const bars = [], missing = [], loose = [], blocked = [], twice = [], shopBars = [];
  for (const file of (await walk(path.join(root, "src"))).filter(p => /\.tsx?$/.test(p))) {
    const text = await readFile(file, "utf8"), sf = parse(file, text);
    const where = n => `${rel(file)}:${lineOf(sf, n)}`;
    /* Konstanten der Datei (Name zu Startwert), für Klassen und style aus Konstanten */
    const consts = new Map();
    const collect = n => {
      if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer && ts.isVariableDeclarationList(n.parent) && (n.parent.flags & ts.NodeFlags.Const)) consts.set(n.name.text, n.initializer);
      ts.forEachChild(n, collect);
    };
    collect(sf);
    const strNode = x => ts.isStringLiteral(x) || ts.isNoSubstitutionTemplateLiteral(x) || ts.isTemplateHead(x) || ts.isTemplateMiddle(x) || ts.isTemplateTail(x);
    /* alle Texte eines Ausdrucks: Zeichenketten und Vorlagen (auch in cn(…), Listen, Bedingungen), Schlüssel in Objekten (cx({ fixed: true })),
       Konstanten der Datei über ihren Namen */
    const texts = (n, seen = new Set()) => {
      const out = [];
      const go = x => {
        if (strNode(x)) out.push(x);
        if (ts.isPropertyAssignment(x) && ts.isIdentifier(x.name)) out.push({ text: x.name.text });
        if (ts.isIdentifier(x) && consts.has(x.text) && !seen.has(x.text) && !(ts.isPropertyAccessExpression(x.parent) && x.parent.name === x)
          && !((ts.isPropertyAssignment(x.parent) || ts.isVariableDeclaration(x.parent)) && x.parent.name === x)) {
          seen.add(x.text);
          const init = consts.get(x.text);
          if (!ts.isArrowFunction(init) && !ts.isFunctionExpression(init)) out.push(...texts(init, seen));
        }
        ts.forEachChild(x, go);
      };
      if (n) go(n);
      return out;
    };
    const attrOf = (o, name) => o.attributes.properties.find(a => ts.isJsxAttribute(a) && a.name.getText(sf) === name);
    const classText = o => texts(attrOf(o, "className")?.initializer).map(t => t.text).join(" ");
    /* style als Objekt, direkt oder über eine Konstante der Datei */
    const styleObj = o => {
      let e = attrOf(o, "style")?.initializer;
      if (e && ts.isJsxExpression(e)) e = e.expression;
      if (e && ts.isIdentifier(e) && consts.has(e.text)) e = consts.get(e.text);
      while (e && (ts.isAsExpression(e) || ts.isParenthesizedExpression(e) || (ts.isSatisfiesExpression && ts.isSatisfiesExpression(e)))) e = e.expression;
      return e && ts.isObjectLiteralExpression(e) ? e : null;
    };
    const styleProp = (obj, name) => obj?.properties.find(p => ts.isPropertyAssignment(p) && p.name.getText(sf).replace(/["'`]/g, "") === name)?.initializer;
    const styleText = (obj, name) => { const v = styleProp(obj, name); return !v ? "" : ts.isStringLiteral(v) || ts.isNoSubstitutionTemplateLiteral(v) ? v.text : v.getText(sf); };
    const styleBar = o => { const s = styleObj(o); return !!s && /^(fixed|sticky)$/.test(styleText(s, "position")) && ["bottom", "inset", "insetBlock", "insetBlockEnd"].some(k => styleProp(s, k)); };
    const noPointer = o => NONE.test(classText(o)) || styleText(styleObj(o), "pointerEvents") === "none";
    const autoPointer = o => AUTO.test(classText(o)) || styleText(styleObj(o), "pointerEvents") === "auto";
    const ROLES = /^(button|link|radio|checkbox|switch|tab|menuitem|option|slider|spinbutton|textbox|combobox)$/;
    const interactive = o => /^(button|a|input|select|textarea|label|summary|Link|NavLink)$/.test(o.tagName.getText(sf))
      || ["onClick", "tabIndex", "href"].some(a => attrOf(o, a))
      || (r => !!r && ts.isStringLiteral(r) && ROLES.test(r.text))(attrOf(o, "role")?.initializer);
    /* Bedienelemente unter einer Hülle mit pointer-events-none brauchen pointer-events-auto (am Element oder an einer Hülle darunter, ohne
       Präfix), und keine Stufe darf pointer-events-none tragen, auch nicht mit Präfix wie max-md: oder per style */
    const blockedIn = open => {
      const out = [], inner = [], el = open.parent;
      if (!ts.isJsxElement(el)) return { out, inner };
      const go = (x, auto) => {
        if (ts.isJsxElement(x) || ts.isJsxSelfClosingElement(x)) {
          const o = ts.isJsxElement(x) ? x.openingElement : x;
          const ok = noPointer(o) ? false : auto || autoPointer(o);
          if (interactive(o)) { inner.push(o); if (!ok) out.push(where(o)); }
          if (ts.isJsxElement(x)) x.children.forEach(c => go(c, ok));
          return;
        }
        ts.forEachChild(x, c => go(c, auto));
      };
      el.children.forEach(c => go(c, false));
      return { out, inner };
    };
    const imported = sf.statements.some(st => ts.isImportDeclaration(st) && st.moduleSpecifier.text === "@/lib/bottomBar"
      && st.importClause?.namedBindings && ts.isNamedImports(st.importClause.namedBindings)
      && st.importClause.namedBindings.elements.some(e => e.name.text === "useBottomBar" && !e.propertyName));
    const hookIn = (n, name) => {
      for (let p = n.parent; p; p = p.parent) {
        if (!(ts.isFunctionDeclaration(p) || ts.isFunctionExpression(p) || ts.isArrowFunction(p)) || !p.body || !ts.isBlock(p.body)) continue;
        for (const st of p.body.statements) {
          if (!ts.isVariableStatement(st) || !(st.declarationList.flags & ts.NodeFlags.Const)) continue;
          for (const d of st.declarationList.declarations) {
            const init = d.initializer;
            if (ts.isIdentifier(d.name) && d.name.text === name && init && ts.isCallExpression(init) && ts.isIdentifier(init.expression)
              && init.expression.text === "useBottomBar" && init.arguments.length === 0) return true;
          }
        }
      }
      return false;
    };
    const refName = o => { const r = attrOf(o, "ref")?.initializer, id = r && ts.isJsxExpression(r) ? r.expression : null; return id && ts.isIdentifier(id) ? id.text : null; };
    const used = new Set();
    const visit = n => {
      if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) {
        const parts = texts(attrOf(n, "className")?.initializer), cls = parts.map(p => p.text).join(" ");
        const name = refName(n);
        /* derselbe ref an einem Element in der Leiste: Die Leiste zählte dann ohne ihren Innenabstand */
        if (name && imported && hookIn(n, name))
          for (let p = ts.isJsxOpeningElement(n) ? n.parent.parent : n.parent; p; p = p.parent)
            if (ts.isJsxElement(p) && refName(p.openingElement) === name) { twice.push(where(n)); break; }
        const cssBar = cls.split(/\s+/).some(c => CSS_BARS.has(c));
        const overlay = POS.test(cls) && OVERLAY.test(cls) && AT_END.test(cls) && noPointer(n) && ts.isJsxOpeningElement(n) && blockedIn(n).inner.length > 0;
        if (BAR(cls) || cssBar || overlay || styleBar(n)) {
          parts.forEach(p => { if (p.kind !== undefined) used.add(p); });
          bars.push(where(n));
          const ok = name && imported && hookIn(n, name) && (attrOf(n, "data-mobile-bar") || attrOf(n, "data-cookie-banner") || attrOf(n, "data-buy-bar"));
          if (!ok) missing.push(where(n));
          if (noPointer(n) && ts.isJsxOpeningElement(n)) blocked.push(...blockedIn(n).out);
          if (rel(file) === "src/pages/Shop.tsx") shopBars.push({ cls, buy: !!attrOf(n, "data-buy-bar"), mobile: !!attrOf(n, "data-mobile-bar") });
        }
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
    /* fixed oder sticky und bottom-… in einem Text, der an keinem Element ankommt (Hilfsfunktion, anderer Name): der ref ist dann nicht prüfbar */
    const scan = n => { if (strNode(n) && BAR(n.text) && !used.has(n)) loose.push(where(n)); ts.forEachChild(n, scan); };
    scan(sf);
  }
  assert.ok(bars.length >= 7, `Leisten unten gefunden: ${bars.join(", ")}`);
  assert.deepEqual(loose, [], "Klassen fixed oder sticky und bottom-… nicht an einem Element, der Test kann den ref nicht prüfen");
  assert.deepEqual(missing, [], "Leiste unten ohne ref aus const … = useBottomBar() in derselben Komponente, oder ohne data-mobile-bar, data-cookie-banner oder data-buy-bar");
  assert.deepEqual(twice, [], "ref aus useBottomBar an einem Element in der Leiste selbst, die Leiste zählte dann ohne ihren Innenabstand");
  assert.deepEqual(blocked, [], "Bedienelement in einer Leiste mit pointer-events-none ohne pointer-events-auto, Tipps gingen hindurch");
  /* Kaufknopf auf /shop: klebt auf jeder Breite (sticky ohne Präfix, 16 px über dem Rand), data-buy-bar (Ersatzwert in index.css auf jeder
     Breite, data-mobile-bar gilt nur bis 1023 px), der Abstand zur Home-Leiste als Innenabstand (so misst useBottomBar ihn mit) und als
     negativer Außenabstand (der Abstand zum Text darunter bleibt), nie ausgeblendet */
  assert.equal(shopBars.length, 1, `genau ein Kaufknopf unten auf /shop erwartet: ${JSON.stringify(shopBars)}`);
  const shop = shopBars[0];
  assert.ok(shop.buy && !shop.mobile, "Kaufknopf auf /shop ohne data-buy-bar oder mit data-mobile-bar");
  for (const c of ["sticky", "bottom-4", "pb-[env(safe-area-inset-bottom)]", "mb-[calc(env(safe-area-inset-bottom)*-1)]", "pointer-events-none"]) assert.ok(has(shop.cls, c), `Kaufknopf auf /shop ohne ${c}`);
  assert.ok(!/(^|\s)(\S+:)?(hidden|invisible|collapse)(?=\s|$)/.test(shop.cls), "Kaufknopf auf /shop ausgeblendet");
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
  const keys = ["HTMLElement", "document", "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame", "ResizeObserver", "innerHeight"];
  const saved = keys.map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  const def = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  def("HTMLElement", El);
  def("document", { documentElement: { style: { setProperty: (k, v) => env.props.set(k, v), removeProperty: k => env.props.delete(k) } }, get activeElement() { return env.active; } });
  def("getComputedStyle", el => ({ bottom: el.bottom }));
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
    const css = stripComments(await read("src/styles/index.css"));
    assert.equal(css.match(/html\s*\{[^}]*scroll-padding-bottom:\s*var\(--bottom-bar,\s*(\d+)px\)/)?.[1], "14", "Ersatzwert in index.css nicht gleich dem Platz für den Rahmen in bottomBar.ts");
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

test("Leisten unten: CSS (Platz aus --bottom-bar, Ersatzwerte, Platz unter dem Cookie-Banner, Fokusrahmen passt hinein)", async () => {
  const css = stripComments(await read("src/styles/index.css"));
  const pads = [...css.matchAll(/scroll-padding-bottom:\s*([^;}]+)/g)].map(m => m[1].trim());
  assert.ok(pads.length >= 3, "scroll-padding-bottom fehlt");
  for (const v of pads) assert.match(v, /^var\(--bottom-bar,/, `scroll-padding-bottom ohne --bottom-bar überschreibt den Platz der Leisten: ${v}`);
  const other = [];
  for (const f of (await walk(path.join(root, "src"))).filter(p => /\.(tsx?|css)$/.test(p) && !p.endsWith("index.css"))) {
    const t = stripComments(await readFile(f, "utf8"));
    if (/(?<![\w-])scroll-pb-|scrollPaddingBottom|scroll-padding-bottom|scroll-padding:/.test(t)) other.push(rel(f));
  }
  assert.deepEqual(other, [], "Platz unten außerhalb von index.css gesetzt, das überschreibt --bottom-bar");
  assert.match(css, /html\s*\{[^}]*scroll-padding-bottom:\s*var\(--bottom-bar,\s*14px\)/, "ohne Leiste fehlt der Platz für den Fokusrahmen");
  assert.match(css, /@media \(max-width: 1023px\) \{ html:has\(\[data-mobile-bar\]\) \{ scroll-padding-bottom: var\(--bottom-bar, calc\(90px \+ env\(safe-area-inset-bottom\)\)\); \} \}/, "Ersatzwert für Seiten mit Leiste am Handy fehlt, bis das Skript misst");
  assert.match(css, /html:has\(\[data-buy-bar\]\)\s*\{\s*scroll-padding-bottom:\s*var\(--bottom-bar,\s*calc\(94px \+ env\(safe-area-inset-bottom\)\)\);\s*\}/, "Ersatzwert für den Kaufknopf auf /shop fehlt, bis das Skript misst");
  assert.match(css, /body:has\(\[data-cookie-banner\]\)\s*\{\s*padding-bottom:\s*var\(--bottom-bar,\s*0px\);\s*\}/, "unter dem offenen Cookie-Banner fehlt der Platz, der Footer bliebe dahinter");
  /* jeder Fokusrahmen samt Abstand und 8 px Luft passt in die 14 px */
  const rings = [...css.matchAll(/:focus-visible[^{]*\{[^}]*?outline:\s*(\d+)px[^;]*;\s*outline-offset:\s*(-?\d+)px/g)];
  assert.ok(rings.length >= 3, "Fokusrahmen nicht gefunden");
  for (const m of rings) assert.ok(+m[1] + Math.max(0, +m[2]) + 8 <= 14, `Fokusrahmen größer als der Platz von 14 px: ${m[0].replace(/\s+/g, " ").slice(0, 80)}`);
  /* Footer am Handy: Platz für die Leiste am Seitenende */
  assert.match(stripComments(await read("src/components/Footer.tsx")), /pb-\[calc\(3\.5rem\+env\(safe-area-inset-bottom\)\)\] lg:pb-0/, "Footer am Handy ohne Platz für die Leiste");
});

test("Leisten unten: Pfadregeln (src/lib/path.ts) als Tabelle, jede Schreibweise des Pfads", async () => {
  const { normPath, chromeHidden, mobileBarFor } = await import(pathToFileURL(path.join(root, "src/lib/path.ts")).href);
  for (const [raw, want] of [["/", "/"], ["", "/"], ["//", "/"], ["/Shop", "/shop"], ["/SHOP/", "/shop"], ["/shop//", "/shop"], ["/Mitgliedschaft/", "/mitgliedschaft"], ["/GYM29", "/gym29"], ["/s/ABC", "/s/abc"]])
    assert.equal(normPath(raw), want, `normPath(${raw})`);
  const bar = raw => mobileBarFor(normPath(raw));
  for (const [raw, want] of [
    ["/", "promo"], ["/mitgliedschaft", "promo"], ["/mitgliedschaft/", "promo"], ["/Mitgliedschaft", "promo"], ["/weihnachten", "promo"], ["/classes", "promo"], ["/hyrox", "promo"], ["/kursplan", "promo"],
    ["/shop", "none"], ["/Shop", "none"], ["/shop/", "none"], ["/SHOP//", "none"],
    ["/mitgliedschaft/gym", "none"], ["/mitgliedschaft/skill/", "none"], ["/mitgliedschaft/danke", "none"], ["/Mitgliedschaft/GYM", "none"],
    ["/checkout", "none"], ["/Checkout", "none"], ["/danke", "none"], ["/probetraining", "none"], ["/Probetraining/", "none"],
    ["/personal-training-buchen", "none"], ["/Personal-Training-Buchen/", "none"], ["/startmonat", "none"], ["/Startmonat/", "none"], ["/s/abc", "none"],
    ["/personal-training", "pt"], ["/Personal-Training", "pt"], ["/personal-training/", "pt"],
  ]) assert.equal(bar(raw), want, `Leiste auf ${raw}`);
  for (const [raw, want] of [["/gym29", true], ["/GYM29", true], ["/gym29/danke/", true], ["/vor-ort", true], ["/Vor-Ort/", true], ["/scan", true], ["/SCAN", true], ["/start39", true],
    ["/shop", false], ["/", false], ["/mitgliedschaft", false], ["/gym29x", false]]) assert.equal(chromeHidden(normPath(raw)), want, `ohne Navbar ${raw}`);
});

test("Leisten unten: MobileContactBar und Layout fragen die Pfadregeln, die Leiste fehlt erst nach allen Hooks", async () => {
  const inner = (n, hit) => { let found = false; const go = x => { if (found || (x !== n && ts.isFunctionLike(x))) return; if (hit(x)) { found = true; return; } ts.forEachChild(x, go); }; go(n); return found; };
  const isHook = x => ts.isCallExpression(x) && ts.isIdentifier(x.expression) && /^use[A-Z]/.test(x.expression.text);
  const component = async (file, name) => {
    const sf = parse(file, await read(file));
    const fn = sf.statements.find(st => ts.isFunctionDeclaration(st) && st.name?.text === name);
    assert.ok(fn?.body, `${name} nicht gefunden`);
    const st = [...fn.body.statements];
    const init = v => st.flatMap(s => ts.isVariableStatement(s) ? [...s.declarationList.declarations] : []).find(d => ts.isIdentifier(d.name) && d.name.text === v)?.initializer?.getText(sf);
    return { sf, st, init };
  };
  const m = await component("src/components/MobileContactBar.tsx", "MobileContactBar");
  assert.equal(m.init("p"), "normPath(useLocation().pathname)", "MobileContactBar vereinheitlicht den Pfad nicht mit normPath");
  assert.equal(m.init("bar"), "mobileBarFor(p)", "MobileContactBar fragt nicht mobileBarFor");
  const lastHook = m.st.findLastIndex(s => inner(s, isHook)), firstReturn = m.st.findIndex(s => inner(s, ts.isReturnStatement));
  assert.ok(lastHook >= 0 && firstReturn > lastHook, "MobileContactBar: return vor einem Hook, die Zahl der Hooks wechselte mit der Seite");
  assert.equal(m.st[firstReturn].getText(m.sf), 'if (bar === "none") return null;', "MobileContactBar: Das erste return ist nicht die Regel aus src/lib/path.ts");
  const l = await component("src/components/Layout.tsx", "Layout");
  assert.equal(l.init("pathname"), "normPath(useLocation().pathname)", "Layout vereinheitlicht den Pfad nicht mit normPath");
  assert.equal(l.init("hideChrome"), "chromeHidden(pathname)", "Layout fragt nicht chromeHidden");
});

test("Leisten unten: vorgerenderte Seiten in dist zeigen die feste Leiste nach den Pfadregeln", async t => {
  const dist = path.join(root, "dist");
  if (!existsSync(path.join(dist, "index.html"))) return t.skip("kein Build in dist, erst npm run build");
  const built = (await stat(path.join(dist, "index.html"))).mtimeMs;
  const newer = [];
  for (const f of ["src/lib/path.ts", "src/components/MobileContactBar.tsx", "src/components/Layout.tsx", "src/pages/Shop.tsx"]) if ((await stat(path.join(root, f))).mtimeMs > built) newer.push(f);
  if (newer.length) return t.skip(`Build in dist älter als ${newer.join(", ")}, erst npm run build`);
  const { normPath, chromeHidden, mobileBarFor } = await import(pathToFileURL(path.join(root, "src/lib/path.ts")).href);
  const wrong = [];
  let checked = 0;
  for (const f of (await walk(dist)).filter(p => p.endsWith(".html"))) {
    const r = path.relative(dist, f).split(path.sep).join("/");
    if (/^(404|google\w*)\.html$/.test(r) || r.startsWith("__manus__/")) continue;
    const p = normPath("/" + r.replace(/\.html$/, "").replace(/(^|\/)index$/, ""));
    const html = await readFile(f, "utf8");
    /* nur vorgerenderte Seiten der App (im root zuerst die Marken der Suspense-Grenzen, dann HTML), keine statischen Dateien */
    if (chromeHidden(p) || !/<div id="root">(<!--[^>]*-->)*<[a-z]/.test(html)) continue;
    checked++;
    const want = mobileBarFor(p) !== "none", got = html.includes("data-mobile-bar");
    if (want !== got) wrong.push(`${p}: ${want ? "Leiste fehlt" : "Leiste da"}`);
  }
  assert.ok(checked >= 20, `nur ${checked} vorgerenderte Seiten gefunden`);
  assert.deepEqual(wrong, [], "Leiste unten im vorgerenderten HTML anders als mobileBarFor");
  const shop = await readFile(path.join(dist, "shop.html"), "utf8");
  assert.ok(shop.includes("data-buy-bar") && !shop.includes("data-mobile-bar"), "/shop im vorgerenderten HTML ohne Kaufknopf unten oder mit Leiste");
});
