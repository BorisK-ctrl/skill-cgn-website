/* GET /api/kalender-check → Prüfseite: Bucht die Website Onboarding, Probetraining, Personal Training und Startscan (Zielkalender aus KINDS) live in Google Kalender oder nimmt sie noch Wunschtermine an?
   Zeigt Schritt für Schritt, was fehlt (docs/onboarding-setup.md, Einrichtung). Nach dem Eintragen der Google-Werte in Netlify und dem
   Neuveröffentlichen diese Seite öffnen: alles grün = live. Wichtig, weil die Website bei jedem Google-Fehler still auf Wunschtermine zurückfällt
   und von außen gleich aussieht.
   Ändert nichts: liest nur Zugriffsrechte und Frei/Gebucht und rechnet die freien Zeiten aus, wie die Website es tut (slotsFor je Terminart, wie
   lib/booking.ts freeByDay: Personal Training nur Boris im festen Fenster, Startscan nur in den Wochen der Challenge). Trägt keinen Termin ein.
   Gibt keine Schlüssel, Termine oder Kundendaten heraus, nur ✓/✗ mit Googles Fehlercode. Den vollen Fehlertext schreibt sie ins Function-Log.
   ?format=json für Tests. Bremse: 60 Abrufe je Anschluss und Stunde (ein Abruf sind gut 20 Anfragen an Google, beim Einrichten lädt man oft neu). */
import type { Config } from "@netlify/functions";
import { clientKey, json, berlinDate } from "./lib/util";
import { gcalSetup, gcalConfigured, gcalLogin, calendarAccess, freeBusy, GoogleError } from "./lib/gcal";
import { CALENDARS, PERSONAL, KINDS, STAFF, PT_WINDOW, slotsFor, horizonDays, borisCalendarBlocked, type Kind } from "./lib/onboarding";
import { loadCalData } from "./lib/onboarding-live";
import { allowHit } from "./lib/store";

export type State = "ok" | "fehler" | "hinweis" | "offen";
export interface Item { group: string; label: string; state: State; text: string; code?: string }
/** live: bucht direkt in Google. wunsch: Wunschtermine (nicht eingerichtet oder Google-Fehler). kaputt: Live-Zeiten, aber Eintragen scheitert.
 *  unklar: Prüfung nicht rechtzeitig fertig. */
export type Mode = "live" | "wunsch" | "kaputt" | "unklar";
/** cannotBook: Terminarten, deren Kalender die Website nicht beschreiben darf (Buchung würde beim Eintragen scheitern).
 *  offline: Terminarten, die trotz Einrichtung keine freien Zeiten zeigen, sondern WhatsApp (Personal Training, solange Google den Kalender von
 *  Boris nicht lesen kann). */
export interface CheckResult { mode: Mode; configured: boolean; cannotBook: string[]; offline: string[]; at: string; items: Item[] }

/* Netlify bricht synchrone Functions nach 10 s ab: lieber eine Seite mit "offen" als ein Fehler 502 */
const BUDGET_MS = 8000;
const SCOPES_TEXT = "https://www.googleapis.com/auth/calendar.events,https://www.googleapis.com/auth/calendar.freebusy";
const RIGHTS: Record<string, string> = { owner: "Inhaber", writer: "Änderungen an Terminen vornehmen", reader: "Alle Termindetails sehen", freeBusyReader: "Nur frei/belegt", none: "kein Zugriff" };
const READ = ["reader", "writer", "owner"], WRITE = ["writer", "owner"];

/** Alle Kalender, die die Website liest, je einmal. In die Zielkalender aus KINDS trägt sie Termine ein (book = Terminarten). Namen wie in Google
 *  (3.12.2026), nur für die Anzeige, falls ein Kalender nicht lesbar ist (sonst zeigt die Seite den Namen aus Google). Reihenfolge der
 *  Termine-Kalender wie in CALENDARS.appointments (netlify/functions/lib/onboarding.ts). */
