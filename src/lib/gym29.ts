/*
 * GYM 29: Werbeangebot auf /gym29, einziges Ziel der bezahlten Anzeigen (Auftrag 15.12.2026, Abschnitt B). Nicht verlinkt, noindex.
 * Eigenes Magicline-Angebot auf dem Tarif ONLY GYM, Laufzeit 1 Monat, Abrechnung alle 4 Wochen (Entscheidung Boris 17.12.2026).
 * Die ID kommt nur über die Netlify-Variable VITE_BUNDLE_GYM29_1M ("Angebot" oder "Angebot:Term", wie die anderen VITE_BUNDLE_*).
 * Ohne ID oder ohne gültigen Preis im rate-bundle gibt es die Seite nicht: /gym29 leitet auf /mitgliedschaft. Nie ein Platzhalterpreis.
 * Preis, Rhythmus ("alle 4 Wochen" oder "im Monat") und Kündigungsfrist kommen aus dem rate-bundle, nicht aus dem Code.
 * Rein: ohne React, ohne import.meta.env. Test: npm run test:tarife.
 */
import type { RateBundle, RateBundleTerm } from "./magicline.ts";
import { parseMagiclineRef } from "../config/offers.ts";
import { hasMonths, termFee } from "./tariffs.ts";
import { periodText } from "./tariffText.ts";

/** Angebot GYM 29 in Magicline (angelegt 17.12.2026, geprüft im rate-bundle am 20.12.2026): Angebot 1216224920, Laufzeit 1216224930,
 *  1 Monat, 29 € alle 4 Wochen, keine Aufnahmegebühr. Die Nummern sind öffentlich (rate-bundle ohne Schlüssel). Gilt, solange die
 *  Netlify-Variable leer ist. Eine gesetzte Variable geht vor. Preis und Rhythmus kommen weiter nur aus dem rate-bundle. */
export const GYM29_DEFAULT_REF = "1216224920:1216224930";
export const GYM29 = { offer: "GYM 29", path: "/gym29", successPath: "/gym29/danke", env: "VITE_BUNDLE_GYM29_1M", seats: 500 } as const;

export interface Gym29Offer { bundle: RateBundle; term: RateBundleTerm; price: number; /** "alle 4 Wochen" oder "im Monat" */ every: string; fee: number }

/** Kampagnenvideo zum Neujahrsangebot (Boris 28.12.2026), ohne Ton, 14 Sekunden. Preis und Rhythmus stehen fest im Bild ("START FOR 29€.",
 *  "Abrechnung: 29 € je 4 Wochen."). Darum zeigt die Seite es nur, solange Magicline genau diesen Preis und Rhythmus liefert (gym29VideoFits),
 *  sonst am Rechner ein Foto, am Handy keinen Videoabschnitt. */
export const GYM29_VIDEO = { price: 29, every: "alle 4 Wochen", src: "/video/gym29-start.mp4", poster: "/video/gym29-start-poster.webp", width: 886, height: 1600,
  label: "Kampagnenvideo ohne Ton: Neues Jahr, Start für 29 € alle 4 Wochen, monatlich kündbar, mit 3D Körperscan und Trainingsplan zum Start" } as const;
export const gym29VideoFits = (o: Pick<Gym29Offer, "price" | "every"> | null | undefined) => !!o && o.price === GYM29_VIDEO.price && o.every === GYM29_VIDEO.every;

/** Rhythmus der Abbuchung als Wort, nur für 4 Wochen und 1 Monat. Alles andere ergibt leer (dann kein Angebot). */
export function everyText(t: Pick<RateBundleTerm, "paymentFrequencyValue" | "paymentFrequencyUnit">): string {
  const v = Number(t.paymentFrequencyValue), u = String(t.paymentFrequencyUnit ?? "").trim().toUpperCase();
  return v === 4 && u === "WEEK" ? "alle 4 Wochen" : v === 1 && u === "MONTH" ? "im Monat" : "";
}

/** Kündigungsfrist in Worten, nur aus Magicline: "1 Monat zum Ende der Laufzeit" (TERM) oder "1 Monat ab Eingang der Kündigung" (RECEIPT_DATE).
 *  Unbekannte Regel: nur die Frist. Keine Frist: leer, dann steht auf der Seite nichts dazu. Stellt Boris die Regel in Magicline um, ändert sich
 *  der Text auf /gym29 von selbst. */
export function gym29Cancel(t: Pick<RateBundleTerm, "cancellationPeriod" | "cancellationPeriodUnit" | "cancelationStrategy"> | null | undefined): string {
  const period = t ? periodText(t.cancellationPeriod, t.cancellationPeriodUnit) : "";
  if (!period) return "";
  const rule = String(t?.cancelationStrategy ?? "").trim().toUpperCase();
  return rule === "TERM" ? `${period} zum Ende der Laufzeit` : rule === "RECEIPT_DATE" ? `${period} ab Eingang der Kündigung` : period;
}

/** Angebot GYM 29 im rate-bundle. null ohne ID, ohne Angebot, ohne Laufzeit 1 Monat, ohne Preis über 0 oder mit unbekanntem Rhythmus. */
export function resolveGym29(bundles: RateBundle[] | null | undefined, envValue: string | undefined): Gym29Offer | null {
  const ref = parseMagiclineRef(envValue);
  if (!ref.bundleId || !Array.isArray(bundles)) return null;
  const bundle = bundles.find(b => b.id === ref.bundleId);
  const terms = Array.isArray(bundle?.terms) ? bundle!.terms : [];
  const term = ref.termId ? terms.find(t => t.id === ref.termId) : terms.find(t => hasMonths(t, 1));
  if (!bundle || !term || !hasMonths(term, 1)) return null;
  const price = Number(term.price), every = everyText(term);
  if (!Number.isFinite(price) || price <= 0 || !every) return null;
  return { bundle, term, price, every, fee: termFee(term) };
}
/** Ist eine ID eingetragen? Ohne sie leitet /gym29 sofort um, auch im Prerender. */
export const gym29Configured = (envValue: string | undefined) => !!parseMagiclineRef(envValue).bundleId;
