/* POST /api/stripe/webhook → checkout.session.completed, invoice.paid, invoice.payment_failed, customer.subscription.deleted,
   checkout.session.async_payment_succeeded und async_payment_failed (nur Six Week Challenge, Lastschrift).
   1. Shop (metadata.purchase_type = shop): Ticket-Guthaben je E-Mail anlegen oder aufstocken.
   2. Membership per Karte (mode = subscription, client_reference_id = Checkout-Token): Magicline-Vertrag für den Interessenten
      anlegen (Zahlart BANK_TRANSFER, Stripe zieht das Abo ein). Keine Meldung an Meta von hier: Dafür fehlt die Cookie-Wahl beim Abschluss
      (lib/membership.ts). Ebenso beim Gutschein (handleGift), den meldet die Dankeseite mit ihrer Wahl (gift.mts, /api/gift/purchase).
   3. Black Month (metadata.campaign blackmonth_2026 oder Payment Link plink_1UX2n6HMQZbugHGZViuXdvsC): Interessent, Mail 1, Info an Boris, keine Meldung an Meta.
   Signaturprüfung mit STRIPE_WEBHOOK_SECRET (Netlify-Umgebungsvariable). Lokaler Test: scripts/test-blackmonth-webhook.mjs. */
import type { Config } from "@netlify/functions";
import { createHmac, timingSafeEqual } from "node:crypto";
import { json, normEmail, addDays, berlinDate } from "./lib/util";
import { getTicket, saveTicket, seenEvent, markEvent } from "./lib/store";
import type { TicketAccount } from "./lib/types";
import { getCheckoutLead, saveCheckoutLead, saveAlert, getBlackMonth, saveBlackMonth, findBlackMonthByContact } from "./lib/store";
import type { BlackMonthRecord, GiftRecord } from "./lib/store";
import { sendStaffAlert, sendShopMails, sendBlackMonthWelcome, sendBlackMonthStaff } from "./lib/notify";
import { createLeadServer } from "./lib/connect";
import { capiConfigured } from "./lib/meta-capi";
import { completeMembership } from "./lib/membership";
import { stripe, stripeConfigured } from "./lib/stripe";
import { getGift, saveGift, patchGift, addGiftDue, acquireLock, releaseLock } from "./lib/store";
import { sendGiftBuyer, sendGiftRecipient, sendGiftStaff } from "./lib/gift";
import { send, wrap } from "./lib/notify";
import { TERMS, WITHDRAWAL, TERMS_VERSION } from "../../src/config/challengeTerms";
import { CHALLENGE } from "../../src/config/challenge";

/* Kartenweg über Payment Link: Vertrag nach bezahlter Checkout-Sitzung anlegen. */
async function handleMembership(s: any) {
  const token = String(s.client_reference_id || "");
  const l = /^[a-z0-9]{16,48}$/.test(token) ? await getCheckoutLead(token) : null;
  if (!l) return { ok: false, note: "kein Checkout-Token" };
  const sub = typeof s.subscription === "string" ? s.subscription : s.subscription?.id;
  return completeMembership(l, { sessionId: s.id, subscriptionId: sub || undefined, customerId: typeof s.customer === "string" ? s.customer : undefined, amount: s.amount_total != null ? s.amount_total / 100 : undefined }, { userAgent: "stripe-webhook" });
}
/* Express-Abschluss: invoice.paid als Sicherheitsnetz, falls der Browser nach der Zahlung nicht mehr "complete" ruft. Token steht in den Abo-Metadaten. */
async function handleInvoicePaid(inv: any) {
  const subId = typeof inv.subscription === "string" ? inv.subscription : inv.subscription?.id; if (!subId) return { ok: false, note: "kein Abo" };
  let token = String(inv.subscription_details?.metadata?.token || "");
  if (!token && stripeConfigured()) { const s = await stripe("GET", `/subscriptions/${subId}`); token = String(s.data?.metadata?.token || ""); }
  const l = /^[a-z0-9]{16,48}$/.test(token) ? await getCheckoutLead(token) : null;
  if (!l) return { ok: false, note: "kein Checkout-Token am Abo" };
  return completeMembership(l, { subscriptionId: subId, customerId: typeof inv.customer === "string" ? inv.customer : undefined, amount: inv.amount_paid != null ? inv.amount_paid / 100 : undefined }, { userAgent: "stripe-webhook" });
}

