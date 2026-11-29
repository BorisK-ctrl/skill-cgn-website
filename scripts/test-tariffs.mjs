/* Test der Tarif-Auflösung (src/lib/tariffs.ts) mit erfundenen rate-bundle-Daten, ohne Netz. Aufruf: npm run test:tarife */
import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveTariffs, hasFreeFirstMonth, termFor, slotFromParam, ladderBundleIds } from "../src/lib/tariffs.ts";
import { parseMagiclineRef, tariffByName, tariffRefs, TARIFFS, MOBILE_ORDER } from "../src/config/offers.ts";

const term = (id, o = {}) => ({ id, price: 75, termValue: 1, termUnit: "MONTH", paymentFrequencyValue: 1, paymentFrequencyUnit: "MONTH", flatFees: [], ...o });
const bundle = (id, name, terms) => ({ id, name, terms });
const byKey = (list, k) => list.find(t => t.key === k);
/* Die Tarife ohne die IDs aus src/config/offers.ts, damit die Tests Namenssuche und Variablen unabhängig von den echten IDs prüfen */
const NO_IDS = TARIFFS.map(t => ({ ...t, bundleIds: { m1: { env: t.bundleIds.m1.env }, m12: { env: t.bundleIds.m12.env } } }));
const resolve = (bundles, env = {}) => resolveTariffs(bundles, env, NO_IDS);

test("Namenssuche: genau ein Angebot je Tarif, 1 und 12 Monate", () => {
  const bundles = [
    bundle(1, "GYM", [term(11, { price: 37 }), term(12, { price: 37, termValue: 12 })]),
    bundle(2, " skill ", [term(21), term(22, { termValue: 12, rateBonusPeriods: [{ termValue: 1, termUnit: "MONTH" }] })]),
    bundle(3, "PERFORMANCE", [term(31, { price: 169 })]),
    bundle(4, "SKILL Mitgliedschaft", [term(41, { price: 89, paymentFrequencyValue: 4, paymentFrequencyUnit: "WEEK" })]),
  ];
  const r = resolve(bundles);
  assert.deepEqual(r.map(t => t.key), ["gym", "skill", "performance"]);
  assert.equal(byKey(r, "gym").m1.price, 37);
  assert.equal(byKey(r, "gym").m12.term.id, 12);
  assert.equal(byKey(r, "gym").m12.freeFirstMonth, false, "ohne Bonusangabe kein geschenkter Monat");
  assert.equal(byKey(r, "skill").m12.freeFirstMonth, true);
  assert.equal(byKey(r, "performance").m12, null, "kein 12-Monats-Term, kein Schalter");
  assert.equal(byKey(r, "performance").available, true);
});

test("Ohne Treffer oder bei zwei Treffern keine Karte", () => {
  const r = resolve([bundle(1, "GYM", [term(11)]), bundle(2, "gym", [term(12)])]);
  assert.equal(byKey(r, "gym").available, false);
  assert.match(byKey(r, "gym").problems[0], /2 Angebote/);
  assert.equal(byKey(r, "skill").available, false);
});

test("Preis 0 oder Abrechnung alle 4 Wochen: Karte aus", () => {
  const r = resolve([bundle(1, "GYM", [term(11, { price: 0 })]), bundle(2, "SKILL", [term(21, { paymentFrequencyValue: 4, paymentFrequencyUnit: "WEEK" })])]);
  assert.equal(byKey(r, "gym").available, false);
  assert.equal(byKey(r, "skill").available, false);
});

test("IDs aus der Umgebung: ein Angebot je Tarif, Term je Laufzeit, kein Namensrückfall", () => {
  const bundles = [bundle(500, "Irgendwas", [term(501), term(512, { termValue: 12, rateStartPrice: 0 })]), bundle(600, "SKILL", [term(601)])];
  const env = { VITE_BUNDLE_SKILL_1M: "500", VITE_BUNDLE_SKILL_12M: "500:512" };
  const s = byKey(resolve(bundles, env), "skill");
  assert.equal(s.m1.term.id, 501);
  assert.equal(s.m12.term.id, 512);
  assert.equal(s.m12.freeFirstMonth, true);
  /* Nur eine Variable gesetzt: die andere Laufzeit aus demselben Angebot */
  const s2 = byKey(resolve(bundles, { VITE_BUNDLE_SKILL_1M: "500" }), "skill");
  assert.equal(s2.m12.term.id, 512);
  /* ID gesetzt, aber nicht im rate-bundle: keine Karte, auch wenn ein Angebot SKILL heißt */
  const s3 = byKey(resolve(bundles, { VITE_BUNDLE_SKILL_1M: "999" }), "skill");
  assert.equal(s3.available, false);
});

