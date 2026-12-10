/* Test Link aus der Erinnerungsmail (?resume=…): src/lib/resumeKey.ts nimmt den Schlüssel beim Laden aus der Adresse, bevor Werbe-Pixel sie
   sehen, und netlify/functions/lib/meta-capi.ts gibt Meta nur Herkunft und Pfad der Seite. In Node, ohne Browser und ohne Netz, mit
   erfundenen Schlüsseln. Aufruf: npm run test:resume */
import { test } from "node:test";
import assert from "node:assert/strict";

const TOK = "a1b2c3d4e5f6a7b8c9d0";
let n = 0;
/* Browser-Ersatz für eine Seite: Adresse, Verlauf, sessionStorage. store: derselbe Speicher übersteht ein Neuladen im selben Tab. */
function page(href, { store = new Map(), blocked = false, noReplace = false } = {}) {
  const loc = { href };
  const calls = [];
  globalThis.window = {
    get location() { const u = new URL(loc.href); return { href: u.href, pathname: u.pathname, search: u.search, hash: u.hash }; },
    history: { state: { idx: 3 }, replaceState(state, _t, url) { calls.push({ state, url }); if (noReplace) throw new Error("SecurityError"); loc.href = new URL(url, loc.href).href; } },
  };
  const no = () => { throw new Error("SecurityError"); };
  globalThis.sessionStorage = blocked ? { getItem: no, setItem: no, removeItem: no }
    : { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => void store.set(k, String(v)), removeItem: k => void store.delete(k) };
  return { loc, store, calls };
}
/* Jede Seite lädt das Modul neu, wie ein Neuladen im Browser (Arbeitsspeicher leer) */
const fresh = () => import(`../src/lib/resumeKey.ts?seite=${++n}`);

test("nimmt den Schlüssel aus der Adresse, der Rest bleibt", async () => {
  const p = page(`https://skill-studios.com/mitgliedschaft/skill?laufzeit=12&resume=${TOK}&utm_source=mail#unten`);
  const m = await fresh();
  m.takeResumeFromUrl();
  assert.equal(p.loc.href, "https://skill-studios.com/mitgliedschaft/skill?laufzeit=12&utm_source=mail#unten");
  assert.equal(p.calls.length, 1);
  assert.deepEqual(p.calls[0].state, { idx: 3 }, "Zustand des Verlaufs (React Router) bleibt");
  assert.deepEqual(JSON.parse(p.store.get("skill-resume")), { t: TOK, p: "/mitgliedschaft/skill" });
  assert.equal(m.resumeFor("/mitgliedschaft/skill"), TOK);
  assert.equal(m.resumeFor("/mitgliedschaft/skill/"), TOK, "Schrägstrich am Ende egal");
  assert.equal(m.resumeFor("/mitgliedschaft/gym"), "", "andere Seite: nichts");
  assert.equal(m.resumeFor("/"), "");
});

test("gilt nach Neuladen weiter, aber nur auf der Seite aus dem Link", async () => {
  const p1 = page(`https://skill-studios.com/mitgliedschaft/gym/?resume=${TOK}`);
  (await fresh()).takeResumeFromUrl();
  assert.equal(p1.loc.href, "https://skill-studios.com/mitgliedschaft/gym/");
  page("https://skill-studios.com/mitgliedschaft/gym", { store: p1.store });
  const m = await fresh();
  m.takeResumeFromUrl();
  assert.equal(m.resumeFor("/mitgliedschaft/gym"), TOK);
  assert.equal(m.resumeFor("/mitgliedschaft/performance"), "");
});

