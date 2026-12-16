/*
 * Zahl und Einheit bleiben in einer Zeile (DESIGN.md, Schrift, Umbruch): zwischen Zahl und Einheit steht ein geschütztes Leerzeichen
 * (U+00A0), also "30\u00a0Minuten", "20\u00a0€", "22:00\u00a0Uhr". In Texten der Seiten steht es direkt im Quelltext (&nbsp; in JSX,
 * \u00a0 in Zeichenketten). npm run test:design prüft feste Texte in src/pages und src/components, ohne Rechtstexte und beendete oder
 * umgeleitete Seiten (UMBRUCH_SKIP). Was Hilfsfunktionen oder Daten liefern, sieht der Test nicht: die Preisformate in src/lib/magicline.ts
 * setzen es selbst, Texte aus Daten brauchen zusammen().
 * zusammen() setzt es erst beim Anzeigen, für Texte aus Daten, die auch Mails, Stripe oder Tests mit genauem Wortlaut nutzen
 * (src/config/offers.ts, src/lib/weihnachten.ts). Dort bleibt der Wortlaut unverändert.
 * Ohne React, damit Node-Tests die Datei direkt laden.
 */

/** Einheiten nach einer Zahl, auch Einzahl (1 Tag, 1 Monat, 1 Jahr). Dieselbe Liste nutzt npm run test:design. */
export const EINHEITEN = "€|EUR|Euro|Cent|%|Prozent|Uhr|Sekunden?|Sek\\.?|Minuten?|Min\\.?|Stunden?|Std\\.?|Tag(?:e[ns]?|es)?|Wochen?|Monat(?:e[ns]?|s)?|Jahr(?:e[ns]?|s)?|kg|km|cm|mm|m²|qm|kcal|Mal|Plätzen?|Platz|Personen|Person";

/** Zahl, normales Leerzeichen, Einheit als ganzes Wort */
export const ZAHL_EINHEIT = new RegExp(`(\\d) (?=(?:${EINHEITEN})(?![\\p{L}\\d]))`, "gu");

/** "Check-up alle 8 Wochen. 30 Minuten 1:1" wird "Check-up alle 8\u00a0Wochen. 30\u00a0Minuten 1:1" */
export const zusammen = (s: string) => s.replace(ZAHL_EINHEIT, "$1\u00a0");

/** Kurze Zusätze in schmalen Zellen ("1 Mal im Monat"): wie zusammen(), dazu bleiben die letzten zwei Wörter zusammen, damit kein Wort
 *  allein in der letzten Zeile steht. */
export const ohneEinzelwort = (s: string) => zusammen(s).replace(/ (?=\S+$)/u, "\u00a0");
