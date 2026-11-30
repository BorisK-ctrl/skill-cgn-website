/*
 * Zeitsteuerung der Tarifumstellung (Europe/Berlin, Winterzeit = UTC+1):
 * - Cyber Week (Entscheidung Boris 30.11.2026): Di 1.12.2026 00:00 bis So 6.12.2026 23:59. In der Zeit leiten /blackweek, /onlygym29, /blackmonth
 *   auf /cyberweek. Vor dem 1.12. leitet /cyberweek auf /blackweek, damit nichts vorzeitig sichtbar ist.
 * - ab 7.12.2026 00:00: /cyberweek, /blackweek, /onlygym29, /blackmonth leiten auf /mitgliedschaft (Dankeseiten /blackweek/danke und /cyberweek/danke bleiben).
 * - bis 30.11.2026 23:59: START 39 buchbar (Entscheidung Boris 30.11.: sofort beenden), ab 1.12.2026 00:00 leitet /start39 auf /mitgliedschaft und START 39 verschwindet überall.
 * Server: netlify/edge-functions/zeitweiche.ts mit denselben Zeitpunkten (wirkt auch bei direktem Aufruf, ohne neuen Deploy).
 * Browser: diese Hooks für Links innerhalb der App (React Router lädt dabei keine Seite vom Server).
 * Erster Render nach Uhrzeit (Prerender: Build-Zeit, Browser: jetzt), dann nach dem Mount erneut, damit nichts Altes stehen bleibt.
 */
import { useEffect, useState } from "react";

export const BLACK_WEEK_OFF_AT = Date.parse("2026-12-01T00:00:00+01:00");
/** Cyber Week: Start 1.12.2026 00:00, aus ab 7.12.2026 00:00 Berliner Zeit. Countdown-Ziel 6.12.2026 23:59:59. */
export const CYBER_WEEK_START_AT = Date.parse("2026-12-01T00:00:00+01:00");
export const CYBER_WEEK_OFF_AT = Date.parse("2026-12-07T00:00:00+01:00");
export const CYBER_WEEK_ENDS_AT = CYBER_WEEK_OFF_AT - 1000;
export const START39_OFF_AT = Date.parse("2026-12-01T00:00:00+01:00");
/** Countdown-Ziel START 39: 30.11.2026 23:59:59 Berliner Zeit */
export const START39_ENDS_AT = START39_OFF_AT - 1000;

export const blackWeekOver = (now = Date.now()) => now >= BLACK_WEEK_OFF_AT;
export const start39Over = (now = Date.now()) => now >= START39_OFF_AT;
export const cyberWeekActive = (now = Date.now()) => now >= CYBER_WEEK_START_AT && now < CYBER_WEEK_OFF_AT;

function useAfter(ts: number): boolean {
  const [after, setAfter] = useState(() => Date.now() >= ts);
  useEffect(() => {
    const check = () => setAfter(Date.now() >= ts);
    check();
    /* Seite bleibt über den Zeitpunkt offen: jede Minute prüfen */
    const t = window.setInterval(check, 60000);
    return () => window.clearInterval(t);
  }, [ts]);
  return after;
}
/** true ab 1.12.2026 00:00 Berlin */
export const useBlackWeekOver = () => useAfter(BLACK_WEEK_OFF_AT);
/** Phase der Cyber Week: "before" bis 30.11. 23:59, "active" 1.12. bis 6.12. 23:59, "over" ab 7.12. 00:00 Berlin */
export function useCyberWeekPhase(): "before" | "active" | "over" {
  const started = useAfter(CYBER_WEEK_START_AT), over = useAfter(CYBER_WEEK_OFF_AT);
  return over ? "over" : started ? "active" : "before";
}
export const useCyberWeekActive = () => useCyberWeekPhase() === "active";
/** true bis 30.11.2026 23:59 Berlin */
export const useStart39Active = () => !useAfter(START39_OFF_AT);

/** Millisekunden bis zum Ende von START 39, tickt jede Sekunde. null bis nach dem Mount (Prerender ohne Timer). */
export function useStart39MsLeft(tickMs = 1000): number | null {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(START39_ENDS_AT - Date.now());
    tick(); const t = window.setInterval(tick, tickMs);
    return () => window.clearInterval(t);
  }, [tickMs]);
  return left;
}
