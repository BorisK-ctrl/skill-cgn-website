/* Test GYM 29 (Auftrag Boris vom 15.12.2026, Teil B, B-D9) in Node, ohne Netz und ohne echte Mails:
   - Auflösung des Angebots gegen das rate-bundle (src/lib/gym29.ts): ohne Variable kein Angebot, nie das Black-Week-Angebot oder dessen Term,
     nur 1 Monat Laufzeit mit Abrechnung alle 4 Wochen (GYM29.billing, Boris 17.12.2026) und Preis über 0, Aufnahmegebühr aus flatFees.
   - Streichpreis (gym29Anchor, gym29View): regulärer GYM-Preis nur, wenn er bekannt und höher ist und beide im selben Rhythmus abrechnen,
     nie in der Vorschau, ohne GYM oder ohne rate-bundle, nur als Anzeige (Messung und Formular mit dem Preis von GYM 29).
   - Preis fest im HTML (Boris 18.12.2026): Stand vom Build (scripts/snapshot-gym29.mjs, __GYM29_SNAPSHOT__) für Prerendering und ersten
     Render, danach entscheidet das live geladene rate-bundle, Formular und ViewContent erst mit live. Texte immer "alle 4 Wochen".
   - Zähler (netlify/functions/lib/gym29.ts, gym29-plaetze.mts): ohne Token 401, ohne Variable 503, alt oder fehlend aus, nie unter 0,
     0 heißt ausverkauft, Bremse gegen Raten, auch bei vielen gleichzeitigen Anfragen (Speicher mit Wartezeit, gezählte Vergleiche).
   - Server wie ein Tarif: Checkout-Datensatz, Mail "Neuer Vertrag" und Meta Conversions API für /gym29 (checkout-lead.mts), Erinnerung und
     Willkommensmail (lib/notify.ts, lib/welcome.ts, checkout-reminder.mts), Zeile GYM 29 im Tagesbericht (lib/sales-report.ts).
   - Quelle des Besuchs mit utm_source meta, google und chatgpt und einem Referrer (src/lib/source.ts), Dankeseite nur mit GYM 29
     (onlyGym29 aus src/config/offers.ts in src/lib/tariffContract.ts), iPad ohne GYM 29 (posChoice in src/lib/posOffers.ts),
     Testmodus-Seiten (src/lib/testmode.ts), Weiterleitung ohne Angebot (public/js/weiter.js) und dass keine Seite /gym29 verlinkt und
     Sitemap, robots.txt und llms.txt es nicht nennen.
   Erfundene Angebote, Terms und Preise (nie der Preis des Angebots, keine IDs aus Magicline). Die gesperrten IDs der Black Week liest der Test
   aus src/lib/blackweek.ts. fetch ist gesperrt: Resend und Meta werden nur mitgeschrieben, jede andere Adresse wirft. Speicher: Netlify Blobs
   im Arbeitsspeicher wie in scripts/test-meta-zustimmung.mjs, jedes Lesen liefert eine eigene Kopie, die erste Prüfung stellt sicher, dass
   der Ersatz greift. Erfundene Testpersonen, Schlüssel und Token sind Platzhalter. Aufruf: npm run test:gym29 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { readFile, readdir } from "node:fs/promises";
import crypto, { createHash } from "node:crypto";
import { syncBuiltinESMExports } from "node:module";
import vm from "node:vm";

/* Netlify Blobs im Arbeitsspeicher. __blobsDown: jeder Zugriff wirft. __blobsWriteDown: Schreiben wirft (true: überall, sonst nur im Store
   mit diesem Namen, etwa "gym29"). __blobsLatency: jeder Zugriff wartet zufällig bis zu so viele Millisekunden und wird erst dann
   ausgeführt, bedingtes Schreiben (onlyIfNew, onlyIfMatch) prüft also wie Netlify Blobs zum Zeitpunkt des Schreibens. */
