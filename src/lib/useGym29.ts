/*
 * Hooks für /gym29 und /gym29/danke (Auftrag Boris vom 15.12.2026, Teil B, B-D2 bis B-D4).
 * useGym29: Angebot GYM 29 aus der Netlify-Variable VITE_BUNDLE_GYM29_1M (src/lib/gym29Env.ts) gegen das live geladene rate-bundle
 * (src/lib/useRateBundles.ts), Regeln rein in src/lib/gym29.ts. status:
 *   loading  Prerendering, erster Render und bis das rate-bundle da ist (kein Preis, die Seite hält den Platz frei)
 *   ready    Angebot gültig, rt mit Preis und Gebühr aus Magicline
 *   none     keine Variable beim Build, Angebot oder Term fehlen oder sind ungültig: /gym29 leitet auf /mitgliedschaft
 *   error    rate-bundle nicht erreichbar: kein Formular, nur der Hinweis
 * Nie das Black-Week-Angebot und nie dessen Term (GYM29_BLOCKED), auch nicht über die Variable.
 * Vorschau (B-D3): nur auf Vorschau-Hosts (previewAllowed in src/lib/datum.ts, nie Produktion), nur mit ?vorschau=1 (gilt danach für den Tab,
 * sessionStorage, ?vorschau=0 beendet sie) und nur im Testmodus (src/lib/testmode.ts, es wird nichts gesendet). Fehlt GYM 29 in Magicline,
 * zeigt die Seite dann den regulären GYM-Preis (monatlich kündbar) als Platzhalter mit Hinweis, statt weiterzuleiten. Gleiche Regeln im
 * Skript für die Weiterleitung ohne Variable (public/js/weiter.js).
 * useGym29Places: freie Plätze aus GET /api/gym29-plaetze (netlify/functions/gym29-plaetze.mts). undefined = lädt, null = Zähler aus
 * (keine Zahl, älter als 8 Tage oder Fehler).
 */
import { useEffect, useMemo, useState } from "react";
import { useRateBundles } from "./useRateBundles";
import { freePlaces, resolveGym29, type Gym29Blocked } from "./gym29";
import { GYM29_BUILD, GYM29_ENV } from "./gym29Env";
import { resolveTariff, type ResolvedTerm } from "./tariffs";
import { BUNDLE_ENV } from "./useTariffs";
import { BLACK_WEEK } from "./blackweek";
import { previewAllowed } from "./datum";
import { testModeActive } from "./testmode";
import { GYM29, tariffByKey } from "@/config/offers";

/** Angebot und Term der Black Week (src/lib/blackweek.ts): nie für GYM 29 */
export const GYM29_BLOCKED: Gym29Blocked = { bundleId: BLACK_WEEK.rateBundleId, termId: BLACK_WEEK.termId };

const PREVIEW_KEY = "skill-gym29-vorschau";
/** Vorschau mit Platzhalterpreis erlaubt und gewünscht? Liest ?vorschau= und merkt die Wahl im Tab. Ohne window immer false. */
export function gym29Preview(): boolean {
  if (typeof window === "undefined") return false;
  try { if (!previewAllowed(window.location.hostname)) return false; } catch { return false; }
  let on = false;
  try {
    const v = new URLSearchParams(window.location.search).get("vorschau");
    if (v !== null) {
      on = v === "1";
      try { if (on) sessionStorage.setItem(PREVIEW_KEY, "1"); else sessionStorage.removeItem(PREVIEW_KEY); } catch { /* gilt nur für diese Adresse */ }
    } else {
      try { on = sessionStorage.getItem(PREVIEW_KEY) === "1"; } catch { /* gesperrt: keine Vorschau */ }
    }
  } catch { return false; }
  return on && testModeActive();
}

export interface Gym29State {
  status: "loading" | "ready" | "none" | "error";
  /** Laufzeit mit Preis und Gebühr aus dem rate-bundle, nur bei ready */
  rt: ResolvedTerm | null;
  /** Vorschau mit dem regulären GYM-Preis als Platzhalter (B-D3) */
  preview: boolean;
}

export function useGym29(): Gym29State {
  const { bundles, error } = useRateBundles();
  /* null bis nach dem Mount: Prerendering und erster Render zeigen loading, nie eine Weiterleitung oder einen Preis */
  const [preview, setPreview] = useState<boolean | null>(null);
  useEffect(() => { setPreview(gym29Preview()); }, []);
  return useMemo<Gym29State>(() => {
    if (preview === null) return { status: "loading", rt: null, preview: false };
    const own = GYM29_BUILD && bundles ? resolveGym29(bundles, GYM29_ENV, GYM29_BLOCKED) : null;
    if (own) return { status: "ready", rt: own, preview: false };
    if (!GYM29_BUILD && !preview) return { status: "none", rt: null, preview: false };
    if (error) return { status: "error", rt: null, preview: false };
    if (!bundles) return { status: "loading", rt: null, preview: false };
    if (preview) {
      const stand = resolveTariff(tariffByKey("gym"), bundles, BUNDLE_ENV).m1;
      return stand ? { status: "ready", rt: stand, preview: true } : { status: "none", rt: null, preview: false };
    }
    return { status: "none", rt: null, preview: false };
  }, [bundles, error, preview]);
}

/** Freie Plätze zum Preis von GYM 29: undefined = lädt, null = Zähler aus, sonst 0 bis 500. Nur im Browser, einmal je Aufruf der Seite. */
export function useGym29Places(): number | null | undefined {
  const [free, setFree] = useState<number | null | undefined>(undefined);
  useEffect(() => {
    let on = true;
    fetch("/api/gym29-plaetze", { headers: { Accept: "application/json" } })
      .then(r => (r.ok ? r.json() : null))
      .then(b => { if (on) setFree(freePlaces(b, GYM29.places)); })
      .catch(() => { if (on) setFree(null); });
    return () => { on = false; };
  }, []);
  return free;
}
