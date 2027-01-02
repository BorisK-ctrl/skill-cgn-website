/* Gemeinsamer Buchungskern für Onboarding (90 Min), Probetraining (30 Min) und Personal Training (45 Min + 15 Min Pause): freie Zeiten je Tag
   (immer live aus Google), Termin eintragen, Kalenderlinks für den Kunden. Verfügbarkeit in ./onboarding.ts (slotsFor), Kalenderzugriff in ./gcal.ts.

   Schutz gegen Doppelbuchungen: Jede Buchung sperrt kurz alle 30-Minuten-Zellen, die ihr Termin berührt (Netlify Blobs, starke Konsistenz).
   Zwei Buchungen, die sich überschneiden, teilen mindestens eine Zelle und laufen deshalb nacheinander. Die zweite lädt die Kalender erst,
   wenn die erste eingetragen ist, und sieht deren Termin. Überschneidungen über Onboarding und Probetraining hinweg sind damit auch abgedeckt. */
import { berlinDate, berlinToDate, addDays, SITE } from "./util";
import { insertEvent, listEvents, getEvent } from "./gcal";
import { pickStaff, signData, unclearAt, slotsFor, borisCalendarBlocked, sessionEnd, tokenKind, inStartscanWindow, planEnd, CALENDARS, KINDS, HORIZON_DAYS, horizonDays, STEP_MIN, PT_WINDOW, STAFF, namesIn, type Kind, type Staff } from "./onboarding";
import { loadCalData } from "./onboarding-live";
import { acquireLock, releaseLock, getOnboarding, saveOnboarding, type OnboardingRecord } from "./store";

export interface Person { name: string; email: string; phone?: string; offer?: string; ref?: string; notes?: string[] }
export type BookResult = { ok: true; start: string; end: string; staff: Staff; eventId: string; calendarId: string; uncertain: string[] } | { ok: false; status: number; error: string };

const STEP = STEP_MIN * 60000;
const durationMs = (kind: Kind) => Math.ceil(KINDS[kind].durationMin / STEP_MIN) * STEP;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
export const GONE = "Diese Zeit ist gerade weggegangen. Bitte wähle eine andere.";
/** 30-Minuten-Zellen, die ein Termin sperrt. Personal Training und Probetraining/Onboarding teilen sich dieselben Schlüssel. */
export function lockCells(kind: Kind, startMs: number): string[] {
  const cells: string[] = [];
  for (let t = startMs; t < startMs + durationMs(kind); t += STEP) cells.push("cell/" + new Date(t).toISOString());
  return cells;
}

/** Freie Starts der nächsten drei Wochen, je Berliner Tag, aber nur so weit, wie der Kursplan im Kalender steht. Mitarbeiter werden nicht herausgegeben.
 *  Wirft ohne Kursplan und, wenn bis zu seinem Ende keine Zeit mehr frei ist. Die Seiten zeigen dann Wunschtermine wie bei einem fehlenden Kalender.
 *  Der Startscan hat ein eigenes Zeitfenster und keine Wunschtermine, dort bleibt die Liste leer.
 *  Personal Training: wirft, wenn der Kalender von Boris nicht lesbar ist (dann lieber keine Zeiten als Zeiten an seinen privaten Terminen vorbei). */
export async function freeByDay(kind: Kind, now = new Date()) {
  const horizon = now.getTime() + horizonDays(kind) * 86400000;
  const data = await loadCalData(now, new Date(horizon));
  const plan = planEnd(data.classes, now);
  if (!plan) throw new Error(`${kind}: keine Kurse im Kalender Classes, Kursplan fehlt`);
  const to = new Date(Math.min(horizon, plan));
  if (kind === "personaltraining" && borisCalendarBlocked(data)) throw new Error("personaltraining: Kalender von Boris nicht lesbar");
  const slots = slotsFor(data, kind, { from: now, to, now });
  if (!slots.length && plan < horizon && kind !== "startscan") throw new Error(`${kind}: nichts frei bis zum Ende des Kursplans am ${berlinDate(new Date(plan - 1))}`);
  const byDay: Record<string, { start: string; end: string }[]> = {};
  for (const s of slots) (byDay[berlinDate(new Date(s.start))] ||= []).push({ start: s.start, end: s.end });
  return byDay;
}

