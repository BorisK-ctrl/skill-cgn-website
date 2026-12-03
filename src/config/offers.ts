/*
 * Tarifleiter ab 1.12.2026 (Auftrag Boris, Stand 29.11.2026): GYM, SKILL, PERFORMANCE. SKILL ist der Haupttarif.
 * Eine Quelle für Website, Formular, iPad und Server. Hier stehen nur die festen Inhalte (Name, Satz, Inhalt, Mitgliederpreise) und die
 * Magicline-Bezüge. Preise, Laufzeiten und Gebühren kommen ausschließlich live aus dem rate-bundle: src/lib/tariffs.ts löst die Tarife
 * gegen das rate-bundle auf, src/lib/useTariffs.ts ist der Hook für die Seiten. Die Mitgliederpreise unten sind die einzigen Preistexte im
 * Code, so verlangt es der Auftrag.
 * Ohne Imports, ohne import.meta.env und ohne Browser-APIs: Netlify Functions und Edge Function (netlify/edge-functions) dürfen diese
 * Datei mitbündeln. Die Netlify-Variablen VITE_BUNDLE_* liest nur der Browser (src/lib/useTariffs.ts) und reicht sie an tariffRefs weiter.
 */

export type TariffKey = "gym" | "skill" | "performance";
/** m1 = monatlich kündbar (Laufzeit 1 Monat), m12 = 12 Monate. */
export type TermSlot = "m1" | "m12";

/** Ab diesem Berliner Datum gilt die neue Tarifleiter: Tag nach dem Ende der Black Week (BLACK_WEEK.end in src/lib/blackweek.ts).
 *  Vorher ändert sich auf den bestehenden Seiten nichts, /mitgliedschaft gibt es dann schon, aber ohne Link darauf. */
export const TARIFE_START = "2026-12-01";
/** true ab 1.12.2026 (Berliner Datum JJJJ-MM-TT). Im Browser mit campaignToday() aus src/lib/datum.ts, als Hook useTarifeActive(). */
export const tarifeActive = (today: string) => today >= TARIFE_START;

/** Etikett der SKILL-Karte. Nicht "Beliebteste Wahl": für einen neuen Tarif nicht belegbar (§ 5 UWG), Boris ist informiert. */
export const RECOMMENDED_LABEL = "Unsere Empfehlung";

/** Magicline-Bezug einer Laufzeit: Vertragsangebot (rate-bundle id) und optional der Laufzeit-Term (term id). */
export interface MagiclineRef { bundleId?: number; termId?: number }
export interface TermConfig extends MagiclineRef { /** Netlify-Variable, die bundleId und termId überschreibt */ env: string }

/*
 * Magicline-IDs der Angebote, am 29.11.2026 mit GET rate-bundle geprüft (nur lesend): je Tarif ein Vertragsangebot mit zwei Laufzeiten,
 * monatlich kündbar (m1) und 12 Monate (m12), beide mit monatlicher Abrechnung, beim 12-Monats-Term der Bonusmonat am Vertragsbeginn.
 * Legt das Team ein Angebot neu an, hier die IDs ändern oder die Netlify-Variablen setzen, die gehen vor. Wert "1215083700" (Angebot) oder
 * "1215083700:1215083710" (Angebot und Laufzeit-Term). Auch ein Vertragsangebot je Laufzeit geht, dann je eigene bundleId. Ohne termId gilt
 * der Term mit 1 Monat bzw. 12 Monaten Laufzeit. Ist für einen Tarif gar keine ID gesetzt, sucht die Website ein Angebot mit genau dem
 * Tarifnamen (nur bei genau einem Treffer). Sind IDs gesetzt, zählen nur sie (src/lib/tariffs.ts). VITE-Werte wirken erst nach einem neuen Build.
 */
const IDS: Record<TariffKey, Record<TermSlot, MagiclineRef>> = {
  gym: { m1: { bundleId: 1215946530, termId: 1215946540 }, m12: { bundleId: 1215946530, termId: 1215946550 } },
  skill: { m1: { bundleId: 1215946560, termId: 1215946570 }, m12: { bundleId: 1215946560, termId: 1215946580 } },
  performance: { m1: { bundleId: 1215946600, termId: 1215946571 }, m12: { bundleId: 1215946600, termId: 1215946572 } },
};

