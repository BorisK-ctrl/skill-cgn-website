/* POST /api/challenge/link { email } → schickt den persönlichen Hub-Link noch einmal an die Kaufadresse (Boris 18.12.2026: "Was ist, wenn ich
   den Link verliere"). Die Antwort ist immer dieselbe, ob die Adresse gekauft hat oder nicht, damit niemand die Käuferliste abfragen kann.
   Der Link geht nur an die Adresse aus dem Kauf (lib/store.ts ChallengeBuyer), nie an eine andere. Je Adresse höchstens 3 Mails in 24 Stunden,
   je Anschluss 10 Anfragen in der Stunde. Ohne ONBOARDING_SECRET: available false, die Seite zeigt dann WhatsApp. */
import type { Config } from "@netlify/functions";
import { json, clientKey, normEmail } from "./lib/util";
import { allowHit, getChallengeBuyer } from "./lib/store";
import { challengeAccess } from "./lib/challenge";
import { send, wrap } from "./lib/notify";

const escHtml = (t: string) => String(t || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const linkMail = (name: string, hub: string) => wrap(
  `<p style="margin:0 0 12px;line-height:1.6">Hi ${escHtml(name.split(" ")[0] || "") || "du"},</p>`
  + `<p style="margin:0 0 12px;line-height:1.6">hier ist dein persönlicher Zugang zum Challenge Hub. Dort wählst du deinen Startscan und trägst deine Angaben für den Ernährungsplan ein.</p>`
  + `<p style="margin:18px 0 22px"><a href="${hub}" style="display:inline-block;background:#FBFF00;color:#000;font-weight:700;text-transform:uppercase;letter-spacing:1px;padding:16px 22px;text-decoration:none">Zu meinem Challenge Hub</a></p>`
  + `<p style="margin:0 0 12px;line-height:1.6">Der Link ist nur für dich. Gib ihn nicht weiter. Du hast ihn nicht angefordert? Dann musst du nichts tun.</p>`
  + `<p style="margin:0;line-height:1.6">Dein SKILL Team</p>`, "Dein Zugang zum Challenge Hub.");

export default async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const raw = await req.json().catch(() => null);
  const email = normEmail(String((raw && typeof raw === "object" ? (raw as any).email : "") || ""));
  if (!email || email.length > 200 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ ok: false, error: "email" }, 400);
  if (!challengeAccess.configured()) return json({ ok: false, available: false });
  if (!(await allowHit("challenge-link/" + clientKey(req), 10, 3600000).catch(() => true))) return json({ ok: false, error: "rate" }, 429);
  const b = await getChallengeBuyer(email).catch(() => null);
  if (b && (await allowHit("challenge-link-mail/" + email, 3, 86400000).catch(() => false))) {
    const hub = challengeAccess.hubLink(challengeAccess.token({ name: b.name, email: b.email, phone: b.phone, wave: b.wave }));
    await send(b.email, "Dein Zugang zum Challenge Hub", linkMail(b.name, hub), "info@skill-studios.com").catch(e => console.log("challenge link mail error", String(e)));
  }
  return json({ ok: true });
};
export const config: Config = { path: "/api/challenge/link" };