const BLOBS = `const stores = new Map(); let n = 0;
const late = () => { const ms = globalThis.__blobsLatency; return ms ? new Promise(r => setTimeout(r, Math.random() * ms)) : null; };
export function getStore(opts) {
  const name = typeof opts === "string" ? opts : opts.name; const m = stores.get(name) || new Map(); stores.set(name, m);
  const wd = () => globalThis.__blobsWriteDown === true || globalThis.__blobsWriteDown === name;
  const down = w => { if (globalThis.__blobsDown || (w && wd())) throw new Error("Blobs gestört (Test)"); };
  const read = (v, o) => (o && o.type === "json") ? JSON.parse(v.data) : v.data;
  const put = (key, data, o) => { down(true); const cur = m.get(key);
    if (o && o.onlyIfNew && cur !== undefined) return { modified: false };
    if (o && o.onlyIfMatch && (!cur || cur.etag !== o.onlyIfMatch)) return { modified: false };
    const etag = "e" + (++n); m.set(key, { data, etag }); return { modified: true, etag }; };
  return {
    async get(key, o) { await late(); down(false); const v = m.get(key); return v === undefined ? null : read(v, o); },
    async getWithMetadata(key, o) { await late(); down(false); const v = m.get(key); return v === undefined ? null : { data: read(v, o), etag: v.etag, metadata: {} }; },
    async setJSON(key, value, o) { await late(); return put(key, JSON.stringify(value), o); },
    async set(key, value, o) { await late(); return put(key, String(value), o); },
    async list(o) { await late(); down(false); const p = (o && o.prefix) || ""; return { blobs: [...m.keys()].filter(k => k.startsWith(p)).map(key => ({ key, etag: m.get(key).etag })), directories: [] }; },
    async delete(key) { await late(); down(true); m.delete(key); },
  };
}`;
const BLOBS_URL = "data:text/javascript," + encodeURIComponent(BLOBS);
/* Die Functions importieren ohne Dateiendung (esbuild löst das auf), Node braucht sie: ".ts" ergänzen. @netlify/blobs: Ersatz von oben */
register("data:text/javascript," + encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  if (spec === "@netlify/blobs") return { url: ${JSON.stringify(BLOBS_URL)}, shortCircuit: true };
  try { return await next(spec, ctx); }
  catch (e) { if ((spec.startsWith("./") || spec.startsWith("../")) && !/\\.[mc]?[jt]sx?$/.test(spec)) return next(spec + ".ts", ctx); throw e; }
}`));

/* Vergleiche des Tokens zählen: bearerOk (netlify/functions/lib/gym29.ts) vergleicht mit timingSafeEqual aus node:crypto, genau einmal je
   Anfrage mit "Bearer <Wert>". Der Zähler läuft über den echten Vergleich, Ergebnisse bleiben gleich. syncBuiltinESMExports reicht den
   Ersatz an alle Module weiter, die timingSafeEqual importieren. */
const realCompare = crypto.timingSafeEqual;
let compares = 0;
crypto.timingSafeEqual = (a, b) => { compares++; return realCompare(a, b); };
syncBuiltinESMExports();

const meta = [], mails = [];
const ok = data => new Response(JSON.stringify(data), { status: 200, headers: { "Content-Type": "application/json" } });
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (u.startsWith("https://graph.facebook.com/")) { meta.push(JSON.parse(init.body)); return ok({ events_received: 1 }); }
  if (u === "https://api.resend.com/emails") { mails.push(JSON.parse(init.body)); return ok({}); }
  throw new Error("Netz im Test gesperrt: " + (init.method || "GET") + " " + u);
};
process.env.META_CAPI_TOKEN = "platzhalter-nur-fuer-den-test-0000000000";
process.env.RESEND_API_KEY = "re_test_nur_lokal";
for (const k of ["META_CAPI_ALWAYS", "META_CAPI_TEST_CODE", "MAGICLINE_OPEN_API_KEY", "SKILLTOOL2_API_TOKEN", "ONBOARDING_BOOKING_URL", "URL"]) delete process.env[k];

const ROOT = new URL("../", import.meta.url);
const F = "../netlify/functions/";
const offers = await import("../src/config/offers.ts");
const gym29 = await import("../src/lib/gym29.ts");
const { posChoice } = await import("../src/lib/posOffers.ts");
const { sourceFrom } = await import("../src/lib/source.ts");
const { readTariffContract } = await import("../src/lib/tariffContract.ts");
const { isTestModePath, testModeFor } = await import("../src/lib/testmode.ts");
const srv = await import(F + "lib/gym29.ts");
const store = await import(F + "lib/store.ts");
const tarife = await import(F + "lib/tarife.ts");
const notify = await import(F + "lib/notify.ts");
const welcome = await import(F + "lib/welcome.ts");
const report = await import(F + "lib/sales-report.ts");
const plaetze = (await import(F + "gym29-plaetze.mts")).default;
const checkoutLead = (await import(F + "checkout-lead.mts")).default;
const reminderMod = await import(F + "checkout-reminder.mts");
const blobs = await import("@netlify/blobs");

/* Gesperrt: Angebot und Term der Black Week, aus src/lib/blackweek.ts gelesen (die Datei braucht React, darum nur der Text) */
const bwText = await readFile(new URL("src/lib/blackweek.ts", ROOT), "utf8");
const bwIds = /rateBundleId: (\d+), termId: (\d+)/.exec(bwText);
assert.ok(bwIds, "IDs der Black Week in src/lib/blackweek.ts gefunden");
const BLOCKED = { bundleId: Number(bwIds[1]), termId: Number(bwIds[2]) };

const term = (id, o = {}) => ({ id, price: 33, termValue: 1, termUnit: "MONTH", paymentFrequencyValue: 1, paymentFrequencyUnit: "MONTH", flatFees: [], ...o });
/* Rhythmus der Abbuchung: GYM 29 alle 4 Wochen (GYM29.billing), die Tarife wie GYM jeden Monat */
const R4 = { paymentFrequencyValue: 4, paymentFrequencyUnit: "WEEK" }, R1 = { paymentFrequencyValue: 1, paymentFrequencyUnit: "MONTH" };
const t4 = (id, o = {}) => term(id, { ...R4, ...o });
const bundle = (id, name, terms) => ({ id, name, terms });
const text = html => html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
const kennung = raw => "e_" + createHash("sha256").update("skill-cgn:" + raw).digest("hex").slice(0, 32);

test("Selbstprüfung: der Blobs-Ersatz greift, der Zähler liegt dort und nicht im Ersatz-Speicher von lib/store.ts", async () => {
  const at = new Date().toISOString();
  await store.saveGym29Count({ mitglieder: 7, at });
  const raw = await blobs.getStore({ name: "gym29" }).get("plaetze", { type: "json" });
  assert.deepEqual(raw, { mitglieder: 7, at }, "lib/store.ts schreibt in den Ersatz von @netlify/blobs");
  const a = await store.getGym29Count(), b = await store.getGym29Count();
  assert.notEqual(a, b, "jedes Lesen eine eigene Kopie");
  await blobs.getStore({ name: "gym29" }).delete("plaetze");
  assert.equal(await store.getGym29Count(), null);
});

/* ---------- Auflösung gegen das rate-bundle (src/lib/gym29.ts) ---------- */
const BUNDLES = [
  bundle(9100, "GYM 29", [t4(9101, { price: 31.5 })]),
  bundle(9200, "GYM", [term(9201, { price: 41 })]),
  bundle(BLOCKED.bundleId, "BLACK WEEK 29", [t4(BLOCKED.termId, { price: 21 })]),
  bundle(9300, "Mischangebot", [t4(BLOCKED.termId, { price: 22 }), t4(9302, { price: 23, termValue: 12 })]),
  bundle(9400, "Nur 12 Monate", [t4(9401, { termValue: 12 }), t4(9402, { termValue: 1, termUnit: "YEAR" })]),
  bundle(9500, "Jeden Monat", [term(9501)]),
  bundle(9510, "Zwei Wochen", [t4(9511, { paymentFrequencyValue: 2 })]),
  bundle(9520, "Ohne Rhythmus", [t4(9521, { paymentFrequencyUnit: undefined })]),
  bundle(9600, "Erst ungültig", [t4(9601, { price: 0 }), t4(9602, { price: 35 })]),
  bundle(9700, "Mit Gebühr", [t4(9701, { price: 32, flatFees: [{ price: 10 }, { price: 9.5 }] })]),
  bundle(9800, "Ohne Preis", [t4(9801, { price: 0 }), t4(9802, { price: undefined })]),
];
const resolve = env => gym29.resolveGym29(BUNDLES, env, BLOCKED);

test("Auflösung ohne Variable: kein Angebot, keine Suche über den Namen, die Seite leitet um", () => {
  for (const env of [undefined, null, "", "   ", "abc", "0", "-5", "1:2:3", 9100]) {
    assert.equal(resolve(env), null, JSON.stringify(env));
    assert.equal(gym29.gym29Configured(env), false, JSON.stringify(env));
  }
  assert.equal(gym29.gym29Configured("9100"), true);
  assert.equal(gym29.gym29Configured(" 9100:9101 "), true);
  assert.equal(gym29.resolveGym29(null, "9100", BLOCKED), null, "ohne rate-bundle kein Angebot");
  assert.equal(gym29.resolveGym29(undefined, "9100", BLOCKED), null);
});

test("Auflösung mit Variable: Angebot, Angebot mit Term oder Term-ID, Preis und Gebühr nur aus den Daten", () => {
  const a = resolve("9100");
  assert.equal(a.term.id, 9101); assert.equal(a.bundle.id, 9100);
  assert.deepEqual([a.slot, a.months, a.price, a.fee, a.freeFirstMonth], ["m1", 1, 31.5, 0, false]);
  assert.equal(resolve("9100:9101").term.id, 9101);
  assert.equal(resolve("9100/9101").term.id, 9101, "Trenner wie bei den Tarifen");
  assert.equal(resolve("9101").bundle.id, 9100, "Term-ID statt Angebots-ID: genau dieser Term");
  assert.equal(resolve("9100:9999"), null, "genannter Term fehlt im Angebot");
  assert.equal(resolve("9100:9201"), null, "Term eines anderen Angebots zählt nicht");
  assert.equal(resolve("9999"), null, "Angebot fehlt in Magicline");
  assert.equal(resolve("9600").term.id, 9602, "unter den Terms mit 1 Monat der gültige");
  const fee = resolve("9700");
  assert.equal(fee.fee, 19.5, "Aufnahmegebühr aus flatFees, dann nennt die Seite sie statt 'Keine Aufnahmegebühr'");
  assert.equal(fee.price, 32);
});

test("Auflösung: nie das Black-Week-Angebot und nie dessen Term, auch nicht über die Variable", () => {
  const B = BLOCKED.bundleId, T = BLOCKED.termId;
  for (const env of [`${B}`, `${B}:${T}`, `${T}`, `9100:${T}`, `9300:${T}`, `${B}:9101`]) assert.equal(resolve(env), null, env);
  assert.equal(gym29.gym29Ref(`${B}`, BLOCKED), null);
  assert.equal(gym29.gym29Ref(`9100:${T}`, BLOCKED), null);
  assert.deepEqual(gym29.gym29Ref("9100:9101", BLOCKED), { bundleId: 9100, termId: 9101 });
  /* Ein Angebot, das den gesperrten Term enthält, gilt auch ohne Term in der Variable nicht (der Term mit 1 Monat wäre der gesperrte) */
  assert.equal(resolve("9300"), null);
});

test("Auflösung: nur 1 Monat Laufzeit, Abrechnung alle 4 Wochen und Preis über 0, sonst kein Angebot und kein Platzhalterpreis", () => {
  assert.deepEqual([offers.GYM29.billing, offers.GYM29.per, offers.GYM29.sepa, offers.GYM29.perYear], [{ value: 4, unit: "WEEK" }, "alle 4 Wochen", "alle vier Wochen", 13], "Rhythmus von GYM 29 laut Magicline (Boris 17.12.2026)");
  assert.equal(gym29.GYM29_RHYTHM, "4 WEEK");
  assert.equal(resolve("9100").term.id, 9101, "alle 4 Wochen gilt");
  assert.equal(resolve("9400"), null, "nur 12 Monate");
  assert.equal(resolve("9400:9401"), null, "12 Monate über die Term-ID");
  assert.equal(resolve("9400:9402"), null, "1 Jahr");
  assert.equal(resolve("9500"), null, "Abrechnung jeden Monat: nicht der Rhythmus von GYM 29, kein Angebot statt falscher Texte");
  assert.equal(resolve("9510"), null, "Abrechnung alle 2 Wochen");
  assert.equal(resolve("9520"), null, "ohne Rhythmus");
  for (const t of [term(1, R1), t4(2, { price: 0 }), t4(3, { paymentFrequencyValue: "4" }), t4(4, { paymentFrequencyUnit: "week" })])
    assert.equal(gym29.gym29TermValid(t), t.id >= 3, "gym29TermValid " + t.id);
  assert.equal(resolve("9800"), null, "Preis 0 oder fehlt");
  assert.equal(resolve("9800:9801"), null);
});

/* ---------- Streichpreis (gym29Anchor und gym29View in src/lib/gym29.ts, Boris 15.12.2026, laut Boris vom Anwalt freigegeben) ---------- */
/* Regulärer GYM-Preis wie die Karte GYM: über die Variable der Tarife (BUNDLE_ENV), hier mit erfundener ID. Ohne sie gelten die IDs aus
   src/config/offers.ts, die es in diesen erfundenen Daten nicht gibt. */
const GYM_ENV = { VITE_BUNDLE_GYM_1M: "9200" };
const gymAt = price => [bundle(9100, "GYM 29", [t4(9101, { price: 31.5 })]), bundle(9200, "GYM", [term(9201, { price })])];

test("Streichpreis: nur wenn der reguläre GYM-Preis bekannt, echt höher und im selben Rhythmus abgerechnet ist wie GYM 29", () => {
  const a = gym29.gym29Anchor;
  const reg = (price, r = R4) => ({ price, term: { id: 9201, ...r } }), own = (price, r = R4) => ({ price, term: { id: 9101, ...r } });
  assert.equal(a(reg(41), own(31.5)), 41, "höher, beide alle 4 Wochen");
  assert.equal(a(reg(41, R1), own(31.5, R1)), 41, "höher, beide jeden Monat");
  assert.equal(a(reg(31.51), own(31.5)), 31.51, "schon ein Cent höher zählt");
  assert.equal(a(reg(31.5), own(31.5)), null, "gleich");
  assert.equal(a(reg(25), own(31.5)), null, "niedriger");
  assert.equal(a(reg(41, R1), own(31.5)), null, "GYM jeden Monat, GYM 29 alle 4 Wochen: 13 Abbuchungen im Jahr neben 12 sind kein Streichpreis");
  assert.equal(a(reg(41), own(31.5, R1)), null, "anderer Rhythmus auch umgekehrt");
  assert.equal(a(reg(41, { paymentFrequencyValue: 4 }), own(31.5)), null, "Rhythmus unbekannt");
  assert.equal(a({ price: 41 }, { price: 31.5 }), null, "ohne Terms kein Vergleich des Rhythmus");
  for (const regular of [null, undefined, {}, { price: undefined }, { price: 0 }, { price: -41 }, { price: NaN }, { price: Infinity }, { price: "41" }])
    assert.equal(a(regular && { ...regular, term: { id: 9201, ...R4 } }, own(31.5)), null, "regulärer Preis unbekannt: " + String(regular && regular.price));
  for (const offer of [null, undefined, {}, { price: 0 }, { price: -1 }, { price: NaN }, { price: "31.5" }])
    assert.equal(a(reg(41), offer && { ...offer, term: { id: 9101, ...R4 } }), null, "GYM 29 fehlt: " + String(offer && offer.price));
  assert.equal(a({ price: 41, term: { id: 9201, ...R4 } }, { price: 31.5, term: { id: 9201, ...R4 } }), null, "derselbe Term ist kein Vergleich");
});

test("Streichpreis auf der Seite (gym29View): regulärer Preis wie die Karte GYM, derzeit nie (GYM jeden Monat, GYM 29 alle 4 Wochen), null ohne GYM, ohne rate-bundle und in der Vorschau", () => {
  const view = o => gym29.gym29View({ bundles: BUNDLES, error: false, preview: false, envValue: "9100", blocked: BLOCKED, bundleEnv: GYM_ENV, snapshot: null, ...o });
  const v = view();
  assert.deepEqual([v.status, v.rt.term.id, v.rt.price, v.live, v.preview, v.anchor], ["ready", 9101, 31.5, true, false, null], "GYM 41 jeden Monat neben GYM 29 alle 4 Wochen: kein Streichpreis");
  assert.equal(gym29.regularGymTerm(BUNDLES, GYM_ENV).term.id, 9201, "regulär ist GYM, nie GYM 29");
  assert.equal(gym29.regularGymTerm(BUNDLES, GYM_ENV).price, 41);
  assert.equal(gym29.regularGymTerm(null, GYM_ENV), null);
  for (const [price, why] of [[41, "höher, aber anderer Rhythmus"], [31.5, "gleich"], [25, "niedriger"], [0, "GYM ohne Preis"]]) {
    const w = view({ bundles: gymAt(price) });
    assert.deepEqual([w.status, w.rt.price, w.anchor], ["ready", 31.5, null], why + ": GYM 29 bleibt, nur ohne Streichpreis");
  }
  assert.equal(view({ bundleEnv: {} }).anchor, null, "GYM nicht auflösbar");
  assert.equal(view({ bundles: BUNDLES.filter(b => b.id !== 9200) }).anchor, null, "GYM fehlt im rate-bundle");
  const off = status => ({ status, rt: null, live: false, preview: false, anchor: null });
  assert.deepEqual(view({ bundles: null, error: true }), off("error"), "rate-bundle lädt nicht, kein Stand vom Build");
  assert.deepEqual(view({ bundles: null }), off("loading"), "rate-bundle lädt noch, kein Stand vom Build");
  assert.deepEqual(view({ bundles: null, preview: null }), off("loading"), "vor dem Mount und im Prerendering ohne Stand vom Build");
  assert.deepEqual(view({ preview: null, bundles: BUNDLES.filter(b => b.id !== 9100) }), off("loading"), "vor dem Mount nie eine Weiterleitung");
  const stand = view({ envValue: undefined, preview: true });
  assert.deepEqual([stand.status, stand.rt.term.id, stand.rt.price, stand.preview, stand.anchor], ["ready", 9201, 41, true, null], "Vorschau: Platzhalter ist der GYM-Preis, kein Streichpreis");
  const stand2 = view({ envValue: "9999", preview: true });
  assert.deepEqual([stand2.status, stand2.preview, stand2.anchor], ["ready", true, null], "Vorschau mit Variable, Angebot fehlt in Magicline");
  assert.equal(view({ envValue: undefined, preview: true, bundles: BUNDLES.filter(b => b.id !== 9200) }).status, "none", "Vorschau ohne GYM: weiter");
  assert.equal(view({ envValue: undefined }).status, "none", "ohne Variable und ohne Vorschau weiter");
  assert.equal(view({ bundles: BUNDLES.filter(b => b.id !== 9100) }).status, "none", "Variable ohne Angebot in Magicline: weiter");
});

test("Streichpreis nur als Anzeige: Messung und Formular bekommen den Preis von GYM 29, ausverkauft kein Streichpreis, h1 unverändert", async () => {
  const page = await readFile(new URL("src/pages/Gym29.tsx", ROOT), "utf8");
  assert.match(page, /const \{ status, rt, live, preview, anchor \} = useGym29\(\);/);
  assert.match(page, /const strike = anchor && !soldOut \? euroText\(anchor\) : "";/, "Streichpreis nur mit anchor und nie ausverkauft");
  assert.match(page, /vc\.current = rt && live && !preview \? rt\.price : null;/, "ViewContent mit dem Preis von GYM 29, erst live bestätigt");
  assert.match(page, /const ready = status === "ready" && live && !preview;/, "ViewContent nicht schon mit dem Stand vom Build");
  assert.match(page, /\) : rt && live \? \(\s*\/\*[^*]*\*\/\s*<StartCheckout /, "Formular nur mit live bestätigtem Angebot");
  assert.match(page, /<StartCheckout term=\{rt\.term\}/, "Formular mit dem Term von GYM 29");
  assert.match(page, /strikePrice=\{strike \|\| undefined\}/, "Formular zeigt den Streichpreis nur als Zeile");
  for (const l of page.split("\n").filter(l => /track\(|oaiq|gads|fetch\(/.test(l))) assert.doesNotMatch(l, /anchor|strike/i, "Ereignis ohne Streichpreis: " + l.trim());
  const h1 = page.slice(page.indexOf("<h1"), page.indexOf("</h1>"));
  assert.ok(h1.includes(">GYM.</span>") && h1.includes('{price}{" "}<span') && h1.includes("{per}.</span>"), "h1 bleibt GYM. <Preis> <Rhythmus>.");
  assert.doesNotMatch(h1, /im Monat|wird geladen/, "h1 ohne im Monat und ohne Ladehinweis");
  assert.doesNotMatch(h1, /strike|Strike|statt/, "Streichpreis außerhalb der h1");
  const form = await readFile(new URL("src/components/StartCheckout.tsx", ROOT), "utf8");
  const uses = form.split("\n").filter(l => l.includes("strikePrice"));
  assert.ok(uses.length >= 3, "strikePrice im Formular");
  for (const l of uses) assert.doesNotMatch(l, /track\(|oaiq|gads|fetch\(|JSON\.stringify|currency/, "strikePrice nie in Ereignissen oder Anfragen: " + l.trim().slice(0, 80));
});

test("Streichpreis mit den Netlify-Variablen der Tarife: useGym29 gibt BUNDLE_ENV und den Stand vom Build an gym29View, der reguläre Preis folgt dem Override für GYM", async () => {
  /* Aufruf im Hook: ohne bundleEnv fiele der Streichpreis still auf die IDs aus src/config/offers.ts zurück */
  const hook = await readFile(new URL("src/lib/useGym29.ts", ROOT), "utf8");
  assert.match(hook, /import \{ BUNDLE_ENV \} from "\.\/useTariffs";/, "BUNDLE_ENV aus src/lib/useTariffs.ts, dieselbe Quelle wie die Karte GYM");
  const at = hook.indexOf("gym29View({");
  assert.ok(at > 0, "useGym29 ruft gym29View auf");
  const call = hook.slice(at, hook.indexOf("})", at) + 2);
  assert.match(call, /\bbundleEnv: BUNDLE_ENV\b/, "Streichpreis mit Netlify-GYM-Override: " + call);
  assert.match(call, /\bsnapshot: GYM29_SNAPSHOT\b/, "Stand vom Build an gym29View: " + call);
  /* Pflichtangabe in den Typen, damit tsc (npm run build) einen Aufruf ohne sie ablehnt */
  const lib = await readFile(new URL("src/lib/gym29.ts", ROOT), "utf8");
  assert.match(lib, /\n  bundleEnv: Record<string, string \| undefined>;/, "bundleEnv in Gym29Input ohne Fragezeichen");
  assert.match(lib, /\n  snapshot: RateBundle\[\] \| null;/, "snapshot in Gym29Input ohne Fragezeichen");
  assert.match(lib, /regularGymTerm = \(bundles: [^)]*, bundleEnv: Record<string, string \| undefined>\): /, "regularGymTerm ohne Ersatzwert für bundleEnv");
  /* Wirkung: GYM mit den IDs aus src/config/offers.ts und ein zweites Angebot, auf das die Variable zeigt. Mit Variable gilt deren Preis. */
  const ref = offers.tariffByKey("gym").bundleIds.m1;
  assert.ok(ref && ref.bundleId && ref.env === "VITE_BUNDLE_GYM_1M", "GYM hat IDs und die Variable VITE_BUNDLE_GYM_1M");
  const list = [bundle(9100, "GYM 29", [t4(9101, { price: 31.5 })]), bundle(ref.bundleId, "GYM", [term(ref.termId || 9291, { price: 41 })]), bundle(9250, "GYM neu", [term(9251, { price: 45 })])];
  assert.equal(gym29.regularGymTerm(list, {}).price, 41, "ohne Variable: IDs aus src/config/offers.ts");
  assert.equal(gym29.regularGymTerm(list, { VITE_BUNDLE_GYM_1M: "9250" }).price, 45, "mit Variable: das Angebot aus Netlify, wie die Karte GYM");
  const view = env => gym29.gym29View({ bundles: list, error: false, preview: false, envValue: "9100", blocked: BLOCKED, bundleEnv: env, snapshot: null });
  for (const env of [{}, { VITE_BUNDLE_GYM_1M: "9250" }]) assert.equal(view(env).anchor, null, "GYM jeden Monat, GYM 29 alle 4 Wochen: kein Streichpreis " + JSON.stringify(env));
});

/* ---------- Preis fest im HTML: Stand vom Build (scripts/snapshot-gym29.mjs, vite.config.ts, gym29View mit snapshot) ---------- */
test("Stand vom Build: Prerendering und erster Render zeigen den Preis, danach entscheidet das live geladene rate-bundle", () => {
  const view = o => gym29.gym29View({ bundles: null, error: false, preview: null, envValue: "9100", blocked: BLOCKED, bundleEnv: GYM_ENV, snapshot: BUNDLES, ...o });
  const pick = v => [v.status, v.rt && v.rt.term.id, v.rt && v.rt.price, v.live, v.preview, v.anchor];
  assert.deepEqual(pick(view()), ["ready", 9101, 31.5, false, false, null], "Prerendering: Preis aus dem Stand, noch nicht live");
  assert.deepEqual(pick(view({ preview: false })), ["ready", 9101, 31.5, false, false, null], "nach dem Mount, bevor das rate-bundle da ist");
  assert.deepEqual(pick(view({ preview: false, error: true })), ["error", 9101, 31.5, false, false, null], "rate-bundle gestört: Preis bleibt, Formular fehlt");
  const neu = [bundle(9100, "GYM 29", [t4(9101, { price: 30 })]), ...BUNDLES.slice(1)];
  assert.deepEqual(pick(view({ preview: false, bundles: neu })), ["ready", 9101, 30, true, false, null], "live gilt, auch mit anderem Preis");
  assert.equal(view({ preview: false, bundles: BUNDLES.filter(b => b.id !== 9100) }).status, "none", "live ohne Angebot: weiter, der Stand zählt dann nicht");
  assert.equal(view({ preview: false, bundles: [bundle(9100, "GYM 29", [term(9101, { price: 31.5 })])] }).status, "none", "live jeden Monat: weiter");
  assert.equal(view({ snapshot: BUNDLES.filter(b => b.id !== 9100) }).status, "loading", "Stand ohne gültiges Angebot: kein Preis, keine Weiterleitung vor dem Mount");
  assert.equal(view({ snapshot: [bundle(9100, "GYM 29", [term(9101, { price: 31.5 })])] }).rt, null, "Stand mit falschem Rhythmus zeigt keinen Preis");
  assert.equal(view({ envValue: undefined }).status, "loading", "ohne Variable zeigt auch der Stand nichts");
  assert.equal(view({ envValue: undefined, preview: false }).status, "none");
  assert.equal(view({ snapshot: null }).status, "loading", "ohne Stand wie bisher");
  assert.equal(view({ envValue: `${BLOCKED.bundleId}` }).rt, null, "nie das Black-Week-Angebot, auch nicht aus dem Stand");
  /* Ladefehler mit altem Stand: kein alter Preis mehr, nur nach dem Mount bekannt */
  assert.deepEqual(pick(view({ preview: false, error: true, snapshotStale: true })), ["error", null, null, false, false, null], "Stand älter als 7 Tage bei Ladefehler: kein Preis");
  assert.equal(view({ preview: false, snapshotStale: true }).rt.price, 31.5, "ohne Ladefehler zählt das Alter nicht, live kommt gleich");
  assert.equal(view({ preview: false, error: true, snapshotStale: false }).rt.price, 31.5);
  const now = Date.parse("2026-12-18T12:00:00.000Z"), day = 24 * 3600 * 1000;
  assert.equal(gym29.SNAPSHOT_MAX_DAYS, 7);
  for (const [at, want] of [[new Date(now - day).toISOString(), false], [new Date(now - 7 * day).toISOString(), false], [new Date(now - 7 * day - 1).toISOString(), true], [null, true], ["kaputt", true], [undefined, true]])
    assert.equal(gym29.snapshotStale(at, now), want, String(at));
});

test("Stand vom Build: Skript, Einbau in vite.config.ts und npm run build, Seite ohne Ladehinweis", async () => {
  const snap = await import("./snapshot-gym29.mjs");
  const ml = await readFile(new URL("src/lib/magicline.ts", ROOT), "utf8");
  const api = /export const API = "([^"]+)"/.exec(ml)[1], studio = /export const STUDIO_ID = (\d+)/.exec(ml)[1];
  assert.equal(snap.rateBundleUrl(), `${api}/rate-bundle?studioId=${studio}`, "Adresse und Studio wie im Browser (src/lib/magicline.ts)");
  assert.throws(() => snap.rateBundleUrl("leer"), /API oder STUDIO_ID/);
  assert.equal(snap.validBundles(BUNDLES), true);
  for (const v of [null, undefined, [], {}, "x", [{ id: "1", terms: [] }], [{ id: 1 }], [null]]) assert.equal(snap.validBundles(v), false, JSON.stringify(v));
  const cfg = await readFile(new URL("vite.config.ts", ROOT), "utf8");
  assert.match(cfg, /define: \{ __GYM29_SNAPSHOT__: JSON\.stringify\(snapshot\.bundles\), __GYM29_SNAPSHOT_AT__: JSON\.stringify\(snapshot\.at\) \}/, "ein Stand für Browser und Prerendering, mit Zeitpunkt");
  assert.match(cfg, /\.cache\/gym29-snapshot\.json/);
  const pkg = JSON.parse(await readFile(new URL("package.json", ROOT), "utf8"));
  assert.match(pkg.scripts.build, /node scripts\/snapshot-gym29\.mjs && vite build && vite build --ssr/, "Stand vor beiden Builds");
  assert.match(await readFile(new URL(".gitignore", ROOT), "utf8"), /^\.cache$/m, "Stand nie im Repository");
  const hook = await readFile(new URL("src/lib/useGym29.ts", ROOT), "utf8");
  assert.match(hook, /typeof __GYM29_SNAPSHOT__ !== "undefined" && Array\.isArray\(__GYM29_SNAPSHOT__\) \? withStartType\(/, "Stand wie live mit Vertragsbeginn je Term");
  const page = await readFile(new URL("src/pages/Gym29.tsx", ROOT), "utf8");
  assert.doesNotMatch(page, /wird geladen/, "kein Ladehinweis im vorgerenderten HTML");
  assert.match(page, /billing=\{preview \? "jeden Monat" : GYM29\.sepa\} priceUnit=\{per\}/, "SEPA-Satz alle vier Wochen");
  assert.match(page, /const per = preview \? TARIFF_TEXT\.perMonth : GYM29\.per;/);
  assert.equal(page.match(/TARIFF_TEXT\.perMonth/g).length, 1, "im Monat nur für den Platzhalter der Vorschau");
  assert.match(page, /\{GYM29_BUILD \? "Vorschau\. Das Angebot GYM 29 fehlt in Magicline oder rechnet nicht alle 4 Wochen ab\." : "Vorschau ohne Angebot GYM 29 \(Netlify-Variable VITE_BUNDLE_GYM29_1M fehlt\)\."\}/, "Vorschau nennt die richtige Ursache");
  assert.match(page, /\{rt \? "Das Formular lädt gerade nicht\." : "Die Preise laden gerade nicht\."\}/, "Fehlerkasten passt zum stehenden Preis");
  assert.match(page, /\$\{euroText\(rt\.price\)\} \$\{per\} gelten für die ersten/, "Kleingedrucktes mit Rhythmus");
  assert.match(page, /Einmalige Aufnahmegebühr \$\{euroText\(rt\.fee\)\}/, "Gebühr im Kleingedruckten, wenn Magicline eine meldet");
  assert.match(page, /rt\.fee === 0 \? "Keine Aufnahmegebühr\." : `Aufnahmegebühr \$\{euroText\(rt\.fee\)\}\.`/, "Gebühr im Hero");
  assert.equal((page.match(/price=\{`\$\{price\} \$\{per\}`\}/g) || []).length, 2, "Zähler mit Rhythmus, oben und im Abschluss");
  assert.match(page, /flex flex-wrap items-baseline gap-x-1\.5"><span className="text-lg leading-none text-\[#FBFF00\]">\{price\}<\/span>\{" "\}<span className="whitespace-nowrap text-\[10px\] tracking-\[0\.12em\] text-white">\{per\}/, "Rhythmus in der Leiste nie geteilt, bei wenig Platz ganz in der nächsten Zeile");
  assert.match(page, /text: "3D-Körperscan zum Start\. Dein Startpunkt in Zahlen\."/, "Scan-Text ohne Fortschritt, GYM 29 hat nur den Scan zum Start");
  const form = await readFile(new URL("src/components/StartCheckout.tsx", ROOT), "utf8");
  assert.match(form, /<MinorNotice offerName=\{offerName\} adultsOnly=\{gym29\} \/>/, "unter 18 auf /gym29: Hinweis ohne Angebot im Studio");
  assert.match(form, /`Unter 18\? \$\{offerName\} gibt es erst ab 18\.`/);
});

test("Stand vom Build: das Skript bricht den Build nie ab, ohne Variable kein Abruf, Antwort nur als Liste von Angeboten", async () => {
  const { execFile } = await import("node:child_process");
  const { mkdtemp, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const dir = await mkdtemp(tmpdir() + "/gym29-stand-");
  const script = new URL("snapshot-gym29.mjs", import.meta.url).pathname;
  const run = (env, fetchCode) => new Promise(res => {
    const pre = "data:text/javascript," + encodeURIComponent(`globalThis.__calls = 0; globalThis.fetch = async (u) => { globalThis.__calls++; ${fetchCode} }; process.on("exit", () => process.stderr.write("CALLS " + globalThis.__calls));`);
    execFile(process.execPath, ["--import", pre, script], { env: { PATH: process.env.PATH, GYM29_SNAPSHOT_FILE: dir + "/stand.json", ...env } }, (err, stdout, stderr) => res({ code: err ? err.code : 0, stdout, stderr }));
  });
  const stand = async () => JSON.parse(await readFile(dir + "/stand.json", "utf8"));
  try {
    let r = await run({}, `throw new Error("darf nicht laufen")`);
    assert.equal(r.code, 0); assert.match(r.stderr, /CALLS 0/, "ohne Variable kein Abruf"); assert.equal((await stand()).bundles, null);
    r = await run({ VITE_BUNDLE_GYM29_1M: "9100" }, `throw new Error("Magicline weg")`);
    assert.equal(r.code, 0, "Magicline weg: Build läuft weiter"); assert.match(r.stderr, /WARNUNG GYM 29/); assert.match(r.stderr, /CALLS 3/, "drei Versuche"); assert.equal((await stand()).bundles, null);
    r = await run({ VITE_BUNDLE_GYM29_1M: "9100" }, `return new Response(JSON.stringify({ fehler: 1 }), { status: 200 })`);
    assert.equal(r.code, 0); assert.equal((await stand()).bundles, null, "keine Liste, kein Stand");
    r = await run({ VITE_BUNDLE_GYM29_1M: "9100" }, `return new Response(${JSON.stringify(JSON.stringify(BUNDLES.slice(0, 2)))}, { status: 200 })`);
    assert.equal(r.code, 0); assert.match(r.stderr, /CALLS 1/);
    const s = await stand();
    assert.deepEqual(s.bundles.map(b => b.id), [9100, 9200], "Stand aus der Antwort"); assert.ok(Date.parse(s.fetchedAt));
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("iPad (/vor-ort): Angebote von GYM 29 über Variable und Namen erkannt, damit es dort nie erscheint", () => {
  const list = [bundle(9100, "GYM 29", [term(9101)]), bundle(9110, " gym 29 ", [term(9111)]), bundle(9200, "GYM", [term(9201)]), bundle(9900, "SKILL", [term(9901)])];
  assert.deepEqual([...gym29.gym29BundleIds(list, undefined)].sort(), [9100, 9110]);
  assert.deepEqual([...gym29.gym29BundleIds(list, "9201")].sort(), [9100, 9110, 9200], "Term-ID in der Variable");
  assert.deepEqual([...gym29.gym29BundleIds(list, "9900:9901")].sort(), [9100, 9110, 9900]);
  assert.deepEqual([...gym29.gym29BundleIds(null, "9100")], []);
});

test("iPad (/vor-ort): die Liste der Seite (posChoice) zeigt GYM 29 nie, weder bei den Tarifen noch im Rückfall", async () => {
  /* Erfundene IDs, die Tarife über die Variablen wie BUNDLE_ENV. GYM 29 einmal über den Namen, einmal nur über die Variable. */
  const env = { VITE_BUNDLE_GYM_1M: "9200", VITE_BUNDLE_SKILL_1M: "9900:9901", VITE_BUNDLE_SKILL_12M: "9900:9902" };
  const START = 1214568070;
  const pick = (bundles, o = {}) => posChoice(bundles, { bundleEnv: env, gym29Env: "9130", tarifeOn: true, ended: () => false, isBW: () => false, ...o });
  const names = c => [...c.tariffs.map(t => t.tariff.name), ...c.bundles.map(b => b.name)];
  const tariffsOk = [bundle(9200, "GYM", [term(9201, { price: 41 })]), bundle(9900, "SKILL", [term(9901, { price: 51 }), term(9902, { price: 47, termValue: 12 })])];
  const tariffsOff = [bundle(9200, "GYM", [term(9201, { price: 0 })]), bundle(9900, "SKILL", [term(9901, { price: 0 }), term(9902, { price: 0, termValue: 12 })])];
  const gym29s = [bundle(9100, "GYM 29", [term(9101)]), bundle(9110, " gym 29 ", [term(9111)]), bundle(9130, "Online Angebot", [term(9131)])];
  const others = [bundle(9500, "Day Pass", [term(9501, { price: 15 })]), bundle(9600, "Zehnerkarte", [term(9601, { price: 120 })])];
  /* Tarife buchbar: GYM und SKILL, dazu START 39 nur, solange es läuft */
  let c = pick([...tariffsOk, ...gym29s, ...others]);
  assert.deepEqual(names(c), ["GYM", "SKILL"]);
  c = pick([...tariffsOk, ...gym29s, bundle(START, "START 39", [term(START + 10)])]);
  assert.deepEqual(names(c), ["GYM", "SKILL", "START 39"]);
  /* Rückfall (kein Tarif buchbar oder Tarifleiter aus): bisherige Liste ohne GYM 29 und ohne die Angebote der Tarifleiter */
  for (const o of [{}, { tarifeOn: false }]) {
    c = pick([...tariffsOff, ...gym29s, ...others], o);
    assert.deepEqual(names(c), ["Day Pass", "Zehnerkarte"], JSON.stringify(o));
    assert.equal(c.tariffs.length, 0);
  }
  c = pick([...tariffsOk, ...gym29s, ...others], { tarifeOn: false });
  assert.deepEqual(names(c), ["Day Pass", "Zehnerkarte"], "vor dem 1.12.");
  /* Ohne Variable nur über den Namen, das Angebot mit anderem Namen wäre dann ein gewöhnliches Angebot */
  c = pick([...tariffsOff, ...gym29s, ...others], { gym29Env: undefined });
  assert.deepEqual(names(c), ["Online Angebot", "Day Pass", "Zehnerkarte"]);
  /* Variable mit Term-ID statt Angebots-ID */
  c = pick([...tariffsOff, ...gym29s, ...others], { gym29Env: "9131" });
  assert.deepEqual(names(c), ["Day Pass", "Zehnerkarte"]);
  /* Sonst wie bisher: Starter und Kraftwerk nie, beendete Aktionen nie, Angebote ohne Terms nie, Black Week vorn, dann die feste Reihenfolge */
  const mixed = [...tariffsOff, bundle(9700, "Zehnerkarte", [term(9701)]), bundle(9710, "SKILL Unlimited", [term(9711)]), bundle(9720, "SKILL Mitgliedschaft", [term(9721)]),
    bundle(9730, "Starter Paket", [term(9731)]), bundle(9740, "Kraftwerk", [term(9741)]), bundle(9750, "Leer", []), bundle(9760, "Aktion vorbei", [term(9761)]), bundle(9770, "Black Week", [term(9771)]), ...gym29s];
  c = pick(mixed, { ended: b => b.id === 9760, isBW: b => b.id === 9770 });
  assert.deepEqual(names(c), ["Black Week", "SKILL Mitgliedschaft", "SKILL Unlimited", "Zehnerkarte"]);
  /* Die Seite baut ihre Liste nur über posChoice, mit der Variable von GYM 29 (src/lib/gym29Env.ts) */
  const page = await readFile(new URL("src/pages/VorOrt.tsx", ROOT), "utf8");
  assert.match(page, /import \{ posChoice \} from "@\/lib\/posOffers";/);
  assert.match(page, /posChoice\(bundles, \{[^}]*gym29Env: GYM29_ENV[^}]*\}\)/);
  assert.doesNotMatch(page, /bundles\.filter\(/, "keine eigene Auswahl neben posChoice");
});

test("Freie Plätze aus der Antwort: Zahl von 0 bis 500, sonst Zähler aus", () => {
  const P = offers.GYM29.places;
  assert.equal(P, 500);
  for (const [v, want] of [[123, 123], [0, 0], [500, 500], [501, null], [-1, null], [1.5, null], ["12", null], [null, null], [undefined, null]])
    assert.equal(gym29.freePlaces({ frei: v }, P), want, String(v));
  for (const body of [null, undefined, "frei", 7, [], {}]) assert.equal(gym29.freePlaces(body, P), null, JSON.stringify(body));
});

/* ---------- Zähler auf dem Server ---------- */
const NOW = Date.parse("2026-12-15T12:00:00.000Z"), DAY = 24 * 3600 * 1000;
const TOKEN = "platzhalter-token-nur-fuer-den-test-00001";

test("Zähler rein: frei = 500 minus Mitglieder, nie unter 0, ohne Wert, unlesbar oder älter als 8 Tage aus", () => {
  const at = new Date(NOW - 3600 * 1000).toISOString();
  assert.deepEqual(srv.placesBody({ mitglieder: 120, at }, NOW), { frei: 380, gesamt: 500, stand: at });
  assert.equal(srv.placesBody({ mitglieder: 500, at }, NOW).frei, 0, "0 heißt ausverkauft");
  assert.equal(srv.placesBody({ mitglieder: 650, at }, NOW).frei, 0, "nie unter 0");
  assert.equal(srv.placesBody({ mitglieder: 0, at }, NOW).frei, 500);
  assert.equal(srv.placesBody({ mitglieder: 3, at }, NOW, 10).frei, 7);
  assert.equal(srv.placesBody({ mitglieder: 1, at: new Date(NOW - 8 * DAY).toISOString() }, NOW).frei, 499, "genau 8 Tage gilt noch");
  assert.deepEqual(srv.placesBody({ mitglieder: 1, at: new Date(NOW - 8 * DAY - 1).toISOString() }, NOW), { frei: null }, "älter als 8 Tage");
  for (const rec of [null, undefined, "x", {}, { mitglieder: 1 }, { at }, { mitglieder: "120", at }, { mitglieder: -1, at }, { mitglieder: 1.5, at }, { mitglieder: 100001, at }, { mitglieder: 1, at: "gestern" }])
    assert.deepEqual(srv.placesBody(rec, NOW), { frei: null }, JSON.stringify(rec));
  for (const [v, want] of [[0, 0], [100000, 100000], [100001, undefined], [-1, undefined], [2.5, undefined], ["5", undefined], [NaN, undefined], [Infinity, undefined], [null, undefined], [true, undefined]])
    assert.equal(srv.cleanMembers(v), want, String(v));
});

test("Zugang rein: Token mindestens 32 Zeichen, nur Authorization Bearer mit genau diesem Wert", () => {
  assert.equal(srv.tokenReady(""), false); assert.equal(srv.tokenReady("x".repeat(31)), false); assert.equal(srv.tokenReady("x".repeat(32)), true);
  assert.equal(srv.tokenReady(undefined), false); assert.equal(srv.tokenReady(12345678901234567890123456789012), false);
  assert.equal(srv.bearerOk("Bearer " + TOKEN, TOKEN), true);
  assert.equal(srv.bearerOk("Bearer   " + TOKEN, TOKEN), true);
  /* Auch kein Anfang des Tokens: ein Zeichen kürzer, die ersten 32 Zeichen, nur das erste Zeichen */
  assert.ok(TOKEN.length > 33, "Token im Test länger als 32 Zeichen, damit die ersten 32 ein echter Anfang sind");
  for (const h of ["", null, undefined, TOKEN, "Bearer", "Bearer " + TOKEN + "x", "Bearer " + TOKEN.slice(1), "Bearer " + TOKEN.slice(0, -1), "Bearer " + TOKEN.slice(0, 32),
    "Bearer " + TOKEN.slice(0, 1), "Basic " + TOKEN, "Bearer " + TOKEN + " extra", "bearer " + TOKEN])
    assert.equal(srv.bearerOk(h, TOKEN), false, String(h));
  assert.equal(srv.bearerOk("Bearer kurz", "kurz"), false, "ohne eingerichteten Token nie");
  assert.equal(srv.bearerOk("Bearer " + "x".repeat(31), "x".repeat(31)), false);
});

let ipN = 0;
const nextIp = () => `203.0.113.${++ipN}`;
const call = (method, path, { body, headers = {}, ip = "198.51.100.7" } = {}) =>
  plaetze(new Request("https://skill-studios.com" + path, { method, headers: { "x-nf-client-connection-ip": ip, ...headers }, ...(body === undefined ? {} : { body: typeof body === "string" ? body : JSON.stringify(body) }) }));
const report29 = (body, { auth = "Bearer " + TOKEN, ip, type = "application/json", site } = {}) =>
  call("POST", "/api/skilltool2/gym29", { body, ip, headers: { ...(type ? { "Content-Type": type } : {}), ...(auth ? { Authorization: auth } : {}), ...(site ? { "Sec-Fetch-Site": site } : {}) } });
const read29 = () => call("GET", "/api/gym29-plaetze");

test("Zähler GET: ohne Wert aus, höchstens 60 Sekunden zwischengespeichert, Speicher gestört ohne Zwischenspeicher", async () => {
  await blobs.getStore({ name: "gym29" }).delete("plaetze");
  let r = await read29();
  assert.equal(r.status, 200); assert.deepEqual(await r.json(), { frei: null });
  assert.equal(r.headers.get("cache-control"), "public, max-age=60");
  r = await call("GET", "/api/gym29-plaetze/");
  assert.equal(r.status, 200, "Schrägstrich am Ende egal");
  globalThis.__blobsDown = true;
  try { r = await read29(); } finally { globalThis.__blobsDown = false; }
  assert.equal(r.status, 200); assert.deepEqual(await r.json(), { frei: null });
  assert.equal(r.headers.get("cache-control"), "no-store");
  assert.equal((await call("POST", "/api/gym29-plaetze", { body: {} })).status, 405);
  assert.equal((await call("GET", "/api/skilltool2/gym29")).status, 405);
  assert.equal((await call("GET", "/api/skilltool2/andere")).status, 404);
});

test("Zähler POST: ohne Variable 503, ohne oder mit falschem Token 401, nur JSON, nicht von fremden Seiten", async () => {
  delete process.env.SKILLTOOL2_API_TOKEN;
  assert.equal((await report29({ mitglieder: 1 }, { ip: nextIp() })).status, 503, "ohne Variable");
  process.env.SKILLTOOL2_API_TOKEN = "x".repeat(31);
  assert.equal((await report29({ mitglieder: 1 }, { auth: "Bearer " + "x".repeat(31), ip: nextIp() })).status, 503, "zu kurzer Token gilt als nicht eingerichtet");
  process.env.SKILLTOOL2_API_TOKEN = TOKEN;
  const ip = nextIp();
  let r = await report29({ mitglieder: 1 }, { auth: "", ip });
  assert.equal(r.status, 401, "ohne Token"); assert.deepEqual(await r.json(), { error: "Nicht angemeldet" });
  assert.equal((await report29({ mitglieder: 1 }, { auth: "Bearer falsch-falsch-falsch-falsch-falsch-00", ip })).status, 401, "falscher Token");
  r = await report29({ mitglieder: 1 }, { auth: "Bearer " + TOKEN.slice(0, 32), ip });
  assert.equal(r.status, 401, "Anfang des Tokens (32 Zeichen)"); assert.deepEqual(await r.json(), { error: "Nicht angemeldet" });
  assert.equal((await report29({ mitglieder: 1 }, { type: "text/plain", ip })).status, 415);
  assert.equal((await report29({ mitglieder: 1 }, { type: "application/x-www-form-urlencoded", ip })).status, 415);
  assert.equal((await report29({ mitglieder: 1 }, { type: "", ip })).status, 415);
  assert.equal((await report29({ mitglieder: 1 }, { site: "cross-site", ip })).status, 403);
  assert.equal(await store.getGym29Count(), null, "nichts gespeichert");
});

test("Zähler POST mit Token: speichert Zahl und Zeitpunkt, GET zeigt freie Plätze, nie unter 0, 0 heißt ausverkauft", async () => {
  process.env.SKILLTOOL2_API_TOKEN = TOKEN;
  const ip = nextIp();
  let r = await report29({ mitglieder: 120 }, { ip, type: "application/json; charset=utf-8", site: "same-origin" });
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.ok, true); assert.equal(j.frei, 380); assert.equal(j.gesamt, 500);
  assert.ok(Math.abs(Date.parse(j.stand) - Date.now()) < 60000, "Zeitpunkt der Meldung");
  const saved = await blobs.getStore({ name: "gym29" }).get("plaetze", { type: "json" });
  assert.deepEqual(Object.keys(saved).sort(), ["at", "mitglieder"], "nur Zahl und Zeitpunkt, keine Personendaten");
  assert.equal(saved.mitglieder, 120);
  let g = await (await read29()).json();
  assert.deepEqual([g.frei, g.gesamt, g.stand], [380, 500, j.stand]);
  r = await report29({ mitglieder: 650 }, { ip });
  assert.equal((await r.json()).frei, 0);
  assert.equal((await (await read29()).json()).frei, 0, "nie unter 0");
  await report29({ mitglieder: 500 }, { ip });
  g = await (await read29()).json();
  assert.equal(g.frei, 0);
  assert.equal(gym29.freePlaces(g, offers.GYM29.places), 0, "die Seite bekommt 0 und zeigt keinen Kauf mehr");
  /* Ungültige Meldungen ändern nichts */
  for (const body of [{ mitglieder: "120" }, { mitglieder: -1 }, { mitglieder: 1.5 }, { mitglieder: 100001 }, {}, [], [120], "kein json", { mitglieder: null }])
    assert.equal((await report29(body, { ip })).status, 400, JSON.stringify(body));
  assert.equal((await blobs.getStore({ name: "gym29" }).get("plaetze", { type: "json" })).mitglieder, 500);
  r = await report29({ mitglieder: 0 }, { ip });
  assert.equal((await r.json()).frei, 500, "0 Mitglieder ist eine gültige Meldung");
});

test("Zähler: Wert älter als 8 Tage oder unlesbar schaltet den Zähler aus", async () => {
  await store.saveGym29Count({ mitglieder: 10, at: new Date(Date.now() - 9 * DAY).toISOString() });
  assert.deepEqual(await (await read29()).json(), { frei: null });
  await store.saveGym29Count({ mitglieder: 10, at: new Date(Date.now() - 7 * DAY).toISOString() });
  assert.equal((await (await read29()).json()).frei, 490);
  await blobs.getStore({ name: "gym29" }).setJSON("plaetze", { mitglieder: "viele", at: new Date().toISOString() });
  assert.deepEqual(await (await read29()).json(), { frei: null });
});

test("Bremse: 10 Fehlversuche je Anschluss und Stunde, danach 429 ohne Vergleich auch mit richtigem Token, ein richtiger Token belegt keinen Platz", async () => {
  process.env.SKILLTOOL2_API_TOKEN = TOKEN;
  const ip = nextIp(), other = nextIp();
  let c0 = compares;
  for (let i = 1; i <= 9; i++) assert.equal((await report29({ mitglieder: 1 }, { auth: "Bearer falsch-" + i, ip })).status, 401, "Fehlversuch " + i);
  assert.equal(compares - c0, 9, "jeder Fehlversuch mit Platz wird verglichen");
  for (let i = 0; i < 5; i++) assert.equal((await report29({ mitglieder: 2 }, { ip })).status, 200, "richtiger Token zählt nicht mit");
  assert.equal((await report29({ mitglieder: 1 }, { auth: "", ip })).status, 401, "Fehlversuch 10, auch ohne Token");
  c0 = compares;
  assert.equal((await report29({ mitglieder: 1 }, { auth: "Bearer falsch-11", ip })).status, 429, "Fehlversuch 11");
  const blocked = await report29({ mitglieder: 3 }, { ip });
  assert.equal(blocked.status, 429, "gesperrt auch mit richtigem Token, ohne zu verraten, dass er stimmt");
  assert.equal(compares, c0, "an der Grenze wird nicht mehr verglichen, weder der falsche noch der richtige Token");
  assert.equal(JSON.stringify(await blocked.json()).includes("ok"), false);
  assert.equal((await blobs.getStore({ name: "gym29" }).get("plaetze", { type: "json" })).mitglieder, 2, "gesperrte Meldung nicht gespeichert");
  assert.equal((await report29({ mitglieder: 4 }, { ip: other })).status, 200, "anderer Anschluss nicht betroffen");
  /* Viele richtige Meldungen hintereinander bleiben erlaubt */
  const fresh = nextIp();
  for (let i = 0; i < 12; i++) assert.equal((await report29({ mitglieder: 10 + i }, { ip: fresh })).status, 200, "Meldung " + (i + 1));
  /* Bremse liegt im Speicher (ratelimit), Schlüssel ohne IP im Klartext */
  const keys = (await blobs.getStore({ name: "ratelimit" }).list({ prefix: "gym29fail/" })).blobs.map(b => b.key);
  assert.ok(keys.length >= 2, keys.join(","));
  assert.ok(keys.every(k => !k.includes("203.0.113")), "IP nur gehasht");
});

test("Bremse bei gleichzeitigen Anfragen: je Anschluss höchstens 10 falsche Token verglichen, ein richtiger Token nur mit freiem Platz", async () => {
  process.env.SKILLTOOL2_API_TOKEN = TOKEN;
  const right = "Bearer " + TOKEN;
  /* Speicher mit Wartezeit: gleichzeitige Anfragen lesen denselben Stand und schreiben bedingt, wie Netlify Blobs */
  globalThis.__blobsLatency = 15;
  try {
    /* Welle aus 30 falschen und einem richtigen Token vom selben Anschluss, der richtige vorn, in der Mitte und hinten */
    for (const pos of [0, 15, 30]) {
      const ip = nextIp();
      const before = (await blobs.getStore({ name: "gym29" }).get("plaetze", { type: "json" }))?.mitglieder;
      const auths = Array.from({ length: 30 }, (_, i) => `Bearer falsch-${pos}-${i}-` + "x".repeat(32));
      auths.splice(pos, 0, right);
      const c0 = compares;
      const res = await Promise.all(auths.map((auth, i) => report29({ mitglieder: 700 + i }, { auth, ip }).then(r => ({ auth, i, status: r.status }))));
      const checked = compares - c0;
      const wrong = res.filter(r => r.auth !== right), mine = res.find(r => r.auth === right);
      const n401 = wrong.filter(r => r.status === 401).length, n200 = mine.status === 200 ? 1 : 0;
      assert.ok(wrong.every(r => [401, 429, 503].includes(r.status)), "falsche Token: " + wrong.map(r => r.status).join(","));
      assert.ok([200, 429, 503].includes(mine.status), "richtiger Token: " + mine.status);
      assert.ok(n401 <= 10, `höchstens 10 Fehlversuche verglichen und beantwortet, 401: ${n401} (Position ${pos})`);
      assert.ok(checked <= 11, `höchstens 10 falsche und der richtige Token verglichen, verglichen: ${checked} (Position ${pos})`);
      assert.equal(checked, n401 + n200, "verglichen wird nur mit Platz in der Bremse, jeder Vergleich endet mit 401 oder 200");
      const after = (await blobs.getStore({ name: "gym29" }).get("plaetze", { type: "json" }))?.mitglieder;
      assert.equal(after, n200 ? 700 + mine.i : before, "gespeichert nur die Meldung mit richtigem Token und Platz");
      /* Danach nacheinander: zusammen mit der Welle höchstens 10 Fehlversuche, dann 429 ohne Vergleich, auch mit richtigem Token */
      let more = 0, status = 401;
      for (let k = 0; k < 12 && status === 401; k++) { status = (await report29({ mitglieder: 1 }, { auth: `Bearer danach-${k}-` + "y".repeat(32), ip })).status; if (status === 401) more++; }
      assert.equal(status, 429, "Grenze erreicht");
      assert.ok(n401 + more <= 10, `in der Stunde höchstens 10 Fehlversuche, ${n401} + ${more}`);
      const c1 = compares;
      assert.equal((await report29({ mitglieder: 2 }, { auth: right, ip })).status, 429, "richtiger Token an der Grenze");
      assert.equal(compares, c1, "an der Grenze kein Vergleich");
    }
  } finally { globalThis.__blobsLatency = 0; }
  /* Mehrere richtige Meldungen gleichzeitig füllen die Bremse nicht: jede gibt ihren Platz wieder frei */
  globalThis.__blobsLatency = 5;
  try {
    const ip = nextIp();
    const res = await Promise.all(Array.from({ length: 5 }, (_, i) => report29({ mitglieder: 20 + i }, { ip })));
    assert.deepEqual(res.map(r => r.status), [200, 200, 200, 200, 200]);
    for (let i = 1; i <= 10; i++) assert.equal((await report29({ mitglieder: 1 }, { auth: "Bearer falsch-" + i, ip })).status, 401, "danach alle 10 Fehlversuche frei, " + i);
  } finally { globalThis.__blobsLatency = 0; }
});

test("Zähler POST bei gestörtem Speicher: 503, ohne Platz in der Bremse kein Vergleich, nichts halb gespeichert", async () => {
  process.env.SKILLTOOL2_API_TOKEN = TOKEN;
  const c0 = compares;
  globalThis.__blobsDown = true;
  try {
    assert.equal((await report29({ mitglieder: 5 }, { ip: nextIp() })).status, 503, "richtiger Token, Bremse nicht lesbar");
    assert.equal((await report29({ mitglieder: 5 }, { auth: "Bearer falsch", ip: nextIp() })).status, 503, "falscher Token, Bremse nicht lesbar");
  } finally { globalThis.__blobsDown = false; }
  globalThis.__blobsWriteDown = "ratelimit";
  try {
    assert.equal((await report29({ mitglieder: 5 }, { ip: nextIp() })).status, 503, "richtiger Token, Bremse nicht schreibbar");
    assert.equal((await report29({ mitglieder: 5 }, { auth: "Bearer falsch", ip: nextIp() })).status, 503, "falscher Token, Bremse nicht schreibbar");
  } finally { globalThis.__blobsWriteDown = false; }
  assert.equal(compares, c0, "Speicher gestört: kein Vergleich");
  const before = (await blobs.getStore({ name: "gym29" }).get("plaetze", { type: "json" }))?.mitglieder;
  /* Nur das Speichern der Zahl gestört: Bremse und Vergleich laufen, die Meldung bekommt 503 und ändert nichts */
  globalThis.__blobsWriteDown = "gym29";
  try { assert.equal((await report29({ mitglieder: 77 }, { ip: nextIp() })).status, 503, "Speichern gestört"); }
  finally { globalThis.__blobsWriteDown = false; }
  assert.equal(compares, c0 + 1);
  assert.equal((await blobs.getStore({ name: "gym29" }).get("plaetze", { type: "json" }))?.mitglieder, before);
  delete process.env.SKILLTOOL2_API_TOKEN;
});

/* ---------- Server wie ein Tarif ---------- */
const person = { firstName: "Mara", lastName: "Beispiel", email: "mara.beispiel@example.org", phone: "0170 1234567" };
const tok = n => ("gymneunundzwanzig" + n).padEnd(24, "x");
const post = (body, ip = "198.51.100.20") => checkoutLead(new Request("https://skill-studios.com/api/checkout-lead", { method: "POST", headers: { "Content-Type": "application/json", "user-agent": "node-test", "x-nf-client-connection-ip": ip }, body: JSON.stringify(body) }));
const reset = () => { meta.length = 0; mails.length = 0; };

test("Tarif-Hilfen auf dem Server: /gym29 ist GYM 29, Name GYM 29, Formular /gym29, keine Kurse, kein Altfall", () => {
  const g = tarife.tariffOfPath("/gym29");
  assert.equal(g?.name, "GYM 29"); assert.equal(g?.key, "gym29");
  assert.equal(tarife.tariffOfPath("/GYM29/")?.name, "GYM 29");
  for (const p of ["/gym29/danke", "/gym29x", "/gym", "/mitgliedschaft/gym29", " /gym 29"]) assert.equal(tarife.tariffOfPath(p)?.name === "GYM 29", false, p);
  assert.equal(tarife.tariffOfLead({ path: "/mitgliedschaft/gym", page: "/gym29" })?.name, "GYM 29", "Seite beim Abschluss zählt");
  assert.equal(tarife.knownTariff(" gym 29 ")?.name, "GYM 29");
  assert.equal(tarife.knownTariff("GYM29"), null);
  assert.equal(tarife.formPathOf(g), "/gym29");
  assert.equal(tarife.tariffFormPath(g, 12), "/gym29", "nur monatlich, nie ?laufzeit=12");
  assert.equal(tarife.hasCourses(g), false); assert.equal(tarife.isLegacy(g), false); assert.equal(tarife.isGym29(g), true);
  assert.deepEqual(tarife.TARIFFS.map(t => t.key), ["gym", "skill"], "keine Karte und kein Tarif-Formular für GYM 29");
  assert.equal(offers.tariffOrLegacyByName("GYM 29"), null, "/mitgliedschaft/danke und das iPad kennen GYM 29 nicht als Tarif");
  assert.deepEqual([...offers.GYM29.items], [...offers.tariffByKey("gym").items], "Inhalt wie GYM");
  assert.deepEqual([...offers.GYM29.terms], ["m1"]);
});

test("checkout-lead Schritt 1 auf /gym29: Kampagne, Angebot, Seite und Pfad GYM 29, Preis nur aus dem rate-bundle", async () => {
  reset();
  let r = await post({ token: tok(1), path: "/gym29", offer: "GYM 29", value: 31.5, months: 1, utm: "meta / paid / gym29 · Instagram · Einstieg /gym29", ...person });
  assert.equal(r.status, 200);
  let l = await store.getCheckoutLead(tok(1));
  assert.deepEqual([l.campaign, l.offer, l.path, l.page, l.price, l.months], ["GYM 29", "GYM 29", "/gym29", "/gym29", 31.5, 1]);
  assert.equal(l.utm, "meta / paid / gym29 · Instagram · Einstieg /gym29");
  /* Erinnerungslink: GET liefert die Kampagne */
  const g = await (await checkoutLead(new Request(`https://skill-studios.com/api/checkout-lead?token=${tok(1)}`))).json();
  assert.equal(g.campaign, "GYM 29"); assert.equal(g.months, 1);
  /* Groß und klein egal, fremder Name aus dem Browser zählt nicht, ohne Preis kein Ersatzpreis */
  await post({ token: tok(2), path: "/GYM29/", offer: "GYM", months: 1, ...person });
  l = await store.getCheckoutLead(tok(2));
  assert.deepEqual([l.campaign, l.offer, l.path, l.page, l.price], ["GYM 29", "GYM 29", "/gym29", "/gym29", undefined]);
  /* Der Name GYM 29 allein macht keinen GYM-29-Datensatz, die Seite entscheidet */
  await post({ token: tok(3), path: "/mitgliedschaft/gym", offer: "GYM 29", value: 37, months: 1, ...person });
  l = await store.getCheckoutLead(tok(3));
  assert.deepEqual([l.campaign, l.offer, l.path], ["GYM", "GYM", "/mitgliedschaft/gym"]);
  assert.equal(mails.length, 0, "Schritt 1 schickt keine Mail");
});

