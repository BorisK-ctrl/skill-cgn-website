/* Test der Warnmail bei einem gescheiterten Onlineabschluss (netlify/functions/checkout-log.mts, lib/vertragsfehler.ts, lib/notify.ts) in Node,
   ohne Netz und ohne echte Mails: fetch ist gesperrt, Mails an Resend werden nur mitgeschrieben, jede andere Adresse wirft. Speicher ist der
   In-Memory-Ersatz aus lib/store.ts. Erfundene Personen, erfundene IBAN. Aufruf: npm run test:vertragsfehler */
import { test, beforeEach, mock } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

/* Die Functions importieren ohne Dateiendung (esbuild löst das auf), Node braucht sie: ".ts" ergänzen */
register("data:text/javascript," + encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  try { return await next(spec, ctx); }
  catch (e) { if ((spec.startsWith("./") || spec.startsWith("../")) && !/\\.[mc]?[jt]sx?$/.test(spec)) return next(spec + ".ts", ctx); throw e; }
}`));

let mails = [], logs = [], resendStatus = 200;
globalThis.fetch = async (url, init) => {
  if (String(url) !== "https://api.resend.com/emails") throw new Error("Netz im Test gesperrt: " + url);
  if (resendStatus === 200) mails.push(JSON.parse(init.body));
  return new Response("{}", { status: resendStatus });
};
process.env.RESEND_API_KEY = "re_test_nur_lokal";
const realLog = console.log; console.log = (...a) => { logs.push(a.join(" ")); };

const checkoutLog = (await import("../netlify/functions/checkout-log.mts")).default;
const { MAILS_PER_DAY, MAILS_PER_CLIENT } = await import("../netlify/functions/lib/vertragsfehler.ts");

const IBAN = "DE12345678901234567890";
const person = { firstname: "Mara", lastname: "Beispiel", email: "mara.beispiel@example.org", phone: "0170 1234567" };
const request = { rateBundleTermId: 1216224930, startDate: "2027-01-05", price: 29, ...person, dob: "1990-01-01", ibanValid: true };
const refused = { status: 400, contractId: "", customerId: "", customerNumber: "", raw: '{"message":"Ungültige Angabe"}' };
let n = 0;
const tok = () => ("tok" + ++n).padEnd(24, "x");
/* Jeder Test in einem eigenen Zeitraum, sonst zählen Sperre und Grenzen des vorigen mit */
let now = Date.parse("2027-01-04T10:00:00Z");
const DAY = 86400000;
beforeEach(() => { mails = []; logs = []; resendStatus = 200; now += 3 * DAY; mock.timers.reset(); mock.timers.enable({ apis: ["Date"], now }); });
const later = ms => { now += ms; mock.timers.setTime(now); };
const post = (body, ip = "203.0.113.7") => checkoutLog(new Request("https://skill-studios.com/api/checkout-log", { method: "POST", headers: { "Content-Type": "application/json", "x-nf-client-connection-ip": ip }, body: JSON.stringify({ token: tok(), campaign: "GYM 29", stage: "contract-error", request, response: refused, error: "Ungültige Angabe", ...body }) }));
const text = html => html.replace(/<style>[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");

test("Klare Absage von Magicline: eine Mail ans Team mit Kontakt, Angebot und Meldung", async () => {
  assert.equal((await post({})).status, 200);
  assert.equal(mails.length, 1);
  const m = mails[0], t = text(m.html);
  assert.deepEqual(m.to, ["info@skill-studios.com"]);
  assert.equal(m.reply_to, person.email, "Antworten geht direkt an die Person");
  assert.equal(m.subject, "Vertrag nicht angelegt, GYM 29, Mara Beispiel");
  for (const w of ["GYM 29", "29 €", "5.1.2027", "Mara Beispiel", person.email, person.phone, "Ungültige Angabe (400)", "Es gibt keinen Vertrag"]) assert.ok(t.includes(w), w);
  assert.ok(!/trotzdem angelegt/.test(t));
  assert.ok(!/[\u2013\u2014]/.test(t.split("HYROX Official Gym")[0]), "keine Gedankenstriche im Text");
});

test("Ohne klare Antwort (Netz weg, 5xx, keine Vertragsnummer): erst in Magicline nachsehen", async () => {
  for (const response of [null, { ...refused, status: 500 }, { ...refused, status: 200, customerNumber: "1-0001" }]) {
    mails = []; later(DAY + 1);
    await post({ response, error: "Failed to fetch" });
    assert.equal(mails.length, 1); const t = text(mails[0].html);
    assert.match(mails[0].subject, /^Vertrag unklar, GYM 29/);
    assert.match(t, /Der Vertrag kann trotzdem angelegt sein/); assert.ok(!/Es gibt keinen Vertrag/.test(t));
  }
});

test("IBAN in der Fehlermeldung: weder in der Mail noch im Protokoll, der Eintrag geht nicht verloren", async () => {
  const spaced = "DE12 3456 7890 1234 5678 90";
  const r = await post({ error: `IBAN ${spaced} abgelehnt`, response: { ...refused, raw: JSON.stringify({ message: `iban ${IBAN} invalid` }) } });
  assert.equal(r.status, 200, "vorher 400, Eintrag und Alarm wären weg");
  assert.equal(mails.length, 1);
  const all = JSON.stringify(mails) + logs.join("\n");
  for (const v of [IBAN, spaced, "3456 7890", "34567890"]) assert.ok(!all.includes(v), v);
  assert.match(text(mails[0].html), /IBAN \[IBAN entfernt\] abgelehnt/);
  assert.ok(logs.some(l => l.startsWith("checkout-log contract-error")), "Eintrag steht im Protokoll");
  assert.ok(logs.some(l => l.includes(person.phone)), "nur die IBAN fehlt, nicht der Rest");
});

test("Protokoll der Function nennt bei der Mail weder Betreff noch volle Adresse", async () => {
  await post({}); const l = logs.filter(x => x.startsWith("mail "));
  assert.equal(l.length, 1); assert.match(l[0], /vertragsfehler/); assert.ok(!/Mara|Beispiel/.test(l[0]));
});

test("Mehrere Versuche im selben Formular: eine Mail in 6 Stunden", async () => {
  const token = tok();
  await post({ token }); await post({ token }); later(5 * 3600000); await post({ token });
  assert.equal(mails.length, 1);
  later(2 * 3600000); await post({ token });
  assert.equal(mails.length, 2, "nach 6 Stunden wieder");
});

test("Mail scheitert: der nächste Versuch schickt sie", async () => {
  const token = tok();
  resendStatus = 500; assert.equal((await post({ token })).status, 200, "das Formular merkt davon nichts"); assert.equal(mails.length, 0);
  resendStatus = 200; await post({ token }); assert.equal(mails.length, 1);
});

test("Keine Mail vom iPad und bei anderen Einträgen, gespeichert wird trotzdem", async () => {
  await post({ request: { ...request, pos: true } });
  for (const stage of ["contract-ok", "lead", "lead-error", "offer-ended", "card-redirect"]) assert.equal((await post({ stage })).status, 200);
  assert.equal(mails.length, 0); assert.equal(logs.filter(l => l.startsWith("checkout-log ")).length, 6);
});

test("Fremde Eingaben: HTML entschärft, Umbrüche weg, falsche Adresse nicht als Antwortadresse", async () => {
  await post({ campaign: "GYM\r\n29", request: { ...request, firstname: "<img src=x onerror=alert(1)>", lastname: "A\r\nBcc: x@example.org", email: "kaputt\"@", phone: { a: 1 } }, error: "<script>x</script>" });
  const m = mails[0];
  assert.equal(mails.length, 1); assert.ok(!/<img src=x|<script>x/.test(m.html)); assert.ok(!/[\r\n]/.test(m.subject)); assert.equal(m.reply_to, undefined);
  for (const body of [{ request: null, response: null, error: null }, { request: "x", response: 5, error: 7 }, { request: [], response: [], campaign: null }]) { mails = []; later(DAY + 1); assert.equal((await post(body)).status, 200); assert.equal(mails.length, 1, JSON.stringify(body)); }
});

test("Grenze je Anschluss: 3 je Stunde, ein anderer Anschluss bleibt frei", async () => {
  for (let i = 0; i < MAILS_PER_CLIENT + 2; i++) await post({});
  assert.equal(mails.length, MAILS_PER_CLIENT);
  await post({}, "203.0.113.8"); assert.equal(mails.length, MAILS_PER_CLIENT + 1);
  later(3600001); await post({}); assert.equal(mails.length, MAILS_PER_CLIENT + 2, "nach einer Stunde wieder");
});

test("Grenze am Tag: nach 10 Mails genau ein Hinweis auf viele Fehler, am nächsten Tag wieder einzeln", async () => {
  for (let i = 0; i < MAILS_PER_DAY + 5; i++) await post({}, "198.51.100." + (i + 1));
  assert.equal(mails.length, MAILS_PER_DAY + 1);
  assert.equal(mails.filter(m => m.subject === "Viele gescheiterte Abschlüsse").length, 1);
  later(DAY + 1); mails = []; await post({}, "198.51.100.99"); assert.equal(mails.length, 1); assert.match(mails[0].subject, /^Vertrag nicht angelegt/);
});

test("Alte Grenzen bleiben: nur POST, stage Pflicht, zu große Einträge abgelehnt", async () => {
  assert.equal((await checkoutLog(new Request("https://skill-studios.com/api/checkout-log"))).status, 405);
  assert.equal((await post({ stage: "" })).status, 400);
  assert.equal((await post({ request: { x: "y".repeat(21000) } })).status, 413);
  assert.equal(mails.length, 0);
  console.log = realLog;
});
