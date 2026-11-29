/*
 * Parken: Icon und Sektion auf der Startseite (mit Karte). Ab 1.12.2026 nur in PERFORMANCE, 2 Stunden je Besuch, höchstens 1 Besuch pro Tag.
 * Texte und Regeln aus src/lib/tarife.ts (PARKING).
 */
import { Car, Footprints } from "lucide-react";
import { Link } from "react-router-dom";
import { PARKING } from "@/lib/tarife";

/** Auto mit P-Schild, als eine Marke in Gelb. */
export function ParkingIcon({ className = "h-16 w-16" }: { className?: string }) {
  return (
    <span className={`relative inline-flex shrink-0 items-center justify-center bg-primary/10 text-primary ${className}`} aria-hidden="true">
      <Car className="h-[55%] w-[55%]" strokeWidth={2} />
      <span className="absolute -right-1.5 -top-1.5 flex h-[42%] w-[42%] items-center justify-center bg-primary font-mono text-[0.9em] font-black leading-none text-primary-foreground">P</span>
    </span>
  );
}

/** Skizze: Studio, Parkhaus, Fußweg. Schematisch, nicht maßstäblich. */
export function ParkingSketch({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 640 300" className={`w-full ${className}`} role="img" aria-label="Skizze: vom Parkhaus Brückenstraße zwei Minuten zu Fuß zu SKILL CGN in der Herzogstraße">
      <rect width="640" height="300" fill="#000" />
      {/* Straßen */}
      <g stroke="#2A3133" strokeWidth="26" strokeLinecap="square">
        <line x1="0" y1="190" x2="640" y2="190" />
        <line x1="130" y1="0" x2="130" y2="300" />
        <line x1="470" y1="0" x2="470" y2="300" />
        <line x1="130" y1="70" x2="640" y2="70" />
      </g>
      <g fill="#8a9398" fontFamily="IBM Plex Mono, monospace" fontSize="11" letterSpacing="1.5">
        <text x="150" y="207" textAnchor="start">HERZOGSTRASSE</text>
        <text x="150" y="87">BRÜCKENSTRASSE</text>
        <text x="482" y="150" transform="rotate(90 482 150)" textAnchor="middle">LUDWIGSTRASSE</text>
        <text x="12" y="150" transform="rotate(-90 12 150)" textAnchor="middle" fill="#5a6a6f">NEUMARKT</text>
      </g>
      {/* Studio */}
      <g>
        <rect x="190" y="215" width="190" height="62" fill="#111" stroke="#FBFF00" strokeWidth="3" />
        <text x="285" y="241" textAnchor="middle" fill="#FBFF00" fontFamily="Bebas Neue, sans-serif" fontSize="24" letterSpacing="1">SKILL CGN</text>
        <text x="285" y="262" textAnchor="middle" fill="#fff" fontFamily="IBM Plex Mono, monospace" fontSize="11" letterSpacing="1.5">HERZOGSTRASSE 16–20</text>
      </g>
      {/* Parkhaus */}
      <g>
        <rect x="490" y="24" width="130" height="124" fill="#111" stroke="#fff" strokeWidth="3" />
        <rect x="508" y="40" width="34" height="34" fill="#FBFF00" />
        <text x="525" y="66" textAnchor="middle" fill="#000" fontFamily="Bebas Neue, sans-serif" fontSize="30">P</text>
        <text x="555" y="104" textAnchor="middle" fill="#fff" fontFamily="Bebas Neue, sans-serif" fontSize="19" letterSpacing="1">PARKHAUS</text>
        <text x="555" y="122" textAnchor="middle" fill="#fff" fontFamily="Bebas Neue, sans-serif" fontSize="19" letterSpacing="1">BRÜCKENSTRASSE</text>
        <text x="555" y="140" textAnchor="middle" fill="#8a9398" fontFamily="IBM Plex Mono, monospace" fontSize="10" letterSpacing="1.5">LUDWIGSTRASSE 1</text>
      </g>
      {/* Fußweg */}
      <path d="M 490 110 L 455 110 L 455 175 L 380 175 L 380 215" fill="none" stroke="#FBFF00" strokeWidth="3" strokeDasharray="8 7" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="490" cy="110" r="5" fill="#FBFF00" />
      <circle cx="380" cy="215" r="5" fill="#FBFF00" />
      <g transform="translate(398 150)">
        <rect x="0" y="0" width="118" height="26" fill="#FBFF00" />
        <text x="59" y="18" textAnchor="middle" fill="#000" fontFamily="IBM Plex Mono, monospace" fontSize="11" fontWeight="700" letterSpacing="1.5">2 MIN ZU FUSS</text>
      </g>
    </svg>
  );
}

