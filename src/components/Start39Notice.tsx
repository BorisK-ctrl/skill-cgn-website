/*
 * START 39 als letzte Chance neben der neuen Tarifleiter (Auftrag Tarife 2027, D12). Ende aus START39.end (src/lib/campaigns.ts),
 * Preis aus dem START-39-Angebot im rate-bundle, nie fest im Code. Nichts davon ist zu sehen, sobald START 39 vorbei ist.
 * Start39Hint: Hinweis unter den Karten (/mitgliedschaft und Startseite), solange START 39 läuft.
 * Start39Bar: Balken oben auf /start39 mit Countdown, ab 1.12.2026 (vorher ändert sich auf /start39 nichts) und solange START 39 läuft.
 */
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { START39 } from "@/lib/campaigns";
import { START39_TERM_ID } from "@/lib/magicline";
import { useRateBundles, findBundle } from "@/lib/useRateBundles";
import { useStart39Active, useTarifeActive } from "@/lib/useCampaigns";
import { berlinDayEnd, splitMs, useMsUntil } from "@/lib/useCountdown";
import { priceText } from "@/lib/tariffs";
import { trackCta } from "@/lib/events";

/** Preis von START 39 aus dem rate-bundle (Angebot 1214568070, Term START39_TERM_ID, sonst der Term mit 1 Monat), sonst null. */
export function useStart39Price(): number | null {
  const { bundles } = useRateBundles();
  const b = bundles?.find(x => x.id === START39.rateBundleId) ?? findBundle(bundles, START39.name);
  const t = b?.terms?.find(x => x.id === START39_TERM_ID) ?? b?.terms?.find(x => x.termUnit === "MONTH" && x.termValue === 1) ?? null;
  return t && typeof t.price === "number" && t.price > 0 ? t.price : null;
}
/** "31.12." aus "2026-12-31" */
const ddmm = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`;

export function Start39Hint({ className = "" }: { className?: string }) {
  const active = useStart39Active();
  const price = useStart39Price();
  if (!active || price == null) return null;
  return (
    <div className={`mx-auto mt-8 flex max-w-3xl flex-col gap-4 border-2 border-primary bg-card p-5 sm:flex-row sm:items-center sm:justify-between md:p-6 ${className}`}>
      <p className="font-sans text-sm font-bold leading-relaxed text-foreground md:text-base">Noch bis {ddmm(START39.end)} gibt es START 39, Gym plus 4 Classes für {priceText(price)}&nbsp;€ dauerhaft.</p>
      <Link to="/start39" onClick={() => trackCta("cta_start39_hinweis")} className="campaign-button inline-flex shrink-0 items-center justify-center gap-2 border-2 border-primary px-5 py-3 font-sans text-xs font-black uppercase tracking-widest text-primary hover:bg-primary hover:text-primary-foreground">Zu START 39 <ArrowRight className="h-4 w-4" /></Link>
    </div>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");
export function Start39Bar() {
  const tarife = useTarifeActive();
  const active = useStart39Active();
  return tarife && active ? <Bar /> : null;
}
function Bar() {
  const price = useStart39Price();
  const left = useMsUntil(berlinDayEnd(START39.end));
  const p = left == null ? null : splitMs(left);
  const parts: [string, string][] = [[p ? String(p.d) : "--", "Tage"], [p ? pad(p.h) : "--", "Std"], [p ? pad(p.m) : "--", "Min"], [p ? pad(p.s) : "--", "Sek"]];
  return (
    <div className="bg-[#FBFF00] text-black">
      <div className="mx-auto flex max-w-[1480px] flex-col gap-3 px-5 py-3 md:flex-row md:items-center md:justify-between md:gap-8 md:px-10">
        <p className="font-sans text-sm font-bold leading-snug md:text-base">START 39 endet am {ddmm(START39.end)}{price != null && <> Wer bis dahin abschließt, behält {priceText(price)}&nbsp;€ dauerhaft.</>}</p>
        <div className="flex shrink-0 gap-1.5" role="timer" aria-label={p ? `Noch ${p.d} Tage ${p.h} Stunden ${p.m} Minuten` : "Countdown"}>
          {parts.map(([n, unit]) => (
            <span key={unit} className="flex min-w-[52px] flex-col items-center bg-black px-2 py-1 text-[#FBFF00]" aria-hidden="true">
              <span className="campaign-display text-2xl leading-none tabular-nums">{n}</span>
              <span className="campaign-mono mt-0.5 text-[9px] uppercase tracking-[0.18em] text-white/70">{unit}</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
