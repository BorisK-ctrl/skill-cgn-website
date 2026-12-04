/* Personal Training: festes Fenster 12:00–20:00 Europe/Berlin, nur Boris, 60 Minuten belegt, letzter Start 19:00,
   Vorlauf 24 Stunden, Horizont 21 Tage. Kollisionen wie im gemeinsamen Modell, plus jeder Termin im Kalender Personal Training.
   Ohne Google. Aufruf: npm run test:pt */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";

register("data:text/javascript," + encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  try { return await next(spec, ctx); }
  catch (e) { if ((spec.startsWith("./") || spec.startsWith("../")) && !/\\.[mc]?[jt]sx?$/.test(spec)) return next(spec + ".ts", ctx); throw e; }
}`));

process.env.ONBOARDING_SECRET = "nur-ein-testgeheimnis-ohne-produktionswert-32";
delete process.env.GOOGLE_SA_EMAIL;
delete process.env.GOOGLE_SA_KEY;
globalThis.fetch = async () => { throw new Error("Netz im Test gesperrt"); };

const lib = await import("../netlify/functions/lib/onboarding.ts");
const book = await import("../netlify/functions/lib/booking.ts");
const mail = await import("../netlify/functions/lib/onboarding-mail.ts");

const DAY = 86400000;
const hm = iso => new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
const ymd = iso => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
const times = ["12:00", "12:30", "13:00", "13:30", "14:00", "14:30", "15:00", "15:30", "16:00", "16:30", "17:00", "17:30", "18:00", "18:30", "19:00"];
const empty = () => ({ service: [], classes: [], absences: [], appointments: [], personal: { boris: { busy: [] } } });
const ev = (summary, start, end, extra = {}) => ({
  summary, status: "confirmed",
  start: start.length === 10 ? { date: start } : { dateTime: start },
  end: end.length === 10 ? { date: end } : { dateTime: end },
  ...extra,
});
const range = (now) => ({ from: now, to: new Date(now.getTime() + lib.HORIZON_DAYS * DAY), now });
const slotsOn = (data, now, day) => lib.slotsFor(data, "personaltraining", range(now)).filter(s => ymd(s.start) === day);

test("Kalender Personal Training ist Konfliktquelle und Zielkalender", () => {
  assert.equal(lib.CALENDARS.personaltraining, "c_f9556f6198dac5de06bc51d128a672ee696e468524829e67f2838f4f0b3bcb4a@group.calendar.google.com");
  assert.equal(lib.KINDS.personaltraining.calendar, lib.CALENDARS.personaltraining);
  assert.ok(lib.CALENDARS.appointments.includes(lib.CALENDARS.personaltraining));
  assert.equal(lib.CALENDARS.appointments.filter(id => id === lib.CALENDARS.personaltraining).length, 1);
  assert.deepEqual(lib.CALENDARS.classes, [
    "c_7cc0ae41a2adbe7729eb7e814141aa9506940dea0351dae300a6caa33cb1a916@group.calendar.google.com",
    "c_a1bb5580b8a05bf5ce6c96d5177ff0ab586604d45063e344a96a731c500a44e7@group.calendar.google.com",
  ]);
  assert.equal(lib.KINDS.personaltraining.durationMin, 60);
  assert.equal(lib.KINDS.personaltraining.sessionMin, 45);
  assert.equal(lib.KINDS.personaltraining.leadHours, 24);
  assert.equal(lib.KINDS.onboarding.durationMin, 90);
  assert.equal(lib.KINDS.probetraining.leadHours, 3);
});

test("Fenster täglich 12:00–19:00, auch Wochenende, ohne Schicht", () => {
  const now = new Date("2026-12-07T09:00:00.000Z"); // Montag 10:00 Berlin
  const slots = lib.slotsFor(empty(), "personaltraining", range(now));
  assert.equal(slots.filter(s => ymd(s.start) === "2026-12-07").length, 0);
  for (const day of ["2026-12-08", "2026-12-12", "2026-12-13", "2026-12-25"]) {
    assert.deepEqual(slotsOn(empty(), now, day).map(s => hm(s.start)), times, day);
  }
  assert.equal(slots.some(s => hm(s.start) === "19:30"), false);
  assert.equal(slots.some(s => hm(s.start) === "11:30"), false);
  for (const s of slots) {
    assert.equal(Date.parse(s.end) - Date.parse(s.start), 60 * 60000);
    assert.deepEqual(s.staff, ["boris"]);
    assert.equal(s.uncertain, false);
  }
  assert.equal(ymd(slots[0].start), "2026-12-08");
  assert.equal(hm(slots.at(-1).start), "19:00");
});

test("Vorlauf genau 24 Stunden, letzter Tag im Horizont", () => {
  const now = new Date("2026-12-08T11:00:00.000Z"); // Dienstag 12:00
  const slots = lib.slotsFor(empty(), "personaltraining", range(now));
  assert.equal(slots.some(s => ymd(s.start) === "2026-12-08"), false);
  const first = slots.find(s => ymd(s.start) === "2026-12-09");
  assert.equal(hm(first.start), "12:00");
  assert.equal(Date.parse(first.start) - now.getTime(), 24 * 3600000);
  const chk = book.checkStart("personaltraining", first.start, now.getTime());
  assert.equal(chk.ok, true);
  const tooSoon = book.checkStart("personaltraining", new Date(now.getTime() + 23 * 3600000).toISOString(), now.getTime());
  assert.equal(tooSoon.ok, false);
  const late = book.checkStart("personaltraining", "2026-12-09T18:30:00.000Z", now.getTime()); // 19:30 Berlin
  assert.equal(late.ok, false);
  const sunday = book.checkStart("personaltraining", "2026-12-13T11:00:00.000Z", now.getTime()); // Sonntag 12:00
  assert.equal(sunday.ok, true);
});

test("Sommerzeit: 12:00 und 19:00 bleiben auf der Berliner Uhr", () => {
  const now = new Date("2026-03-27T09:00:00.000Z"); // Freitag 10:00, vor der Umstellung
  const day = slotsOn(empty(), now, "2026-03-29").map(s => hm(s.start));
  assert.deepEqual(day, times);
});

test("Konflikte, die Boris im gemeinsamen Modell belegen", () => {
  const now = new Date("2026-12-07T09:00:00.000Z");
  const day = "2026-12-08";
  const open = () => slotsOn(empty(), now, day).map(s => hm(s.start));
  assert.deepEqual(open(), times);

  const shift = empty();
  shift.service.push(ev("Boris Service", "2026-12-08T12:00:00+01:00", "2026-12-08T20:00:00+01:00"));
  assert.deepEqual(slotsOn(shift, now, day).map(s => hm(s.start)), times);

  const arzt = empty();
  arzt.service.push(ev("Boris Arzt", "2026-12-08T16:00:00+01:00", "2026-12-08T17:00:00+01:00"));
  const afterArzt = slotsOn(arzt, now, day).map(s => hm(s.start));
  for (const t of ["15:30", "16:00", "16:30"]) assert.equal(afterArzt.includes(t), false, t);
  assert.ok(afterArzt.includes("15:00"));
  assert.ok(afterArzt.includes("17:00"));

  const kurs = empty();
  kurs.classes.push(ev("HYROX Boris", "2026-12-08T14:00:00+01:00", "2026-12-08T15:00:00+01:00"));
  const afterClass = slotsOn(kurs, now, day).map(s => hm(s.start));
  for (const t of ["13:30", "14:00", "14:30"]) assert.equal(afterClass.includes(t), false, t);
  assert.ok(afterClass.includes("13:00"));
  assert.ok(afterClass.includes("15:00"));

  const noah = empty();
  noah.classes.push(ev("HYROX Noah", "2026-12-08T14:00:00+01:00", "2026-12-08T15:00:00+01:00"));
  assert.deepEqual(slotsOn(noah, now, day).map(s => hm(s.start)), times);

  const urlaub = empty();
  urlaub.absences.push(ev("Boris Urlaub", "2026-12-09", "2026-12-10"));
  assert.equal(slotsOn(urlaub, now, "2026-12-09").length, 0);
  assert.equal(slotsOn(urlaub, now, day).length, times.length);

  const alle = empty();
  alle.absences.push(ev("Studio zu", "2026-12-09", "2026-12-10"));
  assert.equal(slotsOn(alle, now, "2026-12-09").length, 0);

  const termin = empty();
  termin.appointments.push(ev("Erstgespräch Boris", "2026-12-08T18:00:00+01:00", "2026-12-08T19:00:00+01:00"));
  const afterTermin = slotsOn(termin, now, day).map(s => hm(s.start));
  for (const t of ["17:30", "18:00", "18:30"]) assert.equal(afterTermin.includes(t), false, t);
  assert.ok(afterTermin.includes("19:00"));

  const fremd = empty();
  fremd.appointments.push(ev("Anna Schmidt", "2026-12-08T15:00:00+01:00", "2026-12-08T16:00:00+01:00", { calendarId: lib.CALENDARS.onboarding }));
  assert.deepEqual(slotsOn(fremd, now, day).map(s => hm(s.start)), times);

  const ptCal = empty();
  ptCal.appointments.push(ev("Anna Schmidt", "2026-12-08T15:00:00+01:00", "2026-12-08T16:00:00+01:00", { calendarId: lib.CALENDARS.personaltraining }));
  const afterPt = slotsOn(ptCal, now, day).map(s => hm(s.start));
  for (const t of ["14:30", "15:00", "15:30"]) assert.equal(afterPt.includes(t), false, t);
  assert.ok(afterPt.includes("14:00"));
  assert.ok(afterPt.includes("16:00"));

  const busy = empty();
  busy.personal.boris.busy.push({ start: "2026-12-08T18:00:00+01:00", end: "2026-12-08T19:00:00+01:00" });
  const afterBusy = slotsOn(busy, now, day).map(s => hm(s.start));
  for (const t of ["17:30", "18:00", "18:30"]) assert.equal(afterBusy.includes(t), false, t);
  assert.ok(afterBusy.includes("17:00"));
  assert.ok(afterBusy.includes("19:00"));
});

test("Nicht lesbarer Kalender von Boris: keine Zeiten", () => {
  const now = new Date("2026-12-07T09:00:00.000Z");
  const data = empty();
  data.personal.boris = { busy: [], error: "notFound" };
  assert.equal(lib.borisCalendarBlocked(data), true);
  assert.equal(lib.slotsFor(data, "personaltraining", range(now)).length, 0);
  const missing = empty();
  missing.personal = {};
  assert.equal(lib.slotsFor(missing, "personaltraining", range(now)).length, 0);
});

test("Onboarding bleibt an die Schicht gebunden und liest den PT-Kalender als Konflikt", () => {
  const now = new Date("2026-12-07T09:00:00.000Z");
  assert.equal(lib.slotsFor(empty(), "onboarding", range(now)).length, 0);
  const data = empty();
  data.service.push(ev("Boris", "2026-12-08T09:00:00+01:00", "2026-12-08T13:00:00+01:00"));
  const open = lib.slotsFor(data, "onboarding", range(now));
  assert.ok(open.some(s => hm(s.start) === "10:00" && s.staff.includes("boris")));
  data.appointments.push(ev("Lisa - Personal Training (Boris)", "2026-12-08T10:00:00+01:00", "2026-12-08T11:00:00+01:00", { calendarId: lib.CALENDARS.personaltraining }));
  const blocked = lib.slotsFor(data, "onboarding", range(now));
  assert.equal(blocked.some(s => hm(s.start) === "10:00"), false);
});

test("Zellensperren überlappen zwischen Personal Training, Probetraining und Onboarding", () => {
  const start = Date.parse("2026-12-08T11:00:00.000Z");
  const pt = book.lockCells("personaltraining", start);
  const probe = book.lockCells("probetraining", start);
  const onb = book.lockCells("onboarding", start);
  assert.equal(pt.length, 2);
  assert.equal(probe.length, 1);
  assert.equal(onb.length, 3);
  assert.equal(pt[0], probe[0]);
  assert.ok(pt.every(c => onb.includes(c)));
  assert.equal(book.lockCells("probetraining", start + 30 * 60000)[0], pt[1]);
});

test("Kundenkalender nennt Personal Training mit Boris und die Adresse", () => {
  const start = "2026-12-08T11:00:00.000Z";
  const end = lib.sessionEnd("personaltraining", start);
  assert.equal(Date.parse(end) - Date.parse(start), 45 * 60000);
  const ics = book.icsFile("personaltraining", start, end);
  assert.match(ics, /SUMMARY:Personal Training mit Boris – SKILL CGN/);
  assert.match(ics, /LOCATION:SKILL CGN\\, Herzogstraße 16–20\\, 50667 Köln/);
  assert.match(ics, /45 Minuten Personal Training mit Boris/);
  const link = decodeURIComponent(book.googleCalLink("personaltraining", start, end));
  assert.match(link, /Personal Training mit Boris – SKILL CGN/);
  assert.match(link, /Herzogstraße 16–20, 50667 Köln/);
  const onb = book.icsFile("onboarding", start, lib.sessionEnd("onboarding", start));
  assert.match(onb, /SUMMARY:Onboarding bei SKILL CGN/);
  assert.match(onb, /LOCATION:SKILL CGN\\, Herzogstraße 16-20\\, 50667 Köln/);
  assert.match(onb, /Sportklamotten/);
});

test("Bestätigungsmail an den Kunden ohne Technogym-App", () => {
  const start = "2026-12-08T11:00:00.000Z";
  const end = lib.sessionEnd("personaltraining", start);
  const m = mail.onboardingCustomerMail({ kind: "personaltraining", name: "Ada Lovelace", email: "ada@example.com", phone: "+491701234567", start, end, coach: "Boris", coachFull: "Boris Kurowski", google: "https://example.test/g", ics: "https://example.test/i", minutes: 45 });
  assert.match(m.subject, /^Dein Personal Training:/);
  assert.match(m.text, /45 Minuten/);
  assert.match(m.text, /Herzogstraße 16–20, 50667 Köln/);
  assert.match(m.text, /Mit Boris/);
  assert.equal(m.text.includes("technogym") || m.text.includes("mywellness"), false);
  assert.equal(m.html.includes("mywellness"), false);
  const onb = mail.onboardingCustomerMail({ kind: "onboarding", name: "Ada Lovelace", email: "ada@example.com", start, end: lib.sessionEnd("onboarding", start), coach: "Boris", coachFull: "Boris Kurowski", google: "https://example.test/g", ics: "https://example.test/i", minutes: 90 });
  assert.match(onb.text, /mywellness/);
});

test("Token trägt die Art personaltraining", () => {
  const tok = lib.signToken({ n: "Ada Lovelace", e: "ada@example.com", p: "+491701234567", k: "personaltraining", s: 1 }, 1);
  const back = lib.verifyToken(tok);
  assert.equal(back.k, "personaltraining");
  assert.equal(back.s, 1);
  assert.equal(lib.tokenKind(back.k), "personaltraining");
  assert.equal(lib.tokenKind("probetraining"), "probetraining");
  assert.equal(lib.tokenKind("etwas-anderes"), "onboarding");
});

test("Seite ist ungelistet", () => {
  const sitemap = readFileSync(new URL("../public/sitemap.xml", import.meta.url), "utf8");
  assert.equal(sitemap.includes("personal-training-buchen"), false);
  assert.equal(sitemap.includes("/personal-training<"), true);
  for (const file of ["src/components/Navbar.tsx", "src/components/Footer.tsx", "src/pages/PersonalTraining.tsx"]) {
    assert.equal(readFileSync(new URL("../" + file, import.meta.url), "utf8").includes("personal-training-buchen"), false, file);
  }
  const routes = readFileSync(new URL("../src/routes.ts", import.meta.url), "utf8");
  assert.match(routes, /path: "\/personal-training-buchen"[\s\S]{0,240}noindex,nofollow/);
});

test("Ohne Google oder Geheimnis liefert die Slots-Schnittstelle einen Fallback", async () => {
  const slots = (await import("../netlify/functions/personal-training-slots.mts")).default;
  const start = (await import("../netlify/functions/personal-training-start.mts")).default;
  const closed = await slots(new Request("http://local/api/personal-training/slots"));
  assert.equal(closed.status, 200);
  const body = await closed.json();
  assert.equal(body.available, false);
  assert.equal(body.anfrage, undefined);
  const noLead = await start(new Request("http://local/api/personal-training/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ firstname: "Ada", lastname: "Lovelace", email: "ada@example.com", phone: "+491701234567", plz: "50667" }) }));
  assert.equal((await noLead.json()).available, false);

  process.env.GOOGLE_SA_EMAIL = "website@example.iam.gserviceaccount.com";
  process.env.GOOGLE_SA_KEY = "-----BEGIN PRIVATE KEY-----\nNUR-TEST\n-----END PRIVATE KEY-----";
  const bad = await start(new Request("http://local/api/personal-training/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }));
  assert.equal(bad.status, 400);
  const ok = await start(new Request("http://local/api/personal-training/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ firstname: "Ada", lastname: "Lovelace", email: "ada@example.com", phone: "0176123456" }) }));
  const issued = await ok.json();
  assert.equal(issued.available, true);
  assert.equal(lib.verifyToken(issued.t).k, "personaltraining");
  const down = await slots(new Request("http://local/api/personal-training/slots"));
  assert.equal((await down.json()).available, false);
});
