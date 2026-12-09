/* Weihnachtsgutschein (src/lib/weihnachten.ts)
   POST /api/gift/checkout { tier, recipientName, dedication, fromName, delivery, recipientEmail?, sendDate?, utm? } → { url } (Stripe Checkout)
   GET  /api/gift/voucher?code=SKILL-XXXX-XXXX → Gutscheindaten, nur bezahlte oder eingelöste Gutscheine (eingelöst: ohne Namen und Widmung)
   POST /api/gift/redeem { code, firstName, lastName, email, phone } → Gutschein eingelöst, Interessent in Magicline, Mails, weiter auf /probetraining
   POST /api/gift/purchase { code, session, consent } → { ok }: Dankeseite bestätigt den bezahlten Kauf mit der Cookie-Wahl in diesem Moment,
     erst dann geht er serverseitig an Meta (purchase unten)
   Verkauf nur 7.12.2026 bis 24.12.2026, 12 Uhr. GIFT_OPEN=1 (Netlify, nur Deploy-Vorschau) öffnet den Verkauf zum Testen.
   Zahlung und Gutscheinversand: stripe-webhook.mts (metadata.purchase_type = gift). Bremse gegen Durchprobieren von Codes. */
import type { Config } from "@netlify/functions";
import { json, normEmail, strictEmail, clientKey, SITE, berlinDate, addDays } from "./lib/util";
import { allowHit, getGift, saveGift, patchGift, acquireLock, releaseLock, type GiftRecord } from "./lib/store";
import { sendPurchase, capiConfigured } from "./lib/meta-capi";
import { stripe, stripeConfigured } from "./lib/stripe";
import { createLeadServer } from "./lib/connect";
import { newGiftCode, sendGiftRedeemed } from "./lib/gift";
import { GIFT, GIFT_TIERS, GIFT_ON_SALE, cleanGiftText, giftSaleState, normGiftCode, thekeOpen, type GiftTier } from "../../src/lib/weihnachten";

/* Gutscheindaten für /weihnachten/danke, /gutschein/:code und /einloesen. Der Code öffnet sie und stand auf diesen Seiten in der Adresse.
   Bis zum Einlösen brauchen Käufer und Beschenkte Namen und Widmung (Dankeseite, Druck, Einlöseseite), danach keine Seite mehr: ein
   eingelöster Gutschein nennt nur noch Angebot und Stand, ohne Namen, Widmung und Versandtag. Einlösbar bleibt jeder bezahlte Code wie bisher. */
const pub = (g: GiftRecord) => {
  const base = { code: g.code, tier: g.tier, price: GIFT_TIERS[g.tier].price, title: GIFT_TIERS[g.tier].title, status: g.status, delivery: g.delivery };
  return g.status === "redeemed" ? { ...base, recipientName: "", dedication: "", fromName: "", sendDate: null }
    : { ...base, recipientName: g.recipientName, dedication: g.dedication, fromName: g.fromName, sendDate: g.sendDate || null };
};

