/*
 * Tarifleiter ab 1.12.2026 (Auftrag Boris, Stand 29.11.2026), seit der Entscheidung von Boris am 14. und 15.12.2026 nur noch GYM und SKILL.
 * SKILL ist der Haupttarif. PERFORMANCE wird nicht mehr neu verkauft, Bestandsverträge bleiben unberührt: der Name steht nur noch in
 * LEGACY_TARIFFS unten, für den Server und für Abschlüsse, die vor der Umstellung begonnen wurden, nie als Karte.
 * Eine Quelle für Website, Formular, iPad und Server. Hier stehen nur die festen Inhalte (Name, Satz, Inhalt, Mitgliederpreise) und die
 * Magicline-Bezüge. Preise, Laufzeiten und Gebühren kommen ausschließlich live aus dem rate-bundle: src/lib/tariffs.ts löst die Tarife
 * gegen das rate-bundle auf, src/lib/useTariffs.ts ist der Hook für die Seiten. Die Mitgliederpreise unten sind die einzigen Preistexte im
 * Code, so verlangt es der Auftrag.
 * Ohne Imports, ohne import.meta.env und ohne Browser-APIs: Netlify Functions und Edge Function (netlify/edge-functions) dürfen diese
 * Datei mitbündeln. Die Netlify-Variablen VITE_BUNDLE_* liest nur der Browser (src/lib/useTariffs.ts) und reicht sie an tariffRefs weiter.
 */

export type TariffKey = "gym" | "skill";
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
 * Seit 15.12.2026 (Entscheidung Boris) verkauft die Website GYM nur monatlich kündbar: GYM hat hier nur m1, den 12-Monats-Term in Magicline
 * löst die Website nie auf (Tariff.terms). Das Angebot von PERFORMANCE (1215946600) lädt sie nicht mehr als Tarif.
 * Legt das Team ein Angebot neu an, hier die IDs ändern oder die Netlify-Variablen setzen, die gehen vor. Wert "1215083700" (Angebot) oder
 * "1215083700:1215083710" (Angebot und Laufzeit-Term). Auch ein Vertragsangebot je Laufzeit geht, dann je eigene bundleId. Ohne termId gilt
 * der Term mit 1 Monat bzw. 12 Monaten Laufzeit. Ist für einen Tarif gar keine ID gesetzt, sucht die Website ein Angebot mit genau dem
 * Tarifnamen (nur bei genau einem Treffer). Sind IDs gesetzt, zählen nur sie (src/lib/tariffs.ts). VITE-Werte wirken erst nach einem neuen Build.
 */
const IDS: { readonly [K in TariffKey]: Partial<Record<TermSlot, MagiclineRef>> } = {
  gym: { m1: { bundleId: 1215946530, termId: 1215946540 } },
  skill: { m1: { bundleId: 1215946560, termId: 1215946570 }, m12: { bundleId: 1215946560, termId: 1215946580 } },
};

/** Mitgliederpreise (Entscheidung Boris 15.12.2026): Extra-Kurs und Freund mitbringen. Personal Training hat eine eigene Seite. */
export interface MemberPrices { extraKurs: string; freund: string }
/** Was Server, Dankeseite und iPad von einem Tarif brauchen, auch von einem, der nicht mehr verkauft wird (LEGACY_TARIFFS). */
export interface TariffInfo {
  key: string;
  /** Name wie im Auftrag, auch content_name für Meta und Tarifname in Mails */
  name: string;
  /** Der Satz unter dem Namen */
  claim: string;
  /** Inhalt genau wie im Auftrag, je Satz ein Listenpunkt, keine weiteren Punkte */
  items: readonly string[];
}
export interface Tariff extends TariffInfo {
  key: TariffKey;
  /** SKILL: gelb umrandet, am Rechner rechts und größer, Etikett RECOMMENDED_LABEL */
  highlight: boolean;
  /** Mitgliederpreise als Text (Tabelle unter dem Vergleich), keine Magicline-Preise */
  memberPrices: MemberPrices;
  /** Laufzeiten im Verkauf (Entscheidung Boris 15.12.2026): GYM nur monatlich kündbar, SKILL monatlich kündbar oder 12 Monate. Eine
   *  Laufzeit, die hier fehlt, löst die Website nie auf, auch wenn Magicline sie im Angebot hat (kein Schalter, kein ?laufzeit=12). */
  terms: readonly TermSlot[];
  /** Magicline-Bezüge der Laufzeiten in terms */
  bundleIds: Partial<Record<TermSlot, TermConfig>>;
}

