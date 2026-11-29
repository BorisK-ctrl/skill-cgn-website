import { useEffect, useState } from "react";
import { getRateBundles, type RateBundle, type RateBundleTerm } from "./magicline";

/* Preise kommen ausschließlich aus dem Magicline rate-bundle. Einmal laden, seitenübergreifend cachen. */
let cache: Promise<RateBundle[]> | null = null;
export function loadRateBundles() { if (!cache) cache = getRateBundles().catch(e => { cache = null; throw e; }); return cache; }

export function useRateBundles() {
  const [bundles, setBundles] = useState<RateBundle[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => { let on = true; loadRateBundles().then(b => on && setBundles(b)).catch(() => on && setError(true)); return () => { on = false; }; }, []);
  return { bundles, error };
}

export function findBundle(bundles: RateBundle[] | null, name: string) {
  return bundles?.find(b => b.name.toLowerCase() === name.toLowerCase()) || null;
}
/** Laufzeit in Monaten: 1 = monatlich kündbar, 6, 12. */
export function termForMonths(bundle: RateBundle | null, months: 1 | 6 | 12): RateBundleTerm | null {
  if (!bundle?.terms?.length) return null;
  const exact = bundle.terms.find(t => t.termUnit === "MONTH" && t.termValue === months);
  if (exact) return exact;
  if (months === 1) return [...bundle.terms].sort((a, b) => a.termValue - b.termValue)[0];
  return null;
}
export const fmtPrice = (n: number) => (Number.isInteger(n) ? String(n) : n.toLocaleString("de-DE", { minimumFractionDigits: 2 }));
export const feeSum = (t: RateBundleTerm | null) => (t?.flatFees || []).reduce((s, f) => s + f.price, 0);
