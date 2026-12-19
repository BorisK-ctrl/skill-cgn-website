/* Startscan der Six Week Challenge: 30 Minuten, Schichten wie Onboarding, nur 28.12.2026 bis 02.01.2027 ohne den 01.01.
   Eigener Speicherschlüssel, eigener Kalendertext, Token-Art bleibt erhalten. Ohne Google. Aufruf: npm run test:startscan */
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
delete process.env.GOOGLE_SA_EMAIL; delete process.env.GOOGLE_SA_KEY;
globalThis.fetch = async () => { throw new Error("Netz im Test gesperrt"); };

const lib = await import("../netlify/functions/lib/onboarding.ts");
const book = await import("../netlify/functions/lib/booking.ts");
const mail = await import("../netlify/functions/lib/onboarding-mail.ts");

const DAY = 86400000;
const ymd = iso => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
const hm = iso => new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
const ev = (summary, start, end, extra = {}) => ({ summary, status: "confirmed", start: { dateTime: start }, end: { dateTime: end }, ...extra });
/* Peter hat vom 20.12. bis 05.01. jeden Tag Schicht 10 bis 14 Uhr (Winterzeit, +01:00) */
const days = []; for (let t = Date.parse("2026-12-20T00:00:00+01:00"); t <= Date.parse("2027-01-05T00:00:00+01:00"); t += DAY) days.push(ymd(new Date(t).toISOString()));
const data = () => ({ service: days.map(d => ev("Peter", `${d}T10:00:00+01:00`, `${d}T14:00:00+01:00`)), classes: [], absences: [], appointments: [], personal: { boris: { busy: [] } } });
const now = new Date("2026-12-18T19:00:00+01:00");
const range = { from: now, to: new Date(now.getTime() + lib.HORIZON_DAYS * DAY), now };

