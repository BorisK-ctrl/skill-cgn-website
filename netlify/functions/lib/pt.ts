/*
 * Personal Training nach dem Kauf im Shop (Boris, 29.11.2026, Schritt 1): Kunde zahlt über den Stripe Payment Link, Stripe leitet auf
 * /shop/danke?p=pt-…&session_id=cs_…, dort wählt er seinen ERSTEN Termin selbst (45 Minuten, Nic, Peter oder Boris). Folgetermine, MyWellness
 * und Guthaben macht das Team von Hand. Kein Login, kein Kundenkonto.
 *
 * Zahlungsprüfung (verifyPtSession): Die Sitzungs-ID aus der URL wird serverseitig bei Stripe abgefragt (GET /checkout/sessions/:id).
 * Buchen darf nur, wer bezahlt hat: status "complete", payment_status "paid", Einmalzahlung, Produkt ist ein PT-Produkt. Name und E-Mail kommen
 * aus der Sitzung, nie aus dem Browser. Das Ergebnis liegt danach in Netlify Blobs (store.ts PtSessionRecord), dort steht auch die eine Erstbuchung.
 */
import { createHash } from "node:crypto";
import { stripe, stripeConfigured } from "./stripe";
import { normEmail, validEmail } from "./util";
import { getEvent } from "./gcal";
import { KINDS } from "./onboarding";
import { acquireLock, releaseLock, createPtSessionIfNew, getPtSession, savePtSession, type PtSessionRecord } from "./store";

/** PT-Produkte wie src/lib/shop.ts (Kategorie pt). amounts in Cent: der erste ist der aktuelle Preis. 12000 = alter Einzel-Link (120 €),
 *  falls noch jemand darüber bezahlt: auch das ist ein bezahltes PT und darf buchen. */
export const PT_PRODUCTS: Record<string, { name: string; short: string; units: number; amounts: number[]; match: RegExp }> = {
  "pt-single": { name: "Personal Training Einzeltermin", short: "Einzeltermin", units: 1, amounts: [11000, 12000], match: /einzel/i },
  "pt-5er": { name: "Personal Training 5er-Karte", short: "5er-Karte", units: 5, amounts: [50000], match: /(^|[^0-9])5er/i },
  "pt-10er": { name: "Personal Training 10er-Karte", short: "10er-Karte", units: 10, amounts: [90000], match: /10er/i },
};
export const isPtProduct = (id: string) => Object.prototype.hasOwnProperty.call(PT_PRODUCTS, id);
/** Stripe Checkout Session IDs: cs_test_… / cs_live_… */
export const SESSION_RX = /^cs_(test|live)_[A-Za-z0-9]{10,250}$/;
/** Markierung am Kalendereintrag (keine Sitzungs-ID im Klartext): damit wird ein schon eingetragener Termin nach abgebrochener Antwort wiedergefunden. */
export const sessionTag = (sessionId: string) => createHash("sha256").update("pt-session:" + sessionId).digest("hex").slice(0, 32);

/** PT-Produkt einer Checkout-Sitzung: Metadaten product_id, sonst Positionen (line_items, falls mitgeladen), sonst Betrag. "" = kein PT. */
export function ptProductFor(s: any): string {
  if (!s || s.mode === "subscription") return "";
  const md = s.metadata || {};
  if (md.product_id) return isPtProduct(md.product_id) ? md.product_id : "";
  const items: any[] = Array.isArray(s.line_items?.data) ? s.line_items.data : [];
  if (items.length) {
    const text = items.map(i => `${i.description || ""} ${i.price?.product?.name || ""}`).join(" ");
    if (!/personal training|\bpt\b/i.test(text)) return "";
    for (const [id, p] of Object.entries(PT_PRODUCTS)) if (p.match.test(text)) return id;
  }
  for (const total of [Number(s.amount_subtotal), Number(s.amount_total)]) {
    const hit = Object.entries(PT_PRODUCTS).find(([, p]) => p.amounts.includes(total));
    if (hit) return hit[0];
  }
  return "";
}

export type PtCheck = { ok: true; rec: PtSessionRecord } | { ok: false; status: number; error: string; pending?: boolean };
const WA_HINT = "Schreib uns kurz per WhatsApp, wir helfen dir.";

