/*
 * Six Week Challenge: die drei Schritte bis zum Start (Boris 18.12.2026), gleich auf Dankeseite, in der Mail und im Hub. Nur das Formular
 * für den Ernährungsplan steht nie auf der Dankeseite, denn die misst den Kauf (Boris 21.12.2026): formInHub zeigt in Schritt 3 statt des
 * Formulars einen Link in den werbefreien Hub (Sprungmarke angaben), den Zugang gibt src/pages/ChallengeDanke.tsx mit handOver mit.
 * 1. App laden und Profil ausfüllen (Größe, Gewicht, Ziel stehen dann in Mywellness, wir fragen sie nicht doppelt ab).
 * 2. Startscan selbst buchen: 30 Minuten, im Fenster der eigenen Welle (28.12. bis 02.01. oder 11.01. bis 16.01.), live aus den Google-Kalendern (OnboardingBooking, Art startscan).
 * 3. Angaben für den Ernährungsplan (/api/challenge/profil): Gesundheitsdaten, nur mit ausdrücklicher Einwilligung, nur im werbefreien Hub.
 * token = persönlicher Zugang aus der Bestätigungsmail oder von /api/challenge/zugang. Ohne Zugang zeigt die Komponente die Schritte mit dem
 * Hinweis auf die Mail und den Weg über WhatsApp.
 */
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, Loader2, MessageCircle, Smartphone } from "lucide-react";
import OnboardingBooking from "@/components/OnboardingBooking";
import { TECHNOGYM_APP, WHATSAPP } from "@/lib/magicline";
import type { Wave } from "@/config/challenge";

interface Options { goal: string[]; diet: string[]; avoid: string[]; meals: string[]; cooking: string[]; work: string[]; tracking: string[] }
interface Profile { goal: string; diet: string; avoid: string[]; intolerances: string; dislikes: string; meals: string; cooking: string; work: string; tracking: string; medical: boolean; notes: string }
const EMPTY: Profile = { goal: "", diet: "", avoid: [], intolerances: "", dislikes: "", meals: "", cooking: "", work: "", tracking: "", medical: false, notes: "" };
const waText = "Hallo SKILL Team, ich bin bei der Six Week Challenge dabei und möchte meinen Startscan ausmachen.";
const num = "campaign-display flex h-12 w-12 shrink-0 items-center justify-center bg-[#FBFF00] text-3xl text-black";
const done = "campaign-display flex h-12 w-12 shrink-0 items-center justify-center border-2 border-[#FBFF00] text-[#FBFF00]";
const field = "mt-2 w-full border border-white/25 bg-black px-3 py-3 text-base text-white placeholder:text-white/40 focus:border-[#FBFF00] focus:outline-none";
const chip = (on: boolean) => `min-h-[44px] border px-3 py-2 text-sm font-bold transition-colors ${on ? "border-[#FBFF00] bg-[#FBFF00] text-black" : "border-white/30 text-white hover:border-[#FBFF00]"}`;
const legend = "campaign-mono text-[11px] uppercase tracking-[0.16em] text-[#FBFF00]";

function Choice({ name, label, options, value, onChange, required }: { name: string; label: string; options: string[]; value: string; onChange: (v: string) => void; required?: boolean }) {
  return (
    <fieldset className="mt-6">
      <legend className={legend}>{label}{required ? " *" : ""}</legend>
      <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label={label}>
        {options.map(o => <button key={o} type="button" role="radio" aria-checked={value === o} name={name} onClick={() => onChange(value === o && !required ? "" : o)} className={chip(value === o)}>{o}</button>)}
      </div>
    </fieldset>
  );
}

