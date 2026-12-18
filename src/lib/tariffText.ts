/*
 * Texte zu Laufzeit, Preis, Aufnahmegebühr und Kündigung der Tarife GYM und SKILL (Auftrag Tarife 2027, D2, D6, D13, D18).
 * Eine Quelle für Karten (src/components/TariffCards.tsx), Formularseite (src/pages/MitgliedschaftTarif.tsx), Zusammenfassung vor der
 * Unterschrift (src/components/StartCheckout.tsx summary) und iPad (src/pages/VorOrt.tsx). Zahlen nur aus dem rate-bundle
 * (ResolvedTerm aus src/lib/tariffs.ts), feste Wörter aus TARIFF_TEXT (src/config/offers.ts).
 * "Erster Monat 0 €" nur, wenn Magicline den geschenkten Monat bestätigt (freeFirstMonth), "keine Aufnahmegebühr" nur bei flatFees 0,
 * eine Kündigungsfrist nur, wenn Magicline sie nennt. Nichts wird ergänzt oder geschätzt.
 * Schreibweise: einfache Wörter, nur Punkt, Komma und Fragezeichen.
 */
import { TARIFF_TEXT } from "../config/offers.ts"; // mit Endung und relativ: Node-Test (scripts/test-tariff-checkout.mjs) und Functions laden die Datei direkt
import { priceText, type ResolvedTariff, type ResolvedTerm } from "./tariffs.ts";
import type { RateBundleTerm } from "./magicline.ts";
import type { SummaryRow } from "../components/StartCheckout.tsx";

/** Betrag mit Euro und geschütztem Leerzeichen, ganze Euro ohne Komma, sonst mit zwei Stellen (priceText) */
export const euroText = (n: number) => `${priceText(n)} €`;

const UNITS: Record<string, [string, string]> = { DAY: ["Tag", "Tage"], WEEK: ["Woche", "Wochen"], MONTH: ["Monat", "Monate"], YEAR: ["Jahr", "Jahre"] };
/** "1 Monat", "3 Monate", leer ohne gültige Angabe */
export function periodText(value: unknown, unit: unknown): string {
  const n = Number(value), u = UNITS[String(unit ?? "").trim().toUpperCase()];
  if (!u || !Number.isFinite(n) || n <= 0) return "";
  return `${n} ${n === 1 ? u[0] : u[1]}`;
}

/** Erster Monat 0 € bestätigt (nur 12 Monate) */
export const freeMonth = (rt: ResolvedTerm | null | undefined) => !!rt && rt.slot === "m12" && rt.freeFirstMonth;
/** Laufzeit als Wort: "Monatlich kündbar", "12 Monate" oder mit bestätigtem Geschenk "12 Monate, 1 Monat geschenkt" */
export const termName = (rt: ResolvedTerm) => (rt.slot === "m1" ? TARIFF_TEXT.m1 : rt.freeFirstMonth ? TARIFF_TEXT.m12Free : TARIFF_TEXT.m12);
/** Laufzeit ohne Geschenk, für Zusammenfassung und Bestätigung: "Monatlich kündbar" oder "12 Monate" */
export const termShort = (rt: ResolvedTerm) => (rt.slot === "m1" ? TARIFF_TEXT.m1 : TARIFF_TEXT.m12);
/** Zeile unter dem Preis auf Karte und Formularseite: "Keine Aufnahmegebühr" oder "Aufnahmegebühr <Betrag> €" */
export const feeLine = (rt: ResolvedTerm) => (rt.fee === 0 ? TARIFF_TEXT.noFee : `Aufnahmegebühr ${euroText(rt.fee)}`);
/** Kündigung laut Magicline, etwa "1 Monat Frist zum Laufzeitende". Leer, wenn Magicline keine Frist nennt (dann keine Zeile). */
export const cancelText = (t: RateBundleTerm) => { const p = periodText(t.cancellationPeriod, t.cancellationPeriodUnit); return p ? `${p} Frist zum Laufzeitende` : ""; };

