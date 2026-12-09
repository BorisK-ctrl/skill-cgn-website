/* Test Erinnerungslinks aus Mails älterer Versionen (ohne linkV, netlify/functions/lib/store.ts oldLink): Ihr Schlüssel stand offen in der
   Adresse und öffnet nichts mehr, weder Schritt 1 noch Vertragsstatus, Onboarding-Termin, Terminanfrage oder Express. Links aus Mails dieser
   Version und Käufe ohne Erinnerung laufen wie bisher. In Node, ohne Netz, mit erfundenen Personen. Aufruf: npm run test:altlinks */
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { generateKeyPairSync } from "node:crypto";

/* Die Functions importieren ohne Dateiendung (esbuild löst das auf), Node braucht sie: ".ts" ergänzen */
register("data:text/javascript," + encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  try { return await next(spec, ctx); }
  catch (e) { if ((spec.startsWith("./") || spec.startsWith("../")) && !/\\.[mc]?[jt]sx?$/.test(spec)) return next(spec + ".ts", ctx); throw e; }
}`));

const mails = [];
globalThis.fetch = async (url, init) => {
  if (String(url) === "https://api.resend.com/emails") { mails.push(JSON.parse(init.body)); return new Response("{}", { status: 200 }); }
  throw new Error("Netz im Test gesperrt: " + url);
};
/* Nur lokale Platzhalter: Express, Onboarding-Link und Kalender gelten als eingerichtet, damit die Functions bis zur Prüfung kommen */
process.env.RESEND_API_KEY = "re_test_nur_lokal";
process.env.STRIPE_SECRET_KEY = "sk_test_nur_lokal";
process.env.ONBOARDING_SECRET = "test_nur_lokal_0123456789abcdef";
process.env.GOOGLE_SA_EMAIL = "test@example.iam.gserviceaccount.com";
process.env.GOOGLE_SA_KEY = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" });
delete process.env.META_CAPI_TOKEN; delete process.env.MAGICLINE_OPEN_API_KEY;

const F = "../netlify/functions/";
const store = await import(F + "lib/store.ts");
const checkoutLead = (await import(F + "checkout-lead.mts")).default;
const onbToken = (await import(F + "onboarding-token.mts")).default;
const anfrage = (await import(F + "onboarding-anfrage.mts")).default;
const express = (await import(F + "stripe-express.mts")).default;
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
