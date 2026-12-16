/* Tagesbericht Verkauf (sales-report.mts): aus den Checkout-Datensätzen (checkout-leads), die es ohnehin gibt. Zählt unabhängig von Cookies:
   Schritt 1 abgeschickt (Kontaktdaten) → Zahlungsschritt erreicht → Vertrag, dazu Erinnerungsmails und Quellen je Aktion.
   Reine Funktion ohne Speicher und Mail, damit sie sich testen lässt. Keine Namen im Bericht, nur Vertragsnummern.

   Tarifleiter ab 1.12.2026 (Auftrag Tarife 2027, D15):
   - Eigene Blöcke für GYM und SKILL in fester Reihenfolge, auch mit 0 (ab Berichtstag TARIFE_START, vorher nur mit Daten).
   - GYM 29 von /gym29 (Auftrag Boris vom 15.12.2026, B-D7): eigener Block und eigene Zeile in der "Summe seit Start" zwischen GYM und SKILL,
     sobald es das erste Formular gibt. Vorher nicht, solange fehlt das Angebot noch in Magicline und die Seite leitet auf /mitgliedschaft.
   - PERFORMANCE wird seit 15.12.2026 nicht mehr verkauft (LEGACY_TARIFFS in src/config/offers.ts, Entscheidung Boris): kein eigener Block und
     keine eigene Zeile in der "Summe seit Start", Altfälle zählen nur in der Summe (mit einem Satz darunter, damit die Summe stimmt) und in
     den Zahlen von gestern. Unter "Verträge gestern" steht ein Altfall mit seinem Namen und seiner Vertragsnummer.
   - START 39 hat einen eigenen Block nur für Berichtstage bis START39.end (src/lib/campaigns.ts), BACK 39 bis BACK39.end, Black Week und die
     alten Angebote von /checkout bis 30.11.2026 (der Tag vor TARIFE_START). Danach stehen sie nur noch in der "Summe seit Start".
   - "Summe seit Start": je Angebot und gesamt, auch Black Week 29. Sie kommt aus der Zählung (ReportLedger): je Checkout ein Eintrag ohne
     Personendaten, Schlüssel gehasht, im Blob-Store "reports" (lib/store.ts). Die Zählung behält jeden Checkout, auch wenn checkout-reminder den
     Datensatz nach 30 Tagen löscht. So schrumpft keine Summe. Auch die Spalte "seit" der Blöcke und die Quellen kommen aus der Zählung.
   - "Gestern" ändert sich nicht: wer gestern Schritt 1 abgeschickt oder abgeschlossen hat, steht ohnehin noch in den Datensätzen. */
import { createHash } from "node:crypto";
import type { CheckoutLead } from "./store";
import { F_MONO } from "./notify";
import { tariffOfLead, GYM29, LEGACY_TARIFFS, TARIFFS } from "./tarife";
import { START39, BACK39 } from "../../../src/lib/campaigns.ts";
import { TARIFE_START, tarifeActive } from "../../../src/config/offers.ts";

