/* Ablage in Netlify Blobs. Lokal ohne Blobs-Kontext: In-Memory-Fallback (nur für den Dev-Server). */
import { getStore } from "@netlify/blobs";
import { createHash, randomBytes } from "node:crypto";
import type { Booking, TicketAccount } from "./types";

/* Sicherheit (Prüfung 19.11.2026): @netlify/blobs setzt den Schlüssel roh in den URL-Pfad und new URL() löst ".." und "%2e%2e" auf,
   "#" und "?" schneiden ab. Ein Schlüssel aus Nutzereingaben (z. B. E-Mail "../../site:tickets/…") könnte so in einen anderen Store schreiben.
   Darum: jeder Schlüssel wird hier geprüft, und Schlüssel aus E-Mails werden gehasht (hashKey). */
const BAD_KEY = /(^|\/)\.{1,2}(\/|$)|%2e|%2f|%5c|%23|%3f|%25|[#?\\\u0000-\u001f\u007f]/i;
export function safeKey(key: string): string {
  if (!key || key.length > 600 || BAD_KEY.test(key)) throw new Error("Ungültiger Speicher-Schlüssel");
  return key;
}
/** Kurzer Hash für Schlüssel aus persönlichen Daten (E-Mail): keine Daten im Schlüssel, kein Pfad-Trick möglich. */
export const hashKey = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 32);

const mem: Record<string, Map<string, unknown>> = {};
/* Wie Blobs: gespeichert wird eine Kopie zum Zeitpunkt des Speicherns, gelesen eine neue Kopie. Spätere Änderungen am Objekt landen so auch
   lokal und in den Tests nicht unbemerkt im Speicher. */
const copy = <T,>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
function store(name: string) {
  try { return getStore({ name, consistency: "strong" }); } catch { return null; }
}
async function getJSON<T>(name: string, key: string): Promise<T | null> {
  safeKey(key);
  const s = store(name);
  if (!s) return copy((mem[name] ||= new Map()).get(key) as T) ?? null;
  return ((await s.get(key, { type: "json" })) as T) ?? null;
}
async function setJSON(name: string, key: string, value: unknown) {
  safeKey(key);
  const s = store(name);
  if (!s) { (mem[name] ||= new Map()).set(key, copy(value)); return; }
  await s.setJSON(key, value);
}
async function listKeys(name: string, prefix: string): Promise<string[]> {
  if (prefix) safeKey(prefix);
  const s = store(name);
  if (!s) return [...(mem[name] ||= new Map()).keys()].filter(k => k.startsWith(prefix));
  const { blobs } = await s.list({ prefix });
  return blobs.map(b => b.key);
}

/* Buchungen: Schlüssel "<slotId>/<bookingId>" damit Zählung je Slot per Prefix geht. */
export const bookingKey = (slotId: string, id: string) => `${encodeURIComponent(slotId)}/${id}`;
export async function saveBooking(b: Booking) { await setJSON("bookings", bookingKey(b.slotId, b.id), b); await setJSON("booking-index", b.id, { slotId: b.slotId }); }
export async function getBooking(id: string): Promise<Booking | null> {
  const idx = await getJSON<{ slotId: string }>("booking-index", id); if (!idx) return null;
  return getJSON<Booking>("bookings", bookingKey(idx.slotId, id));
}
export async function bookingsForSlot(slotId: string): Promise<Booking[]> {
  const keys = await listKeys("bookings", encodeURIComponent(slotId) + "/");
  const out: Booking[] = [];
  for (const k of keys) { const b = await getJSON<Booking>("bookings", k); if (b) out.push(b); }
  return out;
}
export async function activeBookingCounts(slotIds: string[]): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  await Promise.all(slotIds.map(async id => { const bs = await bookingsForSlot(id); counts[id] = bs.filter(b => b.status !== "cancelled").length; }));
  return counts;
}

