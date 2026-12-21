/* Mitgliedschaft per Stripe abschließen: Magicline-Vertrag für den Interessenten (Zahlart BANK_TRANSFER, Stripe zieht das Abo ein),
   Purchase serverseitig an Meta. Genutzt vom Stripe-Webhook (Payment Link, invoice.paid) und vom Express-Abschluss (/api/stripe/express). */
import { type CheckoutLead, saveCheckoutLead } from "./store";
import { enrolByContract, contractOfferOpen } from "./challenge-enrol";
import { createContractServer } from "./connect";
import { sendPurchase, capiConfigured } from "./meta-capi";
import { sendContractMails, sendContractFailedMails } from "./notify";
import { deliverWelcome } from "./welcome";

export interface StripeRef { sessionId?: string; subscriptionId?: string; customerId?: string; amount?: number }
/** client.consent: Cookie-Wahl des Browsers in dem Moment, in dem er den Abschluss auslöst (Express "complete"). Der Stripe-Webhook hat keine. */
export async function completeMembership(l: CheckoutLead, ref: StripeRef, client: { ip?: string; userAgent?: string; consent?: unknown } = {}): Promise<{ ok: boolean; note?: string; contractId?: string; customerNumber?: string }> {
  if (l.done && l.contractId) return { ok: true, note: "schon angelegt", contractId: l.contractId, customerNumber: l.customerNumber };
  l.stripe = { ...(l.stripe || {}), ...ref, paidAt: l.stripe?.paidAt || new Date().toISOString() };
  if (!l.card) { l.contractError = "Vertragsdaten fehlen (Kartendaten nicht gespeichert)"; await saveCheckoutLead(l); return { ok: false, note: l.contractError }; }
  const c = l.card; const sub = ref.subscriptionId || l.stripe.subscriptionId || ref.sessionId || "";
  /* Preis nur aus dem rate-bundle, wie ihn das Formular beim Absenden geschickt hat. 0 = unbekannt: dann kein Betrag in den Mails und keine
     Meldung an Meta. Kein Ersatzpreis, auch nicht für die alten Aktionen (Entscheidung 15.12.2026). */
  const price = Number(c.price) > 0 ? Number(c.price) : 0;
  const r = await createContractServer({ rateBundleTermId: c.rateBundleTermId, startDate: c.startDate, signatureSvgBase64: c.signatureSvgBase64 || "", identityToken: undefined /* nie online, siehe StartCheckout (30.11.2026 fremden Kunden überschrieben) */,
    notes: `Onlineabschluss ${c.offerName} ${l.express ? "Express (Wallet)" : "Landingpage"}, Zahlung per Stripe-Abo ${sub} (Karte/Wallet), Quelle: ${l.utm || "unbekannt"}`,
    firstname: l.firstName, lastname: l.lastName, email: l.email, phone: l.phone, dob: c.dob, street: c.street, houseNumber: c.houseNumber, zip: c.zip, city: c.city, paymentChoice: "BANK_TRANSFER" });
  console.log(`membership ${l.token}: Magicline ${r.status} contract=${r.contractId || "-"} ${r.ok ? "" : r.raw.slice(0, 200)}`);
  if (!r.ok) {
    l.contractError = `Magicline ${r.status}: ${r.raw.slice(0, 200)}`;
    /* Zahlung ist da, Vertrag nicht: Team sofort informieren (einmal), Kunde bekommt einen Zwischenbescheid */
    if (!(l as any).failAlertAt) { (l as any).failAlertAt = new Date().toISOString(); await sendContractFailedMails({ firstName: l.firstName, lastName: l.lastName, email: l.email, phone: l.phone, customerNumber: l.customerNumber, offerName: c.offerName, price: price || undefined, startDate: c.startDate, payment: l.express ? "express" : "card", months: l.months, token: l.token, error: l.contractError, stripe: l.stripe }).catch(e => console.log("fail mail error", String(e))); }
    await saveCheckoutLead(l); return { ok: false, note: l.contractError };
  }
  l.doneAt ||= new Date().toISOString(); // Abschlusszeit für den Tagesbericht (sales-report)
  l.done = true; l.contractId = r.contractId; l.customerNumber = r.customerNumber || l.customerNumber; l.contractError = undefined;
  delete (l.card as any).signatureSvgBase64;
  /* Purchase serverseitig, event_id aus dem Checkout-Schlüssel (pseudonym, eventIdFor in lib/meta-capi.ts, nie aus der Vertragsnummer; der
     Browser feuert auf /danke mit derselben Kennung, purchaseId in src/lib/trackerId.ts). Nur mit Cookie-Zustimmung beim Absenden (c.consent)
     und beim Abschluss (client.consent): Wer dazwischen widerruft (bei der Karte kann ein Tag dazwischen liegen, bei einem fehlgeschlagenen
     ersten Versuch bis zur nächsten Rechnung), wird nicht gemeldet. Die Wahl beim Abschluss schickt nur der Browser mit (Express "complete").
     Legt der Stripe-Webhook den Vertrag an (Payment Link, invoice.paid), fehlt sie: dann keine Meldung, es zählt nur das Browser-Ereignis
     nach Zustimmung auf der Dankeseite. Ohne Zustimmung nie, META_CAPI_ALWAYS wirkt nicht mehr. */
  const why = c.consent !== "accepted" ? "keine Cookie-Zustimmung" : client.consent !== "accepted" ? "keine Zustimmung beim Abschluss" : "";
  if (capiConfigured() && !l.capi?.sent && price > 0 && why) l.capi = { at: new Date().toISOString(), sent: false, note: why };
  else if (capiConfigured() && !l.capi?.sent && price > 0) {
    try {
      const res = await sendPurchase({ eventId: l.token, value: price, contentName: c.offerName, sourceUrl: c.sourceUrl || "https://skill-studios.com" + l.path, email: l.email, phone: l.phone, firstName: l.firstName, lastName: l.lastName, zip: c.zip, city: c.city, fbp: c.fbp, fbc: c.fbc, clientIp: client.ip, userAgent: client.userAgent || "stripe-server" });
      l.capi = { at: new Date().toISOString(), sent: res.sent, status: res.status, note: res.skipped || res.body?.slice(0, 120) };
    } catch (e) { l.capi = { at: new Date().toISOString(), sent: false, note: String(e).slice(0, 120) }; }
  }
  await saveCheckoutLead(l);
  /* Six Week Challenge inklusive bei 12 Monaten (Boris 20.12.2026, lib/challenge-enrol.ts), wie beim SEPA-Weg in checkout-lead.mts */
  if (l.months === 12 && (c.offerName === "SKILL" || c.offerName === "GYM") && contractOfferOpen() && l.email)
    (l as any).challenge = await enrolByContract({ name: `${l.firstName} ${l.lastName}`.trim(), email: l.email, phone: l.phone, tariff: `${c.offerName} 12 Monate`, source: "online", contractId: String(r.contractId || ""), verified: true })
      .then(x => x.status).catch(e => { console.log("challenge enrol error", String(e)); return "error"; });
  const mails = await sendContractMails({ firstName: l.firstName, lastName: l.lastName, email: l.email, phone: l.phone, customerNumber: l.customerNumber, contractId: r.contractId, offerName: c.offerName, price: price || undefined, startDate: c.startDate, payment: l.express ? "express" : "card", months: l.months, token: l.token, source: l.utm, reminded: !!l.mailedAt }).catch(e => { console.log("contract mail error", String(e)); return { staff: false, customer: false }; });
  /* Ein Paket (Issue #2): Willkommensmail mit Vertrag und SEPA-Mandat, Rest über checkout-reminder */
  l.welcome = { pendingSince: new Date().toISOString(), ...(Number(r.customerId) > 0 ? { customerId: Number(r.customerId) } : {}), input: { offerName: c.offerName, price, startDate: c.startDate } };
  const welcome = await deliverWelcome(l, { firstName: l.firstName, email: l.email, contractId: r.contractId, offerName: c.offerName, price, startDate: c.startDate, months: l.months }, { budgetMs: 4000 })
    .catch(e => { console.log("welcome error", String(e)); return "pending" as const; });
  await saveCheckoutLead(l);
  console.log(`membership ${l.token}: mail staff=${mails.staff} willkommen=${welcome}`);
  return { ok: true, contractId: r.contractId, customerNumber: l.customerNumber };
}
