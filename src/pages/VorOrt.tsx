/*
 * /vor-ort: Vertragsabschluss am Tresen auf dem iPad, zwei Modi.
 * Team-Modus: Tarif, Laufzeit, Start und Kürzel wählen, dann "iPad an Kunden übergeben".
 * Kunden-Modus: nur ein Angebot, drei kurze Schritte, Unterschrift, fertig. Keine Links nach außen, kein Hinweis auf "zu Hause",
 * kein Tarifvergleich, kein Tracking. Nach dem Abschluss Willkommensbild, nach 30 Sekunden oder per Tipp zurück ins Team.
 * Vertrag entsteht sofort in Magicline (Connect API), Zahlart SEPA. Noindex, nur per Link.
 * Black Week (bis 30.11.2026, Boris 19.11.): Deal steht vorn und ist vorausgewählt, Kundenansicht wie /blackweek (Gym Only ohne Kurse,
 * 0 € Aufnahmegebühr aus dem rate-bundle). Ab 1.12. verschwindet er von selbst.
 * Start (Boris 27.11.2026): für jeden Tarif, auch die Black Week, heute vorbelegt und bis höchstens 8 Wochen später wählbar. Abschluss der
 * Black Week nur bis 30.11., der Start darf danach liegen (Magicline-Vorschau nimmt ihn an, Preis bleibt).
 * START 39 (1214568070) und BACK 39 (1214725300) enden ebenfalls am 30.11.2026 (src/lib/campaigns.ts): ab 1.12. stehen sie nicht mehr in der
 * Liste, auch wenn Magicline sie noch führt (Prüfung per ID und Name). Vorausgewählt ist dann das erste verbleibende Angebot.
 * Tarifleiter ab 1.12.2026 00:00 Berliner Zeit (Auftrag Tarife 2027, D13): nur noch GYM, SKILL, PERFORMANCE (src/config/offers.ts, gegen das
 * rate-bundle aufgelöst wie auf der Website, src/lib/tariffs.ts), je mit beiden Laufzeiten, dazu START 39, solange es läuft. Vorausgewählt
 * ist SKILL. Kundenansicht mit Satz, Inhalt und Texten der Tarife (src/lib/tariffText.ts), Abrechnung jeden Monat. Ist keiner der drei
 * Tarife buchbar, bleibt die bisherige Liste, damit der Tresen weiter verkaufen kann. Vor dem 1.12. ändert sich hier nichts.
 * Die Angebote der Tarifleiter stehen schon vor dem 1.12. im rate-bundle (Prüfung 29.11.2026). Sie stehen nie in der bisherigen Liste, weder
 * vorher noch im Rückfall danach (ladderBundleIds in src/lib/tariffs.ts), dort hätten sie Texte für 4 Wochen. In der bisherigen Liste kommt
 * die Abrechnung aus dem Term (paymentFrequencyValue, paymentFrequencyUnit), bei 4 Wochen wie bisher "alle 4 Wochen".
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, Lock, RotateCcw, ShieldCheck, Tablet } from "lucide-react";
import StartCheckout, { clampStart, maxStart } from "@/components/StartCheckout";
import ProbeSuche, { type Prefill } from "@/components/ProbeSuche";
import { usePageMeta } from "@/lib/meta";
import { euro, termLabel, termFees, termCancel, type RateBundle, type RateBundleTerm, type ContractResult } from "@/lib/magicline";
import { START39_TERM_ID } from "@/lib/magicline";
import { useRateBundles, fmtPrice } from "@/lib/useRateBundles";
import { TARIFE } from "@/lib/tarife";
import { BLACK_WEEK, blackWeekActive as bwOnly, cyberWeekDay, CYBER_DAYS } from "@/lib/blackweek";
/* Gleiches Angebot (1215762330): Black Week bis 30.11., Cyber Week 1. bis 6.12.2026 (Boris 30.11.) */
const blackWeekActive = () => bwOnly() || cyberWeekDay();
const dealName = () => (cyberWeekDay() ? "Cyber Week" : "Black Week");
import { START39, isStart39Offer, isBack39Offer, start39Active, back39Active } from "@/lib/campaigns";
import { berlinToday } from "@/lib/blackmonth";
import { campaignToday } from "@/lib/datum";
import { tarifeActive, TARIFF_TEXT } from "@/config/offers";
import { ladderBundleIds, resolveTariffs, type ResolvedTariff, type ResolvedTerm } from "@/lib/tariffs";
import { BUNDLE_ENV } from "@/lib/useTariffs";
import { cancelText, closingNote, euroText, freeMonth, laterHint, priceLine as tariffPriceLine, termName, trustLine, LATER_LABEL, TARIFF_BILLING } from "@/lib/tariffText";

