/* Test der Server-Seite der Tarife GYM, SKILL, PERFORMANCE (Auftrag Tarife 2027, D15) in Node, ohne Netz und ohne echte Mails:
   Checkout-Datensatz und Mail "Neuer Vertrag" (netlify/functions/checkout-lead.mts), Willkommensmail (lib/welcome.ts), Erinnerung
   (lib/notify.ts, checkout-reminder.mts) und Tagesbericht mit Zählung seit Start (lib/sales-report.ts).
   fetch ist gesperrt: Mails an Resend werden nur mitgeschrieben, jede andere Adresse (Magicline, Meta) wirft. Speicher: der In-Memory-Ersatz
   aus lib/store.ts (ohne Netlify Blobs). Erfundene Testpersonen. Aufruf: npm run test:server */
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

/* Die Functions importieren ohne Dateiendung (esbuild löst das auf), Node braucht sie: ".ts" ergänzen */
register("data:text/javascript," + encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  try { return await next(spec, ctx); }
  catch (e) { if ((spec.startsWith("./") || spec.startsWith("../")) && !/\\.[mc]?[jt]sx?$/.test(spec)) return next(spec + ".ts", ctx); throw e; }
}`));

const mails = [];
globalThis.fetch = async (url, init) => {
  if (String(url) === "https://api.resend.com/emails") { mails.push(JSON.parse(init.body)); return new Response("{}", { status: 200 }); }
  throw new Error("Netz im Test gesperrt: " + url);
};
process.env.RESEND_API_KEY = "re_test_nur_lokal";
delete process.env.META_CAPI_TOKEN; delete process.env.MAGICLINE_OPEN_API_KEY;

const F = "../netlify/functions/";
const tarife = await import(F + "lib/tarife.ts");
const notify = await import(F + "lib/notify.ts");
const welcome = await import(F + "lib/welcome.ts");
const report = await import(F + "lib/sales-report.ts");
const store = await import(F + "lib/store.ts");
const checkoutLead = (await import(F + "checkout-lead.mts")).default;
const reminderMod = await import(F + "checkout-reminder.mts");
const neubau = await import(F + "datum-neubau.mts");
const { START39 } = await import("../src/lib/campaigns.ts");

const tok = n => ("tok" + n).padEnd(20, "x");
const post = body => checkoutLead(new Request("https://skill-studios.com/api/checkout-lead", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));
const person = { firstName: "Mara", lastName: "Beispiel", email: "mara.beispiel@example.org", phone: "0170 1234567" };
const text = html => html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");

test("Tarif nur über die Seite, Name und Laufzeit aus src/config/offers.ts, Preis ohne Ersatz", () => {
  assert.equal(tarife.tariffOfPath("/mitgliedschaft/skill")?.name, "SKILL");
  assert.equal(tarife.tariffOfPath("/Mitgliedschaft/GYM/")?.name, "GYM");
  assert.equal(tarife.tariffOfPath("/mitgliedschaft/elite"), null);
  assert.equal(tarife.tariffOfPath("/checkout"), null);
  assert.equal(tarife.tariffOfLead({ path: "/start39", page: "/checkout" }), null, "alte Angebote sind keine Tarife");
  assert.equal(tarife.tariffOfLead({ path: "/mitgliedschaft/gym", page: "/mitgliedschaft/performance" })?.name, "PERFORMANCE", "Seite beim Abschluss zählt");
  assert.equal(tarife.knownTariff(" skill ")?.name, "SKILL");
  assert.equal(tarife.knownTariff("SKILL Mitgliedschaft"), null);
  assert.equal(tarife.cleanPrice(75), 75);
  assert.equal(tarife.cleanPrice("37,5"), 37.5);
  for (const v of [0, -5, "", "abc", null, undefined, NaN, 5000]) assert.equal(tarife.cleanPrice(v), undefined, String(v));
  assert.equal(tarife.termText(1), "Monatlich kündbar");
  assert.equal(tarife.termText(12), "12 Monate");
  assert.equal(tarife.termText(undefined), "");
  assert.equal(tarife.tariffFormPath(tarife.tariffOfPath("/mitgliedschaft/skill"), 12), "/mitgliedschaft/skill?laufzeit=12");
  assert.deepEqual(tarife.TARIFFS.filter(tarife.hasCourses).map(t => t.key), ["skill", "performance"]);
});

test("Schritt 1 und Abschluss: Kampagne und Angebot aus der Konfiguration, Preis aus dem rate-bundle, Mail Neuer Vertrag", async () => {
  mails.length = 0;
  let r = await post({ token: tok(1), path: "/mitgliedschaft/skill", offer: "Elite", value: 75, months: 12, utm: "Instagram", ...person });
  assert.equal(r.status, 200);
  let l = await store.getCheckoutLead(tok(1));
  assert.equal(l.campaign, "SKILL"); assert.equal(l.offer, "SKILL", "fremder Name aus dem Browser zählt nicht");
  assert.equal(l.path, "/mitgliedschaft/skill"); assert.equal(l.page, "/mitgliedschaft/skill");
  assert.equal(l.price, 75); assert.equal(l.months, 12);
  /* Erinnerungslink: GET liefert Laufzeit und Kampagne */
  const g = await (await checkoutLead(new Request(`https://skill-studios.com/api/checkout-lead?token=${tok(1)}`))).json();
  assert.equal(g.campaign, "SKILL"); assert.equal(g.months, 12);
  r = await post({ token: tok(1), done: true, contractId: "T-1001", value: 75, path: "/mitgliedschaft/skill", offer: "SKILL", months: 12, consent: "denied" });
  assert.equal(r.status, 200);
  l = await store.getCheckoutLead(tok(1));
  assert.equal(l.done, true); assert.equal(l.contractId, "T-1001"); assert.equal(l.price, 75);
  assert.match(l.capi.note, /META_CAPI_TOKEN/);
  assert.equal(mails.length, 1, "nur die Teammail, die Willkommensmail braucht den Magicline-Schlüssel");
  const m = mails[0], body = text(m.html);
  assert.equal(m.subject, "Neuer Vertrag: Mara Beispiel — SKILL");
  assert.match(body, /Tarif SKILL/); assert.match(body, /Laufzeit 12 Monate/); assert.match(body, /Preis 75 € im Monat/);
  assert.match(body, /Quelle Instagram/);
  assert.doesNotMatch(body, /alle vier Wochen|39 €/);
});

