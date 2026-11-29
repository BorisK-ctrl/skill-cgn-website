/*
 * Tarifkarten GYM, SKILL, PERFORMANCE für /mitgliedschaft und die Startseite (eine Komponente).
 * Desktop: GYM, SKILL, PERFORMANCE, SKILL in der Mitte gelb umrandet und etwas größer. Mobil: SKILL, PERFORMANCE, GYM.
 * Preis und Laufzeiten live aus dem rate-bundle (src/lib/tarife2027.ts). Fehlt Bundle, Term oder Preis: keine Karte bzw. kein Schalter.
 * Optik wie die bisherigen Tarifkarten (Memberships, aus manus-src): eckig, ohne Schatten, Gelb #FBFF00 auf Schwarz und #2A3133.
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, Minus } from "lucide-react";
import { useRateBundles, fmtPrice, findBundle } from "@/lib/useRateBundles";
import { resolveAll, defaultMonths, firstMonthFree, type ResolvedTarif, type Months } from "@/lib/tarife2027";
import { TARIF_OFFERS, MOBILE_ORDER, FOOT_LINE, TERM_LABEL, FIRST_MONTH_FREE, COMPARE_ROWS, MEMBER_PRICE_ROWS, type TarifOffer } from "@/config/offers";
import { START39_TERM_ID } from "@/lib/magicline";
import { useStart39Active } from "@/lib/zeitplan";
import { trackCta } from "@/lib/events";

const mobileOrder = (key: string) => ["order-1", "order-2", "order-3"][MOBILE_ORDER.indexOf(key as never)] + " md:order-none";

function TermSwitch({ r, months, onChange }: { r: ResolvedTarif; months: Months; onChange: (m: Months) => void }) {
  const opts = ([1, 12] as Months[]).filter(m => r.terms[m]);
  if (opts.length < 2) return <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-foreground/60">{TERM_LABEL[opts[0]]}</p>;
  return (
    <div className="grid grid-cols-2 gap-1 border-2 border-foreground/20 bg-background p-1" role="radiogroup" aria-label={`Laufzeit ${r.offer.name}`}>
      {opts.map(m => (
        <button key={m} type="button" role="radio" aria-checked={months === m} onClick={() => onChange(m)}
          className={`min-h-11 px-2 py-2 text-[11px] font-black uppercase leading-tight tracking-wide transition-colors ${months === m ? "bg-primary text-primary-foreground" : "text-foreground/60 hover:text-foreground"}`}>{TERM_LABEL[m]}</button>
      ))}
    </div>
  );
}

function Card({ r, place }: { r: ResolvedTarif; place: string }) {
  const [months, setMonths] = useState<Months>(defaultMonths(r));
  const term = r.terms[months]!;
  const hi = r.offer.highlight;
  const free = months === 12 && firstMonthFree(term);
  const href = `/mitgliedschaft/${r.offer.key}${months === 12 ? "?laufzeit=12" : ""}`;
  return (
    <div id={`tarif-${r.offer.key}`} className={`relative flex h-full flex-col border-2 bg-card ${hi ? "border-primary p-7 md:p-9" : "border-foreground/15 p-6 md:p-7"}`}>
      {hi && <div className="absolute -top-4 left-1/2 -translate-x-1/2 whitespace-nowrap bg-primary px-5 py-1 font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-primary-foreground">Beliebteste Wahl</div>}
      <h3 className={`font-display uppercase leading-none ${hi ? "text-5xl md:text-6xl text-primary" : "text-4xl md:text-5xl"}`}>{r.offer.name}</h3>
      <p className="mt-2 text-base font-bold text-foreground/80">{r.offer.claim}</p>
      <div className="mt-5 border-b border-foreground/10 pb-5">
        <p className="flex items-end gap-2"><span className={`font-mono font-bold leading-none tracking-tight ${hi ? "text-6xl" : "text-5xl"}`}>{fmtPrice(term.price)}</span><span className="mb-1 font-mono text-sm text-foreground/60">€ im Monat</span></p>
        <p className={`mt-2 min-h-[1.25rem] font-mono text-xs font-bold uppercase tracking-[0.14em] ${free ? "text-primary" : "text-transparent"}`} aria-hidden={!free}>{free ? FIRST_MONTH_FREE : "."}</p>
      </div>
      <ul className="mt-5 flex-1 space-y-3">
        {r.offer.items.map(i => <li key={i} className="flex items-start gap-3 text-sm text-foreground/85"><span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center bg-primary/20"><Check className="h-3 w-3 text-primary" /></span>{i}</li>)}
      </ul>
      <div className="mt-6"><TermSwitch r={r} months={months} onChange={setMonths} /></div>
      <Link to={href} onClick={() => trackCta(`cta_${r.offer.key}_${place}`)} data-promo-cta={hi ? "" : undefined}
        className={`campaign-button mt-4 inline-flex min-h-14 w-full items-center justify-center gap-2 px-5 py-4 text-sm font-black uppercase tracking-widest ${hi ? "bg-primary text-primary-foreground hover:bg-white" : "border-2 border-primary text-primary hover:bg-primary hover:text-primary-foreground"}`}>Jetzt starten <ArrowRight className="h-4 w-4" /></Link>
    </div>
  );
}

/** Hinweis bis 31.12.2026, Preis live aus dem START-39-Bundle. Ohne Preis kein Hinweis. */
function Start39Note() {
  const active = useStart39Active();
  const { bundles } = useRateBundles();
  const b = findBundle(bundles, "START 39");
  const price = (b?.terms?.find(t => t.id === START39_TERM_ID) ?? b?.terms?.find(t => t.termUnit === "MONTH" && t.termValue === 1))?.price;
  if (!active || !price) return null;
  return (
    <Link to="/start39" onClick={() => trackCta("cta_start39_hinweis")} className="mt-6 flex items-center justify-between gap-4 border-l-4 border-primary bg-card px-5 py-4 text-sm font-bold hover:bg-primary/10">
      <span>Noch bis 31.12.: START 39, Gym plus 4 Classes für {fmtPrice(price)} € dauerhaft.</span><ArrowRight className="h-4 w-4 shrink-0 text-primary" />
    </Link>
  );
}