const LOGO_WHITE = "/img/manus/skill-cgn-original-white_18b77f12.svg";
const ORDER = ["START 39", "BACK 39", "SKILL Mitgliedschaft", "SKILL Unlimited"];
const HIDDEN = /starter|kraftwerk/i;
const today = () => { const d = new Date(); d.setHours(12, 0, 0, 0); return d.toISOString().slice(0, 10); };
const kicker = "campaign-mono text-[10px] uppercase tracking-[0.22em] text-[#FBFF00]";
const isBW = (b: { id: number } | null | undefined) => b?.id === BLACK_WEEK.rateBundleId;
/** Befristete Aktion vorbei? Black Week nach dem 30.11., START 39 und BACK 39 ab 1.12.2026 (Berliner Datum, zum Zeitpunkt des Aufrufs) */
const campaignEnded = (b: RateBundle | null | undefined) => !!b && ((isBW(b) && !blackWeekActive()) || (isStart39Offer(b) && !start39Active()) || (isBack39Offer(b) && !back39Active()));
const GYM_ONLY = /only gym|gym only/i;
/* StartCheckout merkt sich Formular, Schritt und Interessent im sessionStorage (Schlüssel je Seite). Am Tresen vor und nach jedem Kunden leeren,
   sonst sieht der nächste Kunde die Daten des vorigen und sein Vertrag hängt am falschen Interessenten (Prüfung 19.11.2026). */
const POS_KEY = "skill-checkout-vor-ort";
const clearPosSession = () => { try { sessionStorage.removeItem(POS_KEY); } catch {} };
const BW_END = new Date((cyberWeekDay() ? CYBER_DAYS.end : BLACK_WEEK.end) + "T12:00:00").toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
/** Leistungen je Angebot für die Kundenansicht, aus den Tarifdaten. Gym Only ohne Kurse; Black Week laut Magicline mit Dusche, Getränken, Handtuch.
    Unbekannte Angebote nur mit dem, was sicher drin ist (keine Kurse versprechen). */
function benefits(b: RateBundle): string[] {
  if (isBW(b)) return ["Gym komplett, alle Geräte", "Dusche, Getränke, Trainingshandtuch", "3D Scan und Assessment zum Start"];
  if (GYM_ONLY.test(b.name)) return ["Gym komplett, alle Geräte"];
  if (/back 39/i.test(b.name)) return ["Volles Gym", "4 Classes im Monat", "Kostenloser 3D Scan zum Start"];
  const t = TARIFE.find(x => x.name.toLowerCase() === b.name.toLowerCase());
  return (t?.features || ["Volles Gym"]).slice(0, 4);
}
const fmtDe = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" });

/** Eine Laufzeit zur Auswahl. rt nur bei den Tarifen der Tarifleiter (Texte aus src/lib/tariffText.ts). */
interface PosTerm { term: RateBundleTerm; label: string; rt?: ResolvedTerm }
/** Ein Angebot zur Auswahl: ein Vertragsangebot aus Magicline (bisherige Liste) oder ein Tarif der Tarifleiter, dessen Laufzeiten aus einem
 *  oder zwei Vertragsangeboten kommen. bundle: Angebot für die Prüfungen (Black Week, START 39, BACK 39 beendet). */
interface PosOffer { id: string; name: string; bundle: RateBundle; terms: PosTerm[]; tariff?: ResolvedTariff }
const fromBundle = (b: RateBundle): PosOffer => ({ id: `b${b.id}`, name: b.name, bundle: b, terms: [...b.terms].sort((x, y) => x.termValue - y.termValue).map(t => ({ term: t, label: termLabel(t) })) });
const fromTariff = (t: ResolvedTariff, main: ResolvedTerm): PosOffer => ({ id: `t-${t.key}`, name: t.name, bundle: main.bundle, tariff: t,
  terms: [t.m1, t.m12].filter((x): x is ResolvedTerm => !!x).map(rt => ({ term: rt.term, label: termName(rt), rt })) });
