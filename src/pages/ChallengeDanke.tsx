/* /challenge/danke: Ziel nach der Zahlung bei Stripe (Payment Link). Keine Kaufmeldung an Meta oder Google: Der Kauf lief über einen
   Payment Link ohne Cookie-Wahl (wie Black Month). Ohne Leiste unten und ohne Angebotsknopf in der Navbar. Der einzige gelbe Knopf ist
   WhatsApp für den Termin zum Startscan. Die Bestätigung kommt auch bei Lastschrift sofort (netlify/functions/stripe-webhook.mts). */
import { Link } from "react-router-dom";
import { ArrowRight, MessageCircle } from "lucide-react";
import { usePageMeta } from "@/lib/meta";
import { CHALLENGE as C, CHALLENGE_META } from "@/config/challenge";
import WhatsAppButton from "@/components/WhatsAppButton";
import ChallengeBand from "@/components/ChallengeBand";

/* "28.12. und 02.01" ohne Schlusspunkt: Im Satz folgt der Punkt, sonst stünde "02.01.." */
const scan1Between = C.scan1.replace(" bis ", " und ").replace(/\.$/, "");

export default function ChallengeDanke() {
  usePageMeta(CHALLENGE_META.dankeTitle, "Dein Platz ist gebucht.", "noindex,nofollow");
  return (
    <div className="campaign-page">
      <div className="mx-auto max-w-2xl px-5 py-14 md:px-10 md:py-24">
        <p className="campaign-mono text-xs uppercase tracking-[0.2em] text-[#FBFF00]">Platz gebucht</p>
        <h1 className="campaign-display mt-3 text-[56px] uppercase leading-[0.88] sm:text-7xl">Du bist dabei.</h1>
        <p className="mt-5 text-lg leading-relaxed text-[#d4d9db]">Deine Bestätigung mit Teilnahmebedingungen und Widerrufsbelehrung ist per E-Mail unterwegs. Zahlst du per Lastschrift, kann der Einzug einige Tage dauern. Kommt keine E-Mail an, schreib uns per WhatsApp.</p>
        <p className="campaign-mono mt-8 text-xs uppercase tracking-[0.14em] text-[#b0b8bc]">So geht es weiter</p>
        <ol className="mt-3 space-y-4 border-l border-[#3a4547] pl-6 text-base leading-relaxed text-[#d4d9db]">
          <li><strong className="text-white">Termin für den Startscan.</strong> Wir melden uns für deinen Termin zwischen {scan1Between}. Du kannst uns auch direkt per WhatsApp schreiben. 30&nbsp;Minuten, wir richten App und Sensor mit dir ein.</li>
          <li><strong className="text-white">Start am {C.start}.</strong> Ab dann zählt jede Einheit im Studio, die die Mywellness App aufzeichnet.</li>
          <li><strong className="text-white">Dein Hub.</strong> Kurse, Rangliste und Regeln findest du an einem Ort.</li>
        </ol>
        <p className="campaign-mono mt-8 text-xs text-[#FBFF00]">{`Dein Plan bis ${C.finale}`}</p>
        <ChallengeBand className="mt-2" />
        <WhatsAppButton look="primary" text="Hallo SKILL Team, ich habe gerade meinen Platz in der Six Week Challenge gebucht. Wann passt der Startscan?" name="whatsapp_challenge_danke" className="mt-8"><MessageCircle className="h-5 w-5" aria-hidden="true" /> Termin per WhatsApp ausmachen</WhatsAppButton>
        <a href="/docs/six-week-challenge-ablauf.pdf" target="_blank" rel="noopener" className="campaign-button mt-4 inline-flex min-h-[52px] w-full items-center justify-center gap-2 border-2 border-white px-6 text-sm font-bold uppercase tracking-[0.14em] text-white transition-colors hover:bg-white hover:text-black sm:w-auto">Ablauf als PDF öffnen</a>
        <p className="mt-6 text-sm text-[#b0b8bc]"><Link to="/challenge/hub" className="font-bold text-white underline underline-offset-2">Zum Challenge Hub</Link> <ArrowRight className="inline h-3.5 w-3.5 text-white" aria-hidden="true" /></p>
      </div>
    </div>
  );
}
