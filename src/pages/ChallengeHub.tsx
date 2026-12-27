/* /challenge/hub: Seite für Teilnehmer der Six Week Challenge. Mit dem persönlichen Zugang aus der Bestätigungsmail (/challenge/hub?t=…,
   verschlüsselt, ohne Passwort; src/lib/cleanAddress.ts nimmt ihn beim Laden aus der Adresse, die Seite liest ihn mit linkValue) zeigt sie die
   drei Schritte bis zum Start: App, Startscan selbst buchen, Angaben für den Ernährungsplan (src/components/ChallengeSteps.tsx).
   Ohne Zugang: dieselben Schritte mit Hinweis auf die Mail. Kursbuchung und Rangliste sind die eingebetteten Bausteine von Mywellness und
   kommen live von dort. Die Rangliste zeigt nur, wer in Mywellness in der Challenge ist. */
import { useEffect, useRef, useState } from "react";
import { ArrowRight, MessageCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { usePageMeta } from "@/lib/meta";
import { WHATSAPP } from "@/lib/magicline";
import { CHALLENGE as C, type Wave } from "@/config/challenge";
import { useChallengeWave } from "@/lib/challengeWave";
import ClickFrame from "@/components/ClickFrame";
import ChallengeApp from "@/components/ChallengeApp";
import ChallengeSteps from "@/components/ChallengeSteps";
import { linkValue } from "@/lib/urlSecrets";
import { adScriptsLoaded } from "@/lib/adFree";
import { keepView, HOLD_MS } from "@/lib/holdView";
import ChallengeResults from "@/components/ChallengeResults";
import ChallengePlan from "@/components/ChallengePlan";
import ChallengeLinkRequest from "@/components/ChallengeLinkRequest";
import ChallengePodium, { useChallengePhase } from "@/components/ChallengePodium";
import { NUTRITION_WEEKS, NUTRITION_PLATE, NUTRITION_NOTE } from "@/config/challengeNutrition";

const rulesFor = (W: Wave | null) => [
  ["Zeitraum", W ? `Die Wertung läuft vom ${W.start}, 0 Uhr, bis ${W.end}, 24 Uhr.` : "Die Wertung läuft 6 Wochen, vom ersten Tag deiner Runde, 0 Uhr, bis zum letzten Tag, 24 Uhr."],
  ["Nur im Studio", "MOVEs zählen nur bei SKILL CGN: an den Geräten, in Kursen und mit App und Herzfrequenzsensor im Studio. MOVEs von draußen zählen nicht."],
  ["Kurse", "12 Kurse, höchstens 2 pro Woche und 1 pro Tag. Wer mehr sammeln will, trainiert an den Geräten."],
  ["Sensor", "Den Herzfrequenzsensor bekommst du an der Theke. Dein Sensor hat eine Nummer und ist mit deinem Konto gekoppelt."],
  ["Ein Konto, eine Person", "Wer sein Konto weitergibt, einen fremden Sensor nutzt oder Daten nachträgt, scheidet ohne Erstattung aus."],
  ["Preise", `Platz 1: ${C.prizes[0]}. Platz 2: ${C.prizes[1]}. Platz 3: ${C.prizes[2]}. Wer schon Mitglied ist, erhält stattdessen 3 beitragsfreie Monate. Bei Gleichstand gewinnt, wer an mehr Tagen trainiert hat, danach entscheidet das Los.`],
  ["Garantie", `Du warst in jeder der 6 Wochen mindestens 2 Mal im Studio, hast deinen Trainingsplan in der App absolviert und Startscan und Schlussscan gemacht ${W ? `(Start bis ${W.start}, Schlussscan ${W.scan2.replace(/\.$/, "")})` : ""}. Hast du trotzdem weder 1 Prozentpunkt Körperfett verloren noch 1 kg Muskelmasse aufgebaut, bekommst du die Teilnahmegebühr zurück, als Geld oder auf Wunsch als Guthaben für deine Mitgliedschaft. Es zählen die Werte unseres 3D Scanners. Bei Teilnahme über eine Mitgliedschaft gibt es statt der Erstattung einen beitragsfreien Monat. Der Gewinner des Geldpreises erhält keine Erstattung.${W ? ` Melde dich dafür bis ${W.claimUntil} per E-Mail.` : ""}`],
  ["Absage", "Haben bis zum Anmeldeschluss einer Runde weniger als 8 Teilnehmer gebucht, können wir sie absagen. Dann bieten wir dir die andere Runde an. Du entscheidest: wechseln oder den vollen Preis zurück."],
  ["Gesundheit", "Du nimmst auf eigene Verantwortung teil. Bei Vorerkrankungen oder Beschwerden klärst du die Teilnahme vorher ärztlich ab."],
];
const tile = "flex min-h-[64px] items-center justify-between bg-[#2A3133] px-5 text-base font-black uppercase tracking-wide text-white transition-colors hover:bg-[#FBFF00] hover:text-black";

export default function ChallengeHub() {
  usePageMeta("Challenge Hub, Six Week Challenge — SKILL CGN", "Kurse buchen, Rangliste und Regeln der Six Week Challenge bei SKILL CGN.", "noindex,nofollow");
  /* undefined = noch nicht gelesen (Vorrendern), "" = kein Zugang. In einem Dokument, in dem schon Werbe-Skripte geladen waren
     (adScriptsLoaded in src/lib/adFree.ts), nie mit Zugang: Ohne beschreibbaren Speicher lädt der Wechsel hierher nicht neu, das Dokument
     ist dann nur stumm, und ein SDK, das sich vorher eigene Referenzen genommen hat, könnte mitlesen. Angaben, Plan und Ergebnis
     (Gesundheitsdaten) gibt es deshalb nur in einem frisch geladenen Hub, der Hinweis zeigt den Weg über die Mail. */
  const [token, setToken] = useState<string | undefined>(undefined);
  useEffect(() => { setToken(adScriptsLoaded() ? "" : linkValue("t")); }, []);
  /* Stelle nach Neuladen, Zurück und Vor (keepView in src/lib/holdView.ts): Chromium stellt sie schon im vorgerenderten Hub ohne Schritte,
     Plan und Ergebnis her, die danach darüber erscheinen. Der Hub merkt sich deshalb Abschnitt und Abstand je Eintrag des Verlaufs im Tab-Speicher und stellt die Stelle
     selbst her, sobald er den Zugang gelesen hat, und hält sie, bis jemand scrollt, höchstens HOLD_MS lang, während Welle, Termine und Plan
     noch laden. Erst ab dann merkt er sich die Stelle neu. */
  const page = useRef<HTMLDivElement>(null);
  useEffect(() => { if (token === undefined || !page.current) return; return keepView(page.current, HOLD_MS); }, [token]);
  const W = useChallengeWave(token);
  const ph = useChallengePhase(W);
  const rules = rulesFor(W);
  return (
    <div ref={page} className="campaign-page">
      <section className="mx-auto max-w-[1100px] px-5 pb-10 pt-14 md:px-10 md:pt-24">
        <p className="campaign-mono text-xs uppercase tracking-[0.18em] text-[#FBFF00]">Six Week Challenge{W ? ` · ${W.range}` : ""}</p>
        <h1 className="campaign-display mt-3 text-[64px] uppercase leading-[0.88] md:text-[112px]">Dein Hub.</h1>
        <div className="mt-8 grid gap-1 sm:grid-cols-2 md:grid-cols-4">
          <a href="#start" className={tile}>Dein Start <ArrowRight className="h-5 w-5" /></a>
          {token && <a href="#ergebnis" className={tile}>Dein Ergebnis <ArrowRight className="h-5 w-5" /></a>}
          <a href="#kurse" className={tile}>Kurse buchen <ArrowRight className="h-5 w-5" /></a>
          <a href="#rangliste" className={tile}>Rangliste <ArrowRight className="h-5 w-5" /></a>
          <a href="#ernaehrung" className={tile}>Ernährung <ArrowRight className="h-5 w-5" /></a>
          <a href="#regeln" className={tile}>Regeln <ArrowRight className="h-5 w-5" /></a>
          <a href={`${WHATSAPP}?text=${encodeURIComponent("Hallo SKILL Team, ich bin bei der Six Week Challenge dabei und habe eine Frage.")}`} target="_blank" rel="noopener noreferrer" className={tile}>WhatsApp <MessageCircle className="h-5 w-5" /></a>
        </div>
        <p className="mt-6 text-sm text-white/60">Noch nicht dabei? <Link to="/challenge" className="font-bold text-[#FBFF00] underline">Hier Platz sichern</Link>.</p>
      </section>

      <section id="start" className="scroll-mt-24 bg-[#2A3133]">
        <div className="mx-auto max-w-[760px] px-5 py-12 md:px-10 md:py-20">
          <p className="campaign-mono text-xs uppercase tracking-[0.18em] text-[#FBFF00]">Dein Start</p>
          <h2 className="campaign-display mt-2 text-5xl uppercase md:text-7xl">3 Schritte.</h2>
          <p className="mt-4 text-base leading-relaxed text-white/85">{token ? "Das ist dein persönlicher Hub. Erledige die drei Schritte vor deinem Start, dann startest du mit Plan." : "Öffne den Hub über den Knopf in deiner Bestätigungsmail. Dann kannst du deinen Termin hier selbst buchen und deine Angaben eintragen."}</p>
          <div className="mt-8">{token === "" && <ChallengeLinkRequest />}{token !== undefined && <ChallengeSteps token={token} W={W} />}</div>
        </div>
      </section>

      <ChallengeApp />

      <section id="ernaehrung" className="scroll-mt-24 bg-[#2A3133]">
        <div className="mx-auto max-w-[1100px] px-5 py-14 md:px-10 md:py-24">
          {token && (
            <div className="mb-14 max-w-[760px] md:mb-20">
              <p className="campaign-mono text-xs uppercase tracking-[0.18em] text-[#FBFF00]">Nur für dich</p>
              <h2 className="campaign-display mt-2 text-5xl uppercase md:text-7xl">Dein Ernährungsplan.</h2>
              <ChallengePlan token={token} />
            </div>
          )}
          <p className="campaign-mono text-xs uppercase tracking-[0.18em] text-[#FBFF00]">Ernährung</p>
          <h2 className="campaign-display mt-2 text-5xl uppercase md:text-7xl">6 Wochen. 6 Gewohnheiten.</h2>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/80">Keine Diät, keine Verbote. Jede Woche kommt eine Gewohnheit dazu, die alten bleiben. Training bringt die MOVEs, das Essen bringt das Ergebnis im Scan.</p>
          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {NUTRITION_WEEKS.map(([w, t, x]) => <li key={w} className="bg-black p-5"><p className="campaign-mono text-[11px] uppercase tracking-[0.16em] text-[#FBFF00]">{w}</p><h3 className="campaign-display mt-1 text-2xl uppercase">{t}</h3><p className="mt-2 text-sm leading-relaxed text-white/75">{x}</p></li>)}
          </ol>
          <div className="mt-8 border border-[#FBFF00] p-5 md:p-7">
            <h3 className="campaign-display text-3xl uppercase">Dein Teller</h3>
            <ul className="mt-3 space-y-1 text-base text-white/85">{NUTRITION_PLATE.map(x => <li key={x}>{x}</li>)}</ul>
          </div>
          <p className="mt-6 text-xs text-white/45">{NUTRITION_NOTE}</p>
        </div>
      </section>

      {token && (
        <section id="ergebnis" className="scroll-mt-24">
          <div className="mx-auto max-w-[760px] px-5 py-12 md:px-10 md:py-20">
            <p className="campaign-mono text-xs uppercase tracking-[0.18em] text-[#FBFF00]">3 Scans, ein Vergleich</p>
            <h2 className="campaign-display mt-2 text-5xl uppercase md:text-7xl">Dein Ergebnis.</h2>
            <ChallengeResults token={token} />
          </div>
        </section>
      )}

      <section id="rangliste" className="scroll-mt-24 bg-[#2A3133]">
        <div className="mx-auto max-w-[1100px] px-5 py-12 md:px-10 md:py-20">
          <p className="campaign-mono text-xs uppercase tracking-[0.18em] text-[#FBFF00]">Live aus dem Studio</p>
          <h2 className="campaign-display mt-2 text-5xl uppercase md:text-7xl">Wer führt.</h2>
          <p className="mt-3 max-w-2xl text-base text-white/80">{ph.phase === "before" ? "Noch steht hier niemand. Ab dem Start siehst du an dieser Stelle live, wer vorne liegt." : "Die Rangliste kommt live aus dem Studio."}</p>
          <ChallengePodium phase={ph.phase} days={ph.days} W={W} />
          {/* Vor dem Start ist die Rangliste von Mywellness leer, deshalb erst ab dem Start einbetten (Boris 18.12.2026). */}
          {ph.phase !== "before" && <ClickFrame src={C.ranking} title="Rangliste der Six Week Challenge bei Mywellness" label="Rangliste anzeigen" height={720} />}
        </div>
      </section>

      <section id="kurse" className="mx-auto max-w-[1100px] scroll-mt-24 px-5 py-12 md:px-10 md:py-20">
        <p className="campaign-mono text-xs uppercase tracking-[0.18em] text-[#FBFF00]">2 pro Woche</p>
        <h2 className="campaign-display mt-2 text-5xl uppercase md:text-7xl">Kurse buchen.</h2>
        <p className="mt-3 max-w-2xl text-base text-white/80">Melde dich mit der E-Mail an, mit der du gekauft hast. Dann siehst du deine 12 Kurse.</p>
        <ClickFrame src={C.booking} title="Kursbuchung von SKILL CGN bei Mywellness" label="Kursplan anzeigen" />
        <p className="mt-4 text-sm text-white/60">Lieber im eigenen Fenster? <a href={C.booking} target="_blank" rel="noopener noreferrer" className="font-bold text-[#FBFF00] underline">Kursplan in neuem Fenster öffnen</a>.</p>
      </section>

      <section id="regeln" className="scroll-mt-24 bg-[#2A3133]">
        <div className="mx-auto max-w-[1100px] px-5 py-12 md:px-10 md:py-20">
          <h2 className="campaign-display text-5xl uppercase md:text-7xl">Regeln.</h2>
          <dl className="mt-4">
            {rules.map(([t, x]) => <div key={t} className="border-b border-white/15 py-5 md:grid md:grid-cols-[220px_1fr] md:gap-8"><dt className="campaign-mono text-sm uppercase tracking-wide text-[#FBFF00]">{t}</dt><dd className="mt-1 text-base leading-relaxed text-white/85 md:mt-0">{x}</dd></div>)}
          </dl>
          {W && <p className="mt-6 text-sm text-white/70"><a href={W.pdf} target="_blank" rel="noopener" className="font-bold text-[#FBFF00] underline">Dein Ablauf als PDF</a></p>}
          <p className="mt-6 text-sm text-white/70">Das ist die Kurzfassung. Verbindlich sind die <Link to="/challenge/teilnahmebedingungen" className="font-bold text-[#FBFF00] underline">Teilnahmebedingungen</Link>.</p>
          <p className="mt-6 text-xs leading-relaxed text-white/50">Veranstalter: Impetus Kraftkonzept UG (haftungsbeschränkt), SKILL CGN, Herzogstraße 16 bis 20, 50667 Köln. Teilnahme ab 18. Es gilt die <Link to="/datenschutz" className="underline">Datenschutzerklärung</Link>.</p>
        </div>
      </section>
    </div>
  );
}
