/* /challenge/teilnahmebedingungen: Teilnahmebedingungen und Widerrufsbelehrung der Six Week Challenge (src/config/challengeTerms.ts).
   Der Kauf bei Stripe verlangt einen Haken, der hierher verweist. Derselbe Text geht nach dem Kauf per E-Mail an den Käufer. */
import { Link } from "react-router-dom";
import { usePageMeta } from "@/lib/meta";
import { TERMS, WITHDRAWAL, TERMS_VERSION } from "@/config/challengeTerms";

export default function ChallengeBedingungen() {
  usePageMeta("Teilnahmebedingungen Six Week Challenge — SKILL CGN", "Teilnahmebedingungen und Widerrufsbelehrung der Six Week Challenge 2027 bei SKILL CGN.", "noindex,follow");
  return (
    <div className="campaign-page">
      <div className="mx-auto max-w-[860px] px-5 py-14 md:px-10 md:py-24">
        <p className="campaign-mono text-xs uppercase tracking-[0.18em] text-[#FBFF00]">Six Week Challenge 2027 · Stand {TERMS_VERSION}</p>
        <h1 className="campaign-display mt-3 text-5xl uppercase leading-[0.9] md:text-7xl">Teilnahme­bedingungen</h1>
        <dl className="mt-8">
          {TERMS.map(([t, x]) => <div key={t} className="border-b border-white/15 py-5"><dt className="text-base font-bold text-white">{t}</dt><dd className="mt-2 text-base leading-relaxed text-white/85">{x}</dd></div>)}
        </dl>
        <h2 className="campaign-display mt-14 text-4xl uppercase md:text-5xl">Widerrufsbelehrung</h2>
        {WITHDRAWAL.map(x => <p key={x.slice(0, 24)} className="mt-4 text-base leading-relaxed text-white/85">{x}</p>)}
        <p className="mt-10 text-sm text-white/60"><Link to="/challenge" className="font-bold text-[#FBFF00] underline">Zurück zur Challenge</Link></p>
      </div>
    </div>
  );
}
