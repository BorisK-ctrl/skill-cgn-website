/* Test werbefreie Seiten (AD_FREE_PATHS und adFreePath in src/lib/pixel.ts, Seitenwechsel in src/lib/adFree.ts, Boris 20.12.2026): Auf
   /weihnachten, /kuendigung, /kursplan, /challenge/hub, /challenge/danke und /challenge/coach laden Meta-Pixel, Google-Tag und OpenAI-Pixel
   nicht, auch mit Zustimmung, und kein Befehl und kein Ereignis geht raus. Ein Klick in der App dorthin mit schon geladenem Skript lädt die
   Seite ganz neu (als reload, Werte aus Links und handOver bleiben), zurück auf einer normalen Seite laden die Skripte wie beim Laden. Alle
   anderen Seiten wie bisher. Ohne Browser und ohne Netz: Die Module bündelt rolldown wie beim Build, import.meta.env mit erfundenen IDs,
   jede Seite lädt sie neu. Aufruf: npm run test:werbefrei */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "rolldown";

const ROOT = new URL("../", import.meta.url);
const file = (f) => fileURLToPath(new URL(f, ROOT));
const read = (f) => readFile(new URL(f, ROOT), "utf8");
const ENV = { VITE_GADS_ID: "AW-123456789", VITE_GADS_LABEL: "TESTLABEL", VITE_GADS_LABEL_PROBETRAINING: "TESTLABELPT", VITE_OPENAI_PIXEL_ID: "TESTPIXEL", VITE_META_PIXEL_ID: "111122223333444" };
const META_JS = "https://connect.facebook.net/en_US/fbevents.js", OAIQ_JS = "https://bzrcdn.openai.com/sdk/oaiq.min.js", GTAG_JS = "https://www.googletagmanager.com/gtag/js?id=AW-123456789";
const KEY = "skill-cgn-cookie-consent", VERSION_KEY = "skill-cgn-consent-version";
const FREI = ["/weihnachten", "/kuendigung", "/kursplan", "/challenge/hub", "/challenge/danke", "/challenge/coach"];
const NORMAL = ["/", "/probetraining", "/weihnachten/danke", "/kuendigung-bestaetigt", "/challenge", "/challenge/teilnahmebedingungen", "/mitgliedschaft"];

let code = null;
async function bundle() {
  if (code) return code;
  const out = await build({
    input: "werbefrei-einstieg", platform: "browser", write: false, logLevel: "silent", output: { format: "esm" },
    plugins: [{
      name: "werbefrei",
      resolveId: (id) => (id === "werbefrei-einstieg" ? "\0werbefrei-einstieg" : null),
      load(id) {
        if (id !== "\0werbefrei-einstieg") return null;
        return ["gads", "pixel", "oaiq", "events", "urlSecrets", "adFree"].map(m => `export * as ${m} from ${JSON.stringify(file(`src/lib/${m}.ts`))};`).join("\n");
      },
      transform(c, id) { return id.startsWith(file("src/")) ? { code: c.split("import.meta.env").join(`(${JSON.stringify(ENV)})`) } : null; },
    }],
  });
  return (code = out.output[0].code);
}
let seq = 0;
const app = async () => import("data:text/javascript;base64," + Buffer.from(`${await bundle()}\n// Seite ${++seq}`).toString("base64"));

class Speicher {
  constructor(init = {}) { this.m = new Map(Object.entries(init)); }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { this.m.set(k, String(v)); }
  removeItem(k) { this.m.delete(k); }
  get length() { return this.m.size; }
}
/* Browser-Ersatz für eine Seite: Adresse und Verlauf (pushState, replaceState), Neuladen und assign als Mitschrift, Speicher, Cookies,
   eingefügte Skripte, Art des Ladens (navigate, reload) für src/lib/urlSecrets.ts */
