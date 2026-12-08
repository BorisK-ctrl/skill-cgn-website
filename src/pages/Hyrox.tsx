/*
 * /hyrox: Landingpage für Google-Anzeigen zur Suche "hyrox training köln" (Auftrag 8.12.2026). Eine Seite, ein Ziel: kostenloses
 * Probetraining buchen. Ohne Navbar, Footer und Mobile-Leiste (hideChrome in src/components/Layout.tsx), dafür eine schlanke Kopf- und
 * Fußzeile wie auf den Kampagnenseiten (src/components/CampaignLanding.tsx). Der Cookie-Banner bleibt.
 * Aufbau, mobil zuerst: Hero, drei Punkte, HYROX Class, Ablauf Probetraining, für wen, Standort, Bewertungen, FAQ, Buchung (#buchen).
 * Texte nur aus vorhandenen Texten der Website: HYROX-Daten aus src/lib/classFormats.ts (wie /classes), Bewertungen aus src/lib/reviews.ts
 * (wie die Startseite), Ablauf und Antworten aus /probetraining und der Startseite, Öffnungszeiten aus OPENING_HOURS (Footer).
 * Keine Kurszeiten (die stehen im externen Kursplan, nur verlinkt), keine eingebetteten Fremddienste, keine Preise im Code. "Was kostet es
 * danach?" nennt Preise erst live aus dem rate-bundle (useTariffs, priceLine wie die Karten auf /mitgliedschaft), vorgerendert und im
 * JSON-LD ohne Zahlen.
 * Messung: ViewContent "HYROX Probetraining" (Meta, nur nach Zustimmung), Knöpfe trackCta("cta_probetraining_hyrox_<ort>"). Lead und
 * Conversions (Meta Lead, OpenAI lead_created, Google Ads "Probetraining Anfrage") feuert nur die Buchung (ProbetrainingBooking bzw.
 * ProbetrainingFallback), hier keine eigene.
 */
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, CalendarDays, Check, ClipboardList, Clock, ExternalLink, MapPin, Phone, ScanLine, Star, Trophy, Users, type LucideIcon } from "lucide-react";
import ProbetrainingBooking from "@/components/ProbetrainingBooking";
import ProbetrainingFallback from "@/components/ProbetrainingFallback";
import { OPENING_HOURS } from "@/components/Footer";
import { ROUTES } from "@/routes";
import { usePageMeta } from "@/lib/meta";
import { FaqJsonLd } from "@/lib/jsonld";
import { afterConsent, openCookieSettings, track } from "@/lib/pixel";
import { trackCta } from "@/lib/events";
import { PHONE, PHONE_HREF, WHATSAPP } from "@/lib/magicline";
import { HYROX_FORMAT } from "@/lib/classFormats";
import { GOOGLE_RATING, GOOGLE_RATING_TEXT, GOOGLE_REVIEW_COUNT, GOOGLE_REVIEWS_URL, REVIEWS } from "@/lib/reviews";
import { useTariffs } from "@/lib/useTariffs";
import { priceLine } from "@/lib/tariffText";
import { COMPARE_ROWS, type TariffKey } from "@/config/offers";

/* Titel und Description aus src/routes.ts (dort auch für Prerender und Sitemap) */
const META = ROUTES.find(r => r.path === "/hyrox")!;
/* Wie Footer und Startseite */
const MAPS_URL = "https://maps.google.com/?q=Herzogstra%C3%9Fe+16-20,+50667+K%C3%B6ln";
/* Ausschnitt 4:3 aus public/img/gym/07-hyrox-schlitten.webp (Galerie: "Offizielle HYROX Schlitten von Centr."), WebP 720 und 1080 Pixel breit */
const HERO = { src: "/img/hyrox/hyrox-schlitten-1080.webp", srcSet: "/img/hyrox/hyrox-schlitten-720.webp 720w, /img/hyrox/hyrox-schlitten-1080.webp 1080w" };

