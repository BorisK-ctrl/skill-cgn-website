/* Test Six Week Challenge im Stripe-Webhook (netlify/functions/stripe-webhook.mts) in Node, ohne Netz: Resend wird nachgebildet,
   Speicher ist der In-Memory-Ersatz aus lib/store.ts. Erfundene Testpersonen. Aufruf: npm run test:challenge
   Geprüft: Karte (bezahlt) und Lastschrift (beim Abschluss unbezahlt) bekommen beide sofort Bestätigung, Teilnahmebedingungen und
   Widerrufsbelehrung und den Ablauf als PDF im Anhang (ohne erreichbare Datei die Mail ohne Anhang), das Team erfährt vom Kauf,
   Eingang und Scheitern der Lastschrift gehen nur ans Team, Ereignisse anderer Käufe bleiben unberührt, keine E-Mail-Adresse im Log. */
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
const PDF_URL = "https://skill-studios.com/docs/six-week-challenge-ablauf.pdf";
let pdfOnline = true;
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u === "https://api.resend.com/emails") { mails.push(JSON.parse(init.body)); return new Response("{}", { status: 200 }); }
  if (u === PDF_URL) return pdfOnline ? new Response(Buffer.from("%PDF-1.4 test"), { status: 200 }) : new Response("", { status: 404 });
  throw new Error("Netz im Test gesperrt: " + u);
};
Object.assign(process.env, { RESEND_API_KEY: "re_test", STRIPE_SECRET_KEY: "sk_test_lokal", STRIPE_WEBHOOK_SECRET: "whsec_lokal", MAGICLINE_DRY_RUN: "1" });
delete process.env.META_CAPI_TOKEN;
const logs = [];
const log0 = console.log;
console.log = (...a) => { logs.push(a.map(String).join(" ")); };
const webhook = (await import("../netlify/functions/stripe-webhook.mts")).default;
const { TERMS_VERSION } = await import("../src/config/challengeTerms.ts");

function send(type, session, id) {
  const payload = JSON.stringify({ id, type, data: { object: session } }); const ts = Math.floor(Date.now() / 1000);
  const sig = createHmac("sha256", "whsec_lokal").update(`${ts}.${payload}`).digest("hex");
  return webhook(new Request("https://skill-studios.com/api/stripe/webhook", { method: "POST", headers: { "stripe-signature": `t=${ts},v1=${sig}` }, body: payload }));
}
const session = (id, payment_status, email) => ({ id, object: "checkout.session", mode: "payment", payment_status, amount_total: 29000,
  payment_link: "plink_1UnkciHMQZbugHGZNQU220fp", metadata: { campaign: "six_week_2027" },
  customer_details: { email, name: "Test Person", phone: "+4915100000000" } });
const to = m => [].concat(m.to).join(",");
const buyerMails = email => mails.filter(m => to(m).includes(email));
const staffMails = () => mails.filter(m => /info@|STAFF|skill-studios\.com/.test(to(m)) && !/example\.com/.test(to(m)));

test("Karte: bezahlt, Bestätigung mit Bedingungen und Widerrufsbelehrung, Team informiert", async () => {
  mails.length = 0;
  const d = await (await send("checkout.session.completed", session("cs_test_ch_karte", "paid", "karte@example.com"), "evt_ch_1")).json();
  assert.ok(d.challenge && d.challenge.paid !== false, JSON.stringify(d));
  const b = buyerMails("karte@example.com"); assert.equal(b.length, 1);
  assert.match(b[0].html, /Du hast 290,00 € bezahlt/); assert.match(b[0].html, new RegExp(`Teilnahmebedingungen, Stand ${TERMS_VERSION}`)); assert.match(b[0].html, /Widerrufsbelehrung/);
  assert.deepEqual(b[0].attachments, [{ filename: "Six-Week-Challenge-Dein-Ablauf.pdf", content: Buffer.from("%PDF-1.4 test").toString("base64") }]);
  assert.ok(b[0].html.includes(PDF_URL), "Link zum PDF fehlt im Text");
  const staff = staffMails(); assert.ok(staff.some(m => /neuer Platz bezahlt/.test(m.subject)), JSON.stringify(mails.map(m => m.subject)));
  assert.ok(staff.some(m => /gesendet, mit PDF zum Ablauf/.test(m.html)), "Team erfährt nicht, dass das PDF dabei war");
});

