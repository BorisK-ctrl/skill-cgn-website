/*
 * Black Week 2026: Gym Only für 29 € alle 4 Wochen, Abschluss 18. bis 30.11.2026, nur SEPA, Vertragsstart am Abschlusstag.
 * Magicline (gelesen am 18.11.2026 aus GET rate-bundle): Vertragsangebot 1215762330 "BLACK WEEK ONLY GYM 29", Laufzeit-Term 1215762340
 * (1 Monat, 29,00 € alle 4 Wochen, Verlängerung je 1 Monat, Kündigungsfrist 1 Monat), allowedPaymentChoices DIRECT_DEBIT, keine flatFees.
 * Ab 1.12.2026 00:00 leiten /blackweek, /onlygym29 und /blackmonth auf /mitgliedschaft (src/lib/zeitplan.ts, netlify/edge-functions/zeitweiche.ts).
 * Diese Datei bleibt nur für die Seite selbst bis 30.11. und für /blackweek/danke (laufende Bestellungen).
 */
import { useEffect, useState } from "react";
import { berlinToday } from "./blackmonth";
import { useCyberWeekActive } from "./zeitplan";

export const BLACK_WEEK = { offer: "BLACK WEEK 29", pixelName: "ONLY GYM 29", rateBundleId: 1215762330, termId: 1215762340, price: 29, end: "2026-11-30", afterPrice: 34 } as const;
export const blackWeekActive = (today = berlinToday()) => today <= BLACK_WEEK.end;

/** true bis einschließlich 30.11.2026. */
export function useBlackWeekActive(): boolean {
  /* Startwert aus dem Datum (Prerender: Build-Datum, Browser: heute), damit nach dem 30.11. nichts kurz aufblitzt */
  const [active, setActive] = useState(() => blackWeekActive());
  useEffect(() => { setActive(blackWeekActive()); }, []);
  return active;
}

/* Die Website wirbt immer nur für ein Angebot. Ab 1.12.2026 (Tarife 2027): SKILL. Black Week und START 39 laufen nicht mehr über Banner, Menüknopf und feste Leiste.
   Genutzt von Startseite, Navigation, fester Leiste mobil und Shop. Preise stehen hier nicht, die Startseite zeigt sie live aus dem rate-bundle.
   Cyber Week 1. bis 6.12.2026 (Boris 30.11.): Menüknopf, feste Leiste mobil, Shop und 404 werben für /cyberweek. Ohne Preis im Text, der steht live auf der Seite.
   Der Hero der Startseite bleibt SKILL (SKILL_PROMO), dort kommt die Cyber Week als Balken und Hinweis dazu. Ab 7.12. automatisch wieder SKILL. */
export interface Promo { key: "skill" | "cyberweek"; path: string; formPath: string; label: string; banner: string; cta: string; sticky: string; nav: string }
export const SKILL_PROMO: Promo = { key: "skill", path: "/mitgliedschaft", formPath: "/mitgliedschaft/skill", label: "SKILL.", banner: "Wir messen deinen Fortschritt. Monatlich kündbar, keine Aufnahmegebühr", cta: "SKILL starten",
  sticky: "SKILL starten", nav: "SKILL starten" };
const CYBER_PROMO: Promo = { key: "cyberweek", path: "/cyberweek", formPath: "/cyberweek#formular", label: "Cyber Week:", banner: "GYM Only", cta: "Cyber Week sichern",
  sticky: "Cyber Week · GYM Only sichern", nav: "Cyber Week" };
export function usePromo(): Promo { return useCyberWeekActive() ? CYBER_PROMO : SKILL_PROMO; }

/** Reguläres Gym Only (Magicline 1215471120, Term 1215471130): 34 € alle 4 Wochen, 3 Monate Mindestlaufzeit, keine Aufnahmegebühr.
 *  Kein Streichpreis (Review Issue #1): Gym Only 34 € wurde nie öffentlich angeboten, ein Vergleich wäre nach § 5 UWG angreifbar.
 *  Seit 19.11.2026 (Boris) auch kein Hinweis "Nach der Black Week 34 €" mehr: anderer Tarif (3 Monate, Getränke und Handtuch als Comfort Paket extra). */
