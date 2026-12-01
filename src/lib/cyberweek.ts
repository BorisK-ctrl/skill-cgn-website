/*
 * Cyber Week 2026 (Entscheidung Boris 30.11.2026): GYM Only, gleiches Magicline-Angebot wie die Black Week, nur neu verpackt.
 * Abschluss Di 1.12.2026 00:00 bis So 6.12.2026 23:59 Berliner Zeit, danach automatisch weg (src/lib/zeitplan.ts, netlify/edge-functions/zeitweiche.ts).
 * Magicline: Vertragsangebot 1215762330 "BLACK WEEK ONLY GYM 29", Laufzeit-Term 1215762340, nur SEPA, Vertragsstart am Abschlusstag.
 * Preis und Abrechnungsrhythmus kommen IMMER live aus dem rate-bundle (term.price, term.paymentFrequencyValue/-Unit).
 * Stand 18.11.2026 laut GET rate-bundle: 29,00 € mit paymentFrequency 4 WEEK, also "alle 4 Wochen", keine flatFees.
 * Die Werte in CYBER_WEEK.price und FALLBACK_FREQ gelten nur, solange das rate-bundle noch lädt (Prerender, erster Render).
 */
import { useEffect, useState } from "react";
import type { RateBundle, RateBundleTerm } from "./magicline";
import { fmtPrice } from "./useRateBundles";
/* Ende 6.12.2026 23:59:59 Berliner Zeit */
export const CYBER_WEEK_START_AT = Date.parse("2026-12-01T00:00:00+01:00");
export const CYBER_WEEK_OFF_AT = Date.parse("2026-12-07T00:00:00+01:00");
export const CYBER_WEEK_ENDS_AT = CYBER_WEEK_OFF_AT - 1000;
export const cyberWeekActive = (now = Date.now()) => now >= CYBER_WEEK_START_AT && now < CYBER_WEEK_OFF_AT;

export const CYBER_WEEK = { offer: "CYBER WEEK 29", pixelName: "Cyber Week", rateBundleId: 1215762330, termId: 1215762340, price: 29, end: "2026-12-06", endLabel: "6.12.2026", endShort: "6.12." } as const;

/*
 * VIDEO: Boris 1.12.2026, Feed-Video 4:5 mit eingebrannter Grafik, 720x900 (public/video/cyberweek-boris.mp4, Standbild als WEBP daneben).
 * Ist src leer, gibt es kein Video: Startseite und /cyberweek zeigen dann CYBER_WEEK_PHOTO (GYM Only, also kein Coaching-Bild). Nie das
 * Black-Week-Video als Ersatz, es zeigt groß "Black Week Deal" und Boris sagt "Black Week" (Prüfung 1.12.2026).
 */
export const CYBERWEEK_VIDEO: { src: string; poster: string; aspect?: "4/5" } = { src: "/video/cyberweek-boris.mp4", poster: "/video/cyberweek-boris-poster.webp", aspect: "4/5" };
/** Cyber-Week-Video oder null, solange es keins gibt. Kein Black-Week-Video oder -Standbild als Ersatz, das zeigt "Black Week". */
export const cyberWeekVideo = (): { src: string; poster: string; aspect?: "4/5" } | null => (CYBERWEEK_VIDEO.src ? { src: CYBERWEEK_VIDEO.src, poster: CYBERWEEK_VIDEO.poster, aspect: CYBERWEEK_VIDEO.aspect } : null);
/** Foto statt Video, solange es kein Cyber-Week-Video gibt (1086x1358) */
export const CYBER_WEEK_PHOTO = { src: "/img/gym/hero-racks-freihanteln.webp", alt: "Freihantelbereich und Racks im SKILL CGN Fitnessstudio Köln" } as const;

/** Abrechnungsrhythmus so, wie das rate-bundle ihn liefert. Ohne Term (lädt noch): Stand 18.11.2026, 4 WEEK. */
const FALLBACK_FREQ = { value: 4, unit: "WEEK" };
export function cyberBilling(term: Pick<RateBundleTerm, "paymentFrequencyValue" | "paymentFrequencyUnit"> | null) {
  const value = term?.paymentFrequencyValue ?? FALLBACK_FREQ.value, unit = term?.paymentFrequencyUnit ?? FALLBACK_FREQ.unit;
  const monthly = value === 1 && unit === "MONTH";
  const per = monthly ? "im Monat" : unit === "WEEK" ? `alle ${value} Wochen` : unit === "MONTH" ? `alle ${value} Monate` : `alle ${value} ${unit}`;
  /* SEPA-Satz vor der Unterschrift (StartCheckout billing) */
  const sepa = monthly ? "monatlich" : unit === "WEEK" && value === 4 ? "alle vier Wochen" : per;
  /* schema.org UnitPriceSpecification */
  const iso = unit === "WEEK" ? `P${value}W` : unit === "MONTH" ? `P${value}M` : undefined;
  return { monthly, per, sepa, iso, weeks4: unit === "WEEK" && value === 4 };
}

/** Bundle und Term der Cyber Week aus dem rate-bundle, mit Preis und Rhythmus. */
export function cyberOffer(bundles: RateBundle[] | null) {
  const bundle = bundles?.find(b => b.id === CYBER_WEEK.rateBundleId) ?? null;
  const term = bundle?.terms?.find(t => t.id === CYBER_WEEK.termId) ?? bundle?.terms?.[0] ?? null;
  return { bundle, term, price: fmtPrice(term?.price ?? CYBER_WEEK.price), billing: cyberBilling(term), missing: !!bundles && !bundle };
}

/** Millisekunden bis Cyber-Week-Ende (6.12.2026 23:59:59) nach Serverzeit (Date-Header), Gerätezeit nur als Ersatz.
 *  null bis nach dem Mount (Prerender ohne Timer), dann alle tickMs neu. */
export function useCyberWeekMsLeft(tickMs = 1000): number | null {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    let offset = 0, timer = 0, on = true;
    const tick = () => { if (on) setLeft(CYBER_WEEK_ENDS_AT - (Date.now() + offset)); };
    tick();
    fetch("/", { method: "HEAD", cache: "no-store" }).then(r => { const d = Date.parse(r.headers.get("date") || ""); if (d && Math.abs(d - Date.now()) > 5000) offset = d - Date.now(); }).catch(() => {}).finally(() => { tick(); timer = window.setInterval(tick, tickMs); });
    return () => { on = false; window.clearInterval(timer); };
  }, [tickMs]);
  return left;
}
/** Zerlegt die Restzeit in Tage, Stunden, Minuten, Sekunden. */
export function splitLeft(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor(s / 3600) % 24, m: Math.floor(s / 60) % 60, s: s % 60, lastDay: s < 86400 };
}
export function cyberCountdownLabel(ms: number): string {
  if (ms <= 0) return "";
  const { d, h, lastDay } = splitLeft(ms);
  if (lastDay) return "Cyber Week endet heute um 23:59";
  return `Cyber Week endet in ${d} ${d === 1 ? "Tag" : "Tagen"}${h ? ` ${h} Std` : ""}`;
}
