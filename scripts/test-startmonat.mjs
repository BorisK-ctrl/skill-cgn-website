/* Startmonat: Code im Link, persönliche Vorschau, Start der Buchung mit Code. Aufruf: npm run test:startmonat */
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

register("data:text/javascript," + encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  if (spec === "@netlify/blobs") return { url: "data:text/javascript,export const getStore=()=>{throw new Error('kein Blobs im Test')}", shortCircuit: true };
  try { return await next(spec, ctx); }
  catch (e) { if ((spec.startsWith("./") || spec.startsWith("../")) && !/\\.[mc]?[jt]sx?$/.test(spec)) return next(spec + ".ts", ctx); throw e; }
}`));
process.env.ONBOARDING_SECRET = "nur-ein-testgeheimnis-ohne-produktionswert-32";
process.env.GOOGLE_SA_EMAIL = "test@example.com"; process.env.GOOGLE_SA_KEY = "-----BEGIN PRIVATE KEY-----\nnur-test\n-----END PRIVATE KEY-----";
globalThis.fetch = async () => { throw new Error("Netz im Test gesperrt"); };

const sm = await import("../src/lib/startmonat.ts");
const edge = await import("../netlify/edge-functions/startmonat-vorschau.ts");

test("Code: Vorname und Nummer, Umlaute, Groß und klein, Fälschungen", () => {
  assert.deepEqual(sm.parseCode("sanja-1234"), { code: "sanja-1234", name: "Sanja", num: "1234" });
  assert.deepEqual(sm.parseCode("Bj%C3%B6rn-9001"), { code: "björn-9001", name: "Björn", num: "9001" });
  assert.equal(sm.codeFromPath("/s/sanja-1234").name, "Sanja");
  assert.equal(sm.codeFromPath("/s/sanja-1234/").name, "Sanja");
  /* So baut die Magicline-Serienmail den Link: #Vorname-#Kundenmitgliedsnummer */
  assert.deepEqual(sm.parseCode("Sanja%20Carina-1-9193"), { code: "sanja-9193", name: "Sanja", num: "9193" });
  assert.deepEqual(sm.parseCode("Sanja Carina-1-9193"), { code: "sanja-9193", name: "Sanja", num: "9193" });
  assert.deepEqual(sm.parseCode("Marie-Sophie-1-7358"), { code: "marie-7358", name: "Marie", num: "7358" });
  assert.deepEqual(sm.parseCode("Lena-1-6733"), { code: "lena-6733", name: "Lena", num: "6733" });
  assert.equal(sm.codeFromPath("/s/Sanja%20Carina-1-9193").name, "Sanja");
  assert.deepEqual(sm.parseCode("1-9193-Sanja%20Carina"), { code: "sanja-9193", name: "Sanja", num: "9193" });
  assert.deepEqual(sm.parseCode("1-9193-Sanja"), { code: "sanja-9193", name: "Sanja", num: "9193" });
  assert.deepEqual(sm.parseCode("1-25-Tim Tashi"), { code: "tim-25", name: "Tim", num: "25" });
  for (const bad of ["sanja", "sanja-", "s-1", "<script>-1", "sanja-1234567", "%E0%A4%A", "a1-12"]) assert.equal(sm.parseCode(bad), null, bad);
  assert.equal(sm.giverNote(sm.parseCode("sanja-1234")), "Startmonat, geschenkt von Sanja (Mitglied 1-1234, Code sanja-1234)");
});

test("Vorschau: Titel und Beschreibung mit Namen, alles maskiert", () => {
  const html = '<title>Dein Startmonat bei SKILL CGN</title><meta name="description" content="x"><meta property="og:title" content="x"><meta property="og:description" content="x"><meta property="og:url" content="x">';
  const out = edge.personalize(html, "Sanja", "https://skill-studios.com/s/sanja-1234");
  assert.match(out, /<title>Sanja schenkt dir einen Monat bei SKILL CGN<\/title>/);
  assert.match(out, /og:title" content="Sanja schenkt dir/);
  assert.match(out, /og:url" content="https:\/\/skill-studios.com\/s\/sanja-1234"/);
  assert.match(out, /og:site_name" content="SKILL CGN"/); assert.match(out, /og:image:width" content="1200"/); assert.match(out, /twitter:card" content="summary_large_image"/);
});

test("Edge Function: andere Pfade und kaputte Codes bleiben unverändert", async () => {
  const page = () => new Response('<title>Dein Startmonat bei SKILL CGN</title>', { headers: { "content-type": "text/html" } });
  const ok = await edge.default(new Request("https://skill-studios.com/s/sanja-1234"), { next: async () => page() });
  assert.match(await ok.text(), /Sanja schenkt dir/);
  const bad = await edge.default(new Request("https://skill-studios.com/s/%3Cb%3E-1"), { next: async () => page() });
  assert.match(await bad.text(), /Dein Startmonat/);
});

test("Buchungsstart: mit Code ohne PLZ, mit falschem Code abgelehnt, ohne Code wie bisher", async () => {
  const gcal = await import("../netlify/functions/lib/gcal.ts");
  const fn = (await import("../netlify/functions/probetraining-start.mts")).default;
  assert.ok(gcal.gcalConfigured(), "Testkonfiguration für Google fehlt");
  const post = b => fn(new Request("https://skill-studios.com/api/probetraining/start", { method: "POST", headers: { "content-type": "application/json", "x-nf-client-connection-ip": "10.9." + Math.floor(Math.random() * 250) + ".1" }, body: JSON.stringify(b) }));
  const base = { firstname: "Max", lastname: "Muster", email: "max@example.com", phone: "0151 2345678" };
  const r1 = await post({ ...base, ref: "sanja-1234" }); const j1 = await r1.json();
  assert.equal(r1.status, 200); assert.ok(j1.t);
  const onb = await import("../netlify/functions/lib/onboarding.ts");
  const tok = onb.verifyToken ? onb.verifyToken(j1.t) : null;
  if (tok) { assert.equal(tok.o, "Startmonat, geschenkt von Sanja (Mitglied 1-1234, Code sanja-1234)"); assert.equal(tok.r, "startmonat"); }
  assert.equal((await post({ ...base, ref: "<b>-1" })).status, 400);
  assert.equal((await (await post(base)).json()).field, "plz");
});

test("Startmonat heißt beim Beschenkten Starttermin, nie Probetraining", async () => {
  const mail = await import("../netlify/functions/lib/onboarding-mail.ts");
  const bk = await import("../netlify/functions/lib/booking.ts");
  const base = { kind: "probetraining", name: "Lena Test", email: "lena@example.com", start: "2026-12-08T09:00:00.000Z", end: "2026-12-08T09:30:00.000Z", coach: "Peter", coachFull: "Peter Schaale", google: "g", ics: "i", minutes: 30 };
  const m = mail.onboardingCustomerMail({ ...base, ref: "startmonat" });
  assert.doesNotMatch(m.subject + m.html + m.text, /Probetraining/);
  assert.match(m.subject, /^Dein Starttermin/);
  assert.match(m.html, /Starttermin gebucht/);
  const p = mail.onboardingCustomerMail({ ...base, ref: "probetraining" });
  assert.match(p.subject, /^Dein Probetraining/);
  const g = decodeURIComponent(bk.googleCalLink("probetraining", base.start, base.end, "startmonat"));
  assert.match(g, /Starttermin bei SKILL CGN/); assert.doesNotMatch(g, /Probetraining/);
  assert.match(bk.icsFile("probetraining", base.start, base.end, "startmonat"), /SUMMARY:Starttermin bei SKILL CGN/);
  assert.match(bk.icsFile("probetraining", base.start, base.end), /SUMMARY:Probetraining bei SKILL CGN/);
  assert.match(decodeURIComponent(bk.bookedView({ ...base, staff: "peter", ref: "startmonat" }).google), /Starttermin/);
});
