/* Kalenderwache (Boris 02.01.2027). Ende Dezember 2026 wurden Kalender gelöscht, aus denen die Website die freien Zeiten rechnet. Probetraining und
   Onboarding liefen danach nur noch als Wunschtermin, das Team musste jeden Termin von Hand bestätigen, und niemand hat den Grund gesehen.
   Jeden Morgen um 6:40 UTC (7:40 Uhr in Köln, im Sommer 8:40 Uhr) liest diese Function dieselben Kalender wie die Website (CALENDARS und PERSONAL
   in lib/onboarding.ts) und rechnet damit freie Zeiten. Kann ein Kunde deshalb nicht direkt buchen, geht jeden Tag eine Mail ans Team, bis es
   behoben ist. Endet der Kursplan bald, erinnert sie 14 und 7 Tage vorher und in den letzten drei Tagen täglich. Sie ändert nichts an den
   Kalendern. Netlify führt geplante Functions nur in Production aus und bricht sie nach 30 Sekunden ab. */
import type { Config } from "@netlify/functions";
import { listEvents, freeBusy, canWrite, gcalConfigured, GoogleError } from "./lib/gcal";
import { CALENDARS, CALENDAR_NAMES, KINDS, PERSONAL, HORIZON_DAYS, courseDays, planEnd, slotsFor, type GEvent } from "./lib/onboarding";
import { personalBusy } from "./lib/onboarding-live";
import { sendStaffAlert } from "./lib/notify";
import { berlinDate, berlinToDate, fmtDate } from "./lib/util";

/** Tage bis zum letzten Kurs im Kalender Classes, an denen das Team erinnert wird. */
export const planDue = (left: number) => left === 14 || left === 7 || left <= 3;
const DAY = 86400000;
const IDS = [...new Set([CALENDARS.service, ...CALENDARS.classes, ...CALENDARS.absences, ...CALENDARS.appointments])];
/** In diese Kalender trägt die Website Buchungen ein. */
const TARGETS = [CALENDARS.probetraining, CALENDARS.onboarding, CALENDARS.personaltraining];
const names = (ids: string[]) => ids.map(id => CALENDAR_NAMES[id]).join(", ");
const day = (d: string) => fmtDate(berlinToDate(d, "12:00"));
const BY_HAND = "Probetraining und Onboarding laufen deshalb nur als Anfrage. Bis das behoben ist, müsst ihr jeden Termin von Hand bestätigen. Personal Training ist so lange gar nicht online buchbar.";

