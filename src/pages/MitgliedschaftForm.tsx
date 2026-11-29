/*
 * /mitgliedschaft/:tarif (gym, skill, performance): Abschluss eines Tarifs, gleicher dreistufiger Ablauf wie /start39 und /blackweek
 * (StartCheckout: Kontakt, Adresse und Start, SEPA mit Unterschrift). createContract mit dem Term des gewählten Bundles.
 * Laufzeit über ?laufzeit=12 vorwählbar, auf der Seite umschaltbar. ViewContent beim Öffnen mit content_name GYM, SKILL oder PERFORMANCE.
 * InitiateCheckout beim Absenden von Schritt 1, Purchase auf /mitgliedschaft/danke.
 */
import { useEffect, useState } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Check, ShieldCheck } from "lucide-react";
import StartCheckout from "@/components/StartCheckout";
import { usePageMeta } from "@/lib/meta";
import { useViewContent } from "@/lib/viewContent";
import { useRateBundles, fmtPrice, feeSum } from "@/lib/useRateBundles";
import { resolveKey, defaultMonths, firstMonthFree, type Months } from "@/lib/tarife2027";
import { tarifOffer, TERM_LABEL, FIRST_MONTH_FREE, FOOT_LINE, type TarifKey } from "@/config/offers";
import { WHATSAPP, termCancel } from "@/lib/magicline";
import { useResume } from "@/pages/Start39";

