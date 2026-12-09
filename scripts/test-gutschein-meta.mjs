/* Test Weihnachtsgutschein und Meta Conversions API: Der Webhook meldet nichts an Meta. Einen bezahlten Gutschein meldet erst die Bestätigung
   der Dankeseite (POST /api/gift/purchase, gift.mts), und nur, wenn die Cookie-Wahl beim Bestellen und auf der Dankeseite "Marketing
   akzeptieren" ist (META_CAPI_ALWAYS wirkt nicht), nur mit der Stripe-Sitzung des Gutscheins, nie bei einem Kauf am Studio-iPad
   (src/lib/studio.ts), höchstens einmal. Black Month (Payment Link ohne Cookie-Wahl) nie. Eine Einlösung während der Mails oder während der
   Meldung an Meta bleibt erhalten, Webhook und Bestätigung schreiben nur ohne Zwischenänderung (patchGift) und warten höchstens etwa 2,5 s
   auf eine laufende Einlösung. Ohne Netz: graph.facebook.com, Stripe und Resend nachgebildet, Magicline im
   Trockenlauf. Netlify Blobs als Speicher im Arbeitsspeicher, der wie der echte Dienst jeden Datensatz als JSON ablegt: Jedes Lesen liefert
   eine eigene Kopie, ein vergessenes Speichern fällt also auf. Token erfunden, erfundene Testpersonen. Eigener Prozess, weil
   lib/meta-capi.ts das Token beim Import liest. Aufruf: npm run test:gutschein */
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { createHash, createHmac } from "node:crypto";
const BLOBS = `const stores = new Map(); let n = 0;
export function getStore(opts) {
  const name = typeof opts === "string" ? opts : opts.name; const m = stores.get(name) || new Map(); stores.set(name, m);
  const read = (v, o) => (o && o.type === "json") ? JSON.parse(v.data) : v.data;
  const put = (key, data, o) => { const cur = m.get(key);
    if (o && o.onlyIfNew && cur !== undefined) return { modified: false };
    if (o && o.onlyIfMatch && (!cur || cur.etag !== o.onlyIfMatch)) return { modified: false };
    const etag = "e" + (++n); m.set(key, { data, etag }); return { modified: true, etag }; };
  return {
    async get(key, o) { const v = m.get(key); const r = v === undefined ? null : read(v, o); if (globalThis.__nachDemLesen) await globalThis.__nachDemLesen(name, key); return r; },
    async getWithMetadata(key, o) { const v = m.get(key); const r = v === undefined ? null : { data: read(v, o), etag: v.etag, metadata: {} }; if (globalThis.__nachDemLesen) await globalThis.__nachDemLesen(name, key); return r; },
    async setJSON(key, value, o) { return put(key, JSON.stringify(value), o); },
    async set(key, value, o) { return put(key, String(value), o); },
    async list(o) { const p = (o && o.prefix) || ""; return { blobs: [...m.keys()].filter(k => k.startsWith(p)).map(key => ({ key, etag: m.get(key).etag })), directories: [] }; },
    async delete(key) { m.delete(key); },
  };
}`;
const BLOBS_URL = "data:text/javascript," + encodeURIComponent(BLOBS);
register("data:text/javascript," + encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  if (spec === "@netlify/blobs") return { url: ${JSON.stringify(BLOBS_URL)}, shortCircuit: true };
  try { return await next(spec, ctx); }
  catch (e) { if ((spec.startsWith("./") || spec.startsWith("../")) && !/\\.[mc]?[jt]sx?$/.test(spec)) return next(spec + ".ts", ctx); throw e; }
}`));
const mails = []; const meta = []; const ctl = { onMeta: null, onMail: null };
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u === "https://api.resend.com/emails") { const m = JSON.parse(init.body); mails.push(m); if (ctl.onMail) await ctl.onMail(m); return new Response("{}", { status: 200 }); }
  if (u.startsWith("https://api.stripe.com/v1/checkout/sessions")) return new Response(JSON.stringify({ id: "cs_test_meta", url: "https://checkout.stripe.com/c/pay/cs_test_meta" }), { status: 200 });
  if (u.startsWith("https://graph.facebook.com/")) { meta.push({ url: u, body: JSON.parse(init.body) }); if (ctl.onMeta) await ctl.onMeta(); return new Response('{"events_received":1}', { status: 200 }); }
  throw new Error("Netz im Test gesperrt: " + u);
};
Object.assign(process.env, { RESEND_API_KEY: "re_test", STRIPE_SECRET_KEY: "sk_test_lokal", STRIPE_WEBHOOK_SECRET: "whsec_lokal", GIFT_OPEN: "1", MAGICLINE_DRY_RUN: "1",
  META_CAPI_TOKEN: "erfundenes_token_nur_fuer_den_test_0123456789" });
delete process.env.META_CAPI_ALWAYS; delete process.env.META_CAPI_TEST_CODE;
const F = "../netlify/functions/";
const gift = (await import(F + "gift.mts")).default;
const webhook = (await import(F + "stripe-webhook.mts")).default;
const store = await import(F + "lib/store.ts");
const post = (path, body, ip) => gift(new Request("https://skill-studios.com" + path, { method: "POST", headers: { "Content-Type": "application/json", "x-nf-client-connection-ip": ip }, body: JSON.stringify(body) }));
function stripeEvent(session, id) {
  const payload = JSON.stringify({ id, type: "checkout.session.completed", data: { object: session } }); const ts = Math.floor(Date.now() / 1000);
  const sig = createHmac("sha256", "whsec_lokal").update(`${ts}.${payload}`).digest("hex");
  return webhook(new Request("https://skill-studios.com/api/stripe/webhook", { method: "POST", headers: { "stripe-signature": `t=${ts},v1=${sig}` }, body: payload }));
}
const paidSession = (n, code) => ({ id: `cs_test_meta_${n}`, mode: "payment", payment_status: "paid", amount_total: 3900, client_reference_id: code, metadata: { purchase_type: "gift", gift_code: code },
  customer_details: { email: `kaeufer${n}@example.com`, name: "Tom Test", phone: "+49 151 00000000" } });
/** Bestellen mit der Cookie-Wahl der Seite (cookies, extra wie studio), noch nicht bezahlt. */
async function order(n, cookies, extra = {}) {
  const body = { tier: "39", recipientName: "Lena", fromName: "Tom", delivery: "self", ...(cookies === undefined ? {} : { cookies }), ...extra };
  const r = await post("/api/gift/checkout", body, `7.7.7.${n}`); const d = await r.json(); assert.equal(r.status, 200, JSON.stringify(d));
  return d.code;
}
/** Bestellen, dann bezahlen. Rückgabe: Code, Datensatz vor und nach dem Webhook (je frisch gelesen). */
async function buy(n, cookies, extra = {}) {
  const code = await order(n, cookies, extra);
  const before = await store.getGift(code);
  const w = await stripeEvent(paidSession(n, code), `evt_meta_${n}`);
  const wd = await w.json(); assert.equal(w.status, 200, JSON.stringify(wd)); assert.equal(wd.gift?.ok, true, JSON.stringify(wd));
  return { code, before, after: await store.getGift(code) };
}
const redeem = (code, who, ip) => post("/api/gift/redeem", { code, firstName: who, lastName: "Test", email: `${who.toLowerCase()}@example.com`, phone: "0151 12345678", consent: true }, ip);
/** Dankeseite bestätigt den Kauf mit ihrer Cookie-Wahl in diesem Moment (src/pages/WeihnachtenDanke.tsx). */
const confirm = (n, code, consent, session = `cs_test_meta_${n}`) => post("/api/gift/purchase", { code, session, ...(consent === undefined ? {} : { consent }) }, `8.8.${n}.1`);
const WAIT = "wartet auf die Dankeseite";

test("Mit Zustimmung beim Bestellen und auf der Dankeseite: Kauf geht genau einmal an Meta, Kontaktdaten nur gehasht, Ergebnis im Datensatz", async () => {
  const n0 = meta.length;
  const { code, before, after: paid } = await buy(1, "accepted");
  assert.equal(before.cookieConsent, "accepted"); assert.equal(before.studio, undefined);
  assert.equal(meta.length, n0, "der Webhook meldet nichts");
  assert.equal(paid.capi?.sent, false); assert.equal(paid.capi?.note, WAIT);
  const r = await confirm(1, code, "accepted");
  assert.equal(r.status, 200); assert.deepEqual(await r.json(), { ok: true }, "Antwort ohne Angaben zum Gutschein");
  assert.equal(meta.length, n0 + 1);
  const ev = meta.at(-1).body.data[0];
  /* event_id: pseudonyme Kennung aus der Stripe-Sitzung (eventIdFor, im Browser trackerId auf /weihnachten/danke), nicht die Sitzung selbst */
  assert.equal(ev.event_name, "Purchase"); assert.equal(ev.event_id, "e_" + createHash("sha256").update("skill-cgn:cs_test_meta_1").digest("hex").slice(0, 32)); assert.equal(ev.custom_data.value, 39); assert.equal(ev.custom_data.content_name, "Weihnachtsgutschein");
  /* Kontaktdaten: E-Mail, Telefon, Vor- und Nachname nur als SHA-256 (64 Hex-Zeichen), nichts davon im Klartext irgendwo in der Meldung */
  for (const k of ["em", "ph", "fn", "ln"]) { assert.equal(ev.user_data[k]?.length, 1, k + " fehlt"); assert.match(ev.user_data[k][0], /^[0-9a-f]{64}$/, k + " nicht gehasht"); }
  const sha = (v) => createHash("sha256").update(v).digest("hex");
  assert.equal(ev.user_data.em[0], sha("kaeufer1@example.com")); assert.equal(ev.user_data.fn[0], sha("tom")); assert.equal(ev.user_data.ln[0], sha("test"));
  const raw = JSON.stringify(meta.at(-1).body).toLowerCase();
  for (const plain of ["kaeufer1@example.com", "kaeufer1", "151 00000000", "15100000000", "tom test", "\"tom\"", "\"test\""]) assert.ok(!raw.includes(plain), "Klartext in der Meldung: " + plain);
  assert.equal(ev.event_source_url, "https://skill-studios.com/weihnachten/danke", "Adresse ohne Gutscheincode und Sitzung");
  assert.ok(!raw.includes(code.toLowerCase()), "Gutscheincode in der Meldung an Meta");
  assert.equal((await confirm(1, code, "accepted")).status, 200);
  assert.equal(meta.length, n0 + 1, "zweite Bestätigung meldet nicht noch einmal");
  const after = await store.getGift(code);
  assert.equal(after.status, "paid"); assert.equal(after.capi?.sent, true); assert.ok(after.mails?.buyer && after.mails.buyer !== "failed", "Mail an den Käufer nicht vermerkt");
});
test("Widerruf zwischen Bestellen und Dankeseite: nichts an Meta", async () => {
  const n0 = meta.length;
  const { code, after } = await buy(12, "accepted");
  assert.equal(after.capi?.note, WAIT);
  for (const c of ["denied", undefined, null, "ja", true]) { const r = await confirm(12, code, c); assert.equal(r.status, 200, String(c)); assert.deepEqual(await r.json(), { ok: true }); }
  assert.equal(meta.length, n0, "Meta darf nichts bekommen");
  assert.equal((await store.getGift(code)).capi?.note, WAIT, "Vermerk unverändert");
});
test("Bestätigung nur mit der Stripe-Sitzung des Gutscheins, nur bezahlt, nur bis 24 Stunden nach der Zahlung", async () => {
  const n0 = meta.length;
  const code = await order(13, "accepted");
  assert.equal((await confirm(13, code, "accepted")).status, 200, "unbezahlt");
  assert.equal(meta.length, n0, "unbezahlt: nichts an Meta");
  await stripeEvent(paidSession(13, code), "evt_meta_13");
  const other = (await buy(14, "accepted")).code;
  assert.equal((await confirm(13, code, "accepted", "cs_test_meta_14")).status, 200, "Sitzung eines anderen Gutscheins");
  assert.equal((await confirm(13, other, "accepted", "cs_test_meta_13")).status, 200, "Code eines anderen Gutscheins");
  assert.equal(meta.length, n0, "fremde Sitzung: nichts an Meta");
  for (const session of ["", "kaputt", "cs_", "cs_test_meta_13?x=1"]) assert.equal((await confirm(13, code, "accepted", session)).status, 400, session);
  assert.equal((await post("/api/gift/purchase", { code: "", session: "cs_test_meta_13", consent: "accepted" }, "8.8.13.2")).status, 400);
  await store.patchGift(other, g => { g.paidAt = new Date(Date.now() - 25 * 3600000).toISOString(); });
  assert.equal((await confirm(14, other, "accepted")).status, 200);
  assert.equal(meta.length, n0, "zu spät: nichts an Meta");
  assert.equal((await confirm(13, code, "accepted")).status, 200);
  assert.equal(meta.length, n0 + 1, "eigene Sitzung, bezahlt: gemeldet");
});
test("Nur notwendige: nichts an Meta, Grund im gespeicherten Datensatz, Mails wie immer", async () => {
  const n0 = meta.length; mails.length = 0;
  const { code, before, after } = await buy(2, "denied");
  assert.equal(before.cookieConsent, "denied");
  assert.equal((await confirm(2, code, "accepted")).status, 200, "Zustimmung erst auf der Dankeseite");
  assert.equal(meta.length, n0, "Meta darf nichts bekommen");
  assert.equal(after.status, "paid"); assert.equal(after.capi?.sent, false); assert.equal(after.capi?.note, "keine Cookie-Zustimmung");
  assert.ok(mails.some(m => [].concat(m.to).includes("kaeufer2@example.com")), "Mail an den Käufer fehlt");
  assert.ok(after.mails?.buyer && after.mails.buyer !== "failed" && after.mails.staff, "Mails nicht vermerkt");
});
test("Ohne Angabe (Seite noch im alten Stand geladen) oder unbekannter Wert: nichts an Meta", async () => {
  const n0 = meta.length;
  const a = await buy(3, undefined); const b = await buy(4, "ja");
  assert.equal(a.before.cookieConsent, undefined); assert.equal(b.before.cookieConsent, undefined);
  await confirm(3, a.code, "accepted"); await confirm(4, b.code, "accepted");
  assert.equal(meta.length, n0);
  assert.equal(a.after.capi?.sent, false); assert.equal(b.after.capi?.sent, false);
});
test("Studio-iPad: gespeicherte Zustimmung des Geräts zählt nicht, nichts an Meta, auch nicht mit META_CAPI_ALWAYS=true", async () => {
  const n0 = meta.length;
  const a = await buy(5, "accepted", { studio: true });
  assert.equal(a.before.studio, true); assert.equal(a.before.cookieConsent, "denied");
  assert.equal(a.after.capi?.sent, false); assert.equal(a.after.capi?.note, "Kauf am Studio-iPad");
  await confirm(5, a.code, "accepted");
  process.env.META_CAPI_ALWAYS = "true";
  try { const b = await buy(6, "accepted", { studio: true }); await confirm(6, b.code, "accepted"); } finally { delete process.env.META_CAPI_ALWAYS; }
  assert.equal(meta.length, n0, "Meta darf nichts bekommen");
  const c = await buy(7, "accepted", { studio: "ja" });
  assert.equal(c.before.studio, undefined, "nur true zählt als Studio-iPad");
  await confirm(7, c.code, "accepted");
  assert.equal(meta.length, n0 + 1);
});
test("META_CAPI_ALWAYS=true wirkt nicht: ohne Zustimmung nichts an Meta", async () => {
  const n0 = meta.length;
  process.env.META_CAPI_ALWAYS = "true";
  let a;
  try { a = await buy(8, "denied"); await confirm(8, a.code, "accepted"); await confirm(8, a.code, "denied"); } finally { delete process.env.META_CAPI_ALWAYS; }
  assert.equal(meta.length, n0, "Meta darf nichts bekommen");
  assert.equal(a.after.capi?.sent, false); assert.equal(a.after.capi?.note, "keine Cookie-Zustimmung");
});
test("Doppelter Webhook: kein zweites Ereignis an Meta", async () => {
  const { code } = await buy(9, "accepted"); await confirm(9, code, "accepted"); const n0 = meta.length;
  const again = await (await stripeEvent({ id: "cs_test_meta_9", mode: "payment", payment_status: "paid", amount_total: 3900, metadata: { purchase_type: "gift", gift_code: code } }, "evt_meta_9b")).json();
  assert.equal(again.gift?.note, "schon verarbeitet"); assert.equal(meta.length, n0);
  assert.equal((await store.getGift(code)).capi?.sent, true, "Ergebnis der Meldung bleibt");
});
test("Zwei Bestätigungen gleichzeitig (zweiter Tab, Wiederholung): genau eine Meldung", async () => {
  const { code } = await buy(16, "accepted"); const n0 = meta.length;
  const rs = await Promise.all([confirm(16, code, "accepted"), confirm(16, code, "accepted"), confirm(16, code, "accepted")]);
  assert.ok(rs.every(r => r.status === 200 || r.status === 409), rs.map(r => r.status).join(","));
  assert.equal(meta.length, n0 + 1);
  assert.equal((await store.getGift(code)).capi?.sent, true);
});
test("Zweite Bestätigung, während die erste Meldung an Meta noch läuft: keine zweite Meldung (Vormerkung im Datensatz)", async () => {
  const { code } = await buy(18, "accepted"); const n0 = meta.length; let second = null;
  ctl.onMeta = async () => { ctl.onMeta = null; second = (await confirm(18, code, "accepted")).status; };
  try { assert.equal((await confirm(18, code, "accepted")).status, 200); } finally { ctl.onMeta = null; }
  assert.equal(second, 200, "zweite Bestätigung antwortet, meldet aber nichts");
  assert.equal(meta.length, n0 + 1);
  assert.equal((await store.getGift(code)).capi?.sent, true);
});
test("Bestätigung während der Mails nach der Zahlung: gemeldet, der Webhook überschreibt das Ergebnis nicht", async () => {
  const code = await order(17, "accepted"); const n0 = meta.length; let status = null;
  ctl.onMail = async () => { ctl.onMail = null; status = (await confirm(17, code, "accepted")).status; };
  try { assert.equal((await stripeEvent(paidSession(17, code), "evt_meta_17")).status, 200); } finally { ctl.onMail = null; }
  assert.equal(status, 200); assert.equal(meta.length, n0 + 1);
  const g = await store.getGift(code);
  assert.equal(g.capi?.sent, true, "Vermerk des Webhooks über dem Ergebnis"); assert.ok(g.mails?.buyer && g.mails?.staff, "Mail-Vermerke fehlen");
});
test("Einlösung hält die Sperre: Bestätigung wartet höchstens etwa 2,5 s, meldet dann nichts (409), danach genau einmal", async () => {
  const { code } = await buy(15, "accepted"); const n0 = meta.length;
  const key = "gift-redeem/" + code; const lock = await store.acquireLock(key, 60000); assert.ok(lock);
  const t0 = Date.now(); let r;
  try { r = await confirm(15, code, "accepted"); } finally { await store.releaseLock(key, lock); }
  const ms = Date.now() - t0;
  assert.equal(r.status, 409); assert.ok(ms >= 2000 && ms < 3500, `${ms} ms`); assert.equal(meta.length, n0);
  assert.equal((await confirm(15, code, "accepted")).status, 200); assert.equal(meta.length, n0 + 1);
});
test("Einlösung, während die Meldung an Meta läuft: bleibt eingelöst, keine zweite Einlösung", async () => {
  const { code } = await buy(10, "accepted"); let first = null;
  ctl.onMeta = async () => { ctl.onMeta = null; first = (await redeem(code, "Lena", "9.9.9.1")).status; };
  try { assert.equal((await confirm(10, code, "accepted")).status, 200); } finally { ctl.onMeta = null; }
  assert.equal(first, 200, "erste Einlösung");
  const g = await store.getGift(code);
  assert.equal(g.status, "redeemed"); assert.equal(g.redeemer?.firstName, "Lena"); assert.ok(g.redeemedAt);
  assert.equal(g.capi?.sent, true, "Ergebnis der Meldung fehlt"); assert.ok(g.mails?.buyer && g.mails?.redeemedStaff, "Mails nicht vermerkt");
  assert.equal((await redeem(code, "Mallory", "9.9.9.2")).status, 409, "zweite Einlösung muss scheitern");
});
test("Einlösung, während die Mails nach der Zahlung rausgehen: bleibt eingelöst, keine zweite Einlösung", async () => {
  const code = await order(11, "denied"); let first = null, fired = false;
  ctl.onMail = async () => { if (fired) return; fired = true; first = (await redeem(code, "Lena", "9.9.9.3")).status; };
  const w = await stripeEvent(paidSession(11, code), "evt_meta_11"); ctl.onMail = null; assert.equal(w.status, 200);
  assert.equal(first, 200, "erste Einlösung");
  const g = await store.getGift(code);
  assert.equal(g.status, "redeemed"); assert.equal(g.redeemer?.firstName, "Lena");
  assert.ok(g.mails?.buyer && g.mails?.staff && g.mails?.redeemedStaff, "Mails nicht vermerkt"); assert.equal(g.capi?.note, "keine Cookie-Zustimmung");
  assert.equal((await redeem(code, "Mallory", "9.9.9.4")).status, 409, "zweite Einlösung muss scheitern");
});
test("Speichern nur ohne Zwischenänderung: eine fremde Speicherung zwischen Lesen und Schreiben bleibt erhalten", async () => {
  const code = await order(20, "accepted"); let calls = 0;
  const ok = await store.patchGift(code, g => {
    calls++;
    /* genau zwischen Lesen und Schreiben speichert jemand anderes, wie eine Einlösung */
    if (calls === 1) store.saveGift({ ...JSON.parse(JSON.stringify(g)), status: "redeemed", redeemedAt: "2026-12-08T10:00:00.000Z" });
    g.capi = { at: "2026-12-08T10:00:01.000Z", sent: false, note: "Test" };
  });
  assert.equal(ok, true); assert.equal(calls, 2, "nach dem Konflikt neu gelesen");
  const g = await store.getGift(code);
  assert.equal(g.status, "redeemed", "fremde Speicherung überschrieben"); assert.equal(g.capi?.note, "Test");
});
test("Einlösung hält die Sperre länger: Webhook wartet höchstens etwa 2,5 s insgesamt und überschreibt sie nicht", async () => {
  const code = await order(21, "accepted");
  const key = "gift-redeem/" + code; const lock = await store.acquireLock(key, 60000); assert.ok(lock, "Sperre wie bei einer laufenden Einlösung");
  let done = false;
  ctl.onMail = async () => { if (done) return; done = true; const g = await store.getGift(code);
    g.status = "redeemed"; g.redeemedAt = new Date().toISOString(); g.redeemer = { firstName: "Lena", lastName: "Test", email: "lena@example.com", phone: "0151 12345678" }; await store.saveGift(g); };
  const t0 = Date.now();
  try {
    const w = await stripeEvent(paidSession(21, code), "evt_meta_21"); assert.equal(w.status, 200);
  } finally { ctl.onMail = null; }
  const ms = Date.now() - t0;
  assert.ok(ms >= 2000 && ms < 3500, `Webhook ${ms} ms: wartet auf die Einlösung, beide Speicherungen teilen die Frist`);
  const g = await store.getGift(code);
  assert.equal(g.status, "redeemed"); assert.equal(g.redeemer?.firstName, "Lena");
  assert.ok(g.mails?.buyer && g.mails?.staff, "Mail-Vermerke fehlen"); assert.equal(g.capi?.note, WAIT, "Vermerk des Webhooks fehlt");
  await store.releaseLock(key, lock);
  const n0 = meta.length;
  assert.equal((await confirm(21, code, "accepted")).status, 200); assert.equal(meta.length, n0 + 1);
  const h = await store.getGift(code);
  assert.equal(h.status, "redeemed", "Einlösung überschrieben"); assert.equal(h.redeemer?.firstName, "Lena"); assert.equal(h.capi?.sent, true);
});
test("Webhook nach Ablauf der Frist ohne Sperre: eine Einlösung genau zwischen seinem Lesen und Schreiben bleibt erhalten", async () => {
  const code = await order(22, "accepted");
  const key = "gift-redeem/" + code; const lock = await store.acquireLock(key, 60000); assert.ok(lock, "Sperre wie bei einer laufenden Einlösung");
  let armed = false, injected = false;
  ctl.onMail = async () => { armed = true; };   /* ab hier ist "bezahlt" gespeichert, das nächste Lesen ist das des Webhooks vor seinem Vermerk */
  globalThis.__nachDemLesen = async (name, k) => {
    if (!armed || injected || name !== "gifts" || k !== code) return;
    injected = true;
    const g = await store.getGift(code);
    g.status = "redeemed"; g.redeemedAt = new Date().toISOString(); g.redeemer = { firstName: "Lena", lastName: "Test", email: "lena@example.com", phone: "0151 12345678" };
    g.magicline = "DRY-RUN"; await store.saveGift(g);
  };
  try {
    const w = await stripeEvent(paidSession(22, code), "evt_meta_22"); assert.equal(w.status, 200);
  } finally { ctl.onMail = null; globalThis.__nachDemLesen = null; await store.releaseLock(key, lock); }
  assert.ok(injected, "Einlösung wurde nicht zwischen Lesen und Schreiben eingeschoben");
  const g = await store.getGift(code);
  assert.equal(g.status, "redeemed", "Einlösung überschrieben, der Gutschein wäre ein zweites Mal einlösbar"); assert.equal(g.redeemer?.firstName, "Lena"); assert.equal(g.magicline, "DRY-RUN");
  assert.ok(g.mails?.buyer && g.mails?.staff, "Mail-Vermerke des Webhooks fehlen"); assert.equal(g.capi?.note, WAIT, "Vermerk des Webhooks fehlt");
  assert.equal((await redeem(code, "Mallory", "9.9.9.5")).status, 409, "zweite Einlösung muss scheitern");
});
test("Black Month (Payment Link ohne Cookie-Wahl, Aktion beendet): nichts an Meta, auch nicht mit META_CAPI_ALWAYS=true", async () => {
  const { BLACK_MONTH } = await import("../src/lib/blackmonth.ts");
  const session = (n) => ({ id: `cs_test_bm_${n}`, mode: "payment", payment_status: "paid", amount_total: 14900, metadata: { campaign: BLACK_MONTH.campaign },
    customer_details: { email: `bm${n}@example.com`, name: "Bea Test", phone: "+49 151 00000001" } });
  const n0 = meta.length;
  const d = await (await stripeEvent(session(1), "evt_bm_1")).json();
  assert.equal(d.blackMonth, true, JSON.stringify(d)); assert.equal(d.capi, null); assert.equal(meta.length, n0, "Meta darf nichts bekommen");
  process.env.META_CAPI_ALWAYS = "true";
  try { const d2 = await (await stripeEvent(session(2), "evt_bm_2")).json(); assert.equal(d2.blackMonth, true, JSON.stringify(d2)); assert.equal(d2.capi, null, JSON.stringify(d2)); } finally { delete process.env.META_CAPI_ALWAYS; }
  assert.equal(meta.length, n0, "Meta darf nichts bekommen");
});
