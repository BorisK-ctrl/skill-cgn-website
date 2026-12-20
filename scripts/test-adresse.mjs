/* Test Seitenadresse ohne Schlüssel und Codes: src/lib/cleanAddress.ts (erster Import in src/main.tsx) nimmt sie beim Laden aus der Adresse
   (src/lib/urlSecrets.ts), die Seiten lesen sie mit linkValue, Werbe-Pixel bekommen nur pseudonyme Kennungen (src/lib/trackerId.ts, auf dem
   Server eventIdFor in netlify/functions/lib/meta-capi.ts). Dazu die Einordnung: Jeder Parameter, den die App aus einer Seitenadresse liest,
   steht in src/lib/urlSecrets.ts als geheim oder harmlos, jeder, den eine Function annimmt, in API_PARAMS. Sonst schlägt der Test fehl.
   In Node, ohne Browser und ohne Netz, mit erfundenen Werten. Aufruf: npm run test:adresse */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { createHash, randomBytes } from "node:crypto";

const ROOT = new URL("../", import.meta.url);
const read = (f) => readFile(new URL(f, ROOT), "utf8");
const CODE = "QX7KM2PA";              // erfundener Gutscheincode
const TOK = "a1b2c3d4e5f6a7b8c9d0";   // erfundener Schlüssel
const SESSION = "cs_test_a1Zz9Q";      // erfundene Stripe-Sitzung

let n = 0;
const realEntries = performance.getEntriesByType.bind(performance);
/* Browser-Ersatz für eine Seite: Adresse, Verlauf, sessionStorage, Art des Ladens (Navigation Timing), Titel und Meta-Tags.
   store: derselbe Speicher übersteht ein Neuladen im selben Tab. */
function page(href, { store = new Map(), blocked = false, noReplace = false, nav = "navigate", title = "Seite", metas = [] } = {}) {
  const loc = { href };
  const calls = [];
  globalThis.window = {
    get location() { const u = new URL(loc.href); return { href: u.href, pathname: u.pathname, search: u.search, hash: u.hash }; },
    history: { state: { idx: 2, key: "k1" }, replaceState(state, _t, url) { calls.push({ state, url }); if (noReplace) throw new Error("SecurityError"); loc.href = new URL(url, loc.href).href; } },
  };
  const no = () => { throw new Error("SecurityError"); };
  globalThis.sessionStorage = blocked ? { getItem: no, setItem: no, removeItem: no }
    : { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => void store.set(k, String(v)), removeItem: k => void store.delete(k) };
  performance.getEntriesByType = (t) => (t === "navigation" ? (nav ? [{ type: nav }] : []) : realEntries(t));
  const head = metas.map(sel => ({ sel, removed: false }));
  globalThis.document = { title, head: { querySelector: (sel) => { const m = head.find(x => x.sel === sel && !x.removed); return m ? { remove() { m.removed = true; } } : null; } } };
  return { loc, store, calls, head };
}
/* Jede Seite lädt das Modul neu, wie ein Neuladen im Browser (Arbeitsspeicher leer) */
const fresh = () => import(`../src/lib/urlSecrets.ts?seite=${++n}`);

test("nimmt geheime Parameter aus der Adresse, harmlose bleiben, der Zustand des Verlaufs auch", async () => {
  const p = page(`https://skill-studios.com/einloesen?utm_source=mail&code=${CODE}#start`);
  const m = await fresh();
  m.takeSecretsFromUrl();
  assert.equal(p.loc.href, "https://skill-studios.com/einloesen?utm_source=mail#start");
  assert.equal(p.calls.length, 1, "ein replaceState");
  assert.deepEqual(p.calls[0].state, { idx: 2, key: "k1" }, "Zustand von React Router bleibt");
  assert.equal(m.linkValue("code"), CODE);
  assert.equal(m.linkValue("code", "/einloesen/"), CODE, "Schrägstrich am Ende egal");
  assert.equal(m.linkValue("code", "/probetraining"), "", "andere Seite: nichts");
  assert.equal(m.linkValue("t"), "");
  assert.equal(m.addressClean(), true);
  assert.equal(m.stillInAddress("code"), "");
});

test("jeder geheime Parameter, auch mehrere zugleich (Rückleitung von Stripe nach 3-D Secure)", async () => {
  const p = page(`https://skill-studios.com/danke?express=${TOK}&payment_intent=pi_3Test&payment_intent_client_secret=pi_3Test_secret_x&redirect_status=succeeded`);
  const m = await fresh();
  m.takeSecretsFromUrl();
  assert.equal(p.loc.href, "https://skill-studios.com/danke?redirect_status=succeeded");
  assert.equal(m.linkValue("express"), TOK);
  assert.equal(m.linkValue("payment_intent_client_secret"), "pi_3Test_secret_x");
  for (const name of Object.keys(m.SECRET_PARAMS)) {
    if (name === "resume") continue;
    const q = page(`https://skill-studios.com/seite?offer=SKILL&${name}=wert-${name}&laufzeit=12`);
    const k = await fresh();
    k.takeSecretsFromUrl();
    assert.equal(q.loc.href, "https://skill-studios.com/seite?offer=SKILL&laufzeit=12", name);
    assert.equal(k.linkValue(name), `wert-${name}`, name);
    assert.equal(k.addressClean(), true, name);
  }
});

test("?resume= räumt src/lib/resumeKey.ts, nicht dieses Modul", async () => {
  const p = page(`https://skill-studios.com/mitgliedschaft/skill?resume=${TOK}`);
  const m = await fresh();
  m.takeSecretsFromUrl();
  assert.equal(p.calls.length, 0);
  assert.equal(m.addressClean(), false, "solange er drinsteht, gilt die Adresse als nicht geräumt");
  assert.equal(m.stillInAddress("resume"), TOK);
});

