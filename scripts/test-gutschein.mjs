/* Test Weihnachtsgutschein (gift.mts, stripe-webhook.mts, gift-deliver.mts) in Node, ohne Netz: Stripe und Resend werden nachgebildet,
   Magicline läuft im Dry-Run, Speicher ist der In-Memory-Ersatz aus lib/store.ts. Erfundene Testpersonen. Aufruf: npm run test:gutschein */
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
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
test("Bezahlt, noch nicht eingelöst: Namen, Widmung und Angebot für Dankeseite, Druck und Einlöseseite wie bisher", async () => {
  const d = await (await get(`/api/gift/voucher?code=${code}`)).json();
  assert.equal(d.status, "paid"); assert.equal(d.code, code); assert.equal(d.price, 39);
  assert.deepEqual([d.recipientName, d.fromName, d.dedication, d.delivery, d.sendDate], ["Lena", "Tom", "Für dein bestes Jahr <b>los</b>", "self", null]);
});
test("Einlösen: einmal, Mails an Beschenkte, Team und Käufer, zweites Mal gesperrt", async () => {
  mails.length = 0;
  const r = await post("/api/gift/redeem", { code, firstName: "Lena", lastName: "Test", email: "lena@example.com", phone: "0151 11111111", consent: true }, "9.9.9.2");
  const d = await r.json(); assert.equal(r.status, 200, JSON.stringify(d)); assert.equal(d.next, "/probetraining", "weiter ohne Code in der Adresse");
  assert.equal(d.status, "redeemed"); assert.equal(d.title, "3 Kurse und Körperscan");
  for (const s of ["Lena", "Tom", "bestes Jahr"]) assert.ok(!JSON.stringify(d).includes(s), "nicht in der Antwort: " + s);
  const to = mails.map(m => [].concat(m.to).join()); assert.ok(to.includes("lena@example.com")); assert.ok(to.includes("tom@example.com")); assert.ok(to.some(t => t.includes("info@")));
  const rec = mails.find(m => [].concat(m.to).includes("lena@example.com"));
  assert.ok(rec.html.includes('/probetraining"'), "Terminwahl verlinkt"); assert.ok(!rec.html.includes("gutschein="), "ohne Code im Link"); assert.ok(!rec.html.includes(code));
  const r2 = await post("/api/gift/redeem", { code, firstName: "X", lastName: "Y", email: "x@example.com", phone: "0151 33333333", consent: true }, "9.9.9.3");
  assert.equal(r2.status, 409);
});
test("Eingelöst: der Code nennt nur noch Angebot und Stand, ohne Namen, Widmung und Versandtag, gespeichert bleibt alles", async () => {
  for (const c of [code, code.toLowerCase().replace(/-/g, " ")]) {
    const r = await get(`/api/gift/voucher?code=${encodeURIComponent(c)}`); const d = await r.json();
    assert.equal(r.status, 200); assert.equal(r.headers.get("cache-control"), "no-store");
    assert.equal(d.status, "redeemed"); assert.equal(d.code, code); assert.equal(d.title, "3 Kurse und Körperscan"); assert.equal(d.price, 39);
    assert.deepEqual([d.recipientName, d.fromName, d.dedication, d.sendDate], ["", "", "", null]);
    for (const s of ["Lena", "Tom", "bestes Jahr", "example.com", "0151"]) assert.ok(!JSON.stringify(d).includes(s), "nicht in der Antwort: " + s);
  }
  const g = await store.getGift(code);
  assert.equal(g.recipientName, "Lena"); assert.equal(g.fromName, "Tom"); assert.equal(g.redeemer.email, "lena@example.com");
  /* Zweiter Versuch: gesperrt wie bisher, ohne Angaben aus dem Gutschein */
  const r2 = await post("/api/gift/redeem", { code, firstName: "Mallory", lastName: "Test", email: "mallory@example.com", phone: "0151 44444444", consent: true }, "9.9.9.4");
  const d2 = await r2.json(); assert.equal(r2.status, 409); assert.equal(d2.redeemed, true);
  for (const s of ["Lena", "Tom", "bestes Jahr"]) assert.ok(!JSON.stringify(d2).includes(s), "nicht in der Antwort: " + s);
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
/* Am Ende, damit die Zählung fälliger Versände oben unverändert bleibt */
test("Mit Versand an den Beschenkten: Versandtag bis zum Einlösen, danach ohne", async () => {
  const tomorrow = new Date(Date.now() + 86400000).toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
  const c3 = (await (await post("/api/gift/checkout", { tier: "39", recipientName: "Kim", fromName: "Ole", dedication: "Viel Spaß", delivery: "recipient", recipientEmail: "kim@example.com", sendDate: tomorrow }, "6.6.6.6")).json()).code;
  await stripeEvent({ id: "cs_test_gift_3", mode: "payment", payment_status: "paid", amount_total: 3900, metadata: { purchase_type: "gift", gift_code: c3 }, customer_details: { email: "ole@example.com", name: "Ole Test" } }, "evt_gift_4");
  let d = await (await get(`/api/gift/voucher?code=${c3}`)).json();
  assert.deepEqual([d.status, d.recipientName, d.fromName, d.dedication, d.delivery, d.sendDate], ["paid", "Kim", "Ole", "Viel Spaß", "recipient", tomorrow]);
  const r = await post("/api/gift/redeem", { code: c3, firstName: "Kim", lastName: "Test", email: "kim@example.com", phone: "0151 55555555", consent: true }, "9.9.9.5");
  assert.equal(r.status, 200);
  d = await (await get(`/api/gift/voucher?code=${c3}`)).json();
  assert.deepEqual([d.status, d.recipientName, d.fromName, d.dedication, d.delivery, d.sendDate], ["redeemed", "", "", "", "recipient", null]);
  assert.ok(!JSON.stringify(d).includes(tomorrow) && !JSON.stringify(d).includes("kim@"), "kein Versandtag und keine Adresse");
});

/* Wortlaut (Boris 15.12.2026, "Gespräch mit Coach passt nicht"). Der Starttermin des Gutscheins heißt Check-up zum Start mit 3D Körperscan
   und Trainingsplan, ohne "neuer", es ist der erste Plan. Gilt für GIFT_TIERS (Seite, Einlöseseite, Mails) und den Teaser im Shop. */
const CHECKUP = "Check-up zum Start mit 3D Körperscan und Trainingsplan";
const { GIFT_TIERS } = await import("../src/lib/weihnachten.ts");
test("Wortlaut: kein Text in GIFT_TIERS nennt ein Gespräch, nur Punkt, Komma und Fragezeichen", () => {
  for (const t of Object.values(GIFT_TIERS)) for (const [k, v] of Object.entries(t)) for (const s of [v].flat().map(String)) {
    assert.doesNotMatch(s, /Gespräch/i, `${t.id}.${k}`);
    assert.doesNotMatch(s, /[:;!–—]|\s-\s/, `${t.id}.${k}`);
  }
});
test("Wortlaut: Gutschein 39 nennt genau den Check-up zum Start, 75 dazu den zweiten Scan", () => {
  assert.deepEqual(GIFT_TIERS["39"].items, ["3 Kurse deiner Wahl, Coach in jeder Class", CHECKUP, "Getränke, Handtuch und Dusche"]);
  assert.deepEqual(GIFT_TIERS["75"].items, ["4 Wochen Gym komplett", "4 Kurse, Coach in jeder Class", `${CHECKUP}, zweiter Scan am Ende`, "Getränke, Handtuch und Dusche"]);
});
test("Wortlaut: staffTodo beider Gutscheine nennt dem Team den Trainingsplan, ohne Punkt am Ende (den setzt die Mail)", () => {
  for (const t of Object.values(GIFT_TIERS)) {
    assert.match(t.staffTodo, /Trainingsplan/, t.id);
    assert.doesNotMatch(t.staffTodo, /[.,]\s*$/, t.id);
  }
});
test("Wortlaut: Teaser in src/pages/Shop.tsx ohne Coach-Gespräch, mit Check-up und Trainingsplan", () => {
  const shop = readFileSync(new URL("../src/pages/Shop.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(shop, /Coach-Gespräch/, "Shop.tsx nennt Coach-Gespräch");
  assert.ok(shop.includes("3 Kurse mit Coach, dazu Check-up mit 3D Körperscan und Trainingsplan. Mit Namen und deiner Widmung."), "Teaser");
});
test("Wortlaut: Mail ans Team beim Einlösen nennt den Trainingsplan, Satzzeichen stimmen (beide Gutscheine)", async () => {
  const { sendGiftRedeemed } = await import(F + "lib/gift.ts");
  for (const tier of ["39", "75"]) {
    mails.length = 0;
    await sendGiftRedeemed({ code: "SKILL-PLAN-TEST", tier, amount: Number(tier), recipientName: "Lena", dedication: "", fromName: "Tom", delivery: "self", status: "redeemed",
      createdAt: new Date().toISOString(), redeemer: { firstName: "Lena", lastName: "Test", email: "lena@example.com", phone: "0151 11111111" } });
    const staff = mails.find(m => m.subject.startsWith("Gutschein eingelöst"));
    const todo = staff.html.match(/<p><strong>Zu tun:<\/strong> (.*?)<\/p>/)?.[1] ?? "";
    assert.match(todo, /\. Beim Check-up zum Start den Trainingsplan erstellen\. Scan-Termin bestätigen, falls er nicht selbst bucht/, tier);
    assert.doesNotMatch(todo, /\.\s*\.|,\s*\./, tier);
    for (const m of mails) assert.doesNotMatch(m.html, /Gespräch/, `${tier} ${m.subject}`);
  }
});
