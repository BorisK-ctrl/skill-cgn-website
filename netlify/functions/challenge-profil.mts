/* Six Week Challenge: Angaben für den Ernährungsplan aus dem persönlichen Hub (Boris 18.12.2026).
   GET  /api/challenge/profil?t=<Zugang>  → { firstName, saved, profile? } (eigene Angaben zum Ändern)
   POST /api/challenge/profil { t, ...Angaben, consent: true } → speichern, Info ans Team (ohne die Angaben im Betreff)
   POST { t, remove: true } → Angaben löschen (Widerruf der Einwilligung)
   Zugang: der verschlüsselte persönliche Link aus der Bestätigungsmail (lib/onboarding.ts signToken, Art startscan). Die E-Mail kommt nur aus dem Zugang.
   Unverträglichkeiten und Ernährungsweise sind Gesundheitsdaten: Speichern nur mit ausdrücklicher Einwilligung, der Wortlaut wird mitgespeichert.
   Größe, Gewicht und Ziel fragt die Seite nicht ab, die stehen im Mywellness-Profil und kommen aus dem Startscan. */
import type { Config } from "@netlify/functions";
import { json, clientKey } from "./lib/util";
import { verifyToken } from "./lib/onboarding";
import { allowHit, getChallengeProfile, saveChallengeProfile, deleteChallengeProfile, challengeLocked, type ChallengeProfile } from "./lib/store";
import { sendStaffAlert } from "./lib/notify";