/* Ticket-Guthaben je E-Mail */
export async function getTicket(email: string): Promise<TicketAccount | null> { return getJSON<TicketAccount>("tickets", email); }
export async function saveTicket(t: TicketAccount) { await setJSON("tickets", t.email, t); }
/* Verarbeitete Stripe-Events (Idempotenz) */
export async function seenEvent(id: string): Promise<boolean> { return !!(await getJSON("stripe-events", id)); }
export async function markEvent(id: string) { await setJSON("stripe-events", id, { at: new Date().toISOString() }); }

/* Checkout-Abbrecher (START 39 / BACK 39): Schlüssel = Token aus dem Formular. */
/* Willkommensmail (Issue #2): pendingSince = Abschluss, input = Daten für die Mail, sentAt sobald raus */
export interface WelcomeState { pendingSince: string; customerId?: number; sentAt?: string; skipped?: string; docs?: number; tries?: number; note?: string; input?: { offerName: string; price: number; startDate?: string } }
export interface CheckoutLead { welcome?: WelcomeState; token: string; campaign: string; path: string; firstName: string; lastName: string; email: string; phone: string; months?: number; createdAt: string; done?: boolean; doneAt?: string; mailedAt?: string; page?: string; offer?: string; maxStep?: number; leadUuid?: string; customerNumber?: string; utm?: string; abandonedStep?: number; contractId?: string; capi?: { at: string; sent: boolean; status?: number; note?: string };
  /* Monatsbeitrag aus dem rate-bundle, wie ihn das Formular schickt (Tarife GYM und SKILL, Altfälle PERFORMANCE: Schritt 1 und Abschluss). Für Erinnerung
     und Mails, nie ein Ersatzpreis (lib/tarife.ts cleanPrice). */
  price?: number;
  /* Kartenweg: Vertragsdaten bis zur Stripe-Bestätigung (Unterschrift wird nach der Vertragsanlage gelöscht) */
  card?: { rateBundleTermId: number; startDate: string; dob: string; street: string; houseNumber: string; zip: string; city: string; signatureSvgBase64?: string; price: number; offerName: string; sourceUrl?: string; fbp?: string; fbc?: string; savedAt: string;
    /** Cookie-Wahl beim Absenden (Karte, Express). Ohne "accepted" meldet lib/membership.ts den Kauf nicht an Meta, ältere Datensätze ohne Feld auch nicht. */
    consent?: "accepted" | "denied" };
  stripe?: { sessionId?: string; subscriptionId?: string; customerId?: string; paidAt?: string; amount?: number };
  /* Express-Abschluss (Apple Pay, Google Pay, Link direkt auf der Seite): Kontaktdaten kamen aus der Wallet */
  express?: boolean; wallet?: string;
  /* Version des Express-Abschlusses (stripe-express.mts subscribe): 2 = angelegt ab dieser Version. Fehlt bei Express-Abschlüssen älterer
     Versionen (oldExpress). Ändert allein nichts, erlaubt aber, nur ältere Express-Schlüssel zu sperren. */
  expressV?: number;
  /* Zahlungsstatus des Stripe-Abos aus dem Webhook: fehlgeschlagene Rechnung, beendetes Abo */
  payment?: { status: "failed" | "cancelled"; at: string; attempts?: number; amount?: number; note?: string };
  contractError?: string;
  /* Version des Erinnerungslinks (checkout-reminder.mts): 2 = Mail ab der Version, die den Schlüssel beim Laden sofort aus der Adresse nimmt
     (src/lib/resumeKey.ts). Fehlt bei Mails älterer Versionen. Ändert allein nichts, erlaubt aber, nur ältere Links zu sperren. */
  linkV?: number }
/** Schlüssel aus einer Erinnerungsmail älterer Version (ohne linkV): stand offen in der Adresse, öffnet nichts mehr (nur zusammen mit der Sperre). */
export const oldLink = (l: Pick<CheckoutLead, "mailedAt" | "linkV">) => !!l.mailedAt && l.linkV !== 2;
/** Schlüssel eines Express-Abschlusses älterer Version (ohne expressV): src/components/ExpressCheckout.tsx führte bis 30.11.2026 nach der Zahlung
 *  auf /danke?express=<Schlüssel>, er stand also in der Adresse. Öffnet nichts mehr. Erkennungszeichen ist express, gesetzt von jedem
 *  Express-Abschluss (wallet und ein Stripe-Abo ohne Checkout-Sitzung gibt es nur zusammen damit). */
