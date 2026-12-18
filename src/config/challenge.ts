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
  /* Kurzformen mit Wochentag für Zeitstrahl, Band und Garantie (Wochentage mit date geprüft, Teilnahmebedingungen Nr. 4, 7 und 8) */
  /* Wochentag und Datum mit geschütztem Leerzeichen (\u00a0), damit nie "Mo" am Zeilenende und "28.12." in der nächsten Zeile steht */
  signupShort: "Do\u00a031.12.", startShort: "Sa\u00a002.01.", endShort: "Fr\u00a012.02.",
  scan1Long: "Mo\u00a028.12. bis Sa\u00a002.01.", scan2Long: "Mo\u00a008.02. bis Fr\u00a012.02.",
  claimUntil: "Fr\u00a019.02.2027", refundUntil: "Fr\u00a026.02.2027", minSeats: 8, cancelUntil: "Fr\u00a001.01.",
  /* Zählen die 6 Wochen der Garantie von Samstag bis Freitag ab 02.01.? Erst wenn Boris das bestätigt und der Anwalt Nr. 7 ergänzt hat,
     zeigen Zeitstrahl und Hub die Daten je Woche. Bis dahin nur "Woche 1" bis "Woche 6" (Kalenderwochen gingen nicht: aus KW 53 fielen
     nur Sa 02.01. und So 03.01. in die Wertung). */
  weekDatesConfirmed: false,
  price: "290 €", memberPrice: "270 €", memberCode: "MEMBER270",
  /* Kauf: Stripe Payment Link (plink_1UnkciHMQZbugHGZNQU220fp, angelegt 17.12.2026). Pflichthaken für Teilnahmebedingungen und AGB, Feld für den
     Mitglieder-Code, schließt von selbst nach 20 bezahlten Plätzen. Nach der Zahlung: /challenge/danke, Mail an Käufer und Team (stripe-webhook.mts). */
  buy: "https://buy.stripe.com/14A00jawjd2TdYc2qX5EY0a",
  seats: 20,
  /* Vergebene Plätze. Das Team trägt die Zahl aus der Mywellness-Gruppe ein. null blendet den Zähler aus, unter SHOW_FROM ebenfalls.
     Eine erfundene Zahl wäre irreführende Werbung. */
  taken: null as number | null, showCounterFrom: 5,
  /* Stand der Zahl in taken als "TT.MM.", der Zähler nennt ihn ("X von 20 Plätzen vergeben, Stand TT.MM."). Ohne Stand kein Zähler. */
  takenDate: null as string | null,
  prizes: ["500 €", "3 Monate SKILL Mitgliedschaft", "3 Monate GYM Mitgliedschaft"],
  shop: "https://widgets.mywellness.com/shop/gymzzkoeln",
  booking: "https://widgets.mywellness.com/facility/gymzzkoeln",
  ranking: "https://widgets.mywellness.com/gymzzkoeln/challenges",
} as const;

/** Anmeldung offen bis einschließlich signupEnd (Berliner Datum JJJJ-MM-TT, src/lib/datum.ts campaignToday). */
export const challengeSignupOpen = (today: string) => today <= CHALLENGE.signupEnd;

/** Alle Plätze vergeben (nur mit echter Zahl in taken). taken als Parameter für Tests, sonst aus CHALLENGE. */
export const challengeSoldOut = (taken: number | null = CHALLENGE.taken): boolean => taken !== null && taken >= CHALLENGE.seats;

/** Buchbar: Anmeldung offen und nicht ausgebucht. Nur dann werben Startseite, Leiste und Navbar für die Challenge. */
export const challengeBuyable = (today: string, taken: number | null = CHALLENGE.taken) => challengeSignupOpen(today) && !challengeSoldOut(taken);

/** Preis als Zahl für Messereignisse (290 aus "290 €"). */
export const challengePriceValue = (): number => Number(CHALLENGE.price.replace(/[^\d,]/g, "").replace(",", "."));

/** Zähler der vergebenen Plätze, nur mit echter Zahl ab showCounterFrom und mit Stand, sonst null. Ohne Schlusspunkt: Den Punkt setzt der
 *  Satz ("Stand 20.12." und nicht "Stand 20.12.."), auch wenn das Team den Stand mit oder ohne Punkt einträgt. */
export const challengeCounter = (taken: number | null = CHALLENGE.taken, takenDate: string | null = CHALLENGE.takenDate): string | null =>
  taken !== null && taken >= CHALLENGE.showCounterFrom && takenDate
    ? `${taken} von ${CHALLENGE.seats} Plätzen vergeben, Stand ${takenDate.trim().replace(/\.$/, "")}` : null;

const WD = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
const short = (t: number) => { const d = new Date(t); return `${WD[d.getUTCDay()]} ${String(d.getUTCDate()).padStart(2, "0")}.${String(d.getUTCMonth() + 1).padStart(2, "0")}.`; };
/** Die 6 Wochen der Wertung ab startDay in Schritten von 7 Tagen, Samstag bis Freitag: [{ n: 1, from: "Sa 02.01.", to: "Fr 08.01." }, ...].
 *  Rechnet in UTC, damit Zeitzone und Sommerzeit nichts verschieben. */
