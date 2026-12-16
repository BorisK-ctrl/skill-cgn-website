/*
 * Parken: Icon, Zeile in den Preiskarten und Drei-Schritte-Block auf /memberships. Die gelbe Sektion der Startseite und ihre Skizze sind
 * mit Teil C (15.12.2026) entfallen, Parken steht auf der Startseite jetzt im Abschnitt Standort und Parken.
 * Texte und Regeln aus src/lib/tarife.ts (PARKING).
 */
import { Car, LogIn, Ticket, Dumbbell } from "lucide-react";
import { PARKING, parkingLabel } from "@/lib/tarife";

/** Auto mit P-Schild, als eine Marke in Gelb. */
export function ParkingIcon({ className = "h-16 w-16" }: { className?: string }) {
  return (
    <span className={`relative inline-flex shrink-0 items-center justify-center bg-primary/10 text-primary ${className}`} aria-hidden="true">
      <Car className="h-[55%] w-[55%]" strokeWidth={2} />
      <span className="absolute -right-1.5 -top-1.5 flex h-[42%] w-[42%] items-center justify-center bg-primary font-mono text-[0.9em] font-black leading-none text-primary-foreground">P</span>
    </span>
  );
}

/** Zeile in jeder Preiskarte, immer an derselben Stelle. Inklusive = gelber Chip, 0 = grau, durchgestrichen. */
export function ParkingLine({ perWeek, dark = false }: { perWeek: 0 | 2 | 3; dark?: boolean }) {
  const none = perWeek === 0;
  if (none) {
    return (
      <p className={`mt-4 flex items-center gap-2 border-t pt-4 text-sm ${dark ? "border-white/10 text-white/35" : "border-foreground/10 text-foreground/35"}`}>
        <span className={`relative inline-flex h-7 w-7 shrink-0 items-center justify-center ${dark ? "bg-white/10 text-white/40" : "bg-foreground/10 text-foreground/40"}`} aria-hidden="true">
          <Car className="h-4 w-4" />
          <span className={`absolute -right-1 -top-1 flex h-3.5 w-3.5 items-center justify-center font-mono text-[9px] font-black leading-none ${dark ? "bg-white/30 text-black" : "bg-foreground/30 text-background"}`}>P</span>
        </span>
        <span className="line-through decoration-2">{parkingLabel(0)}</span>
      </p>
    );
  }
  return (
    <div className={`mt-4 border-t pt-4 ${dark ? "border-white/10" : "border-foreground/10"}`}>
      <p className="flex items-center gap-3 bg-primary px-3 py-2.5 text-primary-foreground">
        <span className="relative inline-flex h-8 w-8 shrink-0 items-center justify-center bg-black text-primary" aria-hidden="true">
          <Car className="h-[18px] w-[18px]" strokeWidth={2.2} />
          <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center bg-primary font-mono text-[10px] font-black leading-none text-black outline outline-2 outline-black">P</span>
        </span>
        <span className="leading-tight"><span className="block font-mono text-[10px] uppercase tracking-[0.18em]">Parken inklusive</span><span className="block text-sm font-black">{perWeek} × pro Woche, je 1&nbsp;Stunde</span></span>
      </p>
    </div>
  );
}

/** /memberships: So funktioniert Parken in drei Schritten. */
export function ParkingSteps() {
  const icons = [Ticket, Dumbbell, LogIn];
  return (
    <section className="scroll-mt-24 border-t-8 border-primary bg-background py-20" id="parken">
      <div className="container">
        <div className="mb-10 grid gap-6 md:grid-cols-[auto_1fr] md:items-center">
          <ParkingIcon className="h-20 w-20 md:h-28 md:w-28 !bg-primary !text-black" />
          <div>
            <p className="inline-block bg-primary px-2 py-1 font-mono text-[10px] uppercase tracking-[0.22em] text-black mb-4">Parken inklusive · ab SKILL Mitgliedschaft</p>
            <h2 className="font-display text-6xl md:text-8xl uppercase leading-[0.85] tracking-tight">So funktioniert<br /><span className="text-primary">Parken.</span></h2>
            <p className="mt-4 max-w-xl text-base md:text-lg font-bold text-foreground/80">{PARKING.garage}, {PARKING.address}, {PARKING.walk}. {PARKING.mitgliedschaft} mal pro Woche in der Mitgliedschaft, {PARKING.unlimited} mal bei Unlimited, je 1&nbsp;Stunde.</p>
          </div>
        </div>
        <ol className="grid gap-px bg-primary md:grid-cols-3">
          {PARKING.steps.map((s, i) => { const Icon = icons[i]; return (
            <li key={s.title} className="relative bg-card p-7 md:p-8 border-t-4 border-primary">
              <div className="flex items-start justify-between">
                <span className="font-display text-6xl leading-none text-primary">0{i + 1}</span>
                <span className="flex h-11 w-11 items-center justify-center bg-primary text-black"><Icon className="h-5 w-5" strokeWidth={2.2} /></span>
              </div>
              <h3 className="mt-6 text-2xl font-black uppercase tracking-tight leading-tight">{s.title}</h3>
              <p className="mt-2 text-sm text-foreground/65 leading-relaxed">{s.text}</p>
            </li>
          ); })}
        </ol>
        <p className="mt-6 text-xs text-foreground/45 leading-relaxed">{PARKING.smallPrint}</p>
      </div>
    </section>
  );
}
