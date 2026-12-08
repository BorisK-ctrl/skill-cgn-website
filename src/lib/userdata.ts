/*
 * Kundendaten für erweiterte Conversions von Google Ads (src/lib/gads.ts, ENHANCED_CONVERSIONS): E-Mail und Telefon im Klartext normalisieren,
 * Google hasht selbst. Unplausible Werte ergeben undefined, dann geht das Feld nicht mit.
 * Rein, ohne Browser und ohne import.meta: der Node-Test scripts/test-userdata.mjs lädt die Datei direkt.
 */

/** E-Mail kleingeschrieben und getrimmt, nur wenn plausibel (genau ein @, Punkt in der Domain, keine Leerzeichen). Sonst undefined. */
export function normEmail(raw?: string | null): string | undefined {
  if (typeof raw !== "string") return undefined;
  const v = raw.trim().toLowerCase();
  if (!v || /\s/.test(v)) return undefined;
  const parts = v.split("@");
  if (parts.length !== 2 || !parts[0]) return undefined;
  /* Domain mit Punkt und ohne leere Teile, also nicht max@.de, max@beispiel. oder max@beispiel..de */
  return /^[^.]+(\.[^.]+)+$/.test(parts[1]) ? v : undefined;
}

/** Telefon als E.164 (+ und 8 bis 15 Ziffern), Standard Deutschland. Sonst undefined. Lieber kein Wert als ein falscher: geraten wird nicht.
 *  Erlaubt sind nach einem optionalen "tel:" nur Ziffern, Leerzeichen, - . ( ) und ein + ganz vorn. Buchstaben (ext, mobil), Komma, Semikolon
 *  oder ein zweites + ergeben undefined, ebenso ein / außer direkt nach einer Vorwahl mit 0 ("0151 / 2345678"), sonst wären es oft zwei Nummern.
 *  "(0)" nach der Ländervorwahl fällt weg, außer bei Italien (+39), dort gehört die 0 zur Nummer. 00 am Anfang wird +, 0 am Anfang wird +49.
 *  Ohne +, 00 und 0 nur eindeutige deutsche Handynummern (15x, 16x, 17x, mit oder ohne 49 davor), alles andere ist mehrdeutig und ergibt undefined. */
export function normPhone(raw?: string | null): string | undefined {
  if (typeof raw !== "string") return undefined;
  let v = raw.trim().replace(/^tel:/i, "").trim();
  if (!v || /[^\d\s+\-.()/]/.test(v) || /\+/.test(v.slice(1))) return undefined;
  const slash = v.split("/");
  if (slash.length > 2 || (slash.length === 2 && !/^\(?0\d{2,5}\)?$/.test(slash[0].replace(/\s/g, "")))) return undefined;
  v = v.replace(/\(\s*0\s*\)/g, /^(\+|00)\s*39/.test(v) ? "0" : "");
  let d = v.replace(/\D/g, "");
  if (!d) return undefined;
  if (v.startsWith("+")) d = "+" + d;
  else if (d.startsWith("00")) d = "+" + d.slice(2);
  else if (d.startsWith("0")) d = "+49" + d.slice(1);
  else if (/^49(1[5-7]\d{8,9})$/.test(d)) d = "+" + d;
  else if (/^1[5-7]\d{8,9}$/.test(d)) d = "+49" + d;
  else return undefined;
  /* +49 0151 … ohne Klammern: nach der deutschen Vorwahl gehört keine 0 mehr zur Nummer */
  d = d.replace(/^\+490+/, "+49");
  return /^\+[1-9]\d{7,14}$/.test(d) ? d : undefined;
}
