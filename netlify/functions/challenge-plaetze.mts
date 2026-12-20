/* Six Week Challenge, stündlich um 50 nach (Prüfung 20.12.2026): 1. offene Zahlungen nachsehen (lib/challenge-purchase.ts reconcileOpenHolds),
   bezahlt wird ein Teilnehmer mit Bestätigung, fehlgeschlagen gibt den Platz frei. Das hilft, solange Stripe die Ereignisse
   checkout.session.async_payment_succeeded und async_payment_failed nicht an den Webhook schickt, und bis zur Siegerehrung der letzten Welle (HOLD_UNTIL),
   denn eine Lastschrift braucht Tage. 2. Plätze in beiden Stripe-Links abgleichen (lib/challenge-seats.ts), bis 3 Tage nach dem letzten Anmeldeschluss.
   Fehler als Meldung nur im Lauf um 9 Uhr Berliner Zeit, also höchstens einmal am Tag. Eigene Function, damit die Erinnerungen
   (challenge-erinnerung.mts) nie auf Stripe warten. Test: npm run test:plaetze. */
import type { Config } from "@netlify/functions";
import { berlinTime } from "./lib/util";
import { syncSeats, SYNC_UNTIL } from "./lib/challenge-seats";
import { reconcileOpenHolds } from "./lib/challenge-purchase";
import { WAVES } from "../../src/config/challenge";

/** Offene Zahlungen bis zur Siegerehrung der letzten Welle nachsehen (src/config/challenge.ts WAVES finaleDate, 24 Uhr Berliner Zeit) */
const LAST = WAVES[WAVES.length - 1], [fd, fm, fy] = LAST.finaleDate.split(".");
export const HOLD_UNTIL = Date.parse(`${fy}-${fm}-${fd}T22:59:59Z`);

export async function hourly(now = new Date()) {
  const t = now.getTime();
  if (t > HOLD_UNTIL) return "ruht";
  const settled = await reconcileOpenHolds().catch(e => { console.log("challenge-plaetze offene Zahlungen", String(e).slice(0, 200)); return 0; });
  const r = t <= SYNC_UNTIL ? await syncSeats("stündlicher Abgleich", t, { quiet: !berlinTime(now).startsWith("09:"), budgetMs: 20000 }).catch(() => null) : null;
  return `offen geklärt ${settled}, Abgleich ${r ? r.action : "ruht"}`;
}

export default async () => new Response(await hourly());
export const config: Config = { schedule: "50 * * * *" };
