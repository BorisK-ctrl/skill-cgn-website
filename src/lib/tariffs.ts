/*
 * Tarife GYM und SKILL (src/config/offers.ts) gegen das live geladene rate-bundle auflösen (Auftrag Tarife 2027, D1 und D2, seit der
 * Entscheidung von Boris am 14. und 15.12.2026 nur noch zwei Tarife).
 * Rein: ohne React, ohne import.meta.env, ohne Browser-APIs, von Magicline nur die Typen. Der Hook für die Seiten steht in
 * src/lib/useTariffs.ts, er lädt das rate-bundle über src/lib/useRateBundles.ts und gibt die Netlify-Variablen VITE_BUNDLE_* mit.
 *
 * Regeln:
 * - IDs gesetzt (src/config/offers.ts oder VITE_BUNDLE_*): nur über die IDs, kein Rückgriff auf den Namen. Laufzeit-ID vor Angebots-ID.
 *   Fehlt bei einer Laufzeit die Angebots-ID, gilt das Angebot der anderen Laufzeit (ein Angebot je Tarif mit zwei Laufzeiten, bevorzugt).
 *   Ohne Laufzeit-ID zählt die Laufzeit des Terms, m1 = 1 Monat, m12 = 12 Monate (oder 1 Jahr). Auch eine eingetragene Laufzeit-ID muss
 *   diese Laufzeit haben, sonst stünde "Monatlich kündbar" über einem anderen Vertrag.
 * - Keine ID gesetzt: das Angebot mit genau dem Tarifnamen (Groß und klein egal, Leerzeichen am Rand egal), nur bei genau einem Treffer.
 *   Darin m1 = Term mit 1 Monat, m12 = Term mit 12 Monaten.
 * - Eine Laufzeit zählt nur mit Preis über 0 und monatlicher Abrechnung (paymentFrequencyValue 1, paymentFrequencyUnit MONTH). Hat ein
 *   Tarif weder m1 noch m12, gibt es keine Karte (available false, Grund in problems), nie einen Platzhalterpreis.
 * - Nur die Laufzeiten, die der Tarif verkauft (Tariff.terms, 15.12.2026): GYM nur m1. Hat das Angebot in Magicline auch einen Term über
 *   12 Monate, bleibt m12 bei GYM leer, also kein Schalter und kein ?laufzeit=12.
 */
import type { RateBundle, RateBundleTerm } from "./magicline.ts";
import { LEGACY_TARIFFS, TARIFFS, tariffRefs, type LegacyTariff, type MagiclineRef, type Tariff, type TariffKey, type TermSlot } from "../config/offers.ts";

export interface ResolvedTerm {
  slot: TermSlot;
  months: 1 | 12;
  /** Magicline-Term. id = rateBundleTermId für createContract, contractStartType steht dran (src/lib/useRateBundles.ts). */
  term: RateBundleTerm;
  /** Vertragsangebot, zu dem der Term gehört (id für das SEPA-Mandat) */
  bundle: RateBundle;
  /** Monatsbeitrag aus dem rate-bundle */
  price: number;
  /** Summe der flatFees. "Keine Aufnahmegebühr" nur bei 0. */
  fee: number;
  /** Erster Monat 0 €, von den Magicline-Daten bestätigt (nur m12, hasFreeFirstMonth). Ohne Bestätigung kein Text dazu. */
  freeFirstMonth: boolean;
}
export interface ResolvedTariff extends Tariff {
  m1: ResolvedTerm | null;
  m12: ResolvedTerm | null;
  /** Laufzeit, die zuerst gilt: m1, sonst m12 */
  main: ResolvedTerm | null;
  /** Karte zeigen: gültiges m1 oder m12 */
  available: boolean;
  /** Warum eine Laufzeit oder die Karte fehlt, für console.warn */
  problems: string[];
}

