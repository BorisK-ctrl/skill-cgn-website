/* /challenge: Landingpage der SKILL Six Week Challenge 2027. Kauf über den Stripe Payment Link aus src/config/challenge.ts (Pflichthaken
   für Teilnahmebedingungen und AGB im Checkout), danach /challenge/danke. Nicht mehr über den Shop von Mywellness. Keine Kaufmeldung an
   Meta oder Google: Der Payment Link läuft ohne Cookie-Wahl (wie Black Month).
   Aufbau (finale Vorlage 17.12.2026): Jeder Abschnitt beantwortet eine Frage eines Besuchers aus der Anzeige, in dieser Reihenfolge.
   Hero (Was ist das, was kostet es?), Die 6 Wochen (Wie laufen sie?), Wertung (Wie gewinne ich?), Garantie (Und wenn ich nicht gewinne
   und sich nichts tut?), Studio (Wo ist das?), Fragen, Abschluss #buchen (Wie buche ich?). Das Zeichen der Challenge ist das Band aus
   7 Feldern (src/components/ChallengeBand.tsx). Drei gelbe Kaufknöpfe zum Stripe-Link: Hero, Garantie, Abschluss.
   Regeln: Jede Aussage nur aus src/config/challenge.ts und den Teilnahmebedingungen (src/config/challengeTerms.ts). Die Garantie steht
   nur in ihrem Abschnitt und immer mit allen vier Punkten, nie im Hero, im Titel oder in der Leiste. Jeder Preis mit "inkl. MwSt.".
   Kein Video und kein Foto im Hero am Handy (Rechte des Kursvideos offen, Text auf Schwarz bleibt lesbar), am Rechner das Foto des
   3D Scanners. Ab dem Tag nach dem Anmeldeschluss (CHALLENGE.signupEnd) und bei ausgebucht keine Kaufknöpfe mehr. Die feste Leiste
   unten am Handy (src/components/MobileContactBar.tsx) springt zum Abschluss und blendet sich aus, solange ein Kaufknopf
   ([data-promo-cta]) im Bild ist. */
import { useEffect, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, MessageCircle } from "lucide-react";
import { usePageMeta } from "@/lib/meta";
import { afterConsent, track } from "@/lib/pixel";
import { trackCta } from "@/lib/events";
import { useDaysLeft } from "@/lib/blackweek";
import { useChallengeSignupOpen, useCampaignToday } from "@/lib/useCampaigns";
import { GOOGLE_RATING, GOOGLE_REVIEW_COUNT } from "@/lib/reviews";
import { CHALLENGE as C, CHALLENGE_GUARANTEE as G, challengeCounter, challengeMetaFor, challengePriceValue, challengeSoldOut } from "@/config/challenge";
import Faq from "@/components/Faq";
import ChallengeBand from "@/components/ChallengeBand";
import ChallengePlan from "@/components/ChallengePlan";
import WhatsAppButton from "@/components/WhatsAppButton";

const NB = "\u00a0";
/* Beträge und Zahlen mit Einheit zusammenhalten: 290 €, 270 €, 500 € nie über zwei Zeilen */
const nb = (x: string) => x.replace(/ /g, NB);
/* 1 x 1 Pixel: Das Foto im Hero lädt nur ab 1024 px (picture source), am Handy lädt nichts */
const PIXEL = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";
const TERMS = "/challenge/teilnahmebedingungen";

const included = [
  `3D${NB}Körperscan zum Start`,
  `Trainingsplan für 6${NB}Wochen`,
  `12${NB}Kurse, höchstens 2 pro Woche und 1 pro Tag`,
  `Training an den Geräten im Studio bis ${C.end.slice(0, 6)}`,
  "Herzfrequenzsensor als Leihgabe im Studio",
  `Zweiter 3D${NB}Körperscan`,
  `Platz in der Wertung, Siegerehrung ${C.finale}`,
];
const rules: [string, string][] = [
  ["So zählt es", "Gewertet werden die MOVEs, die die Mywellness App von Technogym im Studio aufzeichnet, an den Geräten, in Kursen und mit App und Herzfrequenzsensor. MOVEs von draußen zählen nicht. Fällt die Aufzeichnung aus, zählt die Einheit nicht."],
  ["Gleiche Regeln", "Kurse für alle höchstens 2 pro Woche und 1 pro Tag. Bei Gleichstand gewinnt, wer an mehr Tagen trainiert hat, danach entscheidet das Los. Mitarbeiter und Coaches sind außer Wertung."],
  ["Rangliste", `Die Rangliste startet am ${C.startShort} Dort stehst du mit Spitzname, mit deinem Namen nur, wenn du einwilligst.`],
];
/* Fragen, die stärkste zuerst. Nicht hier: Öffnungszeiten (Footer, an Feiertagen und Karneval nicht sicher) und die Erstattung (die
   Garantie steht nur in ihrem Abschnitt mit allen Bedingungen). Nach dem Anmeldeschluss fallen die Fragen zum Kauf weg (BUY_ONLY). */