const kicker = "font-mono text-[10px] uppercase tracking-[0.22em] text-primary";
const h2 = "mt-4 font-display text-5xl uppercase leading-[0.88] tracking-tight md:text-7xl";
const cta = "campaign-button flex min-h-14 w-full items-center justify-center gap-3 bg-primary px-6 py-4 font-sans text-sm font-bold uppercase tracking-[0.14em] text-primary-foreground hover:bg-white";
const Stars = () => <span className="flex gap-0.5" aria-hidden="true">{[0, 1, 2, 3, 4].map(i => <Star key={i} className="h-3.5 w-3.5 fill-primary text-primary" />)}</span>;

/** Gedankenstrich in vorhandenen Texten als Satzende, etwa in der Kursbeschreibung "… Wettkampfbedingungen – für deinen …" */
const noDash = (s: string) => s.replace(/\s+[–—]\s+(\S)/g, (_, c: string) => `. ${c.toUpperCase()}`);
/** Bewertungen ohne Ausrufezeichen. Jakob M. steht auf der Startseite mit "!", in reference-site/index.html und
 *  src/components/CampaignLanding.tsx mit Punkt ("Kompetenz steht hier an erster Stelle."). Hier die Fassung mit Punkt. */
const noBang = (s: string) => s.replace(/!/g, ".");

/* Drei Punkte. Quellen: Startseite (Coach in jeder Class, "Du wirst gecoacht", Probetraining Schritt 3D Scan), /classes (HYROX Ausstattung,
   acht Stationen), Galerie (Offizielle HYROX Schlitten von Centr.) */
const POINTS: { icon: LucideIcon; t: string; c: string }[] = [
  { icon: Users, t: "Coach in jeder Class.", c: "Unsere Coaches korrigieren, motivieren und fordern dich. Dein Coach kennt dich beim Namen." },
  { icon: ScanLine, t: "3D Körperscan zum Start.", c: "Scaneca Körperscan mit Auswertung. Dein Startpunkt in Zahlen." },
  /* "darunter": die Website nennt sechs der acht Stationen (Ausstattung und Tags der HYROX Class), die übrigen zwei nicht */
  { icon: Trophy, t: "Alle acht Stationen.", c: "Running und die acht HYROX-Stationen, darunter Ski Erg, Sled Push, Sled Pull, Rower, Sandbag Lunges und Wall Balls. Offizielle HYROX Schlitten von Centr." },
];

/* Ablauf wie auf /probetraining (Hero, FAQ, Buchung) und der Startseite (Probetraining in drei Schritten) */
const STEPS: { icon: LucideIcon; n: string; t: string; c: string }[] = [
  { icon: CalendarDays, n: "01", t: "Termin wählen.", c: "Unten auf dieser Seite eintragen und deinen Termin wählen. Die Bestätigung kommt per E-Mail." },
  { icon: ScanLine, n: "02", t: "Erstgespräch und 3D Scan.", c: "30 Minuten mit Coach. Du bekommst Körperfett, Muskelmasse und Haltung als Zahlen, der Coach erklärt dir, was sie bedeuten." },
  { icon: ClipboardList, n: "03", t: "Dein Plan.", c: "Du siehst deinen Startpunkt in Zahlen und bekommst einen Plan, der zu dir passt." },
];

/* Für wen. Quellen: reference-site/index.html (FAQ "Muss ich HYROX Erfahrung haben?"), HYROX-Kursbeschreibung (erster Start, schnellere
   Race Time), /classes ("Egal wo du stehst") */
const FOR_WHOM = [
  { t: "Du hast noch keine HYROX Erfahrung.", c: "Kein Problem. Wir bereiten dich vor, von null bis Competition." },
  { t: "Dein erstes Rennen steht an.", c: "Du trainierst Technik, Pacing und effiziente Wechsel für deinen ersten Start." },
  { t: "Du willst schneller werden.", c: "Belastbarkeit unter Wettkampfbedingungen, für eine schnellere Race Time." },
] as const;

