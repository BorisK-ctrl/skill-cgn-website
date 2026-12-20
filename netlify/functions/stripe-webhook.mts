/* POST /api/stripe/webhook → checkout.session.completed, checkout.session.async_payment_succeeded und _failed (Lastschrift), invoice.paid,
   invoice.payment_failed, customer.subscription.deleted.
   Lastschrift (SEPA, im Stripe-Konto für Payment Links an): Beim Abschluss (completed) ist payment_status noch "unpaid", jeder Zweig übergeht
   die Sitzung. Verbucht wird erst bei async_payment_succeeded (dieselbe Sitzung, jetzt "paid"), über dieselben Zweige wie ein Kartenkauf.
   Scheitert die Lastschrift (async_payment_failed), geht eine Info ans Team: Der Kunde hat die Dankeseite gesehen, bekommt aber nichts.
   Beide Ereignisse müssen im Stripe-Webhook (Dashboard, Endpunkt skill-studios.com) abonniert sein (seit 20.12.2026).
   1. Shop (metadata.purchase_type = shop): Ticket-Guthaben je E-Mail anlegen oder aufstocken.
   2. Membership per Karte (mode = subscription, client_reference_id = Checkout-Token): Magicline-Vertrag für den Interessenten
      anlegen (Zahlart BANK_TRANSFER, Stripe zieht das Abo ein). Keine Meldung an Meta von hier: Dafür fehlt die Cookie-Wahl beim Abschluss
      (lib/membership.ts). Ebenso beim Gutschein (handleGift), den meldet die Dankeseite mit ihrer Wahl (gift.mts, /api/gift/purchase).
   3. Black Month (metadata.campaign blackmonth_2026 oder Payment Link plink_1UX2n6HMQZbugHGZViuXdvsC): Interessent, Mail 1, Info an Boris, keine Meldung an Meta.
   Signaturprüfung mit STRIPE_WEBHOOK_SECRET (Netlify-Umgebungsvariable). Lokaler Test: scripts/test-blackmonth-webhook.mjs. */
