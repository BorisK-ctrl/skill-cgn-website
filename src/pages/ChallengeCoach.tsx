/* /challenge/coach: Oberfläche der Coaches für die Ernährungspläne der Six Week Challenge (Boris 19.12.2026). Nicht verlinkt, noindex.
   Zugang über einen Link, den die Seite nur an die Team-Adresse schickt (/api/challenge/coach, action link). Der Link steht nie in der
   Adresse (src/lib/cleanAddress.ts), die Seite liest ihn mit linkValue. Ablauf: Teilnehmer wählen, Angaben und Scanwerte lesen, Zielwerte
   setzen (Vorschlag als Rechenhilfe), Vorlage laden und anpassen, als Entwurf speichern oder freigeben. Erst die Freigabe zeigt den Plan im Hub.
   Termine, Runden und Fristen in Hinweisen kommen aus WAVES (src/config/challenge.ts, challengeOffer.ts coachAddHint), nie ein festes Datum. */
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Check, Copy, Loader2, Mail, Send, TriangleAlert } from "lucide-react";
import { usePageMeta } from "@/lib/meta";
import { linkValue } from "@/lib/urlSecrets";
import { TEMPLATE_NAMES, templateFor, buildTemplate } from "@/config/challengePlanTemplates";
import { WAVES, wave as waveOf } from "@/config/challenge";
import { coachAddHint } from "@/config/challengeOffer";

type Person = { who: string; name: string; wave?: number; via?: string; profile: boolean; medical: boolean; scan: boolean; plan: "none" | "draft" | "released" };
type Hold = { hid: string; kind: "doppelkauf" | "offen" | "pruefung"; name: string; at: string; wave?: number };
const HOLD = { doppelkauf: "Weiterer Kauf mit derselben E-Mail", offen: "Zahlung noch offen", pruefung: "Online-Vertrag zur Prüfung" } as const;
/* Ende des Angebots über 12 Monate: Anmeldeschluss der letzten Welle ohne Wochentag (src/config/challenge.ts WAVES), nie ein festes Datum */
const OFFER_UNTIL = WAVES[WAVES.length - 1].signupUntil.replace(/^\S+\s+/, "");
const dayTime = (iso: string) => new Date(iso).toLocaleString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });
type Profile = { goal: string; diet: string; avoid: string[]; intolerances: string; dislikes: string; meals: string; cooking: string; work: string; tracking: string; medical: boolean; notes: string };
type Targets = { kcal: number; proteinG: number; fatG: number; carbsG: number };
type Detail = { who: string; name: string; days: string[]; slots: string[]; profile: Profile | null; scan: { day: string; weightKg?: number; fatPct?: number; muscleKg?: number } | null;
  suggestion: (Targets & { basis: string }) | null; plan: (Targets & { status: "draft" | "released"; days: string[][]; note: string; medicalCleared: boolean; updatedAt: string }) | null };
type Draft = { kcal: string; proteinG: string; fatG: string; carbsG: string; days: string[][]; note: string };
const EMPTY_DAYS = () => Array.from({ length: 7 }, () => ["", "", "", "", ""]);
const de = (n: number) => n.toLocaleString("de-DE", { maximumFractionDigits: 1 });
const STATE = { none: "Offen", draft: "Entwurf", released: "Freigegeben" } as const;
const field = "w-full border border-white/25 bg-black px-3 py-3 text-base text-white placeholder:text-white/35 focus:border-[#FBFF00] focus:outline-none";
const label = "campaign-mono text-[11px] uppercase tracking-[0.16em] text-[#FBFF00]";
const btnY = "inline-flex min-h-12 items-center justify-center gap-2 bg-[#FBFF00] px-5 text-sm font-black uppercase tracking-[0.12em] text-black disabled:opacity-50";
const btnO = "inline-flex min-h-12 items-center justify-center gap-2 border border-white/40 px-5 text-sm font-black uppercase tracking-[0.12em] text-white hover:border-[#FBFF00] disabled:opacity-50";

async function api(body: Record<string, unknown>) {
  const r = await fetch("/api/challenge/coach", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => null);
  return { ok: r.ok && !!d?.ok, status: r.status, d };
}

function Row({ k, v, warn }: { k: string; v: string; warn?: boolean }) {
  return <div className="border-t border-white/15 py-2 md:grid md:grid-cols-[190px_1fr] md:gap-4"><dt className="campaign-mono text-[11px] uppercase tracking-[0.14em] text-white/55">{k}</dt><dd className={`text-base ${warn ? "font-bold text-[#FBFF00]" : "text-white/90"}`}>{v}</dd></div>;
}

