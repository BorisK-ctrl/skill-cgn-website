/*
 * Parken im Parkhaus Brückenstraße (Boris 24.12.2026): wo man parkt, wie man rüberkommt und wann es inklusive ist.
 * ParkingGuide: Startseite und /mitgliedschaft (dunkel, Karte groß, drei Schritte, zwei Wege zum Parken).
 * ParkingBandPT: Personal Training (gelb, direkt unter dem Hero). Texte aus src/config/parken.ts, Karte /img/parken-karte.webp (OpenStreetMap).
 */
import { Link } from "react-router-dom";
import { ArrowRight, Navigation } from "lucide-react";
import { PARKHAUS, PARK_SMALL, PARK_STEPS } from "@/config/parken";
import { trackCta } from "@/lib/events";

/** Parkschild in Markenfarben */
export function Sign({ className = "", dark = false }: { className?: string; dark?: boolean }) {
  return (
    <span aria-hidden="true" className={`inline-flex shrink-0 items-center justify-center border-4 ${dark ? "border-black bg-black text-primary" : "border-primary bg-primary text-black"} ${className}`}>
      <span className={`flex h-full w-full items-center justify-center border-4 font-display leading-none ${dark ? "border-primary" : "border-black"}`}><span className="translate-y-[0.04em]">P</span></span>
    </span>
  );
}
/** Handy: derselbe Ausschnitt als Zeichnung, damit die Beschriftung lesbar bleibt (Lage der Straßen und Gebäude nach OpenStreetMap). */
function MapClose({ className = "" }: { className?: string }) {
  const bebas = { fontFamily: "Bebas Neue, sans-serif" }, mono = { fontFamily: "IBM Plex Mono, monospace", fontWeight: 600 };
  return (
    <svg viewBox="405 215 430 372" className={className} role="img" aria-label="Karte mit dem Fußweg vom Parkhaus Brückenstraße, Ludwigstraße 1, zu SKILL CGN, Herzogstraße 16 bis 20">
      <rect x="405" y="215" width="430" height="372" fill="#0b0f10" />
      <g fill="none" stroke="#2b3538" strokeWidth="17" strokeLinejoin="round">
        <path d="M468 200L458 380L445 480L432 600" /><path d="M700 200L689 215L678 420L667 600" /><path d="M445 478L594 488L602 505L672 505L850 499" /><path d="M700 212L850 252" /><path d="M602 505L596 600" />
      </g>
      <g fill="#151c1e" stroke="#fff" strokeWidth="3"><path d="M630 253L677 262L655 425L553 412L561 320L617 325Z" /><path d="M694 321L790 320L792 393L795 485L689 487Z" /></g>
      <path d="M474 394L583 398L581 470L468 467Z" fill="#FBFF00" />
      <text x="526" y="443" textAnchor="middle" fontSize="31" fill="#000" style={bebas}>SKILL CGN</text>
      <path d="M674 418L672 504L602 504L594 487L447 479L455 432" fill="none" stroke="#FBFF00" strokeWidth="6" strokeDasharray="13 8" />
      <circle cx="455" cy="430" r="7" fill="#0b0f10" stroke="#FBFF00" strokeWidth="4" />
      <rect x="648" y="346" width="66" height="66" fill="#FBFF00" /><rect x="653" y="351" width="56" height="56" fill="none" stroke="#000" strokeWidth="3" /><text x="681" y="397" textAnchor="middle" fontSize="50" fill="#000" style={bebas}>P</text>
      <rect x="415" y="526" width="172" height="50" fill="#FBFF00" /><text x="426" y="547" fontSize="20" fill="#000" style={bebas}>Herzogstraße 16–20</text><text x="426" y="566" fontSize="13.5" fill="#000" style={mono}>2 Min zu Fuß</text>
      <rect x="623" y="526" width="202" height="50" fill="#fff" /><text x="634" y="547" fontSize="20" fill="#000" style={bebas}>Parkhaus Brückenstraße</text><text x="634" y="566" fontSize="13.5" fill="#000" style={mono}>Ludwigstraße 1</text>
      <text x="828" y="229" textAnchor="end" fontSize="9" fill="#8a9398" style={mono}>© OpenStreetMap</text>
    </svg>
  );
}
function MapFigure({ className = "" }: { className?: string }) {
  return (
    <a href={PARKHAUS.maps} target="_blank" rel="noopener noreferrer" onClick={() => trackCta("cta_parken_karte")} aria-label="Route zum Parkhaus Brückenstraße in Google Maps öffnen" className={`group relative block overflow-hidden bg-black ${className}`}>
      <MapClose className="block w-full md:hidden" />
      <img src="/img/parken-karte.webp" width={1200} height={800} loading="lazy" decoding="async" alt="Karte mit dem Fußweg vom Parkhaus Brückenstraße, Ludwigstraße 1, zu SKILL CGN, Herzogstraße 16 bis 20" className="hidden aspect-[3/2] w-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03] md:block lg:aspect-[5/4]" />
    </a>
  );
}
const routeBtn = "campaign-button inline-flex min-h-[52px] items-center justify-center gap-3 px-6 py-4 font-sans text-xs font-black uppercase tracking-widest";