const H = 3600000;
const BERLIN_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" });
const dayOf = (iso?: string) => { const t = iso ? Date.parse(iso) : NaN; return Number.isFinite(t) ? BERLIN_DAY.format(new Date(t)) : ""; };
const label = (day: string) => new Date(day + "T12:00:00Z").toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: "UTC" });
const short = (day: string) => new Date(day + "T12:00:00Z").toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", timeZone: "UTC" });
const time = (iso: string) => new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)} %` : "—");

/* Kanal aus Hostname oder Android-Paket: dieselben Regeln wie channelOf in src/lib/events.ts (für alte Einträge "Referrer <host>") */
function channelOf(host: string, app: boolean): string {
  const h = host.replace(/^www\./, "").toLowerCase();
  if (/^com\.google\.android\.(googlequicksearchbox|apps\.maps)$/.test(h)) return "Google Suche/Maps";
  if (h === "com.google.android.gm" || h === "mail.google.com") return "E-Mail (Gmail)";
  if (h === "com.google.android.apps.messaging") return "SMS";
  if (h === "com.google.android.youtube" || /(^|\.)youtube\.com$/.test(h)) return "YouTube";
  if (/^com\.instagram\./.test(h) || /(^|\.)instagram\.com$/.test(h)) return "Instagram";
  if (/^com\.facebook\./.test(h) || /(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/.test(h)) return "Facebook";
  if (/^com\.whatsapp/.test(h) || /(^|\.)whatsapp\.com$/.test(h)) return "WhatsApp";
  if (/^(com\.zhiliaoapp\.musically|com\.ss\.android\.)/.test(h) || /(^|\.)tiktok\.com$/.test(h)) return "TikTok";
  if (/^(maps\.)?google\.[a-z]{2,3}(\.[a-z]{2})?$/.test(h)) return "Google Suche/Maps";
  if (h === "skill-studios.com" || h.endsWith(".skill-studios.com")) return "intern";
  return (app ? "App " : "Referrer ") + h;
}
/* Quelle gruppieren: ohne "Einstieg …" und Erinnerungsmail; alte Einträge "Referrer l.instagram.com" auf den Kanal abbilden */
export function sourceGroup(utm?: string): string {
  let s = String(utm || "").split(" · ").filter(p => !/^Einstieg |Erinnerungsmail/.test(p)).join(" · ").trim();
  const ref = /^Referrer (\S+)$/.exec(s)?.[1];
  /* Altes Format: Android-Apps kamen als Paketname (com.google.android.gm), Webseiten als Hostname */
  if (ref) s = channelOf(ref, /^com\.[a-z0-9_]+\.[a-z0-9_.]+$/.test(ref.toLowerCase()) && !/\.(com|de|net|org)$/.test(ref.toLowerCase()));
  return s || "unbekannt";
}
/* Aktion für den Bericht: /checkout (Mitgliedschaften) läuft im Datensatz unter START 39 (Erinnerungslink, Meta), zählt hier aber als eigenes Angebot.
   Alte Datensätze ohne page: START 39 mit Laufzeit (months) kam von /checkout, START 39 selbst hat keine Laufzeitwahl.
   Tarife GYM und SKILL, Altfall PERFORMANCE: über die Seite /mitgliedschaft/<tarif> (lib/tarife.ts), Name aus src/config/offers.ts. GYM 29
   ebenso über die Seite /gym29. */
export function campaignOf(l: Pick<CheckoutLead, "campaign" | "page" | "offer" | "months"> & Partial<Pick<CheckoutLead, "path">>): string {
  const tariff = tariffOfLead(l);
  if (tariff) return tariff.name;
  if (l.page === "/checkout") return l.offer || "Mitgliedschaft (/checkout)";
  if (!l.page && l.campaign === "START 39" && l.months) return "Mitgliedschaft (/checkout)";
  return l.campaign || "unbekannt";
}

/* Wie weit kam jemand? Schritt 1 = Datensatz existiert. Zahlungsschritt: Vertrag, Abbruch in Schritt 3, Kartendaten oder Stripe. */
const reachedPayment = (l: CheckoutLead) => !!l.done || Math.max(l.maxStep || 0, l.abandonedStep || 0) >= 3 || !!l.card || !!l.stripe || !!l.express;
/* Abschlusszeit: doneAt (neu), sonst die Zeit der Vertragsmail, Stripe-Zahlung oder Meta-Meldung, zuletzt Schritt 1 */
const doneTime = (l: CheckoutLead): string | undefined => !l.done || !l.contractId ? undefined
  : l.doneAt || (l as any).mails?.at || l.stripe?.paidAt || l.capi?.at || l.createdAt;
type MetaKey = "sent" | "consent" | "token" | "other" | "unknown";
const META_KEYS: readonly MetaKey[] = ["sent", "consent", "token", "other", "unknown"];
const metaStatus = (l: CheckoutLead): { key: MetaKey; text: string } => {
  /* Nur was der Server getan hat. Der Browser meldet den Kauf zusätzlich, wenn auf der Dankeseite zugestimmt wird. */
  if (l.capi?.sent) return { key: "sent", text: "per Server an Meta gemeldet" };
  const n = l.capi?.note || "";
  if (/Cookie-Zustimmung/.test(n)) return { key: "consent", text: "nicht per Server an Meta (keine Cookie-Zustimmung)" };
  if (/META_CAPI_TOKEN/.test(n)) return { key: "token", text: "nicht per Server an Meta (META_CAPI_TOKEN fehlt)" };
  if (l.capi) return { key: "other", text: `nicht per Server an Meta (${n.slice(0, 60) || "Fehler"})` };
  return { key: "unknown", text: "Meta-Meldung unbekannt" };
};

/* ---------- Zählung seit Start (ReportLedger) ----------
   Ein Eintrag je Checkout, ohne Personendaten: c Angebot (campaignOf), s Tag von Schritt 1, p Zahlungsschritt erreicht, d Tag des Vertrags
   (nur mit Vertrag), m Tag der Erinnerungsmail, r nach der Erinnerung abgeschlossen, q Quelle (sourceGroup, ohne = unbekannt), k Meta-Meldung
   per Server (nur mit Vertrag). Schlüssel: Hash des Checkout-Tokens (das Token selbst öffnet die Daten aus Schritt 1, es gehört nicht hierher).
   Jeder Lauf schreibt die Einträge der vorhandenen Datensätze neu (sie ändern sich nur vorwärts) und behält alle anderen. Testeinträge fliegen
   raus, solange ihr Datensatz noch da ist. */
export interface LedgerEntry { c: string; s: string; p?: 1; d?: string; m?: string; r?: 1; q?: string; k?: MetaKey }
export interface ReportLedger { v: 1; since: string; updatedAt: string; leads: Record<string, LedgerEntry> }
export const ledgerKey = (token: string) => createHash("sha256").update("tagesbericht|" + token).digest("hex").slice(0, 24);
const isEntry = (e: unknown): e is LedgerEntry => !!e && typeof e === "object" && typeof (e as LedgerEntry).c === "string" && typeof (e as LedgerEntry).s === "string";
function entryOf(l: CheckoutLead): LedgerEntry {
  const doneAt = doneTime(l), e: LedgerEntry = { c: campaignOf(l), s: dayOf(l.createdAt) };
  if (reachedPayment(l)) e.p = 1;
  if (doneAt) { e.d = dayOf(doneAt); e.k = metaStatus(l).key; if (l.mailedAt && Date.parse(doneAt) > Date.parse(l.mailedAt)) e.r = 1; }
  if (l.mailedAt) e.m = dayOf(l.mailedAt);
  const q = sourceGroup(l.utm); if (q !== "unbekannt") e.q = q;
  return e;
}
/** Zählung um die vorhandenen Datensätze ergänzen. prev aus dem Speicher (null = noch keine, Unbrauchbares zählt wie keine). */
export function mergeLedger(prev: unknown, real: CheckoutLead[], tests: CheckoutLead[], now = new Date()): ReportLedger {
  const old = prev && typeof prev === "object" && (prev as ReportLedger).leads && typeof (prev as ReportLedger).leads === "object" ? (prev as ReportLedger).leads : {};
  const leads: Record<string, LedgerEntry> = {};
  for (const [k, e] of Object.entries(old)) if (isEntry(e)) leads[k] = e;
  for (const l of tests) if (l?.token) delete leads[ledgerKey(l.token)];
  for (const l of real) if (l?.token) leads[ledgerKey(l.token)] = entryOf(l);
  const since = Object.values(leads).map(e => e.s).filter(Boolean).sort()[0] || "";
  return { v: 1, since, updatedAt: now.toISOString(), leads };
}

export interface Counts { starts: number; payment: number; contracts: number; reminders: number; recovered: number }
export interface CampaignReport { campaign: string; since: string; yesterday: Counts; total: Counts; sources: { source: string; starts: number; contracts: number }[];
  meta: { sent: number; consent: number; token: number; other: number; unknown: number } }
export interface SalesReport { day: string; hasData: boolean; subject: string; html: string; text: string; tests: number;
  /** campaigns: alle Angebote (auch ohne eigenen Block), blocks: die Angebote mit eigenem Block in der Reihenfolge des Berichts */
  summary: { day: string; createdAt: string; tests: number; campaigns: CampaignReport[]; blocks: string[]; sinceStart: { since: string; starts: number; contracts: number } };
  contractsYesterday: { campaign: string; at: string; contractId: string; payment: string; source: string; meta: string }[];
  /** Neue Zählung seit Start zum Speichern (sales-report.mts, nur wenn die alte lesbar war) */
  ledger: ReportLedger }

const zero = (): Counts => ({ starts: 0, payment: 0, contracts: 0, reminders: 0, recovered: 0 });
const TARIFF_NAMES: readonly string[] = TARIFFS.map(t => t.name);
/** Feste Reihenfolge ab TARIFE_START: die Tarife wie in src/config/offers.ts, GYM 29 direkt nach GYM, also zwischen GYM und SKILL (B-D7) */
const FIXED_NAMES: readonly string[] = TARIFFS.flatMap(t => (t.key === "gym" ? [t.name, GYM29.name] : [t.name]));
/** Nicht mehr verkaufte Tarife (PERFORMANCE): nur in der Summe, nie als eigener Block oder eigene Zeile */
const LEGACY_NAMES: readonly string[] = LEGACY_TARIFFS.map(t => t.name);
const isBlackWeek = (c: string) => /BLACK WEEK|CYBER WEEK|GYM ONLY/i.test(c);

/** Zahlen eines Angebots aus seinen Einträgen in der Zählung. day = Berichtstag (gestern). */
function reportOf(campaign: string, entries: LedgerEntry[], day: string): CampaignReport {
  const since = entries.map(e => e.s).filter(Boolean).sort()[0] || (TARIFF_NAMES.includes(campaign) && day >= TARIFE_START ? TARIFE_START : day);
  const r: CampaignReport = { campaign, since, yesterday: zero(), total: zero(), sources: [], meta: { sent: 0, consent: 0, token: 0, other: 0, unknown: 0 } };
  const src = new Map<string, { starts: number; contracts: number }>();
  for (const e of entries) {
    const contract = e.d !== undefined, g = e.q || "unbekannt", s = src.get(g) || { starts: 0, contracts: 0 };
    s.starts++; r.total.starts++;
    if (e.p) r.total.payment++;
    if (e.m !== undefined) r.total.reminders++;
    if (contract) { s.contracts++; r.total.contracts++; r.meta[e.k && META_KEYS.includes(e.k) ? e.k : "unknown"]++; if (e.r) r.total.recovered++; }
    src.set(g, s);
    if (e.s === day) { r.yesterday.starts++; if (e.p) r.yesterday.payment++; }
    if (e.m === day) r.yesterday.reminders++;
    if (contract && e.d === day) { r.yesterday.contracts++; if (e.r) r.yesterday.recovered++; }
  }
  r.sources = [...src].map(([source, v]) => ({ source, ...v })).sort((a, b) => b.contracts - a.contracts || b.starts - a.starts || a.source.localeCompare(b.source));
  return r;
}

/** Eigener Block für den Berichtstag day? Tarife ab TARIFE_START immer (auch mit 0), GYM 29 ab dem ersten Formular, START 39 bis
 *  START39.end, BACK 39 bis BACK39.end, Black Week bis zum Tag vor TARIFE_START, alte Angebote (etwa von /checkout) ebenso, danach nur mit
 *  Formularen oder Verträgen gestern. */
export function ownBlock(campaign: string, day: string, r: CampaignReport | undefined): boolean {
  if (LEGACY_NAMES.includes(campaign)) return false;
  const hasData = !!r && r.total.starts > 0, busy = !!r && r.yesterday.starts + r.yesterday.contracts > 0;
  if (TARIFF_NAMES.includes(campaign)) return tarifeActive(day) || hasData;
  if (campaign === GYM29.name) return hasData;
  if (campaign === START39.name) return day <= START39.end && (hasData || tarifeActive(day));
  if (campaign === BACK39.name) return day <= BACK39.end && hasData;
  if (isBlackWeek(campaign)) return !tarifeActive(day) && hasData;
  return hasData && (!tarifeActive(day) || busy);
}

/* Aktive Aktionen zuerst: gestern etwas los, dann nach Verträgen gesamt */
const byActivity = (a: CampaignReport, b: CampaignReport) => (b.yesterday.starts + b.yesterday.contracts) - (a.yesterday.starts + a.yesterday.contracts) || b.total.contracts - a.total.contracts || b.total.starts - a.total.starts;

export function buildSalesReport(leads: CheckoutLead[], now = new Date(), opts: { ignoreEmails?: string[]; ledger?: unknown; ledgerError?: boolean } = {}): SalesReport {
  const day = dayOf(new Date(now.getTime() - 24 * H).toISOString()); // gestern in Köln
  const ignore = new Set((opts.ignoreEmails || []).map(e => e.trim().toLowerCase()).filter(Boolean));
  /* Tests: "test" am Wortanfang in Name oder E-Mail (Tester, info+test@), eigene Domain, oder REPORT_IGNORE_EMAILS in Netlify */
  const isTest = (l: CheckoutLead) => /(^|[^a-zäöüß])test/i.test(`${l.firstName} ${l.lastName} ${l.email}`) || /@(.+\.)?skill-studios\.com$/i.test(l.email || "") || ignore.has((l.email || "").toLowerCase());
  const real = leads.filter(l => !isTest(l));
  const testLeads = leads.filter(isTest);
  const tests = testLeads.length;

  /* Zählung seit Start: gespeicherte Einträge plus die vorhandenen Datensätze */
  const ledger = mergeLedger(opts.ledger, real, testLeads, now);
  const byCampaign = new Map<string, LedgerEntry[]>();
  for (const e of Object.values(ledger.leads)) byCampaign.set(e.c, [...(byCampaign.get(e.c) || []), e]);
  const all = new Map<string, CampaignReport>();
  for (const [campaign, entries] of byCampaign) all.set(campaign, reportOf(campaign, entries, day));
  const reportFor = (c: string) => all.get(c) || reportOf(c, [], day);

  /* Blöcke: ab TARIFE_START feste Reihenfolge GYM, GYM 29 (sobald es Formulare gibt), SKILL, START 39, danach die übrigen nach Betrieb.
     Vorher wie bisher nach Betrieb. Altfälle (PERFORMANCE) nie als Block (ownBlock). */
  const fixed = tarifeActive(day) ? [...FIXED_NAMES, START39.name] : [];
  const campaigns: CampaignReport[] = [
    ...fixed.filter(c => ownBlock(c, day, all.get(c))).map(reportFor),
    ...[...all.values()].filter(r => !fixed.includes(r.campaign) && ownBlock(r.campaign, day, r)).sort(byActivity),
  ];

  /* Verträge von gestern, auch von Angeboten ohne eigenen Block */
  const contractsYesterday: SalesReport["contractsYesterday"] = [];
  for (const l of real) {
    const doneAt = doneTime(l);
    if (!doneAt || dayOf(doneAt) !== day) continue;
    const recovered = !!l.mailedAt && Date.parse(doneAt) > Date.parse(l.mailedAt);
    contractsYesterday.push({ campaign: campaignOf(l), at: doneAt, contractId: l.contractId || "—", payment: l.stripe || l.card ? (l.express ? "Wallet (Stripe)" : "Karte (Stripe)") : "SEPA",
      source: (l.utm || "unbekannt") + (recovered && !/Erinnerungsmail/.test(l.utm || "") ? " · nach Erinnerungsmail" : ""), meta: metaStatus(l).text });
  }
  contractsYesterday.sort((a, b) => a.at.localeCompare(b.at));

  /* Summe seit Start: alle Angebote mit Daten (ab TARIFE_START die Tarife immer), Tarife, GYM 29 und START 39 zuerst, dann nach Verträgen.
     Altfälle (PERFORMANCE) ohne eigene Zeile, sie zählen nur in der Summe. */
  const totalRows = [...fixed.map(reportFor), ...[...all.values()].filter(r => !fixed.includes(r.campaign))
    .sort((a, b) => b.total.contracts - a.total.contracts || b.total.starts - a.total.starts || a.campaign.localeCompare(b.campaign))]
    .filter(r => (r.total.starts > 0 || TARIFF_NAMES.includes(r.campaign)) && !LEGACY_NAMES.includes(r.campaign));
  const sum = [...all.values()].reduce((s, r) => ({ starts: s.starts + r.total.starts, contracts: s.contracts + r.total.contracts }), { starts: 0, contracts: 0 });
  /* Satz unter der Tabelle: was von den Altfällen in der Summe steckt, sonst passt die Summe nicht zu den Zeilen darüber */
  const legacyRows = [...all.values()].filter(r => LEGACY_NAMES.includes(r.campaign) && r.total.starts > 0);
  const legacyNote = legacyRows.map(r => `Die Summe enthält ${r.campaign} mit ${r.total.starts} ${r.total.starts === 1 ? "Formular" : "Formularen"} und ${r.total.contracts} ${r.total.contracts === 1 ? "Vertrag" : "Verträgen"}, der Tarif wird nicht mehr verkauft.`).join(" ");
  const since = ledger.since || day;

  /* Gestern über alle Angebote, auch die ohne eigenen Block */
  const y = [...all.values()].reduce((s, c) => ({ starts: s.starts + c.yesterday.starts, contracts: s.contracts + c.yesterday.contracts }), { starts: 0, contracts: 0 });
  const subject = `Verkauf gestern (${label(day)}): ${y.contracts} ${y.contracts === 1 ? "Vertrag" : "Verträge"}, ${y.starts} ${y.starts === 1 ? "Formular" : "Formulare"} gestartet`;

  const td = "padding:6px 10px;border-bottom:1px solid #2A3133";
  const num = `${td};text-align:right;font-family:${F_MONO}`;
  const head = (t: string) => `<p style="margin:26px 0 8px;font-family:${F_MONO};font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#FBFF00">${t}</p>`;
  const block = (c: CampaignReport) => {
    /* Drei Spalten, Quote klein unter der Bezeichnung: passt auch auf dem Handy */
    const row = (name: string, a: number, b: number, extra = "") => `<tr><td style="${td}">${name}${extra ? `<br><span style="color:#9aa3a6;font-size:12px">${extra}</span>` : ""}</td><td style="${num}">${a}</td><td style="${num}">${b}</td></tr>`;
    const srcRows = c.sources.slice(0, 8).map(s => `<tr><td style="${td}">${esc(s.source)}</td><td style="${num}">${s.starts}</td><td style="${num}">${s.contracts}</td></tr>`).join("");
    const rest = c.sources.slice(8).reduce((a, s) => ({ starts: a.starts + s.starts, contracts: a.contracts + s.contracts }), { starts: 0, contracts: 0 });
    const m = c.meta, mTotal = m.sent + m.consent + m.token + m.other + m.unknown;
    const metaLine = !mTotal ? "" : `<p style="margin:10px 0 0;font-size:13px;color:#d4d8d9">Meta per Server: ${m.sent} von ${mTotal} Verträgen gemeldet${m.consent ? `, ${m.consent} ohne Cookie-Zustimmung` : ""}${m.other ? `, ${m.other} mit Fehler` : ""}${m.unknown ? `, ${m.unknown} unbekannt` : ""}.</p>`
      + (m.token ? `<p style="margin:8px 0 0;padding:10px 12px;border:2px solid #FBFF00;color:#FBFF00;font-size:13px">META_CAPI_TOKEN fehlt in Netlify: ${m.token} ${m.token === 1 ? "Kauf ging" : "Käufe gingen"} nicht vom Server an Meta.</p>` : "");
    return `<h2 style="margin:30px 0 6px;font-family:'Bebas Neue',Impact,sans-serif;font-weight:400;font-size:30px;letter-spacing:0.5px;color:#fff">${esc(c.campaign)}</h2>