const MONTHS: Record<TermSlot, 1 | 12> = { m1: 1, m12: 12 };
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && /^\s*-?\d+(?:[.,]\d+)?\s*$/.test(v) ? Number(v.replace(",", ".")) : null;
const upper = (v: unknown) => String(v ?? "").trim().toUpperCase();
const firstOf = (o: Obj, keys: readonly string[]) => { for (const k of keys) if (o[k] !== undefined && o[k] !== null) return o[k]; return undefined; };

/** Summe der flatFees (Aufnahmegebühr) eines Terms. */
export const termFee = (t: RateBundleTerm | null | undefined) => (t?.flatFees || []).reduce((s, f) => s + (num(f?.price) ?? 0), 0);
/** Monatliche Abrechnung: paymentFrequencyValue 1 und paymentFrequencyUnit MONTH. */
export const billsMonthly = (t: RateBundleTerm) => num(t.paymentFrequencyValue) === 1 && upper(t.paymentFrequencyUnit) === "MONTH";
/** Laufzeit 1 Monat (m1) bzw. 12 Monate oder 1 Jahr (m12). */
export function hasMonths(t: RateBundleTerm, months: 1 | 12): boolean {
  const v = num(t.termValue), u = upper(t.termUnit);
  return months === 1 ? v === 1 && u === "MONTH" : (v === 12 && u === "MONTH") || (v === 1 && u === "YEAR");
}
/** Gültig für eine Karte: Preis über 0 und monatliche Abrechnung. */
export const termValid = (t: RateBundleTerm) => (num(t.price) ?? 0) > 0 && billsMonthly(t);

/*
 * Erster Monat beitragsfrei ("12 Monate, 1 Monat geschenkt")? Magicline dokumentiert das im rate-bundle der Connect API nicht. Echte Antwort
 * von GET rate-bundle am 29.11.2026 für die 12-Monats-Terms der damaligen Tarife (etwa SKILL, Term 1215946580):
 *   rateBonusPeriods [{ termValue 1, termUnit MONTH, termStrategy CONTRACT_START, runtimeExtensionType WITHOUT_EXTENSION, ... }],
 *   rateStartPrice 0, termValue 12, price wie beim monatlich kündbaren Term. Die monatlich kündbaren Terms: rateBonusPeriods [],
 *   rateStartPrice gleich price.
 * Annahme danach, streng geprüft, alles andere gilt als nicht bestätigt:
 * 0. Nennt der Term einen Startpreis über 0 (rateStartPrice, startPrice, firstPeriodPrice, initialPrice oder firstPaymentPrice), ist der
 *    erste Monat nicht frei, egal was die Bonuszeit sagt (etwa Bonusmonat am Ende, dann ist rateStartPrice der volle Preis).
 * 1. Bonuszeit: rateBonusPeriods, bonusPeriods oder freePeriods (Liste) bzw. rateBonusPeriod, bonusPeriod (ein Eintrag) mit Dauer genau
 *    1 Monat (termValue, value, duration oder durationValue 1 und termUnit, unit oder durationUnit MONTH). Die Lage steht bei Magicline in
 *    termStrategy: es zählt nur CONTRACT_START (Bonusmonat am Vertragsbeginn) oder ein fehlendes Feld. Jeder andere Wert, etwa ein
 *    Bonusmonat am Ende, zählt nicht. Ebenso nicht, wenn position, placement, type oder bonusPeriodPosition END, AFTER oder APPEND nennen
 *    oder ein Beginn angegeben ist, der nicht am Anfang (0) liegt.
 * 2. Startpreis: rateStartPrice, startPrice, firstPeriodPrice, initialPrice oder firstPaymentPrice ist genau 0, bei monatlicher Abrechnung
 *    also der erste Monat.
 * 3. Preisanpassung: priceAdjustmentRules, priceAdjustments, rateAdjustments oder priceChanges mit einem Eintrag mit Preis genau 0 (price,
 *    amount oder value), Dauer genau 1 Monat wie unter 1 und Beginn am Anfang (startsAfter, startOffset, offset oder afterValue fehlt oder 0).
 * Passt keine Regel, zeigt die Seite weder "Erster Monat 0 €" noch "1 Monat geschenkt". Ändert das Team das Angebot in Magicline, die
 * Antwort von GET rate-bundle erneut prüfen und diese Regeln anpassen.
 */