function browser(href, { local = {}, session = {}, nav = "navigate" } = {}) {
  let url = new URL(href);
  const skripte = [], pushes = [], reloads = [], assigns = [];
  const win = new EventTarget();
  const loc = {
    get href() { return url.href; }, get pathname() { return url.pathname; }, get search() { return url.search; }, get hash() { return url.hash; },
    get hostname() { return url.hostname; }, get host() { return url.host; }, get origin() { return url.origin; }, get protocol() { return url.protocol; },
    reload: () => { reloads.push(url.pathname + url.search + url.hash); }, assign: (to) => { assigns.push(String(to)); },
  };
  Object.defineProperty(win, "location", { get: () => loc });
  win.history = { state: null, replaceState: (_s, _t, to) => { url = new URL(to, url.href); }, pushState: (_s, _t, to) => { url = new URL(to, url.href); pushes.push(url.pathname + url.search + url.hash); } };
  win.localStorage = local instanceof Speicher ? local : new Speicher(local);
  win.sessionStorage = session instanceof Speicher ? session : new Speicher(session);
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
  const perf = { getEntriesByType: (t) => (t === "navigation" ? [{ type: nav }] : []), now: () => Date.now() };
  for (const [k, get] of Object.entries({ window: () => win, document: () => doc, localStorage: () => win.localStorage, sessionStorage: () => win.sessionStorage, location: () => loc, performance: () => perf }))
    Object.defineProperty(globalThis, k, { get, configurable: true });
  return { win, skripte, pushes, reloads, assigns, local: win.localStorage, session: win.sessionStorage, get path() { return url.pathname; }, get href() { return url.href; } };
}
/* Start wie src/main.tsx (cleanAddress zuerst, dann Google) und src/components/CookieConsent.tsx (Effekt beim Laden) */
function start(m) {
  m.urlSecrets.takeSecretsFromUrl();
  if (m.urlSecrets.addressClean()) m.gads.initGads();
  if (m.pixel.consent() === "accepted") m.pixel.loadPixel();
  m.oaiq.syncOaiq();
}
/* Klick im Banner wie choose in src/components/CookieConsent.tsx */
function klick(m, wahl) { m.pixel.setConsent(wahl); m.oaiq.markConsentVersion(); m.oaiq.syncOaiq(); m.gads.syncGads(); }
const zustimmung = () => ({ [KEY]: "accepted", [VERSION_KEY]: "3" });
const nichtsGeladen = (b, wo) => {
  assert.deepEqual(b.skripte, [], `${wo}: kein Skript von Meta, Google oder OpenAI`);
  for (const g of ["fbq", "oaiq", "gtag", "dataLayer"]) assert.equal(b.win[g], undefined, `${wo}: kein ${g}`);
};
/* Klick auf einen Link wie im Browser: Ziel mit closest, Mitschrift von preventDefault und stopImmediatePropagation */
function linkKlick(href, extra = {}, attrs = {}) {
  const a = { href: new URL(href, window.location.href).href, getAttribute: (n) => attrs[n] ?? null, hasAttribute: (n) => n in attrs };
  const e = { button: 0, defaultPrevented: false, target: { closest: (s) => (s === "a[href]" ? a : null) }, prevented: false, stopped: false,
    preventDefault() { this.prevented = true; }, stopImmediatePropagation() { this.stopped = true; }, ...extra };
  return e;
}