export interface Cal { id: string; name: string; role: string; write: boolean; book: string[] }
export function calendarList(): Cal[] {
  const names = new Map<string, string>([[CALENDARS.onboarding, "Onboarding"], [CALENDARS.probetraining, "Probetraining"], [CALENDARS.service, "SERVICE"]]);
  ["SKILL Classes", "Classes"].forEach((n, i) => CALENDARS.classes[i] && names.set(CALENDARS.classes[i], n));
  ["Urlaub", "Urlaub Coaches"].forEach((n, i) => CALENDARS.absences[i] && names.set(CALENDARS.absences[i], n));
  ["Onboarding", "Probetraining", "Personal Training", "Erstgespräch", "Six Week onboarding", "info@"].forEach((n, i) => CALENDARS.appointments[i] && !names.has(CALENDARS.appointments[i]) && names.set(CALENDARS.appointments[i], n));
  const out = new Map<string, Cal>();
  const add = (id: string, role: string, book?: string) => {
    const c = out.get(id), b = [...(c?.book || []), ...(book ? [book] : [])];
    out.set(id, { id, name: names.get(id) || role, role: c?.role || role, write: b.length > 0, book: b });
  };
  for (const k of Object.values(KINDS)) add(k.calendar, `${k.label}-Termine`, k.label);
  add(CALENDARS.service, "Schichten");
  CALENDARS.classes.forEach(id => add(id, "Kurse"));
  CALENDARS.absences.forEach(id => add(id, "Abwesenheiten"));
  CALENDARS.appointments.forEach(id => add(id, "andere Termine"));
  return [...out.values()];
}

function within<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("Zeitüberschreitung")), Math.max(0, ms)); });
  return Promise.race([p, late]).finally(() => clearTimeout(timer));
}
const message = (e: unknown) => String((e as Error)?.message || e);
/** Googles Fehlercode (unauthorized_client, notFound, accessNotConfigured …) oder eine eigene Kurzform. */
export function codeOf(e: unknown): string {
  if (e instanceof GoogleError) return e.reason || (e.status ? String(e.status) : "network");
  const m = message(e);
  return m.match(/\b(unauthorized_client|invalid_grant|invalid_client|invalid_scope|access_denied)\b/)?.[1]
    || (/Zeitüberschreitung|timeout|aborted/i.test(m) ? "zeit" : /DECODER|PEM|asn1|unsupported/i.test(m) ? "schluessel" : "unbekannt");
}
const maskMail = (e: string) => /^info@/i.test(e) ? e : e.replace(/^(.)[^@]*(@.*)$/, "$1…$2");
const fmt = (iso: string) => new Date(iso).toLocaleString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });

