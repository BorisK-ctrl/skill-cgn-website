/* Siegertreppchen der Six Week Challenge für den Hub. Vor dem Start steht es anstelle der leeren Rangliste von Mywellness,
   ab dem Start darüber. Zeigt nur die festen Preise und die Tage bis zum Start, keine Namen und keine Zahlen aus der Wertung
   (die kommen allein aus Mywellness). Tage in Berliner Zeit. */
import { useEffect, useState } from "react";
import { Trophy, Flame, Activity } from "lucide-react";
import { CHALLENGE as C, type Wave } from "@/config/challenge";

const berlinDay = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);

/* "before" | "running" | "over". Beim Vorrendern "before" (gilt bis zum Start), der Browser stellt nach dem Laden um. */
export function useChallengePhase(W: Wave | null) {
  const [s, setS] = useState<{ phase: "before" | "running" | "over"; days: number | null }>({ phase: "before", days: null });
  useEffect(() => {
    if (!W) return;
    const t = berlinDay(), START = W.startIso, END = W.endIso;
    if (t < START) setS({ phase: "before", days: daysBetween(t, START) });
    else if (t <= END) setS({ phase: "running", days: daysBetween(t, END) + 1 });
    else setS({ phase: "over", days: 0 });
  }, [W]);
  return s;
}

const steps = [
  { place: 2, prize: C.prizes[1], h: "h-28 md:h-40", bar: "bg-white/15", text: "text-white" },
  { place: 1, prize: C.prizes[0], h: "h-40 md:h-56", bar: "bg-[#FBFF00]", text: "text-black" },
  { place: 3, prize: C.prizes[2], h: "h-20 md:h-28", bar: "bg-white/10", text: "text-white" },
] as const;

export default function ChallengePodium({ phase, days, W }: { phase: "before" | "running" | "over"; days: number | null; W: Wave | null }) {
  return (
    <div className="mt-8 border border-white/10 bg-black">
      <div className="grid gap-px bg-white/10 md:grid-cols-[1fr_1.4fr]">
        <div className="bg-black p-6 md:p-8">
          <p className="campaign-mono text-[11px] uppercase tracking-[0.18em] text-[#FBFF00]">{phase === "before" ? "Start in" : phase === "running" ? "Noch" : "Wertung"}</p>
          <p className="campaign-display mt-2 text-[88px] uppercase leading-[0.85] text-white md:text-[128px]">
            {phase === "over" ? "Ende" : days === null ? "…" : days}
            {phase !== "over" && <span className="ml-3 text-3xl text-white/60 md:text-5xl">{days === 1 ? "Tag" : "Tagen"}</span>}
          </p>
          <p className="mt-4 text-sm leading-relaxed text-white/75">
            {!W ? "Ab dem Start zählt jede Einheit im Studio." : phase === "before" ? `Die Wertung startet am ${W.start} um 0 Uhr. Ab dann zählt jede Einheit im Studio.` : phase === "running" ? `Die Wertung läuft bis ${W.end}, 24 Uhr. Jede Einheit im Studio zählt.` : `Die Wertung ist geschlossen. Siegerehrung am ${W.finale}`}
          </p>
          <ul className="mt-6 space-y-3 text-sm text-white/85">
            <li className="flex items-start gap-3"><Activity className="mt-0.5 h-4 w-4 shrink-0 text-[#FBFF00]" /> MOVEs gibt es nur im Studio, mit Sensor und App.</li>
            <li className="flex items-start gap-3"><Flame className="mt-0.5 h-4 w-4 shrink-0 text-[#FBFF00]" /> 12 Kurse sind drin. Wer mehr will, geht an die Geräte.</li>
            <li className="flex items-start gap-3"><Trophy className="mt-0.5 h-4 w-4 shrink-0 text-[#FBFF00]" /> Wer am letzten Tag{W ? `, ${W.end.slice(0, 6)},` : ""} die meisten MOVEs hat, gewinnt.</li>
          </ul>
        </div>
        <div className="flex flex-col justify-end bg-black p-6 md:p-8">
          <p className="campaign-mono text-[11px] uppercase tracking-[0.18em] text-[#FBFF00]">Darum geht es</p>
          <div className="mt-6 grid grid-cols-3 items-end gap-2 md:gap-3">
            {steps.map((s) => (
              <div key={s.place} className="flex flex-col items-center">
                <p className={`mb-3 text-center text-xs font-bold uppercase leading-tight md:text-sm ${s.place === 1 ? "text-[#FBFF00]" : "text-white/85"}`}>{s.place === 1 ? <span className="campaign-display block text-4xl md:text-6xl">{s.prize}</span> : s.prize.replace(" Mitgliedschaft", "")}</p>
                <div className={`flex w-full items-start justify-center pt-3 ${s.h} ${s.bar}`}><span className={`campaign-display text-5xl md:text-7xl ${s.text}`}>{s.place}</span></div>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs text-white/55">Platz 2 und 3: 3 Monate Mitgliedschaft. Wer schon Mitglied ist, trainiert 3 Monate beitragsfrei.</p>
        </div>
      </div>
    </div>
  );
}
