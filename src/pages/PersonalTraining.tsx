/*
 * /personal-training: Verkaufsseite für 1:1 Training mit deinem Coach (Nic, Peter, Boris).
 * Aufbau (Dezember 2026, Bausteine aus dem Premium-Pass in src/styles/index.css): Hero mit Google-Bewertung, Versprechen und Kennzahlen,
 * Leistungen als Kachelraster mit Scan-Foto, Für wen, Ablauf als Zeitstrahl, Bewertungen, Preise mit Preis je Einheit und Ersparnis,
 * Coaches, Garantie, aufklappbare FAQ, Abschluss.
 * Preise und Stripe-Links aus src/lib/shop.ts (Kategorie pt). Preis je Einheit und Ersparnis gegenüber dem Einzeltermin rechnet die Seite aus
 * Preis und Einheiten (units), hier steht kein Preis fest. Ersten Termin wählt der Kunde direkt nach dem Kauf auf /shop/danke, mit derselben
 * Terminwahl wie auf der ungelisteten PT-Buchungsseite (ProbetrainingBooking kind="personaltraining", nur Boris, 12 bis 20 Uhr).
 * Ohne Stripe-Link führt der Knopf zu WhatsApp statt zur Zahlung.
 * Entscheidungen Boris 20.12.2026: Einzeltermin 110 € für 45 Minuten, Geld-zurück-Garantie erst ab der 5er-Karte (deshalb überall mit
 * "ab der 5er-Karte"), der erste Termin ist bei Boris, gebucht wird ohne Zahlungsprüfung wie auf der ungelisteten PT-Buchungsseite.
 * Bewertungen aus src/lib/reviews.ts, dieselben wie auf der Startseite und /hyrox.
 * Alle Knöpfe zu den Preisen und die Preiskarten tragen data-promo-cta: Solange einer davon im Bild ist, blendet sich die Leiste unten aus
 * (src/components/MobileContactBar.tsx).
 * Tracking nur nach Zustimmung: ViewContent (Personal Training) beim Laden, Contact beim WhatsApp-Klick, InitiateCheckout beim Kauf.
 * ChatGPT Ads (src/lib/oaiq.ts): checkout_started beim Kauf mit Stripe-Link wie im Shop, der Kauf selbst kommt als order_created auf /shop/danke.
 */
import { useEffect, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CalendarCheck, Check, Dumbbell, FileText, ListChecks, MessageCircle, RotateCcw, ScanLine, ShieldCheck, Star, Target, Timer, Zap } from "lucide-react";
import { usePageMeta } from "@/lib/meta";
import { afterConsent, track, trackOnce } from "@/lib/pixel";
import { oaiqMeasure, oaiqProduct } from "@/lib/oaiq";
import { trackCta, utmParams } from "@/lib/events";
import { WHATSAPP } from "@/lib/magicline";
import { FaqJsonLd } from "@/lib/jsonld";
import { SHOP_PRODUCTS, shopPrice, isBuyable, ptMinPerUnit, PT_WHATSAPP_TEXT, type ShopProduct } from "@/lib/shop";
import { GOOGLE_RATING, GOOGLE_REVIEW_COUNT, GOOGLE_REVIEWS_URL, REVIEWS } from "@/lib/reviews";

const WA = `${WHATSAPP}?text=${encodeURIComponent(PT_WHATSAPP_TEXT)}`;
const HERO_PHOTO = "/img/manus/coach-boris-v2.webp"; // dasselbe Foto wie auf der Startseite, 840 × 1050

const btn = "campaign-button inline-flex min-h-[56px] items-center justify-center gap-2 px-6 py-4 text-xs font-black uppercase tracking-widest";
const btnPrimary = `${btn} bg-primary text-primary-foreground hover:bg-white`;
const btnOutline = `${btn} border-2 border-primary text-primary hover:bg-primary hover:text-primary-foreground`;
/* Headline-Größe wie .sec-head h2, für Abschnitte ohne den Sektionskopf */
const h2xl = "[font-size:clamp(3rem,8vw,6.4rem)] leading-[0.88]";

