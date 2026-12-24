/*
 * Hook für die Tarife GYM und SKILL (Auftrag Tarife 2027, D1, seit 15.12.2026 zwei Tarife). Lädt das rate-bundle einmal je Seitenaufruf
 * (src/lib/useRateBundles.ts), löst die Tarife auf (src/lib/tariffs.ts) und gibt die Netlify-Variablen VITE_BUNDLE_* mit.
 * Genutzt von /mitgliedschaft, der Startseite und den Formularseiten /mitgliedschaft/<tarif> (useTariff).
 * status: loading (Prerender und bis das rate-bundle da ist), ready, error (rate-bundle nicht erreichbar).
 * Tarife ohne gültige Laufzeit fehlen in tariffs, der Grund steht einmal je Seitenaufruf in console.warn.
 */
import { useEffect, useMemo } from "react";
import { useRateBundles } from "./useRateBundles";
import { resolveTariffs, type ResolvedTariff } from "./tariffs";
import { TARIFFS, type TariffKey } from "@/config/offers";

/* Einzeln ausgeschrieben, damit Vite jeden Wert beim Build sicher einsetzt. Leer = IDs aus src/config/offers.ts bzw. Suche über den Namen.
   Nur die Laufzeiten im Verkauf (15.12.2026): GYM monatlich, SKILL monatlich und 12 Monate. VITE_BUNDLE_GYM_12M und die Variablen von
   PERFORMANCE liest die Website nicht mehr. */
export const BUNDLE_ENV: Record<string, string | undefined> = {
  VITE_BUNDLE_GYM_1M: import.meta.env.VITE_BUNDLE_GYM_1M,
  VITE_BUNDLE_SKILL_1M: import.meta.env.VITE_BUNDLE_SKILL_1M,
  VITE_BUNDLE_SKILL_12M: import.meta.env.VITE_BUNDLE_SKILL_12M,
  VITE_BUNDLE_PARKEN_1M: import.meta.env.VITE_BUNDLE_PARKEN_1M,
};

export interface TariffsState {
  status: "loading" | "ready" | "error";
  /** Alle Tarife in der Reihenfolge am Rechner (GYM, SKILL). Vor dem Laden ohne Laufzeiten. */
  all: ResolvedTariff[];
  /** Nur die buchbaren, gleiche Reihenfolge. Leer bei loading und error. */
  tariffs: ResolvedTariff[];
  /** Ein buchbarer Tarif oder null */
  get: (key: TariffKey) => ResolvedTariff | null;
}

const LOADING: ResolvedTariff[] = TARIFFS.map(t => ({ ...t, m1: null, m12: null, main: null, available: false, problems: [] }));
const warned = new Set<string>();

export function useTariffs(): TariffsState {
  const { bundles, error } = useRateBundles();
  const state = useMemo<TariffsState>(() => {
    const status = error ? "error" : bundles ? "ready" : "loading";
    const all = status === "ready" ? resolveTariffs(bundles!, BUNDLE_ENV) : LOADING;
    const tariffs = status === "ready" ? all.filter(t => t.available) : [];
    return { status, all, tariffs, get: key => tariffs.find(t => t.key === key) ?? null };
  }, [bundles, error]);
  useEffect(() => {
    if (state.status === "error") { if (!warned.has("error")) { warned.add("error"); console.warn("[Tarife] rate-bundle nicht erreichbar, keine Karten"); } return; }
    if (state.status !== "ready") return;
    for (const t of state.all) for (const p of t.problems) {
      const k = `${t.key}|${p}`; if (warned.has(k)) continue; warned.add(k);
      console.warn(`[Tarife] ${t.available ? "Laufzeit fehlt" : "Karte ausgeblendet"}, ${p}`);
    }
  }, [state]);
  return state;
}

/** Ein Tarif für eine Formularseite: status wie oben, tariff nur wenn buchbar. */
export function useTariff(key: TariffKey | null | undefined): { status: TariffsState["status"]; tariff: ResolvedTariff | null } {
  const s = useTariffs();
  return { status: s.status, tariff: key ? s.get(key) : null };
}
