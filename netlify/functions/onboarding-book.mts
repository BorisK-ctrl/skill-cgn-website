/* POST /api/onboarding/book {t, start} → Termin eintragen (Terminart aus dem Token: Onboarding 90 Min im Kalender "Onboarding",
   Probetraining 30 Min im Kalender "Probetraining", Personal Training 60 Min belegt im Kalender "Personal Training", auch unter /api/termin/book),
   Bestätigung an Kunden und Team.
   Onboarding und Probetraining: je Kunde läuft immer nur eine Buchung (Sperre auf die E-Mail, Doppelklick und zwei Tabs). Schon gebucht: {booked}.
   Personal Training: mehrere künftige Termine je Person. Kein Datensatz in Blobs (der Schlüssel "e/" gehört dem Onboarding, ein Eintrag würde ihn überschreiben).
   Dieselbe Startzeit noch einmal (Doppelklick, verlorene Antwort) liefert den schon eingetragenen Termin. Überschneidungen sperren dieselben 30-Minuten-Zellen.
   Ist nach einer abgebrochenen Antwort schon ein Onboarding oder Probetraining im Kalender, wird er übernommen statt ein zweiter angelegt.
   Verfügbarkeit, Zellensperren und Eintrag in lib/booking.ts.
   Selbst ausgestellte Zugänge (s=1): E-Mail nicht bestätigt. Deshalb nie Termindaten einer bestehenden Onboarding- oder Probetraining-Buchung zurückgeben,
   sondern {alreadyBooked} und die Bestätigung (höchstens einmal am Tag) an die hinterlegte Adresse.
   Bremse: 5 Buchungsversuche je Anschluss und Tag, Personal Training 24 (mehrere Termine). */
import type { Config } from "@netlify/functions";
import { createHash } from "node:crypto";
import { json, clientKey } from "./lib/util";
import { gcalConfigured } from "./lib/gcal";
import { verifyToken, tokenKind, KINDS, STAFF, sessionEnd, inStartscanWindow, type Kind, type OnbToken } from "./lib/onboarding";
import { buyerWave } from "./lib/challenge";
import { bookAppointment, checkStart, currentBooking, bookedView, findWebsiteBooking, googleCalLink, icsLink } from "./lib/booking";
import { acquireLock, releaseLock, saveOnboarding, allowHit, personKey, challengeLocked, type OnboardingRecord } from "./lib/store";
import { sendOnboardingMails, sendOnboardingCustomerMail } from "./lib/onboarding-mail";

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

