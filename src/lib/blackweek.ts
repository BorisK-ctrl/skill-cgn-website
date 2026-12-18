/*
 * Black Week 2026: Gym Only für 29 € alle 4 Wochen, Abschluss 18. bis 30.11.2026, nur SEPA, Start sofort oder bis 8 Wochen später.
 * Magicline (gelesen am 18.11.2026 aus GET rate-bundle): Vertragsangebot 1215762330 "BLACK WEEK ONLY GYM 29", Laufzeit-Term 1215762340
 * (1 Monat, 29,00 € alle 4 Wochen, Verlängerung je 1 Monat, Kündigungsfrist 1 Monat), allowedPaymentChoices DIRECT_DEBIT, keine flatFees.
 * Ab 1.12. verschwinden Startseiten-Balken und Preishinweis von allein; taucht das Angebot im rate-bundle nicht mehr auf, zeigt /blackweek "beendet".
 * Datum aus src/lib/datum.ts (in Vorschauen auch ?datum=), START 39 und BACK 39 enden am selben Tag (src/lib/campaigns.ts).
 */
import { useEffect, useState } from "react";
import { campaignToday, previewShiftMs, daysLeftText } from "./datum";
import { start39Active } from "./campaigns";
import { tarifeActive, tariffByKey, tariffPath } from "@/config/offers";
import { useCampaignToday } from "./useCampaigns";
import { CHALLENGE, challengeBuyable } from "@/config/challenge";

export const BLACK_WEEK = { offer: "BLACK WEEK 29", pixelName: "ONLY GYM 29", rateBundleId: 1215762330, termId: 1215762340, price: 29, end: "2026-11-30", afterPrice: 34 } as const;
export const blackWeekActive = (today = campaignToday()) => today <= BLACK_WEEK.end;

/** true bis einschließlich 30.11.2026. */
export function useBlackWeekActive(): boolean {
  /* Startwert aus dem Datum (Prerender: Build-Datum, Browser: heute), damit nach dem 30.11. nichts kurz aufblitzt.
     Prüfung nach dem Mount, danach jede Minute und bei Rückkehr in den Tab (src/lib/useCampaigns.ts). */
  return blackWeekActive(useCampaignToday());
}

/* Die Website wirbt immer nur für ein Angebot (Boris, 18.11.2026): bis 30.11. Black Week, danach START 39, solange es läuft (src/lib/campaigns.ts).
   START 39 endet ebenfalls am 30.11.2026 (Boris, 28.11.2026), ab 1.12. ist das Probetraining das einzige beworbene Angebot, bis die neuen Tarife kommen.
   Genutzt von Startseiten-Banner, Hero-Knopf, fester Leiste mobil, dem gelben Knopf in der Navigation, Shop und 404-Seite.
   line ist die Preiszeile unter dem Hero-Knopf, leer = keine Zeile (Probetraining).
   Ab 1.12.2026 (Tarifleiter, src/config/offers.ts) wird nur SKILL beworben, mit Name und Satz, ohne Preis im Text, Ziel ist das
   SKILL-Formular. Das ersetzt den Rückfall auf das Probetraining. START 39 steht dann, solange es läuft, nur noch als Hinweis unter den
   Karten, im Menü und auf /start39 selbst. */
export interface Promo { key: "blackweek" | "start39" | "probetraining" | "skill" | "weihnachten" | "challenge"; path: string; formPath: string; label: string; banner: string; cta: string; line: string; sticky: string; nav: string; ends?: string }
const START39_PROMO: Promo = { key: "start39", path: "/start39", formPath: "/start39#formular", label: "START 39:", banner: "39 € je 4 Wochen · monatlich kündbar · keine Aufnahmegebühr", cta: "START 39 sichern",
  line: "39 € je 4 Wochen · monatlich kündbar · keine Aufnahmegebühr · nur Neukunden", sticky: "START 39 sichern · 39 € alle vier Wochen", nav: "START 39" };
const BLACKWEEK_PROMO: Promo = { key: "blackweek", path: "/blackweek", formPath: "/blackweek#formular", label: "Black Week:", banner: "Gym Only 29\u00a0€ alle 4 Wochen", cta: "Gym Only 29\u00a0€ sichern",
  line: "29\u00a0€ alle 4 Wochen · monatlich kündbar", sticky: "Black Week · Gym Only 29\u00a0€ sichern", nav: "Black Week", ends: BLACK_WEEK.end };
/* Texte wie auf /probetraining (src/pages/Probetraining.tsx: "Kostenlos und unverbindlich", "30 Minuten mit Coach, 3D Körperscan inklusive"), ohne Preiszeile */
const PROBETRAINING_PROMO: Promo = { key: "probetraining", path: "/probetraining", formPath: "/probetraining#buchen", label: "Kostenloses Probetraining.", banner: "30 Minuten mit Coach, 3D Körperscan inklusive.",
  cta: "Kostenloses Probetraining", line: "", sticky: "Kostenloses Probetraining", nav: "Probetraining buchen" };