test("PDF nicht erreichbar: Bestätigung geht trotzdem raus, ohne Anhang, mit Link, Team weiß Bescheid", async () => {
  mails.length = 0; pdfOnline = false;
  try {
    await (await send("checkout.session.completed", session("cs_test_ch_ohnepdf", "paid", "ohnepdf@example.com"), "evt_ch_7")).json();
    const b = buyerMails("ohnepdf@example.com"); assert.equal(b.length, 1);
    assert.equal(b[0].attachments, undefined); assert.ok(b[0].html.includes(PDF_URL));
    assert.doesNotMatch(b[0].html, /Anhang|hängt als PDF an/, "Mail ohne Anhang darf keinen Anhang nennen");
    assert.ok(staffMails().some(m => /gesendet, OHNE PDF zum Ablauf/.test(m.html)));
  } finally { pdfOnline = true; }
});

test("Lastschrift: beim Abschluss unbezahlt, trotzdem sofort Bestätigung und Widerrufsbelehrung, Team weiß vom offenen Einzug", async () => {
  mails.length = 0;
  const d = await (await send("checkout.session.completed", session("cs_test_ch_sepa", "unpaid", "sepa@example.com"), "evt_ch_2")).json();
  assert.equal(d.challenge?.paid, false, JSON.stringify(d));
  const b = buyerMails("sepa@example.com"); assert.equal(b.length, 1, "Käufer per Lastschrift bekam keine Bestätigung");
  assert.match(b[0].html, /Deine Zahlung von 290,00 € ist unterwegs\. Bei Lastschrift kann der Einzug einige Tage dauern\./); assert.doesNotMatch(b[0].html, /bezahlt\./); assert.match(b[0].html, /Widerrufsbelehrung/); assert.match(b[0].html, /Teilnahmebedingungen/);
  assert.ok(staffMails().some(m => /Zahlung läuft/.test(m.subject)), JSON.stringify(mails.map(m => m.subject)));
});

test("Lastschrift eingegangen und geplatzt: nur das Team bekommt Bescheid", async () => {
  mails.length = 0;
  let d = await (await send("checkout.session.async_payment_succeeded", session("cs_test_ch_sepa", "paid", "sepa@example.com"), "evt_ch_3")).json();
  assert.equal(d.challenge?.async, "succeeded", JSON.stringify(d));
  assert.equal(buyerMails("sepa@example.com").length, 0); assert.ok(staffMails().some(m => /Zahlung eingegangen/.test(m.subject)));
  mails.length = 0;
  d = await (await send("checkout.session.async_payment_failed", session("cs_test_ch_sepa2", "unpaid", "sepa2@example.com"), "evt_ch_4")).json();
  assert.equal(d.challenge?.async, "failed", JSON.stringify(d));
  assert.equal(buyerMails("sepa2@example.com").length, 0); assert.ok(staffMails().some(m => /Zahlung fehlgeschlagen/.test(m.subject)));
});

test("Kauf nach dem Anmeldeschluss: Team bekommt einen Hinweis zum Prüfen", async () => {
  mails.length = 0;
  const late = { ...session("cs_test_ch_spaet", "paid", "spaet@example.com"), created: Math.floor(Date.parse("2027-01-03T10:00:00+01:00") / 1000) };
  await (await send("checkout.session.completed", late, "evt_ch_5")).json();
  const staff = staffMails(); assert.ok(staff.some(m => /^Nach Anmeldeschluss/.test(m.subject)), JSON.stringify(mails.map(m => m.subject)));
  const b = buyerMails("spaet@example.com"); assert.equal(b.length, 1);
  /* Nur der eigene Text vor den Teilnahmebedingungen (Nr. 8 dort sagt "Teilnehmer gebucht") */
  const own = b[0].html.split("Teilnahmebedingungen, Stand")[0];
  assert.doesNotMatch(own, /gebucht|Du bist dabei|zwischen 28\.12\. und 02\.01\./, "Kauf nach Schluss: keine Zusage eines Platzes");
  assert.match(b[0].html, /nach dem Anmeldeschluss/); assert.match(b[0].html, /erstatten wir dir den gezahlten Preis/);
  assert.match(b[0].html, /Teilnahmebedingungen, Stand/); assert.match(b[0].html, /Widerrufsbelehrung/);
  assert.equal(b[0].attachments, undefined, "kein Ablauf-PDF bei einem Kauf nach Schluss");
  mails.length = 0;
  const früh = { ...session("cs_test_ch_frueh", "paid", "frueh@example.com"), created: Math.floor(Date.parse("2026-12-31T23:30:00+01:00") / 1000) };
  await (await send("checkout.session.completed", früh, "evt_ch_6")).json();
  assert.ok(staffMails().every(m => !/^Nach Anmeldeschluss/.test(m.subject)));
});

