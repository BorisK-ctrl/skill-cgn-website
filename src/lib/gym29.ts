/*
 * GYM 29 gegen das live geladene rate-bundle auflösen (Auftrag Boris vom 15.12.2026, Teil B, Entscheidungen B-D1 und B-D2).
 * Rein: ohne React, ohne import.meta.env, ohne Browser-APIs, von Magicline nur die Typen. Die Netlify-Variable VITE_BUNDLE_GYM29_1M liest
 * src/lib/gym29Env.ts, den Hook für die Seiten /gym29 und /gym29/danke gibt es in src/lib/useGym29.ts.
 *
 * Regeln:
 * - Nur über die Variable ("Angebot" oder "Angebot:Term", parseMagiclineRef in src/config/offers.ts). Ohne sie gibt es kein Angebot, keine
 *   Suche über den Namen, keine IDs im Code.
 * - Nie das alte Black-Week-Angebot und nie dessen Term (blocked, BLACK_WEEK in src/lib/blackweek.ts), auch nicht, wenn die Variable sie nennt.
 * - Mit Term-ID genau dieser Term im genannten Angebot. Ohne Term-ID der Term des Angebots mit 1 Monat Laufzeit. Steht statt der
 *   Angebots-ID eine Term-ID in der Variable, gilt dieser Term (wie bei den Tarifen, src/lib/tariffs.ts).
 * - Gültig nur mit Laufzeit 1 Monat, monatlicher Abrechnung und Preis über 0 (hasMonths und termValid wie bei den Tarifen). Sonst kein
 *   Angebot und nie ein Platzhalterpreis, /gym29 leitet dann auf /mitgliedschaft.
 * - "Keine Aufnahmegebühr" nur bei flatFees 0 (fee), sonst nennt die Seite die Gebühr aus den Daten.
 * Test: npm run test:gym29.
 */
import type { RateBundle, RateBundleTerm } from "./magicline.ts";
import { parseMagiclineRef, type MagiclineRef } from "../config/offers.ts";
import { hasMonths, termFee, termValid, type ResolvedTerm } from "./tariffs.ts";

/** Gesperrte Magicline-IDs: Angebot und Term der Black Week (src/lib/blackweek.ts), nie für GYM 29. */
export interface Gym29Blocked { bundleId: number; termId: number }

/** Variable gesetzt und lesbar? Entscheidet beim Build, ob /gym29 sofort auf /mitgliedschaft leitet (src/routes.ts, scripts/prerender.mjs).
 *  Gleiche Regel wie GYM29_BUILD in src/lib/gym29Env.ts (dort ohne diesen Import, damit der Startteil der App klein bleibt). */
export const gym29Configured = (envValue: unknown): boolean => !!parseMagiclineRef(envValue).bundleId;

/** Magicline-Bezug aus der Variable, ohne die gesperrten IDs. null = kein Angebot. */
export function gym29Ref(envValue: unknown, blocked: Gym29Blocked): MagiclineRef | null {
  const ref = parseMagiclineRef(envValue);
  if (!ref.bundleId) return null;
  const bad = new Set([blocked.bundleId, blocked.termId]);
  if (bad.has(ref.bundleId) || (ref.termId !== undefined && bad.has(ref.termId))) return null;
  return ref;
}

const termsOf = (b: RateBundle): RateBundleTerm[] => (Array.isArray(b?.terms) ? b.terms : []);
const priceOf = (t: RateBundleTerm) => (typeof t.price === "number" ? t.price : Number(String(t.price).replace(",", ".")));

/** Angebot GYM 29 mit Preis und Gebühr aus dem rate-bundle, oder null (Variable fehlt, Angebot oder Term fehlen, Term ungültig, gesperrt). */
export function resolveGym29(bundles: RateBundle[] | null | undefined, envValue: unknown, blocked: Gym29Blocked): ResolvedTerm | null {
  const ref = gym29Ref(envValue, blocked);
  if (!ref?.bundleId) return null;
  const all = Array.isArray(bundles) ? bundles : [];
  let bundle = all.find(b => b?.id === ref.bundleId);
  let term: RateBundleTerm | undefined;
  if (ref.termId) term = bundle ? termsOf(bundle).find(t => t.id === ref.termId) : undefined;
  else if (bundle) { const c = termsOf(bundle).filter(t => hasMonths(t, 1)); term = c.find(termValid) ?? c[0]; }
  else {
    /* Term-ID statt Angebots-ID eingetragen: dann genau dieser Term */
    for (const b of all) { const t = termsOf(b).find(x => x.id === ref.bundleId); if (t) { bundle = b; term = t; break; } }
  }
  if (!bundle || !term) return null;
  if (bundle.id === blocked.bundleId || term.id === blocked.termId) return null;
  if (!hasMonths(term, 1) || !termValid(term)) return null;
  return { slot: "m1", months: 1, term, bundle, price: priceOf(term), fee: termFee(term), freeFirstMonth: false };
}

/**
 * Angebote von GYM 29 im rate-bundle, für das iPad (src/pages/VorOrt.tsx): dort nie zeigen, auch nicht in der Liste für den Rückfall
 * (Auftrag vom 15.12.2026, GYM 29 gibt es nur online, solange Boris nichts anderes entscheidet). Das Angebot aus der Variable (auch über
 * eine Term-ID) und jedes Angebot mit dem Namen GYM 29 (Groß und klein egal, Leerzeichen am Rand egal).
 */
export function gym29BundleIds(bundles: RateBundle[] | null | undefined, envValue: unknown, name = "GYM 29"): Set<number> {
  const all = Array.isArray(bundles) ? bundles : [];
  const ids = new Set<number>();
  const ref = parseMagiclineRef(envValue);
  for (const b of all) {
    if (typeof b?.name === "string" && b.name.trim().toLowerCase() === name.toLowerCase()) ids.add(b.id);
    for (const id of [ref.bundleId, ref.termId]) {
      if (!id) continue;
      if (b?.id === id || termsOf(b).some(t => t.id === id)) ids.add(b.id);
    }
  }
  return ids;
}

/** Freie Plätze aus der Antwort von /api/gym29-plaetze: Zahl 0 bis places, sonst null (Zähler ausblenden). */
export function freePlaces(body: unknown, places: number): number | null {
  const v = body && typeof body === "object" ? (body as { frei?: unknown }).frei : undefined;
  return typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= places ? v : null;
}
