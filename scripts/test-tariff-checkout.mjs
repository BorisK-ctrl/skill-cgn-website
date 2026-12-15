/* Test für das Tarif-Formular ohne Browser und ohne Netz (Auftrag Tarife 2027, D6 und D16): Testmodus je Hostname (src/lib/testmode.ts)
   und Texte der Zusammenfassung (src/lib/tariffText.ts) mit erfundenen rate-bundle-Daten. Aufruf: npm run test:formular */
import { test } from "node:test";
import assert from "node:assert/strict";
import { testModeFor, TEST_LABEL, isTestModePath, testModeSilent } from "../src/lib/testmode.ts";
import { summaryRows, closingNote, priceLine, cancelText, periodText, termName, feeLine, trustLine, laterHint, LATER_LABEL } from "../src/lib/tariffText.ts";
import { resolveTariffs } from "../src/lib/tariffs.ts";
import { TARIFFS } from "../src/config/offers.ts";

test("Testmodus nie in Produktion, immer in Netlify-Vorschauen, lokal nur mit Schalter", () => {
  for (const h of ["skill-studios.com", "www.skill-studios.com", "stellular-lokum-05d42f.netlify.app", "SKILL-STUDIOS.COM"]) {
    assert.equal(testModeFor(h, "1"), false, h);
    assert.equal(testModeFor(h, null), false, h);
  }
  assert.equal(testModeFor("deploy-preview-42--stellular-lokum-05d42f.netlify.app", null), true);
  assert.equal(testModeFor("feat-tarife--stellular-lokum-05d42f.netlify.app", null), true);
  assert.equal(testModeFor("localhost", null), false);
  assert.equal(testModeFor("localhost", "0"), false);
  assert.equal(testModeFor("localhost", "1"), true);
  assert.equal(testModeFor("127.0.0.1", "1"), true);
  assert.equal(testModeFor("andere-seite.netlify.app", "1"), false, "ohne -- keine Vorschau");
  assert.equal(testModeFor("", "1"), false);
  assert.equal(TEST_LABEL, "Testmodus, es wird nichts gesendet");
});

test("Ohne Messung im Testmodus: nur auf den Tarif-Formularen und der Dankeseite", () => {
  for (const p of ["/mitgliedschaft/gym", "/mitgliedschaft/skill/", "/Mitgliedschaft/SKILL", "/mitgliedschaft/danke"]) assert.equal(isTestModePath(p), true, p);
  /* PERFORMANCE hat seit 15.12.2026 kein Formular mehr, die Adresse leitet auf /mitgliedschaft (src/lib/redirects.ts) */
  for (const p of ["/", "/mitgliedschaft", "/mitgliedschaft/elite", "/mitgliedschaft/performance", "/Mitgliedschaft/PERFORMANCE", "/start39", "/danke", "/mitgliedschaft/skill/extra", ""]) assert.equal(isTestModePath(p), false, p);
  assert.equal(testModeSilent(), false, "ohne window (Prerendering, Node) nie");
});

const term = (id, o = {}) => ({ id, price: 50, termValue: 1, termUnit: "MONTH", paymentFrequencyValue: 1, paymentFrequencyUnit: "MONTH", cancellationPeriod: 1, cancellationPeriodUnit: "MONTH", flatFees: [], ...o });
/* Ohne die IDs aus src/config/offers.ts, damit die Suche über den Namen das erfundene Angebot findet. Nur die Laufzeiten im Verkauf. */
const NO_IDS = TARIFFS.map(t => ({ ...t, bundleIds: Object.fromEntries(Object.entries(t.bundleIds).map(([slot, c]) => [slot, { env: c.env }])) }));
const skill = (terms) => resolveTariffs([{ id: 1, name: "SKILL", terms }], {}, NO_IDS).find(t => t.key === "skill");
const gym = (terms) => resolveTariffs([{ id: 2, name: "GYM", terms }], {}, NO_IDS).find(t => t.key === "gym");

test("Zusammenfassung monatlich kündbar: Zeilen wie im Auftrag, Preis aus dem Term", () => {
  const s = skill([term(11), term(12, { termValue: 12 })]);
  const rows = summaryRows(s, s.m1);
  assert.deepEqual(rows.map(r => r.label), ["Tarif", "Laufzeit", "Preis im Monat", "Aufnahmegebühr", "Kündigung"]);
  assert.equal(rows[0].value, "SKILL");
  assert.equal(rows[1].value, "Monatlich kündbar");
  assert.equal(rows[2].value, "50 €");
  assert.equal(rows[3].value, "0 €");
  assert.equal(rows[4].value, "1 Monat Frist zum Laufzeitende");
  assert.equal(closingNote(s.m1), "Monatlich kündbar. Erste Abbuchung zum Startdatum.");
  assert.equal(priceLine(s.m1), "50 € im Monat, monatlich kündbar, keine Aufnahmegebühr");
  assert.equal(trustLine(s.m1), "Sicher bezahlen per SEPA-Lastschrift, keine Aufnahmegebühr");
});

