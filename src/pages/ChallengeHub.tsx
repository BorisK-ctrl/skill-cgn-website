/* /challenge/hub: Seite für Teilnehmer der Six Week Challenge. Ohne Login, deshalb keine persönlichen Daten: nur Links und die
   eingebetteten Bausteine von Mywellness (Kursbuchung, Rangliste). Die Rangliste zeigt nur, wer in Mywellness in der Challenge ist. */
import { useEffect, useState } from "react";
import { ArrowRight, MessageCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { usePageMeta } from "@/lib/meta";
import { WHATSAPP } from "@/lib/magicline";
import { CHALLENGE as C, CHALLENGE_GUARANTEE as G, CHALLENGE_META, challengeWeekOn, challengeWeeks } from "@/config/challenge";
import { useCampaignToday, useChallengeBuyable } from "@/lib/useCampaigns";
import ClickFrame from "@/components/ClickFrame";
import ChallengeBand from "@/components/ChallengeBand";

/* Regeln nach den Teilnahmebedingungen (Nr. 3 bis 10), Kurzfassung. Die Garantie wortgleich wie auf /challenge (CHALLENGE_GUARANTEE).
   Die Wochen mit Daten erst, wenn Boris bestätigt, dass sie von Samstag bis Freitag zählen (CHALLENGE.weekDatesConfirmed). */
const weeks = challengeWeeks();
/* "3 Monate SKILL Mitgliedschaft": Zahl und Einheit zusammenhalten (geschütztes Leerzeichen nach der Zahl) */
const nb = (x: string) => x.replace(/^(\d+) /, "$1\u00a0").replace(/ €/, "\u00a0€");
const rules: [string, string][] = [
  ["Zeitraum", `Die Wertung läuft von ${C.startShort.slice(0, 2)}\u00a0${C.start}, 0\u00a0Uhr, bis ${C.endShort.slice(0, 2)}\u00a0${C.end}, 24\u00a0Uhr.`],
  ...(C.weekDatesConfirmed ? [["Wochen", `Die 6 Wochen laufen jeweils von Samstag bis Freitag, Woche 1 vom ${weeks[0].from.slice(3)} bis ${weeks[0].to.slice(3)}, Woche 6 vom ${weeks[5].from.slice(3)} bis ${weeks[5].to.slice(3)}`] as [string, string]] : []),
  ["Nur im Studio", "MOVEs zählen nur bei SKILL CGN, an den Geräten, in Kursen und mit App und Herzfrequenzsensor im Studio. MOVEs von draußen zählen nicht. Fällt die Aufzeichnung aus, zählt die Einheit nicht. Wir können eine Einheit nachtragen, wenn Check-in und Coach sie bestätigen. Einen Anspruch darauf gibt es nicht."],
  ["Kurse", "12 Kurse, höchstens 2 pro Woche und 1 pro Tag. Nicht genutzte Kurse verfallen. Wer mehr sammeln will, trainiert an den Geräten."],
  ["Sensor", "Den Herzfrequenzsensor bekommst du an der Theke. Dein Sensor hat eine Nummer und ist mit deinem Konto gekoppelt."],
  ["Ein Konto, eine Person", "Wer Daten manipuliert, sein Konto oder seinen Sensor weitergibt oder andere gefährdet, scheidet ohne Erstattung aus."],
  ["Preise", `Platz\u00a01 bekommt ${nb(C.prizes[0])} per Überweisung, Platz\u00a02 ${nb(C.prizes[1])}, Platz\u00a03 ${nb(C.prizes[2])}. Die Preise sind nicht übertragbar. Die Mitgliedschaften enden ohne Kündigung und sind nicht in Geld auszahlbar. Wer schon Mitglied ist, bekommt stattdessen 3\u00a0beitragsfreie Monate im laufenden Vertrag. Bei Gleichstand gewinnt, wer an mehr Tagen trainiert hat, danach entscheidet das Los. Mitarbeiter und Coaches sind außer Wertung.`],
  ["Garantie", `${G.intro} ${G.points.join(" ")} ${G.small}`],
  ["Absage", `Haben bis ${C.signupUntil} weniger als ${C.minSeats}\u00a0Teilnehmer gebucht, können wir die Challenge bis 01.01.2027 absagen. Dann bekommst du den vollen Preis zurück. Wir können sie auch mit weniger Teilnehmern durchführen. Müssen wir später absagen, erstatten wir den Preis anteilig.`],
  ["Gesundheit", "Du nimmst auf eigene Verantwortung teil. Bei Vorerkrankungen oder Beschwerden klärst du die Teilnahme vorher ärztlich ab."],
];
const tile = "flex min-h-[64px] items-center justify-between bg-[#2A3133] px-5 text-base font-black uppercase tracking-wide text-white transition-colors hover:bg-[#FBFF00] hover:text-black";

export default function ChallengeHub() {
  usePageMeta(CHALLENGE_META.hubTitle, "Kurse buchen, Rangliste und Regeln der Six Week Challenge bei SKILL CGN.", "noindex,nofollow");
  /* Laufende Woche nur während der Wertung (Berliner Datum), davor und danach das Band ohne Markierung. Erst nach dem Laden gesetzt: Das
     vorgerenderte HTML stammt vom letzten Neubau, ab dem 02.01. wiche sonst jeder Besuch davon ab (React rendert dann die ganze Seite neu).
     Nur, wenn die Wochen von Samstag bis Freitag bestätigt sind (CHALLENGE.weekDatesConfirmed), sonst legte der Hub die Grenzen fest. */
  const today = useCampaignToday();
  const [week, setWeek] = useState<number | null>(null);
  useEffect(() => { setWeek(C.weekDatesConfirmed ? challengeWeekOn(today) : null); }, [today]);
  const buyable = useChallengeBuyable();
  return (
    <div className="campaign-page">
      <section className="mx-auto max-w-[1100px] px-5 pb-10 pt-14 md:px-10 md:pt-24">
        <p className="campaign-mono text-xs uppercase tracking-[0.18em] text-[#FBFF00]">Six Week Challenge, {C.range}</p>
        <h1 className="campaign-display mt-3 text-[64px] uppercase leading-[0.88] md:text-[112px]">Dein Hub.</h1>
        <ChallengeBand current={week} className="mt-6" />
        <div className="mt-8 grid gap-1 sm:grid-cols-2 md:grid-cols-4">
          <a href="#kurse" className={tile}>Kurse buchen <ArrowRight className="h-5 w-5" /></a>
          <a href="#rangliste" className={tile}>Rangliste <ArrowRight className="h-5 w-5" /></a>
          <a href="#regeln" className={tile}>Regeln <ArrowRight className="h-5 w-5" /></a>
          <a href={`${WHATSAPP}?text=${encodeURIComponent("Hallo SKILL Team, ich bin bei der Six Week Challenge dabei und habe eine Frage.")}`} target="_blank" rel="noopener noreferrer" className={tile}>WhatsApp <MessageCircle className="h-5 w-5" /></a>
        </div>
        {buyable && <p className="mt-6 text-sm text-white/60">Noch nicht dabei? <Link to="/challenge" className="font-bold text-[#FBFF00] underline">Hier Platz sichern</Link>.</p>}
      </section>

      <section id="rangliste" className="scroll-mt-24 bg-[#2A3133]">
        <div className="mx-auto max-w-[1100px] px-5 py-12 md:px-10 md:py-20">
          <p className="campaign-mono text-xs uppercase tracking-[0.18em] text-[#FBFF00]">Rangliste</p>
          <h2 className="campaign-display mt-2 text-5xl uppercase md:text-7xl">Wer führt.</h2>
          {/* Ohne Datumsschalter: gilt vor, während und nach der Wertung gleich */}
          <p className="mt-3 max-w-2xl text-base text-white/80">{`Die Wertung läuft von ${C.startShort} bis ${C.endShort}`} Auf der Rangliste stehst du mit Spitzname, mit deinem Namen nur, wenn du einwilligst.</p>
          <ClickFrame src={C.ranking} title="Rangliste der Six Week Challenge bei Mywellness" label="Rangliste anzeigen" height={720} />
        </div>
      </section>

      <section id="kurse" className="mx-auto max-w-[1100px] scroll-mt-24 px-5 py-12 md:px-10 md:py-20">
        <p className="campaign-mono text-xs uppercase tracking-[0.18em] text-[#FBFF00]">Höchstens 2 pro Woche</p>
        <h2 className="campaign-display mt-2 text-5xl uppercase md:text-7xl">Kurse buchen.</h2>
        <p className="mt-3 max-w-2xl text-base text-white/80">Melde dich mit der E-Mail an, mit der du gekauft hast. Siehst du deine 12 Kurse noch nicht, schreib uns per WhatsApp.</p>
        <ClickFrame src={C.booking} title="Kursbuchung von SKILL CGN bei Mywellness" label="Kursplan anzeigen" />
        <p className="mt-4 text-sm text-white/60">Lieber im eigenen Fenster? <a href={C.booking} target="_blank" rel="noopener noreferrer" className="font-bold text-[#FBFF00] underline">Kursplan in neuem Fenster öffnen</a>.</p>
      </section>

      <section id="regeln" className="scroll-mt-24 bg-[#2A3133]">
        <div className="mx-auto max-w-[1100px] px-5 py-12 md:px-10 md:py-20">
          <h2 className="campaign-display text-5xl uppercase md:text-7xl">Regeln.</h2>
          <dl className="mt-4">
            {rules.map(([t, x]) => <div key={t} className="border-b border-white/15 py-5 md:grid md:grid-cols-[220px_1fr] md:gap-8"><dt className="campaign-mono text-sm uppercase tracking-wide text-[#FBFF00]">{t}</dt><dd className="mt-1 text-base leading-relaxed text-white/85 md:mt-0">{x}</dd></div>)}
          </dl>
          <p className="mt-6 text-sm text-white/70"><a href="/docs/six-week-challenge-ablauf.pdf" target="_blank" rel="noopener" className="font-bold text-[#FBFF00] underline">Dein Ablauf als PDF</a></p>
          <p className="mt-6 text-sm text-white/70">Das ist die Kurzfassung. Verbindlich sind die <Link to="/challenge/teilnahmebedingungen" className="font-bold text-[#FBFF00] underline">Teilnahmebedingungen</Link>.</p>
          <p className="mt-6 text-xs leading-relaxed text-white/50">Veranstalter ist die Impetus Kraftkonzept UG (haftungsbeschränkt), SKILL CGN, Herzogstraße 16 bis 20, 50667 Köln. Teilnahme ab 18. Es gilt die <Link to="/datenschutz" className="underline">Datenschutzerklärung</Link>.</p>
        </div>
      </section>
    </div>
  );
}
