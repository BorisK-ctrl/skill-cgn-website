/*
 * Karten der Tarife GYM und SKILL (Auftrag Tarife 2027, D1 bis D5, D18, seit der Entscheidung von Boris am 14. und 15.12.2026 genau zwei).
 * Dieselbe Komponente auf /mitgliedschaft und der Startseite. Stil der Karten von /memberships (src/pages/Memberships.tsx): Rahmen, Etikett
 * oben, Preis in Mono, Haken-Liste, gelber Knopf.
 * Rechner: GYM links, SKILL rechts, gelb umrandet, breiter und mit mehr Luft. Handy: SKILL zuerst, darunter GYM.
 * Preise, Laufzeiten und Gebühren nur aus dem rate-bundle (src/lib/useTariffs.ts). Vor dem Laden Name, Satz und Inhalt ohne Preis, danach
 * nur buchbare Karten. Ohne buchbaren Tarif statt leerer Karten der Hinweis mit dem Weg zum Probetraining (TariffFallback).
 * Laufzeit-Schalter nur bei SKILL (GYM verkauft nur monatlich kündbar, Tariff.terms in src/config/offers.ts).
 * "Erster Monat 0 €" und "1 Monat geschenkt" nur, wenn Magicline den beitragsfreien ersten Monat bestätigt (ResolvedTerm.freeFirstMonth),
 * "Keine Aufnahmegebühr" nur bei flatFees 0.
 * Auch hier zu finden: Vergleichstabelle (TariffCompare) und Mitgliederpreise (MemberPricesTable), beide mit hinterlegter SKILL-Spalte.
 */
import { challengeOfferTexts, useChallengeOffer } from "@/config/challengeOffer";
import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, Dumbbell, ScanLine, X } from "lucide-react";
import { COMPARE_ROWS, MEMBER_PRICE_ROWS, MOBILE_ORDER, RECOMMENDED_LABEL, TARIFFS, TARIFF_TEXT, tariffPath, type CompareValue, type TariffKey, type TermSlot } from "@/config/offers";
import { priceText, type ResolvedTariff, type ResolvedTerm } from "@/lib/tariffs";
import { termName, feeLine } from "@/lib/tariffText";
import type { TariffsState } from "@/lib/useTariffs";
import { trackCta } from "@/lib/events";
import { GYM_DEAL_NOTE, useGymDeal } from "@/lib/gymDeal";

const ICONS: Record<TariffKey, typeof Dumbbell> = { gym: Dumbbell, skill: ScanLine };
/* Handy in MOBILE_ORDER (so steht es auch im Code), am Rechner per order GYM links, SKILL rechts */
const ORDER_CLASS: Record<TariffKey, string> = { gym: "order-2 md:order-1", skill: "order-1 md:order-2" };

/* Texte zu Laufzeit und Gebühr aus src/lib/tariffText.ts, gleich auf Formularseite und iPad */
const termLabel = termName;
const feeLabel = feeLine;

/** Laufzeit-Schalter "Monatlich kündbar" oder "12 Monate" (mit bestätigtem Geschenk "12 Monate, 1 Monat geschenkt"). Nur zeigen, wenn
 *  beide Laufzeiten gültig sind (t.m1 und t.m12). Karten und Formularseite /mitgliedschaft/<tarif>. */
export function TermSwitch({ t, value, onChange, className = "mt-5" }: { t: ResolvedTariff; value: TermSlot | undefined; onChange: (s: TermSlot) => void; className?: string }) {
  /* Six Week Challenge inklusive bei 12 Monaten, bis 14.01.2027 (src/config/challengeOffer.ts). Hinweis direkt am Schalter, in beiden Stellungen. */
  const offer = useChallengeOffer() && !!t.m12 && !!t.m1;
  return (
    <>
    <div className={`${className} grid grid-cols-2 gap-1 border-2 border-foreground/20 bg-background p-1`} role="radiogroup" aria-label={`Laufzeit ${t.name}`}>
      {(["m1", "m12"] as const).map(s => { const on = value === s; const rt = t[s]; return rt ? (
        <button key={s} type="button" role="radio" aria-checked={on} onClick={() => onChange(s)} className={`min-h-[44px] px-2 py-2 font-sans text-[11px] font-black uppercase leading-tight tracking-wider transition-colors duration-200 ${on ? "bg-primary text-primary-foreground" : "text-foreground/60 hover:text-foreground"}`}>{termLabel(rt)}</button>
      ) : null; })}
    </div>
    {offer && <p className={`mt-2 border-l-4 border-primary bg-primary/10 px-3 py-2 font-sans text-xs font-bold leading-snug text-foreground ${className.includes("max-w-md") ? "max-w-md" : ""}`} role="note">{value === "m12" ? challengeOfferTexts().hintM12 : challengeOfferTexts().hintM1}</p>}
    </>
  );
}