test("cleanAddress beim Import: ?resume=, Vertragsnummer und Code zugleich, Harmloses bleibt", async () => {
  const p = page(`https://skill-studios.com/mitgliedschaft/danke?resume=${TOK}&offer=SKILL&vertrag=1234567&laufzeit=12`);
  await import("../src/lib/cleanAddress.ts?adresse=1");
  assert.equal(p.loc.href, "https://skill-studios.com/mitgliedschaft/danke?offer=SKILL&laufzeit=12");
  const m = await import("../src/lib/urlSecrets.ts");
  assert.equal(m.linkValue("vertrag"), "1234567");
  assert.equal(m.addressClean(), true);
  assert.deepEqual(JSON.parse(p.store.get("skill-resume")), { t: TOK, p: "/mitgliedschaft/danke" });
});

test("Codes im Pfad: /gutschein/<code> wird /gutschein, /s/<code> wird /startmonat mit neutralem Titel und ohne Namen in den Meta-Tags", async () => {
  const g = page(`https://skill-studios.com/gutschein/${CODE}?utm_source=mail`);
  const m = await fresh();
  m.takeSecretsFromUrl();
  assert.equal(g.loc.href, "https://skill-studios.com/gutschein?utm_source=mail");
  assert.equal(m.linkValue("code"), CODE);
  assert.equal(m.addressClean(), true);

  const NAMED = ['meta[name="description"]', 'meta[property="og:title"]', 'meta[property="og:description"]', 'meta[property="og:url"]', 'meta[property="og:image:alt"]'];
  const s = page("https://skill-studios.com/s/Sanja%20Carina-1-9193", { title: "Sanja schenkt dir einen Monat bei SKILL CGN", metas: [...NAMED, 'meta[property="og:image"]'] });
  const k = await fresh();
  k.takeSecretsFromUrl();
  assert.equal(s.loc.href, "https://skill-studios.com/startmonat");
  assert.equal(document.title, "Dein Startmonat bei SKILL CGN");
  assert.deepEqual(s.head.filter(x => x.removed).map(x => x.sel), NAMED, "Angaben mit Namen weg, usePageMeta setzt sie neu");
  assert.equal(s.head.find(x => x.sel === 'meta[property="og:image"]').removed, false);
  const { parseCode } = await import("../src/lib/startmonat.ts");
  assert.deepEqual(parseCode(k.linkValue("code")), { code: "sanja-9193", name: "Sanja", num: "9193" }, "wie vorher codeFromPath");
  assert.equal(k.linkValue("code", "/s/Sanja%20Carina-1-9193"), k.linkValue("code"), "auch unter der alten Adresse dieselbe Seite");
  assert.deepEqual(k.pagePath("/s/"), { path: "/s" }, "ohne Code keine Änderung");
  /* Weitere Abschnitte hinter dem Code und andere Schreibweise: Code trotzdem aus der Adresse (sonst stünde er in der Adresse der Fehlerseite) */
  assert.deepEqual(k.pagePath("/gutschein/a/b"), { path: "/gutschein", code: "a", title: undefined });
  assert.deepEqual(k.pagePath("/GUTSCHEIN/a"), { path: "/gutschein", code: "a", title: undefined });
  assert.deepEqual(k.pagePath("/s/sanja-9193/x/y"), { path: "/startmonat", code: "sanja-9193", title: "Dein Startmonat bei SKILL CGN" });
  assert.deepEqual(k.pagePath("/S//sanja-9193"), { path: "/startmonat", code: "sanja-9193", title: "Dein Startmonat bei SKILL CGN" });
  assert.deepEqual(k.pagePath("/shop/danke"), { path: "/shop/danke" });
  const x = page(`https://skill-studios.com/gutschein/${CODE}/drucken?utm_source=mail`);
  const k2 = await fresh();
  k2.takeSecretsFromUrl();
  assert.equal(x.loc.href, "https://skill-studios.com/gutschein?utm_source=mail");
  assert.equal(k2.linkValue("code"), CODE);
  assert.equal(k2.addressClean(), true);
});

test("Neuladen und Zurück: die Werte gelten weiter, ein neuer Aufruf ohne Code nicht mehr", async () => {
  const p1 = page(`https://skill-studios.com/weihnachten/danke?code=${CODE}&session_id=${SESSION}`);
  (await fresh()).takeSecretsFromUrl();
  assert.equal(p1.loc.href, "https://skill-studios.com/weihnachten/danke");
  for (const nav of ["reload", "back_forward", ""]) {
    page("https://skill-studios.com/weihnachten/danke", { store: p1.store, nav });
    const m = await fresh();
    m.takeSecretsFromUrl();
    assert.equal(m.linkValue("code"), CODE, nav || "Art unbekannt: wie Neuladen");
    assert.equal(m.linkValue("session_id"), SESSION, nav);
  }
  /* Andere Seite neu aufgerufen: deren Werte weg, diese bleiben */
  page(`https://skill-studios.com/einloesen?code=ZZZZ1111`, { store: p1.store });
  (await fresh()).takeSecretsFromUrl();
  page("https://skill-studios.com/einloesen", { store: p1.store, nav: "navigate" });
  let m = await fresh();
  m.takeSecretsFromUrl();
  assert.equal(m.linkValue("code"), "");
  assert.equal(m.linkValue("code", "/weihnachten/danke"), CODE);
  /* Dieselbe Seite neu aufgerufen, ohne Code: wie vorher ohne Code */
  page("https://skill-studios.com/weihnachten/danke", { store: p1.store, nav: "navigate" });
  m = await fresh();
  m.takeSecretsFromUrl();
  assert.equal(m.linkValue("code"), "");
  assert.equal(m.linkValue("session_id"), "");
});

