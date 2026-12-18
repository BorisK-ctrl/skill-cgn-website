/*
 * Hooks für /gym29 und /gym29/danke (Auftrag Boris vom 15.12.2026, Teil B, B-D2 bis B-D4).
 * useGym29: Angebot GYM 29 aus der Netlify-Variable VITE_BUNDLE_GYM29_1M (src/lib/gym29Env.ts) gegen das live geladene rate-bundle
 * (src/lib/useRateBundles.ts), Regeln rein in src/lib/gym29.ts. status:
 *   loading  nur ohne Stand vom Build: Prerendering, erster Render und bis das rate-bundle da ist (kein Preis, die Seite hält den Platz frei)
 *   ready    Angebot gültig, rt mit Preis und Gebühr aus Magicline
 *   none     keine Variable beim Build, Angebot oder Term fehlen oder sind ungültig: /gym29 leitet auf /mitgliedschaft
 *   error    rate-bundle nicht erreichbar: kein Formular, nur der Hinweis
 * Nie das Black-Week-Angebot und nie dessen Term (GYM29_BLOCKED), auch nicht über die Variable.
 * Vorschau (B-D3): nur auf Vorschau-Hosts (previewAllowed in src/lib/datum.ts, nie Produktion), nur mit ?vorschau=1 (gilt danach für den Tab,
 * sessionStorage, ?vorschau=0 beendet sie) und nur im Testmodus (src/lib/testmode.ts, es wird nichts gesendet). Fehlt GYM 29 in Magicline,
 * zeigt die Seite dann den regulären GYM-Preis (monatlich kündbar) als Platzhalter mit Hinweis, statt weiterzuleiten. Gleiche Regeln im
 * Skript für die Weiterleitung ohne Variable (public/js/weiter.js).
 * anchor: Streichpreis, der reguläre GYM-Preis aus dem rate-bundle (wie die Karte GYM), nur wenn er echt höher ist als der Preis von
 * GYM 29 und beide im selben Rhythmus abrechnen (Boris 15.12.2026, gym29Anchor). null in der Vorschau, ohne GYM im rate-bundle und wenn
 * das rate-bundle nicht lädt. Die Schritte stehen rein in gym29View (src/lib/gym29.ts), npm run test:gym29 prüft sie.
 * Preis fest im HTML (Boris 18.12.2026): GYM29_SNAPSHOT ist das rate-bundle vom Build (__GYM29_SNAPSHOT__ aus vite.config.ts,
 * scripts/snapshot-gym29.mjs). Bis das rate-bundle live da ist, zeigt die Seite damit Preis und Gebühr, live = false. Formular und
 * Ereignisse erst mit live.
 * useGym29Places: freie Plätze aus GET /api/gym29-plaetze (netlify/functions/gym29-plaetze.mts). undefined = lädt, null = Zähler aus
 * (keine Zahl, älter als 8 Tage oder Fehler).
 */
import { useEffect, useMemo, useState } from "react";
import { useRateBundles, withStartType } from "./useRateBundles";
import type { RateBundle } from "./magicline";
import { freePlaces, gym29View, snapshotStale, type Gym29Blocked, type Gym29View } from "./gym29";
import { GYM29_ENV } from "./gym29Env";
import { BUNDLE_ENV } from "./useTariffs";
import { BLACK_WEEK } from "./blackweek";
import { previewAllowed } from "./datum";
import { testModeActive } from "./testmode";
import { GYM29 } from "@/config/offers";

/** rate-bundle vom Build, wie live mit dem Vertragsbeginn je Term (withStartType). null ohne Stand (npm run dev, Magicline beim Build weg). */
export const GYM29_SNAPSHOT: RateBundle[] | null =
  typeof __GYM29_SNAPSHOT__ !== "undefined" && Array.isArray(__GYM29_SNAPSHOT__) ? withStartType(__GYM29_SNAPSHOT__ as RateBundle[]) : null;
/** Zeitpunkt des Stands vom Build (ISO), null ohne Stand */
export const GYM29_SNAPSHOT_AT: unknown = typeof __GYM29_SNAPSHOT_AT__ !== "undefined" ? __GYM29_SNAPSHOT_AT__ : null;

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

/** Zustand der Seite: status, rt, live, preview und anchor (Streichpreis), siehe Gym29View in src/lib/gym29.ts */
export type Gym29State = Gym29View;

export function useGym29(): Gym29State {
  const { bundles, error } = useRateBundles();
  /* null bis nach dem Mount: Prerendering und erster Render zeigen nie eine Weiterleitung, den Preis nur aus dem Stand vom Build */
  const [preview, setPreview] = useState<boolean | null>(null);
  /* Alter des Stands vom Build erst nach dem Mount (Uhrzeit des Browsers), davor wie im Prerendering frisch */
  const [stale, setStale] = useState(false);
  useEffect(() => { setPreview(gym29Preview()); setStale(snapshotStale(GYM29_SNAPSHOT_AT, Date.now())); }, []);
  return useMemo<Gym29State>(() => gym29View({ bundles, error, preview, envValue: GYM29_ENV, blocked: GYM29_BLOCKED, bundleEnv: BUNDLE_ENV, snapshot: GYM29_SNAPSHOT, snapshotStale: stale }), [bundles, error, preview, stale]);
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