/** Unter der Laufzeit eines Tarifs: Kündigungsfrist laut Magicline, Aufnahmegebühr, geschenkter Monat (nur bestätigt) */
const tariffTermSub = (rt: ResolvedTerm) => { const v = [cancelText(rt.term), rt.fee === 0 ? "keine Aufnahmegebühr" : `Aufnahmegebühr ${euroText(rt.fee)}`, freeMonth(rt) ? "erster Monat 0\u00a0€" : ""].filter(Boolean).join(", "); return v.charAt(0).toUpperCase() + v.slice(1); };
/* Abrechnung eines Angebots der bisherigen Liste laut Term statt fest "alle 4 Wochen". Alle bisherigen Angebote rechnen alle 4 Wochen ab,
   für sie bleiben die Texte gleich. Ohne verständliche Angabe kein Text nach dem Preis und im SEPA-Satz der Standard des Formulars. */
const FREQ: Record<string, readonly [string, string, string]> = { DAY: ["am Tag", "jeden Tag", "Tage"], WEEK: ["in der Woche", "jede Woche", "Wochen"], MONTH: ["im Monat", "jeden Monat", "Monate"], YEAR: ["im Jahr", "jedes Jahr", "Jahre"] };
const freqOf = (t: RateBundleTerm) => { const n = Number(t.paymentFrequencyValue), u = FREQ[String(t.paymentFrequencyUnit ?? "").toUpperCase()]; return u && Number.isInteger(n) && n > 0 ? { n, u } : null; };
/** Nach dem Preis, etwa "alle 4 Wochen" oder "im Monat" */
const freqShort = (t: RateBundleTerm) => { const f = freqOf(t); return !f ? "" : f.n === 1 ? f.u[0] : `alle ${f.n} ${f.u[2]}`; };
/** Im Satz zum SEPA-Mandat, etwa "alle vier Wochen" (wie bisher) oder "jeden Monat" */
const freqSepa = (t: RateBundleTerm) => { const f = freqOf(t); return !f ? undefined : f.n === 1 ? f.u[1] : f.n === 4 && f.u[2] === "Wochen" ? "alle vier Wochen" : `alle ${f.n} ${f.u[2]}`; };
const withFreq = (price: string, t: RateBundleTerm) => { const f = freqShort(t); return f ? `${price} ${f}` : price; };

