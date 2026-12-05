/* Startmonat (Empfehlungsaktion Weihnachten 2026): Mitglieder verschenken einen Monat bei SKILL über ihren persönlichen Link /s/<code>.
   Code = Vorname klein + "-" + Mitgliedsnummer ohne "1-", etwa /s/sanja-1234. Keine Liste im Repo (öffentlich): Name und Nummer stehen im Link.
   Ein gefälschter Link zeigt höchstens einen anderen Vornamen und schreibt eine falsche Nummer an den Interessenten. Die Belohnung prüft das Team
   in Magicline, bevor es einen Monat gutschreibt (nach der zweiten bezahlten Rate des Freundes).
   Genutzt von src/pages/Startmonat.tsx, netlify/functions/probetraining-start.mts und netlify/edge-functions/startmonat-vorschau.ts. */

export interface Giver { code: string; name: string; num: string }
const CODE = /^([\p{L}]{2,20})-(\d{1,6})$/u;

/** Code aus dem Link prüfen. Nur Buchstaben im Namen, Nummer bis 6 Stellen. */
export function parseCode(raw: unknown): Giver | null {
  let s = String(raw ?? "").trim();
  try { s = decodeURIComponent(s); } catch { return null; }
  const m = s.toLowerCase().normalize("NFC").match(CODE);
  if (!m) return null;
  const name = m[1].charAt(0).toLocaleUpperCase("de-DE") + m[1].slice(1);
  return { code: `${m[1]}-${m[2]}`, name, num: m[2] };
}

/** Code aus dem Pfad /s/<code> lesen. */
export function codeFromPath(pathname: string): Giver | null {
  const m = pathname.match(/^\/s\/([^/?#]+)\/?$/);
  return m ? parseCode(m[1]) : null;
}

/** Was im Termin, in der Teammail und in Magicline steht. */
export const giverNote = (g: Giver) => `Startmonat, geschenkt von ${g.name} (Mitglied 1-${g.num}, Code ${g.code})`;

export const STARTMONAT = {
  until: "31.1.2027",
  items: [
    ["1 Monat", "gratis trainieren"],
    ["3D-Scan", "zum Start"],
    ["Dein Plan nach Maß", "gemessen und perfekt für dich zugeschnitten"],
    ["Coach-Check", "nach einem Monat"],
  ] as const,
};
