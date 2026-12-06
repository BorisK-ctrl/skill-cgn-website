/* Kündigung (§ 312k BGB): Prüfung der Eingaben und Inhalt der Mails. Aufruf: node --experimental-transform-types --test scripts/test-kuendigung.mjs */
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
register("data:text/javascript," + encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  if (spec === "@netlify/blobs") return { url: "data:text/javascript,export const getStore=()=>{throw new Error('kein Blobs im Test')}", shortCircuit: true };
  try { return await next(spec, ctx); }
  catch (e) { if ((spec.startsWith("./") || spec.startsWith("../")) && !/\\.[mc]?[jt]sx?$/.test(spec)) return next(spec + ".ts", ctx); throw e; }
}`));
const k = await import("../netlify/functions/lib/kuendigung.ts");
test("Eingaben", () => {
  assert.equal(k.parseKuendigung({ name: "I", email: "a@b.de" }).field, "name");
  assert.equal(k.parseKuendigung({ name: "Ilka Muster", email: "x" }).field, "email");
  assert.equal(k.parseKuendigung({ name: "Ilka Muster", email: "a@b.de", art: "ausserordentlich" }).field, "grund");
  const ok = k.parseKuendigung({ name: "Ilka Muster", email: "Ilka@Example.de", art: "ordentlich", datum: "2027-01-03", mitgliedsnummer: "1-7571", zahlungsart: "sepa" }, new Date("2026-12-06T11:00:00Z"));
  assert.equal(ok.k.email, "ilka@example.de"); assert.equal(ok.k.datum, "2027-01-03");
});
test("Mails: Eingang mit Datum, Uhrzeit und Inhalt, Team mit Status der Bestätigung", () => {
  const { k: d } = k.parseKuendigung({ name: "Ilka Muster", email: "ilka@example.de", datum: "2027-01-03", mitgliedsnummer: "1-7571" }, new Date("2026-12-06T11:00:00Z"));
  const m = k.kundenMail(d);
  assert.match(m.text, /06\.12\.2026, 12:00 Uhr/); assert.match(m.text, /03\.01\.2027/); assert.match(m.text, /1-7571/);
  assert.match(k.teamMail(d, false).text, /NICHT verschickt/);
  assert.match(k.teamMail(d, true).subject, /Kündigung: Ilka Muster \(1-7571\), ordentlich/);
});
