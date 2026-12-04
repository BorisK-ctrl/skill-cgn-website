/* GET /api/personal-training/slots → freie Personal-Training-Zeiten der nächsten drei Wochen (Boris, täglich 12:00–20:00, 60 Minuten belegt).
   Live aus Google, höchstens 15 s alt (lib/booking.ts cachedFreeByDay). Die Buchung rechnet immer frisch.
   Ohne Google-Zugang oder ONBOARDING_SECRET, wenn Google nicht antwortet oder der Kalender von Boris nicht lesbar ist: {available:false}.
   Die Seite zeigt dann WhatsApp und Kontakt, keine Wunschtermine. Bremse: 600 Abrufe je Anschluss und Stunde. */
import type { Config } from "@netlify/functions";
import { json, clientKey } from "./lib/util";
import { gcalConfigured } from "./lib/gcal";
import { KINDS } from "./lib/onboarding";
import { cachedFreeByDay } from "./lib/booking";
import { allowHit } from "./lib/store";

const closed = () => json({ available: false });

export default async (req: Request) => {
  if (req.method !== "GET") return json({ error: "Method not allowed" }, 405);
  if (!gcalConfigured() || !(process.env.ONBOARDING_SECRET || "").trim()) return closed();
  const ok = await allowHit("ptslots/" + clientKey(req), 600, 3600000).catch(() => true);
  if (!ok) return json({ error: "Zu viele Abrufe. Bitte in ein paar Minuten noch einmal." }, 429);
  try { return json({ available: true, durationMin: KINDS.personaltraining.sessionMin, byDay: await cachedFreeByDay("personaltraining") }); }
  catch (e) { console.log("personal-training-slots: nicht buchbar, Fallback", String(e).slice(0, 200)); return closed(); }
};
export const config: Config = { path: "/api/personal-training/slots" };