test("Adresse nicht änderbar: Wert nur im Arbeitsspeicher, addressClean bleibt false (keine Pixel), stillInAddress liest ihn", async () => {
  const p = page("https://skill-studios.com/onboarding?t=TOKEN123", { noReplace: true });
  const m = await fresh();
  m.takeSecretsFromUrl();
  assert.equal(p.loc.href, "https://skill-studios.com/onboarding?t=TOKEN123");
  assert.equal(p.store.has("skill-link"), false, "nichts gespeichert");
  assert.equal(m.linkValue("t"), "TOKEN123");
  assert.equal(m.addressClean(), false);
  assert.equal(m.stillInAddress("t"), "TOKEN123");
  const s = page("https://skill-studios.com/s/sanja-1234", { noReplace: true });
  const k = await fresh();
  k.takeSecretsFromUrl();
  assert.equal(s.loc.href, "https://skill-studios.com/s/sanja-1234");
  assert.equal(document.title, "Dein Startmonat bei SKILL CGN", "Titel trotzdem neutral");
  assert.equal(k.addressClean(), false);
  assert.equal(k.linkValue("code"), "sanja-1234");
});

test("sessionStorage gesperrt: Adresse trotzdem geräumt, Wert bis zum nächsten Laden im Arbeitsspeicher", async () => {
  const p = page(`https://skill-studios.com/shop/danke?p=hyrox-sim&session_id=${SESSION}`, { blocked: true });
  const m = await fresh();
  assert.doesNotThrow(() => m.takeSecretsFromUrl());
  assert.equal(p.loc.href, "https://skill-studios.com/shop/danke?p=hyrox-sim");
  assert.equal(m.linkValue("session_id"), SESSION);
  assert.doesNotThrow(() => m.handOver("/danke", { express: TOK }));
  assert.equal(m.linkValue("express", "/danke"), TOK);
});

test("handOver: Werte für die Zielseite ohne Adresse, auch nach Neuladen; ein neuer handOver ersetzt alte Werte", async () => {
  const p = page("https://skill-studios.com/mitgliedschaft/skill?laufzeit=12");
  const m = await fresh();
  m.handOver("/mitgliedschaft/danke", { vertrag: "1234567" });
  assert.equal(p.calls.length, 0, "Adresse unberührt");
  p.loc.href = "https://skill-studios.com/mitgliedschaft/danke?offer=SKILL"; // navigate() in der App
  assert.equal(m.linkValue("vertrag"), "1234567");
  page("https://skill-studios.com/mitgliedschaft/danke?offer=SKILL", { store: p.store, nav: "reload" });
  const r = await fresh();
  r.takeSecretsFromUrl();
  assert.equal(r.linkValue("vertrag"), "1234567", "Neuladen");
  r.handOver("/danke", { express: TOK });
  assert.equal(r.linkValue("express", "/danke"), TOK);
  r.handOver("/danke", {});
  assert.equal(r.linkValue("express", "/danke"), "", "Abschluss ohne Schlüssel: der alte gilt nicht mehr");
});

test("Buchungslink /onboarding gilt wie bisher im ganzen Tab, auch beim neuen Aufruf ohne Link (auch skill-onboarding-t der früheren Version), ein neuer Link ersetzt ihn", async () => {
  const store = new Map([["skill-onboarding-t", "ALT1"]]);
  for (const nav of ["reload", "navigate", "back_forward"]) {
    page("https://skill-studios.com/onboarding", { store, nav });
    const m = await fresh();
    m.takeSecretsFromUrl();
    assert.equal(m.linkValue("t"), "ALT1", nav);
  }
  page("https://skill-studios.com/onboarding?t=NEU2", { store });
  let m = await fresh();
  m.takeSecretsFromUrl();
  assert.equal(m.linkValue("t"), "NEU2");
  assert.equal(store.has("skill-onboarding-t"), false, "der alte Schlüssel ist ersetzt");
  page("https://skill-studios.com/onboarding", { store, nav: "navigate" });
  m = await fresh();
  m.takeSecretsFromUrl();
  assert.equal(m.linkValue("t"), "NEU2", "neuer Aufruf ohne Link im selben Tab: persönliche Buchung wie bisher");
  /* Ein neuer Tab hat einen eigenen sessionStorage: dort ohne Link die offene Buchung, wie bisher */
  page("https://skill-studios.com/onboarding", { nav: "navigate" });
  m = await fresh();
  m.takeSecretsFromUrl();
  assert.equal(m.linkValue("t"), "");
});

test("höchstens 12 Seiten im sessionStorage, überlange Werte nicht, kaputter Speicher stört nicht", async () => {
  const store = new Map();
  for (let i = 0; i < 15; i++) { page(`https://skill-studios.com/seite-${i}?code=C${i}`, { store }); (await fresh()).takeSecretsFromUrl(); }
  const all = JSON.parse(store.get("skill-link"));
  assert.equal(Object.keys(all).length, 12);
  assert.equal(all["/seite-0"], undefined);
  assert.deepEqual(all["/seite-14"], { code: "C14" });
  const p = page(`https://skill-studios.com/einloesen?code=${"x".repeat(3000)}`, { store });
  const m = await fresh();
  m.takeSecretsFromUrl();
  assert.equal(p.loc.href, "https://skill-studios.com/einloesen", "trotzdem aus der Adresse");
  assert.equal(m.linkValue("code"), "");
  for (const bad of ["kaputt{", "null", "[1,2]", '{"/einloesen":null}', '{"/einloesen":"text"}']) {
    page("https://skill-studios.com/einloesen", { store: new Map([["skill-link", bad]]), nav: "reload" });
    const k = await fresh();
    assert.doesNotThrow(() => k.takeSecretsFromUrl(), bad);
    assert.equal(k.linkValue("code"), "", bad);
  }
});

