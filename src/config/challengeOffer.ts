/* Six Week Challenge inklusive bei einer Mitgliedschaft mit 12 Monaten (Boris 20.12.2026). Gilt für Abschlüsse bis zum Anmeldeschluss der
   letzten Welle (14.01.2027, 24 Uhr Berliner Zeit), solange Plätze frei sind. Der Platz liegt in der nächsten offenen Welle: bei Abschluss
   bis 31.12. Start 02.01., danach Start 16.01. (src/config/challenge.ts WAVES). Dieselbe Regel auf dem Server:
   netlify/functions/lib/challenge-enrol.ts. Der Server vergibt den Platz, die Website zeigt nur den Hinweis: am Laufzeit-Schalter
   (TermSwitch), als Band auf Startseite und /mitgliedschaft (ChallengeTeaser) und auf der Dankeseite. Nach der Frist verschwinden alle
   Hinweise von selbst. Die Texte nennen immer die Welle, in der der Platz heute läge. */
import { useEffect, useState } from "react";
import { WAVES, CHALLENGE_STATUS, currentWave } from "./challenge";
export const CHALLENGE_OFFER_END = WAVES[WAVES.length - 1].signupEnd;
export const challengeOfferOpen = (now = Date.now()) => CHALLENGE_STATUS.live && now <= CHALLENGE_OFFER_END;
export function challengeOfferTexts(now = Date.now()) {
  const w = currentWave(now), until = w.signupUntil.replace(/^\S+ /, "").replace(/\d{4}$/, "");
  return {
    short: "Six Week Challenge inklusive", start: w.short, until,
    hintM1: "Bei 12 Monaten: Six Week Challenge inklusive.",
    hintM12: `Six Week Challenge inklusive. Start ${w.short}, Wert 290 €. Bei Abschluss bis ${until}, solange Plätze frei sind.`,
  };
}
/** Erst nach dem Laden im Browser wahr, damit vorgerenderte Seiten nach der Frist nichts Falsches zeigen. */
export function useChallengeOffer() { const [on, setOn] = useState(false); useEffect(() => setOn(challengeOfferOpen()), []); return on; }
