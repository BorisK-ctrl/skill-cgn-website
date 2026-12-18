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
 * - Gültig nur mit Laufzeit 1 Monat, Preis über 0 und genau dem Rhythmus aus GYM29.billing in src/config/offers.ts (alle 4 Wochen,
 *   Entscheidung Boris 17.12.2026, gym29TermValid). Sonst kein Angebot und nie ein Platzhalterpreis, /gym29 leitet dann auf /mitgliedschaft.
 *   Texte deshalb immer mit GYM29.per (Preis, dann "alle 4 Wochen"), nie "im Monat".
 * - "Keine Aufnahmegebühr" nur bei flatFees 0 (fee), sonst nennt die Seite die Gebühr aus den Daten.
 * - Streichpreis (Boris 15.12.2026, laut Boris vom Anwalt freigegeben): "statt" mit dem regulären GYM-Preis, aufgelöst wie die Karte
 *   GYM auf /mitgliedschaft (regularGymTerm). Nur wenn beide Preise bekannt sind, der reguläre Preis echt höher ist und beide im selben
 *   Rhythmus abgerechnet werden (gym29Anchor). GYM rechnet jeden Monat ab, GYM 29 alle 4 Wochen: dann kein Streichpreis, der Vergleich
 *   der beiden Beträge stellte 13 Abbuchungen im Jahr neben 12. Nie in der Vorschau mit Platzhalter, nie als Zahl im Code. Nur Anzeige: Meta, OpenAI, Google
 *   und /api bekommen immer den Preis von GYM 29.
 * - Preis fest im HTML (Boris 18.12.2026): Beim Build lädt scripts/snapshot-gym29.mjs das rate-bundle einmal, vite.config.ts setzt es als
 *   __GYM29_SNAPSHOT__ ein. Prerendering und erster Render zeigen damit Preis, Gebühr und Kleingedrucktes (gym29View mit snapshot), bis das
 *   live geladene rate-bundle da ist, das dann entscheidet (live). Das Formular kommt erst mit live, Ereignisse ebenso.
 * - Zustand der Seite (gym29View): dieselben Schritte wie bisher im Hook src/lib/useGym29.ts, hier rein, damit der Test jeden Fall prüft.
 * Test: npm run test:gym29.
 */
import type { RateBundle, RateBundleTerm } from "./magicline.ts";
import { GYM29, parseMagiclineRef, tariffByKey, type MagiclineRef } from "../config/offers.ts";
import { hasMonths, resolveTariff, termFee, type ResolvedTerm } from "./tariffs.ts";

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
/** Rhythmus der Abbuchung eines Terms als "4 WEEK" oder "1 MONTH", leer ohne gültige Angabe */
export function rhythmOf(t: Pick<RateBundleTerm, "paymentFrequencyValue" | "paymentFrequencyUnit"> | null | undefined): string {
  const v = Number(t?.paymentFrequencyValue), u = String(t?.paymentFrequencyUnit ?? "").trim().toUpperCase();
  return Number.isInteger(v) && v > 0 && u ? `${v} ${u}` : "";
}
/** Rhythmus von GYM 29 laut src/config/offers.ts (GYM29.billing) */
export const GYM29_RHYTHM = `${GYM29.billing.value} ${GYM29.billing.unit}`;
/** Term für GYM 29 gültig: Preis über 0 und genau der Rhythmus von GYM29.billing (alle 4 Wochen). Die Laufzeit prüft resolveGym29. */
export const gym29TermValid = (t: RateBundleTerm): boolean => { const p = priceOf(t); return Number.isFinite(p) && p > 0 && rhythmOf(t) === GYM29_RHYTHM; };

