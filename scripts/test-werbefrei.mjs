/* Test werbefreie Seiten (AD_FREE_PATHS und adFreePath in src/lib/pixel.ts, Seitenwechsel in src/lib/adFree.ts, Boris 20.12.2026): Auf
   /weihnachten, /kuendigung, /widerruf, /kursplan, /challenge/hub und /challenge/coach laden Meta-Pixel, Google-Tag und OpenAI-Pixel nicht,
   auch mit Zustimmung, und kein Befehl und kein Ereignis geht raus. /challenge/danke misst den Kauf (Boris 21.12.2026) und zeigt das
   Formular für den Ernährungsplan nicht, Schritt 3 führt mit dem Zugang in den Hub. Ein Klick in der App dorthin mit schon geladenem
   Skript lädt die Seite ganz neu (als reload, Werte aus Links und handOver bleiben), Zurück und Vor erst nach dem nächsten Bild und einem Task nach popstate, zurück auf
   einer normalen Seite laden die Skripte wie beim Laden. Ein stummes Dokument verwirft Anfragen an Werbe-Endpunkte (src/lib/adRequests.ts).
   Alle anderen Seiten wie bisher. Ohne Browser und ohne Netz: Die Module bündelt rolldown wie beim Build, import.meta.env mit erfundenen
   IDs, jede Seite lädt sie neu. Aufruf: npm run test:werbefrei */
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
const FREI = ["/weihnachten", "/kuendigung", "/widerruf", "/kursplan", "/challenge/hub", "/challenge/coach"];
const NORMAL = ["/", "/probetraining", "/weihnachten/danke", "/kuendigung-bestaetigt", "/challenge", "/challenge/teilnahmebedingungen", "/mitgliedschaft", "/challenge/danke"];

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
        return ["gads", "pixel", "oaiq", "events", "urlSecrets", "adFree", "adRequests", "holdView"].map(m => `export * as ${m} from ${JSON.stringify(file(`src/lib/${m}.ts`))};`).join("\n");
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
/* Browser-Ersatz für eine Seite: Adresse und Verlauf (pushState, replaceState), Neuladen, assign, Scrollen und Layout als Mitschrift (ops in
   der Reihenfolge), Speicher, Cookies, eingefügte Skripte, Art des Ladens (navigate, reload) für src/lib/urlSecrets.ts. blocked: "local",
   "session" oder true (beide) wirft beim Zugriff wie ein Browser mit gesperrten Website-Daten. reloadThrows: location.reload wirft. */