test("checkout-lead Abschluss /gym29 mit Zustimmung: Mail Neuer Vertrag mit GYM 29, Meta einmal mit content_name GYM 29 und pseudonymer Kennung", async () => {
  reset();
  await post({ token: tok(4), path: "/gym29", offer: "GYM 29", value: 31.5, months: 1, utm: "google / cpc / gym29 · Google-Anzeige · Einstieg /gym29", ...person });
  let r = await post({ token: tok(4), done: true, contractId: "T-2904", value: 31.5, path: "/gym29", offer: "GYM 29", months: 1, consent: "accepted", sourceUrl: "https://skill-studios.com/gym29" });
  assert.equal(r.status, 200); assert.equal((await r.json()).capi, true);
  const l = await store.getCheckoutLead(tok(4));
  assert.deepEqual([l.done, l.contractId, l.campaign, l.offer, l.page, l.price], [true, "T-2904", "GYM 29", "GYM 29", "/gym29", 31.5]);
  assert.equal(l.capi.sent, true);
  assert.equal(mails.length, 1, "nur die Teammail, die Willkommensmail braucht den Magicline-Schlüssel");
  assert.equal(mails[0].subject, "Neuer Vertrag: Mara Beispiel — GYM 29");
  const body = text(mails[0].html);
  assert.match(body, /Tarif GYM 29/); assert.match(body, /Laufzeit Monatlich kündbar/); assert.match(body, /Preis 31,50 € alle 4 Wochen/); assert.doesNotMatch(body, /im Monat/);
  assert.match(body, /Quelle google \/ cpc \/ gym29 · Google-Anzeige · Einstieg \/gym29/); assert.match(body, /Cookies zugestimmt/);
  assert.equal(meta.length, 1);
  const ev = meta[0].data[0];
  assert.equal(ev.event_name, "Purchase"); assert.equal(ev.custom_data.content_name, "GYM 29");
  assert.equal(ev.custom_data.value, 31.5); assert.equal(ev.custom_data.currency, "EUR");
  assert.equal(ev.event_id, kennung(tok(4)), "Kennung aus dem Checkout-Schlüssel wie purchaseId im Browser");
  const sent = JSON.stringify(meta[0]);
  assert.ok(!sent.includes("T-2904"), "Vertragsnummer nicht an Meta"); assert.ok(!sent.includes(tok(4)), "Checkout-Schlüssel nicht im Klartext");
  /* Zweiter Abschluss-Aufruf: keine zweite Meldung, keine zweite Mail */
  r = await post({ token: tok(4), done: true, contractId: "T-2904", value: 31.5, path: "/gym29", offer: "GYM 29", months: 1, consent: "accepted" });
  assert.equal(meta.length, 1); assert.equal(mails.length, 1);
});