test("Abschluss ohne Preis: kein Ersatzpreis, Laufzeit monatlich, Meta ohne Preis nicht gemeldet", async () => {
  mails.length = 0;
  await post({ token: tok(2), path: "/mitgliedschaft/gym", offer: "GYM", months: 1, ...person });
  let l = await store.getCheckoutLead(tok(2));
  assert.equal(l.price, undefined);
  await post({ token: tok(2), done: true, contractId: "T-1002", path: "/mitgliedschaft/gym", offer: "GYM", months: 1, consent: "accepted" });
  const body = text(mails[0].html);
  assert.match(body, /Tarif GYM/); assert.match(body, /Laufzeit Monatlich kündbar/); assert.match(body, /Preis nicht übermittelt/);
  assert.doesNotMatch(body, /\b(29|34|39) €/);
  l = await store.getCheckoutLead(tok(2));
  assert.equal(l.capi.sent, false);
});

test("Alte Aktion START 39 unverändert: Ersatzpreis 39 € wie bisher", async () => {
  mails.length = 0;
  await post({ token: tok(3), path: "/start39", offer: "START 39", ...person });
  await post({ token: tok(3), done: true, contractId: "T-1003", path: "/start39", offer: "START 39" });
  assert.match(text(mails[0].html), /Angebot START 39 ?, 39 € alle vier Wochen/);
});

