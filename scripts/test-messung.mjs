/* Test Messung im Browser, ohne Browser und ohne Netz: Google-Tag (src/lib/gads.ts) nur mit Zustimmung zu dem Bannertext, der Google nennt
   (GADS_BANNERSTAND), im Basis-Modus (consent default denied vor allem anderen, vor der Zustimmung kein Skript, kein gtag, keine Warteschlange),
   Widerruf vor dem Laden der Skripte von Meta und OpenAI (nichts aus der Warteschlange geht noch raus), Klick-Kennungen nur an ihre Plattform
   und höchstens 90 Tage (src/lib/events.ts), Schriften in Mails von unserem Server (netlify/functions/lib/notify.ts).
   Die Module bündelt rolldown wie beim Build, import.meta.env mit erfundenen IDs. Jede Seite lädt sie neu (Arbeitsspeicher leer).
   Aufruf: npm run test:messung */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir, access } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "rolldown";

const ROOT = new URL("../", import.meta.url);
const file = (f) => fileURLToPath(new URL(f, ROOT));
const read = (f) => readFile(new URL(f, ROOT), "utf8");
const ENV = { VITE_GADS_ID: "AW-123456789", VITE_GADS_LABEL: "TESTLABEL", VITE_GADS_LABEL_PROBETRAINING: "TESTLABELPT", VITE_OPENAI_PIXEL_ID: "TESTPIXEL", VITE_META_PIXEL_ID: "111122223333444" };
const GTAG = "https://www.googletagmanager.com/gtag/js?id=AW-123456789";
const OAIQ = "https://bzrcdn.openai.com/sdk/oaiq.min.js";
const STAND_RE = /export const GADS_BANNERSTAND(?:: string)? = ("[^"\n]*");/;
const DENIED = { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "denied" };
const GRANTED = { ad_storage: "granted", ad_user_data: "granted", ad_personalization: "granted", analytics_storage: "denied" };
const KEY = "skill-cgn-cookie-consent", VERSION_KEY = "skill-cgn-consent-version";
const TAG = 24 * 3600 * 1000;

/* Bündel der Messung, stand: GADS_BANNERSTAND für diesen Test (null: wie im Code) */
const bundles = new Map();
function bundle(stand = null) {
  const key = String(stand);
  if (!bundles.has(key)) bundles.set(key, build({
    input: "messung-einstieg",
    platform: "browser",
    write: false,
    logLevel: "silent",
    output: { format: "esm" },
    plugins: [{
      name: "messung",
      resolveId: (id) => (id === "messung-einstieg" ? "\0messung-einstieg" : null),
      load(id) {
        if (id !== "\0messung-einstieg") return null;
        return ["gads", "pixel", "oaiq", "events", "urlSecrets"].map(m => `export * as ${m} from ${JSON.stringify(file(`src/lib/${m}.ts`))};`).join("\n");
      },
      transform(code, id) {
        if (!id.startsWith(file("src/"))) return null;
        let c = code.split("import.meta.env").join(`(${JSON.stringify(ENV)})`);
        if (stand !== null && id === file("src/lib/gads.ts")) {
          assert.match(c, STAND_RE, "Schalter GADS_BANNERSTAND in src/lib/gads.ts nicht gefunden");
          c = c.replace(STAND_RE, `export const GADS_BANNERSTAND: string = ${JSON.stringify(stand)};`);
        }
        return { code: c };
      },
    }],
  }).then(out => out.output[0].code));
  return bundles.get(key);
}
let seq = 0;
const app = async (stand = null) => import("data:text/javascript;base64," + Buffer.from(`${await bundle(stand)}\n// Seite ${++seq}`).toString("base64"));