/** Magicline-Bezüge der Laufzeiten im Verkauf: je Laufzeit die Netlify-Variable und die IDs oben. */
const refs = (key: TariffKey, env: Partial<Record<TermSlot, string>>): Partial<Record<TermSlot, TermConfig>> => {
  const out: Partial<Record<TermSlot, TermConfig>> = {};
  for (const slot of ["m1", "m12"] as const) { const name = env[slot]; if (name) out[slot] = { env: name, ...IDS[key][slot] }; }
  return out;
};

/** Reihenfolge am Rechner: GYM links, SKILL rechts (größer). Mobil gilt MOBILE_ORDER. */
export const TARIFFS: readonly Tariff[] = [
  { key: "gym", name: "GYM", claim: "Du trainierst allein.", highlight: false,
    items: ["Gym, Dusche, Getränke, Handtuch.", "Körperscan und Trainingsplan zum Start."],
    memberPrices: { extraKurs: "15 €", freund: "10 €" },
    terms: ["m1"],
    bundleIds: refs("gym", { m1: "VITE_BUNDLE_GYM_1M" }) },
  { key: "skill", name: "SKILL", claim: "Dein Coach bleibt dran.", highlight: true,
    items: ["Alles aus GYM.", "4 Kurse im Monat.", "Check-up alle 8 Wochen. 30 Minuten 1:1 mit deinem Coach. Körperscan, Auswertung, neuer Trainingsplan."],
    memberPrices: { extraKurs: "12 €", freund: "10 €" },
    terms: ["m1", "m12"],
    bundleIds: refs("skill", { m1: "VITE_BUNDLE_SKILL_1M", m12: "VITE_BUNDLE_SKILL_12M" }) },
];
export const TARIFF_KEYS: readonly TariffKey[] = TARIFFS.map(t => t.key);
/** Handy: SKILL zuerst, darunter GYM. */
export const MOBILE_ORDER: readonly TariffKey[] = ["skill", "gym"];

/*
 * Tarife, die nicht mehr verkauft werden (Entscheidung Boris 14. und 15.12.2026): PERFORMANCE. Bestandsverträge bleiben unberührt.
 * Nur für den Server (Name in Mails und im Tagesbericht, Abschluss aus einem Formular, das vor der Umstellung geöffnet wurde), die Dankeseite
 * (Messung eines solchen Abschlusses) und das iPad (das Angebot bundleId nie zeigen). Nie eine Karte, eine Route, eine Spalte im Vergleich
 * oder bei den Mitgliederpreisen, ein Eintrag in Sitemap oder Prerender. Inhalt im neuen Wortlaut (Check-up), für die Willkommensmail.
 */
export interface LegacyTariff extends TariffInfo {
  /** Merker: wird nicht mehr verkauft */
  legacy: true;
  /** Vertragsangebot in Magicline, auf dem iPad nie zeigen (ladderBundleIds in src/lib/tariffs.ts) */
  bundleId: number;
}
export const LEGACY_TARIFFS: readonly LegacyTariff[] = [
  { key: "performance", name: "PERFORMANCE", claim: "Dein Coach begleitet dich.", legacy: true, bundleId: 1215946600,
    items: ["Alles aus SKILL.", "8 Kurse im Monat.", "Jeden Monat Check-up.", "2 Stunden Parken bei jedem Besuch."] },
];

export const isTariffKey = (v: unknown): v is TariffKey => typeof v === "string" && (TARIFF_KEYS as readonly string[]).includes(v);
export const tariffByKey = (key: TariffKey): Tariff => TARIFFS.find(t => t.key === key)!;
const sameName = (name: string) => (t: TariffInfo) => t.name.toLowerCase() === name.trim().toLowerCase();
/** Tarif im Verkauf zu einem Namen, etwa dem Angebotsnamen aus dem Browser. Groß und klein egal, Leerzeichen am Rand egal. */
export const tariffByName = (name: unknown): Tariff | null =>
  typeof name === "string" ? TARIFFS.find(sameName(name)) ?? null : null;
/** Dasselbe, dazu die Tarife aus LEGACY_TARIFFS: für den Server (der prüft damit, was ankommt) und die Dankeseite, nie für Karten. */
export const tariffOrLegacyByName = (name: unknown): Tariff | LegacyTariff | null =>
  typeof name === "string" ? TARIFFS.find(sameName(name)) ?? LEGACY_TARIFFS.find(sameName(name)) ?? null : null;