const DURATION_VALUE = ["termValue", "value", "duration", "durationValue", "periodValue"] as const;
const DURATION_UNIT = ["termUnit", "unit", "durationUnit", "periodUnit"] as const;
const START_OFFSET = ["startsAfter", "startOffset", "offset", "afterValue", "startsAfterValue"] as const;
const START_PRICE = ["rateStartPrice", "startPrice", "firstPeriodPrice", "initialPrice", "firstPaymentPrice"] as const;
const oneMonth = (o: Obj) => num(firstOf(o, DURATION_VALUE)) === 1 && upper(firstOf(o, DURATION_UNIT)) === "MONTH";
/** Lage der Bonuszeit: termStrategy (Magicline) nur CONTRACT_START oder ohne Angabe, sonst nicht am Anfang */
const atStart = (o: Obj) => { const s = o.termStrategy; return s === undefined || s === null || upper(s) === "CONTRACT_START"; };
const atEnd = (o: Obj) => /END|AFTER|APPEND/.test(upper(firstOf(o, ["position", "placement", "type", "bonusPeriodPosition"])));
const fromStart = (o: Obj) => { const s = firstOf(o, START_OFFSET); return s === undefined || num(s) === 0; };
const list = (v: unknown): Obj[] => (Array.isArray(v) ? v.filter(isObj) : isObj(v) ? [v] : []);
export function hasFreeFirstMonth(term: unknown): boolean {
  if (!isObj(term) || (num(term.price) ?? 0) <= 0) return false;
  /* Regel 0: ein genannter Startpreis über 0 widerspricht dem freien ersten Monat */
  if (START_PRICE.some(k => (num(term[k]) ?? 0) > 0)) return false;
  for (const k of ["rateBonusPeriods", "bonusPeriods", "freePeriods", "rateBonusPeriod", "bonusPeriod"]) {
    if (list(term[k]).some(p => oneMonth(p) && atStart(p) && !atEnd(p) && fromStart(p))) return true;
  }
  for (const k of START_PRICE) {
    if (num(term[k]) === 0) return true;
  }
  for (const k of ["priceAdjustmentRules", "priceAdjustments", "rateAdjustments", "priceChanges"]) {
    if (list(term[k]).some(p => num(firstOf(p, ["price", "amount", "value"])) === 0 && oneMonth(p) && fromStart(p))) return true;
  }
  return false;
}

interface Found { bundle: RateBundle; term: RateBundleTerm }
const termsOf = (b: RateBundle) => (Array.isArray(b.terms) ? b.terms : []);
/** Term mit der Laufzeit, gültige zuerst. */
const pickTerm = (b: RateBundle, months: 1 | 12) => { const c = termsOf(b).filter(t => hasMonths(t, months)); return c.find(termValid) ?? c[0] ?? null; };
const findTerm = (bundles: RateBundle[], termId: number): Found | null => {
  for (const b of bundles) { const term = termsOf(b).find(t => t.id === termId); if (term) return { bundle: b, term }; }
  return null;
};
const slotLabel = (t: Tariff, slot: TermSlot) => `${t.name} ${slot === "m1" ? "monatlich" : "12 Monate"}`;

