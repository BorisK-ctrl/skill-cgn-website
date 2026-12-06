/* Test Weihnachtsgutschein (gift.mts, stripe-webhook.mts, gift-deliver.mts) in Node, ohne Netz: Stripe und Resend werden nachgebildet,
   Magicline läuft im Dry-Run, Speicher ist der In-Memory-Ersatz aus lib/store.ts. Erfundene Testpersonen. Aufruf: npm run test:gutschein */
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { createHmac } from "node:crypto";
register("data:text/javascript," + encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  if (spec === "@netlify/blobs") return { url: "data:text/javascript,export function getStore(){throw new Error('kein Blobs-Kontext')}", shortCircuit: true };
  try { return await next(spec, ctx); }
  catch (e) { if ((spec.startsWith("./") || spec.startsWith("../")) && !/\\.[mc]?[jt]sx?$/.test(spec)) return next(spec + ".ts", ctx); throw e; }
}`));
const mails = []; const stripeCalls = [];
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u === "https://api.resend.com/emails") { mails.push(JSON.parse(init.body)); return new Response("{}", { status: 200 }); }
  if (u.startsWith("https://api.stripe.com/v1/checkout/sessions")) { stripeCalls.push(new URLSearchParams(init.body)); return new Response(JSON.stringify({ id: "cs_test_gift_1", url: "https://checkout.stripe.com/c/pay/cs_test_gift_1" }), { status: 200 }); }
  throw new Error("Netz im Test gesperrt: " + u);
};
Object.assign(process.env, { RESEND_API_KEY: "re_test", STRIPE_SECRET_KEY: "sk_test_lokal", STRIPE_WEBHOOK_SECRET: "whsec_lokal", GIFT_OPEN: "1", MAGICLINE_DRY_RUN: "1" });
delete process.env.META_CAPI_TOKEN;
const F = "../netlify/functions/";
const gift = (await import(F + "gift.mts")).default;
const webhook = (await import(F + "stripe-webhook.mts")).default;
const deliver = (await import(F + "gift-deliver.mts")).default;
const store = await import(F + "lib/store.ts");
const post = (path, body, ip = "1.2.3.4") => gift(new Request("https://skill-studios.com" + path, { method: "POST", headers: { "Content-Type": "application/json", "x-nf-client-connection-ip": ip }, body: JSON.stringify(body) }));
const get = (path) => gift(new Request("https://skill-studios.com" + path, { headers: { "x-nf-client-connection-ip": "1.2.3.4" } }));
function stripeEvent(session, id) {
  const payload = JSON.stringify({ id, type: "checkout.session.completed", data: { object: session } }); const ts = Math.floor(Date.now() / 1000);
  const sig = createHmac("sha256", "whsec_lokal").update(`${ts}.${payload}`).digest("hex");
  return webhook(new Request("https://skill-studios.com/api/stripe/webhook", { method: "POST", headers: { "stripe-signature": `t=${ts},v1=${sig}` }, body: payload }));
}
let code = "";

test("Kauf startet Stripe Checkout mit Code und Widmung ohne Emojis", async () => {
  const r = await post("/api/gift/checkout", { tier: "39", recipientName: "Lena", fromName: "Tom", dedication: "Für dein bestes Jahr 💪 <b>los</b>", delivery: "self" });
  const d = await r.json(); assert.equal(r.status, 200, JSON.stringify(d)); assert.match(d.code, /^SKILL-[A-Z2-9]{4}-[A-Z2-9]{4}$/); code = d.code;
  const p = stripeCalls.at(-1); assert.equal(p.get("line_items[0][price_data][unit_amount]"), "3900"); assert.equal(p.get("metadata[purchase_type]"), "gift");
  const g = await store.getGift(code); assert.equal(g.status, "pending"); assert.equal(g.dedication, "Für dein bestes Jahr <b>los</b>");
});
test("Unbezahlt: Gutschein noch nicht abrufbar, Einlösen gesperrt", async () => {
  assert.equal((await get(`/api/gift/voucher?code=${code}`)).status, 202);
  const r = await post("/api/gift/redeem", { code, firstName: "Lena", lastName: "Test", email: "lena@example.com", phone: "0151 11111111", consent: true }, "9.9.9.1");
  assert.equal(r.status, 409);
});
test("Webhook: bezahlt, Mails an Käufer und Team, Widmung escaped", async () => {
  mails.length = 0;
  const r = await stripeEvent({ id: "cs_test_gift_1", mode: "payment", payment_status: "paid", amount_total: 3900, client_reference_id: code, metadata: { purchase_type: "gift", gift_code: code }, customer_details: { email: "tom@example.com", name: "Tom Test", phone: "+49 151 22222222" } }, "evt_gift_1");
  const d = await r.json(); assert.equal(d.gift.ok, true, JSON.stringify(d));
  assert.equal((await store.getGift(code)).status, "paid");
  const to = mails.map(m => [].concat(m.to).join()); assert.ok(to.includes("tom@example.com")); assert.ok(to.some(t => t.includes("info@")));
  const buyer = mails.find(m => [].concat(m.to).includes("tom@example.com")); assert.ok(buyer.html.includes("&lt;b&gt;los&lt;/b&gt;")); assert.ok(!buyer.html.includes("<b>los</b>")); assert.ok(buyer.html.includes(code));
  const again = await (await stripeEvent({ id: "cs_test_gift_1", mode: "payment", payment_status: "paid", amount_total: 3900, metadata: { purchase_type: "gift", gift_code: code } }, "evt_gift_2")).json();
  assert.equal(again.gift.note, "schon verarbeitet");
});
test("Gutschein abrufbar, Code-Schreibweise egal", async () => {
  const r = await get(`/api/gift/voucher?code=${code.toLowerCase().replace(/-/g, " ")}`); const d = await r.json();
  assert.equal(r.status, 200); assert.equal(d.recipientName, "Lena"); assert.equal(d.title, "3 Kurse und Körperscan");
});
test("Einlösen: einmal, Mails an Beschenkte, Team und Käufer, zweites Mal gesperrt", async () => {
  mails.length = 0;
  const r = await post("/api/gift/redeem", { code, firstName: "Lena", lastName: "Test", email: "lena@example.com", phone: "0151 11111111", consent: true }, "9.9.9.2");
  const d = await r.json(); assert.equal(r.status, 200, JSON.stringify(d)); assert.equal(d.next, `/probetraining?gutschein=${code}`);
  const to = mails.map(m => [].concat(m.to).join()); assert.ok(to.includes("lena@example.com")); assert.ok(to.includes("tom@example.com")); assert.ok(to.some(t => t.includes("info@")));
  const r2 = await post("/api/gift/redeem", { code, firstName: "X", lastName: "Y", email: "x@example.com", phone: "0151 33333333", consent: true }, "9.9.9.3");
  assert.equal(r2.status, 409);
});
test("Versand an den Beschenkten zum Wunschtag über gift-deliver", async () => {
  const r = await post("/api/gift/checkout", { tier: "39", recipientName: "Max", fromName: "Anna", delivery: "recipient", recipientEmail: "max@example.com", sendDate: "2099-01-01" }, "5.5.5.5");
  assert.equal(r.status, 400); // mehr als 60 Tage im Voraus
  const tomorrow = new Date(Date.now() + 86400000).toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
  const r2 = await post("/api/gift/checkout", { tier: "39", recipientName: "Max", fromName: "Anna", delivery: "recipient", recipientEmail: "max@example.com", sendDate: tomorrow }, "5.5.5.5");
  const c2 = (await r2.json()).code; mails.length = 0;
  await stripeEvent({ id: "cs_test_gift_2", mode: "payment", payment_status: "paid", amount_total: 3900, metadata: { purchase_type: "gift", gift_code: c2 }, customer_details: { email: "anna@example.com", name: "Anna Test" } }, "evt_gift_3");
  assert.ok(!mails.some(m => [].concat(m.to).includes("max@example.com")), "noch nicht an Max");
  assert.equal((await store.listGiftDue()).length, 1);
  await deliver(); assert.ok(!mails.some(m => [].concat(m.to).includes("max@example.com")), "Wunschtag morgen, noch nicht");
});

test("75 € ist aus dem Verkauf (Boris 6.12.2026)", async () => {
  const r = await post("/api/gift/checkout", { tier: "75", recipientName: "Lena", fromName: "Tom", delivery: "self" }, "7.7.7.7");
  assert.equal(r.status, 400);
});
