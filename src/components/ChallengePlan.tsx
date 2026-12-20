/* Six Week Challenge: persönlicher Ernährungsplan im Hub (/api/challenge/plan, Boris 19.12.2026). Nur mit persönlichem Zugang.
   Solange der Coach nichts freigegeben hat, steht hier ein Platzhalter mit dem, was noch fehlt. Danach: Tagesziele (Kalorien, Eiweiß, Fett,
   Kohlenhydrate) und der Wochenplan von Montag bis Sonntag, heute zuerst. Die Zahlen kommen nur vom Server. */
import { useEffect, useState } from "react";
import { Check, Clock, Loader2 } from "lucide-react";

type Day = { day: string; meals: { slot: string; text: string }[] };
type Plan = { kcal: number; proteinG: number; fatG: number; carbsG: number; note: string; days: Day[] };
type View = { ready: boolean; note: string; profile?: boolean; scan?: boolean; plan?: Plan };
const nf = (n: number) => n.toLocaleString("de-DE");
/* Montag = 0, in Berliner Zeit */
const todayIndex = () => { const d = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Berlin", weekday: "short" }).format(new Date()); return Math.max(0, ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(d)); };

function Macro({ title, grams, kcal, total }: { title: string; grams: number; kcal: number; total: number }) {
  const pct = total > 0 ? Math.round((kcal / total) * 100) : 0;
  return (
    <div className="bg-black p-4">
      <p className="campaign-mono text-[10px] uppercase tracking-[0.14em] text-white/55">{title}</p>
      <p className="campaign-display mt-1 text-4xl leading-none">{nf(grams)}<span className="ml-1 text-xl text-white/60">g</span></p>
      <div className="mt-3 h-2 bg-white/15" aria-hidden="true"><div className="h-2 bg-[#FBFF00]" style={{ width: `${Math.min(100, pct)}%` }} /></div>
      <p className="campaign-mono mt-2 text-xs text-white/60">{pct} % der Kalorien</p>
    </div>
  );
}

export default function ChallengePlan({ token }: { token: string }) {
  const [v, setV] = useState<View | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [locked, setLocked] = useState("");
  const [day, setDay] = useState(0);
  useEffect(() => {
    let off = false;
    setDay(todayIndex());
    fetch(`/api/challenge/plan?t=${encodeURIComponent(token)}`).then(async r => {
      /* 403: Platz auf /challenge/coach entfernt (netlify/functions/lib/store.ts challengeLocked), dann den Text vom Server zeigen */
      if (r.status === 403) { const j = await r.json().catch(() => null); if (!off) { setLocked(j?.error || "Dein Platz in der Six Week Challenge ist nicht mehr aktiv."); setState("error"); } return; }
      if (!r.ok) throw new Error("nicht erreichbar");
      const d = await r.json();
      if (!off) { setV(d); setState("ready"); }
    }).catch(() => { if (!off) setState("error"); });
    return () => { off = true; };
  }, [token]);
  if (state === "loading") return <p className="mt-6 inline-flex items-center gap-2 text-sm text-white/70"><Loader2 className="h-4 w-4 animate-spin" /> Lädt</p>;
  if (state === "error" || !v) return <p className="mt-6 text-sm text-white/70">{locked || "Dein Plan ist gerade nicht erreichbar. Versuch es später noch einmal."}</p>;
  if (!v.ready || !v.plan) {
    const steps: [boolean, string, string][] = [
      [!!v.profile, "Deine Angaben", v.profile ? "Sind bei uns angekommen." : "Trag sie oben bei Schritt 3 ein. Ohne sie können wir nicht planen."],
      [!!v.scan, "Dein Startscan", v.scan ? "Ist gemacht. Deine Werte liegen vor." : "Gewicht, Körperfett und Muskelmasse sind die Grundlage für deine Zahlen."],
      [false, "Dein Plan", "Dein Coach schreibt ihn nach dem Startscan. Du bekommst eine Mail, sobald er hier steht."],
    ];
    return (
      <div className="mt-6 border-l-4 border-[#FBFF00] bg-black p-5 md:p-7">
        <p className="campaign-mono text-[11px] uppercase tracking-[0.18em] text-[#FBFF00]">In Arbeit</p>
        <h3 className="campaign-display mt-2 text-3xl uppercase md:text-4xl">Deinen Plan bereiten wir nach deinem Startscan für dich vor.</h3>
        <p className="mt-3 text-base leading-relaxed text-white/85">Hier stehen dann deine Tagesziele für Kalorien, Eiweiß, Fett und Kohlenhydrate und dein Wochenplan von Montag bis Sonntag.</p>
        <ol className="mt-5 space-y-3">
          {steps.map(([ok, t, x]) => (
            <li key={t} className="flex items-start gap-3">
              <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center ${ok ? "bg-[#FBFF00] text-black" : "border border-white/30 text-white/60"}`}>{ok ? <Check className="h-4 w-4" /> : <Clock className="h-4 w-4" />}</span>
              <span><span className="block text-base font-bold text-white">{t}</span><span className="block text-sm leading-relaxed text-white/70">{x}</span></span>
            </li>
          ))}
        </ol>
        <div className="mt-6 grid grid-cols-2 gap-1 md:grid-cols-4" aria-hidden="true">
          {["Kalorien", "Eiweiß", "Fett", "Kohlenhydrate"].map(t => <div key={t} className="bg-[#2A3133] p-4"><p className="campaign-mono text-[10px] uppercase tracking-[0.14em] text-white/50">{t}</p><p className="campaign-display mt-1 text-4xl leading-none text-white/25">···</p></div>)}
        </div>
        <p className="mt-4 text-sm text-white/60">Bis dahin gelten die 6 Gewohnheiten weiter unten. Mit denen liegst du schon richtig.</p>
      </div>
    );
  }
  const p = v.plan, d = p.days[day] || p.days[0];
  return (
    <div className="mt-6">
      <div className="border-t-4 border-[#FBFF00] bg-black p-5 md:p-7">
        <p className="campaign-mono text-[11px] uppercase tracking-[0.18em] text-[#FBFF00]">Dein Tagesziel</p>
        <p className="campaign-display mt-1 text-7xl leading-none md:text-8xl">{nf(p.kcal)}<span className="ml-2 text-3xl text-white/60">kcal</span></p>
      </div>
      <div className="mt-1 grid grid-cols-3 gap-1">
        <Macro title="Eiweiß" grams={p.proteinG} kcal={p.proteinG * 4} total={p.kcal} />
        <Macro title="Fett" grams={p.fatG} kcal={p.fatG * 9} total={p.kcal} />
        <Macro title="Kohlenhydrate" grams={p.carbsG} kcal={p.carbsG * 4} total={p.kcal} />
      </div>
      {p.note && <p className="mt-4 whitespace-pre-line border-l-4 border-[#FBFF00] bg-black p-4 text-base leading-relaxed text-white/85"><span className="campaign-mono mb-1 block text-[11px] uppercase tracking-[0.16em] text-[#FBFF00]">Von deinem Coach</span>{p.note}</p>}
      <h3 className="campaign-display mt-10 text-4xl uppercase">Deine Woche</h3>
      <div className="mt-3 grid grid-cols-7 gap-1" role="tablist" aria-label="Wochentag">
        {p.days.map((x, i) => <button key={x.day} type="button" role="tab" aria-selected={i === day} aria-label={x.day} onClick={() => setDay(i)} className={`campaign-mono min-h-[48px] text-sm font-bold uppercase ${i === day ? "bg-[#FBFF00] text-black" : "bg-black text-white hover:text-[#FBFF00]"}`}>{x.day.slice(0, 2)}</button>)}
      </div>
      <div className="mt-1 bg-black p-5 md:p-7" role="tabpanel">
        <p className="campaign-display text-3xl uppercase">{d.day}</p>
        <dl className="mt-3">
          {d.meals.map((m, i) => <div key={i} className="border-t border-white/15 py-3 md:grid md:grid-cols-[160px_1fr] md:gap-6"><dt className="campaign-mono text-[11px] uppercase tracking-[0.16em] text-[#FBFF00]">{m.slot}</dt><dd className="mt-1 text-base leading-relaxed text-white/90 md:mt-0">{m.text}</dd></div>)}
        </dl>
      </div>
      <p className="mt-4 text-xs leading-relaxed text-white/50">{v.note}</p>
    </div>
  );
}