test("auch auf Seiten ohne Formular: alte Aktionslinks landen per Weiterleitung auf /mitgliedschaft?resume=…", async () => {
  for (const [href, clean, path] of [
    [`https://skill-studios.com/mitgliedschaft?resume=${TOK}&utm_source=erinnerung`, "https://skill-studios.com/mitgliedschaft?utm_source=erinnerung", "/mitgliedschaft"],
    [`https://skill-studios.com/?resume=${TOK}`, "https://skill-studios.com/", "/"],
    [`https://skill-studios.com/start39?resume=${TOK}`, "https://skill-studios.com/start39", "/start39"],
  ]) {
    const p = page(href);
    const m = await fresh();
    m.takeResumeFromUrl();
    assert.equal(p.loc.href, clean, href);
    assert.deepEqual(JSON.parse(p.store.get("skill-resume")), { t: TOK, p: path }, href);
    assert.equal(m.resumeFor("/mitgliedschaft/skill"), "", "gilt nicht für ein Formular");
  }
});

test("ohne ?resume= ändert sich nichts", async () => {
  const p = page("https://skill-studios.com/mitgliedschaft/skill?utm_source=x&gclid=abc");
  (await fresh()).takeResumeFromUrl();
  assert.equal(p.calls.length, 0);
  assert.equal(p.loc.href, "https://skill-studios.com/mitgliedschaft/skill?utm_source=x&gclid=abc");
  assert.equal(p.store.size, 0);
});

test("ungültiger oder leerer Schlüssel: raus aus der Adresse, nichts gespeichert", async () => {
  for (const bad of ["ABC", "", "a1b2c3d4e5f6a7b8c9d0%3Cscript%3E", "x".repeat(60)]) {
    const p = page(`https://skill-studios.com/mitgliedschaft/skill?resume=${bad}&laufzeit=12`);
    const m = await fresh();
    m.takeResumeFromUrl();
    assert.equal(p.loc.href, "https://skill-studios.com/mitgliedschaft/skill?laufzeit=12", bad);
    assert.equal(p.store.size, 0, bad);
    assert.equal(m.resumeFor("/mitgliedschaft/skill"), "", bad);
  }
});

test("kaputter oder fremder Eintrag im Speicher zählt nicht", async () => {
  for (const v of ["{", "null", JSON.stringify({ t: 5, p: "/mitgliedschaft/skill" }), JSON.stringify({ t: "ABC", p: "/mitgliedschaft/skill" })]) {
    page("https://skill-studios.com/mitgliedschaft/skill", { store: new Map([["skill-resume", v]]) });
    assert.equal((await fresh()).resumeFor("/mitgliedschaft/skill"), "", v);
  }
});

test("sessionStorage gesperrt: Adresse trotzdem ohne Schlüssel, er gilt bis zum Neuladen", async () => {
  const p = page(`https://skill-studios.com/mitgliedschaft/performance?resume=${TOK}`, { blocked: true });
  const m = await fresh();
  m.takeResumeFromUrl();
  assert.equal(p.loc.href, "https://skill-studios.com/mitgliedschaft/performance");
  assert.equal(m.resumeFor("/mitgliedschaft/performance"), TOK);
  assert.equal(m.resumeFor("/mitgliedschaft/gym"), "");
  m.forgetResume(); // wirft nicht
  assert.equal(m.resumeFor("/mitgliedschaft/performance"), "");
});

test("Adresse nicht änderbar: Schlüssel bleibt dort (useResume liest ihn dann aus der Adresse), nichts gespeichert", async () => {
  const p = page(`https://skill-studios.com/mitgliedschaft/skill?resume=${TOK}`, { noReplace: true });
  const m = await fresh();
  m.takeResumeFromUrl();
  assert.equal(p.loc.href, `https://skill-studios.com/mitgliedschaft/skill?resume=${TOK}`);
  assert.equal(p.store.size, 0);
  assert.equal(m.resumeFor("/mitgliedschaft/skill"), "");
});

test("forgetResume löscht Arbeitsspeicher und sessionStorage", async () => {
  const p = page(`https://skill-studios.com/mitgliedschaft/skill?resume=${TOK}`);
  const m = await fresh();
  m.takeResumeFromUrl();
  p.store.set("anderer-schluessel", "bleibt");
  m.forgetResume();
  assert.equal(m.resumeFor("/mitgliedschaft/skill"), "");
  assert.equal(p.store.has("skill-resume"), false);
  assert.equal(p.store.get("anderer-schluessel"), "bleibt");
});

