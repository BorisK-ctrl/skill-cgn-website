/* SKILL Six Week Challenge 2027. Verkauf, Gruppe und Wertung laufen in Mywellness (Produkt "SKILL SIX WEEK CHALLENGE 2027",
   Käufer landen automatisch in der gleichnamigen Gruppe, nur diese Gruppe nimmt an der Challenge teil). Die Website verlinkt und
   bettet nur ein. Preis und Termine stehen deshalb hier und müssen zum Produkt in Mywellness passen (Stand 17.12.2026, Boris). */
/* Zwei Wellen (Boris 20.12.2026): Welle 1 startet am 02.01., Welle 2 am 16.01. Jede Welle hat eigene 20 Plätze, eine eigene Rangliste, eigene
   Preise und einen eigenen Zahlungslink. Die Welle eines Käufers ergibt sich aus dem Zahlungslink (netlify/functions/lib/challenge.ts).
   Der Halbzeit-Scan von Welle 2 liegt vor Weiberfastnacht (04.02.2027), der Schlussscan nach Karneval. Website und Server lesen dieselbe Liste.
   signupEnd und die Tage als ISO für Rechnungen, die Texte daneben für die Anzeige. */
/* Hauptschalter (Boris 27.12.2026: keine Teilnehmer, alles rausnehmen, nichts löschen, für ein späteres Mal behalten).
   live false: kein Menüpunkt, kein Hinweis bei den Tarifen, keine Challenge-Seiten (Weiterleitung auf /mitgliedschaft), kein Platz über einen
   Vertrag mit 12 Monaten, keine Erinnerungsmails. Wieder einschalten: 1. live auf true. 2. In WAVES neue Termine, Zahlungslinks und PDFs,
   stopped weg. 3. In netlify.toml den Block "Six Week Challenge pausiert" löschen. 4. Zahlungslinks in Stripe aktivieren oder neu anlegen.
   5. npm run test:startscan (prüft auch, dass Schalter und netlify.toml zusammenpassen). */
export const CHALLENGE_STATUS = { live: false };
export type WaveId = 1 | 2;
export interface Wave { id: WaveId; label: string; short: string; start: string; end: string; range: string; startIso: string; endIso: string;
  signupUntil: string; signupEnd: number; scan1: string; scan1From: string; scan1To: string; scan1Closed: string[]; scanMid: string; scan2: string;
  finale: string; finaleDate: string; claimUntil: string; refundUntil: string; buy: string; group: string; pdf: string;
  /** Anmeldung vorzeitig gestoppt: nicht mehr buchbar, auch kein Platz über einen Vertrag. Termine bleiben für Bedingungen und Altfälle. */
  stopped?: boolean }
export const WAVES: Wave[] = [
  { id: 1, label: "Start Sa 02.01.", short: "02.01.", start: "02.01.2027", end: "12.02.2027", range: "02.01. bis 12.02.2027", startIso: "2027-01-02", endIso: "2027-02-12",
    signupUntil: "Do 31.12.2026", signupEnd: Date.parse("2026-12-31T22:59:59Z"), scan1: "28.12. bis 02.01.", scan1From: "2026-12-28", scan1To: "2027-01-02", scan1Closed: ["2027-01-01"],
    scanMid: "21.01. bis 23.01.", scan2: "08.02. bis 12.02.", finale: "Sa 13.02.", finaleDate: "13.02.2027", claimUntil: "14.03.2027", refundUntil: "",
    buy: "https://buy.stripe.com/14A00jawjd2TdYc2qX5EY0a", group: "SKILL SIX WEEK CHALLENGE 2027", pdf: "/docs/six-week-challenge-ablauf.pdf",
    /* Boris 27.12.2026: Start 02.01. aus dem Verkauf, 0 Käufer. */
    stopped: true },
  /* Zahlungslink plink_1UopANHMQZbugHGZ538P3Qas (angelegt 20.12.2026), schließt nach 20 bezahlten Plätzen. */
  { id: 2, label: "Start Sa 16.01.", short: "16.01.", start: "16.01.2027", end: "26.02.2027", range: "16.01. bis 26.02.2027", startIso: "2027-01-16", endIso: "2027-02-26",
    signupUntil: "Do 14.01.2027", signupEnd: Date.parse("2027-01-14T22:59:59Z"), scan1: "11.01. bis 16.01.", scan1From: "2027-01-11", scan1To: "2027-01-16", scan1Closed: [],
    scanMid: "01.02. bis 03.02.", scan2: "22.02. bis 26.02.", finale: "Sa 27.02.", finaleDate: "27.02.2027", claimUntil: "28.03.2027", refundUntil: "",
    buy: "https://buy.stripe.com/28E8wPdIvbYPg6k8Pl5EY0b", group: "SKILL SIX WEEK CHALLENGE 2027 WELLE 2",
    /* Ablauf-PDF der Welle 2: dieselbe Quelle (scripts/pdf/challenge-ablauf-handy.html) mit den Terminen der Welle 2, auch als -a4 */
    pdf: "/docs/six-week-challenge-ablauf-start-1601.pdf" },
];
export const wave = (id: unknown): Wave => WAVES.find(w => w.id === Number(id)) || WAVES[0];
/** Wellen, für die man sich noch anmelden kann. */
export const openWaves = (now = Date.now()) => CHALLENGE_STATUS.live ? WAVES.filter(w => !w.stopped && now <= w.signupEnd) : [];
/** Die nächste offene Welle, nach dem letzten Anmeldeschluss die letzte. */
export const currentWave = (now = Date.now()) => openWaves(now)[0] || WAVES[WAVES.length - 1];
export const CHALLENGE = {
  name: "Six Week Challenge",
  /* Termine und Zahlungslink je Welle stehen in WAVES. Kauf: Stripe Payment Link je Welle, Pflichthaken für Teilnahmebedingungen und AGB,
     Feld für den Mitglieder-Code, schließt von selbst nach 20 bezahlten Plätzen. Nach der Zahlung: /challenge/danke, Mail an Käufer und Team
     (stripe-webhook.mts). seats = Plätze je Welle. */
  price: "290 €", memberPrice: "270 €", memberCode: "MEMBER270",
  seats: 20,
  /* Vergebene Plätze. Das Team trägt die Zahl aus der Mywellness-Gruppe ein. null blendet den Zähler aus, unter SHOW_FROM ebenfalls.
     Eine erfundene Zahl wäre irreführende Werbung. */
  taken: null as number | null, showCounterFrom: 5,
  prizes: ["500 €", "3 Monate SKILL Mitgliedschaft", "3 Monate GYM Mitgliedschaft"],
  shop: "https://widgets.mywellness.com/shop/gymzzkoeln",
  booking: "https://widgets.mywellness.com/facility/gymzzkoeln",
  ranking: "https://widgets.mywellness.com/gymzzkoeln/challenges",
} as const;
