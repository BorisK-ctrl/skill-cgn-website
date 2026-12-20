/* Test Erinnerungslinks aus Mails älterer Versionen (ohne linkV, netlify/functions/lib/store.ts oldLink): Ihr Schlüssel stand offen in der
   Adresse und öffnet nichts mehr, weder Schritt 1 noch Vertragsstatus, Onboarding-Termin, Terminanfrage oder Express. Links aus Mails dieser
   Version und Käufe ohne Erinnerung laufen wie bisher.
   Ebenso Express-Abschlüsse älterer Versionen (express ohne expressV, lib/store.ts oldExpress): bis 30.11.2026 stand ihr Schlüssel nach der
   Zahlung in der Adresse von /danke. Sie öffnen nichts mehr, auch nicht über Schritt 1, Abschluss, Kartendaten oder Abbruch-Merker, und
   verlieren die Sperre nicht. Stripe-Webhook (späte Zahlung, Fehlschlag, Kündigung), Erinnerung und Tagesbericht laufen für sie weiter, neue
   Express-Abschlüsse (expressV 2) wie bisher. In Node, ohne Netz (Resend und Stripe nur als Attrappe), Magicline im Trockenlauf
   (MAGICLINE_DRY_RUN=1), mit erfundenen Personen. Aufruf: npm run test:altlinks */
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { generateKeyPairSync, createHmac } from "node:crypto";