const faq: [string, string][] = [
  ["Ich fange gerade erst an. Passt das?", `Dein Trainingsplan entsteht beim Startscan und startet da, wo du stehst. Gewertet werden keine Körperwerte, sondern die MOVEs, die du vom ${C.range.replace(".2027", ".")} im Studio sammelst. Hast du Vorerkrankungen oder Beschwerden, klär die Teilnahme vorher ärztlich ab. Du nimmst auf eigene Verantwortung teil.`],
  ["Muss ich Mitglied sein?", `Nein. Mitmachen kann jede Person ab 18. Mitglieder von SKILL CGN zahlen ${nb(C.memberPrice)} inkl. MwSt. mit einem Code im Checkout.`],
  ["Wie viel Zeit brauche ich?", `Der Startscan dauert 30${NB}Minuten. Im Preis sind höchstens 2 Kurse pro Woche, dazu trainierst du an den Geräten im Studio, so oft du willst.`],
  ["Was sind MOVEs?", "MOVEs sind die Einheit, in der die Mywellness App von Technogym Bewegung misst. Für die Wertung zählen nur MOVEs, die die App im Studio aufzeichnet, an den Geräten, in Kursen und mit App und Herzfrequenzsensor."],
  ["Brauche ich einen eigenen Sensor?", "Nein. Den Herzfrequenzsensor bekommst du im Studio an der Theke, als Leihgabe."],
  ["Steht mein Name öffentlich in der Rangliste?", "Nur wenn du einwilligst. Sonst steht dort ein Spitzname."],
  ["Was passiert mit meinen Werten aus Scan und Sensor?", `Werte aus dem 3D${NB}Scan, Herzfrequenz, Trainingszeiten, MOVEs und Check-ins nutzen wir für Wertung und Garantie nur mit deiner gesonderten Einwilligung, die du beim Startscan unterschreibst.`],
  ["Was, wenn ich einen Kurs nicht schaffe?", `Nicht genutzte Kurse verfallen. An den Geräten trainierst du bis ${C.endShort} weiter.`],
  ["Was, wenn zu wenige mitmachen?", `Haben bis ${C.signupShort} weniger als ${C.minSeats} Personen gebucht, können wir die Challenge bis ${C.cancelUntil} absagen. Dann bekommst du den vollen Preis zurück. Wir können sie auch mit weniger Teilnehmern durchführen. Müssen wir später absagen, erstatten wir den Preis anteilig.`],
  ["Wie bezahle ich?", "Über Stripe, zum Beispiel mit Karte, Lastschrift, Apple Pay oder Google Pay, je nach Gerät und Browser. Im Checkout bestätigst du die Teilnahmebedingungen und die AGB."],
  ["Läuft danach etwas weiter?", "Nein. Einmalzahlung, kein Abo, keine Laufzeit, keine Verlängerung."],
];
const BUY_ONLY = new Set(["Muss ich Mitglied sein?", "Was, wenn zu wenige mitmachen?", "Wie bezahle ich?"]);
const studio = [
  { src: "/img/gym/07-hyrox-schlitten-m.webp", alt: "HYROX Schlitten bei SKILL CGN in Köln", label: "HYROX Schlitten", desktopOnly: false },
  { src: "/img/gym/04-geraetepark-m.webp", alt: "Gerätepark mit Technogym Geräten bei SKILL CGN in Köln", label: "Gerätepark", desktopOnly: false },
  { src: "/img/gym/02-laufbaender-m.webp", alt: "Laufbänder bei SKILL CGN in Köln", label: "Laufbänder", desktopOnly: true },
];

