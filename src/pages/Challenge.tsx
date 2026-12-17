/* /challenge: Landingpage der SKILL Six Week Challenge 2027. Kauf über den Stripe Payment Link aus src/config/challenge.ts (Pflichthaken
   für Teilnahmebedingungen und AGB im Checkout), danach /challenge/danke. Keine Kaufmeldung an Meta oder Google: Der Payment Link läuft
   ohne Cookie-Wahl (wie Black Month).
   Aufbau (Überarbeitung 17.12.2026): Hero mit Preis und Kaufknopf im ersten Bild, die 6 Wochen als Zeitstrahl, Garantie mit allen
   Bedingungen, Wertung mit Siegertreppchen, Studio, Fragen, Abschluss mit Kaufknopf. Jede Aussage nur aus src/config/challenge.ts und den
   Teilnahmebedingungen (src/config/challengeTerms.ts). Die Garantie steht nie ohne ihre Bedingungen im selben Bild. Ab dem Tag nach dem
   Anmeldeschluss (CHALLENGE.signupEnd) zeigt die Seite keinen Kaufknopf mehr. Die feste Leiste unten am Handy kommt aus
   src/components/MobileContactBar.tsx und blendet sich aus, solange ein Kaufknopf ([data-promo-cta]) im Bild ist. */
import { useEffect, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, MessageCircle } from "lucide-react";
import { usePageMeta } from "@/lib/meta";
import { afterConsent, track, trackOnce } from "@/lib/pixel";
import { trackCta, utmParams } from "@/lib/events";
import { WHATSAPP } from "@/lib/magicline";
import { useDaysLeft } from "@/lib/blackweek";
import { useChallengeSignupOpen } from "@/lib/useCampaigns";
import { CHALLENGE as C, challengePriceValue, challengeSoldOut } from "@/config/challenge";
import Faq from "@/components/Faq";

const NB = "\u00a0";
/* Beträge zusammenhalten: 290 €, 270 €, 500 € nie über zwei Zeilen */
const nb = (x: string) => x.replace(/ /g, NB);
/* 28.12. bis 02.01. als "zwischen 28.12. und 02.01." */
/* "28.12. und 02.01" ohne Schlusspunkt: Im Satz folgt der Punkt, sonst stünde "02.01.." */
const scan1Between = C.scan1.replace(" bis ", " und ").replace(/\.$/, "");
const included = [
  "3D Körperscan zum Start",
  "Trainingsplan für 6 Wochen",
  `12 Kurse, höchstens 2 pro Woche`,
  "Training an den Geräten im Studio",
  "Herzfrequenzsensor als Leihgabe im Studio",
  `Zweiter 3D Körperscan, ${C.scan2}`,
];
const rules = [
  "Nur MOVEs aus dem Studio zählen.",
  "Kurse für alle höchstens 2 pro Woche und 1 pro Tag.",
  "Bei Gleichstand gewinnt, wer an mehr Tagen trainiert hat, danach entscheidet das Los.",
  "Mitarbeiter und Coaches sind außer Wertung.",
];
const faq: [string, string][] = [
  ["Muss ich Mitglied sein?", `Nein. Mitmachen kann jede Person ab 18. Mitglieder zahlen ${C.memberPrice} mit ihrem Code im Checkout.`],
  ["Bin ich fit genug?", "Dein Plan startet da, wo du stehst. Hast du Vorerkrankungen oder Beschwerden, klär die Teilnahme vorher ärztlich ab."],
  ["Was sind MOVEs?", "Die Mywellness App von Technogym zeichnet deine Bewegung als MOVEs auf. Für die Wertung zählen nur MOVEs aus dem Studio, an den Geräten, in Kursen und mit App und Sensor."],
  ["Wie viel Zeit brauche ich?", "Das hängt von deinem Plan ab. Für die Garantie checkst du in jeder der 6 Wochen mindestens 2 Mal im Studio ein, absolvierst deinen Trainingsplan vollständig und machst beide Scans. Im Preis sind höchstens 2 Kurse pro Woche."],
  ["Brauche ich einen eigenen Sensor?", "Nein. Den Herzfrequenzsensor bekommst du im Studio an der Theke."],
  ["Steht mein Name in der Rangliste?", "Nur wenn du zustimmst. Sonst steht dort ein Spitzname."],
  ["Was passiert mit meinen Daten?", "Werte aus dem 3D Scan, Herzfrequenz und MOVEs nutzen wir für Wertung und Garantie nur mit deiner Einwilligung. Die unterschreibst du beim Startscan."],
  ["Wie bekomme ich mein Geld aus der Garantie zurück?", "Wenn alle Bedingungen der Garantie erfüllt sind, schreib uns bis 19.02.2027 an info@skill-studios.com. Dann kommt das Geld bis 26.02.2027 auf das Zahlungsmittel deines Kaufs. Die Bedingungen stehen oben unter Garantie und in Nr. 7 der Teilnahmebedingungen."],
  ["Was, wenn zu wenige mitmachen?", `Haben bis ${C.signupUntil} weniger als 8 Personen gebucht, können wir die Challenge absagen. Dann bekommst du den vollen Preis zurück.`],
  ["Was passiert nach 6 Wochen?", "Nichts läuft weiter. Kein Abo, keine Verlängerung. Du entscheidest selbst, wie es weitergeht."],
  ["Wo ist das Studio?", "Herzogstraße 16 bis 20, 50667 Köln, zwei Minuten vom Neumarkt. Parken im Parkhaus Brückenstraße."],
];
const studio = [
  { src: "/img/gym/09-scaneca-3d-scan", label: "3D Scanner" },
  { src: "/img/gym/07-hyrox-schlitten", label: "HYROX Schlitten" },
  { src: "/img/gym/04-geraetepark", label: "Technogym Geräte" },
];