export const oldExpress = (l: Pick<CheckoutLead, "express" | "expressV">) => l.express === true && l.expressV !== 2;
/** Gesperrter Schlüssel (alter Erinnerungslink oder alter Express-Abschluss): öffnet nichts mehr, weder Schritt 1 noch Status, Onboarding-Link,
 *  Terminanfrage oder Express. Stripe-Webhook, Erinnerung, Willkommensmail und Tagesbericht lesen den Datensatz direkt und laufen weiter. */
export const lockedKey = (l: Pick<CheckoutLead, "mailedAt" | "linkV" | "express" | "expressV">) => oldLink(l) || oldExpress(l);
export async function getCheckoutLead(token: string): Promise<CheckoutLead | null> { return getJSON<CheckoutLead>("checkout-leads", token); }
export async function saveCheckoutLead(l: CheckoutLead) { await setJSON("checkout-leads", l.token, l); }
export async function listCheckoutLeadTokens(): Promise<string[]> { return listKeys("checkout-leads", ""); }
export async function deleteCheckoutLead(token: string) { safeKey(token); const s = store("checkout-leads"); if (!s) { mem["checkout-leads"]?.delete(token); return; } await s.delete(token); }
/* Tagesbericht (sales-report.mts): Zahlen je Tag ohne Personendaten. Bleibt, wenn checkout-leads nach 30 Tagen gelöscht werden. */
export async function saveDailyReport(day: string, summary: unknown) { await setJSON("reports", "tag/" + day, summary); }
/* Zählung seit Start (lib/sales-report.ts ReportLedger): je Checkout ein Eintrag ohne Personendaten, Schlüssel gehasht. Bleibt, wenn checkout-leads
   nach 30 Tagen gelöscht werden, damit die Summe seit Start nicht schrumpft. null = noch keine Zählung. Ein Lesefehler wirft (dann nicht speichern). */
export async function getReportLedger<T>(): Promise<T | null> { return getJSON<T>("reports", "gesamt"); }
export async function saveReportLedger(ledger: unknown) { await setJSON("reports", "gesamt", ledger); }
/* Neubau an Umschalttagen (datum-neubau.mts): je Tag ein Eintrag nach dem erfolgreichen Auslösen, damit der zweite Lauf der Nacht nicht
   noch einmal baut. Ohne Personendaten. */
export interface RebuildMark { at: string; status: number }
export async function getRebuildMark(day: string): Promise<RebuildMark | null> { return getJSON<RebuildMark>("neubau", "tag/" + day); }
export async function saveRebuildMark(day: string, mark: RebuildMark) { await setJSON("neubau", "tag/" + day, mark); }
/* Zähler GYM 29 (gym29-plaetze.mts, Auftrag Boris vom 15.12.2026, B-D4): verkaufte Mitgliedschaften GYM 29 als Zahl mit Zeitpunkt der
   Meldung, ohne Personendaten. Ein Eintrag, jede Meldung ersetzt ihn. */
export interface Gym29Count { mitglieder: number; at: string }
export async function getGym29Count(): Promise<Gym29Count | null> { return getJSON<Gym29Count>("gym29", "plaetze"); }
export async function saveGym29Count(c: Gym29Count) { await setJSON("gym29", "plaetze", c); }

/* Vertragsanlage-Protokoll, Schlüssel = Zeitstempel + Token */
export async function saveCheckoutLog(entry: { at: string; token: string; stage: string }) { await setJSON("checkout-log", `${entry.at}_${entry.token || "anon"}_${entry.stage}`, entry); }