export const ONLY_GYM_REGULAR = { rateBundleId: 1215471120, price: 34 } as const;
/** Live-Preise aus dem rate-bundle, Fallback die Listenpreise. */
export function blackWeekPrices(bundles: { id: number; terms?: { price: number }[] }[] | null) {
  const of = (id: number, fb: number) => bundles?.find(b => b.id === id)?.terms?.[0]?.price ?? fb;
  return { now: of(BLACK_WEEK.rateBundleId, BLACK_WEEK.price), was: of(ONLY_GYM_REGULAR.rateBundleId, ONLY_GYM_REGULAR.price) };
}

/** "noch 12 Tage", "nur noch heute" bis zum Enddatum (Berliner Datum). Erst nach dem Mount, damit Prerender und Client übereinstimmen. */
export function useDaysLeft(end?: string): string {
  const [txt, setTxt] = useState("");
  useEffect(() => {
    if (!end) return;
    const days = Math.round((Date.parse(end + "T12:00:00Z") - Date.parse(berlinToday() + "T12:00:00Z")) / 86400000);
    setTxt(days > 1 ? `noch ${days} Tage` : days === 1 ? "nur noch bis morgen" : days === 0 ? "nur noch heute" : "");
  }, [end]);
  return txt;
}

/** Einziger Ort, an dem der reguläre Preis vorkommt, überall gleich (kein Streichpreis). */
export const afterText = (was: number | string) => `Nach der Black Week kostet Gym Only ${was}\u00a0€ alle 4 Wochen mit 3 Monaten Laufzeit.`;

/* Countdown /blackweek (Issue #1): Ziel 30.11.2026 23:59:59 Berliner Zeit (MEZ = UTC+1). Zeitbasis ist der Server (Date-Header einer
   HEAD-Anfrage), die Gerätezeit nur als Ersatz. Erster Render ohne Timer (Prerender), dann jede Minute neu. Nach Ablauf: ended = true. */
export const BLACK_WEEK_ENDS_AT = Date.parse("2026-11-30T23:59:59+01:00");
/* Timer nach der offiziellen Black Week (Boris, 18.11.2026): bis Black Friday 27.11.2026 23:59 "Black Week endet in".
   Das Angebot selbst läuft in Magicline bis 30.11. Damit der Timer nie ein falsches Ende zeigt (§ 5 UWG), zählt er
   danach als "Cyber Monday · letzte Chance" bis zum echten Angebotsende 30.11. 23:59 weiter. */
export const BLACK_FRIDAY_ENDS_AT = Date.parse("2026-11-27T23:59:59+01:00");
export const BLACK_FRIDAY_DATE = "2026-11-27";
/** Aus der Restzeit bis Angebotsende: welche Phase, wie viel Zeit in dieser Phase. */
export function timerPhase(msLeftOffer: number): { phase: "blackweek" | "cyber"; left: number } {
  const toFriday = msLeftOffer - (BLACK_WEEK_ENDS_AT - BLACK_FRIDAY_ENDS_AT);
  return toFriday > 0 ? { phase: "blackweek", left: toFriday } : { phase: "cyber", left: msLeftOffer };
}
export function countdownLabel(msLeftOffer: number): string {
  if (msLeftOffer <= 0) return "";
  const { phase, left } = timerPhase(msLeftOffer);
  const pre = phase === "blackweek" ? "Black Week endet" : "Cyber Monday · letzte Chance, endet";
  const h = Math.floor(left / 3600000);
  if (h < 24) return `${pre} heute um 23:59`;
  const d = Math.floor(h / 24), rest = h % 24;
  return `${pre} in ${d} ${d === 1 ? "Tag" : "Tagen"}${rest ? ` ${rest} Std` : ""}`;
}
/** Millisekunden bis Black-Week-Ende nach Serverzeit (null bis nach dem Mount bzw. bis die Serverzeit da ist), tickt alle tickMs. */
export function useBlackWeekMsLeft(tickMs = 60000): number | null {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    let offset = 0, timer = 0, on = true;
    const tick = () => { if (on) setLeft(BLACK_WEEK_ENDS_AT - (Date.now() + offset)); };
    fetch("/", { method: "HEAD", cache: "no-store" }).then(r => { const d = Date.parse(r.headers.get("date") || ""); if (d) offset = d - Date.now(); }).catch(() => {}).finally(() => { tick(); timer = window.setInterval(tick, tickMs); });
    return () => { on = false; window.clearInterval(timer); };
  }, [tickMs]);
  return left;
}
export function useBlackWeekCountdown(): { label: string; ended: boolean } {
  const left = useBlackWeekMsLeft();
  return { label: left == null ? "" : countdownLabel(left), ended: left != null && left <= 0 };
}