/** Ende des Kursplans, gerechnet wie in freeByDay: Was die Seite nicht zeigt, lässt sich auch nicht buchen. */
const currentPlan = async (kind: Kind, now = new Date()) =>
  planEnd((await Promise.all(CALENDARS.classes.map(id => listEvents(id, now, new Date(now.getTime() + horizonDays(kind) * 86400000))))).flat(), now);

/** Freie Zeiten für offene Seiten: höchstens 15 s alt (je Instanz), damit Dauerabfragen Google nicht belasten. Buchung rechnet immer frisch. */
const pubCache = new Map<Kind, { at: number; byDay: Record<string, { start: string; end: string }[]> }>();
const pubInflight = new Map<Kind, Promise<Record<string, { start: string; end: string }[]>>>();
export async function cachedFreeByDay(kind: Kind) {
  const c = pubCache.get(kind);
  if (c && Date.now() - c.at <= 15000) return c.byDay;
  let p = pubInflight.get(kind);
  if (!p) { p = freeByDay(kind).finally(() => pubInflight.delete(kind)); pubInflight.set(kind, p); }
  const byDay = await p;
  pubCache.set(kind, { at: Date.now(), byDay });
  if (!Object.keys(byDay).length) console.log(`${kind} frei: keine freien Zeiten in drei Wochen (Schichten in SERVICE? Freigaben?)`);
  return byDay;
}

/** Start prüfen: im 30-Minuten-Raster, nicht vor Vorlauf, nicht nach Horizont. */
export function checkStart(kind: Kind, startIso: unknown, now = Date.now()): { ok: true; startMs: number } | { ok: false; status: number; error: string } {
  const startMs = typeof startIso === "string" ? Date.parse(startIso) : NaN;
  if (!Number.isFinite(startMs) || startMs % STEP !== 0) return { ok: false, status: 400, error: "Bitte eine Zeit aus der Liste wählen." };
  if (startMs < now + KINDS[kind].leadHours * 3600000 || startMs > now + horizonDays(kind) * 86400000) return { ok: false, status: 409, error: GONE };
  if (kind === "startscan" && !inStartscanWindow(startMs)) return { ok: false, status: 400, error: "Bitte eine Zeit aus der Liste wählen." };
  if (kind === "personaltraining") {
    const date = berlinDate(new Date(startMs));
    const winS = berlinToDate(date, PT_WINDOW.start).getTime(), winE = berlinToDate(date, PT_WINDOW.end).getTime();
    if (startMs < winS || startMs + durationMs(kind) > winE) return { ok: false, status: 400, error: "Bitte eine Zeit aus der Liste wählen." };
  }
  return { ok: true, startMs };
}