const Stars = ({ size = "h-3.5 w-3.5" }: { size?: string }) => <span className="flex gap-0.5" aria-hidden="true">{[0, 1, 2, 3, 4].map(i => <Star key={i} className={`${size} fill-primary text-primary`} />)}</span>;

/* In jeder Karte, auch im Einzeltermin. Die Garantie (erst ab 5er-Karte) hat ihren eigenen Abschnitt. */
const INCLUDED = [
  { Icon: Timer, title: "45 Minuten 1:1", text: "Fokussiert und ohne Leerlauf. Dein Coach steht neben dir und sieht jede Wiederholung." },
  { Icon: FileText, title: "Anamnese", text: "Vorgeschichte, Alltag, Ziel. Ohne Anamnese kein Plan, der zu dir passt." },
  { Icon: ListChecks, title: "Trainingsplanung für 6 Wochen", text: "Geschrieben für dich, mit deinem Namen. Für die Einheiten mit deinem Coach und die Tage dazwischen." },
  { Icon: CalendarCheck, title: "Erster Termin online", text: "Direkt nach dem Kauf wählst du deinen ersten Termin aus den freien Zeiten. Kein Hin und Her." },
] as const;
const FOR = [
  { Icon: Zap, t: "Hybrid Athleten", x: "HYROX, Laufen plus Kraft. Du willst in beidem besser werden, nicht nur in einem." },
  { Icon: Dumbbell, t: "Technik an der Stange", x: "Kniebeuge, Kreuzheben, Drücken. Sauber, schwer, ohne Angst vor der Last." },
  { Icon: RotateCcw, t: "Wieder einsteigen", x: "Nach Pause, Baby oder Bürojahren. Ein Plan, der dich abholt und nicht überfordert." },
  { Icon: Target, t: "Körper verändern", x: "Weniger Fett, mehr Muskel. Mit Scan alle paar Wochen, damit du es schwarz auf weiß siehst." },
] as const;
const STEPS = [
  ["Karte kaufen", "Einzeltermin, 5er- oder 10er-Karte online kaufen. Ersten Termin direkt nach dem Kauf online wählen."],
  ["Erster Termin", "45 Minuten im Gym mit Boris. Scan, Bewegung, Kraft, Gespräch. Danach kennen wir dein Ziel und den Weg dahin."],
  ["Dein Plan", "Dein Coach plant deine nächsten 6 Wochen. Du siehst vorher, was in den nächsten Wochen passiert."],
  ["Training und Kontrolle", "Folgetermine stimmst du mit deinem Coach ab. Check-ins dazwischen, Scan zur Kontrolle. Bis das Ziel steht."],
] as const;
const COACHES = [["Nic", "Coach"], ["Peter", "Coach"], ["Boris", "Founder und Coach"]] as const;
const FAQ: [string, string][] = [
  ["Wie buche ich einen Termin?", "Du kaufst deine Karte online und wählst direkt danach deinen ersten Termin aus den freien Zeiten. Folgetermine stimmst du mit deinem Coach ab."],
  ["Wie lange dauert eine Einheit?", "Jede Einheit dauert 45 Minuten, 1:1 mit deinem Coach, fokussiert und ohne Leerlauf."],
  ["Wer ist mein Coach?", "Nic, Peter oder Boris. Deinen ersten Termin mit Scan und Planung machst du bei Boris, die Zeit wählst du direkt nach dem Kauf online."],
  ["Was ist im Preis enthalten?", "Immer: 3D Scan, Anamnese und Trainingsplanung für 6 Wochen. Ab der 5er-Karte dazu das Erfolgsversprechen mit Geld-zurück-Garantie. Keine Extras, keine versteckten Kosten."],
  ["Wie funktioniert die Geld-zurück-Garantie?", "Sie gilt für die 5er- und die 10er-Karte. Im Assessment legen wir dein Ziel messbar fest. Hast du alle Einheiten deiner Karte absolviert und das Ziel ist nicht erreicht, bekommst du den Kartenpreis zurück."],
  ["Brauche ich eine Mitgliedschaft?", "Nein. Personal Training funktioniert ohne Mitgliedschaft. Wenn du zusätzlich im Gym trainieren willst, passt eine Mitgliedschaft dazu."],
];