export interface MemberPrices { extraKurs: string; personalTraining: string; freund: string }
export interface Tariff {
  key: TariffKey;
  /** Name wie im Auftrag, auch content_name für Meta und Tarifname in Mails */
  name: string;
  /** Der Satz unter dem Namen */
  claim: string;
  /** Inhalt genau wie im Auftrag, je Satz ein Listenpunkt, keine weiteren Punkte */
  items: readonly string[];
  /** SKILL: gelb umrandet, in der Mitte, Etikett RECOMMENDED_LABEL */
  highlight: boolean;
  /** Mitgliederpreise als Text (Tabelle unter dem Vergleich), keine Magicline-Preise */
  memberPrices: MemberPrices;
  /** Magicline-Bezüge der beiden Laufzeiten */
  bundleIds: Record<TermSlot, TermConfig>;
}

const refs = (key: TariffKey, env1: string, env12: string): Record<TermSlot, TermConfig> =>
  ({ m1: { env: env1, ...IDS[key].m1 }, m12: { env: env12, ...IDS[key].m12 } });

/** Reihenfolge am Rechner: GYM, SKILL, PERFORMANCE (SKILL in der Mitte). Mobil gilt MOBILE_ORDER. */
export const TARIFFS: readonly Tariff[] = [
  { key: "gym", name: "GYM", claim: "Du trainierst allein.", highlight: false,
    items: ["Gym, Dusche, Getränke, Handtuch.", "Körperscan zum Start."],
    memberPrices: { extraKurs: "15 €", personalTraining: "100 €", freund: "10 €" },
    bundleIds: refs("gym", "VITE_BUNDLE_GYM_1M", "VITE_BUNDLE_GYM_12M") },
  { key: "skill", name: "SKILL", claim: "Wir messen deinen Fortschritt.", highlight: true,
    items: ["Alles aus GYM.", "4 Kurse im Monat.", "Alle 2 Monate Körperscan und Gespräch mit dem Coach."],
    memberPrices: { extraKurs: "12 €", personalTraining: "90 €", freund: "10 €" },
    bundleIds: refs("skill", "VITE_BUNDLE_SKILL_1M", "VITE_BUNDLE_SKILL_12M") },
  { key: "performance", name: "PERFORMANCE", claim: "Dein Coach begleitet dich.", highlight: false,
    items: ["Alles aus SKILL.", "8 Kurse im Monat.", "Jeden Monat Körperscan und Gespräch mit dem Coach.", "2 Stunden Parken bei jedem Besuch."],
    memberPrices: { extraKurs: "11 €", personalTraining: "80 €", freund: "gratis" },
    bundleIds: refs("performance", "VITE_BUNDLE_PERFORMANCE_1M", "VITE_BUNDLE_PERFORMANCE_12M") },
];
export const TARIFF_KEYS: readonly TariffKey[] = TARIFFS.map(t => t.key);
/** Handy: SKILL zuerst, darunter PERFORMANCE, dann GYM. */
export const MOBILE_ORDER: readonly TariffKey[] = ["skill", "performance", "gym"];

export const isTariffKey = (v: unknown): v is TariffKey => typeof v === "string" && (TARIFF_KEYS as readonly string[]).includes(v);
export const tariffByKey = (key: TariffKey): Tariff => TARIFFS.find(t => t.key === key)!;
/** Tarif zu einem Namen, etwa dem Angebotsnamen aus dem Browser (Server prüft damit, was ankommt). Groß und klein egal, Leerzeichen am Rand egal. */
export const tariffByName = (name: unknown): Tariff | null =>
  typeof name === "string" ? TARIFFS.find(t => t.name.toLowerCase() === name.trim().toLowerCase()) ?? null : null;
/** Pfad des Formulars, etwa /mitgliedschaft/skill. ?laufzeit=12 wählt dort die 12 Monate vor. */
export const tariffPath = (key: TariffKey, slot: TermSlot = "m1") => `/mitgliedschaft/${key}${slot === "m12" ? "?laufzeit=12" : ""}`;

