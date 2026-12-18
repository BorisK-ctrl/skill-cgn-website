/*
 * Angebote für das iPad am Tresen (/vor-ort, src/pages/VorOrt.tsx) aus dem rate-bundle wählen. Rein: ohne React, ohne import.meta.env, ohne
 * Datum und ohne Browser-APIs, damit npm run test:gym29 die Liste prüft. Was vom Tag abhängt (tarifeOn, ended) und die Netlify-Variablen
 * (bundleEnv wie BUNDLE_ENV in src/lib/useTariffs.ts, gym29Env wie GYM29_ENV in src/lib/gym29Env.ts) gibt die Seite hinein.
 * Regeln, wie bisher direkt in VorOrt.tsx:
 * - Bisherige Liste: Angebote mit Terms, ohne Starter und Kraftwerk, ohne beendete Aktionen (ended), ohne die Angebote der Tarifleiter
 *   (ladderBundleIds in src/lib/tariffs.ts) und ohne GYM 29 (gym29BundleIds in src/lib/gym29.ts: das Angebot aus VITE_BUNDLE_GYM29_1M und
 *   jedes mit dem Namen GYM 29, Auftrag vom 15.12.2026, nur online auf /gym29, nie am iPad). Reihenfolge: Black Week, dann ORDER,
 *   dann der Rest.
 * - Ab 1.12.2026 (tarifeOn): die buchbaren Tarife GYM und SKILL, dazu START 39 aus der bisherigen Liste, solange es läuft (sonst fehlt es
 *   dort schon). Ist kein Tarif buchbar, bleibt die bisherige Liste, damit der Tresen weiter verkaufen kann.
 */
import type { RateBundle } from "./magicline.ts";
import { ladderBundleIds, resolveTariffs, type ResolvedTariff, type ResolvedTerm } from "./tariffs.ts";
import { gym29BundleIds } from "./gym29.ts";
import { START39, isStart39Offer } from "./campaigns.ts";

const ORDER = ["START 39", "BACK 39", "SKILL Mitgliedschaft", "SKILL Unlimited"];
const HIDDEN = /starter|kraftwerk/i;

export interface PosChoiceOptions {
  /** VITE_BUNDLE_* der Tarife (BUNDLE_ENV) */
  bundleEnv: Record<string, string | undefined>;
  /** VITE_BUNDLE_GYM29_1M (GYM29_ENV) */
  gym29Env: unknown;
  /** Tarifleiter aktiv (tarifeActive(campaignToday()) aus src/config/offers.ts und src/lib/datum.ts) */
  tarifeOn: boolean;
  /** Befristete Aktion vorbei (Black Week, START 39, BACK 39), zum Zeitpunkt des Aufrufs */
  ended: (b: RateBundle) => boolean;
  /** Angebot der Black Week, steht in der bisherigen Liste vorn */
  isBW: (b: RateBundle) => boolean;
}
export interface PosChoice {
  /** Buchbare Tarife mit ihrem Haupt-Term, Reihenfolge wie resolveTariffs */
  tariffs: { tariff: ResolvedTariff; main: ResolvedTerm }[];
  /** Angebote aus Magicline: bei den Tarifen nur START 39 (solange es läuft), sonst die bisherige Liste */
  bundles: RateBundle[];
}

export function posChoice(bundles: RateBundle[], o: PosChoiceOptions): PosChoice {
  const resolved = resolveTariffs(bundles, o.bundleEnv);
  /* Angebote der Tarifleiter (aufgelöst, eingetragene IDs, genauer Tarifname) nie in der bisherigen Liste: vor dem 1.12. ändert sich am iPad
     nichts, ab 1.12. gibt es sie nur als Tarif mit eigenen Texten und monatlicher Abrechnung, auch nicht im Rückfall */
  const ladder = ladderBundleIds(bundles, o.bundleEnv, resolved);
  /* GYM 29 nur online (/gym29), nie am iPad, auch nicht im Rückfall */
  const gym29 = gym29BundleIds(bundles, o.gym29Env);
  const visible = bundles.filter(b => b.terms?.length && !HIDDEN.test(b.name) && !o.ended(b) && !ladder.has(b.id) && !gym29.has(b.id));
  if (o.tarifeOn) {
    const tariffs = resolved.flatMap(t => (t.available && t.main ? [{ tariff: t, main: t.main }] : []));
    if (tariffs.length) {
      const s39 = visible.find(b => b.id === START39.rateBundleId) ?? visible.find(b => isStart39Offer(b));
      return { tariffs, bundles: s39 ? [s39] : [] };
    }
  }
  const known = ORDER.map(n => visible.find(b => b.name.toLowerCase() === n.toLowerCase())).filter((b): b is RateBundle => !!b);
  const rest = visible.filter(b => !known.includes(b) && !o.isBW(b));
  return { tariffs: [], bundles: [...visible.filter(o.isBW), ...known, ...rest] };
}
