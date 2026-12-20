/* Six Week Challenge inklusive bei einer Mitgliedschaft mit 12 Monaten (Boris 20.12.2026). Gilt für Abschlüsse bis 31.12.2026, 24 Uhr
   Berliner Zeit, solange Plätze frei sind. Dieselbe Frist auf dem Server: netlify/functions/lib/challenge-enrol.ts (CONTRACT_OFFER_END).
   Der Server vergibt den Platz, die Website zeigt nur den Hinweis: am Laufzeit-Schalter (TermSwitch), als Band auf Startseite und
   /mitgliedschaft (ChallengeTeaser) und auf der Dankeseite. Nach der Frist verschwinden alle Hinweise von selbst. */
import { useEffect, useState } from "react";
export const CHALLENGE_OFFER_END = Date.parse("2026-12-31T22:59:59Z");
export const challengeOfferOpen = (now = Date.now()) => now <= CHALLENGE_OFFER_END;
export const CHALLENGE_OFFER = {
  short: "Six Week Challenge inklusive",
  hintM1: "Bei 12 Monaten: Six Week Challenge inklusive.",
  hintM12: "Six Week Challenge inklusive. Start 02.01., Wert 290 €. Bei Abschluss bis 31.12., solange Plätze frei sind.",
} as const;
/** Erst nach dem Laden im Browser wahr, damit vorgerenderte Seiten nach der Frist nichts Falsches zeigen. */
export function useChallengeOffer() { const [on, setOn] = useState(false); useEffect(() => setOn(challengeOfferOpen()), []); return on; }
