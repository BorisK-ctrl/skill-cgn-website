/* Cyber-Week-Countdown bis 6.12.2026 23:59:59 nach Serverzeit (src/lib/cyberweek.ts). Erster Render ohne Uhr (Prerender), danach jede Sekunde.
   variant "campaign": große Ziffernkacheln auf /cyberweek. variant "bar": eine Zeile für Balken und Hero der Startseite, mit Satzanfang:
   "endet in 5T 11:37:12", am letzten Tag "endet heute um 23:59, noch 02:59:55". Vor der ersten Uhr (Prerender, erster Render) steht idle,
   nach Ablauf done (bis die Seite nach höchstens 60 s auf SKILL umschaltet). So steht nie ein "endet in" ohne Zeit da (Prüfung 1.12.2026:
   am 6.12. stand "endet in endet heute 23:59"). */
import type { ReactNode } from "react";
import { splitLeft, cyberCountdownLabel, useCyberWeekMsLeft } from "@/lib/cyberweek";

const pad = (n: number) => String(n).padStart(2, "0");

export default function CyberCountdown({ variant = "campaign", className = "", prefix, idle, done }: {
  variant?: "campaign" | "bar";
  /** bar: Klassen für die Ziffern */ className?: string;
  /** bar: steht direkt vor "endet", nur zusammen mit der Uhr (etwa ein Trennpunkt) */ prefix?: ReactNode;
  /** bar: steht, solange es noch keine Uhr gibt (Prerender, erster Render) */ idle?: ReactNode;
  /** bar: steht nach Ablauf, bis die Seite umschaltet */ done?: ReactNode;
}) {
  const left = useCyberWeekMsLeft(1000);
  if (left == null) return variant === "bar" && idle ? <>{idle}</> : null;
  if (left <= 0) return variant === "bar" && done ? <>{done}</> : null;
  const { d, h, m, s, lastDay } = splitLeft(left);
  if (variant === "bar") return (
    <span role="timer" aria-label={cyberCountdownLabel(left)}>{prefix}{lastDay ? "endet heute um 23:59, noch " : "endet in "}<span className={`tabular-nums ${className}`}>{lastDay ? "" : `${d}T `}{pad(h)}:{pad(m)}:{pad(s)}</span></span>
  );
  const parts = [[d, "Tage"], [h, "Std"], [m, "Min"], [s, "Sek"]] as const;
  const shown = lastDay ? parts.slice(1) : parts;
  return (
    <div className={className} role="timer" aria-label={cyberCountdownLabel(left)}>
      <p className={`campaign-mono text-[10px] uppercase tracking-[0.22em] ${lastDay ? "font-bold text-[#FBFF00]" : "text-white/70"}`}>{lastDay ? "Cyber Week endet heute um 23:59" : "Cyber Week endet in"}</p>
      <div className="mt-2 grid max-w-md auto-cols-fr grid-flow-col gap-2" aria-hidden="true">
        {shown.map(([n, unit]) => (
          <div key={unit} className="cyber-cell flex flex-col items-center px-2 py-2 text-[#FBFF00]">
            <span className="campaign-display text-4xl leading-none tabular-nums sm:text-5xl">{pad(n)}</span>
            <span className="campaign-mono mt-1 text-[9px] uppercase tracking-[0.2em] text-white/60">{unit}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