test("Werbefreie Seiten: mit Zustimmung zum aktuellen Bannertext lädt nichts, kein Befehl und kein Ereignis, auch nicht nach Klick oder aus einem anderen Tab", async () => {
  for (const p of [...FREI, "/weihnachten/", "/Kursplan", "/CHALLENGE/HUB/"]) {
    const b = browser("https://skill-studios.com" + p, { local: zustimmung() });
    const m = await app();
    assert.equal(m.pixel.adFreePath(), true, p);
    start(m);
    klick(m, "accepted");
    b.win.dispatchEvent(new CustomEvent("skill:consent-changed", { detail: "accepted" }));
    b.win.dispatchEvent(new Event("storage"));
    m.pixel.track("PageView"); m.pixel.trackCustom("x"); m.pixel.trackOnce("k", "Lead"); m.pixel.trackCustomOnce("k2", "y");
    let sent = false; const stop = m.pixel.afterConsent(() => { sent = true; });
    m.events.trackEvent("cta_test");
    assert.equal(m.oaiq.oaiqMeasure("lead_created", { type: "customer_action" }), false);
    assert.equal(m.oaiq.oaiqPageView(p), false);
    let oaiqSent = false; const stop2 = m.oaiq.oaiqAfterConsent(() => { oaiqSent = true; });
    m.gads.gadsPurchase({ value: 290, transactionId: "e_test_" + p })();
    assert.equal(m.gads.gadsLead({ email: "a@example.com" }), false);
    await new Promise(r => setTimeout(r, 700));
    stop(); stop2();
    nichtsGeladen(b, p);
    assert.equal(sent || oaiqSent, false, `${p}: afterConsent und oaiqAfterConsent senden nicht`);
    assert.equal(b.local.getItem(KEY), "accepted", `${p}: die Wahl ist trotzdem gespeichert`);
    assert.equal(m.pixel.consentForServer(), "accepted", `${p}: an den Server geht die Wahl unverändert`);
  }
});

test("Alle anderen Seiten wie bisher: mit Zustimmung laden Meta, OpenAI und Google, mit erstem PageView und page_viewed", async () => {
  for (const p of NORMAL) {
    const b = browser("https://skill-studios.com" + p, { local: zustimmung() });
    const m = await app();
    assert.equal(m.pixel.adFreePath(), false, p);
    start(m);
    assert.deepEqual(b.skripte.sort(), [GTAG_JS, META_JS, OAIQ_JS].sort(), `${p}: alle drei Skripte`);
    assert.ok(b.win.fbq.queue.some(a => a[0] === "track" && a[1] === "PageView"), `${p}: PageView`);
    assert.ok(b.win.oaiq.q.some(a => a[0] === "measure" && a[1] === "page_viewed"), `${p}: page_viewed`);
    assert.equal(m.adFree.adScriptsLoaded(), true);
  }
});

test("Klick in der App auf eine werbefreie Seite mit geladenem Skript: abgefangen vor dem Router und ganz neu geladen, mit Query und Sprungmarke", async () => {
  const b = browser("https://skill-studios.com/", { local: zustimmung() });
  const m = await app();
  start(m);
  assert.equal(m.adFree.adScriptsLoaded(), true);
  const e = linkKlick("/kursplan?tag=2#termin");
  assert.equal(m.adFree.onAdFreeClick(e), true);
  assert.deepEqual([e.prevented, e.stopped], [true, true], "Router bekommt den Klick nicht");
  assert.deepEqual(b.pushes, ["/kursplan?tag=2#termin"]); assert.deepEqual(b.reloads, ["/kursplan?tag=2#termin"], "als reload, nicht als neuer Aufruf");
  for (const [href, extra, attrs, why] of [
    ["/kursplan", { ctrlKey: true }, {}, "Strg-Klick öffnet einen neuen Tab"], ["/kursplan", { metaKey: true }, {}, "Cmd-Klick"], ["/kursplan", { button: 1 }, {}, "mittlere Taste"],
    ["/kursplan", {}, { target: "_blank" }, "neuer Tab"], ["/kursplan", {}, { download: "" }, "Download"], ["https://example.com/kursplan", {}, {}, "fremde Domain"],
    ["/probetraining", {}, {}, "normale Seite"], ["/weihnachten/danke", {}, {}, "Dankeseite misst weiter"], ["/kuendigung-bestaetigt", {}, {}, "Bestätigung misst weiter"],
  ]) {
    const x = linkKlick(href, extra, attrs);
    assert.equal(m.adFree.onAdFreeClick(x), false, why); assert.equal(x.prevented, false, why);
  }
  assert.equal(b.reloads.length, 1, "nur der eine Klick lädt neu");
  assert.equal(m.adFree.onAdFreeClick({ ...linkKlick("/kursplan"), target: { closest: () => null } }), false, "kein Link");
});

