/*
 * Shop-Produkte (aus manus-src/server/stripe.ts, Preise in Cent).
 * Zahlung über Stripe Payment Links: pro Produkt einen Link im Stripe-Dashboard anlegen und hier eintragen.
 * Weiterleitung nach Zahlung: https://skill-studios.com/shop/danke?p=<id>&session_id={CHECKOUT_SESSION_ID}
 * Solange paymentLink leer ist, führt der Kaufknopf zu WhatsApp. Ausnahme Personal Training: ohne Link nicht kaufbar (isBuyable).
 */
export interface ShopProduct {
  id: string; name: string; description: string; price: number; originalPrice?: number;
  category: "trial" | "ticket" | "pass" | "pt" | "aktion"; features: string[]; popular?: boolean; oneTimeOnly?: boolean; perUnit?: string;
  /** Personal Training: Anzahl Einheiten der Karte (Preis je Einheit und Ersparnis gegenüber dem Einzeltermin auf /personal-training) */
  units?: number;
  paymentLink: string;
}
/*
 * PLATZHALTER Einzeltermin 110 €: Hier den NEUEN Stripe Payment Link (110 €) eintragen, entweder als Netlify/.env-Variable
 * VITE_STRIPE_LINK_PT_SINGLE=https://buy.stripe.com/... oder direkt in PT_SINGLE_LINK_MANUAL. Weiterleitung im Link wie oben (?p=pt-single&session_id=...).
 * Solange beides leer ist, ist der Einzeltermin im Shop und auf /personal-training NICHT kaufbar (der alte Link über 120 € wird bewusst nicht mehr benutzt).
 */