test("GYM: nur monatlich kündbar, auch wenn Magicline 12 Monate liefert", () => {
  const g = gym([term(21), term(22, { termValue: 12, rateBonusPeriods: [{ termValue: 1, termUnit: "MONTH" }], rateStartPrice: 0 })]);
  assert.equal(g.m12, null, "kein Schalter, kein ?laufzeit=12");
  const rows = summaryRows(g, g.m1);
  assert.deepEqual(rows.map(r => r.label), ["Tarif", "Laufzeit", "Preis im Monat", "Aufnahmegebühr", "Kündigung"]);
  assert.equal(rows[0].value, "GYM");
  assert.equal(rows[1].value, "Monatlich kündbar");
  assert.equal(termName(g.main), "Monatlich kündbar");
});

test("12 Monate: Erster Monat 0 € nur mit Bestätigung aus Magicline", () => {
  const plain = skill([term(11), term(12, { termValue: 12 })]);
  assert.equal(summaryRows(plain, plain.m12).some(r => r.label === "Erster Monat"), false);
  assert.equal(termName(plain.m12), "12 Monate");
  assert.equal(closingNote(plain.m12, true), "12 Monate Laufzeit. Erste Abbuchung zum Startdatum. Bestätigung kommt per E-Mail.");
  const free = skill([term(11), term(12, { termValue: 12, rateBonusPeriods: [{ termValue: 1, termUnit: "MONTH" }] })]);
  const rows = summaryRows(free, free.m12);
  assert.deepEqual(rows.map(r => r.label), ["Tarif", "Laufzeit", "Preis im Monat", "Erster Monat", "Aufnahmegebühr", "Kündigung"]);
  assert.equal(rows[1].value, "12 Monate");
  assert.equal(rows[3].value, "0 €");
  assert.equal(termName(free.m12), "12 Monate, 1 Monat geschenkt");
  assert.equal(closingNote(free.m12), "12 Monate Laufzeit. Der erste Monat kostet 0 €.");
});

test("Aufnahmegebühr und Kündigung nur aus den Daten, nichts erfunden", () => {
  const s = skill([term(11, { flatFees: [{ name: "Aktivierung", price: 29 }, { name: "Karte", price: 10.5 }], cancellationPeriod: undefined, cancellationPeriodUnit: undefined })]);
  const rows = summaryRows(s, s.m1);
  assert.equal(rows.find(r => r.label === "Aufnahmegebühr").value, "39,50 €");
  assert.equal(rows.some(r => r.label === "Kündigung"), false, "ohne Frist in Magicline keine Zeile");
  assert.equal(feeLine(s.m1), "Aufnahmegebühr 39,50 €");
  assert.equal(trustLine(s.m1), "Sicher bezahlen per SEPA-Lastschrift");
  assert.equal(cancelText({ cancellationPeriod: 3, cancellationPeriodUnit: "month" }), "3 Monate Frist zum Laufzeitende");
  assert.equal(periodText(2, "WEEK"), "2 Wochen");
  assert.equal(periodText(0, "MONTH"), "");
  assert.equal(periodText(1, "QUARTER"), "");
});

test("Später starten: ohne Deal, mit Gratismonat ohne Erste Abbuchung zum Startdatum", () => {
  const free = skill([term(11), term(12, { termValue: 12, rateBonusPeriods: [{ termValue: 1, termUnit: "MONTH", termStrategy: "CONTRACT_START" }], rateStartPrice: 0 })]);
  assert.equal(LATER_LABEL, "Später starten");
  assert.equal(laterHint(free.m1, "24.1.2027"), "Du schließt den Vertrag heute ab. Erste Abbuchung zum Startdatum, spätestens 24.1.2027.");
  assert.equal(laterHint(free.m12, "24.1.2027"), "Du schließt den Vertrag heute ab. Start spätestens 24.1.2027. Der erste Monat kostet 0\u00a0€.");
  assert.equal(closingNote(free.m12), "12 Monate Laufzeit. Der erste Monat kostet 0\u00a0€.");
  const plain = skill([term(11), term(12, { termValue: 12 })]);
  assert.match(laterHint(plain.m12, "24.1.2027"), /Erste Abbuchung zum Startdatum/, "ohne Bestätigung wie bisher");
  for (const t of [LATER_LABEL, laterHint(free.m1, "x"), laterHint(free.m12, "x"), laterHint(plain.m12, "x")]) assert.doesNotMatch(t, /Deal/, t);
});

test("Texte ohne Doppelpunkt und ohne Gedankenstrich", () => {
  const free = skill([term(11), term(12, { termValue: 12, rateStartPrice: 0, flatFees: [{ name: "A", price: 19 }] })]);
  const texts = [free.m1, free.m12].flatMap(rt => [priceLine(rt), closingNote(rt), closingNote(rt, true), termName(rt), feeLine(rt), trustLine(rt), laterHint(rt, "24.1.2027"), ...summaryRows(free, rt).flatMap(r => [r.label, r.value])]).concat(LATER_LABEL);
  for (const t of texts) assert.doesNotMatch(t, /[:;!–—]|\s-\s/, t);
});
