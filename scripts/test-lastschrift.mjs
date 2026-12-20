/* Test Lastschrift (SEPA) im Stripe-Webhook (stripe-webhook.mts) in Node, ohne Netz: Resend wird nachgebildet, Speicher ist der
   In-Memory-Ersatz aus lib/store.ts, Magicline im Dry-Run. Erfundene Testpersonen. Aufruf: npm run test:lastschrift
   Ablauf bei Stripe: checkout.session.completed mit payment_status "unpaid", Tage später checkout.session.async_payment_succeeded mit "paid"
   (oder async_payment_failed). Vor dem 20.12.2026 ging der zweite Schritt verloren: Kauf bezahlt, aber kein Guthaben und keine Mail. */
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
const mails = [];
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u === "https://api.resend.com/emails") { mails.push(JSON.parse(init.body)); return new Response("{}", { status: 200 }); }
  throw new Error("Netz im Test gesperrt: " + u);
};
Object.assign(process.env, { RESEND_API_KEY: "re_test", STRIPE_WEBHOOK_SECRET: "whsec_lokal", MAGICLINE_DRY_RUN: "1" });
delete process.env.META_CAPI_TOKEN;
const F = "../netlify/functions/";
const webhook = (await import(F + "stripe-webhook.mts")).default;
const store = await import(F + "lib/store.ts");
function send(type, session, id) {
  const payload = JSON.stringify({ id, type, data: { object: session } }); const ts = Math.floor(Date.now() / 1000);
  const sig = createHmac("sha256", "whsec_lokal").update(`${ts}.${payload}`).digest("hex");
  return webhook(new Request("https://skill-studios.com/api/stripe/webhook", { method: "POST", headers: { "stripe-signature": `t=${ts},v1=${sig}` }, body: payload })).then(r => r.json());
}
const to = () => mails.map(m => [].concat(m.to).join());
const PT = { id: "cs_test_lastschrift_pt10", mode: "payment", status: "complete", amount_total: 90000, metadata: { product_id: "pt-10er", purchase_type: "shop" },
  customer_details: { email: "lena.lastschrift@example.com", name: "Lena Lastschrift", phone: "+49 151 11111111" } };

test("Abschluss mit Lastschrift (unbezahlt): nichts verbucht, keine Mail", async () => {
  mails.length = 0;
  const d = await send("checkout.session.completed", { ...PT, payment_status: "unpaid" }, "evt_ls_1");
  assert.equal(d.ignored, "not a paid shop purchase", JSON.stringify(d));
  assert.equal(await store.getTicket("lena.lastschrift@example.com"), null);
  assert.equal(mails.length, 0);
});
test("Lastschrift eingegangen: PT-Guthaben und Mails wie beim Kartenkauf", async () => {
  mails.length = 0;
  const d = await send("checkout.session.async_payment_succeeded", { ...PT, payment_status: "paid" }, "evt_ls_2");
  assert.equal(d.ptCredits, 10, JSON.stringify(d));
  const t = await store.getTicket("lena.lastschrift@example.com");
  assert.equal(t.ptCredits, 10); assert.equal(t.purchases.length, 1); assert.equal(t.purchases[0].sessionId, PT.id);
  assert.ok(to().includes("lena.lastschrift@example.com"), "Mail an den Käufer"); assert.ok(to().some(x => x.includes("info@")), "Mail ans Team");
});
test("Dasselbe Ereignis noch einmal (Stripe wiederholt): nur einmal verbucht", async () => {
  const d = await send("checkout.session.async_payment_succeeded", { ...PT, payment_status: "paid" }, "evt_ls_2");
  assert.equal(d.duplicate, true);
  assert.equal((await store.getTicket("lena.lastschrift@example.com")).ptCredits, 10);
});
test("Lastschrift geplatzt: Info ans Team, nichts verbucht, kein Freitext aus der Sitzung in der Mail", async () => {
  mails.length = 0;
  const d = await send("checkout.session.async_payment_failed", { id: "cs_test_lastschrift_fail", mode: "payment", status: "complete", payment_status: "unpaid", amount_total: 2000,
    metadata: { product_id: "drop-in", purchase_type: "shop" }, customer_details: { email: "max.platzt@example.com", name: "<b>Max</b>" } }, "evt_ls_3");
  assert.equal(d.asyncFailed, true, JSON.stringify(d));
  assert.equal(await store.getTicket("max.platzt@example.com"), null);
  assert.equal(mails.length, 1); assert.ok(to()[0].includes("info@"));
  assert.match(mails[0].subject, /Lastschrift fehlgeschlagen/);
  assert.ok(mails[0].html.includes("max.platzt@example.com") && mails[0].html.includes("cs_test_lastschrift_fail") && mails[0].html.includes("20 €"));
  assert.ok(!mails[0].html.includes("<b>Max</b>"));
});
test("Kartenkauf unverändert: bezahlt beim Abschluss, sofort verbucht", async () => {
  mails.length = 0;
  const d = await send("checkout.session.completed", { id: "cs_test_karte_dropin", mode: "payment", status: "complete", payment_status: "paid", amount_total: 2000,
    metadata: { product_id: "drop-in", purchase_type: "shop" }, customer_details: { email: "karl.karte@example.com", name: "Karl Karte" } }, "evt_ls_4");
  assert.equal(d.credits, 1, JSON.stringify(d));
  assert.ok(to().includes("karl.karte@example.com"));
});
test("Andere Ereignisse bleiben unbeachtet", async () => {
  const d = await send("payment_intent.processing", { id: "pi_test" }, "evt_ls_5");
  assert.equal(d.ignored, "payment_intent.processing");
});
test("PT-Einzeltermin 110 €: über die Metadaten des neuen Links und ohne Metadaten über den Betrag erkannt", async () => {
  mails.length = 0;
  const a = await send("checkout.session.completed", { id: "cs_test_pt_single_md", mode: "payment", status: "complete", payment_status: "paid", amount_total: 11000,
    metadata: { product_id: "pt-single", purchase_type: "shop" }, customer_details: { email: "paula.pt@example.com", name: "Paula PT" } }, "evt_pt_1");
  assert.equal(a.ptCredits, 1, JSON.stringify(a));
  const b = await send("checkout.session.completed", { id: "cs_test_pt_single_betrag", mode: "payment", status: "complete", payment_status: "paid", amount_total: 11000,
    metadata: {}, customer_details: { email: "pia.pt@example.com", name: "Pia PT" } }, "evt_pt_2");
  assert.equal(b.ptCredits, 1, JSON.stringify(b));
  assert.ok(mails.some(m => [].concat(m.to).includes("paula.pt@example.com") && /Einzeltermin/.test(m.html + m.subject)));
});