function viaIds(t: Tariff, refs: Record<TermSlot, MagiclineRef>, bundles: RateBundle[], slot: TermSlot, problems: string[]): Found | null {
  const own = refs[slot], other = refs[slot === "m1" ? "m12" : "m1"], months = MONTHS[slot], label = slotLabel(t, slot);
  const withMonths = (f: Found | null, what: string): Found | null => {
    if (!f) { problems.push(`${label}: ${what} nicht im rate-bundle`); return null; }
    if (!hasMonths(f.term, months)) { problems.push(`${label}: Term ${f.term.id} läuft ${f.term.termValue} ${f.term.termUnit}, erwartet ${months === 1 ? "1 Monat" : "12 Monate"}`); return null; }
    return f;
  };
  if (own.termId) {
    const pool = own.bundleId ? bundles.filter(b => b.id === own.bundleId) : bundles;
    return withMonths(findTerm(pool, own.termId), `Laufzeit ${own.termId}${own.bundleId ? ` im Angebot ${own.bundleId}` : ""}`);
  }
  const baseId = own.bundleId ?? other.bundleId ?? (other.termId ? findTerm(bundles, other.termId)?.bundle.id : undefined);
  if (!baseId) { problems.push(`${label}: keine ID`); return null; }
  const bundle = bundles.find(b => b.id === baseId);
  if (!bundle) {
    /* Statt der Angebots-ID die Term-ID eingetragen? Dann diesen Term nehmen. */
    if (own.bundleId) { const f = findTerm(bundles, own.bundleId); if (f) return withMonths(f, `Laufzeit ${own.bundleId}`); }
    problems.push(`${label}: Angebot ${baseId} nicht im rate-bundle`);
    return null;
  }
  const term = pickTerm(bundle, months);
  if (!term) { problems.push(`${label}: Angebot ${bundle.id} hat keine Laufzeit über ${months === 1 ? "1 Monat" : "12 Monate"}`); return null; }
  return { bundle, term };
}

/** Laufzeit im Verkauf? (Tariff.terms, GYM nur monatlich kündbar) */
const sells = (t: Tariff, slot: TermSlot) => t.terms.includes(slot);

function viaName(t: Tariff, bundles: RateBundle[], problems: string[]): Record<TermSlot, Found | null> {
  const name = t.name.toLowerCase();
  const hits = bundles.filter(b => typeof b.name === "string" && b.name.trim().toLowerCase() === name);
  if (hits.length !== 1) {
    problems.push(hits.length ? `${hits.length} Angebote heißen ${t.name}, bitte die ID in src/config/offers.ts oder VITE_BUNDLE_* eintragen` : `kein Angebot ${t.name} im rate-bundle und keine ID gesetzt`);
    return { m1: null, m12: null };
  }
  const bundle = hits[0], pick = (slot: TermSlot) => {
    if (!sells(t, slot)) return null;
    const term = pickTerm(bundle, MONTHS[slot]); if (!term) { problems.push(`${slotLabel(t, slot)}: Angebot ${bundle.id} hat keine passende Laufzeit`); return null; } return { bundle, term };
  };
  return { m1: pick("m1"), m12: pick("m12") };
}

/** Einen Tarif auflösen. env = Netlify-Variablen VITE_BUNDLE_* (Browser: import.meta.env, Server: process.env). */
export function resolveTariff(t: Tariff, bundles: RateBundle[], env: Record<string, string | undefined> = {}): ResolvedTariff {
  const problems: string[] = [];
  const refs = tariffRefs(t, env);
  const configured = [refs.m1, refs.m12].some(r => r.bundleId || r.termId);
  /* Nur Laufzeiten im Verkauf: sonst fände viaIds für GYM über das Angebot von m1 den 12-Monats-Term */
  const ids = (slot: TermSlot) => (sells(t, slot) ? viaIds(t, refs, bundles, slot, problems) : null);
  const found = configured ? { m1: ids("m1"), m12: ids("m12") } : viaName(t, bundles, problems);
  const make = (slot: TermSlot): ResolvedTerm | null => {
    const f = found[slot]; if (!f) return null;
    if (!termValid(f.term)) { problems.push(`${slotLabel(t, slot)}: Term ${f.term.id} hat Preis ${f.term.price} und Abrechnung ${f.term.paymentFrequencyValue} ${f.term.paymentFrequencyUnit}, nötig ist ein Preis über 0 und monatlich`); return null; }
    return { slot, months: MONTHS[slot], term: f.term, bundle: f.bundle, price: num(f.term.price)!, fee: termFee(f.term), freeFirstMonth: slot === "m12" && hasFreeFirstMonth(f.term) };
  };
  const m1 = make("m1"), m12 = make("m12");
  /* Gleicher Term für beide Laufzeiten (falsch eingetragen): nur einmal zählen */
  const m12ok = m12 && m1 && m12.term.id === m1.term.id ? null : m12;
  return { ...t, m1, m12: m12ok, main: m1 ?? m12ok, available: !!(m1 || m12ok), problems };
}