test("Ein Angebot je Laufzeit und eingetragene Term-ID mit falscher Laufzeit", () => {
  const bundles = [bundle(700, "A", [term(701, { price: 169 })]), bundle(800, "B", [term(801, { price: 169, termValue: 12 })])];
  const p = byKey(resolve(bundles, { VITE_BUNDLE_PERFORMANCE_1M: "700", VITE_BUNDLE_PERFORMANCE_12M: "800" }), "performance");
  assert.equal(p.m1.term.id, 701);
  assert.equal(p.m12.term.id, 801);
  const q = byKey(resolve(bundles, { VITE_BUNDLE_PERFORMANCE_1M: "700:801" }), "performance");
  assert.equal(q.m1, null, "Term 801 läuft 12 Monate, nicht 1");
});

test("Aufnahmegebühr als Summe der flatFees", () => {
  const r = resolve([bundle(1, "GYM", [term(11, { flatFees: [{ name: "Aufnahme", price: 19 }, { name: "Karte", price: 10 }] })])]);
  assert.equal(byKey(r, "gym").m1.fee, 29);
});

test("Geschenkter Monat nur mit eindeutiger Angabe", () => {
  assert.equal(hasFreeFirstMonth(term(1, { termValue: 12 })), false);
  assert.equal(hasFreeFirstMonth(term(1, { bonusPeriods: [{ value: 1, unit: "MONTH", position: "END" }] })), false);
  assert.equal(hasFreeFirstMonth(term(1, { bonusPeriods: [{ value: 2, unit: "MONTH" }] })), false);
  assert.equal(hasFreeFirstMonth(term(1, { priceAdjustmentRules: [{ price: 0, termValue: 1, termUnit: "MONTH", startsAfter: 0 }] })), true);
  assert.equal(hasFreeFirstMonth(term(1, { priceAdjustmentRules: [{ price: 0, termValue: 1, termUnit: "MONTH", startsAfter: 3 }] })), false);
  assert.equal(hasFreeFirstMonth(term(1, { price: 0, rateStartPrice: 0 })), false);
});

test("Konfiguration", () => {
  assert.deepEqual(parseMagiclineRef("1215083700"), { bundleId: 1215083700 });
  assert.deepEqual(parseMagiclineRef(" 1215083700:1215083710 "), { bundleId: 1215083700, termId: 1215083710 });
  assert.deepEqual(parseMagiclineRef("abc"), {});
  assert.equal(tariffByName(" skill ")?.key, "skill");
  assert.equal(tariffByName("SKILL Mitgliedschaft"), null);
  assert.deepEqual(TARIFFS.map(t => t.name), ["GYM", "SKILL", "PERFORMANCE"]);
  assert.deepEqual(MOBILE_ORDER, ["skill", "performance", "gym"]);
  assert.equal(slotFromParam("12"), "m12");
  assert.equal(slotFromParam(null), "m1");
  const r = resolve([bundle(1, "GYM", [term(11, { termValue: 12 })])]);
  assert.equal(termFor(byKey(r, "gym"), "m1").slot, "m12", "nur 12 Monate da");
});

/* Nachbau der Antwort von GET rate-bundle vom 29.11.2026 (nur die Felder, die zählen), Preise erfunden */
const bonus = (o = {}) => ({ termUnit: "MONTH", termValue: 1, termStrategy: "CONTRACT_START", displaySeparately: false, runtimeExtensionType: "WITHOUT_EXTENSION", extendsCancellationPeriod: false, ...o });
const live = (id, name, t1, t12, price) => bundle(id, name, [
  term(t1, { price, rateBonusPeriods: [], rateStartPrice: price, cancellationPeriod: 1, cancellationPeriodUnit: "MONTH" }),
  term(t12, { price, termValue: 12, termValueWithoutBonusPeriod: 12, rateBonusPeriods: [bonus()], rateStartPrice: 0, cancellationPeriod: 1, cancellationPeriodUnit: "MONTH" }),
]);
const LIVE = [
  bundle(1215083700, "SKILL Mitgliedschaft", [term(1215083710, { price: 109, paymentFrequencyValue: 4, paymentFrequencyUnit: "WEEK" })]),
  live(1215946530, "GYM", 1215946540, 1215946550, 30),
  live(1215946560, "SKILL", 1215946570, 1215946580, 60),
  live(1215946600, "PERFORMANCE", 1215946571, 1215946572, 150),
];