/* Token zum Abo (Metadaten), daraus der Checkout-Datensatz */
async function leadForSubscription(subId: string, metaToken?: string) {
  let token = String(metaToken || "");
  if (!token && stripeConfigured()) { const s = await stripe("GET", `/subscriptions/${subId}`); token = String(s.data?.metadata?.token || ""); }
  return /^[a-z0-9]{16,48}$/.test(token) ? await getCheckoutLead(token) : null;
}
/* Zahlung fehlgeschlagen (invoice.payment_failed): ab dem zweiten Versuch Hinweis ans Team. Magicline-Notiz und Sperre gehen über die Connect API nicht,
   das bleibt Handarbeit in Magicline (Zahlungsstopp am Vertrag), bis ein Open-API-Schlüssel da ist. */
async function handlePaymentFailed(inv: any) {
  const subId = typeof inv.subscription === "string" ? inv.subscription : inv.subscription?.id; if (!subId) return { ok: false, note: "kein Abo" };
  const l = await leadForSubscription(subId, inv.subscription_details?.metadata?.token);
  const attempts = Number(inv.attempt_count || 1); const amount = inv.amount_due != null ? inv.amount_due / 100 : undefined;
  if (l) { l.payment = { status: "failed", at: new Date().toISOString(), attempts, amount, note: inv.last_finalization_error?.message || inv.last_payment_error?.message || "" }; await saveCheckoutLead(l); }
  if (attempts < 2) return { ok: true, note: `Versuch ${attempts}, noch kein Hinweis`, token: l?.token };
  const name = l ? `${l.firstName} ${l.lastName}` : String(inv.customer_name || ""); const email = l?.email || String(inv.customer_email || "");
  const mailed = await sendStaffAlert(`Stripe: Zahlung fehlgeschlagen, ${name}, ${amount ?? "?"} €`, [`Mitglied: <strong>${name}</strong> (${email})`, `Magicline: Kunde ${l?.customerNumber || "?"}, Vertrag ${l?.contractId || "?"}`, `Stripe-Abo ${subId}, Versuch ${attempts}, Betrag ${amount ?? "?"} €`, `Bitte in Magicline eine Notiz am Kunden anlegen und den Vertrag auf Zahlungsstopp setzen, in Stripe das Abo prüfen.`]).catch(() => false);
  await saveAlert({ at: new Date().toISOString(), kind: "payment_failed", token: l?.token, customerNumber: l?.customerNumber, contractId: l?.contractId, name, email, amount, attempts, subscriptionId: subId, mailed, magicline: "manuell: Notiz + Zahlungsstopp" });
  console.log(`stripe-webhook payment_failed ${subId} ${name} Versuch ${attempts} mail=${mailed}`);
  return { ok: true, alerted: true, mailed, token: l?.token };
}
/* Abo beendet (customer.subscription.deleted): Hinweis ans Team, der Magicline-Vertrag muss von Hand gekündigt oder geprüft werden. */
async function handleSubscriptionDeleted(sub: any) {
  const l = await leadForSubscription(sub.id, sub.metadata?.token);
  if (l) { l.payment = { status: "cancelled", at: new Date().toISOString(), note: sub.cancellation_details?.reason || "" }; l.stripe = { ...(l.stripe || {}), subscriptionId: sub.id }; await saveCheckoutLead(l); }
  const name = l ? `${l.firstName} ${l.lastName}` : ""; const email = l?.email || "";
  const mailed = await sendStaffAlert(`Stripe: Abo beendet, ${name || sub.id}`, [`Mitglied: <strong>${name || "unbekannt"}</strong> (${email})`, `Magicline: Kunde ${l?.customerNumber || "?"}, Vertrag ${l?.contractId || "?"}`, `Stripe-Abo ${sub.id} ist beendet (${sub.cancellation_details?.reason || "ohne Grund"}).`, `Bitte in Magicline prüfen, ob der Vertrag gekündigt ist, sonst kündigen oder das Mitglied ansprechen.`]).catch(() => false);
  await saveAlert({ at: new Date().toISOString(), kind: "subscription_deleted", token: l?.token, customerNumber: l?.customerNumber, contractId: l?.contractId, name, email, subscriptionId: sub.id, mailed, magicline: "manuell: Vertrag prüfen/kündigen" });
  console.log(`stripe-webhook subscription_deleted ${sub.id} ${name} mail=${mailed}`);
  return { ok: true, mailed, token: l?.token };
}