test("Kennung für Werbe-Ereignisse: Browser (trackerId) und Server (eventIdFor) gleich, nie der Rohwert", async () => {
  const { trackerId, sha256hex } = await import("../src/lib/trackerId.ts");
  const { eventIdFor } = await import("../netlify/functions/lib/meta-capi.ts?kennung");
  for (const raw of ["1234567", SESSION, "shop_" + SESSION, "blackmonth_2026-12-09", "TEST", "Ünï €"]) {
    const want = "e_" + createHash("sha256").update("skill-cgn:" + raw).digest("hex").slice(0, 32);
    assert.equal(trackerId(raw), want, raw);
    assert.equal(eventIdFor(raw), want, raw);
    assert.equal(trackerId(raw).includes(raw), false);
  }
  assert.equal(trackerId(""), "");
  for (let i = 0; i < 200; i++) {
    const s = randomBytes(i % 150).toString(i % 2 ? "base64" : "latin1");
    assert.equal(sha256hex(s), createHash("sha256").update(s, "utf8").digest("hex"), JSON.stringify(s));
  }
});

test("Meta Conversions API: event_id pseudonym, event_source_url ohne Query und ohne Code im Pfad", async () => {
  process.env.META_CAPI_TOKEN = "t".repeat(40);
  delete process.env.META_CAPI_TEST_CODE;
  const sent = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => { if (!String(url).startsWith("https://graph.facebook.com/")) throw new Error("Netz im Test gesperrt: " + url); sent.push(JSON.parse(init.body)); return new Response("{}", { status: 200 }); };
  try {
    const { sendPurchase, pageUrl } = await import("../netlify/functions/lib/meta-capi.ts?adresse-capi");
    const { trackerId } = await import("../src/lib/trackerId.ts");
    await sendPurchase({ eventId: "1234567", value: 89, contentName: "SKILL", sourceUrl: `https://skill-studios.com/s/sanja-1234?resume=${TOK}&code=${CODE}`, email: "test@example.org", phone: "0221 123456" });
    await sendPurchase({ eventId: SESSION, value: 39, contentName: "Weihnachtsgutschein", sourceUrl: "https://skill-studios.com/weihnachten/danke", email: "test@example.org", phone: "" });
    assert.equal(sent.length, 2);
    assert.equal(sent[0].data[0].event_id, trackerId("1234567"));
    assert.equal(sent[0].data[0].event_source_url, "https://skill-studios.com/startmonat");
    assert.equal(sent[1].data[0].event_id, trackerId(SESSION));
    const all = JSON.stringify(sent);
    for (const secret of ["1234567", SESSION, TOK, CODE, "sanja"]) assert.equal(all.includes(secret), false, secret);
    assert.equal(pageUrl(`https://skill-studios.com/gutschein/${CODE}?x=1`), "https://skill-studios.com/gutschein");
    assert.equal(pageUrl(`https://skill-studios.com/gutschein/${CODE}/x`), "https://skill-studios.com/gutschein");
    assert.equal(pageUrl(`https://skill-studios.com/Gutschein/${CODE}`), "https://skill-studios.com/gutschein");
    assert.equal(pageUrl("https://skill-studios.com/s/sanja-1234/x"), "https://skill-studios.com/startmonat");
    assert.equal(pageUrl("https://skill-studios.com/S/sanja-1234"), "https://skill-studios.com/startmonat");
    assert.equal(pageUrl("https://skill-studios.com/s/"), "https://skill-studios.com/s/");
    assert.equal(pageUrl("https://skill-studios.com/mitgliedschaft/skill"), "https://skill-studios.com/mitgliedschaft/skill");
  } finally { globalThis.fetch = realFetch; }
});

/* ── Einordnung aller Parameter ─────────────────────────────────────────────────────────────────────────────────────────────────── */

