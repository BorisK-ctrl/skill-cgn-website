/*
 * Weihnachtsgutschein SKILL CGN (Entscheidung Boris 2.12.2026): zwei Gutscheine, personalisiert mit Name, Widmung und Absender.
 * Verkauf 7.12.2026 bis 24.12.2026, 12 Uhr (Berliner Zeit). Kauf online über Stripe Checkout (/api/gift/checkout), Einlösen auf /einloesen.
 * Gutscheine gelten 3 Jahre (gesetzliche Frist). Wir empfehlen den Start bis 31.3.2027.
 * Von Server (netlify/functions) und Browser genutzt, deshalb ohne Browser- oder Node-Abhängigkeiten.
 */
export type GiftTier = "39" | "75";
export interface GiftTierInfo { id: GiftTier; price: number; cents: number; title: string; short: string; items: string[]; afterRedeem: string; staffTodo: string }
export const GIFT_TIERS: Record<GiftTier, GiftTierInfo> = {
  "39": { id: "39", price: 39, cents: 3900, title: "3 Kurse und Körperscan", short: "Der Einstieg",
    items: ["3 Kurse deiner Wahl, Coach in jeder Class", "3D Körperscan mit Coach-Gespräch zum Start", "Getränke, Handtuch und Dusche"],
    afterRedeem: "3 Kurse innerhalb von 4 Wochen ab dem Scan",
    staffTodo: "In MyWellness anlegen und 3 Kurse laden, gültig 4 Wochen ab Scan" },
  "75": { id: "75", price: 75, cents: 7500, title: "1 Monat SKILL", short: "Das große Geschenk",
    items: ["4 Wochen Gym komplett", "4 Kurse, Coach in jeder Class", "3D Körperscan mit Coach-Gespräch zum Start und zweiter Scan am Ende", "Getränke, Handtuch und Dusche"],
    afterRedeem: "4 Wochen SKILL ab dem Scan, mit 4 Kursen",
    staffTodo: "In MyWellness anlegen, 4 Wochen Gym und 4 Kurse laden, ab Scan. Zweiten Scan in Woche 4 einplanen" },
};
/** Im Verkauf (Boris 6.12.2026, 17:29: "75 € ausschalten, wir machen nur das kleine Paket"). 75 bleibt definiert, damit Code und Anzeige alter Daten funktionieren. */
export const GIFT_ON_SALE: GiftTier[] = ["39"];
export const GIFT = {
  saleStart: "2026-12-06T18:00:00+01:00", // vorgezogen (Boris 6.12.2026, 18:11: "jetzt gleich rein")
  saleEnd: "2026-12-24T12:00:00+01:00",
  startRecommendedBy: "31.3.2027",
  validity: "3 Jahre",
  dedicationMax: 200,
  nameMax: 40,
  pixelName: "Weihnachtsgutschein",
  /** Studio zu (Boris, 3.12.2026): 24.12., 25.12., 1.1. Karte an der Theke nur bis zum Ende der Bestellfrist, damit sie vor Heiligabend abholbar ist. */
  closedText: "Am 24.12., 25.12. und 1.1. ist das Studio geschlossen.",
  thekeOrderUntil: "2026-12-22T23:59:59+01:00",
} as const;
export const thekeOpen = (now = Date.now()) => now <= Date.parse(GIFT.thekeOrderUntil);
export const giftSaleState = (now = Date.now()): "before" | "open" | "ended" =>
  now < Date.parse(GIFT.saleStart) ? "before" : now >= Date.parse(GIFT.saleEnd) ? "ended" : "open";
/* Werbung für den Gutschein (Banner, Knöpfe, feste Leiste und Teaser im Shop über usePromo und useXmasDay in src/lib/blackweek.ts) läuft an den
   Tagen der Aktion und nur, solange der Verkauf offen ist. Sie endet am 24.12. um 12 Uhr mit dem Verkauf. Vorher lief sie bis Mitternacht weiter,
   und wer dann klickte, las auf /weihnachten, dass der Verkauf vorbei ist (Prüfung 16.12.2026). today ist das Berliner Datum (JJJJ-MM-TT), now die
   Uhrzeit in ms. Test npm run test:gutschein. */
export const XMAS_DAYS = { start: "2026-12-06", end: "2026-12-24" } as const;
export const giftPromoOn = (today: string, now: number) => today >= XMAS_DAYS.start && today <= XMAS_DAYS.end && now < Date.parse(GIFT.saleEnd);
/** Emojis und Steuerzeichen raus (die Schriften im Gutschein haben keine Emojis), Leerraum glätten. */
export const cleanGiftText = (s: unknown, max: number) => String(s ?? "")
  .replace(/[\p{Extended_Pictographic}‍️\u{1F3FB}-\u{1F3FF}]/gu, "")
  .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, "")
  .replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);
/** Code-Format SKILL-XXXX-XXXX, ohne leicht verwechselbare Zeichen. */
export const GIFT_CODE = /^SKILL-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/;
export const normGiftCode = (s: string) => {
  const raw = String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^SKILL/, "");
  return raw.length === 8 ? `SKILL-${raw.slice(0, 4)}-${raw.slice(4)}` : "";
};
