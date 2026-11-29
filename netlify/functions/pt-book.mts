/* POST /api/pt/book {session_id, start} → ERSTEN Personal-Training-Termin eintragen (45 Minuten, Kalender "Personal Training", Nic, Peter oder
   Boris, Boris nur wenn sonst keiner frei ist). Boris 29.11.2026, Schritt 1: alles Weitere (Folgetermine, MyWellness, Guthaben) macht das Team.
   Absicherung:
   - Buchen darf nur, wer bezahlt hat: lib/pt.ts verifyPtSession fragt die Checkout-Sitzung bei Stripe ab (bezahlt, Einmalzahlung, PT-Produkt).
     Name und E-Mail kommen aus der Sitzung, nicht aus dem Browser.
   - Genau EINE Erstbuchung je Sitzung (Netlify Blobs, Sperre je Sitzung gegen Doppelklick und zwei Tabs). Zweiter Versuch: {booked} statt neu.
   - Ist der Termin schon im Kalender, aber die Antwort ging verloren, wird er über die Markierung am Eintrag übernommen statt doppelt gebucht.
   Verfügbarkeit, Zellensperren und Eintrag in lib/booking.ts. Danach Mail an den Kunden (mit .ics) und Kopie an info@ ("Bitte in MyWellness anlegen").
   Bremse: 10 Buchungsversuche je Anschluss und Tag. */
import type { Config } from "@netlify/functions";
import { json, clientKey } from "./lib/util";
import { gcalConfigured } from "./lib/gcal";
import { stripeConfigured } from "./lib/stripe";
import { KINDS } from "./lib/onboarding";
import { bookAppointment, checkStart, bookedView, findWebsiteBookingBy, googleCalLink, icsLink } from "./lib/booking";
import { allowHit, getPtSession, savePtSession, type PtSessionRecord } from "./lib/store";
import { sendOnboardingMails } from "./lib/onboarding-mail";
import { verifyPtSession, ptState, withPtLock, sessionTag, PT_PRODUCTS, DELETED } from "./lib/pt";

const KIND = "personal-training" as const;

export default async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!gcalConfigured() || !(process.env.ONBOARDING_SECRET || "").trim() || !stripeConfigured()) return json({ error: "Terminwahl gerade nicht verfügbar." }, 503);
  const raw = await req.json().catch(() => null);
  const b = (raw && typeof raw === "object" ? raw : {}) as { session_id?: unknown; start?: unknown };
  /* Jeder Versuch zählt, auch mit ungültiger Zeit */
  if (!(await allowHit("ptbook/" + clientKey(req), 10, 86400000).catch(() => true))) return json({ error: "Zu viele Buchungsversuche. Schreib uns bitte kurz per WhatsApp." }, 429);
  const chk = checkStart(KIND, b.start); if (!chk.ok) return json({ error: chk.error }, chk.status);
  const v = await verifyPtSession(b.session_id);
  if (!v.ok) return json({ error: v.error, pending: v.pending || undefined }, v.status);
  const sessionId = v.rec.sessionId, tag = sessionTag(sessionId);
  const product = PT_PRODUCTS[v.rec.productId];

  const res = await withPtLock(sessionId, async () => {
    const rec: PtSessionRecord = (await getPtSession(sessionId)) || v.rec;
    const st = await ptState(rec);
    if (st.state === "booked") return json({ error: "Du hast deinen ersten Termin schon gebucht.", booked: bookedView({ ...rec.booking!, kind: KIND }) }, 409);
    if (st.state === "past") return json({ error: "Dein erster Termin war schon. Folgetermine stimmst du mit deinem Coach ab.", past: { start: rec.booking!.start, end: rec.booking!.end } }, 409);
    if (st.state === "deleted") return json({ error: DELETED }, 409);

    /* Schon eingetragen (Antwort ging verloren)? Dann übernehmen statt doppelt buchen. */
    const orphan = await findWebsiteBookingBy(KIND, `session=${tag}`).catch(e => { console.log("pt-book suche", String(e)); return null; });
    if (orphan) {
      rec.booking = { start: orphan.start, end: orphan.end, staff: orphan.staff || "", eventId: orphan.id, calendarId: KINDS[KIND].calendar, bookedAt: new Date().toISOString(), mails: { customer: false, staff: false } };
      await savePtSession(rec);
      return json({ error: "Du hast deinen ersten Termin schon gebucht.", booked: bookedView({ ...rec.booking, kind: KIND }) }, 409);
    }

    const name = rec.name || rec.email;
    const r = await bookAppointment(KIND, { name, email: rec.email, phone: rec.phone, offer: product?.short || rec.productName, ref: "stripe",
      notes: [`Produkt: ${rec.productName}`, `Stripe-Sitzung: ${sessionId}`, "Erster Termin nach dem Kauf. Bitte in MyWellness anlegen, Folgetermine stimmt der Coach mit dem Kunden ab."],
      tags: { session: tag } }, new Date(chk.startMs).toISOString());
    if (!r.ok) return json({ error: r.error }, r.status);
    rec.booking = { start: r.start, end: r.end, staff: r.staff.key, eventId: r.eventId, calendarId: r.calendarId, bookedAt: new Date().toISOString(), uncertain: r.uncertain.length ? r.uncertain : undefined, mails: { customer: false, staff: false } };
    await savePtSession(rec); // sofort, damit ein zweiter Klick den Termin sieht
    const google = googleCalLink(KIND, r.start, r.end), ics = icsLink(KIND, r.start, r.end);
    rec.booking.mails = await sendOnboardingMails({ kind: KIND, name, email: rec.email, phone: rec.phone, offer: product?.short, product: product?.short || rec.productName, sessionId,
      start: r.start, end: r.end, coach: r.staff.name, coachFull: r.staff.full, google, ics, minutes: KINDS[KIND].durationMin, uncertain: r.uncertain })
      .catch(e => { console.log("pt mail", String(e)); return { customer: false, staff: false }; });
    await savePtSession(rec).catch(e => console.log("pt-book save mails", String(e)));
    console.log(`pt-book ${r.start} ${r.staff.key} ${rec.productId}${r.uncertain.length ? " (bitte prüfen)" : ""} mail=${JSON.stringify(rec.booking.mails)}`);
    return json({ ok: true, start: r.start, end: r.end, coach: r.staff.name, google, ics });
  });
  return res ?? json({ error: "Deine Buchung läuft gerade schon. Bitte lade die Seite in ein paar Sekunden neu." }, 409);
};
export const config: Config = { path: "/api/pt/book" };