/** Zeile unter der Überschrift des Formulars: "<Preis> € im Monat, monatlich kündbar, keine Aufnahmegebühr". per: anderer Rhythmus nach
 *  dem Preis, etwa "alle 4 Wochen" für GYM 29 (GYM29.per in src/config/offers.ts). */
export function priceLine(rt: ResolvedTerm, per: string = TARIFF_TEXT.perMonth): string {
  return [`${euroText(rt.price)} ${per}`, rt.slot === "m1" ? "monatlich kündbar" : "12 Monate", ...(freeMonth(rt) ? ["erster Monat 0 €"] : []),
    rt.fee === 0 ? "keine Aufnahmegebühr" : `Aufnahmegebühr ${euroText(rt.fee)}`].join(", ");
}

/** Zusammenfassung vor der Unterschrift (D6): Tarif, Laufzeit, Preis im Monat, Erster Monat (nur bestätigt), Aufnahmegebühr, Kündigung (nur mit
 *  Frist aus Magicline). Den Start ergänzt das Formular selbst. per: anderer Rhythmus (GYM 29), dann "Preis" mit "<Betrag> alle 4 Wochen". */
export function summaryRows(t: Pick<ResolvedTariff, "name">, rt: ResolvedTerm, per?: string): SummaryRow[] {
  const cancel = cancelText(rt.term);
  return [
    { label: "Tarif", value: t.name },
    { label: "Laufzeit", value: termShort(rt) },
    per ? { label: "Preis", value: `${euroText(rt.price)} ${per}` } : { label: "Preis im Monat", value: euroText(rt.price) },
    ...(freeMonth(rt) ? [{ label: "Erster Monat", value: "0 €" }] : []),
    { label: "Aufnahmegebühr", value: euroText(rt.fee) },
    ...(cancel ? [{ label: "Kündigung", value: cancel }] : []),
  ];
}

/** Satz unter dem Knopf zum Abschließen. pos: am iPad mit dem Hinweis auf die Mail. Ohne bestätigtes Geschenk wie bisher "Erste Abbuchung
 *  zum Startdatum", mit Geschenk stattdessen der beitragsfreie erste Monat. */
export function closingNote(rt: ResolvedTerm, pos = false): string {
  const first = rt.slot === "m1" ? "Monatlich kündbar." : "12 Monate Laufzeit.";
  const pay = freeMonth(rt) ? "Der erste Monat kostet 0 €." : "Erste Abbuchung zum Startdatum.";
  return `${first} ${pay}${pos ? " Bestätigung kommt per E-Mail." : ""}`;
}

/** Später starten (Formular Schritt 2, online und am iPad): ein Tarif ist kein befristetes Angebot, deshalb ohne "Deal sichern". */
export const LATER_LABEL = "Später starten";
/** Satz unter dem Startdatum, latest = letzter möglicher Start (etwa 24.1.2027). Mit bestätigtem Gratismonat ohne "Erste Abbuchung zum
 *  Startdatum", der erste Monat kostet dann 0 € (wie closingNote). */
export const laterHint = (rt: ResolvedTerm, latest: string) =>
  freeMonth(rt) ? `Du schließt den Vertrag heute ab. Start spätestens ${latest}. Der erste Monat kostet 0 €.`
    : `Du schließt den Vertrag heute ab. Erste Abbuchung zum Startdatum, spätestens ${latest}.`;

/** Zeile zur sicheren Zahlung unter den Knöpfen des Formulars */
export const trustLine = (rt: ResolvedTerm) => (rt.fee === 0 ? "Sicher bezahlen per SEPA-Lastschrift, keine Aufnahmegebühr" : "Sicher bezahlen per SEPA-Lastschrift");
/** Abrechnung der Tarife (immer monatlich, src/lib/tariffs.ts prüft das), für das SEPA-Mandat im Formular */
export const TARIFF_BILLING = "jeden Monat";
