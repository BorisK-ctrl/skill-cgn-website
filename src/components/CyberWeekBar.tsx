/* Cyber-Week-Balken oben auf der Startseite (1. bis 6.12.2026, wie früher der Black-Week-Balken) und Hinweis für Hero und /mitgliedschaft.
   Preis und Rhythmus live aus dem rate-bundle (src/lib/cyberweek.ts). Sichtbarkeit steuert die Seite über useCyberWeekActive (src/lib/zeitplan.ts). */
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import CyberCountdown from "@/components/CyberCountdown";
import { trackCta } from "@/lib/events";
import { useRateBundles } from "@/lib/useRateBundles";
import { CYBER_WEEK, cyberOffer } from "@/lib/cyberweek";

export function useCyberLine() {
  const { bundles } = useRateBundles();
  const { price, billing } = cyberOffer(bundles);
  return `GYM Only ${price} € ${billing.per}`;
}

export default function CyberWeekBar({ className = "" }: { className?: string }) {
  const line = useCyberLine();
  return (
    <Link to="/cyberweek" onClick={() => trackCta("cta_cyberweek_banner")} className={`campaign-button relative z-20 flex items-center justify-center gap-3 border-b-2 border-primary bg-black px-4 py-3 text-center text-white hover:bg-primary hover:text-primary-foreground ${className}`}
      style={{ backgroundImage: "linear-gradient(rgb(251 255 0 / 0.12) 1px, transparent 1px), linear-gradient(90deg, rgb(251 255 0 / 0.12) 1px, transparent 1px)", backgroundSize: "18px 18px" }}>
      <span className="hidden shrink-0 sm:inline-flex" aria-hidden="true"><span className="cyber-dot" /></span>
      <span className="font-mono text-[11px] uppercase tracking-[0.08em] sm:text-xs sm:tracking-[0.14em]">
        <span className="font-black text-primary">Cyber Week:</span> {line}<span className="hidden sm:inline">, bis {CYBER_WEEK.endShort}</span>
        {/* Satzanfang "endet in" kommt aus CyberCountdown, nur mit Uhr. Davor am Handy "nur bis 6.12." (dort fehlt das Datum oben), am Rechner nichts */}
        <span className="block font-bold sm:ml-2 sm:inline"><CyberCountdown variant="bar" prefix={<span className="hidden sm:inline">· </span>} idle={<span className="sm:hidden">nur bis {CYBER_WEEK.endShort}</span>} done={<><span className="hidden sm:inline">· </span>beendet</>} /></span>
      </span>
      <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
    </Link>
  );
}

/** Hinweis über den Tarifkarten (/mitgliedschaft) und im Hero der Startseite: "Cyber Week: GYM Only 29 € … bis 6.12." mit Link auf /cyberweek. */
export function CyberWeekHint({ place, className = "" }: { place: "home" | "mitgliedschaft"; className?: string }) {
  const line = useCyberLine();
  return (
    <Link to="/cyberweek" onClick={() => trackCta(`cta_cyberweek_${place}`)} className={`campaign-button group flex items-center justify-between gap-4 border border-primary bg-black px-4 py-3 text-left hover:bg-primary hover:text-primary-foreground ${className}`}
      style={{ boxShadow: "0 0 22px -6px rgb(251 255 0 / 0.55)" }}>
      <span className="min-w-0">
        <span className="block font-mono text-[10px] uppercase tracking-[0.2em] text-primary group-hover:text-primary-foreground"><span className="cyber-dot mr-2 align-middle" aria-hidden="true" />Nur online · nur Neukunden</span>
        <span className="mt-1 block text-sm font-black uppercase tracking-wide">Cyber Week: {line} bis {CYBER_WEEK.endShort}</span>
      </span>
      <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
    </Link>
  );
}
