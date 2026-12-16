/* Meta Conversions API nur mit Cookie-Zustimmung beim Absenden und beim Abschluss: SEPA (Abschluss-Aufruf in checkout-lead.mts, derzeit der
   einzige Live-Weg), Karte und Express (netlify/functions/lib/membership.ts). Karte und Express sind derzeit aus (StartCheckout cardAvailable =
   false, Express nur für die beendeten START 39 und BACK 39), der Test hält die Regel fest, falls einer wieder angeht: Die Wahl beim Absenden
   landet in l.card.consent (checkout-lead.mts Kartenweg, stripe-express.mts), die Wahl beim Abschluss schickt der Browser mit Express "complete",
   und completeMembership meldet den Kauf nur, wenn beide "accepted" sind. Legt der Stripe-Webhook den Vertrag an (Karte), fehlt die Wahl beim
   Abschluss: keine Meldung. Bei SEPA zählt consent im Abschluss-Aufruf, genau "accepted". Ohne Ausnahme, META_CAPI_ALWAYS wirkt nicht. Ältere
   Datensätze ohne Feld: keine Meldung. event_id pseudonym aus dem Checkout-Schlüssel, nie aus der Vertragsnummer.
   Ohne Netz: fetch beantwortet Stripe, Meta und Resend mit Attrappen und schreibt mit, jede andere Adresse wirft. Magicline im Trockenlauf
   (MAGICLINE_DRY_RUN=1, kein Vertrag im echten System). Speicher: Netlify Blobs im Arbeitsspeicher, der wie der echte Dienst jeden Datensatz
   als JSON ablegt. Jedes Lesen liefert eine eigene Kopie, ein vergessenes Speichern der hier geprüften Felder (Vermerk capi, Vertrag,
   Willkommensmail, Wahl) fällt also auf. Die erste Prüfung stellt sicher, dass dieser Ersatz wirklich greift: lib/store.ts fiele sonst still auf
   eine Map zurück, die dieselben Objekte liefert. Willkommensmail: Gespeichert sein muss auch ihr Ergebnis (versandt oder übersprungen), sonst
   schickte checkout-reminder sie später noch einmal. Kontaktdaten an Meta prüft der SEPA-Test auf den genauen Hash nach Metas Regeln (klein
   geschrieben, Telefon mit 49), nicht nur auf das Format, und dass sie auch klein geschrieben nirgends im Klartext stehen. Erfundene
   Testpersonen, Schlüssel sind Platzhalter. Aufruf: npm run test:meta */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
/* event_id an Meta: pseudonyme Kennung aus dem Checkout-Schlüssel (eventIdFor in netlify/functions/lib/meta-capi.ts, im Browser purchaseId) */
const kennung = (raw) => "e_" + createHash("sha256").update("skill-cgn:" + raw).digest("hex").slice(0, 32);
import { register } from "node:module";