/* Hinweise für das Team (fehlgeschlagene Stripe-Zahlung, beendetes Abo): Blob-Store "stripe-alerts", Schlüssel Zeitpunkt + Art. */
export interface StripeAlert { at: string; kind: "payment_failed" | "subscription_deleted"; token?: string; customerNumber?: string; contractId?: string; name?: string; email?: string; amount?: number; attempts?: number; subscriptionId?: string; mailed: boolean; magicline: string }
export async function saveAlert(a: StripeAlert) { await setJSON("stripe-alerts", `${a.at}_${a.kind}`, a); }
export async function listAlerts(): Promise<StripeAlert[]> { const keys = await listKeys("stripe-alerts", ""); const out: StripeAlert[] = []; for (const k of keys.sort().reverse().slice(0, 100)) { const a = await getJSON<StripeAlert>("stripe-alerts", k); if (a) out.push(a); } return out; }

/* ---------- Black Month (Aktion 2026): ein Datensatz je Stripe-Sitzung, Index je E-Mail und Telefon für die Dubletten-Prüfung ---------- */
export interface BlackMonthRecord { sessionId: string; at: string; name: string; email: string; phone: string; amount: number; customerId?: string | null; ref?: string;
  magicline?: string | null; magiclineStatus?: number; duplicateOf?: string; mails: { welcome?: string; staff?: string; nudge?: string; reminder?: string }; appointmentAt?: string | null; capi?: { at: string; sent: boolean; note?: string } }
const phoneKey = (p: string) => { let d = p.replace(/\D/g, ""); if (d.startsWith("00")) d = d.slice(2); else if (d.startsWith("0")) d = "49" + d.slice(1); return d; };
export async function getBlackMonth(sessionId: string) { return getJSON<BlackMonthRecord>("blackmonth", "s/" + sessionId); }
export async function saveBlackMonth(r: BlackMonthRecord) {
  await setJSON("blackmonth", "s/" + r.sessionId, r);
  if (r.email) await setJSON("blackmonth", "idx/email/" + r.email.toLowerCase(), { sessionId: r.sessionId });
  const pk = phoneKey(r.phone || ""); if (pk.length >= 8) await setJSON("blackmonth", "idx/phone/" + pk, { sessionId: r.sessionId });
}
/** Frühere Sitzung mit gleicher E-Mail oder Telefonnummer (Dubletten-Prüfung vor dem Magicline-Interessenten). */
export async function findBlackMonthByContact(email: string, phone: string): Promise<string | null> {
  if (email) { const e = await getJSON<{ sessionId: string }>("blackmonth", "idx/email/" + email.toLowerCase()); if (e?.sessionId) return e.sessionId; }
  const pk = phoneKey(phone || ""); if (pk.length >= 8) { const e = await getJSON<{ sessionId: string }>("blackmonth", "idx/phone/" + pk); if (e?.sessionId) return e.sessionId; }
  return null;
}
export async function listBlackMonth(): Promise<BlackMonthRecord[]> {
  const keys = await listKeys("blackmonth", "s/"); const out: BlackMonthRecord[] = [];
  for (const k of keys) { const r = await getJSON<BlackMonthRecord>("blackmonth", k); if (r) out.push(r); }
  return out;
}

/* ---------- Termine mit Coach über die Website (Onboarding): ein Datensatz je Käufer (E-Mail), damit ein Link nicht mehrfach bucht ---------- */
export interface OnboardingRecord { email: string; name: string; phone?: string; offer?: string; ref?: string; kind?: string; start: string; end: string; staff: string; eventId: string; calendarId?: string;
  bookedAt: string; uncertain?: string[]; mails: { customer: boolean; staff: boolean }; cancelledAt?: string; resentAt?: string }
