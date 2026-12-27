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
  assert.ok(t.x * 1000 > Date.parse("2027-02-14T00:00:00+01:00") && t.x * 1000 < Date.parse("2027-04-10T00:00:00+02:00"));
  const u = new URL(ch.challengeAccess.hubLink(access));
  assert.equal(u.pathname, "/challenge/hub"); assert.deepEqual([...u.searchParams.keys()], ["t"]);
  assert.equal(ch.isChallengeSession({ payment_link: "plink_1UnkciHMQZbugHGZNQU220fp" }), true);
  assert.equal(ch.isChallengeSession({ metadata: { campaign: "six_week_2027" } }), true);
  assert.equal(ch.isChallengeSession({ payment_link: "plink_anders", metadata: {} }), false);
  /* Zwei Wellen: der Zahlungslink bestimmt die Welle, der Zugang trägt sie */
  assert.equal(ch.isChallengeSession({ payment_link: "plink_1UopANHMQZbugHGZ538P3Qas" }), true);
  assert.equal(ch.sessionWave({ payment_link: "plink_1UnkciHMQZbugHGZNQU220fp", metadata: { campaign: "six_week_2027" } }), 1);
  assert.equal(ch.sessionWave({ payment_link: "plink_1UopANHMQZbugHGZ538P3Qas", metadata: { campaign: "six_week_2027", wave: "2" } }), 2);
  assert.equal(ch.sessionWave({ metadata: { campaign: "six_week_2027", wave: "2" } }), 2);
  assert.equal(lib.verifyToken(ch.challengeAccess.token({ name: "Zoe", email: "zoe@example.com", wave: 2 })).w, 2);
  assert.equal(lib.verifyToken(access).w, undefined);
});
test("Zwei Wellen: Termine, Buchungsfenster je Welle, Scan-Art je Welle, Erinnerung je Welle", async () => {
  const cfg = await import("../src/config/challenge.ts");
  const [w1, w2] = cfg.WAVES;
  /* Samstag bis Freitag, 6 Wochen */
  for (const w of cfg.WAVES) {
    assert.equal(new Date(w.startIso + "T12:00:00Z").getUTCDay(), 6, "Start an einem Samstag");
    assert.equal((Date.parse(w.endIso) - Date.parse(w.startIso)) / 86400000, 41, "6 Wochen");
    assert.match(w.buy, /^https:\/\/buy\.stripe\.com\//); assert.ok(w.start.startsWith(w.short)); assert.equal(w.scan1To, w.startIso);
  }
  assert.notEqual(w1.buy, w2.buy); assert.equal(w2.start, "16.01.2027"); assert.equal(w2.end, "26.02.2027");
  /* Halbzeit-Scan der Welle 2 vor Weiberfastnacht (04.02.2027), Schlussscan nach Aschermittwoch (10.02.2027) */
  assert.match(w2.scanMid, /^01\.02\. bis 03\.02\.$/); assert.match(w2.scan2, /^22\.02\. bis 26\.02\.$/);
  /* Offene Wellen nach Datum */
  /* Start 02.01. ist seit 27.12.2026 gestoppt (Boris). Ohne den Stopp entscheidet nur das Datum. */
  assert.equal(cfg.CHALLENGE_STATUS.live, false); assert.deepEqual(cfg.openWaves(Date.parse("2026-12-28T10:00:00Z")), [], "pausiert: nichts buchbar"); cfg.CHALLENGE_STATUS.live = true;
  assert.equal(w1.stopped, true); assert.deepEqual(cfg.openWaves(Date.parse("2026-12-28T10:00:00Z")).map(w => w.id), [2]);
  w1.stopped = false; assert.deepEqual(cfg.openWaves(Date.parse("2026-12-21T10:00:00Z")).map(w => w.id), [1, 2]); w1.stopped = true;
  assert.deepEqual(cfg.openWaves(Date.parse("2027-01-02T10:00:00Z")).map(w => w.id), [2]);
  assert.deepEqual(cfg.openWaves(Date.parse("2027-01-15T10:00:00Z")).map(w => w.id), []);
  assert.equal(cfg.currentWave(Date.parse("2027-01-20T10:00:00Z")).id, 2);
  /* Buchungsfenster: ohne Welle jedes Fenster, mit Welle nur das eigene */
  const at = d => Date.parse(d + "T10:00:00+01:00");
  assert.equal(lib.inStartscanWindow(at("2026-12-29")), true); assert.equal(lib.inStartscanWindow(at("2027-01-12")), true); assert.equal(lib.inStartscanWindow(at("2027-01-05")), false);
  assert.equal(lib.inStartscanWindow(at("2026-12-29"), 2), false); assert.equal(lib.inStartscanWindow(at("2027-01-12"), 2), true);
  assert.equal(lib.inStartscanWindow(at("2027-01-12"), 1), false); assert.equal(lib.inStartscanWindow(at("2027-01-01"), 1), false);
  assert.equal(lib.horizonDays("startscan"), 35); assert.equal(lib.horizonDays("onboarding"), 21);
  /* Scan-Art je Welle */
  const scan = await import("../netlify/functions/lib/challenge-scan.ts");
  assert.equal(scan.scanKind("2027-01-13"), null); assert.equal(scan.scanKind("2027-01-13", 2), "start");
  assert.equal(scan.scanKind("2027-02-02", 2), "mid"); assert.equal(scan.scanKind("2027-02-24", 2), "end"); assert.equal(scan.scanKind("2027-02-10", 1), "end");
  /* Erinnerung "Termin fehlt": Welle 2 auch nach dem 02.01. */
  const er = await import("../netlify/functions/lib/challenge-erinnerung.ts");
  const now = new Date("2027-01-08T11:00:00+01:00"), paidAt = "2027-01-04T10:00:00Z";
  assert.equal(er.dueReminder({ email: "a@example.com", name: "A", sessionId: "x", paidAt }, null, now), null, "Welle 1: Fenster vorbei");
  assert.equal(er.dueReminder({ email: "a@example.com", name: "A", sessionId: "x", paidAt, wave: 2 }, null, now), "book", "Welle 2: Fenster offen");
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

test("Ernährungsplan: Coach-Zugang, Vorschlag, Entwurf bleibt unsichtbar, Freigabe zeigt den Plan, Rücksprache bei medizinischem Hinweis", async () => {
  const store = await import("../netlify/functions/lib/store.ts");
  const lib = await import("../netlify/functions/lib/challenge-plan.ts");
  const acc = await import("../netlify/functions/lib/challenge.ts");
  const coach = await import("../netlify/functions/challenge-coach.mts");
  const planFn = await import("../netlify/functions/challenge-plan.mts");
  const email = "plan-test@example.com", med = "plan-med@example.com";
  const now = new Date().toISOString();
  await store.saveChallengeBuyer({ email, name: "Paula Plan", sessionId: "cs_test_p", paidAt: now });
  await store.saveChallengeBuyer({ email: med, name: "Mia Med", sessionId: "cs_test_m", paidAt: now });
  const base = { avoid: ["Laktose"], intolerances: "", dislikes: "Pilze", meals: "3", cooking: "", work: "Sitzend", tracking: "", notes: "", consentAt: now, consentText: "x", updatedAt: now };
  await store.saveChallengeProfile({ ...base, email, name: "Paula Plan", goal: "Fett verlieren", diet: "Vegetarisch", medical: false });
  await store.saveChallengeProfile({ ...base, email: med, name: "Mia Med", goal: "Beides", diet: "Alles", medical: true });
  await store.saveChallengeResults({ email, name: "Paula Plan", consentAt: now, consentText: "x", updatedAt: now, scans: [{ kind: "start", day: "2026-12-29", weightKg: 80, fatPct: 25, muscleKg: 34, receivedAt: now }] });
  const post = async (body) => { const r = await coach.default(new Request("https://skill-studios.com/api/challenge/coach", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })); return { status: r.status, j: await r.json() }; };
  const member = async (mail, name) => { const r = await planFn.default(new Request("https://skill-studios.com/api/challenge/plan?t=" + encodeURIComponent(acc.challengeAccess.token({ name, email: mail })))); return r.json(); };

  /* Zugang */
  const t = lib.coachAccess.token();
  assert.equal(lib.coachAccess.valid(t), true); assert.equal(lib.coachAccess.valid(t + "x"), false); assert.equal(lib.coachAccess.valid(lib.coachAccess.token(14, Date.now() - 15 * 86400000)), false, "nach 14 Tagen abgelaufen");
  assert.equal(lib.coachAccess.valid(acc.challengeAccess.token({ name: "Paula Plan", email })), false, "der Hub-Zugang eines Teilnehmers öffnet die Coach-Seite nicht");
  assert.equal((await post({ t: "falsch", action: "list" })).status, 401);
  assert.equal((await post({ action: "list" })).status, 401);
  assert.equal((await coach.default(new Request("https://skill-studios.com/api/challenge/coach"))).status, 405);
  assert.deepEqual([...new URL(lib.coachAccess.link(t)).searchParams.keys()], ["t"]);
  assert.equal((await post({ action: "link" })).j.ok, true);

  /* Vorschlag: 80 kg, 25 % Fett → 60 kg fettfrei, Grundumsatz 1666, sitzend 1,45, Fett verlieren 0,8 → 1950 kcal */
  const s = lib.suggestTargets({ goal: "Fett verlieren", work: "Sitzend", medical: false }, { weightKg: 80, fatPct: 25 });
  assert.equal(s.kcal, 1950); assert.equal(s.proteinG, 145); assert.equal(s.fatG, 70); assert.equal(s.carbsG, 185);
  assert.ok(Math.abs(lib.macroKcal(s) - s.kcal) <= 40, "Makros passen zu den Kalorien");
  assert.equal(lib.suggestTargets({ goal: "Beides", work: "Sitzend", medical: true }, { weightKg: 80, fatPct: 25 }), null, "kein Vorschlag bei medizinischem Hinweis");
  assert.equal(lib.suggestTargets({ goal: "Beides", work: "Sitzend", medical: false }, null), null, "kein Vorschlag ohne Gewicht");
  assert.ok(lib.suggestTargets({ goal: "Fett verlieren", work: "", medical: false }, { weightKg: 60 }).kcal >= 22 * 60, "nie unter dem Grundumsatz");

  /* Liste und Detail ohne Adressen */
  const l = await post({ t, action: "list" });
  const paula = l.j.people.find(x => x.name === "Paula Plan"), mia = l.j.people.find(x => x.name === "Mia Med");
  assert.equal(paula.profile, true); assert.equal(paula.scan, true); assert.equal(paula.plan, "none"); assert.equal(mia.medical, true); assert.equal(mia.scan, false);
  assert.ok(!JSON.stringify(l.j).includes("@"), "keine Adresse in der Liste");
  const g = await post({ t, action: "get", who: paula.who });
  assert.equal(g.j.profile.diet, "Vegetarisch"); assert.equal(g.j.scan.weightKg, 80); assert.equal(g.j.suggestion.kcal, 1950); assert.equal(g.j.plan, null); assert.ok(!JSON.stringify(g.j).includes("@"));
  assert.equal((await post({ t, action: "get", who: "gibtesnicht" })).status, 404);

  /* Platzhalter, Entwurf, Freigabe */
  let m = await member(email, "Paula Plan"); assert.equal(m.ready, false); assert.equal(m.profile, true); assert.equal(m.scan, true); assert.equal(m.plan, undefined);
  const days = Array.from({ length: 7 }, () => ["Skyr mit Hafer", "", "Tofu mit Reis", "", "Omelett <b>mit</b> Salat"]);
  const plan = { kcal: 1950, proteinG: 145, fatG: 70, carbsG: 185, days, note: "Viel trinken." };
  assert.equal((await post({ t, action: "save", who: paula.who, plan: { ...plan, kcal: 300 } })).status, 400, "unplausible Kalorien");
  let sv = await post({ t, action: "save", who: paula.who, plan }); assert.equal(sv.j.plan.status, "draft");
  m = await member(email, "Paula Plan"); assert.equal(m.ready, false, "Entwurf sieht der Teilnehmer nicht");
  assert.equal((await post({ t, action: "save", who: paula.who, release: true, plan: { ...plan, days: days.map((d, i) => (i === 6 ? ["", "", "", "", ""] : d)) } })).status, 400, "Freigabe braucht jeden Tag");
  sv = await post({ t, action: "save", who: paula.who, release: true, plan }); assert.equal(sv.j.plan.status, "released");
  m = await member(email, "Paula Plan");
  assert.equal(m.ready, true); assert.equal(m.plan.kcal, 1950); assert.equal(m.plan.days.length, 7); assert.equal(m.plan.days[0].day, "Montag");
  assert.deepEqual(m.plan.days[0].meals.map(x => x.slot), ["Frühstück", "Mittagessen", "Abendessen"], "leere Plätze fehlen");
  assert.doesNotMatch(JSON.stringify(m), /<b>|@/, "kein HTML und keine Adresse im Plan");
  sv = await post({ t, action: "save", who: paula.who, plan: { ...plan, kcal: 2000 } }); assert.equal(sv.j.plan.status, "released", "Änderung nach Freigabe bleibt freigegeben");
  assert.equal((await member(email, "Paula Plan")).plan.kcal, 2000);

  /* Medizinischer Hinweis: Freigabe nur mit Haken */
  assert.equal((await post({ t, action: "get", who: mia.who })).j.suggestion, null);
  assert.equal((await post({ t, action: "save", who: mia.who, release: true, plan })).status, 400);
  assert.equal((await post({ t, action: "save", who: mia.who, release: true, medicalCleared: true, plan })).j.plan.status, "released");
  assert.equal((await planFn.default(new Request("https://skill-studios.com/api/challenge/plan?t=falsch"))).status, 401);

  /* Mails und Vorlagen */
  const html = coach.planMail("Paula Plan", "https://skill-studios.com/challenge/hub?t=abc");
  assert.match(html, /Hi Paula,/); assert.match(html, /challenge\/hub\?t=abc#ernaehrung/); assert.doesNotMatch(html, /kcal|1950|Boris/);
  assert.match(coach.coachMail("https://skill-studios.com/challenge/coach?t=c1.x"), /Gesundheitsdaten/);
  const tpl = await import("../src/config/challengePlanTemplates.ts");
  for (const n of tpl.TEMPLATE_NAMES) for (const k of ["2", "3", "4", "5 oder mehr"]) { const w = tpl.buildTemplate(n, k); assert.equal(w.length, 7); assert.ok(w.every(d => d.length === 5 && d[2] && d[4])); }
  assert.equal(tpl.buildTemplate("Alles", "3")[0][1], ""); assert.equal(tpl.templateFor("Halal"), "Alles"); assert.equal(tpl.templateFor("Vegan"), "Vegan");
  assert.doesNotMatch(JSON.stringify(tpl.buildTemplate("Vegan", "5 oder mehr")), /Quark|Skyr mit|Ei[er ]|Feta|Hähnchen|Lachs|Honig|Hüttenkäse/, "vegane Vorlage ohne Tierisches");
  assert.doesNotMatch(JSON.stringify(tpl.buildTemplate("Vegetarisch", "5 oder mehr")), /Hähnchen|Lachs|Pute|Rind|Thunfisch|Garnelen|Wurst/);
});

test("Platz über Mitgliedschaft: nur mit Coach-Zugang, legt Platz und Hub-Zugang an, kein doppelter Platz, höchstens 20, Bedingungen nennen die Regel", async () => {
  const store = await import("../netlify/functions/lib/store.ts");
  const lib = await import("../netlify/functions/lib/challenge-plan.ts");
  const acc = await import("../netlify/functions/lib/challenge.ts");
  const coach = await import("../netlify/functions/challenge-coach.mts");
  const planFn = await import("../netlify/functions/challenge-plan.mts");
  const post = async (body) => { const r = await coach.default(new Request("https://skill-studios.com/api/challenge/coach", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })); return { status: r.status, j: await r.json() }; };
  const t = lib.coachAccess.token();
  const neu = { action: "add", name: "Vera Vertrag", email: "Vera.Vertrag@Example.com", phone: "0170 1234567", tariff: "SKILL 12 Monate" };
  assert.equal((await post(neu)).status, 401, "ohne Coach-Zugang kein Platz");
  assert.equal((await post({ t, ...neu, tariff: "GYM 29" })).status, 400, "nur Tarife mit 12 Monaten");
  assert.equal((await post({ t, ...neu, email: "kaputt" })).status, 400);
  /* Gestoppte Welle 1: ein Vertrag heute bekommt den Platz in Welle 2 */
  const chCfg = await import("../src/config/challenge.ts"), wellen = chCfg.WAVES;
  /* Pausiert: kein Platz über einen Vertrag, netlify.toml leitet die Seiten weiter. Danach die Regeln mit eingeschalteter Challenge. */
  chCfg.CHALLENGE_STATUS.live = false;
  assert.equal((await (await import("../netlify/functions/lib/challenge-enrol.ts")).enrolByContract({ name: "Paul Pause", email: "pause@example.com", tariff: "SKILL 12 Monate", source: "online" }, Date.parse("2026-12-28T10:00:00Z"))).status, "closed");
  assert.match((await import("node:fs")).readFileSync(new URL("../netlify.toml", import.meta.url), "utf8"), /from = "\/challenge\/\*"\n  to = "\/mitgliedschaft"\n  status = 302\n  force = true/);
  chCfg.CHALLENGE_STATUS.live = true;
  const en = await (await import("../netlify/functions/lib/challenge-enrol.ts")).enrolByContract({ name: "Stella Stopp", email: "stella@example.com", tariff: "SKILL 12 Monate", source: "online" }, Date.parse("2026-12-28T10:00:00Z"));
  assert.equal(en.status, "added"); assert.equal(en.wave, 2);
  await store.saveChallengeBuyer({ ...(await store.getChallengeBuyer("stella@example.com")), wave: undefined });
  wellen[0].stopped = false; // ab hier die Regeln für zwei offene Wellen
  const before = (await store.listChallengeBuyers()).length;
  const r = await post({ t, ...neu });
  assert.equal(r.status, 200); assert.equal(r.j.ok, true); assert.equal(r.j.taken, before + 1); assert.equal(r.j.seats, 20);
  const b = await store.getChallengeBuyer("vera.vertrag@example.com");
  assert.equal(b.via, "vertrag"); assert.equal(b.tariff, "SKILL 12 Monate"); assert.match(b.sessionId, /^vertrag-\d+$/); assert.equal(b.name, "Vera Vertrag");
  assert.equal((await post({ t, ...neu })).status, 409, "kein zweiter Platz für dieselbe Adresse");
  /* Der Hub öffnet sich für sie wie für Käufer */
  const hubTok = acc.challengeAccess.token({ name: "Vera Vertrag", email: "vera.vertrag@example.com" });
  assert.equal((await (await planFn.default(new Request("https://skill-studios.com/api/challenge/plan?t=" + encodeURIComponent(hubTok)))).json()).ready, false);
  const l = await post({ t, action: "list" });
  assert.equal(l.j.people.find(x => x.name === "Vera Vertrag").via, "SKILL 12 Monate"); assert.ok(!JSON.stringify(l.j).includes("@"));
  /* Volle Challenge */
  const have = (await store.listChallengeBuyers()).length;
  for (let i = have; i < 20; i++) await store.saveChallengeBuyer({ email: `voll${i}@example.com`, name: `Voll ${i}`, sessionId: "cs_test_v" + i, paidAt: new Date().toISOString() });
  /* Welle 1 voll: der nächste Platz liegt in Welle 2, mit deren Terminen. Sind beide voll, ist Schluss. */
  const z = await post({ t, ...neu, email: "zuviel@example.com", name: "Zoe Zuviel" });
  assert.equal(z.status, 200); assert.equal(z.j.wave, 2); assert.equal(z.j.taken, 1);
  assert.equal((await store.getChallengeBuyer("zuviel@example.com")).wave, 2);
  assert.equal((await (await planFn.default(new Request("https://skill-studios.com/api/challenge/plan?t=" + encodeURIComponent(acc.challengeAccess.token({ name: "Zoe Zuviel", email: "zuviel@example.com" }))))).json()).wave, 2, "der Hub kennt die Welle aus dem gespeicherten Platz");
  /* Umzug in die andere Welle: nur mit Platz dort */
  const zoe = (await post({ t, action: "list" })).j.people.find(x => x.name === "Zoe Zuviel");
  assert.equal(zoe.wave, 2);
  assert.equal((await post({ t, action: "move", who: zoe.who, wave: 1 })).status, 409, "Welle 1 ist voll");
  const vera = (await post({ t, action: "list" })).j.people.find(x => x.name === "Vera Vertrag");
  const mv = await post({ t, action: "move", who: vera.who, wave: 2 });
  assert.equal(mv.status, 200); assert.equal(mv.j.wave, 2); assert.equal((await store.getChallengeBuyer("vera.vertrag@example.com")).wave, 2);
  assert.equal((await post({ t, action: "move", who: vera.who, wave: 1 })).status, 200, "und zurück, der Platz in Welle 1 ist wieder frei");
  assert.match(coach.moveMail("Vera Vertrag", (await import("../src/config/challenge.ts")).WAVES[1], "https://skill-studios.com/challenge/hub?t=abc"), /Start am 16\.01\.2027/);
  for (let i = 1; i < 20; i++) await store.saveChallengeBuyer({ email: `zwei${i}@example.com`, name: `Zwei ${i}`, sessionId: "cs_test_z" + i, paidAt: new Date().toISOString(), wave: 2 });
  assert.equal((await post({ t, ...neu, email: "nochmehr@example.com", name: "Nina Nochmehr" })).status, 409, "beide Wellen voll");
  /* Mail und Bedingungen */
  const html = coach.contractMail("Vera Vertrag", "SKILL 12 Monate", "https://skill-studios.com/challenge/hub?t=abc");
  assert.match(html, /Hi Vera,/); assert.match(html, /in deiner Mitgliedschaft SKILL 12 Monate enthalten/); assert.match(html, /challenge\/hub\?t=abc/);
  assert.doesNotMatch(html, /290|Bezahlt|Beleg|Boris/, "keine Zahlung in der Mail eines Vertragskunden");
  const terms = await import("../src/config/challengeTerms.ts");
  const all = terms.TERMS.map(x => x.join(" ")).join(" ");
  assert.match(all, /Mitgliedschaft GYM oder SKILL mit 12 Monaten Laufzeit/); assert.match(all, /beitragsfreier Monat/); assert.match(all, /als Guthaben auf die ersten Beiträge/);
  assert.equal(terms.TERMS_VERSION, "20.12.2026 (3)");
  assert.match(all, /Runde 2: Die Wertung läuft von Samstag, 16\.01\.2027/); assert.match(all, /Die Umbuchung erfolgt nur mit Zustimmung des Teilnehmers/); assert.match(all, /erstattet der Veranstalter die gezahlte Teilnahmegebühr vollständig/); assert.match(all, /innerhalb von 30 Tagen nach dem letzten Tag der Wertung/); assert.match(all, /Runde 1 bis 14\.03\.2027, Runde 2 bis 28\.03\.2027/); assert.match(all, /nur mit einer gesonderten freiwilligen Einwilligung/); assert.doesNotMatch(all, /kein Vertrag/); assert.match(terms.WITHDRAWAL.join(" "), /skill-studios\.com\/widerruf/); assert.doesNotMatch(all, /\$\{/);
  /* Frist: bis zum Anmeldeschluss der Welle 2 (14.01.2027), danach kein Platz mehr über einen Vertrag */
  const enrol = await import("../netlify/functions/lib/challenge-enrol.ts");
  assert.equal(enrol.contractOfferOpen(Date.parse("2027-01-14T22:00:00Z")), true); assert.equal(enrol.contractOfferOpen(Date.parse("2027-01-14T23:30:00Z")), false);
  assert.equal((await enrol.enrolByContract({ name: "Nora Neujahr", email: "nora@example.com", tariff: "SKILL 12 Monate", source: "online" }, Date.parse("2027-01-15T10:00:00Z"))).status, "closed");
  assert.equal((await enrol.enrolByContract({ name: "Vera Vertrag", email: "vera.vertrag@example.com", tariff: "SKILL 12 Monate", source: "online" })).status, "exists");
});

test("Widerruf: Pflichtangaben, Bestätigung mit Inhalt, Datum und Uhrzeit, Meldung ans Team", async () => {
  const w = await import("../netlify/functions/widerruf.mts");
  const call = async body => { const r = await w.default(new Request("https://skill-studios.com/api/widerruf", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })); return { status: r.status, j: await r.json() }; };
  const ok = { name: "Wanda Widerruf", email: "Wanda@Example.com", vertrag: "Six Week Challenge", nummer: "cs_123", datum: "2026-12-20", hinweis: "", bestaetigt: "on" };
  assert.equal((await call({ ...ok, name: "W" })).status, 400); assert.equal((await call({ ...ok, email: "kaputt" })).status, 400);
  assert.equal((await call({ ...ok, vertrag: "Irgendwas" })).status, 400); assert.equal((await call({ ...ok, bestaetigt: "" })).status, 400, "ohne Haken kein Widerruf");
  assert.equal((await w.default(new Request("https://skill-studios.com/api/widerruf"))).status, 405);
  const p = w.parseWiderruf(ok, new Date("2026-12-21T09:30:00Z"));
  assert.equal(p.w.email, "wanda@example.com"); assert.equal(p.w.vertrag, "Six Week Challenge");
  const km = w.kundenMail(p.w);
  assert.match(km.subject, /Widerruf ist eingegangen/); assert.match(km.html, /21\.12\.2026, 10:30 Uhr/); assert.match(km.html, /Hiermit widerrufe ich/); assert.match(km.html, /Six Week Challenge/); assert.match(km.html, /cs_123/); assert.match(km.html, /20\.12\.2026/);
  const tm = w.teamMail(p.w, false);
  assert.match(tm.subject, /Widerruf eingegangen: Wanda Widerruf/); assert.match(tm.html, /NICHT gesendet/);
  assert.equal((await call({ ...ok, website: "spam" })).j.ok, true, "Honeypot: still angenommen, nichts gespeichert");
  const r = await call(ok); assert.ok([200, 502].includes(r.status), "ohne Mailversand und Speicher 502, sonst 200");
});