test("checkout-lead Abschluss /gym29 ohne Zustimmung oder ohne Preis: Vertrag und Teammail ja, Meta nie, kein Ersatzpreis", async () => {
  reset();
  await post({ token: tok(5), path: "/gym29", offer: "GYM 29", value: 31.5, months: 1, ...person });
  await post({ token: tok(5), done: true, contractId: "T-2905", value: 31.5, path: "/gym29", offer: "GYM 29", months: 1, consent: "denied" });
  let l = await store.getCheckoutLead(tok(5));
  assert.equal(meta.length, 0); assert.equal(l.capi.sent, false); assert.equal(l.capi.note, "keine Cookie-Zustimmung");
  assert.match(text(mails[0].html), /Cookies abgelehnt \(Server meldet den Kauf nicht an Meta\)/);
  reset();
  await post({ token: tok(6), path: "/gym29", offer: "GYM 29", months: 1, ...person });
  await post({ token: tok(6), done: true, contractId: "T-2906", path: "/gym29", offer: "GYM 29", months: 1, consent: "accepted" });
  l = await store.getCheckoutLead(tok(6));
  assert.equal(meta.length, 0, "ohne Preis aus dem rate-bundle kein Purchase"); assert.equal(l.capi.note, "kein Preis aus dem rate-bundle");
  const body = text(mails[0].html);
  assert.match(body, /Tarif GYM 29/); assert.match(body, /Preis nicht übermittelt/);
  assert.doesNotMatch(body, /\d\s?€/, "kein Betrag ohne Preis");
});