test("Meta bekommt nur Herkunft und Pfad der Seite (pageUrl)", async () => {
  const { pageUrl } = await import("../netlify/functions/lib/meta-capi.ts");
  assert.equal(pageUrl(`https://skill-studios.com/mitgliedschaft/skill?laufzeit=12&resume=${TOK}#x`), "https://skill-studios.com/mitgliedschaft/skill");
  assert.equal(pageUrl("https://deploy-preview-9--stellular-lokum-05d42f.netlify.app/start39?resume=abc"), "https://deploy-preview-9--stellular-lokum-05d42f.netlify.app/start39");
  assert.equal(pageUrl("https://skill-studios.com/weihnachten/danke"), "https://skill-studios.com/weihnachten/danke");
  for (const bad of ["", "kaputt", "javascript:alert(1)", "data:text/html,x"]) assert.equal(pageUrl(bad), "https://skill-studios.com/", bad);
});

test("sendPurchase: event_source_url ohne Schlüssel, Rest unverändert", async () => {
  process.env.META_CAPI_TOKEN = "t".repeat(40);
  delete process.env.META_CAPI_TEST_CODE;
  const sent = [];
  globalThis.fetch = async (url, init) => { if (!String(url).startsWith("https://graph.facebook.com/")) throw new Error("Netz im Test gesperrt: " + url); sent.push(JSON.parse(init.body)); return new Response("{}", { status: 200 }); };
  const { sendPurchase } = await import("../netlify/functions/lib/meta-capi.ts?mit-token");
  const r = await sendPurchase({ eventId: "c-1", value: 59, contentName: "SKILL", sourceUrl: `https://skill-studios.com/mitgliedschaft/skill?resume=${TOK}&laufzeit=12`, email: "test@example.org", phone: "0221 123456" });
  assert.equal(r.sent, true);
  assert.equal(sent.length, 1);
  const ev = sent[0].data[0];
  assert.equal(ev.event_source_url, "https://skill-studios.com/mitgliedschaft/skill");
  assert.equal(JSON.stringify(sent[0]).includes(TOK), false, "Schlüssel nirgends in der Meldung");
  const { trackerId } = await import("../src/lib/trackerId.ts");
  assert.equal(ev.event_id, trackerId("c-1"), "pseudonyme Kennung wie im Browser (src/lib/trackerId.ts)");
  assert.equal(ev.custom_data.value, 59);
});

/* Antwort-Ersatz für GET /api/checkout-lead, zählt die Aufrufe */
function server(status, body = {}) {
  const urls = [];
  const get = async (url) => { urls.push(url); if (status === 0) throw new Error("offline"); return { ok: status >= 200 && status < 300, status, json: async () => body }; };
  return { urls, get };
}
const LEAD = { firstName: "Testa", lastName: "Beispiel", email: "testa@example.org", phone: "0221 000000", months: 12 };