export const CONSENT_TEXT = "Ich willige ein, dass SKILL CGN meine Angaben zu Ernährung, Unverträglichkeiten und Gesundheit speichert und für meinen Ernährungsplan in der Six Week Challenge nutzt. Das Team von SKILL CGN sieht die Angaben. Ich kann die Einwilligung jederzeit widerrufen, dann werden die Angaben gelöscht.";
export const OPTIONS = {
  goal: ["Fett verlieren", "Muskeln aufbauen", "Beides", "Fitter werden"],
  diet: ["Alles", "Vegetarisch", "Vegan", "Pescetarisch", "Kein Schwein", "Halal", "Koscher"],
  avoid: ["Laktose", "Gluten", "Nüsse", "Erdnüsse", "Fisch und Meeresfrüchte", "Ei", "Soja", "Fruktose", "Histamin"],
  meals: ["2", "3", "4", "5 oder mehr"],
  cooking: ["Ich koche fast täglich", "Ich koche 2 bis 3 Mal pro Woche", "Ich esse meist unterwegs oder in der Kantine"],
  work: ["Sitzend", "Stehend oder gehend", "Körperlich schwer", "Schichtdienst"],
  tracking: ["Ja, mit App", "Nur grob mit der Hand als Maß", "Lieber gar nicht"],
} as const;
const clean = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const pick = (v: unknown, list: readonly string[]) => { const s = clean(v, 60); return list.includes(s) ? s : ""; };
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export default async (req: Request) => {
  const url = new URL(req.url);
  const raw = req.method === "POST" ? await req.json().catch(() => null) : null;
  const b = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const t = verifyToken(req.method === "POST" ? (typeof b.t === "string" ? b.t : "") : url.searchParams.get("t") || "");
  if (!t || t.k !== "startscan") return json({ error: "Der Link ist ungültig oder abgelaufen. Öffne den Hub über den Link in deiner Bestätigungsmail." }, 401);
  /* Platz auf /challenge/coach entfernt (Widerruf, Storno, Testkauf): der alte Link liest und schreibt nichts mehr (lib/store.ts challengeLocked) */
  if (await challengeLocked(t.e).catch(() => false)) return json({ error: "Dein Platz in der Six Week Challenge ist nicht mehr aktiv. Bei Fragen melde dich bei uns, per Mail an info@skill-studios.com oder per WhatsApp." }, 403);
  const firstName = t.n.split(/\s+/)[0] || "";
  if (req.method === "GET") {
    const p = await getChallengeProfile(t.e);
    return json({ firstName, saved: !!p, options: OPTIONS, consentText: CONSENT_TEXT,
      profile: p ? { goal: p.goal, diet: p.diet, avoid: p.avoid, intolerances: p.intolerances, dislikes: p.dislikes, meals: p.meals, cooking: p.cooking, work: p.work, tracking: p.tracking, medical: p.medical, notes: p.notes } : null });
  }
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!(await allowHit("challenge-profil/" + clientKey(req), 20, 3600000).catch(() => true))) return json({ error: "Zu viele Versuche. Bitte später noch einmal." }, 429);
  if (b.remove === true) { await deleteChallengeProfile(t.e); return json({ ok: true, removed: true }); }
  if (b.consent !== true) return json({ error: "Bitte bestätige die Einwilligung, sonst dürfen wir die Angaben nicht speichern." }, 400);
  const goal = pick(b.goal, OPTIONS.goal), diet = pick(b.diet, OPTIONS.diet), meals = pick(b.meals, OPTIONS.meals);
  if (!goal || !diet || !meals) return json({ error: "Bitte Ziel, Ernährungsweise und Mahlzeiten pro Tag auswählen." }, 400);
  const before = await getChallengeProfile(t.e);
  const now = new Date().toISOString();
  const p: ChallengeProfile = { email: t.e, name: t.n, goal, diet, meals,
    avoid: (Array.isArray(b.avoid) ? b.avoid : []).map(x => pick(x, OPTIONS.avoid)).filter(Boolean).slice(0, OPTIONS.avoid.length),
    intolerances: clean(b.intolerances, 300), dislikes: clean(b.dislikes, 300), cooking: pick(b.cooking, OPTIONS.cooking), work: pick(b.work, OPTIONS.work), tracking: pick(b.tracking, OPTIONS.tracking),
    medical: b.medical === true, notes: clean(b.notes, 500), consentAt: before?.consentAt || now, consentText: CONSENT_TEXT, updatedAt: now, mailed: before?.mailed };
  /* Zwischen Prüfung und Speichern auf /challenge/coach entfernt? Dann nichts zurückschreiben */
  if (await challengeLocked(t.e).catch(() => false)) return json({ error: "Dein Platz in der Six Week Challenge ist nicht mehr aktiv. Bei Fragen melde dich bei uns, per Mail an info@skill-studios.com oder per WhatsApp." }, 403);
  await saveChallengeProfile(p);
  /* Info ans Team mit den Angaben, damit der Coach den Plan vor dem Startscan vorbereiten kann. Betreff ohne Gesundheitsangaben. */
  const mailed = await sendStaffAlert(`Six Week Challenge: Angaben für den Ernährungsplan ${before ? "geändert" : "eingegangen"}`, [
    `Name: ${esc(t.n)}`, `E-Mail: ${esc(t.e)}`, `Ziel: ${goal}`, `Ernährungsweise: ${diet}`, `Mahlzeiten pro Tag: ${meals}`,
    `Unverträglichkeiten und Allergien: ${[...p.avoid, p.intolerances].filter(Boolean).map(esc).join(", ") || "keine genannt"}`,
    `Isst nicht gern: ${esc(p.dislikes) || "nichts genannt"}`, `Kochen: ${p.cooking || "keine Angabe"}`, `Alltag: ${p.work || "keine Angabe"}`, `Tracking: ${p.tracking || "keine Angabe"}`,
    p.medical ? "<strong>Hinweis: Erkrankung, Medikamente oder Schwangerschaft angegeben. Keine Zielwerte ohne Rücksprache, bitte im Startscan klären und ärztliche Abklärung empfehlen.</strong>" : "Keine Erkrankung, Medikamente oder Schwangerschaft angegeben.",
    `Anmerkung: ${esc(p.notes) || "keine"}`, "Größe, Gewicht und Ziel stehen im Mywellness-Profil, Körperfett und Muskelmasse kommen aus dem Startscan.",
  ]).catch(e => { console.log("challenge-profil mail", String(e)); return false; });
  if (mailed && !p.mailed && !(await challengeLocked(t.e).catch(() => false))) { p.mailed = true; await saveChallengeProfile(p).catch(() => {}); }
  console.log(`challenge-profil gespeichert mail=${!!mailed}`);
  return json({ ok: true, saved: true });
};
export const config: Config = { path: "/api/challenge/profil" };