test("Willkommensmail: GYM ohne Kurse, SKILL mit Kursbuchung, Scan-Termin ohne Trainingsplan, Preis im Monat", () => {
  const base = { firstName: "Mara", email: "mara.beispiel@example.org", contractId: "T-1", startDate: "2026-12-03" };
  const gym = welcome.welcomeMail({ ...base, offerName: "GYM", price: 37, months: 1 }, { attachedDocs: 2, onboarding: {} });
  for (const t of [gym.text, text(gym.html)]) {
    assert.doesNotMatch(t, /Kurs|Class/i, "bei GYM kein Satz über Kurse oder Kursbuchung");
    assert.doesNotMatch(t, /Trainingsplan|alle 4 Wochen|Aufnahmegebühr|geschenkt/);
    assert.match(t, /GYM, 37 € im Monat, monatlich kündbar/);
    assert.match(t, /Scan-Termin/);
  }
  assert.equal(gym.subject, "Willkommen bei SKILL CGN, Mara. Deine Mitgliedschaft GYM");
  assert.match(gym.html, /Scan-Termin wählen/, "ohne Google-Anbindung die offene Terminwahl");
  const skill = welcome.welcomeMail({ ...base, offerName: "SKILL", price: 75, months: 12 }, { attachedDocs: 2, onboarding: { url: "https://skill-studios.com/onboarding?t=test" } });
  assert.match(skill.text, /SKILL, 75 € im Monat, 12 Monate Laufzeit/);
  assert.match(skill.text, /Kurse buchst du/);
  assert.match(skill.html, new RegExp(encodeURIComponent("Hi, ich habe gerade SKILL gebucht, wann passt der Scan?").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  const noPrice = welcome.welcomeMail({ ...base, offerName: "PERFORMANCE", price: 0, months: 1 }, { attachedDocs: 0, onboarding: {} });
  assert.match(noPrice.text, /PERFORMANCE, monatlich kündbar\. Vertrag T-1/);
  assert.doesNotMatch(noPrice.text, /€ im Monat/);
  /* Alte Angebote wie bisher */
  const s39 = welcome.welcomeMail({ ...base, offerName: "START 39", price: 39, months: 1 }, { attachedDocs: 2, onboarding: {} });
  assert.match(s39.text, /Classes buchst du/); assert.match(s39.text, /Trainingsplan/); assert.match(s39.subject, /: dein START 39$/);
});

test("Willkommensmail der Tarife: nur Punkt, Komma und Fragezeichen, alte Angebote unverändert", () => {
  const base = { firstName: "Mara", email: "mara.beispiel@example.org", contractId: "T-2", startDate: "2026-12-03" };
  /* Inhalt der Mail ohne Rahmen (Logo, Fußzeile mit Adresse), ohne Links und ohne CSS */
  const body = html => text(html.slice(html.indexOf("<body"), html.indexOf("SKILL CGN · HYROX Official Gym"))).replace(/https?:\/\/\S+/g, "");
  const mails = [
    welcome.welcomeMail({ ...base, offerName: "GYM", price: 37, months: 1 }, { attachedDocs: 2, onboarding: {} }),
    welcome.welcomeMail({ ...base, offerName: "SKILL", price: 75, months: 12 }, { attachedDocs: 1, onboarding: { url: "https://skill-studios.com/onboarding?t=test" } }),
    welcome.welcomeMail({ ...base, offerName: "PERFORMANCE", price: 169, months: 1 }, { attachedDocs: 0, onboarding: { booked: { start: "2026-12-07T09:30:00Z", end: "2026-12-07T11:00:00Z" } } }),
  ];
  for (const m of mails) for (const t of [m.text.replace(/https?:\/\/\S+/g, ""), body(m.html), m.subject]) {
    assert.doesNotMatch(t, /[:;!()\[\]–—]|\s-\s|^- /m, t.slice(0, 400));
  }
  assert.match(mails[0].text, /^Das ist in GYM drin\.$/m);
  assert.match(mails[0].text, /^1\. 3D Körperscan\. Dein Startpunkt in Zahlen\./m);
  assert.match(mails[0].text, /^Dein nächster Schritt ist der Scan-Termin\. Wähl ihn unter https:\/\/skill-studios\.com\/onboarding$/m);
  assert.match(mails[1].text, /^Dein nächster Schritt ist der Scan-Termin\. Buch ihn unter https:\/\/skill-studios\.com\/onboarding\?t=test$/m);
  assert.match(mails[2].text, /^Dein Scan-Termin ist am Montag, 07\.12\., 10\.30 bis 12 Uhr\.$/m, "Uhrzeit ohne Doppelpunkt");
  assert.match(text(mails[2].html), /Öffnungszeiten\. Montag bis Donnerstag 7 bis 22 Uhr/);
  assert.match(text(mails[2].html), /Fragen\? Schreib per WhatsApp an 0176 10877603/);
  /* START 39 wie bisher, mit den gewohnten Überschriften */
  const s39 = welcome.welcomeMail({ ...base, offerName: "START 39", price: 39, months: 1 }, { attachedDocs: 2, onboarding: {} });
  assert.match(s39.text, /^Gut zu wissen:$/m); assert.match(s39.text, /^Mitbringen: Sportklamotten/m); assert.match(s39.html, /Im Anhang: dein Vertrag/);
});

test("Erinnerung für Tarife: Preis aus dem Datensatz, Link zurück aufs Formular, kein Preis ohne Datensatz-Preis", () => {
  const lead = { token: tok(4), campaign: "SKILL", path: "/mitgliedschaft/skill", firstName: "Mara", price: 75, months: 12 };
  const r = notify.reminderHtml(lead), body = text(r.html);
  assert.equal(r.subject, "Mara, deine Mitgliedschaft SKILL ist noch offen");
  assert.match(r.html, new RegExp(`/mitgliedschaft/skill\\?laufzeit=12&resume=${tok(4)}`));
  assert.match(body, /75 € im Monat/); assert.match(body, /Wir messen deinen Fortschritt\./); assert.match(body, /12 Monate Laufzeit\./);
  assert.doesNotMatch(body, /39|alle 4 Wochen|Aufnahmegebühr|geschenkt/);
  const gym = notify.reminderHtml({ token: tok(5), campaign: "GYM", path: "/mitgliedschaft/gym", firstName: "Mara", months: 1 });
  assert.match(gym.html, new RegExp(`/mitgliedschaft/gym\\?resume=${tok(5)}"`));
  assert.doesNotMatch(text(gym.html), /€|Kurs/, "ohne Preis im Datensatz kein Betrag, bei GYM keine Kurse");
  /* Alte Aktion unverändert */
  assert.match(notify.reminderHtml({ token: tok(6), campaign: "START 39", path: "/start39", firstName: "Mara" }).html, /\/start39\?resume=/);
});

test("Erinnerung unterdrückt: START 39 und BACK 39 nach ihrem Ende, Black Week ab 1.12., Tarife nie", () => {
  const { reminderEnded } = reminderMod;
  const after = "2026-12-01", before = "2026-11-30";
  assert.equal(reminderEnded({ campaign: "START 39", path: "/start39" }, before), false);
  assert.equal(reminderEnded({ campaign: "START 39", path: "/start39" }, after), after > START39.end);
  assert.equal(reminderEnded({ campaign: "BACK 39", path: "/back39" }, after), true);
  assert.equal(reminderEnded({ campaign: "START 39", path: "/start39", page: "/checkout" }, after), after > START39.end, "/checkout endet mit START 39");
  assert.equal(reminderEnded({ campaign: "BLACK WEEK 29", path: "/blackweek" }, before), false);
  assert.equal(reminderEnded({ campaign: "BLACK WEEK 29", path: "/blackweek" }, after), true);
  for (const k of ["gym", "skill", "performance"]) for (const d of [before, after, "2027-06-01"]) assert.equal(reminderEnded({ campaign: k.toUpperCase(), path: `/mitgliedschaft/${k}` }, d), false);
});

test("checkout-reminder am 2.12.: Tarif-Erinnerung geht raus, START 39 und Black Week nicht", async () => {
  mails.length = 0;
  const real = Date.now, at = Date.parse("2026-12-02T10:00:00.000Z");
  const created = new Date(at - 20 * 60 * 1000).toISOString();
  for (const [n, campaign, path] of [[10, "PERFORMANCE", "/mitgliedschaft/performance"], [11, "START 39", "/start39"], [12, "BLACK WEEK 29", "/blackweek"]])
    await store.saveCheckoutLead({ token: tok(n), campaign, path, ...person, createdAt: created, done: false, ...(n === 10 ? { price: 169, months: 1 } : {}) });
  Date.now = () => at;
  try { await reminderMod.default(); } finally { Date.now = real; }
  const subjects = mails.map(m => m.subject);
  assert.ok(subjects.includes("Mara, deine Mitgliedschaft PERFORMANCE ist noch offen"), subjects.join(" | "));
  assert.ok(!subjects.some(s => /START 39|Gym Only/.test(s)), subjects.join(" | "));
  const perf = mails.find(m => /PERFORMANCE/.test(m.subject));
  assert.match(text(perf.html), /169 € im Monat/);
  assert.equal(!!(await store.getCheckoutLead(tok(10))).mailedAt, true);
  assert.equal((await store.getCheckoutLead(tok(11))).mailedAt, undefined);
});

/* ---------- Tagesbericht ---------- */
const L = (n, o) => ({ token: tok("r" + n), campaign: "START 39", path: "/start39", firstName: "Lena" + n, lastName: "Muster", email: `lena${n}@example.org`, phone: "0170", createdAt: "2026-11-20T10:00:00.000Z", ...o });
const bw = [
  L(1, { campaign: "BLACK WEEK 29", path: "/blackweek", page: "/blackweek", done: true, contractId: "BW-1", doneAt: "2026-11-20T10:30:00.000Z", utm: "Instagram" }),
  L(2, { campaign: "BLACK WEEK 29", path: "/blackweek", page: "/blackweek", createdAt: "2026-11-30T09:00:00.000Z", done: true, contractId: "BW-2", doneAt: "2026-11-30T09:30:00.000Z" }),
  L(3, { campaign: "BLACK WEEK 29", path: "/blackweek", page: "/blackweek", createdAt: "2026-11-30T11:00:00.000Z" }),
];
const s39 = [L(4, { page: "/start39", createdAt: "2026-11-30T12:00:00.000Z", done: true, contractId: "S-4", doneAt: "2026-11-30T12:10:00.000Z" })];
const tariffs = [
  L(5, { campaign: "SKILL", path: "/mitgliedschaft/skill", page: "/mitgliedschaft/skill", offer: "SKILL", price: 75, months: 12, createdAt: "2026-12-02T09:00:00.000Z", done: true, contractId: "SK-5", doneAt: "2026-12-02T09:20:00.000Z", utm: "Google Suche/Maps" }),
  L(6, { campaign: "GYM", path: "/mitgliedschaft/gym", page: "/mitgliedschaft/gym", offer: "GYM", price: 37, months: 1, createdAt: "2026-12-02T15:00:00.000Z" }),
];
const blocksOf = r => r.summary.blocks;
const total = (r, name) => r.summary.campaigns.find(c => c.campaign === name)?.total;

test("Bericht über den 30.11.: wie bisher mit Black Week und START 39, keine leeren Tarif-Blöcke", () => {
  const r = report.buildSalesReport([...bw, ...s39], new Date("2026-12-01T07:00:00.000Z"));
  assert.equal(r.day, "2026-11-30");
  assert.deepEqual([...blocksOf(r)].sort(), ["BLACK WEEK 29", "START 39"]);
  assert.match(r.html, /Summe seit Start, gezählt ab 20\.11\./);
});

test("Bericht über den 2.12.: GYM, SKILL, PERFORMANCE in fester Reihenfolge auch mit 0, START 39 und Black Week nur in Seit Start", () => {
  const r = report.buildSalesReport([...bw, ...s39, ...tariffs], new Date("2026-12-03T07:00:00.000Z"));
  assert.equal(r.day, "2026-12-02");
  assert.deepEqual(blocksOf(r), ["GYM", "SKILL", "PERFORMANCE"], "START 39 endet am " + START39.end);
  const perf = r.summary.campaigns.find(c => c.campaign === "PERFORMANCE") ?? null;
  assert.equal(perf, null, "PERFORMANCE ohne Daten steht nicht in der Zählung, hat aber einen Block mit 0");
  assert.match(r.html, />PERFORMANCE<\/h2>/);
  const order = ["GYM", "SKILL", "PERFORMANCE"].map(n => r.html.indexOf(`>${n}</h2>`));
  assert.ok(order.every((v, i) => v > 0 && (i === 0 || v > order[i - 1])), "Reihenfolge GYM, SKILL, PERFORMANCE");
  assert.doesNotMatch(r.html, />BLACK WEEK 29<\/h2>|>START 39<\/h2>/);
  assert.match(r.html, /<td[^>]*>BLACK WEEK 29<\/td><td[^>]*>3<\/td><td[^>]*>2<\/td>/, "Black Week 29 in Seit Start");
  assert.match(r.subject, /1 Vertrag, 2 Formulare gestartet/);
  assert.equal(r.contractsYesterday.length, 1); assert.equal(r.contractsYesterday[0].campaign, "SKILL");
  assert.equal(r.summary.sinceStart.contracts, 4);
});

test("Zählung seit Start: Black Week schrumpft nicht, wenn die Datensätze nach 30 Tagen gelöscht sind", () => {
  const first = report.buildSalesReport([...bw, ...s39, ...tariffs], new Date("2026-12-03T07:00:00.000Z"));
  /* 31 Tage später: Black Week und START 39 sind gelöscht, nur die Tarife sind noch da */
  const later = report.buildSalesReport(tariffs, new Date("2027-01-01T07:00:00.000Z"), { ledger: JSON.parse(JSON.stringify(first.ledger)) });
  assert.deepEqual(total(later, "BLACK WEEK 29"), total(first, "BLACK WEEK 29"));
  assert.equal(total(later, "BLACK WEEK 29").contracts, 2);
  assert.equal(total(later, "START 39").contracts, 1);
  assert.equal(later.summary.sinceStart.contracts, first.summary.sinceStart.contracts);
  assert.match(later.html, /Summe seit Start, gezählt ab 20\.11\./);
  /* Ohne gespeicherte Zählung wären es nur die Tarife */
  const without = report.buildSalesReport(tariffs, new Date("2027-01-01T07:00:00.000Z"));
  assert.equal(total(without, "BLACK WEEK 29"), undefined);
  /* Keine Personendaten und keine Tokens in der Zählung */
  const json = JSON.stringify(first.ledger);
  for (const bad of ["lena", "example.org", "Muster", "0170", tok("r1"), "BW-1"]) assert.ok(!json.includes(bad), bad);
});

test("Zählung: ein Datensatz wird nur einmal gezählt, spätere Abschlüsse zählen nach, Testeinträge fliegen raus", () => {
  const open = L(7, { campaign: "SKILL", path: "/mitgliedschaft/skill", createdAt: "2026-12-04T10:00:00.000Z" });
  const a = report.buildSalesReport([open], new Date("2026-12-05T07:00:00.000Z"));
  const b = report.buildSalesReport([{ ...open, done: true, contractId: "SK-7", doneAt: "2026-12-05T10:00:00.000Z" }], new Date("2026-12-06T07:00:00.000Z"), { ledger: a.ledger });
  assert.deepEqual([total(b, "SKILL").starts, total(b, "SKILL").contracts], [1, 1]);
  assert.equal(b.summary.campaigns.find(c => c.campaign === "SKILL").yesterday.contracts, 1);
  const c = report.buildSalesReport([{ ...open, email: "test@example.org" }], new Date("2026-12-06T07:00:00.000Z"), { ledger: b.ledger });
  assert.equal(total(c, "SKILL"), undefined, "als Test erkannt, aus der Zählung entfernt");
  /* Unbrauchbare gespeicherte Zählung zählt wie keine */
  assert.equal(Object.keys(report.mergeLedger({ leads: { x: { c: 1 } } }, [], []).leads).length, 0);
});

test("Block-Regeln: START 39 bis zu seinem Ende, Tarife ab 1.12. auch mit 0", () => {
  const some = { total: { starts: 1 }, yesterday: { starts: 0, contracts: 0 } };
  assert.equal(report.ownBlock("START 39", START39.end, some), true);
  assert.equal(report.ownBlock("START 39", "2027-01-01", some), false);
  assert.equal(report.ownBlock("GYM", "2026-12-01", undefined), true);
  assert.equal(report.ownBlock("GYM", "2026-11-30", undefined), false);
  assert.equal(report.ownBlock("BLACK WEEK 29", "2026-11-30", some), true);
  assert.equal(report.ownBlock("BLACK WEEK 29", "2026-12-01", some), false);
  assert.equal(report.ownBlock("SKILL Mitgliedschaft", "2026-12-01", some), false);
  assert.equal(report.ownBlock("SKILL Mitgliedschaft", "2026-12-01", { total: { starts: 2 }, yesterday: { starts: 0, contracts: 1 } }), true, "Vertrag gestern bleibt sichtbar");
});

test("Neubau am Umschalttag: einmal je Tag, nur mit Build Hook, sonst nichts", async () => {
  const calls = [];
  const post = async url => { calls.push(url); return { ok: true, status: 200 }; };
  const HOOK = "https://api.netlify.com/build_hooks/test0001";
  /* 30.11. 23:30 Berlin: noch kein Umschalttag */
  let r = await neubau.runNeubau({ now: new Date("2026-11-30T22:30:00Z"), hook: HOOK, post });
  assert.equal(r.due, false); assert.equal(calls.length, 0);
  /* 1.12. 00:05 Berlin (23:05 UTC): ohne gültige Variable kein Aufruf */
  r = await neubau.runNeubau({ now: new Date("2026-11-30T23:05:00Z"), hook: "https://example.com/hook", post });
  assert.equal(r.due, true); assert.equal(r.triggered, false); assert.equal(calls.length, 0);
  /* mit Build Hook: genau ein Aufruf, der zweite Lauf der Nacht baut nicht noch einmal */
  r = await neubau.runNeubau({ now: new Date("2026-11-30T23:05:00Z"), hook: HOOK, post });
  assert.equal(r.triggered, true); assert.equal(calls.length, 1);
  assert.match(calls[0], /^https:\/\/api\.netlify\.com\/build_hooks\/test0001\?trigger_title=Neubau%20Umschalttag%202026-12-01$/);
  r = await neubau.runNeubau({ now: new Date("2026-11-30T23:35:00Z"), hook: HOOK, post });
  assert.equal(r.triggered, false); assert.equal(calls.length, 1);
  /* Fehlschlag: kein Eintrag, der nächste Lauf versucht es noch einmal */
  const fail = async url => { calls.push(url); return { ok: false, status: 500 }; };
  const before = calls.length;
  r = await neubau.runNeubau({ now: new Date("2027-01-01T00:05:00+01:00"), hook: HOOK, post: fail });
  assert.equal(r.triggered, false);
  assert.equal(calls.length, before + (r.due ? 1 : 0));
});

test("Erinnerungslink: nur Links aus Mails dieser Version öffnen Schritt 1, ältere bekommen 404, erneuter Schritt 1 behält Merker und Mailzeit, Status nach Zahlung bleibt", async () => {
  mails.length = 0;
  const real = Date.now, at = Date.parse("2026-12-09T10:00:00.000Z");
  const status = async t => (await checkoutLead(new Request(`https://skill-studios.com/api/checkout-lead?token=${t}`))).status;
  const paid = async t => (await checkoutLead(new Request(`https://skill-studios.com/api/checkout-lead?token=${t}&status=1`))).status;
  const vor = m => new Date(at - m * 60 * 1000).toISOString();
  /* Mail einer älteren Version (ohne linkV) */
  await store.saveCheckoutLead({ token: tok(30), campaign: "SKILL", path: "/mitgliedschaft/skill", ...person, createdAt: vor(120), done: false, mailedAt: vor(100) });
  /* noch keine Erinnerung */
  await store.saveCheckoutLead({ token: tok(31), campaign: "GYM", path: "/mitgliedschaft/gym", ...person, createdAt: vor(20), done: false, price: 37, months: 1 });
  Date.now = () => at;
  try {
    assert.equal(await status(tok(30)), 404, "älterer Link öffnet Schritt 1 nicht mehr");
    assert.equal(await paid(tok(30)), 200, "Status nach Zahlung bleibt");
    assert.equal(await status(tok(31)), 200, "ohne Erinnerung wie bisher");
    await reminderMod.default();
  } finally { Date.now = real; }
  const l31 = await store.getCheckoutLead(tok(31)), l30 = await store.getCheckoutLead(tok(30));
  assert.ok(l31.mailedAt); assert.equal(l31.linkV, 2, "Mail dieser Version setzt den Merker");
  assert.equal(await status(tok(31)), 200, "Link aus der Mail dieser Version öffnet Schritt 1");
  assert.equal(l30.linkV, undefined, "älterer Lead bekommt keine neue Mail und keinen Merker");
  assert.equal(l30.mailedAt, vor(100));
  assert.equal(mails.filter(m => JSON.stringify(m.to).includes(person.email)).filter(m => /GYM/.test(m.subject)).length, 1);
  /* Schritt 1 erneut abgeschickt (Bearbeiten, Weiter): Merker und Mailzeit bleiben */
  await post({ token: tok(31), path: "/mitgliedschaft/gym", offer: "GYM", value: 37, months: 1, ...person });
  const again = await store.getCheckoutLead(tok(31));
  assert.equal(again.linkV, 2); assert.equal(again.mailedAt, l31.mailedAt);
  assert.equal(await status(tok(31)), 200);
  await post({ token: tok(30), path: "/mitgliedschaft/skill", offer: "SKILL", value: 75, months: 12, ...person });
  const old = await store.getCheckoutLead(tok(30));
  assert.equal(old.linkV, undefined, "erneuter Schritt 1 erfindet keinen Merker"); assert.equal(old.mailedAt, vor(100));
  assert.equal(await status(tok(30)), 404, "auch nach erneutem Schritt 1 gesperrt");
  assert.equal(await paid(tok(30)), 200);
});

test("Abschluss bleibt: Schritt 1 noch einmal (zweiter Tab mit demselben Link) ändert nichts, keine Erinnerung nach dem Kauf", async () => {
  await post({ token: tok(40), path: "/mitgliedschaft/gym", offer: "GYM", value: 37, months: 1, utm: "Google", ...person });
  await post({ token: tok(40), done: true, contractId: "T-4001", value: 37, path: "/mitgliedschaft/gym", offer: "GYM", months: 1, consent: "denied" });
  const bought = await store.getCheckoutLead(tok(40));
  assert.equal(bought.done, true); assert.equal(bought.contractId, "T-4001"); assert.ok(bought.doneAt);
  mails.length = 0;
  const r = await post({ token: tok(40), path: "/mitgliedschaft/gym", offer: "GYM", value: 37, months: 1, utm: "direkt", ...person, firstName: "Anders" });
  assert.equal(r.status, 200, "Antwort wie immer, das Formular wertet sie nicht aus");
  assert.deepEqual(await store.getCheckoutLead(tok(40)), bought, "Kauf, Vertragsnummer, Kaufzeit, Name und Quelle bleiben");
  const real = Date.now; Date.now = () => Date.parse(bought.createdAt) + 20 * 60 * 1000;
  try { await reminderMod.default(); } finally { Date.now = real; }
  assert.equal(mails.filter(m => JSON.stringify(m).includes(tok(40))).length, 0, "keine Erinnerung nach dem Kauf");
});