const PRODUCTS: Record<string, { name: string; credits: number; pt: number; validDays: number; link: string; amount: number }> = {
  "trial-pass": { name: "Trial Pass", credits: 3, pt: 0, validDays: 21, link: "plink_14A00j5bZ4wn6vKc1x5EY00", amount: 2900 },
  "drop-in": { name: "Drop In", credits: 1, pt: 0, validDays: 30, link: "plink_8x27sLdIv0g7cU86Hd5EY04", amount: 2000 },
  "5-pass": { name: "5 Pass", credits: 5, pt: 0, validDays: 42, link: "plink_4gM14ncEr4wn2fuc1x5EY01", amount: 9000 },
  "10-pass": { name: "10 Pass", credits: 10, pt: 0, validDays: 84, link: "plink_8x28wP0VJ9QH7zO9Tp5EY05", amount: 17000 },
  "pt-single": { name: "Personal Training Einzelstunde", credits: 0, pt: 1, validDays: 60, link: "plink_3cIcN50VJd2TcU8d5B5EY06", amount: 12000 },
  "pt-5er": { name: "Personal Training 5er-Karte", credits: 0, pt: 5, validDays: 120, link: "plink_bJe8wPdIvgf51bq3v15EY02", amount: 50000 },
  "pt-10er": { name: "Personal Training 10er-Karte", credits: 0, pt: 10, validDays: 240, link: "plink_4gM9AT9sffb107m9Tp5EY03", amount: 90000 },
  "black-month": { name: "Black Month: 6 Monate Gym", credits: 0, pt: 0, validDays: 182, link: "", amount: 14900 },
};
/* Aktion Black Month (2. bis 30.11.2026, 149 € einmalig). Erkennung: metadata.campaign "blackmonth_2026" oder der Payment Link, zur Sicherheit Produkt/Betrag.
   Je Kauf: Interessent in Magicline (Dublette über E-Mail oder Telefon wird nicht neu angelegt), Mail 1 an den Käufer, Info an Boris, Purchase an Meta (CAPI, event_id = Sitzung). */
