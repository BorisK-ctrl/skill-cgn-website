/*
 * Tarife GYM, SKILL, PERFORMANCE auf dem Server (Auftrag Tarife 2027, D15): eine Stelle für Checkout-Datensatz (checkout-lead.mts),
 * Mail "Neuer Vertrag" (notify.ts), Willkommensmail (welcome.ts), Erinnerung (notify.ts, checkout-reminder.mts) und Tagesbericht
 * (sales-report.ts). Name, Satz, Inhalt und Laufzeit-Wörter kommen aus src/config/offers.ts. Die Datei importiert nur diese, und die ist
 * rein (ohne Imports, ohne import.meta.env, ohne Browser-APIs), deshalb darf der Server sie bündeln.
 *
 * Preise nur aus dem rate-bundle: der Browser schickt den Monatsbeitrag des gewählten Magicline-Terms mit (Formular /mitgliedschaft/<tarif>,
 * src/components/StartCheckout.tsx, Feld value in Schritt 1 und beim Abschluss), der Datensatz merkt ihn sich (CheckoutLead.price).
 * Es gibt keinen Ersatzpreis: fehlt der Preis, nennen Mails und Erinnerung keinen.
 * Den geschenkten ersten Monat und "keine Aufnahmegebühr" bestätigt nur Magicline im Browser (D2), die Mails versprechen beides nicht.
 *
 * Rein, ohne Speicher, Netz und process.env. Test: npm run test:server.
 */
import { TARIFFS, TARIFF_TEXT, isTariffKey, tariffByKey, tariffByName, tariffPath, type Tariff } from "../../../src/config/offers.ts";

export { TARIFFS, TARIFF_TEXT };
export type { Tariff };

/** Tarif zu einem Formularpfad /mitgliedschaft/gym, /skill oder /performance (Groß und klein egal, Schrägstrich am Ende egal), sonst null. */
export function tariffOfPath(p: unknown): Tariff | null {
  const key = /^\/mitgliedschaft\/([a-z]+)\/?$/i.exec(String(p ?? "").trim())?.[1].toLowerCase();
  return key && isTariffKey(key) ? tariffByKey(key) : null;
}

/** Tarif eines Checkout-Datensatzes, nur über die Seite (page beim Abschluss, path aus Schritt 1). Ein frei geschickter Angebotsname zählt
 *  hier nicht, damit kein altes Angebot (etwa "SKILL Mitgliedschaft" von /checkout) als Tarif gilt. */
export const tariffOfLead = (l: { path?: string; page?: string } | null | undefined): Tariff | null =>
  l ? tariffOfPath(l.page) ?? tariffOfPath(l.path) : null;

/** Angebotsname aus dem Browser gegen die bekannten Tarife geprüft: der Name aus src/config/offers.ts, sonst null. */
export const knownTariff = (name: unknown): Tariff | null => tariffByName(name);

/** Laufzeit aus dem Browser: 1 oder 12 (Monate), sonst undefined. */
export const cleanMonths = (v: unknown): 1 | 12 | undefined => (v === 12 || v === "12" ? 12 : v === 1 || v === "1" ? 1 : undefined);

/** Monatsbeitrag aus dem rate-bundle, wie ihn der Browser schickt: Zahl über 0 bis 1000, auf Cent gerundet, sonst undefined. */
export function cleanPrice(v: unknown): number | undefined {
  const n = typeof v === "number" ? v : typeof v === "string" && /^\s*\d{1,4}(?:[.,]\d{1,2})?\s*$/.test(v) ? Number(v.trim().replace(",", ".")) : NaN;
  return Number.isFinite(n) && n > 0 && n <= 1000 ? Math.round(n * 100) / 100 : undefined;
}

/** Betrag wie auf der Website: ganze Euro ohne Komma, sonst mit zwei Nachkommastellen. nbsp für HTML. */
export const euro = (n: number, nbsp = false) => `${Number.isInteger(n) ? String(n) : n.toFixed(2).replace(".", ",")}${nbsp ? "&nbsp;" : " "}€`;

/** Laufzeit als Wort aus src/config/offers.ts: "Monatlich kündbar" oder "12 Monate". Ohne gültige Laufzeit leer. */
export const termText = (months?: number): string => (months === 12 ? TARIFF_TEXT.m12 : months === 1 ? TARIFF_TEXT.m1 : "");
/** Dasselbe klein im Satz: "monatlich kündbar" oder "12 Monate Laufzeit". */
export const termInline = (months?: number): string => (months === 12 ? `${TARIFF_TEXT.m12} Laufzeit` : months === 1 ? TARIFF_TEXT.m1.toLowerCase() : "");

/** Formular des Tarifs, bei 12 Monaten mit ?laufzeit=12 (wie die Karten). Die Erinnerungsmail hängt resume=TOKEN an. */
export const tariffFormPath = (t: Tariff, months?: number) => tariffPath(t.key, months === 12 ? "m12" : "m1");

/** Kurse im Tarif? Aus dem Inhalt in src/config/offers.ts: SKILL und PERFORMANCE ja, GYM nein. Ohne Kurse kein Satz über Kurse. */
export const hasCourses = (t: Tariff) => t.items.some(i => /\bKurse?\b/.test(i));

/** WhatsApp-Text nach dem Abschluss, gleich wie auf /mitgliedschaft/danke (scanWhatsAppText in src/pages/MitgliedschaftDanke.tsx, D8). */
export const scanWhatsAppText = (name: string) => `Hi, ich habe gerade ${name} gebucht, wann passt der Scan?`;

/** Was beim Scan-Termin passiert, gleich wie SCAN_EXPECT auf /mitgliedschaft/danke (src/pages/MitgliedschaftDanke.tsx). Ohne Trainingsplan,
 *  den nennt keiner der drei Tarife. */
export const SCAN_EXPECT: readonly (readonly [string, string])[] = [
  ["3D Körperscan", "Dein Startpunkt in Zahlen. Muskeln, Körperfett und Haltung."],
  ["Dein Bändchen", "Damit kommst du ab dem Tag ins Gym."],
  ["Einweisung", "Wir zeigen dir die Geräte und wie alles läuft. Danach legst du los."],
];
