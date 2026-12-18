/* Six Week Challenge 2027: persönlicher Zugang zum Hub. Ein verschlüsselter Link ohne Passwort (lib/onboarding.ts signToken), Art startscan,
   gültig bis nach der Siegerehrung am 13.02.2027. Derselbe Zugang bucht den Startscan (/api/termin/slots, /api/termin/book) und speichert die
   Angaben für den Ernährungsplan (/api/challenge/profil). Ausgestellt vom Stripe-Webhook (Bestätigungsmail) und von /api/challenge/zugang. */
import { signToken } from "./onboarding";
import { SITE } from "./util";

export const CHALLENGE_CAMPAIGN = "six_week_2027", CHALLENGE_LINK = "plink_1UnkciHMQZbugHGZNQU220fp";
export const isChallengeSession = (s: any) => s?.metadata?.campaign === CHALLENGE_CAMPAIGN || s?.payment_link === CHALLENGE_LINK;
const ACCESS_UNTIL = Date.parse("2027-02-20T23:59:59+01:00");
export const challengeAccess = {
  configured: () => !!(process.env.ONBOARDING_SECRET || "").trim(),
  /** Tage bis zum Ende des Zugangs, mindestens 1 */
  days: (now = Date.now()) => Math.max(1, Math.ceil((ACCESS_UNTIL - now) / 86400000)),
  token(p: { name: string; email: string; phone?: string }, now = Date.now()) {
    return signToken({ n: p.name || "Teilnehmer", e: p.email, ...(p.phone ? { p: p.phone } : {}), o: "Six Week Challenge 2027", r: "challenge", k: "startscan" }, challengeAccess.days(now));
  },
  hubLink: (token: string) => `${SITE}/challenge/hub?t=${encodeURIComponent(token)}`,
};
