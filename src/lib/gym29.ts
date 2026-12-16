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
 * - Streichpreis (Boris 15.12.2026, laut Boris vom Anwalt freigegeben): "statt" mit dem regulären GYM-Monatspreis, aufgelöst wie die Karte
 *   GYM auf /mitgliedschaft (regularGymTerm). Nur wenn beide Preise bekannt sind und der reguläre Preis echt höher ist (gym29Anchor), nie in
 *   der Vorschau mit Platzhalter, nie als Zahl im Code. Nur Anzeige: Meta, OpenAI, Google und /api bekommen immer den Preis von GYM 29.
 * - Zustand der Seite (gym29View): dieselben Schritte wie bisher im Hook src/lib/useGym29.ts, hier rein, damit der Test jeden Fall prüft.
 * Test: npm run test:gym29.
 */
import type { RateBundle, RateBundleTerm } from "./magicline.ts";
import { parseMagiclineRef, tariffByKey, type MagiclineRef } from "../config/offers.ts";
import { hasMonths, resolveTariff, termFee, termValid, type ResolvedTerm } from "./tariffs.ts";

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

/** Regulärer GYM-Monatsterm aus dem rate-bundle, genau wie die Karte GYM (resolveTariff(tariffByKey("gym"), bundles, bundleEnv).m1,
 *  bundleEnv = BUNDLE_ENV aus src/lib/useTariffs.ts). null ohne rate-bundle oder wenn GYM fehlt oder ungültig ist. bundleEnv ist Pflicht:
 *  ohne die Netlify-Variablen der Tarife fiele der Streichpreis still auf die IDs aus src/config/offers.ts zurück, auch wenn Netlify GYM
 *  auf ein anderes Angebot stellt. */
export const regularGymTerm = (bundles: RateBundle[] | null | undefined, bundleEnv: Record<string, string | undefined>): ResolvedTerm | null =>
  Array.isArray(bundles) ? resolveTariff(tariffByKey("gym"), bundles, bundleEnv).m1 : null;

const knownPrice = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;
/**
 * Streichpreis für /gym29: der reguläre GYM-Monatspreis, nur wenn beide Preise bekannt sind und er echt höher ist als der Preis von
 * GYM 29. Sonst null, also kein Streichpreis (gleich, niedriger, unbekannt, GYM 29 fehlt, derselbe Term wie GYM 29).
 */
export function gym29Anchor(regular: Pick<ResolvedTerm, "price"> & Partial<Pick<ResolvedTerm, "term">> | null | undefined,
  offer: Pick<ResolvedTerm, "price"> & Partial<Pick<ResolvedTerm, "term">> | null | undefined): number | null {
  if (!regular || !offer || !knownPrice(regular.price) || !knownPrice(offer.price)) return null;
  if (regular.term && offer.term && regular.term.id === offer.term.id) return null;
  return regular.price > offer.price ? regular.price : null;
}

/** Zustand von /gym29 (useGym29 in src/lib/useGym29.ts). */
export interface Gym29View {
  /** loading: Prerendering, erster Render und bis das rate-bundle da ist. ready: Preis da. none: weiterleiten. error: rate-bundle gestört. */
  status: "loading" | "ready" | "none" | "error";
  /** Laufzeit mit Preis und Gebühr aus dem rate-bundle, nur bei ready */
  rt: ResolvedTerm | null;
  /** Vorschau mit dem regulären GYM-Preis als Platzhalter (B-D3) */
  preview: boolean;
  /** Streichpreis (gym29Anchor), nur bei ready mit dem eigenen Angebot GYM 29, nie in der Vorschau */
  anchor: number | null;
}
export interface Gym29Input {
  bundles: RateBundle[] | null | undefined;
  /** rate-bundle nicht erreichbar */
  error: boolean;
  /** Vorschau gewünscht und erlaubt (gym29Preview in src/lib/useGym29.ts), null bis nach dem Mount */
  preview: boolean | null;
  /** Netlify-Variable VITE_BUNDLE_GYM29_1M (GYM29_ENV in src/lib/gym29Env.ts) */
  envValue: unknown;
  blocked: Gym29Blocked;
  /** Netlify-Variablen der Tarife (BUNDLE_ENV in src/lib/useTariffs.ts), für den regulären GYM-Preis wie auf der Karte GYM. Pflicht, damit
   *  tsc (npm run build) einen Aufruf ohne sie ablehnt, npm run test:gym29 prüft den Aufruf in src/lib/useGym29.ts. */
  bundleEnv: Record<string, string | undefined>;
}
/** Zustand der Seite aus rate-bundle, Variable und Vorschau. Ohne Variable beim Build und ohne Vorschau sofort none (Weiterleitung). */
export function gym29View(o: Gym29Input): Gym29View {
  const off = (status: Gym29View["status"]): Gym29View => ({ status, rt: null, preview: false, anchor: null });
  if (o.preview === null) return off("loading");
  const build = gym29Configured(o.envValue);
  const own = build && o.bundles ? resolveGym29(o.bundles, o.envValue, o.blocked) : null;
  if (own) return { status: "ready", rt: own, preview: false, anchor: gym29Anchor(regularGymTerm(o.bundles, o.bundleEnv), own) };
  if (!build && !o.preview) return off("none");
  if (o.error) return off("error");
  if (!o.bundles) return off("loading");
  if (o.preview) {
    /* Platzhalter ist der reguläre GYM-Preis selbst: kein Streichpreis */
    const stand = regularGymTerm(o.bundles, o.bundleEnv);
    return stand ? { status: "ready", rt: stand, preview: true, anchor: null } : off("none");
  }
  return off("none");
}