/** Spalten für Vergleich und Mitgliederpreise: vor dem Laden alle, danach die buchbaren, ohne buchbaren Tarif keine. */
export const tariffColumns = (s: TariffsState): ResolvedTariff[] => (s.status === "loading" ? s.all : s.status === "ready" ? s.tariffs : []);
/** Überschrift nach Zahl der buchbaren Tarife, vor dem Laden wie mit allen (TARIFFS, gleich im Prerender). Zwei Tarife: "Zwei Tarife. Ein
 *  Ziel." (Auftrag 15.12.2026), auf der Startseite und auf /mitgliedschaft. */
export function tariffHeadline(s: TariffsState): [string, string] {
  const n = s.status === "loading" ? TARIFFS.length : s.tariffs.length;
  return n === 2 ? ["Zwei Tarife.", "Ein Ziel."] : n === 1 ? ["Ein Tarif.", "Dein Start."] : ["Mitgliedschaft.", "Bei SKILL CGN."];
}
/** Karten zeigen? Nein bei Fehler oder ohne buchbaren Tarif, dann TariffFallback. */
export const showCards = (s: TariffsState) => s.status === "loading" || (s.status === "ready" && s.tariffs.length > 0);

function TariffCard({ t, place, promoCta }: { t: ResolvedTariff; place: "mitgliedschaft" | "home"; promoCta: boolean }) {
  const [want, setWant] = useState<TermSlot>("m1");
  const rt = t[want] ?? t.main;
  const hi = t.highlight;
  const Icon = ICONS[t.key];
  const both = !!(t.m1 && t.m12);
  /* Neujahrsangebot GYM 29 mit Streichpreis, bis 29.01.2027 (src/lib/gymDeal.ts) */
  const deal = useGymDeal(t.key === "gym" ? rt?.price : null);
  return (
    <article aria-labelledby={`tarif-${place}-${t.key}`} className={`relative flex h-full flex-col border-2 bg-card p-6 ${hi ? "border-primary md:px-10 md:py-12" : "border-foreground/15 md:p-8"}`}>
      {hi && <div className="absolute -top-px left-0 right-0 h-1 bg-primary" aria-hidden="true" />}
      {hi && <p className="absolute -top-4 left-1/2 -translate-x-1/2 whitespace-nowrap bg-primary px-5 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-primary-foreground">{RECOMMENDED_LABEL}</p>}
      <div className="mb-5">
        <span className={`mb-3 inline-flex h-10 w-10 items-center justify-center ${hi ? "bg-primary text-primary-foreground" : "bg-foreground/10 text-foreground/60"}`} aria-hidden="true"><Icon className="h-5 w-5" /></span>
        <h3 id={`tarif-${place}-${t.key}`} className={`font-display uppercase leading-none tracking-tight ${hi ? "text-5xl" : "text-4xl"}`}>{t.name}</h3>
        <p className="mt-2 font-sans text-sm font-bold text-foreground/80 md:text-base">{t.claim}</p>
      </div>

      <div className="mb-6 border-b border-foreground/10 pb-6">
        {rt && deal ? (
          <>
            <p className="mb-3 inline-block bg-primary px-3 py-1.5 font-sans text-[11px] font-black uppercase tracking-wider text-primary-foreground">{GYM_DEAL_NOTE}</p>
            <p className="font-mono text-base font-bold text-foreground/60"><span className="sr-only">Regulär </span><s className="decoration-primary decoration-2">{priceText(rt.price)} € {TARIFF_TEXT.perMonth}</s></p>
            <p className="mt-2 flex flex-wrap items-end gap-x-2 gap-y-1">
              <span className="sr-only">Jetzt </span><span className="font-mono text-6xl font-black leading-none tracking-tight text-primary">{priceText(deal.price)}</span>
              <span className="mb-1 font-mono text-sm font-bold uppercase text-foreground/60">€ {deal.every}</span>
            </p>
          </>
        ) : rt ? (
          <p className="flex items-end gap-2">
            <span className={`font-mono font-black leading-none tracking-tight ${hi ? "text-6xl text-primary" : "text-5xl text-foreground"}`}>{priceText(rt.price)}</span>
            <span className="mb-1 font-mono text-sm font-bold uppercase text-foreground/60">€ {TARIFF_TEXT.perMonth}</span>
          </p>
        ) : (
          <p className="flex items-end gap-2"><span className={`block bg-foreground/10 ${hi ? "h-[60px] w-28" : "h-12 w-24"}`} aria-hidden="true" /><span className="sr-only">Preis wird geladen</span></p>
        )}
        {/* Laufzeit: Schalter nur mit gültigem 12-Monats-Term (nur SKILL verkauft 12 Monate), sonst die eine Laufzeit als Text */}
        {both ? (
          <TermSwitch t={t} value={rt?.slot} onChange={setWant} />
        ) : rt ? (
          <p className="mt-5 flex min-h-[48px] items-center border-2 border-foreground/10 px-3 font-sans text-[11px] font-black uppercase tracking-wider text-foreground/70">{termLabel(rt)}</p>
        ) : <div className="mt-5 h-12 border-2 border-foreground/10" aria-hidden="true" />}
        <p className="mt-3 min-h-[1.25rem] font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-primary">{rt?.slot === "m12" && rt.freeFirstMonth ? TARIFF_TEXT.freeFirstMonth : ""}</p>
        <p className="min-h-[1.25rem] font-mono text-[11px] uppercase tracking-[0.14em] text-foreground/50">{rt ? feeLabel(rt) : ""}</p>
      </div>

      <ul className="flex-1 space-y-3">
        {t.items.map(i => <li key={i} className="flex items-start gap-3"><span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center bg-primary/20" aria-hidden="true"><Check className="h-3 w-3 text-primary" /></span><span className="font-sans text-sm text-foreground/80">{i}</span></li>)}
      </ul>

      <Link to={deal ? deal.path : tariffPath(t.key, rt?.slot)} data-promo-cta={promoCta && hi ? true : undefined} onClick={() => trackCta(`cta_${t.key}_${place === "home" ? "startseite" : "karte"}`)}
        className={`campaign-button mt-8 inline-flex w-full items-center justify-center gap-2 font-sans font-black uppercase tracking-widest ${hi ? "bg-primary py-5 text-sm text-primary-foreground hover:bg-white" : "border-2 border-primary py-4 text-xs text-primary hover:bg-primary hover:text-primary-foreground"}`}>
        {TARIFF_TEXT.cta} <ArrowRight className="h-4 w-4" />
      </Link>
    </article>
  );
}

/** Hinweis statt Karten: rate-bundle nicht erreichbar oder kein Tarif buchbar. Auch für die Formularseiten /mitgliedschaft/<tarif>. */
export function TariffFallback({ reason, className = "" }: { reason: "error" | "none"; className?: string }) {
  return (
    <div className={`mx-auto max-w-2xl border-2 border-primary bg-card p-6 md:p-8 ${className}`} role="status">
      <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-primary">Mitgliedschaft</p>
      <h3 className="mt-3 font-display text-3xl uppercase leading-none md:text-4xl">{reason === "error" ? "Die Preise laden gerade nicht." : "Gerade nicht online buchbar."}</h3>
      <p className="mt-3 font-sans text-sm leading-relaxed text-foreground/70 md:text-base">{reason === "error"
        ? "Lade die Seite gleich noch einmal. Oder komm zum kostenlosen Probetraining, dort zeigen wir dir alles."
        : "Komm zum kostenlosen Probetraining, dort zeigen wir dir alles und beraten dich zum Tarif."}</p>
      <Link to="/probetraining" onClick={() => trackCta("cta_probetraining_tarife")} className="campaign-button mt-6 inline-flex min-h-12 items-center gap-3 bg-primary px-6 py-3 font-sans text-sm font-black uppercase tracking-widest text-primary-foreground hover:bg-white">Probetraining buchen <ArrowRight className="h-4 w-4" /></Link>
    </div>
  );
}

/** Die Karten. promoCta: Knopf der SKILL-Karte zählt als Angebotsknopf der Seite (feste Leiste mobil blendet sich dann aus). */
export default function TariffCards({ state, place, promoCta = false }: { state: TariffsState; place: "mitgliedschaft" | "home"; promoCta?: boolean }) {
  if (state.status === "error") return <TariffFallback reason="error" />;
  if (!showCards(state)) return <TariffFallback reason="none" />;
  const shown = (state.status === "loading" ? state.all : state.tariffs);
  const cards = MOBILE_ORDER.map(k => shown.find(t => t.key === k)).filter((t): t is ResolvedTariff => !!t);
  /* Zwei Karten: GYM links schmaler, SKILL rechts breiter. Vor dem Laden dieselben zwei Karten mit Platzhaltern, also kein Sprung danach. */
  const cols = cards.length === 2 ? "md:mx-auto md:max-w-5xl md:grid-cols-[1fr_1.25fr]" : "md:mx-auto md:max-w-md";
  return (
    <div className={`grid gap-10 pt-4 md:items-stretch md:gap-6 md:pt-8 ${cols}`}>
      {cards.map(t => <div key={t.key} className={`relative ${ORDER_CLASS[t.key]} ${t.highlight ? "md:-my-4" : ""}`}><TariffCard t={t} place={place} promoCta={promoCta} /></div>)}
    </div>
  );
}

/** Zeile unter allen Karten und das Kleingedruckte: "Monatlich kündbar. Keine Aufnahmegebühr." (Auftrag 15.12.2026). Jeder Teil nur, wenn
 *  er für alle gezeigten Tarife stimmt, der zweite nur, wenn keine gezeigte Laufzeit eine Aufnahmegebühr hat (flatFees 0). Der geschenkte
 *  Monat steht nur am Schalter von SKILL, nicht in dieser Zeile. */
export function TariffNotes({ state }: { state: TariffsState }) {
  const deal = useGymDeal(state.get("gym")?.m1?.price);
  if (!showCards(state)) return null;
  const list = state.tariffs;
  const terms = list.flatMap(t => [t.m1, t.m12]).filter((x): x is ResolvedTerm => !!x);
  const parts = state.status !== "ready" || !list.length ? [] : [
    list.every(t => t.m1) ? `${TARIFF_TEXT.m1}.` : "",
    terms.every(rt => rt.fee === 0) ? `${TARIFF_TEXT.noFee}.` : "",
  ].filter(Boolean);
  return (
    <div className="mt-12 text-center">
      <p className="min-h-[1.75rem] font-sans text-base font-bold text-foreground/85 md:text-lg">{parts.join(" ")}</p>
      <p className="mt-2 font-sans text-xs text-foreground/45">Alle Preise inklusive Mehrwertsteuer. {deal ? `Abrechnung jeden Monat, beim Neujahrsangebot GYM ${deal.every}.` : "Abrechnung jeden Monat."} 14 Tage Widerruf beim Onlineabschluss.</p>
    </div>
  );
}

function Cell({ v }: { v: CompareValue }) {
  if (v === true) return <><Check className="mx-auto h-5 w-5 text-primary" aria-hidden="true" /><span className="sr-only">Ja</span></>;
  if (v === false) return <span className="inline-flex items-center gap-1 font-sans text-[11px] font-bold text-foreground/45 sm:text-xs"><X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />Nein</span>;
  return <span className="block font-sans text-[11px] font-bold leading-tight text-foreground sm:text-xs md:text-sm">{v}</span>;
}
const th = (hi: boolean) => `border-b-2 px-1 py-4 text-center font-display text-base font-normal uppercase tracking-wide sm:px-3 sm:text-xl md:text-2xl ${hi ? "border-primary bg-primary/10 text-primary" : "border-foreground/10 text-foreground/80"}`;

/** Laufzeit im Vergleich, nur aus den Laufzeiten im rate-bundle: "Monatlich kündbar", mit 12 Monaten "Monatlich kündbar oder 12 Monate",
 *  mit bestätigtem Geschenk "Monatlich kündbar oder 12 Monate, 1 Monat geschenkt". Vor dem Laden leer. */
export const compareTermText = (t: ResolvedTariff) => [t.m1, t.m12].filter((x): x is ResolvedTerm => !!x).map(termLabel).join(" oder ");

/** Vergleichstabelle, Zeilen aus COMPARE_ROWS, Spalte SKILL hinterlegt. */
export function TariffCompare({ state }: { state: TariffsState }) {
  const cols = tariffColumns(state);
  if (!cols.length) return null;
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[340px] table-fixed border-collapse text-sm">
        <caption className="sr-only">Vergleich der Tarife</caption>
        <thead><tr>
          <th scope="col" className="w-[30%] border-b-2 border-foreground/10 py-4 pr-2 text-left font-mono text-[10px] font-normal uppercase tracking-[0.22em] text-foreground/50 sm:pr-4">Leistung</th>
          {cols.map(t => <th key={t.key} scope="col" className={th(t.highlight)}>{t.name}</th>)}
        </tr></thead>
        <tbody>
          {COMPARE_ROWS.map(r => (
            <tr key={r.label} className="border-b border-foreground/[0.08]">
              <th scope="row" className="py-4 pr-2 text-left font-sans text-xs font-medium text-foreground/75 sm:pr-4 sm:text-sm">{r.label}</th>
              {cols.map(t => <td key={t.key} className={`px-1 py-4 text-center sm:px-3 ${t.highlight ? "bg-primary/10" : ""}`}><Cell v={r.values === "laufzeit" ? compareTermText(t) : r.values[t.key]} /></td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Mitgliederpreise (Texte aus src/config/offers.ts, keine Magicline-Preise), Spalte SKILL hinterlegt. Darunter der Link auf die Seite
 *  Personal Training (eigenes Produkt mit eigenen Preisen, Auftrag 15.12.2026). */
export function MemberPricesTable({ state }: { state: TariffsState }) {
  const cols = tariffColumns(state);
  if (!cols.length) return null;
  return (
    <>
      <div className="relative overflow-x-auto">
        <table className="w-full min-w-[340px] table-fixed border-collapse text-sm">
          <caption className="sr-only">Mitgliederpreise</caption>
          <thead><tr>
            <th scope="col" className="w-[30%] border-b-2 border-foreground/10 py-4 pr-2 text-left font-mono text-[10px] font-normal uppercase tracking-[0.22em] text-foreground/50 sm:pr-4">Extra</th>
            {cols.map(t => <th key={t.key} scope="col" className={th(t.highlight)}>{t.name}</th>)}
          </tr></thead>
          <tbody>
            {MEMBER_PRICE_ROWS.map(r => { const [main, ...rest] = r.label.split(", "); return (
              <tr key={r.key} className="border-b border-foreground/[0.08]">
                <th scope="row" className="py-4 pr-2 text-left font-sans text-xs font-medium text-foreground/75 sm:pr-4 sm:text-sm">{main}{rest.length > 0 && <span className="mt-0.5 block font-mono text-[10px] uppercase tracking-[0.14em] text-foreground/45">{rest.join(", ")}</span>}</th>
                {cols.map(t => <td key={t.key} className={`px-1 py-4 text-center font-mono text-xs font-bold sm:px-3 sm:text-sm ${t.highlight ? "bg-primary/10 text-primary" : "text-foreground"}`}>{t.memberPrices[r.key]}</td>)}
              </tr>
            ); })}
          </tbody>
        </table>
      </div>
      <Link to="/personal-training" onClick={() => trackCta("cta_pt_mitgliederpreise")} className="mt-6 inline-flex min-h-[44px] items-center gap-2 font-sans text-xs font-black uppercase tracking-widest text-primary hover:underline">
        Personal Training ansehen <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </>
  );
}
