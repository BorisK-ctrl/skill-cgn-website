/* Cyber-Week-Countdown bis 6.12.2026 23:59:59 nach Serverzeit (src/lib/cyberweek.ts). Erster Render leer (Prerender), danach jede Sekunde.
   variant "campaign": große Ziffernkacheln auf /cyberweek. variant "bar": eine Zeile für den Balken auf der Startseite. Nach Ablauf nichts. */
import { splitLeft, cyberCountdownLabel, useCyberWeekMsLeft } from "@/lib/cyberweek";

const pad = (n: number) => String(n).padStart(2, "0");

export default function CyberCountdown({ variant = "campaign", className = "" }: { variant?: "campaign" | "bar"; className?: string }) {
  const left = useCyberWeekMsLeft(1000);
  if (left == null || left <= 0) return null;
  const { d, h, m, s, lastDay } = splitLeft(left);
  if (variant === "bar") return (
    <span className={`tabular-nums ${className}`} role="timer" aria-label={cyberCountdownLabel(left)}>{lastDay ? "endet heute 23:59 · " : `${d}T `}{pad(h)}:{pad(m)}:{pad(s)}</span>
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
