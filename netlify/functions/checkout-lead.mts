/* Checkout-Abbrecher für /start39, /back39, /blackweek und die Tarife /mitgliedschaft/gym und /skill. Abschlüsse von /mitgliedschaft/performance,
   die vor dem 15.12.2026 begonnen haben (PERFORMANCE nicht mehr im Verkauf), laufen als Altfall mit ihrem Namen weiter (lib/tarife.ts).
   POST { token, campaign, path, firstName, lastName, email, phone, months?, value? }  → Lead nach Schritt 1 sichern (10-Minuten-Uhr läuft ab hier)
   POST { token, done: true }                                                 → Vertrag ist da, keine Mail
   GET  ?token=…                                                              → Schritt-1-Daten für die Wiederherstellung aus der Mail */
import type { Config } from "@netlify/functions";
import { json, normEmail, validEmail, clientKey } from "./lib/util";
import { getCheckoutLead, saveCheckoutLead, lockedKey, oldExpress, type CheckoutLead } from "./lib/store";
import { sendPurchase, capiConfigured } from "./lib/meta-capi";
import { sendContractMails } from "./lib/notify";
import { deliverWelcome } from "./lib/welcome";
import { enrolByContract, contractOfferOpen } from "./lib/challenge-enrol";
import { tariffOfPath, tariffOfLead, knownTariff, cleanPrice, cleanMonths } from "./lib/tarife";

const TOKEN = /^[a-z0-9]{16,48}$/;
/* Abschlussseite → Kampagnenname (Lead, Vertragsmail, Meta CAPI).
   Tarife GYM und SKILL (Auftrag Tarife 2027, D15), Altfall PERFORMANCE: Seite /mitgliedschaft/<tarif>, Kampagne und Angebot = Tarifname aus
   src/config/offers.ts (lib/tarife.ts). Den Namen, den der Browser schickt, prüft der Server gegen die bekannten Tarife und speichert nur den
   aus der Konfiguration. Preis nur aus dem rate-bundle (Feld value), ohne Ersatzpreis. */
const CAMPAIGNS = { "/start39": "START 39", "/back39": "BACK 39", "/blackweek": "BLACK WEEK 29", "/cyberweek": "CYBER WEEK 29", "/gym29": "GYM 29" } as const;
/** Monatsbeitrag für Mails und Meta, nur aus dem Browser (rate-bundle) oder aus Schritt 1, sonst keiner. Kein Ersatzpreis, auch nicht für die
 *  alten Aktionen (Entscheidung 15.12.2026): fehlt er, nennen die Mails keinen Betrag und Meta bekommt keinen Kauf. */
const priceOf = (l: CheckoutLead, value: unknown): number | undefined => cleanPrice(value) ?? cleanPrice(l.price);
/** Hinweis ins Protokoll, wenn der Browser einen anderen Namen schickt als den Tarif der Seite (keine Personendaten) */
const checkName = (token: string, sent: unknown, tariff: { key: string; name: string }) => {
  if (sent != null && sent !== "" && knownTariff(sent)?.key !== tariff.key) console.log(`checkout-lead ${token}: Angebot "${offerOf(sent) || "?"}" passt nicht zu ${tariff.name}, gespeichert wird ${tariff.name}`);
};
/* Echte Seite und echtes Angebot: /checkout läuft im Datensatz unter START 39 (Erinnerungslink, Meta). Für Teammail, Willkommensmail und Tagesbericht.
   Beim Abschluss gilt, was der Browser dann schickt: über die Erinnerung (Link auf /start39) oder nach Angebotswechsel ist es ein anderes als in Schritt 1. */
const PAGES = ["/start39", "/back39", "/blackweek", "/cyberweek", "/gym29", "/checkout"];
/* Tarif-Formulare als /mitgliedschaft/<tarif> (klein, ohne Schrägstrich am Ende) */
const pageOf = (p: unknown) => { const t = tariffOfPath(p); return t ? `/mitgliedschaft/${t.key}` : PAGES.includes(String(p)) ? String(p) : undefined; };
const offerOf = (o: unknown) => String(o ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60) || undefined;

