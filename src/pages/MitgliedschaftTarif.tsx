/*
 * /mitgliedschaft/gym, /mitgliedschaft/skill: Formularseite je Tarif (Auftrag Tarife 2027, D5, D6, D7, D16). Noindex.
 * Unbekannter Tarif: zur Übersicht. /mitgliedschaft/performance (seit 15.12.2026 nicht mehr im Verkauf) leitet mit Query auf /mitgliedschaft
 * (GONE in src/lib/redirects.ts, Route in src/App.tsx). Ohne buchbaren Tarif (oder rate-bundle nicht erreichbar) statt des Formulars der
 * Hinweis mit dem Weg zum Probetraining (TariffFallback). Daten: useTariff(key) aus src/lib/useTariffs.ts, Preise, Laufzeiten und Gebühren
 * nur aus dem rate-bundle.
 * Laufzeit: ?laufzeit=12 (Knopf der Karte mit 12 Monaten) wählt 12 Monate, sonst monatlich kündbar. GYM gibt es nur monatlich kündbar, dort
 * gilt ?laufzeit=12 nicht (termFor fällt auf die eine Laufzeit zurück). Ohne Angabe in der Adresse gilt bei
 * ?resume=TOKEN (Erinnerungsmail) die Laufzeit aus Schritt 1. Der Schalter auf der Seite schreibt die Wahl in die Adresse (übersteht Neuladen).
 * Formular: src/components/StartCheckout.tsx mit offerName = Tarifname, path = /mitgliedschaft/<tarif> (eigener sessionStorage und eigene
 * Tracking-Sperren je Tarif), Term = gewählte Laufzeit aus Magicline, Zusammenfassung Tarif, Laufzeit, Preis im Monat, Erster Monat 0 €
 * (nur bestätigt, 12 Monate), Aufnahmegebühr, Kündigung, Start. Später starten ohne "Deal sichern", der Satz dazu ohne "Erste Abbuchung zum
 * Startdatum", wenn Magicline den Gratismonat bestätigt. Nach dem Abschluss /mitgliedschaft/danke (src/pages/MitgliedschaftDanke.tsx).
 * Tracking: ViewContent mit dem Tarifnamen einmal beim Öffnen, sobald der Tarif buchbar ist, nur nach Zustimmung. Im Testmodus
 * (src/lib/testmode.ts, Netlify-Vorschau) nichts davon, auch kein Laden der Erinnerungsdaten.
 */
import { useEffect, useRef } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Check } from "lucide-react";
import { usePageMeta } from "@/lib/meta";
import { isTariffKey, tariffByKey, TARIFF_TEXT, type TariffKey, type TermSlot } from "@/config/offers";
import { useTariff } from "@/lib/useTariffs";
import { priceText, termFor } from "@/lib/tariffs";
import { closingNote, feeLine, freeMonth, laterHint, priceLine, summaryRows, termName, trustLine, LATER_LABEL, TARIFF_BILLING } from "@/lib/tariffText";
import { TariffFallback, TermSwitch } from "@/components/TariffCards";
import StartCheckout from "@/components/StartCheckout";
import { useResume } from "@/lib/useResume";
import { testModeActive } from "@/lib/testmode";
import { afterConsent, track } from "@/lib/pixel";
import { useGymDeal } from "@/lib/gymDeal";

const badge = "mb-4 block font-mono text-[10px] uppercase tracking-[0.22em] text-primary";

export default function MitgliedschaftTarif() {
  const { tarif } = useParams();
  const [params] = useSearchParams();
  const key = (tarif || "").toLowerCase();
  if (!isTariffKey(key)) return <Navigate to="/mitgliedschaft" replace />;
  return <TarifForm key={key} tkey={key} laufzeit={params.get("laufzeit")} />;
}