import type { Config } from "@netlify/functions";
import { createHmac, timingSafeEqual } from "node:crypto";
import { json, normEmail, validEmail, addDays, berlinDate } from "./lib/util";
import { challengeAccess, isChallengeSession, sessionWave } from "./lib/challenge";
import { wave as waveOf } from "../../src/config/challenge";
import { TECHNOGYM_APP } from "./lib/onboarding-mail";
import { getTicket, saveTicket, seenEvent, markEvent } from "./lib/store";
import { getChallengeBuyer, saveChallengeBuyer } from "./lib/store";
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
  /* Einzeltermin seit 29.11.2026 (Boris): 45 Minuten, 110 €, neuer Link plink_1UhCfGHMQZbugHGZ51ysgiCu mit metadata.product_id pt-single.
     Ein Kauf über den alten 120-€-Link trägt dieselbe product_id und wird ebenso erkannt; der Betrag dient nur als Rückfall ohne Metadaten. */
  "pt-single": { name: "Personal Training Einzeltermin", credits: 0, pt: 1, validDays: 60, link: "plink_1UhCfGHMQZbugHGZ51ysgiCu", amount: 11000 },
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
const escHtml = (t: string) => String(t || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
async function handleChallenge(s: any) {
  const email = normEmail(s.customer_details?.email || s.customer_email || "");
  const name = String(s.customer_details?.name || "").trim(); const first = name.split(/\s+/)[0] || "";
  const phone = String(s.customer_details?.phone || ""); const amount = ((s.amount_total ?? 29000) / 100).toLocaleString("de-DE", { minimumFractionDigits: 2 }) + " €";
  const p = (t: string) => `<p style="margin:0 0 12px;line-height:1.6">${t}</p>`;
  const total = s.amount_total ?? 29000;
  const vat = (Math.round(total * 19 / 119) / 100).toLocaleString("de-DE", { minimumFractionDigits: 2 }) + " €";
  const paidOn = berlinDate(new Date()).split("-").reverse().join(".");
  const receiptRef = String(typeof s.payment_intent === "string" ? s.payment_intent : s.payment_intent?.id || s.id).slice(-12).toUpperCase();
  /* Welle aus dem Zahlungslink (Start 02.01. oder 16.01.), alle Termine in Mail und Meldung kommen aus src/config/challenge.ts */
  const W = waveOf(sessionWave(s));
  const CHALLENGE_PDF = "https://skill-studios.com" + W.pdf;
  const hub = email && challengeAccess.configured() ? challengeAccess.hubLink(challengeAccess.token({ name, email, phone, wave: W.id })) : "";
  const body = `<h1 style="font-size:30px;margin:0 0 12px">Du bist dabei${first ? ", " + escHtml(first) : ""}.</h1>`
    + p(`Dein Platz in der Six Week Challenge ist gebucht. Bezahlt: ${amount}. Zeitraum: ${W.range}.`)
    /* Zahlungsbeleg in der Mail: Stripe stellt für diesen Payment Link keine Rechnung aus (Boris 18.12.2026), die Quittung steht hier. */
    + `<div style="border:1px solid #FBFF00;padding:14px 16px;margin:0 0 16px">`
    + p("<strong>Zahlungsbeleg</strong>")
    + p(`Leistung: SKILL Six Week Challenge 2027, ${W.range}<br>Bezahlt am: ${paidOn}<br>Betrag: ${amount}, darin 19 % Umsatzsteuer ${vat}<br>Zahlung über Stripe, Beleg ${escHtml(receiptRef)}${name ? `<br>Zahler: ${escHtml(name)}` : ""}`)
    + `<p style="margin:0;line-height:1.6">Impetus Kraftkonzept UG (haftungsbeschränkt), Turiner Str. 10, 50668 Köln, USt-IdNr. DE369181654</p></div>`
    /* Drei Schritte, überall gleich (Dankeseite, Mail, Hub; Boris 18.12.2026): App, Termin selbst wählen, Angaben für den Ernährungsplan.
       Der Knopf ist der persönliche Zugang zum Hub, ohne Passwort, gültig bis nach der Siegerehrung. Ohne ONBOARDING_SECRET bleibt der Weg über WhatsApp. */
    + p("<strong>Deine 3 Schritte bis zum Start</strong>")
    + p(`1. <strong>App laden und Profil ausfüllen.</strong> Lade die Technogym App und trag dort Größe, Gewicht und Ziel ein. Dann liegen deine Daten zum Termin schon bei uns: <a href="${TECHNOGYM_APP}" style="color:#FBFF00">App herunterladen</a>`)
    + (hub
      ? p(`2. <strong>Termin für deinen Startscan wählen.</strong> 30 Minuten mit 3D Körperscan und erster Beratung, im Zeitraum ${W.scan1} Du suchst dir die Zeit selbst aus.`)
        + p("3. <strong>Angaben für deinen Ernährungsplan.</strong> Ernährungsweise, Unverträglichkeiten und Alltag, in 2 Minuten erledigt.")
        + `<p style="margin:18px 0 22px"><a href="${hub}" style="display:inline-block;background:#FBFF00;color:#000;font-weight:700;text-transform:uppercase;letter-spacing:1px;padding:16px 22px;text-decoration:none">Zu meinem Challenge Hub</a></p>`
        + p("Der Knopf ist dein persönlicher Zugang, ohne Passwort. Heb diese Mail auf und gib den Link nicht weiter. Im Hub findest du später auch Kurse, Rangliste und Regeln.")
      : p(`2. <strong>Termin für deinen Startscan.</strong> 30 Minuten mit 3D Körperscan und erster Beratung, im Zeitraum ${W.scan1} Schreib uns per WhatsApp, wann du kannst: https://wa.me/4917610877603`)
        + p("3. <strong>Kurse, Rangliste und Regeln</strong> findest du hier: https://skill-studios.com/challenge/hub"))
    + p("<strong>Danach</strong>")
    + p(`Ab ${W.start} zählt jede Einheit im Studio. Halbzeit-Scan vom ${W.scanMid}, Schlussscan vom ${W.scan2}, Siegerehrung am ${W.finaleDate}.`)
    + p(`Der ganze Ablauf mit App und Ernährungsplan hängt als PDF an. Du findest ihn auch hier: ${CHALLENGE_PDF}`)
    + `<h2 style="font-size:20px;margin:28px 0 8px">Teilnahmebedingungen (Stand ${TERMS_VERSION})</h2>`
    + TERMS.map(([t, x]) => p(`<strong>${escHtml(t)}</strong><br>${escHtml(x)}`)).join("")
    + `<h2 style="font-size:20px;margin:28px 0 8px">Widerrufsbelehrung</h2>` + WITHDRAWAL.map(x => p(escHtml(x))).join("")
    + p("Dein SKILL Team");
  /* Ablauf als PDF im Anhang (public/docs, Quelle scripts/pdf/challenge-ablauf.html). Lässt sich die Datei nicht laden, geht die Mail ohne Anhang raus, der Link steht im Text. */
  const pdf = await fetch(CHALLENGE_PDF).then(async r => r.ok ? [{ filename: "Six-Week-Challenge-Dein-Ablauf.pdf", content: Buffer.from(await r.arrayBuffer()).toString("base64") }] : []).catch(() => []);
  const customer = email ? await send(email, "Du bist dabei: Six Week Challenge bei SKILL CGN", wrap(body, "Dein Platz ist gebucht. So geht es weiter."), "info@skill-studios.com", pdf).catch(e => { console.log("challenge mail error", String(e)); return false; }) : false;
  const staff = await sendStaffAlert("Six Week Challenge: neuer Platz bezahlt", [
    `Name: ${escHtml(name) || "-"}`, `E-Mail: ${escHtml(email) || "-"}`, `Telefon: ${escHtml(phone) || "-"}`, `Bezahlt: ${amount}`, `Stripe: ${escHtml(s.id)}`, `Welle ${W.id}: ${W.range}`,
    W.id === 1 ? "To-do 1: In Mywellness dem Kontakt das Produkt SKILL SIX WEEK CHALLENGE 2027 zuweisen (als bezahlt). Dann landet er automatisch in der Gruppe und in der Challenge. Stripe meldet den Kauf nicht an Mywellness, ohne diesen Schritt fehlt er im Ranking." : `To-do 1: In Mywellness den Kontakt in die Gruppe ${W.group} setzen (NICHT in die Gruppe der ersten Welle). Nur diese Gruppe nimmt an der Challenge mit Start ${W.short} teil. Stripe meldet den Kauf nicht an Mywellness, ohne diesen Schritt fehlt er im Ranking.`,
    `Pflicht beim Startscan: Sensor koppeln und in Mywellness prüfen, dass der Kontakt in der Gruppe ${W.group} steht und in der Challenge als Teilnehmer erscheint.`,
    hub ? `To-do 2: Der Käufer wählt seinen Startscan selbst im Hub (${W.scan1}). Du bekommst eine eigene Mail, sobald er gebucht hat. Hat er kurz vor dem Fenster nicht gebucht, bitte nachfassen.` : `To-do 2: Termin für den Startscan ausmachen (${W.scan1}).`,
    hub ? "Die Angaben für den Ernährungsplan kommen ebenfalls per Mail, sobald er sie im Hub einträgt." : "",
    `To-do 3: Halbzeit-Scan mit Gespräch einplanen (${W.scanMid}).`,
    `Persönlicher Zugang zum Hub: ${hub ? "in der Bestätigung" : "NICHT ausgestellt (ONBOARDING_SECRET fehlt)"}`,
    `Bestätigung an den Käufer: ${customer ? `gesendet, ${pdf.length ? "mit" : "OHNE"} PDF zum Ablauf` : "NICHT gesendet, bitte von Hand schicken"}`,
  ].filter(Boolean)).catch(e => { console.log("challenge staff error", String(e)); return false; });
  /* Für die Erinnerungen (challenge-erinnerung.mts). Ein zweiter Kauf derselben Person behält den ersten Eintrag mit seinen Vermerken. */
  if (email && !(await getChallengeBuyer(email).catch(() => null))) await saveChallengeBuyer({ email, name, ...(phone ? { phone } : {}), sessionId: String(s.id), paidAt: new Date().toISOString(), ...(W.id === 2 ? { wave: 2 as const } : {}) }).catch(e => console.log("challenge buyer save", String(e)));
  console.log(`stripe-webhook challenge ${s.id} ${email} customer=${!!customer} staff=${!!staff}`);
  return { sessionId: s.id, customer: !!customer, staff: !!staff };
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
  /* Lastschrift gescheitert: nichts verbuchen, Team informieren (nur Sitzung, Betrag und E-Mail, kein Freitext aus der Sitzung in die Mail) */
  if (event.type === "checkout.session.async_payment_failed") {
    const f = event.data.object || {}; const who = normEmail(f.customer_details?.email || f.customer_email || "");
    await sendStaffAlert("Lastschrift fehlgeschlagen", [`Stripe-Sitzung ${String(f.id || "").replace(/[^\w-]/g, "")}, Betrag ${(Number(f.amount_total) || 0) / 100} €`,
      `Käufer: ${validEmail(who) ? who : "E-Mail fehlt"}`, "Die Zahlung ist nicht eingegangen, es wurde nichts gutgeschrieben oder freigeschaltet. Bitte den Käufer kontaktieren."]).catch(() => false);
    await markEvent(event.id); console.log(`stripe-webhook Lastschrift fehlgeschlagen ${f.id}`);
    return json({ received: true, asyncFailed: true });
  }
  const s = event.data.object; const md = s.metadata || {};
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
     Teilnahmebedingungen und Widerrufsbelehrung an den Käufer (dauerhafter Datenträger), Auftrag ans Team. Keine Meldung an Meta. */
  if (isChallengeSession(s)) {
    if (s.payment_status !== "paid") { await markEvent(event.id); return json({ received: true, ignored: "challenge not paid" }); }
    const m = await handleChallenge(s); await markEvent(event.id);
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