test("Erinnerung GYM 29: Name, Inhalt wie GYM, Preis aus Schritt 1, Link zurück auf /gym29, nie ein beendetes Angebot", () => {
  const r = notify.reminderHtml({ token: tok(7), campaign: "GYM 29", path: "/gym29", page: "/gym29", firstName: "Mara", price: 31.5, months: 1 });
  const body = text(r.html);
  assert.equal(r.subject, "Mara, deine Mitgliedschaft GYM 29 ist noch offen");
  assert.match(r.html, new RegExp(`https://skill-studios\\.com/gym29\\?resume=${tok(7)}"`));
  assert.match(body, /31,50 € alle 4 Wochen/); assert.match(body, /Du trainierst allein\./); assert.match(body, /Gym, Dusche, Getränke, Handtuch\./);
  assert.match(body, /Monatlich kündbar\./);
  assert.doesNotMatch(body, /Kurs|Class|im Monat|Aufnahmegebühr|Black Week|Gym Only|nur bis/);
  assert.doesNotMatch(r.html, /\/mitgliedschaft\/gym|\/mitgliedschaft\?/);
  const noPrice = notify.reminderHtml({ token: tok(7), campaign: "GYM 29", path: "/gym29", firstName: "Mara", months: 1 });
  assert.doesNotMatch(text(noPrice.html), /€/, "ohne Preis im Datensatz kein Betrag");
  /* Datensatz mit 12 Monaten (gibt es für GYM 29 nicht): monatlich und ohne den Preis */
  const m12 = notify.reminderHtml({ token: tok(7), campaign: "GYM 29", path: "/gym29", firstName: "Mara", price: 31.5, months: 12 });
  assert.doesNotMatch(text(m12.html), /12 Monate|€/);
  assert.match(m12.html, new RegExp(`/gym29\\?resume=${tok(7)}"`));
  for (const d of ["2026-12-15", "2027-01-31", "2027-06-01"]) assert.equal(reminderMod.reminderEnded({ campaign: "GYM 29", path: "/gym29" }, d), false, d);
});

