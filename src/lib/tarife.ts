/* START-39-Texte (bis 31.12.2026) und Parken. Die Tarifleiter GYM, SKILL, PERFORMANCE steht in src/config/offers.ts. */
/** Regel für START 39, steht im Preisblock, im Checkout vor der Unterschrift und in der FAQ. */
export const START39_OFFER = "39 € je 4 Wochen. 4 Classes im Monat. Monatlich kündbar. Getränke, Dusche und Handtuch inklusive.";
export const START39_RULE = "Nur für Neukunden. 1 Monat Mindestlaufzeit, verlängert sich automatisch um jeweils 1 Monat zu 39 €, kündbar mit 1 Monat Frist zum Laufzeitende.";
export const START39_RULE_SHORT = "monatlich kündbar, 1 Monat Mindestlaufzeit";

/** Parken, eine Quelle für alle Seiten. Ab 1.12.2026 nur in PERFORMANCE: 2 Stunden je Besuch, höchstens 1 Besuch pro Tag. */
export const PARKING = {
  garage: "Parkhaus Brückenstraße", address: "Ludwigstraße 1", walk: "2 Minuten zu Fuß", perVisit: "2 Stunden je Besuch",
  faqQ: "Kann ich bei euch parken?",
  faqA: "Mit PERFORMANCE ja. 2 Stunden je Besuch im Parkhaus Brückenstraße, Ticket an der Rezeption entwerten, höchstens 1 Besuch pro Tag.",
  smallPrint: "Gilt mit PERFORMANCE im Parkhaus Brückenstraße, Ludwigstraße 1. Ticket an der Rezeption entwerten, höchstens 1 Besuch pro Tag. Gilt, solange die Kooperation besteht.",
} as const;