/* Browser-Ersatz für eine Seite: Adresse und Verlauf, localStorage und sessionStorage (Startwerte), Cookies, eingefügte Skripte */
class Speicher {
  constructor(init = {}) { this.m = new Map(Object.entries(init)); }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { this.m.set(k, String(v)); }
  removeItem(k) { this.m.delete(k); }
  get length() { return this.m.size; }
}
function browser(href, { local = {}, session = {} } = {}) {
  let url = new URL(href);
  const skripte = [];
  const win = new EventTarget();
  Object.defineProperty(win, "location", { get: () => ({ href: url.href, pathname: url.pathname, search: url.search, hash: url.hash, hostname: url.hostname, host: url.host, origin: url.origin, protocol: url.protocol }) });
  win.history = { state: null, replaceState: (_s, _t, to) => { url = new URL(to, url.href); } };
  win.localStorage = new Speicher(local);
  win.sessionStorage = new Speicher(session);
  win.setTimeout = setTimeout; win.clearTimeout = clearTimeout;
  const kekse = new Map();
  const erstes = { parentNode: { insertBefore: (el) => { skripte.push(el.src); return el; } } };
  const doc = {
    referrer: "", title: "Seite",
    get cookie() { return [...kekse].map(([k, v]) => `${k}=${v}`).join("; "); },
    set cookie(s) { const [kv, ...rest] = String(s).split(";"); const i = kv.indexOf("="); const k = kv.slice(0, i).trim(); if (/max-age=0/i.test(rest.join(";"))) kekse.delete(k); else kekse.set(k, kv.slice(i + 1)); },
    createElement: () => ({ async: false, src: "" }),
    head: { appendChild: (el) => { skripte.push(el.src); return el; }, querySelector: () => null },
    getElementsByTagName: (t) => (t === "script" ? [erstes] : []),
  };
  for (const [k, get] of Object.entries({ window: () => win, document: () => doc, localStorage: () => win.localStorage, sessionStorage: () => win.sessionStorage, location: () => win.location }))
    Object.defineProperty(globalThis, k, { get, configurable: true });
  return { win, skripte, local: win.localStorage.m, session: win.sessionStorage.m, get href() { return url.href; } };
}
/* Warteschlangen als Listen: Google (dataLayer), Meta (fbq.queue vor fbevents.js), OpenAI (oaiq.q vor oaiq.min.js) */
const google = (w) => (w.dataLayer || []).map(a => Array.from(a));
const meta = (w) => (w.fbq?.queue || []).map(a => Array.from(a));
const openai = (w) => (w.oaiq?.q || []).map(a => Array.from(a));
const ohneJs = (l) => l.map(a => (a[0] === "js" ? ["js"] : a));

/* Start wie src/main.tsx und src/components/CookieConsent.tsx (Effekt beim Laden) */
function start(m) {
  if (m.urlSecrets.addressClean()) m.gads.initGads();
  if (m.pixel.consent() === "accepted") m.pixel.loadPixel();
  m.oaiq.syncOaiq();
}
/* Klick im Banner wie choose in src/components/CookieConsent.tsx (Reihenfolge prüft der erste Test) */
function klick(m, wahl) { m.pixel.setConsent(wahl); m.oaiq.markConsentVersion(); m.oaiq.syncOaiq(); m.gads.syncGads(); }
const zustimmung = (version = "3") => ({ [KEY]: "accepted", [VERSION_KEY]: version });

