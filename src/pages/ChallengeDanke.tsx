/* /challenge/danke: Ziel nach der Zahlung bei Stripe (Payment Link). Keine Kaufmeldung an Meta oder Google: Der Kauf lief über einen
   Payment Link ohne Cookie-Wahl (wie Black Month). */
import { Link } from "react-router-dom";
import { ArrowRight, MessageCircle } from "lucide-react";
import { usePageMeta } from "@/lib/meta";
import { CHALLENGE as C } from "@/config/challenge";
import WhatsAppButton from "@/components/WhatsAppButton";

export default function ChallengeDanke() {
  usePageMeta("Du bist dabei, Six Week Challenge — SKILL CGN", "Dein Platz ist gebucht.", "noindex,nofollow");
  return (
    <div className="campaign-page">
      <div className="mx-auto max-w-2xl px-5 py-14 md:px-10 md:py-24">
        <p className="campaign-mono text-xs uppercase tracking-[0.18em] text-[#FBFF00]">Platz gebucht</p>
        <h1 className="campaign-display mt-3 text-[56px] uppercase leading-[0.88] sm:text-7xl">Du bist dabei.</h1>
        <p className="mt-5 text-lg leading-relaxed text-white/85">Deine Bestätigung mit Teilnahmebedingungen und Widerrufsbelehrung ist per E-Mail unterwegs. Zahlst du per Lastschrift, kann der Einzug einige Tage dauern. So geht es weiter.</p>
        <ol className="mt-6 space-y-4 border-l border-white/20 pl-6 text-base leading-relaxed text-white/85">
          <li><strong className="text-white">Termin für den Startscan.</strong> Wir melden uns für deinen Termin zwischen {C.scan1.replace(" bis ", " und ").replace(/\.$/, "")}. Du kannst uns auch direkt per WhatsApp schreiben. 30 Minuten, wir richten App und Sensor mit dir ein.</li>
          <li><strong className="text-white">Start am {C.start}.</strong> Ab dann zählt jede Einheit im Studio, die die Mywellness App aufzeichnet.</li>
          <li><strong className="text-white">Dein Hub.</strong> Kurse, Rangliste und Regeln findest du an einem Ort.</li>
        </ol>
        <WhatsAppButton text="Hallo SKILL Team, ich habe gerade meinen Platz in der Six Week Challenge gebucht. Wann passt der Startscan?" name="whatsapp_challenge_danke" className="mt-8"><MessageCircle className="h-5 w-5" /> Termin per WhatsApp ausmachen</WhatsAppButton>
        <a href="/docs/six-week-challenge-ablauf.pdf" target="_blank" rel="noopener" className="mt-4 inline-flex min-h-[52px] items-center gap-2 border-2 border-[#FBFF00] px-6 text-sm font-bold uppercase tracking-wide text-[#FBFF00] transition-colors hover:bg-[#FBFF00] hover:text-black">Ablauf als PDF öffnen</a>
        <p className="mt-6 text-sm text-white/60"><Link to="/challenge/hub" className="font-bold text-[#FBFF00] underline">Zum Challenge Hub</Link> <ArrowRight className="inline h-3.5 w-3.5 text-[#FBFF00]" /></p>
      </div>
    </div>
  );
}