/* Stufen wie in DESIGN.md (Abschnittsüberschrift, Fließtext, Kleintext), als feste Werte, bis PR C die Klassen dafür bringt */
const H2 = "campaign-display mt-3 text-[clamp(2.5rem,7vw,4.5rem)] uppercase leading-[0.9] tracking-[-0.025em] focus:outline-none";
const BODY = "text-pretty text-base leading-[1.5] text-[#d4d9db] md:text-lg";
const SMALL = "campaign-mono text-xs leading-[1.5] text-[#b0b8bc]";
const SECTION = "mx-auto max-w-[1180px] px-5 py-14 md:px-10 md:py-24";
const buyClass = "campaign-button inline-flex min-h-[60px] w-full items-center justify-center gap-2 whitespace-nowrap bg-[#FBFF00] px-6 text-base font-bold uppercase tracking-[0.14em] text-black transition-colors hover:bg-white min-[340px]:px-8 sm:w-auto";
const outlineClass = "campaign-button inline-flex min-h-[52px] w-full items-center justify-center gap-2 border-2 border-white px-6 text-sm font-bold uppercase tracking-[0.14em] text-white transition-colors hover:bg-white hover:text-black sm:w-auto";

/* In der Mono-Schrift sind Leerzeichen und Komma so breit wie eine Ziffer, in großen Zahlen klaffte "290   €". Der Text bleibt gleich. */
const BigEuro = ({ value }: { value: string }) => { const [n, unit] = value.split(" "); return <>{n}<span className="-ml-[0.3em]">{`${NB}${unit}`}</span></>; };
const BigDecimal = ({ value }: { value: string }) => { const [a, b] = value.split(","); return b === undefined ? <>{value}</> : <>{a}<span className="-mx-[0.2em]">,</span>{b}</>; };

const Eyebrow = ({ children }: { children: ReactNode }) => <p className="campaign-mono text-xs uppercase tracking-[0.2em] text-[#FBFF00]">{children}</p>;
const TermsLink = ({ children = "Teilnahmebedingungen mit Widerrufsbelehrung" }: { children?: ReactNode }) =>
  <Link to={TERMS} className="text-white underline underline-offset-2">{children}</Link>;

function BuyButton({ where, className = "" }: { where: "hero" | "garantie" | "abschluss"; className?: string }) {
  return (
    <a href={C.buy} data-promo-cta onClick={() => { track("InitiateCheckout", { content_name: "Six Week Challenge", value: challengePriceValue(), currency: "EUR" }); trackCta(`cta_challenge_${where}`); }} className={`${buyClass} ${className}`}>
      Platz sichern <ArrowRight className="h-5 w-5" aria-hidden="true" />
    </a>
  );
}