test("checkout-reminder: offener Abschluss auf /gym29 bekommt nach 10 Minuten die Erinnerung mit Link auf /gym29", async () => {
  reset();
  const created = new Date().toISOString();
  await store.saveCheckoutLead({ token: tok(8), campaign: "GYM 29", path: "/gym29", page: "/gym29", offer: "GYM 29", price: 31.5, months: 1, ...person, createdAt: created, done: false });
  const real = Date.now, at = Date.parse(created) + 20 * 60 * 1000;
  Date.now = () => at;
  try { await reminderMod.default(); } finally { Date.now = real; }
  const mine = mails.filter(m => m.html.includes(tok(8)));
  assert.equal(mine.length, 1);
  assert.equal(mine[0].subject, "Mara, deine Mitgliedschaft GYM 29 ist noch offen");
  assert.match(mine[0].html, new RegExp(`/gym29\\?resume=${tok(8)}"`));
  const l = await store.getCheckoutLead(tok(8));
  assert.ok(l.mailedAt); assert.equal(l.linkV, 2);
});

test("Willkommensmail GYM 29: Inhalt wie GYM, ohne Satz zu Kursen und ohne Link zum Probetraining, Scan-Termin mit Trainingsplan", () => {
  const base = { firstName: "Mara", email: "mara.beispiel@example.org", contractId: "T-2901", startDate: "2026-12-16" };
  const m = welcome.welcomeMail({ ...base, offerName: "GYM 29", price: 31.5, months: 1 }, { attachedDocs: 2, onboarding: {} });
  assert.equal(m.subject, "Willkommen bei SKILL CGN, Mara. Deine Mitgliedschaft GYM 29");
  for (const t of [m.text, text(m.html)]) {
    assert.match(t, /GYM 29, 31,50 € alle 4 Wochen, monatlich kündbar\. Vertrag T-2901/);
    assert.doesNotMatch(t, /im Monat/, "GYM 29 nie im Monat");
    assert.match(t, /Das ist in GYM 29 drin/);
    assert.match(t, /Gym, Dusche, Getränke, Handtuch\./); assert.match(t, /Körperscan und Trainingsplan zum Start\./);
    assert.match(t, /Scan-Termin/);
    assert.doesNotMatch(t, /Kurs|Class/i, "kein Satz über Kurse");
    assert.doesNotMatch(t, /Check-up|Gespräch|Personal Training|Aufnahmegebühr|geschenkt/);
  }
  assert.doesNotMatch(m.html + m.text, /probetraining/i, "kein Link zum Probetraining");
  assert.match(m.html, /https:\/\/skill-studios\.com\/onboarding"/, "ohne Google-Anbindung die offene Terminwahl");
  const booked = welcome.welcomeMail({ ...base, offerName: "GYM 29", price: 31.5, months: 1 }, { attachedDocs: 0, onboarding: { url: "https://skill-studios.com/onboarding?t=platzhalter" } });
  assert.match(booked.html, new RegExp(encodeURIComponent("Hi, ich habe gerade GYM 29 gebucht, wann passt der Scan?").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.doesNotMatch(booked.html + booked.text, /probetraining/i);
});

/* ---------- Tagesbericht ---------- */
const R = (n, o) => ({ token: tok("r" + n), campaign: "GYM", path: "/mitgliedschaft/gym", page: "/mitgliedschaft/gym", offer: "GYM", months: 1, firstName: "Lena" + n, lastName: "Muster",
  email: `lena${n}@example.org`, phone: "0170", createdAt: "2026-12-15T10:00:00.000Z", ...o });
const g29 = [
  R(1, { campaign: "GYM 29", path: "/gym29", page: "/gym29", offer: "GYM 29", price: 31.5, createdAt: "2026-12-15T09:00:00.000Z", done: true, contractId: "G29-1", doneAt: "2026-12-15T09:20:00.000Z", utm: "meta / paid / gym29 · Instagram · Einstieg /gym29" }),
  R(2, { campaign: "GYM 29", path: "/gym29", page: "/gym29", offer: "GYM 29", createdAt: "2026-12-15T11:00:00.000Z", utm: "chatgpt / paid / gym29 · Referrer chatgpt.com · Einstieg /gym29" }),
];
const others = [
  R(3, { price: 37 }),
  R(4, { campaign: "SKILL", path: "/mitgliedschaft/skill", page: "/mitgliedschaft/skill", offer: "SKILL", price: 75, months: 12, done: true, contractId: "SK-4", doneAt: "2026-12-15T12:00:00.000Z" }),
];

test("Tagesbericht: eigener Block und eigene Zeile GYM 29 zwischen GYM und SKILL, sobald es Formulare gibt", () => {
  const r = report.buildSalesReport([...g29, ...others], new Date("2026-12-16T07:00:00.000Z"));
  assert.equal(r.day, "2026-12-15");
  assert.deepEqual(r.summary.blocks, ["GYM", "GYM 29", "SKILL"]);
  const h2 = ["GYM", "GYM 29", "SKILL"].map(n => r.html.indexOf(`>${n}</h2>`));
  assert.ok(h2.every((v, i) => v > 0 && (i === 0 || v > h2[i - 1])), "Blöcke in der Reihenfolge GYM, GYM 29, SKILL");
  const total = r.summary.campaigns.find(c => c.campaign === "GYM 29").total;
  assert.deepEqual([total.starts, total.contracts], [2, 1]);
  const since = r.html.slice(r.html.lastIndexOf("Summe seit Start"));
  const rows = ["GYM", "GYM 29", "SKILL"].map(n => since.indexOf(`>${n}</td>`));
  assert.ok(rows.every((v, i) => v > 0 && (i === 0 || v > rows[i - 1])), "Zeilen in der Summe seit Start: GYM, GYM 29, SKILL");
  assert.match(since, /<td[^>]*>GYM 29<\/td><td[^>]*>2<\/td><td[^>]*>1<\/td>/);
  assert.ok(r.contractsYesterday.some(c => c.campaign === "GYM 29" && c.contractId === "G29-1"));
  /* Quellen im Block GYM 29 (ohne Einstieg), je Quelle Formulare und Verträge */
  const block = r.html.slice(r.html.indexOf(">GYM 29</h2>"), r.html.indexOf(">SKILL</h2>"));
  assert.match(block, /<td[^>]*>meta \/ paid \/ gym29 · Instagram<\/td><td[^>]*>1<\/td><td[^>]*>1<\/td>/);
  assert.match(block, /<td[^>]*>chatgpt \/ paid \/ gym29 · Referrer chatgpt\.com<\/td><td[^>]*>1<\/td><td[^>]*>0<\/td>/);
  assert.match(r.html, /GYM 29, Vertrag G29-1, SEPA<br><span[^>]*>meta \/ paid \/ gym29 · Instagram · Einstieg \/gym29/, "Verträge gestern mit Quelle");
  assert.match(r.subject, /2 Verträge, 4 Formulare gestartet/);
  assert.equal(report.campaignOf({ campaign: "START 39", page: "/gym29" }), "GYM 29", "die Seite entscheidet");
  assert.equal(report.campaignOf({ campaign: "GYM 29", path: "/gym29" }), "GYM 29");
  /* Die Zählung behält GYM 29, auch wenn die Datensätze später gelöscht sind */
  const later = report.buildSalesReport(others, new Date("2027-01-20T07:00:00.000Z"), { ledger: JSON.parse(JSON.stringify(r.ledger)) });
  assert.equal(later.summary.campaigns.find(c => c.campaign === "GYM 29").total.contracts, 1);
});

test("Tagesbericht ohne Formular auf /gym29: kein Block und keine Zeile GYM 29", () => {
  const r = report.buildSalesReport(others, new Date("2026-12-16T07:00:00.000Z"));
  assert.deepEqual(r.summary.blocks, ["GYM", "SKILL"]);
  assert.doesNotMatch(r.html + r.text, /GYM 29/);
  assert.equal(report.ownBlock("GYM 29", "2026-12-15", undefined), false);
  assert.equal(report.ownBlock("GYM 29", "2026-12-15", { total: { starts: 1 }, yesterday: { starts: 0, contracts: 0 } }), true);
});

/* ---------- Quelle des Besuchs: utm_source meta, google und chatgpt, Referrer nur als Host ---------- */
const S = (search, referrer = "", withContent = false, pathname = "/gym29") => sourceFrom({ search, referrer, pathname, host: "skill-studios.com" }, withContent);

test("Quelle: meta, google und chatgpt mit utm_source, utm_medium und utm_campaign, vom Referrer nur der Host, nie Klick-IDs", () => {
  const metaAd = S("?utm_source=meta&utm_medium=paid&utm_campaign=gym29&utm_content=video1&fbclid=IwAR0klickkennung", "https://l.instagram.com/?u=https%3A%2F%2Fskill-studios.com%2Fgym29");
  assert.equal(metaAd, "meta / paid / gym29 · Instagram · Einstieg /gym29");
  assert.equal(S("?utm_source=meta&utm_medium=paid&utm_campaign=gym29", "https://www.instagram.com/p/abc/"), "meta / paid / gym29 · Instagram · Einstieg /gym29", "ohne Klick-ID der Kanal des Referrers");
  const google = S("?utm_source=google&utm_medium=cpc&utm_campaign=gym29&gclid=Cj0KCQklickkennung", "https://www.google.com/");
  assert.equal(google, "google / cpc / gym29 · Google-Anzeige · Einstieg /gym29");
  const chatgpt = S("?utm_source=chatgpt&utm_medium=paid&utm_campaign=gym29", "https://chatgpt.com/c/0123-geheim?x=1");
  assert.equal(chatgpt, "chatgpt / paid / gym29 · Referrer chatgpt.com · Einstieg /gym29");
  for (const s of [metaAd, google, chatgpt]) {
    assert.doesNotMatch(s, /klickkennung|IwAR|Cj0K|geheim|x=1|\/c\/|\?u=|video1/, s);
    assert.ok(s.length <= 160);
  }
  assert.equal(S("", "https://www.facebook.com/skillcgn?ref=feed"), "Facebook · Einstieg /gym29", "nur Referrer");
  assert.equal(S("", "https://chatgpt.com/"), "Referrer chatgpt.com · Einstieg /gym29");
  assert.equal(S("?utm_source=meta&utm_medium=paid&utm_campaign=gym29", "https://skill-studios.com/mitgliedschaft"), "meta / paid / gym29 · Einstieg /gym29", "interner Referrer zählt nicht");
  assert.equal(S("", ""), "direkt · Einstieg /gym29");
  assert.equal(S("", "android-app://com.google.android.gm/"), "E-Mail (Gmail) · Einstieg /gym29");
  assert.doesNotMatch(S("?utm_source=<b>meta</b>&utm_campaign=gym29"), /[<>]/, "keine spitzen Klammern in Mail und Notiz");
  /* Mail Neuer Vertrag auf /gym29 ohne utm_content (StartCheckout), sonst mit */
  assert.equal(S("?utm_source=meta&utm_medium=paid&utm_campaign=gym29&utm_content=video1", "", true), "meta / paid / gym29 / video1 · Einstieg /gym29");
});

/* ---------- Dankeseite, Testmodus, Weiterleitung ---------- */
test("Dankeseite /gym29/danke: nur ein Abschluss von GYM 29 zählt, Messung nur mit Preis, außerhalb des Testmodus und mit Vertragsnummer", async () => {
  /* Dieselbe Regel wie die Seite (onlyGym29 aus src/config/offers.ts), die Seite gibt genau sie an readTariffContract */
  const only = offers.onlyGym29;
  const page = await readFile(new URL("src/pages/Gym29Danke.tsx", ROOT), "utf8");
  assert.match(page, /import \{[^}]*\bonlyGym29\b[^}]*\} from "@\/config\/offers";/);
  assert.match(page, /readTariffContract\([^;]*,\s*onlyGym29\)/);
  assert.equal(only("GYM 29"), offers.GYM29); assert.equal(only(" gym 29 "), offers.GYM29);
  for (const n of ["GYM", "SKILL", "PERFORMANCE", "GYM29", "", null, undefined, 29]) assert.equal(only(n), null, String(n));
  const s = { offer: "GYM 29", cid: "C-2901", price: 31.5, t: "schluessel0000000000000000", name: "Mara", start: "2026-12-16", months: 1 };
  let c = readTariffContract(s, "", "GYM 29", false, only);
  assert.deepEqual([c.tariff, c.cid, c.price, c.months, c.t, c.test, c.measure], ["GYM 29", "C-2901", 31.5, 1, s.t, false, true]);
  c = readTariffContract(s, "C-2901", "GYM 29", false, only);
  assert.equal(c.measure, true, "Adresse nennt dieselbe Vertragsnummer");
  c = readTariffContract(s, "C-9999", "GYM 29", false, only);
  assert.deepEqual([c.cid, c.price, c.t, c.measure], ["C-9999", 0, undefined, false], "älterer Vertrag im selben Tab zählt nicht");
  c = readTariffContract({ ...s, offer: "GYM" }, "", "GYM 29", false, only);
  assert.deepEqual([c.tariff, c.measure], ["GYM 29", false], "ein anderer Tarif ist kein eigener Abschluss hier");
  assert.equal(readTariffContract(s, "", "GYM 29", true, only).measure, false, "Testmodus");
  assert.equal(readTariffContract({ ...s, cid: "TEST" }, "", "GYM 29", false, only).test, true);
  assert.equal(readTariffContract({ ...s, price: 0 }, "", "GYM 29", false, only).measure, false, "ohne Preis keine Messung");
  /* /mitgliedschaft/danke (Standard) kennt GYM 29 nicht */
  c = readTariffContract(s, "", "GYM 29", false);
  assert.deepEqual([c.tariff, c.measure], ["", false]);
});

test("Testmodus: /gym29 und /gym29/danke sind Seiten des Testmodus, nie in Produktion", () => {
  for (const p of ["/gym29", "/gym29/", "/GYM29/danke", "/gym29/danke/"]) assert.equal(isTestModePath(p), true, p);
  for (const p of ["/gym29x", "/gym29/danke/x", "/gym29/weiter", "/", "/gym"]) assert.equal(isTestModePath(p), false, p);
  assert.equal(isTestModePath("/mitgliedschaft/gym"), true, "Tarife bleiben");
  assert.equal(testModeFor("skill-studios.com", "1"), false);
  assert.equal(testModeFor("stellular-lokum-05d42f.netlify.app", "1"), false);
  assert.equal(testModeFor("localhost", "1"), true); assert.equal(testModeFor("localhost", null), false);
  assert.equal(testModeFor("deploy-preview-31--stellular-lokum-05d42f.netlify.app", null), true);
});

const weiterSrc = await readFile(new URL("public/js/weiter.js", ROOT), "utf8");
function weiter({ host, search = "", hash = "", flag = null, session = null, ziel = "/mitgliedschaft", storageThrows = false }) {
  let to = null; const removed = [];
  const get = (k, want, v) => { if (storageThrows) throw new Error("gesperrt"); return k === want ? v : null; };
  vm.runInNewContext(weiterSrc, {
    URLSearchParams,
    document: { currentScript: { getAttribute: n => (n === "data-ziel" ? ziel : null) } },
    location: { hostname: host, search, hash, replace: u => { to = u; } },
    localStorage: { getItem: k => get(k, "skill-testmodus", flag) },
    sessionStorage: { getItem: k => get(k, "skill-gym29-vorschau", session), removeItem: k => removed.push(k) },
  });
  return { to, removed };
}

test("Weiterleitung ohne Angebot (public/js/weiter.js): sofort auf /mitgliedschaft mit Query und Anker, Vorschau nur auf Vorschau-Hosts im Testmodus", () => {
  assert.equal(weiter({ host: "skill-studios.com", search: "?utm_source=meta&utm_campaign=gym29", hash: "#formular" }).to, "/mitgliedschaft?utm_source=meta&utm_campaign=gym29#formular");
  for (const host of ["skill-studios.com", "www.skill-studios.com", "stellular-lokum-05d42f.netlify.app", "andere.netlify.app", "example.org"])
    assert.equal(weiter({ host, search: "?vorschau=1", flag: "1" }).to, "/mitgliedschaft?vorschau=1", "nie eine Vorschau auf " + host);
  assert.equal(weiter({ host: "deploy-preview-31--stellular-lokum-05d42f.netlify.app", search: "?vorschau=1" }).to, null, "Netlify-Vorschau mit ?vorschau=1 bleibt");
  assert.equal(weiter({ host: "zweig--stellular-lokum-05d42f.netlify.app", search: "?vorschau=1" }).to, null);
  assert.equal(weiter({ host: "deploy-preview-31--stellular-lokum-05d42f.netlify.app" }).to, "/mitgliedschaft", "ohne ?vorschau=1 weiter");
  assert.equal(weiter({ host: "localhost", search: "?vorschau=1" }).to, "/mitgliedschaft?vorschau=1", "lokal ohne Testmodus weiter");
  assert.equal(weiter({ host: "localhost", search: "?vorschau=1", flag: "1" }).to, null, "lokal mit Testmodus bleibt");
  assert.equal(weiter({ host: "127.0.0.1", flag: "1", session: "1" }).to, null, "im Tab gemerkt");
  const off = weiter({ host: "localhost", search: "?vorschau=0", flag: "1", session: "1" });
  assert.equal(off.to, "/mitgliedschaft?vorschau=0"); assert.deepEqual(off.removed, ["skill-gym29-vorschau"], "?vorschau=0 beendet die Vorschau");
  assert.equal(weiter({ host: "localhost", search: "?vorschau=1", flag: "1", storageThrows: true }).to, "/mitgliedschaft?vorschau=1", "Speicher gesperrt: weiter");
  assert.equal(weiter({ host: "skill-studios.com", ziel: null }).to, "/mitgliedschaft");
});

/* ---------- Nicht verlinkt, nicht in Sitemap, robots.txt und llms.txt, noindex ---------- */
async function filesIn(dir, re) {
  const out = [];
  for (const e of await readdir(new URL(dir, ROOT), { withFileTypes: true })) {
    const rel = dir + e.name;
    if (e.isDirectory()) out.push(...await filesIn(rel + "/", re));
    else if (re.test(e.name)) out.push(rel);
  }
  return out;
}

test("Kein Link auf /gym29, nicht in Sitemap, robots.txt und llms.txt, Seiten mit noindex, nofollow", async () => {
  for (const f of ["public/sitemap.xml", "public/robots.txt", "public/llms.txt"]) {
    const t = await readFile(new URL(f, ROOT), "utf8");
    assert.doesNotMatch(t, /gym29|gym-29|gym 29/i, f);
  }
  /* Links, Navigation und Weiterleitungen auf /gym29 nur auf den Seiten von GYM 29 selbst */
  const own = new Set(["src/pages/Gym29.tsx", "src/pages/Gym29Danke.tsx"]);
  const link = /(?:\bto|\bhref|navigate|Navigate|location\.(?:href|assign|replace))\s*(?:=|\()\s*\{?\s*["'`]\/gym29\b/;
  const bad = [];
  for (const f of await filesIn("src/", /\.(tsx?|jsx?)$/)) {
    if (own.has(f)) continue;
    const t = await readFile(new URL(f, ROOT), "utf8");
    if (link.test(t)) bad.push(f);
  }
  for (const f of [...await filesIn("public/", /\.(html|js|txt|xml|json)$/), "index.html"]) {
    if (f === "public/js/weiter.js") continue;
    const t = await readFile(new URL(f, ROOT), "utf8");
    if (/["'(=]\/gym29\b/.test(t)) bad.push(f);
  }
  assert.deepEqual(bad, [], "Link auf /gym29 in " + bad.join(", "));
  const routes = await readFile(new URL("src/routes.ts", ROOT), "utf8");
  for (const p of ["/gym29", "/gym29/danke"]) {
    const line = routes.split("\n").find(l => l.includes(`path: "${p}"`));
    assert.ok(line, p + " in src/routes.ts");
    assert.match(line, /robots: "noindex,nofollow"/, p);
    assert.doesNotMatch(line, /priority/, p + " ohne priority, also nicht in der Sitemap");
  }
  /* Kein Preis im Code der neuen Dateien und keine IDs der Black Week */
  const files = ["src/pages/Gym29.tsx", "src/pages/Gym29Danke.tsx", "src/lib/gym29.ts", "src/lib/useGym29.ts", "src/lib/gym29Env.ts", "netlify/functions/lib/gym29.ts", "netlify/functions/gym29-plaetze.mts", "public/js/weiter.js"];
  for (const f of files) {
    const t = await readFile(new URL(f, ROOT), "utf8");
    assert.doesNotMatch(t, /\d\s*(?:€|&nbsp;€|\\u00a0€|Euro\b)/, "kein Betrag im Code: " + f);
    assert.ok(!t.includes(String(BLOCKED.bundleId)) && !t.includes(String(BLOCKED.termId)), "keine IDs der Black Week: " + f);
  }
});
