/*
 * Tarife GYM und SKILL auf dem Server (Auftrag Tarife 2027, D15): eine Stelle für Checkout-Datensatz (checkout-lead.mts),
 * Mail "Neuer Vertrag" (notify.ts), Willkommensmail (welcome.ts), Erinnerung (notify.ts, checkout-reminder.mts) und Tagesbericht
 * (sales-report.ts). Name, Satz, Inhalt und Laufzeit-Wörter kommen aus src/config/offers.ts. Die Datei importiert nur diese, und die ist
 * rein (ohne Imports, ohne import.meta.env, ohne Browser-APIs), deshalb darf der Server sie bündeln.
 *
 * PERFORMANCE wird seit 15.12.2026 nicht mehr verkauft (Entscheidung Boris 14. und 15.12.2026). Abschlüsse, die vorher begonnen haben, kommen
 * noch an (offener Tab, Formular /mitgliedschaft/performance). Für sie kennt der Server den Tarif weiter aus LEGACY_TARIFFS in
 * src/config/offers.ts (ServerTariff, isLegacy): echter Name in Datensatz, Mails und Tagesbericht, keine Erinnerungsmail
 * (checkout-reminder.mts), im Tagesbericht nur in der Summe (sales-report.ts). Auf der Website gibt es dafür weder Karte noch Formular.
 *
 * Preise nur aus dem rate-bundle: der Browser schickt den Monatsbeitrag des gewählten Magicline-Terms mit (Formular /mitgliedschaft/<tarif>,
 * src/components/StartCheckout.tsx, Feld value in Schritt 1 und beim Abschluss), der Datensatz merkt ihn sich (CheckoutLead.price).
 * Es gibt keinen Ersatzpreis: fehlt der Preis, nennen Mails und Erinnerung keinen.
 * Den geschenkten ersten Monat und "keine Aufnahmegebühr" bestätigt nur Magicline im Browser (D2), die Mails versprechen beides nicht.
 *
 * GYM 29 (Auftrag Boris vom 15.12.2026, Teil B, B-D7) läuft hier wie ein Tarif im Verkauf, nur mit eigener Seite: Formular /gym29 statt
 * /mitgliedschaft/<tarif> (formPathOf), Name "GYM 29" in Datensatz, Kampagne, Mails und Meta, Inhalt wie GYM (keine Kurse, also kein Satz
 * über Kurse und kein Link zum Probetraining in der Willkommensmail), Erinnerung mit dem Link zurück auf /gym29, eigene Zeile im Tagesbericht.
 * Auch hier kein Preis im Code, der Monatsbeitrag kommt aus dem rate-bundle wie bei den Tarifen.
 *
 * Rein, ohne Speicher, Netz und process.env. Test: npm run test:server, für GYM 29 npm run test:gym29.
 */
import { GYM29, LEGACY_TARIFFS, TARIFFS, TARIFF_TEXT, isGym29Name, isTariffKey, tariffByKey, tariffOrLegacyByName, tariffPath, type Gym29Offer, type LegacyTariff, type Tariff } from "../../../src/config/offers.ts";

export { GYM29, LEGACY_TARIFFS, TARIFFS, TARIFF_TEXT };
export type { Gym29Offer, LegacyTariff, Tariff };
/** Tarif auf dem Server: einer der verkauften (GYM, SKILL), GYM 29 von /gym29 oder ein Altfall, der nicht mehr verkauft wird (PERFORMANCE). */
export type ServerTariff = Tariff | LegacyTariff | Gym29Offer;
/** Altfall aus LEGACY_TARIFFS, also nicht mehr im Verkauf? */
export const isLegacy = (t: ServerTariff | null | undefined): t is LegacyTariff => !!t && "legacy" in t && t.legacy === true;
/** GYM 29 von /gym29? */
export const isGym29 = (t: ServerTariff | null | undefined): t is Gym29Offer => !!t && t.key === GYM29.key;

/** Tarif zu einem Formularpfad /mitgliedschaft/gym oder /skill (Groß und klein egal, Schrägstrich am Ende egal), für Altfälle auch
 *  /mitgliedschaft/performance, für GYM 29 /gym29, sonst null. */
