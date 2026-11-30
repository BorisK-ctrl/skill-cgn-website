/* Checkout-Abbrecher für /start39, /back39, /blackweek, /cyberweek (1. bis 6.12.2026) und die Tarife /mitgliedschaft/gym, /skill, /performance (ab 1.12.2026).
   POST { token, campaign, path, firstName, lastName, email, phone, months? }  → Lead nach Schritt 1 sichern (10-Minuten-Uhr läuft ab hier)
   POST { token, done: true }                                                 → Vertrag ist da, keine Mail
   GET  ?token=…                                                              → Schritt-1-Daten für die Wiederherstellung aus der Mail */
import type { Config } from "@netlify/functions";
import { json, normEmail, validEmail } from "./lib/util";
import { getCheckoutLead, saveCheckoutLead, type CheckoutLead } from "./lib/store";
import { sendPurchase, capiConfigured } from "./lib/meta-capi";
import { sendContractMails } from "./lib/notify";
import { deliverWelcome } from "./lib/welcome";
import { tarifOffer } from "../../src/config/offers";

const TOKEN = /^[a-z0-9]{16,48}$/;
/* Abschlussseite → Kampagnenname (Lead, Vertragsmail, Meta CAPI) */
const CAMPAIGNS: Record<string, string> = { "/start39": "START 39", "/back39": "BACK 39", "/blackweek": "BLACK WEEK 29", "/cyberweek": "CYBER WEEK 29" };
/* Tarife ab 1.12.2026: Seite /mitgliedschaft/<tarif>, Kampagne = Tarifname aus src/config/offers.ts (GYM, SKILL, PERFORMANCE) */
const TARIF_PATH = /^\/mitgliedschaft\/(gym|skill|performance)$/;
const campaignOfPath = (path: string) => CAMPAIGNS[path] || (TARIF_PATH.test(path) ? tarifOffer(TARIF_PATH.exec(path)![1])!.name : undefined);
/* Ersatzpreis nur für die Altkampagnen. Tarife ab 1.12.2026: Preis aus dem rate-bundle, den der Browser schickt (l.price), nie hart codiert. */
const fallbackPrice = (path: string, l?: { price?: number }) => (TARIF_PATH.test(path) ? l?.price || 0 : path === "/blackweek" || path === "/cyberweek" ? 29 : 39);
/* Echte Seite und echtes Angebot: /checkout läuft im Datensatz unter START 39 (Erinnerungslink, Meta). Für Teammail, Willkommensmail und Tagesbericht.
   Beim Abschluss gilt, was der Browser dann schickt: über die Erinnerung (Link auf /start39) oder nach Angebotswechsel ist es ein anderes als in Schritt 1. */
const PAGES = ["/start39", "/back39", "/blackweek", "/cyberweek", "/checkout"];
const pageOf = (p: unknown) => (PAGES.includes(String(p)) || TARIF_PATH.test(String(p)) ? String(p) : undefined);
const offerOf = (o: unknown) => String(o ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60) || undefined;

