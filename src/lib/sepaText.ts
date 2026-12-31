/*
 * SEPA-Mandatstext von Magicline lesen (GET /studio/<id>/rate/<Angebot>/sepa/agreement). Magicline liefert den Text heute als einfachen
 * JSON-String (geprüft am 27.12.2026 an allen vier Angeboten), früher war ein Objekt mit text, content oder agreement erwartet. Beides wird
 * gelesen. Fehlerseiten (HTML), leere oder zu kurze Antworten zählen nicht, dann nennt das Formular keinen Gläubiger.
 * Rein: ohne fetch und ohne import.meta.env, damit der Node-Test die Datei direkt lädt (npm run test:formular).
 */
const MIN = 60, MAX = 3000;

function clean(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.replace(/\s+/g, " ").trim();
  return t.length >= MIN && t.length <= MAX && !/<[a-z!/]/i.test(t) ? t : null;
}

/** Mandatstext aus der rohen Antwort, null ohne brauchbaren Text. */
export function parseSepaAgreement(raw: string): string | null {
  let j: unknown;
  try { j = JSON.parse(raw); } catch { return clean(raw); }
  if (j !== null && typeof j === "object") {
    const o = j as Record<string, unknown>;
    return clean(o.text) ?? clean(o.content) ?? clean(o.agreement);
  }
  return clean(j);
}