test("Echte IDs aus src/config/offers.ts: ein Angebot je Tarif, beide Laufzeiten, 12 Monate mit Gratismonat", () => {
  const r = resolveTariffs(LIVE);
  assert.deepEqual(r.map(t => [t.key, t.m1?.term.id, t.m12?.term.id]), [["gym", 1215946540, 1215946550], ["skill", 1215946570, 1215946580], ["performance", 1215946571, 1215946572]]);
  for (const t of r) { assert.equal(t.available, true, t.key); assert.equal(t.m1.freeFirstMonth, false, t.key); assert.equal(t.m12.freeFirstMonth, true, t.key); assert.deepEqual(t.problems, [], t.key); }
  /* Netlify-Variable geht vor den IDs im Code */
  assert.equal(byKey(resolveTariffs(LIVE, { VITE_BUNDLE_SKILL_1M: "1215946530:1215946540" }), "skill").m1.term.id, 1215946540);
  /* Angebot nicht im rate-bundle: keine Karte, kein Rückgriff auf den Namen */
  assert.equal(byKey(resolveTariffs(LIVE.filter(b => b.id !== 1215946600)), "performance").available, false);
  for (const t of TARIFFS) { const refs = tariffRefs(t); assert.ok(refs.m1.bundleId && refs.m12.bundleId, t.key); }
});

test("Geschenkter Monat: Lage der Bonuszeit aus termStrategy, Startpreis über 0 widerspricht", () => {
  const t12 = (o = {}) => term(1, { termValue: 12, ...o });
  assert.equal(hasFreeFirstMonth(t12({ rateBonusPeriods: [bonus()], rateStartPrice: 0 })), true, "Antwort vom 29.11.2026");
  assert.equal(hasFreeFirstMonth(t12({ rateBonusPeriods: [bonus()] })), true, "Bonus am Vertragsbeginn");
  assert.equal(hasFreeFirstMonth(t12({ rateBonusPeriods: [{ termValue: 1, termUnit: "MONTH" }] })), true, "ohne termStrategy");
  assert.equal(hasFreeFirstMonth(t12({ rateBonusPeriods: [bonus({ termStrategy: "CONTRACT_END" })] })), false, "Bonus nicht am Beginn");
  assert.equal(hasFreeFirstMonth(t12({ rateBonusPeriods: [bonus({ termStrategy: "CONTRACT_END" })], rateStartPrice: 75 })), false);
  assert.equal(hasFreeFirstMonth(t12({ rateBonusPeriods: [bonus({ termStrategy: "" })] })), false, "leere Angabe zählt nicht");
  assert.equal(hasFreeFirstMonth(t12({ rateBonusPeriods: [bonus()], rateStartPrice: 75 })), false, "Startpreis über 0");
  assert.equal(hasFreeFirstMonth(t12({ rateStartPrice: 0 })), true, "Startpreis 0");
  assert.equal(hasFreeFirstMonth(term(1, { rateBonusPeriods: [], rateStartPrice: 75 })), false, "monatlich kündbar");
});

test("Angebote der Tarifleiter für das iPad: aufgelöst, eingetragen oder mit genauem Namen", () => {
  const ids = ladderBundleIds([...LIVE, bundle(1215471120, "ONLY GYM", [term(1, { paymentFrequencyValue: 4, paymentFrequencyUnit: "WEEK" })])]);
  assert.deepEqual([...ids].sort(), [1215946530, 1215946560, 1215946600]);
  /* Nicht buchbar (Preis 0), aber genau der Tarifname: trotzdem nicht in die bisherige Liste */
  const named = ladderBundleIds([bundle(9, " gym ", [term(91, { price: 0 })]), bundle(8, "SKILL Unlimited", [term(81)])], {}, undefined, NO_IDS);
  assert.deepEqual([...named], [9]);
  /* Über eine Netlify-Variable eingetragen, anderer Name, auch nur mit Term-ID */
  const env = ladderBundleIds([bundle(5, "Neu 2027", [term(51)]), bundle(6, "Neu 12", [term(61, { termValue: 12 })])], { VITE_BUNDLE_SKILL_1M: "5", VITE_BUNDLE_SKILL_12M: "61" }, undefined, NO_IDS);
  assert.deepEqual([...env].sort(), [5, 6]);
  assert.deepEqual([...ladderBundleIds([], {}, undefined, NO_IDS)], []);
});