/** Pfad des Formulars, etwa /mitgliedschaft/skill. ?laufzeit=12 wählt dort die 12 Monate vor. */
export const tariffPath = (key: TariffKey, slot: TermSlot = "m1") => `/mitgliedschaft/${key}${slot === "m12" ? "?laufzeit=12" : ""}`;

/*
 * GYM 29 (Auftrag Boris vom 15.12.2026, Teil B): GYM dauerhaft zum Preis des Angebots GYM 29 in Magicline, monatlich kündbar, für die ersten
 * 500 Mitglieder. Abrechnung alle 4 Wochen (Entscheidung Boris 17.12.2026, billing und per), also 13 Abbuchungen im Jahr. Einziges Ziel der bezahlten Anzeigen (Meta, Google, ChatGPT), Seite /gym29, von keiner Seite verlinkt, noindex, nicht in
 * der Sitemap.
 * Kein Preis im Code: Angebot und Term kommen nur aus der Netlify-Variable VITE_BUNDLE_GYM29_1M ("Angebot" oder "Angebot:Term"), Preis und
 * Gebühr live aus dem rate-bundle (src/lib/gym29.ts). Ohne Variable oder ohne gültigen Term leitet /gym29 auf /mitgliedschaft. Nie das alte
 * Black-Week-Angebot (BLACK_WEEK in src/lib/blackweek.ts), auch nicht über die Variable.
 * Inhalt wie GYM (dieselben Sätze, tariffByKey("gym")), Kurse sind nicht enthalten. Ein Extra-Kurs kostet wie bei GYM (memberPrices), die
 * Seite nennt ihn nach der Entscheidung vom 15.12.2026 nicht. Für den Server (lib/tarife.ts) läuft GYM 29 wie ein Tarif im Verkauf:
 * Datensatz, Mails, Erinnerung mit dem Link zurück auf /gym29, eigene Zeile im Tagesbericht.
 */
export interface Gym29Offer extends TariffInfo {
  key: "gym29";
  /** Netlify-Variable mit Angebot und Term in Magicline */
  env: "VITE_BUNDLE_GYM29_1M";
  /** Plätze zu diesem Preis (Zähler auf der Seite, netlify/functions/gym29-plaetze.mts) */
  places: number;
  /** Seite mit Formular und Dankeseite */
  path: "/gym29";
  thanks: "/gym29/danke";
  /** Zeile "nicht enthalten" */
  notIncluded: string;
  /** Wie GYM nur monatlich kündbar, also nur m1 (Typ wie bei den Tarifen, damit der Server beide gleich prüft) */
  terms: readonly TermSlot[];
  /** Abrechnung laut Magicline-Angebot (Entscheidung Boris 17.12.2026: alle 4 Wochen). src/lib/gym29.ts nimmt nur einen Term mit genau
   *  diesem Rhythmus, sonst gibt es kein Angebot. Kein Preis, nur der Rhythmus. Ändert Magicline den Rhythmus, hier mit ändern. */
  billing: { value: 4; unit: "WEEK" };
  /** Rhythmus nach dem Preis, auf der Seite, im Formular, in Mails und Bericht (Preis, dann "alle 4 Wochen"), nie "im Monat" */
  per: "alle 4 Wochen";
  /** Rhythmus im Satz zum SEPA-Mandat (billing in src/components/StartCheckout.tsx) */
  sepa: "alle vier Wochen";
  /** Abbuchungen im Jahr bei diesem Rhythmus (FAQ "Was kostet es?") */
  perYear: 13;
}
const GYM = tariffByKey("gym");
export const GYM29: Gym29Offer = {
  key: "gym29", name: "GYM 29", claim: GYM.claim, items: GYM.items,
  env: "VITE_BUNDLE_GYM29_1M", places: 500, path: "/gym29", thanks: "/gym29/danke",
  notIncluded: "Kurse und Coaching sind nicht enthalten.",
  terms: ["m1"],
  billing: { value: 4, unit: "WEEK" }, per: "alle 4 Wochen", sepa: "alle vier Wochen", perYear: 13,
};
/** Name des Angebots GYM 29 (Angebotsname aus dem Browser, Groß und klein egal, Leerzeichen am Rand egal)? */
export const isGym29Name = (name: unknown): boolean => typeof name === "string" && sameName(name)(GYM29);
/** Welcher Abschluss auf /gym29/danke zählt (known in readTariffContract, src/lib/tariffContract.ts): nur GYM 29, kein anderer Tarif (B-D6).
 *  Die Seite (src/pages/Gym29Danke.tsx) und npm run test:gym29 nutzen genau diese Regel. */