test("loadResume: Daten für das Formular, bis es sie gespeichert hat, danach weder ohne noch nach Neuladen", async () => {
  const p = page(`https://skill-studios.com/mitgliedschaft/skill?resume=${TOK}`);
  const m = await fresh();
  m.takeResumeFromUrl();
  const s = server(200, LEAD);
  const d = await m.loadResume("", "/mitgliedschaft/skill", s.get);
  assert.deepEqual(d, { ...LEAD, token: TOK });
  assert.deepEqual(s.urls, [`/api/checkout-lead?token=${TOK}`]);
  assert.equal(await m.loadResume("", "/mitgliedschaft/gym", s.get), null, "andere Seite");
  assert.equal(s.urls.length, 1, "andere Seite fragt nicht beim Server");
  assert.deepEqual(await m.loadResume("", "/mitgliedschaft/skill", s.get), { ...LEAD, token: TOK }, "Formular noch nicht gespeichert (etwa vorher verlassen): nächstes Öffnen holt sie wieder");
  page("https://skill-studios.com/mitgliedschaft/skill", { store: p.store });
  const m2 = await fresh();
  m2.takeResumeFromUrl();
  assert.deepEqual(await m2.loadResume("", "/mitgliedschaft/skill", s.get), { ...LEAD, token: TOK }, "auch nach Neuladen, solange nicht gespeichert");
  assert.equal(s.urls.length, 3);
  m2.forgetResume(); // StartCheckout hat die Daten in seinem eigenen Stand gespeichert
  assert.equal(m2.resumeFor("/mitgliedschaft/skill"), "");
  assert.equal(await m2.loadResume("", "/mitgliedschaft/skill", s.get), null, "gespeichert: gleiches Formular nimmt seinen eigenen Stand");
  page("https://skill-studios.com/mitgliedschaft/skill", { store: p.store });
  const m3 = await fresh();
  m3.takeResumeFromUrl();
  assert.equal(await m3.loadResume("", "/mitgliedschaft/skill", s.get), null, "Neuladen danach: eigener Stand, Schritt 1 kommt nicht noch einmal vom Server");
  assert.equal(s.urls.length, 3);
});

test("loadResume: 404 vergisst den Schlüssel, andere Fehler behalten ihn", async () => {
  const p = page(`https://skill-studios.com/mitgliedschaft/gym?resume=${TOK}`);
  const m = await fresh();
  m.takeResumeFromUrl();
  for (const st of [500, 503, 0]) {
    assert.equal(await m.loadResume("", "/mitgliedschaft/gym", server(st).get), null, String(st));
    assert.equal(m.resumeFor("/mitgliedschaft/gym"), TOK, `nach ${st || "Netzfehler"} noch da`);
  }
  assert.equal(await m.loadResume("", "/mitgliedschaft/gym", server(200, { firstName: "ohne Mail" }).get), null, "ohne E-Mail nichts übernehmen");
  assert.equal(await m.loadResume("", "/mitgliedschaft/gym", server(404).get), null);
  assert.equal(m.resumeFor("/mitgliedschaft/gym"), "");
  assert.equal(p.store.has("skill-resume"), false);
});

test("loadResume: Schlüssel noch in der Adresse (Adresse nicht änderbar) gilt wie bisher, ungültige fragen nicht", async () => {
  page("https://skill-studios.com/mitgliedschaft/skill");
  const m = await fresh();
  const s = server(200, LEAD);
  assert.deepEqual(await m.loadResume(TOK, "/mitgliedschaft/skill", s.get), { ...LEAD, token: TOK });
  m.forgetResume();
  assert.deepEqual(await m.loadResume(TOK, "/mitgliedschaft/skill", s.get), { ...LEAD, token: TOK }, "aus der Adresse auch beim erneuten Öffnen");
  for (const bad of ["", "ABC", "x".repeat(60)]) assert.equal(await m.loadResume(bad, "/mitgliedschaft/skill", s.get), null, bad);
  assert.equal(s.urls.length, 2);
});