/** Öffnungszeiten aus OPENING_HOURS (Footer) ohne Striche und Doppelpunkte, gleiche Zeiten nebeneinander zusammengefasst (wie die FAQ auf
 *  /mitgliedschaft): "Montag bis Donnerstag" und "7 bis 22 Uhr". */
function openingRows(): { days: string; hours: string }[] {
  const time = (h: string) => {
    const m = h.match(/(\d{1,2}):(\d{2})\D+(\d{1,2}):(\d{2})/); if (!m) return h;
    const f = (hh: string, mm: string) => (mm === "00" ? String(Number(hh)) : `${Number(hh)}.${mm}`);
    return `${f(m[1], m[2])} bis ${f(m[3], m[4])} Uhr`;
  };
  const rows: { days: string[]; hours: string }[] = [];
  for (const o of OPENING_HOURS) {
    const d = o.days.replace(/\s*[–-]\s*/g, " bis "), h = time(o.hours), last = rows[rows.length - 1];
    if (last && last.hours === h) last.days.push(d); else rows.push({ days: [d], hours: h });
  }
  return rows.map(r => ({ days: r.days.join(" und "), hours: r.hours }));
}
const HOURS = openingRows();

/* FAQ, auch als FAQPage-JSON-LD (gleicher Text, ohne Preise). Antworten aus /probetraining, der Startseite, /classes, dem Footer und
   src/config/offers.ts. link: dieses Wort der Antwort wird zum Link, der Text bleibt gleich. prices: darunter die Live-Preise. */
/* Kurse im Monat je Tarif aus COMPARE_ROWS (src/config/offers.ts, Vergleich auf /mitgliedschaft): "4", "8", "keine" */
const CLASSES_ROW = COMPARE_ROWS.find(r => r.label === "Kurse im Monat");
const classesPerMonth = (k: TariffKey) => { const v = CLASSES_ROW?.values[k]; return typeof v === "string" ? v.toLowerCase() : "?"; };
interface FaqEntry { q: string; a: string; link?: { text: string; to?: string; href?: string }; prices?: boolean }
const FAQ: FaqEntry[] = [
  { q: "Muss ich fit sein?", a: "Nein. Du musst nicht fit sein, um anzufangen. Der Coach passt jede Class an dein Level an. Wichtig ist nur, dass du anfängst." },
  { q: "Was kostet es danach?", a: `Das Probetraining kostet nichts. SKILL enthält ${classesPerMonth("skill")} Kurse im Monat, PERFORMANCE ${classesPerMonth("performance")} Kurse im Monat, GYM ${classesPerMonth("gym")} Kurse. Alle Preise siehst du unter Mitgliedschaft.`,
    link: { text: "Mitgliedschaft", to: "/mitgliedschaft" }, prices: true },
  { q: "Was muss ich mitbringen?", a: "Sportkleidung und saubere Sportschuhe. Handtuch und Getränke bekommst du von uns." },
  { q: "Ist das offizielles HYROX-Training?", a: "SKILL CGN ist HYROX Official Gym in Köln. Die HYROX Class trainiert Running und die acht HYROX-Stationen, mit Coach und offiziellen HYROX Schlitten." },
  { q: "Kann ich den Termin verschieben?", a: "Ja, kurz per WhatsApp oder als Antwort auf die Bestätigungsmail.", link: { text: "WhatsApp", href: WHATSAPP } },
];
const FAQ_LD = FAQ.map(f => ({ q: f.q, a: f.a }));

function Answer({ f }: { f: FaqEntry }) {
  const i = f.link ? f.a.indexOf(f.link.text) : -1;
  if (!f.link || i < 0) return <>{f.a}</>;
  const cls = "font-bold text-white underline underline-offset-4 hover:text-primary";
  const el = f.link.to ? <Link to={f.link.to} className={cls}>{f.link.text}</Link> : <a href={f.link.href} target="_blank" rel="noopener noreferrer" className={cls}>{f.link.text}</a>;
  return <>{f.a.slice(0, i)}{el}{f.a.slice(i + f.link.text.length)}</>;
}

