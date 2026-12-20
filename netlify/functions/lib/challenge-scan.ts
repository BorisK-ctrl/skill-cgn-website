/* Six Week Challenge: Scan-Ergebnisse einordnen, speichern und auswerten (Boris 19.12.2026).
   Die Werte kommen aus dem Bericht des 3D Körperscanners. Der Eingang (Mail mit PDF) ruft addScan auf, der Hub liest über
   /api/challenge/ergebnis. Regeln:
   - Gespeichert wird nur für Käufer der Challenge und nur mit Einwilligung im Hub (Gesundheitsdaten). Sonst "noconsent" oder "nobuyer",
     der Aufrufer meldet das dem Team, im Hub steht nichts.
   - Je Art (Start, Halbzeit, Schluss) ein Scan, ein neuer Scan derselben Art ersetzt den alten (Wiederholung am selben Termin).
   - Unplausible Werte werden verworfen statt angezeigt (lieber Lücke als falsche Zahl).
   - Ergebnis-Bedingung der Garantie laut Teilnahmebedingungen: mindestens 1 Prozentpunkt weniger Körperfett oder mindestens 1 kg mehr
     Muskelmasse zwischen Startscan und Schlussscan. Die Seite rechnet nur diesen Teil. Ob jemand jede Woche 2 Mal da war und den Plan
     absolviert hat, prüft das Team. */
import { getChallengeBuyer, getChallengeResults, saveChallengeResults, type ChallengeScan, type ChallengeResults } from "./store";

export const SCAN_CONSENT_TEXT = "Ich willige ein, dass SKILL CGN die Ergebnisse meiner 3D Körperscans (zum Beispiel Gewicht, Körperfett, Muskelmasse und Umfänge) speichert, in meinem persönlichen Challenge Hub anzeigt und für die Auswertung der Six Week Challenge nutzt. Das Team von SKILL CGN sieht die Werte. Ich kann die Einwilligung jederzeit widerrufen, dann werden die Ergebnisse im Hub gelöscht.";

/* Welcher Scan ist es? Nach dem Tag des Scans, mit etwas Luft um die Termine. Welle 1: Start 28.12. bis 02.01., Halbzeit 21. bis 23.01.,
   Schluss 08. bis 12.02. Welle 2 (Start 16.01.): Start 11. bis 16.01., Halbzeit 01. bis 03.02., Schluss 22. bis 26.02. */
const KIND_RANGES: Record<1 | 2, [ChallengeScan["kind"], string, string][]> = {
  1: [["start", "2026-12-20", "2027-01-10"], ["mid", "2027-01-16", "2027-01-30"], ["end", "2027-02-03", "2027-02-20"]],
  2: [["start", "2027-01-04", "2027-01-24"], ["mid", "2027-01-28", "2027-02-12"], ["end", "2027-02-17", "2027-03-06"]],
};
export function scanKind(day: string, wave: 1 | 2 = 1): ChallengeScan["kind"] | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  return KIND_RANGES[wave].find(([, a, z]) => day >= a && day <= z)?.[0] || null;
}
const inRange = (v: unknown, min: number, max: number) => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? Math.round(v * 10) / 10 : undefined;
export function cleanScan(v: { day: string; weightKg?: number; fatPct?: number; muscleKg?: number; waistCm?: number }, now = new Date(), wave: 1 | 2 = 1): ChallengeScan | null {
  const kind = scanKind(v.day, wave); if (!kind) return null;
  const s: ChallengeScan = { kind, day: v.day, receivedAt: now.toISOString(),
    weightKg: inRange(v.weightKg, 35, 250), fatPct: inRange(v.fatPct, 3, 65), muscleKg: inRange(v.muscleKg, 10, 120), waistCm: inRange(v.waistCm, 40, 200) };
  for (const k of ["weightKg", "fatPct", "muscleKg", "waistCm"] as const) if (s[k] === undefined) delete s[k];
  return s.weightKg !== undefined || s.fatPct !== undefined || s.muscleKg !== undefined ? s : null;
}
export type AddScanResult = "stored" | "nobuyer" | "noconsent" | "invalid";
export async function addScan(email: string, v: Parameters<typeof cleanScan>[0], now = new Date()): Promise<AddScanResult> {
  const buyer = await getChallengeBuyer(email); if (!buyer) return "nobuyer";
  const r = await getChallengeResults(email); if (!r) return "noconsent";
  const s = cleanScan(v, now, buyer.wave || 1); if (!s) return "invalid";
  r.scans = [...r.scans.filter(x => x.kind !== s.kind), s].sort((a, b) => a.day.localeCompare(b.day));
  r.updatedAt = now.toISOString();
  await saveChallengeResults(r);
  return "stored";
}

const d1 = (n: number) => Math.round(n * 10) / 10;
export interface ScanSummary { fatChange?: number; muscleChange?: number; weightChange?: number; from?: string; to?: string; final: boolean; goalReached: boolean | null }
/* Veränderung vom Startscan zum letzten Scan. goalReached nur mit Start und Schluss und beiden nötigen Werten, sonst null (noch offen). */
export function summarize(r: Pick<ChallengeResults, "scans">): ScanSummary {
  const start = r.scans.find(s => s.kind === "start"), last = [...r.scans].reverse().find(s => s.kind !== "start");
  if (!start || !last) return { final: false, goalReached: null };
  const diff = (a?: number, b?: number) => a !== undefined && b !== undefined ? d1(b - a) : undefined;
  const fatChange = diff(start.fatPct, last.fatPct), muscleChange = diff(start.muscleKg, last.muscleKg), weightChange = diff(start.weightKg, last.weightKg);
  const final = last.kind === "end";
  const known = fatChange !== undefined || muscleChange !== undefined;
  const reached = (fatChange !== undefined && fatChange <= -1) || (muscleChange !== undefined && muscleChange >= 1);
  /* Nicht erreicht gilt nur, wenn beide Werte vorliegen. Fehlt einer, bleibt es offen und das Team sieht in den Bericht. */
  const goalReached = !final || !known ? null : reached ? true : fatChange !== undefined && muscleChange !== undefined ? false : null;
  return { fatChange, muscleChange, weightChange, from: start.day, to: last.day, final, goalReached };
}