/** Schlüssel je Person: Kleinbuchstaben, ohne +Zusatz, bei Gmail ohne Punkte. Sonst bucht jemand mit a+1@…, a+2@… beliebig oft. */
export function personKey(email: string): string {
  const e = email.trim().toLowerCase(); const at = e.lastIndexOf("@"); if (at < 1) return e;
  let local = e.slice(0, at).split("+")[0], domain = e.slice(at + 1);
  if (domain === "gmail.com" || domain === "googlemail.com") { local = local.replace(/\./g, ""); domain = "gmail.com"; }
  return `${local}@${domain}`;
}
const recKey = (kind: string | undefined, email: string) => (kind === "probetraining" ? "p/" : kind === "startscan" ? "s/" : "e/") + hashKey(personKey(email)); // gehasht, siehe safeKey
/** Buchung je Kunde und Terminart (Onboarding, Probetraining). */
export async function getOnboarding(email: string, kind = "onboarding") { return getJSON<OnboardingRecord>("onboarding", recKey(kind, email)); }
export async function saveOnboarding(r: OnboardingRecord) { await setJSON("onboarding", recKey(r.kind, r.email), r); }

/** Bremse je Schlüssel (z. B. gehashte IP): höchstens limit Aufrufe im Zeitfenster. true = erlaubt.
 *  Atomar über etag (onlyIfMatch/onlyIfNew): gleichzeitige Anfragen können sich nicht gegenseitig überschreiben. Bei Dauerkonflikt: ablehnen. */
export async function allowHit(key: string, limit: number, windowMs: number): Promise<boolean> {
  safeKey(key);
  const now = Date.now();
  const s = store("ratelimit");
  if (!s) {
    const m = (mem["ratelimit"] ||= new Map()); const cur = ((m.get(key) as number[]) || []).filter(t => now - t < windowMs);
    if (cur.length >= limit) return false; cur.push(now); m.set(key, cur); return true;
  }
  for (let i = 0; i < 6; i++) {
    const got = await s.getWithMetadata(key, { type: "json" }) as { data: unknown; etag?: string } | null;
    const cur = (Array.isArray(got?.data) ? (got!.data as number[]) : []).filter(t => now - t < windowMs);
    if (cur.length >= limit) return false;
    cur.push(now);
    const r = got?.etag ? await s.setJSON(key, cur, { onlyIfMatch: got.etag }) : await s.setJSON(key, cur, { onlyIfNew: true });
    if (r.modified) return true;
  }
  return false;
}

/* ---------- Bremse vor einer Prüfung mit Freigabe (gym29-plaetze.mts, Auftrag vom 15.12.2026, B-D4) ----------
   Code wie reserveHit und releaseHit auf dem Zweig feat/skilltool2 (Commits 49fdf21 und d55b5b4, Prüfung 21. und 22.11.2026). Wird
   SKILLTOOL2 gemergt, bleibt nur eine Fassung. Jeder Versuch belegt vor der Prüfung einen Platz, ein richtiger Zugang gibt ihn danach frei.
   So prüft eine Function je Schlüssel höchstens limit falsche Zugänge im Zeitfenster, auch bei vielen gleichzeitigen Anfragen (Prüfung
   15.12.2026: mit allowHit erst nach der Prüfung und nur lesendem Blick für richtige Token kam ein richtiger Token in einer Welle paralleler
   Anfragen durch, auch weit über der Grenze). */
/* Einträge der Bremse: Zahl (Zeitpunkt, allowHit) oder {t, id} (reserveHit). Unlesbares zählt nicht (NaN fällt aus dem Zeitfenster). */
const hitTime = (h: unknown) => typeof h === "number" ? h : h && typeof (h as { t?: unknown }).t === "number" ? (h as { t: number }).t : NaN;
const isHit = (h: unknown, id: string) => !!h && typeof h === "object" && (h as { id?: unknown }).id === id;
const hasHit = (arr: unknown, id: string) => Array.isArray(arr) && arr.some(h => isHit(h, id));
/** Kurze zufällige Pause nach einem verlorenen Wettlauf (412), damit gleichzeitige Anfragen auseinanderlaufen statt erneut zusammenzustoßen. */
export const backoff = () => new Promise<void>(r => setTimeout(r, 5 + Math.random() * 45));
/* Durchläufe für reserveHit und releaseHit. Ein verlorener Durchlauf heißt: eine andere Anfrage hat in der Zwischenzeit gespeichert, und jede
   Anfrage speichert hier höchstens zweimal (belegen, freigeben). Für eine Welle von bis zu 10 gleichzeitigen Anfragen eines Anschlusses reichen
   24 Durchläufe. Laufen dauerhaft viele Anfragen eines Anschlusses parallel, kann eine trotzdem leer ausgehen: selten 503 (der Aufrufer
   wiederholt) oder ein Platz bleibt bis zum Ende des Zeitfensters belegt (Logeintrag), die Bremse ist dann nur strenger. */
