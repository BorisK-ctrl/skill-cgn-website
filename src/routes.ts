/* Alle Routen mit Metadaten. Quelle für Prerendering, Sitemap-Abgleich und Client-Meta. */
import { START39, BACK39, start39Active, back39Active, endedTitle, endedText } from "./lib/campaigns";
import { berlinToday } from "./lib/datum";
import { tarifeActive, TARIFFS } from "./config/offers";
import { CHALLENGE_STATUS } from "./config/challenge";

/* START 39 und BACK 39 enden am 30.11.2026 (src/lib/campaigns.ts). Ein Build danach schreibt in den Kopf von /start39 und /back39 den
   beendeten Stand (noindex) und nennt START 39 nicht mehr bei /memberships. Ein Build bis 30.11. bleibt wie bisher. Stand ist der Tag des Builds.
   Deshalb baut netlify/functions/datum-neubau.mts an jedem Umschalttag (src/lib/umschalttage.ts: 1.12.2026 und der Tag nach dem Ende von
   START 39 bzw. BACK 39) kurz nach Mitternacht neu, über den Build Hook in BUILD_HOOK_URL. Fehlt die Variable, von Hand neu bauen (Push auf
   main oder npm run deploy). Bis dahin räumt der Browser veraltetes JSON-LD weg (useStaleJsonLd in src/lib/jsonld.tsx), Titel und
   Description setzt usePageMeta. */
const BUILD_DAY = berlinToday();
const START39_ON = start39Active(BUILD_DAY), BACK39_ON = back39Active(BUILD_DAY);
/* Tarifleiter ab 1.12.2026 (src/config/offers.ts), seit der Entscheidung von Boris am 14. und 15.12.2026 nur GYM und SKILL. Ein Build ab
   1.12.2026 schreibt bei /blackweek, /blackmonth und /memberships noindex in den Kopf (die Adressen leiten dann per Edge Function und im
   Browser auf /mitgliedschaft, src/lib/redirects.ts) und nimmt "Parken inklusive" aus der Description der Startseite (kein Tarif im Verkauf
   enthält Parken). Ein Build davor bleibt wie bisher. /mitgliedschaft/performance hat keine Seite mehr, die Adresse leitet auf
   /mitgliedschaft (GONE in src/lib/redirects.ts). */
const TARIFE_ON = tarifeActive(BUILD_DAY);
const moved = { title: "Mitgliedschaft bei SKILL CGN", description: "Unsere Tarife GYM und SKILL findest du unter Mitgliedschaft.", robots: "noindex,nofollow" };
const ended = (name: string, end: string) => ({ title: `${endedTitle(name)}, SKILL CGN`, description: endedText(end), robots: "noindex,nofollow" });

