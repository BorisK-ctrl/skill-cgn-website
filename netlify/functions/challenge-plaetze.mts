/* Six Week Challenge, stündlich um 50 nach (Prüfung 20.12.2026): 1. offene Zahlungen nachsehen (lib/challenge-purchase.ts reconcileOpenHolds),
   bezahlt wird ein Teilnehmer mit Bestätigung, fehlgeschlagen gibt den Platz frei. Das hilft, solange Stripe die Ereignisse
   checkout.session.async_payment_succeeded und async_payment_failed nicht an den Webhook schickt, und bis zur Siegerehrung der letzten Welle (HOLD_UNTIL),
   denn eine Lastschrift braucht Tage. 2. ausstehende Mails nachholen (resendPendingMails, Prüfung 21.12.2026): Brach eine Function nach dem
   Speichern eines Platzes ab, etwa beim Übernehmen auf /challenge/coach, gehen Bestätigung und Auftrag ans Team hier raus, mit Anspruch
   (mailClaimAt, lib/challenge-purchase.ts), höchstens 5 je Lauf, reihum je Stunde (resendWindow). 3. Plätze in beiden Stripe-Links
   abgleichen (lib/challenge-seats.ts), bis 3 Tage nach dem letzten Anmeldeschluss, mit dem Rest der Zeit: 24 Sekunden abzüglich der Zeit
   für 1. und 2., mindestens 5, so bleibt der Lauf unter den 30 Sekunden einer geplanten Function. Fehler als Meldung nur im Lauf um 9 Uhr
   Berliner Zeit, also höchstens einmal am Tag. Eigene Function, damit die Erinnerungen (challenge-erinnerung.mts) nie auf Stripe warten.
   Test: npm run test:plaetze. */
import type { Config } from "@netlify/functions";
import { berlinTime } from "./lib/util";
import { syncSeats, SYNC_UNTIL } from "./lib/challenge-seats";
import { reconcileOpenHolds, resendPendingMails } from "./lib/challenge-purchase";
import { WAVES } from "../../src/config/challenge";

/** Offene Zahlungen bis zur Siegerehrung der letzten Welle nachsehen (src/config/challenge.ts WAVES finaleDate, 24 Uhr Berliner Zeit) */
const LAST = WAVES[WAVES.length - 1], [fd, fm, fy] = LAST.finaleDate.split(".");
export const HOLD_UNTIL = Date.parse(`${fy}-${fm}-${fd}T22:59:59Z`);
/** Zeitgrenze des Abgleichs: höchstens so viel nach dem Start des Laufs, mindestens SYNC_MIN_MS */
export const RUN_BUDGET_MS = 24000, SYNC_MIN_MS = 5000;

export async function hourly(now = new Date()) {
  const t = now.getTime(), began = Date.now();
  if (t > HOLD_UNTIL) return "ruht";
  const settled = await reconcileOpenHolds().catch(e => { console.log("challenge-plaetze offene Zahlungen", String(e).slice(0, 200)); return 0; });
  const resent = await resendPendingMails(t).catch(e => { console.log("challenge-plaetze Mails nachholen", String(e).slice(0, 200)); return 0; });
  const budgetMs = Math.max(SYNC_MIN_MS, RUN_BUDGET_MS - (Date.now() - began));
  const r = t <= SYNC_UNTIL ? await syncSeats("stündlicher Abgleich", t, { quiet: !berlinTime(now).startsWith("09:"), budgetMs }).catch(() => null) : null;
  return `offen geklärt ${settled}, Mails nachgeholt ${resent}, Abgleich ${r ? r.action : "ruht"}`;
}

export default async () => new Response(await hourly());
export const config: Config = { schedule: "50 * * * *" };