export default async (req: Request) => {
  if (req.method === "GET") {
    const token = new URL(req.url).searchParams.get("token") || "";
    if (!TOKEN.test(token)) return json({ error: "Ungültiger Link" }, 400);
    const l = await getCheckoutLead(token);
    /* Status für /danke nach Stripe-Zahlung: nur Vertragsnummer und Kunde, keine Kontaktdaten */
    if (new URL(req.url).searchParams.get("status") === "1") {
      if (!l) return json({ error: "Unbekannt" }, 404);
      /* Gesperrter Schlüssel (alter Erinnerungslink oder alter Express-Abschluss, lib/store.ts lockedKey): Status ohne Inhalt */
      if (lockedKey(l)) return json({ done: false, contractId: "", customerNumber: "", paid: false, error: "" });
      return json({ done: !!l.done, contractId: l.contractId || "", customerNumber: l.customerNumber || "", paid: !!l.stripe, error: l.contractError || "" });
    }
    /* Erinnerungslink aus einer Mail vor dieser Version (ohne linkV) oder Schlüssel eines älteren Express-Abschlusses (lib/store.ts lockedKey):
       füllt Schritt 1 nicht mehr vor, das Formular startet leer */
    if (!l || l.done || lockedKey(l)) return json({ error: "Link abgelaufen" }, 404);
    /* utm: Quelle aus Schritt 1, damit die Rückkehr über die Erinnerungsmail sie behält (StartCheckout) */
    return json({ campaign: l.campaign, firstName: l.firstName, lastName: l.lastName, email: l.email, phone: l.phone, months: l.months ?? null, leadUuid: l.leadUuid || "", customerNumber: l.customerNumber || "", utm: l.utm || "" });
  }
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  let b: any; try { b = await req.json(); } catch { return json({ error: "Ungültige Anfrage" }, 400); }
  const token = String(b.token || "");
  if (!TOKEN.test(token)) return json({ error: "Ungültiges Token" }, 400);
  if (b.done === true) {
    const l = await getCheckoutLead(token);
    /* Express-Abschluss älterer Version (lib/store.ts oldExpress): Express meldet den Abschluss nie über diesen Weg. Sein Schlüssel ändert hier
       nichts mehr und löst keine Mail aus. */
    if (!l || oldExpress(l)) return json({ ok: true });
    const already = l.done && l.capi?.sent;
    const firstDone = !l.done && !!b.contractId;
    if (!l.done) l.doneAt = new Date().toISOString(); // Abschlusszeit für den Tagesbericht (sales-report)
    l.done = true; if (b.contractId) l.contractId = String(b.contractId).slice(0, 40);
    /* Angebot beim Abschluss (ältere Browser schicken es nicht: dann bleibt der Stand aus Schritt 1) */
    const donePage = pageOf(b.path), doneOffer = offerOf(b.offer);
    /* Tarif: Seite, Angebot und Kampagne aus der Konfiguration, Laufzeit wie beim Abschluss gewählt (Schalter auf der Seite) */
    const doneTariff = tariffOfPath(b.path) ?? (donePage ? null : tariffOfLead(l));
    if (doneTariff) {
      checkName(l.token, b.offer, doneTariff);
      l.page = `/mitgliedschaft/${doneTariff.key}`; l.campaign = doneTariff.name; l.offer = doneTariff.name;
      const m = cleanMonths(b.months); if (m) l.months = m;
    } else {
      if (donePage) { l.page = donePage; l.months = b.months === 12 ? 12 : b.months === 1 ? 1 : undefined; }
      if (doneOffer) l.offer = doneOffer;
    }
    const offerName = l.offer || l.campaign;
    /* Monatsbeitrag nur aus dem rate-bundle (kein Ersatzpreis, fehlt er, nennen die Mails keinen) */
    const price = priceOf(l, b.value);
    if (doneTariff && price) l.price = price;
    /* SEPA-Weg (Vertrag im Browser angelegt): "Neuer Vertrag" ans Team und Willkommensmail, nur beim ersten Abschluss-Aufruf */
    if (firstDone && l.contractId) {
      const mails = await sendContractMails({ firstName: l.firstName, lastName: l.lastName, email: l.email, phone: l.phone, customerNumber: String(b.customerNumber || l.customerNumber || "").slice(0, 20) || undefined, contractId: l.contractId, offerName, price, startDate: /^\d{4}-\d{2}-\d{2}$/.test(String(b.startDate || "")) ? String(b.startDate) : undefined, payment: "sepa", months: l.months, token: l.token,
        source: l.utm, consent: typeof b.consent === "string" ? b.consent : "", reminded: !!l.mailedAt }).catch(e => { console.log("contract mail error", String(e)); return { staff: false, customer: false }; });
      /* Ein Paket (Issue #2): eine Willkommensmail mit Vertrag und SEPA-Mandat als PDF. Kurzes Zeitbudget, sonst übernimmt checkout-reminder.
         price 0 = unbekannt (kein Preis aus dem rate-bundle): dann nennt die Mail keinen Betrag. */
      /* Six Week Challenge inklusive bei 12 Monaten (Boris 20.12.2026, lib/challenge-enrol.ts): nur GYM und SKILL, nur bis 14.01.2027 (Platz in der nächsten offenen Welle), nur
         solange Plätze frei sind. Ein Fehler hier hält den Abschluss nie auf. */
      if (l.months === 12 && (offerName === "SKILL" || offerName === "GYM") && contractOfferOpen() && l.email)
        (l as any).challenge = await enrolByContract({ name: `${l.firstName} ${l.lastName}`.trim(), email: l.email, phone: l.phone, tariff: `${offerName} 12 Monate`, source: "online", contractId: l.contractId, client: clientKey(req) })
          .then(r => r.status).catch(e => { console.log("challenge enrol error", String(e)); return "error"; });
      const welcomePrice = price ?? 0;
      const startDate = /^\d{4}-\d{2}-\d{2}$/.test(String(b.startDate || "")) ? String(b.startDate) : undefined;
      const cid = Number(b.customerId);
      l.welcome = { pendingSince: new Date().toISOString(), ...(cid > 0 ? { customerId: cid } : {}), input: { offerName, price: welcomePrice, startDate } };
      const welcome = await deliverWelcome(l, { firstName: l.firstName, email: l.email, contractId: l.contractId, offerName, price: welcomePrice, startDate, months: l.months }, { budgetMs: 4000 })
        .catch(e => { console.log("welcome error", String(e)); return "pending" as const; });
      (l as any).mails = { at: new Date().toISOString(), ...mails, welcome };
      console.log(`checkout-lead done ${l.token} Vertrag ${l.contractId}: mail staff=${mails.staff} willkommen=${welcome}`);
    }
    /* Meta Conversions API: nur mit bestätigter Vertragsnummer, nur einmal, nur mit Cookie-Zustimmung beim Absenden.
       Ohne Zustimmung nie, keine Netlify-Einstellung schaltet das frei (META_CAPI_ALWAYS wirkt seit 9.12.2026 nicht mehr).
       event_id aus dem Checkout-Schlüssel (eventIdFor in lib/meta-capi.ts, im Browser purchaseId in src/lib/trackerId.ts), nie aus der
       Vertragsnummer: Die ist kurz und fortlaufend, ihre Kennung ließe sich zurückrechnen. */
    const consentOk = b.consent === "accepted";
    /* Tarife: value = Monatsbeitrag aus dem rate-bundle, content_name = Tarifname (wie der Browser auf /mitgliedschaft/danke). Ohne Preis kein Purchase. */
    if (l.contractId && !already && capiConfigured() && consentOk && price) {
      try {
        const res = await sendPurchase({ eventId: l.token, value: price, contentName: l.campaign, sourceUrl: String(b.sourceUrl || "https://skill-studios.com" + l.path).slice(0, 300),
          email: l.email, phone: l.phone, firstName: l.firstName, lastName: l.lastName, zip: b.zip ? String(b.zip) : undefined, city: b.city ? String(b.city) : undefined,
          clientIp: req.headers.get("x-nf-client-connection-ip") || req.headers.get("x-forwarded-for")?.split(",")[0].trim() || undefined, userAgent: req.headers.get("user-agent") || undefined,
          fbp: b.fbp ? String(b.fbp).slice(0, 100) : undefined, fbc: b.fbc ? String(b.fbc).slice(0, 200) : undefined });
        l.capi = { at: new Date().toISOString(), sent: res.sent, status: res.status, note: res.skipped || res.body?.slice(0, 120) };
        console.log(`meta-capi Purchase ${l.contractId}: ${res.sent ? "gesendet" : "nicht gesendet"} ${res.status || ""} ${res.skipped || res.body || ""}`);
      } catch (e) { l.capi = { at: new Date().toISOString(), sent: false, note: String(e).slice(0, 120) }; console.log("meta-capi Fehler", String(e)); }
    } else if (l.contractId && !already) {
      l.capi = { at: new Date().toISOString(), sent: false, note: !capiConfigured() ? "META_CAPI_TOKEN fehlt" : !consentOk ? "keine Cookie-Zustimmung" : !price ? "kein Preis aus dem rate-bundle" : "übersprungen" };
    }
    await saveCheckoutLead(l);
    return json({ ok: true, capi: l.capi?.sent ?? false });
  }
  /* Kartenweg: Vertragsdaten vor der Weiterleitung zu Stripe sichern, der Webhook legt den Magicline-Vertrag nach der Zahlung an */
  if (b.card && typeof b.card === "object") {
    const l = await getCheckoutLead(token);
    if (!l || oldExpress(l)) return json({ error: "Unbekanntes Token" }, 404);
    const c = b.card;
    if (!c.rateBundleTermId || !c.startDate || !c.dob || !c.signatureSvgBase64) return json({ error: "Vertragsdaten unvollständig" }, 400);
    /* Kartenweg derzeit aus. Tarife: Name aus der Konfiguration. Preis nur aus dem rate-bundle, 0 = unbekannt, kein Ersatzpreis */
    const cardTariff = tariffOfLead(l);
    l.card = { rateBundleTermId: Number(c.rateBundleTermId), startDate: String(c.startDate).slice(0, 10), dob: String(c.dob).slice(0, 10), street: String(c.street || "").slice(0, 120), houseNumber: String(c.houseNumber || "").slice(0, 20), zip: String(c.zip || "").slice(0, 10), city: String(c.city || "").slice(0, 80),
      signatureSvgBase64: String(c.signatureSvgBase64).slice(0, 200000), price: cleanPrice(c.price) ?? cleanPrice(l.price) ?? 0, offerName: cardTariff ? cardTariff.name : String(c.offerName || l.campaign).slice(0, 40), sourceUrl: String(c.sourceUrl || "").slice(0, 300), fbp: c.fbp ? String(c.fbp).slice(0, 100) : undefined, fbc: c.fbc ? String(c.fbc).slice(0, 200) : undefined, savedAt: new Date().toISOString(),
      consent: c.consent === "accepted" || b.consent === "accepted" ? "accepted" : "denied" };
    await saveCheckoutLead(l);
    return json({ ok: true });
  }
  /* Abbruch in Schritt 2 oder 3 (pagehide): nur Merker, kein neuer Lead */
  if (b.abandonedStep) {
    const l = await getCheckoutLead(token);
    /* abandonedStep = letzter Stand (Text der Erinnerungsmail), maxStep = weitester Schritt (Tagesbericht "Bis zur Zahlung") */
    if (l && !l.done && !oldExpress(l)) { l.abandonedStep = Number(b.abandonedStep) || undefined; if (l.abandonedStep) l.maxStep = Math.max(l.maxStep || 0, l.abandonedStep); await saveCheckoutLead(l); }
    return json({ ok: true });
  }
  const email = normEmail(String(b.email || ""));
  const firstName = String(b.firstName || "").trim().slice(0, 80), lastName = String(b.lastName || "").trim().slice(0, 80), phone = String(b.phone || "").trim().slice(0, 40);
  /* Tarif-Formular: Pfad, Kampagne und Angebot aus der Konfiguration (lib/tarife.ts), sonst die alten Aktionen wie bisher */
  const tariff = tariffOfPath(b.path);
  const legacyPath = (Object.keys(CAMPAIGNS).includes(b.path) ? b.path : "/start39") as keyof typeof CAMPAIGNS;
  const path = tariff ? `/mitgliedschaft/${tariff.key}` : legacyPath;
  const campaign = tariff ? tariff.name : CAMPAIGNS[legacyPath];
  if (!firstName || !validEmail(email)) return json({ error: "Bitte Vorname und E-Mail angeben" }, 400);
  if (tariff) checkName(token, b.offer, tariff);
  const existing = await getCheckoutLead(token);
  /* Abgeschlossener Kauf: Schritt 1 noch einmal (zweiter Tab mit demselben Link, alter Stand) ändert nichts, wie beim Abbruch-Merker oben.
     Sonst stünde der Vertrag nicht mehr im Tagesbericht und die Person bekäme nach dem Kauf eine Erinnerung.
     Ebenso der Schlüssel eines älteren Express-Abschlusses (lib/store.ts oldExpress): Schritt 1 legte sonst einen Datensatz ohne express an,
     die Sperre fiele weg und Kundennummer und Interessent aus dem Abschluss wären wieder lesbar. */
  if (existing?.done || (existing && oldExpress(existing))) return json({ ok: true });
  const page = pageOf(b.path) || existing?.page, offer = tariff ? tariff.name : offerOf(b.offer) || existing?.offer;
  /* Monatsbeitrag aus dem rate-bundle für die Erinnerung (Tarife), nie ein Ersatzpreis */
  const price = cleanPrice(b.value) ?? existing?.price;
  const lead: CheckoutLead = { token, campaign, path, ...(page ? { page } : {}), ...(offer ? { offer } : {}), ...(price ? { price } : {}), ...(existing?.maxStep ? { maxStep: existing.maxStep } : {}), firstName, lastName, email, phone, months: b.months === 12 ? 12 : b.months === 1 ? 1 : undefined, createdAt: existing?.createdAt || new Date().toISOString(), done: false, mailedAt: existing?.mailedAt, linkV: existing?.linkV,
    leadUuid: /^[0-9a-f-]{36}$/i.test(String(b.leadUuid || "")) ? String(b.leadUuid) : existing?.leadUuid, customerNumber: String(b.customerNumber || existing?.customerNumber || "").slice(0, 20), utm: String(b.utm || existing?.utm || "").slice(0, 200) };
  await saveCheckoutLead(lead);
  return json({ ok: true });
};
export const config: Config = { path: "/api/checkout-lead" };