test("Dasselbe Ereignis zweimal: keine zweite Mail", async () => {
  mails.length = 0;
  const d = await (await send("checkout.session.completed", session("cs_test_ch_karte", "paid", "karte@example.com"), "evt_ch_1")).json();
  assert.equal(d.duplicate, true); assert.equal(mails.length, 0);
});

test("Andere Käufe: verzögerte Zahlungen bleiben unberührt, keine Mails", async () => {
  mails.length = 0;
  for (const [type, id] of [["checkout.session.async_payment_succeeded", "evt_x_1"], ["checkout.session.async_payment_failed", "evt_x_2"]]) {
    const d = await (await send(type, { id: "cs_test_shop_1", mode: "payment", payment_status: "paid", amount_total: 2000, metadata: { purchase_type: "shop" }, customer_details: { email: "shop@example.com" } }, id)).json();
    assert.equal(d.ignored, type, JSON.stringify(d));
  }
  assert.equal(mails.length, 0);
});

test("Seite: Wochen von Samstag bis Freitag, laufende Woche, Zähler nur mit echter Zahl und Stand, Garantie wie Nr. 7", async () => {
  const m = await import("../src/config/challenge.ts");
  const w = m.challengeWeeks();
  assert.equal(w.length, 6);
  assert.deepEqual([w[0].from, w[0].to, w[5].from, w[5].to], ["Sa 02.01.", "Fr 08.01.", "Sa 06.02.", "Fr 12.02."]);
  assert.ok(w.every(x => x.from.startsWith("Sa ") && x.to.startsWith("Fr ")));
  assert.equal(w[5].to.slice(3), m.CHALLENGE.endShort.slice(3), "Woche 6 endet am Ende der Wertung");
  assert.deepEqual(["2027-01-01", "2027-01-02", "2027-01-08", "2027-01-09", "2027-02-12", "2027-02-13"].map(m.challengeWeekOn), [null, 1, 1, 2, 6, null]);
  /* Zähler: ohne echte Zahl, unter 5 oder ohne Stand keiner (eine erfundene Zahl wäre irreführend). Mit Stand genau ein Punkt im Satz. */
  assert.equal(m.challengeCounter(null, "20.12."), null); assert.equal(m.challengeCounter(4, "20.12."), null); assert.equal(m.challengeCounter(12, null), null);
  for (const stand of ["20.12.", "20.12", " 20.12. "]) {
    const z = m.challengeCounter(12, stand); assert.equal(z, "12 von 20 Plätzen vergeben, Stand 20.12");
    assert.doesNotMatch(`${z}. Anmeldung bis ${m.CHALLENGE.signupShort}`, /\.\./);
  }
  /* Ausgebucht und buchbar */
  assert.equal(m.challengeSoldOut(null), false); assert.equal(m.challengeSoldOut(19), false); assert.equal(m.challengeSoldOut(20), true);
  assert.equal(m.challengeBuyable("2026-12-31", 19), true); assert.equal(m.challengeBuyable("2026-12-31", 20), false); assert.equal(m.challengeBuyable("2027-01-01", null), false);
  /* Kopf je Zustand: ohne Kaufmöglichkeit kein Preis, geschlossen noindex */
  assert.match(m.challengeMetaFor("2026-12-20", null).description, /290 € einmalig inkl\. MwSt\./);
  assert.doesNotMatch(m.challengeMetaFor("2026-12-20", 20).description + m.challengeMetaFor("2027-01-01", null).description, /290|Anmeldung bis/);
  assert.equal(m.challengeMetaFor("2027-01-01", null).robots, "noindex,follow");
  assert.equal(m.challengeMetaFor("2027-01-01", null).image, "/img/og.jpg", "geschlossen ohne werbendes Vorschaubild");
  assert.equal(m.challengeMetaFor("2026-12-20", null).image, m.CHALLENGE_META.image);
  /* Tage bis Schluss (Leiste, Hero, Abschluss, Banner): Zahl und "Tage" mit geschütztem Leerzeichen */
  const { daysLeftText } = await import("../src/lib/datum.ts");
  assert.deepEqual([["2026-12-17"], ["2026-12-30"], ["2026-12-31"], ["2027-01-01"]].map(([d]) => daysLeftText(m.CHALLENGE.signupEnd, d)),
    ["noch 14\u00a0Tage", "nur noch bis morgen", "nur noch heute", ""]);
  /* Kurzfassung der Garantie: alle vier Bedingungen, Fristen und Ausschluss aus Nr. 7 */
  const { TERMS } = await import("../src/config/challengeTerms.ts");
  const nr7 = TERMS.find(([t]) => t.startsWith("7."))[1];
  const g = [m.CHALLENGE_GUARANTEE.intro, ...m.CHALLENGE_GUARANTEE.points, m.CHALLENGE_GUARANTEE.small].join(" ").replace(/\u00a0/g, " ");
  assert.equal(m.CHALLENGE_GUARANTEE.points.length, 4);
  for (const k of ["mindestens 2 Mal im Studio eingecheckt", "vollständig absolviert und in der App abgehakt", "beide Scans im Studio", "mindestens 1 Prozentpunkt Körperfett", "mindestens 1 kg Muskelmasse", "19.02.2027", "26.02.2027", "Textform", "Gewinner des Geldpreises"]) {
    assert.ok(g.includes(k), "Kurzfassung der Garantie ohne: " + k);
    assert.ok(nr7.includes(k), "Nr. 7 der Teilnahmebedingungen ohne: " + k);
  }
  assert.doesNotMatch(m.CHALLENGE_META.title + m.CHALLENGE_META.description, /Garantie|Geld zurück|—/);
});

