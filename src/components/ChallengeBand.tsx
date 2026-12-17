/* Das Zeichen der Six Week Challenge: ein Band aus 7 Feldern. Feld 1 der Startscan (gefülltes Kästchen), dann Woche 1 bis 6 mit je 2
   Kästchen für die Kurse (höchstens 2 pro Woche), in Woche 6 dazu der zweite Scan. Eine Quelle für den Hero von /challenge, den Teaser
   der Startseite, die Dankeseite und den Hub. Ohne eigene Fläche, damit es auf Schwarz und Anthrazit gleich aussieht. Daten aus
   src/config/challenge.ts. current (nur im Hub): die laufende Woche bekommt einen Rahmen wie eine gewählte Option. */
import { CHALLENGE as C } from "@/config/challenge";

const LINE = "border-[#3a4547]";
/* Kästchen 8 px unter 360 px, 10 px ab 360 px, 12 px ab 1024 px, Rand 1,5 px Gelb */
const BOX = "inline-block h-2 w-2 shrink-0 border-[1.5px] border-[#FBFF00] min-[360px]:h-2.5 min-[360px]:w-2.5 lg:h-3 lg:w-3";
const Box = ({ filled = false }: { filled?: boolean }) => <span className={`${BOX} ${filled ? "bg-[#FBFF00]" : ""}`} />;

export default function ChallengeBand({ current, className = "" }: { current?: number | null; className?: string }) {
  const fields: { label: string; course: number; scan: boolean }[] = [
    { label: "Scan", course: 0, scan: true },
    ...[1, 2, 3, 4, 5].map(n => ({ label: String(n), course: 2, scan: false })),
    { label: "6", course: 2, scan: true },
  ];
  const label = `6 Wochen vom ${C.range}. Startscan vor Woche 1, zweiter Scan in Woche 6, in jeder Woche bis zu 2 Kurse.${current ? ` Gerade läuft Woche ${current} von 6.` : ""}`;
  return (
    <figure className={`w-full max-w-[34rem] ${className}`} aria-label={label}>
      <div aria-hidden="true">
        {current ? <p className="campaign-mono mb-2 text-xs text-[#FBFF00]">{`Woche ${current} von 6`}</p> : null}
        <div className="campaign-mono mb-2 flex justify-between text-xs">
          <span><span className="uppercase tracking-[0.08em] text-[#b0b8bc]">Start</span> <span className="text-white">{C.startShort}</span></span>
          <span><span className="uppercase tracking-[0.08em] text-[#b0b8bc]">Ende</span> <span className="text-white">{C.endShort}</span></span>
        </div>
        <div className={`grid grid-cols-7 border-l border-t ${LINE}`}>
          {fields.map((f, i) => (
            <div key={f.label} className={`relative flex flex-col items-center border-b border-r ${LINE} px-0.5 pb-[7px] pt-1.5 ${current && i === current ? "z-10 outline outline-2 -outline-offset-1 outline-[#FBFF00]" : ""}`}>
              <span className="campaign-mono text-xs leading-none text-white">{f.label}</span>
              <span className="mt-1.5 flex gap-[3px]">
                {Array.from({ length: f.course }, (_, k) => <Box key={k} />)}
                {f.scan && <Box filled />}
              </span>
            </div>
          ))}
        </div>
        <p className="campaign-mono mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#b0b8bc]">
          <span className="inline-flex items-center gap-1.5"><Box /> Kurs</span>
          <span className="inline-flex items-center gap-1.5"><Box filled /> 3D Körperscan</span>
        </p>
      </div>
    </figure>
  );
}