/** Termin eintragen: Zellen sperren, Kalender frisch laden, Verfügbarkeit neu rechnen, Coach wählen, eintragen, Sperren lösen. */
export async function bookAppointment(kind: Kind, p: Person, startIso: string): Promise<BookResult> {
  const k = KINDS[kind];
  const chk = checkStart(kind, startIso); if (!chk.ok) return chk;
  const startMs = chk.startMs, start = new Date(startMs).toISOString(), end = new Date(startMs + durationMs(kind)).toISOString();

  /* Alle Zellen des Termins sperren (gut 2 s warten, falls gerade jemand anderes dieselbe Zeit bucht) */
  const cells = lockCells(kind, startMs);
  const held: [string, string][] = [];
  const release = () => Promise.all(held.map(([key, owner]) => releaseLock(key, owner)));
  try {
    for (const cell of cells) {
      let owner: string | null = null;
      for (let i = 0; i < 8 && !owner; i++) { owner = await acquireLock(cell, 30000); if (!owner) await sleep(300); }
      if (!owner) return { ok: false, status: 409, error: "Gerade bucht jemand diese Zeit. Bitte versuch es gleich noch einmal oder wähle eine andere." };
      held.push([cell, owner]);
    }
    const day = berlinDate(new Date(startMs)); const from = berlinToDate(day, "00:00"), to = berlinToDate(addDays(day, 1), "00:00");
    let data, plan;
    try { [data, plan] = await Promise.all([loadCalData(from, to), currentPlan(kind)]); } catch (e) { console.log(`${kind}-book load`, String(e)); return { ok: false, status: 502, error: "Kalender gerade nicht erreichbar. Bitte gleich noch einmal versuchen." }; }
    const slot = Date.parse(end) <= plan ? slotsFor(data, kind, { from, to }).find(s => s.start === start) : undefined;
    const staff = slot && pickStaff(slot);
    if (!slot || !staff) return { ok: false, status: 409, error: GONE };
    const uncertain = slot.uncertain ? unclearAt(data, start, end) : [];

    const name = kind === "probetraining" && p.ref === "startmonat" ? "Startmonat" : kind === "startscan" ? "Startscan Six Week Challenge" : k.label;
    /* Startmonat (Boris 6.12.2026): Schenker im Titel, damit der Coach ihn beim Abschluss im Empfehlungsprogramm einträgt.
       Heißt der Schenker wie ein Coach, bleibt er draußen (der Titel zählt sonst als Termin dieses Coaches), er steht ja in der Beschreibung. */
    const giver = name === "Startmonat" ? (p.offer || "").match(/geschenkt von ([\p{L}]+)/u)?.[1] || "" : "";
    const title = giver && !namesIn(giver).length ? `${name} von ${giver}` : name;
    const lines = [`${name} über skill-studios.com`, `Coach: ${staff.full}`, `Kunde: ${p.name}`, `E-Mail: ${p.email}`, p.phone ? `Telefon: ${p.phone}` : "", p.offer ? `Angebot: ${p.offer}` : "", p.ref ? `Referenz: ${p.ref}` : "",
      kind === "personaltraining" ? `Dauer: ${k.sessionMin} Minuten Training, im Kalender ${k.durationMin} Minuten inkl. 15 Minuten Pause` : "",
      uncertain.length ? `Bitte prüfen: gleichzeitig ohne sicheren Coach im Kalender: ${uncertain.join(", ")}` : "", ...(p.notes || [])].filter(Boolean);
    let ev: any;
    try {
      ev = await insertEvent(k.calendar, { summary: `${p.name} - ${title} (${staff.name})`, description: lines.join("\n"), location: "SKILL CGN, Herzogstraße 16–20, 50667 Köln",
        start: { dateTime: start, timeZone: "Europe/Berlin" }, end: { dateTime: end, timeZone: "Europe/Berlin" },
        extendedProperties: { private: { source: k.source, staff: staff.key, email: p.email.trim().toLowerCase(), kind } } });
    } catch (e) { console.log(`${kind}-book insert`, String(e)); return { ok: false, status: 502, error: "Termin konnte nicht eingetragen werden. Bitte gleich noch einmal versuchen." }; }
    return { ok: true, start, end, staff, eventId: ev.id, calendarId: k.calendar, uncertain };
  } finally { await release().catch(() => {}); }
}

/** Website-Termin dieses Kunden in der Zukunft (z. B. nach abgebrochener Antwort schon eingetragen). Mit startIso nur genau dieser Start. */
export async function findWebsiteBooking(kind: Kind, email: string, startIso?: string): Promise<{ id: string; start: string; end: string; staff?: string } | null> {
  const k = KINDS[kind], now = new Date();
  const want = startIso ? Date.parse(startIso) : 0;
  const items = await listEvents(k.calendar, now, new Date(now.getTime() + (HORIZON_DAYS + 2) * 86400000), { privateExtendedProperty: `email=${email.trim().toLowerCase()}` });
  const ev = items.filter(e => e.extendedProperties?.private?.source === k.source && e.start?.dateTime && (!want || Date.parse(e.start.dateTime) === want)).sort((a, b) => Date.parse(a.start.dateTime) - Date.parse(b.start.dateTime))[0];
  return ev ? { id: ev.id, start: new Date(ev.start.dateTime).toISOString(), end: new Date(ev.end.dateTime).toISOString(), staff: ev.extendedProperties?.private?.staff } : null;
}

