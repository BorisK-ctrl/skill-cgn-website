/* Direktbuchung mit dem Kurskalender "Classes" (seit Ende Dezember 2026) und Kalenderwache. Ende Dezember 2026 wurden Kalender gelöscht, aus denen die Website
   die freien Zeiten rechnet, danach gab es nur noch Wunschtermine. Google ist hier nachgestellt (fetch ist gesperrt, jede andere Adresse wirft), die
   echten Functions laufen von der Anfrage bis zum Kalendereintrag. Erfundene Personen. Aufruf: npm run test:kalender */
import { test, beforeEach, mock } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { register } from "node:module";

register("data:text/javascript," + encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  try { return await next(spec, ctx); }
  catch (e) { if ((spec.startsWith("./") || spec.startsWith("../")) && !/\\.[mc]?[jt]sx?$/.test(spec)) return next(spec + ".ts", ctx); throw e; }
}`));
process.env.ONBOARDING_SECRET = "nur-ein-testgeheimnis-ohne-produktionswert-32";
process.env.GOOGLE_SA_EMAIL = "test@example.iam.gserviceaccount.com";
process.env.GOOGLE_SA_KEY = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" });
process.env.RESEND_API_KEY = "re_test_nur_lokal";

/* ---------- nachgestelltes Google: Termine je Kalender, ein Kalender ohne Eintrag antwortet wie ein gelöschter mit 404 ---------- */
let cal = {}, mails = [], google = "ok", boris = "ok", rolle = {}, mailFehler = 0;
const at = (e, k) => Date.parse(e[k].dateTime || `${e[k].date}T00:00:00+01:00`);
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url));
  if (u.href === "https://api.resend.com/emails") { if (mailFehler-- > 0) return Response.json({}, { status: 500 }); mails.push(JSON.parse(init.body)); return Response.json({}); }
  if (u.href === "https://oauth2.googleapis.com/token") return Response.json({ access_token: "test", expires_in: 3600 });
  if (google !== "ok") return Response.json({ error: { message: "Backend Error" } }, { status: google === "langsam" ? 503 : 400 });
  if (u.href === "https://www.googleapis.com/calendar/v3/freeBusy") return Response.json({ calendars: Object.fromEntries(JSON.parse(init.body).items.map(i => [i.id, boris === "ok" ? { busy: [] } : { busy: [], errors: [{ reason: "notFound" }] }])) });
  const m = u.hostname === "www.googleapis.com" && u.pathname.match(/^\/calendar\/v3\/calendars\/([^/]+)\/events$/);
  if (!m) throw new Error("Netz im Test gesperrt: " + url);
  const list = cal[decodeURIComponent(m[1])];
  if (!list) return Response.json({ error: { code: 404, message: "Not Found", errors: [{ reason: "notFound" }] } }, { status: 404 });
  if (u.searchParams.get("fields") === "accessRole") return Response.json({ accessRole: rolle[decodeURIComponent(m[1])] || "owner" });
  if (init.method === "POST") { const e = { status: "confirmed", ...JSON.parse(init.body) }; list.push(e); return Response.json(e); }
  const from = Date.parse(u.searchParams.get("timeMin")), to = Date.parse(u.searchParams.get("timeMax"));
  return Response.json({ items: list.filter(e => at(e, "start") < to && at(e, "end") > from) });
};
const realLog = console.log; console.log = () => {};

const lib = await import("../netlify/functions/lib/onboarding.ts");
const book = await import("../netlify/functions/lib/booking.ts");
const { runKalenderWache, planDue } = await import("../netlify/functions/kalender-wache.mts");
const slots = (await import("../netlify/functions/probetraining-slots.mts")).default;
const frei = (await import("../netlify/functions/onboarding-frei.mts")).default;
const ptSlots = (await import("../netlify/functions/personal-training-slots.mts")).default;
const start = (await import("../netlify/functions/probetraining-start.mts")).default;
const buchen = (await import("../netlify/functions/onboarding-book.mts")).default;
console.log = realLog;

const C = lib.CALENDARS, ERST = C.appointments.find(id => lib.CALENDAR_NAMES[id] === "Erstgespräch");
const ymd = d => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(d));
const hm = d => new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(d));
const ev = (summary, day, from, to, extra = {}) => ({ id: Math.random().toString(36).slice(2), status: "confirmed", summary, start: { dateTime: `${day}T${from}:00+01:00` }, end: { dateTime: `${day}T${to}:00+01:00` }, ...extra });
const course = (who, full, day, from, to, title = "HYROX") => ev(`${title} ${who} (1/24)`.replace("  ", " "), day, from, to, { description: `Trainer: ${full}\nTeilnehmer: 1/24 (Stand 02.01.2027, Magicline)` });
const dates = (from, to) => { const out = []; for (let t = Date.parse(from + "T12:00:00Z"); t <= Date.parse(to + "T12:00:00Z"); t += 86400000) out.push(new Date(t).toISOString().slice(0, 10)); return out; };

/* Samstag, 02.01.2027, 15:00 Uhr in Köln. Peter hat montags Frühdienst, Nic dienstags Spätdienst, auch im Februar. Der Kursplan steht bis 31.01. */
let now, tests = 0;
const START = Date.parse("2027-01-02T14:00:00Z");
const setNow = t => { now = t; mock.timers.setTime(t); };
beforeEach(() => {
  /* Die offenen Seiten merken sich die Zeiten 15 Sekunden: jeder Test beginnt zehn Minuten später als der vorige, jeder Abruf 20 Sekunden später */
  mock.timers.reset(); now = START + tests++ * 600000; mock.timers.enable({ apis: ["Date"], now });
  mails = []; google = boris = "ok"; rolle = {}; mailFehler = 0; cal = Object.fromEntries(Object.keys(lib.CALENDAR_NAMES).map(id => [id, []]));
  for (const d of dates("2027-01-02", "2027-02-28")) { const w = new Date(d + "T12:00:00Z").getUTCDay(); if (w === 1) cal[C.service].push(ev("Peter", d, "07:00", "14:00")); if (w === 2) cal[C.service].push(ev("Nic Service", d, "14:00", "22:00")); }
  for (const d of dates("2027-01-02", "2027-01-31")) {
    const w = new Date(d + "T12:00:00Z").getUTCDay();
    cal[C.classes[0]].push(course("Boris", "Boris Kurowski", d, "07:00", "07:50"));
    if (w === 1) cal[C.classes[0]].push(course("Peter", "Peter Schaale", d, "11:30", "12:20"));
    if (w === 2) cal[C.classes[0]].push(course("Nic", "Nic Müller", d, "19:30", "20:20"));
  }
});
/** Abruf wie von der Seite */
const get = async fn => { setNow(now + 20000); const r = await fn(new Request("https://skill-studios.com/api/test", { headers: { "x-nf-client-connection-ip": "203.0.113.7" } })); assert.equal(r.status, 200); return r.json(); };
const quiet = async fn => { console.log = () => {}; try { return await fn(); } finally { console.log = realLog; } };
const times = (j, day) => (j.byDay[day] || []).map(s => hm(s.start));
const MO = "2027-01-04", DI = "2027-01-05";

test("Jeder Kalender der Liste hat einen Namen, gelöschte stehen nicht mehr darin", () => {
  const all = [C.service, ...C.classes, ...C.absences, ...C.appointments, C.onboarding, C.probetraining, C.personaltraining];
  for (const id of all) assert.ok(lib.CALENDAR_NAMES[id], id);
  assert.equal(new Set(Object.values(lib.CALENDAR_NAMES)).size, Object.keys(lib.CALENDAR_NAMES).length);
  for (const dead of ["c_7cc0ae41", "c_a1bb5580", "c_fdeef1e9"]) assert.ok(!all.some(id => id.startsWith(dead)), dead);
});

test("Mit allen Kalendern bucht der Kunde direkt, Kurse aus Classes sind frei gehalten", async () => {
  const j = await get(slots);
  assert.equal(j.available, true); assert.equal(j.anfrage, undefined);
  assert.deepEqual(times(j, MO), ["07:00", "07:30", "08:00", "08:30", "09:00", "09:30", "10:00", "10:30", "11:00", "12:30", "13:00", "13:30"]);
  assert.deepEqual(times(j, DI).filter(t => t >= "18:30"), ["18:30", "19:00", "20:30", "21:00", "21:30"]);
  const o = await get(frei); assert.equal(o.available, true); assert.ok(times(o, MO).includes("08:00"));
});

test("Fehlt ein einziger Kalender, zeigen beide Seiten Wunschtermine statt falscher Zeiten", async () => {
  for (const id of [C.classes[0], ERST]) {
    const keep = cal[id]; delete cal[id];
    for (const fn of [slots, frei]) { const j = await quiet(() => get(fn)); assert.equal(j.available, false); assert.equal(j.anfrage, true); assert.ok(Object.keys(j.byDay).length); }
    cal[id] = keep;
  }
  assert.equal((await get(slots)).available, true, "sobald der Kalender wieder da ist, geht es von selbst weiter");
});

test("Nur die Zeile Trainer nennt den Coach: er gilt als belegt", async () => {
  cal[C.classes[0]].push(ev("Open Gym (0/24)", MO, "09:00", "09:50", { description: "Trainer: Peter Schaale\nTeilnehmer: 0/24" }));
  const t = times(await get(slots), MO);
  assert.ok(!t.includes("09:00") && !t.includes("09:30")); assert.ok(t.includes("08:30") && t.includes("10:00"));
  /* Kurs eines anderen Coaches blockt niemanden, auch wenn nur die Zeile Trainer ihn nennt */
  cal[C.classes[0]].push(ev("Open Gym (0/24)", MO, "08:00", "08:50", { description: "Trainer: Saidu Beispiel" }));
  assert.ok(times(await get(slots), MO).includes("08:00"));
  /* Kurs mit Vertretung: Wer ihn gibt, steht nicht fest, einer bleibt dafür frei. Nennt die Zeile einen anderen Coach, blockt der Kurs niemanden mehr */
  cal[C.classes[0]].push(ev("Open Gym", MO, "12:30", "13:20", { description: "Trainer: Vertretung für Noah" }), ev("Open Gym", MO, "13:30", "14:00", { description: "Trainer: Antonia statt Noah" }));
  const u = times(await get(slots), MO); assert.ok(!u.includes("12:30") && !u.includes("13:00")); assert.ok(u.includes("13:30"));
  /* Kurs ohne festen Coach: Peter ist allein im Dienst und müsste ihn geben, auch wenn ein anderer Name danebensteht */
  for (const [title, line] of [["Open Gym", "noch offen (laut SERVICE-Kalender ist Noah im Dienst)"], ["Open Gym", "noch offen, sonst Mario"], ["Open Gym", "Vertretung für Antonia"], ["HYROX Antonia (0/24)", "noch offen"], ["HYROX Noah (0/24)", "Vertretung gesucht"]]) {
    const e = ev(title, MO, "10:00", "10:50", { description: `Trainer: ${line}` }); cal[C.classes[0]].push(e);
    assert.ok(!times(await get(slots), MO).includes("10:00"), `${title}: ${line}`); cal[C.classes[0]].splice(cal[C.classes[0]].indexOf(e), 1);
  }
  assert.ok(times(await get(slots), MO).includes("10:00"));
  /* Zwei im Dienst: Steht Peter fest, bleibt Noah buchbar. Steht nur "evtl. Peter" da, könnte es jeder der beiden sein, dann lieber keine Zeit */
  const two = { service: [ev("Peter", MO, "07:00", "14:00"), ev("Noah", MO, "07:00", "14:00")], absences: [], appointments: [], personal: { boris: { busy: [] } },
    classes: [ev("Open Gym", MO, "09:00", "09:50", { description: "Trainer: Peter Schaale" }), ev("Open Gym", MO, "12:00", "12:30", { description: "Trainer: evtl. Peter" })] };
  const both = lib.slotsFor(two, "probetraining", { from: new Date(now), to: new Date(now + 3 * 86400000), now: new Date(now) }), who = t => both.find(s => hm(s.start) === t)?.staff;
  assert.deepEqual(who("09:00"), ["noah"]); assert.deepEqual(who("10:00"), ["peter", "noah"]); assert.equal(who("12:00"), undefined);
});

test("Coach noch offen: Die Zeit bleibt frei für diesen Termin, auch wenn die Zeile einen anderen Coach erwähnt", async () => {
  for (const line of ["Coach: noch offen (laut SERVICE-Kalender ist Noah 07:00–14:00 im Dienst)", "Trainer: noch offen", "Coach: offen", "Trainer: wird gesucht, evtl. Noah", "Coach: Noah (noch offen)", "Trainer: Vertretung für Noah", "Coach: evtl. Noah", "Coach: Nicole Beispiel"]) {
    cal[C.probetraining] = [ev("Probetraining Mara Beispiel", MO, "11:00", "11:30", { description: `Kunde: Mara Beispiel\n${line}` })];
    const t = times(await get(slots), MO);
    assert.ok(!t.includes("11:00"), line); assert.ok(t.includes("10:30"), line);
  }
  /* In Google von Hand bearbeitet: Die Beschreibung ist dann HTML */
  for (const html of ["<p>Kunde: Mara Beispiel<br>Coach:&nbsp;<b>Noah Wengenroth</b><br>Notiz: Peter weiß Bescheid</p>", "Kunde: Mara Beispiel<div>Coach: Noah Wengenroth</div><div>Notiz: Peter weiß Bescheid</div>", "<ul><li>Mara Beispiel</li><li>Trainer: Noah Wengenroth</li><li>Peter weiß Bescheid</li></ul>", "Kunde: Mara Beispiel\nCoach:\u00a0Noah Wengenroth"]) {
    cal[C.probetraining] = [ev("Probetraining Mara Beispiel", MO, "11:00", "11:30", { description: html })];
    assert.ok(times(await get(slots), MO).includes("11:00"), html);
  }
  /* Über die Website bei Noah gebucht, Noah fällt aus, das Team schreibt "noch offen": Peter muss übernehmen */
  const web = { extendedProperties: { private: { source: "website-probetraining", staff: "noah", kind: "probetraining" } } };
  cal[C.probetraining] = [ev("Mara Beispiel - Probetraining (Noah)", MO, "11:00", "11:30", { description: "Probetraining über skill-studios.com\nCoach: noch offen", ...web })];
  assert.ok(!times(await get(slots), MO).includes("11:00"));
  cal[C.probetraining][0].description = "Probetraining über skill-studios.com\nCoach: Noah Wengenroth"; assert.ok(times(await get(slots), MO).includes("11:00"));
  /* Gegenprobe: Steht Noah wirklich fest, bleibt Peter buchbar */
  cal[C.probetraining] = [ev("Probetraining Mara Beispiel", MO, "11:00", "11:30", { description: "Coach: Noah Wengenroth" })];
  assert.ok(times(await get(slots), MO).includes("11:00"));
});

test("Personal Training mit Zeile Trainer: Boris belegt nur Boris, nicht Nic", async () => {
  cal[C.personaltraining] = [ev("Personal Training – Lisa Beispiel", DI, "18:30", "19:30", { description: "Trainer: Boris Kurowski\nTelefon: 0170 1234567" })];
  assert.ok(times(await get(slots), DI).includes("18:30"));
  cal[C.personaltraining] = [ev("Personal Training – Lisa Beispiel", DI, "18:30", "19:30")];
  assert.ok(!times(await get(slots), DI).includes("18:30"), "ohne Angabe bleibt Nic vorsichtshalber belegt");
});

test("Keine Termine nach dem letzten Tag mit Kursen, auch wenn Schichten eingetragen sind", async () => {
  const on20 = new Date("2027-01-20T09:00:00Z"), days = async () => Object.keys(await book.freeByDay("probetraining", on20)).sort();
  assert.deepEqual(await days(), ["2027-01-25", "2027-01-26"], "Februar hat Schichten, aber noch keinen Kursplan");
  for (const d of dates("2027-02-01", "2027-02-28")) cal[C.classes[0]].push(course("Boris", "Boris Kurowski", d, "07:00", "07:50"));
  assert.deepEqual(await days(), ["2027-01-25", "2027-01-26", "2027-02-01", "2027-02-02", "2027-02-08", "2027-02-09"]);
  /* Beim Buchen gilt dasselbe, auch ein Direktaufruf kommt nicht an der Grenze vorbei */
  setNow(on20.getTime()); const p = { name: "Mara Beispiel", email: "mara.beispiel@example.org" };
  assert.equal((await book.bookAppointment("probetraining", p, "2027-02-01T09:00:00.000Z")).ok, true);
  cal[C.classes[0]] = cal[C.classes[0]].filter(e => e.start.dateTime < "2027-02-01"); cal[C.probetraining] = [];
  assert.equal((await book.bookAppointment("probetraining", p, "2027-02-08T09:00:00.000Z")).status, 409); assert.equal(cal[C.probetraining].length, 0);
  /* Ein Tag ohne Kurse mitten im Plan bleibt buchbar */
  cal[C.classes[0]] = cal[C.classes[0]].filter(e => !e.start.dateTime.startsWith("2027-01-25"));
  assert.ok((await days()).includes("2027-01-25")); assert.equal((await book.bookAppointment("probetraining", p, "2027-01-25T09:00:00.000Z")).ok, true);
});

test("Ohne einen einzigen Kurs im Kalender: Wunschtermine", async () => {
  cal[C.classes[0]] = [];
  const j = await quiet(() => get(slots)); assert.equal(j.available, false); assert.equal(j.anfrage, true);
});

test("Ein einzelnes Event nach dem Ende des Kursplans gibt die Tage davor nicht frei, weder auf der Seite noch beim Buchen", async () => {
  cal[C.classes[0]].push(ev("HYROX Simulation", "2027-02-06", "10:00", "13:00", { description: "Trainer: Nathalie Beispiel" }));
  const on20 = new Date("2027-01-20T09:00:00Z"); setNow(on20.getTime());
  assert.deepEqual(Object.keys(await book.freeByDay("probetraining", on20)).sort(), ["2027-01-25", "2027-01-26"]);
  assert.equal((await book.bookAppointment("probetraining", { name: "Mara Beispiel", email: "mara.beispiel@example.org" }, "2027-02-01T09:00:00.000Z")).status, 409);
  /* Der Plan beginnt erst in zwei Wochen: bis dahin Wunschtermine statt Zeiten, zu denen vielleicht Kurse laufen */
  cal[C.classes[0]] = cal[C.classes[0]].filter(e => e.start.dateTime >= "2027-02-06"); setNow(now + 60000);
  assert.equal((await quiet(() => get(slots))).anfrage, true);
});

test("Am Ende des Kursplans gibt es Wunschtermine statt einer leeren Seite", async () => {
  setNow(Date.parse("2027-01-29T09:00:00Z")); // Freitag, bis zum letzten Kurs am Sonntag hat niemand mehr Dienst
  for (const fn of [slots, frei]) { const j = await quiet(() => get(fn)); assert.equal(j.available, false); assert.equal(j.anfrage, true); assert.ok(Object.keys(j.byDay).length); }
});

test("Kursplan: Ende des letzten Tages in Köln, abgesagte Kurse und ganztägige Einträge zählen nicht", () => {
  const heute = new Date("2027-01-28T09:00:00Z");
  assert.equal(lib.planEnd([], heute), 0);
  const last = ev("HYROX Nic (0/24)", "2027-01-31", "23:30", "23:59"), off = { ...ev("HYROX", "2027-02-03", "10:00", "11:00"), status: "cancelled" };
  assert.equal(new Date(lib.planEnd([last, off, { summary: "Ferien", start: { date: "2027-03-01" }, end: { date: "2027-03-02" } }], heute)).toISOString(), "2027-01-31T23:00:00.000Z");
  /* Bis zu fünf Tage bis zum nächsten Kurstag gehören zum Plan (Ostern), danach ist er zu Ende */
  const on = d => ev("HYROX Nic (0/24)", d, "10:00", "11:00"), bis = (...d) => new Date(lib.planEnd(d.map(on), heute)).toISOString().slice(0, 10);
  assert.equal(bis("2027-01-28", "2027-02-02"), "2027-02-02"); assert.equal(bis("2027-01-28", "2027-02-03"), "2027-01-28"); assert.equal(bis("2027-01-27", "2027-02-02"), "2027-02-02");
  assert.equal(lib.planEnd([on("2027-02-03")], heute), 0);
});

test("Buchen: Termin landet im Kalender Probetraining, danach ist die Zeit weg, eine belegte Zeit wird abgelehnt", async () => {
  const p = { name: "Mara Beispiel", email: "mara.beispiel@example.org" }, start = "2027-01-04T09:00:00.000Z"; // 10:00 Uhr
  const r = await book.bookAppointment("probetraining", p, start);
  assert.equal(r.ok, true); assert.equal(r.staff.key, "peter"); assert.equal(cal[C.probetraining].length, 1);
  assert.match(cal[C.probetraining][0].description, /^Coach: Peter Schaale$/m);
  assert.ok(!times(await get(slots), MO).includes("10:00"));
  assert.equal((await book.bookAppointment("probetraining", { ...p, email: "b@example.org" }, start)).status, 409);
  cal[C.probetraining].push(ev("Probetraining Jan Beispiel", MO, "11:00", "11:30", { description: "Coach: noch offen (laut SERVICE ist Noah im Dienst)" }));
  assert.equal((await book.bookAppointment("probetraining", { ...p, email: "c@example.org" }, "2027-01-04T10:00:00.000Z")).status, 409);
  assert.equal(cal[C.probetraining].length, 2);
});

/** Absenden wie von der Seite, jeder Kunde mit eigenem Anschluss */
const post = async (fn, body, ip) => { const r = await fn(new Request("https://skill-studios.com/api/test", { method: "POST", headers: { "content-type": "application/json", "x-nf-client-connection-ip": ip }, body: JSON.stringify(body) })); return { status: r.status, ...(await r.json()) }; };
const kunde = async (firstname, ip) => (await post(start, { firstname, lastname: "Beispiel", email: `${firstname.toLowerCase()}@example.org`, phone: "0170 1234567", plz: "50667", usc: "nein" }, ip)).t;

test("Ganzer Weg über die echten Functions: Anfrage, Termin im Kalender, Mail an Kunde und Team, kein zweiter Termin", async () => {
  const t = await kunde("Mara", "198.51.100.1"), r = await quiet(() => post(buchen, { t, start: "2027-01-04T09:00:00.000Z" }, "198.51.100.1"));
  assert.equal(r.status, 200); assert.equal(r.ok, true); assert.equal(r.coach, "Peter"); assert.equal(cal[C.probetraining].length, 1);
  assert.deepEqual(mails.map(m => [m.to].flat()[0]).sort(), ["info@skill-studios.com", "mara@example.org"]);
  assert.match(mails.find(m => [m.to].flat()[0].startsWith("info@")).subject, /^Probetraining gebucht: /);
  const again = await quiet(() => post(buchen, { t, start: "2027-01-04T07:00:00.000Z" }, "198.51.100.1")); assert.equal(again.status, 409); assert.equal(again.alreadyBooked, true); assert.equal(cal[C.probetraining].length, 1);
});

test("Zwei Kunden buchen dieselbe Zeit gleichzeitig: genau einer bekommt sie", async () => {
  const ts = [await kunde("Lena", "198.51.100.2"), await kunde("Jan", "198.51.100.3")];
  const rs = await quiet(() => Promise.all(ts.map((t, i) => post(buchen, { t, start: "2027-01-04T09:30:00.000Z" }, `198.51.100.${2 + i}`))));
  assert.deepEqual(rs.map(r => r.status).sort(), [200, 409]); assert.equal(cal[C.probetraining].length, 1);
});

test("Google fällt genau beim Buchen aus: kein Termin, der nächste Versuch klappt", async () => {
  const t = await kunde("Ida", "198.51.100.4"), body = { t, start: "2027-01-04T08:00:00.000Z" };
  const weg = cal[C.classes[0]]; delete cal[C.classes[0]];
  assert.equal((await quiet(() => post(buchen, body, "198.51.100.4"))).status, 502); assert.equal(cal[C.probetraining].length, 0);
  cal[C.classes[0]] = weg; assert.equal((await quiet(() => post(buchen, body, "198.51.100.4"))).status, 200); assert.equal(cal[C.probetraining].length, 1);
});

/* ---------- Kalenderwache ---------- */
const wache = (o = {}) => quiet(() => runKalenderWache({ now: new Date(now), wait: async () => {}, ...o }));

test("Wache: Alles lesbar und Kursplan lang genug, keine Mail", async () => {
  const r = await wache(); assert.deepEqual(r, { unreadable: [], planUntil: "2027-01-31", mails: [], failed: [] }); assert.equal(mails.length, 0);
});

test("Wache: Ein gelöschter Kalender steht mit Namen in der Mail ans Team", async () => {
  delete cal[C.classes[0]]; delete cal[ERST];
  const r = await wache(); assert.deepEqual(r.unreadable, ["Classes", "Erstgespräch"]);
  assert.equal(mails.length, 1); assert.deepEqual(mails[0].to, ["info@skill-studios.com"]); assert.equal(mails[0].subject, "Website kann keine Termine buchen");
  assert.match(mails[0].html, /Classes, Erstgespräch/); assert.match(mails[0].html, /von Hand bestätigen/);
});

test("Wache: Kein Zugang zu Google, eigener Hinweis, auch wenn in Netlify eine Variable fehlt", async () => {
  google = "aus"; const r = await wache(); assert.equal(r.unreadable.length, 10); assert.equal(mails.length, 1); assert.match(mails[0].html, /kommt nicht mehr in euren Google Kalender/);
  google = "ok";
  for (const k of ["GOOGLE_SA_KEY", "GOOGLE_SA_EMAIL", "ONBOARDING_SECRET"]) {
    const keep = process.env[k]; mails = []; delete process.env[k];
    try { assert.equal((await get(slots)).anfrage, true, k); await wache(); } finally { process.env[k] = keep; }
    assert.equal(mails.length, 1, k); assert.match(mails[0].html, /In Netlify fehlt der Zugang/);
  }
});

test("Wache: Der eigene Kalender von Boris ist nicht lesbar, Personal Training fällt aus, der Rest läuft", async () => {
  boris = "aus"; assert.equal((await quiet(() => get(ptSlots))).available, false); assert.equal((await quiet(() => get(slots))).available, true);
  const r = await wache(); assert.deepEqual(r.unreadable, ["boris.k@skill-studios.com"]); assert.deepEqual(r.mails, ["Website kann kein Personal Training buchen"]);
  boris = "ok"; assert.equal((await get(ptSlots)).available, true);
});

test("Wache: Hängt Google lange, geht die Mail sofort raus statt nach dem Zeitlimit von Netlify", async () => {
  let waited = 0; const slow = globalThis.fetch;
  globalThis.fetch = async (...a) => { if (String(a[0]).includes("googleapis.com/calendar")) { setNow(now + 2000); throw new Error("Zeitlimit"); } return slow(...a); };
  try { await wache({ wait: async () => { waited++; } }); } finally { globalThis.fetch = slow; }
  assert.equal(waited, 0); assert.equal(mails.length, 1);
});

test("Wache: Ein kurzer Aussetzer löst keine Mail aus, ein längerer heißt nicht fehlender Zugang", async () => {
  google = "aus"; const r = await wache({ wait: async () => { google = "ok"; } }); assert.deepEqual(r.unreadable, []); assert.equal(mails.length, 0);
  google = "langsam"; await wache(); assert.equal(mails.length, 1); assert.equal(mails[0].subject, "Google Kalender heute früh nicht erreichbar"); assert.doesNotMatch(mails[0].html, /gelöscht|Netlify/);
  /* Ist in derselben Zeit ein Kalender wirklich weg, steht nur er in der Mail */
  mails = []; google = "ok"; delete cal[ERST]; const echt = globalThis.fetch;
  globalThis.fetch = async (...a) => String(a[0]).includes(encodeURIComponent(C.service)) ? Response.json({}, { status: 503 }) : echt(...a);
  try { await wache(); } finally { globalThis.fetch = echt; }
  assert.equal(mails.length, 1); assert.match(mails[0].html, /nicht lesen: <strong>Erstgespräch<\/strong>/);
});

test("Wache: Kalender nur lesbar, Buchungen würden abbrechen", async () => {
  rolle[C.probetraining] = "reader"; const r = await wache(); assert.deepEqual(r.mails, ["Website kann keine Termine eintragen"]); assert.match(mails[0].html, /nicht schreiben: <strong>Probetraining<\/strong>/);
});

test("Wache: Keine erkennbaren Schichten, kein Kunde findet eine Zeit", async () => {
  for (const e of cal[C.service]) e.summary = "Dienst 7-14";
  assert.deepEqual((await get(slots)).byDay, {});
  const r = await wache(); assert.deepEqual(r.mails, ["Website findet keine freien Zeiten"]); assert.match(mails[0].html, /Probetraining und Onboarding/); assert.match(mails[0].html, /SERVICE/);
});

test("Wache: Scheitert der Versand, versucht sie es noch einmal und meldet den Rest im Protokoll", async () => {
  delete cal[ERST];
  mailFehler = 1; assert.deepEqual((await wache()).mails, ["Website kann keine Termine buchen"]); assert.equal(mails.length, 1);
  mails = []; mailFehler = 2; const r = await wache(); assert.deepEqual(r.mails, []); assert.deepEqual(r.failed, ["Website kann keine Termine buchen"]); assert.deepEqual(r.unreadable, ["Erstgespräch"]);
});

test("Wache: Erinnert 14 und 7 Tage vor dem Ende des Kursplans und in den letzten drei Tagen, ein leerer Plan meldet sich täglich", async () => {
  assert.deepEqual([20, 15, 14, 13, 8, 7, 6, 4, 3, 2, 1, 0].filter(planDue), [14, 7, 3, 2, 1, 0]);
  const sent = [];
  for (const d of dates("2027-01-10", "2027-01-31")) { mails = []; setNow(Date.parse(d + "T06:40:00Z")); await wache(); for (const m of mails) sent.push(`${d} ${m.subject}`); }
  const ende = "Kursplan im Kalender endet am Sonntag, 31.01.2027";
  /* Am Mittwoch, 27.01. ist die letzte Schicht vor dem Ende des Plans vorbei, kein Kunde findet mehr eine Zeit */
  assert.deepEqual(sent, [`2027-01-17 ${ende}`, `2027-01-24 ${ende}`, "2027-01-27 Website findet keine freien Zeiten", `2027-01-28 ${ende}`, `2027-01-29 ${ende}`, `2027-01-30 ${ende}`, `2027-01-31 ${ende}`]);
  mails = []; cal[C.classes[0]] = []; await wache(); assert.equal(mails.length, 1); assert.equal(mails[0].subject, "Kursplan im Kalender fehlt");
});

test("Wache: Ein paar Tage ohne Kurse sind nicht das Ende des Plans", async () => {
  cal[C.classes[0]] = cal[C.classes[0]].filter(e => !/^2027-01-(17|18|19|20)/.test(e.start.dateTime));
  const r = await wache(); assert.equal(r.mails.length, 0);
  /* Eine längere Pause nennt beide Tage, damit niemand nach fehlenden Kursen sucht */
  cal[C.classes[0]] = cal[C.classes[0]].filter(e => !/^2027-01-(1[0-9]|2[0-4])/.test(e.start.dateTime));
  await wache({ now: new Date("2027-01-02T06:40:00Z") }); assert.equal(mails.length, 1); assert.match(mails[0].html, /nur bis <strong>Samstag, 09.01.2027<\/strong>, danach erst wieder ab Montag, 25.01.2027/); assert.match(mails[0].html, /so geplant/);
});
