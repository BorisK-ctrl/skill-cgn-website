/* Zeitstrahl der Six Week Challenge auf /challenge: Anmeldung (nur solange buchbar), Startscan, Woche 1 bis 6 mit je 2 Kästchen für die
   Kurse, zweiter Scan in Woche 6, Siegerehrung. Daten je Woche (Samstag bis Freitag) nur mit CHALLENGE.weekDatesConfirmed, sonst nur
   "Woche 1" bis "Woche 6". Die Erstattungsfristen der Garantie stehen bewusst nicht hier: Der Zeitstrahl endet mit dem Ziel.
   Am Handy und Tablet eine Liste mit kompakter Wochentafel, ab 1024 px ein Raster aus 8 Spalten. */
import { CHALLENGE as C, challengeWeeks } from "@/config/challenge";

const BOX = "inline-block h-3.5 w-3.5 shrink-0 border-[1.5px] border-[#FBFF00]";
const Boxes = ({ courses = 2, scan = false }: { courses?: number; scan?: boolean }) => (
  <span className="flex gap-1" aria-hidden="true">
    {Array.from({ length: courses }, (_, k) => <span key={k} className={BOX} />)}
    {scan && <span className={`${BOX} bg-[#FBFF00]`} />}
  </span>
);
const SR2 = <span className="sr-only">, bis zu 2 Kurse</span>;
const scan2Line = `Zweiter Scan ${C.scan2Long}`;
const STARTSCAN_TEXT = "30\u00a0Minuten im Studio. 3D\u00a0Körperscan, dein Ziel und dein Trainingsplan für 6\u00a0Wochen. App und Sensor richten wir mit dir ein.";
/* Spaltentitel am Rechner: "Siegerehrung" war in 30 px breiter als die Spalte (bei 1024 px über die Kante, ab 1366 px mit weichem
   Trennzeichen getrennt). Höchstens 28 px und eine etwas breitere letzte Spalte, dann passt das Wort auf jeder Breite in eine Zeile. */
const COL_TITLE = "campaign-display mt-3 text-[clamp(1.375rem,2.2vw,1.75rem)] uppercase leading-none";
const FINALE_TEXT = "Im Studio. Platz 1 bis 3 nach MOVEs.";

function Legend() {
  return (
    <div className="mt-6 space-y-3">
      <p className="campaign-mono flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#b0b8bc]">
        <span className="inline-flex items-center gap-2"><span className={BOX} aria-hidden="true" /> Kurs, höchstens 2 pro Woche und 1 pro Tag</span>
        <span className="inline-flex items-center gap-2"><span className={`${BOX} bg-[#FBFF00]`} aria-hidden="true" /> 3D Körperscan</span>
      </p>
      <p className="max-w-[42rem] text-[15px] leading-relaxed text-[#d4d9db] md:text-base">Dazu trainierst du an den Geräten im Studio. Den Herzfrequenzsensor bekommst du an der Theke. Jede Einheit, die die Mywellness App im Studio aufzeichnet, bringt MOVEs.</p>
    </div>
  );
}

