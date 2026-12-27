/* Test für das Tarif-Formular ohne Browser und ohne Netz (Auftrag Tarife 2027, D6 und D16): Testmodus je Hostname (src/lib/testmode.ts),
   Texte der Zusammenfassung (src/lib/tariffText.ts) mit erfundenen rate-bundle-Daten und das Lesen des Abschlusses auf /mitgliedschaft/danke
   (src/lib/tariffContract.ts, auch für den Altfall PERFORMANCE). Erfundene Vertragsnummern und Preise. Aufruf: npm run test:formular */
import { test } from "node:test";
import assert from "node:assert/strict";
import { testModeFor, TEST_LABEL, isTestModePath, testModeSilent } from "../src/lib/testmode.ts";
import { summaryRows, closingNote, priceLine, cancelText, periodText, termName, feeLine, trustLine, laterHint, LATER_LABEL } from "../src/lib/tariffText.ts";
import { resolveTariffs } from "../src/lib/tariffs.ts";
import { TARIFFS } from "../src/config/offers.ts";
import { readTariffContract } from "../src/lib/tariffContract.ts";
import { parseSepaAgreement } from "../src/lib/sepaText.ts";
import { GYM29 } from "../src/lib/gym29.ts";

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

test("Ohne Messung im Testmodus: nur auf den Tarif-Formularen, /gym29 und ihren Dankeseiten", () => {
  for (const p of ["/mitgliedschaft/gym", "/mitgliedschaft/skill/", "/Mitgliedschaft/SKILL", "/mitgliedschaft/danke"]) assert.equal(isTestModePath(p), true, p);
  for (const p of [GYM29.path, GYM29.successPath, "/gym29/", "/GYM29", "/gym29/danke/"]) assert.equal(isTestModePath(p), true, p);
  /* PERFORMANCE hat seit 15.12.2026 kein Formular mehr, die Adresse leitet auf /mitgliedschaft (src/lib/redirects.ts) */
  for (const p of ["/", "/mitgliedschaft", "/mitgliedschaft/elite", "/mitgliedschaft/performance", "/Mitgliedschaft/PERFORMANCE", "/start39", "/danke", "/mitgliedschaft/skill/extra", "/gym29x", "/gym29/danke/extra", "/blackweek", "/blackweek/danke", ""]) assert.equal(isTestModePath(p), false, p);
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

/* ---------- Dankeseite /mitgliedschaft/danke: Abschluss aus sessionStorage "skill-contract", Adresse und Testmodus ---------- */
const stored = (o = {}) => ({ offer: "GYM", cid: "C-1001", name: " Mara ", start: "2027-01-04", price: 50, months: 1, t: "tokabcdefghijkmnpqrs", ...o });

test("Dankeseite: eigener Abschluss von GYM, SKILL und Altfall PERFORMANCE mit Namen und Messung", () => {
  for (const [offer, name, months] of [["GYM", "GYM", 1], [" skill ", "SKILL", 12], ["PERFORMANCE", "PERFORMANCE", 1], ["performance", "PERFORMANCE", 12]]) {
    const c = readTariffContract(stored({ offer, months }), "C-1001", null, false);
    assert.deepEqual(c, { tariff: name, cid: "C-1001", first: "Mara", start: "2027-01-04", price: 50, months, t: "tokabcdefghijkmnpqrs", test: false, measure: true }, offer);
  }
  /* Ohne Vertragsnummer in der Adresse zählt der gespeicherte Abschluss */
  assert.equal(readTariffContract(stored({ offer: "PERFORMANCE" }), "", null, false).measure, true, "Altfall auch ohne Nummer in der Adresse");
  /* Name aus dem Speicher geht vor ?offer= */
  assert.equal(readTariffContract(stored({ offer: "PERFORMANCE" }), "C-1001", "GYM", false).tariff, "PERFORMANCE");
});

test("Dankeseite: gemessen wird nur ein eigener Abschluss mit Preis über 0, nie ein fremder oder älterer", () => {
  /* Kein oder kein gültiger Preis: Tarif und Daten ja, Messung nein, kein Ersatzpreis */
  for (const price of [undefined, null, 0, -5, "50", Number.NaN, Number.POSITIVE_INFINITY]) {
    const c = readTariffContract(stored({ offer: "PERFORMANCE", price }), "C-1001", null, false);
    assert.equal(c.tariff, "PERFORMANCE", String(price)); assert.equal(c.first, "Mara");
    assert.equal(c.price, 0, String(price)); assert.equal(c.measure, false, String(price));
  }
  /* Älterer Vertrag im selben Tab: nur Tarif aus ?offer= und Nummer aus der Adresse, ohne Vorname, Start, Laufzeit, Preis und Schlüssel */
  const older = readTariffContract(stored({ cid: "C-1000" }), "C-1001", "SKILL", false);
  assert.deepEqual(older, { tariff: "SKILL", cid: "C-1001", first: "", start: "", price: 0, months: undefined, t: undefined, test: false, measure: false });
  /* Unbekannter oder alter Name im Speicher: kein eigener Abschluss, auch wenn die Nummer passt */
  for (const offer of ["SKILL Mitgliedschaft", "Elite", "START 39", "", undefined, 42]) {
    const c = readTariffContract(stored({ offer }), "C-1001", null, false);
    assert.equal(c.tariff, "", String(offer)); assert.equal(c.measure, false, String(offer)); assert.equal(c.first, "", String(offer));
  }
  /* Nur ?offer=: Name ja (auch der Altfall), Messung nie */
  for (const [offer, name] of [["PERFORMANCE", "PERFORMANCE"], ["gym", "GYM"], ["SKILL Unlimited", ""], [null, ""]]) {
    const c = readTariffContract(null, "C-1001", offer, false);
    assert.equal(c.tariff, name, String(offer)); assert.equal(c.cid, "C-1001"); assert.equal(c.measure, false, String(offer));
  }
  /* Ohne Vertragsnummer im Speicher kein eigener Abschluss */
  assert.equal(readTariffContract(stored({ cid: "" }), "", "GYM", false).measure, false);
  /* Kaputter Speicher wirft nicht */
  for (const s of [null, undefined, "abc", 5, true, []]) assert.equal(readTariffContract(s, "", "SKILL", false).tariff, "SKILL", JSON.stringify(s) ?? "undefined");
  /* Laufzeit nur 1 oder 12 */
  for (const months of [6, "12", 0, undefined]) assert.equal(readTariffContract(stored({ months }), "C-1001", null, false).months, undefined, String(months));
});

test("Dankeseite: im Testmodus nie gemessen (Vorschau, Vertragsnummer TEST, Abschluss im Testmodus)", () => {
  assert.equal(readTariffContract(stored(), "C-1001", null, true).measure, false, "Vorschau oder lokaler Schalter");
  assert.equal(readTariffContract(stored(), "C-1001", null, true).test, true);
  const t = readTariffContract(stored({ cid: "TEST" }), "TEST", null, false);
  assert.equal(t.test, true); assert.equal(t.measure, false); assert.equal(t.tariff, "GYM");
  assert.equal(readTariffContract(null, "TEST", "SKILL", false).test, true, "Nummer TEST nur aus der Adresse");
  assert.equal(readTariffContract(stored({ test: true }), "C-1001", null, false).measure, false, "Abschluss im Testmodus");
  assert.equal(readTariffContract(stored({ test: "true" }), "C-1001", null, false).measure, true, "nur true zählt");
});

test("SEPA-Mandatstext aus Magicline: JSON-String wie heute, Objekt wie früher, Fehlerseiten nie", () => {
  const text = "Ich ermächtige Muster Abrechnung GmbH, Zahlungen von meinem Konto unter Angabe der Gläubiger ID-Nr DE00ZZZ00000000000 mittels Lastschrift einzuziehen.";
  assert.equal(parseSepaAgreement(JSON.stringify(text)), text, "einfacher JSON-String");
  assert.equal(parseSepaAgreement(JSON.stringify(text.replace(", ", ",\n   "))), text, "Umbrüche zu Leerzeichen");
  for (const k of ["text", "content", "agreement"]) assert.equal(parseSepaAgreement(JSON.stringify({ [k]: text })), text, "Objekt mit " + k);
  assert.equal(parseSepaAgreement(text), text, "reiner Text");
  for (const raw of ["", "null", "{}", "[]", "42", "true", JSON.stringify(""), JSON.stringify("Fehler"), JSON.stringify({ text: 5 }), "<!doctype html><html><body>" + text + "</body></html>", JSON.stringify("<p>" + text + "</p>"), JSON.stringify(text.repeat(40))])
    assert.equal(parseSepaAgreement(raw), null, raw.slice(0, 40));
});
