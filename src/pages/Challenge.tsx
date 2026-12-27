/* /challenge: Landingpage der SKILL Six Week Challenge 2027. Kauf über den Stripe Payment Link der gewählten Welle (src/config/challenge.ts
   WAVES, Boris 20.12.2026: zwei Starttermine, 02.01. und 16.01.). Der Besucher wählt seinen Start, alle Termine auf der Seite folgen der
   Wahl. Eine Welle verschwindet nach ihrem Anmeldeschluss von selbst (erst im Browser, die vorgerenderte Seite zeigt beide). */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check } from "lucide-react";
import { usePageMeta } from "@/lib/meta";
import { afterConsent, track } from "@/lib/pixel";
import ChallengeApp from "@/components/ChallengeApp";
import { CHALLENGE as C, WAVES, openWaves, wave, type Wave, type WaveId } from "@/config/challenge";

const stepsFor = (W: Wave) => [
  { when: "Heute", title: "Platz sichern", text: "Ein Klick, bezahlen, fertig. Dauert eine Minute. Die Bestätigung kommt sofort per E-Mail." },
  { when: "Direkt danach", title: "Dein Hub, 3 Schritte", text: "In der Bestätigung steht der Knopf zu deinem persönlichen Hub. Dort lädst du die App, wählst deinen Startscan selbst und trägst ein, wie du isst." },
  { when: W.scan1, title: "Startscan und Plan", text: "30 Minuten im Studio. 3D Körperscan, dein Ziel, erste Beratung, dein Trainingsplan und dein Ernährungsplan für 6 Wochen. Wir koppeln deinen Sensor mit der App." },
  { when: W.range.replace(".2027", ""), title: "Trainieren und sammeln", text: "An der Theke bekommst du deinen Herzfrequenzsensor. 2 Kurse pro Woche plus Training an den Geräten. Jede Einheit im Studio bringt MOVEs." },
  { when: W.scanMid, title: "Halbzeit-Scan", text: "Nach 3 Wochen messen wir noch einmal. Du siehst deinen Zwischenstand und besprichst mit deinem Coach, was du anpasst." },
  { when: `${W.scan2} und ${W.finale}`, title: "Schlussscan und Finale", text: `Schlussscan in der letzten Woche. Du siehst schwarz auf weiß, was 6 Wochen gebracht haben. Siegerehrung am ${W.finale} im Studio.` },
];
const core = [
  { big: "3 ×", title: "3D Körperscan", text: "Start, Halbzeit und Schluss. Du siehst Körperfett und Muskelmasse schwarz auf weiß, nicht nur die Zahl auf der Waage." },
  { big: "6", title: "Wochen Trainingsplan", text: "Dein Plan startet da, wo du stehst. Du hakst ihn in der App ab, dein Coach passt ihn zur Halbzeit an." },
  { big: "1", title: "Ernährungsplan", text: "Du sagst uns vorab, wie du isst und was du nicht verträgst. Jede Woche kommt eine Gewohnheit dazu. Keine Diät, keine Verbote." },
];
const included = ["3 × 3D Körperscan, Start, Halbzeit, Schluss", "Trainingsplan für 6 Wochen", "Ernährungsplan für 6 Wochen", "12 Kurse, 2 pro Woche", "Training an den Geräten im Studio", "Herzfrequenzsensor leihweise"];
/* Fragen zur Wahl zwischen zwei Runden nur, solange zwei Runden buchbar sind. */
const faqFor = (two: boolean) => [
  ["Muss ich Mitglied sein?", `Nein. Die Challenge ist für alle. Mitglieder zahlen ${C.memberPrice} mit dem Code ${C.memberCode}.`],
  ["Bin ich fit genug?", "Ja. Dein Plan startet da, wo du stehst. MOVEs rechnen Größe und Gewicht mit ein."],
  ["Brauche ich einen eigenen Sensor?", "Nein. Du bekommst bei jedem Training einen Sensor an der Theke."],
  ...(two ? [["Welchen Starttermin soll ich nehmen?", "Beide Runden sind gleich: 6 Wochen, eigene Rangliste, eigene Preise, je 20 Plätze. Nimm den Termin, an dem du in den ersten Wochen sicher da bist."]] : []),
  ["Was, wenn zu wenige mitmachen?", two ? "Dann bieten wir dir die andere Runde an. Passt dir der neue Zeitraum nicht oder kommt die Challenge nicht zustande, bekommst du dein Geld komplett zurück." : "Kommt die Challenge nicht zustande, bekommst du dein Geld komplett zurück."],
  ["Was passiert nach 6 Wochen?", "Nichts läuft automatisch weiter. Keine Laufzeit, keine Verlängerung. Du entscheidest selbst."],
  ["Gibt es einen Ernährungsplan?", "Ja. Du bekommst einen Plan für 6 Wochen. Jede Woche kommt eine Gewohnheit dazu. Keine Diät, keine Verbote."],
];
const Eyebrow = ({ children }: { children: string }) => <p className="campaign-mono text-xs uppercase tracking-[0.18em] text-[#FBFF00]">{children}</p>;

