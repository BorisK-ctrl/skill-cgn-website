/* Test der Tarif-Auflösung (src/lib/tariffs.ts) mit erfundenen rate-bundle-Daten, ohne Netz. Aufruf: npm run test:tarife
   Seit 15.12.2026 (Entscheidung Boris) zwei Tarife: GYM nur monatlich kündbar, SKILL monatlich kündbar oder 12 Monate. PERFORMANCE wird nicht
   mehr verkauft und steht nur noch in LEGACY_TARIFFS (Server, Dankeseite, iPad), nie als Tarif der Website. Preise in den Daten erfunden. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { resolveTariffs, hasFreeFirstMonth, termFor, slotFromParam, ladderBundleIds } from "../src/lib/tariffs.ts";
import { parseMagiclineRef, tariffByName, tariffOrLegacyByName, tariffRefs, isTariffKey, TARIFFS, TARIFF_KEYS, MOBILE_ORDER, LEGACY_TARIFFS, COMPARE_ROWS, MEMBER_PRICE_ROWS } from "../src/config/offers.ts";

const term = (id, o = {}) => ({ id, price: 50, termValue: 1, termUnit: "MONTH", paymentFrequencyValue: 1, paymentFrequencyUnit: "MONTH", flatFees: [], ...o });
const bundle = (id, name, terms) => ({ id, name, terms });
const byKey = (list, k) => list.find(t => t.key === k);
/* Die Tarife ohne die IDs aus src/config/offers.ts, damit die Tests Namenssuche und Variablen unabhängig von den echten IDs prüfen.
   Nur die Laufzeiten, die der Tarif verkauft (GYM hat keinen Eintrag für 12 Monate). */
const NO_IDS = TARIFFS.map(t => ({ ...t, bundleIds: Object.fromEntries(Object.entries(t.bundleIds).map(([slot, c]) => [slot, { env: c.env }])) }));
const resolve = (bundles, env = {}) => resolveTariffs(bundles, env, NO_IDS);

test("Namenssuche: genau ein Angebot je Tarif, GYM nur monatlich, SKILL 1 und 12 Monate, PERFORMANCE nie", () => {
  const bundles = [
    bundle(1, "GYM", [term(11, { price: 33 }), term(12, { price: 33, termValue: 12 })]),
    bundle(2, " skill ", [term(21), term(22, { termValue: 12, rateBonusPeriods: [{ termValue: 1, termUnit: "MONTH" }] })]),
    bundle(3, "PERFORMANCE", [term(31, { price: 150 })]),
    bundle(4, "SKILL Mitgliedschaft", [term(41, { price: 89, paymentFrequencyValue: 4, paymentFrequencyUnit: "WEEK" })]),
  ];
  const r = resolve(bundles);
  assert.deepEqual(r.map(t => t.key), ["gym", "skill"]);
  assert.equal(byKey(r, "gym").m1.price, 33);
  assert.equal(byKey(r, "gym").m12, null, "GYM ohne 12 Monate, auch wenn das Angebot einen 12-Monats-Term hat");
  assert.equal(byKey(r, "gym").main.slot, "m1");
  assert.equal(byKey(r, "skill").m12.term.id, 22);
  assert.equal(byKey(r, "skill").m12.freeFirstMonth, true);
  assert.equal(byKey(r, "skill").m1.freeFirstMonth, false, "ohne Bonusangabe kein geschenkter Monat");
  assert.ok(r.every(t => [t.m1, t.m12].every(x => !x || x.bundle.id !== 3)), "das Angebot PERFORMANCE löst keinen Tarif auf");
});