/* Gleich wie in src/routes.ts (Prerendering) */
const PT_TITLE = "Personal Training in Köln mit deinem Coach, SKILL CGN";
const PT_DESCRIPTION = "1:1 Training in der Kölner Innenstadt, 45 Minuten mit deinem Coach. 3D Scan und Trainingsplanung für 6 Wochen immer inklusive, ab der 5er-Karte mit Geld-zurück-Garantie. Ersten Termin direkt nach dem Kauf online wählen.";

/* Sektionskopf wie im Premium-Pass: Index mit Strich, große Headline mit gelber zweiter Zeile, Lead rechts unten.
   panel: Abschnitt auf Anthrazit, Index heller (Kontrast mindestens 4,5:1). */
function Head({ idx, title, accent, lead, panel }: { idx: string; title: string; accent: string; lead?: ReactNode; panel?: boolean }) {
  return (
    <div className="sec-head">
      <div>
        <p className={`sec-idx ${panel ? "text-foreground/70 before:bg-foreground/70" : ""}`}>{idx}</p>
        <h2>{title}<br /><span className="text-primary">{accent}</span></h2>
      </div>
      {lead && <p className="lead">{lead}</p>}
    </div>
  );
}

export default function PersonalTraining() {
  usePageMeta(PT_TITLE, PT_DESCRIPTION);
  const pt = SHOP_PRODUCTS.filter(p => p.category === "pt");
  const single = pt.find(p => (p.units ?? 1) === 1);
  const minUnit = ptMinPerUnit();
  /* ViewContent über afterConsent wie auf /probetraining: auch wenn die Zustimmung erst auf dieser Seite oder in einem anderen Tab kommt */
  useEffect(() => afterConsent(() => trackOnce("vc-pt", "ViewContent", { content_name: "Personal Training", content_category: "PT", ...utmParams() })), []);
  const contact = (where: string) => { track("Contact", { content_name: "Personal Training", content_category: "PT" }); trackCta(`cta_pt_whatsapp_${where}`); };
  const toPrices = (where: string) => trackCta(`cta_pt_karte_${where}`);
  const buy = (p: ShopProduct) => {
    track("InitiateCheckout", { content_name: p.name, content_category: "PT", value: p.price / 100, currency: "EUR" });
    /* ChatGPT Ads: wie src/pages/Shop.tsx nur mit Stripe-Link (sonst WhatsApp), Betrag in Cent aus src/lib/shop.ts */
    if (p.paymentLink) oaiqMeasure("checkout_started", oaiqProduct(p.id, p.name, p.price));
  };
  const proof: [ReactNode, string][] = [
    ["45", "Minuten 1:1"],
    ["3D", "Scan inklusive"],
    ["6", "Wochen Plan"],
    [<><span className="mr-1.5 text-lg md:text-xl">ab</span>{shopPrice(minUnit)}</>, "je Einheit"],
  ];

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Hero: Bewertung, Versprechen, zwei Knöpfe, Kennzahlen. Mobil kommt das Foto nach den Kennzahlen. */}
      <section className="relative overflow-hidden border-b-4 border-primary">
        <div className="campaign-grid absolute inset-0 opacity-70" aria-hidden="true" />
        <div className="container relative z-10 grid gap-12 py-10 md:py-16 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:gap-16">
          <div className="stagger">
            <a href={GOOGLE_REVIEWS_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-foreground/70 hover:text-primary"><Stars /> {GOOGLE_RATING} Sterne bei {GOOGLE_REVIEW_COUNT} Google Bewertungen</a>
            <h1 className="campaign-display mt-3 text-[60px] uppercase leading-[0.86] sm:text-7xl md:text-8xl lg:text-[112px]">Dein Ziel.<br /><span className="text-primary">Dein Plan.</span><br />Garantiert.<span className="mt-5 block font-mono text-xs tracking-[0.2em] text-foreground/60 md:text-sm">Personal Training in Köln, 1:1 mit deinem Coach</span></h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-foreground/80 md:text-lg">3D Scan und Trainingsplanung für 6 Wochen sind immer drin. Ab der 5er-Karte gilt: Du erreichst dein Ziel, oder du bekommst dein Geld zurück.</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <a data-promo-cta href="#preise" onClick={() => toPrices("hero")} className={btnPrimary}>Karte wählen <ArrowRight className="h-4 w-4" /></a>
              <a href={WA} target="_blank" rel="noopener noreferrer" onClick={() => contact("hero")} className={btnOutline}><MessageCircle className="h-4 w-4" /> Fragen per WhatsApp</a>
            </div>
            {/* Kennzahlen: mobil 2 × 2, die linke Spalte bündig (proofbar rückt sonst nur die erste Zelle ein) */}
            <div className="proofbar mt-10 max-w-2xl max-md:[&>div:nth-child(3)]:pl-0">
              {proof.map(([b, s]) => <div key={s}><b>{b}</b><small>{s}</small></div>)}
            </div>
          </div>
          <div className="campaign-hero-creative relative mx-auto w-full max-w-[440px] lg:max-w-[460px]">
            <img src={HERO_PHOTO} alt="Boris korrigiert die Technik einer Athletin an der Langhantel" width={840} height={1050} loading="eager" decoding="async" className="relative z-10 block aspect-[4/3] w-full border border-primary/40 object-cover object-top sm:aspect-[4/5]" />
            <span className="campaign-outline-word hidden lg:block" aria-hidden="true">Coach</span>
          </div>
        </div>
      </section>

      {/* 01 Leistungen: Scan als Fotokachel, dazu vier Kacheln */}
      <section className="sec-xl border-b border-line" id="inklusive">
        <div className="container">
          <Head idx="01 · In jeder Karte" title="Alles drin," accent="was zählt." lead="Jede Karte, auch der Einzeltermin, startet mit Scan, Anamnese und Plan. Ab der 5er-Karte kommt das Erfolgsversprechen dazu." />
          <ul className="grid gap-px bg-line md:grid-cols-2 lg:grid-cols-4">
            <li className="relative flex min-h-[340px] flex-col justify-end overflow-hidden bg-anthracite md:row-span-2 lg:col-span-2 lg:min-h-[560px]">
              <img src="/img/gym/09-scaneca-3d-scan.webp" srcSet="/img/gym/09-scaneca-3d-scan-m.webp 720w, /img/gym/09-scaneca-3d-scan.webp 1080w" sizes="(min-width: 768px) 50vw, 100vw" alt="3D Körperscanner von Scaneca im Gym von SKILL CGN" width={1080} height={1440} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover object-[50%_55%]" />
              <div className="absolute inset-0 bg-gradient-to-t from-black via-black/50 to-transparent" aria-hidden="true" />
              <div className="relative p-6 md:p-8">
                <span className="flex h-11 w-11 items-center justify-center bg-primary text-primary-foreground"><ScanLine className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" /></span>
                <h3 className="mt-5 text-4xl leading-none md:text-5xl">3D Scan</h3>
                <p className="mt-3 max-w-sm text-sm leading-relaxed text-foreground/85 md:text-base">Körperfett, Muskelmasse, Haltung. Wir messen, wo du stehst, bevor wir trainieren.</p>
              </div>
            </li>
            {INCLUDED.map(({ Icon, title, text }) => (
              <li key={title} className="flex gap-5 bg-anthracite p-6 md:flex-col md:gap-6 md:p-7">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center bg-primary text-primary-foreground"><Icon className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" /></span>
                <div>
                  <h3 className="text-2xl leading-none md:text-3xl">{title}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-foreground/75">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 02 Für wen */}
      <section className="sec-xl border-b border-line bg-anthracite">
        <div className="container">
          <Head panel idx="02 · Für wen" title="Für Leute," accent="die es ernst meinen." />
          <ul className="grid gap-px bg-line md:grid-cols-2">
            {FOR.map(({ Icon, t, x }) => (
              <li key={t} className="flex gap-5 bg-black p-6 md:p-8">
                <Icon className="mt-0.5 h-7 w-7 shrink-0 text-primary" strokeWidth={2} aria-hidden="true" />
                <div><h3 className="text-3xl leading-none">{t}</h3><p className="mt-3 leading-relaxed text-foreground/75">{x}</p></div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 03 Ablauf: mobil senkrechter Zeitstrahl, ab md waagrecht. Die Linie verbindet die Nummern (after, nicht beim letzten Schritt). */}
      <section className="sec-xl border-b border-line">
        <div className="container">
          <Head idx="03 · Ablauf" title="Vier Schritte" accent="zum Ziel." lead="Karte online kaufen, ersten Termin direkt danach wählen. Den Rest plant dein Coach mit dir." />
          <ol className="grid gap-10 md:grid-cols-4 md:gap-8">
            {STEPS.map(([t, x], i) => (
              <li key={t} className="relative pl-16 after:absolute after:-bottom-10 after:left-5 after:top-10 after:w-px after:bg-foreground/25 last:after:hidden md:pl-0 md:after:-right-8 md:after:bottom-auto md:after:left-10 md:after:top-5 md:after:h-px md:after:w-auto">
                <span className="absolute left-0 top-0 flex h-10 w-10 items-center justify-center bg-primary font-mono text-sm text-primary-foreground md:static">0{i + 1}</span>
                <h3 className="pt-1.5 text-3xl leading-none md:mt-6 md:pt-0">{t}</h3>
                <p className="mt-3 text-sm leading-relaxed text-foreground/75 md:text-base">{x}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 04 Bewertungen vor den Preisen */}
      <section className="sec-xl border-b border-line bg-anthracite">
        <div className="container grid gap-12 lg:grid-cols-[0.75fr_1.25fr] lg:items-center lg:gap-16">
          <div>
            <p className="sec-idx text-foreground/70 before:bg-foreground/70">04 · Bewertungen</p>
            <h2 className="sr-only">Bewertungen auf Google</h2>
            <a href={GOOGLE_REVIEWS_URL} target="_blank" rel="noopener noreferrer" className="group inline-block">
              <span className="rating block">{GOOGLE_RATING}</span>
              <span className="mt-4 flex flex-wrap items-center gap-3"><Stars size="h-5 w-5" /><span className="font-mono text-xs uppercase tracking-[0.16em] text-foreground/75 group-hover:text-primary">{GOOGLE_REVIEW_COUNT} Google Bewertungen</span></span>
            </a>
            <p className="mt-6 max-w-sm text-sm leading-relaxed text-foreground/75">Stimmen zu SKILL CGN auf Google, wörtlich zitiert.</p>
          </div>
          <div className="grid gap-px bg-line">
            {REVIEWS.map(r => (
              <figure key={r.name} className="border-l-4 border-primary bg-black p-6 md:p-8">
                <blockquote className="text-lg leading-snug md:text-2xl">„{r.text}“</blockquote>
                <figcaption className="mt-4 font-mono text-[11px] uppercase tracking-[0.16em] text-primary">{r.name} · Google</figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* 05 Preise: Preis je Einheit und Ersparnis aus shop.ts gerechnet */}
      <section className="sec-xl border-b border-line" id="preise">
        <div className="container">
          <Head idx="05 · Preise" title="Drei Karten." accent="Ein Ziel." lead="3D Scan und Trainingsplanung für 6 Wochen sind in jeder Karte drin, die Garantie ab der 5er-Karte. Ersten Termin wählst du direkt nach dem Kauf online." />
          <div data-promo-cta className="grid gap-5 md:grid-cols-3">
            {pt.map(p => {
              const hi = !!p.popular, buyable = isBuyable(p), units = p.units ?? 1;
              const save = single && units > 1 ? single.price * units - p.price : 0;
              return (
                <article key={p.id} className={`relative flex flex-col border-2 p-7 md:p-8 ${hi ? "border-primary bg-anthracite" : "border-border bg-black"}`}>
                  {hi && <span className="absolute right-0 top-0 bg-primary px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.16em] text-primary-foreground">Empfohlen</span>}
                  <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-foreground/70">{p.description}</p>
                  <h3 className="mt-3 text-4xl leading-none md:text-5xl">{p.name}</h3>
                  <p className="price-xl mt-6">{shopPrice(p.price)}</p>
                  <p className="mt-3 flex min-h-[28px] flex-wrap items-center gap-x-3 gap-y-2 font-mono text-xs uppercase tracking-[0.12em] text-foreground/75">
                    <span>{shopPrice(Math.round(p.price / units))} je Einheit</span>
                    {save > 0 && <span className="bg-primary px-2 py-1 text-primary-foreground">Du sparst {shopPrice(save)}</span>}
                  </p>
                  <ul className="mt-6 flex-1 border-t border-border">
                    {p.features.map(f => <li key={f} className="flex items-start gap-3 border-b border-border py-3 text-sm text-foreground/85"><Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />{f}</li>)}
                  </ul>
                  {buyable
                    ? <a href={p.paymentLink} onClick={() => buy(p)} className={`${hi ? btnPrimary : btnOutline} mt-8 w-full`}>Jetzt kaufen <ArrowRight className="h-4 w-4" /></a>
                    : <a href={WA} target="_blank" rel="noopener noreferrer" onClick={() => contact(`preis_${p.id}`)} className={`${btn} mt-8 w-full border-2 border-foreground/30 text-foreground/80 hover:border-primary hover:text-primary`}><MessageCircle className="h-4 w-4" /> Bald online, jetzt per WhatsApp</a>}
                </article>
              );
            })}
          </div>
          <div className="mt-8 flex flex-col items-start gap-4 border border-border bg-anthracite p-6 md:flex-row md:items-center md:justify-between">
            <p className="font-bold">Lieber erst reden? Schreib uns, wir melden uns persönlich.</p>
            <a href={WA} target="_blank" rel="noopener noreferrer" onClick={() => contact("preise")} className={btnPrimary}><MessageCircle className="h-4 w-4" /> WhatsApp</a>
          </div>
          <p className="mt-4 text-xs leading-relaxed text-foreground/60">Alle Preise inklusive Mehrwertsteuer. Bezahlung sicher über Stripe mit Apple Pay, Karte, SEPA oder Klarna.</p>
        </div>
      </section>

      {/* 06 Coaches. Unten genug Platz für die schräge Kante der Garantie (clip-diagonal-top zieht sie 5rem nach oben). */}
      <section className="sec-xl bg-anthracite">
        <div className="container grid gap-12 lg:grid-cols-12 lg:items-center lg:gap-16">
          <div className="lg:col-span-5">
            <div className="campaign-hero-creative relative mx-auto w-full max-w-[380px] lg:max-w-none">
              <img src="/img/manus/boris-portrait.jpg" alt="Boris, Gründer und Coach bei SKILL CGN" width={1024} height={1536} loading="lazy" decoding="async" className="relative z-10 block aspect-[4/5] w-full border border-primary/40 object-cover object-top lg:aspect-[2/3]" />
            </div>
          </div>
          <div className="lg:col-span-7">
            <p className="sec-idx text-foreground/70 before:bg-foreground/70">06 · Deine Coaches</p>
            <h2 className={h2xl}>Nic, Peter<br /><span className="text-primary">und Boris.</span></h2>
            <p className="mt-6 max-w-2xl text-base leading-relaxed text-foreground/80 md:text-lg">Personal Training bei uns heißt: Dein Coach steht neben dir. Er sieht deine Technik, kennt deine Zahlen aus dem Scan und plant deine nächsten 6 Wochen. Das Versprechen geben wir, weil wir die Ergebnisse jeden Tag im Gym sehen.</p>
            <ul className="mt-8 grid grid-cols-3 gap-px bg-line">
              {COACHES.map(([n, r]) => <li key={n} className="bg-black px-4 py-5"><span className="block font-display text-4xl leading-none text-primary md:text-5xl">{n}</span><span className="mt-2 block font-mono text-[11px] uppercase tracking-[0.12em] text-foreground/75">{r}</span></li>)}
            </ul>
            <a data-promo-cta href="#preise" onClick={() => toPrices("coach")} className={`${btnPrimary} mt-8`}>Karte wählen <ArrowRight className="h-4 w-4" /></a>
          </div>
        </div>
      </section>

      {/* Garantie: gelb mit schräger Oberkante (Manus clip-diagonal-top) */}
      <section className="clip-diagonal-top relative bg-primary pb-20 text-primary-foreground md:pb-28" id="garantie">
        <div className="container grid gap-8 md:grid-cols-[auto_1fr] md:items-start md:gap-12">
          <span className="flex h-20 w-20 items-center justify-center bg-black text-primary md:h-32 md:w-32"><ShieldCheck className="h-[55%] w-[55%]" strokeWidth={2} aria-hidden="true" /></span>
          <div>
            <p className="inline-block bg-black px-2 py-1 font-mono text-[11px] uppercase tracking-[0.22em] text-primary">Erfolgsversprechen · ab 5er-Karte</p>
            <h2 className={`mt-5 ${h2xl}`}>Ziel erreicht.<br />Oder Geld zurück.</h2>
            <p className="mt-6 max-w-2xl text-lg font-bold leading-snug md:text-2xl">Im Assessment legen wir dein Ziel fest, messbar und mit Datum. Du machst deine Einheiten, dein Coach macht den Rest. Steht das Ziel am Ende der Karte nicht, bekommst du den Kartenpreis zurück.</p>
            <p className="mt-5 max-w-2xl text-xs font-bold leading-relaxed text-black/75">Gilt für 5er- und 10er-Karte, wenn alle Einheiten innerhalb des vereinbarten Zeitraums absolviert wurden. Ziel und Zeitraum halten wir nach dem Assessment schriftlich fest.</p>
          </div>
        </div>
      </section>

      {/* 07 FAQ zum Aufklappen, dieselben Fragen als FAQPage-Daten */}
      <section className="sec-xl border-b border-line">
        <FaqJsonLd items={FAQ} />
        <div className="container grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
          <div>
            <p className="sec-idx">07 · Fragen</p>
            <h2 className={h2xl}>Kurz<br /><span className="text-primary">beantwortet.</span></h2>
            <p className="mt-6 max-w-sm text-foreground/75">Deine Frage ist nicht dabei? <a href={WA} target="_blank" rel="noopener noreferrer" onClick={() => contact("faq")} className="font-bold text-foreground underline underline-offset-4 hover:text-primary">Schreib uns per WhatsApp.</a></p>
          </div>
          <div className="faq-l [&_details]:py-2 [&_details_p]:pb-2 [&_summary]:min-h-[44px] [&_summary]:items-center">
            {FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
          </div>
        </div>
      </section>

      {/* Abschluss über dem abgedunkelten Foto der Racks */}
      <section className="relative overflow-hidden">
        <img src="/img/gym/hero-racks-freihanteln.webp" alt="" width={1086} height={1358} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-black/80" aria-hidden="true" />
        <div className="container relative z-10 py-24 md:py-32">
          <p className="font-display text-3xl uppercase leading-none text-foreground/80 md:text-5xl">Put in the work.</p>
          <h2 className="claim-xl mt-4 text-balance">Karte wählen.<br /><span className="text-primary">Der Rest ist unser Job.</span></h2>
          <div className="mt-10 flex flex-col gap-3 sm:flex-row">
            <a data-promo-cta href="#preise" onClick={() => toPrices("ende")} className={btnPrimary}>Karte wählen <ArrowRight className="h-4 w-4" /></a>
            <a href={WA} target="_blank" rel="noopener noreferrer" onClick={() => contact("ende")} className={btnOutline}><MessageCircle className="h-4 w-4" /> Fragen per WhatsApp</a>
          </div>
          <Link to="/shop" className="mt-6 inline-flex min-h-[44px] items-center gap-2 text-sm font-bold underline underline-offset-4 hover:text-primary">Alle Tickets im Shop <ArrowRight className="h-4 w-4" /></Link>
        </div>
      </section>
    </div>
  );
}