export const onlyGym29 = (name: unknown): Gym29Offer | null => (isGym29Name(name) ? GYM29 : null);

/** Texte rund um Laufzeit und Gebühr, gleich auf Karten, Formular und Zusammenfassung. Die Texte zum geschenkten Monat und zur
 *  Aufnahmegebühr nur zeigen, wenn Magicline es bestätigt (ResolvedTerm.freeFirstMonth, ResolvedTerm.fee === 0 in src/lib/tariffs.ts). */
export const TARIFF_TEXT = {
  perMonth: "im Monat",
  m1: "Monatlich kündbar",
  m12: "12 Monate",
  m12Free: "12 Monate, 1 Monat geschenkt",
  freeFirstMonth: "Erster Monat 0 €",
  noFee: "Keine Aufnahmegebühr",
  cta: "Jetzt starten",
} as const;

/** Mitgliederpreise, Tabelle unter dem Vergleich. Texte genau wie im Auftrag (15.12.2026: ohne Personal Training, dafür ein Link auf die Seite). */
export const MEMBER_PRICE_ROWS: readonly { key: keyof MemberPrices; label: string }[] = [
  { key: "extraKurs", label: "Extra-Kurs, normal 20 €" },
  { key: "freund", label: "Freund mitbringen, 1 Mal im Monat" },
];

/** Zeile des Vergleichs: true = drin (Haken), false = nicht drin (Wort statt Strich), Text = so drin. "laufzeit" = aus den Laufzeiten im
 *  rate-bundle berechnet (src/components/TariffCards.tsx), damit dort nie eine Laufzeit steht, die Magicline nicht bestätigt. */
export type CompareValue = boolean | string;
export interface CompareRow { label: string; values: Record<TariffKey, CompareValue> | "laufzeit" }
/** Vergleichstabelle, Zeilen wie im Auftrag vom 15.12.2026, ohne Parken. Check-up: GYM hat ihn nicht (der Körperscan zum Start ist kein Check-up). */
export const COMPARE_ROWS: readonly CompareRow[] = [
  { label: "Gym und Dusche", values: { gym: true, skill: true } },
  { label: "Getränke und Handtuch", values: { gym: true, skill: true } },
  { label: "Kurse im Monat", values: { gym: "Keine", skill: "4" } },
  { label: "Check-up", values: { gym: false, skill: "Alle 8 Wochen" } },
  { label: "Laufzeit", values: "laufzeit" },
];

/** "1215083700" oder "1215083700:1215083710" (auch mit / , ; oder Leerzeichen) zu { bundleId, termId }. Ungültiges ergibt {}. */
export function parseMagiclineRef(value: unknown): MagiclineRef {
  if (typeof value !== "string") return {};
  const ids = value.split(/[\s:/,;]+/).filter(Boolean).map(Number);
  if (!ids.length || ids.length > 2 || ids.some(n => !Number.isSafeInteger(n) || n <= 0)) return {};
  return ids.length === 2 ? { bundleId: ids[0], termId: ids[1] } : { bundleId: ids[0] };
}

/** Magicline-Bezüge eines Tarifs: gesetzte Netlify-Variable vor den IDs oben. env = import.meta.env im Browser, im Server process.env.
 *  Eine Laufzeit, die der Tarif nicht verkauft (Tariff.terms), ist immer leer, auch mit gesetzter Variable. */
export function tariffRefs(t: Tariff, env: Record<string, string | undefined> = {}): Record<TermSlot, MagiclineRef> {
  const one = (slot: TermSlot): MagiclineRef => {
    const c = t.bundleIds[slot];
    if (!c || !t.terms.includes(slot)) return {};
    const fromEnv = parseMagiclineRef(env[c.env]);
    return fromEnv.bundleId ? fromEnv : { ...(c.bundleId ? { bundleId: c.bundleId } : {}), ...(c.termId ? { termId: c.termId } : {}) };
  };
  return { m1: one("m1"), m12: one("m12") };
}