export function challengeWeeks(): { n: number; from: string; to: string }[] {
  const t0 = Date.parse(CHALLENGE.startDay + "T00:00:00Z");
  return [0, 1, 2, 3, 4, 5].map(i => ({ n: i + 1, from: short(t0 + i * 7 * 86400000), to: short(t0 + (i * 7 + 6) * 86400000) }));
}
/** Laufende Woche der Wertung (1 bis 6) an einem Berliner Kalendertag "JJJJ-MM-TT", sonst null */
export function challengeWeekOn(today: string): number | null {
  if (today < CHALLENGE.startDay || today > CHALLENGE.endDay) return null;
  return Math.floor((Date.parse(today + "T00:00:00Z") - Date.parse(CHALLENGE.startDay + "T00:00:00Z")) / (7 * 86400000)) + 1;
}

/* Kurzfassung der Garantie nach Nr. 7 der Teilnahmebedingungen, eine Quelle für /challenge und den Hub (wortgleich, Vorlage für den Anwalt).
   Nummern statt Häkchen: Ein Häkchen vor "weder ... noch" läse sich wie ein erreichtes Ziel. */
const NB = "\u00a0";
export const CHALLENGE_GUARANTEE = {
  intro: "Du bekommst den gezahlten Preis zurück, wenn alle vier Punkte zutreffen.",
  points: [
    `Du hast in jeder der 6${NB}Wochen mindestens 2${NB}Mal im Studio eingecheckt.`,
    "Du hast deinen Trainingsplan vollständig absolviert und in der App abgehakt.",
    "Du hast beide Scans im Studio gemacht.",
    `Zwischen den beiden Scans hast du trotzdem weder mindestens 1${NB}Prozentpunkt Körperfett verloren noch mindestens 1${NB}kg Muskelmasse aufgebaut.`,
  ],
  small: `Es zählen allein die Werte des 3D Scanners im Studio. Melde den Anspruch bis ${CHALLENGE.claimUntil} in Textform an, zum Beispiel per E-Mail an info@skill-studios.com. Wir erstatten bis ${CHALLENGE.refundUntil} auf das Zahlungsmittel deines Kaufs. Der Gewinner des Geldpreises bekommt keine Erstattung.`,
} as const;

/* Titel und Beschreibung, gleich im vorgerenderten Kopf (src/routes.ts) und im Browser (usePageMeta). Ohne Garantie: Sie stünde dort
   ohne ihre Bedingungen. Komma statt Gedankenstrich vor SKILL CGN. */
export const CHALLENGE_META = {
  title: `Six Week Challenge Köln, ${CHALLENGE.prizes[0]} für Platz 1, SKILL CGN`,
  description: `6 Wochen Training mit Plan, 12 Kurse und zwei 3D Körperscans in Köln. Wer bis ${CHALLENGE.endShort.slice(3)} im Studio die meisten MOVEs sammelt, gewinnt ${CHALLENGE.prizes[0]}. ${CHALLENGE.price} einmalig inkl. MwSt., kein Abo. Anmeldung bis ${CHALLENGE.signupShort.slice(3)}`,
  /* Ohne Kaufmöglichkeit kein Preis und keine Anmeldung im Kopf (wie endedTitle und endedText bei START 39). Geschlossen mit noindex. */
  soldOutTitle: "Six Week Challenge Köln, ausgebucht, SKILL CGN",
  soldOutDescription: `Alle ${CHALLENGE.seats} Plätze der Six Week Challenge 2027 bei SKILL CGN in Köln sind vergeben. Die Challenge läuft vom ${CHALLENGE.range}.`,
  closedTitle: "Six Week Challenge Köln, Anmeldung geschlossen, SKILL CGN",
  closedDescription: `Die Anmeldung zur Six Week Challenge 2027 bei SKILL CGN in Köln ist geschlossen. Die Challenge läuft vom ${CHALLENGE.range}, die Siegerehrung ist am ${CHALLENGE.finale}`,
  image: "/img/challenge/og-challenge.jpg",
  dankeTitle: "Du bist dabei, Six Week Challenge, SKILL CGN",
  hubTitle: "Challenge Hub, Six Week Challenge, SKILL CGN",
} as const;

/** Kopf von /challenge je Zustand, eine Quelle für das Vorrendern (src/routes.ts, Build-Datum) und den Browser (usePageMeta) */
export function challengeMetaFor(today: string, taken: number | null = CHALLENGE.taken) {
  /* Geschlossen ohne das werbende Vorschaubild (es zeigt die Headline und "20 Plätze"), dann das allgemeine Bild der Website */
  if (!challengeSignupOpen(today)) return { title: CHALLENGE_META.closedTitle, description: CHALLENGE_META.closedDescription, robots: "noindex,follow", image: "/img/og.jpg" };
  if (challengeSoldOut(taken)) return { title: CHALLENGE_META.soldOutTitle, description: CHALLENGE_META.soldOutDescription, robots: "index,follow", image: CHALLENGE_META.image };
  return { title: CHALLENGE_META.title, description: CHALLENGE_META.description, robots: "index,follow", image: CHALLENGE_META.image };
}