const HIT_TRIES = 24;
/** Bremse, die nie offen fallen darf: erlaubt nur, wenn der Versuch nachweislich gespeichert ist. Jeder Versuch bekommt eine zufällige
 *  Kennung {t, id}; die Schreib-Antwort von @netlify/blobs allein beweist nichts, darum wird nachgelesen. Ist die Kennung schon gespeichert
 *  (Antwort verloren, der Client wiederholte und bekam 412), zählt sie einmal, nicht doppelt.
 *  Rückgabe: die Kennung (für releaseHit) oder false = Grenze erreicht. Fehler (Aufrufer lehnt mit 503 ab): Versuch nicht bestätigt,
 *  Speicher gestört oder Dauerkonflikt. */
export async function reserveHit(key: string, limit: number, windowMs: number): Promise<string | false> {
  safeKey(key);
  const now = Date.now(), id = randomBytes(12).toString("hex"), s = store("ratelimit");
  if (!s) {
    const m = (mem["ratelimit"] ||= new Map()), cur = ((m.get(key) as unknown[]) || []).filter(h => now - hitTime(h) < windowMs);
    if (cur.length >= limit) return false; cur.push({ t: now, id }); m.set(key, cur); return id;
  }
  for (let i = 0; i < HIT_TRIES; i++) {
    const got = await s.getWithMetadata(key, { type: "json" }) as { data: unknown; etag?: string } | null;
    if (hasHit(got?.data, id)) return id;
    const cur = (Array.isArray(got?.data) ? got!.data as unknown[] : []).filter(h => now - hitTime(h) < windowMs);
    if (cur.length >= limit) return false;
    cur.push({ t: now, id });
    const r = got?.etag ? await s.setJSON(key, cur, { onlyIfMatch: got.etag }) : await s.setJSON(key, cur, { onlyIfNew: true });
    if (!r.modified) { await backoff(); continue; }
    if (hasHit(await s.get(key, { type: "json" }), id)) return id;
    throw new Error("Anmeldeversuch nicht gespeichert");
  }
  throw new Error("Anmeldebremse: Dauerkonflikt");
}
/** Eigenen Eintrag wieder freigeben (richtiger Zugang: soll die Bremse nicht füllen). Nimmt nur den Eintrag mit dieser Kennung heraus.
 *  true = frei (oder nichts mehr da). false = aufgegeben: der Platz bleibt bis zum Ende des Zeitfensters belegt, die Bremse ist nur strenger. */
export async function releaseHit(key: string, id: string): Promise<boolean> {
  safeKey(key);
  const s = store("ratelimit");
  if (!s) { const m = mem["ratelimit"], cur = m?.get(key); if (Array.isArray(cur)) m!.set(key, cur.filter(h => !isHit(h, id))); return true; }
  for (let i = 0; i < HIT_TRIES; i++) {
    const got = await s.getWithMetadata(key, { type: "json" }) as { data: unknown; etag?: string } | null;
    if (!got?.etag || !hasHit(got.data, id)) return true;
    const r = await s.setJSON(key, (got.data as unknown[]).filter(h => !isHit(h, id)), { onlyIfMatch: got.etag });
    if (r.modified) return true;
    await backoff();
  }
  return false;
}

/* ---------- Kurze Sperren (Netlify Blobs, starke Konsistenz): immer nur eine Buchung je Kunde und je Rasterzelle gleichzeitig ----------
   Erwerb mit onlyIfNew; eine Sperre älter als ttlMs gilt als verwaist (Funktion abgebrochen) und wird per onlyIfMatch übernommen. */