export default async (req: Request) => {
  if (req.method === "GET") {
    const token = new URL(req.url).searchParams.get("token") || "";
    if (!TOKEN.test(token)) return json({ error: "Ungültiger Link" }, 400);
    const l = await getCheckoutLead(token);
    /* Status für /danke nach Stripe-Zahlung: nur Vertragsnummer und Kunde, keine Kontaktdaten */
    if (new URL(req.url).searchParams.get("status") === "1") {
      if (!l) return json({ error: "Unbekannt" }, 404);
      return json({ done: !!l.done, contractId: l.contractId || "", customerNumber: l.customerNumber || "", paid: !!l.stripe, error: l.contractError || "" });
    }
    if (!l || l.done) return json({ error: "Link abgelaufen" }, 404);
    /* utm: Quelle aus Schritt 1, damit die Rückkehr über die Erinnerungsmail sie behält (StartCheckout) */
    return json({ campaign: l.campaign, firstName: l.firstName, lastName: l.lastName, email: l.email, phone: l.phone, months: l.months ?? null, leadUuid: l.leadUuid || "", customerNumber: l.customerNumber || "", utm: l.utm || "" });
  }
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  let b: any; try { b = await req.json(); } catch { return json({ error: "Ungültige Anfrage" }, 400); }
  const token = String(b.token || "");
  if (!TOKEN.test(token)) return json({ error: "Ungültiges Token" }, 400);
  if (b.done === true) {
    const l = await getCheckoutLead(token);
    if (!l) return json({ ok: true });
    const already = l.done && l.capi?.sent;
    const firstDone = !l.done && !!b.contractId;
    if (!l.done) l.doneAt = new Date().toISOString(); // Abschlusszeit für den Tagesbericht (sales-report)
    l.done = true; if (b.contractId) l.contractId = String(b.contractId).slice(0, 40);
    /* Angebot beim Abschluss (ältere Browser schicken es nicht: dann bleibt der Stand aus Schritt 1) */
    const donePage = pageOf(b.path), doneOffer = offerOf(b.offer);
    if (donePage) { l.page = donePage; l.months = b.months === 12 ? 12 : b.months === 1 ? 1 : undefined; }
    if (doneOffer) l.offer = doneOffer;
    const offerName = l.offer || l.campaign;
    /* SEPA-Weg (Vertrag im Browser angelegt): "Neuer Vertrag" ans Team und Willkommensmail, nur beim ersten Abschluss-Aufruf */
    if (firstDone && l.contractId) {
      const mails = await sendContractMails({ firstName: l.firstName, lastName: l.lastName, email: l.email, phone: l.phone, customerNumber: String(b.customerNumber || l.customerNumber || "").slice(0, 20) || undefined, contractId: l.contractId, offerName, price: Number(b.value) > 0 ? Number(b.value) : fallbackPrice(l.path, l), startDate: /^\d{4}-\d{2}-\d{2}$/.test(String(b.startDate || "")) ? String(b.startDate) : undefined, payment: "sepa", months: l.months, token: l.token,
        source: l.utm, consent: typeof b.consent === "string" ? b.consent : "", reminded: !!l.mailedAt }).catch(e => { console.log("contract mail error", String(e)); return { staff: false, customer: false }; });
      /* Ein Paket (Issue #2): eine Willkommensmail mit Vertrag und SEPA-Mandat als PDF. Kurzes Zeitbudget, sonst übernimmt checkout-reminder. */
      const price = Number(b.value) > 0 ? Number(b.value) : fallbackPrice(l.path, l);
      const startDate = /^\d{4}-\d{2}-\d{2}$/.test(String(b.startDate || "")) ? String(b.startDate) : undefined;
      const cid = Number(b.customerId);
      l.welcome = { pendingSince: new Date().toISOString(), ...(cid > 0 ? { customerId: cid } : {}), input: { offerName, price, startDate } };
      const welcome = await deliverWelcome(l, { firstName: l.firstName, email: l.email, contractId: l.contractId, offerName, price, startDate, months: l.months }, { budgetMs: 4000 })
        .catch(e => { console.log("welcome error", String(e)); return "pending" as const; });
      (l as any).mails = { at: new Date().toISOString(), ...mails, welcome };
      console.log(`checkout-lead done ${l.token} Vertrag ${l.contractId}: mail staff=${mails.staff} willkommen=${welcome}`);
    }
    /* Meta Conversions API: nur mit bestätigter Vertragsnummer, nur einmal, nur mit Cookie-Zustimmung
       (META_CAPI_ALWAYS=true sendet auch ohne, nachdem die Datenschutzerklärung den Hinweis enthält). */
    const consentOk = b.consent === "accepted" || process.env.META_CAPI_ALWAYS === "true";
    if (l.contractId && !already && capiConfigured() && consentOk) {
      try {
        const res = await sendPurchase({ eventId: l.contractId, value: Number(b.value) > 0 ? Number(b.value) : fallbackPrice(l.path, l), contentName: l.campaign, sourceUrl: String(b.sourceUrl || "https://skill-studios.com" + l.path).slice(0, 300),
          email: l.email, phone: l.phone, firstName: l.firstName, lastName: l.lastName, zip: b.zip ? String(b.zip) : undefined, city: b.city ? String(b.city) : undefined,
          clientIp: req.headers.get("x-nf-client-connection-ip") || req.headers.get("x-forwarded-for")?.split(",")[0].trim() || undefined, userAgent: req.headers.get("user-agent") || undefined,
          fbp: b.fbp ? String(b.fbp).slice(0, 100) : undefined, fbc: b.fbc ? String(b.fbc).slice(0, 200) : undefined });
        l.capi = { at: new Date().toISOString(), sent: res.sent, status: res.status, note: res.skipped || res.body?.slice(0, 120) };
        console.log(`meta-capi Purchase ${l.contractId}: ${res.sent ? "gesendet" : "nicht gesendet"} ${res.status || ""} ${res.skipped || res.body || ""}`);
      } catch (e) { l.capi = { at: new Date().toISOString(), sent: false, note: String(e).slice(0, 120) }; console.log("meta-capi Fehler", String(e)); }
    } else if (l.contractId && !already) {
      l.capi = { at: new Date().toISOString(), sent: false, note: !capiConfigured() ? "META_CAPI_TOKEN fehlt" : !consentOk ? "keine Cookie-Zustimmung" : "übersprungen" };
    }
    await saveCheckoutLead(l);
    return json({ ok: true, capi: l.capi?.sent ?? false });
  }
  /* Kartenweg: Vertragsdaten vor der Weiterleitung zu Stripe sichern, der Webhook legt den Magicline-Vertrag nach der Zahlung an */
  if (b.card && typeof b.card === "object") {
    const l = await getCheckoutLead(token);
    if (!l) return json({ error: "Unbekanntes Token" }, 404);
    const c = b.card;
    if (!c.rateBundleTermId || !c.startDate || !c.dob || !c.signatureSvgBase64) return json({ error: "Vertragsdaten unvollständig" }, 400);
    l.card = { rateBundleTermId: Number(c.rateBundleTermId), startDate: String(c.startDate).slice(0, 10), dob: String(c.dob).slice(0, 10), street: String(c.street || "").slice(0, 120), houseNumber: String(c.houseNumber || "").slice(0, 20), zip: String(c.zip || "").slice(0, 10), city: String(c.city || "").slice(0, 80),
      signatureSvgBase64: String(c.signatureSvgBase64).slice(0, 200000), price: Number(c.price) || fallbackPrice(l.path, l), offerName: String(c.offerName || l.campaign).slice(0, 40), sourceUrl: String(c.sourceUrl || "").slice(0, 300), fbp: c.fbp ? String(c.fbp).slice(0, 100) : undefined, fbc: c.fbc ? String(c.fbc).slice(0, 200) : undefined, savedAt: new Date().toISOString() };
    await saveCheckoutLead(l);
    return json({ ok: true });
  }
  /* Abbruch in Schritt 2 oder 3 (pagehide): nur Merker, kein neuer Lead */
  if (b.abandonedStep) {
    const l = await getCheckoutLead(token);
    /* abandonedStep = letzter Stand (Text der Erinnerungsmail), maxStep = weitester Schritt (Tagesbericht "Bis zur Zahlung") */
    if (l && !l.done) { l.abandonedStep = Number(b.abandonedStep) || undefined; if (l.abandonedStep) l.maxStep = Math.max(l.maxStep || 0, l.abandonedStep); await saveCheckoutLead(l); }
    return json({ ok: true });
  }
  const email = normEmail(String(b.email || ""));
  const firstName = String(b.firstName || "").trim().slice(0, 80), lastName = String(b.lastName || "").trim().slice(0, 80), phone = String(b.phone || "").trim().slice(0, 40);
  const path = campaignOfPath(String(b.path || "")) ? String(b.path) : "/start39";
  const campaign = campaignOfPath(path)!;
  if (!firstName || !validEmail(email)) return json({ error: "Bitte Vorname und E-Mail angeben" }, 400);
  const existing = await getCheckoutLead(token);
  const page = pageOf(b.path) || existing?.page, offer = offerOf(b.offer) || existing?.offer;
  const lead: CheckoutLead = { token, campaign, path, ...(page ? { page } : {}), ...(offer ? { offer } : {}), ...(existing?.maxStep ? { maxStep: existing.maxStep } : {}), firstName, lastName, email, phone, months: b.months === 12 ? 12 : b.months === 1 ? 1 : undefined, createdAt: existing?.createdAt || new Date().toISOString(), done: false, mailedAt: existing?.mailedAt,
    leadUuid: /^[0-9a-f-]{36}$/i.test(String(b.leadUuid || "")) ? String(b.leadUuid) : existing?.leadUuid, customerNumber: String(b.customerNumber || existing?.customerNumber || "").slice(0, 20), utm: String(b.utm || existing?.utm || "").slice(0, 200),
    /* Preis aus dem rate-bundle (Tarife ab 12/2026), für Erinnerungsmail und Ersatzwert beim Abschluss */
    ...(Number(b.price) > 0 && Number(b.price) < 10000 ? { price: Number(b.price) } : existing?.price ? { price: existing.price } : {}) };
  await saveCheckoutLead(lead);
  return json({ ok: true });
};
export const config: Config = { path: "/api/checkout-lead" };