/** Angebot GYM 29 mit Preis und Gebühr aus dem rate-bundle, oder null (Variable fehlt, Angebot oder Term fehlen, Term ungültig, gesperrt). */
export function resolveGym29(bundles: RateBundle[] | null | undefined, envValue: unknown, blocked: Gym29Blocked): ResolvedTerm | null {
  const ref = gym29Ref(envValue, blocked);
  if (!ref?.bundleId) return null;
  const all = Array.isArray(bundles) ? bundles : [];
  let bundle = all.find(b => b?.id === ref.bundleId);
  let term: RateBundleTerm | undefined;
  if (ref.termId) term = bundle ? termsOf(bundle).find(t => t.id === ref.termId) : undefined;
  else if (bundle) { const c = termsOf(bundle).filter(t => hasMonths(t, 1)); term = c.find(gym29TermValid) ?? c[0]; }
  else {
    /* Term-ID statt Angebots-ID eingetragen: dann genau dieser Term */
    for (const b of all) { const t = termsOf(b).find(x => x.id === ref.bundleId); if (t) { bundle = b; term = t; break; } }
  }
  if (!bundle || !term) return null;
  if (bundle.id === blocked.bundleId || term.id === blocked.termId) return null;
  if (!hasMonths(term, 1) || !gym29TermValid(term)) return null;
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
 * Streichpreis für /gym29: der reguläre GYM-Preis, nur wenn beide Preise bekannt sind, er echt höher ist als der Preis von GYM 29 und beide
 * Terms im selben Rhythmus abrechnen (rhythmOf). Sonst null, also kein Streichpreis (gleich, niedriger, unbekannt, GYM 29 fehlt, derselbe
 * Term wie GYM 29, anderer oder unbekannter Rhythmus). Seit 17.12.2026 rechnet GYM jeden Monat ab und GYM 29 alle 4 Wochen, also kein
 * Streichpreis, bis beide gleich abrechnen oder ein anderer Vergleich freigegeben ist.
 */
export function gym29Anchor(regular: Pick<ResolvedTerm, "price" | "term"> | null | undefined, offer: Pick<ResolvedTerm, "price" | "term"> | null | undefined): number | null {
  if (!regular || !offer || !knownPrice(regular.price) || !knownPrice(offer.price)) return null;
  if (!regular.term || !offer.term || regular.term.id === offer.term.id) return null;
  const rhythm = rhythmOf(offer.term);
  if (!rhythm || rhythmOf(regular.term) !== rhythm) return null;
  return regular.price > offer.price ? regular.price : null;
}

/** Zustand von /gym29 (useGym29 in src/lib/useGym29.ts). */
export interface Gym29View {
  /** loading: noch kein Preis (ohne Stand vom Build, bis das rate-bundle da ist). ready: Preis da. none: weiterleiten. error: rate-bundle
   *  gestört (mit Stand vom Build bleibt der Preis stehen, nur das Formular fehlt). */
  status: "loading" | "ready" | "none" | "error";
  /** Laufzeit mit Preis und Gebühr aus dem rate-bundle (live oder Stand vom Build), bei ready und bei error mit Stand vom Build */
  rt: ResolvedTerm | null;
  /** rt kommt aus dem live geladenen rate-bundle. Erst dann Formular und Ereignisse, vorher nur Anzeige aus dem Stand vom Build. */
  live: boolean;
  /** Vorschau mit dem regulären GYM-Preis als Platzhalter (B-D3) */
  preview: boolean;
  /** Streichpreis (gym29Anchor), nur mit dem eigenen Angebot GYM 29, nie in der Vorschau */
  anchor: number | null;
}
export interface Gym29Input {
  /** live geladenes rate-bundle, null bis es da ist */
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
  /** rate-bundle vom Build (__GYM29_SNAPSHOT__, scripts/snapshot-gym29.mjs), null ohne Stand. Pflicht aus demselben Grund. */
  snapshot: RateBundle[] | null;
  /** Stand vom Build älter als SNAPSHOT_MAX_DAYS (snapshotStale), erst nach dem Mount bekannt, davor false (Prerendering gleich). Nur bei
   *  Ladefehler wichtig: dann zeigt die Seite keinen alten Preis mehr. Fehlt die Angabe, gilt der Stand als frisch. */
  snapshotStale?: boolean;
}
/** Höchstalter des Stands vom Build, wenn das rate-bundle live nicht lädt (Tage) */
export const SNAPSHOT_MAX_DAYS = 7;
/** Stand vom Build zu alt oder ohne lesbaren Zeitpunkt? at: ISO-Zeitpunkt aus __GYM29_SNAPSHOT_AT__, now: Date.now() im Browser. */
export function snapshotStale(at: unknown, now: number, maxDays = SNAPSHOT_MAX_DAYS): boolean {
  const t = typeof at === "string" ? Date.parse(at) : NaN;
  return !Number.isFinite(t) || !Number.isFinite(now) || now - t > maxDays * 24 * 3600 * 1000;
}
/**
 * Zustand der Seite aus rate-bundle, Stand vom Build, Variable und Vorschau.
 * - Ohne Variable beim Build und ohne Vorschau sofort none (Weiterleitung), vor dem Mount loading.
 * - Live geladen entscheidet das rate-bundle: Angebot gültig ready (live), sonst none oder in der Vorschau der Platzhalter.
 * - Bis dahin der Stand vom Build: Angebot darin gültig ready, bei Ladefehler error mit Preis, aber nur bis SNAPSHOT_MAX_DAYS alt
 *   (snapshotStale), danach error ohne Preis. Ohne gültigen Stand loading bzw. error.
 */
export function gym29View(o: Gym29Input): Gym29View {
  const off = (status: Gym29View["status"]): Gym29View => ({ status, rt: null, live: false, preview: false, anchor: null });
  const build = gym29Configured(o.envValue);
  if (build && o.bundles) {
    const own = resolveGym29(o.bundles, o.envValue, o.blocked);
    if (own) return { status: "ready", rt: own, live: true, preview: false, anchor: gym29Anchor(regularGymTerm(o.bundles, o.bundleEnv), own) };
  } else if (build && o.snapshot && !(o.error && o.snapshotStale)) {
    const snap = resolveGym29(o.snapshot, o.envValue, o.blocked);
    if (snap) return { status: o.error ? "error" : "ready", rt: snap, live: false, preview: false, anchor: o.error ? null : gym29Anchor(regularGymTerm(o.snapshot, o.bundleEnv), snap) };
  }
  if (o.preview === null) return off(o.error && build ? "error" : "loading");
  if (!build && !o.preview) return off("none");
  if (o.error) return off("error");
  if (!o.bundles) return off("loading");
  if (o.preview) {
    /* Platzhalter ist der reguläre GYM-Preis selbst: kein Streichpreis */
    const stand = regularGymTerm(o.bundles, o.bundleEnv);
    return stand ? { status: "ready", rt: stand, live: true, preview: true, anchor: null } : off("none");
  }
  return off("none");
}
