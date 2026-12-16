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
import { readFile, readdir } from "node:fs/promises";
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

test("Leisten unten: Höhe gemessen (useBottomBar, src/lib/bottomBar.ts), damit der Fokus nicht dahinter landet", async () => {
  /* Leiste unten: ein Element mit der Klasse fixed oder sticky und einer Klasse bottom-… (bottom-0, bottom-4, bottom-[…]), auch mit Präfix
     (md:fixed, max-lg:bottom-0), oder mit style={{ position: "fixed" oder "sticky", bottom: … }}. Die Klassen zählen überall im Ausdruck von
     className (Text, Vorlage, cn(…), Liste, Bedingung). Der ref ist ein Name, der in einer umgebenden Komponente direkt als
     const <Name> = useBottomBar() steht, importiert aus @/lib/bottomBar. Dazu data-mobile-bar, data-cookie-banner oder data-buy-bar für
     index.css. Über den Syntaxbaum, Kommentare zählen also nicht. */
  const BAR = s => /(^|\s)(\S+:)?(fixed|sticky)(?=\s|$)/.test(s) && /(^|\s)(\S+:)?bottom-\S/.test(s);
  const has = (s, cls) => s.split(/\s+/).includes(cls);
  /* alle Texte in einem Ausdruck, auch in cn(…), Listen, Bedingungen und Vorlagen */
  const texts = n => { const out = []; const go = x => { if (ts.isStringLiteral(x) || ts.isNoSubstitutionTemplateLiteral(x) || ts.isTemplateHead(x)
    || ts.isTemplateMiddle(x) || ts.isTemplateTail(x)) out.push(x); ts.forEachChild(x, go); }; if (n) go(n); return out; };
  const attrOf = (o, name) => o.attributes.properties.find(a => ts.isJsxAttribute(a) && a.name.getText() === name);
  const classText = o => texts(attrOf(o, "className")?.initializer).map(t => t.text).join(" ");
  const styleBar = o => {
    let e = attrOf(o, "style")?.initializer; if (e && ts.isJsxExpression(e)) e = e.expression;
    if (!e || !ts.isObjectLiteralExpression(e)) return false;
    const prop = name => e.properties.find(p => ts.isPropertyAssignment(p) && p.name.getText().replace(/["'`]/g, "") === name);
    const pos = prop("position")?.initializer;
    return !!pos && (ts.isStringLiteral(pos) || ts.isNoSubstitutionTemplateLiteral(pos)) && /^(fixed|sticky)$/.test(pos.text) && !!prop("bottom");
  };
  /* Bedienelemente in einer Leiste mit pointer-events-none brauchen pointer-events-auto (am Element oder an einer Hülle darunter), sonst
     gehen Tipps und Klicks durch den Knopf hindurch auf die Seite dahinter */
  const INTERACTIVE = /^(button|a|input|select|textarea|label|Link|NavLink)$/;
  const blockedIn = (open, where) => {
    const out = [], el = open.parent;
    if (!ts.isJsxElement(el)) return out;
    const go = (x, auto) => {
      if (ts.isJsxElement(x) || ts.isJsxSelfClosingElement(x)) {
        const o = ts.isJsxElement(x) ? x.openingElement : x, cls = classText(o);
        const ok = has(cls, "pointer-events-none") ? false : auto || has(cls, "pointer-events-auto");
        if (INTERACTIVE.test(o.tagName.getText()) && !ok) out.push(where(o));
        if (ts.isJsxElement(x)) x.children.forEach(c => go(c, ok));
        return;
      }
      ts.forEachChild(x, c => go(c, auto));
    };
    el.children.forEach(c => go(c, false));
    return out;
  };
  const bars = [], missing = [], loose = [], blocked = [];
  let shopBar = null;
  for (const file of (await walk(path.join(root, "src"))).filter(p => /\.tsx?$/.test(p))) {
    const text = await readFile(file, "utf8"), sf = parse(file, text);
    const where = n => `${rel(file)}:${lineOf(sf, n)}`;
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
    const used = new Set();
    const visit = n => {
      if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) {
        const parts = texts(attrOf(n, "className")?.initializer), cls = parts.map(p => p.text).join(" ");
        if (BAR(cls) || styleBar(n)) {
          parts.forEach(p => used.add(p));
          bars.push(where(n));
          const ref = attrOf(n, "ref")?.initializer, id = ref && ts.isJsxExpression(ref) ? ref.expression : null;
          const ok = id && ts.isIdentifier(id) && imported && hookIn(n, id.text) && (attrOf(n, "data-mobile-bar") || attrOf(n, "data-cookie-banner") || attrOf(n, "data-buy-bar"));
          if (!ok) missing.push(where(n));
          if (has(cls, "pointer-events-none") && ts.isJsxOpeningElement(n)) blocked.push(...blockedIn(n, where));
          if (rel(file) === "src/pages/Shop.tsx") shopBar = { cls, buy: !!attrOf(n, "data-buy-bar"), mobile: !!attrOf(n, "data-mobile-bar") };
        }
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
    /* fixed oder sticky und bottom-… in einem Text, der nicht an einem Element steht (Variable, Konstante, Hilfsfunktion) */
    const scan = n => {
      if ((ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n))
        && BAR(n.text) && !used.has(n)) loose.push(where(n));
      ts.forEachChild(n, scan);
    };
    scan(sf);
  }
  assert.ok(bars.length >= 7, `Leisten unten gefunden: ${bars.join(", ")}`);
  assert.deepEqual(loose, [], "Klassen fixed oder sticky und bottom-… nicht an einem Element, der Test kann den ref nicht prüfen");
  assert.deepEqual(missing, [], "Leiste unten ohne ref aus const … = useBottomBar() in derselben Komponente, oder ohne data-mobile-bar, data-cookie-banner oder data-buy-bar");
  assert.deepEqual(blocked, [], "Bedienelement in einer Leiste mit pointer-events-none ohne pointer-events-auto, Tipps gingen hindurch");
  /* Kaufknopf auf /shop: data-buy-bar (Ersatzwert in index.css auf jeder Breite, data-mobile-bar gilt nur bis 1023 px), der Abstand zur
     Home-Leiste als Innenabstand (so misst useBottomBar ihn mit) und als negativer Außenabstand (Abstand zum Text darunter bleibt) */
  assert.ok(shopBar, "Kaufknopf auf /shop nicht als Leiste unten erkannt");
  assert.ok(shopBar.buy && !shopBar.mobile, "Kaufknopf auf /shop ohne data-buy-bar");
  for (const c of ["pb-[env(safe-area-inset-bottom)]", "mb-[calc(env(safe-area-inset-bottom)*-1)]", "pointer-events-none"]) assert.ok(has(shopBar.cls, c), `Kaufknopf auf /shop ohne ${c}`);
  const bb = stripComments(await read("src/lib/bottomBar.ts"));
  /* Abstand zum unteren Rand zählt mit (Kaufknopf auf /shop mit bottom-4), sonst lägen 16 px des Fokus hinter dem Knopf */
  assert.match(bb, /const gap = \(b: HTMLElement\) => parseFloat\(getComputedStyle\(b\)\.bottom\) \|\| 0;/, "Abstand der Leiste zum unteren Rand wird nicht gemessen");
  assert.match(bb, /b\.offsetHeight && b\.offsetHeight \+ gap\(b\)/, "Abstand der Leiste zum unteren Rand zählt nicht mit");
  assert.match(bb, /new ResizeObserver\(update\)\)\.observe\(el, \{ box: "border-box" \}\)/, "Höhe nicht nachgemessen oder ohne Innenabstand, der Abstand zur Home-Leiste am iPhone fehlt dann");
  assert.match(bb, /bars\.add\(el\);[\s\S]*?\n {4}\}\n {4}update\(\);\n {2}\}, \[\]\);/, "useBottomBar rechnet nach dem Anmelden oder Abmelden einer Leiste nicht neu");
  /* Fokusrahmen auch ohne Leiste ganz im Bild: 14 px Ersatz in index.css, derselbe Platz in bottomBar.ts auch bei Höhe 0 */
  assert.match(bb, /const FOCUS_ROOM = 14;[\s\S]*`\$\{h \+ FOCUS_ROOM\}px`/, "bottomBar.ts setzt den Platz für den Rahmen nicht immer");
  /* Wächst eine Leiste (Kaufknopf auf /shop mit zweiter Zeile nach der Auswahl), rückt der Fokus per Tastatur wieder darüber */
  assert.match(bb, /const grew = h > last;\s*last = h;\s*if \(grew\) keepFocus\(\);/, "nach dem Wachsen einer Leiste bleibt der Fokus dahinter");
  assert.match(bb, /const keyboardFocus = \(el: Element\) => \{ try \{ return el\.matches\(":focus-visible"\); \} catch \{ return false; \} \};/, "keepFocus erkennt den Fokus per Tastatur nicht");
  assert.match(bb, /if \(!\(el instanceof HTMLElement\) \|\| !keyboardFocus\(el\) \|\| \[\.\.\.bars\]\.some\(b => b\.contains\(el\)\)\) return;/, "keepFocus scrollt auch nach Tippen oder Klicken oder bei Fokus in einer Leiste");
  assert.match(bb, /r\.top < innerHeight && r\.bottom > innerHeight - last - FOCUS_ROOM\) el\.scrollIntoView\(\{ block: "nearest", behavior: scrollMotion\(\) \}\)/, "keepFocus prüft den Platz der Leisten nicht oder scrollt ohne Rücksicht auf reduzierte Bewegung");
  const css = stripComments(await read("src/styles/index.css"));
  assert.match(css, /html\s*\{[^}]*scroll-padding-bottom:\s*var\(--bottom-bar,\s*14px\)/, "ohne Leiste fehlt der Platz für den Fokusrahmen");
  assert.match(css, /html:has\(\[data-buy-bar\]\)\s*\{\s*scroll-padding-bottom:\s*var\(--bottom-bar,\s*calc\(94px \+ env\(safe-area-inset-bottom\)\)\);\s*\}/, "Ersatzwert für den Kaufknopf auf /shop fehlt, bis das Skript läuft");
  /* Auf /shop keine MobileContactBar: Sie lag am Handy über dem gelben Kaufknopf. Pfad vereinheitlicht (/Shop, /shop/), und die Ausnahme
     steht vor jedem return mit Inhalt, sonst greift sie nie */
  const mcbText = await read("src/components/MobileContactBar.tsx");
  assert.match(stripComments(mcbText), /const p = useLocation\(\)\.pathname\.toLowerCase\(\)\.replace\(\/\\\/\+\$\/, ""\) \|\| "\/";/, "MobileContactBar vergleicht den Pfad ohne Vereinheitlichung");
  const mcb = parse("MobileContactBar.tsx", mcbText);
  const fn = mcb.statements.find(st => ts.isFunctionDeclaration(st) && st.name?.text === "MobileContactBar");
  assert.ok(fn?.body, "MobileContactBar nicht gefunden");
  const returnsNull = s => s && (ts.isReturnStatement(s) ? s.expression?.kind === ts.SyntaxKind.NullKeyword
    : ts.isBlock(s) && s.statements.length === 1 && returnsNull(s.statements[0]));
  let shopFirst = null;
  for (const st of fn.body.statements) {
    if (ts.isIfStatement(st) && st.expression.getText(mcb) === 'p === "/shop"' && returnsNull(st.thenStatement) && !st.elseStatement) { shopFirst ??= true; continue; }
    const returnsContent = ts.isReturnStatement(st) || (ts.isIfStatement(st) && !returnsNull(st.thenStatement) && /\breturn\b/.test(st.getText(mcb)));
    if (returnsContent) shopFirst ??= false;
  }
  assert.equal(shopFirst, true, "MobileContactBar auf /shop über dem Kaufknopf (Ausnahme fehlt oder steht nach einem return mit Inhalt)");
});