export default function Challenge() {
  const open = useChallengeSignupOpen();
  const soldOut = challengeSoldOut();
  const canBuy = open && !soldOut;
  const counter = challengeCounter();
  /* Tage bis zum Anmeldeschluss: kommen erst nach dem Laden (useDaysLeft), vorgerendert endet die Zeile mit dem Datum */
  const daysLeft = useDaysLeft(canBuy ? C.signupEnd : undefined);
  /* Kopf je Zustand (offen, ausgebucht, geschlossen), gleich wie im vorgerenderten HTML (src/routes.ts) */
  const meta = challengeMetaFor(useCampaignToday());
  usePageMeta(meta.title, meta.description, meta.robots, meta.image);
  /* ViewContent nur, solange man kaufen kann: eine ausgebuchte Seite gehört nicht in Zielgruppen und Optimierung */
  useEffect(() => { if (canBuy) return afterConsent(() => track("ViewContent", { content_name: "Six Week Challenge", content_category: "Challenge" })); }, [canBuy]);

  /* Tage bis Schluss als eigene Zeile ("Noch 14 Tage.", "Nur noch bis morgen.", "Nur noch heute."). Ihr Platz ist schon im
     vorgerenderten HTML frei, sonst rutschte die Zeile darunter beim Laden nach unten (CLS). */
  const days = <span className="block min-h-[1.5em] text-white">{daysLeft ? `${daysLeft[0].toUpperCase()}${daysLeft.slice(1)}.` : ""}</span>;

  return (
    <div className="campaign-page">
      {/* ── 1. HERO: Haken der Anzeige, Inhalt, Preis mit MwSt., Kaufknopf und das Band im ersten Bild. Am Rechner rechts das Foto des
          3D Scanners (LCP-Bild nur dort). Keine Garantie hier, ihre Bedingungen hätten auf dieser Höhe keinen Platz. ── */}
      <section className="relative overflow-hidden border-b border-[#FBFF00]">
        <div className="campaign-grid absolute inset-0 opacity-70" aria-hidden="true" />
        <div className="relative mx-auto grid max-w-[1180px] gap-16 px-5 pb-14 pt-4 max-[374px]:pt-2 md:px-10 md:pt-16 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-center lg:pb-16 lg:pt-12">
          <div>
            <Eyebrow>Six Week Challenge in Köln</Eyebrow>
            {open ? <>
              <h1 className="campaign-display mt-2 text-[clamp(2.75rem,14.4vw,3.5rem)] uppercase leading-[0.88] tracking-[-0.025em] sm:text-[clamp(3.5rem,12vw,8rem)] lg:text-[clamp(3.5rem,7vw,6.5rem)]">Neues Jahr.<br />{`6${NB}Wochen.`}<br /><span className="text-[#FBFF00]">{`${nb(C.prizes[0])} für Platz${NB}1.`}</span></h1>
              <p className={`mt-3 max-w-[34rem] max-[374px]:mt-2 max-[374px]:text-[15px] md:mt-6 ${BODY}`}>{`6${NB}Wochen Training mit Plan, 12${NB}Kurse und zwei 3D${NB}Körperscans. Platz${NB}1 ist, wer im Studio die meisten MOVEs sammelt.`}</p>
              {canBuy ? <>
                <div className="mt-3 flex flex-wrap items-end gap-x-3 gap-y-1 max-[374px]:mt-2">
                  <span className="campaign-mono whitespace-nowrap text-[clamp(2.5rem,11vw,3.25rem)] font-medium leading-[0.9] text-white"><BigEuro value={C.price} /></span>
                  <span className="campaign-mono text-xs leading-[1.4]"><span className="block text-white">einmalig inkl. MwSt.</span><span className="block text-[#b0b8bc]">{`Mitglieder ${nb(C.memberPrice)} mit Code`}</span></span>
                </div>
                <BuyButton where="hero" className="mt-3 max-[374px]:mt-2 md:mt-6" />
                <p className={`mt-2 max-w-[34rem] ${SMALL}`}>Kein Abo, keine Laufzeit. Teilnahme ab 18. Es gelten die <TermsLink />.</p>
              </> : <>
                <p className="campaign-mono mt-5 text-sm text-white">{`Ausgebucht. Alle ${C.seats} Plätze sind vergeben.`}</p>
                <WhatsAppButton look="ghost" className="mt-4" text="Hallo SKILL Team, ich habe eine Frage zur Six Week Challenge." name="whatsapp_challenge_frage"><MessageCircle className="h-4 w-4" aria-hidden="true" /> Frage per WhatsApp</WhatsAppButton>
              </>}
              <ChallengeBand className="mt-6" />
              {canBuy && <p className={`mt-2 ${SMALL}`}>{counter ? <><span className="text-white">{counter}</span>.</> : <><span className="text-white">{C.seats}</span> Plätze.</>} Anmeldung bis <span className="text-white">{C.signupShort.replace(/\.$/, "")}</span>.{days}</p>}
              <p className={`mt-3 ${SMALL}`}><span className="text-white">{GOOGLE_RATING}</span>{` Sterne bei ${GOOGLE_REVIEW_COUNT} Google Bewertungen. `}<span className="text-white">HYROX Official Gym</span>, zwei Minuten vom Neumarkt.</p>
            </> : <>
              <h1 className="campaign-display mt-2 text-[clamp(2.75rem,14.4vw,3.5rem)] uppercase leading-[0.88] tracking-[-0.025em] sm:text-[clamp(3.5rem,12vw,8rem)] lg:text-[clamp(3.5rem,7vw,6.5rem)]">Anmeldung<br /><span className="text-[#FBFF00]">geschlossen.</span></h1>
              <p className={`mt-4 max-w-[34rem] ${BODY}`}>{`Die Anmeldung endete am ${C.signupUntil}. Die Challenge läuft vom ${C.start} bis ${C.end}, die Siegerehrung ist am ${C.finale} im Studio.`}</p>
              <Link to="/challenge/hub" className={`${outlineClass} mt-6`}>Zum Challenge Hub <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
              <p className="mt-4 text-sm text-[#d4d9db]"><Link to="/probetraining" className="text-white underline underline-offset-2">Kostenloses Probetraining mit 3D Scan</Link></p>
              <ChallengeBand className="mt-8" />
            </>}
          </div>
          <figure className="hidden lg:block">
            <picture>
              <source media="(min-width: 1024px)" srcSet="/img/gym/09-scaneca-3d-scan-m.webp 720w, /img/gym/09-scaneca-3d-scan.webp 1080w" sizes="40vw" />
              <img src={PIXEL} alt="Der 3D Körperscanner im Studio von SKILL CGN" width={1080} height={1440} {...{ fetchpriority: "high" }} className="aspect-[3/4] w-full border border-[#3a4547] object-cover" />
            </picture>
            <figcaption className={`mt-2 ${SMALL}`}>Der 3D Körperscanner im Studio. Hier misst du dich zum Start und in der letzten Woche.</figcaption>
          </figure>
        </div>
      </section>

      {/* ── 2. DIE 6 WOCHEN: als Zeit gezeigt, vom Startscan bis zur Siegerehrung (src/components/ChallengePlan.tsx) ── */}
      <section className="bg-[#2A3133]" aria-labelledby="ablauf">
        <div className={SECTION}>
          <Eyebrow>So laufen die 6 Wochen</Eyebrow>
          <h2 id="ablauf" className={H2}>Vom Startscan<br /><span className="text-[#FBFF00]">bis zur Siegerehrung.</span></h2>
          <p className={`mt-4 max-w-[42rem] ${BODY}`}>{`Ein Start für alle am ${C.startShort} In jeder Woche bis zu 2 Kurse, dazu Training an den Geräten im Studio. Zum Start und in der letzten Woche misst dich der 3D Scanner.`}</p>
          <ChallengePlan open={canBuy} />
        </div>
      </section>

      {/* ── 3. WERTUNG: Wie gewinne ich? Treppchen ohne gelbe Kante, Regeln aus Nr. 2, 5, 6 und 12 der Teilnahmebedingungen ── */}
      <section className="bg-black" aria-labelledby="wertung">
        <div className={`${SECTION} grid gap-12 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:gap-16`}>
          <div>
            <Eyebrow>Die Wertung</Eyebrow>
            <h2 id="wertung" className={H2}>Show up.<br /><span className="text-[#FBFF00]">Earn it.</span></h2>
            <p className={`mt-4 max-w-[42rem] ${BODY}`}>{`Platz${NB}1 ist, wer bis ${C.endShort.replace(/\.$/, "")}., 24${NB}Uhr, im Studio die meisten MOVEs sammelt. Alle starten am ${C.startShort} bei null.`}</p>
            <ol aria-label="Preise" className="mt-8 grid grid-cols-3 items-end gap-2">
              {/* Mindesthöhen statt fester Höhen: Die Blöcke wachsen mit dem Inhalt, die Treppe bleibt (vorher ragte "Platz 3" über die Kante) */}
              <li className="order-2 flex min-h-[208px] flex-col justify-end border border-[#3a4547] bg-[#2A3133] p-2 min-[360px]:p-3 md:min-h-[280px] md:p-5">
                <p className="campaign-mono text-xs text-[#FBFF00]">Platz 1</p>
                <p className="campaign-display mt-1 text-[64px] leading-[0.85] md:text-[88px]" aria-hidden="true">1</p>
                <p className="campaign-mono mt-2 whitespace-nowrap text-2xl leading-none text-white md:text-[40px] lg:text-[clamp(1.75rem,2.6vw,2.5rem)]">{nb(C.prizes[0])}</p>
                <p className="campaign-mono mt-2 text-xs text-[#b0b8bc]">per Über&shy;weisung</p>
              </li>
              <li className="order-1 flex min-h-[172px] flex-col justify-end border border-[#3a4547] bg-[#2A3133] p-2 min-[360px]:p-3 md:min-h-[228px] md:p-5">
                <p className="campaign-mono text-xs text-[#b0b8bc]">Platz 2</p>
                <p className="campaign-display mt-1 text-[48px] leading-[0.85] md:text-[64px]" aria-hidden="true">2</p>
                <p className="campaign-mono mt-2 text-[clamp(0.9375rem,4.4vw,1.25rem)] leading-none text-white md:text-[32px] lg:text-[clamp(1.25rem,1.9vw,1.75rem)]">{`3${NB}Monate`}</p>
                <p className="campaign-mono mt-2 text-xs text-[#b0b8bc]">SKILL Mitglied&shy;schaft</p>
              </li>
              <li className="order-3 flex min-h-[144px] flex-col justify-end border border-[#3a4547] bg-[#2A3133] p-2 min-[360px]:p-3 md:min-h-[188px] md:p-5">
                <p className="campaign-mono text-xs text-[#b0b8bc]">Platz 3</p>
                <p className="campaign-display mt-1 text-[40px] leading-[0.85] md:text-[56px]" aria-hidden="true">3</p>
                <p className="campaign-mono mt-2 text-[clamp(0.9375rem,4.4vw,1.25rem)] leading-none text-white md:text-[32px] lg:text-[clamp(1.25rem,1.9vw,1.75rem)]">{`3${NB}Monate`}</p>
                <p className="campaign-mono mt-2 text-xs text-[#b0b8bc]">GYM Mitglied&shy;schaft</p>
              </li>
            </ol>
            <p className={`mt-3 max-w-[42rem] ${SMALL}`}>{`Wer schon Mitglied ist, bekommt auf Platz 2 und 3 stattdessen 3${NB}beitragsfreie Monate im laufenden Vertrag. Die Mitgliedschaften enden ohne Kündigung.`}</p>
          </div>
          <div className="lg:pt-24">
            <dl className="border-t border-[#3a4547]">
              {rules.map(([t, x]) => <div key={t} className="border-b border-[#3a4547] py-5"><dt className="campaign-mono text-xs uppercase tracking-[0.14em] text-[#b0b8bc]">{t}</dt><dd className="mt-2 text-base leading-[1.5] text-[#d4d9db]">{x}</dd></div>)}
            </dl>
            <p className="mt-5 text-sm text-[#b0b8bc]">Das ist die Kurzfassung. Verbindlich sind die <TermsLink>Teilnahmebedingungen</TermsLink>.</p>
          </div>
        </div>
      </section>

      {/* ── 4. GARANTIE: die einzige Stelle der Seite mit der Garantie, immer mit allen vier Punkten (CHALLENGE_GUARANTEE, wortgleich im Hub).
          Leeres Messprotokoll statt Vorher-Nachher: zeigt, was gemessen wird, ohne Werte echter Personen und ohne ein Ergebnis zu versprechen. ── */}
      <section id="garantie" className="bg-[#2A3133]" aria-labelledby="garantie-h">
        <div className={SECTION}>
          <figure className="mb-10 lg:hidden">
            <img src="/img/gym/09-scaneca-3d-scan-m.webp" alt="Der 3D Körperscanner im Studio von SKILL CGN" width={720} height={960} loading="lazy" decoding="async" className="aspect-[16/10] w-full border border-[#3a4547] object-cover [object-position:50%_62%]" />
            <figcaption className={`mt-2 ${SMALL}`}>Der 3D Körperscanner im Studio.</figcaption>
          </figure>
          <Eyebrow>Geld-zurück-Garantie</Eyebrow>
          <h2 id="garantie-h" className={H2}>Gewertet wird dein Einsatz.<br /><span className="text-[#FBFF00]">Gemessen wird dein Körper.</span></h2>
          <p className={`mt-4 max-w-[42rem] ${BODY}`}>{`Die Preise entscheidet die Rangliste. Ob sich dein Körper verändert hat, misst der 3D${NB}Scanner im Studio, beim Startscan und in der letzten Woche.`}</p>
          <div className="mt-8 grid gap-10 lg:grid-cols-2 lg:items-start lg:gap-16">
          <div>
            {/* Sichtbare Überschrift als caption (erstes Kind der Tabelle), die lange Beschreibung für Screenreader darin */}
            <table className="campaign-mono w-full table-fixed border border-[#3a4547] bg-black text-left text-xs">
              <caption className="border border-b-0 border-[#3a4547] bg-black px-3 py-2.5 text-left font-normal text-[#b0b8bc] sm:px-4"><span className="flex justify-between gap-3" aria-hidden="true"><span>Deine Werte</span><span>Six Week Challenge 2027</span></span><span className="sr-only">Deine Werte. Körperfett in Prozent und Muskelmasse in kg beim Startscan und beim zweiten Scan, gemessen mit dem 3D Scanner im Studio. Die Felder sind leer.</span></caption>
              <thead>
                <tr className="align-top border-t border-[#3a4547]">
                  <th className="w-[38%] px-3 py-3 font-normal sm:px-4"><span className="sr-only">Wert</span></th>
                  <th className="px-2 py-3 font-normal text-white">Startscan<span className="mt-1 block text-[#b0b8bc]">{C.scan1}</span></th>
                  <th className="px-2 py-3 font-normal text-white">Zweiter Scan<span className="mt-1 block text-[#b0b8bc]">{C.scan2}</span></th>
                </tr>
              </thead>
              <tbody>
                {[["Körperfett in Prozent", "%"], ["Muskelmasse in kg", "kg"]].map(([r, unit]) => (
                  <tr key={r} className="border-t border-[#3a4547]">
                    <th scope="row" className="px-3 py-3 font-normal text-[#d4d9db] sm:px-4">{r}</th>
                    {[0, 1].map(k => <td key={k} className="px-2 py-3"><span className="relative block h-10 border border-[#3a4547] bg-[#2A3133]"><span className="absolute bottom-1 right-1.5 text-[#b0b8bc]" aria-hidden="true">{unit}</span><span className="sr-only">leer</span></span></td>)}
                  </tr>
                ))}
              </tbody>
              <tfoot><tr className="border-t border-[#3a4547]"><td colSpan={3} className="px-3 py-2.5 text-[#b0b8bc] sm:px-4">Die Felder füllt der 3D Scanner im Studio.</td></tr></tfoot>
            </table>
          </div>
          <div>
            <div className="border border-[#3a4547] bg-black p-6 md:p-8">
              <p className="text-base font-bold leading-[1.5] text-white md:text-lg">{G.intro}</p>
              <ol className="mt-4 border-t border-[#3a4547]">
                {G.points.map((x, i) => <li key={x} className="flex items-baseline gap-4 border-b border-[#3a4547] py-3"><span className="campaign-mono shrink-0 text-sm text-[#FBFF00]">{`0${i + 1}`}</span><span className="text-base leading-[1.5] text-white">{x}</span></li>)}
              </ol>
              <p className="mt-4 text-sm leading-[1.5] text-[#d4d9db]">{G.small} <TermsLink>Verbindlich sind die Teilnahmebedingungen.</TermsLink></p>
            </div>
            {canBuy && <>
              <BuyButton where="garantie" className="mt-6" />
              <p className={`mt-2 ${SMALL}`}>{`${nb(C.price)} einmalig inkl. MwSt. Teilnahme ab 18. Es gelten die `}<TermsLink />.</p>
            </>}
          </div>
          </div>
        </div>
      </section>

      {/* ── 5. STUDIO: Wo ist das, kann ich dem trauen? Echte Fotos ohne Personen, Bewertung als Zahl (§ 5b UWG für die ganze Website beim Anwalt) ── */}
      <section className="bg-black" aria-labelledby="studio">
        <div className={SECTION}>
          <Eyebrow>Das Studio</Eyebrow>
          <h2 id="studio" className={H2}>Hier sammelst du<br /><span className="text-[#FBFF00]">deine MOVEs.</span></h2>
          <div className="mt-4 grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end">
            <p className={`max-w-[42rem] ${BODY}`}>{`SKILL CGN ist HYROX Official Gym, mit Technogym Geräten und 3D${NB}Körperscanner. Herzogstraße 16 bis 20, 50667 Köln, zwei Minuten vom Neumarkt.`}</p>
            <div className="flex items-end gap-4">
              <p className="campaign-mono text-[clamp(2.75rem,8vw,4.5rem)] leading-[0.9] text-white"><BigDecimal value={GOOGLE_RATING} /></p>
              <p className={SMALL}>{`Sterne bei ${GOOGLE_REVIEW_COUNT} Google Bewertungen`}<br />Bewertung des Studios bei Google</p>
            </div>
          </div>
          <div className="mt-10 grid grid-cols-2 gap-2 lg:grid-cols-3">
            {studio.map(s => (
              <figure key={s.src} className={s.desktopOnly ? "hidden lg:block" : ""}>
                <img src={s.src} alt={s.alt} width={720} height={960} loading="lazy" decoding="async" className="aspect-[3/4] w-full border border-[#3a4547] object-cover" />
                <figcaption className={`mt-2 ${SMALL}`}>{s.label}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* ── 6. FRAGEN ── */}
      <section className="bg-[#2A3133]" aria-labelledby="fragen">
        <div className={SECTION}>
          <Eyebrow>Fragen</Eyebrow>
          {canBuy ? <h2 id="fragen" className={H2}>Vor dem Kauf<br /><span className="text-[#FBFF00]">geklärt.</span></h2>
            : <h2 id="fragen" className={H2}>Gut zu<br /><span className="text-[#FBFF00]">wissen.</span></h2>}
          <Faq items={canBuy ? faq : faq.filter(([q]) => !BUY_ONLY.has(q))} />
        </div>
      </section>

      {/* ── 7. ABSCHLUSS #buchen: Ziel der Leiste unten und des Rahmenknopfs in der Navbar. Vor Stripe sieht jeder Preis, MwSt., Alter,
          Bedingungen und den Hinweis zu den Gesundheitsdaten. Nur solange buchbar. ── */}
      {canBuy && (
        <section id="buchen" className="bg-black" aria-labelledby="buchen-h">
          <div className={`${SECTION} grid gap-12 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:gap-16`}>
            <div>
              <Eyebrow>Anmeldung bis {C.signupShort.replace(/\.$/, "")}.{daysLeft ? `, ${nb(daysLeft)}` : ""}</Eyebrow>
              <h2 id="buchen-h" className={H2}>Bist du am<br /><span className="text-[#FBFF00]">{`${C.startShort.slice(3)} dabei?`}</span></h2>
              <p className={`mt-4 ${BODY}`}>{counter ? `${counter}. Sind alle vergeben, schließt die Anmeldung.` : `${C.seats} Plätze. Sind sie vergeben, schließt die Anmeldung.`}</p>
              <p className={`mt-8 ${SMALL} uppercase tracking-[0.14em]`}>Das ist drin</p>
              <ul className="mt-2 border-t border-[#3a4547]">
                {included.map(x => <li key={x} className="flex items-start gap-3 border-b border-[#3a4547] py-3 text-base text-white"><span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center bg-[#FBFF00]/20" aria-hidden="true"><Check className="h-3.5 w-3.5 text-[#FBFF00]" /></span>{x}</li>)}
              </ul>
              <p className={`mt-3 ${SMALL}`}>Kein Abo, keine Laufzeit, keine Verlängerung.</p>
            </div>
            <div>
              {/* Ziel der Leiste unten und der Navbar (jumpTo "buchen-karte"): Preis, MwSt., Kaufknopf, Bedingungen und Gesundheitsdaten in einem Bild */}
              <div id="buchen-karte" tabIndex={-1} role="group" aria-label="Dein Platz in der Six Week Challenge" className="border border-[#3a4547] bg-[#2A3133] p-5 focus:outline-none min-[340px]:p-6 md:p-8">
                <p className={SMALL}>Dein Platz</p>
                <p className="campaign-mono mt-2 whitespace-nowrap text-[clamp(4rem,14vw,6.5rem)] font-medium leading-[0.9] text-[#FBFF00]"><BigEuro value={C.price} /></p>
                <p className="campaign-mono mt-2 text-xs leading-[1.4]"><span className="block text-white">einmalig inkl. MwSt.</span><span className="block text-[#b0b8bc]">{`Mitglieder ${nb(C.memberPrice)} mit Code`}</span></p>
                <BuyButton where="abschluss" className="mt-6 sm:w-full" />
                <p className={`mt-3 ${SMALL}`}>Zahlung über Stripe, zum Beispiel mit Karte, Lastschrift, Apple Pay oder Google Pay. Teilnahme ab 18. Es gelten die <TermsLink />.</p>
                <div className="mt-5 space-y-3 border-t border-[#3a4547] pt-5 text-sm leading-[1.5] text-[#d4d9db]">
                  <p>Nach dem Kauf bekommst du eine E-Mail mit Bestätigung und Teilnahmebedingungen. Wir melden uns für deinen Termin zum Startscan.</p>
                  <p>{`Werte aus dem 3D${NB}Scan, Herzfrequenz, Trainingszeiten, MOVEs und Check-ins nutzen wir für Wertung und Garantie nur mit deiner gesonderten Einwilligung beim Startscan.`}</p>
                  <p>{`Mitglieder geben im Checkout den Code ${C.memberCode} ein.`}</p>
                </div>
              </div>
              <WhatsAppButton look="ghost" className="mt-4 sm:w-full" text="Hallo SKILL Team, ich habe eine Frage zur Six Week Challenge." name="whatsapp_challenge_frage"><MessageCircle className="h-4 w-4" aria-hidden="true" /> Frage per WhatsApp</WhatsAppButton>
              <p className="mt-6 text-sm text-[#b0b8bc]">Schon dabei? <Link to="/challenge/hub" className="text-white underline underline-offset-2">Zum Challenge Hub</Link></p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
