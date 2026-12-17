/* SKILL Six Week Challenge 2027. Verkauf, Gruppe und Wertung laufen in Mywellness (Produkt "SKILL SIX WEEK CHALLENGE 2027",
   Käufer landen automatisch in der gleichnamigen Gruppe, nur diese Gruppe nimmt an der Challenge teil). Die Website verlinkt und
   bettet nur ein. Preis und Termine stehen deshalb hier und müssen zum Produkt in Mywellness passen (Stand 17.12.2026, Boris). */
export const CHALLENGE = {
  name: "Six Week Challenge",
  start: "02.01.2027", end: "12.02.2027", range: "02.01. bis 12.02.2027",
  signupUntil: "Do 31.12.2026", scan1: "28.12. bis 02.01.", scan2: "08.02. bis 12.02.", finale: "Sa 13.02.",
  /* Dieselben Termine als Datum (JJJJ-MM-TT, Berliner Kalendertag) für Schalter und Countdown. Ab dem Tag nach signupEnd zeigt die
     Website keinen Kaufknopf mehr (challengeSignupOpen), der Neubau an diesem Tag steht in src/lib/umschalttage.ts. */
  signupEnd: "2026-12-31", startDay: "2027-01-02", endDay: "2027-02-12", finaleDay: "2027-02-13",
  price: "290 €", memberPrice: "270 €", memberCode: "MEMBER270",
  /* Kauf: Stripe Payment Link (plink_1UnkciHMQZbugHGZNQU220fp, angelegt 17.12.2026). Pflichthaken für Teilnahmebedingungen und AGB, Feld für den
     Mitglieder-Code, schließt von selbst nach 20 bezahlten Plätzen. Nach der Zahlung: /challenge/danke, Mail an Käufer und Team (stripe-webhook.mts). */
  buy: "https://buy.stripe.com/14A00jawjd2TdYc2qX5EY0a",
  seats: 20,
  /* Vergebene Plätze. Das Team trägt die Zahl aus der Mywellness-Gruppe ein. null blendet den Zähler aus, unter SHOW_FROM ebenfalls.
     Eine erfundene Zahl wäre irreführende Werbung. */
  taken: null as number | null, showCounterFrom: 5,
  prizes: ["500 €", "3 Monate SKILL Mitgliedschaft", "3 Monate GYM Mitgliedschaft"],
  shop: "https://widgets.mywellness.com/shop/gymzzkoeln",
  booking: "https://widgets.mywellness.com/facility/gymzzkoeln",
  ranking: "https://widgets.mywellness.com/gymzzkoeln/challenges",
} as const;

/** Anmeldung offen bis einschließlich signupEnd (Berliner Datum JJJJ-MM-TT, src/lib/datum.ts campaignToday). */
export const challengeSignupOpen = (today: string) => today <= CHALLENGE.signupEnd;

/** Alle Plätze vergeben (nur mit echter Zahl in taken) */
export const challengeSoldOut = (): boolean => CHALLENGE.taken !== null && CHALLENGE.taken >= CHALLENGE.seats;

/** Buchbar: Anmeldung offen und nicht ausgebucht. Nur dann werben Startseite, Leiste und Navbar für die Challenge. */
export const challengeBuyable = (today: string) => challengeSignupOpen(today) && !challengeSoldOut();

/** Preis als Zahl für Messereignisse (290 aus "290 €"). */
export const challengePriceValue = (): number => Number(CHALLENGE.price.replace(/[^\d,]/g, "").replace(",", "."));