test("Ohne geladenes Skript wechselt der Router wie bisher, auch eine fremde Erweiterung mit window.dataLayer löst kein Neuladen aus", async () => {
  const b = browser("https://skill-studios.com/");
  const m = await app();
  start(m);
  b.win.dataLayer = []; b.win.fbq = () => {};
  assert.equal(m.adFree.adScriptsLoaded(), false, "nur die eigenen Merker der Lader zählen");
  const e = linkKlick("/challenge/hub");
  assert.equal(m.adFree.onAdFreeClick(e), false); assert.equal(e.prevented, false); assert.deepEqual(b.reloads, []);
});

test("Zurück von einer werbefreien Seite auf eine normale: Skripte laden wie beim Laden der Seite, erster PageView und page_viewed dort", async () => {
  const b = browser("https://skill-studios.com/kursplan", { local: zustimmung() });
  const m = await app();
  start(m);
  nichtsGeladen(b, "/kursplan");
  m.adFree.resumeAds();
  nichtsGeladen(b, "resumeAds auf der werbefreien Seite selbst");
  b.win.history.pushState(null, "", "/");
  m.adFree.resumeAds();
  assert.deepEqual(b.skripte.sort(), [GTAG_JS, META_JS, OAIQ_JS].sort());
  assert.deepEqual(b.win.fbq.queue.filter(a => a[0] === "track").map(a => a[1]), ["PageView"], "genau ein PageView");
  const pv = b.win.oaiq.q.filter(a => a[0] === "measure");
  assert.deepEqual(pv.map(a => [a[1], a[2].contents[0].id]), [["page_viewed", "/"]], "page_viewed für die neue Seite");
  assert.equal(m.oaiq.oaiqPageView("/"), false, "derselbe Pfad zählt nur einmal (Seitenwechsel in src/App.tsx)");
  assert.ok(b.win.dataLayer.some(a => a[0] === "config"), "Google config wie beim Laden");
  const n = b.skripte.length; m.adFree.resumeAds();
  assert.equal(b.skripte.length, n, "zweiter Aufruf lädt nichts doppelt");
});

test("Marketing akzeptieren auf einer werbefreien Seite: Wahl gespeichert, geladen wird erst auf der nächsten normalen Seite", async () => {
  const b = browser("https://skill-studios.com/challenge/hub");
  const m = await app();
  start(m);
  klick(m, "accepted");
  assert.equal(b.local.getItem(KEY), "accepted"); assert.equal(b.local.getItem(VERSION_KEY), "3");
  nichtsGeladen(b, "/challenge/hub nach Zustimmung");
  b.win.history.pushState(null, "", "/challenge");
  m.adFree.resumeAds();
  assert.deepEqual(b.skripte.sort(), [GTAG_JS, META_JS, OAIQ_JS].sort());
});

test("Studio-Gerät, Widerruf und Nur notwendige bleiben wie bisher: auch zurück auf einer normalen Seite lädt dann nichts", async () => {
  for (const [local, wo] of [[{ ...zustimmung(), "skill-pos-staff": "" }, "Studio-Gerät"], [{ [KEY]: "denied", [VERSION_KEY]: "3" }, "Nur notwendige"], [{}, "ohne Wahl"]]) {
    const b = browser("https://skill-studios.com/kuendigung", { local });
    const m = await app();
    start(m);
    b.win.history.pushState(null, "", "/");
    m.adFree.resumeAds();
    nichtsGeladen(b, wo);
  }
});

test("Neuladen als reload behält den Wert aus dem persönlichen Link, ein neuer Aufruf hätte ihn vergessen, und die Adresse bleibt ohne Geheimnis", async () => {
  const session = new Speicher();
  let b = browser("https://skill-studios.com/challenge/hub?t=GEHEIMER-ZUGANG", { session });
  let m = await app();
  start(m);
  assert.equal(b.href, "https://skill-studios.com/challenge/hub", "Schlüssel beim Laden aus der Adresse");
  assert.equal(m.urlSecrets.linkValue("t"), "GEHEIMER-ZUGANG");
  /* Wechsel zur Startseite in der App, dort Zustimmung, dann zurück per Link: reloadAt legt den Eintrag an und lädt als reload */
  b = browser("https://skill-studios.com/challenge/hub", { session, nav: "reload" });
  m = await app();
  start(m);
  assert.equal(m.urlSecrets.linkValue("t"), "GEHEIMER-ZUGANG", "reload: der Hub kennt den Zugang weiter");
  assert.equal(b.href.includes("GEHEIM"), false);
  b = browser("https://skill-studios.com/challenge/hub", { session, nav: "navigate" });
  m = await app();
  start(m);
  assert.equal(m.urlSecrets.linkValue("t"), "", "zum Vergleich: ein neuer Aufruf vergisst ihn, deshalb lädt reloadAt als reload");
});

