/* GET /api/onboarding/slots?t=<Token> → freie Starts der nächsten drei Wochen, je Tag. Terminart aus dem Token (Onboarding 90 Min,
   Probetraining 30 Min, auch unter /api/termin/slots). Immer live aus Google berechnet,
   kein Zwischenspeicher: gelöschte Kurse sind beim nächsten Laden frei. Mitarbeiter werden nicht verraten.
   Hat der Kunde schon gebucht: {booked} (mit dem Kalender abgeglichen), Termin vorbei: {past}. */
import type { Config } from "@netlify/functions";
import { json } from "./lib/util";
import { gcalConfigured } from "./lib/gcal";
import { verifyToken, KINDS, inStartscanWindow, type Kind } from "./lib/onboarding";
import { buyerWave } from "./lib/challenge";
import { freeByDay, currentBooking, bookedView } from "./lib/booking";
import { challengeLocked } from "./lib/store";

export default async (req: Request) => {
  const t = verifyToken(new URL(req.url).searchParams.get("t") || "");
  if (!t) return json({ error: "Der Link ist ungültig oder abgelaufen. Schreib uns kurz per WhatsApp, wir schicken dir einen neuen." }, 401);
  if (!gcalConfigured()) return json({ error: "Terminbuchung gerade nicht verfügbar." }, 503);
  /* Selbst ausgestellte Zugänge (offene Seiten): keine Auskunft über bestehende Termine. Zeiten gibt es öffentlich (/api/probetraining/slots, /api/onboarding/frei) */
  if (t.k === "probetraining" || t.s === 1) return json({ error: "Bitte die Seite /probetraining bzw. /onboarding nutzen." }, 400);
  const firstName = t.n.split(/\s+/)[0] || "";
  const kind: Kind = t.k === "startscan" ? "startscan" : "onboarding";
  /* Challenge-Platz auf /challenge/coach entfernt: keine Startscan-Zeiten mehr für den alten Link (lib/store.ts challengeLocked) */
  if (kind === "startscan" && await challengeLocked(t.e).catch(() => false)) return json({ error: "Dein Platz in der Six Week Challenge ist nicht mehr aktiv. Bei Fragen melde dich bei uns, per Mail an info@skill-studios.com oder per WhatsApp." }, 403);
  try {
    const cur = await currentBooking(t.e, kind);
    if (cur.state === "booked") return json({ firstName, booked: bookedView(cur.rec) });
    if (cur.state === "past") return json({ firstName, past: { start: cur.rec.start, end: cur.rec.end } });
    let byDay = await freeByDay(kind);
    /* Six Week Challenge: nur das Fenster der eigenen Welle */
    if (kind === "startscan") { const w = (await buyerWave(t.e, t)).id; byDay = Object.fromEntries(Object.entries(byDay).filter(([, v]) => v.length && inStartscanWindow(Date.parse(v[0].start), w))); }
    return json({ firstName, kind, durationMin: KINDS[kind].durationMin, byDay });
  } catch (e) {
    console.log("onboarding-slots", String(e));
    return json({ error: "Kalender gerade nicht erreichbar. Bitte in ein paar Minuten noch einmal versuchen." }, 502);
  }
};
export const config: Config = { path: ["/api/onboarding/slots", "/api/termin/slots"] };