const lockMem = new Map<string, number>();
export async function acquireLock(key: string, ttlMs: number): Promise<string | null> {
  safeKey(key);
  const owner = Math.random().toString(36).slice(2) + Date.now().toString(36);
  const s = store("locks");
  if (!s) { const t = lockMem.get(key); if (t && Date.now() - t < ttlMs) return null; lockMem.set(key, Date.now()); return owner; }
  const r = await s.setJSON(key, { owner, at: Date.now() }, { onlyIfNew: true });
  if (r.modified) return owner;
  const cur = await s.getWithMetadata(key, { type: "json" }) as { data: { owner: string; at: number } | null; etag?: string } | null;
  if (!cur?.data) { const again = await s.setJSON(key, { owner, at: Date.now() }, { onlyIfNew: true }); return again.modified ? owner : null; }
  if (Date.now() - Number(cur.data.at || 0) < ttlMs || !cur.etag) return null;
  const take = await s.setJSON(key, { owner, at: Date.now() }, { onlyIfMatch: cur.etag });
  return take.modified ? owner : null;
}
export async function releaseLock(key: string, owner: string) {
  safeKey(key);
  const s = store("locks");
  if (!s) { lockMem.delete(key); return; }
  try { const cur = await s.get(key, { type: "json" }) as { owner?: string } | null; if (cur?.owner === owner) await s.delete(key); } catch (e) { console.log("releaseLock", key, String(e)); }
}

/* ---------- Wunschtermine Onboarding und Probetraining (lib/anfrage.ts): letzte Anfrage je Person und Art. Ein Doppeltipp löst keine zweite Mail aus,
   eine fehlgeschlagene Mail wird beim nächsten Tipp nachgeholt. ---------- */
/* Nur was der Doppeltipp-Schutz braucht, keine Namen, Telefonnummern oder Anmerkungen. Schlüssel gehasht. */
export interface AnfrageRecord { kind?: string; start: string; at: string; fp?: string; earlier?: string; customerAt?: string; mails: { staff: boolean; customer: boolean } }
const anfrageKey = (kind: string | undefined, email: string) => (kind === "probetraining" ? "ap/" : "a/") + hashKey(personKey(email));
export async function getAnfrage(email: string, kind = "onboarding") { return getJSON<AnfrageRecord>("onboarding", anfrageKey(kind, email)); }
export async function saveAnfrage(email: string, r: AnfrageRecord) { await setJSON("onboarding", anfrageKey(r.kind, email), r); }

/* ---------- Weihnachtsgutschein (src/lib/weihnachten.ts, netlify/functions/gift.mts) ---------- */
export interface GiftRecord {
  code: string; tier: "39" | "75"; amount: number; recipientName: string; dedication: string; fromName: string;
  delivery: "self" | "recipient" | "theke"; recipientEmail?: string; sendDate?: string; // sendDate JJJJ-MM-TT, Versand 8 Uhr Berliner Zeit
  status: "pending" | "paid" | "redeemed"; createdAt: string; utm?: string;
  /* Cookie-Wahl beim Bestellen (Seite /weihnachten). Nur mit "accepted" hier und auf der Dankeseite meldet gift.mts (/api/gift/purchase) den
     Kauf an Meta, nie bei studio (Kauf am Studio-iPad, src/lib/studio.ts). capi: Ergebnis der Meldung oder der Grund, warum (noch) nichts
     gemeldet wurde ("wird gemeldet": vorgemerkt, gift.mts). */
  cookieConsent?: "accepted" | "denied"; studio?: boolean; capi?: { at: string; sent: boolean; note?: string };
  sessionId?: string; paidAt?: string; buyerEmail?: string; buyerName?: string; buyerPhone?: string;
  mails?: { buyer?: string; recipient?: string; staff?: string; redeemedBuyer?: string; redeemedStaff?: string; redeemedRecipient?: string };
  redeemedAt?: string; redeemer?: { firstName: string; lastName: string; email: string; phone: string }; magicline?: string | null;
}
export async function getGift(code: string) { return getJSON<GiftRecord>("gifts", code); }
export async function saveGift(g: GiftRecord) { await setJSON("gifts", g.code, g); }
/** Gutschein ändern, ohne eine gleichzeitige Änderung zu überschreiben: frisch lesen, patch anwenden und nur schreiben, wenn der Datensatz
 *  seitdem unverändert ist (etag, onlyIfMatch), sonst neu lesen. Höchstens 5 Versuche, Rückgabe: geschrieben. Lokal ohne Blobs direkt. */
