/* Six Week Challenge 2027: persönlicher Zugang zum Hub. Ein verschlüsselter Link ohne Passwort (lib/onboarding.ts signToken), Art startscan,
   gültig bis nach der Siegerehrung der zweiten Welle. Derselbe Zugang bucht den Startscan (/api/termin/slots, /api/termin/book) und speichert die
   Angaben für den Ernährungsplan (/api/challenge/profil). Ausgestellt vom Stripe-Webhook (Bestätigungsmail) und von /api/challenge/zugang. */
import { signToken, type OnbToken } from "./onboarding";
import { SITE } from "./util";
import { getChallengeBuyer } from "./store";
import { wave, type Wave, type WaveId } from "../../../src/config/challenge";

/* Zwei Wellen (Boris 20.12.2026, src/config/challenge.ts WAVES). Der Zahlungslink bestimmt die Welle: Link 1 Start 02.01., Link 2 Start 16.01.
   Beide tragen metadata campaign, Link 2 zusätzlich wave "2". Maßgeblich ist danach der gespeicherte Käufer (ChallengeBuyer.wave), damit ein
   Umzug in die andere Welle überall gilt. Der Zugang trägt die Welle nur als Rückfall für die Sekunden vor dem Webhook. */
export const CHALLENGE_CAMPAIGN = "six_week_2027", CHALLENGE_LINK = "plink_1UnkciHMQZbugHGZNQU220fp", CHALLENGE_LINK_2 = "plink_1UopANHMQZbugHGZ538P3Qas";
export const isChallengeSession = (s: any) => s?.metadata?.campaign === CHALLENGE_CAMPAIGN || s?.payment_link === CHALLENGE_LINK || s?.payment_link === CHALLENGE_LINK_2;
export const sessionWave = (s: any): WaveId => s?.payment_link === CHALLENGE_LINK_2 || (s?.payment_link !== CHALLENGE_LINK && String(s?.metadata?.wave || "") === "2") ? 2 : 1;
/** Kauf der Challenge bezahlt: paid, oder no_payment_required bei einem Code über 100 % (Prüfung 20.12.2026). Sonst bliebe der Kauf ein
 *  offener Vorbehalt, den keine Zahlung je klärt. Nur für die Challenge (stripe-webhook.mts, lib/challenge-purchase.ts), andere Produkte unverändert. */
export const challengePaid = (s: any) => s?.payment_status === "paid" || s?.payment_status === "no_payment_required";
/** Welle einer Person: gespeicherter Käufer, sonst der Zugang, sonst Welle 1. */
export async function buyerWave(email: string, t?: Pick<OnbToken, "w"> | null): Promise<Wave> {
  const b = await getChallengeBuyer(email).catch(() => null);
  return wave(b ? b.wave || 1 : t?.w || 1);
}
/* Bis nach der Siegerehrung und der Garantiefrist der zweiten Welle */
const ACCESS_UNTIL = Date.parse("2027-04-04T23:59:59+02:00");
export const challengeAccess = {
  configured: () => !!(process.env.ONBOARDING_SECRET || "").trim(),
  /** Tage bis zum Ende des Zugangs, mindestens 1 */
  days: (now = Date.now()) => Math.max(1, Math.ceil((ACCESS_UNTIL - now) / 86400000)),
  token(p: { name: string; email: string; phone?: string; wave?: WaveId }, now = Date.now()) {
    return signToken({ n: p.name || "Teilnehmer", e: p.email, ...(p.phone ? { p: p.phone } : {}), o: "Six Week Challenge 2027", r: "challenge", k: "startscan", ...(p.wave === 2 ? { w: 2 as const } : {}) }, challengeAccess.days(now));
  },
  hubLink: (token: string) => `${SITE}/challenge/hub?t=${encodeURIComponent(token)}`,
};