/* SKILL ab 1.12.2026: Name und Satz aus src/config/offers.ts, Link auf das SKILL-Formular. Gibt es SKILL in Magicline (noch) nicht,
   zeigt das Formular den Hinweis mit dem Weg zum Probetraining (src/components/TariffCards.tsx TariffFallback). */
const SKILL = tariffByKey("skill");
const SKILL_PROMO: Promo = { key: "skill", path: tariffPath("skill"), formPath: tariffPath("skill"), label: `${SKILL.name}.`, banner: SKILL.claim,
  cta: `Mit ${SKILL.name} starten`, line: `${SKILL.name}. ${SKILL.claim}`, sticky: `Mit ${SKILL.name} starten`, nav: SKILL.name };
/* Weihnachtsgutschein 7. bis 24.12.2026 (Weihnachtsplan: "Werbung nur für den Gutschein", Boris 6.12.: nur 39 €). Banner, Knopf und feste Leiste
   führen auf /weihnachten. Der Verkauf selbst endet am 24.12. um 12 Uhr (src/lib/weihnachten.ts), die Seite sagt das danach selbst. */
export const XMAS_DAYS = { start: "2026-12-06", end: "2026-12-24" } as const;
export const xmasDay = (today = campaignToday()) => today >= XMAS_DAYS.start && today <= XMAS_DAYS.end;
export const useXmasDay = () => xmasDay(useCampaignToday());
const WEIHNACHTEN_PROMO: Promo = { key: "weihnachten", path: "/weihnachten", formPath: "/weihnachten", label: "Weihnachtsgutschein:", banner: "3 Kurse und Körperscan verschenken, 39\u00a0€",
  cta: "Gutschein verschenken", line: "39\u00a0€, mit Namen und Widmung, bis 24.12., 12 Uhr", sticky: "Weihnachtsgutschein verschenken", nav: "Gutschein", ends: XMAS_DAYS.end };
/* Six Week Challenge (src/config/challenge.ts): vom Tag nach der Weihnachtswerbung bis zum Anmeldeschluss das eine beworbene Angebot,
   solange sie buchbar ist (nicht ausgebucht). Ziel überall die Seite /challenge, dort steht die feste Leiste mit dem Kaufknopf
   (src/components/MobileContactBar.tsx). Ohne Preis der Teilnahme im Banner, der steht auf der Seite mit allen Angaben. */
/* Phase B (nach dem Ende der Gutschein-Werbung bis zum Anmeldeschluss): Die Frist steht am Ende, damit die Tage direkt an der Anmeldung
   stehen ("Anmeldung bis Do 31.12., noch 6 Tage"). Ohne Mittelpunkt, Kommas statt " · " (Regeln für Website-Texte). */
const CHALLENGE_PROMO: Promo = { key: "challenge", path: "/challenge", formPath: "/challenge", label: "Six Week Challenge.", banner: `${CHALLENGE.prizes[0].replace(" ", "\u00a0")} für Platz\u00a01. Anmeldung bis ${CHALLENGE.signupShort}`,
  cta: "Zur Six Week Challenge", line: `${CHALLENGE.range}, ${CHALLENGE.seats} Plätze, Anmeldung bis ${CHALLENGE.signupShort}`, sticky: "Zur Six Week Challenge", nav: "Challenge", ends: CHALLENGE.signupEnd };
export const challengePromoDay = (today = campaignToday()) => today > XMAS_DAYS.end && challengeBuyable(today);
/** Name der Werbung in Klick-Ereignissen (cta_<name>_hero, _sticky, _banner, _gym, _footer). In Phase B "challenge_promo", damit die Werbung
 *  der Startseite und der allgemeinen Leiste nicht dieselben Namen sendet wie die Kaufknöpfe auf /challenge (cta_challenge_hero,
 *  cta_challenge_sticky). Ereignisse gehen je Name nur einmal je Sitzung raus, gleiche Namen hätten den Kauf-Klick verschluckt. */
export const promoCtaKey = (p: Promo) => (p.key === "challenge" ? "challenge_promo" : p.key);
export function usePromo(): Promo {
  const today = useCampaignToday();
  return xmasDay(today) ? WEIHNACHTEN_PROMO : challengePromoDay(today) ? CHALLENGE_PROMO : blackWeekActive(today) ? BLACKWEEK_PROMO : tarifeActive(today) ? SKILL_PROMO : start39Active(today) ? START39_PROMO : PROBETRAINING_PROMO;
}