const SALE = WAVES.filter(w => !w.stopped);

export default function Challenge() {
  usePageMeta(`Six Week Challenge Köln: ${C.prizes[0]} für den Besten, Ergebnis oder Geld zurück — SKILL CGN`, `6 Wochen Training mit Plan bei SKILL CGN in Köln. Wer im Studio die meisten MOVEs sammelt, gewinnt ${C.prizes[0]}. Mit Geld-zurück-Garantie. ${C.price} einmalig, ${C.seats} Plätze.`);
  useEffect(() => afterConsent(() => track("ViewContent", { content_name: "Six Week Challenge", content_category: "Challenge" })), []);
  const showCounter = C.taken !== null && C.taken >= C.showCounterFrom;
  /* Offene Wellen und die Wahl des Besuchers. Vorgerendert: alle nicht gestoppten Wellen, erste gewählt. Der Browser nimmt geschlossene Wellen heraus. */
  const [waves, setWaves] = useState<Wave[]>(SALE);
  const [sel, setSel] = useState<WaveId>((SALE[0] || WAVES[WAVES.length - 1]).id);
  useEffect(() => { const o = openWaves(); setWaves(o); if (o.length) setSel(s => (o.some(w => w.id === s) ? s : o[0].id)); }, []);
  const W = waves.find(w => w.id === sel) || waves[0] || wave(WAVES[WAVES.length - 1].id);
  const open = waves.length > 0;
  const steps = stepsFor(W);
  const buyClick = () => track("InitiateCheckout", { content_name: "Six Week Challenge", content_category: `Start ${W.short}`, value: 290, currency: "EUR" });
  const picker = waves.length > 1 && (
    <fieldset className="mt-6">
      <legend className="campaign-mono text-xs uppercase tracking-[0.18em] text-white/80">Wähle deinen Start</legend>
      <div className="mt-2 grid max-w-xl gap-2 sm:grid-cols-2">
        {waves.map(w => (
          <button key={w.id} type="button" aria-pressed={sel === w.id} onClick={() => setSel(w.id)} className={`border-2 px-4 py-3 text-left transition-colors ${sel === w.id ? "border-[#FBFF00] bg-black text-[#FBFF00]" : "border-white/30 bg-black/40 text-white/80 hover:border-[#FBFF00]"}`}>
            <span className="campaign-display flex items-center justify-between text-3xl uppercase leading-none">{w.label}{sel === w.id && <Check className="h-6 w-6" aria-hidden="true" />}</span>
            <span className="campaign-mono mt-1 block text-[11px] uppercase tracking-[0.08em]">{w.range.replace("2027", "")} · Anmeldung bis {w.signupUntil.replace(/\.\d{4}$/, ".")}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
  const buy = open
    ? <a href={W.buy} onClick={buyClick} className="mt-6 inline-flex min-h-[60px] items-center gap-2 bg-[#FBFF00] px-8 text-lg font-black uppercase tracking-wide text-black transition-colors hover:bg-white">Platz sichern · Start {W.short} <ArrowRight className="h-5 w-5" /></a>
    : <p className="mt-6 inline-flex min-h-[60px] items-center border-2 border-white/40 px-8 text-lg font-black uppercase tracking-wide text-white">Die Anmeldung ist geschlossen.</p>;
  return (
    <div className="campaign-page">
      <section className="relative overflow-hidden border-b border-white/10">
        {/* Hintergrund: kurze stumme Schleife aus dem Kursvideo von /classes (public/img/challenge/hero.mp4, 0,8 MB). Das Standbild liegt
            darunter und bleibt bei prefers-reduced-motion allein stehen (src/styles/index.css blendet Videos dann aus). */}
        <img src="/img/challenge/hero-poster.jpg" alt="" className="absolute inset-0 h-full w-full object-cover opacity-55" />
        <video className="absolute inset-0 h-full w-full object-cover opacity-55" autoPlay muted loop playsInline preload="metadata" poster="/img/challenge/hero-poster.jpg" aria-hidden="true"><source src="/img/challenge/hero.mp4" type="video/mp4" /></video>
        <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/55 to-black/20" />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black to-transparent" />
        <div className="relative mx-auto max-w-[1100px] px-5 pb-12 pt-16 md:px-10 md:pb-20 md:pt-28">
          <Eyebrow>{waves.length > 1 ? "Six Week Challenge · 2 Starttermine" : `Six Week Challenge · ${W.range}`}</Eyebrow>
          <h1 className="campaign-display mt-3 text-[50px] uppercase leading-[0.88] sm:text-8xl md:text-[128px]">Neues Jahr.<br />6 Wochen.<br /><span className="text-[#FBFF00]">{C.prizes[0]} für den Besten.</span></h1>
          <p className="campaign-display mt-4 text-3xl uppercase leading-none text-white md:text-5xl">Ziel verfehlt? Geld zurück.</p>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-white/85">Du trainierst 6 Wochen mit Plan bei SKILL CGN. Wer im Studio die meisten MOVEs sammelt, gewinnt {C.prizes[0]}. Wer dranbleibt und trotzdem kein Ergebnis sieht, bekommt sein Geld zurück.</p>
          <ul className="mt-5 flex flex-wrap gap-2">
            {["3 × 3D Körperscan", "Trainingsplan", "Ernährungsplan"].map(x => <li key={x} className="campaign-mono inline-flex items-center gap-2 border border-[#FBFF00] px-3 py-2 text-xs uppercase tracking-[0.12em] text-[#FBFF00]"><Check className="h-4 w-4" />{x}</li>)}
          </ul>
          <div className="mt-6 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <span className="campaign-mono text-5xl font-medium text-[#FBFF00]">{C.price}</span>
            <span className="campaign-mono text-sm text-white/70">einmalig. Mitglieder {C.memberPrice}.</span>
          </div>
          {picker}
          {buy}
          {showCounter && <p className="campaign-mono mt-4 text-sm text-white">{C.taken} von {C.seats} Plätzen vergeben, noch {C.seats - (C.taken ?? 0)} frei.</p>}
          <p className="campaign-mono mt-3 text-xs text-white/60">{open ? `Nur ${C.seats} Plätze${waves.length > 1 ? " je Starttermin" : ""}. Anmeldung bis ${W.signupUntil}.` : `${C.seats} Plätze je Starttermin.`}</p>
          {open && <p className="campaign-mono mt-2 text-xs text-white/80">Zahlung auch mit Klarna.</p>}
        </div>
      </section>

      <section className="mx-auto max-w-[1100px] px-5 py-14 md:px-10 md:py-24">
        <div className="grid gap-0 md:grid-cols-3">
          {C.prizes.map((p, i) => (
            <div key={p} className="border-b border-white/15 py-5 md:border-b-0 md:border-l md:px-8 md:first:border-l-0 md:first:pl-0">
              <span className={`campaign-mono text-sm ${i === 0 ? "text-[#FBFF00]" : "text-white/50"}`}>#{i + 1}</span>
              <p className="campaign-display mt-1 text-3xl uppercase md:text-4xl">{p}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Die drei Kernleistungen gross, direkt nach den Preisen (Boris 19.12.2026: 3 Scans und Ernährungsplan hervorheben). */}
      <section className="bg-[#2A3133]">
        <div className="mx-auto max-w-[1100px] px-5 py-14 md:px-10 md:py-20">
          <Eyebrow>Für jeden, nicht nur für den Sieger</Eyebrow>
          <h2 className="campaign-display mt-2 text-5xl uppercase leading-[0.92] md:text-7xl">Messen. Planen. Essen.</h2>
          <div className="mt-8 grid gap-3 md:grid-cols-3">
            {core.map(c => (
              <div key={c.title} className="border-t-4 border-[#FBFF00] bg-black p-6">
                <p className="campaign-display text-7xl leading-none text-[#FBFF00]">{c.big}</p>
                <h3 className="campaign-display mt-3 text-3xl uppercase">{c.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-white/80">{c.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-[#2A3133]">
        <div className="mx-auto max-w-[1100px] px-5 py-14 md:px-10 md:py-24">
          <Eyebrow>So läuft es</Eyebrow>
          <h2 className="campaign-display mt-2 text-5xl uppercase leading-[0.92] md:text-7xl">6 Schritte. Kein Rätsel.</h2>
          <ol className="mt-10 space-y-8 border-l border-white/20 pl-6 md:pl-10">
            {steps.map((s, i) => (
              <li key={s.title}>
                <p className="campaign-mono text-sm text-[#FBFF00]">{String(i + 1).padStart(2, "0")} · {s.when}</p>
                <h3 className="campaign-display mt-1 text-3xl uppercase md:text-4xl">{s.title}</h3>
                <p className="mt-2 max-w-2xl text-base leading-relaxed text-white/80">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto grid max-w-[1100px] gap-12 px-5 py-14 md:grid-cols-2 md:px-10 md:py-24">
        <div>
          <Eyebrow>Im Preis</Eyebrow>
          <h2 className="campaign-display mt-2 text-5xl uppercase md:text-6xl">Alles drin.</h2>
          <ul className="mt-4">
            {included.map(x => <li key={x} className="flex items-center justify-between border-b border-white/15 py-4 text-base">{x}<Check className="h-5 w-5 text-[#FBFF00]" /></li>)}
          </ul>
        </div>
        <div>
          <Eyebrow>Die Wertung</Eyebrow>
          <h2 className="campaign-display mt-2 text-5xl uppercase md:text-6xl">Fair für alle.</h2>
          <p className="mt-4 text-base leading-relaxed text-white/80">MOVEs rechnen Größe und Gewicht mit ein. Eine 60 kg Läuferin hat dieselbe Chance wie ein 95 kg Kraftsportler.</p>
          <div className="mt-5 grid grid-cols-2 gap-1">
            <div className="bg-[#2A3133] p-4"><p className="campaign-mono text-2xl text-[#FBFF00]">Studio</p><p className="mt-1 text-sm text-white/80">MOVEs zählen nur bei uns vor Ort.</p></div>
            <div className="bg-[#2A3133] p-4"><p className="campaign-mono text-2xl text-[#FBFF00]">2 Kurse</p><p className="mt-1 text-sm text-white/80">Pro Woche. Für jeden gleich.</p></div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1100px] px-5 pb-14 md:px-10 md:pb-24">
        <div className="border border-[#FBFF00] p-6 md:p-10">
          <Eyebrow>Garantie</Eyebrow>
          <h2 className="campaign-display mt-2 text-5xl uppercase leading-[0.95] md:text-7xl">Ergebnis oder Geld zurück.</h2>
          <p className="mt-5 text-base text-white/80">Du machst deinen Teil:</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-base">
            <li>Jede Woche mindestens 2 Mal im Studio.</li>
            <li>Trainingsplan in der App absolviert.</li>
            <li>Startscan und Schlussscan gemacht.</li>
          </ol>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/80">Hast du danach nicht mindestens 1 Prozentpunkt Körperfett verloren oder 1 kg Muskelmasse aufgebaut, bekommst du die Teilnahmegebühr zurück. Du wählst selbst: Geld zurück oder Guthaben in gleicher Höhe für deine Mitgliedschaft.</p>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/70">Bei Einzelbuchung erhältst du deine Teilnahmegebühr zurück. Bei Teilnahme über eine Mitgliedschaft erhältst du einen beitragsfreien Monat. Es gelten die <Link to="/challenge/teilnahmebedingungen" className="underline">Garantiebedingungen</Link>.</p>
        </div>
      </section>

      <ChallengeApp />

      <section id="buchen" className="scroll-mt-24 bg-[#2A3133]">
        <div className="mx-auto max-w-[1100px] px-5 py-14 md:px-10 md:py-24">
          <Eyebrow>Jetzt buchen</Eyebrow>
          <h2 className="campaign-display mt-2 text-5xl uppercase md:text-7xl">Dein Platz. Ein Klick.</h2>
          <div className="mt-6 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <span className="campaign-mono text-5xl font-medium text-[#FBFF00]">{C.price}</span>
            <span className="campaign-mono text-sm text-white/70">einmalig, keine automatische Verlängerung</span>
          </div>
          {picker}
          {buy}
          <ul className="mt-6 space-y-2 text-base text-white/85">
            <li>Sicher bezahlen mit Klarna, Apple Pay, Google Pay, Karte oder Lastschrift.</li>
            <li>Mitglieder geben den Code <span className="campaign-mono text-[#FBFF00]">{C.memberCode}</span> ein und zahlen {C.memberPrice}.</li>
            <li>Du bekommst sofort eine E-Mail mit Bestätigung, Teilnahmebedingungen und den nächsten Schritten.</li>
          </ul>
          <p className="mt-4 text-sm text-white/60">Vor dem Kauf lesen: <Link to="/challenge/teilnahmebedingungen" className="font-bold text-[#FBFF00] underline">Teilnahmebedingungen und Widerrufsbelehrung</Link>.</p>
        </div>
      </section>

      <section className="mx-auto max-w-[1100px] px-5 py-14 md:px-10 md:py-24">
        <div className="bg-[#FBFF00] p-6 text-black md:p-10">
          <p className="campaign-mono text-xs uppercase tracking-[0.18em]">Schon dabei</p>
          <h2 className="campaign-display mt-2 text-5xl uppercase md:text-7xl">Dein Challenge Hub.</h2>
          <p className="mt-3 text-base">Kurse buchen, Rangliste, Regeln und WhatsApp an einem Ort.</p>
          <Link to="/challenge/hub" className="mt-5 inline-flex min-h-[56px] items-center gap-2 bg-black px-8 text-base font-black uppercase tracking-wide text-[#FBFF00] transition-colors hover:text-white">Zum Hub <ArrowRight className="h-5 w-5" /></Link>
        </div>
      </section>

      <section className="mx-auto max-w-[1100px] px-5 pb-14 md:px-10 md:pb-24">
        <h2 className="campaign-display text-5xl uppercase md:text-6xl">Fragen.</h2>
        <dl className="mt-2">
          {faqFor(waves.length > 1).map(([q, a]) => <div key={q} className="border-b border-white/15 py-5"><dt className="text-base font-bold">{q}</dt><dd className="mt-1 text-base leading-relaxed text-white/80">{a}</dd></div>)}
        </dl>
        <p className="mt-8 text-xs leading-relaxed text-white/50">Preis inkl. MwSt. Einmalzahlung, keine automatische Verlängerung. Bei Einzelbuchung erhältst du aus der Garantie deine Teilnahmegebühr zurück, bei Teilnahme über eine Mitgliedschaft einen beitragsfreien Monat. Es gelten die <Link to="/challenge/teilnahmebedingungen" className="underline">Teilnahmebedingungen</Link>. Kommt die Challenge nicht zustande, bekommst du den vollen Betrag zurück. Der Gewinner des Geldpreises erhält keine Erstattung aus der Garantie. Teilnahme ab 18.</p>
      </section>
    </div>
  );
}