test("Einbau: Liste an einer Stelle, Prüfung in jedem Lader und jeder Ereignis-Funktion, Sicherheitsnetz in App.tsx, Klick-Wächter in main.tsx", async () => {
  const pixel = await read("src/lib/pixel.ts"), oaiq = await read("src/lib/oaiq.ts"), gads = await read("src/lib/gads.ts"), events = await read("src/lib/events.ts");
  assert.match(pixel, /export const AD_FREE_PATHS = \["\/weihnachten", "\/kuendigung", "\/kursplan", "\/challenge\/hub", "\/challenge\/danke", "\/challenge\/coach"\] as const;/);
  assert.match(pixel, /export function loadPixel\(\) \{\n[^\n]*\n  if \(adFreePath\(\)\) return;/, "loadPixel prüft zuerst");
  assert.match(pixel, /const allowed = \(\) => marketingAllowed\(\) && !testModeSilent\(\) && !adFreePath\(\);/, "track, trackCustom, trackOnce, trackCustomOnce");
  assert.match(pixel, /if \(stopped \|\| !marketingAllowed\(\) \|\| adFreePath\(\)\) return;/, "afterConsent");
  assert.match(oaiq, /export function syncOaiq\(\) \{\n[^\n]*\n[^\n]*\n  if \(adFreePath\(\)\) return;/, "syncOaiq");
  assert.match(oaiq, /export function oaiqReady\(\) \{ return [^\n]*&& !adFreePath\(\); \}/, "oaiqMeasure, page_viewed, oaiqAfterConsent");
  assert.match(gads, /function gadsConsent\(\) \{ return [^\n]*&& !adFreePath\(\); \}/, "loadGads, gadsLive, syncGads");
  assert.match(gads, /if \(stopped \|\| convMemo\.has\(key\) \|\| testModeSilent\(\) \|\| adFreePath\(\)\) return "never";/, "keine Conversion, auch nicht später");
  assert.match(events, /if \(typeof window === "undefined" \|\| testModeSilent\(\) \|\| !marketingAllowed\(\) \|\| adFreePath\(\)\) return;/, "trackEvent");
  const appSrc = await read("src/App.tsx"), main = await read("src/main.tsx");
  assert.match(appSrc, /useBeforePaint\(\(\) => \{ if \(adFreePath\(pathname\) && adScriptsLoaded\(\)\) reloadAt\(\); \}, \[pathname\]\);/);
  assert.match(await read("src/lib/adFree.ts"), /reloadAt\(u\.pathname \+ u\.search \+ u\.hash\);/, "Klick lädt das Ziel als reload");
  assert.match(appSrc, /if \(adFreePath\(pathname\)\) return;\n[^\n]*\n[^\n]*\n    const metaBefore = typeof window !== "undefined" && !!window\.fbq;\n    if \(adFreePath\(from\)\) resumeAds\(\);\n    if \(metaBefore\) track\("PageView"\);\n    oaiqPageView\(pathname\);/);
  assert.match(main, /^(\/\*[\s\S]*?\*\/\n)?import "\.\/lib\/cleanAddress";/, "cleanAddress bleibt der erste Import");
  assert.match(main, /\nguardAdFreeLinks\(\);/);
  assert.match(await read("CLAUDE.md"), /Werbefreie Seiten/);
  assert.match(await read("package.json"), /"test:werbefrei": "node --no-warnings --test scripts\/test-werbefrei\.mjs"/);
});