function loginHint(code: string, msg: string, delegation: boolean): string {
  if (code === "unauthorized_client") return delegation
    ? `Domainweite Delegation fehlt oder hat andere Bereiche. Admin-Konsole → Sicherheit → Zugriffs- und Datenverwaltung → API-Steuerung → Domainweite Delegation: Client-ID des Dienstkontos mit genau diesen Bereichen: ${SCOPES_TEXT}`
    : "Google lässt das Dienstkonto nicht anmelden. Dienstkonto und Schlüssel in der Google Cloud Console prüfen.";
  if (code === "invalid_grant") {
    if (/JWT Signature/i.test(msg)) return "Schlüssel und Dienstkonto passen nicht zusammen: GOOGLE_SA_EMAIL und GOOGLE_SA_KEY aus derselben JSON-Datei nehmen.";
    if (/email or User ID/i.test(msg)) return "GOOGLE_SA_SUBJECT ist kein Konto eurer Google-Domain. Eintragen: info@skill-studios.com";
    return "Google lehnt die Anmeldung ab. Neuen JSON-Schlüssel erstellen und GOOGLE_SA_KEY ersetzen.";
  }
  if (code === "invalid_client") return "Dienstkonto unbekannt oder gelöscht. GOOGLE_SA_EMAIL prüfen, sonst neuen Schlüssel erstellen.";
  if (code === "schluessel") return "GOOGLE_SA_KEY ist nicht vollständig. private_key komplett aus der JSON-Datei kopieren.";
  if (code === "zeit" || code === "network") return "Google hat nicht rechtzeitig geantwortet. Seite in einer Minute neu laden.";
  return "Anmeldung fehlgeschlagen. Genauer Text im Function-Log (Netlify → Logs → Functions → kalender-check).";
}
function grant(who: string, name: string, write: boolean) {
  return `In Google Kalender beim Kalender „${name}“: Einstellungen und Freigabe → Für bestimmte Personen freigeben → ${who} mit „${write ? RIGHTS.writer : RIGHTS.reader}“.`;
}
function calHint(code: string, status: number, who: string, name: string, write: boolean): string {
  if (code === "accessNotConfigured" || code === "SERVICE_DISABLED") return "Google Calendar API im Cloud-Projekt einschalten (Anleitung Schritt 1), danach ein paar Minuten warten.";
  if (status === 404 || code === "notFound") return `${who} sieht diesen Kalender nicht. ${grant(who, name, write)}`;
  if (status === 403) return `Kein Zugriff. ${grant(who, name, write)}`;
  if (code === "zeit" || code === "network") return "Google hat nicht rechtzeitig geantwortet. Seite in einer Minute neu laden.";
  return "Fehler beim Lesen. Genauer Text im Function-Log (Netlify → Logs → Functions → kalender-check).";
}

