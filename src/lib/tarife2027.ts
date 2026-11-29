/*
 * Tarifleiter GYM, SKILL, PERFORMANCE: Bundle-ID aus Netlify (VITE_BUNDLE_*) bzw. BUNDLE_IDS, Term und Preis live aus dem rate-bundle.
 * Fehlt die ID, das Bundle, der Term oder der Preis, gibt es keine Karte bzw. keinen Schalter. Kein Platzhalterpreis.
 */
import { BUNDLE_IDS, type RateBundle, type RateBundleTerm } from "./magicline";
import { TARIF_OFFERS, type TarifKey, type TarifOffer, type BundleEnv } from "@/config/offers";

/* Vite ersetzt nur statische Zugriffe auf import.meta.env, daher je Variable einzeln */
const ENV: Record<BundleEnv, string | undefined> = {
  VITE_BUNDLE_GYM: import.meta.env.VITE_BUNDLE_GYM,
  VITE_BUNDLE_SKILL: import.meta.env.VITE_BUNDLE_SKILL,
  VITE_BUNDLE_PERFORMANCE: import.meta.env.VITE_BUNDLE_PERFORMANCE,
};

/** Bundle-ID des Tarifs. Variable nicht gesetzt: dokumentierter Wert aus BUNDLE_IDS. Gesetzt, aber keine positive Zahl (leer, 0, "aus"): null. */
export function bundleIdOf(t: TarifOffer): number | null {
  const raw = ENV[t.bundleEnv];
  if (raw === undefined) return BUNDLE_IDS[t.key] ?? null;
  const n = Number(String(raw).trim());
  return Number.isInteger(n) && n > 0 ? n : null;
}

export type Months = 1 | 12;
/** Term im Bundle über termValue und termUnit: 1 MONTH = monatlich kündbar, 12 MONTH = 12 Monate. Nur mit Preis. */
export function termOf(bundle: RateBundle | null, months: Months): RateBundleTerm | null {
  const t = bundle?.terms?.find(t => t.termUnit === "MONTH" && t.termValue === months);
  return t && typeof t.price === "number" && Number.isFinite(t.price) && t.price > 0 ? t : null;
}
/** "Erster Monat 0 €" nur, wenn der Term eine Bonuszeit zum Vertragsbeginn hat. */
export const firstMonthFree = (t: RateBundleTerm | null) => !!t?.rateBonusPeriods?.some(b => b.termStrategy === "CONTRACT_START");

export interface ResolvedTarif { offer: TarifOffer; bundle: RateBundle; terms: Partial<Record<Months, RateBundleTerm>> }
/** Tarif mit Bundle und vorhandenen Terms, oder null (dann keine Karte). */
export function resolveTarif(bundles: RateBundle[] | null, t: TarifOffer): ResolvedTarif | null {
  const id = bundleIdOf(t); if (!id || !bundles) return null;
  const bundle = bundles.find(b => b.id === id); if (!bundle) return null;
  const terms: Partial<Record<Months, RateBundleTerm>> = {};
  for (const m of [1, 12] as Months[]) { const term = termOf(bundle, m); if (term) terms[m] = term; }
  return terms[1] || terms[12] ? { offer: t, bundle, terms } : null;
}
export const resolveAll = (bundles: RateBundle[] | null) => TARIF_OFFERS.map(t => resolveTarif(bundles, t)).filter(Boolean) as ResolvedTarif[];
export const resolveKey = (bundles: RateBundle[] | null, key: TarifKey) => { const t = TARIF_OFFERS.find(o => o.key === key); return t ? resolveTarif(bundles, t) : null; };
/** Standard-Laufzeit: monatlich kündbar, sonst die vorhandene */
export const defaultMonths = (r: ResolvedTarif, wish?: Months): Months => (wish && r.terms[wish] ? wish : r.terms[1] ? 1 : 12);
