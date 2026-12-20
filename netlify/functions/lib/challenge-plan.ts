/* Six Week Challenge: persönlicher Ernährungsplan (Boris 19.12.2026). Wochenplan Montag bis Sonntag mit Tageszielen für Kalorien, Eiweiß,
   Fett und Kohlenhydrate. Der Coach erstellt ihn auf /challenge/coach aus den Angaben im Hub und den Werten des Startscans und gibt ihn frei,
   erst dann sieht ihn der Teilnehmer in seinem Hub. Regeln:
   - Der Vorschlag der Zielwerte ist eine Rechenhilfe für den Coach, nie ein fertiger Plan. Mit Körperfett aus dem Scan: Grundumsatz nach
     Katch-McArdle (370 + 21,6 × fettfreie Masse), sonst grob 22 kcal je kg. Mal Alltag, dann nach Ziel angepasst, nie unter dem Grundumsatz.
   - Hat jemand Erkrankung, Medikamente oder Schwangerschaft angegeben, gibt es keinen Vorschlag, und die Freigabe braucht den Haken
     "Rücksprache erfolgt".
   - Zugang des Coaches: ein signierter Link ohne Passwort, 14 Tage gültig, den /api/challenge/coach nur an die Team-Adresse schickt.
     Eigener Schlüssel, er öffnet keine andere Function. */
import { createHmac, timingSafeEqual } from "node:crypto";
import { SITE } from "./util";
import type { ChallengePlan, ChallengeProfile, ChallengeScan } from "./store";

export const PLAN_DAYS = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"] as const;
export const PLAN_SLOTS = ["Frühstück", "Snack", "Mittagessen", "Snack", "Abendessen"] as const;
export const PLAN_NOTE = "Dein Plan ist eine Orientierung für die 6 Wochen, keine medizinische Ernährungsberatung. Bei Erkrankungen, Schwangerschaft oder Allergien sprich vorher mit deinem Arzt.";

const SECRET = () => (process.env.ONBOARDING_SECRET || "").trim();
const mac = (body: string) => createHmac("sha256", "skill-challenge-coach:" + SECRET()).update(body).digest("base64url");
export const coachAccess = {
  configured: () => !!SECRET(),
  token(days = 14, now = Date.now()) { const x = String(Math.floor(now / 1000) + days * 86400); return `c1.${x}.${mac(x)}`; },
  valid(tok: unknown, now = Date.now()): boolean {
    if (!SECRET() || typeof tok !== "string") return false;
    const m = /^c1\.(\d{9,11})\.([A-Za-z0-9_-]{20,64})$/.exec(tok); if (!m) return false;
    const exp = Buffer.from(mac(m[1])), got = Buffer.from(m[2]);
    return exp.length === got.length && timingSafeEqual(exp, got) && Number(m[1]) * 1000 > now;
  },
  link: (token: string) => `${SITE}/challenge/coach?t=${encodeURIComponent(token)}`,
};

const text = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u0009\u000b-\u001f\u007f<>]/g, " ").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);
const int = (v: unknown, min: number, max: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= min && n <= max ? n : null; };
export type PlanInput = { kcal: number; proteinG: number; fatG: number; carbsG: number; days: string[][]; note: string };
/** Eingabe des Coaches prüfen. null, wenn Zielwerte fehlen oder unplausibel sind. */
export function cleanPlan(b: any): PlanInput | null {
  const kcal = int(b?.kcal, 1000, 5000), proteinG = int(b?.proteinG, 40, 350), fatG = int(b?.fatG, 20, 250), carbsG = int(b?.carbsG, 0, 700);
  if (kcal === null || proteinG === null || fatG === null || carbsG === null) return null;
  const src = Array.isArray(b?.days) ? b.days : [];
  const days = PLAN_DAYS.map((_, d) => PLAN_SLOTS.map((_, s) => text(Array.isArray(src[d]) ? src[d][s] : "", 240).replace(/\n/g, " ")));
  return { kcal, proteinG, fatG, carbsG, days, note: text(b?.note, 600) };
}
export const planHasMeals = (p: { days: string[][] }) => p.days.every(d => d.filter(Boolean).length >= 2);
/** Kalorien aus den Makros (4/9/4). Der Coach sieht die Abweichung zum Tagesziel. */
export const macroKcal = (p: { proteinG: number; fatG: number; carbsG: number }) => p.proteinG * 4 + p.fatG * 9 + p.carbsG * 4;

const ACTIVITY: Record<string, number> = { "Sitzend": 1.45, "Stehend oder gehend": 1.6, "Körperlich schwer": 1.75, "Schichtdienst": 1.55 };
const GOAL: Record<string, number> = { "Fett verlieren": 0.8, "Muskeln aufbauen": 1.08, "Beides": 0.9, "Fitter werden": 1 };
export interface Suggestion { kcal: number; proteinG: number; fatG: number; carbsG: number; basis: string }
/** Vorschlag der Tagesziele für den Coach. null ohne Gewicht oder bei medizinischem Hinweis. */
export function suggestTargets(profile: Pick<ChallengeProfile, "goal" | "work" | "medical"> | null, scan: Pick<ChallengeScan, "weightKg" | "fatPct"> | null): Suggestion | null {
  const w = scan?.weightKg; if (!profile || profile.medical || !w) return null;
  const lean = scan?.fatPct !== undefined ? w * (1 - scan.fatPct / 100) : null;
  const bmr = lean !== null ? 370 + 21.6 * lean : 22 * w;
  const kcal = Math.round(Math.max(bmr, bmr * (ACTIVITY[profile.work] || 1.5) * (GOAL[profile.goal] ?? 1)) / 50) * 50;
  const perKg = profile.goal === "Fett verlieren" || profile.goal === "Beides" ? 2 : 1.8;
  const proteinG = Math.round(Math.min(w * 2.2, Math.max(w * 1.6, lean !== null ? lean * 2.4 : w * perKg)) / 5) * 5;
  const fatG = Math.round(Math.max(50, w * 0.9) / 5) * 5;
  const carbsG = Math.max(50, Math.round((kcal - proteinG * 4 - fatG * 9) / 4 / 5) * 5);
  return { kcal, proteinG, fatG, carbsG, basis: `${lean !== null ? "Grundumsatz aus Gewicht und Körperfett des Startscans" : "Grundumsatz grob aus dem Gewicht, ohne Körperfett"}, Alltag: ${profile.work || "keine Angabe"}, Ziel: ${profile.goal}.` };
}
/** Was der Hub vom freigegebenen Plan zeigt. Keine Adresse, kein Name. */
export const planView = (p: ChallengePlan) => ({ kcal: p.kcal, proteinG: p.proteinG, fatG: p.fatG, carbsG: p.carbsG, note: p.note, releasedAt: p.releasedAt, updatedAt: p.updatedAt,
  days: PLAN_DAYS.map((day, d) => ({ day, meals: PLAN_SLOTS.map((slot, s) => ({ slot, text: p.days[d]?.[s] || "" })).filter(m => m.text) })) });