function Editor({ token, who, onBack }: { token: string; who: string; onBack: (note?: string) => void }) {
  const [d, setD] = useState<Detail | null>(null);
  const [f, setF] = useState<Draft>({ kcal: "", proteinG: "", fatG: "", carbsG: "", days: EMPTY_DAYS(), note: "" });
  const [day, setDay] = useState(0);
  const [tpl, setTpl] = useState("Alles");
  const [cleared, setCleared] = useState(false);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const load = (x: Detail) => {
    setD(x); setCleared(!!x.plan?.medicalCleared); setTpl(templateFor(x.profile?.diet || ""));
    if (x.plan) setF({ kcal: String(x.plan.kcal), proteinG: String(x.plan.proteinG), fatG: String(x.plan.fatG), carbsG: String(x.plan.carbsG), days: x.days.map((_, i) => x.slots.map((_, s) => x.plan!.days[i]?.[s] || "")), note: x.plan.note });
  };
  useEffect(() => { let off = false; api({ t: token, action: "get", who }).then(r => { if (off) return; if (r.ok) load(r.d); else setNote(r.d?.error || "Laden hat nicht geklappt."); }); return () => { off = true; }; }, [token, who]);
  const sum = useMemo(() => (Number(f.proteinG) || 0) * 4 + (Number(f.fatG) || 0) * 9 + (Number(f.carbsG) || 0) * 4, [f.proteinG, f.fatG, f.carbsG]);
  if (!d) return <p className="mt-8 inline-flex items-center gap-2 text-sm text-white/70">{note || <><Loader2 className="h-4 w-4 animate-spin" /> Lädt</>}</p>;
  const diff = sum - (Number(f.kcal) || 0), off = !!f.kcal && Math.abs(diff) > 100;
  const hasMeals = f.days.some(x => x.some(Boolean));
  const setMeal = (s: number, v: string) => setF(p => ({ ...p, days: p.days.map((x, i) => (i === day ? x.map((y, j) => (j === s ? v : y)) : x)) }));
  const save = async (release: boolean) => {
    setBusy(release ? "release" : "draft"); setNote("");
    const r = await api({ t: token, action: "save", who, release, medicalCleared: cleared, plan: { kcal: Number(f.kcal), proteinG: Number(f.proteinG), fatG: Number(f.fatG), carbsG: Number(f.carbsG), days: f.days, note: f.note } });
    if (r.ok) { load(r.d); setNote(release ? (r.d.mailed ? "Freigegeben. Der Teilnehmer hat eine Mail bekommen und sieht den Plan im Hub." : "Freigegeben. Der Plan steht im Hub.") : "Entwurf gespeichert. Der Teilnehmer sieht ihn noch nicht."); }
    else setNote(r.d?.error || "Speichern hat nicht geklappt.");
    setBusy("");
  };
  const p = d.profile;
  return (
    <div className="mt-6">
      <button type="button" onClick={() => onBack()} className="inline-flex items-center gap-2 text-sm font-bold text-[#FBFF00]"><ArrowLeft className="h-4 w-4" /> Alle Teilnehmer</button>
      <h2 className="campaign-display mt-3 text-5xl uppercase md:text-6xl">{d.name}</h2>
      <p className="campaign-mono mt-1 text-xs uppercase tracking-[0.16em] text-white/60">Plan: {STATE[d.plan?.status || "none"]}</p>

      {p?.medical && <p className="mt-5 flex items-start gap-3 border-2 border-[#FBFF00] bg-black p-4 text-base font-bold leading-relaxed text-white"><TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#FBFF00]" /> Erkrankung, Medikamente oder Schwangerschaft angegeben. Keine Zielwerte ohne Rücksprache. Im Startscan klären und ärztliche Abklärung empfehlen.</p>}

      <section className="mt-6 bg-[#2A3133] p-5">
        <h3 className="campaign-display text-3xl uppercase">Angaben</h3>
        {p ? (
          <dl className="mt-3">
            <Row k="Ziel" v={p.goal} /><Row k="Ernährungsweise" v={p.diet} /><Row k="Mahlzeiten am Tag" v={p.meals} />
            <Row k="Verträgt nicht" v={[...p.avoid, p.intolerances].filter(Boolean).join(", ") || "nichts genannt"} warn={p.avoid.length > 0 || !!p.intolerances} />
            <Row k="Isst nicht gern" v={p.dislikes || "nichts genannt"} /><Row k="Kochen" v={p.cooking || "keine Angabe"} /><Row k="Alltag" v={p.work || "keine Angabe"} /><Row k="Tracking" v={p.tracking || "keine Angabe"} />
            <Row k="Anmerkung" v={p.notes || "keine"} />
          </dl>
        ) : <p className="mt-3 text-base text-white/80">Noch keine Angaben im Hub. Erinnere den Teilnehmer an Schritt 3, sonst planst du blind.</p>}
        <h3 className="campaign-display mt-6 text-3xl uppercase">Startscan</h3>
        {d.scan ? <dl className="mt-3"><Row k="Gewicht" v={d.scan.weightKg !== undefined ? `${de(d.scan.weightKg)} kg` : "fehlt"} /><Row k="Körperfett" v={d.scan.fatPct !== undefined ? `${de(d.scan.fatPct)} %` : "fehlt"} /><Row k="Muskelmasse" v={d.scan.muscleKg !== undefined ? `${de(d.scan.muscleKg)} kg` : "fehlt"} /></dl>
          : <p className="mt-3 text-base text-white/80">Noch keine Werte im System. Nimm Gewicht und Körperfett aus dem Scanbericht und trag die Zielwerte selbst ein.</p>}
      </section>

      <section className="mt-6">
        <h3 className="campaign-display text-3xl uppercase">Tagesziele</h3>
        {d.suggestion && (
          <div className="mt-3 border-l-4 border-[#FBFF00] bg-black p-4">
            <p className="text-base text-white/90">Vorschlag: <strong>{d.suggestion.kcal} kcal</strong>, {d.suggestion.proteinG} g Eiweiß, {d.suggestion.fatG} g Fett, {d.suggestion.carbsG} g Kohlenhydrate.</p>
            <p className="mt-1 text-sm text-white/60">{d.suggestion.basis} Rechenhilfe, du entscheidest.</p>
            <button type="button" onClick={() => setF(x => ({ ...x, kcal: String(d.suggestion!.kcal), proteinG: String(d.suggestion!.proteinG), fatG: String(d.suggestion!.fatG), carbsG: String(d.suggestion!.carbsG) }))} className={`${btnO} mt-3`}>Vorschlag übernehmen</button>
          </div>
        )}
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          {([["kcal", "Kalorien (kcal)"], ["proteinG", "Eiweiß (g)"], ["fatG", "Fett (g)"], ["carbsG", "Kohlenhydrate (g)"]] as const).map(([k, t]) => (
            <label key={k} className="block"><span className={label}>{t}</span><input type="number" inputMode="numeric" min={0} value={f[k]} onChange={e => setF(x => ({ ...x, [k]: e.target.value }))} className={`${field} mt-2`} /></label>
          ))}
        </div>
        <p className={`campaign-mono mt-3 text-sm ${off ? "text-[#FBFF00]" : "text-white/60"}`}>Makros ergeben {sum} kcal{f.kcal ? `, ${diff === 0 ? "passt genau" : `${diff > 0 ? "+" : ""}${diff} zum Tagesziel`}` : ""}.{off ? " Mehr als 100 kcal Abweichung, bitte anpassen." : ""}</p>
      </section>

      <section className="mt-8">
        <h3 className="campaign-display text-3xl uppercase">Wochenplan</h3>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="block"><span className={label}>Vorlage</span><select value={tpl} onChange={e => setTpl(e.target.value)} className={`${field} mt-2 min-w-[180px]`}>{TEMPLATE_NAMES.map(n => <option key={n}>{n}</option>)}</select></label>
          <button type="button" onClick={() => { if (!hasMeals || window.confirm("Die Vorlage ersetzt alle Mahlzeiten dieser Woche. Fortfahren?")) setF(x => ({ ...x, days: buildTemplate(tpl, p?.meals || "") })); }} className={btnO}>Vorlage laden</button>
          <button type="button" onClick={() => setF(x => ({ ...x, days: x.days.map(() => [...x.days[day]]) }))} className={btnO}><Copy className="h-4 w-4" /> {d.days[day]} auf alle Tage</button>
        </div>
        <p className="mt-2 text-sm text-white/60">Die Vorlage ist ein Startpunkt. Prüfe jede Zeile gegen "Verträgt nicht" und "Isst nicht gern". Leere Felder sieht der Teilnehmer nicht.</p>
        <div className="mt-4 grid grid-cols-7 gap-1" role="tablist" aria-label="Wochentag">
          {d.days.map((x, i) => <button key={x} type="button" role="tab" aria-selected={i === day} aria-label={x} onClick={() => setDay(i)} className={`campaign-mono min-h-[48px] text-sm font-bold uppercase ${i === day ? "bg-[#FBFF00] text-black" : "bg-[#2A3133] text-white"}`}>{x.slice(0, 2)}{f.days[i].some(Boolean) ? "" : " ·"}</button>)}
        </div>
        <div className="mt-1 bg-[#2A3133] p-5">
          <p className="campaign-display text-3xl uppercase">{d.days[day]}</p>
          {d.slots.map((s, i) => <label key={i} className="mt-4 block"><span className={label}>{s}</span><textarea rows={2} maxLength={240} value={f.days[day][i]} onChange={e => setMeal(i, e.target.value)} className={`${field} mt-2`} placeholder={i === 1 || i === 3 ? "leer lassen, wenn kein Snack" : ""} /></label>)}
        </div>
        <label className="mt-6 block"><span className={label}>Hinweis an den Teilnehmer</span><textarea rows={3} maxLength={600} value={f.note} onChange={e => setF(x => ({ ...x, note: e.target.value }))} className={`${field} mt-2`} placeholder="Zum Beispiel: An Trainingstagen die Beilage verdoppeln. Wasser 2,5 Liter." /></label>
      </section>

      {p?.medical && <label className="mt-6 flex cursor-pointer items-start gap-3 text-base text-white/90"><input type="checkbox" checked={cleared} onChange={e => setCleared(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-[#FBFF00]" /><span>Rücksprache mit dem Teilnehmer ist erfolgt. Die Zielwerte sind abgestimmt.</span></label>}
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" disabled={!!busy} onClick={() => save(false)} className={btnO}>{busy === "draft" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} {d.plan?.status === "released" ? "Änderung speichern" : "Entwurf speichern"}</button>
        {d.plan?.status !== "released" && <button type="button" disabled={!!busy} onClick={() => save(true)} className={btnY}>{busy === "release" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Freigeben und Teilnehmer benachrichtigen</button>}
      </div>
      {d.plan?.status === "released" && <p className="mt-3 text-sm text-white/60">Der Plan ist freigegeben. Jede gespeicherte Änderung steht sofort im Hub, ohne neue Mail.</p>}
      {note && <p className="mt-4 border-l-4 border-[#FBFF00] bg-black p-4 text-base text-white" role="status">{note}</p>}
      <RemovePerson token={token} who={who} name={d.name} onDone={onBack} />
    </div>
  );
}

/* Teilnehmer entfernen (Widerruf, Storno, Testkauf). Absichtlich umständlich, das lässt sich nicht rückgängig machen (Prüfung 20.12.2026):
   erst aufklappen, dann den Haken setzen, dann bestätigen. Abbrechen steht vorn, der Knopf zum Entfernen erscheint nie dort, wo vorher geklickt
   wurde, ein Doppelklick entfernt also nichts. Der Server sperrt den alten Link, löscht Angaben, Scanwerte, Plan und Platz und gleicht den
   Stripe-Link ab (netlify/functions/challenge-coach.mts, lib/challenge-seats.ts). Mywellness, Erstattung und einen gebuchten Startscan erledigt
   das Team selbst, ein gebuchter Startscan steht danach im Hinweis über der Liste. */
function RemovePerson({ token, who, name, onDone }: { token: string; who: string; name: string; onDone: (note?: string) => void }) {
  const [step, setStep] = useState<"idle" | "confirm" | "busy">("idle");
  const [sure, setSure] = useState(false);
  const [note, setNote] = useState("");
  const go = async () => {
    setStep("busy"); setNote("");
    try {
      const r = await api({ t: token, action: "remove", who });
      if (r.ok) { onDone(`${name} ist entfernt, der Platz ist wieder frei.${r.d.startscan ? ` Gebuchter Startscan am ${dayTime(r.d.startscan)} Uhr, bitte im Kalender absagen.` : ""}`); return; }
      setNote(r.d?.error || "Entfernen hat nicht geklappt."); setStep("confirm");
    } catch { setNote("Keine Verbindung. Bitte in der Liste prüfen, ob die Person noch da ist."); setStep("confirm"); }
  };
  return (
    <section className="mt-10 border-t border-white/15 pt-6">
      <h3 className="campaign-display text-3xl uppercase">Teilnehmer entfernen</h3>
      <p className="mt-2 text-sm leading-relaxed text-white/75">Nur bei Widerruf, Storno oder Testkauf. Löscht den Platz mit Angaben, Scanwerten und Ernährungsplan, das lässt sich nicht rückgängig machen. Der Platz geht danach wieder in den Verkauf, solange der Stripe-Link offen ist, und der Link in den Hub ist gesperrt. Danach bitte selbst die Person aus der Mywellness-Gruppe nehmen, eine Zahlung in Stripe erstatten und einen gebuchten Startscan im Kalender absagen.</p>
      {step === "idle" ? <button type="button" onClick={() => { setSure(false); setStep("confirm"); }} className={`${btnO} mt-4`}>Teilnehmer entfernen</button> : (
        <div className="mt-4 bg-[#2A3133] p-5">
          <p className="text-base text-white/90">Wirklich {name} entfernen?</p>
          <label className="mt-3 flex cursor-pointer items-start gap-3 text-base text-white/90"><input type="checkbox" checked={sure} onChange={e => setSure(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-[#FBFF00]" /><span>Widerruf, Storno oder Testkauf ist geklärt.</span></label>
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" onClick={() => { setStep("idle"); setNote(""); }} className={btnY}>Abbrechen</button>
            <button type="button" disabled={!sure || step === "busy"} onClick={go} className={btnO}>{step === "busy" && <Loader2 className="h-4 w-4 animate-spin" />} {name} entfernen</button>
          </div>
        </div>
      )}
      {note && <p className="mt-3 text-sm text-white/80" role="status">{note}</p>}
    </section>
  );
}

/* Vorbehaltene Plätze (weiterer Kauf mit derselben E-Mail, Zahlung noch offen, Online-Vertrag zur Prüfung): zählen zu den 20, bis das Team sie
   übernimmt oder freigibt (netlify/functions/challenge-coach.mts action confirm und release). Übernehmen: offene Zahlung nur, wenn Stripe sie
   bezahlt meldet, Prüfung nach dem Blick in Magicline. Gleiche Vorsicht wie beim Entfernen: erst die Frage, dann der Haken, dann bestätigen.
   An der Stelle des Knopfs steht danach nur Text, ein Doppelklick setzt also keinen Haken. Der Hinweis danach folgt der Antwort: note vom
   Server (etwa weiterer Kauf mit derselben E-Mail), mailed false, wenn die Bestätigung nicht rausging. Der Haken beim Freigeben einer Prüfung
   zwingt zu keiner falschen Aussage, auch ein echter Vertrag nach dem letzten Start wird so freigegeben. */
function HoldRow({ token, h, start, onDone }: { token: string; h: Hold; start: string; onDone: (note?: string) => void }) {
  const [mode, setMode] = useState<"" | "confirm" | "release">("");
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const canConfirm = h.kind !== "doppelkauf";
  const go = async () => {
    setBusy(true); setNote("");
    try {
      const r = await api({ t: token, action: mode, hid: h.hid });
      if (r.ok) { onDone(r.d.note || (mode === "confirm" ? (r.d.mailed === false ? "Eingetragen, aber die Mail ging nicht raus. Bitte den Link in den Hub selbst schicken." : `${h.name || "Die Person"} ist jetzt Teilnehmer, die Bestätigung ist unterwegs.`) : `Vorbehaltener Platz von ${h.name || "ohne Namen"} ist freigegeben.`)); return; }
      setNote(r.d?.error || "Das hat nicht geklappt.");
    } catch { setNote("Keine Verbindung. Bitte die Liste neu laden und prüfen."); }
    setBusy(false);
  };
  const question = mode === "confirm" ? (h.kind === "offen" ? `Zahlung von ${h.name || "ohne Namen"} übernehmen?` : `${h.name || "Ohne Namen"} als Teilnehmer eintragen?`) : `Platz von ${h.name || "ohne Namen"} freigeben?`;
  const tick = mode === "confirm" ? (h.kind === "offen" ? "In Stripe geprüft, die Zahlung ist da." : "In Magicline geprüft, der Vertrag ist echt.") : h.kind === "offen" ? "In Stripe geprüft, die Zahlung kommt nicht." : h.kind === "pruefung" ? "In Magicline geprüft. Der Vertrag ist nicht echt oder kann nicht mehr eingetragen werden." : "In Stripe erstattet oder anders geklärt.";
  return (
    <li className="bg-[#2A3133] px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-lg font-black uppercase tracking-wide text-white">{h.name || "Ohne Namen"}</span>
        <span className="campaign-mono text-[11px] uppercase tracking-[0.12em] text-[#FBFF00]">{HOLD[h.kind]}{start ? ` · Start ${start}` : ""} · {dayTime(h.at)}</span>
      </div>
      {!mode ? (
        <div className="mt-3 flex flex-wrap gap-3">
          {canConfirm && <button type="button" onClick={() => { setSure(false); setMode("confirm"); }} className={btnO}>{h.kind === "offen" ? "Zahlung übernehmen" : "Als Teilnehmer eintragen"}</button>}
          <button type="button" onClick={() => { setSure(false); setMode("release"); }} className={btnO}>Platz freigeben</button>
        </div>
      ) : (
        <div className="mt-3">
          <p className="text-base text-white/90">{question}</p>
          <label className="mt-3 inline-flex cursor-pointer items-start gap-3 text-base text-white/90"><input type="checkbox" checked={sure} onChange={e => setSure(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-[#FBFF00]" /><span>{tick}</span></label>
          <div className="mt-3 flex flex-wrap gap-3">
            <button type="button" onClick={() => { setMode(""); setNote(""); }} className={btnY}>Abbrechen</button>
            <button type="button" disabled={!sure || busy} onClick={go} className={btnO}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} {mode === "confirm" ? "Bestätigen" : "Platz freigeben"}</button>
          </div>
        </div>
      )}
      {note && <p className="mt-3 text-sm text-white/80" role="status">{note}</p>}
    </li>
  );
}

/* Teilnehmer über eine Mitgliedschaft mit 12 Monaten eintragen (Boris 20.12.2026). Legt den Platz ohne Stripe an und schickt die Bestätigung. */
function AddPerson({ token, tariffs, full, onDone }: { token: string; tariffs: string[]; full: boolean; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: "", email: "", phone: "", tariff: "" });
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const submit = async () => {
    setBusy(true); setNote("");
    const r = await api({ t: token, action: "add", ...f });
    setBusy(false);
    if (r.ok) { setNote(r.d.mailed ? `Eingetragen für den Start ${r.d.start || ""}. Die Bestätigung mit dem Link in den Hub ist verschickt. Platz ${r.d.taken} von ${r.d.seats}.` : "Eingetragen, aber die Mail ging nicht raus. Der Teilnehmer fordert den Link auf skill-studios.com/challenge/hub an."); setF({ name: "", email: "", phone: "", tariff: "" }); setSure(false); onDone(); }
    else setNote(r.d?.error || "Das hat nicht geklappt.");
  };
  if (!open) return <div className="mt-8"><button type="button" onClick={() => setOpen(true)} className={btnO}>Teilnehmer über Mitgliedschaft eintragen</button>{note && <p className="mt-3 border-l-4 border-[#FBFF00] bg-black p-4 text-base text-white" role="status">{note}</p>}</div>;
  return (
    <div className="mt-8 bg-[#2A3133] p-5">
      <h2 className="campaign-display text-3xl uppercase">Platz über Mitgliedschaft</h2>
      {/* Fristen und Runden aus WAVES (src/config/challengeOffer.ts coachAddHint), nie ein festes Datum */}
      <p className="mt-2 text-sm leading-relaxed text-white/70">{coachAddHint()}</p>
      {full ? <p className="mt-4 text-base font-bold text-[#FBFF00]">Alle Plätze sind vergeben.</p> : (
        <>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <label className="block"><span className={label}>Vor- und Nachname</span><input value={f.name} onChange={e => setF(x => ({ ...x, name: e.target.value }))} className={`${field} mt-2`} autoComplete="off" /></label>
            <label className="block"><span className={label}>E-Mail</span><input type="email" value={f.email} onChange={e => setF(x => ({ ...x, email: e.target.value }))} className={`${field} mt-2`} autoComplete="off" /></label>
            <label className="block"><span className={label}>Mobilnummer (optional)</span><input type="tel" value={f.phone} onChange={e => setF(x => ({ ...x, phone: e.target.value }))} className={`${field} mt-2`} autoComplete="off" /></label>
            <label className="block"><span className={label}>Tarif</span><select value={f.tariff} onChange={e => setF(x => ({ ...x, tariff: e.target.value }))} className={`${field} mt-2`}><option value="">Bitte wählen</option>{tariffs.map(t => <option key={t}>{t}</option>)}</select></label>
          </div>
          <label className="mt-4 flex cursor-pointer items-start gap-3 text-base text-white/90"><input type="checkbox" checked={sure} onChange={e => setSure(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-[#FBFF00]" /><span>Der Vertrag mit 12 Monaten ist bis {OFFER_UNTIL} abgeschlossen, in Magicline angelegt und unterschrieben.</span></label>
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" disabled={busy || !sure || !f.name || !f.email || !f.tariff} onClick={submit} className={btnY}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Eintragen und Bestätigung senden</button>
            <button type="button" onClick={() => setOpen(false)} className={btnO}>Schließen</button>
          </div>
        </>
      )}
      {note && <p className="mt-4 border-l-4 border-[#FBFF00] bg-black p-4 text-base text-white" role="status">{note}</p>}
    </div>
  );
}

export default function ChallengeCoach() {
  usePageMeta("Ernährungspläne, Six Week Challenge — SKILL CGN", "Interne Seite für Coaches.", "noindex,nofollow");
  const [token, setToken] = useState<string | undefined>(undefined);
  const [people, setPeople] = useState<Person[] | null>(null);
  const [holds, setHolds] = useState<Hold[]>([]);
  const [flash, setFlash] = useState("");
  const [meta, setMeta] = useState<{ seats: number; tariffs: string[]; waves: { id: number; short: string; range: string }[]; taken: Record<string, number> }>({ seats: 20, tariffs: [], waves: [], taken: {} });
  const [moving, setMoving] = useState("");
  const [moveNote, setMoveNote] = useState("");
  const move = (who: string, wave: number) => api({ t: token, action: "move", who, wave }).then(r => { setMoving(""); setMoveNote(r.ok ? (r.d.mailed ? "Verschoben. Der Teilnehmer hat eine Mail mit den neuen Terminen. Bitte in Mywellness in die andere Gruppe setzen." : "Verschoben, aber die Mail ging nicht raus. Bitte den Teilnehmer selbst informieren und in Mywellness umsetzen.") : r.d?.error || "Das hat nicht geklappt."); list(); });
  const [who, setWho] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "sent" | "error" | "denied">("idle");
  useEffect(() => { setToken(linkValue("t")); }, []);
  const list = () => { if (token) api({ t: token, action: "list" }).then(r => { if (r.ok) { setPeople(r.d.people); setHolds(r.d.holds || []); setMeta({ seats: r.d.seats || 20, tariffs: r.d.tariffs || [], waves: r.d.waves || [], taken: r.d.taken && typeof r.d.taken === "object" ? r.d.taken : {} }); } else setState(r.status === 401 ? "denied" : "error"); }); };
  const back = (note?: string) => { setWho(""); setFlash(note || ""); list(); window.scrollTo(0, 0); };
  useEffect(list, [token]);
  const ask = async () => { setState("busy"); const r = await api({ action: "link" }); setState(r.ok ? "sent" : "error"); };
  const open = people && state !== "denied";
  return (
    <div className="campaign-page">
      <section className="mx-auto max-w-[900px] px-5 pb-24 pt-14 md:px-10 md:pt-24">
        <p className="campaign-mono text-xs uppercase tracking-[0.18em] text-[#FBFF00]">Six Week Challenge · intern</p>
        <h1 className="campaign-display mt-3 text-[56px] uppercase leading-[0.88] md:text-[96px]">Ernährungspläne.</h1>
        {token === undefined ? null : !token || state === "denied" || (!people && state === "error") ? (
          <div className="mt-8 border-l-4 border-[#FBFF00] bg-[#2A3133] p-5">
            <p className="text-base leading-relaxed text-white/85">{state === "denied" ? "Dein Zugang ist abgelaufen." : "Diese Seite ist nur für das Team."} Der Zugang kommt per Mail an info@skill-studios.com. Öffne den Link aus der Mail auf diesem Gerät.</p>
            {state === "sent" ? <p className="mt-4 text-base font-bold text-[#FBFF00]">Unterwegs. Schau ins Postfach von info@skill-studios.com.</p>
              : <button type="button" disabled={state === "busy"} onClick={ask} className={`${btnY} mt-4`}>{state === "busy" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />} Zugang an info@ schicken</button>}
            {state === "error" && <p className="mt-3 text-sm text-white/80">Das hat gerade nicht geklappt. Versuch es später noch einmal.</p>}
          </div>
        ) : !open ? <p className="mt-8 inline-flex items-center gap-2 text-sm text-white/70"><Loader2 className="h-4 w-4 animate-spin" /> Lädt</p>
          : who ? <Editor token={token} who={who} onBack={back} />
          : (
            <div className="mt-8">
              {flash && <p className="mb-4 border-l-4 border-[#FBFF00] bg-black p-4 text-base text-white" role="status">{flash}</p>}
              <p className="text-base text-white/80">{meta.waves.length ? meta.waves.map(w => `Start ${w.short}: ${meta.taken[w.id] ?? people!.filter(x => (x.wave || 1) === w.id).length} von ${meta.seats}`).join(". ") + ". " : `${people!.length} von ${meta.seats} Plätzen vergeben. `}Davon {people!.filter(x => x.via && x.via !== "Kauf").length} über Mitgliedschaft{holds.length ? ` und ${holds.length} vorbehalten` : ""}. {people!.filter(x => x.plan === "released").length} Pläne freigegeben, {people!.filter(x => x.plan === "draft").length} im Entwurf.</p>
              <ul className="mt-4 space-y-1">
                {people!.map(x => (
                  <li key={x.who}>
                    <button type="button" onClick={() => { setWho(x.who); window.scrollTo(0, 0); }} className="flex w-full flex-wrap items-center justify-between gap-2 bg-[#2A3133] px-5 py-4 text-left hover:bg-black">
                      <span className="text-lg font-black uppercase tracking-wide text-white">{x.name}{x.medical && <TriangleAlert className="ml-2 inline h-4 w-4 text-[#FBFF00]" aria-label="Rücksprache nötig" />}</span>
                      <span className="campaign-mono flex flex-wrap gap-2 text-[11px] uppercase tracking-[0.12em]">
                        <span className="text-white">Start {meta.waves.find(w => w.id === (x.wave || 1))?.short || waveOf(x.wave).short}</span>
                        {x.via && x.via !== "Kauf" && <span className="text-[#FBFF00]">{x.via}</span>}
                        <span className={x.profile ? "text-white/70" : "text-white/35"}>Angaben {x.profile ? "da" : "fehlen"}</span>
                        <span className={x.scan ? "text-white/70" : "text-white/35"}>Scan {x.scan ? "da" : "fehlt"}</span>
                        <span className={x.plan === "released" ? "bg-[#FBFF00] px-2 text-black" : x.plan === "draft" ? "border border-[#FBFF00] px-2 text-[#FBFF00]" : "border border-white/30 px-2 text-white/60"}>{STATE[x.plan]}</span>
                      </span>
                    </button>
                    {meta.waves.filter(w => w.id !== (x.wave || 1)).map(w => (
                      <p key={w.id} className="bg-[#2A3133] px-5 pb-3 text-right text-xs text-white/60">
                        {moving === x.who + w.id
                          ? <><span className="mr-3">Nur mit Zustimmung des Teilnehmers. Hat er dem Wechsel in die Runde mit Start {w.short} zugestimmt? Er bekommt eine Mail.</span><button type="button" onClick={() => move(x.who, w.id)} className="mr-3 font-bold text-[#FBFF00] underline">Ja, verschieben</button><button type="button" onClick={() => setMoving("")} className="underline">Abbrechen</button></>
                          : <button type="button" onClick={() => { setMoveNote(""); setMoving(x.who + w.id); }} className="underline hover:text-white">In Start {w.short} verschieben</button>}
                      </p>
                    ))}
                  </li>
                ))}
              </ul>
              {moveNote && <p className="mt-3 border-l-4 border-[#FBFF00] bg-black px-4 py-3 text-sm text-white" role="status">{moveNote}</p>}
              {people!.length === 0 && <p className="mt-4 text-base text-white/70">Noch keine Teilnehmer.</p>}
              {holds.length > 0 && <>
                <h2 className="campaign-display mt-10 text-3xl uppercase">Vorbehaltene Plätze</h2>
                <p className="mt-2 text-sm leading-relaxed text-white/70">Bezahlt, noch offen oder zur Prüfung, aber noch ohne eigenen Teilnehmer. Sie zählen zu den Plätzen ihrer Runde, damit Stripe nicht zu viel verkauft. Nach der Klärung in Stripe oder Magicline hier übernehmen oder freigeben.</p>
                <ul className="mt-4 space-y-1">{holds.map(h => <HoldRow key={h.hid} token={token} h={h} start={meta.waves.find(w => w.id === (h.wave || 1))?.short || ""} onDone={back} />)}</ul>
              </>}
              <AddPerson token={token} tariffs={meta.tariffs} full={meta.waves.length ? meta.waves.every(w => (meta.taken[w.id] ?? 0) >= meta.seats) : people!.length >= meta.seats} onDone={list} />
            </div>
          )}
      </section>
    </div>
  );
}