<table style="border-collapse:collapse;color:#fff;font-size:14px;width:100%">
<tr><td style="${td};color:#9aa3a6"></td><td style="${num};color:#9aa3a6;white-space:nowrap">Gestern</td><td style="${num};color:#9aa3a6;white-space:nowrap">seit ${short(c.since)}</td></tr>
${row("Formular gestartet", c.yesterday.starts, c.total.starts)}
${row("Bis zur Zahlung", c.yesterday.payment, c.total.payment, `${pct(c.total.payment, c.total.starts)} der Formulare`)}
${row("<strong>Verträge</strong>", c.yesterday.contracts, c.total.contracts, `${pct(c.total.contracts, c.total.starts)} der Formulare`)}
${row("Erinnerungsmails", c.yesterday.reminders, c.total.reminders)}
${row("Danach abgeschlossen", c.yesterday.recovered, c.total.recovered)}
</table>
${c.sources.length ? `${head(`Quellen seit ${short(c.since)}`)}
<table style="border-collapse:collapse;color:#fff;font-size:13px;width:100%">
<tr><td style="${td};color:#9aa3a6">Quelle</td><td style="${num};color:#9aa3a6">Formulare</td><td style="${num};color:#9aa3a6">Verträge</td></tr>
${srcRows}${c.sources.length > 8 ? `<tr><td style="${td};color:#9aa3a6">${c.sources.length - 8} weitere</td><td style="${num}">${rest.starts}</td><td style="${num}">${rest.contracts}</td></tr>` : ""}
</table>` : ""}${metaLine}`;
  };
  const sinceStart = `${head(`Summe seit Start, gezählt ab ${short(since)}`)}<table style="border-collapse:collapse;color:#fff;font-size:14px;width:100%">