test("saveThenForget: erst speichern, dann vergessen, nur den übernommenen Schlüssel, bei Fehler beim Speichern bleibt er", async () => {
  const p = page(`https://skill-studios.com/mitgliedschaft/skill?resume=${TOK}`);
  const m = await fresh();
  m.takeResumeFromUrl();
  const ref = { current: TOK }, order = [];
  /* Speichern scheitert (sessionStorage gesperrt oder voll): Fehler geht an den Aufrufer, Schlüssel und Merker bleiben */
  assert.throws(() => m.saveThenForget(() => { order.push("speichern"); throw new Error("QuotaExceededError"); }, TOK, ref), /QuotaExceededError/);
  assert.equal(m.resumeFor("/mitgliedschaft/skill"), TOK, "nach gescheitertem Speichern noch da");
  assert.equal(ref.current, TOK);
  /* anderer Stand gespeichert (eigener Token): nichts vergessen */
  m.saveThenForget(() => order.push("speichern"), "anderertoken00000000", ref);
  assert.equal(m.resumeFor("/mitgliedschaft/skill"), TOK);
  /* Stand mit den Daten aus dem Link gespeichert: vergessen, und zwar erst nach dem Speichern */
  m.saveThenForget(() => { order.push(m.resumeFor("/mitgliedschaft/skill") ? "speichern, Schlüssel noch da" : "zu früh vergessen"); }, TOK, ref);
  assert.equal(order.at(-1), "speichern, Schlüssel noch da");
  assert.equal(m.resumeFor("/mitgliedschaft/skill"), "");
  assert.equal(p.store.has("skill-resume"), false);
  assert.equal(ref.current, "");
  /* ohne übernommene Daten (Merker leer) vergisst Speichern nichts */
  page(`https://skill-studios.com/mitgliedschaft/gym?resume=${TOK}`);
  const m2 = await fresh();
  m2.takeResumeFromUrl();
  m2.saveThenForget(() => {}, TOK, { current: "" });
  assert.equal(m2.resumeFor("/mitgliedschaft/gym"), TOK);
});

test("keepOwnEntry: Schritt 1 selbst abgeschickt, offener Schlüssel dieser Seite mit anderem Token wird vergessen", async () => {
  page(`https://skill-studios.com/mitgliedschaft/skill?resume=${TOK}`);
  const m = await fresh();
  m.takeResumeFromUrl();
  m.keepOwnEntry("/mitgliedschaft/gym", "neuertoken0000000000");
  assert.equal(m.resumeFor("/mitgliedschaft/skill"), TOK, "andere Seite: bleibt");
  m.keepOwnEntry("/mitgliedschaft/skill", TOK);
  assert.equal(m.resumeFor("/mitgliedschaft/skill"), TOK, "Schritt 1 mit den Daten aus dem Link (etwa bei gesperrtem Speicher): bleibt");
  m.keepOwnEntry("/mitgliedschaft/skill", "neuertoken0000000000");
  assert.equal(m.resumeFor("/mitgliedschaft/skill"), "", "eigene Eingaben mit neuem Token: vergessen");
  m.keepOwnEntry("/mitgliedschaft/skill", "neuertoken0000000000"); // ohne Schlüssel: nichts
});

test("loadResume: erste Abfrage gescheitert, dann Schritt 1 selbst abgeschickt: Rückkehr holt nichts, späte Antwort zählt nicht", async () => {
  const p = page(`https://skill-studios.com/mitgliedschaft/skill?resume=${TOK}`);
  const m = await fresh();
  m.takeResumeFromUrl();
  assert.equal(await m.loadResume("", "/mitgliedschaft/skill", server(503).get), null);
  m.keepOwnEntry("/mitgliedschaft/skill", "neuertoken0000000000");
  const s = server(200, LEAD);
  assert.equal(await m.loadResume("", "/mitgliedschaft/skill", s.get), null, "Rückkehr über einen Link der Seite");
  assert.equal(s.urls.length, 0, "fragt nicht mehr beim Server");
  /* Antwort kommt erst, nachdem Schritt 1 abgeschickt ist (langsames Netz) */
  page(`https://skill-studios.com/mitgliedschaft/skill?resume=${TOK}`, { store: p.store });
  const m2 = await fresh();
  m2.takeResumeFromUrl();
  let release; const gate = new Promise(r => { release = r; });
  const slow = async () => { await gate; return { ok: true, status: 200, json: async () => LEAD }; };
  const pending = m2.loadResume("", "/mitgliedschaft/skill", slow);
  m2.keepOwnEntry("/mitgliedschaft/skill", "neuertoken0000000000");
  release();
  assert.equal(await pending, null, "eigene Eingaben gelten, die späte Antwort nicht");
  /* ohne eigene Eingaben kommt dieselbe späte Antwort an */
  page(`https://skill-studios.com/mitgliedschaft/skill?resume=${TOK}`, { store: p.store });
  const m3 = await fresh();
  m3.takeResumeFromUrl();
  let release3; const gate3 = new Promise(r => { release3 = r; });
  const pending3 = m3.loadResume("", "/mitgliedschaft/skill", async () => { await gate3; return { ok: true, status: 200, json: async () => LEAD }; });
  release3();
  assert.deepEqual(await pending3, { ...LEAD, token: TOK });
});