const BLOBS = `const stores = new Map(); let n = 0;
export function getStore(opts) {
  const name = typeof opts === "string" ? opts : opts.name; const m = stores.get(name) || new Map(); stores.set(name, m);
  const read = (v, o) => (o && o.type === "json") ? JSON.parse(v.data) : v.data;
  const put = (key, data, o) => { const cur = m.get(key);
    if (o && o.onlyIfNew && cur !== undefined) return { modified: false };
    if (o && o.onlyIfMatch && (!cur || cur.etag !== o.onlyIfMatch)) return { modified: false };
    const etag = "e" + (++n); m.set(key, { data, etag }); return { modified: true, etag }; };
  return {
    async get(key, o) { const v = m.get(key); return v === undefined ? null : read(v, o); },
    async getWithMetadata(key, o) { const v = m.get(key); return v === undefined ? null : { data: read(v, o), etag: v.etag, metadata: {} }; },
    async setJSON(key, value, o) { return put(key, JSON.stringify(value), o); },
    async set(key, value, o) { return put(key, String(value), o); },
    async list(o) { const p = (o && o.prefix) || ""; return { blobs: [...m.keys()].filter(k => k.startsWith(p)).map(key => ({ key, etag: m.get(key).etag })), directories: [] }; },
    async delete(key) { m.delete(key); },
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

const meta = [], mails = [], stripeCalls = [];
const ok = (data) => new Response(JSON.stringify(data), { status: 200, headers: { "Content-Type": "application/json" } });
globalThis.fetch = async (url, init = {}) => {
  const u = String(url), method = init.method || "GET";
  if (u.startsWith("https://graph.facebook.com/")) { meta.push(JSON.parse(init.body)); return ok({ events_received: 1 }); }
  if (u === "https://api.resend.com/emails") { mails.push(JSON.parse(init.body)); return ok({}); }
  if (u.startsWith("https://api.stripe.com/v1/")) {
    const p = u.slice("https://api.stripe.com/v1".length).split("?")[0];
    stripeCalls.push(method + " " + p);
    if (method === "POST" && p === "/customers") return ok({ id: "cus_attrappe" });
    if (method === "POST" && p === "/subscriptions") return ok({ id: "sub_attrappe", status: "incomplete", latest_invoice: { payment_intent: { client_secret: "pi_attrappe_secret", status: "requires_payment_method" } } });
    if (method === "GET" && p === "/subscriptions/sub_attrappe") return ok({ id: "sub_attrappe", status: "active", customer: "cus_attrappe", latest_invoice: { paid: true, payment_intent: { status: "succeeded", amount: 3900 } } });
  }
  throw new Error("Netz im Test gesperrt: " + method + " " + u);
};
process.env.META_CAPI_TOKEN = "platzhalter-nur-fuer-den-test-0000000000";
process.env.STRIPE_SECRET_KEY = "platzhalter-nur-fuer-den-test";
process.env.RESEND_API_KEY = "re_test_nur_lokal";
process.env.MAGICLINE_DRY_RUN = "1";
for (const k of ["META_CAPI_ALWAYS", "META_CAPI_TEST_CODE", "MAGICLINE_OPEN_API_KEY", "STRIPE_PRICE_START39"]) delete process.env[k];

const F = "../netlify/functions/";
const store = await import(F + "lib/store.ts");
const { completeMembership } = await import(F + "lib/membership.ts");
const checkoutLead = (await import(F + "checkout-lead.mts")).default;
const express = (await import(F + "stripe-express.mts")).default;

const person = { firstName: "Mara", lastName: "Beispiel", email: "mara.beispiel@example.org", phone: "0170 1234567" };
const tok = (s) => ("meta" + s).padEnd(24, "x").toLowerCase();
const req = (path, body) => new Request("https://skill-studios.com" + path, { method: "POST", headers: { "Content-Type": "application/json", "user-agent": "node-test" }, body: JSON.stringify(body) });
const reset = () => { meta.length = 0; mails.length = 0; stripeCalls.length = 0; delete process.env.META_CAPI_ALWAYS; };

test("Selbstprüfung: der Blobs-Ersatz greift, jedes Lesen liefert eine eigene Kopie, eine Änderung ohne Speichern bleibt draußen", async () => {
  const t = tok("x0");
  await store.saveCheckoutLead({ token: t, campaign: "SKILL", path: "/mitgliedschaft/skill", ...person, createdAt: new Date().toISOString() });
  const a = await store.getCheckoutLead(t), b = await store.getCheckoutLead(t);
  assert.ok(a && b, "gespeichert und gelesen");
  assert.notEqual(a, b, "zwei Lesevorgänge liefern verschiedene Objekte (sonst liest lib/store.ts aus seiner Map statt aus dem Ersatz)");
  a.done = true;
  assert.equal((await store.getCheckoutLead(t)).done, undefined, "Änderung ohne Speichern landet nicht im Speicher");
});

/* Express: subscribe (Datensatz, Stripe-Kunde, Abo) und complete (Abo bezahlt, Vertrag, Meta) wie im Browser. consent: Wahl beim Absenden,
   abschluss: Wahl beim Abschluss (complete), ohne Angabe dieselbe. */
async function expressKauf(t, consent, ...wahl) {
  const abschluss = wahl.length ? wahl[0] : consent;
  const sub = { action: "subscribe", token: t, offerName: "START 39", months: 1, path: "/start39", ...person, street: "Teststraße", houseNumber: "1", zip: "50667", city: "Köln",
    dob: "1990-05-05", signatureSvgBase64: "PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4=", rateBundleTermId: 4711, startDate: "2027-01-04", price: 39,
    sourceUrl: "https://skill-studios.com/start39", fbp: "fb.1.1700000000000.1111", fbc: "fb.1.1700000000000.ExpressKlick", ...(consent === undefined ? {} : { consent }) };
  let r = await express(req("/api/stripe/express", sub));
  assert.equal(r.status, 200, "subscribe");
  const l = await store.getCheckoutLead(t);
  r = await express(req("/api/stripe/express", { action: "complete", token: t, ...(abschluss === undefined ? {} : { consent: abschluss }) }));
  const j = await r.json();
  assert.equal(j.done, true, "complete legt den Vertrag an (Trockenlauf)");
  return { stored: l.card.consent, lead: await store.getCheckoutLead(t) };
}

test("Express ohne Zustimmung (\"Nur notwendige\"): Vertrag ja, Meta nein, Vermerk im Datensatz", async () => {
  reset();
  const { stored, lead } = await expressKauf(tok("e1"), "denied");
  assert.equal(stored, "denied");
  assert.equal(meta.length, 0, "kein Aufruf an die Meta Conversions API");
  assert.equal(lead.capi.sent, false); assert.equal(lead.capi.note, "keine Cookie-Zustimmung");
  assert.equal(lead.done, true); assert.equal(lead.contractId, "DRY-RUN");
  assert.ok(mails.length >= 1, "Teammail Neuer Vertrag geht trotzdem raus");
  assert.deepEqual(stripeCalls, ["POST /customers", "POST /subscriptions", "GET /subscriptions/sub_attrappe"]);
});

test("Express ohne Angabe (älterer Browser-Stand): gilt als keine Zustimmung", async () => {
  reset();
  const { stored, lead } = await expressKauf(tok("e2"), undefined);
  assert.equal(stored, "denied");
  assert.equal(meta.length, 0); assert.equal(lead.capi.note, "keine Cookie-Zustimmung");
});

test("Express mit fremdem Wert: gilt als keine Zustimmung", async () => {
  reset();
  const { stored } = await expressKauf(tok("e3"), "yes");
  assert.equal(stored, "denied"); assert.equal(meta.length, 0);
});

test("Express mit Zustimmung beim Absenden und beim Abschluss: genau ein Purchase an Meta, event_id aus dem Checkout-Schlüssel (pseudonym), Wert 39", async () => {
  reset();
  const { stored, lead } = await expressKauf(tok("e4"), "accepted");
  assert.equal(stored, "accepted");
  assert.equal(meta.length, 1);
  const ev = meta[0].data[0];
  assert.equal(ev.event_name, "Purchase"); assert.equal(ev.event_id, kennung(tok("e4"))); assert.equal(ev.custom_data.value, 39);
  assert.notEqual(ev.event_id, kennung("DRY-RUN"), "nie aus der Vertragsnummer");
  assert.ok(!JSON.stringify(meta[0]).includes("DRY-RUN"), "Vertragsnummer nicht im Klartext");
  assert.ok(!JSON.stringify(meta[0]).includes(tok("e4")), "Checkout-Schlüssel nicht im Klartext");
  assert.equal(ev.user_data.fbp, "fb.1.1700000000000.1111");
  assert.equal(ev.user_data.fbc, "fb.1.1700000000000.ExpressKlick", "Klick-Kennung fbc gespeichert und gemeldet");
  assert.equal(lead.capi.sent, true);
  /* zweites complete: schon angelegt, keine zweite Meldung */
  await express(req("/api/stripe/express", { action: "complete", token: tok("e4"), consent: "accepted" }));
  assert.equal(meta.length, 1);
});

test("Express: Zustimmung beim Absenden, beim Abschluss widerrufen oder ohne Angabe (älterer Browser-Stand): keine Meldung, Vermerk im Datensatz", async () => {
  for (const [n, abschluss] of [["eb", "denied"], ["ec", undefined], ["ed", "yes"], ["ee", null]]) {
    reset();
    const { stored, lead } = await expressKauf(tok(n), "accepted", abschluss);
    assert.equal(stored, "accepted");
    assert.equal(meta.length, 0, "Meta darf nichts bekommen bei Abschluss " + JSON.stringify(abschluss));
    assert.equal(lead.done, true); assert.equal(lead.capi.sent, false); assert.equal(lead.capi.note, "keine Zustimmung beim Abschluss");
  }
});

test("Express ohne Zustimmung und mit META_CAPI_ALWAYS=true: trotzdem keine Meldung (die Einstellung wirkt nicht mehr)", async () => {
  reset();
  process.env.META_CAPI_ALWAYS = "true";
  try {
    const { stored, lead } = await expressKauf(tok("e5"), "denied");
    assert.equal(stored, "denied");
    assert.equal(meta.length, 0, "Meta darf nichts bekommen"); assert.equal(lead.capi.sent, false); assert.equal(lead.capi.note, "keine Cookie-Zustimmung");
  } finally { delete process.env.META_CAPI_ALWAYS; }
});

test("Express, zweiter Versuch mit anderer Wahl (Zahlung abgebrochen, Cookie-Wahl geändert): es gilt die Wahl beim letzten Absenden", async () => {
  for (const [n, erst, dann, erwartet] of [["e6", "accepted", "denied", 0], ["e7", "denied", "accepted", 1]]) {
    reset();
    const t = tok(n);
    const sub = (consent) => ({ action: "subscribe", token: t, offerName: "START 39", months: 1, path: "/start39", ...person, street: "Teststraße", houseNumber: "1", zip: "50667", city: "Köln",
      dob: "1990-05-05", signatureSvgBase64: "PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4=", rateBundleTermId: 4711, startDate: "2027-01-04", price: 39, consent });
    assert.equal((await express(req("/api/stripe/express", sub(erst)))).status, 200, "erster Versuch");
    assert.equal((await express(req("/api/stripe/express", sub(dann)))).status, 200, "zweiter Versuch");
    assert.equal((await store.getCheckoutLead(t)).card.consent, dann);
    await express(req("/api/stripe/express", { action: "complete", token: t, consent: "accepted" }));
    assert.equal(meta.length, erwartet, `erst ${erst}, dann ${dann}`);
  }
});

/* Ohne Preis aus dem Browser (rate-bundle) gibt es keinen Ersatzpreis (Entscheidung 15.12.2026): stripe-express.mts speichert 0, und
   completeMembership nennt dann keinen Betrag und meldet nichts an Meta, auch mit Zustimmung beim Absenden und beim Abschluss. */
const ohneBetrag = (html) => !/€|alle vier Wochen/.test(html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " "));
test("Express ohne Preis aus dem Browser: card.price 0 statt Ersatzpreis, kein Purchase an Meta trotz Zustimmung, kein Betrag in der Mail Neuer Vertrag", async () => {
  const sub = (t, extra) => ({ action: "subscribe", token: t, offerName: "START 39", months: 1, path: "/start39", ...person, street: "Teststraße", houseNumber: "1", zip: "50667", city: "Köln",
    dob: "1990-05-05", signatureSvgBase64: "PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4=", rateBundleTermId: 4711, startDate: "2027-01-04",
    sourceUrl: "https://skill-studios.com/start39", fbp: "fb.1.1700000000000.1111", consent: "accepted", ...extra });
  /* Ungültige Preise zählen wie keiner */
  for (const [n, price] of [["p1", 0], ["p2", ""], ["p3", "abc"], ["p4", -5], ["p5", null], ["p6", 5000]]) {
    reset();
    assert.equal((await express(req("/api/stripe/express", sub(tok(n), { price })))).status, 200, "subscribe " + JSON.stringify(price));
    assert.equal((await store.getCheckoutLead(tok(n))).card.price, 0, "kein Ersatzpreis bei price=" + JSON.stringify(price));
  }
  reset();
  const t = tok("p0");
  assert.equal((await express(req("/api/stripe/express", sub(t, {})))).status, 200, "subscribe ohne Feld price");
  assert.equal((await store.getCheckoutLead(t)).card.price, 0, "ohne Preis 0, nie 39");
  const j = await (await express(req("/api/stripe/express", { action: "complete", token: t, consent: "accepted" }))).json();
  assert.equal(j.done, true, "Vertrag trotzdem angelegt (Trockenlauf)");
  assert.equal(meta.length, 0, "ohne Preis kein Purchase an Meta");
  const lead = await store.getCheckoutLead(t);
  assert.notEqual(lead.capi?.sent, true);
  assert.equal(lead.welcome?.input?.price, 0, "Willkommensmail ohne Betrag");
  const staff = mails.find(m => /^Neuer Vertrag/.test(m.subject));
  assert.ok(staff, "Teammail Neuer Vertrag");
  assert.ok(ohneBetrag(staff.html), "kein Betrag in der Teammail, auch nicht 39 €");
  /* Mit Preis aus dem Browser wie bisher: der Betrag aus dem rate-bundle */
  reset();
  assert.equal((await express(req("/api/stripe/express", sub(tok("p7"), { price: "44,50" })))).status, 200);
  assert.equal((await store.getCheckoutLead(tok("p7"))).card.price, 44.5);
});

test("completeMembership mit Vertragsdaten ohne Preis (älterer Datensatz, Webhook): kein Betrag, kein Purchase an Meta, Vertrag ja", async () => {
  reset();
  const t = tok("p8");
  await store.saveCheckoutLead({ token: t, campaign: "START 39", path: "/start39", ...person, createdAt: new Date().toISOString(), done: false,
    card: { rateBundleTermId: 4711, startDate: "2027-01-04", dob: "1990-05-05", street: "Teststraße", houseNumber: "1", zip: "50667", city: "Köln",
      signatureSvgBase64: "PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4=", offerName: "START 39", savedAt: new Date().toISOString(), consent: "accepted" } });
  const r = await completeMembership(await store.getCheckoutLead(t), { sessionId: "cs_attrappe_p8" }, { consent: "accepted", userAgent: "node-test" });
  assert.equal(r.ok, true);
  assert.equal(meta.length, 0, "ohne Preis keine Meldung, auch mit beiden Zustimmungen");
  const lead = await store.getCheckoutLead(t);
  assert.equal(lead.done, true); assert.notEqual(lead.capi?.sent, true);
  assert.equal(lead.welcome?.input?.price, 0);
  const staff = mails.find(m => /^Neuer Vertrag/.test(m.subject));
  assert.ok(staff && ohneBetrag(staff.html), "Teammail ohne Betrag");
});

/* Kartenweg: Schritt 1 und Vertragsdaten über /api/checkout-lead, danach legt der Stripe-Webhook den Vertrag an (completeMembership) */
async function kartenKauf(t, card, top = {}) {
  let r = await checkoutLead(req("/api/checkout-lead", { token: t, path: "/mitgliedschaft/skill", offer: "SKILL", value: 75, months: 12, utm: "Instagram", ...person }));
  assert.equal(r.status, 200, "Schritt 1");
  r = await checkoutLead(req("/api/checkout-lead", { token: t, ...top, card: { rateBundleTermId: 4712, startDate: "2027-01-04", dob: "1990-05-05", street: "Teststraße", houseNumber: "1",
    zip: "50667", city: "Köln", signatureSvgBase64: "PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4=", price: 75, offerName: "SKILL", sourceUrl: "https://skill-studios.com/mitgliedschaft/skill", ...card } }));
  assert.equal(r.status, 200, "Vertragsdaten gesichert");
  return store.getCheckoutLead(t);
}

test("Karte: die Wahl beim Absenden wird gespeichert (card.consent oder consent im Body, sonst denied)", async () => {
  reset();
  assert.equal((await kartenKauf(tok("k1"), { consent: "accepted" })).card.consent, "accepted");
  assert.equal((await kartenKauf(tok("k2"), {}, { consent: "accepted" })).card.consent, "accepted");
  assert.equal((await kartenKauf(tok("k3"), { consent: "denied" })).card.consent, "denied");
  assert.equal((await kartenKauf(tok("k4"), {})).card.consent, "denied");
  assert.equal((await kartenKauf(tok("k5"), { consent: "ja" })).card.consent, "denied");
  assert.equal(meta.length, 0, "vor der Zahlung meldet niemand etwas");
});

test("Karte nach der Zahlung (Webhook, ohne Wahl beim Abschluss): nie eine Meldung an Meta, Vertrag und Willkommensmail ja", async () => {
  reset();
  let l = await kartenKauf(tok("k6"), { consent: "denied" });
  let r = await completeMembership(l, { sessionId: "cs_attrappe_k6" }, { userAgent: "stripe-webhook" });
  assert.equal(r.ok, true); assert.equal(meta.length, 0);
  assert.equal((await store.getCheckoutLead(tok("k6"))).capi.note, "keine Cookie-Zustimmung");

  l = await kartenKauf(tok("k7"), { consent: "accepted", fbp: "fb.1.1700000000000.3333", fbc: "fb.1.1700000000000.KarteKlick" });
  r = await completeMembership(l, { sessionId: "cs_attrappe_k7" }, { userAgent: "stripe-webhook" });
  assert.equal(r.ok, true); assert.equal(meta.length, 0, "Zustimmung beim Absenden reicht nicht, beim Abschluss fehlt die Wahl");
  const k7 = await store.getCheckoutLead(tok("k7"));
  assert.equal(k7.capi.sent, false); assert.equal(k7.capi.note, "keine Zustimmung beim Abschluss", "Vermerk gespeichert"); assert.equal(k7.done, true);
  assert.ok(k7.welcome && k7.welcome.pendingSince, "Stand der Willkommensmail gespeichert (checkout-reminder holt sie sonst nie nach)");
  assert.ok(k7.welcome.skipped || k7.welcome.sentAt, "Ergebnis der Willkommensmail gespeichert (sonst schickte checkout-reminder sie noch einmal)");
});

test("Karte mit Zustimmung beim Absenden und beim Abschluss: genau ein Purchase, event_id aus dem Checkout-Schlüssel, fbp und fbc aus den Vertragsdaten", async () => {
  reset();
  const l = await kartenKauf(tok("k9"), { consent: "accepted", fbp: "fb.1.1700000000000.3333", fbc: "fb.1.1700000000000.KarteKlick" });
  const r = await completeMembership(l, { sessionId: "cs_attrappe_k9" }, { consent: "accepted", userAgent: "node-test" });
  assert.equal(r.ok, true); assert.equal(meta.length, 1);
  const ev = meta[0].data[0];
  assert.equal(ev.event_id, kennung(tok("k9"))); assert.notEqual(ev.event_id, kennung(r.contractId), "nie aus der Vertragsnummer");
  assert.equal(ev.custom_data.value, 75); assert.equal(ev.custom_data.content_name, "SKILL");
  assert.equal(ev.user_data.fbp, "fb.1.1700000000000.3333");
  assert.equal(ev.user_data.fbc, "fb.1.1700000000000.KarteKlick", "Klick-Kennung fbc aus den Vertragsdaten");
  assert.equal((await store.getCheckoutLead(tok("k9"))).capi.sent, true, "Vermerk gespeichert");
});

test("Alter Kartendatensatz ohne Feld consent (vor dieser Änderung gespeichert): keine Meldung an Meta", async () => {
  reset();
  const l = await kartenKauf(tok("k8"), { consent: "accepted" });
  delete l.card.consent; await store.saveCheckoutLead(l);
  const r = await completeMembership(await store.getCheckoutLead(tok("k8")), { sessionId: "cs_attrappe_k8" }, { consent: "accepted" });
  assert.equal(r.ok, true); assert.equal(meta.length, 0);
  assert.equal((await store.getCheckoutLead(tok("k8"))).capi.note, "keine Cookie-Zustimmung");
});

/* SEPA: Schritt 1, dann legt der Browser den Vertrag in Magicline an und meldet den Abschluss (done) mit seiner Cookie-Wahl */
async function sepaKauf(t, consent, extra = {}) {
  let r = await checkoutLead(req("/api/checkout-lead", { token: t, path: "/mitgliedschaft/skill", offer: "SKILL", value: 75, months: 12, utm: "Instagram", ...person }));
  assert.equal(r.status, 200, "Schritt 1");
  const cid = "SEPA-" + t.slice(4, 10);
  r = await checkoutLead(req("/api/checkout-lead", { token: t, done: true, contractId: cid, customerNumber: "K-1", value: 75, path: "/mitgliedschaft/skill", offer: "SKILL", months: 12,
    startDate: "2027-01-04", zip: "50667", city: "Köln", sourceUrl: "https://skill-studios.com/mitgliedschaft/skill", fbp: "fb.1.1700000000000.2222", ...(consent === undefined ? {} : { consent }), ...extra }));
  assert.equal(r.status, 200, "Abschluss");
  return { cid, res: await r.json(), lead: await store.getCheckoutLead(t) };
}
const hex64 = /^[0-9a-f]{64}$/;
const sha256 = (v) => createHash("sha256").update(v).digest("hex");
/* Was Meta für die Testperson bekommen muss: normalisiert wie verlangt (E-Mail und Namen klein, Telefon nur Ziffern mit Ländervorwahl 49 statt
   der 0, Ort klein ohne Leerzeichen), dann SHA-256 */
const ERWARTET = { em: "mara.beispiel@example.org", ph: "491701234567", fn: "mara", ln: "beispiel", zp: "50667", ct: "köln", country: "de" };

test("SEPA mit Zustimmung: genau ein Purchase an Meta, event_id aus dem Checkout-Schlüssel (pseudonym), Kontaktdaten nur gehasht, Vermerk gespeichert", async () => {
  reset();
  const { cid, res, lead } = await sepaKauf(tok("s1"), "accepted", { fbc: "fb.1.1700000000000.AbCdEfKlick" });
  assert.equal(res.capi, true);
  assert.equal(meta.length, 1);
  const ev = meta[0].data[0];
  assert.equal(ev.event_name, "Purchase"); assert.equal(ev.event_id, kennung(tok("s1"))); assert.notEqual(ev.event_id, kennung(cid), "nie aus der Vertragsnummer");
  assert.ok(!JSON.stringify(meta[0]).includes(cid), "Vertragsnummer nicht im Klartext");
  assert.ok(!JSON.stringify(meta[0]).includes(tok("s1")), "Checkout-Schlüssel nicht im Klartext");
  assert.equal(ev.custom_data.value, 75); assert.equal(ev.custom_data.content_name, "SKILL");
  assert.equal(ev.user_data.fbp, "fb.1.1700000000000.2222");
  assert.equal(ev.user_data.fbc, "fb.1.1700000000000.AbCdEfKlick", "Klick-Kennung fbc wie im Abschluss-Aufruf");
  for (const k of ["em", "ph", "fn", "ln", "zp", "ct"]) { const v = [].concat(ev.user_data[k])[0]; assert.match(String(v), hex64, k + " gehasht"); }
  for (const [k, klar] of Object.entries(ERWARTET)) assert.deepEqual(ev.user_data[k], [sha256(klar)], k + " = SHA-256 von \"" + klar + "\"");
  const body = JSON.stringify(meta[0]);
  for (const klar of ["mara.beispiel@example.org", "Mara", "Beispiel", "mara", "beispiel", "1234567", "491701234567", "50667", "Köln", "köln"]) assert.ok(!body.includes(klar), "kein Klartext: " + klar);
  assert.equal(lead.done, true); assert.equal(lead.contractId, cid);
  assert.equal(lead.capi.sent, true, "Vermerk im gespeicherten Datensatz");
  assert.ok(lead.welcome && lead.welcome.pendingSince, "Stand der Willkommensmail gespeichert");
  assert.ok(lead.welcome.skipped || lead.welcome.sentAt, "Ergebnis der Willkommensmail gespeichert (sonst schickte checkout-reminder sie noch einmal)");
  assert.ok(mails.length >= 1, "Teammail Neuer Vertrag");
  /* zweiter Abschluss-Aufruf mit demselben Token (etwa doppelt abgesendet, StartCheckout schickt done sonst nur einmal): keine zweite Meldung */
  const again = await checkoutLead(req("/api/checkout-lead", { token: tok("s1"), done: true, contractId: cid, value: 75, path: "/mitgliedschaft/skill", offer: "SKILL", months: 12, consent: "accepted" }));
  assert.equal(again.status, 200); assert.equal(meta.length, 1);
});

test("SEPA ohne Zustimmung (\"Nur notwendige\", Kassen-iPad schickt denied): Vertrag und Mails ja, Meta nein, Vermerk gespeichert", async () => {
  reset();
  const { res, lead } = await sepaKauf(tok("s2"), "denied");
  assert.equal(res.capi, false); assert.equal(meta.length, 0);
  assert.equal(lead.done, true); assert.equal(lead.capi.sent, false); assert.equal(lead.capi.note, "keine Cookie-Zustimmung");
  assert.ok(mails.length >= 1, "Teammail Neuer Vertrag geht trotzdem raus");
});

test("SEPA ohne Angabe, mit fremdem Wert, anderer Schreibweise oder true: gilt als keine Zustimmung", async () => {
  for (const [n, c] of [["s3", undefined], ["s4", "Accepted"], ["s5", "ja"], ["s6", true], ["s7", ""], ["s8", ["accepted"]]]) {
    reset();
    const { lead } = await sepaKauf(tok(n), c);
    assert.equal(meta.length, 0, "keine Meldung bei consent=" + JSON.stringify(c));
    assert.equal(lead.capi.note, "keine Cookie-Zustimmung", "Vermerk bei consent=" + JSON.stringify(c));
  }
});

test("SEPA ohne Zustimmung und mit META_CAPI_ALWAYS=true oder 1: trotzdem keine Meldung (die Einstellung wirkt nicht mehr)", async () => {
  for (const [n, v] of [["s9", "true"], ["sa", "1"]]) {
    reset();
    process.env.META_CAPI_ALWAYS = v;
    try {
      const { lead } = await sepaKauf(tok(n), "denied");
      assert.equal(meta.length, 0, "Meta darf nichts bekommen bei META_CAPI_ALWAYS=" + v);
      assert.equal(lead.capi.sent, false); assert.equal(lead.capi.note, "keine Cookie-Zustimmung");
      assert.ok(mails.some(m => /Server meldet den Kauf nicht an Meta/.test(JSON.stringify(m))), "Teammail nennt, dass nichts an Meta ging");
    } finally { delete process.env.META_CAPI_ALWAYS; }
  }
});