const PT_SINGLE_LINK_MANUAL = "https://buy.stripe.com/7sY14n5bZ1kb9HW1mT5EY09"; // plink_1UhCfGHMQZbugHGZ51ysgiCu, 110 €, angelegt 29.11.2026
const PT_SINGLE_LINK = (import.meta.env.VITE_STRIPE_LINK_PT_SINGLE || PT_SINGLE_LINK_MANUAL).trim();
export const SHOP_PRODUCTS: ShopProduct[] = [
  /* Aktion Black Month (2.11. bis 30.11.2026): Einmalzahlung, eigene Seite /blackmonth, nicht im Shop-Raster. Link aus .env VITE_STRIPE_LINK_BLACKMONTH (scripts/stripe-blackmonth.mjs legt ihn an). */
  { id: "black-month", name: "Black Month: 6 Monate Gym", description: "ONLY GYM. 6 Monate Gym für 149 € Einmalzahlung, buchbar 2.11. bis 30.11.2026.", price: 14900, category: "aktion",
    features: ["6 Monate Gym", "149 € einmalig, keine Folgekosten", "Nur Gym, keine Classes", "Buchbar 2. bis 30. November 2026"], paymentLink: (import.meta.env.VITE_STRIPE_LINK_BLACKMONTH || "").trim() },
  { id: "trial-pass", name: "Trial Pass", description: "3 Kurse zum Kennenlernen. Teste SKILL ohne Abo, einmalig pro Person.", price: 2900, originalPrice: 6000, category: "trial", oneTimeOnly: true,
    features: ["3 Kurse deiner Wahl", "Alle Formate verfügbar", "Coaching durch unsere Trainer", "Gültig für 3 Wochen", "Nur 9,67 € pro Kurs"], paymentLink: "https://buy.stripe.com/14A00j5bZ4wn6vKc1x5EY00" },
  { id: "drop-in", name: "Drop In", description: "1 Kurs deiner Wahl. Flexibel, spontan, ohne Bindung.", price: 2000, category: "ticket",
    features: ["1 Kurs deiner Wahl", "Alle Formate verfügbar", "Trainingshandtuch inklusive", "Sofort einlösbar"], paymentLink: "https://buy.stripe.com/8x27sLdIv0g7cU86Hd5EY04" },
  { id: "5-pass", name: "5 Pass", description: "5 Kurse innerhalb von 6 Wochen. Flexibel und günstiger als Einzeltickets.", price: 9000, category: "pass", popular: true,
    features: ["5 Kurse deiner Wahl", "Gültig für 6 Wochen", "Alle Formate verfügbar", "Trainingshandtuch inklusive", "18 € pro Kurs statt 20 €"], paymentLink: "https://buy.stripe.com/4gM14ncEr4wn2fuc1x5EY01" },
  { id: "10-pass", name: "10 Pass", description: "10 Kurse. Maximale Flexibilität zum besten Preis pro Einheit.", price: 17000, category: "pass",
    features: ["10 Kurse deiner Wahl", "Gültig für 12 Wochen", "Alle Formate verfügbar", "Trainingshandtuch inklusive", "17 € pro Kurs statt 20 €"], paymentLink: "https://buy.stripe.com/8x28wP0VJ9QH7zO9Tp5EY05" },
  /* Personal Training (Stand 2026-11-29, Boris): immer 45 Min 1:1, inklusive 3D Scan und Trainingsplanung für 6 Wochen. Einzeln 110 €, 5er 500 €, 10er 900 €.
     Coaches Nic, Peter, Boris. Den ersten Termin wählt der Kunde direkt nach dem Kauf auf /shop/danke (dieselbe Buchung wie die ungelistete
     PT-Seite: ProbetrainingBooking kind="personaltraining", nur Boris, 12 bis 20 Uhr, live aus Google).
     Geld-zurück-Garantie nur für 5er- und 10er-Karte (wie im Kleingedruckten auf /personal-training), beim Einzeltermin nicht. Entscheidung Boris offen. */
  { id: "pt-single", units: 1, name: "Einzeltermin", description: "1 × 45 Minuten 1:1", price: 11000, category: "pt", perUnit: "45 Minuten, einmalig",
    features: ["45 Minuten 1:1 mit deinem Coach", "3D Scan inklusive", "Trainingsplanung für 6 Wochen"], paymentLink: PT_SINGLE_LINK },
  { id: "pt-5er", units: 5, name: "5er-Karte", description: "5 × 45 Minuten 1:1", price: 50000, category: "pt", perUnit: "100 € je Einheit à 45 Minuten",
    features: ["5 × 45 Minuten 1:1 mit deinem Coach", "3D Scan inklusive", "Trainingsplanung für 6 Wochen", "Erfolgsversprechen, sonst Geld zurück"], paymentLink: "https://buy.stripe.com/bJe8wPdIvgf51bq3v15EY02" },
  { id: "pt-10er", units: 10, name: "10er-Karte", description: "10 × 45 Minuten 1:1", price: 90000, category: "pt", popular: true, perUnit: "90 € je Einheit à 45 Minuten",
    features: ["10 × 45 Minuten 1:1 mit deinem Coach", "3D Scan inklusive", "Trainingsplanung für 6 Wochen", "Erfolgsversprechen, sonst Geld zurück"], paymentLink: "https://buy.stripe.com/4gM9AT9sffb107m9Tp5EY03" },
];
export const shopPrice = (cents: number) => `${(cents / 100).toLocaleString("de-DE", { minimumFractionDigits: cents % 100 ? 2 : 0 })} €`;
export const findProduct = (id: string | null) => SHOP_PRODUCTS.find(p => p.id === id) || null;
/** Online kaufbar? Personal Training nur mit Stripe-Link (Einzeltermin: erst, wenn der neue 110-€-Link eingetragen ist). */
export const isBuyable = (p: ShopProduct) => p.category !== "pt" || !!p.paymentLink;
/** Personal Training: günstigster Preis je Einheit in Cent (heute die 10er-Karte), für "ab 90 € je Einheit" auf /personal-training und in der Leiste unten. */
export const ptMinPerUnit = () => Math.min(...SHOP_PRODUCTS.filter(p => p.category === "pt").map(p => Math.round(p.price / (p.units ?? 1))));
/** WhatsApp-Text für Fragen zum Personal Training (Seite /personal-training und Leiste unten). */
export const PT_WHATSAPP_TEXT = "Hallo, ich interessiere mich für Personal Training bei SKILL CGN.";