const Eyebrow = ({ children, dark = false }: { children: ReactNode; dark?: boolean }) =>
  <p className={`campaign-mono text-xs uppercase tracking-[0.18em] ${dark ? "text-black" : "text-[#FBFF00]"}`}>{children}</p>;
const buyClass = "campaign-button inline-flex min-h-[60px] w-full items-center justify-center gap-3 bg-[#FBFF00] px-8 text-lg font-black uppercase tracking-wide text-black transition-colors hover:bg-white sm:w-auto";
const outlineClass = "campaign-button inline-flex min-h-[52px] w-full items-center justify-center gap-2 border-2 border-white px-6 text-sm font-black uppercase tracking-wide text-white transition-colors hover:bg-white hover:text-black sm:w-auto";

/* Tage bis zum Anmeldeschluss: kommen erst nach dem Laden dazu (useDaysLeft, sonst wiche das vorgerenderte HTML ab). Der Platz dafür ist
   schon vorher frei, sonst rutschten Kernsatz und Garantie im Hero beim Laden nach unten (Lighthouse CLS 0,08 bei 412 px). */
const DaysLeftItem = ({ text }: { text: string }) => <li className="min-h-[1rem] min-w-[10rem] text-[#FBFF00]" aria-live="polite">{text}</li>;

function BuyButton({ where }: { where: string }) {
  return (
    <a href={C.buy} data-promo-cta onClick={() => { track("InitiateCheckout", { content_name: "Six Week Challenge", value: challengePriceValue(), currency: "EUR" }); trackCta(`cta_challenge_${where}`); }} className={buyClass}>
      Platz sichern <ArrowRight className="h-5 w-5" aria-hidden="true" />
    </a>
  );
}

