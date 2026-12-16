/*
 * SKILL CGN, Startseite. Ziel: kostenloses Probetraining mit 3D Scan oder ein Tarif. Gestaltung nach DESIGN.md.
 * Reihenfolge nach dem Auftrag vom 15.12.2026 (Teil C4): Aktionsleiste (bestehende Logik aus src/lib/blackweek.ts, bis 24.12. der
 * Weihnachtsgutschein), Hero, Bewertungen, Tarife (die zwei Karten von /mitgliedschaft, Preise nur aus dem rate-bundle), "So startest du."
 * in drei Schritten, Fotos, Personal Training, Standort und Parken, FAQ, Schluss mit "Put in the work.".
 * Die 6-Wochen-Challenge (src/config/challenge.ts) hat ihren Platz nach "So startest du.", bleibt aber aus, bis Boris Inhalte und Preise
 * freigibt. Jeder Abschnitt trägt data-home, npm run test:design prüft damit die Reihenfolge und den Schalter.
 * Positionierung: Dein Coach. Dein Plan. Betreutes Training mit System in der Kölner Innenstadt. HYROX ist Format und Siegel, nicht Spitze.
 * Mit Teil C nicht mehr auf der Startseite: Coaches, "Kein normales Gym", die Leiste "Alles drin. Nichts extra.", Probetraining in drei
 * Schritten, Scan-Vergleich (war ausgeblendet), Formate, Black Month und der gelbe Parkblock (beide waren seit 1.12. aus), dazu die
 * Preiskarten und der Hero der Aktionen vor dem 1.12.2026. Die kamen nicht mehr vor: campaignToday (src/lib/datum.ts) geht nie zurück.
 */
import { useState, type CSSProperties } from "react";
import { ArrowRight, Check, ChevronDown, Clock, MapPin, ParkingSquare, Phone, Zap } from "lucide-react";
import { Link } from "react-router-dom";
import { usePageMeta } from "@/lib/meta";
import { WHATSAPP, PHONE, PHONE_HREF } from "@/lib/magicline";
import { FaqJsonLd, faqLd, useStaleJsonLd } from "@/lib/jsonld";
import { OPENING_HOURS } from "@/components/Footer";
import GymGallery from "@/components/GymGallery";
import { trackCta } from "@/lib/events";
import { useBlackMonthActive } from "@/lib/blackmonth";
import { usePromo, useDaysLeft } from "@/lib/blackweek";
import { useTariffs } from "@/lib/useTariffs";
import TariffCards, { TariffNotes, tariffHeadline } from "@/components/TariffCards";
import { Start39Hint } from "@/components/Start39Notice";
import { GOOGLE_REVIEWS_URL, GOOGLE_RATING, GOOGLE_RATING_TEXT, REVIEWS } from "@/lib/reviews";
import { CHALLENGE, challengeOn, challengeDate } from "@/config/challenge";

// ─── Daten ────────────────────────────────────────────────────────────────────

/* Foto im Hero: Boris (Founder). Kleine Fassung (240 px) am Handy. */
const BORIS_PHOTO = "/img/manus/coach-boris-v2.webp";
const BORIS_SRCSET = "/img/manus/coach-boris-v2-240.webp 240w, /img/manus/coach-boris-v2.webp 840w";

/* Bewertung als Zahl in Mono, ohne Sterne (DESIGN.md). Zahl, Anzahl und Zitate nur aus src/lib/reviews.ts. */
const RATING_LABEL = GOOGLE_RATING_TEXT.startsWith(GOOGLE_RATING) ? GOOGLE_RATING_TEXT.slice(GOOGLE_RATING.length).trim() : GOOGLE_RATING_TEXT;

/* So startest du: gilt für GYM und SKILL. Schritte wie auf /gym29 (src/pages/Gym29.tsx), die Sätze darunter aus dem Kleingedruckten der
   Tarife (src/components/TariffCards.tsx) und aus der Liste zum Scan-Termin der Dankeseite (SCAN_EXPECT in src/pages/MitgliedschaftDanke.tsx). */