/** Die ganze Prüfung. Schritte, deren Voraussetzung fehlt, stehen auf "offen". */
export async function runCheck(now = new Date()): Promise<CheckResult> {
  const t0 = Date.now(), left = () => BUDGET_MS - (Date.now() - t0);
  const items: Item[] = [];
  const add = (group: string, label: string, state: State, text: string, code?: string) => { items.push({ group, label, state, text, ...(code ? { code } : {}) }); };
  let timedOut = false;
  const note = (where: string, e: unknown) => { if (codeOf(e) === "zeit") timedOut = true; console.log(`kalender-check ${where}:`, message(e)); };

  /* 1. Netlify-Variablen (dieselbe Bedingung wie /api/probetraining/slots und /api/onboarding/frei) */
  const V = "Netlify-Variablen", env = gcalSetup(), secret = (process.env.ONBOARDING_SECRET || "").trim();
  if (!env.email) add(V, "GOOGLE_SA_EMAIL", "fehler", "fehlt: client_email aus der JSON-Datei des Dienstkontos");
  else if (!/^[^@\s]+@[^@\s]+\.iam\.gserviceaccount\.com$/i.test(env.email)) add(V, "GOOGLE_SA_EMAIL", "fehler", "sieht nicht aus wie ein Dienstkonto (…@….iam.gserviceaccount.com). client_email aus der JSON-Datei nehmen.");
  else add(V, "GOOGLE_SA_EMAIL", "ok", env.email.replace(/@.*$/, "@….iam.gserviceaccount.com"));
  if (env.key === "fehlt") add(V, "GOOGLE_SA_KEY", "fehler", "fehlt: private_key aus der JSON-Datei");
  else if (env.key === "unlesbar") add(V, "GOOGLE_SA_KEY", "fehler", "nicht lesbar: private_key komplett kopieren, von -----BEGIN PRIVATE KEY----- bis -----END PRIVATE KEY-----, die \\n so lassen wie in der Datei");
  else add(V, "GOOGLE_SA_KEY", "ok", "Schlüssel lesbar");
  const delegation = !!env.subject, who = delegation ? maskMail(env.subject) : "die Adresse des Dienstkontos (GOOGLE_SA_EMAIL)";
  if (!env.subject) add(V, "GOOGLE_SA_SUBJECT", "hinweis", "leer: Dann muss jeder Kalender einzeln mit dem Dienstkonto geteilt werden. Empfohlen: info@skill-studios.com mit domainweiter Delegation.");
  else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(env.subject)) add(V, "GOOGLE_SA_SUBJECT", "fehler", "keine E-Mail-Adresse. Eintragen: info@skill-studios.com");
  else add(V, "GOOGLE_SA_SUBJECT", "ok", `Website handelt im Namen von ${maskMail(env.subject)}`);
  if (!secret) add(V, "ONBOARDING_SECRET", "fehler", "fehlt: lange Zufallszeichenkette (mind. 32 Zeichen). Ohne sie bleibt die Website bei Wunschterminen.");
  else if (secret.length < 32) add(V, "ONBOARDING_SECRET", "hinweis", `gesetzt, aber nur ${secret.length} Zeichen. Empfohlen: mindestens 32.`);
  else add(V, "ONBOARDING_SECRET", "ok", "gesetzt");
  const configured = gcalConfigured() && !!secret;

  /* 2. Anmeldung bei Google */
  const L = "Google-Anmeldung";
  let loginOk = false;
  if (!env.email || env.key !== "ok") add(L, "Anmeldung", "offen", "erst GOOGLE_SA_EMAIL und GOOGLE_SA_KEY eintragen");
  else {
    try { await within(gcalLogin(), left()); loginOk = true; add(L, "Anmeldung", "ok", delegation ? `angemeldet im Namen von ${maskMail(env.subject)}` : "angemeldet als Dienstkonto"); }
    catch (e) { note("Anmeldung", e); const code = codeOf(e); add(L, "Anmeldung", "fehler", loginHint(code, message(e), delegation), code); }
  }

  /* 3. Kalender: lesen (alle) und eintragen (Zielkalender der Terminarten aus KINDS) */
  const K = "Kalender", cals = calendarList();
  let readOk = loginOk;
  const cannotBook = new Set<string>();
  if (!loginOk) add(K, `${cals.length} Kalender`, "offen", `werden geprüft, sobald die Anmeldung klappt: ${cals.map(c => c.name).join(", ")}`);
  else {
    const res = await Promise.allSettled(cals.map(c => within(calendarAccess(c.id), left())));
    const failed = res.flatMap((r, i) => r.status === "rejected" ? [{ c: cals[i], e: r.reason as unknown }] : []);
    const codes = new Set(failed.map(f => codeOf(f.e)));
    if (failed.length === cals.length && codes.size === 1) {
      /* Alle gleich gescheitert (API aus, Konto sieht nichts, Google langsam): eine Zeile statt elf */
      readOk = false; cals.forEach(c => c.book.forEach(b => cannotBook.add(b)));
      note("Kalender", failed[0].e);
      const code = [...codes][0], status = failed[0].e instanceof GoogleError ? failed[0].e.status : 0;
      const apiOff = code === "accessNotConfigured" || code === "SERVICE_DISABLED";
      const none = !apiOff && (status === 404 || status === 403 || code === "notFound");
      add(K, `Alle ${cals.length} Kalender`, "fehler", !none ? calHint(code, status, who, "", false) : delegation
        ? `${who} sieht keinen der Kalender. Ist GOOGLE_SA_SUBJECT das richtige Konto (info@skill-studios.com)? Sonst die Kalender für ${who} freigeben: ${listDe(BOOK_CALENDARS)} mit „${RIGHTS.writer}“, alle anderen mit „${RIGHTS.reader}“.`
        : "Das Dienstkonto sieht keinen Kalender. Einfacher als jeden Kalender einzeln zu teilen: GOOGLE_SA_SUBJECT = info@skill-studios.com mit domainweiter Delegation (Anleitung Schritte 3 und 5).", code);
    } else cals.forEach((c, i) => {
      const r = res[i];
      if (r.status === "fulfilled") {
        const role = r.value.accessRole, name = r.value.summary.trim() || c.name;
        const canRead = READ.includes(role), canWrite = WRITE.includes(role);
        if (!canRead) readOk = false;
        if (c.write && !canWrite) c.book.forEach(b => cannotBook.add(b));
        if (c.write ? canWrite : canRead) add(K, name, "ok", c.write ? `${RIGHTS[role]}: Website trägt hier ${c.book.join(" und ")}-Termine ein` : `${RIGHTS[role]} (${c.role})`);
        else add(K, name, "fehler", `nur „${RIGHTS[role] || role || "kein Zugriff"}“. ${grant(who, name, c.write)}`, role || undefined);
      } else {
        readOk = false; c.book.forEach(b => cannotBook.add(b));
        note(`Kalender ${c.name}`, r.reason);
        const code = codeOf(r.reason), status = r.reason instanceof GoogleError ? r.reason.status : 0;
        add(K, c.name, "fehler", calHint(code, status, who, c.name, c.write), code);
      }
    });
  }

  /* 4. Eigene Kalender der Coaches (nur frei/belegt). Nicht lesbar = dieser Coach wird nie angeboten, die Website läuft trotzdem. */
  const P = "Eigene Kalender (frei/belegt)", personal = Object.entries(PERSONAL);
  const staffName = (key: string) => STAFF.find(s => s.key === key)?.name || key;
  if (personal.length && !loginOk) for (const [key] of personal) add(P, staffName(key), "offen", "erst Anmeldung");
  else if (personal.length) {
    try {
      const fb = await within(freeBusy(personal.flatMap(([, ids]) => ids), now, new Date(now.getTime() + 86400000)), left());
      for (const [key, ids] of personal) {
        const err = ids.map(id => fb[id]?.error).find(Boolean);
        if (err) add(P, staffName(key), "hinweis", `nicht lesbar: ${staffName(key)} wird nie angeboten. Im eigenen Google Kalender: Für bestimmte Personen freigeben → ${who} mit „${RIGHTS.freeBusyReader}“.`, err);
        else add(P, staffName(key), "ok", "frei/belegt lesbar, Termine dort blocken ihn");
      }
    } catch (e) { note("freeBusy", e); for (const [key] of personal) add(P, staffName(key), "hinweis", "nicht geprüft: Google hat nicht geantwortet", codeOf(e)); }
  }

  /* 5. Freie Zeiten: dieselbe Rechnung wie die Website (lib/booking.ts freeByDay), je Terminart mit eigenem Zeitraum (horizonDays) */
  const F = "Freie Zeiten (wie auf der Website)", kinds = Object.keys(KINDS) as Kind[];
  const offline = new Set<string>();
  let slotsOk = false;
  if (!loginOk || !readOk) for (const kind of kinds) add(F, KINDS[kind].label, "offen", "erst alle Kalender lesbar");
  else {
    try {
      const to = new Date(now.getTime() + Math.max(...kinds.map(horizonDays)) * 86400000);
      const data = await within(loadCalData(now, to), left());
      slotsOk = true;
      for (const kind of kinds) {
        const k = KINDS[kind], days = horizonDays(kind);
        if (kind === "personaltraining" && borisCalendarBlocked(data)) {
          offline.add(k.label);
          add(F, k.label, "fehler", `nicht online buchbar: Google kann den Kalender von Boris nicht lesen. Boris gibt boris.k@skill-studios.com für info@skill-studios.com mindestens auf „Nur Verfügbarkeit (frei/belegt)“ frei, bis dahin zeigt die PT-Terminwahl WhatsApp statt freier Zeiten.`);
          continue;
        }
        const starts = slotsFor(data, kind, { from: now, to: new Date(now.getTime() + days * 86400000), now }).map(s => s.start).sort();
        const dayCount = new Set(starts.map(s => berlinDate(new Date(s)))).size;
        if (starts.length) add(F, k.label, "ok", `${starts.length} freie Starts an ${dayCount} Tagen in ${days} Tagen, nächster ${fmt(starts[0])}`);
        else add(F, k.label, "hinweis", kind === "personaltraining" ? `keine freie Zeit in ${days} Tagen: Boris ist zwischen ${PT_WINDOW.start} und ${PT_WINDOW.end} Uhr belegt.`
          : kind === "startscan" ? `keine freie Zeit in ${days} Tagen: Startscans gibt es nur in den Wochen der Challenge (src/config/challenge.ts), dort Schichten in SERVICE?`
          : `keine freie Zeit in ${days} Tagen. Schichten in SERVICE eingetragen (Titel nur der Vorname)? Alle im Urlaub?`);
      }
    } catch (e) { note("freie Zeiten", e); const code = codeOf(e); for (const kind of kinds) add(F, KINDS[kind].label, "fehler", code === "zeit" ? "Google hat nicht rechtzeitig geantwortet. Seite in einer Minute neu laden." : "Berechnung fehlgeschlagen, Website zeigt Wunschtermine. Genauer Text im Function-Log.", code); }
  }

  /* Wie die Website sich verhält: ohne Variablen Wunschtermine; liest sie nicht alles, fällt sie still auf Wunschtermine zurück;
     liest sie alles, zeigt sie Live-Zeiten, und das Eintragen scheitert dort, wo das Schreibrecht fehlt. */
  const mode: Mode = !configured ? "wunsch" : timedOut ? "unklar" : !loginOk || !readOk || !slotsOk ? "wunsch" : cannotBook.size ? "kaputt" : "live";
  return { mode, configured, cannotBook: [...cannotBook], offline: [...offline], at: now.toISOString(), items };
}

