/*
 * Datumsschalter der Aktionen als React-Zustand (Black Week in src/lib/blackweek.ts, START 39 und BACK 39 in src/lib/campaigns.ts).
 * Muster wie bisher bei useBlackWeekActive: Startwert sofort aus dem Datum (Prerender: Build-Datum, Browser: heute oder Vorschau-Datum),
 * damit ein beendetes Angebot nie kurz aufblitzt, und erneute Prüfung nach dem Mount. Dazu jede Minute und bei Rückkehr in den Tab,
 * damit ein über Mitternacht offener Tab von selbst umschaltet (Menü, Footer und feste Leiste bleiben beim Seitenwechsel gemountet).
 */
import { useEffect, useState } from "react";
import { campaignToday } from "./datum";
import { start39Active, back39Active } from "./campaigns";
import { tarifeActive } from "@/config/offers";

/* Ein Zeitgeber für alle Komponenten, die einen Datumsschalter nutzen */
const listeners = new Set<() => void>();
let timer = 0;
const notify = () => listeners.forEach(f => f());
const onVisible = () => { if (document.visibilityState === "visible") notify(); };
function watchDay(f: () => void) {
  listeners.add(f);
  if (listeners.size === 1) { timer = window.setInterval(notify, 60000); document.addEventListener("visibilitychange", onVisible); window.addEventListener("focus", notify); }
  return () => {
    listeners.delete(f);
    if (!listeners.size) { window.clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); window.removeEventListener("focus", notify); }
  };
}

/** Datum der Aktionsschalter (JJJJ-MM-TT), src/lib/datum.ts campaignToday. */
export function useCampaignToday(): string {
  const [today, setToday] = useState(campaignToday);
  useEffect(() => { const check = () => setToday(campaignToday()); check(); return watchDay(check); }, []);
  return today;
}

/** Zeitregel als React-Zustand, für Schalter innerhalb eines Tages (Werbung für den Weihnachtsgutschein endet am 24.12. um 12 Uhr,
 *  src/lib/blackweek.ts). Startwert sofort, neu geprüft nach dem Mount, jede Minute und bei Rückkehr in den Tab. rule ist eine feste Funktion. */
export function useCampaignRule(rule: () => boolean): boolean {
  const [on, setOn] = useState(rule);
  useEffect(() => { const check = () => setOn(rule()); check(); return watchDay(check); }, [rule]);
  return on;
}

/** true bis einschließlich 30.11.2026 */
export const useStart39Active = () => start39Active(useCampaignToday());
/** true bis einschließlich 30.11.2026 */
export const useBack39Active = () => back39Active(useCampaignToday());
/** true ab 1.12.2026 (TARIFE_START in src/config/offers.ts): neue Tarifleiter GYM, SKILL, PERFORMANCE, Menü, Startseite und Werbung neu */
export const useTarifeActive = () => tarifeActive(useCampaignToday());
