/*
 * /mitgliedschaft: die drei Mitgliedschaften ab 1.12.2026 (GYM, SKILL, PERFORMANCE). Karten, Vergleich, Mitgliederpreise, Scan-Block, FAQ.
 * Preise nur aus dem rate-bundle (TarifCards). ViewContent einmal mit content_name "Mitgliedschaft" (nur mit Consent).
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ChevronDown } from "lucide-react";
import TarifCards, { TarifCompare } from "@/components/TarifCards";
import { usePageMeta } from "@/lib/meta";
import { useViewContent } from "@/lib/viewContent";
import { FaqJsonLd } from "@/lib/jsonld";
import { TARIF_FAQ } from "@/config/offers";
import { WHATSAPP } from "@/lib/magicline";
import { trackCta } from "@/lib/events";
import { useCyberWeekActive } from "@/lib/zeitplan";
import { CyberWeekHint } from "@/components/CyberWeekBar";

const kicker = "block font-mono text-[10px] uppercase tracking-[0.22em] text-primary mb-4";

function FaqItem({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`border-l-4 transition-colors ${open ? "border-primary bg-primary/5" : "border-foreground/20 hover:border-primary/60"}`}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(v => !v)} className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left">
        <span className="text-sm font-black uppercase tracking-wide md:text-base">{q}</span>
        <ChevronDown className={`h-5 w-5 shrink-0 text-primary transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <p className="px-6 pb-5 text-sm leading-relaxed text-foreground/70">{a}</p>}
    </div>
  );
}

export default function Mitgliedschaft() {
  usePageMeta("Mitgliedschaft im Fitnessstudio Köln, GYM, SKILL, PERFORMANCE, SKILL CGN", "Drei Mitgliedschaften bei SKILL CGN in Köln. GYM, SKILL und PERFORMANCE. Monatlich kündbar, keine Aufnahmegebühr, wer 12 Monate bleibt, bekommt 1 Monat geschenkt.");
  useViewContent("mitgliedschaft", () => ({ content_name: "Mitgliedschaft", content_category: "Membership" }));
  /* Cyber Week 1. bis 6.12.2026: Hinweis über den Karten, ab 7.12. automatisch weg */
  const cyber = useCyberWeekActive();
  return (
    <div className="min-h-screen bg-background text-foreground">
      <FaqJsonLd items={TARIF_FAQ} />
      {/* ── HERO ── */}
      <section className="relative overflow-hidden border-b-4 border-primary py-14 md:py-20">
        <div className="campaign-grid absolute inset-0 opacity-70" />
        <div className="container relative max-w-3xl md:max-w-none">
          <p className={kicker}>Mitgliedschaft</p>
          <h1 className="font-display text-6xl uppercase leading-[0.88] md:text-8xl">Drei Wege.<br /><span className="text-primary">Ein Ziel.</span><span className="mt-4 block font-mono text-xs font-bold normal-case tracking-[0.18em] text-foreground/50 md:text-sm">Fitnessstudio in Köln, zwei Minuten vom Neumarkt</span></h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-foreground/70">Du suchst dir aus, wie viel Begleitung du willst. Allein trainieren, Fortschritt messen oder mit Coach. Monatlich kündbar, keine Aufnahmegebühr.</p>
        </div>
      </section>

      {/* ── KARTEN ── */}
      <section id="tarife" className="scroll-mt-24 bg-background py-14 md:py-20">
        <div className="container">{cyber && <CyberWeekHint place="mitgliedschaft" className="mb-8 md:max-w-xl" />}<TarifCards place="mitgliedschaft" /></div>
      </section>

      {/* ── VERGLEICH UND MITGLIEDERPREISE ── */}
      <section className="border-t border-foreground/10 bg-card py-16 md:py-20">
        <div className="container">
          <p className={kicker}>Vergleich</p>
          <h2 className="mb-8 font-display text-5xl uppercase leading-none md:text-6xl">Was ist drin?</h2>
          <TarifCompare />
        </div>
      </section>

      {/* ── SCAN ── */}
      <section className="border-t border-foreground/10 bg-background py-16 md:py-24">
        <div className="container grid items-center gap-10 md:grid-cols-[1fr_0.8fr] md:gap-16">
          <div>
            <p className={kicker}>3D Körperscan</p>
            <h2 className="font-display text-6xl uppercase leading-[0.88] md:text-8xl">Dein Fortschritt.<br /><span className="text-primary">Gemessen.</span></h2>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-foreground/75">Der 3D Scan misst Muskeln, Körperfett und Umfänge. So siehst du schwarz auf weiß, was sich tut. Danach sprichst du mit deinem Coach über die Zahlen und den nächsten Schritt.</p>
            <ul className="mt-6 grid gap-px bg-foreground/10 sm:grid-cols-3">
              {[["GYM", "Zum Start"], ["SKILL", "Alle 2 Monate"], ["PERFORMANCE", "Jeden Monat"]].map(([n, v]) => (
                <li key={n} className={`p-4 ${n === "SKILL" ? "bg-primary text-primary-foreground" : "bg-card"}`}><p className="font-display text-2xl leading-none">{n}</p><p className={`mt-1 font-mono text-[11px] uppercase tracking-[0.14em] ${n === "SKILL" ? "text-black/70" : "text-foreground/60"}`}>{v}</p></li>
              ))}
            </ul>
          </div>
          <figure className="mx-auto w-full max-w-[420px] border-2 border-primary bg-black">
            <img src="/img/scan-scaneca.jpg" alt="3D Körperscan mit gemessenen Umfängen an Brust, Taille, Armen und Beinen" width={943} height={1400} loading="lazy" className="block h-auto w-full" />
          </figure>
        </div>
      </section>

      {/* ── FAQ ── */}
      <section className="border-t border-foreground/10 bg-card py-16 md:py-20" id="faq">
        <div className="container grid items-start gap-10 md:grid-cols-[1fr_2fr]">
          <div className="md:sticky md:top-28"><p className={kicker}>FAQ</p><h2 className="font-display text-5xl uppercase leading-none md:text-6xl">Häufige<br />Fragen.</h2><p className="mt-4 text-sm text-foreground/60">Noch Fragen? Schreib uns per <a href={WHATSAPP} target="_blank" rel="noopener noreferrer" onClick={() => trackCta("cta_whatsapp")} className="font-bold text-primary hover:underline">WhatsApp</a>.</p></div>
          <div className="space-y-2">{TARIF_FAQ.map(([q, a]) => <FaqItem key={q} q={q} a={a} />)}</div>
        </div>
      </section>

      {/* ── SCHLUSS ── */}
      <section className="bg-primary py-20">
        <div className="container text-center">
          <h2 className="font-display text-5xl uppercase leading-none text-primary-foreground md:text-7xl">Erst ansehen?</h2>
          <p className="mx-auto mt-4 max-w-xl text-lg text-primary-foreground/70">Komm zum kostenlosen Probetraining mit 3D Scan. Danach weißt du, welcher Tarif passt.</p>
          <Link to="/probetraining" onClick={() => trackCta("cta_probetraining_mitgliedschaft")} className="campaign-button mt-8 inline-flex min-h-[60px] items-center justify-center gap-3 bg-black px-10 py-5 text-sm font-black uppercase tracking-widest text-primary hover:bg-white hover:text-black">Probetraining buchen <ArrowRight className="h-4 w-4" /></Link>
        </div>
      </section>
    </div>
  );
}