export default async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const raw = await req.json().catch(() => null);
  const b = (raw && typeof raw === "object" ? raw : {}) as { t?: unknown; start?: unknown };
  const t = verifyToken(typeof b.t === "string" ? b.t : "");
  if (!t) return json({ error: "Der Link ist ungültig oder abgelaufen. Schreib uns kurz per WhatsApp, wir schicken dir einen neuen." }, 401);
  if (!gcalConfigured()) return json({ error: "Terminbuchung gerade nicht verfügbar." }, 503);
  const kind: Kind = tokenKind(t.k);
  /* Challenge-Platz auf /challenge/coach entfernt: kein Startscan mehr über den alten Link (lib/store.ts challengeLocked) */
  if (kind === "startscan" && await challengeLocked(t.e).catch(() => false)) return json({ error: "Dein Platz in der Six Week Challenge ist nicht mehr aktiv. Bei Fragen melde dich bei uns, per Mail an info@skill-studios.com oder per WhatsApp." }, 403);
  const label = KINDS[kind].label;
  const open = kind === "probetraining" || kind === "personaltraining" || t.s === 1; // selbst ausgestellt
  /* Jeder Versuch zählt (auch mit ungültiger Zeit), sonst ließe sich die Bremse mit Fehlversuchen austesten */
  const bookLimit = kind === "personaltraining" ? 24 : 5;
  if (open && !(await allowHit(`${kind}book/` + clientKey(req), bookLimit, 86400000).catch(() => true))) return json({ error: "Zu viele Buchungsversuche. Schreib uns bitte kurz per WhatsApp." }, 429);
  const chk = checkStart(kind, b.start); if (!chk.ok) return json({ error: chk.error }, chk.status);
  if (kind === "startscan" && !inStartscanWindow(chk.startMs, (await buyerWave(t.e, t)).id)) return json({ error: "Bitte eine Zeit aus der Liste wählen." }, 400);
  if (kind === "personaltraining") return bookPersonal(t, chk.startMs);

  /* Eine Buchung je Kunde gleichzeitig */
  const lockKey = `customer/${kind}/` + createHash("sha256").update(personKey(t.e)).digest("hex").slice(0, 32); // keine E-Mail im Schlüssel
  let owner: string | null = null;
  for (let i = 0; i < 10 && !owner; i++) { owner = await acquireLock(lockKey, 30000); if (!owner) await sleep(400); }
  if (!owner) return json({ error: "Deine Buchung läuft gerade schon. Bitte lade die Seite in ein paar Sekunden neu." }, 409);
  try {
    const cur = await currentBooking(t.e, kind);
    /* Offene Seiten: keine Termindaten an jemanden, der nur eine E-Mail eintippt. Die Bestätigung geht an die hinterlegte Adresse. */
    if (open && cur.state !== "none") return json(await alreadyBooked(cur.rec, cur.state === "past", kind), 409);
    if (cur.state === "booked") return json({ error: `Du hast schon einen ${label}-Termin.`, booked: bookedView(cur.rec) }, 409);
    if (cur.state === "past") return json({ error: `Dein ${label} war schon. Für einen neuen Termin schreib uns kurz per WhatsApp.`, past: { start: cur.rec.start, end: cur.rec.end } }, 409);

    const base = { email: t.e, name: t.n, phone: t.p, offer: t.o, ref: t.r, kind, calendarId: KINDS[kind].calendar, bookedAt: new Date().toISOString(), mails: { customer: false, staff: false } };
    /* Schon eingetragen (Antwort ging verloren)? Dann übernehmen statt doppelt buchen. */
    const orphan = await findWebsiteBooking(kind, t.e).catch(e => { console.log(`${kind}-book suche`, String(e)); return null; });
    if (orphan) {
      const rec: OnboardingRecord = { ...base, start: orphan.start, end: orphan.end, staff: orphan.staff || "", eventId: orphan.id };
      await saveOnboarding(rec);
      if (open) return json(await alreadyBooked(rec, false, kind), 409);
      return json({ error: `Du hast schon einen ${label}-Termin.`, booked: bookedView(rec) }, 409);
    }

    const r = await bookAppointment(kind, { name: t.n, email: t.e, phone: t.p, offer: t.o, ref: t.r }, new Date(chk.startMs).toISOString());
    if (!r.ok) return json({ error: r.error }, r.status);
    const rec: OnboardingRecord = { ...base, start: r.start, end: r.end, staff: r.staff.key, eventId: r.eventId, uncertain: r.uncertain.length ? r.uncertain : undefined };
    await saveOnboarding(rec); // sofort, damit ein zweiter Klick den Termin sieht
    const google = googleCalLink(kind, r.start, r.end, t.r), ics = icsLink(kind, r.start, r.end, t.r);
    rec.mails = await sendOnboardingMails({ kind, ref: t.r, name: t.n, email: t.e, phone: t.p, offer: t.o, start: r.start, end: r.end, coach: r.staff.name, coachFull: r.staff.full, google, ics,
      minutes: KINDS[kind].durationMin, uncertain: r.uncertain }).catch(e => { console.log(`${kind} mail`, String(e)); return { customer: false, staff: false }; });
    await saveOnboarding(rec).catch(e => console.log(`${kind}-book save mails`, String(e)));
    console.log(`${kind}-book ${r.start} ${r.staff.key}${r.uncertain.length ? " (bitte prüfen)" : ""} mail=${JSON.stringify(rec.mails)}`);
    return json({ ok: true, start: r.start, end: r.end, coach: r.staff.name, google, ics });
  } finally { await releaseLock(lockKey, owner); }
};
/** Personal Training: kein Einmal-Schloss je Person. Zellensperren und der Kalender verhindern die Doppelbelegung. */
async function bookPersonal(t: OnbToken, startMs: number) {
  const kind: Kind = "personaltraining";
  const startIso = new Date(startMs).toISOString();
  let r = await bookAppointment(kind, { name: t.n, email: t.e, phone: t.p, offer: t.o, ref: t.r }, startIso);
  if (!r.ok && r.status === 409) {
    const same = await findWebsiteBooking(kind, t.e, startIso).catch(e => { console.log("personaltraining-book suche", String(e)); return null; });
    const staff = STAFF.find(s => s.key === (same?.staff || "boris"));
    if (same && staff) r = { ok: true, start: same.start, end: same.end, staff, eventId: same.id, calendarId: KINDS[kind].calendar, uncertain: [] };
  }
  if (!r.ok) return json({ error: r.error }, r.status);
  const end = sessionEnd(kind, r.start);
  const google = googleCalLink(kind, r.start, end), ics = icsLink(kind, r.start, end);
  const mails = await sendOnboardingMails({ kind, name: t.n, email: t.e, phone: t.p, offer: t.o, start: r.start, end, coach: r.staff.name, coachFull: r.staff.full, google, ics,
    minutes: KINDS[kind].sessionMin, uncertain: r.uncertain }).catch(e => { console.log("personaltraining mail", String(e)); return { customer: false, staff: false }; });
  console.log(`personaltraining-book ${r.start} ${r.staff.key} mail=${JSON.stringify(mails)}`);
  return json({ ok: true, start: r.start, end, coach: r.staff.name, google, ics });
}
/** Termin schon vorhanden (offene Seiten): neutrale Antwort, Bestätigung erneut an die gespeicherte Adresse (höchstens einmal je 24 Stunden). */
async function alreadyBooked(rec: OnboardingRecord, past: boolean, kind: Kind) {
  const start = kind === "probetraining" && rec.ref === "startmonat";
  const label = start ? "Starttermin" : KINDS[kind].label, art = start ? "ein Starttermin" : kind === "probetraining" ? "ein Probetraining" : kind === "startscan" ? "ein Startscan" : "ein Onboarding";
  if (past) return { alreadyBooked: true, error: `Für diese E-Mail gab es schon ${art}. Für einen weiteren Termin schreib uns kurz per WhatsApp.` };
  let resent = false;
  if (!rec.resentAt || Date.now() - Date.parse(rec.resentAt) > 86400000) {
    const coach = STAFF.find(s => s.key === rec.staff);
    resent = await sendOnboardingCustomerMail({ kind, ref: rec.ref, name: rec.name, email: rec.email, start: rec.start, end: rec.end, coach: coach?.name || "deinem Coach", coachFull: coach?.full || "",
      google: googleCalLink(kind, rec.start, rec.end, rec.ref), ics: icsLink(kind, rec.start, rec.end, rec.ref), minutes: KINDS[kind].durationMin });
    if (resent) { rec.resentAt = new Date().toISOString(); await saveOnboarding(rec).catch(() => {}); }
  }
  return { alreadyBooked: true, error: `Für diese E-Mail ist schon ${art} eingetragen. ${resent ? "Wir haben dir die Bestätigung gerade noch einmal geschickt." : "Die Details stehen in deiner Bestätigungsmail."} Verschieben geht per WhatsApp.`, label };
}
export const config: Config = { path: ["/api/onboarding/book", "/api/termin/book"] };