const ohneKommentare = (s) => s.replace(/\{?\/\*[\s\S]*?\*\/\}?/g, "").replace(/(^|[^:"'])\/\/.*$/gm, "$1");

test("Bannerklick in derselben Reihenfolge wie im Test, Google nur mit dem Bannertext, der Google Ads nennt", async () => {
  const banner = await read("src/components/CookieConsent.tsx");
  assert.match(banner, /const choose = \(next: Choice\) => \{ setConsent\(next\); markConsentVersion\(\); syncOaiq\(\); syncGads\(\);/);
  const stand = JSON.parse((await read("src/lib/gads.ts")).match(STAND_RE)[1]);
  const version = (await read("src/lib/oaiq.ts")).match(/export const CONSENT_VERSION = "([^"]*)";/)[1];
  if (stand === "") return; // aus: Das Tag lädt nie (nächster Test)
  assert.equal(stand, version, "GADS_BANNERSTAND ist der aktuelle Stand des Bannertextes (CONSENT_VERSION in src/lib/oaiq.ts)");
  assert.match(ohneKommentare(banner), /Google Ads/, "Bannertext nennt Google Ads");
  assert.match(ohneKommentare(await read("src/pages/Datenschutz.tsx")), /Google Ads/, "Datenschutzerklärung hat einen Abschnitt zu Google Ads");
});

test("Google aus, solange GADS_BANNERSTAND leer ist: kein Tag, kein gtag, keine Warteschlange, auch mit Zustimmung zum aktuellen Text", async () => {
  const stand = JSON.parse((await read("src/lib/gads.ts")).match(STAND_RE)[1]);
  for (const s of stand === "" ? [null, ""] : [""]) {
    const b = browser("https://skill-studios.com/probetraining?gclid=G1&utm_source=google", { local: zustimmung() });
    const m = await app(s);
    start(m);
    klick(m, "accepted");
    m.gads.syncGads();
    b.win.dispatchEvent(new CustomEvent("skill:consent-changed", { detail: "accepted" }));
    b.win.dispatchEvent(new Event("storage"));
    m.events.trackEvent("cta_probetraining_hero");
    m.gads.gadsPurchase({ value: 39, transactionId: "e_test" });
    assert.equal(m.gads.gadsLead({ email: "a@b.de" }), false);
    assert.deepEqual(b.skripte.filter(u => u.includes("google")), [], "kein Skript von Google");
    assert.equal(b.win.dataLayer, undefined, "keine Warteschlange");
    assert.equal(b.win.gtag, undefined, "kein gtag");
    assert.equal(m.gads.gadsLive(), false);
    assert.equal(m.gads.gadsNeedsConsent(), false, "kein neuer Banner für Google, solange es aus ist");
    assert.ok(b.win.fbq, "Meta lädt mit der Zustimmung wie bisher");
  }
});

test("Google an (Stand 3): ohne Zustimmung, mit Nur notwendige, mit alter Zustimmung, auf dem Studio-Gerät und mit Schlüssel in der Adresse nichts", async () => {
  const fälle = [
    ["keine Wahl", "https://skill-studios.com/probetraining?gclid=G1", {}, null],
    ["Nur notwendige", "https://skill-studios.com/probetraining?gclid=G1", {}, "denied"],
    ["Nur notwendige gespeichert", "https://skill-studios.com/", { [KEY]: "denied", [VERSION_KEY]: "3" }, null],
    ["Zustimmung zum alten Text", "https://skill-studios.com/", zustimmung("2"), null],
    ["Zustimmung ohne Stand", "https://skill-studios.com/", { [KEY]: "accepted" }, null],
    ["Studio-Gerät", "https://skill-studios.com/", { ...zustimmung(), "skill-pos-staff": "" }, "accepted"],
    ["Kassen-Tab", "https://skill-studios.com/vor-ort", zustimmung(), "accepted"],
    ["Schlüssel in der Adresse", "https://skill-studios.com/danke?express=a1b2c3d4e5f6a7b8c9d0", zustimmung(), "accepted"],
    ["Code im Pfad", "https://skill-studios.com/gutschein/QX7KM2PA", zustimmung(), "accepted"],
  ];
  for (const [name, href, local, wahl] of fälle) {
    const b = browser(href, { local });
    const m = await app("3");
    start(m);
    if (wahl) klick(m, wahl);
    m.gads.syncGads();
    m.events.trackEvent("cta_test");
    m.gads.gadsPurchase({ value: 39, transactionId: "e_test" });
    assert.deepEqual(b.skripte.filter(u => u.includes("google")), [], name);
    assert.equal(b.win.dataLayer, undefined, name);
    assert.equal(b.win.gtag, undefined, name);
    assert.equal(m.gads.gadsLive(), false, name);
  }
  /* Alte Zustimmung: Banner kommt neu, nach dem Klick lädt das Tag */
  const b = browser("https://skill-studios.com/", { local: zustimmung("2") });
  const m = await app("3");
  start(m);
  assert.equal(m.gads.gadsNeedsConsent(), true);
  klick(m, "accepted");
  assert.equal(m.gads.gadsNeedsConsent(), false);
  assert.deepEqual(b.skripte.filter(u => u.includes("google")), [GTAG]);
});

test("Google an (Stand 3): erst mit dem Klick auf Marketing akzeptieren, consent default denied vor allem anderen, Seitenadresse ohne fremde Klick-Kennungen", async () => {
  const b = browser("https://skill-studios.com/probetraining?utm_source=google&gclid=G1&fbclid=F1&oppref=O1&msclkid=M1#oben");
  const m = await app("3");
  start(m);
  assert.equal(b.win.dataLayer, undefined, "vor der Wahl nichts");
  assert.equal(b.win.gtag, undefined);
  klick(m, "accepted");
  assert.deepEqual(b.skripte.filter(u => u.includes("google")), [GTAG], "genau ein Tag");
  const ort = { page_location: "https://skill-studios.com/probetraining?utm_source=google&gclid=G1" };
  assert.deepEqual(ohneJs(google(b.win)), [
    ["consent", "default", DENIED],
    ["consent", "update", GRANTED],
    ["js"],
    ["set", ort],
    ["config", "AW-123456789", { allow_enhanced_conversions: false }],
  ]);
  assert.ok(google(b.win)[2][1] instanceof Date);
  assert.equal(m.gads.gadsLive(), true);
  /* Klick-Ereignis: an Google mit gclid und ohne fbclid, an Meta mit fbclid und ohne gclid */
  m.events.trackEvent("cta_probetraining_hero");
  assert.deepEqual(google(b.win).slice(5), [["set", ort], ["event", "cta_probetraining_hero", { utm_source: "google", gclid: "G1" }]]);
  assert.deepEqual(meta(b.win).filter(a => a[0] === "trackCustom"), [["trackCustom", "cta_probetraining_hero", { utm_source: "google", fbclid: "F1" }]]);
  /* Kauf mit pseudonymer Kennung */
  m.gads.gadsPurchase({ value: 39, transactionId: "e_0123456789abcdef" });
  const [cmd, name, { event_callback: bestaetigt, ...params }] = google(b.win).at(-1);
  assert.deepEqual([cmd, name, params], ["event", "conversion", { send_to: "AW-123456789/TESTLABEL", value: 39, currency: "EUR", transaction_id: "e_0123456789abcdef" }]);
  assert.equal(typeof bestaetigt, "function", "event_callback meldet, wann gtag.js den Kauf bestätigt hat");
  /* Zweiter Klick und Neuladen mit gespeicherter Zustimmung: kein zweites Tag in diesem Dokument, im neuen gleich beim Start */
  klick(m, "accepted");
  assert.equal(b.skripte.filter(u => u.includes("google")).length, 1);
  const b2 = browser("https://skill-studios.com/", { local: Object.fromEntries(b.local) });
  const m2 = await app("3");
  start(m2);
  assert.deepEqual(b2.skripte.filter(u => u.includes("google")), [GTAG]);
  assert.deepEqual(ohneJs(google(b2.win)).slice(0, 2), [["consent", "default", DENIED], ["consent", "update", GRANTED]]);
});

test("Google an (Stand 3): Widerruf stoppt das Tag, danach erreicht kein Befehl mehr Google, auch nicht nach neuer Zustimmung", async () => {
  const b = browser("https://skill-studios.com/", { local: zustimmung() });
  const m = await app("3");
  start(m);
  const alt = b.win.dataLayer;
  assert.ok(alt?.length, "geladen");
  klick(m, "denied");
  assert.deepEqual(Array.from(alt.at(-2)), ["set", "ads_data_redaction", true]);
  assert.deepEqual(Array.from(alt.at(-1)), ["consent", "update", DENIED]);
  assert.notEqual(b.win.dataLayer, alt, "neue Warteschlange");
  assert.deepEqual(b.win.dataLayer, []);
  b.win.gtag("event", "conversion", { value: 1 });
  m.events.trackEvent("cta_nach_widerruf");
  assert.deepEqual(b.win.dataLayer, [], "gtag verwirft alles");
  klick(m, "accepted");
  m.gads.gadsPurchase({ value: 39, transactionId: "e_x" });
  assert.deepEqual(b.win.dataLayer, []);
  assert.equal(m.gads.gadsLive(), false);
  assert.equal(b.skripte.filter(u => u.includes("google")).length, 1, "kein zweites Tag");
  /* Studio-Gerät geworden (anderer Tab öffnet /vor-ort): ebenso */
  const b2 = browser("https://skill-studios.com/", { local: zustimmung() });
  const m2 = await app("3");
  start(m2);
  assert.ok(b2.win.dataLayer.length);
  b2.local.set("skill-pos-staff", "");
  b2.win.dispatchEvent(Object.assign(new Event("storage"), { key: "skill-pos-staff" }));
  assert.deepEqual(b2.win.dataLayer, []);
  assert.equal(m2.gads.gadsLive(), false);
});

test("Widerruf, bevor fbevents.js da ist: PageView und andere Meta-Ereignisse aus der Warteschlange, set und init bleiben", async () => {
  const b = browser("https://skill-studios.com/");
  const m = await app();
  start(m);
  klick(m, "accepted");
  m.pixel.track("ViewContent", { content_name: "Probetraining" });
  assert.deepEqual(meta(b.win).map(a => a[0]), ["set", "init", "track", "track"], "Skript noch nicht geladen, alles wartet");
  klick(m, "denied");
  assert.deepEqual(meta(b.win).map(a => a[0] + (a[1] === "revoke" ? " revoke" : "")), ["set", "init", "consent revoke"]);
  /* Erneute Zustimmung im selben Tab: freigeben, ohne alte Ereignisse */
  klick(m, "accepted");
  assert.deepEqual(meta(b.win).filter(a => /^track/.test(a[0])), []);
  assert.deepEqual(meta(b.win).at(-1), ["consent", "grant"]);

  /* Studio-Gerät geworden, bevor fbevents.js da ist */
  const b2 = browser("https://skill-studios.com/", { local: zustimmung() });
  const m2 = await app();
  start(m2);
  assert.deepEqual(meta(b2.win).filter(a => a[0] === "track").map(a => a[1]), ["PageView"]);
  b2.local.set("skill-pos-staff", "");
  b2.win.dispatchEvent(Object.assign(new Event("storage"), { key: "skill-pos-staff" }));
  assert.deepEqual(meta(b2.win).filter(a => /^track/.test(a[0])), []);
  assert.deepEqual(meta(b2.win).at(-1), ["consent", "revoke"]);

  /* Ist fbevents.js geladen (callMethod), bleibt die Warteschlange des Skripts unberührt */
  const b3 = browser("https://skill-studios.com/", { local: zustimmung() });
  const m3 = await app();
  start(m3);
  const calls = [];
  b3.win.fbq.callMethod = (...a) => calls.push(a);
  const vorher = meta(b3.win);
  klick(m3, "denied");
  assert.deepEqual(meta(b3.win), vorher);
  assert.deepEqual(calls, [["consent", "revoke"]]);
});

test("Widerruf, bevor oaiq.min.js da ist: page_viewed und andere OpenAI-Ereignisse aus der Warteschlange, consent false danach", async () => {
  const b = browser("https://skill-studios.com/probetraining?oppref=O1");
  const m = await app();
  start(m);
  assert.equal(b.win.oaiq, undefined, "ohne Zustimmung nichts");
  klick(m, "accepted");
  assert.deepEqual(b.skripte.filter(u => u.includes("openai")), [OAIQ]);
  assert.deepEqual(openai(b.win).map(a => a[0]), ["consent", "init", "measure"]);
  m.oaiq.oaiqMeasure("lead_created", { type: "customer_action" });
  klick(m, "denied");
  assert.deepEqual(openai(b.win), [["consent", true], ["init", { pixelId: "TESTPIXEL" }], ["consent", false]]);
  /* Erneute Zustimmung: consent true, alte Ereignisse bleiben weg */
  klick(m, "accepted");
  assert.deepEqual(openai(b.win).filter(a => a[0] === "measure"), []);
  assert.deepEqual(openai(b.win).at(-1), ["consent", true]);
});

test("Klick-Kennungen nur an ihre Plattform: fbclid nur an Meta, gclid, wbraid und gbraid nur an Google", async () => {
  const b = browser("https://skill-studios.com/?utm_source=ig&utm_campaign=c1&fbclid=F1&gclid=G1&wbraid=W1&gbraid=B1&msclkid=M1", { local: zustimmung() });
  const m = await app();
  assert.deepEqual(m.events.utmParams("meta"), { utm_source: "ig", utm_campaign: "c1", fbclid: "F1" });
  assert.deepEqual(m.events.utmParams(), m.events.utmParams("meta"), "Standard ist Meta");
  assert.deepEqual(m.events.utmParams("google"), { utm_source: "ig", utm_campaign: "c1", gclid: "G1", wbraid: "W1", gbraid: "B1" });
  const gemerkt = JSON.parse(b.local.get("skill-click-ids"));
  assert.deepEqual(Object.keys(gemerkt).sort(), ["at", "fbclid", "gbraid", "gclid", "utm_campaign", "utm_source", "wbraid"]);
  assert.equal(m.gads.gadsPageLocation("https://skill-studios.com/x?fbclid=F&gclid=G&oppref=O&msclkid=M&ttclid=T&utm_source=s#a"), "https://skill-studios.com/x?gclid=G&utm_source=s");
  /* Kein Aufruf im Code gibt an Google die Kennungen für Meta weiter */
  const dateien = (await readdir(file("src"), { recursive: true })).filter(f => /\.tsx?$/.test(f));
  for (const f of dateien) {
    for (const zeile of (await read(`src/${f}`)).split("\n")) if (/gtag/.test(zeile) && /utmParams\(/.test(zeile)) assert.match(zeile, /utmParams\("google"\)/, f);
  }
});

test("Gemerkter Klick höchstens 90 Tage, Lesen verlängert ihn nicht, ein neuer Klick ersetzt ihn", async () => {
  const jetzt = Date.now();
  const lauf = async (href, gemerkt, plattform = "google") => {
    const b = browser(href, { local: { ...zustimmung(), "skill-click-ids": JSON.stringify(gemerkt) } });
    const m = await app();
    return { p: m.events.utmParams(plattform), gemerkt: b.local.has("skill-click-ids") ? JSON.parse(b.local.get("skill-click-ids")) : null };
  };
  let r = await lauf("https://skill-studios.com/", { gclid: "ALT", fbclid: "ALTF", at: jetzt - 91 * TAG });
  assert.deepEqual(r.p, {}, "abgelaufen");
  assert.equal(r.gemerkt, null, "abgelaufen gelöscht");
  for (const at of [undefined, 0, "x", jetzt + 5 * TAG]) {
    r = await lauf("https://skill-studios.com/", { gclid: "ALT", at });
    assert.deepEqual(r.p, {}, `Zeitpunkt ${at}`);
    assert.equal(r.gemerkt, null, `Zeitpunkt ${at}`);
  }
  const at = jetzt - 10 * TAG;
  r = await lauf("https://skill-studios.com/", { gclid: "ALT", fbclid: "ALTF", utm_source: "google", at });
  assert.deepEqual(r.p, { gclid: "ALT", utm_source: "google" });
  assert.equal(r.gemerkt.at, at, "Lesen verlängert nicht");
  r = await lauf("https://skill-studios.com/?gclid=ALT", { gclid: "ALT", at });
  assert.equal(r.gemerkt.at, at, "derselbe Klick noch einmal in der Adresse verlängert auch nicht");
  r = await lauf("https://skill-studios.com/?fbclid=NEU", { gclid: "ALT", utm_source: "google", at }, "meta");
  assert.deepEqual(r.p, { fbclid: "NEU" });
  assert.ok(r.gemerkt.at >= jetzt, "neuer Zeitpunkt");
  assert.deepEqual(Object.keys(r.gemerkt).sort(), ["at", "fbclid"], "neuer Klick ersetzt den alten ganz");
  /* Ohne Zustimmung wird nichts gelesen und nichts geschrieben */
  const b = browser("https://skill-studios.com/?gclid=G1", { local: { "skill-click-ids": JSON.stringify({ gclid: "ALT", at }) } });
  const m = await app();
  assert.deepEqual(m.events.utmParams("google"), { gclid: "G1" });
  assert.deepEqual(JSON.parse(b.local.get("skill-click-ids")), { gclid: "ALT", at });
});

test("Mails laden Schriften von unserem Server, nie von Google", async () => {
  const out = await build({ input: file("netlify/functions/lib/notify.ts"), platform: "node", write: false, logLevel: "silent", output: { format: "esm" } });
  const notify = await import("data:text/javascript;base64," + Buffer.from(out.output[0].code).toString("base64"));
  const html = notify.wrap("<p>Hallo</p>", "Vorschau");
  assert.doesNotMatch(html, /fonts\.googleapis|fonts\.gstatic|googleapis\.com|gstatic\.com/);
  const schriften = [...html.matchAll(/url\(([^)]+)\)/g)].map(x => x[1]);
  assert.equal(schriften.length, 4);
  for (const u of schriften) {
    const p = new URL(u);
    assert.equal(p.origin, new URL(process.env.URL || "https://skill-studios.com").origin, u);
    assert.match(p.pathname, /^\/fonts\/[\w-]+\.woff2$/, u);
    await access(file("public" + p.pathname));
  }
  const toml = await read("netlify.toml");
  assert.match(toml, /for = "\/fonts\/\*"[\s\S]*?Access-Control-Allow-Origin = "\*"/, "Schriften auch für Mail-Programme abrufbar");
  /* Keine Function und kein Mail-Baustein bindet Google Fonts ein */
  for (const f of (await readdir(file("netlify/functions"), { recursive: true })).filter(f => /\.m?ts$/.test(f)))
    assert.doesNotMatch(await read(`netlify/functions/${f}`), /fonts\.googleapis|fonts\.gstatic/, f);
});