async function checkout(req: Request) {
  if (giftSaleState() !== "open" && process.env.GIFT_OPEN !== "1") return json({ error: giftSaleState() === "before" ? "Der Verkauf startet am 7.12." : "Der Verkauf ist beendet." }, 409);
  if (!stripeConfigured()) return json({ error: "Zahlung gerade nicht verfügbar" }, 503);
  if (!(await allowHit("gift-checkout/" + clientKey(req), 30, 3600000).catch(() => true))) return json({ error: "Zu viele Versuche. Bitte später noch einmal." }, 429);
  let b: any; try { b = await req.json(); } catch { return json({ error: "Ungültige Anfrage" }, 400); }
  const tier = String(b.tier) as GiftTier; if (!GIFT_TIERS[tier] || !GIFT_ON_SALE.includes(tier)) return json({ error: "Gutschein wählen" }, 400);
  const recipientName = cleanGiftText(b.recipientName, GIFT.nameMax), fromName = cleanGiftText(b.fromName, GIFT.nameMax);
  const dedication = cleanGiftText(b.dedication, GIFT.dedicationMax);
  if (!recipientName) return json({ error: "Für wen ist der Gutschein?", field: "recipientName" }, 400);
  if (!fromName) return json({ error: "Von wem ist der Gutschein?", field: "fromName" }, 400);
  const delivery = ["self", "recipient", "theke"].includes(b.delivery) ? b.delivery as GiftRecord["delivery"] : "self";
  if (delivery === "theke" && !thekeOpen()) return json({ error: "Karten an der Theke gibt es nur bis 22.12. Bitte per Mail zustellen lassen.", field: "delivery" }, 400);
  let recipientEmail: string | undefined, sendDate: string | undefined;
  if (delivery === "recipient") {
    recipientEmail = normEmail(String(b.recipientEmail || ""));
    if (!strictEmail(recipientEmail)) return json({ error: "E-Mail-Adresse des Beschenkten prüfen", field: "recipientEmail" }, 400);
    const today = berlinDate(new Date());
    if (b.sendDate && /^\d{4}-\d{2}-\d{2}$/.test(b.sendDate) && b.sendDate > today) {
      if (b.sendDate > addDays(today, 60)) return json({ error: "Versand höchstens 60 Tage im Voraus", field: "sendDate" }, 400);
      sendDate = b.sendDate;
    }
  }
  let code = newGiftCode(); for (let i = 0; i < 3 && await getGift(code); i++) code = newGiftCode();
  const t = GIFT_TIERS[tier];
  const g: GiftRecord = { code, tier, amount: t.price, recipientName, dedication, fromName, delivery, recipientEmail, sendDate, status: "pending", createdAt: new Date().toISOString(), utm: String(b.utm || "").slice(0, 200) || undefined,
    /* Kauf am Studio-iPad (src/lib/studio.ts): Die gespeicherte Cookie-Wahl des Geräts gilt nicht für den Käufer, also wie abgelehnt */
    studio: b.studio === true || undefined, cookieConsent: b.studio === true ? "denied" : b.cookies === "accepted" || b.cookies === "denied" ? b.cookies : undefined };
  const s = await stripe("POST", "/checkout/sessions", {
    mode: "payment", locale: "de", "payment_method_types": ["card"], phone_number_collection: { enabled: true }, invoice_creation: { enabled: true },
    line_items: [{ quantity: 1, price_data: { currency: "eur", unit_amount: t.cents, product_data: { name: `Weihnachtsgutschein SKILL CGN: ${t.title}`, description: `Gutschein ${code} für ${recipientName}. Gültig ${GIFT.validity}.` } } }],
    success_url: `${SITE}/weihnachten/danke?code=${code}&session_id={CHECKOUT_SESSION_ID}`, cancel_url: `${SITE}/weihnachten?abbruch=1`,
    client_reference_id: code, metadata: { purchase_type: "gift", gift_code: code, tier }, payment_intent_data: { description: `Weihnachtsgutschein ${code}`, metadata: { purchase_type: "gift", gift_code: code } },
  });
  if (!s.ok || !s.data.url) { console.log("gift checkout", s.status, JSON.stringify(s.data).slice(0, 300)); return json({ error: "Zahlung konnte nicht gestartet werden" }, 502); }
  g.sessionId = s.data.id; await saveGift(g);
  console.log(`gift checkout ${code} ${tier} ${delivery}`);
  return json({ ok: true, url: s.data.url, code });
}

async function voucher(req: Request) {
  if (!(await allowHit("gift-voucher/" + clientKey(req), 120, 3600000).catch(() => true))) return json({ error: "Zu viele Abrufe. Bitte später noch einmal." }, 429);
  const code = normGiftCode(new URL(req.url).searchParams.get("code") || "");
  if (!code) return json({ error: "Code prüfen" }, 400);
  const g = await getGift(code);
  if (!g) return json({ error: "Diesen Code kennen wir nicht. Bitte prüfen." }, 404);
  if (g.status === "pending") return json({ pending: true, error: "Die Zahlung ist noch nicht bestätigt." }, 202);
  return json(pub(g), 200, { "Cache-Control": "no-store" });
}