export async function patchGift(code: string, patch: (g: GiftRecord) => void): Promise<boolean> {
  safeKey(code); const s = store("gifts");
  if (!s) { const g = (mem["gifts"] ||= new Map()).get(code) as GiftRecord | undefined; if (!g) return false; patch(g); return true; }
  for (let i = 0; i < 5; i++) {
    const got = await s.getWithMetadata(code, { type: "json" }) as { data: GiftRecord | null; etag?: string } | null;
    if (!got?.data) return false;
    patch(got.data);
    if (!got.etag) { await s.setJSON(code, got.data); return true; }
    if ((await s.setJSON(code, got.data, { onlyIfMatch: got.etag })).modified) return true;
  }
  return false;
}
/* Versand an den Beschenkten zum Wunschtag: Merker "due/<JJJJ-MM-TT>_<Code>", gift-deliver.mts arbeitet sie ab */
export async function addGiftDue(code: string, date: string) { await setJSON("gifts", `due/${date}_${code}`, { code, date }); }
export async function listGiftDue(): Promise<string[]> { return listKeys("gifts", "due/"); }
export async function removeGiftDue(key: string) { safeKey(key); const s = store("gifts"); if (!s) { mem["gifts"]?.delete(key); return; } await s.delete(key); }

/* Six Week Challenge: Angaben für den Ernährungsplan (Gesundheitsdaten, nur mit ausdrücklicher Einwilligung, challenge-profil.mts).
   Schlüssel gehasht aus der E-Mail, im Speicher steht keine Adresse im Schlüssel. */
export interface ChallengeProfile { email: string; name: string; goal: string; diet: string; avoid: string[]; intolerances: string; dislikes: string; meals: string; cooking: string; work: string;
  tracking: string; medical: boolean; notes: string; consentAt: string; consentText: string; updatedAt: string; mailed?: boolean }
export async function getChallengeProfile(email: string) { return getJSON<ChallengeProfile>("challenge", "profil/" + hashKey(personKey(email))); }
export async function saveChallengeProfile(p: ChallengeProfile) { await setJSON("challenge", "profil/" + hashKey(personKey(p.email)), p); }
export async function deleteChallengeProfile(email: string) { const key = "profil/" + hashKey(personKey(email)); const st = store("challenge"); if (!st) { mem["challenge"]?.delete(key); return; } await st.delete(key); }

/* Six Week Challenge: Käufer für die automatischen Erinnerungen (challenge-erinnerung.mts). Schlüssel gehasht aus der E-Mail, je Person ein
   Eintrag. remind: wann welche Erinnerung rausging (jede höchstens einmal). */
export interface ChallengeBuyer { email: string; name: string; phone?: string; sessionId: string; paidAt: string; remind?: { book?: string; dayBefore?: string } }
const buyerKey = (email: string) => "kauf/" + hashKey(personKey(email));
export async function getChallengeBuyer(email: string) { return getJSON<ChallengeBuyer>("challenge", buyerKey(email)); }
export async function saveChallengeBuyer(b: ChallengeBuyer) { await setJSON("challenge", buyerKey(b.email), b); }
export async function listChallengeBuyers(): Promise<ChallengeBuyer[]> {
  const out: ChallengeBuyer[] = [];
  for (const k of await listKeys("challenge", "kauf/")) { const b = await getJSON<ChallengeBuyer>("challenge", k); if (b) out.push(b); }
  return out;
}
