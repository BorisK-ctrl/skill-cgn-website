/* Six Week Challenge: wann welche Erinnerung fällig ist (reine Logik, ohne Netz, getestet in scripts/test-startscan.mjs).
   - book: 48 Stunden nach dem Kauf noch kein Startscan gebucht. Einmal. Nicht mehr ab dem letzten Tag des Fensters der eigenen Welle (02.01. oder 16.01.).
   - dayBefore: am Vortag des gebuchten Startscans. Einmal. Nicht, wenn der Termin erst am selben Tag gebucht wurde und schon morgen früh ist
     und die Buchungsbestätigung gerade erst rausging (weniger als 6 Stunden her).
   Gesendet wird nur zwischen 9 und 20 Uhr Berliner Zeit, damit nachts keine Mail kommt. */
import { berlinDate, addDays } from "./util";
import { STARTSCAN_WINDOWS } from "./onboarding";
import type { ChallengeBuyer } from "./store";

export const BOOK_AFTER_MS = 48 * 3600000;
const hourBerlin = (d: Date) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", hourCycle: "h23" }).format(d));
export const sendingHours = (now: Date) => { const h = hourBerlin(now); return h >= 9 && h < 20; };
export type Due = "book" | "dayBefore" | null;
export function dueReminder(b: ChallengeBuyer, booking: { start: string; bookedAt?: string } | null, now = new Date()): Due {
  if (!sendingHours(now)) return null;
  const today = berlinDate(now);
  if (booking) {
    if (b.remind?.dayBefore) return null;
    if (berlinDate(new Date(booking.start)) !== addDays(today, 1)) return null;
    if (booking.bookedAt && now.getTime() - Date.parse(booking.bookedAt) < 6 * 3600000) return null;
    return "dayBefore";
  }
  if (b.remind?.book || today >= STARTSCAN_WINDOWS[b.wave || 1].to) return null;
  return now.getTime() - Date.parse(b.paidAt) >= BOOK_AFTER_MS ? "book" : null;
}