const zeitgeber = new Set();
function browser(href, { local = {}, session = {}, nav = "navigate", referrer = "", blocked = false, reloadThrows = false, state = null } = {}) {
  let url = new URL(href);
  const skripte = [], pushes = [], reloads = [], assigns = [], ops = [];
  const win = new EventTarget();
  const loc = {
    get href() { return url.href; }, get pathname() { return url.pathname; }, get search() { return url.search; }, get hash() { return url.hash; },
    get hostname() { return url.hostname; }, get host() { return url.host; }, get origin() { return url.origin; }, get protocol() { return url.protocol; },
    reload: () => { if (reloadThrows) throw new Error("SecurityError: reload"); reloads.push(url.pathname + url.search + url.hash); ops.push("reload " + url.pathname + url.search + url.hash); },
    assign: (to) => { assigns.push(String(to)); ops.push("assign " + to); },
  };
  Object.defineProperty(win, "location", { get: () => loc });
  /* Wie im Browser: Der Eintrag behält seinen Zustand (state), replaceState ohne Adresse lässt die Adresse stehen */
  win.history = { state, replaceState(s, _t, to) { this.state = s ?? null; if (to !== undefined && to !== null) url = new URL(to, url.href); }, pushState(s, _t, to) { this.state = s ?? null; url = new URL(to, url.href); pushes.push(url.pathname + url.search + url.hash); ops.push("push " + url.pathname + url.search + url.hash); } };
  const lokal = local instanceof Speicher ? local : new Speicher(local), sitzung = session instanceof Speicher ? session : new Speicher(session);
  const gesperrt = () => { throw new Error("SecurityError: The operation is insecure."); };
  Object.defineProperty(win, "localStorage", { get: () => (blocked === true || blocked === "local" ? gesperrt() : lokal) });
  Object.defineProperty(win, "sessionStorage", { get: () => (blocked === true || blocked === "session" ? gesperrt() : sitzung) });
  /* Zeitgeber je Seite: Eine neue Seite beendet die der vorigen wie ein neues Dokument, sonst liefe etwa ein Neuladen eines fehlgeschlagenen
     Tests einen Task später im nächsten Test */
  for (const t of zeitgeber) clearTimeout(t);
  zeitgeber.clear();
  win.setTimeout = (fn, ms, ...a) => { const t = setTimeout(() => { zeitgeber.delete(t); fn(...a); }, ms); zeitgeber.add(t); return t; };
  win.clearTimeout = (t) => { zeitgeber.delete(t); clearTimeout(t); };
  win.scrollTo = (x, y) => { ops.push(`scroll ${x},${y}`); };
  const kekse = new Map();
  const erstes = { parentNode: { insertBefore: (el) => { skripte.push(el.src); return el; } } };
  const doc = {
    /* Höhe lesen wendet im Browser das Layout an: als Schritt in ops, mit Mindesthöhe und overflow-anchor des Augenblicks. body mit eigenem
       Stil wie im Browser: Der Platz gehört an das html-Element, nicht an body */
    referrer, title: "Seite", documentElement: { style: {}, get scrollHeight() { ops.push(`layout ${this.style.minHeight || "-"} ${this.style.overflowAnchor || "-"}`); return 0; } },
    body: { style: {} },
    get cookie() { return [...kekse].map(([k, v]) => `${k}=${v}`).join("; "); },
    set cookie(s) { const [kv, ...rest] = String(s).split(";"); const i = kv.indexOf("="); const k = kv.slice(0, i).trim(); if (/max-age=0/i.test(rest.join(";"))) kekse.delete(k); else kekse.set(k, kv.slice(i + 1)); },
    createElement: () => ({ async: false, src: "" }),
    head: { appendChild: (el) => { skripte.push(el.src); return el; }, querySelector: () => null },
    getElementsByTagName: (t) => (t === "script" ? [erstes] : []),
  };
  /* Ereignisse am Dokument wie im Browser (visibilitychange, src/lib/holdView.ts) */
  const docEvents = new EventTarget();
  for (const k of ["addEventListener", "removeEventListener", "dispatchEvent"]) doc[k] = docEvents[k].bind(docEvents);
  const perf = { getEntriesByType: (t) => (t === "navigation" ? [{ type: nav }] : []), now: () => Date.now() };
  /* Stil anwenden (getComputedStyle) als Schritt in ops: Erst danach scrollt der Browser ohne scroll-behavior smooth */
  const computed = (el) => { ops.push("stil " + (el?.style?.scrollBehavior || "")); return { scrollBehavior: el?.style?.scrollBehavior || "smooth", scrollMarginTop: el?.style?.scrollMarginTop || "0px", scrollPaddingTop: el?.style?.scrollPaddingTop || "auto" }; };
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
/* Ein Task weiter (setTimeout 0), wie im Browser nach popstate */
const tick = () => new Promise(r => setTimeout(r, 0));
/* Alle Mikrotasks abarbeiten, ohne einen Task weiterzugehen: Was queueMicrotask oder Promise.then vorhat, ist danach gelaufen */
const mikrotasks = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
/* Netz-Ersatz für die Sperre (src/lib/adRequests.ts): sendBeacon, fetch, XMLHttpRequest, src von img, script und iframe, setAttribute und
   Formulare wie im Browser auf den Prototypen. Was wirklich gesendet würde, steht in gesendet (Art und volle Adresse), was dabei mitging in
   inhalt (Daten von sendBeacon, Eingabe und init von fetch, Methode und Inhalt von XMLHttpRequest). Je Seite neue Klassen, die Sperre ändert
   ihre Prototypen. */
function netz(win) {
  const gesendet = [], inhalt = [], abs = (u) => new URL(String(u), win.location.href).href;
  class Navigator { sendBeacon(url, daten) { gesendet.push("beacon " + abs(url)); inhalt.push({ weg: "beacon", ziel: abs(url), daten }); return true; } }
  class XMLHttpRequest {
    open(method, url, async = true) { this.methode = method; this.ziel = abs(url); this.async = async; this.argumente = arguments.length; this.alle = [...arguments]; }
    send(daten) { gesendet.push("xhr " + this.ziel); inhalt.push({ weg: "xhr", ziel: this.ziel, methode: this.methode, daten }); }
  }
  class Element {
    constructor(tag) { this.localName = tag; this.attribute = {}; }
    setAttribute(name, value) { const n = String(name).toLowerCase(); this.attribute[n] = String(value); if (n === "src") gesendet.push(`${this.localName}@src ${abs(value)}`); }
    hasAttribute(name) { return String(name).toLowerCase() in this.attribute; }
  }
  const mitSrc = (tag) => {
    const C = class extends Element { constructor() { super(tag); } };
    Object.defineProperty(C.prototype, "src", { configurable: true, enumerable: true, get() { return this._src ?? ""; }, set(v) { this._src = abs(v); gesendet.push(`${tag}.src ${abs(v)}`); } });
    return C;
  };
  class HTMLFormElement extends Element {
    constructor(ziel) { super("form"); this.ziel = ziel; }
    submit() { gesendet.push("submit " + this.action); }
    requestSubmit(knopf) { gesendet.push("requestSubmit " + (knopf?.hasAttribute?.("formaction") ? knopf.formAction : this.action)); }
  }
  Object.defineProperty(HTMLFormElement.prototype, "action", { configurable: true, enumerable: true, get() { return abs(this.ziel ?? ""); } });
  const klassen = { Navigator, XMLHttpRequest, Element, HTMLImageElement: mitSrc("img"), HTMLScriptElement: mitSrc("script"), HTMLIFrameElement: mitSrc("iframe"), HTMLFormElement };
  const fetch = async (input, init) => {
    const ziel = abs(typeof input === "object" && input?.url ? input.url : input);
    gesendet.push("fetch " + ziel); inhalt.push({ weg: "fetch", ziel, input, init });
    return new Response("echt", { status: 200 });
  };
  Object.assign(win, klassen, { navigator: new Navigator(), fetch });
  const ELEMENTE = ["HTMLImageElement", "HTMLScriptElement", "HTMLIFrameElement"];
  /* Alles, was die Sperre ersetzen darf, zum Vergleich vorher und nachher */
  const stand = () => ({
    beacon: Navigator.prototype.sendBeacon, fetch: win.fetch, open: XMLHttpRequest.prototype.open, send: XMLHttpRequest.prototype.send,
    setAttribute: Element.prototype.setAttribute, submit: HTMLFormElement.prototype.submit, requestSubmit: HTMLFormElement.prototype.requestSubmit,
    ...Object.fromEntries(ELEMENTE.map(k => [k, Object.getOwnPropertyDescriptor(klassen[k].prototype, "src").set])),
  });
  /* Jeder Weg einmal mit dieser Adresse, wie ein SDK ihn benutzt, je Weg mit eigenem Inhalt. Rückgabe: was sendBeacon und fetch zurückgeben,
     Argumente bei open und der Inhalt (daten) zum Vergleich mit dem, was ankam */
  const alle = async (url) => {
    const daten = { beacon: new Blob(["beacon " + url]), init: { method: "POST", keepalive: true, body: "fetch " + url, headers: { "Content-Type": "text/plain" } }, xhr: "xhr " + url };
    const beacon = win.navigator.sendBeacon(url, daten.beacon);
    const res = await win.fetch(url, daten.init);
    const x = new win.XMLHttpRequest(); x.open("PUT", url); x.send(daten.xhr);
    for (const k of ELEMENTE) { new win[k]().src = url; new win[k]().setAttribute("src", url); }
    new win.HTMLFormElement(url).submit(); new win.HTMLFormElement(url).requestSubmit();
    return { beacon, fetch: [res.status, await res.text()], open: [x.argumente, x.async], daten };
  };
  return { gesendet, inhalt, stand, alle, abs, klassen };
}
const WEGE = 11; // beacon, fetch, xhr, je src und setAttribute an img, script und iframe, submit, requestSubmit
/* Werbe-Endpunkte und eigene Ziele (Seite, /api, Netlify Forms, Stripe, Magicline, Google Kalender und Maps, mywellness, Schriften) */
const WERBUNG = ["https://www.facebook.com/tr/?ev=PageView&dl=https%3A%2F%2Fskill-studios.com%2Fkuendigung", "https://connect.facebook.net/signals/config/111122223333444",
  "//www.facebook.com/tr/?ev=Lead", "https://WWW.FACEBOOK.COM./tr", "https://bzr.openai.com/v1/e?ev=page_viewed", "https://bzrcdn.openai.com/sdk/oaiq.min.js",
  "https://www.google.com/pagead/1p-conversion/123/?url=x", "https://www.google.de/ccm/collect?en=page_view", "https://www.google.com/rmkt/collect/123/",
  "https://www.google.de/ads/ga-audiences", "https://googleads.g.doubleclick.net/pagead/viewthroughconversion/123/", "https://td.doubleclick.net/td/rul/123",
  "https://www.googleadservices.com/pagead/conversion/123/", "https://pagead2.googlesyndication.com/ccm/collect", "https://www.googletagmanager.com/gtag/js?id=AW-123456789",
  "https://region1.google-analytics.com/g/collect", "https://analytics.google.com/g/collect"];
const EIGEN = ["/api/kuendigung", "/", "https://skill-studios.com/kuendigung-bestaetigt", "https://js.stripe.com/v3/", "https://api.stripe.com/v1/payment_intents",
  "https://m.stripe.network/inner.html", "https://hooks.stripe.com/redirect/x", "https://skillathletic.api.magicline.com/connect/v1/rate-bundle",
  "https://calendar.google.com/calendar/embed?src=x", "https://calendar.google.com/calendar/appointments/schedules/x", "https://www.google.com/maps/place/SKILL+CGN",
  "https://maps.google.com/?q=K%C3%B6ln", "https://widgets.mywellness.com/x", "https://fonts.googleapis.com/css2?family=Bebas+Neue", "https://fonts.gstatic.com/s/x.woff2",
  "https://skill-studios.com/fonts/x.woff2", "https://notfacebook.com/tr", "https://facebook.com.example.org/tr", "https://googletagmanager.example.com/gtag/js"];

test("Werbefreie Seiten: mit Zustimmung zum aktuellen Bannertext lädt nichts, kein Befehl und kein Ereignis, auch nicht nach Klick oder aus einem anderen Tab", async () => {
  for (const p of [...FREI, "/weihnachten/", "/Kursplan", "/CHALLENGE/HUB/", "/WIDERRUF/"]) {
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
  for (const p of ["/kurspl%61n", "/KURSPLAN/", "/challenge/%68ub", "/%6Buendigung", "/KURSPL%41N", "/Challenge/Coach///", "/weihn%61chten", "/challenge/%48UB/",
    "/widerruf", "/Widerruf/", "/WIDERRUF", "/widerr%75f", "/WIDERR%55F//"])
    assert.equal(m.pixel.adFreePath(p), true, p);
  /* Wie React Router: %2F trennt keine Abschnitte, doppelte Schrägstriche und Zeichen dahinter sind eine andere Seite, kaputte Kodierung bleibt stehen */
  for (const p of ["/challenge%2Fhub", "/challenge%2fhub", "/challenge//hub", "//kursplan", "/kursplan%20", "/kurspl%E0n", "/kursplan/x", "/weihnachten/danke", "/weihnachten%2Fdanke", "/kuendigung-bestaetigt", "/challenge", "/",
    "/widerrufen", "/widerruf/x", "/widerruf%2F", "//widerruf", "/kuendigung/widerruf", "/challenge/danke", "/challenge/d%61nke", "/CHALLENGE/DANKE/"])
    assert.equal(m.pixel.adFreePath(p), false, p);
  /* Direkter Aufruf in anderer Schreibweise: lädt nichts */
  for (const p of ["/kurspl%61n", "/challenge/%68ub", "/KUENDIGUNG/", "/Widerr%75f/"]) {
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
  /* Der Link "Vertrag widerrufen" im Footer jeder Seite ebenso */
  const b4 = browser("https://skill-studios.com/probetraining", { local: zustimmung() });
  const m4 = await app();
  start(m4);
  assert.equal(m4.adFree.onAdFreeClick(linkKlick("/widerruf")), true);
  assert.deepEqual(b4.reloads, ["/widerruf"]);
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

test("Zurück oder Vor auf eine werbefreie Seite: sofort stumm und vor dem Router abgefangen, neu geladen erst später (ohne requestAnimationFrame einen Task), ohne nach oben zu springen", async () => {
  const session = new Speicher();
  const b = browser("https://skill-studios.com/?utm_source=newsletter", { local: zustimmung(), session });
  const n = netz(b.win);
  const m = await app();
  start(m); m.events.captureLandingSource();
  m.adFree.guardAdFreeLinks();
  let router = 0; b.win.addEventListener("popstate", () => { router++; });
  const vorher = n.stand();
  b.win.history.pushState(null, "", "/challenge/hub");
  b.win.dispatchEvent(new Event("popstate"));
  /* Neu geladen erst im nächsten Task: Erst nach popstate stellt der Browser die Stelle des Eintrags her, die das Neuladen dann behält. Dafür
     noch in popstate sofort statt weich (scroll-behavior smooth), sonst stünde die Stelle einen Task später noch nicht, und Platz ohne Anker
     für die Stelle (roomForRestore). Auch nicht als Mikrotask: Der liefe noch vor dem Herstellen der Stelle, deshalb erst alle abarbeiten */
  await mikrotasks();
  assert.equal(router, 0, "Router und Skripte sehen popstate nicht mehr");
  assert.deepEqual(b.reloads, [], "noch nicht neu geladen, auch nicht nach allen Mikrotasks");
  const platz = b.doc.documentElement.style.minHeight;
  assert.ok(parseInt(platz, 10) >= 100000, `große Mindesthöhe (${platz || "keine"})`);
  assert.equal(b.doc.documentElement.style.overflowAnchor, "none", "kein Anker auf der verlassenen Seite");
  assert.deepEqual(b.ops, ["push /challenge/hub", "stil auto", `layout ${platz} none`], "in popstate nur sofort statt weich und Platz ohne Anker, kein Scrollen, kein Neuladen");
  assert.equal(b.doc.documentElement.style.scrollBehavior, "auto");
  /* Aber schon im selben Augenblick: Quelle übergeben, stumm, Sperre an */
  assert.deepEqual([...b.win.fbq.queue.at(-1)], ["consent", "revoke"], "Meta sofort stumm");
  assert.equal(b.win.oaiq.q, undefined, "OpenAI sofort ohne Warteschlange"); assert.deepEqual(b.win.dataLayer, [], "Google sofort ersetzt");
  assert.ok(session.getItem("skill-src-reload"), "Quelle sofort übergeben");
  assert.notEqual(n.stand().beacon, vorher.beacon, "Netzwerk-Sperre sofort an");
  await tick();
  assert.deepEqual(b.reloads, ["/challenge/hub"]);
  assert.deepEqual(b.ops, ["push /challenge/hub", "stil auto", `layout ${platz} none`, "reload /challenge/hub"], "nicht nach oben, der Eintrag behält seine Stelle");
  /* Normale Seite: popstate wie bisher */
  b.win.history.pushState(null, "", "/probetraining"); b.win.dispatchEvent(new Event("popstate"));
  await tick();
  assert.equal(router, 1); assert.equal(b.reloads.length, 1);
  /* Ohne geladenes Skript: popstate wie bisher, kein Neuladen und das Dokument bleibt, wie es ist. Mit gespeicherter Wahl Nur notwendige
     ließe das Neuladen sogar alles übrig (reloadKeepsState), ohne Wahl nicht, beides prüft nur adScriptsLoaded */
  for (const [local, wo] of [[{}, "ohne Wahl"], [{ [KEY]: "denied", [VERSION_KEY]: "3" }, "Nur notwendige gespeichert"]]) {
    const b2 = browser("https://skill-studios.com/", { local });
    const n2 = netz(b2.win);
    const m2 = await app();
    start(m2); m2.adFree.guardAdFreeLinks();
    const vorher2 = n2.stand();
    let router2 = 0; b2.win.addEventListener("popstate", () => { router2++; });
    b2.win.history.pushState(null, "", "/kursplan"); b2.win.dispatchEvent(new Event("popstate"));
    assert.equal(router2, 1, wo); await tick(); assert.deepEqual(b2.reloads, [], wo);
    assert.deepEqual(n2.stand(), vorher2, `${wo}: keine Sperre`);
    b2.win.history.pushState(null, "", "/");
    assert.equal(m2.pixel.adFreePath(), false, `${wo}: nicht stumm`);
    klick(m2, "accepted");
    assert.deepEqual(b2.skripte.sort(), [GTAG_JS, META_JS, OAIQ_JS].sort(), `${wo}: eine Zustimmung danach lädt wie immer`);
  }
});

test("Zurück oder Vor auf eine werbefreie Seite mit Bildern (requestAnimationFrame): neu geladen erst nach dem nächsten Bild und einem Task, wenn der Browser die Stelle hergestellt hat, ohne Bild nach RESTORE_WAIT_MS, nie zweimal", async () => {
  for (const bilder of [true, false]) {
    const b = browser("https://skill-studios.com/", { local: zustimmung() });
    const m = await app();
    start(m); m.adFree.guardAdFreeLinks();
    const frames = [];
    b.win.requestAnimationFrame = (cb) => { frames.push(cb); return frames.length; };
    b.win.history.pushState(null, "", "/kuendigung");
    b.win.dispatchEvent(new Event("popstate"));
    await tick();
    assert.deepEqual(b.reloads, [], `${bilder ? "mit" : "ohne"} Bild: ein Task allein reicht nicht, am Handy stand die Stelle dann noch nicht`);
    assert.equal(frames.length, 1, "wartet auf das nächste Bild");
    if (bilder) {
      frames[0]();
      assert.deepEqual(b.reloads, [], "im Bild selbst noch nicht, erst einen Task danach");
      await tick();
      assert.deepEqual(b.reloads, ["/kuendigung"], "nach dem Bild und einem Task");
      await warte(m.adFree.RESTORE_WAIT_MS + 30);
      assert.deepEqual(b.reloads, ["/kuendigung"], "nie zweimal");
    } else {
      assert.equal(m.adFree.RESTORE_WAIT_MS, 250);
      await warte(m.adFree.RESTORE_WAIT_MS - 100);
      assert.deepEqual(b.reloads, [], "noch nicht");
      await warte(140);
      assert.deepEqual(b.reloads, ["/kuendigung"], "ohne Bild (Tab im Hintergrund) nach RESTORE_WAIT_MS");
      frames[0](); await tick();
      assert.deepEqual(b.reloads, ["/kuendigung"], "ein spätes Bild lädt nicht noch einmal");
    }
  }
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
    await tick();
    assert.deepEqual(b.reloads, []); assert.deepEqual(b.assigns, []);
    /* Zurück auf einer normalen Seite: nichts lädt, nichts geht raus, auch nicht nach einem neuen Klick im Banner */
    b.win.history.pushState(null, "", "/");
    const n = fbq.queue.length;
    m.adFree.resumeAds(); m.pixel.track("PageView"); m.events.trackEvent("cta_test"); klick(m, "accepted");
    assert.equal(m.oaiq.oaiqPageView("/"), false);
    assert.equal(fbq.queue.length, n, `${blocked}: kein Ereignis und kein consent grant`); assert.equal(b.skripte.length, geladen, `${blocked}: kein Skript nachgeladen`);
  }
});

test("fbevents.js schon geladen, aber noch ohne Konfiguration: Verstummen nimmt wartende Ereignisse trotzdem aus fbq.queue und gibt consent revoke an das SDK", async () => {
  const b = browser("https://skill-studios.com/", { local: zustimmung() });
  const n = netz(b.win);
  const m = await app();
  start(m);
  const fbq = b.win.fbq;
  assert.ok(fbq.queue.some(a => a[0] === "track" && a[1] === "PageView"), "PageView wartet in der Warteschlange");
  /* Wie fbevents.js nach dem Laden: callMethod ist gesetzt, die Warteschlange arbeitet es erst nach seiner Konfiguration ab, neue Befehle hält es fest */
  const imSdk = [];
  fbq.callMethod = function () { imSdk.push([...arguments]); };
  m.pixel.track("ViewContent", { content_name: "Test" });
  assert.deepEqual(imSdk.map(a => a[1]), ["ViewContent"], "neue Ereignisse gehen jetzt an das SDK");
  assert.equal(m.adFree.onAdFreeClick(linkKlick("/kuendigung")), true);
  assert.equal(fbq.queue.some(a => /^track/.test(String(a[0]))), false, "kein Ereignis mehr in der Warteschlange, obwohl fbevents.js da ist");
  assert.ok(fbq.queue.some(a => a[0] === "init"), "init bleibt");
  assert.deepEqual(imSdk.at(-1), ["consent", "revoke"], "consent revoke erreicht das geladene SDK");
  /* Was das SDK schon festhält (ViewContent), lässt sich nicht mehr zurückholen. Sendet es nach seiner Konfiguration, verwirft die Sperre es */
  const ziel = `https://www.facebook.com/tr/?ev=ViewContent&dl=${encodeURIComponent(b.href)}`;
  new b.win.HTMLImageElement().src = ziel; b.win.navigator.sendBeacon(ziel); await b.win.fetch(ziel);
  assert.deepEqual(n.gesendet, [], "nichts geht an Meta");
});

test("Gesperrter Speicher, Sicherheitsnetz allein (navigate im Code ohne vorherigen Klick): leaveForAdFree lädt nicht neu und schaltet das Dokument selbst stumm", async () => {
  for (const blocked of [true, "session"]) {
    const b = browser("https://skill-studios.com/", { blocked, local: blocked === "session" ? zustimmung() : {} });
    const n = netz(b.win);
    const m = await app();
    start(m);
    if (blocked !== "session") klick(m, "accepted");
    /* Ohne localStorage (true) fehlt der Bannertext-Stand: Dann läuft nur Meta, OpenAI und Google prüfen, wo sie geladen sind */
    const fbq = b.win.fbq, q = b.win.oaiq?.q, dl = b.win.dataLayer, vorher = n.stand();
    assert.equal(!!q && !!dl, blocked === "session", `${blocked}: OpenAI und Google nur mit gespeichertem Bannertext-Stand`);
    m.pixel.track("ViewContent"); m.oaiq.oaiqMeasure("lead_created", { type: "customer_action" });
    b.win.history.pushState(null, "", "/kuendigung");
    assert.equal(m.adFree.leaveForAdFree(true), false, `${blocked}: kein Neuladen`);
    await tick();
    assert.deepEqual(b.reloads, [], `${blocked}`); assert.deepEqual(b.ops.filter(o => !o.startsWith("push")), [], `${blocked}: kein Scrollen, kein Neuladen`);
    assert.deepEqual([...fbq.queue.at(-1)], ["consent", "revoke"], `${blocked}: Meta stumm`);
    assert.equal(fbq.queue.some(a => /^track/.test(String(a[0]))), false, `${blocked}: Meta ohne wartende Ereignisse`);
    if (q) { assert.equal(q.some(a => a[0] === "measure"), false, `${blocked}: OpenAI ohne measure`); assert.equal(b.win.oaiq.q, undefined); }
    if (dl) { assert.notEqual(b.win.dataLayer, dl); assert.deepEqual(b.win.dataLayer, [], `${blocked}: Google ersetzt`); }
    const nachher = n.stand();
    for (const k of Object.keys(vorher)) assert.notEqual(nachher[k], vorher[k], `${blocked}: Sperre für ${k}`);
    b.win.history.pushState(null, "", "/");
    assert.equal(m.pixel.adFreePath(), true, `${blocked}: stumm auch auf normalen Seiten`);
  }
});

test("Netzwerk-Sperre: vor dem Verstummen ist nichts ersetzt, auch nicht nach Zustimmung, Seitenwechsel und Widerruf", async () => {
  const b = browser("https://skill-studios.com/", { local: zustimmung() });
  const n = netz(b.win);
  const vorher = n.stand();
  const m = await app();
  start(m); m.adFree.guardAdFreeLinks();
  m.pixel.track("ViewContent"); m.events.trackEvent("cta_test");
  assert.equal(m.adFree.onAdFreeClick(linkKlick("/probetraining")), false);
  b.win.history.pushState(null, "", "/probetraining"); m.adFree.resumeAds();
  klick(m, "denied"); klick(m, "accepted");
  assert.deepEqual(n.stand(), vorher, "nichts ersetzt");
  for (const url of [...WERBUNG, ...EIGEN]) await n.alle(url);
  assert.equal(n.gesendet.length, (WERBUNG.length + EIGEN.length) * WEGE, "jede Anfrage geht wie bisher raus, auch an Werbe-Endpunkte (mit Zustimmung)");
});

test("Netzwerk-Sperre nach dem Verstummen: jeder Weg verwirft Werbe-Endpunkte und lässt eigene Ziele unverändert durch, einmal eingerichtet", async () => {
  for (const [wie, opts, weg] of [["vor dem Neuladen", { local: zustimmung() }, "klick"], ["ohne Speicher, ohne Neuladen", { blocked: "session", local: zustimmung() }, "klick"], ["Zurück und Vor", { local: zustimmung() }, "pop"]]) {
    const b = browser("https://skill-studios.com/probetraining", opts);
    const n = netz(b.win);
    const m = await app();
    start(m); m.adFree.guardAdFreeLinks();
    const vorher = n.stand();
    if (weg === "klick") m.adFree.onAdFreeClick(linkKlick("/kuendigung"));
    else { b.win.history.pushState(null, "", "/kuendigung"); b.win.dispatchEvent(new Event("popstate")); }
    const nachher = n.stand();
    for (const k of Object.keys(vorher)) assert.notEqual(nachher[k], vorher[k], `${wie}: ${k} ersetzt`);
    m.adFree.silenceForReload();
    assert.deepEqual(n.stand(), nachher, `${wie}: ein zweites Verstummen ersetzt nichts doppelt`);
    for (const url of WERBUNG) {
      const r = await n.alle(url);
      assert.equal(r.beacon, true, `${wie}: sendBeacon meldet angenommen ${url}`); assert.deepEqual(r.fetch, [204, ""], `${wie}: fetch leer mit 204 ${url}`);
    }
    await b.win.fetch(new Request("https://bzr.openai.com/v1/e")); b.win.navigator.sendBeacon(new URL("https://www.facebook.com/tr"));
    assert.deepEqual(n.gesendet, [], `${wie}: keine Anfrage an Meta, Google oder OpenAI`);
    for (const url of EIGEN) {
      const vor = n.inhalt.length;
      const r = await n.alle(url);
      assert.deepEqual(r.fetch, [200, "echt"], `${wie}: eigene Antwort ${url}`); assert.deepEqual(r.open, [2, true], `${wie}: open mit denselben Argumenten (asynchron)`);
      /* Was mitgeht, kommt unverändert an: dieselben Daten bei sendBeacon, dasselbe init bei fetch (Methode, Inhalt, Kopfzeilen), Methode und
         Inhalt bei XMLHttpRequest */
      const kam = n.inhalt.slice(vor);
      assert.deepEqual(kam.map(i => `${i.weg} ${i.ziel}${i.methode ? " " + i.methode : ""}`), [`beacon ${n.abs(url)}`, `fetch ${n.abs(url)}`, `xhr ${n.abs(url)} PUT`], `${wie}: ${url}`);
      assert.equal(kam[0].daten, r.daten.beacon, `${wie}: sendBeacon mit seinen Daten ${url}`);
      assert.equal(kam[1].input, url, `${wie}: fetch mit derselben Eingabe ${url}`); assert.equal(kam[1].init, r.daten.init, `${wie}: fetch mit seinem init ${url}`);
      assert.equal(kam[2].daten, r.daten.xhr, `${wie}: XMLHttpRequest mit seinem Inhalt ${url}`);
    }
    assert.equal(n.gesendet.length, EIGEN.length * WEGE, `${wie}: jedes eigene Ziel auf jedem Weg durch`);
    for (const url of EIGEN) assert.equal(n.gesendet.filter(g => g.endsWith(" " + n.abs(url))).length, WEGE, `${wie}: ${url}`);
    /* Kündigung wie src/pages/Kuendigung.tsx: /api/kuendigung, sonst Netlify Forms an die eigene Seite, jeweils mit ihrem Inhalt */
    const vorKuendigung = n.gesendet.length, vorInhalt = n.inhalt.length;
    const json = { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" };
    const formular = { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "form-name=kuendigung" };
    await b.win.fetch("/api/kuendigung", json);
    await b.win.fetch("/", formular);
    assert.deepEqual(n.gesendet.slice(vorKuendigung), ["fetch https://skill-studios.com/api/kuendigung", "fetch https://skill-studios.com/"], `${wie}: Kündigung geht raus`);
    assert.deepEqual(n.inhalt.slice(vorInhalt).map(i => i.init === json || i.init === formular ? i.init.body : null), ["{}", "form-name=kuendigung"], `${wie}: Kündigung mit ihrem Inhalt`);
    const anfrage = new Request("https://skill-studios.com/api/kuendigung", { method: "POST", body: "{}" });
    await b.win.fetch(anfrage);
    assert.equal(n.inhalt.at(-1).input, anfrage, `${wie}: fetch mit Request kommt als derselbe Request an`);
    /* Dasselbe XMLHttpRequest erneut geöffnet: Es gilt das Ziel des letzten open. Erst Werbung, dann eigenes Ziel geht raus, umgekehrt nicht */
    const vorXhr = n.gesendet.length;
    const x1 = new b.win.XMLHttpRequest(); x1.open("POST", "https://www.facebook.com/tr/"); x1.open("POST", "/api/kuendigung"); x1.send("zweites open");
    const x2 = new b.win.XMLHttpRequest(); x2.open("POST", "/api/kuendigung"); x2.open("POST", "https://bzr.openai.com/v1/e"); x2.send("x");
    const x3 = new b.win.XMLHttpRequest(); x3.open("GET", "https://www.facebook.com/tr/"); x3.send(); x3.open("POST", "/api/x"); x3.send("danach");
    assert.deepEqual(n.gesendet.slice(vorXhr), ["xhr https://skill-studios.com/api/kuendigung", "xhr https://skill-studios.com/api/x"], `${wie}: XMLHttpRequest wiederverwendet`);
    assert.deepEqual(n.inhalt.slice(-2).map(i => [i.methode, i.daten]), [["POST", "zweites open"], ["POST", "danach"]], `${wie}: mit Methode und Inhalt`);
    /* Attributname in jeder Schreibweise, wie ihn der Browser bei HTML-Elementen nimmt: SRC ist src */
    const vorGross = n.gesendet.length;
    for (const k of ["HTMLImageElement", "HTMLScriptElement", "HTMLIFrameElement"]) for (const name of ["SRC", "Src", "sRc"]) new b.win[k]().setAttribute(name, "https://www.facebook.com/tr/");
    assert.equal(n.gesendet.length, vorGross, `${wie}: setAttribute("SRC") mit Werbe-Ziel verworfen`);
    for (const k of ["HTMLImageElement", "HTMLScriptElement", "HTMLIFrameElement"]) new b.win[k]().setAttribute("SRC", "/img/logo-white.svg");
    assert.equal(n.gesendet.length, vorGross + 3, `${wie}: setAttribute("SRC") mit eigenem Ziel geht durch`);
    /* Andere Attribute und andere Elemente bleiben, ebenso ein Formular mit verdecktem action-Feld oder mit eigenem Knopf */
    const vorRest = n.gesendet.length;
    const img = new b.win.HTMLImageElement(); img.setAttribute("alt", "https://www.facebook.com/tr"); assert.equal(img.attribute.alt, "https://www.facebook.com/tr");
    const a = new b.win.Element("a"); a.setAttribute("src", "https://www.facebook.com/tr"); assert.equal(n.gesendet.length, vorRest + 1, `${wie}: nur img, script und iframe`);
    const verdeckt = new b.win.HTMLFormElement("https://www.facebook.com/tr"); Object.defineProperty(verdeckt, "action", { value: { name: "action" } });
    verdeckt.submit(); verdeckt.requestSubmit();
    const knopf = { hasAttribute: (x) => x === "formaction", formAction: "https://www.facebook.com/tr" };
    new b.win.HTMLFormElement("/api/kuendigung").requestSubmit(knopf);
    assert.equal(n.gesendet.length, vorRest + 1, `${wie}: Ziel des Formulars über den Prototyp, formaction des Knopfs zählt`);
    new b.win.HTMLFormElement("https://www.facebook.com/tr").requestSubmit({ hasAttribute: (x) => x === "formaction", formAction: "https://skill-studios.com/api/x" });
    assert.equal(n.gesendet.at(-1), "requestSubmit https://skill-studios.com/api/x", `${wie}: eigener Knopf an fremdem Formular geht an das eigene Ziel`);
    /* submit nimmt keinen Knopf wie im Browser: Auch mit einem Argument zählt das Ziel des Formulars */
    const vorSubmit = n.gesendet.length;
    new b.win.HTMLFormElement("https://www.facebook.com/tr").submit({ hasAttribute: (x) => x === "formaction", formAction: "https://skill-studios.com/api/x" });
    assert.equal(n.gesendet.length, vorSubmit, `${wie}: submit mit Argument geht nicht an das Werbe-Ziel des Formulars`);
  }
});

test("Netzwerk-Sperre: open von XMLHttpRequest bekommt im stummen Dokument jedes Argument, synchron mit false und mit Nutzer und Passwort", async () => {
  for (const [wie, opts, weg] of [["vor dem Neuladen", { local: zustimmung() }, "klick"], ["ohne Speicher, ohne Neuladen", { blocked: "session", local: zustimmung() }, "klick"], ["Zurück und Vor", { local: zustimmung() }, "pop"]]) {
    const b = browser("https://skill-studios.com/probetraining", opts);
    const n = netz(b.win);
    const m = await app();
    start(m); m.adFree.guardAdFreeLinks();
    const vorher = n.stand().open;
    if (weg === "klick") m.adFree.onAdFreeClick(linkKlick("/kuendigung"));
    else { b.win.history.pushState(null, "", "/kuendigung"); b.win.dispatchEvent(new Event("popstate")); }
    assert.notEqual(n.stand().open, vorher, `${wie}: open ersetzt`);
    /* Eigene Ziele: open bekommt genau die Argumente des Aufrufs, also auch async false (synchron) und Nutzer und Passwort, und send geht raus */
    for (const url of ["/api/kuendigung", "https://skill-studios.com/api/x", "https://api.stripe.com/v1/payment_intents"]) {
      for (const args of [["POST", url, false], ["GET", url, true, "testnutzer", "testpasswort"]]) {
        const vor = n.gesendet.length;
        const x = new b.win.XMLHttpRequest(); x.open(...args); x.send("inhalt");
        assert.deepEqual(x.alle, args, `${wie}: open mit allen ${args.length} Argumenten ${url}`);
        assert.equal(x.async, args[2], `${wie}: ${args[2] ? "asynchron" : "synchron"} ${url}`);
        assert.deepEqual(n.gesendet.slice(vor), [`xhr ${n.abs(url)}`], `${wie}: geht raus ${url}`);
        assert.deepEqual([n.inhalt.at(-1).methode, n.inhalt.at(-1).daten], [args[0], "inhalt"], `${wie}: mit Methode und Inhalt ${url}`);
      }
    }
    /* Werbe-Ziel mit denselben Formen: open bekommt sie ebenso, send verwirft */
    const vorWerbung = n.gesendet.length;
    for (const args of [["POST", "https://www.facebook.com/tr/", false], ["GET", "https://bzr.openai.com/v1/e", true, "testnutzer", "testpasswort"]]) {
      const x = new b.win.XMLHttpRequest(); x.open(...args); x.send("x");
      assert.deepEqual(x.alle, args, `${wie}: open mit allen Argumenten ${args[1]}`);
    }
    assert.equal(n.gesendet.length, vorWerbung, `${wie}: nichts an Meta oder OpenAI`);
  }
});

test("isAdUrl: Meta, Google Ads und OpenAI mit Subdomains, google.<tld> nur mit Pfaden der Messung, relative Adressen zur Seite, Unlesbares geht durch", async () => {
  browser("https://skill-studios.com/kuendigung");
  const m = await app();
  const ist = m.adRequests.isAdUrl;
  for (const u of WERBUNG) assert.equal(ist(u), true, u);
  for (const u of [new URL("https://www.facebook.com/tr"), new Request("https://bzr.openai.com/v1/e"), "https://facebook.com/x", "https://openai.com/", "https://www.google.co.uk/pagead/x", "https://google.com.au/ccm/collect", "https://www.google.com/ADS/x", "http://www.googletagmanager.com/gtm.js",
    "https://www.google.de/pagead/x", "https://google.de/pagead/x", "https://WWW.Google.DE./rmkt/x"])
    assert.equal(ist(u), true, String(u.url || u));
  /* google.<tld> am Host verankert: vorne ganzer Name oder Subdomain, hinten nichts mehr dahinter */
  for (const u of [...EIGEN, "tr?ev=PageView", "pagead/1p-conversion/x", "/pagead/1p-conversion/x", "https://www.google.com/", "https://www.google.com/search?q=pagead", "https://www.google.de/adsense-nicht", "https://calendar.google.com/calendar/u/0/r", "https://googleapis.com/pagead/x", "https://www.gstatic.com/pagead/x",
    "https://notgoogle.de/pagead/x", "https://www.notgoogle.com/ccm/collect", "https://google.de.example.org/pagead/x", "https://www.google.com.example.org/ads/x", "https://skill-studios.com/google.de/pagead/x"])
    assert.equal(ist(u), false, u);
  for (const u of ["http://[", "https://exa mple.com/", { toString() { throw new Error("kaputt"); } }, undefined, null, 42]) assert.equal(ist(u), false, String(typeof u));
});

test("CSP und Sperre passen zusammen: jeder Host von Meta, Google Ads und OpenAI in netlify.toml zählt als Werbe-Endpunkt, die eigenen nicht", async () => {
  browser("https://skill-studios.com/");
  const m = await app();
  const ist = m.adRequests.isAdUrl;
  const csp = (await read("netlify.toml")).match(/Content-Security-Policy = "([^"]+)"/)[1];
  const hosts = new Set(), selbst = [];
  for (const d of csp.split(";")) for (const v of d.trim().split(/\s+/).slice(1)) { if (/^https:\/\//.test(v)) hosts.add(v.slice(8)); else if (v === "'self'") selbst.push(d.trim().split(/\s+/)[0]); }
  assert.ok(selbst.length >= 5, "'self' in den Richtlinien");
  /* Eigene Hosts (Stripe, Magicline, Schriften, Google Kalender, mywellness) mit ihren üblichen Pfaden: nie gesperrt */
  const EIGENE = { "js.stripe.com": "/v3/", "api.stripe.com": "/v1/x", "m.stripe.network": "/inner.html", "r.stripe.com": "/b", "*.stripe.com": "/x", "hooks.stripe.com": "/redirect/x",
    "skillathletic.api.magicline.com": "/connect/v1/rate-bundle", "fonts.googleapis.com": "/css2?family=Bebas+Neue", "fonts.gstatic.com": "/s/x.woff2",
    "calendar.google.com": "/calendar/embed?src=x", "widgets.mywellness.com": "/x" };
  /* Werbe-Hosts: Meta, Google Ads, OpenAI. Google-Hosts mit einem typischen Pfad der Messung, die anderen auch ohne */
  const WERBE = /(^|\.)(facebook\.(com|net)|google\.[a-z]{2,3}(\.[a-z]{2})?|doubleclick\.net|googleadservices\.com|googlesyndication\.com|googletagmanager\.com|google-analytics\.com|openai\.com)$/;
  let werbung = 0;
  for (const h of hosts) {
    const host = h.replace(/^\*\./, "x.");
    if (h in EIGENE) { assert.equal(ist(`https://${host}/`), false, h); assert.equal(ist(`https://${host}${EIGENE[h]}`), false, h); continue; }
    assert.match(h, WERBE, `${h}: weder eigener Host noch Meta, Google Ads oder OpenAI, im Test einordnen und in src/lib/adRequests.ts prüfen`);
    const google = /(^|\.)google\.[a-z]{2,3}(\.[a-z]{2})?$/.test(host);
    for (const pfad of google ? ["/pagead/1p-conversion/123/", "/ccm/collect", "/rmkt/collect/123/", "/ads/ga-audiences"] : ["/", "/tr/", "/pagead/conversion/123/", "/v1/e"])
      assert.equal(ist(`https://${host}${pfad}`), true, `${h}${pfad}`);
    if (google) assert.equal(ist(`https://${host}/maps/place/x`), false, `${h}: ohne Pfad der Messung frei`);
    werbung++;
  }
  assert.ok(werbung >= 12, `Werbe-Hosts in der CSP: ${werbung}`);
  for (const h of Object.keys(EIGENE)) assert.ok(hosts.has(h), `${h} steht in der CSP`);
  assert.equal(ist("https://skill-studios.com/api/kuendigung"), false, "'self'");
});

test("Neuladen und Zurück oder Vor behalten ihre Stelle: sofort statt weich bis eine Sekunde nach dem Laden, beim ersten Anzeigen nicht nach oben", async () => {
  for (const [nav, erwartet] of [["reload", true], ["back_forward", true], ["navigate", false], ["", false]]) {
    browser("https://skill-studios.com/kuendigung", { nav });
    const m = await app();
    assert.equal(m.urlSecrets.restoresScroll(), erwartet, nav || "unbekannt");
  }
  /* index.html beginnt mit scroll-behavior auto, eine Sekunde nach dem Laden gilt wieder src/styles/index.css (weich) */
  const b = browser("https://skill-studios.com/kuendigung", { nav: "reload" });
  const m = await app();
  b.doc.documentElement.style.scrollBehavior = "auto";
  m.urlSecrets.smoothScrollAfterLoad();
  await new Promise(r => setTimeout(r, 300));
  assert.equal(b.doc.documentElement.style.scrollBehavior, "auto", "vor dem Laden sofort");
  b.win.dispatchEvent(new Event("load"));
  await new Promise(r => setTimeout(r, 900));
  assert.equal(b.doc.documentElement.style.scrollBehavior, "auto", "kurz nach dem Laden noch sofort");
  await new Promise(r => setTimeout(r, 250));
  assert.equal(b.doc.documentElement.style.scrollBehavior, "", "danach wieder weich");
  const html = await read("index.html"), main = await read("src/main.tsx"), appSrc = await read("src/App.tsx");
  assert.match(html, /^<!doctype html>\n(<!--[\s\S]*?-->\n)?<html lang="de" style="scroll-behavior:auto">/);
  assert.match(main, /\nsmoothScrollAfterLoad\(\);/);
  /* Beim ersten Anzeigen nach Neuladen oder Zurück und Vor weder nach oben noch zur Sprungmarke (keepRestoredView), danach wie gewohnt */
  assert.match(appSrc, /const restored = useRef\(keepRestoredView\(\)\);\n  useEffect\(\(\) => \{\n    const keep = restored\.current; restored\.current = false;\n(    \/\*[^\n]*\*\/\n)?    if \(!keep\) leftFirstView\(\);\n    if \(keep\) return;\n(    \/\*[\s\S]*?\*\/\n)?    if \(!hash\) \{ if \(navType === "POP"\) window\.scrollTo\(0, 0\); else toTopNow\(\); return; \}\n/);
  assert.match(appSrc, /\nimport \{ toTopNow \} from "@\/lib\/holdView";\n/);
  /* Links und navigate sofort nach oben, Zurück und Vor in der App wie bisher weich (der Browser stellt dabei oft die Stelle her) */
  /* Beim Start vor dem Rendern: merken, ob jemand schon selbst scrollt, bevor der Hub seine Stelle herstellt */
  assert.match(main, /\nwatchUserScroll\(\);\n[\s\S]*hydrateRoot/);
  /* Links und Ankerlinks in der App nie weich: Ein noch laufender Weg nach oben überschrieb sonst die Stelle, die der Browser bei einem
     schnellen Zurück herstellt */
  assert.match(appSrc, /el\.scrollIntoView\(\{ behavior: "instant" as ScrollBehavior \}\)/);
  const holdSrc22 = await read("src/lib/holdView.ts");
  assert.match(holdSrc22, /\nexport function toTopNow\(\): void \{\n  try \{ window\.scrollTo\(\{ top: 0, left: 0, behavior: "instant" as ScrollBehavior \}\); \} catch \{ window\.scrollTo\(0, 0\); \}\n\}/);
  assert.equal((appSrc.match(/keepRestoredView\(\)/g) || []).length, 1, "ScrollManager fragt einmal, beim ersten Anzeigen");
  assert.equal(/restoresScroll/.test(appSrc), false, "App.tsx entscheidet nur über keepRestoredView");
});

test("Einbau: Liste an einer Stelle, Prüfung in jedem Lader und jeder Ereignis-Funktion, Sicherheitsnetz in App.tsx, Klick-Wächter in main.tsx", async () => {
  const pixel = await read("src/lib/pixel.ts"), oaiq = await read("src/lib/oaiq.ts"), gads = await read("src/lib/gads.ts"), events = await read("src/lib/events.ts");
  assert.match(pixel, /export const AD_FREE_PATHS = \["\/weihnachten", "\/kuendigung", "\/widerruf", "\/kursplan", "\/challenge\/hub", "\/challenge\/coach"\] as const;/);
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
  /* Jedes Neuladen für eine werbefreie Seite geht über reloadForAdFree: Quelle übergeben, stumm schalten, dann reloadAt, bei Zurück und Vor
     mit Platz für die Stelle (roomForRestore) nach dem nächsten Bild und einem Task (afterRestore), gleich zurückgenommen, wenn location.reload wirft. Sonst ruft niemand
     reloadAt oder roomForRestore */
  assert.match(adFree, /function reloadForAdFree\(to\?: string, top\?: boolean, later = false\) \{\n  handOverLandingSource\(\);\n  silenceForReload\(\);\n  let undo = \(\) => \{\};\n  const go = \(\) => \{ reloading = true; try \{ if \(!reloadAt\(to, top\)\) undo\(\); \} finally \{ reloading = false; \} \};\n  if \(!later\) \{ go\(\); return; \}\n  instantScroll\(\);\n  undo = roomForRestore\(\);\n  afterRestore\(go\);\n\}/);
  assert.match(adFree, /  if \(!leaveForAdFree\(false, true\)\) return false;\n  e\.stopImmediatePropagation\?\.\(\);/, "popstate: Neuladen später (afterRestore)");
  /* Jedes popstate nimmt zuerst, vor allen Prüfungen, den Platz eines abgebrochenen Neuladens zurück. Sonst nimmt ihn nur reloadForAdFree
     zurück, über den Rückgabewert von roomForRestore, wenn location.reload wirft */
  assert.match(adFree, /export function onAdFreePop\(e: \{ stopImmediatePropagation\?: \(\) => void \}\): boolean \{\n  undoRoom\(\);\n  if \(typeof window === "undefined"/, "popstate: zuerst undoRoom");
  /* Die Netzwerk-Sperre nur im stummen Dokument: zuerst in silenceForReload, sonst nirgends */
  assert.match(adFree, /export function silenceForReload\(\) \{\n  blockAdRequests\(\);\n  silenceAds\(\);\n  silenceOaiq\(\);\n  silenceGads\(\);\n\}/);
  const { readdir } = await import("node:fs/promises");
  const quellen = (await readdir(file("src"), { recursive: true })).filter(f => /\.(ts|tsx)$/.test(f));
  for (const f of quellen) {
    const text = await read("src/" + f);
    assert.equal((text.match(/\breloadAt\(/g) || []).length, f === "lib/adFree.ts" || f === "lib/urlSecrets.ts" ? 1 : 0, f);
    assert.equal((text.match(/\broomForRestore\(/g) || []).length, f === "lib/adFree.ts" || f === "lib/urlSecrets.ts" ? 1 : 0, `${f}: roomForRestore`);
    assert.equal((text.match(/\bundoRoom\(/g) || []).length, f === "lib/adFree.ts" ? 2 : f === "lib/urlSecrets.ts" ? 1 : 0, `${f}: undoRoom (popstate und navigateerror)`);
    assert.equal((text.match(/navigateerror"/g) || []).length, f === "lib/adFree.ts" ? 1 : 0, `${f}: navigateerror nur in guardAdFreeLinks`);
    assert.equal((text.match(/\bblockAdRequests\(/g) || []).length, f === "lib/adFree.ts" || f === "lib/adRequests.ts" ? 1 : 0, `${f}: blockAdRequests`);
  }
  /* /widerruf selbst ruft keine Messung auf (Name, E-Mail und Vertragsnummer im Formular) */
  const widerruf = await read("src/pages/Widerruf.tsx");
  assert.equal(/from "@\/lib\/(pixel|oaiq|gads|events)"|\b(track|trackCta|trackEvent|oaiqMeasure|gadsLead|gadsPurchase|afterConsent)\(|\b(fbq|gtag|oaiq|dataLayer)\b/.test(widerruf), false, "Widerruf.tsx ohne Messung");
  /* Kauf auf /challenge/danke: nie im Testmodus, nie auf einer werbefreien Seite oder im stummen Dokument (startChallengePurchase, das
     Verhalten prüft der Test zur Kaufmeldung unten), jeder Zeitgeber über later, kein Schedule im Kursplan */
  const danke = await read("src/pages/ChallengeDanke.tsx"), kursplan = await read("src/pages/Kursplan.tsx");
  assert.match(danke, /if \(typeof window === "undefined" \|\| !sessionId \|\| adFreePath\(\) \|\| testModeActive\(\)\) return \(\) => \{\};/);
  assert.match(danke, /\n  useEffect\(\(\) => startChallengePurchase\(sessionId\), \[sessionId\]\);/);
  assert.equal(/\bsetTimeout\(send|setTimeout\(fire|setTimeout\(\(\) => send/.test(danke), false, "jeder Zeitgeber des Kaufs über later");
  assert.equal(/track\("Schedule"/.test(kursplan), false);
  assert.match(appSrc, /if \(adFreePath\(pathname\)\) return;\n[^\n]*\n[^\n]*\n    const metaBefore = typeof window !== "undefined" && !!window\.fbq;\n    if \(adFreePath\(from\)\) resumeAds\(\);\n    if \(metaBefore\) track\("PageView"\);\n    oaiqPageView\(pathname\);/);
  assert.match(main, /^(\/\*[\s\S]*?\*\/\n)?import "\.\/lib\/cleanAddress";/, "cleanAddress bleibt der erste Import");
  assert.match(main, /\nguardAdFreeLinks\(\);/);
  assert.match(await read("CLAUDE.md"), /Werbefreie Seiten/);
  assert.match(await read("package.json"), /"test:werbefrei": "node --no-warnings --test scripts\/test-werbefrei\.mjs"/);
});

test("Zurück und Vor: noch in popstate bekommt das alte Dokument eine große Mindesthöhe und overflow-anchor none, damit der Browser die Stelle des Eintrags nicht kürzt und nicht über ein Element der verlassenen Seite herstellt, nie beim Link, beim Sicherheitsnetz und ohne Speicher, gleich zurück, wenn location.reload wirft", async () => {
  const hoehe = (b) => b.doc.documentElement.style.minHeight || "", anker = (b) => b.doc.documentElement.style.overflowAnchor || "";
  /* Wie nach dem Absenden ganz unten auf /kuendigung: Der Router zeigt die kurze Bestätigung, ihre Skripte laden, dann Zurück */
  let b = browser("https://skill-studios.com/kuendigung-bestaetigt", { local: zustimmung() });
  let m = await app();
  start(m);
  b.win.history.pushState(null, "", "/kuendigung");
  let gestoppt = false;
  assert.equal(m.adFree.onAdFreePop({ stopImmediatePropagation() { gestoppt = true; } }), true);
  /* Schon bei der Rückkehr aus onAdFreePop, also bevor der Browser nach popstate die Stelle herstellt, mit gleich angewendetem Layout */
  const h = hoehe(b);
  assert.ok(/^\d+px$/.test(h) && parseInt(h, 10) >= 100000, `große Mindesthöhe vor der Rückkehr aus popstate (${h || "keine"})`);
  assert.equal(anker(b), "none", "kein Anker vor der Rückkehr aus popstate");
  assert.deepEqual(b.ops, ["push /kuendigung", "stil auto", `layout ${h} none`], "Layout mit neuer Höhe und ohne Anker, noch kein Neuladen");
  assert.equal(gestoppt, true);
  await tick();
  assert.deepEqual(b.reloads, ["/kuendigung"]); assert.deepEqual([hoehe(b), anker(b)], [h, "none"], "bleibt bis zum neuen Dokument");
  /* Wirft location.reload, bleibt das Dokument und bekommt seine Höhe gleich zurück */
  b = browser("https://skill-studios.com/kuendigung-bestaetigt", { local: zustimmung(), reloadThrows: true });
  m = await app();
  start(m);
  b.win.history.pushState(null, "", "/kuendigung");
  assert.equal(m.adFree.onAdFreePop({}), true);
  assert.deepEqual([hoehe(b), anker(b)], [h, "none"]);
  await tick();
  assert.deepEqual(b.reloads, []); assert.deepEqual([hoehe(b), anker(b)], ["", ""], "nach dem gescheiterten Neuladen wie vorher");
  /* Link (oben oder Sprungmarke), Sicherheitsnetz in src/App.tsx (navigate im Code) und ohne Speicher oder ohne gespeicherte Wahl (das
     Dokument bleibt sichtbar und zeigt die werbefreie Seite selbst): nie */
  const pop = (m2, b2) => { b2.win.history.pushState(null, "", "/kuendigung"); return m2.adFree.onAdFreePop({}); };
  for (const [wie, opts, los, neu] of [
    ["Link", { local: zustimmung() }, (m2) => m2.adFree.onAdFreeClick(linkKlick("/kuendigung")), true],
    ["Link mit Sprungmarke", { local: zustimmung() }, (m2) => m2.adFree.onAdFreeClick(linkKlick("/kursplan#termin")), true],
    ["Sicherheitsnetz oben", { local: zustimmung() }, (m2, b2) => { b2.win.history.pushState(null, "", "/kuendigung"); return m2.adFree.leaveForAdFree(true); }, true],
    ["Sicherheitsnetz ohne top", { local: zustimmung() }, (m2, b2) => { b2.win.history.pushState(null, "", "/kuendigung"); return m2.adFree.leaveForAdFree(false); }, true],
    ["Zurück ohne sessionStorage", { blocked: "session", local: zustimmung() }, pop, false],
    ["Zurück ohne gespeicherte Wahl", { blocked: "local" }, pop, false],
    ["Zurück ohne jeden Speicher", { blocked: true }, pop, false],
  ]) {
    const b2 = browser("https://skill-studios.com/kuendigung-bestaetigt", opts);
    const m2 = await app();
    start(m2);
    if (opts.blocked === "local" || opts.blocked === true) klick(m2, "accepted"); // Wahl dann nur im Arbeitsspeicher
    assert.equal(m2.adFree.adScriptsLoaded(), true, `${wie}: Skript geladen`);
    assert.equal(los(m2, b2), neu, wie);
    assert.deepEqual([hoehe(b2), anker(b2)], ["", ""], `${wie}: keine Mindesthöhe, Anker wie immer`);
    await tick();
    assert.deepEqual([hoehe(b2), anker(b2)], ["", ""], `${wie}: auch danach nicht`); assert.equal(b2.ops.some(o => o.startsWith("layout")), false, wie);
    assert.equal(b2.reloads.length, neu ? 1 : 0, `${wie}: neu geladen ${neu}`);
  }
});

/* Für die Tests zum Platz: Stil am html-Element, Platz von roomForRestore, eigene Werte vor dem Platz (im Browser sonst leer, hier gesetzt,
   damit Zurücknehmen genau sie zeigen muss und nicht leer oder die des Platzes) und Zurück oder Vor im selben Dokument. Im Ersatz endet das
   Dokument nach reload nicht, wie im Browser, wenn Vor, ein zweites Zurück oder ein Stopp das Neuladen abbricht. */
const stil = (b) => [b.doc.documentElement.style.minHeight, b.doc.documentElement.style.overflowAnchor];
const PLATZ = ["100000px", "none"];
const eigeneWerte = (b) => { const st = b.doc.documentElement.style; st.minHeight = "1px"; st.overflowAnchor = "auto"; return ["1px", "auto"]; };
const zurueckAuf = (b, pfad) => { b.win.history.pushState(null, "", pfad); b.win.dispatchEvent(new Event("popstate")); };
/* Navigation API wie in Chromium (geprüft im Browser): window.navigation als EventTarget, navigateerror löst der Test dort aus, wo Chromium
   es im alten Dokument meldet. Beim Stopp (Esc, Stopp-Knopf) eines ausstehenden Neuladens, vor dem popstate von Vor oder einem zweiten Zurück,
   das es abbricht, und noch im Aufruf eines zweiten location.reload, solange das erste aussteht (mitNavigation unten). */
const abbruch = (nav) => nav.dispatchEvent(new Event("navigateerror"));
function mitNavigation(b) {
  const nav = b.win.navigation = new EventTarget();
  let aus = false; const reload = b.win.location.reload;
  b.win.location.reload = () => { if (aus) abbruch(nav); reload(); aus = true; };
  /* Stopp, Vor und Zurück beenden das ausstehende Neuladen */
  const stopp = () => { if (aus) { aus = false; abbruch(nav); } };
  return { nav, stopp, zurueck: (pfad) => { stopp(); zurueckAuf(b, pfad); } };
}

test("Zweimal Zurück oder Vor auf werbefreie Einträge, das Neuladen kam nicht: die Werte von vorher einmal gemerkt und genau zurück, auf einem normalen Eintrag und wenn das Neuladen wirft", async () => {
  /* Zwei werbefreie Einträge nacheinander, beide Neuladen kamen nicht, dann ein normaler Eintrag */
  let b = browser("https://skill-studios.com/", { local: zustimmung() });
  let m = await app();
  start(m); m.adFree.guardAdFreeLinks();
  let router = 0; b.win.addEventListener("popstate", () => { router++; });
  const alt = eigeneWerte(b);
  zurueckAuf(b, "/kuendigung");
  assert.deepEqual(stil(b), PLATZ, "erster werbefreier Eintrag: Platz");
  await tick();
  zurueckAuf(b, "/kursplan");
  assert.deepEqual(stil(b), PLATZ, "zweiter werbefreier Eintrag: wieder Platz");
  await tick();
  assert.deepEqual(b.reloads, ["/kuendigung", "/kursplan"]); assert.equal(router, 0, "der Router sieht beide nicht");
  zurueckAuf(b, "/");
  assert.equal(router, 1, "normaler Eintrag: der Router zeigt ihn");
  assert.deepEqual(stil(b), alt, "genau die Werte von vor dem ersten Platz, nicht die des Platzes");
  await tick();
  assert.deepEqual(b.reloads, ["/kuendigung", "/kursplan"], "kein weiteres Neuladen");
  /* Zwei werbefreie Einträge nacheinander, das zweite Neuladen wirft: das Dokument bleibt mit den Werten von vorher */
  b = browser("https://skill-studios.com/", { local: zustimmung() });
  m = await app();
  start(m); m.adFree.guardAdFreeLinks();
  const alt2 = eigeneWerte(b);
  zurueckAuf(b, "/kuendigung"); await tick();
  b.win.location.reload = () => { throw new Error("SecurityError: reload"); };
  zurueckAuf(b, "/challenge/hub");
  assert.deepEqual(stil(b), PLATZ);
  await tick();
  assert.deepEqual(stil(b), alt2, "Neuladen wirft: genau die Werte von vorher, nicht die des ersten Platzes");
  /* Unmittelbar: zweimal roomForRestore ohne Zurücknehmen dazwischen merkt sich die Werte nur einmal. Zurücknehmen ohne Platz tut nichts */
  b = browser("https://skill-studios.com/");
  m = await app();
  const alt3 = eigeneWerte(b);
  m.urlSecrets.roomForRestore();
  const weg = m.urlSecrets.roomForRestore();
  assert.deepEqual(stil(b), PLATZ);
  weg();
  assert.deepEqual(stil(b), alt3, "einmal gemerkt, genau zurück");
  b.doc.documentElement.style.minHeight = "2px";
  m.urlSecrets.undoRoom(); weg();
  assert.deepEqual(stil(b), ["2px", "auto"], "ohne Platz ändert Zurücknehmen nichts");
});

test("Neuladen nach Zurück abgebrochen, dann Vor oder Zurück auf einen normalen Eintrag: Platz weg, der Router zeigt ihn in seiner Höhe. Nach einem Stopp ohne Navigation API bleibt der Platz bis zum nächsten popstate. Beim Link, beim Sicherheitsnetz und ohne Speicher nie Platz, auch popstate ändert dort nichts", async () => {
  /* Wie adv-cancel: auf der Bestätigung Zurück auf /kuendigung, das Neuladen steht aus, dann Vor zurück auf die Bestätigung */
  let b = browser("https://skill-studios.com/kuendigung-bestaetigt", { local: zustimmung() });
  let m = await app();
  start(m); m.adFree.guardAdFreeLinks();
  let router = 0; b.win.addEventListener("popstate", () => { router++; });
  zurueckAuf(b, "/kuendigung");
  assert.deepEqual(stil(b), PLATZ);
  await tick();
  assert.deepEqual(b.reloads, ["/kuendigung"]);
  zurueckAuf(b, "/kuendigung-bestaetigt");
  assert.deepEqual(stil(b), ["", ""], "Platz weg, Anker wie immer");
  assert.equal(router, 1, "der Router zeigt den Eintrag");
  await tick();
  assert.deepEqual(b.reloads, ["/kuendigung"], "kein weiteres Neuladen");
  assert.equal(b.ops.filter(o => o.startsWith("layout")).length, 1, "kein neuer Platz");
  /* Stopp ohne Navigation API (kein Ereignis): Der Platz bleibt, auch auf einer Seite, die man danach in der App über einen Link öffnet, bis
     zum nächsten popstate */
  b = browser("https://skill-studios.com/", { local: zustimmung() });
  m = await app();
  start(m); m.adFree.guardAdFreeLinks();
  zurueckAuf(b, "/kursplan"); await tick();
  assert.equal(m.adFree.onAdFreeClick(linkKlick("/probetraining")), false);
  b.win.history.pushState(null, "", "/probetraining");
  assert.deepEqual(stil(b), PLATZ, "nach einem Stopp bleibt der Platz, auch nach einem Link in der App");
  zurueckAuf(b, "/");
  assert.deepEqual(stil(b), ["", ""], "das nächste popstate nimmt ihn zurück");
  /* Link, Sicherheitsnetz und ohne Speicher: nie Platz, und popstate danach lässt die eigenen Werte am html-Element, wie sie sind */
  for (const [wie, opts, los] of [
    ["Link", { local: zustimmung() }, (m2) => m2.adFree.onAdFreeClick(linkKlick("/kuendigung"))],
    ["Link mit Sprungmarke", { local: zustimmung() }, (m2) => m2.adFree.onAdFreeClick(linkKlick("/kursplan#termin"))],
    ["Sicherheitsnetz", { local: zustimmung() }, (m2, b2) => { b2.win.history.pushState(null, "", "/kuendigung"); return m2.adFree.leaveForAdFree(true); }],
    ["Zurück ohne sessionStorage", { blocked: "session", local: zustimmung() }, (m2, b2) => zurueckAuf(b2, "/kuendigung")],
    ["Zurück ohne gespeicherte Wahl", { blocked: "local" }, (m2, b2) => zurueckAuf(b2, "/kuendigung")],
    ["Zurück ohne jeden Speicher", { blocked: true }, (m2, b2) => zurueckAuf(b2, "/kuendigung")],
  ]) {
    const b2 = browser("https://skill-studios.com/kuendigung-bestaetigt", opts);
    const m2 = await app();
    start(m2); m2.adFree.guardAdFreeLinks();
    if (opts.blocked === "local" || opts.blocked === true) klick(m2, "accepted"); // Wahl dann nur im Arbeitsspeicher
    assert.equal(m2.adFree.adScriptsLoaded(), true, `${wie}: Skript geladen`);
    const alt = eigeneWerte(b2);
    los(m2, b2); await tick();
    assert.deepEqual(stil(b2), alt, `${wie}: nie Platz`);
    zurueckAuf(b2, "/kuendigung-bestaetigt"); await tick();
    assert.deepEqual(stil(b2), alt, `${wie}: popstate auf einen normalen Eintrag ändert die eigenen Werte nicht`);
    if (opts.blocked) { zurueckAuf(b2, "/kursplan"); await tick(); assert.deepEqual(stil(b2), alt, `${wie}: ohne Speicher auch popstate auf einen werbefreien nicht`); }
    assert.equal(b2.ops.some(o => o.startsWith("layout")), false, `${wie}: kein Layout für Platz`);
  }
});

test("Stopp während des Neuladens nach Zurück, mit Navigation API: navigateerror nimmt den Platz mit genau den Werten von vorher zurück, sonst ändert sich nichts, kein Neuladen, kein Ereignis für den Router, das Dokument bleibt stumm", async () => {
  const b = browser("https://skill-studios.com/", { local: zustimmung() });
  const { nav, stopp } = mitNavigation(b);
  const n = netz(b.win);
  const m = await app();
  start(m); m.adFree.guardAdFreeLinks();
  let router = 0; b.win.addEventListener("popstate", () => { router++; });
  let fehler = 0; nav.addEventListener("navigateerror", () => { fehler++; });
  const vorher = n.stand(), alt = eigeneWerte(b);
  zurueckAuf(b, "/kursplan");
  assert.deepEqual(stil(b), PLATZ, "Platz für die Stelle des Eintrags");
  await tick();
  assert.deepEqual(b.reloads, ["/kursplan"], "das Neuladen steht aus");
  const ops = b.ops.length, befehle = b.win.fbq.queue.length;
  stopp();
  assert.equal(fehler, 1, "Chromium meldet den Stopp mit navigateerror");
  assert.deepEqual(stil(b), [alt[0], "none"], "Mindesthöhe genau wie vorher, overflow-anchor none bleibt (sonst öffnete ein späteres Neuladen über einen Anker der verlassenen Seite)");
  await tick();
  assert.deepEqual(b.reloads, ["/kursplan"], "kein neues Neuladen");
  assert.deepEqual(b.ops.slice(ops), [], "kein Scrollen, kein Layout");
  assert.equal(router, 0, "kein Ereignis für den Router");
  /* Ein Link in der App danach: ohne Platz, das Dokument bleibt stumm bis zum nächsten Laden */
  assert.equal(m.adFree.onAdFreeClick(linkKlick("/probetraining")), false);
  b.win.history.pushState(null, "", "/probetraining");
  assert.deepEqual(stil(b), [alt[0], "none"], "keine Mindesthöhe auf der Seite danach, ohne Anker bis zum nächsten popstate oder Laden");
  assert.equal(m.pixel.adFreePath(), true, "stumm");
  m.adFree.resumeAds(); m.pixel.track("PageView");
  assert.equal(b.win.fbq.queue.length, befehle, "kein Befehl an Meta"); assert.equal(b.skripte.length, 3, "nichts neu geladen");
  assert.notEqual(n.stand().beacon, vorher.beacon, "Netzwerk-Sperre bleibt");
  assert.deepEqual(b.reloads, ["/kursplan"]); assert.equal(router, 0);
  /* Das nächste popstate gibt auch overflow-anchor genau zurück */
  zurueckAuf(b, "/");
  assert.deepEqual(stil(b), alt, "popstate: beide Werte wie vorher");
});

test("navigateerror ohne Platz ändert nichts: ohne Zurück, nach Link, Sicherheitsnetz, Zurück auf einen normalen Eintrag, ohne Speicher und nach dem Zurücknehmen", async () => {
  for (const [wie, opts, los] of [
    ["ohne Zurück", { local: zustimmung() }, () => {}],
    ["Link", { local: zustimmung() }, (m2) => m2.adFree.onAdFreeClick(linkKlick("/kuendigung"))],
    ["Link mit Sprungmarke", { local: zustimmung() }, (m2) => m2.adFree.onAdFreeClick(linkKlick("/kursplan#termin"))],
    ["Sicherheitsnetz", { local: zustimmung() }, (m2, b2) => { b2.win.history.pushState(null, "", "/kuendigung"); m2.adFree.leaveForAdFree(true); }],
    ["Zurück auf einen normalen Eintrag", { local: zustimmung() }, (m2, b2) => zurueckAuf(b2, "/probetraining")],
    ["Zurück ohne sessionStorage", { blocked: "session", local: zustimmung() }, (m2, b2) => zurueckAuf(b2, "/kuendigung")],
    ["Zurück ohne jeden Speicher", { blocked: true }, (m2, b2) => zurueckAuf(b2, "/kuendigung")],
  ]) {
    const b2 = browser("https://skill-studios.com/kuendigung-bestaetigt", opts);
    const { nav } = mitNavigation(b2);
    const m2 = await app();
    start(m2); m2.adFree.guardAdFreeLinks();
    if (opts.blocked === true) klick(m2, "accepted"); // Wahl dann nur im Arbeitsspeicher
    const alt = eigeneWerte(b2);
    los(m2, b2); await tick();
    const ops = b2.ops.length;
    abbruch(nav); abbruch(nav);
    assert.deepEqual(stil(b2), alt, `${wie}: eigene Werte bleiben`);
    assert.deepEqual(b2.ops.slice(ops), [], `${wie}: kein Schritt`);
  }
  /* Nach dem Zurücknehmen: weitere navigateerror ändern nichts, auch nicht Werte, die danach jemand anders setzt */
  const b = browser("https://skill-studios.com/", { local: zustimmung() });
  const { nav, stopp } = mitNavigation(b);
  const m = await app();
  start(m); m.adFree.guardAdFreeLinks();
  const alt = eigeneWerte(b);
  zurueckAuf(b, "/kuendigung"); await tick();
  stopp();
  assert.deepEqual(stil(b), [alt[0], "none"], "Stopp: Mindesthöhe zurück, overflow-anchor none bleibt");
  b.doc.documentElement.style.minHeight = "2px";
  abbruch(nav); abbruch(nav);
  assert.deepEqual(stil(b), ["2px", "none"], "weitere navigateerror ändern nichts, auch nicht eine Höhe, die danach jemand anders setzt");
  /* Das nächste popstate gibt nur noch overflow-anchor zurück, die Höhe von danach bleibt */
  zurueckAuf(b, "/");
  assert.deepEqual(stil(b), ["2px", "auto"], "popstate: overflow-anchor wie vorher, die Höhe bleibt");
  abbruch(nav);
  assert.deepEqual(stil(b), ["2px", "auto"], "danach ändert navigateerror nichts mehr");
  /* Stopp, dann Zurück auf einen werbefreien Eintrag: der neue Platz merkt sich die Höhe von jetzt und den Anker von vorher */
  zurueckAuf(b, "/kursplan"); await tick();
  assert.deepEqual(stil(b), PLATZ);
  stopp();
  assert.deepEqual(stil(b), ["2px", "none"]);
  b.doc.documentElement.style.minHeight = "4px";
  zurueckAuf(b, "/widerruf");
  assert.deepEqual(stil(b), PLATZ);
  zurueckAuf(b, "/");
  assert.deepEqual(stil(b), ["4px", "auto"], "Höhe von vor dem zweiten Platz, Anker von vor dem ersten");
});

test("Ohne Navigation API (kein window.navigation oder ohne addEventListener daran): nichts wirft, Klick und Zurück wie bisher, nach einem Stopp bleibt der Platz bis zum nächsten popstate", async () => {
  for (const [wie, navigation] of [["ohne window.navigation", undefined], ["window.navigation ohne addEventListener", {}], ["addEventListener keine Funktion", { addEventListener: "x" }]]) {
    const b = browser("https://skill-studios.com/", { local: zustimmung() });
    if (navigation !== undefined) b.win.navigation = navigation;
    const m = await app();
    start(m);
    assert.doesNotThrow(() => m.adFree.guardAdFreeLinks(), wie);
    let router = 0; b.win.addEventListener("popstate", () => { router++; });
    const alt = eigeneWerte(b);
    zurueckAuf(b, "/kursplan");
    assert.equal(router, 0, `${wie}: vor dem Router abgefangen`);
    await tick();
    assert.deepEqual(b.reloads, ["/kursplan"], wie);
    /* Stopp: ohne Ereignis bleibt der Platz, auch nach einem Link in der App */
    assert.equal(m.adFree.onAdFreeClick(linkKlick("/probetraining")), false);
    b.win.history.pushState(null, "", "/probetraining");
    assert.deepEqual(stil(b), PLATZ, `${wie}: Platz bleibt nach dem Stopp`);
    zurueckAuf(b, "/");
    assert.deepEqual(stil(b), alt, `${wie}: das nächste popstate nimmt ihn zurück`);
    assert.equal(router, 1, wie);
    /* Ein Klick auf eine werbefreie Seite in einem neuen Dokument lädt wie bisher neu */
    const b3 = browser("https://skill-studios.com/", { local: zustimmung() });
    if (navigation !== undefined) b3.win.navigation = navigation;
    const m3 = await app();
    start(m3); m3.adFree.guardAdFreeLinks();
    assert.equal(m3.adFree.onAdFreeClick(linkKlick("/kuendigung")), true, wie);
    assert.deepEqual(b3.reloads, ["/kuendigung"], wie);
  }
});

test("Mit Navigation API: Vor oder ein zweites Zurück bricht das Neuladen ab, navigateerror kommt vor deren popstate (so in Chromium). Ein zweiter werbefreier Eintrag bekommt neuen Platz, der bis zum neuen Dokument bleibt, ein normaler nicht", async () => {
  const b = browser("https://skill-studios.com/", { local: zustimmung() });
  const { stopp, zurueck } = mitNavigation(b);
  const m = await app();
  start(m); m.adFree.guardAdFreeLinks();
  let router = 0; b.win.addEventListener("popstate", () => { router++; });
  const alt = eigeneWerte(b);
  zurueckAuf(b, "/kuendigung"); await tick();
  assert.deepEqual(b.reloads, ["/kuendigung"]);
  /* Zweites Zurück auf /widerruf: erst navigateerror des abgebrochenen Neuladens, dann popstate */
  stopp();
  assert.deepEqual(stil(b), [alt[0], "none"], "navigateerror nimmt die Mindesthöhe schon vor dem popstate zurück");
  zurueckAuf(b, "/widerruf");
  assert.deepEqual(stil(b), PLATZ, "zweiter werbefreier Eintrag: neuer Platz");
  await tick();
  assert.deepEqual(b.reloads, ["/kuendigung", "/widerruf"]);
  assert.deepEqual(stil(b), PLATZ, "bleibt bis zum neuen Dokument");
  assert.equal(router, 0, "der Router sieht beide nicht");
  zurueck("/");
  assert.deepEqual(stil(b), alt, "Vor auf einen normalen Eintrag: Platz weg, genau die Werte von vorher");
  assert.equal(router, 1, "der Router zeigt ihn");
  await tick();
  assert.deepEqual(b.reloads, ["/kuendigung", "/widerruf"], "kein weiteres Neuladen");
});

test("Mit Navigation API, zweimal Zurück vor dem ersten Zeitgeber (so in Chromium): Das zweite Neuladen bricht das erste ab, dessen navigateerror kommt im Aufruf des zweiten und nimmt den Platz für den zweiten Eintrag nicht. Ein Stopp danach nimmt ihn, auch nachdem ein Neuladen geworfen hat", async () => {
  const b = browser("https://skill-studios.com/", { local: zustimmung() });
  const { nav, stopp } = mitNavigation(b);
  const m = await app();
  start(m); m.adFree.guardAdFreeLinks();
  let fehler = 0; nav.addEventListener("navigateerror", () => { fehler++; });
  const alt = eigeneWerte(b);
  zurueckAuf(b, "/kuendigung"); zurueckAuf(b, "/widerruf");
  assert.deepEqual(stil(b), PLATZ);
  await tick();
  assert.deepEqual(b.reloads, ["/widerruf", "/widerruf"], "beide Zeitgeber laden die aktuelle Adresse neu");
  assert.equal(fehler, 1, "das zweite Neuladen bricht das erste ab");
  assert.deepEqual(stil(b), PLATZ, "der Platz für den zweiten Eintrag bleibt bis zum neuen Dokument");
  stopp();
  assert.deepEqual(stil(b), [alt[0], "none"], "Stopp: Mindesthöhe genau wie vorher, ohne Anker");
  /* Zurück, das Neuladen steht aus, dann ein Link auf eine werbefreie Seite, bei dem location.reload und assign werfen: Der Fehler geht wie
     bisher weiter, der Platz des Zurück bleibt. Ein Stopp danach nimmt ihn, reloading gilt nach dem Fehler nicht mehr */
  zurueckAuf(b, "/kursplan"); await tick();
  assert.deepEqual(stil(b), PLATZ);
  const reload = b.win.location.reload, assign = b.win.location.assign;
  b.win.location.reload = () => { throw new Error("SecurityError: reload"); };
  b.win.location.assign = () => { throw new Error("SecurityError: assign"); };
  assert.throws(() => m.adFree.onAdFreeClick(linkKlick("/kuendigung")), /assign/);
  b.win.location.reload = reload; b.win.location.assign = assign;
  assert.deepEqual(stil(b), PLATZ, "der Link nimmt keinen Platz zurück");
  stopp();
  assert.deepEqual(stil(b), [alt[0], "none"], "nach dem geworfenen Neuladen nimmt navigateerror die Mindesthöhe wieder");
});

test("Einbau navigateerror: genau einmal angemeldet, in guardAdFreeLinks gleich nach popstate, mit Prüfung auf die Navigation API, auch bei mehrfachem Aufruf", async () => {
  const adFree = await read("src/lib/adFree.ts");
  assert.match(adFree, /  window\.addEventListener\("popstate", \(e\) => \{ onAdFreePop\(e\); \}, true\);\n  const nav = \(window as unknown as \{ navigation\?: EventTarget \}\)\.navigation;\n  if \(nav && typeof nav\.addEventListener === "function"\) nav\.addEventListener\("navigateerror", \(\) => \{ if \(!reloading\) undoRoom\(true\); \}\);\n\}/);
  assert.equal((adFree.match(/addEventListener\("navigateerror"/g) || []).length, 1, "eine Anmeldung im Quelltext");
  assert.equal((adFree.match(/\breloading = true\b/g) || []).length, 1, "reloading nur in go");
  /* Zur Laufzeit: zweimal guardAdFreeLinks meldet navigateerror einmal an, click und popstate je einmal am window */
  const b = browser("https://skill-studios.com/", { local: zustimmung() });
  const nav = new EventTarget(), add = nav.addEventListener.bind(nav), amNav = [], amFenster = [];
  nav.addEventListener = (t, f, o) => { amNav.push(t); add(t, f, o); };
  b.win.navigation = nav;
  const addWin = b.win.addEventListener.bind(b.win);
  b.win.addEventListener = (t, f, o) => { amFenster.push(t); addWin(t, f, o); };
  const m = await app();
  m.adFree.guardAdFreeLinks(); m.adFree.guardAdFreeLinks();
  assert.deepEqual(amNav, ["navigateerror"]);
  assert.deepEqual(amFenster.filter(t => t === "click" || t === "popstate"), ["click", "popstate"]);
});

test("Platz nur am html-Element: body behält seinen eigenen Stil, während das html-Element den Platz bekommt und wieder abgibt", async () => {
  const b = browser("https://skill-studios.com/", { local: zustimmung() });
  const { stopp } = mitNavigation(b);
  const m = await app();
  start(m); m.adFree.guardAdFreeLinks();
  const body = b.doc.body.style; body.minHeight = "3px"; body.overflowAnchor = "auto";
  const koerper = () => ({ ...body }), BODY = { minHeight: "3px", overflowAnchor: "auto" };
  const alt = eigeneWerte(b);
  /* Zurücknehmen beim popstate, bei navigateerror und wenn location.reload wirft */
  for (const [wie, weg] of [["popstate", () => zurueckAuf(b, "/")], ["navigateerror", () => stopp()], ["reload wirft", null]]) {
    if (!weg) b.win.location.reload = () => { throw new Error("SecurityError: reload"); };
    zurueckAuf(b, "/kuendigung");
    assert.deepEqual(stil(b), PLATZ, `${wie}: html-Element mit Platz`);
    assert.deepEqual(koerper(), BODY, `${wie}: body unberührt`);
    await tick();
    if (weg) weg();
    assert.deepEqual(stil(b), wie === "navigateerror" ? [alt[0], "none"] : alt, `${wie}: html-Element mit den Werten von vorher${wie === "navigateerror" ? ", ohne Anker" : ""}`);
    assert.deepEqual(koerper(), BODY, `${wie}: body danach unberührt`);
  }
});

test("Nur das OpenAI-Pixel oder nur das Google-Tag geladen (window.fbq etwa von einer Erweiterung, Meta lädt dann nicht): Klick und Zurück auf eine werbefreie Seite laden trotzdem neu", async () => {
  for (const [wer, laden] of [["OpenAI", (m) => m.oaiq.syncOaiq()], ["Google", (m) => m.gads.initGads()]]) {
    for (const weg of ["klick", "zurück"]) {
      const b = browser("https://skill-studios.com/", { local: zustimmung() });
      const m = await app();
      b.win.fbq = function () {}; // Erweiterung: Der eigene Lader findet window.fbq vor und fügt nichts ein
      m.urlSecrets.takeSecretsFromUrl();
      m.pixel.loadPixel();
      laden(m);
      assert.deepEqual([m.pixel.pixelLoaded(), m.oaiq.oaiqLoaded(), m.gads.gadsLoaded()], [false, wer === "OpenAI", wer === "Google"], `${wer}: nur dieses Skript`);
      assert.equal(m.adFree.adScriptsLoaded(), true, wer);
      if (weg === "klick") {
        const e = linkKlick("/kuendigung");
        assert.equal(m.adFree.onAdFreeClick(e), true, `${wer} ${weg}`); assert.equal(e.prevented, true);
        assert.deepEqual(b.reloads, ["/kuendigung"], `${wer} ${weg}`);
      } else {
        m.adFree.guardAdFreeLinks();
        let router = 0; b.win.addEventListener("popstate", () => { router++; });
        b.win.history.pushState(null, "", "/kursplan"); b.win.dispatchEvent(new Event("popstate"));
        assert.equal(router, 0, `${wer} ${weg}: vor dem Router abgefangen`);
        await tick();
        assert.deepEqual(b.reloads, ["/kursplan"], `${wer} ${weg}`);
      }
      if (wer === "OpenAI") assert.equal(b.win.oaiq.q, undefined, `${wer} ${weg}: stumm`); else assert.deepEqual(b.win.dataLayer, [], `${wer} ${weg}: stumm`);
    }
  }
});

test("Dankeseite der Challenge (Boris 21.12.2026): misst wie eine normale Seite, der Link in Schritt 3 lädt den werbefreien Hub ganz neu, mit dem Zugang, der nie in eine Adresse kommt", async () => {
  const session = new Speicher();
  let b = browser("https://skill-studios.com/challenge/danke?session_id=cs_test_DANKE", { local: zustimmung(), session });
  let m = await app();
  start(m);
  assert.equal(b.href, "https://skill-studios.com/challenge/danke", "Sitzung beim Laden aus der Adresse");
  assert.equal(m.pixel.adFreePath(), false);
  assert.deepEqual(b.skripte.sort(), [GTAG_JS, META_JS, OAIQ_JS].sort(), "Dankeseite lädt Meta, OpenAI und Google wie bisher");
  /* Wie src/pages/ChallengeDanke.tsx, sobald /api/challenge/zugang den Zugang liefert, noch bevor Schritt 3 erscheint */
  m.urlSecrets.handOver("/challenge/hub", { t: "ZUGANG-AUS-DANKE" });
  const e = linkKlick("/challenge/hub#angaben");
  assert.equal(m.adFree.onAdFreeClick(e), true, "Link in Schritt 3 mit geladenem Skript: abgefangen");
  assert.deepEqual([e.prevented, e.stopped], [true, true], "Router bekommt den Klick nicht");
  assert.deepEqual(b.pushes, ["/challenge/hub#angaben"]);
  assert.deepEqual(b.reloads, ["/challenge/hub#angaben"], "ganz neu als reload, mit Sprungmarke zu den Angaben");
  assert.equal(b.ops.some(o => o.startsWith("scroll")), false, "mit Sprungmarke nicht nach oben, der Hub springt selbst zu den Angaben");
  for (const u of [b.href, ...b.pushes, ...b.reloads]) assert.equal(u.includes("ZUGANG"), false, `kein Zugang in ${u}`);
  /* Das neue Dokument: werbefrei und mit dem Zugang */
  b = browser("https://skill-studios.com/challenge/hub#angaben", { local: zustimmung(), session, nav: "reload" });
  m = await app();
  start(m);
  nichtsGeladen(b, "Hub nach dem Wechsel von der Dankeseite");
  assert.equal(m.urlSecrets.linkValue("t"), "ZUGANG-AUS-DANKE", "der Hub öffnet mit dem Zugang");
  /* Ohne Zustimmung: kein Skript, der Router wechselt in der App, der Hub kennt den Zugang ebenso */
  b = browser("https://skill-studios.com/challenge/danke?session_id=cs_test_OHNE", { session: new Speicher() });
  m = await app();
  start(m);
  nichtsGeladen(b, "Dankeseite ohne Wahl");
  m.urlSecrets.handOver("/challenge/hub", { t: "ZUGANG-OHNE-WAHL" });
  assert.equal(m.adFree.onAdFreeClick(linkKlick("/challenge/hub#angaben")), false, "ohne Skript übernimmt der Router");
  b.win.history.pushState(null, "", "/challenge/hub#angaben");
  assert.equal(m.urlSecrets.linkValue("t"), "ZUGANG-OHNE-WAHL");
});

test("Schritt 3 auf der Dankeseite: kein Formular für den Ernährungsplan, nur der Link in den Hub, ohne Zugang im HTML, im Hub das Formular", async () => {
  browser("https://skill-studios.com/challenge/danke");
  const out = await build({
    input: "schritte-einstieg", platform: "browser", write: false, logLevel: "silent", output: { format: "esm" },
    resolve: { alias: { "@": file("src") } },
    plugins: [{
      name: "schritte",
      resolveId: (id) => (id === "schritte-einstieg" ? "\0schritte-einstieg" : null),
      load(id) {
        if (id !== "\0schritte-einstieg") return null;
        return [`import { createElement as h } from "react";`, `import { renderToStaticMarkup } from "react-dom/server";`, `import { MemoryRouter } from "react-router-dom";`,
          `import ChallengeSteps from ${JSON.stringify(file("src/components/ChallengeSteps.tsx"))};`,
          `export const render = (props) => renderToStaticMarkup(h(MemoryRouter, null, h(ChallengeSteps, props)));`].join("\n");
      },
      transform(c, id) { return id.startsWith(file("src/")) ? { code: c.split("import.meta.env").join(`(${JSON.stringify(ENV)})`) } : null; },
    }],
  });
  const { render: roh } = await import("data:text/javascript;base64," + Buffer.from(out.output[0].code).toString("base64"));
  /* React meldet auf dem Server, dass der Link des Routers useLayoutEffect nutzt, das ist hier ohne Belang */
  const render = (props) => { const err = console.error; console.error = (...a) => { if (!/useLayoutEffect does nothing on the server/.test(String(a[0]))) err(...a); }; try { return roh(props); } finally { console.error = err; } };
  const danke = render({ token: "ZUGANG-IM-SPEICHER", W: null, formInHub: true });
  assert.match(danke, /<a [^>]*href="\/challenge\/hub#angaben"[^>]*>Angaben im Hub eintragen/, "Link in den Hub zu den Angaben");
  assert.equal(/<a [^>]*href="\/challenge\/hub#angaben"[^>]*target=/.test(danke), false, "im selben Tab, ein neuer Tab kennt den Zugang nicht");
  assert.equal(/<form|<input|<textarea|Angaben speichern|Einwilligung|Unverträglichkeiten|Allergien|schwanger|Medikamente|Lädt/.test(danke), false, "kein Formular und keine Gesundheitsfrage auf der Dankeseite");
  assert.equal(danke.includes("ZUGANG-IM-SPEICHER"), false, "der Zugang steht nirgends im HTML");
  const hub = render({ token: "ZUGANG-IM-SPEICHER", W: null });
  assert.match(hub, /<li id="angaben"/, "Sprungmarke für den Link");
  assert.match(hub, /Lädt/, "im Hub lädt das Formular");
  assert.equal(hub.includes("/challenge/hub#angaben"), false, "im Hub kein Link auf sich selbst");
  const ohne = render({ token: "", W: null, formInHub: true });
  assert.match(ohne, /Das Formular öffnest du über den Knopf in deiner Bestätigungsmail/);
  assert.equal(ohne.includes("/challenge/hub#angaben"), false, "ohne Zugang kein Link, der Hub zeigte nur den Weg über die Mail");
  /* Die Dankeseite nutzt formInHub und legt den Zugang ab, bevor Schritt 3 erscheint. Der Hub zeigt das Formular. */
  const seite = await read("src/pages/ChallengeDanke.tsx"), hubSeite = await read("src/pages/ChallengeHub.tsx"), schritte = await read("src/components/ChallengeSteps.tsx");
  assert.match(seite, /<ChallengeSteps token=\{access\} W=\{W\} formInHub \/>/);
  assert.equal((seite.match(/<ChallengeSteps\b/g) || []).length, 1, "ChallengeSteps auf der Dankeseite genau einmal, mit formInHub");
  assert.equal((seite.match(/=\{access\}/g) || []).length, 1, "der Zugang nur als token für ChallengeSteps");
  assert.equal(/\$\{access\b|\baccess \+|\+ access\b|to=\{|href=\{(?!W\.pdf\})/.test(seite), false, "der Zugang nie in einer Adresse oder einem Link");
  assert.match(seite, /\n {10}if \(j\.available && j\.t\) \{ handOver\("\/challenge\/hub", \{ t: j\.t \}\); setAccess\(j\.t\); return; \}/, "handOver vor setAccess, als Code");
  assert.equal((seite.match(/setAccess\(j\.t\)/g) || []).length, 1);
  assert.match(hubSeite, /<ChallengeSteps token=\{token\} W=\{W\} \/>/);
  /* Link der App (Router, ohne neuen Aufruf), damit ohne geladenes Skript der Zugang aus dem Arbeitsspeicher reicht */
  assert.match(schritte, /<Link to="\/challenge\/hub#angaben" /);
  /* Im Hub bleibt die Ansicht bei Schritt 3, während Schritt 2 die Termine nachlädt, bis jemand scrollt, höchstens HOLD_MS (holdInView, Test
     unten). Nie nach Neuladen oder Zurück und Vor auf diesen Eintrag (keepRestoredView) */
  assert.match(schritte, /\n    if \(formInHub \|\| !token \|\| window\.location\.hash !== "#angaben" \|\| keepRestoredView\(\)\) return;\n    const target = document\.getElementById\("angaben"\);\n    if \(!target\) return;\n    return holdInView\(target, HOLD_MS\);\n  \}, \[formInHub, token\]\);/);
  assert.match(schritte, /\nimport \{ holdInView, HOLD_MS \} from "@\/lib\/holdView";\n/);
  assert.equal((schritte.match(/ResizeObserver|scrollIntoView|scrollBy|getBoundingClientRect/g) || []).length, 0, "Halten nur in src/lib/holdView.ts");
  /* Nach Neuladen, Zurück und Vor stellt der Hub die gemerkte Stelle selbst her, erst nach dem Lesen des Zugangs (keepView, Test unten) */
  assert.match(hubSeite, /\n  const page = useRef<HTMLDivElement>\(null\);\n  useEffect\(\(\) => \{ if \(token === undefined \|\| !page\.current\) return; return keepView\(page\.current, HOLD_MS\); \}, \[token\]\);\n/);
  assert.match(hubSeite, /\n    <div ref=\{page\} className="campaign-page">\n/);
  assert.match(hubSeite, /\nimport \{ keepView, HOLD_MS \} from "@\/lib\/holdView";\n/);
  const holdSrc = await read("src/lib/holdView.ts");
  assert.match(holdSrc, /\nexport const HOLD_MS = 8000;\n/);
  /* Tippen und Taste merken in der Capture-Phase, vor einem Link, auch wenn ein Knopf die Weitergabe stoppt */
  assert.match(holdSrc, /\n  const cap: AddEventListenerOptions = \{ capture: true, passive: true \};\n[\s\S]*?\n  window\.addEventListener\("pointerdown", save, cap\);\n  window\.addEventListener\("keydown", save, cap\);\n/);
});

/* Kaufmeldung der Dankeseite (startChallengePurchase in src/pages/ChallengeDanke.tsx) im selben Bündel wie die Module, damit Pixel, Google und
   das Verstummen dieselben sind */
let codeDanke = null;
async function bundleDanke() {
  if (codeDanke) return codeDanke;
  const out = await build({
    input: "danke-einstieg", platform: "browser", write: false, logLevel: "silent", output: { format: "esm" },
    resolve: { alias: { "@": file("src") } },
    plugins: [{
      name: "danke",
      resolveId: (id) => (id === "danke-einstieg" ? "\0danke-einstieg" : null),
      load(id) {
        if (id !== "\0danke-einstieg") return null;
        return [...["gads", "pixel", "oaiq", "events", "urlSecrets", "adFree", "adRequests", "testmode"].map(m => `export * as ${m} from ${JSON.stringify(file(`src/lib/${m}.ts`))};`),
          `export { startChallengePurchase, PURCHASE_HOLD_MS } from ${JSON.stringify(file("src/pages/ChallengeDanke.tsx"))};`].join("\n");
      },
      transform(c, id) { return id.startsWith(file("src/")) ? { code: c.split("import.meta.env").join(`(${JSON.stringify(ENV)})`) } : null; },
    }],
  });
  return (codeDanke = out.output[0].code);
}
const appDanke = async () => import("data:text/javascript;base64," + Buffer.from(`${await bundleDanke()}\n// Seite ${++seq}`).toString("base64"));
/* fbevents.js geladen: ab jetzt nimmt das Pixel Befehle direkt (callMethod), sie stehen in der Mitschrift */
const pixelDa = (b) => { const calls = []; b.win.fbq.callMethod = (...a) => calls.push(a); return calls; };
const kaeufe = (calls) => calls.filter(a => a[0] === "track" && a[1] === "Purchase");
const conversions = (b) => (b.win.dataLayer || []).map(a => Array.from(a)).filter(a => a[0] === "event" && a[1] === "conversion");
const warte = (ms) => new Promise(r => setTimeout(r, ms));
const dankeSeite = async (href, opts) => { const b = browser(href, opts); const m = await appDanke(); start(m); return { b, m }; };

test("Kaufmeldung der Dankeseite: einmal mit Wert und eventID an Meta und Google, die Sperre erst, wenn das Pixel den Kauf nimmt, nie vorher", async () => {
  const session = new Speicher();
  let { b, m } = await dankeSeite("https://skill-studios.com/challenge/danke?session_id=cs_test_KAUF", { local: zustimmung(), session });
  /* Pixel noch nicht geladen: kein Kauf in der Warteschlange und keine Sperre */
  let stop = m.startChallengePurchase(m.urlSecrets.linkValue("session_id"));
  await warte(450);
  assert.equal(kaeufe(Array.from(b.win.fbq.queue)).length, 0, "kein Kauf in der Warteschlange des Pixels");
  assert.equal([...session.m.keys()].some(k => k.startsWith("skill-challenge-purchase-")), false, "keine Sperre, solange das Pixel nicht geladen ist");
  const conv = conversions(b);
  assert.equal(conv.length, 1, "Google-Conversion einmal");
  const eid = conv[0][2].transaction_id;
  assert.match(eid, /^e_[0-9a-f]{32}$/, "pseudonyme Kennung aus der Sitzung");
  assert.equal(conv[0][2].value, 290);
  /* Pixel geladen: der Kauf geht beim nächsten Versuch raus, mit Sperre */
  const calls = pixelDa(b);
  await warte(400);
  assert.deepEqual(kaeufe(calls), [["track", "Purchase", { value: 290, currency: "EUR", content_name: "Six Week Challenge", content_type: "product" }, { eventID: eid }]]);
  assert.equal(session.getItem("skill-challenge-purchase-" + eid), "1");
  stop();
  /* Neuladen: kein zweiter Kauf, keine zweite Conversion */
  ({ b, m } = await dankeSeite("https://skill-studios.com/challenge/danke", { local: zustimmung(), session, nav: "reload" }));
  const calls2 = pixelDa(b);
  stop = m.startChallengePurchase(m.urlSecrets.linkValue("session_id"));
  await warte(450);
  assert.equal(kaeufe(calls2).length, 0, "Neuladen meldet nicht erneut");
  assert.equal(conversions(b).length, 0);
  stop();
  /* Ohne Zustimmung, auf dem Studio-Gerät und im Testmodus der Vorschau: nichts, keine Sperre */
  for (const [href, local, wo] of [["https://skill-studios.com/challenge/danke?session_id=cs_test_OHNE", {}, "ohne Wahl"],
    ["https://skill-studios.com/challenge/danke?session_id=cs_test_STUDIO", { ...zustimmung(), "skill-pos-staff": "" }, "Studio-Gerät"],
    ["https://deploy-preview-30--stellular-lokum-05d42f.netlify.app/challenge/danke?session_id=cs_test_VORSCHAU", zustimmung(), "Vorschau"]]) {
    const s2 = new Speicher();
    ({ b, m } = await dankeSeite(href, { local, session: s2 }));
    const c = b.win.fbq ? pixelDa(b) : [];
    stop = m.startChallengePurchase(m.urlSecrets.linkValue("session_id"));
    await warte(450);
    assert.equal(kaeufe(c).length, 0, `${wo}: kein Purchase`);
    assert.equal(conversions(b).length, 0, `${wo}: keine Conversion`);
    assert.equal([...s2.m.keys()].some(k => /^skill-(challenge-purchase|gads-conv)-/.test(k)), false, `${wo}: keine Sperre`);
    stop();
  }
});

test("Kaufmeldung der Dankeseite: Wer vor dem Senden in den werbefreien Hub wechselt, verliert den Kauf nicht, ein späterer Besuch meldet ihn", async () => {
  const session = new Speicher();
  let { b, m } = await dankeSeite("https://skill-studios.com/challenge/danke?session_id=cs_test_SCHNELL", { local: zustimmung(), session });
  let stop = m.startChallengePurchase(m.urlSecrets.linkValue("session_id"));
  /* Gleich auf Schritt 3, bevor fbevents.js und gtag.js da sind: das Dokument verstummt und lädt den Hub */
  const eid = conversions(b)[0][2].transaction_id;
  assert.equal(session.getItem("skill-gads-conv-" + eid), "1", "Google-Sperre gesetzt, gtag.js hat noch nicht bestätigt");
  assert.equal(m.adFree.onAdFreeClick(linkKlick("/challenge/hub#angaben")), true);
  assert.equal(session.getItem("skill-gads-conv-" + eid), null, "Google-Sperre zurück, der Kauf stand nur im dataLayer");
  const calls = pixelDa(b);
  await warte(450);
  assert.equal(kaeufe(calls).length, 0, "das stumme Dokument meldet nichts");
  assert.equal(session.getItem("skill-challenge-purchase-" + eid), null, "und setzt keine Sperre");
  stop();
  /* Zurück auf die Dankeseite: Kauf und Conversion kommen jetzt, einmal */
  ({ b, m } = await dankeSeite("https://skill-studios.com/challenge/danke", { local: zustimmung(), session, nav: "back_forward" }));
  const calls2 = pixelDa(b);
  stop = m.startChallengePurchase(m.urlSecrets.linkValue("session_id"));
  await warte(450);
  assert.equal(kaeufe(calls2).length, 1, "Purchase beim nächsten Besuch");
  assert.equal(conversions(b).length, 1, "Conversion beim nächsten Besuch");
  assert.equal(kaeufe(calls2)[0][3].eventID, eid, "dieselbe eventID, Meta zählt sie einmal");
  /* Bestätigt gtag.js den Treffer, bleibt die Sperre auch beim Wechsel in den Hub */
  conversions(b)[0][2].event_callback();
  stop();
  assert.equal(m.adFree.onAdFreeClick(linkKlick("/challenge/hub#angaben")), true);
  assert.equal(session.getItem("skill-gads-conv-" + eid), "1", "bestätigte Conversion behält ihre Sperre");
  /* Der Kauf wartet schon auf das Pixel (fire lief), dann der Wechsel, dann lädt fbevents.js: keine Sperre im stummen Dokument */
  const s2 = new Speicher();
  ({ b, m } = await dankeSeite("https://skill-studios.com/challenge/danke?session_id=cs_test_WARTET", { local: zustimmung(), session: s2 }));
  stop = m.startChallengePurchase(m.urlSecrets.linkValue("session_id"));
  await warte(400);
  assert.equal(m.adFree.onAdFreeClick(linkKlick("/challenge/hub#angaben")), true);
  const calls3 = pixelDa(b);
  await warte(400);
  assert.equal(kaeufe(calls3).length, 0);
  assert.equal([...s2.m.keys()].some(k => k.startsWith("skill-challenge-purchase-")), false, "wartender Kauf setzt im stummen Dokument keine Sperre");
  stop();
});

test("Kaufmeldung der Dankeseite: Hält Meta den Kauf noch, gibt ein Wechsel in den Hub binnen PURCHASE_HOLD_MS die Sperre im Moment des Verstummens zurück, danach nicht mehr, pagehide ändert nichts", async () => {
  for (const [nachMs, zurueck] of [[1000, true], [6000, false]]) {
    const session = new Speicher();
    const { b, m } = await dankeSeite("https://skill-studios.com/challenge/danke?session_id=cs_test_HALT" + nachMs, { local: zustimmung(), session });
    const calls = pixelDa(b);
    const stop = m.startChallengePurchase(m.urlSecrets.linkValue("session_id"));
    await warte(400);
    const kauf = kaeufe(calls);
    assert.equal(kauf.length, 1);
    const key = "skill-challenge-purchase-" + kauf[0][3].eventID;
    assert.equal(session.getItem(key), "1");
    assert.equal(m.PURCHASE_HOLD_MS, 5000);
    const echt = Date.now;
    Date.now = () => echt() + nachMs;
    try {
      assert.equal(m.adFree.onAdFreeClick(linkKlick("/challenge/hub#angaben")), true);
    } finally { Date.now = echt; }
    assert.equal(session.getItem(key), zurueck ? null : "1", `${nachMs} ms nach dem Senden: Sperre ${zurueck ? "gleich beim Verstummen zurück" : "bleibt"}`);
    /* Kommt das neue Dokument erst viel später (pagehide nach mehr als PURCHASE_HOLD_MS), bleibt es dabei */
    Date.now = () => echt() + 60000;
    try { b.win.dispatchEvent(new Event("pagehide")); } finally { Date.now = echt; }
    assert.equal(session.getItem(key), zurueck ? null : "1", `${nachMs} ms: pagehide später ändert nichts`);
    stop();
    assert.equal(session.getItem(key), zurueck ? null : "1", `${nachMs} ms: Aufräumen ändert nichts`);
  }
  /* Ohne Wechsel auf eine werbefreie Seite (Tab zu, normaler Link) bleibt die Sperre */
  const session = new Speicher();
  const { b, m } = await dankeSeite("https://skill-studios.com/challenge/danke?session_id=cs_test_ZU", { local: zustimmung(), session });
  const calls = pixelDa(b);
  const stop = m.startChallengePurchase(m.urlSecrets.linkValue("session_id"));
  await warte(400);
  const key = "skill-challenge-purchase-" + kaeufe(calls)[0][3].eventID;
  b.win.dispatchEvent(new Event("pagehide"));
  b.win.history.pushState(null, "", "/probetraining");
  stop();
  assert.equal(session.getItem(key), "1", "Tab zu oder Wechsel auf eine normale Seite: die Sperre bleibt");
});

test("undoRoom mit keepAnchor: nur die Mindesthöhe zurück, ein neuer Platz danach merkt sich die Höhe von jetzt und behält den Anker von vorher", async () => {
  const b = browser("https://skill-studios.com/");
  const m = await app();
  const alt = eigeneWerte(b);
  m.urlSecrets.roomForRestore();
  assert.deepEqual(stil(b), PLATZ);
  m.urlSecrets.undoRoom(true);
  assert.deepEqual(stil(b), [alt[0], "none"], "nur die Höhe zurück");
  m.urlSecrets.undoRoom(true);
  assert.deepEqual(stil(b), [alt[0], "none"], "zweimal ändert nichts");
  b.doc.documentElement.style.minHeight = "5px";
  m.urlSecrets.roomForRestore();
  assert.deepEqual(stil(b), PLATZ, "neuer Platz ohne volles Zurücknehmen davor");
  m.urlSecrets.undoRoom();
  assert.deepEqual(stil(b), ["5px", alt[1]], "Höhe von vor dem neuen Platz, Anker von vor dem ersten, nie none");
  m.urlSecrets.undoRoom();
  assert.deepEqual(stil(b), ["5px", alt[1]], "ohne Platz ändert undoRoom nichts");
});

test("Sprungmarke nach dem Neuladen für einen Link: nur dieses eine Mal, ein späteres Neuladen, Zurück und Vor öffnen dort, wo man war (keepRestoredView)", async () => {
  /* Link mit Sprungmarke: Merker im neuen Eintrag. Ohne Sprungmarke und bei Zurück oder Vor (reloadAt ohne Ziel) kein Merker */
  let b = browser("https://skill-studios.com/challenge/danke", { local: zustimmung() });
  let m = await app();
  start(m);
  assert.equal(m.adFree.onAdFreeClick(linkKlick("/challenge/hub#angaben")), true);
  assert.deepEqual(b.win.history.state, { skillHashJump: 1 }, "Merker im Eintrag des Links");
  b = browser("https://skill-studios.com/", { local: zustimmung() });
  m = await app();
  start(m);
  assert.equal(m.adFree.onAdFreeClick(linkKlick("/kuendigung")), true);
  assert.equal(b.win.history.state, null, "Link ohne Sprungmarke: kein Merker");
  b = browser("https://skill-studios.com/", { local: zustimmung() });
  m = await app();
  start(m); m.adFree.guardAdFreeLinks();
  zurueckAuf(b, "/challenge/hub"); await tick();
  assert.deepEqual(b.reloads, ["/challenge/hub"]);
  assert.equal(b.win.history.state, null, "Zurück und Vor: kein Merker");
  /* Das neue Dokument nach dem Link: springt einmal, nimmt den Merker heraus und lässt die übrigen Werte (React Router) stehen */
  b = browser("https://skill-studios.com/challenge/hub#angaben", { local: zustimmung(), nav: "reload", state: { skillHashJump: 1, idx: 0, key: "k1" } });
  m = await app();
  start(m);
  assert.deepEqual(b.win.history.state, { skillHashJump: 1, idx: 0, key: "k1" }, "das Räumen der Adresse lässt den Merker stehen");
  assert.equal(m.urlSecrets.keepRestoredView(), false, "Neuladen für den Link: zur Sprungmarke");
  assert.deepEqual(b.win.history.state, { idx: 0, key: "k1" }, "Merker heraus, der Rest bleibt");
  assert.equal(b.href, "https://skill-studios.com/challenge/hub#angaben", "Adresse unverändert");
  assert.equal(m.urlSecrets.keepRestoredView(), false, "gilt für das ganze Dokument, auch für ChallengeSteps danach");
  /* F5 auf diesem Eintrag, Zurück oder Vor aus einem anderen Dokument: dort, wo man war, bis zum ersten Seitenwechsel in der App */
  for (const nav of ["reload", "back_forward"]) {
    b = browser("https://skill-studios.com/challenge/hub#angaben", { local: zustimmung(), nav, state: { idx: 0, key: "k1" } });
    m = await app();
    start(m);
    assert.equal(m.urlSecrets.keepRestoredView(), true, `${nav}: Stelle des Browsers, weder Sprung noch Halten`);
    assert.equal(m.urlSecrets.keepRestoredView(), true, `${nav}: auch für ChallengeSteps danach`);
    assert.deepEqual(b.win.history.state, { idx: 0, key: "k1" }, `${nav}: Zustand unberührt`);
    m.urlSecrets.leftFirstView();
    assert.equal(m.urlSecrets.keepRestoredView(), false, `${nav}: nach dem ersten Seitenwechsel in der App wie gewohnt`);
  }
  /* Neuer Aufruf (Link aus der Mail, Adresse getippt) und unbekannte Art: wie gewohnt */
  for (const nav of ["navigate", ""]) {
    browser("https://skill-studios.com/challenge/hub#angaben", { nav });
    m = await app();
    assert.equal(m.urlSecrets.keepRestoredView(), false, nav || "unbekannt");
  }
});

/* Seite als Modell für src/lib/holdView.ts: Elemente mit Position in der Seite (doc) und Höhe, Scrollen wie im Browser (begrenzt auf 0 bis
   Höhe minus Ansicht, scrollBy nur mit behavior instant, sofort false wirft wie ein Browser ohne instant), getBoundingClientRect aus doc
   minus scrollY, ResizeObserver mit Mitschrift, getElementById, root mit querySelectorAll und contains */
function seite(b, { hoehe = 12000, ansicht = 844 } = {}) {
  const m = { y: 0, hoehe, ansicht, els: [], scrolls: [], beobachter: [], sofort: true };
  const clamp = (v) => Math.max(0, Math.min(v, m.hoehe - m.ansicht));
  Object.defineProperty(b.win, "scrollY", { get: () => m.y, configurable: true });
  Object.defineProperty(b.win, "innerHeight", { get: () => m.ansicht, configurable: true });
  b.win.scrollBy = (o) => { if (!m.sofort || o?.behavior !== "instant") throw new TypeError("behavior"); m.scrolls.push(o.top); m.y = clamp(m.y + o.top); };
  b.win.scrollTo = (x, y) => { m.scrolls.push(`to ${x},${y} ${b.doc.documentElement.style.scrollBehavior || "-"}`); m.y = clamp(y); };
  m.el = (id, doc, h = 100) => { const e = { id, doc, h, style: {}, getBoundingClientRect: () => ({ top: e.doc - m.y, bottom: e.doc - m.y + e.h, height: e.h, width: e.h ? 390 : 0 }) }; m.els.push(e); return e; };
  m.root = { getBoundingClientRect: () => ({ top: -m.y, bottom: m.hoehe - m.y, height: m.hoehe, width: 390 }), querySelectorAll: () => ({ forEach: (f) => m.els.forEach(f) }), contains: (e) => e === m.root || m.els.includes(e) };
  b.doc.getElementById = (id) => m.els.find(e => e.id === id) || null;
  b.doc.visibilityState = "visible"; b.doc.readyState = "complete";
  Object.defineProperty(b.doc.documentElement, "scrollHeight", { get: () => m.hoehe, configurable: true });
  b.doc.documentElement.style.scrollPaddingTop = "80px";
  globalThis.ResizeObserver = class { constructor(cb) { this.cb = cb; this.ziele = []; this.aus = false; m.beobachter.push(this); } observe(el) { this.ziele.push(el); } disconnect() { this.aus = true; this.ziele = []; } };
  m.top = (e) => e.doc - m.y;
  return m;
}
/* Ereignis mit eigenen Werten (key, button, touches, target), target über defineProperty, Event hat dafür nur einen Getter */
const ereignis = (name, extra = {}) => { const e = new Event(name); for (const [k, v] of Object.entries(extra)) Object.defineProperty(e, k, { value: v, configurable: true }); return e; };

test("Hub bleibt bei Schritt 3: holdInView setzt das Ziel sofort dorthin, wo scrollIntoView es hinsetzt, und rückt es nach jeder Größenänderung der Seite zurück. Scroll-Anchoring, ein zweiter Sprung zum selben Ziel und Scrollen des Browsers gleich zu Beginn beenden es nicht, Scrollen danach schon", async () => {
  const b = browser("https://skill-studios.com/challenge/hub#angaben");
  const m = await app();
  const s = seite(b);
  try {
    assert.equal(m.holdView.HOLD_MS, 8000);
    const ziel = s.el("angaben", 2000, 900); ziel.style.scrollMarginTop = "96px";
    const stop = m.holdView.holdInView(ziel, 5000);
    assert.equal(s.top(ziel), 176, "scroll-margin-top 96 und scroll-padding-top 80 wie scrollIntoView");
    assert.deepEqual(s.scrolls, [1824], "einmal und sofort (scrollBy nimmt hier nur instant)");
    assert.equal(s.beobachter.length, 1);
    assert.deepEqual(s.beobachter[0].ziele, [b.doc.body], "beobachtet die ganze Seite, auch die Zeile der Welle über Schritt 2");
    /* Termine darüber: Schritt 3 rutscht 300 px nach unten, ohne dass der Browser scrollt */
    ziel.doc += 300; s.beobachter[0].cb();
    assert.equal(s.top(ziel), 176, "nach der Größenänderung zurück");
    /* Auch kleine Änderungen (die Zeile der Welle bricht in Safari ohne Scroll-Anchoring um, 16 px) */
    ziel.doc += 16; s.beobachter[0].cb();
    assert.equal(s.top(ziel), 176, "auch 16 px");
    ziel.doc += 1; s.beobachter[0].cb();
    assert.equal(s.top(ziel), 177, "1 px Rundung bleibt");
    ziel.doc -= 1; s.beobachter[0].cb();
    /* Gleich zu Beginn stellt der Browser noch eine Stelle her (Zurück oder Vor in der App): zurück an Schritt 3 */
    s.y += 400; b.win.dispatchEvent(new Event("scroll"));
    assert.equal(s.top(ziel), 176, "Scrollen ohne Eingabe in den ersten GRACE_MS: zurück");
    assert.equal(s.beobachter[0].aus, false);
    assert.equal(m.holdView.GRACE_MS, 300);
    await warte(m.holdView.GRACE_MS + 30);
    /* Ab hier zählt nur noch, ob sich die Seite geändert hat. Scroll-Anchoring: Die Zeile der Welle bricht um (16 px), Chromium scrollt mit,
       Schritt 3 bleibt in der Ansicht */
    ziel.doc += 16; s.y += 16; b.win.dispatchEvent(new Event("scroll"));
    assert.equal(s.beobachter[0].aus, false, "Scroll-Anchoring beendet nichts");
    assert.equal(s.top(ziel), 176);
    /* Scroll-Anchoring an einem Element zwischen Ziel und Änderung: Chromium scrollt nur zum Teil mit, Schritt 3 rückt zurück */
    ziel.doc += 300; s.y += 120; b.win.dispatchEvent(new Event("scroll"));
    assert.equal(s.beobachter[0].aus, false, "teilweises Mitscrollen beendet nichts");
    assert.equal(s.top(ziel), 176, "und Schritt 3 steht wieder an seiner Stelle");
    /* Zweiter Sprung des ScrollManagers zum selben Ziel, nachdem sich die Seite darüber geändert hat */
    ziel.doc += 40; s.y = ziel.doc - 176; b.win.dispatchEvent(new Event("scroll"));
    assert.equal(s.beobachter[0].aus, false, "Sprung zum selben Ziel beendet nichts");
    /* Das eigene Zurückrücken löst im Browser ebenfalls ein scroll aus, erst nach dem Zurückrücken: Das ist kein fremdes Scrollen */
    ziel.doc += 250; s.beobachter[0].cb(); b.win.dispatchEvent(new Event("scroll"));
    assert.equal(s.beobachter[0].aus, false, "eigenes Zurückrücken beendet nichts");
    assert.equal(s.top(ziel), 176);
    s.y += 1; b.win.dispatchEvent(new Event("scroll"));
    assert.equal(s.beobachter[0].aus, false, "1 Pixel Rundung ist kein Scrollen");
    /* Danach: Scrollen, ohne dass sich die Seite geändert hat, ist jemand anderes (Bildlaufleiste, Suchen, Ankerlink), schon ab 2 px */
    s.y += 4; b.win.dispatchEvent(new Event("scroll"));
    assert.equal(s.beobachter[0].aus, true, "fremdes Scrollen: Schluss");
    const n = s.scrolls.length;
    ziel.doc += 300; s.beobachter[0].cb(); b.win.dispatchEvent(new Event("scroll"));
    assert.equal(s.scrolls.length, n, "danach rückt nichts mehr");
    stop(); stop();
  } finally { delete globalThis.ResizeObserver; }
});

test("Hub bleibt bei Schritt 3: Tippen, ein Zittern des Fingers und Tasten in Feldern beenden das Halten nicht, auch Tab nicht, Rad, Wischen, Tasten zum Scrollen, mittlere Maustaste, die Bildlaufleiste und Scrollen nach einer Eingabe schon", async () => {
  const b = browser("https://skill-studios.com/challenge/hub#angaben");
  const m = await app();
  const s = seite(b);
  try {
    const ziel = s.el("angaben", 2000, 900);
    const feld = { tagName: "INPUT" }, text = { tagName: "TEXTAREA" }, knopf = { tagName: "BUTTON" }, editierbar = { tagName: "DIV", isContentEditable: true };
    const halte = () => { const stop = m.holdView.holdInView(ziel, 5000, 176); return { stop, ro: s.beobachter[s.beobachter.length - 1] }; };
    /* Tippen auf einen Chip, Finger zittert 5 px, Tippen in ein Feld, Pfeile, Leertaste, Pos1 und Ende dort, Leertaste und Enter auf einem
       Knopf, Tab von Chip zu Chip: weiter, die Termine darüber schieben das Formular nicht weg. Scrollt der Browser nach Tab zum Fokus, beendet
       das Scrollen selbst das Halten (unten) */
    let h = halte();
    for (const e of [ereignis("pointerdown", { button: 0, target: knopf }), ereignis("mousedown", { button: 0, target: knopf }), ereignis("touchstart", { touches: [{ clientY: 500 }] }),
      ereignis("touchmove", { touches: [{ clientY: 505 }] }), ereignis("click", { target: knopf }), ereignis("keydown", { key: "a", target: feld }),
      ereignis("keydown", { key: "ArrowDown", target: feld }), ereignis("keydown", { key: " ", target: text }), ereignis("keydown", { key: "Home", target: feld }),
      ereignis("keydown", { key: "End", target: editierbar }), ereignis("keydown", { key: " ", target: knopf }), ereignis("keydown", { key: "Enter", target: knopf }),
      ereignis("keydown", { key: "Tab", target: knopf })])
      b.win.dispatchEvent(e);
    ziel.doc += 302; h.ro.cb();
    assert.equal(s.top(ziel), 176, "Tippen ohne Scrollen: das Formular bleibt unter dem Finger");
    assert.equal(h.ro.aus, false);
    /* Nach einer Eingabe zählt Scrollen auch gleich zu Beginn als eigenes */
    s.y += 200; b.win.dispatchEvent(new Event("scroll"));
    assert.equal(h.ro.aus, true, "Scrollen nach einer Eingabe: Schluss, auch in den ersten GRACE_MS");
    h.stop();
    /* Jede Eingabe für sich zählt: nur eine Taste, die nicht scrollt, nur ein Fingerauflegen, nur ein Druck mit der Maus */
    for (const [wo, e] of [["Taste im Feld", ereignis("keydown", { key: "a", target: feld })], ["Tab zum nächsten Feld", ereignis("keydown", { key: "Tab", target: feld })], ["Finger aufgelegt", ereignis("touchstart", { touches: [{ clientY: 500 }] })], ["Druck auf einen Knopf", ereignis("pointerdown", { button: 0, target: knopf })]]) {
      h = halte();
      b.win.dispatchEvent(e);
      assert.equal(h.ro.aus, false, `${wo}: allein kein Schluss`);
      s.y += 200; b.win.dispatchEvent(new Event("scroll"));
      assert.equal(h.ro.aus, true, `${wo}, dann Scrollen: Schluss, auch in den ersten GRACE_MS`);
      h.stop();
    }
    /* Jede dieser Eingaben beendet es sofort, schon vor dem Scrollen */
    const schluss = [
      ["Rad", ereignis("wheel")],
      ["Wischen um 40 px", ereignis("touchstart", { touches: [{ clientY: 500 }] }), ereignis("touchmove", { touches: [{ clientY: 460 }] })],
      ["Wischen, das vor dem Halten begann", ereignis("touchmove", { touches: [{ clientY: 460 }] })],
      ["Bild ab", ereignis("keydown", { key: "PageDown", target: b.doc.body })],
      ["Bild auf", ereignis("keydown", { key: "PageUp", target: b.doc.body })],
      ["Pfeil hoch", ereignis("keydown", { key: "ArrowUp", target: b.doc.body })],
      ["Pos1", ereignis("keydown", { key: "Home", target: b.doc.body })],
      ["Pfeil auf einem Knopf", ereignis("keydown", { key: "ArrowDown", target: knopf })],
      ["Leertaste auf der Seite", ereignis("keydown", { key: " ", target: b.doc.body })],
      ["Ende auf der Seite", ereignis("keydown", { key: "End", target: b.doc.body })],
      ["mittlere Maustaste", ereignis("pointerdown", { button: 1, target: knopf })],
      ["Bildlaufleiste", ereignis("mousedown", { button: 0, target: b.doc.documentElement })],
    ];
    for (const [wo, ...evs] of schluss) {
      h = halte();
      for (const e of evs) b.win.dispatchEvent(e);
      assert.equal(h.ro.aus, true, wo);
      const vorher = s.y; ziel.doc += 50; h.ro.cb();
      assert.equal(s.y, vorher, `${wo}: danach rückt nichts mehr`);
      h.stop();
    }
  } finally { delete globalThis.ResizeObserver; }
});

test("holdInView während des Ladens: Scrollen ohne Eingabe bis GRACE_MS nach dem Ende des Ladens als das des Browsers (Safari stellt die Stelle dann noch einmal her), höchstens MAX_GRACE_MS, mit Eingabe nie", async () => {
  const b = browser("https://skill-studios.com/challenge/hub#angaben");
  const m = await app();
  const s = seite(b);
  try {
    assert.equal(m.holdView.MAX_GRACE_MS, 3000);
    const ziel = s.el("angaben", 2000, 900);
    b.doc.readyState = "loading";
    let h = m.holdView.holdInView(ziel, 8000, 176);
    await warte(m.holdView.GRACE_MS + 30);
    s.y = 300; b.win.dispatchEvent(new Event("scroll"));
    assert.equal(s.top(ziel), 176, "noch beim Laden: Scrollen ohne Eingabe ist das des Browsers, zurück");
    assert.equal(s.beobachter[0].aus, false);
    b.win.dispatchEvent(new Event("load"));
    s.y = 300; b.win.dispatchEvent(new Event("scroll"));
    assert.equal(s.top(ziel), 176, "gleich nach dem Ende des Ladens (Safari): zurück");
    await warte(m.holdView.GRACE_MS + 30);
    s.y += 140; b.win.dispatchEvent(new Event("scroll"));
    assert.equal(s.beobachter[0].aus, true, "danach: Schluss");
    h();
    /* Nach einer Eingabe gilt das auch beim Laden nicht */
    h = m.holdView.holdInView(ziel, 8000, 176);
    b.win.dispatchEvent(ereignis("pointerdown", { button: 0, target: { tagName: "BUTTON" } }));
    s.y += 140; b.win.dispatchEvent(new Event("scroll"));
    assert.equal(s.beobachter[1].aus, true, "nach einer Eingabe: Schluss");
    h();
    /* Endet das Laden nie: höchstens MAX_GRACE_MS */
    h = m.holdView.holdInView(ziel, 8000, 176);
    await warte(m.holdView.MAX_GRACE_MS + 50);
    s.y += 140; b.win.dispatchEvent(new Event("scroll"));
    assert.equal(s.beobachter[2].aus, true, "nach MAX_GRACE_MS: Schluss, auch ohne Ende des Ladens");
    h();
  } finally { delete globalThis.ResizeObserver; }
});

test("holdInView: Schluss nach ms und beim Aufräumen, mit top genau dort, unten zu kurz erst nach dem Nachladen, ohne instant kurz ohne weiches Scrollen, ohne ResizeObserver nichts", async () => {
  const b = browser("https://skill-studios.com/challenge/hub");
  const m = await app();
  const s = seite(b);
  try {
    const ziel = s.el("regeln", 9000, 1500);
    m.holdView.holdInView(ziel, 60, -500);
    assert.equal(s.top(ziel), -500, "mit top: genau dort, auch über dem Anfang der Ansicht");
    await warte(90);
    assert.equal(s.beobachter[0].aus, true, "nach ms: Schluss");
    ziel.doc += 100; s.beobachter[0].cb();
    assert.equal(s.top(ziel), -400, "danach rückt nichts mehr");
    /* Aufräumen: kein Zuhörer und kein Zeitgeber bleibt */
    const weg = m.holdView.holdInView(ziel, 60, 0);
    weg();
    assert.equal(s.beobachter[1].aus, true);
    const n = s.scrolls.length;
    s.y += 300; b.win.dispatchEvent(new Event("scroll")); b.win.dispatchEvent(ereignis("wheel")); s.beobachter[1].cb();
    await warte(90);
    assert.equal(s.scrolls.length, n, "nach dem Aufräumen nichts mehr");
    weg();
    /* Seite unten noch zu kurz: Der Browser begrenzt das Scrollen, nach dem Nachladen darunter rückt das Ziel an seine Stelle */
    s.hoehe = 9500; s.y = 0;
    const stop = m.holdView.holdInView(ziel, 5000, 0);
    assert.equal(s.y, 9500 - 844, "begrenzt auf das Ende der Seite");
    s.hoehe = 12000; s.beobachter[2].cb();
    assert.equal(s.top(ziel), 0, "nach dem Nachladen an seiner Stelle");
    stop();
    /* Browser ohne behavior instant: kurz scroll-behavior auto am html-Element, danach wie vorher */
    s.sofort = false; b.doc.documentElement.style.scrollBehavior = "";
    const ohne = m.holdView.holdInView(ziel, 5000, 100);
    assert.equal(s.top(ziel), 100);
    assert.match(String(s.scrolls[s.scrolls.length - 1]), /^to 0,\d+ auto$/, "scrollTo mit scroll-behavior auto");
    assert.equal(b.doc.documentElement.style.scrollBehavior, "", "danach wieder wie vorher");
    ohne();
    /* Ohne ResizeObserver: nichts */
    delete globalThis.ResizeObserver;
    const y0 = s.y;
    m.holdView.holdInView(ziel, 60, 0)();
    assert.equal(s.y, y0, "ohne ResizeObserver kein Scrollen");
  } finally { delete globalThis.ResizeObserver; }
});

test("Stelle im Hub: viewAnchor nimmt den letzten Abschnitt bis zur halben Ansicht, trackView merkt ihn im Tab-Speicher je Eintrag (Kennung im Eintrag, gleich zu Beginn vergeben), sofort bei pagehide, Tippen, Taste und im Hintergrund, nie für eine andere Seite", async () => {
  const b = browser("https://skill-studios.com/challenge/hub#angaben", { state: { idx: 0, key: "k1" } });
  const m = await app();
  const s = seite(b);
  try {
    s.el("start", 600, 2400); s.el("angaben", 2000, 900); s.el("versteckt", 2100, 0); s.el("app", 3000, 1200); s.el(":r1:", 3100, 50); s.el("regeln", 9000, 1500);
    s.y = 1824;
    assert.deepEqual(m.holdView.viewAnchor(s.root), { id: "angaben", top: 176 }, "Schritt 3 oben: Schritt 3");
    s.y = 2300;
    assert.deepEqual(m.holdView.viewAnchor(s.root), { id: "angaben", top: -300 }, "mitten in Schritt 3");
    s.y = 2700;
    assert.deepEqual(m.holdView.viewAnchor(s.root), { id: "app", top: 300 }, "ausgeblendete und erzeugte ids zählen nicht");
    s.y = 0;
    assert.deepEqual(m.holdView.viewAnchor(s.root), { id: "", top: 0 }, "ganz oben: die Seite selbst");
    s.y = 1823.6;
    assert.deepEqual(m.holdView.viewAnchor(s.root), { id: "angaben", top: 176 }, "Bruchteile von Pixeln gerundet, sonst merkte er bei jedem Bild neu");
    s.y = 0;
    /* Kennung gleich zu Beginn, einmal je Eintrag, die übrigen Werte bleiben */
    const verlauf = [];
    const rs = b.win.history.replaceState.bind(b.win.history);
    b.win.history.replaceState = (st, t, to) => { verlauf.push(st); rs(st, t, to); };
    const gespeichert = [];
    const si = b.session.setItem.bind(b.session);
    b.session.setItem = (k, v) => { gespeichert.push([k, v]); si(k, v); };
    const aus = m.holdView.trackView(s.root);
    assert.equal(verlauf.length, 1, "eine Kennung für den Eintrag, gleich zu Beginn");
    const id = b.win.history.state.skillEntry;
    assert.match(id, /^[a-z0-9]{6,40}$/);
    assert.deepEqual(b.win.history.state, { idx: 0, key: "k1", skillEntry: id }, "React Router behält idx und key");
    assert.equal(m.urlSecrets.entryId(), id, "dieselbe Kennung beim Lesen");
    assert.equal(m.urlSecrets.entryId(true), id, "und kein zweites Vergeben");
    const k = m.holdView.VIEW_KEY + id;
    assert.equal(k, `skill-view-${id}`);
    const stelle = () => JSON.parse(b.session.getItem(k));
    /* SAVE_MS nach dem letzten Scrollen, unverändert kein neues Schreiben */
    s.y = 1824; b.win.dispatchEvent(new Event("scroll"));
    assert.equal(gespeichert.length, 0, "nicht sofort beim Scrollen");
    assert.equal(m.holdView.SAVE_MS, 250);
    await warte(m.holdView.SAVE_MS + 40);
    assert.deepEqual(stelle(), { id: "angaben", top: 176 }, "nur Abschnitt und Abstand");
    b.win.dispatchEvent(new Event("scroll")); await warte(m.holdView.SAVE_MS + 40);
    assert.equal(gespeichert.length, 1, "unveränderte Stelle: nichts Neues");
    s.y = 2700; b.win.dispatchEvent(new Event("pagehide"));
    assert.deepEqual(stelle(), { id: "app", top: 300 }, "pagehide (Neuladen, Verlassen): sofort, im Tab-Speicher kommt es an");
    s.y = 1824; b.doc.visibilityState = "hidden"; b.doc.dispatchEvent(new Event("visibilitychange"));
    assert.deepEqual(stelle(), { id: "angaben", top: 176 }, "Tab im Hintergrund: sofort");
    b.doc.visibilityState = "visible"; s.y = 2700; b.doc.dispatchEvent(new Event("visibilitychange"));
    assert.deepEqual(stelle(), { id: "angaben", top: 176 }, "zurück in den Vordergrund: nicht sofort");
    s.y = 2300; b.win.dispatchEvent(ereignis("pointerdown", { button: 0 }));
    assert.deepEqual(stelle(), { id: "angaben", top: -300 }, "Tippen, etwa auf einen Link: sofort");
    s.y = 1824; b.win.dispatchEvent(ereignis("keydown", { key: "Enter" }));
    assert.deepEqual(stelle(), { id: "angaben", top: 176 }, "Taste, etwa Enter auf einem Link: sofort");
    assert.equal(verlauf.length, 1, "Merken schreibt nie in den Verlauf (Safari drosselt replaceState)");
    /* Ankerlink im Hub (Kachel #kurse): neuer Eintrag ohne Zustand, bekommt gleich seine Kennung, mit idx null wie bei React Router */
    b.win.history.pushState(null, "", "/challenge/hub#kurse"); b.win.dispatchEvent(new Event("hashchange"));
    const id2 = b.win.history.state.skillEntry;
    assert.notEqual(id2, id);
    assert.deepEqual(b.win.history.state, { idx: null, skillEntry: id2 }, "ohne Zustand: idx null, der nächste Seitenwechsel zählt 1 statt NaN");
    s.y = 2700; b.win.dispatchEvent(new Event("pagehide"));
    assert.deepEqual(JSON.parse(b.session.getItem(m.holdView.VIEW_KEY + id2)), { id: "app", top: 300 }, "jeder Eintrag für sich");
    assert.deepEqual(stelle(), { id: "angaben", top: 176 }, "der erste Eintrag behält seine Stelle");
    /* Anderer Pfad in der Adresse (Seitenwechsel in der App): keine Kennung und keine Stelle für dessen Eintrag */
    b.win.history.pushState({ idx: 1 }, "", "/challenge/teilnahmebedingungen"); b.win.dispatchEvent(new Event("popstate"));
    const n = gespeichert.length;
    s.y = 2300; b.win.dispatchEvent(new Event("pagehide")); b.win.dispatchEvent(new Event("scroll")); await warte(m.holdView.SAVE_MS + 40);
    assert.deepEqual(b.win.history.state, { idx: 1 }, "Eintrag der nächsten Seite unberührt");
    assert.equal(gespeichert.length, n, "und nichts im Tab-Speicher");
    /* Aufräumen: nichts mehr */
    b.win.history.pushState({ idx: 0, skillEntry: id }, "", "/challenge/hub#angaben");
    aus();
    s.y = 2700; b.win.dispatchEvent(new Event("pagehide")); b.win.dispatchEvent(new Event("scroll")); b.win.dispatchEvent(ereignis("pointerdown", { button: 0 }));
    b.win.dispatchEvent(new Event("hashchange")); b.doc.visibilityState = "hidden"; b.doc.dispatchEvent(new Event("visibilitychange")); await warte(m.holdView.SAVE_MS + 40);
    assert.equal(gespeichert.length, n, "nach dem Aufräumen nichts mehr");
  } finally { delete globalThis.ResizeObserver; }
  /* Ohne Tab-Speicher und mit gesperrtem Verlauf: nichts wirft */
  const g = browser("https://skill-studios.com/challenge/hub", { blocked: "session" });
  const mg = await app();
  const sg = seite(g);
  try {
    sg.el("angaben", 2000, 900);
    const aus = mg.holdView.trackView(sg.root);
    assert.doesNotThrow(() => g.win.dispatchEvent(new Event("pagehide")));
    g.win.history.replaceState = () => { throw new Error("SecurityError: Attempt to use history.replaceState() more than 100 times per 30 seconds"); };
    g.win.history.state = null;
    assert.equal(mg.urlSecrets.entryId(true), "", "Verlauf gesperrt: keine Kennung");
    assert.equal(mg.urlSecrets.setEntryValue("x", 1), false);
    assert.doesNotThrow(() => g.win.dispatchEvent(new Event("pagehide")));
    aus();
  } finally { delete globalThis.ResizeObserver; }
});

test("Stelle im Hub herstellen: nach Neuladen, Zurück und Vor die gemerkte Stelle des Eintrags, gehalten, während darüber geladen wird. Nie bei neuem Aufruf, beim Neuladen für den Link, ohne oder mit kaputter Stelle, für fehlende oder fremde Abschnitte", async () => {
  const hub = async (nav, state, session = {}) => {
    const b = browser("https://skill-studios.com/challenge/hub#angaben", { nav, state, session });
    const m = await app(); const s = seite(b);
    const a = { start: s.el("start", 600, 2400), angaben: s.el("angaben", 2000, 900), app: s.el("app", 3000, 1200), regeln: s.el("regeln", 9000, 1500) };
    return { b, m, s, a };
  };
  const gemerkt = (v) => ({ "skill-view-abc123def": JSON.stringify(v) });
  try {
    for (const nav of ["reload", "back_forward"]) {
      const { m, s, a } = await hub(nav, { idx: 0, key: "k1", skillEntry: "abc123def" }, gemerkt({ id: "angaben", top: 176 }));
      s.y = 1824; // Chromium hat die Position im vorgerenderten Hub hergestellt, danach erscheinen die Schritte darüber
      for (const e of [a.angaben, a.app, a.regeln]) e.doc += 2893;
      const weg = m.holdView.restoreView(s.root, 5000);
      assert.equal(s.top(a.angaben), 176, `${nav}: Schritt 3 wieder dort, wo er war`);
      a.angaben.doc += 302; s.beobachter[0].cb();
      assert.equal(s.top(a.angaben), 176, `${nav}: gehalten, während die Termine darüber laden`);
      weg();
    }
    const faelle = [
      ["neuer Aufruf", "navigate", { skillEntry: "abc123def" }, gemerkt({ id: "angaben", top: 176 })],
      ["Neuladen für den Link", "reload", { skillHashJump: 1, skillEntry: "abc123def" }, gemerkt({ id: "angaben", top: 176 })],
      ["ohne Kennung", "reload", { idx: 0 }, gemerkt({ id: "angaben", top: 176 })],
      ["ohne Zustand", "reload", null, gemerkt({ id: "angaben", top: 176 })],
      ["Kennung ungültig", "reload", { skillEntry: "../x" }, { "skill-view-../x": JSON.stringify({ id: "angaben", top: 176 }) }],
      ["ohne Stelle", "reload", { skillEntry: "abc123def" }, {}],
      ["kein JSON", "reload", { skillEntry: "abc123def" }, { "skill-view-abc123def": "{kaputt" }],
      ["id keine Zeichenkette", "reload", { skillEntry: "abc123def" }, gemerkt({ id: 5, top: 176 })],
      ["id mit Sonderzeichen", "reload", { skillEntry: "abc123def" }, gemerkt({ id: "a b", top: 176 })],
      ["top keine Zahl", "reload", { skillEntry: "abc123def" }, gemerkt({ id: "angaben", top: "176" })],
      ["Abschnitt fehlt", "reload", { skillEntry: "abc123def" }, gemerkt({ id: "ergebnis", top: 100 })],
      ["Abschnitt außerhalb", "reload", { skillEntry: "abc123def" }, gemerkt({ id: "fremd", top: 100 })],
    ];
    for (const [wo, nav, state, session] of faelle) {
      const { b, m, s } = await hub(nav, state, session);
      if (wo === "Abschnitt außerhalb") { const fremd = s.el("fremd", 5000, 100); s.els.splice(s.els.indexOf(fremd), 1); const get = b.doc.getElementById; b.doc.getElementById = (id) => (id === "fremd" ? fremd : get(id)); }
      s.y = 4717;
      m.holdView.restoreView(s.root, 5000)();
      assert.equal(s.y, 4717, wo);
      assert.equal(s.beobachter.length, 0, `${wo}: kein Halten`);
    }
    /* Ohne Tab-Speicher: nichts, kein Fehler */
    {
      const b = browser("https://skill-studios.com/challenge/hub", { nav: "reload", state: { skillEntry: "abc123def" }, blocked: "session" });
      const m = await app(); const s = seite(b); s.el("angaben", 2000, 900);
      s.y = 4717;
      assert.doesNotThrow(() => m.holdView.restoreView(s.root, 5000)());
      assert.equal(s.y, 4717, "ohne Tab-Speicher bleibt die Stelle des Browsers");
    }
    /* id leer: die Seite selbst */
    {
      const { m, s } = await hub("reload", { skillEntry: "abc123def" }, gemerkt({ id: "", top: -1200 }));
      m.holdView.restoreView(s.root, 5000)();
      assert.equal(s.y, 1200, "id leer: die Seite selbst");
    }
    /* keepView: erst herstellen, dann merken. Die Stelle des Browsers kommt nie in den Speicher */
    {
      const { b, m, s, a } = await hub("reload", { idx: 0, skillEntry: "abc123def" }, gemerkt({ id: "angaben", top: 176 }));
      s.y = 1824; for (const e of [a.angaben, a.app, a.regeln]) e.doc += 2893; // Schritte in #start eingefügt, alles darunter rückt mit
      const gespeichert = [];
      const si = b.session.setItem.bind(b.session);
      b.session.setItem = (k, v) => { gespeichert.push(JSON.parse(v)); si(k, v); };
      const weg = m.holdView.keepView(s.root, 5000);
      assert.equal(s.top(a.angaben), 176);
      b.win.dispatchEvent(new Event("pagehide"));
      assert.equal(gespeichert.every(v => v.id === "angaben" && v.top === 176), true, "nur die hergestellte Stelle");
      assert.equal(JSON.parse(b.session.getItem("skill-view-abc123def")).id, "angaben");
      weg();
    }
  } finally { delete globalThis.ResizeObserver; }
});

test("Stelle im Hub: Wer nach dem Start schon selbst gescrollt hat, bleibt dort (watchUserScroll, wie Chromium, das sein Herstellen dann abbricht). Wo die Seite beim Start steht, zählt nicht (Chromium stellt dort über ein Anker-Element her). Achtet nur bis zur Entscheidung, höchstens WATCH_MS", async () => {
  const hub = async (startY, nav = "reload") => {
    const b = browser("https://skill-studios.com/challenge/hub#angaben", { nav, state: { idx: 0, skillEntry: "abc123def" }, session: { "skill-view-abc123def": JSON.stringify({ id: "app", top: 50 }) } });
    const m = await app(); const s = seite(b, { hoehe: 9282 });
    const ziel = s.el("app", 3000, 1200);
    s.y = startY;
    const zuhoerer = new Map();
    const add = b.win.addEventListener.bind(b.win), rem = b.win.removeEventListener.bind(b.win);
    b.win.addEventListener = (n, f, o) => { zuhoerer.set(n, (zuhoerer.get(n) || 0) + 1); add(n, f, o); };
    b.win.removeEventListener = (n, f, o) => { zuhoerer.set(n, (zuhoerer.get(n) || 0) - 1); rem(n, f, o); };
    m.holdView.watchUserScroll();
    s.hoehe = 12000; ziel.doc += 1300;
    return { b, m, s, ziel, zuhoerer };
  };
  try {
    /* Ohne Eingabe: herstellen, egal wo die Seite beim Start stand, auch nach Chromiums Herstellen über ein Anker-Element im vorgerenderten Hub
       (Abschnitt zur App, eine andere Position als die gemerkte) */
    for (const [wo, y, nav] of [["oben", 0, "reload"], ["über ein Anker-Element hergestellt", 377, "reload"], ["am Ende", 9282 - 844, "reload"], ["Zurück aus einem anderen Dokument", 377, "back_forward"]]) {
      const { m, s, ziel, zuhoerer } = await hub(y, nav);
      assert.ok(zuhoerer.get("wheel") > 0, `${wo}: achtet auf Eingaben`);
      m.holdView.restoreView(s.root, 5000)();
      assert.equal(s.top(ziel), 50, `${wo}: hergestellt`);
      for (const n of ["wheel", "touchstart", "touchmove", "keydown", "pointerdown", "mousedown"]) assert.equal(zuhoerer.get(n), 0, `${wo}: ${n} nach der Entscheidung wieder ab`);
    }
    /* Nach dem Start, vor dem Herstellen: jede Eingabe, mit der man scrollt, auch nach Zurück aus einem anderen Dokument */
    const scrollt = () => [
      ["Rad", [ereignis("wheel")]],
      ["Wischen", [ereignis("touchstart", { touches: [{ clientY: 500 }] }), ereignis("touchmove", { touches: [{ clientY: 420 }] })]],
      ["Bild ab", [ereignis("keydown", { key: "PageDown", target: { tagName: "BODY" } })]],
      ["mittlere Maustaste", [ereignis("pointerdown", { button: 1, target: { tagName: "DIV" } })]],
      ["Bildlaufleiste", [ereignis("mousedown", { button: 0 })]],
    ];
    for (const nav of ["reload", "back_forward"]) for (const [wo, evs] of scrollt()) {
      const { b, m, s, zuhoerer } = await hub(377, nav);
      for (const e of evs) { if (wo === "Bildlaufleiste") Object.defineProperty(e, "target", { value: b.doc.documentElement, configurable: true }); b.win.dispatchEvent(e); }
      assert.equal(zuhoerer.get("wheel"), 0, `${nav} ${wo}: nach der ersten Eingabe wieder ab`);
      s.y = 2400;
      m.holdView.restoreView(s.root, 5000)();
      assert.equal(s.y, 2400, `${nav} ${wo}: nicht hergestellt`);
      assert.equal(s.beobachter.length, 0);
    }
    /* Kein Scrollen: Tippen, ein Zittern, eine Taste im Feld, Tab */
    {
      const { b, m, s, ziel } = await hub(377);
      for (const e of [ereignis("pointerdown", { button: 0, target: { tagName: "BUTTON" } }), ereignis("touchstart", { touches: [{ clientY: 500 }] }), ereignis("touchmove", { touches: [{ clientY: 505 }] }),
        ereignis("keydown", { key: "a", target: { tagName: "INPUT" } }), ereignis("keydown", { key: "Tab", target: { tagName: "INPUT" } })]) b.win.dispatchEvent(e);
      m.holdView.restoreView(s.root, 5000)();
      assert.equal(s.top(ziel), 50, "Tippen ohne Scrollen: hergestellt");
    }
    /* Stellt der Hub nie her (andere Seite): höchstens WATCH_MS */
    {
      assert.equal((await app()).holdView.WATCH_MS, 20000);
      const b = browser("https://skill-studios.com/mitgliedschaft", { nav: "reload" });
      const m = await app(); seite(b);
      const zuhoerer = new Map();
      const add = b.win.addEventListener.bind(b.win), rem = b.win.removeEventListener.bind(b.win);
      b.win.addEventListener = (n, f, o) => { zuhoerer.set(n, (zuhoerer.get(n) || 0) + 1); add(n, f, o); };
      b.win.removeEventListener = (n, f, o) => { zuhoerer.set(n, (zuhoerer.get(n) || 0) - 1); rem(n, f, o); };
      const st = b.win.setTimeout;
      const zeiten = [];
      b.win.setTimeout = (fn, ms, ...a) => { zeiten.push([fn, ms]); return st(() => {}, 0); };
      m.holdView.watchUserScroll();
      const [fn, ms] = zeiten.find(([, ms]) => ms === m.holdView.WATCH_MS) || [];
      assert.equal(ms, 20000, "Zeitgeber über WATCH_MS");
      fn();
      assert.equal(zuhoerer.get("wheel"), 0, "danach ab");
    }
    /* Neuer Aufruf: watchUserScroll tut nichts */
    {
      const b = browser("https://skill-studios.com/challenge/hub", { nav: "navigate" });
      const m = await app(); seite(b);
      const zuhoerer = [];
      const add = b.win.addEventListener.bind(b.win);
      b.win.addEventListener = (n, f, o) => { zuhoerer.push(n); add(n, f, o); };
      m.holdView.watchUserScroll();
      assert.deepEqual(zuhoerer, [], "neuer Aufruf: kein Zuhörer");
    }
  } finally { delete globalThis.ResizeObserver; }
});

test("Kaufmeldung der Dankeseite: Zustimmung erst im Banner der Seite meldet den Kauf, Widerruf während des Wartens auf das Pixel nicht, höchstens 40 Versuche, Aufräumen nimmt den wartenden Google-Kauf mit, ein Widerruf gibt keine Sperre zurück", async () => {
  /* Zustimmung im Banner auf der Dankeseite: Kauf an Meta und Google, einmal */
  let session = new Speicher();
  let { b, m } = await dankeSeite("https://skill-studios.com/challenge/danke?session_id=cs_test_BANNER", { session });
  let stop = m.startChallengePurchase(m.urlSecrets.linkValue("session_id"));
  await warte(400);
  assert.equal(b.win.fbq, undefined, "ohne Wahl kein Pixel");
  assert.equal(conversions(b).length, 0);
  klick(m, "accepted");
  const calls = pixelDa(b);
  await warte(900);
  assert.equal(kaeufe(calls).length, 1, "Zustimmung im Banner: Purchase");
  assert.equal(conversions(b).length, 1, "und Conversion");
  stop();
  /* Widerruf, während der Kauf auf fbevents.js wartet: kein Purchase, keine Sperre */
  session = new Speicher();
  ({ b, m } = await dankeSeite("https://skill-studios.com/challenge/danke?session_id=cs_test_WIDERRUF", { local: zustimmung(), session }));
  stop = m.startChallengePurchase(m.urlSecrets.linkValue("session_id"));
  await warte(450);
  b.local.setItem(KEY, "denied");
  const calls2 = pixelDa(b);
  await warte(450);
  assert.equal(kaeufe(calls2).length, 0, "nach dem Widerruf kein Purchase");
  assert.equal([...session.m.keys()].some(k => k.startsWith("skill-challenge-purchase-")), false, "und keine Sperre");
  stop();
  /* fbevents.js kommt nie: höchstens 40 Versuche, danach nichts mehr, auch wenn es später doch noch kommt */
  session = new Speicher();
  ({ b, m } = await dankeSeite("https://skill-studios.com/challenge/danke?session_id=cs_test_NIE", { local: zustimmung(), session }));
  const versuche = [];
  const echt = b.win.setTimeout;
  b.win.setTimeout = (fn, ms, ...a) => { if (ms === 300) versuche.push(ms); return echt(fn, ms === 300 ? 0 : ms, ...a); };
  stop = m.startChallengePurchase(m.urlSecrets.linkValue("session_id"));
  for (let i = 0; i < 100; i++) await tick();
  assert.equal(versuche.length, 41, "der erste Versuch nach 300 ms und 40 weitere");
  const calls3 = pixelDa(b);
  for (let i = 0; i < 20; i++) await tick();
  assert.equal(kaeufe(calls3).length, 0, "nach den Versuchen kein Purchase mehr");
  assert.equal(versuche.length, 41, "und kein weiterer Versuch");
  stop();
  /* Aufräumen ohne Zustimmung: Der wartende Google-Kauf fällt weg, eine spätere Zustimmung auf der nächsten Seite meldet ihn nicht */
  session = new Speicher();
  ({ b, m } = await dankeSeite("https://skill-studios.com/challenge/danke?session_id=cs_test_WEG", { session }));
  stop = m.startChallengePurchase(m.urlSecrets.linkValue("session_id"));
  stop();
  b.win.history.pushState(null, "", "/probetraining");
  klick(m, "accepted");
  await warte(900);
  assert.equal(conversions(b).length, 0, "nach dem Aufräumen keine Conversion");
  assert.equal(kaeufe(b.win.fbq.callMethod ? [] : Array.from(b.win.fbq.queue)).length, 0, "und kein Purchase");
  /* Widerruf nach gesendeter, noch nicht bestätigter Conversion und gesendetem Purchase: beide Sperren bleiben */
  session = new Speicher();
  ({ b, m } = await dankeSeite("https://skill-studios.com/challenge/danke?session_id=cs_test_REVOKE", { local: zustimmung(), session }));
  const calls4 = pixelDa(b);
  stop = m.startChallengePurchase(m.urlSecrets.linkValue("session_id"));
  await warte(400);
  const eid = kaeufe(calls4)[0][3].eventID;
  assert.equal(session.getItem("skill-gads-conv-" + eid), "1");
  assert.equal(session.getItem("skill-challenge-purchase-" + eid), "1");
  klick(m, "denied");
  assert.equal(session.getItem("skill-gads-conv-" + eid), "1", "Widerruf: Google-Sperre bleibt, kein späteres erneutes Melden");
  assert.equal(session.getItem("skill-challenge-purchase-" + eid), "1", "Widerruf: Meta-Sperre bleibt");
  stop();
});

test("Testmodus liest seinen Merker nur lokal: auf skill-studios.com und in Vorschauen nichts aus dem Speicher, auch nicht vor der Zustimmung auf der Dankeseite", async () => {
  for (const [href, local, aktiv, liest] of [
    ["https://skill-studios.com/challenge/danke?session_id=cs_test_T1", {}, false, false],
    ["https://skill-studios.com/challenge/danke?session_id=cs_test_T2", { "skill-testmodus": "1" }, false, false],
    ["https://deploy-preview-30--stellular-lokum-05d42f.netlify.app/challenge/danke?session_id=cs_test_T3", {}, true, false],
    ["http://localhost:5173/challenge/danke?session_id=cs_test_T4", { "skill-testmodus": "1" }, true, true],
    ["http://127.0.0.1:8888/challenge/danke?session_id=cs_test_T5", {}, false, true]]) {
    const { b, m } = await dankeSeite(href, { local });
    const gelesen = [];
    const get = b.local.getItem.bind(b.local);
    b.local.getItem = (k) => { gelesen.push(k); return get(k); };
    assert.equal(m.testmode.testModeActive(), aktiv, href);
    const stop = m.startChallengePurchase(m.urlSecrets.linkValue("session_id"));
    stop();
    assert.equal(gelesen.includes("skill-testmodus"), liest, `${href}: Merker ${liest ? "gelesen" : "nie gelesen"}`);
  }
});

test("Ohne beschreibbaren Speicher bleibt das Dokument der Dankeseite: Hub und Coach-Seite zeigen dort nichts Persönliches (adScriptsLoaded), frisch geladen wie bisher", async () => {
  const b = browser("https://skill-studios.com/challenge/danke?session_id=cs_test_OHNE_SPEICHER", { local: zustimmung(), blocked: "session" });
  const m = await app();
  start(m);
  assert.equal(m.adFree.adScriptsLoaded(), true, "die Dankeseite lädt die Werbe-Skripte");
  assert.equal(m.adFree.onAdFreeClick(linkKlick("/challenge/hub#angaben")), false, "ohne Speicher kein Neuladen, der Router wechselt");
  b.win.history.pushState(null, "", "/challenge/hub#angaben");
  assert.equal(m.pixel.adFreePath(), true, "das Dokument ist stumm");
  assert.equal(m.adFree.adScriptsLoaded(), true, "der Hub sieht: hier waren Werbe-Skripte, also ohne Zugang");
  browser("https://skill-studios.com/challenge/hub", { local: zustimmung(), blocked: "session" });
  const frisch = await app();
  start(frisch);
  assert.equal(frisch.adFree.adScriptsLoaded(), false, "frisch geladen: kein Werbe-Skript, der Hub zeigt den Zugang");
  for (const f of ["src/pages/ChallengeHub.tsx", "src/pages/ChallengeCoach.tsx"]) {
    const src = await read(f);
    assert.match(src, /\n  useEffect\(\(\) => \{ setToken\(adScriptsLoaded\(\) \? "" : linkValue\("t"\)\); \}, \[\]\);\n/, `${f}: Zugang nur ohne Werbe-Skripte im Dokument`);
    assert.equal((src.match(/linkValue\(/g) || []).length, 1, `${f}: der Zugang wird nur dort gelesen`);
    assert.match(src, /\nimport \{ adScriptsLoaded \} from "@\/lib\/adFree";\n/);
  }
});
