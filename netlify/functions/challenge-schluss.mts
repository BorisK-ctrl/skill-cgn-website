/* Six Week Challenge, Anmeldeschluss (Prüfung 20.12.2026): schließt den Stripe-Link einer Welle genau zu ihrem Anmeldeschluss, 24 Uhr Berliner
   Zeit (src/config/challenge.ts WAVES signupEnd: Welle 1 am 31.12.2026, Welle 2 am 14.01.2027). Der stündliche Abgleich in
   challenge-plaetze.mts läuft erst um 50 nach, der Link stünde sonst bis 00:50 Uhr offen. Netlify plant in UTC: 23:00 UTC ist 24:00 Uhr in Köln.
   Läufe alle 5 Minuten von 23:00 bis 23:55 UTC am 14. und 31. im Dezember und Januar, gearbeitet wird nur in der ersten Stunde nach einem
   Anmeldeschluss, sonst ruht die Function. Ein geschlossener Link bleibt unberührt (seatPlan). Lässt sich die Teilnehmerliste nicht
   vollständig lesen, schließt der Abgleich den Link der Welle trotzdem, das hängt nicht von der Zahl ab, und endet danach mit dem Fehler
   (Prüfung 21.12.2026). Meldung bei Fehlern nur um 23:00 und 23:30 UTC, damit bei einem Ausfall von Stripe nicht zwölf Mails kommen.
   Test: npm run test:plaetze. */
import type { Config } from "@netlify/functions";
import { syncSeats, SYNC_UNTIL } from "./lib/challenge-seats";
import { WAVES } from "../../src/config/challenge";

export async function closeAtDeadline(now = new Date()) {
  const t = now.getTime();
  if (t > SYNC_UNTIL || !WAVES.some(w => t > w.signupEnd && t - w.signupEnd <= 3600000)) return "ruht";
  const r = await syncSeats("Anmeldeschluss", t, { quiet: now.getUTCMinutes() % 30 !== 0, budgetMs: 20000 }).catch(() => null);
  return r ? `${r.action} ${r.waves.map(x => `Welle ${x.wave} ${x.action}`).join(", ")}` : "Fehler";
}

export default async () => new Response(await closeAtDeadline());
export const config: Config = { schedule: "*/5 23 14,31 1,12 *" };
