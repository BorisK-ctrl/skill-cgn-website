/*
 * 6-Wochen-Challenge (Auftrag vom 15.12.2026, Teil C4). Der Abschnitt auf der Startseite ist vorbereitet, bleibt aber aus, bis Boris
 * Inhalte und Preise freigibt. Start am 11.01.2027.
 * Einschalten: alle Felder unten füllen, dann enabled auf true. npm run test:design scheitert, wenn enabled true ist und ein Feld fehlt, und
 * wenn hier ein Preis steht. Preise stehen nie im Code (CLAUDE.md), die Seite hinter dem Knopf zeigt sie aus ihrer Quelle.
 * Solange der Schalter aus ist, erscheint nichts davon, weder im vorgerenderten HTML noch auf einer Seite (src/pages/Home.tsx fragt
 * challengeOn). Platz auf der Startseite: nach "So startest du.", vor den Fotos.
 */

export interface Challenge {
  /** Schalter. false: der Abschnitt fehlt überall. */
  enabled: boolean;
  /** Erster Tag der Challenge, JJJJ-MM-TT. Die Startseite zeigt ihn als Datum. */
  start: string;
  /** Dachzeile über der Überschrift */
  eyebrow: string;
  /** Überschrift in zwei Zeilen, die zweite in Gelb */
  title: readonly [string, string];
  /** Ein oder zwei Sätze unter der Überschrift */
  text: string;
  /** Was drin ist, drei bis fünf kurze Punkte */
  points: readonly string[];
  /** Text des Knopfs */
  cta: string;
  /** Ziel des Knopfs, ein Pfad dieser Website, etwa eine eigene Seite der Challenge */
  path: string;
}

export const CHALLENGE: Challenge = {
  enabled: false,
  start: "2027-01-11",
  eyebrow: "",
  title: ["", ""],
  text: "",
  points: [],
  cta: "",
  path: "",
};

const filled = (s: string) => s.trim().length > 0;
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

/** Namen der Felder, die für das Einschalten noch fehlen. Leer, wenn alles da ist. */
export function challengeMissing(c: Challenge = CHALLENGE): string[] {
  const missing: string[] = [];
  if (!isDate(c.start)) missing.push("start");
  if (!filled(c.eyebrow)) missing.push("eyebrow");
  if (!filled(c.title[0]) || !filled(c.title[1])) missing.push("title");
  if (!filled(c.text)) missing.push("text");
  if (c.points.length < 1 || !c.points.every(filled)) missing.push("points");
  if (!filled(c.cta)) missing.push("cta");
  if (!/^\/[a-z0-9/-]*$/.test(c.path) || c.path === "/") missing.push("path");
  return missing;
}

/** Abschnitt zeigen? Nur eingeschaltet und vollständig. */
export const challengeOn = (c: Challenge = CHALLENGE): boolean => c.enabled && challengeMissing(c).length === 0;

/** Startdatum für die Anzeige, 11.01.2027 */
export const challengeDate = (c: Challenge = CHALLENGE): string => c.start.split("-").reverse().join(".");
