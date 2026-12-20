/* Six Week Challenge: Scan-Ergebnisse im persönlichen Hub (Boris 19.12.2026).
   GET  /api/challenge/ergebnis?t=<Zugang> → { consent, consentText, scans, summary }
   POST { t, consent: true } → Einwilligung speichern (ab dann darf der Eingang Scans ablegen)
   POST { t, remove: true }  → Widerruf, löscht Einwilligung und alle Ergebnisse
   Zugang wie beim Ernährungsplan: der persönliche Link aus der Bestätigungsmail. Die Werte sind Gesundheitsdaten, es gibt sie nur mit dem Zugang
   der Person, nie über eine E-Mail-Adresse oder einen Namen. In die Antwort kommen nur Tag, Art und Messwerte. */
import type { Config } from "@netlify/functions";
import { json, clientKey } from "./lib/util";
import { verifyToken } from "./lib/onboarding";
import { allowHit, getChallengeResults, saveChallengeResults, deleteChallengeResults, challengeLocked } from "./lib/store";
import { SCAN_CONSENT_TEXT, summarize } from "./lib/challenge-scan";

export default async (req: Request) => {
  const url = new URL(req.url);
  const raw = req.method === "POST" ? await req.json().catch(() => null) : null;
  const b = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const t = verifyToken(req.method === "POST" ? (typeof b.t === "string" ? b.t : "") : url.searchParams.get("t") || "");
  if (!t || t.k !== "startscan") return json({ error: "Der Link ist ungültig oder abgelaufen. Öffne den Hub über den Link in deiner Bestätigungsmail." }, 401);
  /* Platz entfernt: nichts mehr lesen oder speichern (lib/store.ts challengeLocked) */
  if (await challengeLocked(t.e).catch(() => false)) return json({ error: "Dein Platz in der Six Week Challenge ist nicht mehr aktiv. Bei Fragen melde dich bei uns, per Mail an info@skill-studios.com oder per WhatsApp." }, 403);
  const view = (r: Awaited<ReturnType<typeof getChallengeResults>>) => ({ consent: !!r, consentText: SCAN_CONSENT_TEXT,
    scans: (r?.scans || []).map(s => ({ kind: s.kind, day: s.day, weightKg: s.weightKg, fatPct: s.fatPct, muscleKg: s.muscleKg, waistCm: s.waistCm })),
    summary: r ? summarize(r) : null });
  if (req.method === "GET") return json(view(await getChallengeResults(t.e)));
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!(await allowHit("challenge-ergebnis/" + clientKey(req), 20, 3600000).catch(() => true))) return json({ error: "Zu viele Versuche. Bitte später noch einmal." }, 429);
  if (b.remove === true) { await deleteChallengeResults(t.e); return json({ ok: true, ...view(null) }); }
  if (b.consent !== true) return json({ error: "Bitte bestätige die Einwilligung, sonst dürfen wir deine Ergebnisse nicht anzeigen." }, 400);
  const now = new Date().toISOString();
  const r = (await getChallengeResults(t.e)) || { email: t.e, name: t.n, consentAt: now, consentText: SCAN_CONSENT_TEXT, scans: [], updatedAt: now };
  if (await challengeLocked(t.e).catch(() => false)) return json({ error: "Dein Platz in der Six Week Challenge ist nicht mehr aktiv. Bei Fragen melde dich bei uns, per Mail an info@skill-studios.com oder per WhatsApp." }, 403);
  await saveChallengeResults(r);
  return json({ ok: true, ...view(r) });
};
export const config: Config = { path: "/api/challenge/ergebnis" };
