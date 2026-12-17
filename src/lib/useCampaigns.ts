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
import { challengeSignupOpen, challengeBuyable } from "@/config/challenge";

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

/** true bis einschließlich 30.11.2026 */
export const useStart39Active = () => start39Active(useCampaignToday());
/** true bis einschließlich 30.11.2026 */
export const useBack39Active = () => back39Active(useCampaignToday());
/** true ab 1.12.2026 (TARIFE_START in src/config/offers.ts): neue Tarifleiter (seit 15.12.2026 GYM und SKILL), Menü, Startseite und Werbung neu */
export const useTarifeActive = () => tarifeActive(useCampaignToday());
/** true bis einschließlich 31.12.2026 (CHALLENGE.signupEnd in src/config/challenge.ts): Six Week Challenge buchbar */
export const useChallengeSignupOpen = () => challengeSignupOpen(useCampaignToday());
/** Anmeldung offen und nicht ausgebucht */
export const useChallengeBuyable = () => challengeBuyable(useCampaignToday());