async function redeem(req: Request) {
  if (!(await allowHit("gift-redeem/" + clientKey(req), 20, 3600000).catch(() => true))) return json({ error: "Zu viele Versuche. Bitte später noch einmal." }, 429);
  let b: any; try { b = await req.json(); } catch { return json({ error: "Ungültige Anfrage" }, 400); }
  const code = normGiftCode(b.code); if (!code) return json({ error: "Code prüfen", field: "code" }, 400);
  const firstName = cleanGiftText(b.firstName, 60), lastName = cleanGiftText(b.lastName, 60), email = normEmail(String(b.email || "")), phone = String(b.phone || "").trim().slice(0, 40);
  if (!firstName || !lastName) return json({ error: "Vor- und Nachnamen eintragen", field: "name" }, 400);
  if (!strictEmail(email)) return json({ error: "E-Mail-Adresse prüfen", field: "email" }, 400);
  if (phone.replace(/\D/g, "").length < 8) return json({ error: "Handynummer prüfen", field: "phone" }, 400);
  if (b.consent !== true) return json({ error: "Bitte AGB und Datenschutz bestätigen", field: "consent" }, 400);
  const lock = await acquireLock("gift-redeem/" + code, 60000).catch(() => null);
  if (!lock) return json({ error: "Dieser Gutschein wird gerade eingelöst. Bitte kurz warten." }, 409);
  try { return await redeemLocked(code, firstName, lastName, email, phone); } finally { await releaseLock("gift-redeem/" + code, lock).catch(() => {}); }
}
async function redeemLocked(code: string, firstName: string, lastName: string, email: string, phone: string) {
  const g = await getGift(code);
  if (!g) return json({ error: "Diesen Code kennen wir nicht. Bitte prüfen.", field: "code" }, 404);
  if (g.status === "pending") return json({ error: "Die Zahlung für diesen Gutschein ist noch nicht bestätigt." }, 409);
  if (g.status === "redeemed") return json({ error: "Dieser Gutschein ist schon eingelöst. Melde dich bei uns, wenn das nicht stimmt.", redeemed: true }, 409);
  g.status = "redeemed"; g.redeemedAt = new Date().toISOString(); g.redeemer = { firstName, lastName, email, phone };
  await saveGift(g);
  try {
    const lead = await createLeadServer({ firstname: firstName, lastname: lastName, email, phone, notes: `Weihnachtsgutschein ${GIFT_TIERS[g.tier].price} € (${GIFT_TIERS[g.tier].title}) eingelöst, Code ${g.code}, geschenkt von ${g.fromName}` });
    g.magicline = lead.customerNumber || null;
  } catch (e) { g.magicline = null; console.log("gift redeem lead error", String(e)); }
  const m = await sendGiftRedeemed(g).catch(e => { console.log("gift redeem mail error", String(e)); return { buyer: false, staff: false, recipient: false }; });
  const now = new Date().toISOString();
  g.mails = { ...(g.mails || {}), redeemedBuyer: m.buyer ? now : "failed", redeemedStaff: m.staff ? now : "failed", redeemedRecipient: m.recipient ? now : "failed" };
  await saveGift(g);
  console.log(`gift redeemed ${g.code} magicline=${g.magicline || "-"} mails=${JSON.stringify(m)}`);
  /* Weiter zur Terminwahl ohne Code in der Adresse (die Seite liest ihn nicht) */
  return json({ ok: true, ...pub(g), next: "/probetraining" });
}

/* Kauf an Meta (Conversions API), höchstens einmal je Gutschein. Der Webhook meldet nichts (stripe-webhook.mts handleGift): Zwischen Bestellen
   und Zahlung kann die Zustimmung widerrufen sein. Gemeldet wird nur auf diese Bestätigung der Dankeseite (src/pages/WeihnachtenDanke.tsx) hin,
   wenn die Cookie-Wahl jetzt (consent) und beim Bestellen (cookieConsent) "accepted" ist, nie bei einem Kauf am Studio-iPad, nur mit der
   Stripe-Sitzung des Gutscheins (steht nur in der Rückkehr-Adresse von Stripe) und nur bis 24 Stunden nach der Zahlung. Antwort ohne Angaben
   zum Gutschein. Unter der Sperre der Einlösung prüfen und vormerken ("wird gemeldet"), gemeldet wird danach ohne Sperre: Nur wer vormerkt,
   meldet, ein zweiter Aufruf findet die Vormerkung. Ist die Sperre nach etwa 2,5 s nicht frei oder der Sperren-Speicher gestört: nichts, 409. */
