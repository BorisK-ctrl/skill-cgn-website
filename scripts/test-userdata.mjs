/* Normalisierung für erweiterte Conversions von Google Ads (src/lib/userdata.ts): E-Mail und Telefon, ohne Browser und ohne Netz.
   Erfundene Testdaten. Aufruf: npm run test:userdata */
import { test } from "node:test";
import assert from "node:assert/strict";
import { normEmail, normPhone } from "../src/lib/userdata.ts";

test("Telefon: deutsche Schreibweisen werden E.164", () => {
  for (const [raw, want] of [
    ["0151 2345678", "+491512345678"],
    ["+49 151 2345678", "+491512345678"],
    ["+49 (0) 151 2345678", "+491512345678"],
    ["+49(0)151-2345678", "+491512345678"],
    ["0049151 2345678", "+491512345678"],
    ["0049 (0) 151 2345678", "+491512345678"],
    ["49 151 2345678", "+491512345678"],
    ["151 2345678", "+491512345678"],
    ["  0151 / 234 56 78  ", "+491512345678"],
    ["(0221) 700 936 36", "+4922170093636"],
    ["+49 0151 2345678", "+491512345678"],
    ["tel:+491512345678", "+491512345678"],
  ]) assert.equal(normPhone(raw), want, raw);
});

test("Telefon: Ausland bleibt, wie es ist", () => {
  assert.equal(normPhone("+43 664 1234567"), "+436641234567");
  assert.equal(normPhone("0043 664 1234567"), "+436641234567");
  assert.equal(normPhone("+43 (0) 664 1234567"), "+436641234567");
  /* Italien: die 0 gehört auch international zur Nummer, "(0)" fällt dort nicht weg */
  assert.equal(normPhone("+39 06 12345678"), "+390612345678");
  assert.equal(normPhone("+39 (0) 6 12345678"), "+390612345678");
  assert.equal(normPhone("0039 (0)6 12345678"), "+390612345678");
});

test("Telefon: ohne +, 00 und 0 nur eindeutige deutsche Handynummern", () => {
  for (const [raw, want] of [
    ["49 151 2345678", "+491512345678"],
    ["4917612345678", "+4917612345678"],
    ["151 2345678", "+491512345678"],
    ["160 12345678", "+4916012345678"],
    ["176 1234 5678", "+4917612345678"],
  ]) assert.equal(normPhone(raw), want, raw);
});

test("Telefon: mehrdeutig, mit Zusatz oder zwei Nummern ergibt undefined statt einer falschen Nummer", () => {
  for (const raw of [
    "43 664 1234567",            // Österreich ohne + oder 00, früher +49436641234567
    "1 212 555 0100",            // USA ohne +, früher +4912125550100
    "123456",                    // früher +49123456
    "4915123",                   // zu kurz für eine Handynummer, früher +494915123
    "4921 1234567",              // Emden (04921) ohne 0 oder Düsseldorf mit 49 davor, früher +49211234567
    "221 7009366",               // Festnetz ohne 0, Vorwahl unklar
    "+49 151 2345678 ext 12",    // Durchwahl als Text, früher +49151234567812
    "+49 151 2345678 (mobil)",
    "Tel. 0151 2345678",
    "0151 234 / 0221 99",        // zwei Nummern, früher +49151234022199
    "0151 2345678, 0221 1234567",
    "0151 2345678; 0221 1234567",
    "0151/234/5678",
    "+49 151 / 2345678",         // / nur direkt nach einer Vorwahl mit 0
    "++49 151 2345678",
    "0151 +2345678",
    "+49 151 2345678 +1",
  ]) assert.equal(normPhone(raw), undefined, raw);
});

test("Telefon: zu kurz, zu lang, leer oder ohne Ziffern ergibt undefined", () => {
  for (const raw of ["12", "", "   ", undefined, null, "abc", "+", "0", "00", "+0151 2345678", "0151 2345678 0221 1234567 99"]) assert.equal(normPhone(raw), undefined, String(raw));
});

test("Telefon: Ergebnis erfüllt immer E.164", () => {
  for (const raw of ["0151 2345678", "+49 151 2345678", "+49 (0) 151 2345678", "0049151 2345678", "49 151 2345678", "151 2345678", "+43 664 1234567",
    "0151 / 234 56 78", "(0221) 700 936 36", "+39 (0) 6 12345678", "tel:+491512345678"]) {
    const v = normPhone(raw);
    assert.ok(typeof v === "string" && /^\+[1-9]\d{7,14}$/.test(v), `${raw} ergibt ${v}`);
  }
});

test("E-Mail: getrimmt und kleingeschrieben", () => {
  assert.equal(normEmail(" Max@Beispiel.DE "), "max@beispiel.de");
  assert.equal(normEmail("max.muster+probe@mail.beispiel.co.uk"), "max.muster+probe@mail.beispiel.co.uk");
  assert.equal(normEmail("\tLENA@example.com\n"), "lena@example.com");
});

test("E-Mail: unplausibel ergibt undefined", () => {
  for (const raw of ["", "   ", undefined, null, "max", "max@beispiel", "max@@beispiel.de", "max@bei@spiel.de", "@beispiel.de", "max@.de", "max@beispiel.",
    "max@beispiel..de", "max mustermann@beispiel.de", "max@bei spiel.de"]) assert.equal(normEmail(raw), undefined, String(raw));
});
