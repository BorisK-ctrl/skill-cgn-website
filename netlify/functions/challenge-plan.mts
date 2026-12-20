/* Six Week Challenge: persönlicher Ernährungsplan im Hub (Boris 19.12.2026).
   GET /api/challenge/plan?t=<Zugang> → { ready: false, profile, scan } solange kein Plan freigegeben ist (Platzhalter im Hub),
   sonst { ready: true, plan } mit Tageszielen und Wochenplan. Zugang wie überall im Hub: der persönliche Link aus der Bestätigungsmail.
   Entwürfe des Coaches sieht der Teilnehmer nie. */
import type { Config } from "@netlify/functions";
import { json } from "./lib/util";
import { verifyToken } from "./lib/onboarding";
import { getChallengePlan, getChallengeProfile, getChallengeResults, challengeLocked } from "./lib/store";
import { planView, PLAN_NOTE } from "./lib/challenge-plan";
import { buyerWave } from "./lib/challenge";

export default async (req: Request) => {
  if (req.method !== "GET") return json({ error: "Method not allowed" }, 405);
  const t = verifyToken(new URL(req.url).searchParams.get("t") || "");
  if (!t || t.k !== "startscan") return json({ error: "Der Link ist ungültig oder abgelaufen. Öffne den Hub über den Link in deiner Bestätigungsmail." }, 401);
  /* Platz entfernt: kein Plan mehr (lib/store.ts challengeLocked) */
  if (await challengeLocked(t.e).catch(() => false)) return json({ error: "Dein Platz in der Six Week Challenge ist nicht mehr aktiv. Bei Fragen melde dich bei uns, per Mail an info@skill-studios.com oder per WhatsApp." }, 403);
  const [p, W] = await Promise.all([getChallengePlan(t.e), buyerWave(t.e, t)]);
  if (p?.status === "released") return json({ ready: true, wave: W.id, note: PLAN_NOTE, plan: planView(p) });
  const [profile, results] = await Promise.all([getChallengeProfile(t.e), getChallengeResults(t.e)]);
  return json({ ready: false, wave: W.id, note: PLAN_NOTE, profile: !!profile, scan: !!results?.scans.some(s => s.kind === "start") });
};
export const config: Config = { path: "/api/challenge/plan" };