/** Bezahlte PT-Sitzung prüfen. Einmal bestätigt, liegt sie in Blobs und Stripe wird nicht mehr gefragt. */
export async function verifyPtSession(sessionId: unknown): Promise<PtCheck> {
  const id = typeof sessionId === "string" ? sessionId.trim() : "";
  if (!SESSION_RX.test(id)) return { ok: false, status: 400, error: `Die Zahlungsreferenz fehlt oder ist ungültig. ${WA_HINT}` };
  const known = await getPtSession(id);
  if (known) return { ok: true, rec: known };
  if (!stripeConfigured()) return { ok: false, status: 503, error: "Terminwahl gerade nicht verfügbar." };
  let r: { ok: boolean; status: number; data: any };
  try { r = await stripe("GET", `/checkout/sessions/${encodeURIComponent(id)}`, { expand: ["line_items"] }); }
  catch (e) { console.log("pt verify stripe", String(e)); return { ok: false, status: 502, error: "Zahlung gerade nicht prüfbar. Bitte gleich noch einmal laden." }; }
  if (r.status === 404) return { ok: false, status: 404, error: `Diese Zahlung finden wir nicht. ${WA_HINT}` };
  if (!r.ok) { console.log(`pt verify stripe ${r.status}`, String(r.data?.error?.message || "").slice(0, 160)); return { ok: false, status: 502, error: "Zahlung gerade nicht prüfbar. Bitte gleich noch einmal laden." }; }
  const s = r.data || {};
  const productId = ptProductFor(s);
  if (s.mode !== "payment" || !productId) return { ok: false, status: 403, error: `Diese Zahlung gehört nicht zu einem Personal Training. ${WA_HINT}` };
  if (s.status !== "complete" || s.payment_status !== "paid") {
    const pending = s.status === "complete" && s.payment_status === "unpaid";
    return { ok: false, status: 402, pending, error: pending
      ? "Deine Zahlung ist noch in Bearbeitung, zum Beispiel bei Lastschrift. Sobald sie bestätigt ist, wählst du hier deinen ersten Termin. Lade die Seite dann einfach neu oder schreib uns per WhatsApp."
      : `Diese Zahlung ist nicht abgeschlossen. ${WA_HINT}` };
  }
  const email = normEmail(String(s.customer_details?.email || s.customer_email || ""));
  if (!validEmail(email)) return { ok: false, status: 409, error: `Zu dieser Zahlung fehlt die E-Mail-Adresse. ${WA_HINT}` };
  const name = String(s.customer_details?.name || "").replace(/\s+/g, " ").replace(/[<>"\\]/g, "").trim().slice(0, 80);
  const p = PT_PRODUCTS[productId];
  const rec = await createPtSessionIfNew({ sessionId: id, productId, productName: p.name, amount: (Number(s.amount_total) || p.amounts[0]) / 100, name, email,
    phone: String(s.customer_details?.phone || "").slice(0, 40) || undefined, verifiedAt: new Date().toISOString() });
  return { ok: true, rec };
}

/** Eine Sitzung, ein Schreiber: Buchung, Kalenderabgleich und Webhook laufen nacheinander. null = gerade belegt. */
export async function withPtLock<T>(sessionId: string, fn: () => Promise<T>, tries = 10): Promise<T | null> {
  const key = "ptsession/" + sessionTag(sessionId);
  let owner: string | null = null;
  for (let i = 0; i < tries && !owner; i++) { owner = await acquireLock(key, 30000); if (!owner) await new Promise(r => setTimeout(r, 400)); }
  if (!owner) return null;
  try { return await fn(); } finally { await releaseLock(key, owner); }
}

export type PtState = { state: "none" } | { state: "booked" | "past" | "deleted"; rec: PtSessionRecord };
/** Stand der Erstbuchung, mit dem Kalender abgeglichen: verschoben = neue Zeit, vom Team gelöscht = "deleted" (kein zweiter Online-Termin,
 *  Folgetermine macht das Team). sync=false: nur gespeicherten Stand zeigen (z. B. wenn die Sperre gerade belegt ist). */
export async function ptState(rec: PtSessionRecord, sync = true): Promise<PtState> {
  const b = rec.booking;
  if (!b) return { state: "none" };
  if (b.deletedAt) return { state: "deleted", rec };
  if (sync) {
    let ev: any;
    try { ev = await getEvent(b.calendarId || KINDS["personal-training"].calendar, b.eventId); } catch (e) { console.log("pt getEvent", String(e)); ev = undefined; }
    if (ev === null) { b.deletedAt = new Date().toISOString(); await savePtSession(rec); return { state: "deleted", rec }; }
    if (ev?.start?.dateTime && ev?.end?.dateTime) {
      const s = new Date(ev.start.dateTime).toISOString(), e = new Date(ev.end.dateTime).toISOString();
      if (s !== b.start || e !== b.end) { b.start = s; b.end = e; await savePtSession(rec); }
    }
  }
  return { state: Date.parse(b.end) > Date.now() ? "booked" : "past", rec };
}
export const DELETED = "Dein erster Termin wurde vom Team geändert. Folgetermine stimmst du mit deinem Coach ab. Schreib uns kurz per WhatsApp.";
export const firstName = (name: string) => name.trim().split(/\s+/)[0] || "";
