/* Jede Stunde: Erinnerungen für Käufer der Six Week Challenge (Boris 18.12.2026).
   1. Wer 48 Stunden nach dem Kauf keinen Startscan gebucht hat, bekommt einmal eine Mail mit seinem persönlichen Hub-Knopf.
   2. Wer gebucht hat, bekommt am Vortag einmal eine Erinnerung mit Uhrzeit, Coach und dem, was er mitbringt.
   Regeln in lib/challenge-erinnerung.ts. Der Termin wird mit dem Kalender abgeglichen (currentBooking): vom Team gelöscht = wieder ohne Termin,
   verschoben = neue Zeit. Ohne Mailversand oder ohne ONBOARDING_SECRET passiert nichts. Je Welle das eigene Fenster, endet von selbst nach dem Fenster der zweiten Welle (16.01.2027). */
import type { Config } from "@netlify/functions";
import { listChallengeBuyers, getChallengeBuyer, patchChallengeBuyer } from "./lib/store";
import { currentBooking } from "./lib/booking";
import { gcalConfigured } from "./lib/gcal";
import { STAFF, STARTSCAN_WINDOWS } from "./lib/onboarding";
import { wave as waveOf } from "../../src/config/challenge";
import { challengeAccess } from "./lib/challenge";
import { dueReminder, sendingHours } from "./lib/challenge-erinnerung";
import { sendFrom, wrap, mailConfigured, CHECKOUT_FROM } from "./lib/notify";
import { MITBRINGEN, TECHNOGYM_APP } from "./lib/onboarding-mail";
import { berlinDate, addDays, STAFF_EMAIL } from "./lib/util";

const esc = (t: string) => String(t || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const p = (t: string) => `<p style="margin:0 0 12px;line-height:1.6">${t}</p>`;
const btn = (href: string, text: string) => `<p style="margin:18px 0 22px"><a href="${href}" style="display:inline-block;background:#FBFF00;color:#000;font-weight:700;text-transform:uppercase;letter-spacing:1px;padding:16px 22px;text-decoration:none">${text}</a></p>`;
const day = (iso: string) => new Date(iso).toLocaleDateString("de-DE", { weekday: "long", day: "2-digit", month: "2-digit", timeZone: "Europe/Berlin" });
const time = (iso: string) => new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });

export function bookMail(first: string, hub: string, scan1 = waveOf(1).scan1) {
  return { subject: "Dein Startscan fehlt noch: Six Week Challenge", html: wrap(
    `<h1 style="font-size:30px;margin:0 0 12px">Such dir deinen Termin aus${first ? ", " + esc(first) : ""}.</h1>`
    + p("Dein Platz in der Six Week Challenge ist sicher. Es fehlt noch dein Startscan: 30 Minuten mit 3D Körperscan und erster Beratung, im Zeitraum " + scan1)
    + p("Du wählst die Zeit selbst, direkt in deinem Hub. Dort trägst du auch ein, wie du isst und was du nicht verträgst, damit dein Ernährungsplan zum Termin fertig ist.")
    + btn(hub, "Termin im Hub wählen")
    + p(`Noch nicht geladen? Hier ist die Technogym App: <a href="${TECHNOGYM_APP}" style="color:#FBFF00">App herunterladen</a>`)
    + p("Keine passende Zeit dabei? Antworte einfach auf diese Mail oder schreib uns per WhatsApp: https://wa.me/4917610877603")
    + p("Dein SKILL Team"), "Dein Platz ist sicher. Es fehlt noch dein Termin für den Startscan.") };
}
export function dayBeforeMail(first: string, start: string, coach: string, hub: string) {
  return { subject: `Morgen ${time(start)} Uhr: dein Startscan`, html: wrap(
    `<h1 style="font-size:30px;margin:0 0 12px">Morgen geht es los${first ? ", " + esc(first) : ""}.</h1>`
    + p(`<strong>${esc(day(start))}, ${time(start)} Uhr</strong>${coach ? `, mit ${esc(coach)}` : ""}. SKILL CGN, Herzogstraße 16-20, 50667 Köln, zwei Minuten vom Neumarkt.`)
    + p("30 Minuten: 3D Körperscan, erste Beratung, App und Sensor einrichten.")
    + p(`<strong>Mitbringen:</strong> dein Handy mit der Technogym App. ${MITBRINGEN}`)
    + p(`App noch nicht geladen? <a href="${TECHNOGYM_APP}" style="color:#FBFF00">App herunterladen</a>`)
    + btn(hub, "Zu meinem Challenge Hub")
    + p("Passt der Termin doch nicht? Antworte auf diese Mail oder schreib uns per WhatsApp: https://wa.me/4917610877603")
    + p("Dein SKILL Team"), `Morgen um ${time(start)} Uhr ist dein Startscan bei SKILL CGN.`) };
}

/** Ein Lauf der Erinnerungen (im Test mit eigener Zeit). Den Abgleich der Plätze macht challenge-plaetze.mts, damit hier nichts auf Stripe wartet. */
export async function runReminders(now = new Date()) {
  /* Zwei Tage nach dem Fenster ist Schluss, davor außerhalb der Sendezeit nichts tun */
  if (berlinDate(now) > addDays(STARTSCAN_WINDOWS[2].to, 1) || !sendingHours(now)) return new Response("ruht");
  if (!mailConfigured() || !challengeAccess.configured() || !gcalConfigured()) { console.log("challenge-erinnerung: Mail, Zugang oder Kalender nicht eingerichtet"); return new Response("nicht eingerichtet"); }
  let sent = 0;
  for (const b of await listChallengeBuyers().catch(() => [])) {
    try {
      const cur = await currentBooking(b.email, "startscan");
      const booking = cur.state === "booked" ? { start: cur.rec.start, bookedAt: cur.rec.bookedAt } : null;
      if (cur.state === "past") continue;
      const due = dueReminder(b, booking, now); if (!due) continue;
      const first = b.name.split(/\s+/)[0] || "", hub = challengeAccess.hubLink(challengeAccess.token({ name: b.name, email: b.email, phone: b.phone, wave: b.wave }));
      const coach = booking && cur.state === "booked" ? STAFF.find(s => s.key === cur.rec.staff)?.name || "" : "";
      const m = due === "book" ? bookMail(first, hub, waveOf(b.wave).scan1) : dayBeforeMail(first, booking!.start, coach, hub);
      /* Inzwischen auf /challenge/coach entfernt? Dann keine Mail. Der Vermerk wird nur nachgetragen (patchChallengeBuyer), ein entfernter
         Platz entsteht so nicht neu, auch wenn das Entfernen genau während dieses Laufs kommt. */
      if (!(await getChallengeBuyer(b.email))) continue;
      const ok = await sendFrom(CHECKOUT_FROM, b.email, m.subject, m.html, { replyTo: STAFF_EMAIL }).then(Boolean).catch(() => false);
      if (!ok) continue;
      await patchChallengeBuyer(b.email, x => { x.remind = { ...x.remind, [due]: now.toISOString() }; }); sent++;
    } catch (e) { console.log("challenge-erinnerung", String(e)); }
  }
  console.log(`challenge-erinnerung gesendet=${sent}`);
  return new Response(`gesendet ${sent}`);
}

export default async () => runReminders();
export const config: Config = { schedule: "20 * * * *" };