<tr><td style="${td};color:#9aa3a6">Angebot</td><td style="${num};color:#9aa3a6">Formulare</td><td style="${num};color:#9aa3a6">Verträge</td></tr>
${totalRows.map(r => `<tr><td style="${td}">${esc(r.campaign)}</td><td style="${num}">${r.total.starts}</td><td style="${num}">${r.total.contracts}</td></tr>`).join("\n")}
<tr><td style="${td}"><strong>Summe</strong></td><td style="${num}"><strong>${sum.starts}</strong></td><td style="${num}"><strong>${sum.contracts}</strong></td></tr>
</table>${legacyNote ? `\n<p style="margin:8px 0 0;font-size:12px;color:#9aa3a6">${esc(legacyNote)}</p>` : ""}`;
  const list = contractsYesterday.length ? `${head("Verträge gestern")}<table style="border-collapse:collapse;color:#fff;font-size:13px;width:100%">${contractsYesterday.map(c =>
    `<tr><td style="${td};font-family:${F_MONO};white-space:nowrap">${time(c.at)}</td><td style="${td}">${esc(c.campaign)}, Vertrag ${esc(c.contractId)}, ${c.payment}<br><span style="color:#9aa3a6">${esc(c.source)} · ${esc(c.meta)}</span></td></tr>`).join("")}</table>` : "";
  const html = `<h1 style="font-size:34px;margin:0 0 6px">Verkauf gestern</h1>