/** Preise zu "Was kostet es danach?" für die Tarife mit Kursen, nur live aus dem rate-bundle wie die Karten auf /mitgliedschaft (die
 *  Laufzeit, die zuerst gilt, als priceLine). "monatlich kündbar" und "keine Aufnahmegebühr" stehen dort nur, wenn Magicline es so liefert.
 *  Vorgerendert, beim Laden und bei Fehlern nichts, dann bleibt der Link auf /mitgliedschaft. */
const WITH_CLASSES: TariffKey[] = ["skill", "performance"];
function LivePrices() {
  const s = useTariffs();
  if (s.status !== "ready") return null;
  const rows = WITH_CLASSES.flatMap(k => { const t = s.get(k); return t?.main ? [{ key: t.key, name: t.name, line: priceLine(t.main) }] : []; });
  if (!rows.length) return null;
  return (
    <ul className="mt-4 space-y-2 border-l-2 border-primary pl-3" data-live-prices>
      {rows.map(r => <li key={r.key} className="font-mono text-xs leading-relaxed text-white/85"><span className="font-bold text-primary">{r.name}</span> {r.line}</li>)}
    </ul>
  );
}

export default function Hyrox() {
  usePageMeta(META.title, META.description);
  /* ViewContent wie auf /probetraining, über afterConsent: auch wenn die Zustimmung erst hier kommt (Anzeigenklick), höchstens einmal */
  useEffect(() => afterConsent(() => track("ViewContent", { content_name: "HYROX Probetraining" })), []);

  /* Feste Leiste (Handy) nur, wenn weder der Knopf im Hero noch die Buchung im Bild ist (wie CampaignLanding) */
  const heroCtaRef = useRef<HTMLAnchorElement>(null);
  const bookRef = useRef<HTMLElement>(null);
  const [heroCtaVisible, setHeroCtaVisible] = useState(true);
  const [bookVisible, setBookVisible] = useState(false);
  useEffect(() => {
    const el = heroCtaRef.current; if (!el) return;
    /* sichtbar oder noch unterhalb: Leiste aus. Erst wenn der Knopf oben rausgescrollt ist, kommt sie. */
    const io = new IntersectionObserver(es => es.forEach(e => setHeroCtaVisible(e.isIntersecting || e.boundingClientRect.top > 0)), { threshold: 0 });
    io.observe(el); return () => io.disconnect();
  }, []);
  useEffect(() => {
    const el = bookRef.current; if (!el) return;
    const io = new IntersectionObserver(es => setBookVisible(es.some(e => e.isIntersecting)), { threshold: 0 });
    io.observe(el); return () => io.disconnect();
  }, []);
  const stickyHidden = heroCtaVisible || bookVisible;

  return (
    <div className="campaign-page bg-black text-white" data-no-fixed-header>
      {/* Kopf: Logo, Telefon, Knopf zur Buchung. Handy zweizeilig wie CampaignLanding, ab md eine Zeile. */}
      <header className="border-b border-white/10 bg-black">
        <div className="wrap grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 py-3 md:grid-cols-[1fr_auto_auto] md:gap-x-8 md:py-4">
          <img src="/img/logo-white.svg" alt="SKILL CGN" width={180} height={19} className="col-start-1 row-start-1 h-3.5 w-auto md:h-5" />
          <a href={PHONE_HREF} onClick={() => trackCta("cta_anrufen_hyrox")} className="col-span-2 row-start-2 inline-flex items-center gap-2 justify-self-start font-mono text-[11px] uppercase tracking-[0.14em] text-white/75 hover:text-primary md:col-span-1 md:col-start-2 md:row-start-1"><Phone className="h-3.5 w-3.5 text-primary" aria-hidden="true" />{PHONE}</a>
          <a href="#buchen" onClick={() => trackCta("cta_probetraining_hyrox_header")} className="campaign-button col-start-2 row-start-1 inline-flex min-h-10 items-center gap-2 whitespace-nowrap bg-primary px-3 py-2 font-sans text-[11px] font-bold uppercase tracking-[0.12em] text-primary-foreground hover:bg-white md:col-start-3 md:px-5 md:text-xs"><span className="md:hidden">Termin wählen</span><span className="hidden md:inline">Kostenloses Probetraining</span><ArrowDown className="h-3.5 w-3.5" aria-hidden="true" /></a>
        </div>
      </header>

      <main>
        {/* 1. Hero */}
        <section className="relative overflow-hidden border-b-4 border-primary">
          <div className="campaign-grid absolute inset-0 opacity-70" aria-hidden="true" />
          <div className="wrap relative grid gap-8 py-8 md:py-14 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-center lg:gap-14">
            <div className="min-w-0">
              <p className={kicker}>HYROX Official Gym Köln</p>
              {/* H1 genau "HYROX Training in Köln", die Zusatzzeile steht darunter */}
              <h1 className="mt-4 font-display text-[54px] uppercase leading-[0.86] tracking-tight min-[390px]:text-[62px] sm:text-8xl lg:text-[104px]">HYROX Training{" "}<br /><span className="text-primary">in Köln</span></h1>
              <p className="mt-4 font-display text-[28px] uppercase leading-none tracking-tight text-white/85 min-[390px]:text-[32px] sm:text-5xl">mit Coach in jeder Class</p>
              <p className="mt-5 max-w-xl font-sans text-base leading-relaxed text-white/75 md:text-lg">Running, Sled, Wall Balls und alle acht Stationen aus dem Rennen. Mit Coach, zwei Minuten vom Neumarkt.</p>
              <a ref={heroCtaRef} href="#buchen" onClick={() => trackCta("cta_probetraining_hyrox_hero")} className={`${cta} mt-7 lg:max-w-md`}>Kostenloses Probetraining buchen <ArrowDown className="h-4 w-4" aria-hidden="true" /></a>
              {/* Was das Probetraining ist, direkt am Knopf (Wortlaut /probetraining): ein Termin mit Coach und Scan, kein HYROX Workout */}
              <p className="mt-3 max-w-md font-sans text-sm leading-relaxed text-white/70">30 Minuten mit Coach, Erstgespräch und 3D Scan. Keine Zahlung, keine Bindung.</p>
              <a href={GOOGLE_REVIEWS_URL} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-white/75 hover:text-primary"><Stars />{GOOGLE_RATING_TEXT}</a>
            </div>
            <figure className="min-w-0 bg-card p-2 sm:p-3">
              <img src={HERO.src} srcSet={HERO.srcSet} sizes="(min-width: 1024px) 480px, calc(100vw - 2.5rem)" width={1080} height={810} alt="HYROX Schlitten bei SKILL CGN in Köln" className="aspect-[4/3] w-full object-cover" loading="eager" decoding="async" />
              <figcaption className="px-1 pt-2 font-mono text-[10px] uppercase tracking-[0.2em] text-white/60">Offizielle HYROX Schlitten von Centr.</figcaption>
            </figure>
          </div>
        </section>

        {/* 2. Drei Punkte */}
        <section className="border-b border-white/10 bg-card py-10 md:py-14">
          <div className="wrap">
            <ul className="grid gap-px bg-white/15 md:grid-cols-3">
              {POINTS.map(({ icon: Icon, t, c }) => (
                <li key={t} className="bg-black p-6">
                  <Icon className="h-6 w-6 text-primary" aria-hidden="true" />
                  <h2 className="mt-5 font-display text-3xl uppercase leading-none tracking-tight md:text-4xl">{t}</h2>
                  <p className="mt-3 text-sm leading-relaxed text-white/70">{c}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* 3. HYROX Class: Beschreibung und Ausstattung aus src/lib/classFormats.ts, Kurszeiten nur im Live-Kursplan auf /classes */}
        <section className="border-b border-white/10 bg-black py-14 md:py-20">
          <div className="wrap grid gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-14">
            <div className="min-w-0">
              <p className={kicker}>{HYROX_FORMAT.tag}</p>
              <h2 className={h2}>Die HYROX{" "}<br /><span className="text-primary">Class.</span></h2>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-white/75 md:text-lg">{noDash(HYROX_FORMAT.desc)}</p>
              <Link to="/classes#kursplan" className="mt-6 inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-white/75 underline decoration-white/30 underline-offset-4 hover:text-primary"><CalendarDays className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />Alle Kurszeiten im Live-Kursplan</Link>
            </div>
            <div className="grid min-w-0 gap-px self-start bg-white/15">
              <div className="bg-card p-6">
                <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-white/60">Trainingsverteilung</p>
                <div className="mt-4 space-y-2.5">
                  {([["power", "Power"], ["agility", "Agility"], ["speed", "Speed"], ["endurance", "Endurance"]] as const).map(([key, label]) => {
                    const v = HYROX_FORMAT.pillars[key]; if (!v) return null;
                    return (
                      <div key={key} className="flex items-center gap-3">
                        <span className="w-24 shrink-0 font-mono text-[10px] uppercase tracking-[0.16em] text-white/70">{label}</span>
                        <div className="h-2 flex-1 bg-white/10"><div className="h-full bg-primary" style={{ width: `${v}%` }} /></div>
                        <span className="w-10 shrink-0 text-right font-mono text-[11px] text-primary">{v}%</span>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="bg-card p-6">
                <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-white/60">Ausstattung</p>
                <ul className="mt-4 flex flex-wrap gap-1.5">
                  {HYROX_FORMAT.equipment.map(e => <li key={e} className="border border-white/15 bg-black px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-white/80">{e}</li>)}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* 4. So läuft das Probetraining ab (Wortlaut /probetraining). Ehrlich: Termin mit Coach und Scan, kein HYROX Workout. */}
        <section className="border-b border-white/10 bg-card py-14 md:py-20">
          <div className="wrap">
            <p className={kicker}>Kostenlos und unverbindlich</p>
            <h2 className={h2}>So läuft das{" "}<br /><span className="text-primary">Probetraining ab.</span></h2>
            <ol className="mt-8 grid gap-px bg-white/15 md:grid-cols-3">
              {STEPS.map(({ icon: Icon, n, t, c }) => (
                <li key={n} className="bg-black p-6">
                  <div className="flex items-center justify-between"><span className="font-mono text-[10px] text-white/60">{n}</span><Icon className="h-5 w-5 text-primary" aria-hidden="true" /></div>
                  <h3 className="mt-6 font-display text-3xl uppercase leading-none tracking-tight">{t}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-white/70">{c}</p>
                </li>
              ))}
            </ol>
            <ul className="mt-px flex flex-wrap gap-x-6 gap-y-2 bg-primary px-4 py-3 text-primary-foreground">
              {["Kostenlos", "Keine Zahlung", "Keine Bindung"].map(x => <li key={x} className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.16em]"><Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />{x}</li>)}
            </ul>
            <p className="mt-6 max-w-2xl border-l-4 border-primary bg-black px-4 py-3 text-sm leading-relaxed text-white/80"><strong className="text-white">Wichtig.</strong> Das Probetraining ist ein Termin mit Coach und 3D Scan, kein HYROX Workout.</p>
          </div>
        </section>

        {/* 5. Für wen */}
        <section className="border-b border-white/10 bg-black py-14 md:py-20">
          <div className="wrap">
            <p className={kicker}>Für wen</p>
            <h2 className={h2}>Egal, wo{" "}<br /><span className="text-primary">du stehst.</span></h2>
            <ul className="mt-8 grid gap-px bg-white/15 md:grid-cols-3">
              {FOR_WHOM.map((x, i) => <li key={x.t} className="bg-card p-6"><span className="font-mono text-[10px] text-white/60">0{i + 1}</span><p className="mt-3 text-base font-bold leading-snug text-white">{x.t}</p><p className="mt-2 text-sm leading-relaxed text-white/70">{x.c}</p></li>)}
            </ul>
          </div>
        </section>

        {/* 6. Standort: nur Links, keine eingebettete Karte */}
        <section className="border-b border-white/10 bg-card py-14 md:py-20">
          <div className="wrap grid gap-10 md:grid-cols-2 md:items-end">
            <div className="min-w-0">
              <p className={kicker}>Standort</p>
              <h2 className={h2}>Zwei Minuten{" "}<br /><span className="text-primary">vom Neumarkt.</span></h2>
              <address className="mt-6 flex items-start gap-3 text-base not-italic leading-relaxed text-white/85"><MapPin className="mt-1 h-5 w-5 shrink-0 text-primary" aria-hidden="true" /><span>SKILL CGN<br />Herzogstraße 16 bis 20, 50667 Köln<br /><span className="text-sm text-white/70">Bahn Neumarkt oder Rudolfplatz.</span></span></address>
              <div className="mt-6 flex flex-wrap gap-3">
                <a href={MAPS_URL} target="_blank" rel="noopener noreferrer" className="campaign-button inline-flex min-h-12 items-center gap-2 border-2 border-primary px-5 py-3 font-sans text-xs font-bold uppercase tracking-[0.14em] text-primary hover:bg-primary hover:text-primary-foreground">Route in Google Maps <ExternalLink className="h-4 w-4" aria-hidden="true" /></a>
                <a href={PHONE_HREF} onClick={() => trackCta("cta_anrufen_hyrox")} className="campaign-button inline-flex min-h-12 items-center gap-2 border-2 border-white/30 px-5 py-3 font-mono text-xs uppercase tracking-[0.12em] text-white/85 hover:border-primary hover:text-primary"><Phone className="h-4 w-4 text-primary" aria-hidden="true" />{PHONE}</a>
              </div>
            </div>
            <div className="min-w-0">
              <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.22em] text-white/60"><Clock className="h-3.5 w-3.5 text-primary" aria-hidden="true" />Öffnungszeiten</p>
              <ul className="mt-3 grid gap-px bg-white/15">
                {HOURS.map(h => <li key={h.days} className="flex items-baseline justify-between gap-4 bg-black px-4 py-3"><span className="text-sm font-bold text-white/85">{h.days}</span><span className="whitespace-nowrap font-mono text-sm text-primary">{h.hours}</span></li>)}
              </ul>
            </div>
          </div>
        </section>

        {/* 7. Bewertungen: die drei der Startseite (src/lib/reviews.ts) */}
        <section className="border-b border-white/10 bg-black py-14 md:py-20">
          <div className="wrap">
            <p className={kicker}>Google Bewertungen</p>
            <h2 className={h2}>{GOOGLE_RATING} Sterne{" "}<br /><span className="text-primary">bei {GOOGLE_REVIEW_COUNT} Bewertungen.</span></h2>
            <div className="mt-8 grid gap-px bg-white/15 md:grid-cols-3">
              {REVIEWS.map(r => (
                <a key={r.name} href={GOOGLE_REVIEWS_URL} target="_blank" rel="noopener noreferrer" className="flex flex-col gap-3 bg-card p-6">
                  <Stars />
                  <blockquote className="flex-1 text-sm leading-relaxed text-white/85">{noBang(r.text)}</blockquote>
                  <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-primary">{r.name} <span className="text-white/60">Google</span></p>
                </a>
              ))}
            </div>
          </div>
        </section>

        {/* 8. FAQ, danach der zweite Knopf zur Buchung */}
        <section className="border-b border-white/10 bg-card py-14 md:py-20">
          <div className="wrap">
            <p className={kicker}>Fragen</p>
            <h2 className={h2}>Gut zu wissen.</h2>
            <div className="mt-8 grid gap-px bg-white/15 md:grid-cols-2">
              {FAQ.map((f, i) => (
                <article key={f.q} className={`bg-black p-6 ${i === FAQ.length - 1 && FAQ.length % 2 === 1 ? "md:col-span-2" : ""}`}>
                  <h3 className="font-sans text-sm font-bold uppercase tracking-[0.08em] text-white">{f.q}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-white/70"><Answer f={f} /></p>
                  {f.prices && <LivePrices />}
                </article>
              ))}
            </div>
            <FaqJsonLd items={FAQ_LD} />
            <a href="#buchen" onClick={() => trackCta("cta_probetraining_hyrox_faq")} className={`${cta} mt-10 md:max-w-md`}>Kostenloses Probetraining buchen <ArrowDown className="h-4 w-4" aria-hidden="true" /></a>
          </div>
        </section>

        {/* 9. Buchung: Kalender, ohne Google-Anbindung Wunschtermin, sonst Rückfall-Formular. Conversion steckt in den Komponenten. */}
        <section ref={bookRef} id="buchen" className="bg-black py-14 md:py-20">
          <div className="wrap">
            <p className={kicker}>Kostenloses Probetraining</p>
            <h2 className={h2}>Termin wählen.</h2>
            <ProbetrainingBooking kind="probetraining" fallback={<ProbetrainingFallback />} />
          </div>
        </section>
      </main>

      {/* Fußzeile wie CampaignLanding, dazu Kündigung wie im Footer der übrigen Seiten */}
      <footer className="border-t border-white/10 bg-black pb-24 md:pb-0">
        <div className="wrap flex flex-col gap-4 py-8 text-[11px] text-white/60 md:flex-row md:items-center md:justify-between">
          <span className="flex items-center gap-2"><MapPin className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />SKILL CGN, Herzogstraße 16 bis 20, 50667 Köln</span>
          <nav aria-label="Rechtliches" className="flex flex-wrap gap-x-4 gap-y-2 font-mono uppercase tracking-[0.16em]">
            <Link to="/impressum" className="hover:text-white">Impressum</Link>
            <Link to="/datenschutz" className="hover:text-white">Datenschutz</Link>
            <Link to="/agb" className="hover:text-white">AGB</Link>
            <Link to="/kuendigung" className="hover:text-white">Kündigung</Link>
            <button type="button" onClick={openCookieSettings} className="uppercase hover:text-white">Cookie-Einstellungen</button>
          </nav>
        </div>
      </footer>

      {/* Feste Leiste, nur mobil, solange weder der Knopf im Hero noch die Buchung im Bild ist */}
      <div className={`fixed inset-x-0 bottom-0 z-40 border-t-2 border-primary bg-black transition-transform duration-200 md:hidden ${stickyHidden ? "translate-y-full" : "translate-y-0"}`} style={{ paddingBottom: "env(safe-area-inset-bottom)" }} aria-hidden={stickyHidden} data-sticky-bar>
        <div className="flex items-center justify-between gap-3 px-4 py-2.5">
          <span className="min-w-0 font-mono text-[11px] uppercase tracking-[0.12em] text-primary">Kostenlos</span>
          <a href="#buchen" tabIndex={stickyHidden ? -1 : 0} onClick={() => trackCta("cta_probetraining_hyrox_leiste")} className="campaign-button flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap bg-primary px-4 py-2.5 font-sans text-xs font-bold uppercase tracking-[0.14em] text-primary-foreground">Probetraining buchen <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" /></a>
        </div>
      </div>
    </div>
  );
}