export default function MitgliedschaftForm() {
  const { tarif = "" } = useParams();
  const offer = tarifOffer(tarif);
  const [params] = useSearchParams();
  const wish: Months | undefined = params.get("laufzeit") === "12" ? 12 : params.get("laufzeit") === "1" ? 1 : undefined;
  const { bundles, error } = useRateBundles();
  const r = offer ? resolveKey(bundles, offer.key as TarifKey) : null;
  const [months, setMonths] = useState<Months | null>(null);
  useEffect(() => { if (r && (months == null || !r.terms[months])) setMonths(defaultMonths(r, wish)); }, [r, months, wish]);
  const resume = useResume();
  /* Rückkehr aus der Erinnerungsmail mit gespeicherter Laufzeit */
  useEffect(() => { if (resume?.months === 12 || resume?.months === 1) setMonths(resume.months as Months); }, [resume]);
  const term = r && months ? r.terms[months] ?? null : null;
  usePageMeta(`${offer?.name ?? "Mitgliedschaft"} abschließen, SKILL CGN`, `${offer?.name ?? "Mitgliedschaft"} bei SKILL CGN in Köln online abschließen. Drei Schritte, monatlich kündbar, keine Aufnahmegebühr.`, "noindex,nofollow");
  useViewContent(offer && term ? `form-${offer.key}` : null, () => ({ content_name: offer!.name, content_category: "Membership", value: term?.price, currency: "EUR" }));

  if (!offer) return <Navigate to="/mitgliedschaft" replace />;
  const p = term ? fmtPrice(term.price) : "";
  const free = months === 12 && firstMonthFree(term);
  const fee = feeSum(term);
  const box = (title: string, text: React.ReactNode) => (
    <div className="border-2 border-primary bg-card p-6"><div className="flex items-start gap-4"><ShieldCheck className="h-7 w-7 shrink-0 text-primary" /><div><p className="font-bold uppercase tracking-[0.12em]">{title}</p><p className="mt-3 text-sm leading-relaxed text-foreground/70">{text}</p></div></div></div>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="container grid gap-10 py-10 md:py-16 lg:grid-cols-[0.8fr_1fr] lg:gap-16">
        <div>
          <Link to="/mitgliedschaft" className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-primary hover:underline"><ArrowLeft className="h-4 w-4" /> Alle Mitgliedschaften</Link>
          <p className="mt-8 font-mono text-[10px] uppercase tracking-[0.22em] text-primary">Deine Mitgliedschaft</p>
          <h1 className="mt-3 font-display text-7xl uppercase leading-[0.85] md:text-8xl">{offer.name}</h1>
          <p className="mt-3 text-lg font-bold text-foreground/80">{offer.claim}</p>
          {term && <>
            <p className="mt-6 flex items-end gap-2"><span className="font-mono text-6xl font-bold leading-none">{p}</span><span className="mb-1 font-mono text-sm text-foreground/60">€ im Monat</span></p>
            {free && <p className="mt-2 font-mono text-xs font-bold uppercase tracking-[0.14em] text-primary">{FIRST_MONTH_FREE}</p>}
          </>}
          <ul className="mt-6 space-y-3">{offer.items.map(i => <li key={i} className="flex items-start gap-3 text-sm text-foreground/85"><span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center bg-primary/20"><Check className="h-3 w-3 text-primary" /></span>{i}</li>)}</ul>
          {r && months && (r.terms[1] && r.terms[12] ? (
            <div className="mt-6 grid max-w-md grid-cols-2 gap-1 border-2 border-foreground/20 bg-background p-1" role="radiogroup" aria-label="Laufzeit">
              {([1, 12] as Months[]).map(m => <button key={m} type="button" role="radio" aria-checked={months === m} onClick={() => setMonths(m)} className={`min-h-11 px-2 py-2 text-[11px] font-black uppercase leading-tight tracking-wide ${months === m ? "bg-primary text-primary-foreground" : "text-foreground/60 hover:text-foreground"}`}>{TERM_LABEL[m]}</button>)}
            </div>
          ) : <p className="mt-6 font-mono text-[11px] uppercase tracking-[0.14em] text-foreground/60">{TERM_LABEL[months]}</p>)}
          <p className="mt-6 text-xs leading-relaxed text-foreground/50">{FOOT_LINE}</p>
        </div>

        <div id="formular" className="scroll-mt-24">
          {error ? box("Gerade nicht erreichbar", <>Das Mitgliedersystem antwortet nicht. Lade die Seite neu oder schreib uns per <a href={WHATSAPP} className="underline">WhatsApp</a>.</>)
            : !bundles ? <div className="h-[520px] border border-white/10 bg-[#1a2224]" aria-busy="true" />
            : !r || !term || !months ? box("Gerade nicht buchbar", <>{offer.name} kann gerade nicht online gebucht werden. <Link to="/mitgliedschaft" className="underline">Zu allen Mitgliedschaften</Link> oder schreib uns per <a href={WHATSAPP} className="underline">WhatsApp</a>.</>)
            : (
              <StartCheckout term={term} offerName={offer.name} path={`/mitgliedschaft/${offer.key}`} months={months} resume={resume}
                priceLine={`${p} € im Monat, ${TERM_LABEL[months].toLowerCase()}${free ? ", erster Monat 0 €" : ""}`}
                billing="monatlich" initiateOnStep1 utmContent successPath="/mitgliedschaft/danke"
                notes={{ lead: `${offer.name} Website, Schritt 1 abgeschickt`, contract: `Onlineabschluss ${offer.name}, ${TERM_LABEL[months]}` }}
                summary={[
                  { label: "Tarif", value: offer.name },
                  { label: "Laufzeit", value: TERM_LABEL[months] },
                  { label: "Preis", value: `${p} € im Monat` },
                  ...(free ? [{ label: "Erster Monat", value: "0 €" }] : []),
                  { label: "Aufnahmegebühr", value: fee > 0 ? `${fmtPrice(fee)} €` : "Keine" },
                  { label: "Kündigung", value: termCancel(term) },
                  { label: "Abrechnung", value: "Monatlich" },
                ]}
                cancelNote={months === 12 ? `12 Monate Laufzeit${free ? ", der erste Monat ist beitragsfrei" : ""}. Abrechnung monatlich.` : "Monatlich kündbar. Abrechnung monatlich."} />
            )}
        </div>
      </div>
    </div>
  );
}