const START_STEPS = [
  { title: "Online abschließen.", text: "14\u00a0Tage Widerruf beim Onlineabschluss." },
  { title: "Termin für Körperscan und Trainingsplan wählen.", text: "Dein Startpunkt in Zahlen. Muskeln, Körperfett und Haltung." },
  { title: "Bändchen abholen und loslegen.", text: "Damit kommst du ab dem Tag ins Gym." },
] as const;

/* Personal Training: Texte und Foto von /personal-training (src/pages/PersonalTraining.tsx), ohne Preis. Die Preise der Karten stehen nur dort. */
const PT_INCLUDED = ["Komplettes Assessment", "Anamnese", "Dein Trainingsprogramm", "Erfolgsversprechen", "Geld-zurück-Garantie"] as const;
const PT_FACTS = ["Termin auf Anfrage", "45 oder 60\u00a0Minuten"] as const;
const PT_PHOTO = "/img/manus/boris-portrait-800.webp";
const PT_SRCSET = "/img/manus/boris-portrait-480.webp 480w, /img/manus/boris-portrait-800.webp 800w";

/* Zeiten wie im Footer (OPENING_HOURS), hier mit "bis" statt Strich, wie auf /gym29 */
const bis = (s: string) => s.replace(/\s*–\s*/g, " bis ");

/* FAQ, auch als FAQPage-JSON-LD (gleiche Fragen wie sichtbar). Stand seit 1.12.2026 (zwei Tarife, ohne START 39 und ohne die Frage zum
   Parken). Die Antwort zu "Welcher Tarif passt zu mir?" steht nicht im Auftrag vom 15.12.2026, sie ist aus den Sätzen der beiden Tarife
   abgeleitet (GYM "Du trainierst allein.", SKILL "Dein Coach bleibt dran.", src/config/offers.ts) und wartet auf die Freigabe durch Boris.
   Adresse mit "bis" statt Strich wie in der Antwort davor. */
const FAQ: { q: string; a: string }[] = [
  { q: "Was passiert beim Probetraining?", a: "Du wählst online einen Termin, kommst ins Gym und trainierst 30\u00a0Minuten mit einem Coach. Der 3D Körperscan ist inklusive, du siehst deinen Startpunkt in Zahlen. Kostenlos und unverbindlich." },
  { q: "Ist SKILL CGN für Anfänger geeignet?", a: "Ja. Du musst nicht fit sein, um anzufangen. Der Coach passt jede Class an dein Level an. Wichtig ist nur, dass du anfängst." },
  { q: "Welcher Tarif passt zu mir?", a: "Du trainierst lieber allein? Dann GYM. Du willst Kurse und einen Coach, der dranbleibt? Dann SKILL." },
  { q: "Kann ich monatlich kündigen?", a: "Ja. Jeder Tarif ist monatlich kündbar. Preise und Laufzeiten siehst du bei den Tarifen." },
  { q: "Hat SKILL Cologne geschlossen?", a: "Nein. Wir sind im Mai in die Herzogstraße 16 bis 20 umgezogen, zwei Minuten vom Neumarkt, und haben täglich geöffnet." },
  { q: "Wie erreiche ich euch?", a: `Telefon ${PHONE}, per WhatsApp oder E-Mail an info@skill-studios.com. Herzogstraße 16 bis 20, 50667\u00a0Köln, Bahn Neumarkt oder Rudolfplatz.` },
];

/* Dachzeile über jeder Überschrift, Knöpfe und Überschriften nach DESIGN.md */
const badge = "eyebrow mb-4";
const h2 = "font-display text-display-lg uppercase tracking-tight";
/* Ein gelber Knopf je Bildschirm: Am Handy steht unten die gelbe feste Leiste (MobileContactBar). Knöpfe zum Probetraining sind deshalb nur
   gelb, wenn das Probetraining das beworbene Angebot ist (dann data-promo-cta, die Leiste blendet sich bei ihnen aus), sonst Rahmenknöpfe. */
const trialBtn = (probe: boolean) => probe ? "btn-primary btn-lg gap-3" : "btn-secondary btn-lg gap-3";
/* Auftritt im Hero: Stufe 0, 1, 2 und so weiter, je 70 ms später (.skill-enter und .skill-rise in src/styles/index.css) */
const at = (i: number) => ({ "--i": i }) as CSSProperties;