/** Texte rund um Laufzeit und Gebühr, gleich auf Karten, Formular und Zusammenfassung. Die Texte zum geschenkten Monat und zur
 *  Aufnahmegebühr nur zeigen, wenn Magicline es bestätigt (ResolvedTerm.freeFirstMonth, ResolvedTerm.fee === 0 in src/lib/tariffs.ts). */
export const TARIFF_TEXT = {
  perMonth: "im Monat",
  m1: "Monatlich kündbar",
  m12: "12 Monate",
  m12Free: "12 Monate, 1 Monat geschenkt",
  freeFirstMonth: "Erster Monat 0 €",
  freeMonthSentence: "Wer 12 Monate bleibt, bekommt 1 Monat geschenkt.",
  noFee: "Keine Aufnahmegebühr",
  cta: "Jetzt starten",
} as const;

/** Parken ab 1.12.2026: nur PERFORMANCE (Inhalt oben). Antwort wörtlich aus dem Auftrag, dass es nur in PERFORMANCE gilt, sagt die Frage.
 *  Für die FAQ auf /mitgliedschaft und der Startseite (dort ersetzt sie ab 1.12. die bisherige Frage zum Parken). */
export const PARKING_FAQ = { q: "Wo parke ich mit PERFORMANCE?", a: "2 Stunden je Besuch im Parkhaus Brückenstraße, Ticket an der Rezeption entwerten, höchstens 1 Besuch pro Tag." } as const;

/** Mitgliederpreise, Tabelle unter dem Vergleich. Texte genau wie im Auftrag. */
export const MEMBER_PRICE_ROWS: readonly { key: keyof MemberPrices; label: string }[] = [
  { key: "extraKurs", label: "Extra-Kurs, normal 20 €" },
  { key: "personalTraining", label: "Personal Training, normal 100 €" },
  { key: "freund", label: "Freund mitbringen, 1 Mal im Monat" },
];

/** Vergleichstabelle, Zeilen wie im Auftrag. true = drin (Haken), false = nicht drin (Wort statt Strich), Text = so drin. */
export const COMPARE_ROWS: readonly { label: string; values: Record<TariffKey, boolean | string> }[] = [
  { label: "Gym und Dusche", values: { gym: true, skill: true, performance: true } },
  { label: "Getränke und Handtuch", values: { gym: true, skill: true, performance: true } },
  { label: "Körperscan und Coach-Gespräch", values: { gym: "Körperscan zum Start", skill: "Alle 2 Monate", performance: "Jeden Monat" } },
  { label: "Kurse im Monat", values: { gym: "Keine", skill: "4", performance: "8" } },
  { label: "Parken", values: { gym: false, skill: false, performance: "2 Stunden bei jedem Besuch" } },
];

/** "1215083700" oder "1215083700:1215083710" (auch mit / , ; oder Leerzeichen) zu { bundleId, termId }. Ungültiges ergibt {}. */
export function parseMagiclineRef(value: unknown): MagiclineRef {
  if (typeof value !== "string") return {};
  const ids = value.split(/[\s:/,;]+/).filter(Boolean).map(Number);
  if (!ids.length || ids.length > 2 || ids.some(n => !Number.isSafeInteger(n) || n <= 0)) return {};
  return ids.length === 2 ? { bundleId: ids[0], termId: ids[1] } : { bundleId: ids[0] };
}

/** Magicline-Bezüge eines Tarifs: gesetzte Netlify-Variable vor den IDs oben. env = import.meta.env im Browser, im Server process.env. */
export function tariffRefs(t: Tariff, env: Record<string, string | undefined> = {}): Record<TermSlot, MagiclineRef> {
  const one = (c: TermConfig): MagiclineRef => {
    const fromEnv = parseMagiclineRef(env[c.env]);
    return fromEnv.bundleId ? fromEnv : { ...(c.bundleId ? { bundleId: c.bundleId } : {}), ...(c.termId ? { termId: c.termId } : {}) };
  };
  return { m1: one(t.bundleIds.m1), m12: one(t.bundleIds.m12) };
}