export default function Challenge() {
  const open = useChallengeSignupOpen();
  const soldOut = challengeSoldOut();
  const canBuy = open && !soldOut;
  /* Tage bis zum Anmeldeschluss nur, solange man kaufen kann (nicht ausgebucht) */
  const daysLeft = useDaysLeft(canBuy ? C.signupEnd : undefined);
  usePageMeta(`Six Week Challenge in Köln, 6 Wochen, ${C.prizes[0]} für die meisten MOVEs — SKILL CGN`, `Wer vom ${C.range} im Studio die meisten MOVEs sammelt, gewinnt ${C.prizes[0]}. 6 Wochen Training mit Plan bei SKILL CGN in Köln, 3D Körperscan zum Start und am Ende, 12 Kurse, ${C.seats} Plätze. ${C.price} einmalig inkl. MwSt. Anmeldung bis ${C.signupUntil}.`);
  useEffect(() => { if (open) return afterConsent(() => track("ViewContent", { content_name: "Six Week Challenge", content_category: "Challenge" })); }, [open]);
  const showCounter = open && C.taken !== null && C.taken >= C.showCounterFrom;

  return (
    <div className="campaign-page">
      {/* ── HERO: Haken, Garantie mit Bedingungen, Preis und Kaufknopf im ersten Bild. Am Handy Text über dem Video (Verlauf von unten, damit
          der Text in jedem Videobild lesbar bleibt), ab 1024 px zweispaltig mit dem Video im Rahmen rechts. Das Standbild liegt unter dem
          Video und ist nur bei "Bewegung reduzieren" zu sehen (src/styles/index.css blendet Videos dann aus), das Video deckt es ganz. ── */}
      <section className="relative border-b border-white/10">
        <div className="relative mx-auto grid max-w-[1180px] items-center gap-12 px-5 pb-10 pt-8 md:px-10 md:pb-16 md:pt-14 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:pb-20 lg:pt-16">
          {/* Video: am Handy und Tablet hinter dem Text (Verlauf von oben nach unten dunkler, der Text steht auf mindestens 80 % Schwarz),
              ab 1024 px rechts im Rahmen mit voller Deckkraft. Ein Video für alle Breiten. Das Standbild darunter sieht man nur bei
              "Bewegung reduzieren" (src/styles/index.css blendet Videos dann aus), sonst deckt das Video es ganz. */}
          <div className="absolute inset-0 lg:relative lg:inset-auto lg:order-2" aria-hidden="true">
            <div className="absolute inset-0 hidden translate-x-5 translate-y-5 border border-[#FBFF00]/55 bg-[#2A3133] lg:block" />
            <div className="absolute inset-0 overflow-hidden lg:relative lg:aspect-[4/5]">
              <img src="/img/challenge/hero-poster.jpg" alt="" className="absolute inset-0 h-full w-full object-cover object-[60%_center]" />
              <video className="absolute inset-0 h-full w-full object-cover object-[60%_center]" autoPlay muted loop playsInline preload="metadata" poster="/img/challenge/hero-poster.jpg"><source src="/img/challenge/hero.mp4" type="video/mp4" /></video>
              <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/80 to-black lg:hidden" />
            </div>
          </div>
          <div className="relative lg:order-1">
            {/* Dachzeile am Handy auf schwarzem Grund: 12 px Gelb über hellen Videobildern lag sonst unter 4,5 zu 1 */}
            <p className="campaign-mono inline-block bg-black px-2 py-1 text-xs uppercase tracking-[0.18em] text-[#FBFF00] lg:bg-transparent lg:p-0">Six Week Challenge in Köln</p>
            {open ? <>
              <h1 className="campaign-display mt-3 text-[clamp(3.25rem,13vw,5.5rem)] uppercase leading-[0.88]">Neues Jahr.<br />6 Wochen.<br /><span className="text-[#FBFF00]">{`${nb(C.prizes[0])} für Platz${NB}1.`}</span></h1>
              <div className="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="campaign-mono whitespace-nowrap text-5xl font-medium leading-none text-[#FBFF00]">{nb(C.price)}</span>
                <span className="campaign-mono text-sm text-white/80">einmalig, inkl. MwSt. {`Mitglieder${NB}${nb(C.memberPrice)}.`}</span>
              </div>
              <div className="mt-4">{canBuy ? <BuyButton where="hero" /> : <p className="campaign-display text-3xl uppercase text-white">Alle {C.seats} Plätze sind vergeben.</p>}</div>
              {canBuy && <p className="mt-2 text-xs text-white/75">Es gelten die <Link to="/challenge/teilnahmebedingungen" className="font-bold text-white underline">Teilnahmebedingungen</Link>.</p>}
              {showCounter && !soldOut && <p className="campaign-mono mt-3 text-sm text-white">{C.taken} von {C.seats} Plätzen vergeben, noch {C.seats - (C.taken ?? 0)} frei.</p>}
              <ul className="campaign-mono mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/80">
                <li>{C.range}</li>
                <li>{C.seats} Plätze</li>
                <li>Anmeldung bis {C.signupUntil}</li>
                <li>Teilnahme ab 18</li>
                <DaysLeftItem text={daysLeft} />
              </ul>
              {/* Kernsatz: Wettbewerb und Garantie sind zwei Dinge. Gewertet wird Einsatz, gemessen der Körper (kein Ergebnisversprechen) */}
              <p className="mt-5 max-w-xl text-base font-bold leading-snug text-white">Gewertet wird dein Einsatz in MOVEs. Gemessen wird dein Körper im 3D Scanner.</p>
              <p className="mt-1 max-w-xl text-sm leading-relaxed text-white/80">Platz 1 ist, wer bis {C.end} im Studio die meisten MOVEs sammelt.</p>
              {/* Garantie als ein Satz, die Bedingungen vor der Zusage: Schneidet der Bildrand den Absatz ab, steht nie die Zusage allein im Bild
                  (Teilnahmebedingungen Nr. 7, Gegenprüfung 17.12.2026) */}
              <div className="mt-4 max-w-xl border-l-2 border-[#FBFF00] pl-4">
                <p className="campaign-mono text-xs uppercase tracking-[0.14em] text-[#FBFF00]">Garantie</p>
                <p className="mt-1 text-sm leading-relaxed text-white/85">Du checkst in jeder der 6 Wochen mindestens 2 Mal im Studio ein, absolvierst deinen Plan vollständig und hakst ihn in der App ab, machst beide Scans und hast trotzdem weder 1 Prozentpunkt Körperfett verloren noch 1 kg Muskelmasse aufgebaut? Dann bekommst du den gezahlten Preis zurück. <a href="#garantie" className="font-bold text-white underline">Alle Bedingungen</a></p>
              </div>
            </> : <>
              <h1 className="campaign-display mt-3 text-[clamp(3.25rem,13vw,5.5rem)] uppercase leading-[0.88]">Anmeldung<br /><span className="text-[#FBFF00]">geschlossen.</span></h1>
              <p className="mt-5 max-w-xl text-lg leading-relaxed text-white/85">Die Anmeldung endete am {C.signupUntil}. Die Challenge läuft vom {C.start} bis {C.end}, die Siegerehrung ist am {C.finale} im Studio.</p>
              <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                <Link to="/challenge/hub" className={outlineClass}>Schon dabei? Zum Hub <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
                <Link to="/probetraining" className={outlineClass}>Kostenloses Probetraining</Link>
              </div>
            </>}
          </div>
        </div>
      </section>

      {/* ── DIE 6 WOCHEN: Zeitstrahl von Startscan bis Siegerehrung. Die Wochen ohne eigene Daten, solange nicht festgelegt ist, ob eine Woche
          von Samstag bis Freitag oder als Kalenderwoche zählt (Teilnahmebedingungen Nr. 7). Je Woche zwei Felder für die 2 Kurse, zusammen 12. ── */}
      <section className="bg-[#2A3133]" aria-labelledby="ablauf">
        <div className="mx-auto max-w-[1180px] px-5 py-14 md:px-10 md:py-24">
          <Eyebrow>So laufen die 6 Wochen</Eyebrow>
          <h2 id="ablauf" className="campaign-display mt-3 text-[2.5rem] uppercase leading-[0.92] md:text-7xl">Start. 6 Wochen. <span className="text-[#FBFF00]">Vergleich.</span></h2>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/80">6 Wochen Training mit Plan im Studio. Am Anfang und am Ende steht ein 3D Körperscan, dazwischen Kurse und Training an den Geräten. Jede Einheit im Studio, die die Mywellness App aufzeichnet, bringt MOVEs.</p>
          <ol className="mt-10 grid gap-px bg-white/15 md:grid-cols-2 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,4fr)_minmax(0,1.2fr)_minmax(0,1.2fr)]">
            <li className="bg-black p-5 md:p-6">
              <p className="campaign-mono text-xs text-[#FBFF00]">{C.scan1}</p>
              <h3 className="campaign-display mt-2 text-3xl uppercase leading-none">Startscan</h3>
              <p className="mt-2 text-sm leading-relaxed text-white/75">30 Minuten im Studio. 3D Körperscan, dein Ziel, dein Trainingsplan. App und Sensor richten wir mit dir ein.</p>
            </li>
            <li className="bg-[#2A3133] p-5 md:col-span-2 md:p-6 xl:col-span-1">
              <p className="campaign-mono text-xs text-[#FBFF00]">{C.range}</p>
              <h3 className="campaign-display mt-2 text-3xl uppercase leading-none">6 Wochen Training</h3>
              <p className="mt-2 text-sm leading-relaxed text-white/75">Ein Start für alle am {C.start}. Ab dann zählt jede Einheit im Studio, die die App aufzeichnet.</p>
              <div className="mt-4 grid grid-cols-3 gap-px bg-white/15 sm:grid-cols-6">
                {[1, 2, 3, 4, 5, 6].map(w => (
                  <div key={w} className="bg-[#2A3133] p-3">
                    <p className="campaign-mono text-[12px] text-white/80">{`Woche${NB}${w}`}</p>
                    <div className="mt-2 flex gap-1.5" aria-hidden="true"><span className="h-4 w-4 border border-[#FBFF00]" /><span className="h-4 w-4 border border-[#FBFF00]" /></div>
                    <p className="mt-2 text-[12px] leading-snug text-white/75">2 Kurse plus Geräte</p>
                  </div>
                ))}
              </div>
              <p className="mt-4 text-sm leading-relaxed text-white/75">Kurse höchstens 2 pro Woche und 1 pro Tag, zusammen 12. Den Sensor bekommst du an der Theke.</p>
            </li>
            <li className="bg-black p-5 md:p-6">
              <p className="campaign-mono text-xs text-[#FBFF00]">{C.scan2}</p>
              <h3 className="campaign-display mt-2 text-3xl uppercase leading-none">{`Zweiter${NB}Scan`}</h3>
              <p className="mt-2 text-sm leading-relaxed text-white/75">In der letzten Woche, derselbe 3D Scan wie am Start. Jetzt siehst du den Vergleich.</p>
            </li>
            <li className="bg-black p-5 md:p-6">
              <p className="campaign-mono text-xs text-[#FBFF00]">{C.finale}</p>
              <h3 className="campaign-display mt-2 text-3xl uppercase leading-none">Siegerehrung</h3>
              <p className="mt-2 text-sm leading-relaxed text-white/75">Im Studio. Die drei mit den meisten MOVEs bekommen ihre Preise.</p>
            </li>
          </ol>

          <div className="mt-14 grid items-start gap-10 md:grid-cols-2">
            <div>
              <Eyebrow>{open ? "Im Preis" : "Für Teilnehmer"}</Eyebrow>
              <h3 className="campaign-display mt-3 text-4xl uppercase leading-none md:text-5xl">Das ist drin.</h3>
              <ul className="mt-5">
                {included.map(x => <li key={x} className="flex items-start gap-3 border-b border-white/15 py-3.5 text-base"><Check className="mt-0.5 h-5 w-5 shrink-0 text-[#FBFF00]" aria-hidden="true" />{x}</li>)}
              </ul>
              <p className="mt-4 text-sm text-white/70">Kein Abo, keine Verlängerung. Nicht genutzte Kurse verfallen.</p>
            </div>
            <figure className="relative">
              <picture>
                <source media="(max-width: 767px)" srcSet="/img/gym/09-scaneca-3d-scan-m.webp" />
                <img src="/img/gym/09-scaneca-3d-scan.webp" alt="3D Körperscanner im Studio von SKILL CGN" loading="lazy" decoding="async" className="aspect-[4/5] w-full object-cover" />
              </picture>
              <figcaption className="campaign-mono mt-2 text-xs text-white/70">Der 3D Körperscanner im Studio. Zwei Scans, ein Vergleich.</figcaption>
            {/* Leeres Messprotokoll statt Vorher-Nachher: zeigt, was gemessen wird, ohne Werte echter Personen und ohne ein Ergebnis zu versprechen */}
            <div className="mt-6 overflow-hidden border border-white/20">
              <p className="campaign-mono border-b border-white/20 bg-[#2A3133] px-4 py-2 text-xs uppercase tracking-[0.14em] text-white/80">Dein Messprotokoll</p>
              <table className="w-full table-fixed text-left text-sm">
                <thead><tr className="campaign-mono align-top text-xs text-[#FBFF00]"><th className="w-[40%] px-3 py-3 font-normal sm:px-4"><span className="sr-only">Wert</span></th><th className="px-2 py-3 font-normal">Scan 1<span className="hidden text-white/70 sm:block">{C.scan1}</span></th><th className="px-2 py-3 font-normal">Scan 2<span className="hidden text-white/70 sm:block">{C.scan2}</span></th></tr></thead>
                <tbody>
                  {["Körperfett in %", "Muskelmasse in kg"].map(r => (
                    <tr key={r} className="border-t border-white/15"><th scope="row" className="px-3 py-3 font-normal text-white/85 sm:px-4">{r}</th><td className="px-2 py-3"><span className="block h-6 w-full max-w-16 border-b border-dashed border-white/40"><span className="sr-only">noch leer</span></span></td><td className="px-2 py-3"><span className="block h-6 w-full max-w-16 border-b border-dashed border-white/40"><span className="sr-only">noch leer</span></span></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            </figure>
          </div>
        </div>
      </section>

      {/* ── GARANTIE: vollständig wie Nr. 7 der Teilnahmebedingungen ── */}
      <section id="garantie" className="scroll-mt-24 bg-black" aria-labelledby="garantie-h">
        <div className="mx-auto max-w-[1180px] px-5 py-14 md:px-10 md:py-24">
          <div className="border border-[#FBFF00] p-6 md:p-10">
            <Eyebrow>Garantie</Eyebrow>
            <h2 id="garantie-h" className="campaign-display mt-3 text-[2.5rem] uppercase leading-[0.92] md:text-7xl">{`Kein Ergebnis? Geld${NB}zurück.`}</h2>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/85">Du bekommst den gezahlten Preis zurück, wenn alle vier Punkte zutreffen.</p>
            <ol className="mt-4 max-w-3xl border-t border-white/15">
              {["In jeder der 6 Wochen mindestens 2 Mal im Studio eingecheckt.", "Trainingsplan vollständig absolviert und in der App abgehakt.", "Beide Scans im Studio gemacht.", "Trotzdem weder 1 Prozentpunkt Körperfett verloren noch 1 kg Muskelmasse aufgebaut, gemessen mit dem 3D Scanner im Studio."].map((x, i) => (
                <li key={x} className="flex items-baseline gap-4 border-b border-white/15 py-3"><span className="campaign-mono shrink-0 text-sm text-[#FBFF00]">0{i + 1}</span><span className="text-base leading-snug">{x}</span></li>
              ))}
            </ol>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-white/85">Melde dich bis 19.02.2027 per E-Mail an info@skill-studios.com. Das Geld kommt bis 26.02.2027 auf das Zahlungsmittel deines Kaufs. Der Gewinner des Geldpreises bekommt keine Erstattung.</p>
            <p className="mt-4 text-sm text-white/70">Verbindlich sind die <Link to="/challenge/teilnahmebedingungen" className="font-bold text-[#FBFF00] underline">Teilnahmebedingungen</Link>.</p>
          </div>
        </div>
      </section>

      {/* ── WERTUNG: Regeln aus den Teilnahmebedingungen, keine Aussage über Chancen nach Größe oder Gewicht ── */}
      <section className="bg-[#2A3133]" aria-labelledby="wertung">
        <div className="mx-auto max-w-[1180px] px-5 py-14 md:px-10 md:py-24">
          <Eyebrow>Wertung</Eyebrow>
          <h2 id="wertung" className="campaign-display mt-3 text-[2.5rem] uppercase leading-[0.92] md:text-7xl">Die meisten MOVEs <span className="text-[#FBFF00]">gewinnen.</span></h2>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/80">Gewertet werden die MOVEs, die du im Studio sammelst und die die Mywellness App von Technogym aufzeichnet, an den Geräten, in Kursen und mit Sensor.</p>
          <div className="mt-10 grid items-end gap-1 sm:grid-cols-3">
            <div className="order-1 bg-black p-6 sm:order-2 sm:pt-10">
              <p className="campaign-mono text-sm text-[#FBFF00]">Platz 1</p>
              <p className="campaign-mono mt-2 whitespace-nowrap text-[clamp(3.5rem,12vw,5.5rem)] font-medium leading-none text-[#FBFF00] sm:text-[clamp(3.5rem,6vw,5.5rem)]">{nb(C.prizes[0])}</p>
              <p className="mt-2 text-sm text-white/75">per Überweisung</p>
            </div>
            <div className="order-2 bg-black p-6 sm:order-1">
              <p className="campaign-mono text-sm text-white/70">Platz 2</p>
              <p className="campaign-display mt-2 text-3xl uppercase leading-none">{C.prizes[1]}</p>
            </div>
            <div className="order-3 bg-black p-6">
              <p className="campaign-mono text-sm text-white/70">Platz 3</p>
              <p className="campaign-display mt-2 text-3xl uppercase leading-none">{C.prizes[2]}</p>
            </div>
          </div>
          <p className="mt-3 text-sm text-white/70">Wer schon Mitglied ist, bekommt auf Platz 2 und 3 stattdessen 3 beitragsfreie Monate. Siegerehrung am {C.finale} im Studio.</p>
          <div className="mt-10 grid gap-10 md:grid-cols-2">
            <div>
              <p className="campaign-mono text-xs uppercase tracking-[0.14em] text-white/70">Gleiche Regeln für alle</p>
              <ul className="mt-3">{rules.map(r => <li key={r} className="flex items-start gap-3 border-b border-white/15 py-3.5 text-base"><Check className="mt-0.5 h-5 w-5 shrink-0 text-[#FBFF00]" aria-hidden="true" />{r}</li>)}</ul>
            </div>
            <div>
              <p className="campaign-mono text-xs uppercase tracking-[0.14em] text-white/70">Rangliste</p>
              <p className="mt-3 text-base leading-relaxed text-white/85">Ab {C.start} läuft die Rangliste im Challenge Hub. Dein Name steht dort nur mit deiner Einwilligung, sonst ein Spitzname.</p>
            </div>
          </div>
        </div>
      </section>

      {/* ── STUDIO: Ort und echte Bilder für Besucher aus Anzeigen. Ohne Google-Sterne: dort fehlten Stand und Hinweis zur Prüfung der Bewertungen
          (§ 5b Abs. 3 UWG, Frage an den Anwalt für die ganze Website). ── */}
      <section className="bg-black" aria-labelledby="studio">
        <div className="mx-auto max-w-[1180px] px-5 py-14 md:px-10 md:py-24">
          <Eyebrow>Wo du trainierst</Eyebrow>
          <h2 id="studio" className="campaign-display mt-3 text-[2.5rem] uppercase leading-[0.92] md:text-7xl">Mitten in Köln.</h2>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/80">HYROX Official Gym mit Technogym Geräten und 3D Körperscanner. Herzogstraße 16 bis 20, 50667 Köln, zwei Minuten vom Neumarkt.</p>
          <div className="mt-8 grid grid-cols-3 gap-1 md:gap-2">
            {studio.map(s => (
              <figure key={s.src}>
                <picture>
                  <source media="(max-width: 767px)" srcSet={`${s.src}-m.webp`} />
                  <img src={`${s.src}.webp`} alt={`${s.label} bei SKILL CGN`} loading="lazy" decoding="async" className="aspect-[4/5] w-full object-cover md:aspect-[4/3]" />
                </picture>
                <figcaption className="campaign-mono mt-2 text-[12px] text-white/70">{s.label}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* ── FRAGEN ── */}
      <section className="bg-[#2A3133]" aria-labelledby="fragen">
        <div className="mx-auto max-w-[1180px] px-5 py-14 md:px-10 md:py-24">
          <Eyebrow>Fragen</Eyebrow>
          <h2 id="fragen" className="campaign-display mt-3 text-[2.5rem] uppercase leading-[0.92] md:text-7xl">Gut zu wissen.</h2>
          <Faq items={open ? faq : faq.filter(([q]) => q !== "Muss ich Mitglied sein?" && q !== "Was, wenn zu wenige mitmachen?")} />
        </div>
      </section>

      {/* ── ABSCHLUSS: letzter Abschnitt vor dem Footer ── */}
      <section id="buchen" className="scroll-mt-24 border-t-4 border-[#FBFF00] bg-black" aria-labelledby="buchen-h">
        <div className="mx-auto max-w-[1180px] px-5 py-14 md:px-10 md:py-24">
          <Eyebrow>{open ? "Jetzt buchen" : "Six Week Challenge"}</Eyebrow>
          {open ? <>
            <h2 id="buchen-h" className="campaign-display mt-3 text-[2.5rem] uppercase leading-[0.92] md:text-7xl">Dein Platz.</h2>
            <div className="mt-6 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="campaign-mono whitespace-nowrap text-5xl font-medium leading-none text-[#FBFF00]">{nb(C.price)}</span>
              <span className="campaign-mono text-sm text-white/80">einmalig, inkl. MwSt. Kein Abo, keine Verlängerung.</span>
            </div>
            <ul className="campaign-mono mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-white/75">
              <li>{`Mitglieder ${nb(C.memberPrice)}`}</li>
              <li>{C.seats} Plätze</li>
              <li>Anmeldung bis {C.signupUntil}</li>
              <li>Teilnahme ab 18</li>
              <DaysLeftItem text={daysLeft} />
            </ul>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
              {canBuy ? <BuyButton where="abschluss" /> : <p className="campaign-display text-3xl uppercase">Alle {C.seats} Plätze sind vergeben.</p>}
              <a href={`${WHATSAPP}?text=${encodeURIComponent("Hallo SKILL Team, ich habe eine Frage zur Six Week Challenge.")}`} target="_blank" rel="noopener noreferrer" onClick={() => { trackOnce("contact-whatsapp_challenge_frage", "Contact", { content_name: "whatsapp_challenge_frage", ...utmParams() }); trackCta("cta_challenge_whatsapp"); }} className={outlineClass}><MessageCircle className="h-4 w-4" aria-hidden="true" /> Frage per WhatsApp</a>
            </div>
            <ul className="mt-6 max-w-2xl space-y-2 text-base leading-relaxed text-white/80">
              <li>Sicher bezahlen bei Stripe, mit Karte, Apple Pay, Google Pay oder Lastschrift.</li>
              <li>Nach dem Kauf kommt eine E-Mail mit Bestätigung, Teilnahmebedingungen und Widerrufsbelehrung. Wir melden uns für deinen Termin zum Startscan zwischen {scan1Between}. Du kannst uns auch direkt per WhatsApp schreiben.</li>
            </ul>
            <p className="mt-4 text-sm text-white/70">Es gelten die <Link to="/challenge/teilnahmebedingungen" className="font-bold text-[#FBFF00] underline">Teilnahmebedingungen mit Widerrufsbelehrung</Link>. Kommt die Challenge nicht zustande, bekommst du den vollen Preis zurück.</p>
          </> : <>
            <h2 id="buchen-h" className="campaign-display mt-3 text-[2.5rem] uppercase leading-[0.92] md:text-7xl">Schon dabei?</h2>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/80">Kurse, Rangliste und Regeln findest du im Challenge Hub. Die Challenge läuft vom {C.start} bis {C.end}.</p>
            <Link to="/challenge/hub" className={`${outlineClass} mt-6`}>Zum Challenge Hub <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
          </>}
          {open && <p className="mt-10 text-sm text-white/70">Schon dabei? <Link to="/challenge/hub" className="font-bold text-[#FBFF00] underline">Zum Challenge Hub</Link> mit Kursen, Rangliste und Regeln.</p>}
        </div>
      </section>
    </div>
  );
}
