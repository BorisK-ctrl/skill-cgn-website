/*
 * Unit-Test der Terminlogik für Personal Training (netlify/functions/lib/onboarding.ts computeSlots mit KINDS["personal-training"]).
 * Erfundene Kalenderdaten, keine Kundendaten, kein Google-Zugang nötig:
 *
 *   node scripts/test-pt-slots.mjs
 *
 * Prüft: 45 Minuten im 30-Minuten-Raster, nur Nic, Peter, Boris (Noah nie), Boris nur wenn sonst keiner frei ist, Kurs blockt den Coach,
 * Eintrag im Kalender "Personal Training" blockt den Coach, Urlaub, Termin ohne Coach, eigener Kalender nicht lesbar, Vorlauf.
 * Onboarding (90 Min, alle Coaches) zum Vergleich. Exit-Code 1 bei einem Fehler.
 */
import { createRequire } from "node:module";

const entry = new URL("../netlify/functions/lib/onboarding.ts", import.meta.url).pathname;
async function bundle() {
  try { const { build } = await import("rolldown"); const out = await build({ input: entry, platform: "node", write: false, output: { format: "esm" } }); return out.output[0].code; } catch {}
  for (const base of [import.meta.url, "/opt/npm-tools/node_modules/"]) {
    try { const esbuild = createRequire(base)("esbuild"); const r = await esbuild.build({ entryPoints: [entry], bundle: true, platform: "node", format: "esm", write: false }); return r.outputFiles[0].text; } catch {}
  }
  throw new Error("Weder rolldown noch esbuild gefunden (npm install).");
}
const lib = await import("data:text/javascript;base64," + Buffer.from(await bundle()).toString("base64"));
const { computeSlots, KINDS, CALENDARS } = lib;

let fails = 0, checks = 0;
const ok = (cond, msg) => { checks++; if (!cond) { fails++; console.log("FEHLER:", msg); } };
const tz = { timeZone: "Europe/Berlin" };
const hm = iso => new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", ...tz });
/* Dezember: Berlin = UTC+1 */
const at = (day, time) => `2026-12-${day}T${time}:00+01:00`;
const ev = (summary, day, from, to, extra = {}) => ({ id: Math.random().toString(36).slice(2), summary, start: { dateTime: at(day, from) }, end: { dateTime: at(day, to) }, ...extra });
const shift = (name, day, from, to) => ev(name, day, from, to);
const PT = KINDS["personal-training"];
const now = new Date(at("05", "08:00"));
const run = (data, kind = "personal-training", n = now) => {
  const k = KINDS[kind];
  return computeSlots(data, { from: n, to: new Date(n.getTime() + 21 * 86400000), now: n, durationMin: k.durationMin, leadHours: k.leadHours, staff: k.staff, lastResort: k.lastResort });
};
const onDay = (slots, day) => slots.filter(s => s.start.startsWith(new Date(at(day, "12:00")).toISOString().slice(0, 10)) || new Date(s.start).toLocaleDateString("sv-SE", tz) === `2026-12-${day}`);
const byStart = (slots, day, time) => slots.find(s => s.start === new Date(at(day, time)).toISOString());

/* Grunddaten */
ok(PT.durationMin === 45, "PT dauert 45 Minuten");
ok(JSON.stringify(PT.staff) === JSON.stringify(["nic", "peter", "boris"]), "PT nur Nic, Peter, Boris");
ok(PT.calendar === CALENDARS.pt, "PT bucht in den Kalender Personal Training");
ok(CALENDARS.appointments.includes(CALENDARS.pt), "Kalender Personal Training blockt die Coaches (appointments)");

/* 1. Montag 07.12.: alle vier Coaches 09:00 bis 13:00. Nic hat Kurs 10:00 bis 11:00 (Zeile Coach:), Peter Kurs "HYROX Peter" 10:00 bis 11:00,
      Nic hat einen PT 11:30 bis 12:15 im Kalender Personal Training (Website-Markierung staff=nic). */
const d1 = {
  service: [shift("Nic", "07", "09:00", "13:00"), shift("Peter", "07", "09:00", "13:00"), shift("Boris", "07", "09:00", "13:00"), shift("Noah", "07", "09:00", "13:00")],
  classes: [ev("SKILL I", "07", "10:00", "11:00", { description: "Coach: Nic Müller" }), ev("HYROX Peter", "07", "10:00", "11:00")],
  absences: [],
  appointments: [ev("Personal Training Max Muster (Nic, 5er-Karte)", "07", "11:30", "12:15", { calendarId: CALENDARS.pt, extendedProperties: { private: { source: "website-pt", staff: "nic", kind: "personal-training" } } })],
};
const s1 = run(d1), m1 = onDay(s1, "07");
ok(m1.every(s => Date.parse(s.end) - Date.parse(s.start) === 45 * 60000), "jede PT-Zeit dauert genau 45 Minuten");
ok(m1.every(s => new Date(s.start).getUTCMinutes() % 30 === 0), "Starts im 30-Minuten-Raster");
ok(m1.map(s => hm(s.start)).join(",") === "09:00,09:30,10:00,10:30,11:00,11:30,12:00", `Starts Montag 09:00 bis 12:00, ist ${m1.map(s => hm(s.start)).join(",")}`);
ok(m1.every(s => !s.staff.includes("noah")), "Noah nie beim Personal Training");
ok(byStart(s1, "07", "09:00").staff[0] !== "boris", "09:00: Nic oder Peter vor Boris");
ok(byStart(s1, "07", "09:00").staff.at(-1) === "boris", "09:00: Boris zuletzt");
for (const t of ["09:30", "10:00", "10:30"]) { const s = byStart(s1, "07", t); ok(s && !s.staff.includes("nic") && !s.staff.includes("peter") && s.staff[0] === "boris", `${t}: Kurse blocken Nic und Peter, nur Boris frei (ist ${s?.staff})`); }
for (const t of ["11:00", "11:30", "12:00"]) { const s = byStart(s1, "07", t); ok(s && !s.staff.includes("nic"), `${t}: PT-Eintrag 11:30 bis 12:15 blockt Nic (ist ${s?.staff})`); }
ok(byStart(s1, "07", "11:00").staff[0] === "peter", "11:00: Peter vor Boris");
ok(!byStart(s1, "07", "12:30"), "12:30 nicht, 45 Minuten passen nicht mehr in die Schicht bis 13:00");