async function walk(dir) {
  const out = [];
  for (const e of await readdir(new URL(dir, ROOT), { withFileTypes: true })) {
    const f = `${dir}/${e.name}`;
    if (e.isDirectory()) out.push(...await walk(f)); else if (/\.(ts|tsx|mts)$/.test(e.name)) out.push(f);
  }
  return out;
}
/* Zeichenketten in einem Array-Literal ab Position start (Klammern gezählt, auch verschachtelt) */
function arrayLiterals(text, start) {
  let depth = 0, end = start;
  for (let i = start; i < text.length; i++) { if (text[i] === "[") depth++; else if (text[i] === "]" && --depth === 0) { end = i; break; } }
  return [...text.slice(start, end + 1).matchAll(/(["'`])([^"'`]+)\1/g)].map(m => m[2]);
}
/* Dynamischer Name k in p.get(k): aus "for (const k of [...])", "[...].map(k => …)" auf derselben Zeile oder "NAME.some(k => …)" mit
   const NAME = [...] in der Datei. Sonst null (nicht einzuordnen). */
function resolveKeys(line, text, id, pos) {
  const before = line.slice(0, pos);
  const named = before.match(new RegExp(String.raw`\b([A-Za-z_$][\w$]*)\.(?:some|every|map|forEach|filter|find)\(\s*\(?\s*${id}\b[^]*$`));
  if (named && !/^(?:Object|Array)$/.test(named[1])) {
    const decl = text.search(new RegExp(String.raw`const ${named[1]}\s*(?::[^=]+)?=\s*\[`));
    if (decl >= 0) return arrayLiterals(text, text.indexOf("[", decl));
  }
  const loop = before.match(new RegExp(String.raw`for \(const ${id} of \[`));
  if (loop) return arrayLiterals(line, loop.index + loop[0].length - 1);
  const chain = before.match(new RegExp(String.raw`\]\.(?:some|every|map|forEach|filter|find)\(\s*\(?\s*${id}\b`));
  if (chain) { const start = before.indexOf("["); if (start >= 0 && start < chain.index) return arrayLiterals(line, start); }
  return null;
}
/** Alle Lesestellen von Parametern einer Quelldatei: [{ name, line }] (name null = nicht einzuordnen, mit id) */
export function paramReads(text) {
  const out = [];
  const vars = new Set();
  for (const m of text.matchAll(/const \[\s*([A-Za-z_$][\w$]*)\s*(?:,\s*[A-Za-z_$][\w$]*\s*)?\]\s*=\s*useSearchParams\(/g)) vars.add(m[1]);
  for (const m of text.matchAll(/(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::\s*URLSearchParams\s*)?=\s*new URLSearchParams\(/g)) vars.add(m[1]);
  /* Jede Verwendung von useSearchParams muss erkannt sein (Leser oder nur Schreiber), sonst lieber fehlschlagen */
  const hooks = (text.match(/useSearchParams\(/g) || []).length;
  const known = (text.match(/const \[\s*(?:[A-Za-z_$][\w$]*\s*)?(?:,\s*[A-Za-z_$][\w$]*\s*)?\]\s*=\s*useSearchParams\(/g) || []).length;
  if (hooks !== known) out.push({ name: null, id: "useSearchParams in unbekannter Form", line: 0 });
  const subject = String.raw`(?:\b(?:${[...vars].map(v => v.replace(/\$/g, "\\$")).join("|") || "__keiner__"})|\.searchParams|new URLSearchParams\([^()]*\))`;
  const re = new RegExp(String.raw`${subject}\.(?:get|has|getAll)\(\s*(?:(["'\`])([^"'\`]*)\1|([A-Za-z_$][\w$]*))\s*\)`, "g");
  text.split("\n").forEach((line, i) => {
    for (const m of line.matchAll(re)) {
      if (m[2] !== undefined) { out.push({ name: m[2], line: i + 1 }); continue; }
      const keys = resolveKeys(line, text, m[3], m.index);
      if (keys) for (const k of keys) out.push({ name: k, line: i + 1 });
      else out.push({ name: null, id: m[3], line: i + 1 });
    }
  });
  return out;
}

test("Prüfer erkennt Lesestellen und meldet unbekannte (Selbsttest)", () => {
  const src = [
    'const [params] = useSearchParams();',
    'const a = params.get("offer"); const b = params.has("geheimnis");',
    'const q = new URLSearchParams(location.search); q.get(\'code\');',
    'new URLSearchParams(window.location.search).get("datum");',
    'u.searchParams.get("t");',
    'for (const k of ["utm_source", "gclid"]) { const v = q.get(k); }',
    'const KEYS = ["fbclid", "ttclid"] as const;',
    'KEYS.some(k => q.get(k));',
    'const x = q.get(irgendwas);',
    'r.headers.get("date");',
  ].join("\n");
  const got = paramReads(src).map(r => r.name ?? `?${r.id}`);
  assert.deepEqual(got, ["offer", "geheimnis", "code", "datum", "t", "utm_source", "gclid", "fbclid", "ttclid", "?irgendwas"]);
  assert.deepEqual(paramReads("const params = useSearchParams()[0];").map(r => r.name), [null], "unbekannte Form fällt auf");
});

test("Einordnung: jeder Parameter aus einer Seitenadresse ist geheim oder harmlos, geheime liest nur src/lib/urlSecrets.ts oder src/lib/resumeKey.ts", async () => {
  const { SECRET_PARAMS, HARMLESS_PARAMS, SECRET_PATHS, HARMLESS_PATHS, HARMLESS_HASHES, pagePath } = await import("../src/lib/urlSecrets.ts");
  for (const k of Object.keys(SECRET_PARAMS)) assert.equal(k in HARMLESS_PARAMS, false, `${k} steht in beiden Listen`);
  const files = [...await walk("src"), ...await walk("netlify/edge-functions")];
  const unknown = [], misplaced = [];
  for (const f of files) {
    const text = await read(f);
    for (const r of paramReads(text)) {
      if (f === "src/lib/urlSecrets.ts" && r.name === null) continue; // liest genau SECRET_PARAMS, über deren Namen
      if (r.name === null) { unknown.push(`${f}:${r.line} ${r.id} (Name nicht feststellbar)`); continue; }
      if (r.name in SECRET_PARAMS) { if (!/^src\/lib\/(urlSecrets|resumeKey)\.ts$/.test(f)) misplaced.push(`${f}:${r.line} ${r.name}`); }
      else if (!(r.name in HARMLESS_PARAMS)) unknown.push(`${f}:${r.line} ${r.name}`);
    }
    /* Teile des Pfads (useParams) und Sprungmarken */
    for (const m of text.matchAll(/const \{([^}]*)\}\s*=\s*useParams\(/g)) {
      for (const name of m[1].split(",").map(s => s.split(/[:=]/)[0].trim()).filter(Boolean)) {
        const route = [...Object.keys(SECRET_PATHS), ...Object.keys(HARMLESS_PATHS)].find(r => r.endsWith(`/:${name}`));
        if (!route) unknown.push(`${f} useParams ${name}`);
        else if (route in SECRET_PATHS) misplaced.push(`${f} useParams ${name} (${route})`);
      }
    }
    for (const m of text.matchAll(/location\.hash\b(?:\s*[!=]==?\s*(["'])#([\w-]*)\1)?/g)) if (!(m[2] && m[2] in HARMLESS_HASHES)) unknown.push(`${f} location.hash ${m[0]}`);
    for (const m of text.matchAll(/\b(?:linkValue|stillInAddress)\(\s*["']([^"']+)["']/g)) if (!(m[1] in SECRET_PARAMS)) unknown.push(`${f} linkValue ${m[1]}`);
  }
  /* Routen mit Teilen im Pfad (src/App.tsx): eingeordnet, und geheime nimmt pagePath beim Laden aus der Adresse */
  const app = await read("src/App.tsx");
  for (const m of app.matchAll(/path="([^"]*:[^"]*)"/g)) {
    if (m[1] in SECRET_PATHS) { const sample = m[1].replace(/:[\w]+/, "probe-12"); assert.equal(pagePath(sample).code, "probe-12", `${m[1]} wird beim Laden geräumt`); }
    else if (!(m[1] in HARMLESS_PATHS)) unknown.push(`src/App.tsx Route ${m[1]}`);
  }
  assert.deepEqual(unknown, [], "Parameter in keiner Liste von src/lib/urlSecrets.ts (SECRET_PARAMS oder HARMLESS_PARAMS eintragen, geheim nach Prüfung der Function)");
  assert.deepEqual(misplaced, [], "geheime Parameter nur über linkValue (src/lib/urlSecrets.ts) lesen");
});

test("Einordnung der Functions: jeder Parameter, den eine Function annimmt, steht in API_PARAMS", async () => {
  const { API_PARAMS } = await import("../src/lib/urlSecrets.ts");
  const seen = new Set(), unknown = [];
  for (const f of await walk("netlify/functions")) {
    for (const r of paramReads(await read(f))) {
      if (r.name === null) { unknown.push(`${f}:${r.line} ${r.id}`); continue; }
      seen.add(r.name);
      if (!(r.name in API_PARAMS)) unknown.push(`${f}:${r.line} ${r.name}`);
    }
  }
  assert.deepEqual(unknown, []);
  assert.deepEqual([...seen].sort(), Object.keys(API_PARAMS).sort(), "keine veralteten Einträge");
  for (const k of ["token", "t", "id", "code", "email"]) assert.equal(API_PARAMS[k].secret, true, k);
});

test("Seitenwechsel in der App tragen keine geheimen Parameter und keine Codes im Pfad (sie laufen nicht über die Räumung beim Laden)", async () => {
  const { SECRET_PARAMS } = await import("../src/lib/urlSecrets.ts");
  const bad = [];
  const secret = new RegExp(String.raw`[?&](?:${Object.keys(SECRET_PARAMS).join("|")})=`);
  for (const f of await walk("src")) {
    const text = await read(f);
    for (const m of text.matchAll(/(?:\bnavigate\(\s*|\bto=\{?\s*)(["'`])((?:(?!\1)[^\\]|\\.)*)\1/g)) {
      if (secret.test(m[2]) || /^\/(?:s|gutschein)\/\$\{/.test(m[2])) bad.push(`${f}: ${m[2]}`);
    }
    if (/\bhistory\.(?:push|replace)State\(/.test(text) && !/^src\/lib\/(urlSecrets|resumeKey|oaiq)\.ts$/.test(f)) bad.push(`${f}: history.*State`);
  }
  assert.deepEqual(bad, []);
  const checkout = await read("src/components/StartCheckout.tsx");
  assert.equal((checkout.match(/handOver\(successPath, \{ vertrag: /g) || []).length, 2, "Abschluss und Testabschluss geben die Vertragsnummer mit handOver weiter");
  const express = await read("src/components/ExpressCheckout.tsx");
  assert.match(express, /handOver\("\/danke", \{ express: tok \}\); navigate\("\/danke"\);/);
});

test("Verdrahtung: Räumung als erster Import, Pixel und Google-Tag nur mit geräumter Adresse, Meta ohne automatische Erfassung, Referrer", async () => {
  const main = await read("src/main.tsx");
  const firstImport = main.split("\n").find(l => /^import\b/.test(l));
  assert.equal(firstImport, 'import "./lib/cleanAddress";', "erster Import räumt die Adresse, vor React, App, Zustimmung und Pixeln");
  assert.match(main, /^if \(addressClean\(\)\) initGads\(\);$/m);
  assert.ok(main.indexOf("initGads();") < main.search(/hydrateRoot|createRoot/));
  const boot = await read("src/lib/cleanAddress.ts");
  assert.match(boot, /if \(typeof window !== "undefined"\) \{\n\s*takeResumeFromUrl\(\);\n\s*takeSecretsFromUrl\(\);\n\}/);
  assert.doesNotMatch(main, /skill-onboarding-t|searchParams/, "keine zweite Räumung im Rumpf von main.tsx");

  const pixel = await read("src/lib/pixel.ts");
  const load = pixel.slice(pixel.indexOf("export function loadPixel"), pixel.indexOf("\n}\n", pixel.indexOf("export function loadPixel")));
  const at = (s) => { const i = load.indexOf(s); assert.ok(i >= 0, s); return i; };
  assert.ok(at("if (!addressClean()) return;") < at("fbevents.js"));
  assert.ok(at("window.fbq.disablePushState = true;") < at('window.fbq("init", PIXEL_ID)'));
  assert.ok(at('window.fbq("set", "autoConfig", false, PIXEL_ID);') < at('window.fbq("init", PIXEL_ID)'), "autoConfig vor init");
  const oaiq = await read("src/lib/oaiq.ts");
  assert.match(oaiq, /if \(oaiqConsent\(\) && !trackingOff\(\) && addressClean\(\)\) \{/);
  /* Das Google-Tag lädt erst nach der Zustimmung, also oft lange nach dem Start: loadGads prüft die Adresse dann selbst noch einmal */
  const gads = await read("src/lib/gads.ts");
  const loadG = gads.slice(gads.indexOf("function loadGads"), gads.indexOf("\n}\n", gads.indexOf("function loadGads")));
  assert.ok(loadG.indexOf("!addressClean()") > 0 && loadG.indexOf("!addressClean()") < loadG.indexOf("googletagmanager.com"), "loadGads nur mit geräumter Adresse");

  const html = await read("index.html");
  const meta = html.indexOf('<meta name="referrer" content="strict-origin">');
  assert.ok(meta > 0 && meta < html.search(/<script|<link/), "Referrer-Regel vor allen Skripten und Links");
  assert.doesNotMatch(html.replace(/<script type="application\/ld\+json">[^]*?<\/script>/g, ""), /<(?:script|link|img|iframe)[^>]+(?:src|href)="(?:https?:)?\/\//, "index.html lädt nichts von fremden Servern");
  const toml = await read("netlify.toml");
  assert.match(toml, /\[\[headers\]\]\n\s*for = "\/\*"\n\s*\[headers\.values\]\n(?:\s*[\w-]+ = "[^"\n]*"\n)*?\s*Referrer-Policy = "strict-origin"\n/, "Referrer-Policy für alle Pfade");
  assert.match(await read("netlify/functions/lib/util.ts"), /"Referrer-Policy": "no-referrer"/, "Seiten aus Functions geben ihre Adresse nicht weiter");
});

test("Persönliche Seiten: Titel ohne Werte aus dem Link, Werbe-Kennungen nur über trackerId", async () => {
  const pages = [];
  for (const f of await walk("src/pages")) { const t = await read(f); if (/\blinkValue\(/.test(t)) pages.push([f, t]); }
  assert.ok(pages.length >= 10, `Seiten mit linkValue: ${pages.map(p => p[0]).join(", ")}`);
  for (const [f, t] of pages) {
    for (const m of t.matchAll(/usePageMeta\(\s*(`[^`]*`|"[^"]*"|[^,]+),/g)) {
      const vars = [...m[1].matchAll(/\$\{([^}]*)\}/g)].map(x => x[1].trim());
      assert.ok(/^[`"]/.test(m[1]) && vars.every(v => v === "campaign"), `${f}: Titel ${m[1]}`);
    }
  }
  const sm = await read("src/pages/Startmonat.tsx");
  assert.match(sm, /usePageMeta\("Dein Startmonat bei SKILL CGN",/);
});

/* Kennungen an Meta (eventID), Google (transactionId) und OpenAI (event_id) in allen Dateien unter src: nur pseudonym aus einem langen
   Zufallswert, purchaseId(Checkout-Schlüssel) oder trackerId(Stripe-Sitzung aus linkValue("session_id")), direkt oder über genau eine
   Konstante daraus, die nirgends neu gesetzt wird. Nie aus Vertragsnummer oder Gutscheincode (kurz, ließen sich zurückrechnen) und nie der
   Rohwert. Auf dem Server: sendPurchase nur mit Checkout-Schlüssel (l.token) oder Stripe-Sitzung (g.sessionId). */
const SESSION_ARG = /^(?:"(?:shop|challenge)_" \+ )?(session|sessionId|sid)(?: \|\| "blackmonth_" \+ new Date\(\)\.toISOString\(\)\.slice\(0, 10\))?$/;
function idSourceOk(expr, t) {
  if (/^purchaseId\([^()]*\)$/.test(expr)) return true;
  const m = expr.match(/^trackerId\((.+)\)$/); if (!m) return false;
  const a = m[1].trim().match(SESSION_ARG); if (!a) return false;
  /* Die Sitzung kommt aus linkValue("session_id"), sid ist ein Stück davon */
  const fromLink = (name) => new RegExp(`set${name[0].toUpperCase()}${name.slice(1)}\\(linkValue\\("session_id"\\)`).test(t);
  return a[1] === "sid" ? /const sid = sessionId\.slice\(/.test(t) && fromLink("sessionId") : fromLink(a[1]);
}
function idOk(v, t) {
  if (idSourceOk(v, t)) return true;
  const name = v.match(/^[A-Za-z_$][\w$]*$/)?.[0]; if (!name) return false;
  const defs = [...t.matchAll(new RegExp(`(?:const|let|var)\\s+${name}\\s*=\\s*([^;\\n]+)`, "g"))];
  const writes = t.match(new RegExp(`(?<![\\w$.])${name}\\s*(?:=(?![=>])|\\+=)`, "g")) || [];
  return defs.length === 1 && writes.length === 1 && idSourceOk(defs[0][1].trim(), t);
}
test("Werbe-Kennungen: nur purchaseId oder trackerId aus der Stripe-Sitzung, nie aus Vertragsnummer oder Gutscheincode", async () => {
  let found = 0;
  for (const f of await walk("src")) {
    if (f === "src/lib/trackerId.ts") continue;
    const t = await read(f);
    for (const m of t.matchAll(/(eventID|transactionId|event_id):\s*([^,}\n]+)/g)) {
      const v = m[2].trim();
      if (/^string\b/.test(v)) continue; // Typangabe (src/lib/oaiq.ts)
      found++;
      assert.ok(idOk(v, t), `${f}: ${m[1]}: ${v}`);
    }
  }
  assert.ok(found >= 12, `nur ${found} Kennungen gefunden`);
  /* Gegenprobe: so geschriebene Kennungen fallen auf */
  const T = 'const [sessionId, setSessionId] = useState(""); useEffect(() => { setSessionId(linkValue("session_id")); }, []);\n';
  for (const bad of ["const eid = cid ? String(cid) : \"\";", "const eid = c.cid;", "const eid = \"shop_\" + sessionId;", "const eid = trackerId(gift.code);",
    "const eid = trackerId(c.cid);", "let eid = purchaseId(c.t);\neid = c.cid;", "const eid = trackerId(code);"])
    assert.equal(idOk("eid", T + bad), false, bad);
  assert.equal(idOk("trackerId(cid)", T), false);
  assert.equal(idOk("trackerId(session)", T), false, "session kommt hier nicht aus linkValue");
  assert.equal(idOk("eid", T + "const eid = purchaseId(c.t);"), true);
  assert.equal(idOk("eid", T + 'const eid = trackerId("shop_" + sessionId);'), true);
  /* Server: Meldung an Meta nur mit Checkout-Schlüssel oder Stripe-Sitzung */
  let k = 0;
  for (const f of await walk("netlify")) {
    const t = await read(f);
    for (const m of t.matchAll(/sendPurchase\(\{\s*eventId:\s*([^,}\n]+)/g)) { k++; assert.match(m[1].trim(), /^(l\.token|g\.sessionId!?)$/, `${f}: eventId ${m[1]}`); }
  }
  assert.equal(k, 3, "sendPurchase in checkout-lead.mts, lib/membership.ts und gift.mts");
});
test("purchaseId: nur aus dem Checkout-Schlüssel, eine Vertragsnummer ergibt keine Kennung", async () => {
  const { purchaseId, trackerId } = await import("../src/lib/trackerId.ts");
  const KEY = "k7m2p9x4q8r3t6w5y2z8a4b3";
  assert.equal(purchaseId(KEY), trackerId(KEY));
  for (const bad of ["1234567", "1210006110", 1234567, "", null, undefined, "TEST", "abc", "a".repeat(49), "ABCDEFGHIJKLMNOPQRSTUVWX", "abcdefghijklmnop-q"]) assert.equal(purchaseId(bad), "", String(bad));
});

/* Nach npm run build: Reihenfolge im Bundle. Geteilte Teile lädt die Startdatei vor ihrem eigenen Code, deshalb steht die Räumung in einem
   eigenen Teil (vite.config.ts, Gruppe "adresse"), den sie vor dem Meta-Pixel und allem anderen der App lädt. Ohne dist übersprungen. */
const { existsSync } = await import("node:fs");
test("Build: Räumung läuft vor Pixeln, Google-Tag und App-Code, kein fremder Server in den Seiten", { skip: !existsSync(new URL("dist/index.html", ROOT)) && "kein Build (npm run build)" }, async () => {
  const html = await read("dist/index.html");
  const entry = html.match(/<script type="module"[^>]*src="\/(assets\/[^"]+\.js)"/)[1];
  const code = await read(`dist/${entry}`);
  const chunks = [...code.matchAll(/import\s*(?:\{[^}]*\}|[\w$*]+(?:\s+as\s+[\w$]+)?)?\s*(?:from\s*)?"\.\/([^"]+)"/g)].map(m => m[1]);
  const first = chunks.findIndex(c => c.startsWith("adresse-"));
  assert.ok(first >= 0, `Teil "adresse" fehlt: ${chunks.join(", ")}`);
  const boot = await read(`dist/assets/${chunks[first]}`);
  assert.match(boot, /skill-link/);
  assert.match(boot, /typeof window\s*<\s*[`"']u[`"']\s*&&\s*\(\w+\(\),\s*\w+\(\)\)/, "Aufruf beider Räumungen im Teil adresse");
  for (const c of chunks.slice(0, first)) {
    const t = await read(`dist/assets/${c}`);
    assert.doesNotMatch(t, /location|sessionStorage|localStorage|fbq|gtag|oaiq|addEventListener/, `${c} läuft vor der Räumung und darf nichts davon anfassen`);
  }
  assert.doesNotMatch(code, /typeof window\s*<\s*[`"']u[`"']\s*&&\s*\(\w+\(\),\s*\w+\(\)\)/, "die Räumung steht nicht zusätzlich in der Startdatei");
  const pages = [];
  const walkHtml = async (dir) => { for (const e of await readdir(new URL(dir, ROOT), { withFileTypes: true })) { const f = `${dir}/${e.name}`; if (e.isDirectory()) { if (e.name !== "assets") await walkHtml(f); } else if (e.name.endsWith(".html")) pages.push(f); } };
  await walkHtml("dist");
  /* 39 Seiten seit 15.12.2026: /mitgliedschaft/performance gibt es nicht mehr (PERFORMANCE nicht mehr im Verkauf, leitet auf /mitgliedschaft) */
  assert.ok(pages.length >= 39, `${pages.length} Seiten`);
  assert.ok(!pages.some(f => /^dist\/mitgliedschaft\/performance/.test(f)), "keine Seite für PERFORMANCE");
  /* Einzige Ausnahme: der Live-Kursplan auf /classes (Einbettung von mywellness). Keine persönliche Seite, und durch strict-origin erfährt
     der Anbieter nur die Domain. */
  const EMBEDS = { "dist/classes.html": /^https:\/\/widgets\.mywellness\.com\// };
  for (const f of pages) {
    const t = (await read(f)).replace(/<script type="application\/ld\+json">[^]*?<\/script>/g, "");
    const foreign = [...t.matchAll(/<(?:script|link|img|iframe|source|video|audio)\b[^>]*\b(?:src|href|srcset)="((?:https?:)?\/\/[^"]*)"/gi)].map(m => m[1])
      .filter(u => !/^https:\/\/skill-studios\.com\//.test(u) && !(EMBEDS[f] && EMBEDS[f].test(u)));
    assert.deepEqual(foreign, [], `${f} lädt etwas von einem fremden Server`);
    if (!t.includes('<div id="root">')) continue; // keine Seite der App (etwa die Bestätigungsdatei der Google Search Console)
    assert.ok(t.indexOf('<meta name="referrer" content="strict-origin">') > 0 && t.indexOf('<meta name="referrer"') < t.search(/<script|<link/), `${f}: Referrer-Regel vor Skripten und Links`);
  }
});
