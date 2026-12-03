/* Hinweis für ein beendetes Angebot (/start39 und /back39 ab 1.12.2026, src/lib/campaigns.ts): statt Angebot und Formular nur der Hinweis
   und der Weg zum Probetraining, kein Tracking des Angebots. Aufbau wie der Platzhalter "Black Week ist beendet" auf /blackweek. Noindex.
   Stammt das HTML noch von einem Build vor dem Ende, stehen im Kopf JSON-LD-Blöcke zum Angebot (Product, FAQ), die entfernt der Browser. */
import { Link } from "react-router-dom";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { usePageMeta } from "@/lib/meta";
import { openCookieSettings } from "@/lib/pixel";
import { trackCta } from "@/lib/events";
import { endedTitle, endedText } from "@/lib/campaigns";
import { useStaleJsonLd } from "@/lib/jsonld";

export default function CampaignEnded({ name, end }: { name: string; end: string }) {
  usePageMeta(`${endedTitle(name)}, SKILL CGN`, endedText(end), "noindex,nofollow");
  useStaleJsonLd(true, t => t.includes(name));
  return (
    <main className="campaign-page min-h-screen bg-black text-white">
      <header className="border-b border-white/10 bg-black">
        <div className="mx-auto max-w-[1480px] px-5 py-4 md:px-10"><Link to="/" aria-label="SKILL CGN Startseite"><img src="/img/logo-white.svg" alt="SKILL CGN" className="h-5 w-auto md:h-7" width={160} height={28} /></Link></div>
      </header>
      <section className="campaign-grid">
        <div className="mx-auto max-w-2xl px-5 py-12 md:px-10 md:py-20">
          <div className="border-2 border-[#FBFF00] bg-[#2A3133] p-6 md:p-8">
            <div className="flex items-start gap-4">
              <ShieldCheck className="h-7 w-7 shrink-0 text-[#FBFF00]" aria-hidden="true" />
              <div>
                <h1 className="font-sans text-base font-bold uppercase tracking-[0.12em]">{endedTitle(name)}</h1>
                <p className="mt-3 text-sm leading-relaxed text-white/60">{endedText(end)}</p>
                <Link to="/probetraining" onClick={() => trackCta("cta_probetraining_beendet")} className="campaign-button mt-6 inline-flex min-h-12 items-center gap-3 bg-[#FBFF00] px-6 py-3 text-sm font-bold uppercase tracking-[0.16em] text-black hover:bg-white">Probetraining buchen <ArrowRight className="h-4 w-4" /></Link>
              </div>
            </div>
          </div>
        </div>
      </section>
      <footer className="border-t border-white/10 bg-black">
        <div className="mx-auto flex max-w-[1480px] flex-wrap gap-4 px-5 py-8 md:px-10">
          <span className="campaign-mono flex flex-wrap gap-4 text-[11px] uppercase tracking-[0.16em] text-white/40"><Link to="/" className="hover:text-white">Startseite</Link><Link to="/impressum" className="hover:text-white">Impressum</Link><Link to="/datenschutz" className="hover:text-white">Datenschutz</Link><Link to="/agb" className="hover:text-white">AGB</Link><button type="button" onClick={openCookieSettings} className="uppercase hover:text-white">Cookie-Einstellungen</button></span>
        </div>
      </footer>
    </main>
  );
}