export function tariffOfPath(p: unknown): ServerTariff | null {
  const s = String(p ?? "").trim();
  if (/^\/gym29\/?$/i.test(s)) return GYM29;
  const key = /^\/mitgliedschaft\/([a-z]+)\/?$/i.exec(s)?.[1].toLowerCase();
  if (!key) return null;
  return isTariffKey(key) ? tariffByKey(key) : LEGACY_TARIFFS.find(t => t.key === key) ?? null;
}
/** Seite des Formulars im Datensatz (path und page): /mitgliedschaft/<tarif> klein, ohne Schrägstrich am Ende, GYM 29 /gym29. */
export const formPathOf = (t: ServerTariff): string => (isGym29(t) ? GYM29.path : `/mitgliedschaft/${t.key}`);
/** Rhythmus nach dem Preis in Mails und Bericht: Tarife "im Monat", GYM 29 "alle 4 Wochen" (GYM29.per, Entscheidung Boris 17.12.2026) */
export const perText = (t: ServerTariff): string => (isGym29(t) ? GYM29.per : TARIFF_TEXT.perMonth);

/** Tarif eines Checkout-Datensatzes, nur über die Seite (page beim Abschluss, path aus Schritt 1). Ein frei geschickter Angebotsname zählt
 *  hier nicht, damit kein altes Angebot (etwa "SKILL Mitgliedschaft" von /checkout) als Tarif gilt. */
export const tariffOfLead = (l: { path?: string; page?: string } | null | undefined): ServerTariff | null =>
  l ? tariffOfPath(l.page) ?? tariffOfPath(l.path) : null;

/** Angebotsname aus dem Browser gegen die bekannten Tarife geprüft, Altfälle und GYM 29 eingeschlossen: der Name aus src/config/offers.ts,
 *  sonst null. */
export const knownTariff = (name: unknown): ServerTariff | null => tariffOrLegacyByName(name) ?? (isGym29Name(name) ? GYM29 : null);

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

/** Formular des Tarifs, bei 12 Monaten mit ?laufzeit=12 (wie die Karten), nur wenn der Tarif 12 Monate anbietet. Die Erinnerungsmail
 *  hängt resume=TOKEN an. Altfälle haben kein Formular mehr, für sie die Übersicht /mitgliedschaft. GYM 29 zurück auf /gym29 (nur monatlich,
 *  ohne Angebot leitet die Seite selbst auf /mitgliedschaft). */
export const tariffFormPath = (t: ServerTariff, months?: number) =>
  isLegacy(t) ? "/mitgliedschaft" : isGym29(t) ? GYM29.path : tariffPath(t.key, months === 12 && t.terms.includes("m12") ? "m12" : "m1");

/** Kurse im Tarif? Aus dem Inhalt in src/config/offers.ts: SKILL ja (Altfall PERFORMANCE auch), GYM und GYM 29 nein. Ohne Kurse kein Satz
 *  über Kurse. */
export const hasCourses = (t: ServerTariff) => t.items.some(i => /\bKurse?\b/.test(i));

/** WhatsApp-Text nach dem Abschluss, gleich wie auf /mitgliedschaft/danke (scanWhatsAppText in src/pages/MitgliedschaftDanke.tsx, D8). */
export const scanWhatsAppText = (name: string) => `Hi, ich habe gerade ${name} gebucht, wann passt der Scan?`;

/** Was beim Scan-Termin passiert, dem Termin zum Start mit Körperscan und Trainingsplan. Gleich wie SCAN_EXPECT auf /mitgliedschaft/danke
 *  (src/pages/MitgliedschaftDanke.tsx), npm run test:server prüft das. Beide Tarife versprechen den Plan zum Start (GYM "Körperscan und
 *  Trainingsplan zum Start.", SKILL "Alles aus GYM."), Wortlaut wie in ONBOARDING_EXPECT (lib/welcome.ts). Kein Check-up, der ist der
 *  Termin alle 8 Wochen in SKILL. */
export const SCAN_EXPECT: readonly (readonly [string, string])[] = [
  ["3D Körperscan", "Dein Startpunkt in Zahlen. Muskeln, Körperfett und Haltung."],
  ["Dein Bändchen", "Damit kommst du ab dem Tag ins Gym."],
  ["Dein Trainingsplan", "Wir erstellen ihn für dich, passend zu deinem Scan und deinem Ziel."],
  ["Einweisung", "Wir zeigen dir die Geräte und wie alles läuft. Danach legst du los."],
];
