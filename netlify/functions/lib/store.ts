/* Ablage in Netlify Blobs. Lokal ohne Blobs-Kontext: In-Memory-Fallback (nur für den Dev-Server). */
import { getStore } from "@netlify/blobs";
import { createHash } from "node:crypto";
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
/* Nur anlegen, wenn der Schlüssel noch fehlt (onlyIfNew): von gleichzeitigen Aufrufen legt genau einer an, auch ohne Sperre. Rückgabe:
   angelegt. Lokal ohne Blobs: false, wenn der Schlüssel schon da ist. */
async function createJSON(name: string, key: string, value: unknown): Promise<boolean> {
  safeKey(key);
  const s = store(name);
  if (!s) { const m = (mem[name] ||= new Map()); if (m.has(key)) return false; m.set(key, copy(value)); return true; }
  return (await s.setJSON(key, value, { onlyIfNew: true })).modified;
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

/* ---------- Kurze Sperren (Netlify Blobs, starke Konsistenz): immer nur eine Buchung je Kunde und je Rasterzelle gleichzeitig ----------
   Erwerb mit onlyIfNew; eine Sperre gilt erst nach der Frist als verwaist (Funktion abgebrochen), die sich ihr Halter selbst gegeben hat
   (until = Erwerb plus seine ttlMs), und wird dann per onlyIfMatch übernommen. Nicht nach der Frist des Fragenden (Prüfung 20.12.2026): sonst
   übernähme ein kurzer Abgleich (8 Sekunden) die Sperre eines stündlichen Laufs (25 Sekunden), der noch arbeitet. Ältere Einträge ohne until:
   Erwerb plus die eigene ttlMs wie bisher. Wer immer dieselbe ttlMs nimmt (Gutschein, Buchungen, Webhook), merkt keinen Unterschied. */
/* Ohne Blobs: Sperre → until ihres Halters */
const lockMem = new Map<string, number>();
export async function acquireLock(key: string, ttlMs: number): Promise<string | null> {
  safeKey(key);
  const owner = Math.random().toString(36).slice(2) + Date.now().toString(36);
  const rec = () => { const at = Date.now(); return { owner, at, until: at + ttlMs }; };
  const s = store("locks");
  if (!s) { const until = lockMem.get(key); if (until !== undefined && Date.now() <= until) return null; lockMem.set(key, Date.now() + ttlMs); return owner; }
  const r = await s.setJSON(key, rec(), { onlyIfNew: true });
  if (r.modified) return owner;
  const cur = await s.getWithMetadata(key, { type: "json" }) as { data: { owner: string; at: number; until?: number } | null; etag?: string } | null;
  if (!cur?.data) { const again = await s.setJSON(key, rec(), { onlyIfNew: true }); return again.modified ? owner : null; }
  const until = typeof cur.data.until === "number" ? cur.data.until : Number(cur.data.at || 0) + ttlMs;
  if (Date.now() <= until || !cur.etag) return null;
  const take = await s.setJSON(key, rec(), { onlyIfMatch: cur.etag });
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

/* Six Week Challenge: Ergebnisse der 3D Körperscans für den Hub (Gesundheitsdaten, nur mit ausdrücklicher Einwilligung, challenge-ergebnis.mts,
   lib/challenge-scan.ts). Je Person ein Eintrag, Schlüssel gehasht aus der E-Mail. Ohne Einwilligung wird kein Scan gespeichert, der Widerruf löscht alles. */
export interface ChallengeScan { kind: "start" | "mid" | "end"; day: string; weightKg?: number; fatPct?: number; muscleKg?: number; waistCm?: number; receivedAt: string }
export interface ChallengeResults { email: string; name: string; consentAt: string; consentText: string; scans: ChallengeScan[]; updatedAt: string }
const resultKey = (email: string) => "ergebnis/" + hashKey(personKey(email));
export async function getChallengeResults(email: string) { return getJSON<ChallengeResults>("challenge", resultKey(email)); }
export async function saveChallengeResults(r: ChallengeResults) { await setJSON("challenge", resultKey(r.email), r); }
export async function deleteChallengeResults(email: string) { const key = resultKey(email); const st = store("challenge"); if (!st) { mem["challenge"]?.delete(key); return; } await st.delete(key); }

/* Six Week Challenge: Käufer für die automatischen Erinnerungen (challenge-erinnerung.mts). Schlüssel gehasht aus der E-Mail, je Person ein
   Eintrag. remind: wann welche Erinnerung rausging (jede höchstens einmal). */
/* via "vertrag": Platz über eine Mitgliedschaft mit 12 Monaten (Boris 20.12.2026), vom Team auf /challenge/coach eingetragen oder online
   abgeschlossen (lib/challenge-enrol.ts), ohne Stripe. sessionId ist dann "vertrag-<Zeit>", tariff nennt GYM oder SKILL. Ohne via: Kauf über
   Stripe. Beide Wege legen nur mit createChallengeBuyer an. */
/* wave: Welle 1 (Start 02.01.) oder 2 (Start 16.01.), ohne Angabe Welle 1. */
/* mailPending: Platz eines Kaufs ist gespeichert, Bestätigung und Meldung ans Team sind noch nicht raus (lib/challenge-purchase.ts speichert
   den Platz vor den Mails). mailClaimAt: seit wann ein Lauf die Mails dieses Eintrags schickt (Anspruch). Nur wer den Anspruch gewinnt
   (mailPending gesetzt, mailClaimAt fehlt oder älter als MAIL_CLAIM_MS), schickt, so gehen sie auch bei gleichzeitigen Läufen nur einmal
   raus. Nach den Mails fallen beide Felder weg. Bricht die Function davor ab (auch mitten in den Mails) oder löscht auch der zweite Versuch
   sie nicht (Fehler, oder patchJSON schreibt nach 5 Konflikten nichts), holen die nächste Lieferung derselben Sitzung oder der stündliche
   Lauf (resendPendingMails) die Mails nach, schon verschickte gehen dann ein zweites Mal raus. Ohne Feld (ältere Einträge, Verträge): Mails
   sind raus. */
export interface ChallengeBuyer { email: string; name: string; phone?: string; sessionId: string; paidAt: string; wave?: 1 | 2; via?: "vertrag"; tariff?: string; remind?: { book?: string; dayBefore?: string }; mailPending?: boolean; mailClaimAt?: string }
const buyerKey = (email: string) => "kauf/" + hashKey(personKey(email));
export async function getChallengeBuyer(email: string) { return getJSON<ChallengeBuyer>("challenge", buyerKey(email)); }
export async function saveChallengeBuyer(b: ChallengeBuyer) { await setJSON("challenge", buyerKey(b.email), b); }
/** Neuen Platz anlegen, nur wenn die Person noch keinen hat (createJSON, onlyIfNew): ein gleichzeitiger Aufruf überschreibt ihn nie, auch
 *  wenn die Sperre des Abgleichs nicht greift (Kauf in lib/challenge-purchase.ts, Vertrag in lib/challenge-enrol.ts). false: es steht schon
 *  ein Platz, nichts geschrieben. */
export async function createChallengeBuyer(b: ChallengeBuyer): Promise<boolean> { return createJSON("challenge", buyerKey(b.email), b); }
/** Platz entfernen (Widerruf, Storno, Testkauf, /challenge/coach "remove"). Danach gleicht lib/challenge-seats.ts den Stripe-Link ab. */
export async function deleteChallengeBuyer(email: string) { const key = buyerKey(email); const st = store("challenge"); if (!st) { mem["challenge"]?.delete(key); return; } await st.delete(key); }
/* Eintrag ändern, ohne einen inzwischen entfernten neu anzulegen: frisch lesen, patch anwenden und nur schreiben, solange er seit dem Lesen
   unverändert ist (etag, onlyIfMatch, wie patchGift), sonst neu lesen, höchstens 5 Versuche. Gibt patch false zurück, wird nichts
   geschrieben (Anspruch auf die Mails schon vergeben, Platz gehört inzwischen zu einer anderen Sitzung). Rückgabe: geschrieben. */
async function patchJSON<T>(name: string, key: string, patch: (v: T) => void | boolean): Promise<boolean> {
  safeKey(key); const s = store(name);
  if (!s) {
    const m = (mem[name] ||= new Map()), cur = m.get(key) as T | undefined;
    if (cur === undefined) return false;
    const v = copy(cur); if (patch(v) === false) return false;
    m.set(key, copy(v)); return true;
  }
  for (let i = 0; i < 5; i++) {
    const got = await s.getWithMetadata(key, { type: "json" }) as { data: T | null; etag?: string } | null;
    if (!got?.data) return false;
    if (patch(got.data) === false) return false;
    if (!got.etag) { await s.setJSON(key, got.data); return true; }
    if ((await s.setJSON(key, got.data, { onlyIfMatch: got.etag })).modified) return true;
  }
  return false;
}
/** Vermerk am Platz nachtragen (challenge-erinnerung.mts, Umzug, Anspruch und Ende der Mails in lib/challenge-purchase.ts), ohne einen
 *  inzwischen entfernten Platz neu anzulegen (patchJSON). false: Platz nicht mehr da, patch lehnt ab oder dauernd geändert. */
export async function patchChallengeBuyer(email: string, patch: (b: ChallengeBuyer) => void | boolean): Promise<boolean> {
  return patchJSON("challenge", buyerKey(email), patch);
}

/* Vorbehaltene Plätze (Boris 20.12.2026, lib/challenge-seats.ts): bezahlte oder noch offene Käufe über den Stripe-Link ohne eigenen Teilnehmer,
   also ein weiterer Kauf mit einer E-Mail, die schon einen Platz hat (doppelkauf), oder eine Zahlung, die noch läuft (offen, etwa SEPA-Lastschrift).
   Sie zählen zu den 20 Plätzen, bis das Team sie auf /challenge/coach freigibt, damit Stripe nie mehr verkauft, als frei ist. Ein Eintrag je
   Stripe-Sitzung, Schlüssel gehasht aus der Sitzung. */
/* pruefung: Online-Vertrag (SEPA, im Browser angelegt) über der Bremse in lib/challenge-enrol.ts. Der Platz ist vorbehalten, das Team
   bestätigt ihn auf /challenge/coach nach dem Blick in Magicline. Nur dieser Eintrag trägt E-Mail, Telefon, Tarif und Vertragsnummer, damit
   die Bestätigung den Teilnehmer anlegen kann, die Liste auf /challenge/coach zeigt davon nur den Namen. */
/* mailPending und mailClaimAt: wie am Teilnehmer, für einen neuen Doppelkauf (Mails nach dem Speichern, lib/challenge-purchase.ts) */
export interface ChallengeHold { sessionId: string; kind: "doppelkauf" | "offen" | "pruefung"; name: string; at: string; wave?: 1 | 2; email?: string; phone?: string; tariff?: string; contractId?: string; mailPending?: boolean; mailClaimAt?: string }
const holdKey = (sessionId: string) => "vorbehalt/" + hashKey(sessionId);
export async function saveChallengeHold(h: ChallengeHold) { await setJSON("challenge", holdKey(h.sessionId), h); }
/** Offenen Vorbehalt anlegen (lib/challenge-purchase.ts challengePaymentPending), nur wenn für die Sitzung noch keiner steht (createJSON,
 *  onlyIfNew): eine späte oder gleichzeitige Meldung überschreibt nie einen Doppelkauf derselben Sitzung. false: es steht schon einer. */
export async function createChallengeHold(h: ChallengeHold): Promise<boolean> { return createJSON("challenge", holdKey(h.sessionId), h); }
export async function getChallengeHold(sessionId: string) { return getJSON<ChallengeHold>("challenge", holdKey(sessionId)); }
/** Vorbehalt ändern (Anspruch und Ende der Mails eines Doppelkaufs), wie patchChallengeBuyer: ein inzwischen freigegebener Vorbehalt entsteht
 *  nie neu. false: Vorbehalt weg, patch lehnt ab oder dauernd geändert. */
export async function patchChallengeHold(sessionId: string, patch: (h: ChallengeHold) => void | boolean): Promise<boolean> {
  return patchJSON("challenge", holdKey(sessionId), patch);
}
/** Doppelkauf einer Sitzung anlegen (lib/challenge-purchase.ts), ohne sich auf die Sperre des Abgleichs zu verlassen: neu nur, wenn für die
 *  Sitzung noch kein Vorbehalt steht (onlyIfNew), ein offener Vorbehalt derselben Sitzung wird zum Doppelkauf (onlyIfMatch auf seinen etag,
 *  der Platz zählt weiter einmal, ohne etag keine Umwandlung), nie über einen bestehenden Doppelkauf. Höchstens 5 Versuche. false:
 *  abgelehnt oder der Eintrag ändert sich laufend, nichts geschrieben. */
export async function createDoppelkaufHold(h: ChallengeHold & { kind: "doppelkauf" }): Promise<boolean> {
  const key = holdKey(h.sessionId); safeKey(key); const s = store("challenge");
  if (!s) {
    const m = (mem["challenge"] ||= new Map()), cur = m.get(key) as ChallengeHold | undefined;
    if (cur !== undefined && cur.kind !== "offen") return false;
    m.set(key, copy(h)); return true;
  }
  for (let i = 0; i < 5; i++) {
    const got = await s.getWithMetadata(key, { type: "json" }) as { data: ChallengeHold | null; etag?: string } | null;
    if (!got?.data) { if ((await s.setJSON(key, h, { onlyIfNew: true })).modified) return true; continue; }
    if (got.data.kind !== "offen" || !got.etag) return false;
    if ((await s.setJSON(key, h, { onlyIfMatch: got.etag })).modified) return true;
  }
  return false;
}
export async function listChallengeHolds(): Promise<(ChallengeHold & { hid: string })[]> {
  const out: (ChallengeHold & { hid: string })[] = [];
  for (const k of await listKeys("challenge", "vorbehalt/")) { const h = await getJSON<ChallengeHold>("challenge", k); if (h) out.push({ ...h, hid: k.slice("vorbehalt/".length) }); }
  return out;
}
/** Vorbehalt einer Stripe-Sitzung entfernen (Zahlung angekommen oder fehlgeschlagen, stripe-webhook.mts) */
export async function deleteChallengeHoldOf(sessionId: string) { await deleteChallengeHold(holdKey(sessionId).slice("vorbehalt/".length)); }
/** hid: die gehashte Kennung aus listChallengeHolds, nie die Sitzung selbst */
export async function deleteChallengeHold(hid: string) { const key = "vorbehalt/" + hid; safeKey(key); const st = store("challenge"); if (!st) { mem["challenge"]?.delete(key); return; } await st.delete(key); }
/** Belegte Plätze: Teilnehmer plus vorbehaltene Plätze, nur die Schlüssel (zwei Abfragen statt einer je Eintrag), für den Abgleich mit
 *  Stripe (lib/challenge-seats.ts) und die Grenze beim Vertragsweg (lib/challenge-enrol.ts) */
export async function countChallengeSeats(): Promise<number> {
  const [a, b] = await Promise.all([listKeys("challenge", "kauf/"), listKeys("challenge", "vorbehalt/")]);
  return a.length + b.length;
}
/** Belegte Plätze je Welle (zwei Wellen, je 20 Plätze, src/config/challenge.ts WAVES): Teilnehmer und Vorbehalte nach ihrer Welle (ohne Angabe
 *  Welle 1). Liest die Einträge gleichzeitig. Ein Eintrag, der sich nicht lesen lässt, zählt in beiden Wellen, so verkauft Stripe eher zu wenig.
 *  unknown: so viele Einträge ließen sich nicht lesen. Der Abgleich mit Stripe schreibt dann nichts (lib/challenge-seats.ts), er riete sonst. */
export async function countChallengeSeatsByWave(): Promise<{ 1: number; 2: number; unknown: number }> {
  const keys = (await Promise.all([listKeys("challenge", "kauf/"), listKeys("challenge", "vorbehalt/")])).flat();
  const recs = await Promise.all(keys.map(k => getJSON<{ wave?: number }>("challenge", k).catch(() => undefined)));
  const out = { 1: 0, 2: 0, unknown: 0 };
  for (const r of recs) { if (r === undefined) { out[1]++; out[2]++; out.unknown++; } else if (r) out[r.wave === 2 ? 2 : 1]++; }
  return out;
}

/* Entfernt auf /challenge/coach: Merker "entfernt/<Person>" mit der Sitzung des zuletzt entfernten Platzes (sessionId) und den letzten 20
   entfernten Sitzungen der Person (sessions). challengeLocked sperrt den alten Link für Hub, Angaben, Scanwerte, Plan, Startscan und den
   Zugang über die Dankeseite, sobald der Merker steht, also schon während des Löschens (Prüfung 20.12.2026), und solange die Person keinen
   neuen Platz hat. Ein neuer Kauf oder Vertrag hat eine andere Sitzung und gibt ihn frei. Ältere Merker ohne sessions: nur sessionId. */
type RemovedMark = { at: string; sessionId?: string; sessions?: string[] };
const removedKey = (email: string) => "entfernt/" + hashKey(personKey(email));
/** Merker setzen. Liest den alten Merker zuerst, damit die Liste früherer Sitzungen bleibt. Ein Lesefehler wirft (removePerson bricht dann ab). */
export async function markChallengeRemoved(email: string, sessionId: string) {
  const old = await getJSON<RemovedMark>("challenge", removedKey(email));
  const before = [...(old?.sessions || []), ...(old?.sessionId ? [old.sessionId] : [])].filter(x => x && x !== sessionId);
  await setJSON("challenge", removedKey(email), { at: new Date().toISOString(), sessionId, sessions: [...new Set(before), sessionId].slice(-20) });
}
/** Gehört sessionId zu einem entfernten Platz dieser Person (zuletzt entfernt oder in der Liste)? Kommt zu so einer Sitzung später noch ein
 *  Ereignis von Stripe (erneute Lieferung, spätere Zahlung, stündlicher Lauf), legt lib/challenge-purchase.ts keinen Platz und keinen
 *  Vorbehalt neu an. Ein Lesefehler wirft, er gilt nie als "nicht entfernt". */
export async function isRemovedSession(email: string, sessionId: string): Promise<boolean> {
  if (!email || !sessionId) return false;
  const m = await getJSON<RemovedMark>("challenge", removedKey(email));
  return !!m && (m.sessionId === sessionId || !!m.sessions?.includes(sessionId));
}
export async function challengeLocked(email: string): Promise<boolean> {
  if (!email) return false;
  const m = await getJSON<RemovedMark>("challenge", removedKey(email));
  if (!m) return false;
  const b = await getChallengeBuyer(email);
  return !b || (!!m.sessionId && b.sessionId === m.sessionId);
}
export async function listChallengeBuyers(): Promise<ChallengeBuyer[]> {
  const out: ChallengeBuyer[] = [];
  for (const k of await listKeys("challenge", "kauf/")) { const b = await getJSON<ChallengeBuyer>("challenge", k); if (b) out.push(b); }
  return out;
}

/* Six Week Challenge: persönlicher Ernährungsplan (challenge-plan.mts, challenge-coach.mts, lib/challenge-plan.ts). Der Coach legt ihn an,
   der Hub zeigt ihn erst nach der Freigabe. Je Person ein Eintrag, Schlüssel gehasht aus der E-Mail. 7 Tage (Montag bis Sonntag), je Tag
   5 feste Plätze (Frühstück, Snack, Mittagessen, Snack, Abendessen), leere Plätze zeigt der Hub nicht. */
export interface ChallengePlan { email: string; name: string; status: "draft" | "released"; kcal: number; proteinG: number; fatG: number; carbsG: number;
  days: string[][]; note: string; medicalCleared?: boolean; updatedAt: string; releasedAt?: string; mailedAt?: string }
export const challengePersonId = (email: string) => hashKey(personKey(email));
const planKey = (email: string) => "plan/" + challengePersonId(email);
export async function getChallengePlan(email: string) { return getJSON<ChallengePlan>("challenge", planKey(email)); }
export async function saveChallengePlan(p: ChallengePlan) { await setJSON("challenge", planKey(p.email), p); }
export async function deleteChallengePlan(email: string) { const key = planKey(email); const st = store("challenge"); if (!st) { mem["challenge"]?.delete(key); return; } await st.delete(key); }