function FaqItem({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`border-l-4 transition-colors duration-200 ${open ? "border-primary bg-background" : "border-line hover:border-primary/60"}`}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(v => !v)} className="flex min-h-[44px] w-full items-center justify-between px-6 py-4 text-left">
        <span className="pr-4 font-sans text-sm font-bold uppercase tracking-wide md:text-base">{q}</span>
        <ChevronDown className={`h-5 w-5 shrink-0 text-primary transition-transform duration-200 ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {open && <div className="px-6 pb-6"><p className="max-w-2xl font-sans text-body text-grey-light">{a}</p></div>}
    </div>
  );
}

// ─── Seite ────────────────────────────────────────────────────────────────────

/* Abschnitte nach dem Hero in der Reihenfolge der Seite. Die Flächen wechseln von hinten gezählt: der Schluss ist schwarz (vor dem Footer,
   DESIGN.md Rhythmus), davor abwechselnd Anthrazit und Schwarz. Kommt die Challenge dazu, rechnet sich alles davor neu, die Tarifkarten
   bekommen dann über surface die passende Fläche. Treffen Hero und erster Abschnitt mit gleicher Fläche aufeinander, trennt sie die gelbe Linie
   unter dem Hero. */
type Key = "reviews" | "tarife" | "start" | "challenge" | "fotos" | "pt" | "standort" | "faq" | "schluss";
const showChallenge = challengeOn();
const SECTIONS: Key[] = ["reviews", "tarife", "start", ...(showChallenge ? ["challenge" as const] : []), "fotos", "pt", "standort", "faq", "schluss"];
const black = (k: Key) => (SECTIONS.length - 1 - SECTIONS.indexOf(k)) % 2 === 0;
const tone = (k: Key) => (black(k) ? "section-black" : "section-anthracite");
/* Karten und Zellen auf der Fläche: auf Schwarz Anthrazit, auf Anthrazit Schwarz */
const cell = (k: Key) => (black(k) ? "bg-card" : "bg-background");

export default function Home() {
  /* Description wie in src/routes.ts */
  usePageMeta("SKILL CGN, Dein Coach. Dein Plan. Training mit System in der Kölner Innenstadt",
    "Betreutes Training mit Coach in jeder Class, 3D Körperscan und Plan. Boutique Gym mit Technogym, zwei Minuten vom Neumarkt. Probetraining kostenlos.");
  const tariffs = useTariffs();
  const head = tariffHeadline(tariffs);
  const blackMonth = useBlackMonthActive();
  const promo = usePromo();
  /* Probetraining als beworbenes Angebot: dann ist sein Knopf gelb (trialBtn) */
  const probe = promo.key === "probetraining";
  /* HTML aus einem Build vor dem 1.12.2026: FAQ-JSON-LD im Kopf nennt noch START 39 oder die alten Tarife, im Browser durch die aktuelle FAQ ersetzen */
  useStaleJsonLd(true, t => t.includes('"FAQPage"') && (t.includes("START 39") || t.includes("SKILL Mitgliedschaft")), faqLd(FAQ));
  /* Banner zählt bis zum Ende des beworbenen Angebots (bis 24.12. der Weihnachtsgutschein) */
  const daysLeft = useDaysLeft(promo.ends);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <FaqJsonLd items={FAQ} />

      {/* ── AKTIONSLEISTE: immer nur ein Angebot (usePromo: bis 24.12. der Weihnachtsgutschein, danach SKILL). Unverändert, auch die Schrift.
          Die Tage bis zum Ende kommen erst im Browser dazu. Bei manchen Breiten wird die Leiste dann eine Zeile höher und schiebt die Seite
          (CLS, gemessene Breiten in DESIGN.md, noch offen), mit 12 px am Handy auch bei 412 px, der Breite von Lighthouse mobil. ── */}
      {!blackMonth && <Link data-home="aktion" to={promo.path} onClick={() => trackCta(`cta_${promo.key}_banner`)} className="campaign-button btn-bar relative z-20 mt-20 flex items-center justify-center gap-3 bg-primary px-4 py-3 text-center text-primary-foreground hover:bg-white">
        <Zap className="hidden h-4 w-4 shrink-0 sm:block" aria-hidden="true" />
        <span className="font-mono text-[11px] uppercase tracking-[0.16em] sm:text-xs"><span className="font-black">{promo.label}</span> {promo.banner}{daysLeft && <> · <span className="whitespace-nowrap font-black">{daysLeft}</span></>}</span>
        <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
      </Link>}

      {/* ── HERO. Auftritt beim Laden (Auftrag C3.1), nur hier: Dachzeile, Headline zeilenweise, Text, Knöpfe, je 70 ms später, 520 ms.
          Headline und Text nur mit transform (.skill-rise), ohne Deckkraft: Sie sind ab dem ersten Bild gemalt, so kommt das LCP-Element
          (am Handy der Text, am Rechner eine Zeile der Headline oder das Foto) nicht später als vorher. Dachzeile und Knöpfe mit .skill-enter.
          Die Klassen stehen im vorgerenderten HTML, die Animation läuft mit dem ersten Bild und startet bei der Hydrierung nicht neu, weil React
          die Knoten übernimmt. Bei reduzierter Bewegung steht alles sofort. ── */}
      <section data-home="hero" className="relative overflow-hidden border-b-4 border-primary">
        <div className="campaign-grid absolute inset-0 opacity-70" aria-hidden="true" />
        <div className="container relative z-10 py-12 md:py-16">
          <div className="grid gap-12 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
            <div className="max-w-3xl">
              <p className="eyebrow skill-enter" style={at(0)}>Show up. Earn it.</p>
              <h1 className="mt-6 font-display text-display-xl uppercase tracking-tight">
                <span className="skill-rise block" style={at(1)}>Dein Coach.</span>
                <span className="skill-rise block text-primary" style={at(2)}>Dein Plan.</span>
                <span className="skill-rise block" style={at(3)}>Mitten in Köln.</span>
              </h1>
              <p className="skill-rise mt-6 max-w-xl font-sans text-body text-grey-light md:text-body-lg" style={at(4)}>Betreutes Training mit System: Coach in jeder Class, 3D Körperscan und ein Plan mit deinem Namen. Boutique Gym mit Technogym, zwei Minuten vom Neumarkt.</p>
              <div className="skill-enter mt-8 max-w-md" style={at(5)}>
                <Link data-promo-cta to={promo.formPath} onClick={() => trackCta(`cta_${promo.key}_hero`)} className="btn-primary btn-lg w-full gap-3">{promo.cta} <ArrowRight className="h-4 w-4" /></Link>
                {promo.line && <p className="mt-2 text-center font-mono text-xs uppercase tracking-[0.14em] text-grey">{promo.line}</p>}
                {!probe && <Link to="/probetraining" onClick={() => trackCta("cta_probetraining_hero")} className="btn-secondary mt-4 w-full">Kostenloses Probetraining</Link>}
              </div>
            </div>
            {/* Gesicht: Boris. Ohne Auftritt, steht vom ersten Bild an. Am Rechner ist das Foto das LCP-Element (die Zeilen der Headline zählen
                einzeln), deshalb lädt es sofort und mit hoher Priorität. Am Handy ist es klein (240 px Fassung). */}
            <figure className="flex items-center gap-4 lg:flex-col lg:items-start lg:gap-6">
              <img src={BORIS_PHOTO} srcSet={BORIS_SRCSET} sizes="(min-width: 1024px) 360px, (min-width: 640px) 112px, 80px" alt="Boris, Founder SKILL CGN" width={840} height={1050} className="h-24 w-20 shrink-0 border border-line object-cover sm:h-32 sm:w-28 lg:aspect-[4/5] lg:h-auto lg:w-full lg:max-w-[360px]" {...{ fetchpriority: "high" } as Record<string, string>} decoding="async" />
              <figcaption><p className="font-sans text-sm font-bold leading-snug md:text-base">„Progression vor Perfektion.“</p><p className="mt-1 font-mono text-xs uppercase tracking-[0.16em] text-primary">Boris, Founder</p></figcaption>
            </figure>
          </div>
        </div>
      </section>

      {/* ── BEWERTUNGEN: Kennzahlen groß in Mono (Auftrag C3.3), darunter drei Zitate unverändert aus src/lib/reviews.ts ── */}
      <section data-home="reviews" className={tone("reviews")}>
        <div className="container" data-reveal>
          {/* Überschrift des Abschnitts als Dachzeile: h2 in Mono (die Grundregel für h2 setzt sonst Bebas Neue) */}
          <h2 className={`${badge} font-mono text-eyebrow`}>Bewertungen</h2>
          <ul className="skill-lines grid border border-line sm:grid-cols-2">
            <li className={cell("reviews")}>
              <a href={GOOGLE_REVIEWS_URL} target="_blank" rel="noopener noreferrer" className="group block p-6 md:p-8">
                <span className="block font-mono text-figure font-medium leading-none text-foreground">{GOOGLE_RATING}</span>
                <span className="mt-3 block font-mono text-xs uppercase tracking-[0.16em] text-grey-light group-hover:text-primary">{RATING_LABEL}</span>
              </a>
            </li>
            <li className={`${cell("reviews")} p-6 md:p-8`}>
              <span className="block font-mono text-figure font-medium leading-none text-foreground">HYROX</span>
              <span className="mt-3 block font-mono text-xs uppercase tracking-[0.16em] text-grey-light">Official Gym</span>
            </li>
          </ul>
          <ul className="skill-lines mt-px grid border border-t-0 border-line md:grid-cols-3">
            {REVIEWS.map(r => (
              <li key={r.name} className={`${cell("reviews")} flex flex-col gap-4 p-6 md:p-8`}>
                <blockquote className="flex-1 font-sans text-body text-foreground">„{r.text}“</blockquote>
                <p className="font-mono text-xs uppercase tracking-[0.16em] text-grey">{r.name}, Google</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ── TARIFE: dieselben Karten wie /mitgliedschaft, SKILL hervorgehoben. Ohne Bundle-ID keine Karte und kein Fehler (TariffCards). ── */}
      <section data-home="tarife" className={tone("tarife")} id="memberships">
        <div className="container">
          <div className="mb-8" data-reveal><p className={badge}>Mitgliedschaft</p><h2 className={h2}>{head[0]}<br /><span className="text-primary">{head[1]}</span></h2></div>
          <TariffCards state={tariffs} place="home" promoCta={promo.key === "skill" || promo.key === "weihnachten"} surface={black("tarife") ? "black" : "anthracite"} />
          <TariffNotes state={tariffs} />
          <Start39Hint />
          <div className="mt-8 text-center"><Link to="/mitgliedschaft" onClick={() => trackCta("cta_mitgliedschaft_startseite")} className="btn-secondary btn-sm">Alle Tarife vergleichen <ArrowRight className="h-4 w-4" /></Link></div>
        </div>
      </section>

      {/* ── SO STARTEST DU: drei Schritte, gleich für GYM und SKILL ── */}
      <section data-home="start" className={tone("start")} id="start">
        <div className="container" data-reveal>
          <p className={badge}>Dein Start</p>
          <h2 className={h2}>So startest du.</h2>
          <ol className="skill-lines mt-8 grid border border-line md:grid-cols-3">
            {START_STEPS.map((s, i) => (
              <li key={s.title} className={`${cell("start")} p-6 md:p-8`}>
                <span className="block font-mono text-figure font-medium leading-none text-foreground" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
                <p className="mt-6 font-sans text-lg font-bold leading-snug text-foreground">{s.title}</p>
                <p className="mt-2 font-sans text-body text-grey-light">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ── 6-WOCHEN-CHALLENGE: vorbereitet, aus bis zur Freigabe (src/config/challenge.ts). Kein Preis hier. ── */}
      {showChallenge && (
        <section data-home="challenge" className={tone("challenge")} id="challenge">
          <div className="container grid gap-12 lg:grid-cols-2 lg:items-start">
            <div data-reveal>
              <p className={badge}>{CHALLENGE.eyebrow}</p>
              <h2 className={h2}>{CHALLENGE.title[0]}<br /><span className="text-primary">{CHALLENGE.title[1]}</span></h2>
              <p className="mt-6 max-w-xl font-sans text-body-lg text-grey-light">{CHALLENGE.text}</p>
              <p className="mt-6 font-mono text-xs uppercase tracking-[0.16em] text-grey">Start</p>
              <p className="mt-2 font-mono text-figure font-medium leading-none text-foreground">{challengeDate()}</p>
            </div>
            <div>
              <ul className="skill-lines grid border border-line">
                {CHALLENGE.points.map(p => <li key={p} className={`${cell("challenge")} flex items-start gap-4 p-6`}><Check className="mt-1 h-4 w-4 shrink-0 text-primary" aria-hidden="true" /><span className="font-sans text-body text-foreground">{p}</span></li>)}
              </ul>
              <Link to={CHALLENGE.path} onClick={() => trackCta("cta_challenge_startseite")} className="btn-secondary mt-8">{CHALLENGE.cta} <ArrowRight className="h-4 w-4" /></Link>
            </div>
          </div>
        </section>
      )}

      {/* ── FOTOS: sechs Bilder aus dem Gym, lazy (GymGallery) ── */}
      <section data-home="fotos" className={`${tone("fotos")} overflow-hidden`} id="gym">
        <div className="container">
          <div className="mb-8 grid gap-6 md:grid-cols-[1fr_2fr] md:items-end" data-reveal><div><p className={badge}>Herzogstraße 16 bis 20</p><h2 className={h2}>Ein Blick<br /><span className="text-primary">ins Gym.</span></h2></div><p className="hidden max-w-xl font-sans text-body text-grey-light sm:block">Technogym, Freihantelbereich, Kunstrasenbahn mit HYROX Schlitten, 3D-Körperscan, Wasserbar und Duschen.</p></div>
          <GymGallery variant="home" limit={6} />
        </div>
      </section>

      {/* ── PERSONAL TRAINING: eigenes Produkt mit eigener Seite, hier ohne Preis ── */}
      <section data-home="pt" className={tone("pt")} id="personal-training">
        <div className="container grid gap-12 md:grid-cols-12 md:items-center">
          <div className="md:col-span-7" data-reveal>
            <p className={badge}>Personal Training</p>
            <h2 className={h2}>Dein Ziel.<br /><span className="text-primary">Mein Plan.</span><br />Garantiert.</h2>
            <p className="mt-6 max-w-xl font-sans text-body-lg text-grey-light">Assessment, Anamnese und dein Programm sind immer drin. Du erreichst dein Ziel, oder du bekommst dein Geld zurück.</p>
            <ul className="mt-8 grid gap-3 sm:grid-cols-2">
              {PT_INCLUDED.map(i => <li key={i} className="flex items-start gap-3 font-sans text-body text-foreground"><Check className="mt-1 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />{i}</li>)}
            </ul>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 border-t border-line pt-6">
              {PT_FACTS.map(f => <li key={f} className="font-mono text-xs uppercase tracking-[0.16em] text-grey-light">{f}</li>)}
            </ul>
            <Link to="/personal-training" onClick={() => trackCta("cta_pt_startseite")} className="btn-secondary mt-8">Personal Training ansehen <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <figure className="md:order-first md:col-span-5">
            <img src={PT_PHOTO} srcSet={PT_SRCSET} sizes="(min-width: 1400px) 540px, (min-width: 768px) 40vw, 100vw" alt="Boris, Gründer und Coach bei SKILL CGN" width={800} height={1000} loading="lazy" decoding="async" className="block aspect-[4/5] w-full border border-line object-cover" />
          </figure>
        </div>
      </section>

      {/* ── STANDORT UND PARKEN: Adresse und Parkhaus wie auf /gym29, Öffnungszeiten aus dem Footer, Karte vom Parkhaus zum Gym ── */}
      <section data-home="standort" className={tone("standort")} id="standort">
        <div className="container">
          <div data-reveal><p className={badge}>Standort und Parken</p><h2 className={h2}>So findest<br /><span className="text-primary">du uns.</span></h2></div>
          <div className="mt-8 grid gap-12 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <ul className="space-y-6">
                <li className="flex items-start gap-4"><MapPin className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" /><div><p className="font-sans text-base font-bold text-foreground">Herzogstraße 16 bis 20, 50667&nbsp;Köln</p><p className="mt-1 font-sans text-body text-grey-light">Zwei Minuten vom Neumarkt. Bahn Neumarkt oder Rudolfplatz.</p></div></li>
                <li className="flex items-start gap-4"><ParkingSquare className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" /><p className="font-sans text-body text-grey-light">Das Parkhaus Brückenstraße liegt zwei Minuten zu Fuß entfernt.</p></li>
                <li className="flex items-start gap-4"><Phone className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" /><p className="flex flex-wrap gap-x-6 font-sans text-base"><a href={PHONE_HREF} onClick={() => trackCta("cta_anrufen")} className="inline-flex min-h-[44px] items-center font-bold text-foreground underline-offset-4 hover:text-primary hover:underline">{PHONE}</a><a href={WHATSAPP} target="_blank" rel="noopener noreferrer" onClick={() => trackCta("cta_whatsapp")} className="inline-flex min-h-[44px] items-center font-bold text-foreground underline-offset-4 hover:text-primary hover:underline">WhatsApp</a></p></li>
              </ul>
              <a href="https://maps.google.com/?q=Herzogstra%C3%9Fe+16-20,+50667+K%C3%B6ln" target="_blank" rel="noopener noreferrer" className="btn-secondary btn-sm mt-6">Route öffnen <ArrowRight className="h-4 w-4" /></a>
              <div className="mt-12">
                <p className="flex items-center gap-3 font-mono text-xs uppercase tracking-[0.16em] text-grey"><Clock className="h-4 w-4 text-primary" aria-hidden="true" />Öffnungszeiten</p>
                <ul className="mt-4 border border-line">
                  {OPENING_HOURS.map(o => <li key={o.days} className="flex items-center justify-between gap-4 border-b border-line px-4 py-3 last:border-0"><span className="font-sans text-sm font-bold uppercase tracking-wide text-grey-light">{bis(o.days)}</span><span className="whitespace-nowrap font-mono text-sm text-foreground">{bis(o.hours)}</span></li>)}
                </ul>
              </div>
            </div>
            <figure className="lg:col-span-7">
              <img src="/img/parken-karte.webp" srcSet="/img/parken-karte-720.webp 720w, /img/parken-karte.webp 1200w" sizes="(min-width: 1024px) 55vw, 100vw" alt="Karte vom Parkhaus Brückenstraße zu SKILL CGN in der Herzogstraße, zwei Minuten zu Fuß" width={1200} height={800} loading="lazy" decoding="async" className="block aspect-[3/2] w-full border border-line object-cover" />
            </figure>
          </div>
        </div>
      </section>

      {/* ── FAQ ── */}
      <section data-home="faq" className={tone("faq")} id="faq">
        <div className="container grid items-start gap-12 md:grid-cols-[1fr_2fr]">
          <div className="md:sticky md:top-28" data-reveal><p className={badge}>FAQ</p><h2 className={h2}>Häufige<br /><span className="text-primary">Fragen.</span></h2><p className="mt-4 font-sans text-body text-grey-light">Noch Fragen? <a href={WHATSAPP} target="_blank" rel="noopener noreferrer" onClick={() => trackCta("cta_whatsapp")} className="font-bold text-primary hover:underline">WhatsApp</a> oder <a href={PHONE_HREF} onClick={() => trackCta("cta_anrufen")} className="font-bold text-primary hover:underline">anrufen</a>.</p></div>
          <div className="space-y-2">{FAQ.map(item => <FaqItem key={item.q} q={item.q} a={item.a} />)}</div>
        </div>
      </section>

      {/* ── SCHLUSS mit dem Claim. Schwarz vor dem Footer, ohne gelbe Fläche (DESIGN.md, Farbbudget). Einblendung nur für den Text, nie für den
          Knopf (data-promo-cta, wenn das Probetraining das Angebot ist). ── */}
      <section data-home="schluss" className={`${tone("schluss")} border-b-0`}>
        <div className="container text-center">
          <div data-reveal>
            <p className={badge}>Probetraining</p>
            <h2 className="font-display text-display-xl uppercase tracking-tight">Put in<br /><span className="text-primary">the work.</span></h2>
            <p className="mx-auto mt-6 max-w-xl font-sans text-body-lg text-grey-light">30&nbsp;Minuten mit Coach, 3D Scan inklusive. Kostenlos, ohne Bindung.</p>
          </div>
          <Link data-promo-cta={probe || undefined} to="/probetraining" onClick={() => trackCta("cta_probetraining_footer")} className={`${trialBtn(probe)} mt-8`}>Kostenloses Probetraining mit&nbsp;3D&nbsp;Scan <ArrowRight className="h-4 w-4" /></Link>
        </div>
      </section>
    </div>
  );
}
