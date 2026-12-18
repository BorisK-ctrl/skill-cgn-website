/* Test der Datumsweiterleitungen (src/lib/redirects.ts und netlify/edge-functions/datum-weiterleitungen.ts) in Node, ohne Netz.
   Aufruf: npm run test:redirects */
import { test } from "node:test";
import assert from "node:assert/strict";
import { redirectTarget, normPath, withSearch, REDIRECT_PATHS, REDIRECT_DATES } from "../src/lib/redirects.ts";
import { START39, BACK39 } from "../src/lib/campaigns.ts";
import { TARIFE_START } from "../src/config/offers.ts";
import handler, { config, edgeToday, locationFor } from "../netlify/edge-functions/datum-weiterleitungen.ts";
import { SWITCH_DAYS, nextDay, rebuildDue, buildHookUrl, XMAS_PROMO_END, HOLIDAYS_END } from "../src/lib/umschalttage.ts";
import { CHALLENGE, challengeSignupOpen } from "../src/config/challenge.ts";
import { readFileSync } from "node:fs";

const OLD = ["/blackweek", "/onlygym29", "/blackmonth", "/blackmonth.html", "/memberships", "/pricing", "/checkout"];
const KEEP = ["/", "/blackweek/danke", "/blackweek/danke.html", "/blackmonth/danke", "/danke", "/mitgliedschaft", "/mitgliedschaft/skill", "/probetraining", "/shop"];
const dates = { tarifeStart: "2026-12-01", start39End: "2026-11-30", back39End: "2026-11-30" };

test("Daten aus der einen Quelle", () => {
  assert.equal(REDIRECT_DATES.tarifeStart, TARIFE_START);
  assert.equal(REDIRECT_DATES.start39End, START39.end);
  assert.equal(REDIRECT_DATES.back39End, BACK39.end);
});

test("/cyberweek nach der Cyber Week auf /mitgliedschaft, auch Großschreibung, Schrägstrich, .html, Dankeseite bleibt", () => {
  for (const p of ["/cyberweek", "/CyberWeek", "/cyberweek/", "/cyberweek.html", "/CYBERWEEK.HTML"]) for (const d of ["2026-12-07", "2027-03-01"])
    assert.equal(redirectTarget(p, d, dates), "/mitgliedschaft", `${p} ${d}`);
  for (const p of ["/cyberweek/danke", "/cyberweek/danke.html"]) assert.equal(redirectTarget(p, "2026-12-07", dates), null, p);
  assert.equal(locationFor(new Request("https://skill-studios.com/cyberweek?utm_source=meta&fbclid=x"), new Date("2026-12-07T00:00:00+01:00")), "/mitgliedschaft?utm_source=meta&fbclid=x");
});

