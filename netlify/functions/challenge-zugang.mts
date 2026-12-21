/* POST /api/challenge/zugang { session } → persönlicher Zugang zum Challenge Hub direkt auf der Dankeseite (Boris 18.12.2026).
   session ist die Stripe-Sitzung aus der Weiterleitung nach der Zahlung (langer Zufallswert, den nur der Käufer hat, steht nie in der Adresse:
   src/lib/cleanAddress.ts nimmt sie beim Laden heraus). Die Function fragt Stripe: bezahlt und über den Challenge-Link gekauft? Bezahlt heißt
   wie im Webhook auch ein Code über 100 Prozent (no_payment_required, challengePaid in lib/challenge.ts, Prüfung 21.12.2026). Dann stellt sie
   denselben Zugang aus wie die Bestätigungsmail (lib/challenge.ts). Höchstens 14 Tage nach der Zahlung, danach gilt der Link aus der Mail. */
import type { Config } from "@netlify/functions";
import { json, clientKey, normEmail } from "./lib/util";
import { stripe, stripeConfigured } from "./lib/stripe";
import { allowHit, challengeLocked } from "./lib/store";
import { challengeAccess, isChallengeSession, sessionWave, challengePaid } from "./lib/challenge";

export default async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const raw = await req.json().catch(() => null);
  const session = String((raw && typeof raw === "object" ? (raw as any).session : "") || "");
  if (!/^cs_(live|test)_[A-Za-z0-9]{20,200}$/.test(session)) return json({ available: false }, 400);
  if (!stripeConfigured() || !challengeAccess.configured()) return json({ available: false });
  if (!(await allowHit("challenge-zugang/" + clientKey(req), 20, 3600000).catch(() => true))) return json({ available: false }, 429);
  const r = await stripe("GET", `/checkout/sessions/${session}`).catch(() => null);
  const s = r?.ok ? r.data : null;
  if (!s || !challengePaid(s) || !isChallengeSession(s)) return json({ available: false });
  if (Date.now() / 1000 - Number(s.created || 0) > 14 * 86400) return json({ available: false });
  const email = normEmail(s.customer_details?.email || s.customer_email || "");
  if (!email) return json({ available: false });
  /* Platz auf /challenge/coach entfernt (Widerruf, Storno, Testkauf): kein neuer Zugang aus der alten Zahlung (lib/store.ts challengeLocked) */
  if (await challengeLocked(email).catch(() => false)) return json({ available: false });
  return json({ available: true, t: challengeAccess.token({ name: String(s.customer_details?.name || "").trim(), email, phone: String(s.customer_details?.phone || ""), wave: sessionWave(s) }) });
};
export const config: Config = { path: "/api/challenge/zugang" };