export interface RouteMeta { path: string; title: string; description: string; robots?: string; priority?: number; /** OG-Bild, Standard /img/og.jpg */ image?: string }
export const SITE_URL = "https://skill-studios.com";
export const ROUTES: RouteMeta[] = [
  { path: "/", title: "SKILL CGN, Dein Coach. Dein Plan. Training mit System in der Kölner Innenstadt", description: TARIFE_ON
    ? "Betreutes Training mit Coach in jeder Class, 3D Körperscan und Plan. Boutique Gym mit Technogym, zwei Minuten vom Neumarkt. Probetraining kostenlos."
    : "Betreutes Training mit Coach in jeder Class, 3D Körperscan und Plan. Boutique Gym mit Technogym, zwei Minuten vom Neumarkt, Parken inklusive. Probetraining kostenlos.", priority: 1.0 },
  START39_ON ? { path: "/start39", title: "START 39: Fitnessstudio in Köln für 39 € je 4 Wochen — SKILL CGN", description: `Fitnessstudio Köln, Neumarkt: 39 € je 4 Wochen, 4 Classes im Monat, monatlich kündbar, keine Aufnahmegebühr${TARIFE_ON ? "" : " statt 89 €"}, 3D Scan inklusive. Nur online, nur Neukunden.`, priority: 0.9 }
    : { path: "/start39", ...ended(START39.name, START39.end) },
  BACK39_ON ? { path: "/back39", title: "BACK 39 — SKILL CGN", description: "Willkommen zurück. 39 € alle vier Wochen, dauerhaft. Nur für ehemalige Mitglieder. Keine Aktivierungsgebühr, kostenloser 3D Scan.", robots: "noindex,nofollow" }
    : { path: "/back39", ...ended(BACK39.name, BACK39.end) },
  { path: "/scan", title: "Kostenloser 3D Körperscan in Köln, SKILL CGN", description: "15 Minuten, keine Kosten, keine Verpflichtung. Du siehst, wo du stehst.", robots: "noindex,nofollow" },
  { path: "/scan/danke", title: "Danke, wir melden uns — SKILL CGN", description: "Deine Scan-Anfrage ist da.", robots: "noindex,nofollow" },
  { path: "/vor-ort", title: "Vor-Ort-Abschluss — SKILL CGN", description: "Vertrag direkt am Tresen abschließen (iPad).", robots: "noindex,nofollow" },
  { path: "/classes", title: "Kurse in Köln: HYROX, SKILL, RAW, ATHX — SKILL CGN", description: "Gecoachte Kurse im Fitnessstudio Köln Neumarkt: HYROX, SKILL I und II, RAW, ATHX. Kursplan live, Buchung online, Probetraining kostenlos.", priority: 0.9 },
  TARIFE_ON ? { path: "/memberships", ...moved } : { path: "/memberships", title: "Fitnessstudio Mitgliedschaft in Köln — SKILL CGN", description: START39_ON
    ? "Mitgliedschaft im Fitnessstudio Köln Neumarkt: START 39, SKILL Mitgliedschaft, SKILL Unlimited. 12 Monate oder monatlich kündbar, keine Gebühr, Parken inklusive. Online abschließen."
    : "Mitgliedschaft im Fitnessstudio Köln Neumarkt. SKILL Mitgliedschaft und SKILL Unlimited, 12 Monate oder monatlich kündbar, keine Gebühr, Parken inklusive. Online abschließen.", priority: 0.9 },
  /* Tarifleiter ab 1.12.2026: Übersicht indexierbar (public/sitemap.xml), Formulare und Dankeseite noindex. Texte wie in den Seiten
     (src/pages/Mitgliedschaft.tsx). Formulare nur für die Tarife im Verkauf (TARIFFS), also GYM und SKILL. */
  { path: "/mitgliedschaft", title: "Mitgliedschaft in Köln, GYM und SKILL, SKILL CGN", description: "Zwei Tarife im Fitnessstudio Köln Neumarkt. GYM und SKILL mit Gym, Kursen, 3D Körperscan und Check-up. Preise live, Abschluss online.", priority: 0.9 },
  ...TARIFFS.map(t => ({ path: `/mitgliedschaft/${t.key}`, title: `${t.name} abschließen, SKILL CGN`, description: `Mitgliedschaft ${t.name} online abschließen. Drei Schritte, alle Bedingungen vorher sichtbar.`, robots: "noindex,nofollow" })),
  { path: "/mitgliedschaft/danke", title: "Willkommen bei SKILL CGN", description: "Dein Vertrag ist angelegt.", robots: "noindex,nofollow" },
  { path: "/probetraining", title: "Kostenloses Probetraining in Köln mit 3D Scan — SKILL CGN", description: "Probetraining im Fitnessstudio Köln Neumarkt: 30 Minuten mit Coach, 3D Körperscan inklusive. Kostenlos, unverbindlich. Jetzt Termin wählen.", priority: 0.8 },
  { path: "/personal-training", title: "Personal Training in Köln mit Boris — SKILL CGN", description: "1:1 Training in der Kölner Innenstadt. Assessment, Anamnese und Programm immer inklusive. Erfolgsversprechen mit Geld-zurück-Garantie. Termin auf Anfrage per WhatsApp.", priority: 0.8 },
  /* Ungelistet: nicht in der Sitemap (kein priority), noindex. Nur über den direkten Link. */
  { path: "/personal-training-buchen", title: "Personal Training mit Boris buchen — SKILL CGN", description: "45 Minuten Personal Training mit Boris. Termin wählen, Bestätigung per E-Mail.", robots: "noindex,nofollow" },
  TARIFE_ON ? { path: "/blackmonth", ...moved } : { path: "/blackmonth", title: "Black Month: 6 Monate Gym für 149 € — SKILL CGN Köln", description: "BLACK MONTH bei SKILL CGN: 6 Monate Gym in Köln-Mitte für 149 €, einmal zahlen, kein Abo, endet von allein. Nur vom 2. bis 30.11.2026, nur für Neukunden.", image: "/img/og-blackmonth.jpg" },
  TARIFE_ON ? { path: "/blackweek", ...moved } : { path: "/blackweek", title: "Black Week: Gym Only für 29 € alle 4 Wochen, SKILL CGN Köln", description: "Black Week bei SKILL CGN in Köln: Gym Only für 29 € alle 4 Wochen, monatlich kündbar, 0 € Aufnahmegebühr. Nur bis 30.11.2026.", priority: 0.8 },
  /* GYM 29: Ziel der Anzeigen, nicht verlinkt, nicht in der Sitemap (kein priority), noindex. Ohne Preis im Titel, der kommt aus Magicline. */
  { path: "/gym29", title: "GYM bei SKILL CGN in Köln, monatlich kündbar", description: "GYM bei SKILL CGN in der Kölner Innenstadt. Monatlich kündbar, keine Aufnahmegebühr, Körperscan und Trainingsplan zum Start.", robots: "noindex,nofollow" },
  { path: "/gym29/danke", title: "Du bist drin, GYM bei SKILL CGN", description: "Dein Vertrag ist angelegt.", robots: "noindex,nofollow" },
  { path: "/blackweek/danke", title: "Du bist drin — Black Week bei SKILL CGN", description: "Dein Vertrag ist angelegt.", robots: "noindex,nofollow" },
  /* Cyber Week 1. bis 6.12.2026 beendet: /cyberweek leitet auf /mitgliedschaft (Edge Function, DateRedirect). Vorgerendert nur als Rückfall, noindex. */
  { path: "/cyberweek", ...moved },
  { path: "/weihnachten", title: "Weihnachtsgutschein: Training verschenken in Köln, SKILL CGN", description: "Schenk Training bei SKILL CGN in Köln. Gutschein mit Namen und persönlicher Widmung, 39 € für 3 Kurse und Körperscan. Bis 24.12., 12 Uhr." },
  { path: "/weihnachten/danke", title: "Danke für deinen Gutschein, SKILL CGN", description: "Dein Weihnachtsgutschein ist fertig.", robots: "noindex,nofollow" },
  { path: "/einloesen", title: "Gutschein einlösen, SKILL CGN", description: "Weihnachtsgutschein von SKILL CGN einlösen und Termin für Scan und erste Class wählen.", robots: "noindex,nofollow" },
  { path: "/cyberweek/danke", title: "Du bist drin, Cyber Week bei SKILL CGN", description: "Dein Vertrag ist angelegt.", robots: "noindex,nofollow" },
  { path: "/blackmonth/danke", title: "Du bist dabei — Black Month bei SKILL CGN", description: "Deine Zahlung ist angekommen.", robots: "noindex,nofollow" },
  /* Six Week Challenge: nur mit eingeschaltetem Schalter (src/config/challenge.ts), sonst leitet netlify.toml auf /mitgliedschaft. */
  ...(CHALLENGE_STATUS.live ? [
  { path: "/challenge", title: "Six Week Challenge Köln: 500 € für den Besten, Ergebnis oder Geld zurück — SKILL CGN", description: "6 Wochen Training mit Plan bei SKILL CGN in Köln. Wer im Studio die meisten MOVEs sammelt, gewinnt 500 €. Mit Geld-zurück-Garantie. 290 € einmalig, 20 Plätze.", priority: 0.9 },
  { path: "/challenge/danke", title: "Du bist dabei, Six Week Challenge — SKILL CGN", description: "Deine Zahlung ist angekommen.", robots: "noindex,nofollow" },
  { path: "/challenge/teilnahmebedingungen", title: "Teilnahmebedingungen Six Week Challenge — SKILL CGN", description: "Teilnahmebedingungen und Widerrufsbelehrung der Six Week Challenge 2027 bei SKILL CGN.", robots: "noindex,follow" },
  { path: "/challenge/hub", title: "Challenge Hub, Six Week Challenge — SKILL CGN", description: "Kurse buchen, Rangliste und Regeln der Six Week Challenge bei SKILL CGN.", robots: "noindex,nofollow" },
  { path: "/challenge/coach", title: "Ernährungspläne, Six Week Challenge — SKILL CGN", description: "Interne Seite für Coaches.", robots: "noindex,nofollow" },
  ] : []),
  { path: "/shop", title: "Tickets und Pässe fürs Gym in Köln — SKILL CGN", description: "Drop In 20 €, Trial Pass 29 €, 5er und 10er Pass, Personal Training in Köln. Kein Abo, kein Account. Sicher bezahlen mit Apple Pay, Karte, SEPA oder Klarna.", priority: 0.8 },
  { path: "/kursplan", title: "Kursplan & Buchung — SKILL CGN Köln", description: "Alle Classes der nächsten sieben Tage. Platz sichern mit E-Mail und Handynummer, ohne Login.", robots: "noindex,nofollow" },
  { path: "/shop/danke", title: "Danke für deinen Kauf — SKILL CGN", description: "Dein Ticket ist bestätigt.", robots: "noindex,nofollow" },
  { path: "/checkout", title: "Onlineabschluss — SKILL CGN", description: "Vertrag online abschließen. Drei Minuten, alle Konditionen vorab sichtbar.", robots: "noindex,nofollow" },
  { path: "/onboarding", title: "Onboarding-Termin wählen — SKILL CGN", description: "Such dir deinen Termin für 3D-Scan, Einweisung und Trainingsplan aus.", robots: "noindex,nofollow" },
  { path: "/danke", title: "Willkommen im Team — SKILL CGN", description: "Dein Vertrag ist angelegt.", robots: "noindex,nofollow" },
  /* Startmonat: /s/<code> wird per netlify.toml auf diese Seite umgeschrieben. Ungelistet, noindex. */
  { path: "/startmonat", title: "Dein Startmonat bei SKILL CGN", description: "Ein Monat Training mit Coach, 3D-Körperscan und Plan nach Maß. Schon im Dezember zusammen starten.", robots: "noindex,nofollow", image: "/img/og-startmonat-geschenk.jpg" },
  { path: "/widerruf", title: "Vertrag widerrufen — SKILL CGN", description: "Widerrufe einen online abgeschlossenen Vertrag. Bestätigung sofort per E-Mail.", robots: "noindex,nofollow" },
  { path: "/kuendigung", title: "Vertrag kündigen — SKILL CGN", description: "Kündige deine Mitgliedschaft online. Bestätigung per E-Mail.", robots: "noindex,nofollow" },
  { path: "/kuendigung-bestaetigt", title: "Kündigung eingegangen — SKILL CGN", description: "Bestätigung deiner Kündigung.", robots: "noindex,nofollow" },
  { path: "/impressum", title: "Impressum — SKILL CGN", description: "Impressum der Impetus Kraftkonzept UG.", robots: "noindex,nofollow" },
  { path: "/datenschutz", title: "Datenschutz — SKILL CGN", description: "Datenschutzerklärung der Impetus Kraftkonzept UG.", robots: "noindex,nofollow" },
  { path: "/agb", title: "AGB — SKILL CGN", description: "Allgemeine Geschäftsbedingungen der Impetus Kraftkonzept UG.", robots: "noindex,nofollow" },
  { path: "/brand", title: "Brand Book — SKILL CGN", description: "Das Markensystem von SKILL CGN.", robots: "noindex,nofollow" },
  { path: "/404", title: "Seite nicht gefunden — SKILL CGN", description: "Diese Seite gibt es nicht.", robots: "noindex,nofollow" },
];
