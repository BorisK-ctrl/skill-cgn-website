/* Six Week Challenge: Ergebnisse der 3D Körperscans im persönlichen Hub (/api/challenge/ergebnis, Boris 19.12.2026).
   Nur mit persönlichem Zugang. Erst die Einwilligung (Gesundheitsdaten), dann die Werte: je Messgröße Start, Halbzeit, Schluss als Balken
   mit der Veränderung zum Start. Die Zahlen kommen nur vom Server, die Seite rechnet nichts dazu. */
import { useEffect, useState } from "react";
import { Check, Loader2, TrendingDown, TrendingUp, Minus } from "lucide-react";

type Scan = { kind: "start" | "mid" | "end"; day: string; weightKg?: number; fatPct?: number; muscleKg?: number; waistCm?: number };
type Summary = { fatChange?: number; muscleChange?: number; weightChange?: number; final: boolean; goalReached: boolean | null } | null;
type View = { consent: boolean; consentText: string; scans: Scan[]; summary: Summary };
const LABEL = { start: "Start", mid: "Halbzeit", end: "Schluss" } as const;
const ORDER = ["start", "mid", "end"] as const;
const de = (n: number, digits = 1) => n.toLocaleString("de-DE", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const dayDe = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.`;
const METRICS = [
  { key: "fatPct", title: "Körperfett", unit: "%", good: "down" },
  { key: "muscleKg", title: "Muskelmasse", unit: "kg", good: "up" },
  { key: "weightKg", title: "Gewicht", unit: "kg", good: "none" },
  { key: "waistCm", title: "Taille", unit: "cm", good: "down" },
] as const;

function Metric({ m, scans }: { m: (typeof METRICS)[number]; scans: Scan[] }) {
  const pts = ORDER.map(k => scans.find(s => s.kind === k)).map(s => (s ? (s[m.key] as number | undefined) : undefined));
  const have = pts.filter((v): v is number => v !== undefined);
  if (!have.length) return null;
  const min = Math.min(...have), max = Math.max(...have), span = Math.max(max - min, max * 0.04);
  const first = pts[0], last = [...pts].reverse().find((v, i) => v !== undefined && pts.length - 1 - i > 0);
  const change = first !== undefined && last !== undefined ? Math.round((last - first) * 10) / 10 : null;
  const better = change === null || change === 0 || m.good === "none" ? null : (m.good === "down" ? change < 0 : change > 0);
  const Icon = change === null || change === 0 ? Minus : change < 0 ? TrendingDown : TrendingUp;
  return (
    <div className="border-t-4 border-[#FBFF00] bg-black p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h4 className="campaign-display text-2xl uppercase">{m.title}</h4>
        {change !== null && <span className={`campaign-mono inline-flex items-center gap-1 text-sm ${better === true ? "text-[#FBFF00]" : "text-white/70"}`}><Icon className="h-4 w-4" />{change > 0 ? "+" : ""}{de(change)} {m.unit === "%" ? "Punkte" : m.unit}</span>}
      </div>
      <div className="mt-4 grid grid-cols-3 items-end gap-2" aria-hidden="true">
        {pts.map((v, i) => (
          <div key={ORDER[i]} className="flex h-28 flex-col justify-end">
            {v !== undefined ? <div className={i === 0 ? "bg-white/25" : "bg-[#FBFF00]"} style={{ height: `${Math.round(35 + ((v - min) / span) * 65)}%` }} /> : <div className="h-px bg-white/15" />}
          </div>
        ))}
      </div>
      <dl className="mt-2 grid grid-cols-3 gap-2 text-center">
        {pts.map((v, i) => (
          <div key={ORDER[i]}>
            <dd className="campaign-mono text-base text-white">{v !== undefined ? `${de(v)} ${m.unit}` : "offen"}</dd>
            <dt className="campaign-mono text-[10px] uppercase tracking-[0.14em] text-white/50">{LABEL[ORDER[i]]}</dt>
          </div>
        ))}
      </dl>
    </div>
  );
}

export default function ChallengeResults({ token }: { token: string }) {
  const [v, setV] = useState<View | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [locked, setLocked] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  useEffect(() => {
    let off = false;
    fetch(`/api/challenge/ergebnis?t=${encodeURIComponent(token)}`).then(async r => {
      /* 403: Platz auf /challenge/coach entfernt (netlify/functions/lib/store.ts challengeLocked), dann den Text vom Server zeigen */
      if (r.status === 403) { const j = await r.json().catch(() => null); if (!off) { setLocked(j?.error || "Dein Platz in der Six Week Challenge ist nicht mehr aktiv."); setState("error"); } return; }
      if (!r.ok) throw new Error("nicht erreichbar");
      const d = await r.json();
      if (!off) { setV(d); setState("ready"); }
    }).catch(() => { if (!off) setState("error"); });
    return () => { off = true; };
  }, [token]);
  const post = async (body: Record<string, unknown>) => {
    setBusy(true); setNote("");
    try {
      const r = await fetch("/api/challenge/ergebnis", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ t: token, ...body }) });
      const d = await r.json().catch(() => null);
      if (r.ok && d?.ok) setV(d); else setNote(d?.error || "Das hat gerade nicht geklappt. Bitte später noch einmal.");
    } catch { setNote("Das hat gerade nicht geklappt. Bitte später noch einmal."); }
    setBusy(false);
  };
  if (state === "loading") return <p className="mt-6 inline-flex items-center gap-2 text-sm text-white/70"><Loader2 className="h-4 w-4 animate-spin" /> Lädt</p>;
  if (state === "error" || !v) return <p className="mt-6 text-sm text-white/70">{locked || "Deine Ergebnisse sind gerade nicht erreichbar. Versuch es später noch einmal."}</p>;
  if (!v.consent) return (
    <div className="mt-6 border-l-4 border-[#FBFF00] bg-black p-5">
      <p className="text-base leading-relaxed text-white/85">Nach jedem Scan siehst du hier deine Werte als Grafik: Körperfett, Muskelmasse und Gewicht, vom Start bis zum Schluss. Dafür brauchen wir einmal dein Okay.</p>
      <label className="mt-4 flex cursor-pointer items-start gap-3 text-sm leading-relaxed text-white/85">
        <input type="checkbox" checked={agree} onChange={e => setAgree(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-[#FBFF00]" />
        <span>{v.consentText}</span>
      </label>
      <button type="button" disabled={!agree || busy} onClick={() => post({ consent: true })} className="mt-4 inline-flex min-h-12 items-center gap-2 bg-[#FBFF00] px-5 text-sm font-black uppercase tracking-[0.12em] text-black disabled:opacity-50">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Ergebnisse im Hub anzeigen</button>
      {note && <p className="mt-3 text-sm text-white/85">{note}</p>}
    </div>
  );
  const s = v.summary;
  return (
    <div className="mt-6">
      {v.scans.length === 0 ? (
        <p className="border-l-4 border-[#FBFF00] bg-black p-5 text-base leading-relaxed text-white/85">Dein Okay ist gespeichert. Nach deinem Startscan erscheinen deine Werte hier, meist noch am selben Tag.</p>
      ) : (
        <>
          <p className="campaign-mono text-xs uppercase tracking-[0.14em] text-white/60">{v.scans.map(x => `${LABEL[x.kind]} ${dayDe(x.day)}`).join(" · ")}</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">{METRICS.map(m => <Metric key={m.key} m={m} scans={v.scans} />)}</div>
          {s?.final && s.goalReached === true && <p className="mt-4 bg-[#FBFF00] p-5 text-base font-bold leading-relaxed text-black">Ziel erreicht. Du hast mindestens 1 Prozentpunkt Körperfett verloren oder 1 kg Muskelmasse aufgebaut.</p>}
          {s?.final && s.goalReached === false && <p className="mt-4 border border-white/25 p-5 text-base leading-relaxed text-white/85">Zwischen Start und Schluss liegt weniger als 1 Prozentpunkt Körperfett und weniger als 1 kg Muskelmasse. Wenn du die Bedingungen der Garantie erfüllt hast, melde dich bei uns. Wir prüfen das mit dir.</p>}
          {s && !s.final && <p className="mt-4 text-sm leading-relaxed text-white/70">Zwischenstand zur Halbzeit. Was zählt, ist der Vergleich von Start und Schluss.</p>}
        </>
      )}
      <p className="mt-5 text-xs leading-relaxed text-white/55">Die Werte stammen aus deinem 3D Körperscan bei SKILL CGN. Sie ersetzen keine ärztliche Untersuchung. <button type="button" disabled={busy} onClick={() => { if (window.confirm("Einwilligung widerrufen und alle Ergebnisse im Hub löschen?")) post({ remove: true }); }} className="underline">Einwilligung widerrufen und Ergebnisse löschen</button></p>
      {note && <p className="mt-3 text-sm text-white/85">{note}</p>}
    </div>
  );
}
