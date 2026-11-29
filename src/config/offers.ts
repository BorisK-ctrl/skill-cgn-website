/*
 * Tarifleiter ab 1.12.2026: GYM, SKILL, PERFORMANCE (Auftrag codex-brief-tarife-2027, Stand 29.11.2026).
 * Reine Daten ohne import.meta.env, damit auch die Netlify Functions (Mails, Tagesbericht) diese Datei nutzen können.
 * Preise und Laufzeiten stehen NICHT hier, sie kommen immer live aus dem Magicline rate-bundle (src/lib/tarife2027.ts).
 * bundleEnv = Name der Netlify-Variablen mit der Bundle-ID. Term-IDs werden nie gepflegt, der Term wird im Bundle über termValue und termUnit gewählt.
 * memberPrices sind Mitgliederpreise für Zusatzleistungen (Text, keine Magicline-Preise).
 */
export type TarifKey = "gym" | "skill" | "performance";
export type BundleEnv = "VITE_BUNDLE_GYM" | "VITE_BUNDLE_SKILL" | "VITE_BUNDLE_PERFORMANCE";
export interface MemberPrices { extraKurs: string; personalTraining: string; freund: string }
export interface TarifOffer {
  key: TarifKey; name: string; claim: string; items: readonly string[]; bundleEnv: BundleEnv; highlight: boolean; memberPrices: MemberPrices;
  /** Vergleichstabelle, nur Text */
  compare: { scan: string; kurse: string; parken: string };
  /** Hat der Tarif Kurse? Steuert Willkommensmail und WhatsApp-Text (bei GYM kein Satz über Classes). */
  kurse: boolean;
}

export const TARIF_OFFERS: readonly TarifOffer[] = [
  { key: "gym", name: "GYM", claim: "Du trainierst allein.", bundleEnv: "VITE_BUNDLE_GYM", highlight: false, kurse: false,
    items: ["Gym, Dusche, Getränke, Handtuch.", "Körperscan zum Start."],
    compare: { scan: "Zum Start", kurse: "Keine", parken: "Nein" },
    memberPrices: { extraKurs: "15 €", personalTraining: "normal", freund: "10 €" } },
  { key: "skill", name: "SKILL", claim: "Wir messen deinen Fortschritt.", bundleEnv: "VITE_BUNDLE_SKILL", highlight: true, kurse: true,
    items: ["Alles aus GYM.", "4 Kurse im Monat.", "Alle 2 Monate Körperscan und Gespräch mit dem Coach."],
    compare: { scan: "Alle 2 Monate", kurse: "4", parken: "Nein" },
    memberPrices: { extraKurs: "12 €", personalTraining: "normal", freund: "10 €" } },
  { key: "performance", name: "PERFORMANCE", claim: "Dein Coach begleitet dich.", bundleEnv: "VITE_BUNDLE_PERFORMANCE", highlight: false, kurse: true,
    items: ["Alles aus SKILL.", "8 Kurse im Monat.", "Jeden Monat Körperscan und Gespräch mit dem Coach.", "2 Stunden Parken bei jedem Besuch."],
    compare: { scan: "Jeden Monat", kurse: "8", parken: "2 Stunden je Besuch" },
    memberPrices: { extraKurs: "11 €", personalTraining: "10 % Rabatt", freund: "gratis" } },
] as const;

/** Reihenfolge mobil: SKILL zuerst, dann PERFORMANCE, dann GYM. Desktop: Reihenfolge von TARIF_OFFERS. */
export const MOBILE_ORDER: readonly TarifKey[] = ["skill", "performance", "gym"];

export const tarifOffer = (key: string): TarifOffer | undefined => TARIF_OFFERS.find(t => t.key === key.toLowerCase());
/** Tarif über den Namen (Magicline-Notiz, offerName im Checkout): "SKILL", "skill" */
export const tarifByName = (name: string): TarifOffer | undefined => TARIF_OFFERS.find(t => t.name === String(name || "").trim().toUpperCase());

export const FOOT_LINE = "Monatlich kündbar. Keine Aufnahmegebühr. Wer 12 Monate bleibt, bekommt 1 Monat geschenkt.";
export const TERM_LABEL = { 1: "Monatlich kündbar", 12: "12 Monate, 1 Monat geschenkt" } as const;
export const FIRST_MONTH_FREE = "Erster Monat 0 €";

/** Zeilen der Mitgliederpreise, Normalpreis steht in der Bezeichnung. */
export const MEMBER_PRICE_ROWS: readonly { label: string; key: keyof MemberPrices }[] = [
  { label: "Extra-Kurs, normal 20 €", key: "extraKurs" },
  { label: "Personal Training, 45 Minuten, normal 110 €", key: "personalTraining" },
  { label: "Freund mitbringen, 1 Mal im Monat", key: "freund" },
];

/** Vergleichstabelle unter den Karten */
export const COMPARE_ROWS: readonly { label: string; value: (t: TarifOffer) => string | true }[] = [
  { label: "Gym und Dusche", value: () => true },
  { label: "Getränke und Handtuch", value: () => true },
  { label: "Körperscan und Coach-Gespräch", value: t => t.key === "gym" ? "Scan zum Start" : t.compare.scan },
  { label: "Kurse im Monat", value: t => t.compare.kurse },
  { label: "Parken", value: t => t.compare.parken },
];

/** FAQ /mitgliedschaft. Nur diese Antworten, nichts dazu erfinden. */
export const TARIF_FAQ: readonly (readonly [string, string])[] = [
  ["Wie lange läuft der Vertrag und wie kündige ich?", "Du wählst monatlich kündbar oder 12 Monate. Abgerechnet wird monatlich. Wer 12 Monate bleibt, bekommt 1 Monat geschenkt."],
  ["Gibt es eine Aufnahmegebühr?", "Nein. Keine Aufnahmegebühr, in keinem Tarif."],
  ["Kann ich den Tarif wechseln?", "Jederzeit nach oben zum nächsten Abrechnungstermin, nach unten zum Laufzeitende."],
  ["Ich habe Urban Sports Club. Lohnt sich eine Mitgliedschaft?", "Classes über die USC App buchbar, eine Mitgliedschaft lohnt sich ab etwa 4 Classes im Monat."],
  ["Wie funktioniert Parken bei PERFORMANCE?","2 Stunden je Besuch im Parkhaus Brückenstraße, Ticket an der Rezeption entwerten, höchstens 1 Besuch pro Tag."],
  ["Was bedeutet 12 Monate, 1 Monat geschenkt?", "Der erste Monat ist beitragsfrei. Danach läuft der Vertrag monatlich kündbar weiter."],
  ["Wann habt ihr geöffnet?", "Montag bis Donnerstag 7 bis 22 Uhr, Freitag 7 bis 20 Uhr, Samstag und Sonntag 9 bis 20 Uhr."],
];