/** Alle Tarife in der Reihenfolge am Rechner (GYM, SKILL). list nur für Tests (Tarife ohne die IDs aus src/config/offers.ts). */
export const resolveTariffs = (bundles: RateBundle[], env: Record<string, string | undefined> = {}, list: readonly Tariff[] = TARIFFS): ResolvedTariff[] =>
  list.map(t => resolveTariff(t, Array.isArray(bundles) ? bundles : [], env));

/**
 * Vertragsangebote der Tarifleiter im rate-bundle, für das iPad (src/pages/VorOrt.tsx): die bisherige Liste zeigt sie nie, weder vor dem
 * 1.12.2026 noch im Rückfall danach. Dort stünden sie sonst mit Texten für 4 Wochen. Dazu zählen die aufgelösten Angebote (resolved, sonst
 * hier aufgelöst), die eingetragenen IDs (src/config/offers.ts oder VITE_BUNDLE_*, auch eine Term-ID) und jedes Angebot mit genau einem
 * Tarifnamen (Groß und klein egal, Leerzeichen am Rand egal), auch wenn es nicht buchbar ist. Ebenso die Tarife, die nicht mehr verkauft
 * werden (legacy, LEGACY_TARIFFS in src/config/offers.ts: PERFORMANCE mit Angebot 1215946600, Entscheidung Boris 15.12.2026), über Name
 * und Angebot, damit das iPad sie nie anbietet, solange Magicline sie noch im rate-bundle hat.
 */
export function ladderBundleIds(bundles: RateBundle[], env: Record<string, string | undefined> = {}, resolved?: readonly ResolvedTariff[], list: readonly Tariff[] = TARIFFS,
  legacy: readonly LegacyTariff[] = LEGACY_TARIFFS): Set<number> {
  const all = Array.isArray(bundles) ? bundles : [];
  const ids = new Set<number>();
  const names = new Set([...list, ...legacy].map(t => t.name.toLowerCase()));
  for (const b of all) if (typeof b?.name === "string" && names.has(b.name.trim().toLowerCase())) ids.add(b.id);
  for (const t of legacy) if (all.some(b => b.id === t.bundleId)) ids.add(t.bundleId);
  for (const t of list) {
    const refs = tariffRefs(t, env);
    for (const r of [refs.m1, refs.m12]) {
      for (const id of [r.bundleId, r.termId]) {
        if (!id) continue;
        if (all.some(b => b.id === id)) ids.add(id);
        const f = findTerm(all, id); // Term-ID, auch wenn sie statt der Angebots-ID eingetragen ist
        if (f) ids.add(f.bundle.id);
      }
    }
  }
  for (const t of resolved ?? resolveTariffs(all, env, list)) for (const rt of [t.m1, t.m12]) if (rt) ids.add(rt.bundle.id);
  return ids;
}

/** Laufzeit für ein Formular: die gewünschte, sonst die erste gültige. */
export const termFor = (t: ResolvedTariff | null | undefined, slot: TermSlot): ResolvedTerm | null => (t ? t[slot] ?? t.main : null);
/** Laufzeit aus der Adresse: ?laufzeit=12 = 12 Monate, sonst monatlich kündbar. */
export const slotFromParam = (v: string | null | undefined): TermSlot => (v === "12" ? "m12" : "m1");
/** Preis ohne ",00" bei ganzen Euro (wie fmtPrice in src/lib/useRateBundles.ts). */
export const priceText = (n: number) => (Number.isInteger(n) ? String(n) : n.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
export type { TariffKey, TermSlot };