/** Google hat nur gerade nicht geantwortet (Zeitlimit, Überlast)? Dann fehlt weder ein Kalender noch der Zugang. */
const passing = (e: unknown) => e instanceof GoogleError && (e.status === 0 || e.status === 429 || e.status >= 500) && !/Anmeldung fehlgeschlagen \(4/.test(e.message);
/** Höchstens zehn Sekunden auf Google warten, damit die Mail noch vor dem Abbruch durch Netlify rausgeht. */
const inTime = <T,>(p: Promise<T>) => new Promise<T>((ok, no) => {
  const t = setTimeout(() => no(new GoogleError("Zeitlimit der Kalenderwache", 0, "timeout")), 10000);
  p.then(ok, no).finally(() => clearTimeout(t));
});

export interface WacheResult { unreadable: string[]; planUntil: string; mails: string[]; failed: string[] }

/** Ein Lauf. now und wait nur für den Test (scripts/test-kalender.mjs), sonst Uhr und kurze Pause. */
export async function runKalenderWache(o: { now?: Date; wait?: () => Promise<unknown> } = {}): Promise<WacheResult> {
  const now = o.now ?? new Date(), wait = o.wait ?? (() => new Promise(r => setTimeout(r, 1500)));
  const mails: string[] = [], failed: string[] = [];
  const alert = async (subject: string, lines: string[]) => {
    const sent = () => sendStaffAlert(subject, lines).catch(e => { console.log("kalender-wache Mail", String(e)); return false; });
    (await sent() || (await wait(), await sent()) ? mails : failed).push(subject);
  };

  /* Dieselbe Bedingung wie auf den Seiten (probetraining-slots.mts, onboarding-frei.mts) */
  if (!gcalConfigured() || !(process.env.ONBOARDING_SECRET || "").trim()) {
    await alert("Website kann keine Termine buchen", ["In Netlify fehlt der Zugang zu eurem Google Kalender (GOOGLE_SA_EMAIL, GOOGLE_SA_KEY oder ONBOARDING_SECRET).", BY_HAND]);
    return { unreadable: [], planUntil: "", mails, failed };
  }

  /* So weit wie die Website, den Kursplan sechs Wochen: So sieht die Wache, ob es nach einer Kurspause weitergeht */
  const horizon = now.getTime() + HORIZON_DAYS * DAY, events = new Map<string, GEvent[]>(), down = new Set<string>(), started = Date.now();
  let busy: Awaited<ReturnType<typeof freeBusy>> = {};
  const read = async (ids: string[]) => (await Promise.all(ids.map(async id => {
    try { events.set(id, await inTime(listEvents(id, now, new Date(CALENDARS.classes.includes(id) ? now.getTime() + 42 * DAY : horizon)))); return ""; }
    catch (e) { console.log(`kalender-wache: ${CALENDAR_NAMES[id]} nicht lesbar`, String(e)); if (passing(e)) down.add(id); else down.delete(id); return id; }
  }))).filter(Boolean);
  const own = async () => {
    const ids = Object.values(PERSONAL).flat();
    try { busy = await inTime(freeBusy(ids, now, new Date(horizon))); return ids.filter(id => !busy[id] || busy[id].error); }
    catch (e) { console.log("kalender-wache freeBusy", String(e)); return passing(e) ? [] : ids; }
  };
  const closed = () => Promise.all(TARGETS.map(id => inTime(canWrite(id)).then(ok => ok ? "" : id, () => ""))).then(r => r.filter(Boolean)); // nicht lesbar meldet schon read
  let [missing, blind, readOnly] = await Promise.all([read(IDS), own(), closed()]);
  /* Ein kurzer Aussetzer bei Google ist kein Ausfall: einmal wiederholen. Nicht, wenn Google schon lange hing. */
  if ((missing.length || blind.length) && Date.now() - started < 8000) { await wait(); [missing, blind] = await Promise.all([read(missing), blind.length ? own() : blind]); }

  const account = (process.env.GOOGLE_SA_SUBJECT || process.env.GOOGLE_SA_EMAIL || "").trim(), gone = missing.filter(id => !down.has(id));
  if (gone.length === IDS.length) await alert("Website kann keine Termine buchen", ["Die Website kommt nicht mehr in euren Google Kalender.", BY_HAND,
    "Bitte prüft den Zugang in Netlify (GOOGLE_SA_EMAIL, GOOGLE_SA_KEY, GOOGLE_SA_SUBJECT) und in der Google Admin Konsole."]);
  else if (gone.length) await alert("Website kann keine Termine buchen", [`Die Website kann diese Google Kalender nicht lesen: <strong>${names(gone)}</strong>.`, BY_HAND,
    `Gibt es den Kalender noch, gebt ihn bitte wieder für ${account} frei. Wurde er gelöscht oder ersetzt, braucht die Website die Kennung des neuen (CALENDARS in netlify/functions/lib/onboarding.ts). Danach buchen Kunden wieder direkt.`]);
  else if (missing.length) await alert("Google Kalender heute früh nicht erreichbar", [`Google hat der Website heute früh nicht geantwortet (${names(missing)}).`,
    "Meist erledigt sich das von selbst, dann müsst ihr nichts tun. So lange laufen Probetraining und Onboarding als Anfrage.", "Kommt morgen dieselbe Mail, prüft bitte den Zugang der Website zu Google."]);
  else {
    if (readOnly.length) await alert("Website kann keine Termine eintragen", [`Die Website darf in diese Google Kalender nicht schreiben: <strong>${names(readOnly)}</strong>.`,
      "Kunden sehen freie Zeiten, aber ihre Buchung bricht ab.", `Bitte gebt den Kalender für ${account} mit dem Recht frei, Termine zu ändern.`]);
    if (blind.length) await alert("Website kann kein Personal Training buchen", [`Die Website sieht im eigenen Kalender von Boris nicht, wann er belegt ist (${blind.join(", ")}).`,
      "Personal Training ist deshalb nicht online buchbar, Kunden sehen nur WhatsApp.", `Bitte gebt den Kalender wieder für ${account} frei (Frei oder belegt genügt).`]);
  }

  /* Kursplan nur beurteilen, wenn der Kalender lesbar war */
  let planUntil = "";
  if (!missing.some(id => CALENDARS.classes.includes(id))) {
    const classes = CALENDARS.classes.flatMap(id => events.get(id) || []), end = planEnd(classes, now), before = mails.length + failed.length;
    planUntil = end ? berlinDate(new Date(end - 1)) : "";
    const next = courseDays(classes, now).find(d => d > planUntil), fill = next ? "Ist die Pause so geplant, müsst ihr nichts tun. Sonst tragt bitte die fehlenden Kurse ein." : "Bitte tragt die Kurse der nächsten Wochen ein.";
    if (!planUntil) await alert("Kursplan im Kalender fehlt", [next ? `Im Google Kalender Classes steht der nächste Kurs erst am <strong>${day(next)}</strong>.` : "Im Google Kalender Classes stehen für die nächsten Wochen keine Kurse.", BY_HAND, fill]);
    else if (planDue(Math.round((Date.parse(planUntil) - Date.parse(berlinDate(now))) / DAY))) await alert(`Kursplan im Kalender endet am ${day(planUntil)}`, [
      `Im Google Kalender Classes stehen Kurse nur bis <strong>${day(planUntil)}</strong>${next ? `, danach erst wieder ab ${day(next)}` : ""}.`,
      "Für die Tage danach bietet die Website keine Termine an, weil sie nicht weiß, wann die Coaches Kurse geben.", fill]);

    /* Gegenprobe wie auf der Website: Findet ein Kunde überhaupt eine Zeit? */
    if (!missing.length && mails.length + failed.length === before) {
      const all = (ids: string[]) => ids.flatMap(id => events.get(id) || []);
      const data = { service: all([CALENDARS.service]), classes, absences: all(CALENDARS.absences), appointments: all(CALENDARS.appointments), personal: personalBusy(busy) };
      const none = (["probetraining", "onboarding"] as const).filter(k => !slotsFor(data, k, { from: now, to: new Date(Math.min(horizon, end)), now }).length);
      if (none.length) await alert("Website findet keine freien Zeiten", [`Für <strong>${none.map(k => KINDS[k].label).join(" und ")}</strong> ist in den nächsten drei Wochen keine Zeit online buchbar.`,
        end < horizon ? `Der Kursplan im Google Kalender Classes reicht nur bis ${day(planUntil)}, danach bietet die Website nichts an. ${fill}`
          : "Seid ihr nicht ausgebucht, fehlen meist die Schichten im Google Kalender SERVICE. Die Website erkennt eine Schicht nur, wenn im Titel allein der Vorname steht, zum Beispiel Nic oder Peter Service."]);
    }
  }
  return { unreadable: [...missing.map(id => CALENDAR_NAMES[id]), ...blind], planUntil, mails, failed };
}

export default async () => {
  const r = await runKalenderWache().catch((e): WacheResult => { console.log("kalender-wache", String(e)); return { unreadable: [], planUntil: "", mails: [], failed: [] }; });
  console.log(`kalender-wache: nicht lesbar ${r.unreadable.join(", ") || "keiner"}, Kursplan bis ${r.planUntil || "unbekannt"}, Mails ${r.mails.length}${r.failed.length ? `, nicht verschickt: ${r.failed.join(", ")}` : ""}`);
  return new Response(JSON.stringify(r), { headers: { "Content-Type": "application/json" } });
};
export const config: Config = { schedule: "40 6 * * *" };