const GIFT_CAPI_CLAIM = "wird gemeldet";
const reportable = (g: GiftRecord, session: string) => !!g.sessionId && g.sessionId === session && g.status !== "pending" && !!g.paidAt
  && Date.now() - Date.parse(g.paidAt) < 24 * 3600000 && !g.studio && g.cookieConsent === "accepted" && !!g.buyerEmail
  && !g.capi?.sent && g.capi?.note !== GIFT_CAPI_CLAIM;
async function purchase(req: Request) {
  if (!(await allowHit("gift-purchase/" + clientKey(req), 20, 3600000).catch(() => true))) return json({ error: "Zu viele Versuche. Bitte später noch einmal." }, 429);
  let b: any; try { b = await req.json(); } catch { return json({ error: "Ungültige Anfrage" }, 400); }
  const code = normGiftCode(b.code), session = String(b.session || "");
  if (!code || !/^cs_[A-Za-z0-9_]{8,200}$/.test(session)) return json({ error: "Ungültige Anfrage" }, 400);
  /* Ohne Zustimmung jetzt: nichts nachsehen, nichts vermerken */
  if (b.consent !== "accepted" || !capiConfigured()) return json({ ok: true });
  const key = "gift-redeem/" + code, until = Date.now() + 2500; let lock: string | null = null;
  for (;;) {
    lock = await acquireLock(key, 60000).catch(() => null);
    if (lock || Date.now() + 400 > until) break;
    await new Promise(r => setTimeout(r, 400));
  }
  if (!lock) return json({ ok: false, retry: true }, 409);
  let g: GiftRecord | null = null;
  try {
    const cur = await getGift(code);
    if (cur && reportable(cur, session)) {
      let claimed = false;
      const saved = await patchGift(code, x => { claimed = reportable(x, session); if (claimed) x.capi = { at: new Date().toISOString(), sent: false, note: GIFT_CAPI_CLAIM }; });
      if (saved && claimed) g = cur;
    }
  } finally { await releaseLock(key, lock).catch(() => {}); }
  if (!g) return json({ ok: true });
  const [firstName, ...rest] = (g.buyerName || "").split(/\s+/);
  let capi: NonNullable<GiftRecord["capi"]>;
  try {
    const res = await sendPurchase({ eventId: g.sessionId!, value: g.amount, contentName: "Weihnachtsgutschein", sourceUrl: `${SITE}/weihnachten/danke`, email: g.buyerEmail || "", phone: g.buyerPhone || "", firstName: firstName || "", lastName: rest.join(" "), userAgent: "stripe-server" });
    capi = { at: new Date().toISOString(), sent: res.sent, note: res.skipped || res.body?.slice(0, 120) };
  } catch (e) { capi = { at: new Date().toISOString(), sent: false, note: String(e).slice(0, 120) }; }
  /* Ergebnis ohne Sperre, aber nie über eine Änderung hinweg (patchGift). Eine Einlösung in diesen Sekunden speichert am Ende ihren ganzen
     Datensatz: Dann bleibt die Vormerkung stehen, gemeldet wird trotzdem nie ein zweites Mal. */
  if (!await patchGift(g.code, x => { x.capi = capi; })) console.log("gift purchase nicht gespeichert", g.code);
  console.log(`gift purchase ${g.code} capi=${capi.sent ? "gesendet" : capi.note || "nicht gesendet"}`);
  return json({ ok: true });
}

export default async (req: Request) => {
  const p = new URL(req.url).pathname;
  if (p.endsWith("/checkout") && req.method === "POST") return checkout(req);
  if (p.endsWith("/redeem") && req.method === "POST") return redeem(req);
  if (p.endsWith("/purchase") && req.method === "POST") return purchase(req);
  if (p.endsWith("/voucher") && req.method === "GET") return voucher(req);
  return json({ error: "Not found" }, 404);
};
export const config: Config = { path: ["/api/gift/checkout", "/api/gift/voucher", "/api/gift/redeem", "/api/gift/purchase"] };
