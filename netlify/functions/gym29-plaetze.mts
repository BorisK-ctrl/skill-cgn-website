/* Zähler GYM 29 (Auftrag Boris vom 15.12.2026, Teil B, B-D4). Keine Personendaten, nur die Zahl der verkauften Mitgliedschaften GYM 29 mit
   dem Zeitpunkt der Meldung (lib/store.ts getGym29Count, saveGym29Count), Regeln rein in lib/gym29.ts.
   GET  /api/gym29-plaetze → { frei, gesamt: 500, stand } oder { frei: null } (kein Wert, älter als 8 Tage, Speicher gestört). Höchstens
        60 Sekunden zwischengespeichert. Die Seite /gym29 zeigt damit "Noch X von 500 Plätzen", bei 0 keinen Kauf mehr (src/pages/Gym29.tsx).
   POST /api/skilltool2/gym29 { mitglieder: Zahl } → speichert die Zahl mit Zeitpunkt. Nur mit Authorization: Bearer und dem Wert aus
        SKILLTOOL2_API_TOKEN (mindestens 32 Zeichen, Vergleich in konstanter Zeit). Ohne Variable 503. Nur application/json, nicht von fremden
        Seiten (sec-fetch-site cross-site), mitglieder als ganze Zahl von 0 bis 100000.
   Bremse gegen Raten: höchstens 10 Fehlversuche je Anschluss und Stunde. Jeder Versuch belegt vor der Prüfung einen Platz (reserveHit in
   lib/store.ts, atomar und nachgelesen, wie SKILLTOOL2 auf dem Zweig feat/skilltool2, auch die Anmeldung in vor-ort.mts zählt vor der
   Prüfung), erst dann wird der Token verglichen. So werden auch bei vielen gleichzeitigen Anfragen höchstens 10 falsche Token geprüft
   (npm run test:gym29 zählt die Vergleiche). Ein richtiger Token gibt seinen Platz danach wieder frei (releaseHit), regelmäßige Meldungen
   füllen die Bremse also nicht. Sind alle Plätze belegt, gibt es 429 ohne Prüfung, auch mit richtigem Token. Speicher gestört: 503,
   ebenfalls ohne Prüfung.
   Den harten Stopp bei 500 macht das Team in Magicline (Angebot deaktivieren), der Zähler zeigt nur an, was gemeldet wurde.
   SKILLTOOL2 ist nicht live (Zweig feat/skilltool2 nie gemergt, ohne diese Function antwortet /api/skilltool2/* mit 404). Wird SKILLTOOL2
   gemergt, wandert diese Route in dessen Function (netlify/functions/skilltool2.mts) oder bleibt dort ausgenommen, damit sich die Pfade nicht
   überschneiden. Dort stehen die Pfade einzeln in config.path, /api/skilltool2/gym29 gehört bisher nicht dazu. */
import type { Config } from "@netlify/functions";
import { json, clientKey } from "./lib/util";
import { reserveHit, releaseHit, getGym29Count, saveGym29Count } from "./lib/store";
import { bearerOk, cleanMembers, placesBody, tokenReady } from "./lib/gym29";

const HOUR = 3600000, MAX_FAILS = 10;
const token = () => process.env.SKILLTOOL2_API_TOKEN || "";
/* Nur echtes JSON: der Medientyp muss application/json sein (nicht nur darin vorkommen), sonst ginge die Anfrage ohne CORS-Vorabcheck durch */
const isJson = (req: Request) => (req.headers.get("content-type") || "").split(";")[0].trim().toLowerCase() === "application/json";
const blocked = () => json({ error: "Zu viele Versuche, in einer Stunde wieder." }, 429);
const unavailable = () => json({ error: "Gerade nicht erreichbar. Bitte in ein paar Minuten noch einmal." }, 503);

export default async (req: Request) => {
  const path = new URL(req.url).pathname.replace(/\/+$/, "");
  if (path === "/api/gym29-plaetze") {
    if (req.method !== "GET") return json({ error: "Method not allowed" }, 405);
    try {
      return json(placesBody(await getGym29Count(), Date.now()), 200, { "Cache-Control": "public, max-age=60" });
    } catch (e) {
      /* Zähler aus, Rest der Seite bleibt. Nicht zwischenspeichern, damit der nächste Aufruf neu liest. */
      console.log("gym29-plaetze Lesen", String(e).slice(0, 120));
      return json({ frei: null });
    }
  }
  if (path !== "/api/skilltool2/gym29") return json({ error: "Nicht gefunden" }, 404);
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!tokenReady(token())) return json({ error: "Nicht eingerichtet (SKILLTOOL2_API_TOKEN fehlt)." }, 503);
  if (!isJson(req)) return json({ error: "Ungültige Anfrage" }, 415);
  if ((req.headers.get("sec-fetch-site") || "").toLowerCase() === "cross-site") return json({ error: "Ungültige Anfrage" }, 403);

  /* Erst einen Platz in der Bremse belegen, dann prüfen. Grenze erreicht: 429 ohne Vergleich, auch mit richtigem Token (verrät nichts). */
  const failKey = "gym29fail/" + clientKey(req);
  const hit = await reserveHit(failKey, MAX_FAILS, HOUR).catch(() => null);
  if (hit === null) return unavailable();
  if (!hit) return blocked();
  /* Falscher oder fehlender Token: der Platz bleibt belegt, das ist der Fehlversuch */
  if (!bearerOk(req.headers.get("authorization"), token())) return json({ error: "Nicht angemeldet" }, 401);
  /* Richtiger Token: Platz wieder frei. Klappt das nicht, bleibt er bis zum Ende der Stunde belegt, die Bremse ist nur strenger. */
  if (!(await releaseHit(failKey, hit).catch(() => false))) console.log("gym29-plaetze Bremse: Platz eines richtigen Tokens nicht freigegeben");

  const b = await req.json().catch(() => null);
  const mitglieder = b && typeof b === "object" && !Array.isArray(b) ? cleanMembers((b as Record<string, unknown>).mitglieder) : undefined;
  if (mitglieder === undefined) return json({ error: "mitglieder fehlt oder ist keine ganze Zahl von 0 bis 100000." }, 400);
  const at = new Date().toISOString();
  try { await saveGym29Count({ mitglieder, at }); }
  catch (e) { console.log("gym29-plaetze Speichern", String(e).slice(0, 120)); return unavailable(); }
  console.log(`gym29-plaetze: ${mitglieder} Mitglieder gemeldet`);
  return json({ ok: true, ...placesBody({ mitglieder, at }, Date.now()) });
};
export const config: Config = { path: ["/api/gym29-plaetze", "/api/skilltool2/gym29"] };