function NutritionForm({ token, onSaved }: { token: string; onSaved: (saved: boolean) => void }) {
  const [phase, setPhase] = useState<"loading" | "form" | "saved" | "error">("loading");
  const [opt, setOpt] = useState<Options | null>(null);
  const [consentText, setConsentText] = useState("");
  const [p, setP] = useState<Profile>(EMPTY);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => { setP(x => ({ ...x, [k]: v })); setNote(""); };

  useEffect(() => {
    let stop = false;
    fetch(`/api/challenge/profil?t=${encodeURIComponent(token)}`).then(async r => {
      const j = await r.json().catch(() => ({}));
      if (stop) return;
      if (!r.ok || !j.options) { setPhase("error"); return; }
      setOpt(j.options); setConsentText(j.consentText || "");
      if (j.profile) { setP({ ...EMPTY, ...j.profile }); setPhase("saved"); onSaved(true); } else setPhase("form");
    }).catch(() => { if (!stop) setPhase("error"); });
    return () => { stop = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!p.goal || !p.diet || !p.meals) { setNote("Bitte Ziel, Ernährungsweise und Mahlzeiten pro Tag auswählen."); return; }
    if (!consent) { setNote("Bitte bestätige die Einwilligung, sonst dürfen wir die Angaben nicht speichern."); return; }
    setBusy(true); setNote("");
    try {
      const r = await fetch("/api/challenge/profil", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ t: token, ...p, consent: true }) });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.ok) { setPhase("saved"); onSaved(true); } else setNote(j.error || "Speichern hat nicht geklappt. Bitte noch einmal versuchen.");
    } catch { setNote("Keine Verbindung. Bitte noch einmal versuchen."); }
    setBusy(false);
  };
  const remove = async () => {
    setBusy(true);
    try { await fetch("/api/challenge/profil", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ t: token, remove: true }) }); setP(EMPTY); setConsent(false); setPhase("form"); onSaved(false); } catch { setNote("Keine Verbindung. Bitte noch einmal versuchen."); }
    setBusy(false);
  };

  if (phase === "loading") return <p className="mt-4 flex items-center gap-2 text-sm text-white/70"><Loader2 className="h-4 w-4 animate-spin" /> Lädt</p>;
  if (phase === "error" || !opt) return <p className="mt-4 text-sm text-white/80">Das Formular lässt sich gerade nicht laden. Bring deine Angaben einfach zum Startscan mit.</p>;
  if (phase === "saved") return (
    <div className="mt-4 border-l-4 border-[#FBFF00] bg-black p-5">
      <p className="font-bold text-white">Angaben gespeichert.</p>
      <p className="mt-1 text-sm leading-relaxed text-white/80">{p.diet}, {p.meals} Mahlzeiten am Tag{p.avoid.length || p.intolerances ? `, ohne ${[...p.avoid, p.intolerances].filter(Boolean).join(", ")}` : ""}. Dein Coach bereitet damit deinen Ernährungsplan vor.</p>
      <div className="mt-3 flex flex-wrap gap-4 text-sm">
        <button type="button" onClick={() => { setConsent(false); setPhase("form"); }} className="font-bold text-[#FBFF00] underline">Angaben ändern</button>
        <button type="button" onClick={remove} disabled={busy} className="text-white/60 underline">Einwilligung widerrufen und Angaben löschen</button>
      </div>
    </div>
  );
  return (
    <form onSubmit={submit} className="mt-2" noValidate>
      <p className="text-sm leading-relaxed text-white/70">Größe, Gewicht und Körperwerte brauchst du hier nicht. Die kommen aus der App und aus deinem Scan.</p>
      <Choice name="goal" label="Dein Ziel für 6 Wochen" options={opt.goal} value={p.goal} onChange={v => set("goal", v)} required />
      <Choice name="diet" label="Wie isst du" options={opt.diet} value={p.diet} onChange={v => set("diet", v)} required />
      <fieldset className="mt-6">
        <legend className={legend}>Unverträglichkeiten und Allergien</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {opt.avoid.map(o => { const on = p.avoid.includes(o); return <button key={o} type="button" aria-pressed={on} onClick={() => set("avoid", on ? p.avoid.filter(x => x !== o) : [...p.avoid, o])} className={chip(on)}>{o}</button>; })}
        </div>
        <label className="mt-3 block text-sm text-white/70">Etwas anderes<input value={p.intolerances} onChange={e => set("intolerances", e.target.value)} maxLength={300} className={field} placeholder="zum Beispiel Sellerie" /></label>
      </fieldset>
      <label className="mt-6 block"><span className={legend}>Das esse ich nicht gern</span><input value={p.dislikes} onChange={e => set("dislikes", e.target.value)} maxLength={300} className={field} placeholder="zum Beispiel Pilze, Quark" /></label>
      <Choice name="meals" label="Mahlzeiten pro Tag" options={opt.meals} value={p.meals} onChange={v => set("meals", v)} required />
      <Choice name="cooking" label="Kochen" options={opt.cooking} value={p.cooking} onChange={v => set("cooking", v)} />
      <Choice name="work" label="Dein Alltag" options={opt.work} value={p.work} onChange={v => set("work", v)} />
      <Choice name="tracking" label="Kalorien zählen" options={opt.tracking} value={p.tracking} onChange={v => set("tracking", v)} />
      <label className="mt-6 flex items-start gap-3 text-sm leading-relaxed text-white/85">
        <input type="checkbox" checked={p.medical} onChange={e => set("medical", e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-[#FBFF00]" />
        <span>Ich habe eine Erkrankung, nehme regelmäßig Medikamente oder bin schwanger. Dann sprechen wir im Startscan darüber, bevor es Zielwerte gibt.</span>
      </label>
      <label className="mt-6 block"><span className={legend}>Noch etwas, das dein Coach wissen soll</span><textarea value={p.notes} onChange={e => set("notes", e.target.value)} maxLength={500} rows={3} className={field} /></label>
      <label className="mt-6 flex items-start gap-3 border border-white/25 p-4 text-sm leading-relaxed text-white/85">
        <input type="checkbox" checked={consent} onChange={e => { setConsent(e.target.checked); setNote(""); }} className="mt-1 h-5 w-5 shrink-0 accent-[#FBFF00]" />
        <span>{consentText} Mehr dazu in der <a href="/datenschutz" target="_blank" rel="noopener" className="font-bold text-[#FBFF00] underline">Datenschutzerklärung</a>.</span>
      </label>
      {note && <p role="alert" className="mt-3 text-sm font-bold text-[#FBFF00]">{note}</p>}
      <button type="submit" disabled={busy} className="mt-5 inline-flex min-h-[56px] w-full items-center justify-center gap-2 bg-[#FBFF00] px-6 text-base font-black uppercase tracking-wide text-black transition-colors hover:bg-white disabled:opacity-60">{busy ? <Loader2 className="h-5 w-5 animate-spin" /> : null} Angaben speichern</button>
    </form>
  );
}

export default function ChallengeSteps({ token, W, formInHub = false }: { token: string; W: Wave | null; formInHub?: boolean }) {
  const scan1 = W ? `im Zeitraum ${W.scan1}` : "in der Woche vor deinem Start.";
  const [booked, setBooked] = useState(false);
  const [saved, setSaved] = useState(false);
  const stepTwo = useRef<HTMLLIElement>(null);
  /* Ankunft im Hub über "Angaben im Hub eintragen" (#angaben, src/pages/ChallengeDanke.tsx): Der Sprung zu Schritt 3 (ScrollManager in
     src/App.tsx) kommt, bevor Schritt 2 die freien Termine zeigt, und die schieben Schritt 3 danach nach unten. Solange niemand selbst
     scrollt, tippt oder eine Taste drückt, bleibt die Ansicht deshalb bei Schritt 3, höchstens 4 Sekunden lang. */
  useEffect(() => {
    if (formInHub || !token || typeof ResizeObserver === "undefined" || window.location.hash !== "#angaben") return;
    const li = stepTwo.current, target = document.getElementById("angaben");
    if (!li || !target) return;
    let on = true;
    const off = () => { on = false; };
    const ro = new ResizeObserver(() => { if (on) target.scrollIntoView({ behavior: "instant" as ScrollBehavior }); });
    const evs = ["wheel", "touchstart", "keydown", "pointerdown"];
    for (const ev of evs) window.addEventListener(ev, off, { passive: true });
    ro.observe(li);
    const t = window.setTimeout(() => { off(); ro.disconnect(); }, 4000);
    return () => { ro.disconnect(); window.clearTimeout(t); for (const ev of evs) window.removeEventListener(ev, off); };
  }, [formInHub, token]);
  const wa = `${WHATSAPP}?text=${encodeURIComponent(waText)}`;
  const fallback = (
    <div className="mt-4 border-l-4 border-[#FBFF00] bg-black p-5 text-sm leading-relaxed text-white/85">
      <p>{token ? "Der Kalender ist gerade nicht erreichbar." : "Deinen Termin wählst du über den Knopf in deiner Bestätigungsmail."} Du kannst uns auch direkt schreiben, wann du kannst{W ? `, ${scan1}` : "."}</p>
      <a href={wa} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-2 font-bold text-[#FBFF00] underline"><MessageCircle className="h-4 w-4" /> Termin per WhatsApp ausmachen</a>
    </div>
  );
  return (
    <ol className="space-y-10">
      <li>
        <div className="flex items-center gap-4"><span className={num}>1</span><h3 className="campaign-display text-3xl uppercase md:text-4xl">App laden</h3></div>
        <p className="mt-3 text-base leading-relaxed text-white/85">Lade die Technogym App und trag im Profil Größe, Gewicht und Ziel ein. Dann liegen deine Daten zum Termin schon bei uns, und du musst nichts doppelt angeben.</p>
        <a href={TECHNOGYM_APP} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex min-h-[56px] items-center gap-2 border-2 border-[#FBFF00] px-6 text-base font-bold uppercase tracking-wide text-[#FBFF00] transition-colors hover:bg-[#FBFF00] hover:text-black"><Smartphone className="h-5 w-5" /> App herunterladen</a>
        <p className="mt-3 text-sm leading-relaxed text-white/60">Für iPhone und Android. Kein App Store oder Google Play auf deinem Handy? Kein Problem, wir richten im Startscan alles mit dir ein, den Sensor bekommst du trotzdem.</p>
      </li>
      <li ref={stepTwo}>
        <div className="flex items-center gap-4"><span className={booked ? done : num}>{booked ? <Check className="h-6 w-6" /> : "2"}</span><h3 className="campaign-display text-3xl uppercase md:text-4xl">Startscan buchen</h3></div>
        <p className="mt-3 text-base leading-relaxed text-white/85">30 Minuten mit 3D Körperscan und erster Beratung, {scan1} Wir koppeln deinen Sensor mit der App. Such dir deine Zeit selbst aus.</p>
        {token ? <div className="mt-4"><OnboardingBooking token={token} kind="startscan" waText={waText} fallback={fallback} onBooked={setBooked} /></div> : fallback}
      </li>
      <li id="angaben" className="scroll-mt-24">
        <div className="flex items-center gap-4"><span className={saved ? done : num}>{saved ? <Check className="h-6 w-6" /> : "3"}</span><h3 className="campaign-display text-3xl uppercase md:text-4xl">Ernährungsplan vorbereiten</h3></div>
        <p className="mt-3 text-base leading-relaxed text-white/85">{formInHub ? "Sag uns in deinem Hub, wie du isst und was du nicht verträgst." : "Sag uns, wie du isst und was du nicht verträgst."} Zwei Minuten. Dein Coach bringt den Plan mit deinen Zielwerten zum Startscan mit.</p>
        {!token ? <p className="mt-3 text-sm text-white/70">Das Formular öffnest du über den Knopf in deiner Bestätigungsmail.</p>
          : formInHub ? <Link to="/challenge/hub#angaben" className="mt-4 inline-flex min-h-[56px] items-center gap-2 border-2 border-[#FBFF00] px-6 text-base font-bold uppercase tracking-wide text-[#FBFF00] transition-colors hover:bg-[#FBFF00] hover:text-black">Angaben im Hub eintragen <ArrowRight className="h-5 w-5" /></Link>
          : <NutritionForm token={token} onSaved={setSaved} />}
      </li>
    </ol>
  );
}