test("Startscan: 30 Minuten, Kalender Onboarding, eigene Markierung", () => {
  const k = lib.KINDS.startscan;
  assert.equal(k.durationMin, 30); assert.equal(k.calendar, lib.CALENDARS.onboarding); assert.equal(k.source, "website-startscan");
  assert.ok(lib.SOURCES.includes("website-startscan"));
  assert.equal(lib.tokenKind("startscan"), "startscan"); assert.equal(lib.tokenKind("quatsch"), "onboarding");
});
test("Startscan: nur 28.12. bis 02.01., nie am 01.01., Onboarding bleibt unberührt", () => {
  const s = lib.slotsFor(data(), "startscan", range), got = [...new Set(s.map(x => ymd(x.start)))];
  assert.deepEqual(got, ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-02"]);
  assert.deepEqual(s.filter(x => ymd(x.start) === "2026-12-28").map(x => hm(x.start)), ["10:00", "10:30", "11:00", "11:30", "12:00", "12:30", "13:00", "13:30"]);
  const onb = [...new Set(lib.slotsFor(data(), "onboarding", range).map(x => ymd(x.start)))];
  assert.ok(onb.includes("2026-12-21") && onb.includes("2027-01-01"), "Onboarding wird nicht auf das Fenster beschränkt");
  const probe = lib.slotsFor(data(), "probetraining", range);
  assert.ok(probe.some(x => ymd(x.start) === "2026-12-22"));
});
test("Startscan: ein belegter Coach und ein anderer Termin blocken", () => {
  const d = data(); d.appointments.push(ev("Max Muster - Onboarding (Peter)", "2026-12-28T10:00:00+01:00", "2026-12-28T11:30:00+01:00", { extendedProperties: { private: { staff: "peter", source: "website-onboarding" } } }));
  assert.deepEqual(lib.slotsFor(d, "startscan", range).filter(x => ymd(x.start) === "2026-12-28").map(x => hm(x.start)), ["11:30", "12:00", "12:30", "13:00", "13:30"]);
});
test("Startscan: checkStart lehnt Zeiten außerhalb des Fensters ab", () => {
  const n = now.getTime();
  assert.equal(book.checkStart("startscan", "2026-12-28T09:00:00.000Z", n).ok, true);
  assert.equal(book.checkStart("startscan", "2026-12-23T09:00:00.000Z", n).ok, false);
  assert.equal(book.checkStart("startscan", "2027-01-01T09:00:00.000Z", n).ok, false);
  assert.equal(book.checkStart("startscan", "2027-01-03T09:00:00.000Z", n).ok, false);
  assert.equal(book.checkStart("onboarding", "2026-12-23T09:00:00.000Z", n).ok, true);
});
test("Startscan: Kalenderlinks, Kalenderdatei und Sperrzellen", () => {
  const s = "2026-12-28T09:00:00.000Z", e = "2026-12-28T09:30:00.000Z";
  assert.match(decodeURIComponent(book.googleCalLink("startscan", s, e)), /Startscan Six Week Challenge bei SKILL CGN/);
  assert.match(book.icsFile("startscan", s, e), /SUMMARY:Startscan Six Week Challenge bei SKILL CGN/);
  assert.equal(book.lockCells("startscan", Date.parse(s)).length, 1);
  assert.equal(lib.verifyData(new URL(book.icsLink("startscan", s, e)).searchParams.get("d")).k, "startscan");
  const v = book.bookedView({ start: s, end: e, staff: "peter", kind: "startscan" });
  assert.equal(v.coach, "Peter"); assert.match(decodeURIComponent(v.google), /Startscan/);
});
test("Startscan: Token behält Art und Bezug, Mail nennt Startscan und nie Probetraining oder Onboarding im Betreff", () => {
  const t = lib.verifyToken(lib.signToken({ n: "Eva Test", e: "eva@example.com", k: "startscan", r: "challenge" }, 70));
  assert.equal(t.k, "startscan"); assert.equal(t.r, "challenge");
  const m = mail.onboardingCustomerMail({ kind: "startscan", ref: "challenge", name: "Eva Test", email: "eva@example.com", start: "2026-12-28T09:00:00.000Z", end: "2026-12-28T09:30:00.000Z", coach: "Peter", coachFull: "Peter Schaale", google: "https://g", ics: "https://i", minutes: 30 });
  assert.match(m.subject, /^Dein Startscan: /); assert.doesNotMatch(m.subject + m.text, /Probetraining/);
  assert.match(m.text, /3D Körperscan/); assert.match(m.text, /Technogym/);
});
test("Speicher: Startscan hat einen eigenen Schlüssel neben Onboarding und Probetraining", () => {
  const src = readFileSync(new URL("../netlify/functions/lib/store.ts", import.meta.url), "utf8");
  assert.match(src, /kind === "probetraining" \? "p\/" : kind === "startscan" \? "s\/" : "e\/"/);
});

/* ---------- Persönlicher Zugang und Angaben für den Ernährungsplan ---------- */
const ch = await import("../netlify/functions/lib/challenge.ts");
const profil = (await import("../netlify/functions/challenge-profil.mts"));
const call = (method, body, t) => profil.default(new Request("https://skill-studios.com/api/challenge/profil" + (method === "GET" ? `?t=${encodeURIComponent(t)}` : ""), { method, headers: { "Content-Type": "application/json", "x-nf-client-connection-ip": "203.0.113.9" }, ...(method === "POST" ? { body: JSON.stringify(body) } : {}) }));
const access = ch.challengeAccess.token({ name: "Eva Test", email: "eva@example.com", phone: "+491700000000" }, Date.parse("2026-12-18T19:00:00+01:00"));

test("Zugang: Art startscan, Bezug challenge, gültig bis nach der Siegerehrung, Hub-Link trägt nur den Zugang", () => {
  const t = lib.verifyToken(access);
  assert.equal(t.k, "startscan"); assert.equal(t.r, "challenge"); assert.equal(t.e, "eva@example.com");
  assert.ok(t.x * 1000 > Date.parse("2027-02-14T00:00:00+01:00") && t.x * 1000 < Date.parse("2027-03-01T00:00:00+01:00"));
  const u = new URL(ch.challengeAccess.hubLink(access));
  assert.equal(u.pathname, "/challenge/hub"); assert.deepEqual([...u.searchParams.keys()], ["t"]);
  assert.equal(ch.isChallengeSession({ payment_link: "plink_1UnkciHMQZbugHGZNQU220fp" }), true);
  assert.equal(ch.isChallengeSession({ metadata: { campaign: "six_week_2027" } }), true);
  assert.equal(ch.isChallengeSession({ payment_link: "plink_anders", metadata: {} }), false);
});
test("Ernährungsangaben: nur mit Challenge-Zugang und Einwilligung, Pflichtfelder, Lesen, Ändern, Löschen", async () => {
  assert.equal((await call("GET", null, "v2.kaputt")).status, 401);
  const other = lib.signToken({ n: "Max", e: "max@example.com", k: "onboarding" });
  assert.equal((await call("GET", null, other)).status, 401, "Onboarding-Link öffnet das Formular nicht");
  let r = await call("GET", null, access), j = await r.json();
  assert.equal(r.status, 200); assert.equal(j.saved, false); assert.equal(j.firstName, "Eva"); assert.ok(j.options.diet.includes("Vegan") && j.options.avoid.includes("Laktose"));
  const good = { t: access, goal: "Fett verlieren", diet: "Vegan", meals: "3", avoid: ["Laktose", "Erfunden"], intolerances: "Sellerie <b>", dislikes: "Pilze", cooking: "", work: "Sitzend", tracking: "", medical: true, notes: "x" };
  assert.equal((await call("POST", { ...good }, access)).status, 400, "ohne Einwilligung nichts speichern");
  assert.equal((await call("GET", null, access).then(x => x.json())).saved, false);
  assert.equal((await call("POST", { ...good, consent: true, diet: "Carnivore" }, access)).status, 400, "unbekannte Auswahl");
  r = await call("POST", { ...good, consent: true }, access); assert.equal(r.status, 200);
  j = await call("GET", null, access).then(x => x.json());
  assert.equal(j.saved, true); assert.deepEqual(j.profile.avoid, ["Laktose"]); assert.equal(j.profile.intolerances, "Sellerie b"); assert.equal(j.profile.medical, true);
  assert.equal(j.profile.email, undefined, "keine E-Mail in der Antwort");
  r = await call("POST", { t: access, remove: true }, access); assert.equal((await r.json()).removed, true);
  assert.equal((await call("GET", null, access).then(x => x.json())).saved, false);
});
test("Webhook: Bestätigung nennt drei Schritte, App-Link und den persönlichen Hub-Knopf, Team erfährt vom Selbstbuchen", () => {
  const src = readFileSync(new URL("../netlify/functions/stripe-webhook.mts", import.meta.url), "utf8");
  assert.match(src, /Deine 3 Schritte bis zum Start/); assert.match(src, /challengeAccess\.hubLink\(challengeAccess\.token\(/); assert.match(src, /TECHNOGYM_APP/);
  assert.match(src, /Zu meinem Challenge Hub/); assert.match(src, /wählt seinen Startscan selbst im Hub/);
});

/* ---------- Erinnerungen ---------- */
const er = await import("../netlify/functions/lib/challenge-erinnerung.ts");
const at = s => new Date(s);
test("Erinnerung Termin: erst 48 Stunden nach dem Kauf, nur tagsüber, nur einmal, nicht mehr am 02.01.", () => {
  const b = { email: "eva@example.com", name: "Eva Test", sessionId: "cs_x", paidAt: "2026-12-20T10:00:00+01:00" };
  assert.equal(er.dueReminder(b, null, at("2026-12-21T12:00:00+01:00")), null, "nach 26 Stunden noch nicht");
  assert.equal(er.dueReminder(b, null, at("2026-12-22T08:30:00+01:00")), null, "vor 9 Uhr nicht");
  assert.equal(er.dueReminder(b, null, at("2026-12-22T10:30:00+01:00")), "book");
  assert.equal(er.dueReminder(b, null, at("2026-12-22T21:00:00+01:00")), null, "abends nicht");
  assert.equal(er.dueReminder({ ...b, remind: { book: "2026-12-22T09:31:00.000Z" } }, null, at("2026-12-23T10:30:00+01:00")), null, "nur einmal");
  assert.equal(er.dueReminder(b, null, at("2027-01-02T10:30:00+01:00")), null, "am letzten Tag nicht mehr");
});
test("Erinnerung Vortag: nur am Tag davor, nur einmal, nicht direkt nach einer frischen Buchung", () => {
  const b = { email: "eva@example.com", name: "Eva Test", sessionId: "cs_x", paidAt: "2026-12-20T10:00:00+01:00" };
  const bk = { start: "2026-12-29T10:00:00+01:00", bookedAt: "2026-12-21T10:00:00+01:00" };
  assert.equal(er.dueReminder(b, bk, at("2026-12-27T12:00:00+01:00")), null, "zwei Tage vorher nicht");
  assert.equal(er.dueReminder(b, bk, at("2026-12-28T12:00:00+01:00")), "dayBefore");
  assert.equal(er.dueReminder({ ...b, remind: { dayBefore: "x" } }, bk, at("2026-12-28T15:00:00+01:00")), null);
  assert.equal(er.dueReminder(b, { ...bk, bookedAt: "2026-12-28T10:00:00+01:00" }, at("2026-12-28T12:00:00+01:00")), null, "gerade erst gebucht");
  assert.equal(er.dueReminder(b, bk, at("2026-12-22T10:30:00+01:00")), null, "mit Termin keine Termin-Erinnerung");
});
test("Erinnerungsmails: Hub-Knopf, App-Link, nie Probetraining, Betreff ohne Datenlast", async () => {
  process.env.GOOGLE_SA_EMAIL = ""; 
  const fn = await import("../netlify/functions/challenge-erinnerung.mts");
  const a = fn.bookMail("Eva", "https://skill-studios.com/challenge/hub?t=v2.x"), d = fn.dayBeforeMail("Eva", "2026-12-29T09:00:00.000Z", "Peter", "https://skill-studios.com/challenge/hub?t=v2.x");
  for (const m of [a, d]) { assert.match(m.html, /challenge\/hub\?t=v2\.x/); assert.match(m.html, /tgapp-link\.mywellness\.com/); assert.doesNotMatch(m.html + m.subject, /Probetraining|Onboarding/); }
  assert.equal(d.subject, "Morgen 10:00 Uhr: dein Startscan"); assert.match(d.html, /Dienstag, 29\.12\., 10:00 Uhr<\/strong>, mit Peter/);
  assert.equal(fn.config.schedule, "20 * * * *");
});

test("Link neu anfordern: gleiche Antwort für Käufer und Fremde, Link nur an die Kaufadresse, schlechte Eingabe abgelehnt", async () => {
  const store = await import("../netlify/functions/lib/store.ts");
  const link = await import("../netlify/functions/challenge-link.mts");
  const post = (body) => link.default(new Request("https://skill-studios.com/api/challenge/link", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));
  await store.saveChallengeBuyer({ email: "kaeufer-link@example.com", name: "Kim Kauf", sessionId: "cs_test_x", paidAt: new Date().toISOString() });
  const a = await post({ email: " Kaeufer-Link@Example.com " }), b = await post({ email: "fremd-link@example.com" });
  assert.equal(a.status, 200); assert.equal(b.status, 200);
  assert.deepEqual(await a.json(), await b.json(), "Antwort verrät nicht, wer gekauft hat");
  assert.equal((await post({ email: "kein-at" })).status, 400);
  assert.equal((await link.default(new Request("https://skill-studios.com/api/challenge/link"))).status, 405);
  const html = link.linkMail("Kim Kauf", "https://skill-studios.com/challenge/hub?t=abc");
  assert.match(html, /Hi Kim,/); assert.match(html, /Zu meinem Challenge Hub/); assert.match(html, /challenge\/hub\?t=abc/);
  assert.doesNotMatch(html, /Probetraining|Boris/);
});

test("Scan-Ergebnisse: nur Käufer mit Einwilligung, Art nach Datum, unplausible Werte raus, Garantie-Rechnung, Widerruf löscht", async () => {
  const store = await import("../netlify/functions/lib/store.ts");
  const scan = await import("../netlify/functions/lib/challenge-scan.ts");
  const erg = await import("../netlify/functions/challenge-ergebnis.mts");
  const acc = await import("../netlify/functions/lib/challenge.ts");
  const email = "scan-test@example.com";
  const t = acc.challengeAccess.token({ name: "Sam Scan", email });
  const call = (method, body) => erg.default(new Request("https://skill-studios.com/api/challenge/ergebnis" + (method === "GET" ? `?t=${encodeURIComponent(t)}` : ""), { method, headers: { "Content-Type": "application/json" }, body: method === "POST" ? JSON.stringify({ t, ...body }) : undefined }));
  assert.equal(scan.scanKind("2026-12-29"), "start"); assert.equal(scan.scanKind("2027-01-22"), "mid"); assert.equal(scan.scanKind("2027-02-10"), "end"); assert.equal(scan.scanKind("2026-11-24"), null);
  assert.equal(await scan.addScan(email, { day: "2026-12-29", weightKg: 82.4, fatPct: 24.1, muscleKg: 35.2 }), "nobuyer");
  await store.saveChallengeBuyer({ email, name: "Sam Scan", sessionId: "cs_test_s", paidAt: new Date().toISOString() });
  assert.equal(await scan.addScan(email, { day: "2026-12-29", weightKg: 82.4, fatPct: 24.1, muscleKg: 35.2 }), "noconsent", "ohne Einwilligung wird nichts gespeichert");
  assert.equal((await call("POST", {})).status, 400);
  let j = await (await call("GET")).json(); assert.equal(j.consent, false); assert.deepEqual(j.scans, []);
  j = await (await call("POST", { consent: true })).json(); assert.equal(j.consent, true);
  assert.equal(await scan.addScan(email, { day: "2026-12-29", weightKg: 82.44, fatPct: 24.1, muscleKg: 35.2, waistCm: 900 }), "stored");
  assert.equal(await scan.addScan(email, { day: "2027-01-22", weightKg: 5, fatPct: 99 }), "invalid", "unplausible Werte werden nicht gezeigt");
  assert.equal(await scan.addScan(email, { day: "2027-01-22", weightKg: 81.0, fatPct: 23.4, muscleKg: 35.6 }), "stored");
  j = await (await call("GET")).json();
  assert.equal(j.scans.length, 2); assert.equal(j.scans[0].weightKg, 82.4); assert.equal(j.scans[0].waistCm, undefined);
  assert.equal(j.summary.final, false); assert.equal(j.summary.goalReached, null); assert.equal(j.summary.fatChange, -0.7);
  assert.equal(j.scans[0].email, undefined); assert.ok(!JSON.stringify(j).includes(email), "keine Adresse in der Antwort");
  assert.equal(await scan.addScan(email, { day: "2027-02-10", weightKg: 80.1, fatPct: 23.3, muscleKg: 36.3 }), "stored");
  j = await (await call("GET")).json(); assert.equal(j.summary.final, true); assert.equal(j.summary.goalReached, true, "1,1 kg Muskel reicht");
  assert.equal(await scan.addScan(email, { day: "2027-02-11", weightKg: 81.9, fatPct: 23.6, muscleKg: 35.5 }), "stored");
  j = await (await call("GET")).json(); assert.equal(j.scans.length, 3, "neuer Schlussscan ersetzt den alten"); assert.equal(j.summary.goalReached, false);
  assert.equal(scan.summarize({ scans: [{ kind: "start", day: "2026-12-29", fatPct: 24 }, { kind: "end", day: "2027-02-10", fatPct: 23.5 }] }).goalReached, null, "fehlt die Muskelmasse, bleibt es offen");
  j = await (await call("POST", { remove: true })).json(); assert.equal(j.consent, false);
  assert.equal(await store.getChallengeResults(email), null);
  assert.equal((await erg.default(new Request("https://skill-studios.com/api/challenge/ergebnis?t=falsch"))).status, 401);
});