function TarifForm({ tkey, laufzeit }: { tkey: TariffKey; laufzeit: string | null }) {
  const base = tariffByKey(tkey);
  usePageMeta(`${base.name} abschließen, SKILL CGN`, `Mitgliedschaft ${base.name} online abschließen. Drei Schritte, alle Bedingungen vorher sichtbar.`, "noindex,nofollow");
  const { status, tariff } = useTariff(tkey);
  const [, setParams] = useSearchParams();
  const resume = useResume(testModeActive);
  /* ?laufzeit=12 oder ?laufzeit=1 aus Karte oder Schalter, sonst die Laufzeit aus Schritt 1 (Erinnerungsmail), sonst monatlich kündbar */
  const wanted: TermSlot = laufzeit ? (laufzeit === "12" ? "m12" : "m1") : resume?.months === 12 ? "m12" : "m1";
  const rt = termFor(tariff, wanted);
  const both = !!(tariff?.m1 && tariff?.m12);
  /* Neujahrsangebot GYM 29 bis 29.01.2027: wer direkt hier landet, sieht den günstigeren Weg (src/lib/gymDeal.ts) */
  const deal = useGymDeal(tkey === "gym" ? rt?.price : null);
  const choose = (s: TermSlot) => setParams(p => { const n = new URLSearchParams(p); n.set("laufzeit", s === "m12" ? "12" : "1"); return n; }, { replace: true });

  /* ViewContent mit dem Tarifnamen, einmal beim Öffnen der Seite, sobald der Tarif buchbar ist. Nur nach Zustimmung, nie im Testmodus. */
  const vc = useRef<{ name: string; price: number } | null>(null);
  vc.current = rt ? { name: base.name, price: rt.price } : null;
  const ready = !!rt;
  useEffect(() => {
    if (!ready || testModeActive()) return;
    return afterConsent(() => { const d = vc.current; if (d) track("ViewContent", { content_name: d.name, content_category: "Membership", value: d.price, currency: "EUR" }); });
  }, [ready]);

  if (status === "error") return <section className="container py-16 md:py-24"><TariffFallback reason="error" /></section>;
  if (status === "ready" && !tariff) return <section className="container py-16 md:py-24"><TariffFallback reason="none" /></section>;

  return (
    <section className="container py-10 md:py-16">
      <div className="lg:grid lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-14">
        {/* ── TARIF ── */}
        <div className="min-w-0 lg:sticky lg:top-28 lg:self-start">
          <Link to="/mitgliedschaft" className="mb-8 inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.22em] text-foreground/55 hover:text-primary"><ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Alle Tarife</Link>
          <p className={badge}>Mitgliedschaft</p>
          <h1 className="font-display text-6xl uppercase leading-[0.86] tracking-tight md:text-8xl">{base.name}</h1>
          <p className="mt-3 font-sans text-lg font-bold text-foreground/80">{base.claim}</p>

          <div className="mt-6 border-b border-foreground/10 pb-6">
            {rt ? (
              <p className="flex items-end gap-2">
                <span className="font-mono text-6xl font-black leading-none tracking-tight text-primary">{priceText(rt.price)}</span>
                <span className="mb-1 font-mono text-sm font-bold uppercase text-foreground/60">€ {TARIFF_TEXT.perMonth}</span>
              </p>
            ) : (
              <p className="flex items-end gap-2"><span className="block h-[60px] w-28 bg-foreground/10" aria-hidden="true" /><span className="sr-only">Preis wird geladen</span></p>
            )}
            {/* Laufzeit: Schalter nur mit gültigem 12-Monats-Term, sonst die eine Laufzeit als Text */}
            {tariff && both ? (
              <TermSwitch t={tariff} value={rt?.slot} onChange={choose} className="mt-5 max-w-md" />
            ) : rt ? (
              <p className="mt-5 flex min-h-[48px] max-w-md items-center border-2 border-foreground/10 px-3 font-sans text-[11px] font-black uppercase tracking-wider text-foreground/70">{termName(rt)}</p>
            ) : <div className="mt-5 h-12 max-w-md border-2 border-foreground/10" aria-hidden="true" />}
            <p className="mt-3 min-h-[1.25rem] font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-primary">{freeMonth(rt) ? TARIFF_TEXT.freeFirstMonth : ""}</p>
            <p className="min-h-[1.25rem] font-mono text-[11px] uppercase tracking-[0.14em] text-foreground/50">{rt ? feeLine(rt) : ""}</p>
          </div>

          {deal && <Link to={deal.path} className="mt-6 block max-w-md bg-primary px-4 py-3 font-sans text-sm font-black leading-snug text-primary-foreground hover:bg-white">Neukunde? GYM gibt es bis 29.01. für {priceText(deal.price)} € {deal.every}. Zum Neujahrsangebot</Link>}
          <ul className="mt-6 space-y-3">
            {base.items.map(i => <li key={i} className="flex items-start gap-3"><span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center bg-primary/20" aria-hidden="true"><Check className="h-3 w-3 text-primary" /></span><span className="font-sans text-sm text-foreground/80 md:text-base">{i}</span></li>)}
          </ul>
          <p className="mt-6 font-sans text-xs leading-relaxed text-foreground/45">Alle Preise inklusive Mehrwertsteuer. Abrechnung jeden Monat. Du startest sofort oder bis zu 8 Wochen später. 14 Tage Widerruf beim Onlineabschluss.</p>
        </div>

        {/* ── FORMULAR ── */}
        <div id="formular" className="mt-10 min-w-0 scroll-mt-24 lg:mt-0">
          {tariff && rt ? (
            <StartCheckout term={rt.term} offerName={tariff.name} path={`/mitgliedschaft/${tariff.key}`} months={rt.months} priceLine={priceLine(rt)} resume={resume}
              summary={summaryRows(tariff, rt)} cancelNote={closingNote(rt)} successPath="/mitgliedschaft/danke" testMode
              notes={{ lead: `${tariff.name} Website, Schritt 1 abgeschickt`, contract: `Onlineabschluss ${tariff.name}, ${rt.slot === "m1" ? "monatlich kündbar" : "12 Monate"}` }}
              billing={TARIFF_BILLING} priceUnit={TARIFF_TEXT.perMonth} trustNote={trustLine(rt)} laterLabel={LATER_LABEL} laterHint={latest => laterHint(rt, latest)} />
          ) : (
            <div className="border border-white/10 bg-[#1a2224] p-5 md:p-7" aria-busy="true">
              <span className="sr-only">Formular wird geladen</span>
              <div className="h-9 w-3/4 bg-white/10" aria-hidden="true" />
              <div className="mt-3 h-3 w-1/2 bg-white/5" aria-hidden="true" />
              <div className="mt-6 flex gap-1" aria-hidden="true">{[1, 2, 3].map(i => <div key={i} className="h-1 flex-1 bg-white/10" />)}</div>
              <div className="mt-6 grid grid-cols-2 gap-3" aria-hidden="true"><div className="h-[52px] bg-white/5" /><div className="h-[52px] bg-white/5" /></div>
              <div className="mt-4 h-[52px] bg-white/5" aria-hidden="true" />
              <div className="mt-4 h-[52px] bg-white/5" aria-hidden="true" />
              <div className="mt-4 h-14 bg-white/10" aria-hidden="true" />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
