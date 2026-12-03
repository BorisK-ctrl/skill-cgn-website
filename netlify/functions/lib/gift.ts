/* Weihnachtsgutschein: Code, Gutschein-Block für Mails, Mails an Käufer, Beschenkten und Team.
   Texte im Stil des Studios, keine Gedankenstriche, nur geprüfte Angaben aus src/lib/weihnachten.ts. */
import { GIFT, GIFT_TIERS } from "../../../src/lib/weihnachten";
import type { GiftRecord } from "./store";
import { send, wrap, F_DISPLAY, F_MONO } from "./notify";
import { SITE, STAFF_EMAIL } from "./util";

const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function newGiftCode(): string {
  const b = crypto.getRandomValues(new Uint8Array(8)); let s = "";
  for (const x of b) s += ALPHA[x % ALPHA.length];
  return `SKILL-${s.slice(0, 4)}-${s.slice(4)}`;
}
export const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const nl2br = (s: string) => esc(s).replace(/\n/g, "<br>");
const fmtDay = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;
export const giftUrl = (g: GiftRecord) => `${SITE}/gutschein/${g.code}`;
export const redeemUrl = (g: GiftRecord) => `${SITE}/einloesen?code=${g.code}`;
const WA = "https://wa.me/4917610877603";

/** Der Gutschein selbst, als Block für alle Mails (Tabellen, damit Gmail und Outlook ihn gleich zeigen). */
export function voucherBlock(g: GiftRecord): string {
  const t = GIFT_TIERS[g.tier];
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0;background:#2A3133;border-top:4px solid #FBFF00">
<tr><td style="padding:22px 24px 6px;font-family:${F_MONO};font-size:11px;letter-spacing:2px;color:#FBFF00;text-transform:uppercase">Weihnachtsgutschein · ${t.price} €</td></tr>
<tr><td style="padding:0 24px;font-family:${F_DISPLAY};font-size:40px;line-height:1;color:#fff;text-transform:uppercase">${esc(t.title)}</td></tr>
<tr><td style="padding:14px 24px 0;font-size:16px;color:#fff">Für <strong>${esc(g.recipientName)}</strong></td></tr>
${g.dedication ? `<tr><td style="padding:10px 24px 0;font-size:16px;line-height:1.5;color:#fff;font-style:italic">„${nl2br(g.dedication)}“</td></tr>` : ""}
<tr><td style="padding:10px 24px 0;font-size:15px;color:#cfd4d6">Von ${esc(g.fromName)}</td></tr>
<tr><td style="padding:18px 24px 0;font-family:${F_MONO};font-size:22px;letter-spacing:2px;color:#FBFF00">${esc(g.code)}</td></tr>
<tr><td style="padding:6px 24px 22px;font-size:13px;line-height:1.5;color:#cfd4d6">Einlösen auf <a href="${redeemUrl(g)}" style="color:#FBFF00">skill-studios.com/einloesen</a>. Gültig ${GIFT.validity}.</td></tr>
</table>`;
}
const howTo = (g: GiftRecord) => {
  const t = GIFT_TIERS[g.tier];
  return `<p><strong>So geht es los</strong></p>
<p>1. Code auf <a href="${redeemUrl(g)}" style="color:#FBFF00">skill-studios.com/einloesen</a> eingeben.</p>
<p>2. Termin für den 3D Körperscan wählen. Danach geht es direkt in die erste Class.</p>
<p>3. Weitere Kurse buchst du selbst in der App. Drin ist: ${esc(t.afterRedeem)}.</p>`;
};

export async function sendGiftBuyer(g: GiftRecord): Promise<boolean> {
  if (!g.buyerEmail) return false;
  const first = (g.buyerName || "").split(/\s+/)[0];
  const delivery = g.delivery === "recipient"
    ? `<p>Wir schicken den Gutschein ${g.sendDate ? `am <strong>${fmtDay(g.sendDate)} um 8 Uhr</strong>` : "<strong>jetzt gleich</strong>"} an ${esc(g.recipientEmail)}. Du bekommst eine Mail, sobald ${esc(g.recipientName)} ihn einlöst.</p>`
    : g.delivery === "theke"
      ? `<p>Deine gedruckte Karte liegt ab dem nächsten Öffnungstag im Umschlag an der Theke in der Herzogstraße 16-20 für dich bereit. ${GIFT.closedText}</p>`
      : `<p>Zum Ausdrucken oder als PDF: <a href="${giftUrl(g)}" style="color:#FBFF00">Gutschein öffnen</a>. Du bekommst eine Mail, sobald ${esc(g.recipientName)} ihn einlöst.</p>`;
  return send(g.buyerEmail, `Dein Weihnachtsgutschein für ${g.recipientName}`, wrap(`<h1 style="font-size:30px;margin:0 0 10px">Danke${first ? `, ${esc(first)}` : ""}.</h1>
<p>Dein Geschenk ist bezahlt und fertig.</p>${voucherBlock(g)}${delivery}
<p style="color:#9aa3a6;font-size:12px;margin-top:20px">Die Rechnung kommt separat von Stripe. Fragen? <a href="${WA}" style="color:#FBFF00">WhatsApp +49 176 10877603</a></p>`, `Dein Gutschein für ${esc(g.recipientName)} ist fertig.`), STAFF_EMAIL);
}

export async function sendGiftRecipient(g: GiftRecord): Promise<boolean> {
  if (!g.recipientEmail) return false;
  return send(g.recipientEmail, `${g.fromName} schenkt dir Training bei SKILL CGN`, wrap(`<h1 style="font-size:30px;margin:0 0 10px">Frohe Weihnachten, ${esc(g.recipientName)}.</h1>
<p>${esc(g.fromName)} hat dir etwas geschenkt.</p>${voucherBlock(g)}${howTo(g)}
<p>Zum Ausdrucken: <a href="${giftUrl(g)}" style="color:#FBFF00">Gutschein öffnen</a>. Wir freuen uns auf dich.</p>
<p>Boris und das Team von SKILL CGN</p>`, `${esc(g.fromName)} schenkt dir Training.`), STAFF_EMAIL);
}

export async function sendGiftStaff(g: GiftRecord): Promise<boolean> {
  const t = GIFT_TIERS[g.tier];
  const todo = g.delivery === "theke" ? "Karte drucken (Link unten), in einen Umschlag, an der Theke bereitlegen." : g.delivery === "recipient" ? `Versand an den Beschenkten ${g.sendDate ? `am ${fmtDay(g.sendDate)} um 8 Uhr` : "sofort"}, automatisch.` : "Käufer druckt selbst. Nichts zu tun.";
  return send(STAFF_EMAIL, `Gutschein verkauft: ${t.price} € für ${g.recipientName} (${g.code})`, wrap(`<h1 style="font-size:24px;margin:0 0 12px">Gutschein verkauft</h1>
<p><strong>${esc(t.title)}</strong>, ${t.price} €, Code <span style="font-family:monospace">${esc(g.code)}</span></p>
<p>Käufer: ${esc(g.buyerName || "?")}, ${esc(g.buyerEmail || "?")}, ${esc(g.buyerPhone || "")}</p>
<p>Für: ${esc(g.recipientName)}${g.recipientEmail ? `, ${esc(g.recipientEmail)}` : ""}. Von: ${esc(g.fromName)}</p>
<p>Zustellung: ${todo}</p>
<p><a href="${giftUrl(g)}" style="color:#FBFF00">Gutschein ansehen und drucken</a> · Stripe ${esc(g.sessionId || "")}</p>`));
}

export async function sendGiftRedeemed(g: GiftRecord): Promise<{ buyer: boolean; staff: boolean; recipient: boolean }> {
  const t = GIFT_TIERS[g.tier]; const r = g.redeemer!;
  const recipient = await send(r.email, "Dein Gutschein ist eingelöst", wrap(`<h1 style="font-size:30px;margin:0 0 10px">Du bist drin, ${esc(r.firstName)}.</h1>
<p>Dein Gutschein <strong>${esc(t.title)}</strong> ist eingelöst. Nächster Schritt ist dein Termin für den 3D Körperscan, 30 Minuten vor deiner ersten Class.</p>
<p><a href="${SITE}/probetraining?gutschein=${encodeURIComponent(g.code)}" style="display:inline-block;background:#FBFF00;color:#000;padding:14px 22px;font-weight:700;text-decoration:none;text-transform:uppercase;letter-spacing:1px">Termin wählen</a></p>
<p>Lieber schreiben? <a href="${WA}" style="color:#FBFF00">WhatsApp +49 176 10877603</a></p>
<p>Bring Sportkleidung und saubere Trainingsschuhe mit. Handtuch und Getränke bekommst du bei uns.</p>
<p>Boris und das Team von SKILL CGN</p>`, "Dein Gutschein ist eingelöst."), STAFF_EMAIL);
  const staff = await send(STAFF_EMAIL, `Gutschein eingelöst: ${r.firstName} ${r.lastName} (${g.code})`, wrap(`<h1 style="font-size:24px;margin:0 0 12px">Gutschein eingelöst</h1>
<p><strong>${esc(r.firstName)} ${esc(r.lastName)}</strong><br>${esc(r.email)}<br>${esc(r.phone)}</p>
<p>${esc(t.title)}, ${t.price} €, Code <span style="font-family:monospace">${esc(g.code)}</span>, geschenkt von ${esc(g.fromName)}${g.buyerEmail ? ` (${esc(g.buyerEmail)})` : ""}</p>
<p><strong>Zu tun:</strong> ${esc(t.staffTodo)}. Scan-Termin bestätigen, falls er nicht selbst bucht: innerhalb von 24 Stunden per WhatsApp melden.</p>
<p>Magicline: ${g.magicline ? `Interessent ${esc(g.magicline)}` : "Interessent bitte von Hand anlegen"}</p>`));
  let buyer = false;
  if (g.buyerEmail) buyer = await send(g.buyerEmail, `Dein Geschenk ist angekommen`, wrap(`<h1 style="font-size:30px;margin:0 0 10px">Angekommen.</h1>
<p>${esc(g.recipientName)} hat deinen Gutschein <strong>${esc(t.title)}</strong> gerade eingelöst. Wir kümmern uns jetzt um den Start.</p>
<p>Danke, dass du Training verschenkst.</p><p>Boris und das Team von SKILL CGN</p>`, "Dein Gutschein wurde eingelöst."));
  return { buyer, staff, recipient };
}