/** Stand der Onboarding-Buchung eines Kunden, abgeglichen mit dem Kalender: vom Team gelöscht = wieder buchbar, verschoben = neue Zeit. */
export type BookingState = { state: "none" } | { state: "booked" | "past"; rec: OnboardingRecord };
export async function currentBooking(email: string, kind: Kind = "onboarding"): Promise<BookingState> {
  const rec = await getOnboarding(email, kind);
  if (!rec || rec.cancelledAt) return { state: "none" };
  let ev: any;
  try { ev = await getEvent(rec.calendarId || KINDS[kind].calendar, rec.eventId); } catch (e) { console.log("currentBooking getEvent", String(e)); ev = undefined; }
  if (ev === null) { rec.cancelledAt = new Date().toISOString(); await saveOnboarding(rec); return { state: "none" }; }
  if (ev?.start?.dateTime && ev?.end?.dateTime) {
    const s = new Date(ev.start.dateTime).toISOString(), e = new Date(ev.end.dateTime).toISOString();
    if (s !== rec.start || e !== rec.end) { rec.start = s; rec.end = e; await saveOnboarding(rec); }
  }
  return { state: Date.parse(rec.end) > Date.now() ? "booked" : "past", rec };
}
/** Antwort für die Seite: gebuchter Termin mit Coach-Vorname und Kalenderlinks. */
export const bookedView = (rec: { start: string; end: string; staff?: string; kind?: string; ref?: string }) => {
  const kind: Kind = tokenKind(rec.kind);
  const end = kind === "personaltraining" ? sessionEnd(kind, rec.start) : rec.end;
  return { start: rec.start, end, coach: STAFF.find(s => s.key === rec.staff)?.name, google: googleCalLink(kind, rec.start, end, rec.ref), ics: icsLink(kind, rec.start, end, rec.ref) };
};

/* ---------- Kalender des Kunden: Google-Vorlage und .ics (Apple, Outlook) ---------- */
const DETAILS = "Mitbringen: Sportklamotten und saubere Sportschuhe. Handtuch, Getränke und Dusche haben wir. Fragen: WhatsApp 0176 10877603.";
const ADDRESS = "SKILL CGN, Herzogstraße 16-20, 50667 Köln";
const COPY: Record<Kind, { title: string; details: string; location: string }> = {
  onboarding: { title: "Onboarding bei SKILL CGN", details: DETAILS, location: ADDRESS },
  probetraining: { title: "Probetraining bei SKILL CGN", details: DETAILS, location: ADDRESS },
  personaltraining: {
    title: "Personal Training mit Boris – SKILL CGN",
    details: "45 Minuten Personal Training mit Boris bei SKILL CGN. Adresse: Herzogstraße 16–20, 50667 Köln. Mitbringen: Sportkleidung und saubere Sportschuhe. Fragen: WhatsApp 0176 10877603.",
    location: "SKILL CGN, Herzogstraße 16–20, 50667 Köln",
  },
  startscan: { title: "Startscan Six Week Challenge bei SKILL CGN", details: "30 Minuten: 3D Körperscan, erste Beratung, App und Sensor einrichten. Bring dein Handy mit der Technogym App mit. Fragen: WhatsApp 0176 10877603.", location: ADDRESS },
};
/** Startmonat (Boris, 6.12.2026): beim Beschenkten nie "Probetraining", sondern Starttermin. Intern bleibt es die Terminart Probetraining. */
const STARTTERMIN = { title: "Starttermin bei SKILL CGN", details: DETAILS, location: ADDRESS };
const copyOf = (kind: Kind, ref?: string) => kind === "probetraining" && ref === "startmonat" ? STARTTERMIN : COPY[kind];
const stamp = (iso: string) => iso.replace(/[-:]/g, "").replace(/\.\d{3}/, "");
export function googleCalLink(kind: Kind, start: string, end: string, ref?: string) {
  const c = copyOf(kind, ref);
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(c.title)}&dates=${stamp(start)}/${stamp(end)}&location=${encodeURIComponent(c.location)}&details=${encodeURIComponent(c.details + " skill-studios.com")}`;
}
export function icsLink(kind: Kind, start: string, end: string, ref?: string) { return `${SITE}/api/termin.ics?d=${signData({ k: kind, s: start, e: end, ...(ref === "startmonat" ? { r: ref } : {}) })}`; }
export function icsFile(kind: Kind, start: string, end: string, ref?: string) {
  const c = copyOf(kind, ref);
  const esc = (t: string) => t.replace(/[,;\\]/g, m => "\\" + m);
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//SKILL CGN//Termine//DE", "METHOD:PUBLISH", "BEGIN:VEVENT",
    `UID:${stamp(start)}-${kind}@skill-studios.com`, `DTSTAMP:${stamp(new Date().toISOString())}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`,
    `SUMMARY:${esc(c.title)}`, `LOCATION:${esc(c.location)}`, `DESCRIPTION:${esc(c.details)}`,
    "BEGIN:VALARM", "TRIGGER:-PT2H", "ACTION:DISPLAY", `DESCRIPTION:${esc(c.title)}`, "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
}