test("Verdrahtung: Adresse zuerst geräumt, Formular nutzt loadResume, Kauf vergisst den Schlüssel, Referrer nur mit Domain", async () => {
  const { readFile } = await import("node:fs/promises");
  const src = (f) => readFile(new URL(`../${f}`, import.meta.url), "utf8");
  /* Räumung im ersten Import von src/main.tsx (src/lib/cleanAddress.ts): läuft vor allen anderen Modulen, vor initGads() und vor dem Rendern */
  const main = (await src("src/main.tsx")).split("\n");
  const at = (re) => main.findIndex(l => re.test(l));
  const take = at(/^import "\.\/lib\/cleanAddress";/), gads = at(/initGads\(\);/), render = at(/(hydrateRoot|createRoot)\(/);
  assert.equal(take, at(/^import /), "src/main.tsx importiert src/lib/cleanAddress.ts als Erstes");
  assert.ok(gads > take && render > take, "Räumung vor initGads() und vor dem Rendern");
  assert.match(await src("src/lib/cleanAddress.ts"), /^\s*takeResumeFromUrl\(\);$/m, "src/lib/cleanAddress.ts ruft takeResumeFromUrl() auf");
  const hook = await src("src/lib/useResume.ts");
  assert.match(hook, /loadResume\(fromUrl, window\.location\.pathname\)/);
  assert.doesNotMatch(hook, /forgetResume|markResumeUsed/, "der Hook vergisst nichts, das macht das Formular nach dem Speichern");
  const form = await src("src/components/StartCheckout.tsx");
  assert.ok((form.match(/forgetResume\(\);/g) || []).length >= 2, "Abschluss und Testabschluss vergessen den Schlüssel");
  assert.match(form, /resumeKeyRef\.current = resume\.token;/, "übernommene Daten merken sich ihren Schlüssel");
  assert.match(form, /^\s*try \{ saveThenForget\(\(\) => sessionStorage\.setItem\(KEY, [^\n]*\), token, resumeKeyRef\); \} catch \{\}$/m,
    "eigener Stand wird über saveThenForget gespeichert: vergessen erst nach dem Speichern und nur den übernommenen Schlüssel");
  assert.equal((form.match(/sessionStorage\.setItem\(KEY,/g) || []).length, 1, "kein zweiter Speicherweg am Vergessen vorbei");
  const eff = form.slice(form.indexOf("resumeKeyRef.current = resume.token;"));
  assert.match(eff.slice(0, eff.indexOf("}, [resume]);")), /setSessionSource\([^\n]*\);\n(?:[^\n]*\n){0,3}\s*landingSource\(false, true\); landingSource\(true, true\);/,
    "Quelle aus Schritt 1 gleich im Tab sichern, nach Neuladen gibt es keine zweite Abfrage");
  assert.match(form, /const tok = token \|\| newToken\(\); setToken\(tok\);\n(?:[^\n]*\n){0,2}\s*if \(!isPos\) keepOwnEntry\(window\.location\.pathname, tok\);/,
    "eigener Schritt 1 vergisst einen offenen Schlüssel mit anderem Token");
  const toml = await src("netlify.toml");
  assert.match(toml, /^\s*Referrer-Policy = "strict-origin"\s*$/m, "interne Seitenwechsel geben nur die Domain weiter");
});