test("/mitgliedschaft/performance (PERFORMANCE seit 15.12.2026 nicht mehr im Verkauf) immer auf /mitgliedschaft, Query bleibt, Dankeseite bleibt", async () => {
  const variants = ["/mitgliedschaft/performance", "/Mitgliedschaft/PERFORMANCE", "/mitgliedschaft/performance/", "/mitgliedschaft/performance.html", "/MITGLIEDSCHAFT/PERFORMANCE.HTML"];
  for (const p of variants) for (const d of ["2026-11-20", "2026-12-15", "2027-03-01"]) assert.equal(redirectTarget(p, d, dates), "/mitgliedschaft", `${p} ${d}`);
  for (const p of ["/mitgliedschaft", "/mitgliedschaft/danke", "/mitgliedschaft/danke.html", "/mitgliedschaft/gym", "/mitgliedschaft/skill", "/mitgliedschaft/skill/", "/mitgliedschaft/performance/danke"])
    assert.equal(redirectTarget(p, "2026-12-15", dates), null, p);
  /* Edge Function: auf genau diesen Pfaden, 302 mit Query (Laufzeit, UTM, Klick-IDs) */
  for (const p of ["/mitgliedschaft/performance", "/mitgliedschaft/performance/", "/mitgliedschaft/performance.html"]) assert.ok(config.path.includes(p), p);
  assert.ok(!config.path.includes("/mitgliedschaft/danke") && !config.path.includes("/mitgliedschaft"), "Übersicht und Dankeseite ohne Edge Function");
  assert.equal(locationFor(new Request("https://skill-studios.com/mitgliedschaft/performance?laufzeit=12&utm_source=google&gclid=x"), new Date("2026-12-15T12:00:00Z")), "/mitgliedschaft?laufzeit=12&utm_source=google&gclid=x");
  const r = await handler(new Request("https://skill-studios.com/mitgliedschaft/performance/?utm_source=meta"), { next: async () => new Response("weiter") });
  assert.equal(r.status, 302);
  assert.equal(r.headers.get("location"), "/mitgliedschaft?utm_source=meta");
  /* Rückfall, wenn die Edge Function ausfällt: Regeln in netlify.toml mit force auf /mitgliedschaft, keine Regel mehr auf das alte Formular */
  const toml = readFileSync(new URL("../netlify.toml", import.meta.url), "utf8");
  const rules = toml.split("[[redirects]]").slice(1).map(b => ({ from: /from\s*=\s*"([^"]*)"/.exec(b)?.[1], to: /\bto\s*=\s*"([^"]*)"/.exec(b)?.[1], status: Number(/status\s*=\s*(\d+)/.exec(b)?.[1]), force: /force\s*=\s*true/.test(b) }));
  for (const from of ["/mitgliedschaft/performance", "/mitgliedschaft/performance/", "/mitgliedschaft/performance.html"]) {
    const rule = rules.find(x => x.from === from);
    assert.ok(rule, `Regel für ${from}`);
    assert.deepEqual([rule.to, rule.status, rule.force], ["/mitgliedschaft", 302, true], from);
    assert.ok(rules.indexOf(rule) < rules.findIndex(x => x.from === "/mitgliedschaft/*"), "vor der Regel für unbekannte Tarife");
  }
  assert.ok(!rules.some(x => x.to === "/mitgliedschaft/performance"), "keine Regel führt mehr auf das alte Formular");
  assert.ok(rules.filter(x => /^\/mitgliedschaft\/danke/.test(x.from || "")).every(x => x.to === "/mitgliedschaft/danke"), "die Dankeseite bleibt (nur danke.html auf danke)");
  /* Im Browser: eigene Route mit DateRedirect vor /mitgliedschaft/:tarif (src/App.tsx) */
  const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  assert.match(app, /<Route path="\/mitgliedschaft\/performance" element=\{<DateRedirect>/);
  assert.ok(app.indexOf('path="/mitgliedschaft/performance"') < app.indexOf('path="/mitgliedschaft/:tarif"'));
});

test("Bis 30.11.2026 keine Weiterleitung", () => {
  for (const p of [...OLD, "/start39", "/back39"]) assert.equal(redirectTarget(p, "2026-11-30", dates), null, p);
  assert.equal(redirectTarget("/blackweek", "2026-11-18", dates), null);
});

test("Ab 1.12.2026 alte Adressen auf /mitgliedschaft, Dankeseiten bleiben", () => {
  for (const p of OLD) assert.equal(redirectTarget(p, "2026-12-01", dates), "/mitgliedschaft", p);
  for (const p of OLD) assert.equal(redirectTarget(p, "2026-12-07", dates), "/mitgliedschaft", p);
  for (const p of KEEP) assert.equal(redirectTarget(p, "2026-12-01", dates), null, p);
  for (const p of ["/BlackWeek", "/blackweek/", "/memberships.html", "/checkout/", "/Pricing"]) assert.equal(redirectTarget(p, "2027-03-01", dates), "/mitgliedschaft", p);
});

test("START 39 und BACK 39 erst nach ihrem Ende, nie vor dem 1.12.2026", () => {
  const long = { ...dates, start39End: "2026-12-31" };
  assert.equal(redirectTarget("/start39", "2026-12-01", long), null);
  assert.equal(redirectTarget("/start39", "2026-12-31", long), null);
  assert.equal(redirectTarget("/start39", "2027-01-01", long), "/mitgliedschaft");
  assert.equal(redirectTarget("/start39", "2026-12-01", dates), "/mitgliedschaft");
  assert.equal(redirectTarget("/back39.html", "2026-12-01", dates), "/mitgliedschaft");
  const early = { ...dates, start39End: "2026-11-20" };
  assert.equal(redirectTarget("/start39", "2026-11-25", early), null, "vor dem 1.12. bleibt der Hinweis beendet");
});

test("Unsinn im Datum oder Pfad wirft nicht", () => {
  assert.equal(redirectTarget("/blackweek", "", dates), null);
  assert.equal(redirectTarget("/blackweek", "morgen", dates), null);
  assert.equal(normPath("/%E0%A4%A"), "/%e0%a4%a");
  assert.equal(normPath(""), "/");
  assert.equal(withSearch("/mitgliedschaft", "?utm_source=x"), "/mitgliedschaft?utm_source=x");
  assert.equal(withSearch("/mitgliedschaft", ""), "/mitgliedschaft");
});

test("Edge Function läuft auf genau den Pfaden der Entscheidung", () => {
  assert.deepEqual([...config.path].sort(), [...REDIRECT_PATHS].sort());
  assert.equal(config.onError, "bypass");
  for (const p of config.path) assert.ok(!p.includes("danke"), p);
});

const next = async () => new Response("weiter", { status: 200 });
const PREVIEW = "https://deploy-preview-12--stellular-lokum-05d42f.netlify.app";

test("Edge Function: Vorschau mit ?datum= leitet weiter, Query bleibt", async () => {
  const r = await handler(new Request(`${PREVIEW}/blackweek?utm_source=meta&datum=2027-01-02`), { next });
  assert.equal(r.status, 302);
  assert.equal(r.headers.get("location"), "/mitgliedschaft?utm_source=meta&datum=2027-01-02");
  const keep = await handler(new Request(`${PREVIEW}/blackweek/danke?datum=2027-01-02`), { next });
  assert.equal(keep.status, 200);
});

test("Edge Function: in Produktion zählt ?datum= nicht", () => {
  const url = new URL("https://skill-studios.com/blackweek?datum=2099-01-01");
  const now = new Date("2026-11-29T12:00:00Z");
  assert.equal(edgeToday(url, now), "2026-11-29");
  assert.equal(locationFor(new Request(url), now), "");
  assert.equal(locationFor(new Request(url), new Date("2026-11-30T23:30:00+01:00")), "", "30.11. 23:30 Berlin");
  assert.equal(locationFor(new Request(url), new Date("2026-12-01T00:00:00+01:00")), "/mitgliedschaft?datum=2099-01-01", "1.12. 0:00 Berlin");
  assert.equal(locationFor(new Request("https://skill-studios.com/checkout", { method: "POST" }), new Date("2027-01-01T12:00:00Z")), "");
});

test("Edge Function wirft nie", async () => {
  const broken = { get url() { throw new Error("kaputt"); }, method: "GET" };
  const r = await handler(broken, { next });
  assert.equal(r.status, 200);
  assert.equal(await r.text(), "weiter");
});

test("Neubau an Umschalttagen: 1.12.2026 und der Tag nach dem Ende von START 39 und BACK 39", () => {
  assert.equal(nextDay("2026-11-30"), "2026-12-01");
  assert.equal(nextDay("2026-12-31"), "2027-01-01");
  assert.ok(SWITCH_DAYS.includes(TARIFE_START));
  assert.ok(SWITCH_DAYS.includes(nextDay(START39.end)) && SWITCH_DAYS.includes(nextDay(BACK39.end)));
  assert.deepEqual([...SWITCH_DAYS], [...new Set(SWITCH_DAYS)].sort(), "sortiert, ohne Doppelte");
  /* Six Week Challenge: Neubau am Tag nach der Weihnachtswerbung (ab dann wirbt die Website für die Challenge) und am Tag nach dem
     Anmeldeschluss (ohne Kaufknopf). XMAS_PROMO_END muss zu XMAS_DAYS.end in src/lib/blackweek.ts passen (dort mit React, deshalb als Text gelesen). */
  const bw = readFileSync(new URL("../src/lib/blackweek.ts", import.meta.url), "utf8");
  const xmasEnd = bw.match(/XMAS_DAYS = \{[^}]*end: "(\d{4}-\d{2}-\d{2})"/)?.[1];
  assert.equal(XMAS_PROMO_END, xmasEnd, "XMAS_PROMO_END in src/lib/umschalttage.ts weicht von XMAS_DAYS.end ab");
  assert.ok(SWITCH_DAYS.includes("2026-12-25") && SWITCH_DAYS.includes("2027-01-01"), "Neubau am 25.12.2026 und 01.01.2027 fehlt");
  assert.ok(SWITCH_DAYS.includes(nextDay(CHALLENGE.signupEnd)), "Neubau am Tag nach dem Anmeldeschluss der Challenge fehlt");
  /* Hinweis zu den Feiertagen auf der Startseite bis 01.01.2027: am 02.01. neu bauen, sonst weicht das vorgerenderte HTML vom Browser ab */
  assert.equal(HOLIDAYS_END, "2027-01-01"); assert.ok(SWITCH_DAYS.includes("2027-01-02"), "Neubau nach dem Ende des Feiertagshinweises fehlt");
  assert.equal(rebuildDue("2027-01-01"), true);
  assert.equal(challengeSignupOpen("2026-12-31"), true, "am 31.12.2026 noch buchbar");
  assert.equal(challengeSignupOpen("2027-01-01"), false, "ab 01.01.2027 nicht mehr buchbar");
  assert.equal(rebuildDue("2026-12-01"), true);
  assert.equal(rebuildDue("2026-11-30"), false);
  assert.equal(rebuildDue("2026-12-02", ["2026-12-01", "2027-01-01"]), false);
  assert.equal(rebuildDue("2027-01-01", ["2026-12-01", "2027-01-01"]), true, "START 39 bis 31.12. verlängert");
  assert.equal(buildHookUrl(" https://api.netlify.com/build_hooks/abc123DEF "), "https://api.netlify.com/build_hooks/abc123DEF");
  for (const v of ["", undefined, null, 42, "http://api.netlify.com/build_hooks/abc", "https://example.com/build_hooks/abc", "https://api.netlify.com/build_hooks/abc?x=1", "https://api.netlify.com/build_hooks/"]) assert.equal(buildHookUrl(v), "", String(v));
});