/** Deutsche Aufzählung: "A", "A und B", "A, B und C" */
const listDe = (xs: readonly string[]) => xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} und ${xs[xs.length - 1]}`;
/** Terminarten, die die Website selbst einträgt, und ihre Zielkalender (Schreibrecht nötig). Startscan schreibt in den Kalender Onboarding. */
const BOOK_LABELS = Object.values(KINDS).map(k => k.label);
const BOOK_CALENDARS = calendarList().filter(c => c.write).map(c => c.name);
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const ICON: Record<State, string> = { ok: "✓", fehler: "✗", hinweis: "!", offen: "·" };
function headline(r: CheckResult): [string, string] {
  const live = BOOK_LABELS.filter(l => !(r.offline || []).includes(l)), off = r.offline || [];
  if (r.mode === "live") return [`Live: Die Website bucht ${listDe(live)} direkt in Google Kalender.${off.length ? ` ${listDe(off)} ${off.length > 1 ? "zeigen" : "zeigt"} noch WhatsApp (rote Punkte).` : ""}`,
    `Neue Termine landen sofort in den Kalendern ${listDe(BOOK_CALENDARS)}, Kunde und info@ bekommen eine Mail. Gelöschte oder verschobene Termine erkennt die Website beim nächsten Laden. Falls noch nicht geschehen: die alte Google-Terminseite für Probetrainings in info@ deaktivieren, sie kennt die Website-Termine nicht und kann einen Coach doppelt belegen.`];
  if (r.mode === "kaputt") return [`Achtung: ${listDe(r.cannotBook)} ${r.cannotBook.length > 1 ? "zeigen" : "zeigt"} Live-Zeiten, aber die Buchung scheitert beim Eintragen.`,
    "Es fehlt das Recht, Termine in den Kalender einzutragen (rote Punkte). Kunden sehen nach dem Absenden einen Fehler. Sofort beheben oder die Google-Werte in Netlify wieder entfernen, dann nimmt die Website wieder Wunschtermine an."];
  if (r.mode === "unklar") return ["Prüfung nicht fertig geworden: Google war zu langsam.", "Seite in einer Minute neu laden."];
  if (!r.configured) return ["Noch nicht eingerichtet: Die Website nimmt Wunschtermine an, es entsteht kein Kalendereintrag.",
    "Das Team bestätigt jede Anfrage per Mail und trägt sie von Hand ein. Einrichtung einmalig, etwa 15 Minuten: Anleitung docs/onboarding-setup.md im Website-Projekt (Google Cloud, Admin-Konsole, Netlify). Die roten Punkte unten fehlen noch."];
  return ["Eingerichtet, aber Google antwortet nicht richtig: Die Website nimmt weiter Wunschtermine an.", "Die roten Punkte unten beheben, dann diese Seite neu laden."];
}
export function renderPage(r: CheckResult): string {
  const [title, sub] = headline(r);
  const groups = [...new Set(r.items.map(i => i.group))].map(g => `<h2>${esc(g)}</h2><ul>${r.items.filter(i => i.group === g).map(i =>
    `<li class="${i.state}"><span class="i">${ICON[i.state]}</span><div><b>${esc(i.label)}</b> ${esc(i.text)}${i.code ? ` <code>${esc(i.code)}</code>` : ""}</div></li>`).join("")}</ul>`).join("");
  const at = new Date(r.at).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" });
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Kalender-Check · SKILL CGN</title><style>
@font-face{font-family:"Bebas Neue";src:url(/fonts/BebasNeue-Regular.woff2) format("woff2");font-display:swap}@font-face{font-family:"IBM Plex Mono";src:url(/fonts/IBMPlexMono-Regular.woff2) format("woff2");font-display:swap}
@font-face{font-family:"Space Grotesk";src:url(/fonts/SpaceGrotesk-Regular.woff2) format("woff2");font-weight:400;font-display:swap}@font-face{font-family:"Space Grotesk";src:url(/fonts/SpaceGrotesk-Bold.woff2) format("woff2");font-weight:700;font-display:swap}
body{margin:0;background:#0a0a0a;color:#f5f5f5;font:16px/1.5 "Space Grotesk",system-ui,sans-serif}main{max-width:760px;margin:0 auto;padding:32px 16px 48px}
h1{font:400 40px/1 "Bebas Neue",Impact,sans-serif;letter-spacing:.02em;margin:0 0 20px}h2{font:400 13px/1.4 "IBM Plex Mono",ui-monospace,monospace;text-transform:uppercase;letter-spacing:.08em;color:#a3a3a3;margin:28px 0 8px}
.box{padding:16px 18px;border-left:4px solid}.box.live{border-color:#22c55e;background:#0f2416}.box.wunsch,.box.unklar{border-color:#eab308;background:#241f0b}.box.kaputt{border-color:#ef4444;background:#2a0f0f}
.box p{margin:6px 0 0;color:#d4d4d4}.box strong{font-size:18px}ul{list-style:none;margin:0;padding:0}li{display:flex;gap:12px;padding:10px 0;border-bottom:1px solid #262626}
.i{flex:0 0 22px;font-weight:700;text-align:center}.ok .i{color:#22c55e}.fehler .i{color:#ef4444}.hinweis .i{color:#eab308}.offen{color:#737373}
code{font:12px "IBM Plex Mono",ui-monospace,monospace;color:#a3a3a3}footer{margin-top:28px;color:#737373;font-size:13px}</style></head>
<body><main><h1>Kalender-Check</h1><div class="box ${r.mode}"><strong>${esc(title)}</strong><p>${esc(sub)}</p></div>${groups}
<footer>Stand ${esc(at)}. Diese Seite ändert nichts und trägt keine Termine ein. Neu laden prüft erneut.</footer></main></body></html>`;
}

export default async (req: Request) => {
  if (req.method !== "GET") return json({ error: "Method not allowed" }, 405);
  const ok = await allowHit("kalcheck/" + clientKey(req), 60, 3600000).catch(() => true);
  if (!ok) return json({ error: "Zu viele Abrufe. Bitte in einer Stunde noch einmal." }, 429);
  const r = await runCheck();
  if (new URL(req.url).searchParams.get("format") === "json") return json(r);
  return new Response(renderPage(r), { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
};
export const config: Config = { path: "/api/kalender-check" };