/** Reguläres Gym Only (Magicline 1215471120, Term 1215471130): 34 € alle 4 Wochen, 3 Monate Mindestlaufzeit, keine Aufnahmegebühr.
 *  Kein Streichpreis (Review Issue #1): Gym Only 34 € wurde nie öffentlich angeboten, ein Vergleich wäre nach § 5 UWG angreifbar.
 *  Seit 19.11.2026 (Boris) auch kein Hinweis "Nach der Black Week 34 €" mehr: anderer Tarif (3 Monate, Getränke und Handtuch als Comfort Paket extra). */
export const ONLY_GYM_REGULAR = { rateBundleId: 1215471120, price: 34 } as const;
/** Live-Preise aus dem rate-bundle, Fallback die Listenpreise. */
export function blackWeekPrices(bundles: { id: number; terms?: { price: number }[] }[] | null) {
  const of = (id: number, fb: number) => bundles?.find(b => b.id === id)?.terms?.[0]?.price ?? fb;
  return { now: of(BLACK_WEEK.rateBundleId, BLACK_WEEK.price), was: of(ONLY_GYM_REGULAR.rateBundleId, ONLY_GYM_REGULAR.price) };
}

/** "noch 12 Tage", "nur noch heute" bis zum Enddatum (Berliner Datum). Erst nach dem Mount, damit Prerender und Client übereinstimmen.
 *  Rechnet beim Tageswechsel neu (useCampaignToday) und wird leer, wenn das Angebot kein Ende mehr hat: schaltet ein offener Tab nach
 *  Mitternacht auf das Probetraining um, bleibt kein "nur noch heute" stehen. */
export function useDaysLeft(end?: string): string {
  const [txt, setTxt] = useState("");
  const today = useCampaignToday();
  useEffect(() => {
    if (!end) { setTxt(""); return; }
    setTxt(daysLeftText(end, today));
  }, [end, today]);
  return txt;
}

/** Einziger Ort, an dem der reguläre Preis vorkommt, überall gleich (kein Streichpreis). */
export const afterText = (was: number | string) => `Nach der Black Week kostet Gym Only ${was}\u00a0€ alle 4 Wochen mit 3 Monaten Laufzeit.`;

/* Countdown /blackweek (Issue #1): Ziel 30.11.2026 23:59:59 Berliner Zeit (MEZ = UTC+1). Zeitbasis ist der Server (Date-Header einer
   HEAD-Anfrage), die Gerätezeit nur als Ersatz. Erster Render ohne Timer (Prerender), dann jede Minute neu. Nach Ablauf: ended = true.
   Vorschau-Datum (src/lib/datum.ts): die Uhr läuft um die Tage bis ?datum= vor, ohne Vorschau ändert sich nichts. */
export const BLACK_WEEK_ENDS_AT = Date.parse("2026-11-30T23:59:59+01:00");
/* Ein Ende für alles (Boris 26.11.2026): Timer, Text und Startseiten-Banner zählen bis zum echten Angebotsende 30.11. 23:59, wie Badge und
   "Abschluss bis 30.11.2026". Vorher zählte der Timer bis Black Friday 27.11. ("Black Week endet in 1 Tag"), obwohl der Deal bis 30.11. lief:
   ein Ende, das keins ist, widerspricht der Seite und ist als künstliche Verknappung abmahnfähig (§ 5 UWG, Anhang Nr. 7).
   Am letzten Tag (Montag 30.11. = Cyber Monday) heißt es "letzte Chance bis heute 23:59". */
const DAY = 86400000;
export function countdownLabel(msLeftOffer: number): string {
  if (msLeftOffer <= 0) return "";
  if (msLeftOffer < DAY) return "Cyber Monday · letzte Chance, endet heute um 23:59";
  const h = Math.floor(msLeftOffer / 3600000), d = Math.floor(h / 24), rest = h % 24;
  return `Black Week Deal endet in ${d} ${d === 1 ? "Tag" : "Tagen"}${rest ? ` ${rest} Std` : ""}`;
}
/** Millisekunden bis Black-Week-Ende nach Serverzeit (null bis nach dem Mount bzw. bis die Serverzeit da ist), tickt alle tickMs. */
export function useBlackWeekMsLeft(tickMs = 60000): number | null {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    let offset = 0, timer = 0, on = true;
    const tick = () => { if (on) setLeft(BLACK_WEEK_ENDS_AT - (Date.now() + offset + previewShiftMs())); };
    fetch("/", { method: "HEAD", cache: "no-store" }).then(r => { const d = Date.parse(r.headers.get("date") || ""); if (d) offset = d - Date.now(); }).catch(() => {}).finally(() => { tick(); timer = window.setInterval(tick, tickMs); });
    return () => { on = false; window.clearInterval(timer); };
  }, [tickMs]);
  return left;
}
export function useBlackWeekCountdown(): { label: string; ended: boolean } {
  const left = useBlackWeekMsLeft();
  return { label: left == null ? "" : countdownLabel(left), ended: left != null && left <= 0 };
}