export default function VorOrt() {
  usePageMeta("Vor-Ort-Abschluss — SKILL CGN", "Vertrag direkt am Tresen abschließen (iPad).", "noindex,nofollow");
  const { bundles, error } = useRateBundles();
  const list = useMemo<PosOffer[]>(() => {
    if (!bundles) return [];
    const resolved = resolveTariffs(bundles, BUNDLE_ENV);
    /* Angebote der Tarifleiter (aufgelöst, eingetragene IDs, genauer Tarifname) nie in der bisherigen Liste: vor dem 1.12. ändert sich am iPad
       nichts, ab 1.12. gibt es sie nur als Tarif mit eigenen Texten und monatlicher Abrechnung, auch nicht im Rückfall */
    const ladder = ladderBundleIds(bundles, BUNDLE_ENV, resolved);
    /* Black Week nur bis 30.11. (Berliner Datum), dann vorn und damit vorausgewählt. START 39 und BACK 39 ebenfalls nur bis 30.11.2026. */
    const visible = bundles.filter(b => b.terms?.length && !HIDDEN.test(b.name) && !campaignEnded(b) && !ladder.has(b.id));
    /* Ab 1.12.2026 (in Vorschauen auch ?datum=): Positivliste GYM, SKILL, PERFORMANCE, dazu START 39, solange es läuft (sonst fehlt es schon in
       visible). Ohne buchbaren Tarif weiter die bisherige Liste, ohne die Angebote der Tarifleiter. */
    if (tarifeActive(campaignToday())) {
      const tariffs = resolved.flatMap(t => (t.available && t.main ? [fromTariff(t, t.main)] : []));
      if (tariffs.length) {
        const s39 = visible.find(b => b.id === START39.rateBundleId) ?? visible.find(b => isStart39Offer(b));
        /* Cyber Week 1. bis 6.12.2026 (gleiches Angebot 1215762330 wie die Black Week, die am Tresen vorn stand): vor den Tarifen, solange sie
           läuft (visible enthält es nur bis 6.12., campaignEnded). Vorausgewählt bleibt SKILL. Vorher fiel es hier heraus (Prüfung 1.12.2026). */
        return [...visible.filter(isBW).map(fromBundle), ...tariffs, ...(s39 ? [fromBundle(s39)] : [])];
      }
    }
    const known = ORDER.map(n => visible.find(b => b.name.toLowerCase() === n.toLowerCase())).filter(Boolean) as RateBundle[];
    const rest = visible.filter(b => !known.includes(b) && !isBW(b));
    return [...visible.filter(isBW), ...known, ...rest].map(fromBundle);
  }, [bundles]);
  const [offerId, setOfferId] = useState<string | null>(null);
  const [termId, setTermId] = useState<number | null>(null);
  const [startDate, setStartDate] = useState(today());
  const [staff, setStaff] = useState(() => { try { return localStorage.getItem("skill-pos-staff") || ""; } catch { return ""; } });
  const [mode, setMode] = useState<"team" | "kunde" | "fertig">("team");
  const [done, setDone] = useState<{ r: ContractResult; firstName: string } | null>(null);
  /* Interessent aus Magicline (Suche im Team-Modus): gilt nur für den nächsten Kunden, danach wieder leer */
  const [prefill, setPrefill] = useState<Prefill | null>(null);
  /* Start, den der Kunde in Schritt 2 gewählt hat (kann vom Team-Vorschlag abweichen); die Angebotsspalte zeigt ihn (Prüfung 27.11.2026) */
  const [custStart, setCustStart] = useState<string | null>(null);
  const [count, setCount] = useState(0);
  const backTimer = useRef<number>(0);
  useEffect(() => { try { localStorage.setItem("skill-pos-staff", staff); } catch {} }, [staff]);
  /* Vorauswahl: in der Tarifleiter SKILL (Haupttarif), sonst das erste Angebot der Liste, auch wenn das gewählte nicht mehr angeboten wird */
  useEffect(() => { if (list.length && !list.some(o => o.id === offerId)) setOfferId((list.find(o => o.tariff?.highlight) ?? list[0]).id); }, [list, offerId]);
  const offer = list.find(o => o.id === offerId) || null;
  const bundle = offer?.bundle ?? null;
  const tariff = offer?.tariff;
  const terms = useMemo(() => offer?.terms ?? [], [offer]);
  /* Laufzeit: bei START 39 der START-39-Term, sonst (auch ab 1.12.2026, wenn START 39 nicht mehr in der Liste steht) die kürzeste, bei den
     Tarifen monatlich kündbar */
  useEffect(() => { if (terms.length && !terms.some(p => p.term.id === termId)) setTermId(terms.find(p => p.term.id === START39_TERM_ID)?.term.id ?? terms[0].term.id); }, [terms, termId]);
  const picked = terms.find(p => p.term.id === termId) || null;
  const term: RateBundleTerm | null = picked?.term ?? null;
  const rt = picked?.rt;
  const bw = isBW(bundle);
  /* Cyber Week am Tresen wie online (/cyberweek mit startToday, Magicline CONTRACT_CONCLUSION): Vertrag startet am Tag des Abschlusses, kein
     späterer Start. In der Black Week durfte der Start bis 8 Wochen später liegen (Boris 27.11.2026). Prüfung 1.12.2026. */
  const startNow = bw && cyberWeekDay();
  /* Gewählter Start, immer im Fenster heute bis 8 Wochen (auch wenn die Seite über Mitternacht offen war) */
  const start = startNow ? today() : clampStart(startDate);
  const fee = term ? termFees(term) : "";
  const priceLine = rt ? tariffPriceLine(rt) : term ? `${withFreq(`${fmtPrice(term.price)} €`, term)}, ${termLabel(term)}, ${termFees(term) === "keine" ? "0 € Aufnahmegebühr" : "Gebühr: " + termFees(term)}` : "";

  /* Das iPad bleibt tagelang offen. Neuer Tag (Köln): im Team-Modus neu laden, damit Angebote, Black-Week-Ende und Starttag stimmen.
     Kundenansicht ohne Eingabe: nach 10 Minuten zurück ins Team (Daten weg), an einem neuen Tag oder nach Ende der Black Week schon nach 1 Minute.
     Die Übergabe prüft vorher selbst. */
  const loadedDay = useRef(berlinToday());
  const newDay = () => berlinToday() !== loadedDay.current;
  const lastInput = useRef(Date.now());
  const onSuccess = (r: ContractResult, info: { firstName: string }) => { setDone({ r, firstName: info.firstName }); setCount(c => c + 1); setMode("fertig"); window.scrollTo({ top: 0 }); };
  const backToTeam = () => { window.clearTimeout(backTimer.current); clearPosSession(); setPrefill(null); setCustStart(null); if (newDay()) { window.location.reload(); return; } setDone(null); setStartDate(today()); setMode("team"); window.scrollTo({ top: 0 }); };
  /* Übergabe: neuer Tag oder Aktion des gewählten Angebots vorbei → erst neu laden; jeder Kunde beginnt leer */
  const handover = () => { if (newDay() || campaignEnded(bundle)) { window.location.reload(); return; } clearPosSession(); lastInput.current = Date.now(); setMode("kunde"); window.scrollTo({ top: 0 }); };
  const live = useRef({ mode, bundle, backToTeam }); live.current = { mode, bundle, backToTeam };
  useEffect(() => {
    clearPosSession(); // Reste eines abgebrochenen Kunden, etwa vor einem Neuladen
    const mark = () => { lastInput.current = Date.now(); };
    const inputs = ["pointerdown", "keydown", "input"] as const;
    inputs.forEach(e => document.addEventListener(e, mark, true));
    const check = () => {
      const { mode: m, bundle: chosen, backToTeam: back } = live.current, idle = Date.now() - lastInput.current;
      if (m === "team") { if (newDay()) window.location.reload(); return; }
      if (m === "kunde" && (idle >= 10 * 60000 || ((newDay() || campaignEnded(chosen)) && idle >= 60000))) back();
    };
    const t = window.setInterval(check, 60000);
    document.addEventListener("visibilitychange", check);
    return () => { window.clearInterval(t); document.removeEventListener("visibilitychange", check); inputs.forEach(e => document.removeEventListener(e, mark, true)); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  /* Willkommensbild läuft nach 30 Sekunden von selbst zurück ins Team */
  useEffect(() => { if (mode !== "fertig") return; backTimer.current = window.setTimeout(backToTeam, 30000); return () => window.clearTimeout(backTimer.current); }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps
  /* Dreifach-Tipp auf das Logo holt das Team zurück, ohne dass der Kunde einen "Abbrechen"-Knopf sieht */
  const taps = useRef<number[]>([]);
  const logoTap = () => { const now = Date.now(); taps.current = [...taps.current.filter(t => now - t < 1500), now]; if (taps.current.length >= 3) { taps.current = []; backToTeam(); } };

  /* ---------- Kunden-Modus ---------- */
  if (mode === "kunde" && offer && bundle && term) {
    return (
      <main className="campaign-page min-h-screen bg-black text-white">
        <header className="border-b border-white/10 bg-black"><div className="mx-auto flex max-w-[1180px] items-center justify-between px-6 py-5"><img src={LOGO_WHITE} alt="SKILL CGN" className="h-7 w-auto select-none" width={160} height={28} onClick={logoTap} draggable={false} /><span className={kicker}>Herzogstraße 16–20 · Köln</span></div></header>
        <div className="mx-auto max-w-[1180px] px-6 py-8 lg:grid lg:grid-cols-[0.8fr_1.2fr] lg:gap-10">
          <aside className="lg:sticky lg:top-8 lg:self-start">
            <p className={kicker}>{bw ? `${dealName()} Deal · nur bis ${BW_END.slice(0, 6)}` : "Dein Angebot"}</p>
            <h1 className="campaign-display mt-3 text-6xl uppercase leading-[0.85] md:text-7xl">{bw ? "Gym Only" : offer.name}</h1>
            {tariff && <p className="mt-3 text-lg font-bold text-white/80">{tariff.claim}</p>}
            <p className="mt-5 flex items-baseline gap-2"><span className="campaign-display text-7xl leading-none text-[#FBFF00] md:text-8xl">{fmtPrice(term.price)} €</span><span className="campaign-mono text-xs uppercase tracking-[0.18em] text-white/60">{rt ? TARIFF_TEXT.perMonth : freqShort(term)}</span></p>
            <ul className="mt-6 space-y-3">
              {(tariff ? tariff.items : benefits(bundle)).map(b => <li key={b} className="flex items-center gap-3 text-lg font-bold"><span className="flex h-6 w-6 shrink-0 items-center justify-center bg-[#FBFF00]"><Check className="h-4 w-4 text-black" /></span>{b}</li>)}
            </ul>
            {!tariff && GYM_ONLY.test(bundle.name) && <p className="mt-4 text-sm text-white/70"><span className="font-bold text-white">Nicht drin: Kurse und Coaching.</span></p>}
            <dl className="mt-6 grid gap-px bg-white/15 text-sm">
              <div className="flex justify-between bg-[#1a2224] px-4 py-3"><dt className="text-white/55">Laufzeit</dt><dd className="font-bold">{picked?.label ?? termLabel(term)}</dd></div>
              {/* Tarife: Kündigungsfrist nur, wenn Magicline sie nennt, Aufnahmegebühr als Summe der flatFees, erster Monat 0 € nur bestätigt */}
              {rt ? (cancelText(term) && <div className="flex justify-between bg-[#1a2224] px-4 py-3"><dt className="text-white/55">Kündigung</dt><dd className="font-bold">{cancelText(term)}</dd></div>)
                : <div className="flex justify-between bg-[#1a2224] px-4 py-3"><dt className="text-white/55">Kündigung</dt><dd className="font-bold">{termCancel(term)}</dd></div>}
              {rt ? <div className="flex justify-between bg-[#1a2224] px-4 py-3"><dt className="text-white/55">Aufnahmegebühr</dt><dd className="font-bold">{euroText(rt.fee)}</dd></div>
                : fee === "keine"
                ? <div className="flex justify-between bg-[#1a2224] px-4 py-3"><dt className="text-white/55">Aufnahmegebühr</dt><dd className={`font-bold ${bw ? "text-[#FBFF00]" : ""}`}>0&nbsp;€</dd></div>
                : <div className="flex justify-between bg-[#1a2224] px-4 py-3"><dt className="text-white/55">Gebühr</dt><dd className="font-bold">{fee}</dd></div>}
              {freeMonth(rt) && <div className="flex justify-between bg-[#1a2224] px-4 py-3"><dt className="text-white/55">Erster Monat</dt><dd className="font-bold text-[#FBFF00]">0&nbsp;€</dd></div>}
              <div className="flex justify-between bg-[#1a2224] px-4 py-3"><dt className="text-white/55">Start</dt><dd className="font-bold">{(custStart || start) === today() ? "Heute, " : ""}{fmtDe(custStart || start)}</dd></div>
            </dl>
            {bw && <p className="mt-4 text-xs text-white/55">Nur bis {BW_END}. Nicht für Mitglieder mit laufendem Vertrag. Preis inkl. MwSt.</p>}
            <p className="mt-5 flex items-center gap-2 text-xs text-white/45"><Lock className="h-3.5 w-3.5" /> Deine Daten gehen direkt in unser Mitgliedersystem, nichts wird auf diesem iPad gespeichert.</p>
          </aside>
          <section className="mt-8 lg:mt-0">
            <StartCheckout term={term} offerName={offer.name} path="/vor-ort" priceLine={priceLine} pos={{ staff, startDate: start }} onStartChange={setCustStart} onSuccess={onSuccess} prefill={prefill || undefined}
              {...(rt ? { months: rt.months, billing: TARIFF_BILLING, priceUnit: TARIFF_TEXT.perMonth, trustNote: trustLine(rt), cancelNote: closingNote(rt, true), laterLabel: LATER_LABEL, laterHint: (latest: string) => laterHint(rt, latest) } : { billing: freqSepa(term), priceUnit: freqShort(term) || undefined, startToday: startNow || undefined })} />
          </section>
        </div>
      </main>
    );
  }

  /* ---------- Willkommensbild ---------- */
  if (mode === "fertig" && done) {
    return (
      <main className="campaign-page flex min-h-screen items-center justify-center bg-black text-white">
        <div className="mx-auto max-w-2xl px-6 text-center">
          <div className="mx-auto flex h-20 w-20 items-center justify-center bg-[#FBFF00]"><Check className="h-10 w-10 text-black" /></div>
          <h1 className="campaign-display mt-8 text-7xl uppercase leading-[0.85] md:text-8xl">Willkommen,<br /><span className="text-[#FBFF00]">{done.firstName || "im Team"}.</span></h1>
          <p className="mt-6 text-lg text-white/75">Dein Vertrag ist angelegt. Die Unterlagen kommen per E-Mail. Jetzt machen wir deinen Scan-Termin aus.</p>
          <p className="campaign-mono mt-6 text-[10px] uppercase tracking-[0.18em] text-white/40">Kunde {done.r.customerNumber} · Vertrag {done.r.contractId}</p>
          <button type="button" onClick={backToTeam} className="campaign-button mt-10 inline-flex min-h-14 items-center gap-3 border-2 border-white/30 px-8 py-4 text-sm font-bold uppercase tracking-[0.14em] text-white hover:border-[#FBFF00] hover:text-[#FBFF00]"><RotateCcw className="h-4 w-4" /> Nächster Kunde</button>
        </div>
      </main>
    );
  }

  /* ---------- Team-Modus ---------- */
  return (
    <main className="campaign-page min-h-screen bg-black text-white">
      <header className="border-b border-white/10 bg-black">
        <div className="mx-auto flex max-w-[1180px] items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-4"><img src={LOGO_WHITE} alt="SKILL CGN" className="h-6 w-auto md:h-7" width={160} height={28} /><span className="campaign-mono border border-[#FBFF00] px-2 py-1 text-[9px] uppercase tracking-[0.18em] text-[#FBFF00]">Team · Vor-Ort-Abschluss</span></div>
          <div className="flex items-center gap-3">
            <label className="campaign-mono text-[10px] uppercase tracking-[0.16em] text-white/50" htmlFor="pos-staff">Berater:in</label>
            <input id="pos-staff" value={staff} onChange={e => setStaff(e.target.value)} placeholder="Kürzel" className="campaign-field !w-28 !py-2 text-center text-sm" />
            <span className="campaign-mono hidden text-[10px] uppercase tracking-[0.16em] text-white/40 md:inline">{count} heute</span>
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-[1180px] px-6 py-8">
        <ProbeSuche value={prefill} onChange={setPrefill} />
        <p className={kicker}>1. Tarif</p>
        {error ? (
          <div className="mt-3 border-2 border-[#FBFF00] bg-[#2A3133] p-5"><div className="flex items-start gap-3"><ShieldCheck className="h-6 w-6 shrink-0 text-[#FBFF00]" /><p className="text-sm text-white/70">Magicline antwortet nicht. Seite neu laden oder WLAN prüfen.</p></div></div>
        ) : !bundles ? (
          <p className="campaign-mono mt-3 text-[10px] uppercase tracking-[0.18em] text-white/40">Tarife werden geladen …</p>
        ) : (
          <div className="mt-3 grid grid-cols-2 gap-px bg-white/15 md:grid-cols-4">
            {list.map(o => { const active = o.id === offerId; const prices = o.terms.map(p => p.term.price), min = Math.min(...prices), max = Math.max(...prices), cheapest = o.terms.find(p => p.term.price === min)?.term; return (
              <button key={o.id} type="button" onClick={() => setOfferId(o.id)} className={`campaign-button flex min-h-[96px] flex-col items-start justify-between p-4 text-left ${active ? "bg-[#FBFF00] text-black" : "bg-[#2A3133] text-white hover:bg-[#33403f]"}`}>
                {isBW(o.bundle) && <span className={`campaign-mono mb-2 border px-1.5 py-0.5 text-[9px] uppercase tracking-[0.16em] ${active ? "border-black text-black" : "border-[#FBFF00] text-[#FBFF00]"}`}>{dealName()} · bis {BW_END.slice(0, 6)}</span>}
                <span className="campaign-display text-2xl uppercase leading-none">{o.name}</span>
                <span className={`campaign-mono mt-2 text-[10px] uppercase tracking-[0.14em] ${active ? "text-black/70" : "text-[#FBFF00]"}`}>{o.tariff ? `${min === max ? "" : "ab "}${fmtPrice(min)} € ${TARIFF_TEXT.perMonth}` : cheapest ? withFreq(`ab ${fmtPrice(min)} €`, cheapest) : `ab ${fmtPrice(min)} €`}</span>
              </button>
            ); })}
          </div>
        )}
        {terms.length > 0 && (
          <div className="mt-8 grid gap-8 md:grid-cols-[1.2fr_0.8fr]">
            <div>
              <p className={kicker}>2. Laufzeit</p>
              <div className="mt-3 grid gap-px bg-white/15" role="radiogroup" aria-label="Laufzeit">
                {terms.map(({ term: t, label, rt: r }) => { const active = t.id === termId; return (
                  <button key={t.id} type="button" role="radio" aria-checked={active} onClick={() => setTermId(t.id)} className={`campaign-button flex min-h-[64px] items-center gap-3 p-4 text-left ${active ? "bg-[#FBFF00] text-black" : "bg-[#2A3133] text-white hover:bg-[#33403f]"}`}>
                    <span className={`flex h-5 w-5 shrink-0 items-center justify-center border-2 ${active ? "border-black bg-black text-[#FBFF00]" : "border-white/40"}`}>{active && <Check className="h-3 w-3" />}</span>
                    <span className="min-w-0 flex-1"><span className="block text-sm font-bold uppercase tracking-[0.08em]">{label}</span><span className={`block text-xs ${active ? "text-black/70" : "text-white/55"}`}>{r ? tariffTermSub(r) : `${termCancel(t)} · Gebühr: ${termFees(t)}`}</span></span>
                    <span className="campaign-display text-2xl leading-none">{euro(t.price)}</span>
                  </button>
                ); })}
              </div>
            </div>
            <div>
              <p className={kicker}>3. Start</p>
              {startNow
                ? <p className="mt-3 flex min-h-[52px] items-center border-2 border-white/15 px-4 text-base font-bold">Heute, {fmtDe(today())}</p>
                : <input type="date" value={start} min={today()} max={maxStart()} onChange={e => setStartDate(clampStart(e.target.value))} className="campaign-field campaign-date mt-3 min-h-[52px] text-base" aria-label="Startdatum" />}
              <p className="mt-2 text-xs text-white/45">{startNow ? `Cyber Week: Start am Tag des Abschlusses, wie online. Abschluss nur bis ${BW_END.slice(0, 6)}` : <>Heute vorbelegt, wählbar bis {fmtDe(maxStart())} (8 Wochen).{bw ? ` Abschluss nur bis ${BW_END.slice(0, 6)}, der Start darf später liegen.` : ""}</>}{freeMonth(rt) ? " Der erste Monat kostet 0\u00a0€." : " Erste Abbuchung zum Startdatum."}</p>
            </div>
          </div>
        )}
        {term && (
          <div className="mt-10 border-2 border-[#FBFF00] bg-[#1a2224] p-6 md:flex md:items-center md:justify-between md:gap-6">
            <div><p className={kicker}>Bereit zur Übergabe</p><p className="mt-2 text-lg font-bold">{rt
                ? [offer?.name, `${fmtPrice(term.price)} € ${TARIFF_TEXT.perMonth}`, picked?.label, `Start ${start === today() ? "heute" : fmtDe(start)}`, ...(prefill ? [`für ${prefill.firstName} ${prefill.lastName}`] : [])].join(", ")
                : <>{bundle?.name} · {withFreq(`${fmtPrice(term.price)} €`, term)} · {termLabel(term)} · Start {start === today() ? "heute" : fmtDe(start)}{prefill ? ` · für ${prefill.firstName} ${prefill.lastName}` : ""}</>}</p><p className="mt-1 text-sm text-white/55">Der Kunde sieht nur dieses Angebot und die drei Schritte. Dreifach-Tipp auf das Logo holt dich zurück.</p></div>
            <button type="button" onClick={handover} className="campaign-button mt-5 inline-flex min-h-16 w-full items-center justify-center gap-3 bg-[#FBFF00] px-8 py-4 text-base font-bold uppercase tracking-[0.14em] text-black hover:bg-white md:mt-0 md:w-auto"><Tablet className="h-5 w-5" /> iPad an Kunden übergeben <ArrowRight className="h-5 w-5" /></button>
          </div>
        )}
      </div>
    </main>
  );
}