export default function TarifCards({ place = "mitgliedschaft" }: { place?: string }) {
  const { bundles, error } = useRateBundles();
  const list = resolveAll(bundles);
  return (
    <div>
      {error ? (
        <p className="border-l-4 border-primary bg-card px-5 py-4 text-sm text-foreground/80">Die Preise laden gerade nicht. Lade die Seite neu oder schreib uns per WhatsApp.</p>
      ) : !bundles ? (
        <div className="grid gap-6 md:grid-cols-3" aria-busy="true" aria-label="Tarife laden">
          {TARIF_OFFERS.map(t => <div key={t.key} className={`h-[520px] border-2 bg-card ${t.highlight ? "border-primary" : "border-foreground/15"} ${mobileOrder(t.key)}`}><p className="p-7 font-display text-5xl text-foreground/20">{t.name}</p></div>)}
        </div>
      ) : list.length ? (
        <div className="grid gap-8 pt-4 md:grid-cols-3 md:items-center md:gap-5">
          {list.map(r => <div key={r.offer.key} className={`${mobileOrder(r.offer.key)} ${r.offer.highlight ? "md:z-10 md:-my-4" : ""}`}><Card r={r} place={place} /></div>)}
        </div>
      ) : null}
      {(!bundles || list.length > 0) && <p className="mt-8 text-center font-mono text-xs uppercase leading-relaxed tracking-[0.14em] text-foreground/60">{FOOT_LINE}</p>}
      <Start39Note />
    </div>
  );
}

/** Vergleichstabelle und Mitgliederpreise. Spalte SKILL hinterlegt. Ohne geladene Bundles alle drei Tarife, danach nur die buchbaren. */
export function TarifCompare() {
  const { bundles } = useRateBundles();
  const shown: TarifOffer[] = bundles ? resolveAll(bundles).map(r => r.offer) : [...TARIF_OFFERS];
  if (!shown.length) return null;
  const th = (t: TarifOffer) => `px-1 py-4 text-center font-display text-base font-normal tracking-wide sm:px-3 sm:text-2xl md:text-3xl ${t.highlight ? "bg-primary/15 text-primary" : "text-foreground/80"}`;
  const td = (t: TarifOffer) => `px-1 py-3.5 text-center text-[11px] sm:px-3 sm:text-sm ${t.highlight ? "bg-primary/10" : ""}`;
  return (
    <div className="space-y-12">
      <div>
        <table className="w-full table-fixed border-collapse text-xs sm:text-sm">
          <thead><tr className="border-b-2 border-foreground/10"><th className="w-[34%] py-4 pr-2 text-left font-mono text-[10px] font-normal uppercase tracking-[0.16em] text-foreground/50 sm:w-[36%] sm:pr-4 sm:text-[11px]"><span className="sr-only sm:not-sr-only">Was ist drin?</span></th>{shown.map(t => <th key={t.key} className={th(t)}>{t.name}</th>)}</tr></thead>
          <tbody>
            {COMPARE_ROWS.map(row => (
              <tr key={row.label} className="border-b border-foreground/[0.08]">
                <td className="py-3.5 pr-2 font-medium leading-snug text-foreground/75 sm:pr-4">{row.label}</td>
                {shown.map(t => { const v = row.value(t); return <td key={t.key} className={td(t)}>{v === true ? <Check className="mx-auto h-4 w-4 text-primary" aria-label="Ja" /> : v === "Nein" || v === "Keine" ? <span className="inline-flex items-center gap-1 font-bold text-foreground/40"><Minus className="hidden h-4 w-4 sm:block" aria-hidden="true" />{v}</span> : <span className="font-bold leading-snug text-primary">{v}</span>}</td>; })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div>
        <h3 className="font-display text-3xl uppercase md:text-4xl">Mitgliederpreise</h3>
        <p className="mt-1 text-sm text-foreground/60">Was du als Mitglied für Extras zahlst.</p>
        <div className="mt-5">
          <table className="w-full table-fixed border-collapse text-xs sm:text-sm">
            <thead><tr className="border-b-2 border-foreground/10"><th className="w-[34%] py-4 pr-2 text-left font-mono text-[10px] font-normal uppercase tracking-[0.16em] text-foreground/50 sm:w-[36%] sm:pr-4 sm:text-[11px]">Extra</th>{shown.map(t => <th key={t.key} className={th(t)}>{t.name}</th>)}</tr></thead>
            <tbody>
              {MEMBER_PRICE_ROWS.map(row => (
                <tr key={row.key} className="border-b border-foreground/[0.08]">
                  <td className="py-3.5 pr-2 font-medium leading-snug text-foreground/75 sm:pr-4">{row.label}</td>
                  {shown.map(t => <td key={t.key} className={`${td(t)} font-mono font-bold`}>{t.memberPrices[row.key]}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