/* Die Functions importieren ohne Dateiendung (esbuild löst das auf), Node braucht sie: ".ts" ergänzen */
register("data:text/javascript," + encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  try { return await next(spec, ctx); }
  catch (e) { if ((spec.startsWith("./") || spec.startsWith("../")) && !/\\.[mc]?[jt]sx?$/.test(spec)) return next(spec + ".ts", ctx); throw e; }
}`));

const mails = [], stripeCalls = [];
/* Stripe-Anfragen über alle Tests, ohne den Abgleich der Challenge-Plätze nach Abschlüssen mit 12 Monaten (lib/challenge-seats.ts), der gehört
   nicht zum Express-Weg. So prüft Test 4 weiter alles bis dahin und Test 6 genau die drei Anfragen des neuen Express-Abschlusses. */
const expressCalls = () => stripeCalls.filter(c => !c.includes("/payment_links/"));
const ok = (data) => new Response(JSON.stringify(data), { status: 200, headers: { "Content-Type": "application/json" } });
globalThis.fetch = async (url, init = {}) => {
  const u = String(url), method = init.method || "GET";
  if (u === "https://api.resend.com/emails") { mails.push(JSON.parse(init.body)); return new Response("{}", { status: 200 }); }
  /* Stripe nur für den neuen Express-Abschluss (Kunde, Abo, bezahlt) */
  if (u.startsWith("https://api.stripe.com/v1/")) {
    const p = u.slice("https://api.stripe.com/v1".length).split("?")[0];
    stripeCalls.push(method + " " + p);
    if (method === "POST" && p === "/customers") return ok({ id: "cus_neu" });
    if (method === "POST" && p === "/subscriptions") return ok({ id: "sub_neu", status: "incomplete", latest_invoice: { payment_intent: { client_secret: "pi_neu_secret", status: "requires_payment_method" } } });
    if (method === "GET" && p === "/subscriptions/sub_neu") return ok({ id: "sub_neu", status: "active", customer: "cus_neu", latest_invoice: { paid: true, payment_intent: { status: "succeeded", amount: 3900 } } });
    /* Abgleich der Challenge-Plätze nach einem Abschluss mit 12 Monaten (lib/challenge-seats.ts), gehört nicht zum Express-Weg */
    if (p.startsWith("/payment_links/")) return ok({ id: p.slice("/payment_links/".length), active: true, restrictions: { completed_sessions: { count: 0, limit: 20 } } });
  }
  throw new Error("Netz im Test gesperrt: " + method + " " + u);
};
/* Nur lokale Platzhalter: Express, Onboarding-Link und Kalender gelten als eingerichtet, damit die Functions bis zur Prüfung kommen */
process.env.RESEND_API_KEY = "re_test_nur_lokal";
process.env.STRIPE_SECRET_KEY = "sk_test_nur_lokal";
process.env.ONBOARDING_SECRET = "test_nur_lokal_0123456789abcdef";
process.env.GOOGLE_SA_EMAIL = "test@example.iam.gserviceaccount.com";
process.env.GOOGLE_SA_KEY = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" });
process.env.STRIPE_WEBHOOK_SECRET = "whsec_test_nur_lokal";
process.env.MAGICLINE_DRY_RUN = "1";
delete process.env.META_CAPI_TOKEN; delete process.env.MAGICLINE_OPEN_API_KEY; delete process.env.META_CAPI_ALWAYS;

const F = "../netlify/functions/";
const store = await import(F + "lib/store.ts");
const checkoutLead = (await import(F + "checkout-lead.mts")).default;
const onbToken = (await import(F + "onboarding-token.mts")).default;
const anfrage = (await import(F + "onboarding-anfrage.mts")).default;
const express = (await import(F + "stripe-express.mts")).default;
const webhook = (await import(F + "stripe-webhook.mts")).default;
const reminder = (await import(F + "checkout-reminder.mts")).default;
const { buildSalesReport } = await import(F + "lib/sales-report.ts");
const { anfrageByDay } = await import(F + "lib/anfrage.ts");

const tok = n => ("alt" + n).padEnd(20, "x");
let ip = 0;
const req = (fn, path, body) => fn(new Request("https://skill-studios.com" + path, { method: "POST", headers: { "Content-Type": "application/json", "x-nf-client-connection-ip": "198.51.100." + (++ip) }, body: JSON.stringify(body) }));
const post = body => req(checkoutLead, "/api/checkout-lead", body);
const get = async q => { const r = await checkoutLead(new Request("https://skill-studios.com/api/checkout-lead?" + q)); return { status: r.status, body: await r.json() }; };
const call = async (fn, path, body) => { const r = await req(fn, path, body); return { status: r.status, body: await r.json().catch(() => null) }; };
const person = n => ({ firstName: "Lena" + n, lastName: "Muster", email: `lena${n}.muster@example.org`, phone: "0170 12345" + n });
const ALT = { mailedAt: "2026-12-05T10:00:00.000Z" }, NEU = { mailedAt: "2026-12-05T10:00:00.000Z", linkV: 2 };
const freeStart = i => Object.values(anfrageByDay(new Date(), "onboarding")).flat()[i].start;

/** Schritt 1, optional Kauf, dann Stand der Erinnerung (ALT: Mail vor dieser Version, NEU: Mail dieser Version, nichts: keine Mail) */
async function lead(n, { buy = false, mail = null } = {}) {
  const t = tok(n);
  assert.equal((await post({ token: t, path: "/mitgliedschaft/skill", offer: "SKILL", value: 75, months: 12, ...person(n), customerNumber: "1-90" + n })).status, 200);
  if (buy) assert.equal((await post({ token: t, done: true, contractId: "C-" + n, customerNumber: "1-90" + n, path: "/mitgliedschaft/skill", offer: "SKILL", value: 75, months: 12, consent: "denied" })).status, 200);
  if (mail) await store.saveCheckoutLead({ ...(await store.getCheckoutLead(t)), ...mail });
  return t;
}
/** Alles, was jemand mit dem Schlüssel aus dem Link lesen oder auslösen kann */
async function probe(t, n, i) {
  const m0 = mails.length;
  const out = {
    get: (await get("token=" + t)).status,
    status1: (await get(`token=${t}&status=1`)).body,
    onbToken: (await call(onbToken, "/api/onboarding/token", { token: t })).status,
    anfrage: await call(anfrage, "/api/onboarding/anfrage", { start: freeStart(i), ct: t }),
    express: (await call(express, "/api/stripe/express", { action: "complete", token: t })).status,
  };
  out.mails = mails.slice(m0).map(m => [].concat(m.to).join(","));
  out.nameInMail = mails.slice(m0).some(m => m.html.includes(person(n).lastName) || m.html.includes(person(n).email));
  return out;
}

test("Alter Link, gekauft: kein Vertragsstatus, kein Onboarding-Link, keine Terminanfrage mit den Kaufdaten, kein Express", async () => {
  const t = await lead(1, { buy: true, mail: ALT });
  const p = await probe(t, 1, 0);
  assert.equal(p.get, 404);
  assert.deepEqual(p.status1, { done: false, contractId: "", customerNumber: "", paid: false, error: "" });
  assert.equal(p.onbToken, 404);
  assert.equal(p.anfrage.status, 400); assert.equal(p.anfrage.body.needForm, true, "nur mit selbst eingetragenen Daten");
  assert.equal(p.anfrage.body.firstName, undefined);
  assert.deepEqual(p.mails, []); assert.equal(p.nameInMail, false);
  assert.equal(p.express, 404);
});

test("Alter Link, nicht gekauft: weder Schritt 1 noch Kundennummer noch Vorname, auch nicht nach vorgetäuschtem Abschluss", async () => {
  const t = await lead(2, { mail: ALT });
  let p = await probe(t, 2, 1);
  assert.equal(p.get, 404);
  assert.equal(p.status1.customerNumber, ""); assert.equal(p.status1.done, false);
  assert.equal(p.onbToken, 404);
  assert.equal(p.anfrage.body.needForm, true); assert.deepEqual(p.mails, []);
  /* Wer den Schlüssel hat, meldet einen Abschluss: liest danach trotzdem nichts */
  assert.equal((await post({ token: t, done: true, contractId: "FAKE-1", path: "/mitgliedschaft/skill", offer: "SKILL", value: 75, months: 12, consent: "denied" })).status, 200);
  p = await probe(t, 2, 2);
  assert.deepEqual(p.status1, { done: false, contractId: "", customerNumber: "", paid: false, error: "" });
  assert.equal(p.onbToken, 404); assert.equal(p.anfrage.body.needForm, true); assert.equal(p.express, 404);
  assert.equal(p.nameInMail, false);
});

test("Link aus einer Mail dieser Version und Kauf ohne Erinnerung: Dankeseite wie bisher", async () => {
  for (const [n, mail] of [[3, NEU], [4, null]]) {
    const t = await lead(n, { buy: true, mail });
    const p = await probe(t, n, n);
    assert.equal(p.get, 404, "gekauft: Schritt 1 nicht mehr nötig, wie bisher");
    assert.deepEqual(p.status1, { done: true, contractId: "C-" + n, customerNumber: "1-90" + n, paid: false, error: "" });
    assert.equal(p.onbToken, 200);
    assert.equal(p.anfrage.status, 200); assert.equal(p.anfrage.body.firstName, "Lena", "Vorname aus dem Kauf (nur Buchstaben)");
    assert.equal(p.mails.length, 2, "Teammail und Eingangsmail an die Person");
    assert.equal(p.express, 200);
  }
  /* noch nicht gekauft, Mail dieser Version: Schritt 1 öffnet, Onboarding wartet auf den Abschluss */
  const t = await lead(5, { mail: NEU });
  assert.equal((await get("token=" + t)).status, 200);
  assert.equal((await call(onbToken, "/api/onboarding/token", { token: t })).status, 202);
});

/* ---------- Express-Abschlüsse älterer Versionen (lib/store.ts oldExpress) ---------- */
const SIG = "PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4=";
const XAT = "2026-11-29T15:00:00.000Z"; // Express-Kauf über /start39, als der Schlüssel danach noch in der Adresse von /danke stand
const xperson = n => ({ firstName: "Jana" + n, lastName: "Wallet", email: `jana${n}.wallet@example.org`, phone: "0171 98765" + n });
/** Express-Abschluss, wie ihn eine ältere Version gespeichert hat (express ohne expressV, v: 2 = wie diese Version): gekauft (done) oder mit
 *  Stripe-Abo, aber noch ohne Vertrag (Zahlung offen oder der Webhook kommt noch) */
async function expressLead(n, { done = true, v } = {}) {
  const t = tok("x" + n);
  await store.saveCheckoutLead({ token: t, campaign: "START 39", path: "/start39", ...xperson(n), createdAt: XAT, done, utm: "Instagram",
    leadUuid: `0000000${n}-0000-4000-8000-000000000000`, customerNumber: "1-77" + n, express: true, wallet: "apple_pay", ...(v ? { expressV: v } : {}),
    card: { rateBundleTermId: 4711, startDate: "2026-11-29", dob: "1990-05-05", street: "Walletweg", houseNumber: "7", zip: "50667", city: "Köln", ...(done ? {} : { signatureSvgBase64: SIG }),
      price: 39, offerName: "START 39", sourceUrl: "https://skill-studios.com/start39", savedAt: XAT, consent: "denied" },
    stripe: { subscriptionId: "sub_alt" + n, customerId: "cus_alt" + n, ...(done ? { paidAt: XAT, amount: 39 } : {}) },
    ...(done ? { doneAt: XAT, contractId: "EXP-" + n } : {}) });
  return t;
}
/* Wie ExpressCheckout auf /start39 (ohne Laufzeitwahl, also ohne months) */
const SUB = { action: "subscribe", offerName: "START 39", path: "/start39", street: "Walletweg", houseNumber: "7", zip: "50667", city: "Köln", dob: "1990-05-05",
  signatureSvgBase64: SIG, rateBundleTermId: 4711, startDate: "2027-01-04", price: 39, consent: "denied" };
/** Alles, was jemand mit dem Schlüssel aus /danke?express= lesen oder auslösen kann, mit der richtigen Vertragsnummer dazu. bodies: jede Antwort im Wortlaut */
async function xprobe(t, n, i, cid = "EXP-" + n) {
  const m0 = mails.length, bodies = [];
  const keep = r => { bodies.push(JSON.stringify(r.body)); return r; };
  const out = {
    get: keep(await get("token=" + t)).status,
    status1: keep(await get(`token=${t}&status=1`)).body,
    onbToken: keep(await call(onbToken, "/api/onboarding/token", { token: t, contractId: cid })).status,
    anfrage: keep(await call(anfrage, "/api/onboarding/anfrage", { start: freeStart(i), ct: t, cid })),
    complete: keep(await call(express, "/api/stripe/express", { action: "complete", token: t })).status,
    subscribe: keep(await call(express, "/api/stripe/express", { ...SUB, token: t, ...xperson(n) })).status,
  };
  out.mails = mails.slice(m0); out.bodies = bodies.join(" ");
  return out;
}
/** Keine Personendaten: Name, E-Mail, Telefon, Kundennummer, Vertrag, Interessent, Stripe-Kennungen, Adresse */
function noPersonalData(text, n, more = []) {
  for (const s of [xperson(n).firstName, xperson(n).lastName, xperson(n).email, "98765" + n, "1-77" + n, "EXP-" + n, `0000000${n}-0000`, "sub_alt" + n, "cus_alt" + n, "Walletweg", ...more])
    assert.ok(!text.includes(s), "nicht in der Antwort: " + s);
}
const EMPTY = { done: false, contractId: "", customerNumber: "", paid: false, error: "" };

test("Express-Abschluss älterer Version, gekauft oder ohne Vertrag: kein Schritt 1, leerer Status, kein Onboarding-Link, Terminanfrage nur mit Formular, kein Express, keine Mail", async () => {
  for (const [n, done, i] of [[1, true, 6], [2, false, 7]]) {
    const t = await expressLead(n, { done });
    const p = await xprobe(t, n, i);
    assert.equal(p.get, 404, "Schritt 1");
    assert.deepEqual(p.status1, EMPTY, "Status nach Zahlung ohne Inhalt");
    assert.equal(p.onbToken, 404, "kein Onboarding-Link, auch mit der richtigen Vertragsnummer");
    assert.equal(p.anfrage.status, 400); assert.equal(p.anfrage.body.needForm, true, "Terminanfrage nur mit selbst eingetragenen Daten");
    assert.equal(p.anfrage.body.firstName, undefined);
    assert.equal(p.complete, 404, "Express complete"); assert.equal(p.subscribe, 404, "Express subscribe");
    assert.deepEqual(p.mails, [], "keine Mail");
    noPersonalData(p.bodies, n);
  }
  assert.deepEqual(expressCalls(), [], "keine Anfrage an Stripe");
});

test("Express-Abschluss älterer Version: Schritt 1, Abschluss, Kartendaten und Abbruch-Merker ändern nichts, die Sperre bleibt", async () => {
  const t = await expressLead(3, { done: false });
  const before = await store.getCheckoutLead(t), m0 = mails.length;
  const r = [
    await post({ token: t, path: "/mitgliedschaft/skill", offer: "SKILL", value: 75, months: 12, firstName: "Fremd", lastName: "Person", email: "fremd.person@example.org", phone: "0170 0000000" }),
    await post({ token: t, done: true, contractId: "FAKE-X3", customerNumber: "9-9", path: "/mitgliedschaft/skill", offer: "SKILL", value: 75, months: 12, consent: "accepted" }),
    await post({ token: t, card: { rateBundleTermId: 4712, startDate: "2027-01-04", dob: "1990-05-05", street: "Fremdweg", houseNumber: "1", zip: "50667", city: "Köln", signatureSvgBase64: SIG, price: 75, offerName: "SKILL" } }),
    await post({ token: t, abandonedStep: 3 }),
  ];
  assert.deepEqual(r.map(x => x.status), [200, 200, 404, 200], "wie bei einem unbekannten oder abgeschlossenen Schlüssel");
  for (const x of r) noPersonalData(await x.text(), 3);
  assert.deepEqual(await store.getCheckoutLead(t), before, "Datensatz unverändert, express bleibt (sonst fiele die Sperre weg)");
  assert.deepEqual(mails.slice(m0), [], "keine Mail, auch kein Neuer Vertrag");
  const p = await xprobe(t, 3, 8);
  assert.equal(p.get, 404); assert.deepEqual(p.status1, EMPTY); assert.equal(p.onbToken, 404); assert.equal(p.anfrage.body.needForm, true);
  assert.equal(p.complete, 404); assert.equal(p.subscribe, 404); assert.deepEqual(p.mails, []);
  noPersonalData(p.bodies, 3, ["Fremd", "FAKE-X3"]);
});

test("Express-Abschluss dieser Version (expressV 2): Dankeseite, Onboarding und Express wie bisher", async () => {
  const t = await expressLead(4, { done: true, v: 2 });
  const p = await xprobe(t, 4, 9);
  assert.equal(p.get, 404, "gekauft: Schritt 1 nicht mehr nötig, wie bisher");
  assert.deepEqual(p.status1, { done: true, contractId: "EXP-4", customerNumber: "1-774", paid: true, error: "" });
  assert.equal(p.onbToken, 200);
  assert.equal(p.anfrage.status, 200); assert.equal(p.anfrage.body.firstName, "Jana", "Vorname aus dem Kauf (nur Buchstaben)");
  assert.equal(p.complete, 200); assert.equal(p.subscribe, 409, "schon abgeschlossen");
  /* Neu über subscribe und complete (Stripe als Attrappe, Magicline im Trockenlauf): trägt expressV 2 und bleibt offen */
  const n = tok("x5");
  let r = await call(express, "/api/stripe/express", { ...SUB, token: n, ...xperson(5) });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const l = await store.getCheckoutLead(n);
  assert.equal(l.express, true); assert.equal(l.expressV, 2);
  r = await call(express, "/api/stripe/express", { action: "complete", token: n });
  assert.equal(r.body.done, true); assert.equal(r.body.contractId, "DRY-RUN");
  assert.deepEqual((await get(`token=${n}&status=1`)).body, { done: true, contractId: "DRY-RUN", customerNumber: "DRY-RUN", paid: true, error: "" });
  assert.equal((await call(onbToken, "/api/onboarding/token", { token: n, contractId: "DRY-RUN" })).status, 200);
  assert.deepEqual(expressCalls(), ["POST /customers", "POST /subscriptions", "GET /subscriptions/sub_neu"]);
});

/* Stripe-Webhook mit gültiger Signatur, wie Stripe ihn schickt */
function stripeEvent(id, type, object) {
  const payload = JSON.stringify({ id, type, data: { object } }), ts = Math.floor(Date.now() / 1000);
  const sig = createHmac("sha256", process.env.STRIPE_WEBHOOK_SECRET).update(`${ts}.${payload}`).digest("hex");
  return webhook(new Request("https://skill-studios.com/api/stripe/webhook", { method: "POST", headers: { "stripe-signature": `t=${ts},v1=${sig}` }, body: payload })).then(r => r.json());
}

test("Express-Abschluss älterer Version: späte Stripe-Ereignisse legen den Vertrag an und melden Fehlschlag und Kündigung ans Team, der Schlüssel öffnet weiter nichts", async () => {
  const t = await expressLead(6, { done: false });
  let m0 = mails.length;
  let r = await stripeEvent("evt_alt_paid", "invoice.paid", { id: "in_alt6", subscription: "sub_alt6", customer: "cus_alt6", amount_paid: 3900, subscription_details: { metadata: { token: t } } });
  assert.equal(r.membership.ok, true, JSON.stringify(r)); assert.equal(r.membership.contractId, "DRY-RUN");
  let l = await store.getCheckoutLead(t);
  assert.equal(l.done, true); assert.equal(l.contractId, "DRY-RUN"); assert.ok(l.doneAt, "Abschlusszeit für den Tagesbericht");
  assert.equal(l.express, true); assert.equal(l.expressV, undefined, "bleibt ein Express-Abschluss älterer Version");
  assert.equal(l.card.signatureSvgBase64, undefined, "Unterschrift nach der Vertragsanlage gelöscht");
  const staff = mails.slice(m0).find(m => /Neuer Vertrag/.test(m.subject));
  assert.ok(staff, "Teammail Neuer Vertrag"); assert.ok(staff.html.includes("Apple Pay"), "als Express-Abschluss");
  m0 = mails.length;
  r = await stripeEvent("evt_alt_fail", "invoice.payment_failed", { id: "in_alt6b", subscription: "sub_alt6", customer: "cus_alt6", attempt_count: 2, amount_due: 3900, subscription_details: { metadata: { token: t } } });
  assert.equal(r.paymentFailed.alerted, true); assert.equal(r.paymentFailed.mailed, true);
  assert.equal((await store.getCheckoutLead(t)).payment.status, "failed");
  r = await stripeEvent("evt_alt_del", "customer.subscription.deleted", { id: "sub_alt6", customer: "cus_alt6", metadata: { token: t }, cancellation_details: { reason: "payment_failed" } });
  assert.equal(r.subscriptionDeleted.ok, true); assert.equal(r.subscriptionDeleted.mailed, true);
  l = await store.getCheckoutLead(t);
  assert.equal(l.payment.status, "cancelled"); assert.equal(l.express, true);
  assert.equal(mails.slice(m0).length, 2, "zwei Hinweise ans Team");
  assert.ok(mails.slice(m0).every(m => [].concat(m.to).join().includes("info@")), "nur ans Team");
  /* Mit Vertrag: der Schlüssel öffnet trotzdem nichts */
  const p = await xprobe(t, 6, 10, "DRY-RUN");
  assert.equal(p.get, 404); assert.deepEqual(p.status1, EMPTY); assert.equal(p.onbToken, 404); assert.equal(p.anfrage.body.needForm, true);
  assert.equal(p.complete, 404); assert.equal(p.subscribe, 404); assert.deepEqual(p.mails, []);
  noPersonalData(p.bodies, 6, ["DRY-RUN"]);
});

test("Express-Abschluss älterer Version: Willkommensmail, Erinnerung und Tagesbericht laufen weiter wie bisher", async () => {
  const done = await expressLead(7, { done: true }), open = await expressLead(8, { done: false });
  /* Willkommensmail noch offen, wie nach dem Abschluss gespeichert */
  await store.saveCheckoutLead({ ...(await store.getCheckoutLead(done)), welcome: { pendingSince: XAT, input: { offerName: "START 39", price: 39, startDate: "2026-11-29" } } });
  const real = Date.now, m0 = mails.length; let res;
  Date.now = () => Date.parse("2026-12-09T10:00:00.000Z");
  try { res = await (await reminder()).json(); } finally { Date.now = real; }
  const d = await store.getCheckoutLead(done), o = await store.getCheckoutLead(open);
  assert.ok(d.welcome.skipped || d.welcome.sentAt, "Willkommensmail bearbeitet und gespeichert (ohne Magicline-Schlüssel übersprungen)");
  assert.equal(o.mailedAt, undefined, "START 39 ist beendet: keine Erinnerung, wie bisher"); assert.ok(res.ended >= 1);
  assert.ok(!mails.slice(m0).some(m => [].concat(m.to).join().includes("wallet@example.org")), "keine Mail an die Express-Kunden");
  assert.equal(d.express, true); assert.equal(o.express, true); assert.ok(d && o, "nichts gelöscht");
  /* Tagesbericht für den 29.11.: zwei Starts bis zur Zahlung, ein Vertrag als Wallet (Stripe) */
  const rep = buildSalesReport([d, o], new Date("2026-11-30T07:00:00.000Z"));
  const row = rep.contractsYesterday.find(c => c.contractId === "EXP-7");
  assert.ok(row, "Vertrag im Tagesbericht"); assert.equal(row.payment, "Wallet (Stripe)");
  const s39 = rep.summary.campaigns.find(c => c.campaign === "START 39");
  assert.deepEqual([s39.yesterday.starts, s39.yesterday.payment, s39.yesterday.contracts], [2, 2, 1]);
});