test("GYM hat nie 12 Monate: weder über den Namen noch über eine Netlify-Variable noch über ?laufzeit=12", () => {
  const bundles = [bundle(1, "GYM", [term(11), term(12, { termValue: 12, rateBonusPeriods: [{ termValue: 1, termUnit: "MONTH" }] })])];
  const g = byKey(resolve(bundles), "gym");
  assert.equal(g.available, true);
  assert.equal(g.m12, null);
  /* Eine Variable VITE_BUNDLE_GYM_12M (liest der Browser nicht mehr, src/lib/useTariffs.ts) ändert nichts */
  const e = byKey(resolve(bundles, { VITE_BUNDLE_GYM_12M: "1:12", VITE_BUNDLE_GYM_1M: "1" }), "gym");
  assert.equal(e.m1.term.id, 11);
  assert.equal(e.m12, null);
  /* ?laufzeit=12 auf /mitgliedschaft/gym: termFor fällt auf die eine Laufzeit zurück */
  assert.equal(termFor(g, slotFromParam("12")).slot, "m1");
  /* Nur ein 12-Monats-Term im Angebot: GYM ist dann nicht buchbar, statt 12 Monate zu verkaufen */
  const only12 = byKey(resolve([bundle(1, "GYM", [term(12, { termValue: 12 })])]), "gym");
  assert.equal(only12.available, false);
  assert.equal(only12.m1, null);
  assert.equal(only12.m12, null);
  /* Die Bezüge aus src/config/offers.ts: GYM nur monatlich, auch mit gesetzter Variable */
  const gym = TARIFFS.find(t => t.key === "gym");
  assert.deepEqual(gym.terms, ["m1"]);
  assert.deepEqual(tariffRefs(gym, { VITE_BUNDLE_GYM_12M: "1215946530:1215946550" }).m12, {});
  assert.deepEqual(TARIFFS.find(t => t.key === "skill").terms, ["m1", "m12"]);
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
  const bundles = [bundle(700, "A", [term(701, { price: 66 })]), bundle(800, "B", [term(801, { price: 66, termValue: 12 })])];
  const p = byKey(resolve(bundles, { VITE_BUNDLE_SKILL_1M: "700", VITE_BUNDLE_SKILL_12M: "800" }), "skill");
  assert.equal(p.m1.term.id, 701);
  assert.equal(p.m12.term.id, 801);
  const q = byKey(resolve(bundles, { VITE_BUNDLE_SKILL_1M: "700:801" }), "skill");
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

test("Konfiguration: zwei Tarife, PERFORMANCE nur als Altfall", () => {
  assert.deepEqual(parseMagiclineRef("1215083700"), { bundleId: 1215083700 });
  assert.deepEqual(parseMagiclineRef(" 1215083700:1215083710 "), { bundleId: 1215083700, termId: 1215083710 });
  assert.deepEqual(parseMagiclineRef("abc"), {});
  assert.equal(tariffByName(" skill ")?.key, "skill");
  assert.equal(tariffByName("SKILL Mitgliedschaft"), null);
  assert.deepEqual(TARIFFS.map(t => t.name), ["GYM", "SKILL"]);
  assert.deepEqual(TARIFF_KEYS, ["gym", "skill"]);
  assert.deepEqual(MOBILE_ORDER, ["skill", "gym"]);
  assert.deepEqual(TARIFFS.filter(t => t.highlight).map(t => t.key), ["skill"]);
  /* Inhalt genau wie im Auftrag vom 15.12.2026 */
  assert.deepEqual(TARIFFS.map(t => [t.claim, t.items]), [
    ["Du trainierst allein.", ["Gym, Dusche, Getränke, Handtuch.", "Körperscan und Trainingsplan zum Start."]],
    ["Dein Coach bleibt dran.", ["Alles aus GYM.", "4 Kurse im Monat.", "Check-up alle 8 Wochen. 30 Minuten 1:1 mit deinem Coach. Körperscan, Auswertung, neuer Trainingsplan."]],
  ]);
  /* PERFORMANCE: kein Tarif der Website, aber als Altfall mit Namen bekannt */
  assert.equal(tariffByName("PERFORMANCE"), null);
  assert.equal(isTariffKey("performance"), false);
  assert.equal(tariffOrLegacyByName(" performance ")?.name, "PERFORMANCE");
  assert.equal(tariffOrLegacyByName("PERFORMANCE")?.legacy, true);
  assert.equal(tariffOrLegacyByName("skill")?.key, "skill");
  assert.equal(tariffOrLegacyByName("SKILL Unlimited"), null);
  assert.deepEqual(LEGACY_TARIFFS.map(t => [t.key, t.bundleId]), [["performance", 1215946600]]);
  /* Vergleich und Mitgliederpreise ohne Parken, ohne Personal Training, ohne dritte Spalte */
  assert.deepEqual(COMPARE_ROWS.map(r => r.label), ["Gym und Dusche", "Getränke und Handtuch", "Kurse im Monat", "Check-up", "Laufzeit"]);
  for (const r of COMPARE_ROWS) if (r.values !== "laufzeit") assert.deepEqual(Object.keys(r.values), ["gym", "skill"], r.label);
  assert.deepEqual(MEMBER_PRICE_ROWS.map(r => r.label), ["Extra-Kurs, normal 20 €", "Freund mitbringen, 1 Mal im Monat"]);
  assert.deepEqual(TARIFFS.map(t => t.memberPrices), [{ extraKurs: "15 €", freund: "10 €" }, { extraKurs: "12 €", freund: "10 €" }]);
  assert.equal(slotFromParam("12"), "m12");
  assert.equal(slotFromParam(null), "m1");
  const r = resolve([bundle(1, "SKILL", [term(11, { termValue: 12 })])]);
  assert.equal(termFor(byKey(r, "skill"), "m1").slot, "m12", "SKILL nur mit 12 Monaten da");
});

/* Nachbau der Antwort von GET rate-bundle vom 29.11.2026 (nur die Felder, die zählen), Preise erfunden. Das Angebot GYM führt dort auch
   einen 12-Monats-Term, PERFORMANCE steht noch im rate-bundle. */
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

test("Echte IDs aus src/config/offers.ts: GYM monatlich, SKILL beide Laufzeiten mit Gratismonat, PERFORMANCE nicht geladen", () => {
  const r = resolveTariffs(LIVE);
  assert.deepEqual(r.map(t => [t.key, t.m1?.term.id, t.m12?.term.id ?? null]), [["gym", 1215946540, null], ["skill", 1215946570, 1215946580]]);
  for (const t of r) { assert.equal(t.available, true, t.key); assert.equal(t.m1.freeFirstMonth, false, t.key); assert.deepEqual(t.problems, [], t.key); }
  assert.equal(byKey(r, "skill").m12.freeFirstMonth, true);
  assert.equal(byKey(r, "gym").m12, null, "der 12-Monats-Term 1215946550 im Angebot GYM wird nicht verkauft");
  assert.ok(r.every(t => [t.m1, t.m12].every(x => !x || x.bundle.id !== 1215946600)), "Angebot 1215946600 (PERFORMANCE) nicht geladen");
  /* Netlify-Variable geht vor den IDs im Code */
  assert.equal(byKey(resolveTariffs(LIVE, { VITE_BUNDLE_SKILL_1M: "1215946530:1215946540" }), "skill").m1.term.id, 1215946540);
  /* Angebot nicht im rate-bundle: keine Karte, kein Rückgriff auf den Namen */
  assert.equal(byKey(resolveTariffs(LIVE.filter(b => b.id !== 1215946560)), "skill").available, false);
  for (const t of TARIFFS) { const refs = tariffRefs(t); for (const slot of t.terms) assert.ok(refs[slot].bundleId, `${t.key} ${slot}`); }
  assert.deepEqual(tariffRefs(TARIFFS[0]).m12, {}, "GYM ohne 12 Monate");
  assert.deepEqual([tariffRefs(TARIFFS[0]).m1.bundleId, tariffRefs(TARIFFS[1]).m1.bundleId], [1215946530, 1215946560]);
});

test("Geschenkter Monat: Lage der Bonuszeit aus termStrategy, Startpreis über 0 widerspricht", () => {
  const t12 = (o = {}) => term(1, { termValue: 12, ...o });
  assert.equal(hasFreeFirstMonth(t12({ rateBonusPeriods: [bonus()], rateStartPrice: 0 })), true, "Antwort vom 29.11.2026");
  assert.equal(hasFreeFirstMonth(t12({ rateBonusPeriods: [bonus()] })), true, "Bonus am Vertragsbeginn");
  assert.equal(hasFreeFirstMonth(t12({ rateBonusPeriods: [{ termValue: 1, termUnit: "MONTH" }] })), true, "ohne termStrategy");
  assert.equal(hasFreeFirstMonth(t12({ rateBonusPeriods: [bonus({ termStrategy: "CONTRACT_END" })] })), false, "Bonus nicht am Beginn");
  assert.equal(hasFreeFirstMonth(t12({ rateBonusPeriods: [bonus({ termStrategy: "CONTRACT_END" })], rateStartPrice: 50 })), false);
  assert.equal(hasFreeFirstMonth(t12({ rateBonusPeriods: [bonus({ termStrategy: "" })] })), false, "leere Angabe zählt nicht");
  assert.equal(hasFreeFirstMonth(t12({ rateBonusPeriods: [bonus()], rateStartPrice: 50 })), false, "Startpreis über 0");
  assert.equal(hasFreeFirstMonth(t12({ rateStartPrice: 0 })), true, "Startpreis 0");
  assert.equal(hasFreeFirstMonth(term(1, { rateBonusPeriods: [], rateStartPrice: 50 })), false, "monatlich kündbar");
});

test("Angebote der Tarifleiter für das iPad: aufgelöst, eingetragen oder mit genauem Namen, PERFORMANCE nie", () => {
  const ids = ladderBundleIds([...LIVE, bundle(1215471120, "ONLY GYM", [term(1, { paymentFrequencyValue: 4, paymentFrequencyUnit: "WEEK" })])]);
  assert.deepEqual([...ids].sort(), [1215946530, 1215946560, 1215946600]);
  /* Nicht buchbar (Preis 0), aber genau der Tarifname: trotzdem nicht in die bisherige Liste */
  const named = ladderBundleIds([bundle(9, " gym ", [term(91, { price: 0 })]), bundle(8, "SKILL Unlimited", [term(81)])], {}, undefined, NO_IDS);
  assert.deepEqual([...named], [9]);
  /* Über eine Netlify-Variable eingetragen, anderer Name, auch nur mit Term-ID */
  const env = ladderBundleIds([bundle(5, "Neu 2027", [term(51)]), bundle(6, "Neu 12", [term(61, { termValue: 12 })])], { VITE_BUNDLE_SKILL_1M: "5", VITE_BUNDLE_SKILL_12M: "61" }, undefined, NO_IDS);
  assert.deepEqual([...env].sort(), [5, 6]);
  assert.deepEqual([...ladderBundleIds([], {}, undefined, NO_IDS)], []);
  /* PERFORMANCE (nicht mehr im Verkauf): über das Angebot 1215946600 und über den Namen, auch wenn das iPad nur die bisherige Liste zeigt */
  assert.deepEqual([...ladderBundleIds([bundle(1215946600, "Irgendwas", [term(1)])], {}, undefined, NO_IDS)], [1215946600]);
  assert.deepEqual([...ladderBundleIds([bundle(77, " performance ", [term(1)])], {}, undefined, NO_IDS)], [77]);
});
/* GYM 29 (src/lib/gym29.ts): nur über die Netlify-Variable, Preis und Rhythmus aus dem rate-bundle */
const { resolveGym29, gym29Configured, everyText, gym29Cancel, gym29VideoFits, GYM29_VIDEO } = await import("../src/lib/gym29.ts");
test("GYM 29: ohne ID kein Angebot, Rhythmus aus dem Bundle, nie ein Ersatzpreis", () => {
  const four = term(901, { price: 29, paymentFrequencyValue: 4, paymentFrequencyUnit: "WEEK" });
  const bundles = [bundle(900, "GYM 29", [four, term(902, { price: 29, termValue: 12, paymentFrequencyValue: 4, paymentFrequencyUnit: "WEEK" })]), ...LIVE];
  assert.equal(gym29Configured(undefined), false);
  assert.equal(gym29Configured(""), false);
  assert.equal(resolveGym29(bundles, undefined), null, "ohne Variable leitet /gym29 um");
  assert.equal(resolveGym29(null, "900"), null, "rate-bundle noch nicht da");
  const o = resolveGym29(bundles, "900");
  assert.equal(o.term.id, 901); assert.equal(o.price, 29); assert.equal(o.every, "alle 4 Wochen"); assert.equal(o.fee, 0);
  assert.equal(resolveGym29(bundles, "900:901").term.id, 901);
  assert.equal(resolveGym29(bundles, "900:902"), null, "Term mit 12 Monaten ist nicht GYM 29");
  assert.equal(resolveGym29(bundles, "777"), null, "Angebot nicht im rate-bundle");
  assert.equal(resolveGym29([bundle(900, "GYM 29", [{ ...four, price: 0 }])], "900"), null, "Preis 0");
  assert.equal(resolveGym29([bundle(900, "GYM 29", [{ ...four, paymentFrequencyValue: 2 }])], "900"), null, "unbekannter Rhythmus, kein geratenes Wort");
  assert.equal(everyText({ paymentFrequencyValue: 1, paymentFrequencyUnit: "MONTH" }), "im Monat");
  assert.equal(resolveGym29([bundle(900, "GYM 29", [{ ...four, flatFees: [{ price: 89 }] }])], "900").fee, 89);
});
test("GYM 29: Kündigungsfrist nur aus Magicline, Wortlaut nach der Regel", () => {
  const frist = { cancellationPeriod: 1, cancellationPeriodUnit: "MONTH" };
  assert.equal(gym29Cancel({ ...frist, cancelationStrategy: "TERM" }), "1 Monat zum Ende der Laufzeit");
  assert.equal(gym29Cancel({ ...frist, cancelationStrategy: "RECEIPT_DATE" }), "1 Monat ab Eingang der Kündigung");
  assert.equal(gym29Cancel({ ...frist, cancelationStrategy: "SONSTIGE" }), "1 Monat", "unbekannte Regel: nur die Frist, nichts dazu erfunden");
  assert.equal(gym29Cancel(frist), "1 Monat", "Regel fehlt");
  assert.equal(gym29Cancel({ cancellationPeriod: 14, cancellationPeriodUnit: "DAY", cancelationStrategy: "RECEIPT_DATE" }), "14 Tage ab Eingang der Kündigung");
  for (const t of [null, undefined, {}, { cancelationStrategy: "TERM" }, { cancellationPeriod: 0, cancellationPeriodUnit: "MONTH", cancelationStrategy: "TERM" }])
    assert.equal(gym29Cancel(t), "", "ohne Frist kein Text");
});
test("GYM 29: Video nur, wenn Preis und Rhythmus im Bild zum Angebot in Magicline passen", () => {
  assert.equal(gym29VideoFits({ price: 29, every: "alle 4 Wochen" }), true);
  assert.equal(gym29VideoFits({ price: 29, every: "im Monat" }), false, "anderer Rhythmus");
  assert.equal(gym29VideoFits({ price: 39, every: "alle 4 Wochen" }), false, "anderer Preis");
  assert.equal(gym29VideoFits(null), false, "Angebot noch nicht geladen");
  for (const f of [GYM29_VIDEO.src, GYM29_VIDEO.poster]) assert.ok(existsSync(new URL("../public" + f, import.meta.url)), "Datei fehlt: " + f);
});