export default function ChallengePlan({ open }: { open: boolean }) {
  const weeks = challengeWeeks();
  const dated = C.weekDatesConfirmed;
  const aria = "Ablauf der Six Week Challenge vom 28.12.2026 bis 13.02.2027";
  return (
    <div className="mt-10">
      {/* ── Handy und Tablet ── */}
      <div className="lg:hidden">
        <ol aria-label={aria} className="border-t border-[#3a4547]">
          {open && <li className="grid grid-cols-[112px_minmax(0,1fr)] gap-4 border-b border-[#3a4547] py-5">
            <p className="campaign-mono text-xs text-[#b0b8bc]">{`Bis ${C.signupShort}`}</p>
            <div><h3 className="campaign-display text-[26px] uppercase leading-none">Anmeldung</h3><p className="mt-2 text-[15px] leading-relaxed text-[#d4d9db]">Platz sichern. Danach melden wir uns für deinen Termin zum Startscan.</p></div>
          </li>}
          <li className="grid grid-cols-[112px_minmax(0,1fr)] gap-4 border-b border-[#3a4547] py-5">
            <p className="campaign-mono text-xs text-[#b0b8bc]">{C.scan1Long}</p>
            <div>
              <h3 className="campaign-display flex items-center gap-3 text-[26px] uppercase leading-none">Startscan <Boxes courses={0} scan /></h3>
              <p className="mt-2 text-[15px] leading-relaxed text-[#d4d9db]">{STARTSCAN_TEXT}</p>
            </div>
          </li>
          {weeks.map(w => (
            <li key={w.n} className="border-b border-[#3a4547] py-3">
              <div className="flex min-h-[24px] items-center gap-3">
                <h3 className="campaign-display shrink-0 text-2xl uppercase leading-none">{`Woche\u00a0${w.n}`}{SR2}</h3>
                {dated && <p className="campaign-mono min-w-0 text-xs text-[#b0b8bc]">{`${w.from} bis ${w.to}`}</p>}
                <span className="ml-auto"><Boxes scan={w.n === 6} /></span>
              </div>
              {w.n === 6 && <p className="campaign-mono mt-2 text-xs text-[#FBFF00]">{scan2Line}</p>}
            </li>
          ))}
          <li className="grid grid-cols-[112px_minmax(0,1fr)] gap-4 border-b border-[#3a4547] py-5">
            <p className="campaign-mono text-xs text-[#b0b8bc]">{C.finale}</p>
            <div><h3 className="campaign-display text-[26px] uppercase leading-none">Siegerehrung</h3><p className="mt-2 text-[15px] leading-relaxed text-[#d4d9db]">{FINALE_TEXT}</p></div>
          </li>
        </ol>
        <Legend />
      </div>

      {/* ── Rechner ab 1024 px: Raster aus 8 Spalten, Linien über gap-px. minmax(0, …), sonst drückten die Textspalten die Wochen zusammen ── */}
      <div className="hidden lg:block">
        {open && <p className="campaign-mono mb-4 text-xs text-[#b0b8bc]">{`Anmeldung bis ${C.signupShort} Danach melden wir uns für deinen Termin zum Startscan.`}</p>}
        <ol aria-label={aria} className="grid gap-px border border-[#3a4547] bg-[#3a4547] [grid-template-columns:minmax(0,1.4fr)_repeat(6,minmax(0,1fr))_minmax(0,1.3fr)]">
          <li className="bg-black p-4">
            <p className="campaign-mono text-xs text-[#b0b8bc]">{C.scan1Long}</p>
            <h3 className={COL_TITLE}>Startscan</h3>
            <div className="mt-3"><Boxes courses={0} scan /></div>
            <p className="mt-3 text-sm leading-relaxed text-[#d4d9db]">30&nbsp;Minuten. 3D&nbsp;Körperscan, Ziel, Trainingsplan, App und Sensor.</p>
          </li>
          {weeks.map(w => (
            <li key={w.n} className="bg-black p-4">
              <h3 className="campaign-display text-[clamp(1.375rem,2.1vw,1.75rem)] uppercase leading-none">{`Woche\u00a0${w.n}`}{SR2}</h3>
              {dated && <p className="campaign-mono mt-2 text-xs leading-snug text-[#b0b8bc]">{w.from}<br />{`bis ${w.to}`}</p>}
              <div className="mt-3"><Boxes scan={w.n === 6} /></div>
              <p className="campaign-mono mt-3 text-xs text-[#b0b8bc]">plus Geräte</p>
              {w.n === 6 && <p className="campaign-mono mt-2 text-xs leading-snug text-[#FBFF00]">{scan2Line}</p>}
            </li>
          ))}
          <li className="bg-black p-4">
            <p className="campaign-mono text-xs text-[#b0b8bc]">{C.finale}</p>
            <h3 className={COL_TITLE}>Siegerehrung</h3>
            <p className="mt-3 text-sm leading-relaxed text-[#d4d9db]">{FINALE_TEXT}</p>
          </li>
        </ol>
        <Legend />
      </div>
    </div>
  );
}