<p style="margin:0;font-family:${F_MONO};font-size:12px;letter-spacing:1px;color:#9aa3a6">${label(day)} · ${y.contracts} ${y.contracts === 1 ? "Vertrag" : "Verträge"} · ${y.starts} ${y.starts === 1 ? "Formular" : "Formulare"}</p>
${campaigns.map(block).join("")}
${sinceStart}
${list}
<p style="margin:28px 0 0;font-size:12px;color:#9aa3a6">Gezählt wird ab dem abgeschickten Schritt 1, unabhängig von Cookies. Besuche ohne Formular zählt dieser Bericht nicht.
Verträge laut Website, maßgeblich bleibt Magicline. ${tests ? `${tests} ${tests === 1 ? "Testeintrag" : "Testeinträge"} (Name oder E-Mail mit „test“, eigene Domain) nicht mitgezählt.` : ""}
${opts.ledgerError ? "Die gespeicherte Zählung war heute nicht lesbar, deshalb gelten die Summen nur für die Daten der letzten 30 Tage." : "Die Datensätze werden nach 30 Tagen gelöscht, die Zählung seit Start bleibt gespeichert."}</p>`;
  const text = [`Verkauf gestern (${label(day)}): ${y.contracts} Verträge, ${y.starts} Formulare`, ...campaigns.map(c =>
    `${c.campaign}: gestern ${c.yesterday.starts} Formulare, ${c.yesterday.payment} bis Zahlung, ${c.yesterday.contracts} Verträge. Seit ${short(c.since)}: ${c.total.starts} / ${c.total.payment} / ${c.total.contracts}. Quellen: ${c.sources.slice(0, 5).map(s => `${s.source} ${s.starts}/${s.contracts}`).join("; ")}`),
    `Summe seit Start (ab ${short(since)}): ${sum.contracts} Verträge aus ${sum.starts} Formularen. ${totalRows.map(r => `${r.campaign} ${r.total.contracts}/${r.total.starts}`).join("; ")}${legacyNote ? ` ${legacyNote}` : ""}`].join("\n");
  return { day, hasData: real.length > 0, subject, html, text, tests, contractsYesterday, ledger,
    summary: { day, createdAt: now.toISOString(), tests, campaigns: [...all.values()], blocks: campaigns.map(c => c.campaign), sinceStart: { since, ...sum } } };
}
