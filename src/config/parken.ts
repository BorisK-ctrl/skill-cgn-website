/*
 * Parken im Parkhaus Brückenstraße (Boris 24.12.2026), eine Quelle für Startseite, /mitgliedschaft, Personal Training und Mails.
 * Rein, ohne Imports: Netlify Functions dürfen diese Datei mitbündeln.
 * Zwei Regeln: SKILL PARKEN (src/config/offers.ts) 4 Mal im Monat je bis zu 2 Stunden, Personal Training bis zu 2 Stunden je Termin.
 * Adresse, Öffnung und Einfahrtshöhe laut Stadt Köln (Liste der Parkhäuser, geprüft 24.12.2026). Parkgebühren stehen hier nie, die legt das
 * Parkhaus fest. Die alte Konstante PARKING (src/lib/tarife.ts) gehört zu den Tarifen bis 30.11.2026.
 */
export const PARKHAUS = {
  name: "Parkhaus Brückenstraße", street: "Ludwigstraße\u00a01", city: "50667 Köln", walk: "2 Minuten zu Fuß",
  open: "Rund um die Uhr geöffnet", height: "1,90 m",
  maps: "https://www.google.com/maps/dir/?api=1&destination=Parkhaus%20Br%C3%BCckenstra%C3%9Fe%2C%20Ludwigstra%C3%9Fe%201%2C%2050667%20K%C3%B6ln&travelmode=driving",
} as const;
/** Der Weg, drei Schritte. Das Ticket entwertet das Team an der Rezeption. */
export const PARK_STEPS: readonly (readonly [string, string])[] = [
  ["Einfahren", `${PARKHAUS.name}, Einfahrt ${PARKHAUS.street}. Ticket ziehen und mitnehmen.`],
  ["Rüberlaufen", "Die Ludwigstraße runter, über den Perlenpfuhl in die Herzogstraße. Nach 2 Minuten bist du da."],
  ["Ticket zeigen", "An der Rezeption in der Herzogstraße 16 bis 20. Wir entwerten es für dich."],
];
export const PARK_SKILL = "4 Mal im Monat parken, je bis zu 2 Stunden.";
export const PARK_PT = "Parken inklusive, bis zu 2 Stunden je Termin.";
export const PARK_SMALL = `Gilt im ${PARKHAUS.name}, ${PARKHAUS.street}, in SKILL PARKEN 4 Mal im Kalendermonat und bei jedem Personal Training, je bis zu 2 Stunden. Längere Parkzeit zahlst du am Automaten.`;
export const PARK_FAQ = { q: "Wo kann ich parken?", a: `Im ${PARKHAUS.name}, ${PARKHAUS.street}, ${PARKHAUS.walk} vom Gym. Mit SKILL PARKEN sind 4 Mal im Monat je bis zu 2 Stunden drin, beim Personal Training bis zu 2 Stunden je Termin. Einfahrtshöhe ${PARKHAUS.height}.` } as const;
/** Zeile für Bestätigung und Erinnerung zum Personal Training */
export const PARK_PT_MAIL = `Parken ist inklusive, bis zu 2 Stunden. ${PARKHAUS.name}, ${PARKHAUS.street}. Zieh ein Ticket und zeig es an der Rezeption.`;
