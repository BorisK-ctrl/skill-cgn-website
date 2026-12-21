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
/* Browser-Ersatz für eine Seite: Adresse und Verlauf (pushState, replaceState), Neuladen, assign und Scrollen als Mitschrift (ops in der
   Reihenfolge), Speicher, Cookies, eingefügte Skripte, Art des Ladens (navigate, reload) für src/lib/urlSecrets.ts. blocked: "local",
   "session" oder true (beide) wirft beim Zugriff wie ein Browser mit gesperrten Website-Daten. */
function browser(href, { local = {}, session = {}, nav = "navigate", referrer = "", blocked = false } = {}) {
  let url = new URL(href);
  const skripte = [], pushes = [], reloads = [], assigns = [], ops = [];
  const win = new EventTarget();
  const loc = {
    get href() { return url.href; }, get pathname() { return url.pathname; }, get search() { return url.search; }, get hash() { return url.hash; },
    get hostname() { return url.hostname; }, get host() { return url.host; }, get origin() { return url.origin; }, get protocol() { return url.protocol; },
    reload: () => { reloads.push(url.pathname + url.search + url.hash); ops.push("reload " + url.pathname + url.search + url.hash); }, assign: (to) => { assigns.push(String(to)); ops.push("assign " + to); },
  };
  Object.defineProperty(win, "location", { get: () => loc });
  win.history = { state: null, replaceState: (_s, _t, to) => { url = new URL(to, url.href); }, pushState: (_s, _t, to) => { url = new URL(to, url.href); pushes.push(url.pathname + url.search + url.hash); ops.push("push " + url.pathname + url.search + url.hash); } };
  const lokal = local instanceof Speicher ? local : new Speicher(local), sitzung = session instanceof Speicher ? session : new Speicher(session);
  const gesperrt = () => { throw new Error("SecurityError: The operation is insecure."); };
  Object.defineProperty(win, "localStorage", { get: () => (blocked === true || blocked === "local" ? gesperrt() : lokal) });
  Object.defineProperty(win, "sessionStorage", { get: () => (blocked === true || blocked === "session" ? gesperrt() : sitzung) });
  win.setTimeout = setTimeout; win.clearTimeout = clearTimeout;
  win.scrollTo = (x, y) => { ops.push(`scroll ${x},${y}`); };
  const kekse = new Map();
  const erstes = { parentNode: { insertBefore: (el) => { skripte.push(el.src); return el; } } };
  const doc = {
    referrer, title: "Seite", documentElement: { style: {} },
    get cookie() { return [...kekse].map(([k, v]) => `${k}=${v}`).join("; "); },
    set cookie(s) { const [kv, ...rest] = String(s).split(";"); const i = kv.indexOf("="); const k = kv.slice(0, i).trim(); if (/max-age=0/i.test(rest.join(";"))) kekse.delete(k); else kekse.set(k, kv.slice(i + 1)); },
    createElement: () => ({ async: false, src: "" }),
    head: { appendChild: (el) => { skripte.push(el.src); return el; }, querySelector: () => null },
    getElementsByTagName: (t) => (t === "script" ? [erstes] : []),
  };
  const perf = { getEntriesByType: (t) => (t === "navigation" ? [{ type: nav }] : []), now: () => Date.now() };
  /* Stil anwenden (getComputedStyle) als Schritt in ops: Erst danach scrollt der Browser ohne scroll-behavior smooth */
  const computed = (el) => { ops.push("stil " + (el?.style?.scrollBehavior || "")); return { scrollBehavior: el?.style?.scrollBehavior || "smooth" }; };
  for (const [k, get] of Object.entries({ window: () => win, document: () => doc, localStorage: () => win.localStorage, sessionStorage: () => win.sessionStorage, location: () => loc, performance: () => perf, getComputedStyle: () => computed }))
    Object.defineProperty(globalThis, k, { get, configurable: true });
  return { win, doc, skripte, pushes, reloads, assigns, ops, local: lokal, session: sitzung, get path() { return url.pathname; }, get href() { return url.href; } };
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

test("Schreibweisen wie im Router: dekodiert je Abschnitt, ohne Groß- und Kleinschreibung, ohne Schrägstriche am Ende", async () => {
  browser("https://skill-studios.com/");
  const m = await app();
  for (const p of ["/kurspl%61n", "/KURSPLAN/", "/challenge/%68ub", "/%6Buendigung", "/KURSPL%41N", "/challenge/d%61nke", "/Challenge/Coach///", "/weihn%61chten", "/challenge/%48UB/"])
    assert.equal(m.pixel.adFreePath(p), true, p);
  /* Wie React Router: %2F trennt keine Abschnitte, doppelte Schrägstriche und Zeichen dahinter sind eine andere Seite, kaputte Kodierung bleibt stehen */
  for (const p of ["/challenge%2Fhub", "/challenge%2fhub", "/challenge//hub", "//kursplan", "/kursplan%20", "/kurspl%E0n", "/kursplan/x", "/weihnachten/danke", "/weihnachten%2Fdanke", "/kuendigung-bestaetigt", "/challenge", "/"])
    assert.equal(m.pixel.adFreePath(p), false, p);
  /* Direkter Aufruf in anderer Schreibweise: lädt nichts */
  for (const p of ["/kurspl%61n", "/challenge/%68ub", "/KUENDIGUNG/"]) {
    const b = browser("https://skill-studios.com" + p, { local: zustimmung() });
    const m2 = await app();
    start(m2);
    nichtsGeladen(b, p);
  }
  /* Klick auf einen Link in anderer Schreibweise: abgefangen und neu geladen */
  const b = browser("https://skill-studios.com/", { local: zustimmung() });
  const m3 = await app();
  start(m3);
  const e = linkKlick("/challenge/%68ub");
  assert.equal(m3.adFree.onAdFreeClick(e), true);
  assert.deepEqual(b.reloads, ["/challenge/%68ub"]);
});

test("Vor dem Neuladen verstummt das alte Dokument: Meta revoke und ohne wartende Ereignisse, OpenAI ohne measure und ohne consent false, Google ersetzt ohne consent update, Speicher und Cookies unberührt", async () => {
  const b = browser("https://skill-studios.com/", { local: zustimmung() });
  const m = await app();
  start(m);
  document.cookie = "_fbp=fb.1.test; path=/"; document.cookie = "__oppref=test-oppref; path=/"; document.cookie = "__obref=test-obref; path=/"; document.cookie = "_gcl_aw=GCL.test; path=/";
  m.pixel.track("ViewContent", { content_name: "Test" });
  m.oaiq.oaiqMeasure("lead_created", { type: "customer_action" });
  const fbq = b.win.fbq, q = b.win.oaiq.q, dl = b.win.dataLayer, oaiqVorher = b.win.oaiq, gtagVorher = b.win.gtag;
  assert.ok(fbq.queue.some(a => a[0] === "track") && q.some(a => a[0] === "measure") && dl.length > 0, "vorher wartet etwas");
  const kekse = document.cookie, lokal = JSON.stringify([...b.local.m]), sitzung = JSON.stringify([...b.session.m]), dlLaenge = dl.length;
  assert.equal(m.adFree.onAdFreeClick(linkKlick("/kuendigung")), true);
  assert.deepEqual(b.reloads, ["/kuendigung"]);
  assert.equal(fbq.queue.some(a => /^track/.test(String(a[0]))), false, "Meta: kein Ereignis mehr in der Warteschlange");
  assert.deepEqual([...fbq.queue.at(-1)], ["consent", "revoke"], "Meta: consent revoke als Letztes");
  assert.equal(q.some(a => a[0] === "measure"), false, "OpenAI: kein measure mehr");
  assert.equal(q.some(a => a[0] === "consent" && a[1] === false), false, "OpenAI: kein consent false (das SDK löschte __oppref und __obref)");
  assert.notEqual(b.win.oaiq, oaiqVorher); assert.equal(b.win.oaiq.q, undefined, "OpenAI: leere Funktion ohne Warteschlange");
  b.win.oaiq("measure", "page_viewed", {}); assert.equal(q.length, q.filter(a => a[0] !== "measure").length);
  assert.equal(dl.length, dlLaenge, "Google: kein Befehl mehr in der alten Warteschlange, auch kein consent update");
  assert.equal(dl.some(a => a[0] === "consent" && a[1] === "update" && a[2]?.ad_storage === "denied"), false);
  assert.notEqual(b.win.gtag, gtagVorher); assert.notEqual(b.win.dataLayer, dl); assert.deepEqual(b.win.dataLayer, []);
  b.win.gtag("event", "test"); assert.deepEqual(b.win.dataLayer, []); assert.equal(dl.length, dlLaenge);
  assert.equal(document.cookie, kekse, "Cookies unberührt"); assert.equal(JSON.stringify([...b.local.m]), lokal, "localStorage unberührt");
  assert.equal(JSON.stringify([...b.session.m]), sitzung, "sessionStorage unberührt (ohne Quelle nichts zu übergeben, Probe wieder weg)");
  /* Bis das neue Dokument da ist, sendet keine eigene Funktion mehr, auch nicht mit der Adresse einer normalen Seite */
  b.win.history.pushState(null, "", "/probetraining");
  assert.equal(m.pixel.adFreePath(), true, "stummes Dokument zählt als werbefrei"); assert.equal(m.pixel.adFreePath("/probetraining"), false, "der Pfad selbst nicht");
  const n = fbq.queue.length;
  m.pixel.track("PageView"); m.events.trackEvent("cta_test"); m.adFree.resumeAds(); klick(m, "accepted");
  let sent = false; const stop = m.pixel.afterConsent(() => { sent = true; });
  assert.equal(m.oaiq.oaiqMeasure("lead_created", { type: "customer_action" }), false); assert.equal(m.gads.gadsLead({ email: "erika@example.com" }), false);
  m.gads.gadsPurchase({ value: 1, transactionId: "e_silent" })();
  await new Promise(r => setTimeout(r, 400)); stop();
  assert.equal(sent, false); assert.equal(fbq.queue.length, n, "auch kein consent grant"); assert.equal(q.filter(a => a[0] === "measure").length, 0);
  assert.equal(b.skripte.length, 3, "nichts neu geladen");
});

test("Zurück oder Vor auf eine werbefreie Seite: vor dem Router und vor den Skripten neu geladen, ohne nach oben zu springen, und nur mit geladenem Skript", async () => {
  const b = browser("https://skill-studios.com/", { local: zustimmung() });
  const m = await app();
  start(m);
  m.adFree.guardAdFreeLinks();
  let router = 0; b.win.addEventListener("popstate", () => { router++; });
  b.win.history.pushState(null, "", "/challenge/hub");
  b.win.dispatchEvent(new Event("popstate"));
  assert.deepEqual(b.reloads, ["/challenge/hub"]); assert.equal(router, 0, "Router und Skripte sehen popstate nicht mehr");
  assert.equal(b.ops.some(o => o.startsWith("scroll")), false, "Zurück und Vor behalten ihre Position");
  assert.deepEqual([...b.win.fbq.queue.at(-1)], ["consent", "revoke"], "verstummt vor dem Neuladen");
  /* Normale Seite oder ohne geladenes Skript: popstate wie bisher */
  b.win.history.pushState(null, "", "/probetraining"); b.win.dispatchEvent(new Event("popstate"));
  assert.equal(router, 1); assert.equal(b.reloads.length, 1);
  const b2 = browser("https://skill-studios.com/");
  const m2 = await app();
  start(m2); m2.adFree.guardAdFreeLinks();
  let router2 = 0; b2.win.addEventListener("popstate", () => { router2++; });
  b2.win.history.pushState(null, "", "/kursplan"); b2.win.dispatchEvent(new Event("popstate"));
  assert.equal(router2, 1); assert.deepEqual(b2.reloads, []);
});

test("Oben öffnen: nach pushState und vor dem Neuladen sofort nach oben, nicht mit Sprungmarke und nicht bei Zurück oder Vor", async () => {
  let b = browser("https://skill-studios.com/", { local: zustimmung() });
  let m = await app();
  start(m);
  assert.equal(m.adFree.onAdFreeClick(linkKlick("/kuendigung")), true);
  /* Stil erst anwenden lassen, sonst scrollt Chromium noch weich (scroll-behavior smooth in index.css), und beim Neuladen steht die alte Stelle */
  assert.deepEqual(b.ops, ["push /kuendigung", "stil auto", "scroll 0,0", "reload /kuendigung"], "nach pushState, Stil angewendet, oben, dann neu laden");
  assert.equal(b.doc.documentElement.style.scrollBehavior, "auto", "sofort statt weich");
  b = browser("https://skill-studios.com/", { local: zustimmung() });
  m = await app();
  start(m);
  assert.equal(m.adFree.onAdFreeClick(linkKlick("/kursplan#termin")), true);
  assert.deepEqual(b.ops, ["push /kursplan#termin", "reload /kursplan#termin"], "mit Sprungmarke springt die Seite selbst zum Ziel");
  /* Sicherheitsnetz in src/App.tsx: Der Router hat die Adresse schon geändert. navigate im Code (top) nach oben, Zurück und Vor nicht */
  b = browser("https://skill-studios.com/", { local: zustimmung() });
  m = await app();
  start(m);
  b.win.history.pushState(null, "", "/weihnachten");
  assert.equal(m.adFree.leaveForAdFree(true), true);
  assert.deepEqual(b.ops, ["push /weihnachten", "stil auto", "scroll 0,0", "reload /weihnachten"]);
  b = browser("https://skill-studios.com/", { local: zustimmung() });
  m = await app();
  start(m);
  b.win.history.pushState(null, "", "/weihnachten");
  assert.equal(m.adFree.leaveForAdFree(false), true);
  assert.deepEqual(b.ops, ["push /weihnachten", "reload /weihnachten"]);
});

test("Quelle des Besuchs übersteht das Neuladen: übergeben nur mit Zustimmung, genommen einmal und nur beim reload", async () => {
  const local = new Speicher(zustimmung()), session = new Speicher();
  let b = browser("https://skill-studios.com/?utm_source=google&utm_medium=cpc&utm_campaign=brand&utm_content=anzeige-a&gclid=TESTGCLID", { local, session, referrer: "https://www.google.com/" });
  let m = await app();
  start(m); m.events.utmParams(); m.events.captureLandingSource();
  const quelle = m.events.landingSource(false), mitInhalt = m.events.landingSource(true);
  assert.equal(quelle, "google / cpc / brand · Google-Anzeige · Einstieg /");
  assert.equal(mitInhalt, "google / cpc / brand / anzeige-a · Google-Anzeige · Einstieg /");
  b.win.history.pushState(null, "", "/probetraining"); // Wechsel in der App, die Links nehmen UTM nicht mit
  assert.equal(m.adFree.onAdFreeClick(linkKlick("/kuendigung")), true);
  assert.deepEqual(JSON.parse(session.getItem("skill-src-reload")), { "skill-src": quelle, "skill-src-content": mitInhalt });
  /* Neues Dokument nach dem Neuladen: Referrer ist die eigene Seite, die Adresse ohne UTM */
  b = browser("https://skill-studios.com/kuendigung", { local, session, nav: "reload", referrer: "https://skill-studios.com/" });
  m = await app();
  start(m); m.events.captureLandingSource();
  assert.equal(m.events.landingSource(false), quelle, "nicht intern"); assert.equal(m.events.landingSource(true), mitInhalt);
  assert.equal(session.getItem("skill-src-reload"), null, "einmal genommen und gelöscht");
  /* Zum Vergleich ein neuer Aufruf mit liegengebliebener Übergabe: gelöscht, aber nicht genommen */
  b = browser("https://skill-studios.com/kuendigung", { local, session: new Speicher({ "skill-src-reload": JSON.stringify({ "skill-src": quelle }) }), nav: "navigate", referrer: "https://skill-studios.com/" });
  m = await app();
  start(m); m.events.captureLandingSource();
  assert.equal(m.events.landingSource(false), "intern · Einstieg /kuendigung"); assert.equal(b.session.getItem("skill-src-reload"), null);
  /* Ohne Zustimmung nichts übergeben und nichts gelesen */
  const ohne = new Speicher({ "skill-src-reload": JSON.stringify({ "skill-src": quelle }) });
  b = browser("https://skill-studios.com/kuendigung", { session: ohne, nav: "reload", referrer: "https://skill-studios.com/" });
  m = await app();
  start(m); m.events.captureLandingSource(); m.events.handOverLandingSource();
  assert.equal(m.events.landingSource(false), "intern · Einstieg /kuendigung"); assert.equal(ohne.getItem("skill-src-reload"), JSON.stringify({ "skill-src": quelle }), "ohne Zustimmung nicht angefasst");
  /* Widerruf löscht eine Übergabe mit (SESSION_KEYS in src/lib/pixel.ts) */
  const s2 = new Speicher();
  b = browser("https://skill-studios.com/?utm_source=newsletter", { local: new Speicher(zustimmung()), session: s2 });
  m = await app();
  start(m); m.events.captureLandingSource(); m.events.handOverLandingSource();
  assert.ok(s2.getItem("skill-src-reload"));
  klick(m, "denied");
  assert.equal(s2.getItem("skill-src-reload"), null);
});

test("Gesperrter Speicher: kein Neuladen, der Router wechselt, das Dokument bleibt stumm bis zum nächsten Laden, auch zurück auf normalen Seiten", async () => {
  for (const blocked of [true, "session", "local"]) {
    const b = browser("https://skill-studios.com/", { blocked, local: blocked === "session" ? zustimmung() : {} });
    const m = await app();
    start(m);
    if (blocked !== "session") klick(m, "accepted"); // Wahl dann nur im Arbeitsspeicher
    assert.equal(m.adFree.adScriptsLoaded(), true, `${blocked}: Meta läuft mit der Wahl`);
    const fbq = b.win.fbq, geladen = b.skripte.length;
    const e = linkKlick("/kuendigung");
    assert.equal(m.adFree.onAdFreeClick(e), false, `${blocked}: nicht abgefangen`); assert.equal(e.prevented, false); assert.deepEqual(b.reloads, []);
    assert.deepEqual([...fbq.queue.at(-1)], ["consent", "revoke"], `${blocked}: stumm`);
    /* Der Router wechselt selbst, das Sicherheitsnetz und Zurück laden ebenfalls nicht neu */
    b.win.history.pushState(null, "", "/kuendigung");
    assert.equal(m.adFree.leaveForAdFree(true), false); assert.equal(m.adFree.onAdFreePop({ stopImmediatePropagation() { throw new Error("darf nicht"); } }), false);
    assert.deepEqual(b.reloads, []); assert.deepEqual(b.assigns, []);
    /* Zurück auf einer normalen Seite: nichts lädt, nichts geht raus, auch nicht nach einem neuen Klick im Banner */
    b.win.history.pushState(null, "", "/");
    const n = fbq.queue.length;
    m.adFree.resumeAds(); m.pixel.track("PageView"); m.events.trackEvent("cta_test"); klick(m, "accepted");
    assert.equal(m.oaiq.oaiqPageView("/"), false);
    assert.equal(fbq.queue.length, n, `${blocked}: kein Ereignis und kein consent grant`); assert.equal(b.skripte.length, geladen, `${blocked}: kein Skript nachgeladen`);
  }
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
  const appSrc = await read("src/App.tsx"), main = await read("src/main.tsx"), adFree = await read("src/lib/adFree.ts");
  assert.match(appSrc, /useBeforePaint\(\(\) => \{ if \(adFreePath\(pathname\) && adScriptsLoaded\(\)\) leaveForAdFree\(navType !== "POP" && !hash\); \}, \[pathname\]\);/);
  assert.match(adFree, /reloadForAdFree\(u\.pathname \+ u\.search \+ u\.hash, !u\.hash\);/, "Klick lädt das Ziel als reload, ohne Sprungmarke oben");
  assert.match(adFree, /window\.addEventListener\("popstate", \(e\) => \{ onAdFreePop\(e\); \}, true\);/, "Zurück und Vor vor dem Router");
  /* Jedes Neuladen für eine werbefreie Seite geht über reloadForAdFree: Quelle übergeben, stumm schalten, dann reloadAt. Sonst ruft niemand reloadAt */
  assert.match(adFree, /function reloadForAdFree\(to\?: string, top\?: boolean\) \{\n  handOverLandingSource\(\);\n  silenceForReload\(\);\n  reloadAt\(to, top\);\n\}/);
  const { readdir } = await import("node:fs/promises");
  const quellen = (await readdir(file("src"), { recursive: true })).filter(f => /\.(ts|tsx)$/.test(f));
  for (const f of quellen) {
    const aufrufe = ((await read("src/" + f)).match(/\breloadAt\(/g) || []).length;
    assert.equal(aufrufe, f === "lib/adFree.ts" || f === "lib/urlSecrets.ts" ? 1 : 0, f);
  }
  /* Keine Messung nach dem Verlassen einer werbefreien Seite: Kauf auf /challenge/danke gar nicht erst vorgemerkt, Zeitgeber enden mit dem Effekt, kein Schedule im Kursplan */
  const danke = await read("src/pages/ChallengeDanke.tsx"), kursplan = await read("src/pages/Kursplan.tsx");
  assert.match(danke, /if \(!sessionId \|\| adFreePath\(\)\) return;/);
  assert.match(danke, /return \(\) => \{ stopped = true; for \(const id of timers\) window\.clearTimeout\(id\); timers\.clear\(\); stopGads\(\); window\.removeEventListener\(CONSENT_EVENT, onConsent\); \};/);
  assert.equal(/\bsetTimeout\(send|setTimeout\(fire/.test(danke), false, "jeder Zeitgeber des Kaufs über later");
  assert.equal(/track\("Schedule"/.test(kursplan), false);
  assert.match(appSrc, /if \(adFreePath\(pathname\)\) return;\n[^\n]*\n[^\n]*\n    const metaBefore = typeof window !== "undefined" && !!window\.fbq;\n    if \(adFreePath\(from\)\) resumeAds\(\);\n    if \(metaBefore\) track\("PageView"\);\n    oaiqPageView\(pathname\);/);
  assert.match(main, /^(\/\*[\s\S]*?\*\/\n)?import "\.\/lib\/cleanAddress";/, "cleanAddress bleibt der erste Import");
  assert.match(main, /\nguardAdFreeLinks\(\);/);
  assert.match(await read("CLAUDE.md"), /Werbefreie Seiten/);
  assert.match(await read("package.json"), /"test:werbefrei": "node --no-warnings --test scripts\/test-werbefrei\.mjs"/);
});
