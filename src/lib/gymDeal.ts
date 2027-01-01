/*
 * Neujahrsangebot GYM 29 auf der Karte GYM (Boris 27.12.2026, "Streichpreis rein"): Karte auf Startseite und /mitgliedschaft zeigt den
 * regulären Preis durchgestrichen MIT seinem Rhythmus ("39 € im Monat") und darunter den Preis von GYM 29 ("29 € alle 4 Wochen"), der
 * Knopf führt auf /gym29 (Abschluss dort). Beide Rhythmen stehen immer dabei, weil 4 Wochen kürzer sind als ein Monat.
 * Beide Preise live aus dem rate-bundle. Bis einschließlich GYM_DEAL_END (Berliner Datum), danach steht von selbst wieder der reguläre
 * Preis. Auch ohne das Angebot in Magicline oder wenn es im Jahr nicht günstiger ist, gibt es keinen Streichpreis.
 */
import { useMemo } from "react";
import { useRateBundles } from "./useRateBundles";
import { GYM29, GYM29_DEFAULT_REF, resolveGym29 } from "./gym29";
import { campaignToday } from "./datum";
import { GYM_DEAL_END } from "./campaigns";

export { GYM_DEAL_END };
export const GYM_DEAL_NOTE = "Neujahrsangebot bis 29.01. Für Neukunden.";
export interface GymDeal { price: number; every: string; path: string }

const ENV_ID = ((import.meta.env.VITE_BUNDLE_GYM29_1M as string | undefined) || "").trim() || GYM29_DEFAULT_REF;

/** regular = Preis der Karte GYM im Monat aus dem rate-bundle. null: kein Streichpreis. */
export function useGymDeal(regular: number | null | undefined): GymDeal | null {
  const { bundles } = useRateBundles();
  return useMemo(() => {
    const o = campaignToday() <= GYM_DEAL_END ? resolveGym29(bundles, ENV_ID) : null;
    if (!o || o.fee > 0 || !regular || o.price * (o.every === "alle 4 Wochen" ? 13 : 12) >= regular * 12) return null;
    return { price: o.price, every: o.every, path: GYM29.path };
  }, [bundles, regular]);
}