/* 2. Dienstag 08.12.: Peter hat zwei Termine am Tag (mehr Last), Boris keinen. Boris bleibt trotzdem letzte Wahl. */
const d2 = { service: [shift("Peter", "08", "09:00", "12:00"), shift("Boris", "08", "09:00", "12:00")], classes: [], absences: [],
  appointments: [ev("Onboarding Kunde (Peter)", "08", "07:00", "08:00", { extendedProperties: { private: { staff: "peter" } } }), ev("Onboarding Kunde (Peter)", "08", "08:00", "09:00", { extendedProperties: { private: { staff: "peter" } } })] };
const s2 = onDay(run(d2), "08");
ok(s2.length && s2.every(s => s.staff[0] === "peter"), "Dienstag: Peter vor Boris, auch mit mehr Terminen am Tag");
const s2o = onDay(run(d2, "onboarding"), "08");
ok(s2o.length && s2o[0].staff[0] === "boris", "Onboarding unverändert: wenigste Termine zuerst (Boris)");

/* 3. Mittwoch 09.12.: nur Noah in der Schicht. Kein PT, Onboarding schon. */
const d3 = { service: [shift("Noah", "09", "09:00", "13:00")], classes: [], absences: [], appointments: [] };
ok(onDay(run(d3), "09").length === 0, "Mittwoch: nur Noah da, keine PT-Zeit");
ok(onDay(run(d3, "onboarding"), "09").length > 0, "Mittwoch: Onboarding mit Noah weiter buchbar");

/* 4. Donnerstag 10.12.: nur Boris da, dann bekommt Boris den Termin. Schicht 09:00 bis 09:45 = genau ein Termin. Nic 09:00 bis 09:40 = keiner. */
const d4 = { service: [shift("Boris", "10", "09:00", "09:45"), shift("Nic", "10", "14:00", "14:40")], classes: [], absences: [], appointments: [] };
const s4 = onDay(run(d4), "10");
ok(s4.length === 1 && hm(s4[0].start) === "09:00" && s4[0].staff.join() === "boris", `Donnerstag: nur Boris frei, ein Termin 09:00 (ist ${s4.map(s => hm(s.start) + s.staff).join(" ")})`);

/* 5. Freitag 11.12.: Termin ohne Coach (Erstgespräch) 09:00 bis 10:00 belegt einen freien Coach. Nic und Peter da: noch einer frei. */
const d5 = { service: [shift("Nic", "11", "09:00", "11:00"), shift("Peter", "11", "09:00", "11:00")], classes: [], absences: [], appointments: [ev("Erstgespräch Kunde", "11", "09:00", "10:00")] };
const s5 = byStart(run(d5), "11", "09:00");
ok(s5 && s5.uncertain, "Freitag 09:00: offen, aber als unsicher markiert (Termin ohne Coach)");
const d5b = { ...d5, service: [shift("Nic", "11", "09:00", "11:00")] };
ok(!byStart(run(d5b), "11", "09:00") && byStart(run(d5b), "11", "10:00"), "Freitag nur Nic: 09:00 belegt, 10:00 frei");

/* 6. Samstag 12.12.: Urlaub Peter ganztägig, eigener Kalender Boris nicht lesbar. Nur Nic bleibt. */
const d6 = { service: [shift("Nic", "12", "10:00", "12:00"), shift("Peter", "12", "10:00", "12:00"), shift("Boris", "12", "10:00", "12:00")], classes: [], appointments: [],
  absences: [{ summary: "Urlaub Peter", start: { date: "2026-12-12" }, end: { date: "2026-12-13" } }], personal: { boris: { busy: [], error: "notFound" } } };
const s6 = onDay(run(d6), "12");
ok(s6.length && s6.every(s => s.staff.join() === "nic"), `Samstag: Urlaub Peter, Boris nicht lesbar, nur Nic (ist ${s6.map(s => s.staff.join("+")).join(" ")})`);

/* 7. Vorlauf 12 Stunden: Schicht heute 10:00 bis 13:00 bei now 08:00 = nichts heute */
const d7 = { service: [shift("Nic", "05", "10:00", "13:00")], classes: [], absences: [], appointments: [] };
ok(onDay(run(d7), "05").length === 0, "Vorlauf 12 Stunden: am selben Vormittag nichts");

/* 8. PT-Eintrag ohne Website-Markierung, Coach nur über "Coach:"-Zeile (von Hand angelegt) blockt ebenfalls */
const d8 = { service: [shift("Peter", "14", "09:00", "11:30")], classes: [], absences: [], appointments: [ev("PT Anna", "14", "09:30", "10:15", { calendarId: CALENDARS.pt, description: "Coach: Peter" })] };
const s8 = onDay(run(d8), "14").map(s => hm(s.start));
ok(s8.join(",") === "10:30", `Montag 14.12.: PT von Hand 09:30 bis 10:15 blockt Peter, frei nur 10:30 (ist ${s8.join(",")})`);

console.log(`${checks - fails}/${checks} Prüfungen ok`);
process.exit(fails ? 1 : 0);
