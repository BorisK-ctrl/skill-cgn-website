/* GET /api/pt/slots?session_id=cs_… → freie Zeiten für den ERSTEN Personal-Training-Termin (45 Minuten, Nic, Peter, Boris) der nächsten drei Wochen.
   Nur für eine bezahlte PT-Sitzung (lib/pt.ts verifyPtSession, Prüfung serverseitig bei Stripe). Schon gebucht: {booked} (mit dem Kalender
   abgeglichen), Termin vorbei: {past}. Freie Zeiten live aus Google, höchstens 15 s alt (lib/booking.ts cachedFreeByDay). Die Buchung rechnet frisch.
   503 = Google, Stripe oder ONBOARDING_SECRET fehlen: die Dankeseite zeigt dann WhatsApp. Bremse: 600 Abrufe je Anschluss und Stunde. */
import type { Config } from "@netlify/functions";
import { json, clientKey } from "./lib/util";
import { gcalConfigured } from "./lib/gcal";
import { stripeConfigured } from "./lib/stripe";
import { KINDS } from "./lib/onboarding";
import { cachedFreeByDay, bookedView } from "./lib/booking";
import { allowHit, getPtSession } from "./lib/store";
import { verifyPtSession, ptState, withPtLock, firstName, PT_PRODUCTS, DELETED } from "./lib/pt";

const KIND = "personal-training" as const;

export default async (req: Request) => {
  if (req.method !== "GET") return json({ error: "Method not allowed" }, 405);
  if (!gcalConfigured() || !(process.env.ONBOARDING_SECRET || "").trim() || !stripeConfigured()) return json({ error: "Terminwahl gerade nicht verfügbar." }, 503);
  const ok = await allowHit("ptslots/" + clientKey(req), 600, 3600000).catch(() => true);
  if (!ok) return json({ error: "Zu viele Abrufe. Bitte in ein paar Minuten noch einmal." }, 429);
  const v = await verifyPtSession(new URL(req.url).searchParams.get("session_id"));
  if (!v.ok) return json({ error: v.error, pending: v.pending || undefined }, v.status);
  const sessionId = v.rec.sessionId;
  try {
    /* Kalenderabgleich der Erstbuchung unter der Sitzungssperre; ist sie gerade belegt (Buchung läuft), den gespeicherten Stand zeigen */
    const st = (await withPtLock(sessionId, async () => ptState((await getPtSession(sessionId)) || v.rec), 2)) ?? (await ptState((await getPtSession(sessionId)) || v.rec, false));
    const base = { firstName: firstName(v.rec.name), product: PT_PRODUCTS[v.rec.productId]?.short || v.rec.productName };
    if (st.state === "booked") return json({ ...base, booked: bookedView({ ...st.rec.booking!, kind: KIND }) });
    if (st.state === "past") return json({ ...base, past: { start: st.rec.booking!.start, end: st.rec.booking!.end } });
    if (st.state === "deleted") return json({ ...base, error: DELETED }, 409);
    return json({ ...base, kind: KIND, durationMin: KINDS[KIND].durationMin, byDay: await cachedFreeByDay(KIND) });
  } catch (e) {
    console.log("pt-slots", String(e));
    return json({ error: "Kalender gerade nicht erreichbar. Bitte in ein paar Minuten noch einmal versuchen." }, 502);
  }
};
export const config: Config = { path: "/api/pt/slots" };