export default function ParkingGuide({ place }: { place: "home" | "mitgliedschaft" }) {
  const facts = [[PARKHAUS.walk, "vom Parkhaus ins Gym"], ["24 Stunden", "jeden Tag geöffnet"], [PARKHAUS.height, "Einfahrtshöhe"]] as const;
  const ways = [
    { kick: "In der Mitgliedschaft", title: "SKILL PARKEN", big: "4 Mal", text: "im Monat, je bis zu 2 Stunden", to: "/mitgliedschaft/parken", cta: "Zum Tarif", ev: "cta_parken_tarif" },
    { kick: "Im Personal Training", title: "Immer inklusive", big: "Jedes Mal", text: "bis zu 2 Stunden je Termin", to: "/personal-training", cta: "Personal Training ansehen", ev: "cta_parken_pt" },
  ];
  return (
    <section id="parken" aria-labelledby={`parken-${place}`} className="scroll-mt-24 border-t-4 border-primary bg-black py-16 text-white md:py-24">
      <div className="container">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-center lg:gap-16">
          <div>
            <Sign className="h-20 w-20 text-6xl md:h-28 md:w-28 md:text-[86px]" />
            <h2 id={`parken-${place}`} className="mt-7 font-display text-6xl uppercase leading-[0.86] tracking-tight md:text-8xl">Vorfahren.<br /><span className="text-primary">Trainieren.</span></h2>
            <p className="mt-5 max-w-md font-sans text-lg leading-relaxed text-white/75">Du parkst im <b className="text-white">{PARKHAUS.name}</b>, Einfahrt {PARKHAUS.street}. Von dort läufst du 2 Minuten zu uns.</p>
            <dl className="mt-8 grid grid-cols-3 border-y border-white/15">
              {facts.map(([big, label], i) => <div key={big} className={`flex flex-col py-4 ${i ? "border-l border-white/15 pl-3 sm:pl-5" : "pr-2"}`}><dt className="order-2 mt-1.5 font-sans text-[11px] leading-snug text-white/60 sm:text-xs">{label}</dt><dd className="order-1 font-display text-xl uppercase leading-none text-primary sm:text-3xl">{big.replace(" zu Fuß", "")}</dd></div>)}
            </dl>
            <a href={PARKHAUS.maps} target="_blank" rel="noopener noreferrer" onClick={() => trackCta("cta_parken_route")} className={`${routeBtn} mt-8 w-full bg-primary text-black hover:bg-white sm:w-auto`}>Route zum Parkhaus <Navigation className="h-4 w-4" aria-hidden="true" /></a>
          </div>
          <MapFigure className="border border-white/20" />
        </div>

        <ol className="mt-14 grid gap-8 md:mt-20 md:grid-cols-3 md:gap-10">
          {PARK_STEPS.map(([t, x], i) => <li key={t} className="flex gap-5 border-t-2 border-primary pt-5 md:block"><span className="font-display text-5xl leading-none text-primary md:text-7xl">{i + 1}</span><div><h3 className="font-display text-3xl uppercase leading-none md:mt-4 md:text-4xl">{t}</h3><p className="mt-2 max-w-sm font-sans text-sm leading-relaxed text-white/70 md:text-base">{x}</p></div></li>)}
        </ol>

        <h3 className="mt-14 font-display text-4xl uppercase leading-none md:mt-20 md:text-6xl">Parken inklusive</h3>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {ways.map((w, i) => (
            <Link key={w.to} to={w.to} onClick={() => trackCta(w.ev)} className={`group flex flex-col justify-between p-6 transition-colors duration-200 md:min-h-[270px] md:p-8 ${i ? "border-2 border-white/25 hover:border-primary" : "border-2 border-primary bg-primary text-black hover:bg-white"}`}>
              <div>
                <p className={`font-sans text-sm font-bold ${i ? "text-white/65" : "text-black/70"}`}>{w.kick}</p>
                <p className="mt-1 font-sans text-xl font-black uppercase tracking-tight">{w.title}</p>
              </div>
              <div className="mt-8">
                <p className={`font-display text-6xl uppercase leading-[0.86] md:text-7xl ${i ? "text-primary" : ""}`}>{w.big}</p>
                <p className="mt-2 font-sans text-base font-bold">{w.text}</p>
                <p className="mt-6 inline-flex items-center gap-2 font-sans text-xs font-black uppercase tracking-widest">{w.cta} <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" /></p>
              </div>
            </Link>
          ))}
        </div>
        <p className="mt-5 max-w-3xl font-sans text-xs leading-relaxed text-white/50">{PARK_SMALL}</p>
      </div>
    </section>
  );
}

/** Personal Training: gelber Block direkt unter dem Hero. */
export function ParkingBandPT() {
  return (
    <section id="parken" aria-labelledby="parken-pt" className="scroll-mt-24 bg-primary text-black">
      <div className="container grid gap-8 py-12 md:py-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-center lg:gap-14">
        <div>
          <div className="flex items-center gap-5"><Sign dark className="h-20 w-20 text-6xl md:h-24 md:w-24 md:text-7xl" /><p className="font-sans text-lg font-black uppercase leading-tight tracking-tight md:text-xl">Bei jedem<br />Personal Training</p></div>
          <h2 id="parken-pt" className="mt-6 font-display text-6xl uppercase leading-[0.86] tracking-tight md:text-8xl">Parken geht<br />auf uns.</h2>
          <p className="mt-5 max-w-lg font-sans text-lg font-bold leading-snug md:text-xl">Du parkst kostenlos, bis zu 2 Stunden je Termin. {PARKHAUS.name}, {PARKHAUS.street}, {PARKHAUS.walk}.</p>
          <p className="mt-3 max-w-lg font-sans text-base leading-relaxed text-black/75">Ticket ziehen, mitbringen, an der Rezeption zeigen. Wir entwerten es.</p>
          <a href={PARKHAUS.maps} target="_blank" rel="noopener noreferrer" onClick={() => trackCta("cta_parken_route_pt")} className={`${routeBtn} mt-7 w-full bg-black text-primary hover:bg-white hover:text-black sm:w-auto`}>Route zum Parkhaus <Navigation className="h-4 w-4" aria-hidden="true" /></a>
        </div>
        <MapFigure className="border-4 border-black" />
      </div>
    </section>
  );
}
