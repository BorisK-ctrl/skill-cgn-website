/* Startmonat (Empfehlungsaktion Weihnachten 2026): Mitglieder verschenken einen Monat bei SKILL über ihren persönlichen Link /s/<code>.
   Code = Vorname klein + "-" + Mitgliedsnummer ohne "1-", etwa /s/sanja-1234. Keine Liste im Repo (öffentlich): Name und Nummer stehen im Link.
   Ein gefälschter Link zeigt höchstens einen anderen Vornamen und schreibt eine falsche Nummer an den Interessenten. Die Belohnung prüft das Team
   in Magicline, bevor es einen Monat gutschreibt (nach der zweiten bezahlten Rate des Freundes).
   Genutzt von src/pages/Startmonat.tsx, netlify/functions/probetraining-start.mts und netlify/edge-functions/startmonat-vorschau.ts. */

export interface Giver { code: string; name: string; num: string }
/* Auch so, wie die Magicline-Serienmail den Link baut (#Vorname-#Kundenmitgliedsnummer): "Sanja Carina-1-9193".
   Dann zählt der erste Vorname, und die "1-" vor der Mitgliedsnummer fällt weg. */
const CODE = /^([\p{L}]{2,20})(?:[ +.'\p{L}-]*?)-(?:1-)?(\d{1,6})$/u;
/* Nummer zuerst, für die Serienmail: #Kundenmitgliedsnummer-#Vorname, etwa "1-9193-Sanja Carina". Schneidet ein Mailprogramm oder WhatsApp
   den Link am Leerzeichen ab, bleibt "1-9193-Sanja" übrig, und der Link funktioniert trotzdem. */
const CODE_NUM_FIRST = /^(?:1-)?(\d{1,6})-([\p{L}]{2,20})(?:[ .'\p{L}-]*)$/u;

/** Code aus dem Link prüfen. Nur Buchstaben im Namen, Nummer bis 6 Stellen. */
export function parseCode(raw: unknown): Giver | null {
  let s = String(raw ?? "").trim().replace(/\+/g, " ");
  try { s = decodeURIComponent(s); } catch { return null; }
  if (s.length > 60) return null;
  const low = s.toLowerCase().normalize("NFC");
  const n = low.match(CODE_NUM_FIRST);
  const m = n ? [n[0], n[2], n[1]] : low.match(CODE);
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
    ["1\u00a0Monat", "gratis trainieren"],
    ["3D-Scan", "zum Start"],
    ["Dein Plan nach\u00a0Maß", "gemessen und perfekt für dich zugeschnitten"],
    ["Coach-Check", "nach einem\u00a0Monat"],
  ] as const,
};
