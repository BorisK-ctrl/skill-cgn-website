/* Schmales Band zur Six Week Challenge auf Startseite und /mitgliedschaft (Boris 20.12.2026: überall ein kleiner Hinweis, und klar sagen,
   dass sie bei 12 Monaten Mitgliedschaft dabei ist). Nur bis 14.01.2027 (src/config/challengeOffer.ts). */
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useChallengeOffer, challengeOfferTexts } from "@/config/challengeOffer";

export default function ChallengeTeaser({ className = "" }: { className?: string }) {
  const on = useChallengeOffer();
  if (!on) return null;
  const t = challengeOfferTexts();
  return (
    <Link to="/challenge" className={`group block border-2 border-primary bg-background p-5 transition-colors hover:bg-primary/10 md:flex md:items-center md:justify-between md:gap-6 md:p-6 ${className}`}>
      <span className="block">
        <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-primary">Six Week Challenge · Start {t.start}</span>
        <span className="mt-1 block font-display text-3xl uppercase leading-none text-foreground md:text-4xl">Bei 12 Monaten Mitgliedschaft inklusive.</span>
        <span className="mt-2 block font-sans text-sm leading-relaxed text-foreground/75">6 Wochen, 3 × 3D Körperscan, Trainingsplan, Ernährungsplan, 500 € für Platz 1. Einzeln 290 €. Bei Abschluss bis {t.until}, solange Plätze frei sind.</span>
      </span>
      <span className="mt-4 inline-flex shrink-0 items-center gap-2 font-sans text-sm font-black uppercase tracking-wider text-primary md:mt-0">Zur Challenge <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" /></span>
    </Link>
  );
}