/** Startseite: direkt unter den Preisen. Gelber Block, groß, nicht zu übersehen. */
export function ParkingSection() {
  const stats = [
    { big: "2", unit: "Min", label: "zu Fuß vom Parkhaus Brückenstraße" },
    { big: "2", unit: "Std", label: "je Besuch. Wir zahlen." },
    { big: "1", unit: "×", label: "Besuch pro Tag, höchstens." },
  ];
  return (
    <section className="relative overflow-hidden bg-primary text-black" id="parken">
      {/* Diagonale Streifen oben, wie ein Parkplatz-Markierung */}
      <div className="h-3 w-full" style={{ backgroundImage: "repeating-linear-gradient(135deg, #000 0 14px, transparent 14px 28px)" }} aria-hidden="true" />
      <span className="pointer-events-none absolute -right-6 -top-10 select-none font-display leading-none text-black/[0.07] text-[22rem] md:text-[34rem]" aria-hidden="true">P</span>
      <div className="container relative py-16 md:py-24">
        <div className="grid gap-10 md:grid-cols-[auto_1fr] md:items-start">
          <span className="relative inline-flex h-24 w-24 md:h-36 md:w-36 shrink-0 items-center justify-center bg-black text-primary" aria-hidden="true">
            <Car className="h-[55%] w-[55%]" strokeWidth={2} />
            <span className="absolute -right-2 -top-2 flex h-[42%] w-[42%] items-center justify-center bg-primary font-display text-[1.6em] md:text-[2.4em] leading-none text-black outline outline-[3px] outline-black">P</span>
          </span>
          <div>
            <p className="inline-block bg-black px-2 py-1 font-mono text-[10px] uppercase tracking-[0.22em] text-primary mb-4">Inklusive bei PERFORMANCE</p>
            <h2 className="font-display text-6xl md:text-8xl lg:text-9xl uppercase leading-[0.85] tracking-tight">Parken<br />inklusive.</h2>
            <p className="mt-5 max-w-xl text-lg md:text-2xl font-bold leading-snug">{PARKING.garage}, {PARKING.walk}. Du ziehst ein Ticket, trainierst, wir entwerten an der Rezeption.</p>
          </div>
        </div>
        <div className="mt-10 grid gap-px bg-black sm:grid-cols-3">
          {stats.map(st => (
            <div key={st.label} className="bg-primary p-6 md:p-8 border-2 border-black">
              <p className="font-display leading-none"><span className="text-7xl md:text-8xl">{st.big}</span><span className="ml-2 text-3xl md:text-4xl">{st.unit}</span></p>
              <p className="mt-3 text-sm md:text-base font-bold leading-snug">{st.label}</p>
            </div>
          ))}
        </div>
        <div className="mt-10 grid gap-6 md:grid-cols-12 md:items-center">
          <figure className="md:col-span-7 lg:col-span-6 border-4 border-black bg-black">
            <img src="/img/parken-karte.webp" width={1200} height={800} loading="lazy" alt="Karte: Parkhaus Brückenstraße, Ludwigstraße 1, zu SKILL CGN, Herzogstraße 16–20, zwei Minuten zu Fuß" className="block w-full h-auto" />
          </figure>
          <div className="md:col-span-5 lg:col-span-6 lg:pl-6">
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-black/60">Der Weg</p>
            <ol className="mt-3 space-y-2 text-base md:text-lg font-bold leading-snug">
              <li className="flex gap-3"><span className="font-display text-2xl leading-none">01</span>{PARKING.garage}, Einfahrt {PARKING.address}.</li>
              <li className="flex gap-3"><span className="font-display text-2xl leading-none">02</span>Die Ludwigstraße runter, über den Perlenpfuhl in die Herzogstraße. {PARKING.walk}.</li>
              <li className="flex gap-3"><span className="font-display text-2xl leading-none">03</span>SKILL CGN, Herzogstraße 16–20. Ticket mitbringen.</li>
            </ol>
            <p className="mt-5 text-xs font-bold leading-relaxed text-black/70">{PARKING.smallPrint}</p>
            <Link to="/mitgliedschaft/performance" className="campaign-button mt-4 inline-flex items-center gap-2 bg-black px-5 py-4 text-xs font-black uppercase tracking-widest text-primary hover:bg-white hover:text-black">PERFORMANCE ansehen <Footprints className="h-4 w-4" /></Link>
          </div>
        </div>
      </div>
      <div className="h-3 w-full" style={{ backgroundImage: "repeating-linear-gradient(135deg, #000 0 14px, transparent 14px 28px)" }} aria-hidden="true" />
    </section>
  );
}