const BLACK_MONTH = { campaign: "blackmonth_2026", paymentLink: "plink_1UX2n6HMQZbugHGZViuXdvsC", amount: 14900, name: "Black Month" };
export const isBlackMonth = (s: any) => s?.mode !== "subscription" && (s?.metadata?.campaign === BLACK_MONTH.campaign || s?.payment_link === BLACK_MONTH.paymentLink || productFor(s) === "black-month");
async function handleBlackMonth(s: any, eventId: string) {
  const email = normEmail(s.customer_details?.email || s.customer_email || "");
  const name = String(s.customer_details?.name || "").trim(); const [firstName, ...rest] = name.split(/\s+/); const lastName = rest.join(" ") || firstName || "Black Month";
  const phone = String(s.customer_details?.phone || ""); const amount = (s.amount_total ?? BLACK_MONTH.amount) / 100;
  const existing = await getBlackMonth(s.id);
  if (existing) { await markEvent(eventId); return json({ received: true, blackMonth: true, duplicateSession: true }); }
  const rec: BlackMonthRecord = { sessionId: s.id, at: new Date().toISOString(), name, email, phone, amount, customerId: typeof s.customer === "string" ? s.customer : null, ref: String(s.client_reference_id || "").slice(0, 200) || undefined, mails: {}, appointmentAt: null };
  /* Magicline-Interessent, Notiz mit Sitzung und Datum. Gleiche E-Mail oder Telefon aus einem früheren Kauf: kein zweiter Interessent. */
  const dup = await findBlackMonthByContact(email, phone);
  if (dup) rec.duplicateOf = dup;
  else {
    const date = berlinDate(new Date()).split("-").reverse().join(".");
    try { const lead = await createLeadServer({ firstname: firstName || "Black", lastname: lastName, email, phone, notes: `Black Month 149 € bezahlt, Stripe ${s.id}, ${date}` }); rec.magicline = lead.customerNumber || null; rec.magiclineStatus = lead.status; }
    catch (e) { rec.magiclineStatus = 0; console.log("black-month lead error", String(e)); }
  }
  await saveBlackMonth(rec);
  /* Mail 1 an den Käufer, Info an Boris */
  if (email) rec.mails.welcome = (await sendBlackMonthWelcome(rec).catch(e => { console.log("black-month welcome error", String(e)); return false; })) ? new Date().toISOString() : "failed";
  rec.mails.staff = (await sendBlackMonthStaff({ ...rec, duplicate: !!rec.duplicateOf, leadStatus: rec.magiclineStatus }).catch(e => { console.log("black-month staff error", String(e)); return false; })) ? new Date().toISOString() : "failed";
  /* Keine Meldung an Meta vom Server: Der Kauf lief über einen Payment Link ohne Cookie-Wahl, also ohne Zustimmung. Das gilt ohne Ausnahme,
     auch META_CAPI_ALWAYS wirkt nicht mehr. Die Aktion ist seit 30.11.2026 beendet. */
  await saveBlackMonth(rec); await markEvent(eventId);
  console.log(`stripe-webhook black-month ${s.id} ${email} magicline=${rec.duplicateOf ? "dublette" : (rec.magiclineStatus + "/" + (rec.magicline || "-"))} welcome=${rec.mails.welcome} staff=${rec.mails.staff} capi=${rec.capi?.sent ?? "aus"}`);
  return json({ received: true, blackMonth: true, sessionId: s.id, magicline: rec.magicline || null, duplicateOf: rec.duplicateOf || null, mails: rec.mails, capi: rec.capi?.sent ?? null });
}
const CHALLENGE_PDF = "https://skill-studios.com/docs/six-week-challenge-ablauf.pdf";
const CHALLENGE_CAMPAIGN = "six_week_2027", CHALLENGE_LINK = "plink_1UnkciHMQZbugHGZNQU220fp";
const escHtml = (t: string) => String(t || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
async function handleChallenge(s: any, paid: boolean) {
  const email = normEmail(s.customer_details?.email || s.customer_email || "");
  const name = String(s.customer_details?.name || "").trim(); const first = name.split(/\s+/)[0] || "";
  const phone = String(s.customer_details?.phone || ""); const amount = ((s.amount_total ?? 29000) / 100).toLocaleString("de-DE", { minimumFractionDigits: 2 }) + " €";
  const p = (t: string) => `<p style="margin:0 0 12px;line-height:1.6">${t}</p>`;
  /* Kauf nach dem Anmeldeschluss (der Stripe-Link schließt nur nach 20 Plätzen von selbst): Team prüft und erstattet, Berliner Datum.
     Der Käufer liest dann nicht "gebucht" und kein Fenster für den Startscan, sondern dass wir prüfen und sonst erstatten. Bedingungen und
     Widerrufsbelehrung bekommt er trotzdem, der Vertrag ist mit der Zahlung geschlossen. */
  const late = new Date((s.created ? s.created * 1000 : Date.now())).toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" }) > CHALLENGE.signupEnd;
  /* Ablauf und Garantie als PDF im Anhang (public/docs, Quelle scripts/pdf/challenge-ablauf.html), nicht bei einem Kauf nach Schluss.
     Lässt sich die Datei nicht laden, geht die Mail ohne Anhang raus, dann sagt der Text das auch und nennt nur den Link.
     Höchstens 4 Sekunden warten, damit der Webhook nicht in die Zeitgrenze der Function läuft (Stripe würde sonst erneut senden). */
  const pdf = late ? [] : await fetch(CHALLENGE_PDF, { signal: AbortSignal.timeout(4000) }).then(async r => r.ok ? [{ filename: "Six-Week-Challenge-Dein-Ablauf.pdf", content: Buffer.from(await r.arrayBuffer()).toString("base64") }] : []).catch(() => []);
  /* Offene Zahlung (payment_status unpaid): im Payment Link vor allem Lastschrift, möglich sind aber auch andere verzögerte Zahlarten */
  const payLine = paid ? `Du hast ${amount} bezahlt.` : `Deine Zahlung von ${amount} ist unterwegs. Bei Lastschrift kann der Einzug einige Tage dauern.`;
  const legal = `<h2 style="font-size:20px;margin:28px 0 8px">Teilnahmebedingungen, Stand ${TERMS_VERSION}</h2>`
    + TERMS.map(([t, x]) => p(`<strong>${escHtml(t)}</strong><br>${escHtml(x)}`)).join("")
    + `<h2 style="font-size:20px;margin:28px 0 8px">Widerrufsbelehrung</h2>` + WITHDRAWAL.map(x => p(escHtml(x))).join("")
    + p("Dein SKILL Team");
  const body = late
    ? `<h1 style="font-size:30px;margin:0 0 12px">Danke für deinen Kauf${first ? ", " + escHtml(first) : ""}.</h1>`
      + p(`Dein Kauf für die Six Week Challenge kam nach dem Anmeldeschluss am ${CHALLENGE.signupUntil} bei uns an. ${payLine}`)
      + p("Wir prüfen, ob wir dir noch einen Platz geben können, und melden uns in den nächsten Tagen bei dir. Bekommst du keinen Platz, erstatten wir dir den gezahlten Preis.")
      + p("Du kannst uns auch direkt per WhatsApp schreiben, https://wa.me/4917610877603")
      + legal
    : `<h1 style="font-size:30px;margin:0 0 12px">Du bist dabei${first ? ", " + escHtml(first) : ""}.</h1>`
      + p(`Dein Platz in der Six Week Challenge ist gebucht. ${payLine} Die Challenge läuft vom 02.01. bis 12.02.2027.`)
      + p("<strong>So geht es weiter</strong>")
      + p("1. Wir melden uns für deinen Termin zum Startscan zwischen 28.12. und 02.01. Du kannst uns auch direkt per WhatsApp schreiben, https://wa.me/4917610877603")
      + p("2. Beim Startscan richten wir mit dir die App und deinen Herzfrequenzsensor ein und du bekommst deinen Trainingsplan.")
      + p("3. Ab 02.01.2027 zählt jede Einheit im Studio, die die Mywellness App aufzeichnet. Kurse, Rangliste und Regeln findest du im Challenge Hub, https://skill-studios.com/challenge/hub")
      + p(pdf.length ? `Deinen Ablauf und alle Punkte der Garantie findest du im PDF im Anhang und unter ${CHALLENGE_PDF}` : `Deinen Ablauf und alle Punkte der Garantie findest du als PDF unter ${CHALLENGE_PDF}`)
      + legal;
  const customer = email ? await send(email, late ? "Dein Kauf für die Six Week Challenge bei SKILL CGN" : "Du bist dabei. Six Week Challenge bei SKILL CGN", wrap(body, late ? "Wir melden uns bei dir." : "Dein Platz ist gebucht. So geht es weiter."), "info@skill-studios.com", pdf, "challenge kunde").catch(e => { console.log("challenge mail error", String(e)); return false; }) : false;
  const staff = await sendStaffAlert(`${late ? "Nach Anmeldeschluss, " : ""}${paid ? "Six Week Challenge: neuer Platz bezahlt" : "Six Week Challenge: neuer Platz, Zahlung läuft"}`, [
    `Name: ${escHtml(name) || "-"}`, `E-Mail: ${escHtml(email) || "-"}`, `Telefon: ${escHtml(phone) || "-"}`, paid ? `Bezahlt: ${amount}` : `Betrag: ${amount}, noch nicht eingegangen (verzögerte Zahlart, meist Lastschrift)`, `Stripe: ${escHtml(s.id)}`,
    ...(paid ? [] : ["Zahlung: Der Eingang kommt in einigen Tagen. Ob sie eingegangen oder geplatzt ist, steht in Stripe bei der Zahlung (und als eigene Mail, sobald der Webhook die Ereignisse async_payment abonniert)."]),
    ...(late ? [`Achtung: gekauft nach dem Anmeldeschluss ${CHALLENGE.signupUntil}. Bitte prüfen, ob der Platz gilt, sonst erstatten.`] : []),
    paid ? "To-do 1: In Mywellness dem Kontakt das Produkt SKILL SIX WEEK CHALLENGE 2027 zuweisen (als bezahlt). Dann landet er automatisch in der Gruppe und in der Challenge."
      : "To-do 1: In Mywellness dem Kontakt das Produkt SKILL SIX WEEK CHALLENGE 2027 zuweisen, die Zahlung ist noch offen. Kommt die Mail Zahlung fehlgeschlagen, wieder entfernen.",
    "To-do 2: Termin für den Startscan ausmachen (28.12. bis 02.01.).",
    `Bestätigung an den Käufer: ${customer ? (late ? "gesendet, mit Hinweis auf den Anmeldeschluss, ohne PDF" : `gesendet, ${pdf.length ? "mit" : "OHNE"} PDF zum Ablauf`) : "NICHT gesendet, bitte von Hand schicken"}`,
  ]).catch(e => { console.log("challenge staff error", String(e)); return false; });
  /* Ohne E-Mail im Log (Kundendaten nur in Stripe und in den Mails) */
  console.log(`stripe-webhook challenge ${s.id} paid=${paid} customer=${!!customer} staff=${!!staff}`);
  return { sessionId: s.id, paid, customer: !!customer, staff: !!staff };
}
/* Lastschrift der Challenge eingegangen oder geplatzt: nur das Team, der Käufer hat Bestätigung und Bedingungen schon beim Abschluss bekommen */
async function handleChallengeAsync(s: any, ok: boolean) {
  const email = normEmail(s.customer_details?.email || s.customer_email || "");
  const name = String(s.customer_details?.name || "").trim();
  const amount = ((s.amount_total ?? 29000) / 100).toLocaleString("de-DE", { minimumFractionDigits: 2 }) + " €";
  const staff = await sendStaffAlert(ok ? "Six Week Challenge: Zahlung eingegangen" : "Six Week Challenge: Zahlung fehlgeschlagen", [
    `Name: ${escHtml(name) || "-"}`, `E-Mail: ${escHtml(email) || "-"}`, `Betrag: ${amount}`, `Stripe: ${escHtml(s.id)}`,
    ok ? "Der Platz ist bezahlt." : "To-do: Kontakt aufnehmen. Der Platz ist nicht bezahlt, bis die Zahlung da ist. In Mywellness das Produkt SKILL SIX WEEK CHALLENGE 2027 wieder entfernen, falls schon zugewiesen.",
  ]).catch(e => { console.log("challenge async staff error", String(e)); return false; });
  console.log(`stripe-webhook challenge async ${s.id} ok=${ok} staff=${!!staff}`);
  return { sessionId: s.id, async: ok ? "succeeded" : "failed", staff: !!staff };
}
/* Gutschein ändern, ohne eine gleichzeitige Einlösung (gift.mts) zu überschreiben: gleiche Sperre wie die Einlösung, dann patchGift
   (lib/store.ts: frisch lesen, nur die eigenen Felder setzen, nur schreiben, wenn sich der Datensatz seit dem Lesen nicht geändert hat). Hält
   eine Einlösung die Sperre, wartet der Webhook bis zur Frist until, die beide Aufrufe teilen (zusammen höchstens etwa 2,5 s). Danach oder bei
   gestörtem Sperren-Speicher schreibt er ohne Sperre, aber nie über eine Änderung hinweg. Rest: Die Einlösung speichert am Ende ihren ganzen
   Datensatz, eine Meldung in diesen Sekunden kann dann im Vermerk fehlen (wie die Mail-Vermerke schon vorher). Doppelt gemeldet wird nie. */
async function updateGift(code: string, until: number, patch: (g: GiftRecord) => void) {
  const key = "gift-redeem/" + code; let lock: string | null = null;
  for (;;) {
    try { lock = await acquireLock(key, 60000); } catch { break; }
    if (lock || Date.now() + 400 > until) break;
    await new Promise(r => setTimeout(r, 400));
  }
  try { if (!await patchGift(code, patch)) console.log("gift update nicht gespeichert", code); }
  finally { if (lock) await releaseLock(key, lock).catch(() => {}); }
}
async function handleGift(s: any) {
  const code = String(s.metadata?.gift_code || s.client_reference_id || "");
  const g = code ? await getGift(code) : null;
  if (!g) { await sendStaffAlert(`Gutschein bezahlt, aber unbekannt: ${code || s.id}`, [`Stripe-Sitzung ${s.id}, Betrag ${(s.amount_total || 0) / 100} €`, "Bitte in Stripe prüfen und den Käufer kontaktieren."]).catch(() => false); return { ok: false, note: "unbekannter Code" }; }
  if (s.payment_status !== "paid") return { ok: false, note: `nicht bezahlt: ${s.payment_status}` };
  if (g.status !== "pending") return { ok: true, note: "schon verarbeitet", code };
  g.status = "paid"; g.paidAt = new Date().toISOString(); g.sessionId = s.id;
  g.buyerEmail = normEmail(s.customer_details?.email || s.customer_email || "") || undefined; g.buyerName = String(s.customer_details?.name || "").trim() || undefined; g.buyerPhone = String(s.customer_details?.phone || "") || undefined;
  await saveGift(g);
  const now = new Date().toISOString(); const mails: Record<string, string> = {};
  mails.buyer = (await sendGiftBuyer(g).catch(() => false)) ? now : "failed";
  if (g.delivery === "recipient") {
    if (g.sendDate && g.sendDate > berlinDate(new Date())) { await addGiftDue(g.code, g.sendDate); mails.recipient = "geplant " + g.sendDate; }
    else mails.recipient = (await sendGiftRecipient(g).catch(() => false)) ? now : "failed";
  }
  mails.staff = (await sendGiftStaff(g).catch(() => false)) ? now : "failed";
  /* Purchase serverseitig an Meta nie von hier: Zwischen Bestellen und Zahlung kann die Cookie-Zustimmung widerrufen sein (die Sitzung bei
     Stripe bleibt bis zu 24 Stunden offen). Den Kauf meldet die Dankeseite mit der Wahl in diesem Moment (gift.mts, /api/gift/purchase), nur
     wenn sie wie beim Bestellen "accepted" ist, nie bei einem Kauf am Studio-iPad (studio), ohne Ausnahme (META_CAPI_ALWAYS wirkt nicht mehr).
     Hier nur der Vermerk, warum (noch) nichts gemeldet ist, und nur ohne vorhandenen: Eine Meldung der Dankeseite in der Zwischenzeit (oder
     ihre Vormerkung) bleibt stehen. */
  const capiOn = capiConfigured() && !!g.buyerEmail;
  const consentOk = !g.studio && g.cookieConsent === "accepted";
  const capi: GiftRecord["capi"] = capiOn ? { at: now, sent: false, note: g.studio ? "Kauf am Studio-iPad" : !consentOk ? "keine Cookie-Zustimmung" : "wartet auf die Dankeseite" } : undefined;
  /* Nach den Mails nie den ganzen Datensatz von oben schreiben: Eine Einlösung in der Zwischenzeit bliebe sonst nicht erhalten. */
  const until = Date.now() + 2500;
  await updateGift(g.code, until, cur => { cur.mails = { ...(cur.mails || {}), ...mails }; if (capi && !cur.capi) cur.capi = capi; });
  console.log(`stripe-webhook gift ${g.code} ${g.tier} ${g.delivery} mails=${JSON.stringify(mails)} capi=${capi ? capi.note : "aus"}`);
  return { ok: true, code: g.code, mails };
}
/* Produkt zur Checkout-Sitzung: Metadaten des Payment Links, sonst Betrag (die Beträge sind eindeutig). */
function productFor(s: any): string {
  const md = s.metadata || {}; if (md.product_id && PRODUCTS[md.product_id]) return md.product_id;
  const total = Number(s.amount_total); const byAmount = Object.entries(PRODUCTS).find(([, p]) => p.amount === total);
  return byAmount ? byAmount[0] : "";
}
function verify(payload: string, header: string, secret: string): boolean {
  const parts = Object.fromEntries(header.split(",").map(p => p.split("=") as [string, string]));
  const ts = parts.t; const sig = parts.v1; if (!ts || !sig) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  const expected = createHmac("sha256", secret).update(`${ts}.${payload}`).digest("hex");
  return expected.length === sig.length && timingSafeEqual(Buffer.from(expected), Buffer.from(sig));
}

export default async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const secret = process.env.STRIPE_WEBHOOK_SECRET || "";
  if (!secret) return json({ error: "Webhook nicht konfiguriert" }, 503);
  const payload = await req.text();
  if (!verify(payload, req.headers.get("stripe-signature") || "", secret)) return json({ error: "Signatur ungültig" }, 400);
  const event = JSON.parse(payload);
  /* async_payment_*: Lastschrift (SEPA) und andere verzögerte Zahlarten melden den Eingang erst Tage nach checkout.session.completed.
     Bisher nur für die Six Week Challenge ausgewertet, alle anderen Sitzungen ignorieren diese Ereignisse wie vorher. */
  const HANDLED = ["checkout.session.completed", "checkout.session.async_payment_succeeded", "checkout.session.async_payment_failed", "invoice.paid", "invoice.payment_failed", "customer.subscription.deleted"];
  if (!HANDLED.includes(event.type)) return json({ received: true, ignored: event.type });
  if (await seenEvent(event.id)) return json({ received: true, duplicate: true });
  if (event.type === "invoice.payment_failed") { const m = await handlePaymentFailed(event.data.object); await markEvent(event.id); return json({ received: true, paymentFailed: m }); }
  if (event.type === "customer.subscription.deleted") { const m = await handleSubscriptionDeleted(event.data.object); await markEvent(event.id); return json({ received: true, subscriptionDeleted: m }); }
  if (event.type === "invoice.paid") {
    const inv = event.data.object;
    /* Nur die erste Rechnung eines Abos legt den Vertrag an; Folgerechnungen alle vier Wochen laufen ins Leere (Vertrag existiert). */
    const m = await handleInvoicePaid(inv); await markEvent(event.id);
    return json({ received: true, membership: m });
  }
  const s = event.data.object; const md = s.metadata || {};
  const challenge = md.campaign === CHALLENGE_CAMPAIGN || s.payment_link === CHALLENGE_LINK;
  if (event.type !== "checkout.session.completed") {
    if (!challenge) { await markEvent(event.id); return json({ received: true, ignored: event.type }); }
    const m = await handleChallengeAsync(s, event.type === "checkout.session.async_payment_succeeded"); await markEvent(event.id);
    return json({ received: true, challenge: m });
  }
  /* Membership per Karte: Abo-Sitzung mit unserem Checkout-Token */
  if (s.mode === "subscription" && s.client_reference_id && s.payment_status === "paid") {
    const m = await handleMembership(s); await markEvent(event.id);
    return json({ received: true, membership: m });
  }
  /* Weihnachtsgutschein (gift.mts): Gutschein auf bezahlt, Mails an Käufer und Team, Beschenkter sofort oder zum Wunschtag (gift-deliver.mts) */
  if (md.purchase_type === "gift") {
    const m = await handleGift(s); await markEvent(event.id);
    return json({ received: true, gift: m });
  }
  /* Six Week Challenge 2027 (Payment Link plink_1UnkciHMQZbugHGZNQU220fp, metadata.campaign six_week_2027): Bestätigung mit
     Teilnahmebedingungen und Widerrufsbelehrung an den Käufer (dauerhafter Datenträger), Auftrag ans Team. Keine Meldung an Meta.
     Bei Lastschrift ist die Sitzung beim Abschluss noch "unpaid": Der Vertrag ist trotzdem geschlossen, deshalb gehen Bestätigung,
     Bedingungen und Widerrufsbelehrung sofort raus (§ 312f BGB), das Team erfährt vom offenen Einzug. Den Eingang oder das Scheitern
     melden die Ereignisse async_payment_* (handleChallengeAsync), sobald der Webhook in Stripe sie abonniert. Vorher verwarf der Webhook
     solche Käufe ganz: keine Mail an den Käufer, keine Nachricht ans Team. */
  if (challenge) {
    if (s.payment_status !== "paid" && s.payment_status !== "unpaid") { await markEvent(event.id); return json({ received: true, ignored: `challenge ${s.payment_status}` }); }
    const m = await handleChallenge(s, s.payment_status === "paid"); await markEvent(event.id);
    return json({ received: true, challenge: m });
  }
  /* Black Month: nur bezahlte Sitzungen */
  if (isBlackMonth(s)) {
    if (s.payment_status !== "paid") { await markEvent(event.id); console.log(`stripe-webhook black-month unbezahlt ${s.id}: ${s.payment_status}`); return json({ received: true, ignored: "black month not paid" }); }
    return handleBlackMonth(s, event.id);
  }
  const productId = productFor(s); const product = PRODUCTS[productId];
  if (s.mode === "subscription" || !product || s.payment_status !== "paid") { await markEvent(event.id); console.log(`stripe-webhook ignoriert ${s.id}: mode=${s.mode} product=${productId || "-"} status=${s.payment_status}`); return json({ received: true, ignored: "not a paid shop purchase" }); }
  /* Käuferdaten aus der Stripe-Sitzung (customer_details), nicht aus Formularfeldern */
  const email = normEmail(s.customer_details?.email || s.customer_email || "");
  if (!email) { await markEvent(event.id); await sendStaffAlert(`Shop-Verkauf ohne E-Mail: ${product.name}`, [`Stripe-Sitzung ${s.id}, Betrag ${(s.amount_total || 0) / 100} €`, `Bitte in Stripe nachsehen, wer gezahlt hat.`]).catch(() => false); return json({ received: true, ignored: "no email" }); }
  const name = String(s.customer_details?.name || "").trim(); const [firstName, ...rest] = name.split(/\s+/);
  const today = berlinDate(new Date()); const validUntil = addDays(today, product.validDays);
  const t: TicketAccount = (await getTicket(email)) || { email, firstName: firstName || "", lastName: rest.join(" "), phone: "", credits: 0, ptCredits: 0, validUntil: null, purchases: [], updatedAt: "" };
  t.firstName ||= firstName || ""; t.lastName ||= rest.join(" "); t.phone = s.customer_details?.phone || t.phone; t.stripeCustomerId = s.customer || t.stripeCustomerId;
  t.credits += product.credits; t.ptCredits += product.pt;
  t.validUntil = !t.validUntil || t.validUntil < validUntil ? validUntil : t.validUntil;
  t.purchases.push({ product: md.product_id, sessionId: s.id, credits: product.credits + product.pt, at: new Date().toISOString() });
  t.updatedAt = new Date().toISOString();
  await saveTicket(t); await markEvent(event.id);
  const mails = await sendShopMails({ productId, productName: product.name, amount: (s.amount_total ?? product.amount) / 100, name, email, phone: String(s.customer_details?.phone || ""), sessionId: s.id, credits: t.credits, ptCredits: t.ptCredits, validUntil: t.validUntil }).catch(e => { console.log("shop mail error", String(e)); return { staff: false, customer: false }; });
  console.log(`stripe-webhook shop ${productId} ${email} mail staff=${mails.staff} customer=${mails.customer}`);
  return json({ received: true, email, credits: t.credits, ptCredits: t.ptCredits, validUntil: t.validUntil, mails });
};
export const config: Config = { path: "/api/stripe/webhook" };
