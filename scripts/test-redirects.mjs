/* Test der Datumsweiterleitungen (src/lib/redirects.ts und netlify/edge-functions/datum-weiterleitungen.ts) in Node, ohne Netz.
   Aufruf: npm run test:redirects */
import { test } from "node:test";
import assert from "node:assert/strict";
import { redirectTarget, normPath, withSearch, REDIRECT_PATHS, REDIRECT_DATES } from "../src/lib/redirects.ts";
import { START39, BACK39 } from "../src/lib/campaigns.ts";
import { TARIFE_START } from "../src/config/offers.ts";
import handler, { config, edgeToday, locationFor } from "../netlify/edge-functions/datum-weiterleitungen.ts";
import { SWITCH_DAYS, nextDay, rebuildDue, buildHookUrl } from "../src/lib/umschalttage.ts";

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
  assert.ok(SWITCH_DAYS.includes("2026-12-25"), "Neubau nach der Werbung für den Weihnachtsgutschein");
  assert.deepEqual([...SWITCH_DAYS], [...new Set(SWITCH_DAYS)].sort(), "sortiert, ohne Doppelte");
  assert.equal(rebuildDue("2026-12-01"), true);
  assert.equal(rebuildDue("2026-11-30"), false);
  assert.equal(rebuildDue("2026-12-02", ["2026-12-01", "2027-01-01"]), false);
  assert.equal(rebuildDue("2027-01-01", ["2026-12-01", "2027-01-01"]), true, "START 39 bis 31.12. verlängert");
  assert.equal(buildHookUrl(" https://api.netlify.com/build_hooks/abc123DEF "), "https://api.netlify.com/build_hooks/abc123DEF");
  for (const v of ["", undefined, null, 42, "http://api.netlify.com/build_hooks/abc", "https://example.com/build_hooks/abc", "https://api.netlify.com/build_hooks/abc?x=1", "https://api.netlify.com/build_hooks/"]) assert.equal(buildHookUrl(v), "", String(v));
});