test("PDF zum Ablauf: Garantie wortgleich wie auf /challenge und im Hub, keine alten Überschriften", async () => {
  const { readFileSync } = await import("node:fs");
  const m = await import("../src/config/challenge.ts");
  const norm = t => t.replace(/&nbsp;/g, " ").replace(/\u00a0/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const html = norm(readFileSync(new URL("../scripts/pdf/challenge-ablauf.html", import.meta.url), "utf8"));
  for (const t of [m.CHALLENGE_GUARANTEE.intro, ...m.CHALLENGE_GUARANTEE.points, ...m.CHALLENGE_GUARANTEE.small.split(/(?<=\.) /)]) assert.ok(html.includes(norm(t)), "PDF ohne: " + t);
  assert.doesNotMatch(html, /Kein Ergebnis|Ziel verfehlt|Hier steht alles|Ab jetzt zählt jede Einheit im Studio\./);
  /* Das ausgelieferte PDF ist aus dieser Quelle erzeugt (neu erzeugen, wenn die Quelle sich ändert) */
  const pdf = readFileSync(new URL("../public/docs/six-week-challenge-ablauf.pdf", import.meta.url));
  assert.ok(pdf.length > 20000 && pdf.subarray(0, 5).toString() === "%PDF-");
});

test("Kein Kundenkontakt im Log, auch nicht im Protokoll der Mails", () => {
  const lines = logs.filter(l => l.includes("stripe-webhook challenge"));
  assert.ok(lines.length >= 4, JSON.stringify(lines));
  /* alle Zeilen, auch "mail gesendet ... an ..." aus lib/notify.ts: höchstens gekürzt wie k***@example.com */
  assert.deepEqual(logs.filter(l => /(karte|sepa2?|spaet|frueh|ohnepdf)@example\.com/.test(l)), []);
  console.log = log0;
});
