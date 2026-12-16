/*
 * /mitgliedschaft: Übersicht der Tarife GYM und SKILL (Auftrag Tarife 2027, D1 bis D5, D12, D18, seit der Entscheidung von Boris am 14. und
 * 15.12.2026 zwei Tarife, PERFORMANCE wird nicht mehr verkauft, /mitgliedschaft/performance leitet hierher). Ab 1.12.2026 verlinkt
 * (Menü, Footer, Startseite, Werbung), vorher erreichbar, aber ohne Link darauf. Aufbau wie /memberships (src/pages/Memberships.tsx):
 * Kopf, Karten, Vergleich mit Mitgliederpreisen, Block "Dein Fortschritt. Gemessen.", FAQ, Schluss zum Probetraining.
 * Preise, Laufzeiten und Gebühren nur live aus dem rate-bundle (src/lib/useTariffs.ts). Ohne buchbaren Tarif statt der Karten ein Hinweis
 * mit dem Weg zum Probetraining, dann auch ohne Vergleich. Antworten, die von Magicline abhängen (Laufzeit, Aufnahmegebühr, 12 Monate),
 * erst mit den Daten, sonst nur die festen Antworten aus dem Auftrag. Solange START 39 läuft, darunter der Hinweis auf /start39.
 * Tracking (D7): ViewContent "Mitgliedschaft" einmal beim Öffnen dieser Seite (nicht je Tarif), nur nach Cookie-Zustimmung.
 */
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, ArrowRight, ChevronDown } from "lucide-react";
import { usePageMeta } from "@/lib/meta";
import { useTariffs, type TariffsState } from "@/lib/useTariffs";
import { priceText, type ResolvedTariff } from "@/lib/tariffs";
import { TARIFFS } from "@/config/offers";
import TariffCards, { TariffNotes, TariffCompare, MemberPricesTable, tariffColumns, tariffHeadline } from "@/components/TariffCards";
import { Start39Hint } from "@/components/Start39Notice";
import { FaqJsonLd } from "@/lib/jsonld";
import { OPENING_HOURS } from "@/components/Footer";
import { usePromo } from "@/lib/blackweek";
import { trackCta } from "@/lib/events";
import { afterConsent, track } from "@/lib/pixel";
import { zusammen } from "@/lib/umbruch";

/* Gleich wie in src/routes.ts (Prerender) */
const MITGLIEDSCHAFT_TITLE = "Mitgliedschaft in Köln, GYM und SKILL, SKILL CGN";
const MITGLIEDSCHAFT_DESCRIPTION = "Zwei Tarife im Fitnessstudio Köln Neumarkt. GYM und SKILL mit Gym, Kursen, 3D Körperscan und Check-up. Preise live, Abschluss online.";

/* Dachzeile über jeder Überschrift (DESIGN.md) */
const badge = "eyebrow mb-4";

/* ── FAQ: Fragen aus dem Auftrag, Antworten aus dem Auftrag oder aus den Magicline-Daten, nichts dazu erfunden ── */
const unitText = (n: number, unit?: string) => {
  const u = String(unit || "").toUpperCase(), one = n === 1;
  return !Number.isFinite(n) || n <= 0 ? "" : u === "MONTH" ? (one ? "1\u00a0Monat" : `${n}\u00a0Monate`) : u === "WEEK" ? (one ? "1\u00a0Woche" : `${n}\u00a0Wochen`) : u === "DAY" ? (one ? "1\u00a0Tag" : `${n}\u00a0Tage`) : "";
};
function laufzeitAnswer(list: ResolvedTariff[]): string {
  const allM1 = list.every(t => t.m1), allM12 = list.every(t => t.m12), with12 = list.filter(t => t.m12).map(t => t.name);
  /* Seit 15.12.2026 gibt es 12 Monate nur bei SKILL: dann nennt der Satz den Tarif statt "bei manchen" */
  const first = allM1 && allM12 ? "Du wählst bei jedem Tarif monatlich kündbar oder 12\u00a0Monate."
    : allM1 ? (with12.length ? `Jeder Tarif ist monatlich kündbar, ${with12.join(" und ")} gibt es auch mit 12\u00a0Monaten.` : "Jeder Tarif ist monatlich kündbar.")
    : "Welche Laufzeit es gibt, steht auf jeder Karte.";
  /* Kündigungsfrist nur, wenn Magicline sie bei allen monatlich kündbaren Laufzeiten gleich angibt. Fehlt sie, kein Satz dazu. */
  const periods = list.map(t => (t.m1 ? unitText(Number(t.m1.term.cancellationPeriod), t.m1.term.cancellationPeriodUnit) : ""));
  const notice = allM1 && periods[0] && periods.every(p => p === periods[0]) ? ` Bei monatlich kündbar ist die Kündigungsfrist ${periods[0]}.` : "";
  return `${first}${notice} Kündigen kannst du online, den Link Kündigung findest du unten auf jeder Seite.`;
}
function feeAnswer(list: ResolvedTariff[]): string {
  const fees = list.map(t => ({ name: t.name, fees: [t.m1, t.m12].flatMap(rt => (rt ? [rt.fee] : [])) }));
  if (fees.every(f => f.fees.every(x => x === 0))) return "Nein, bei keinem Tarif.";
  return `Ja. ${fees.map(({ name, fees: f }) => { const max = Math.max(...f), min = Math.min(...f); return `${name} ${max === 0 ? "keine" : min === max ? `einmal ${priceText(max)}\u00a0€` : `bis ${priceText(max)}\u00a0€`}`; }).join(", ")}.`;
}
/** Öffnungszeiten als Satz aus OPENING_HOURS (Footer), gleiche Zeiten nebeneinander zusammengefasst. */
function hoursAnswer(): string {
  const hours = (h: string) => { const m = h.match(/(\d{1,2}):(\d{2})\D+(\d{1,2}):(\d{2})/); if (!m) return h; const f = (hh: string, mm: string) => (mm === "00" ? String(Number(hh)) : `${Number(hh)}.${mm}`); return `${f(m[1], m[2])} bis ${f(m[3], m[4])}\u00a0Uhr`; };
  const groups: { days: string[]; hours: string }[] = [];
  for (const o of OPENING_HOURS) { const d = o.days.replace(/\s*[–-]\s*/g, " bis "), h = hours(o.hours), last = groups[groups.length - 1]; if (last && last.hours === h) last.days.push(d); else groups.push({ days: [d], hours: h }); }
  return `${groups.map(g => `${g.days.join(" und ")} ${g.hours}`).join(", ")}.`;
}
function faqFor(s: TariffsState): { q: string; a: string }[] {
  const list = s.status === "ready" ? s.tariffs : [];
  const data = list.length > 0;
  /* 12 Monate gibt es nur bei SKILL (GYM nur monatlich kündbar, 15.12.2026): die Frage dazu, wenn jeder Tarif mit 12 Monaten den
     geschenkten Monat laut Magicline hat */
  const with12 = list.filter(t => t.m12);
  return [
    ...(data ? [{ q: "Wie lange läuft der Vertrag und wie kündige ich?", a: laufzeitAnswer(list) }, { q: "Gibt es eine Aufnahmegebühr?", a: feeAnswer(list) }] : []),
    /* Antwort wörtlich aus dem Auftrag vom 15.12.2026. Die Frage zum Parken in PERFORMANCE gibt es nicht mehr. */
    { q: "Kann ich den Tarif wechseln?", a: "Von GYM auf SKILL jederzeit zum nächsten Abrechnungstermin. Von SKILL auf GYM zum Laufzeitende." },
    { q: "Ich bin bei Urban Sports Club. Brauche ich eine Mitgliedschaft?", a: "Classes über die USC App buchbar, eine Mitgliedschaft lohnt sich ab etwa 4 Classes im Monat." },
    ...(with12.length && with12.every(t => t.m12?.freeFirstMonth) ? [{ q: "Was bringen mir 12\u00a0Monate?", a: "Der erste Monat ist beitragsfrei. Danach läuft der Vertrag monatlich kündbar weiter." }] : []),
    { q: "Wann habt ihr geöffnet?", a: hoursAnswer() },
  ];
}

function FaqItem({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`border-l-4 transition-all duration-200 ${open ? "border-primary bg-primary/5" : "border-line hover:border-primary/60"}`}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(v => !v)} className="flex w-full items-center justify-between px-6 py-5 text-left">
        <span className="pr-4 font-sans text-sm font-black uppercase tracking-wide md:text-base">{q}</span>
        <ChevronDown className={`h-5 w-5 shrink-0 text-primary transition-transform duration-200 ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {open && <div className="px-6 pb-5"><p className="font-sans text-sm leading-relaxed text-foreground/70">{a}</p></div>}
    </div>
  );
}

export default function Mitgliedschaft() {
  usePageMeta(MITGLIEDSCHAFT_TITLE, MITGLIEDSCHAFT_DESCRIPTION);
  /* ViewContent einmal je Aufruf der Übersicht, content_name "Mitgliedschaft" (D7). Pixel nur nach Zustimmung (src/lib/pixel.ts). */
  useEffect(() => afterConsent(() => track("ViewContent", { content_name: "Mitgliedschaft", content_category: "Membership" })), []);
  const state = useTariffs();
  const promo = usePromo();
  const faqs = useMemo(() => faqFor(state), [state]);
  const hasTable = tariffColumns(state).length > 0;
  const head = tariffHeadline(state);
  /* Je Tarif der Punkt zu Körperscan oder Check-up aus dem Inhalt (src/config/offers.ts) */
  const scanLines = TARIFFS.map(t => ({ key: t.key, name: t.name, hi: t.highlight, text: zusammen(t.items.find(i => /Check-up|Körperscan/.test(i)) || "") })).filter(l => l.text);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <FaqJsonLd items={faqs} />

      {/* ── KOPF ── */}
      <section className="relative overflow-hidden border-b-4 border-primary py-14 md:py-24">
        <div className="campaign-grid absolute inset-0 opacity-70" aria-hidden="true" />
        <div className="container relative">
          <div className="max-w-3xl">
            <p className={badge}>Mitgliedschaft</p>
            <h1 className="font-display text-6xl uppercase leading-[0.88] tracking-tight md:text-8xl lg:text-[112px]">{head[0]}<br /><span className="text-primary">{head[1]}</span><span className="mt-4 block font-mono text-xs font-bold normal-case tracking-[0.22em] text-grey md:text-sm">Mitgliedschaft im Fitnessstudio Köln</span></h1>
            <p className="mt-6 max-w-xl font-sans text-lg leading-relaxed text-foreground/70 md:text-xl">GYM, wenn du allein trainierst. SKILL, wenn dein Coach dranbleiben soll. Such dir aus, was zu dir passt.</p>
            <a href="#tarife" className="btn-secondary mt-8">Zu den Tarifen <ArrowDown className="h-4 w-4" /></a>
          </div>
        </div>
      </section>

      {/* ── KARTEN ── */}
      <section id="tarife" className="section-black scroll-mt-24 border-b-0">
        <div className="container">
          <TariffCards state={state} place="mitgliedschaft" promoCta={promo.key === "skill" || promo.key === "weihnachten"} />
          <TariffNotes state={state} />
          <Start39Hint />
        </div>
      </section>

      {/* ── VERGLEICH UND MITGLIEDERPREISE ── */}
      {hasTable && (
        <section id="vergleich" className="section-anthracite scroll-mt-24 border-t border-line">
          <div className="container">
            <div className="mb-8" data-reveal><p className={badge}>Vergleich</p><h2 className="font-display text-display-lg uppercase tracking-tight">Was ist drin?</h2></div>
            <TariffCompare state={state} />
            <div className="mb-6 mt-14"><p className={badge}>Für Mitglieder</p><h3 className="font-display text-3xl uppercase leading-[0.95] tracking-tight md:text-5xl">Mitgliederpreise</h3><p className="mt-3 font-sans text-sm text-grey">Das zahlst du als Mitglied für Extras.</p></div>
            <MemberPricesTable state={state} />
          </div>
        </section>
      )}

      {/* ── DEIN FORTSCHRITT. GEMESSEN. ── */}
      <section className="section-black">
        <div className="container grid gap-10 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] md:items-center">
          <div className="md:order-2" data-reveal>
            <p className={badge}>3D Körperscan</p>
            <h2 className="font-display text-5xl uppercase leading-[0.88] tracking-tight md:text-7xl">Dein Fortschritt.<br /><span className="text-primary">Gemessen.</span></h2>
            <p className="mt-5 max-w-xl font-sans text-base leading-relaxed text-foreground/70 md:text-lg">Der 3D Körperscan misst Muskeln, Körperfett, Umfänge und Haltung. So siehst du in Zahlen, was sich bei dir verändert.</p>
            <ul className="skill-lines mt-6 grid">
              {scanLines.map(l => <li key={l.key} className="flex flex-col gap-1 bg-background py-3 sm:flex-row sm:items-baseline sm:gap-4"><span className={`w-36 shrink-0 font-display text-2xl uppercase leading-none ${l.hi ? "text-primary" : "text-foreground"}`}>{l.name}</span><span className="font-sans text-sm text-foreground/75">{l.text}</span></li>)}
            </ul>
          </div>
          <div className="md:order-1"><picture><source type="image/webp" srcSet="/img/scan-scaneca-640.webp 640w, /img/scan-scaneca.webp 943w" sizes="320px" /><img src="/img/scan-scaneca.jpg" alt="3D Körperscan mit Umfängen in Zentimetern" width={943} height={1400} loading="lazy" decoding="async" className="mx-auto block aspect-[943/1400] h-auto w-full max-w-[320px] border border-line object-cover" /></picture></div>
        </div>
      </section>

      {/* ── FAQ ── */}
      <section className="section-anthracite" id="faq">
        <div className="container grid items-start gap-10 md:grid-cols-[1fr_2fr] md:gap-16">
          <div className="md:sticky md:top-28" data-reveal>
            <p className={badge}>FAQ</p>
            <h2 className="font-display text-display-lg uppercase tracking-tight">Häufige<br />Fragen.</h2>
            <p className="mt-4 font-sans text-sm leading-relaxed text-grey-light">Noch Fragen? Schreib uns an <a href="mailto:info@skill-studios.com" className="font-bold text-primary hover:underline">info@skill-studios.com</a></p>
          </div>
          <div className="space-y-2">{faqs.map(f => <FaqItem key={f.q} q={f.q} a={f.a} />)}</div>
        </div>
      </section>

      {/* ── SCHLUSS ── */}
      {/* Schluss ohne gelbe Fläche (DESIGN.md, Farbbudget). Der Knopf ist ein Rahmenknopf: am Handy steht unten schon der gelbe Knopf der
          festen Leiste (src/components/MobileContactBar.tsx), so bleibt es bei einem gelben Knopf je Bildschirm. */}
      <section className="section-black border-b-0">
        <div className="container relative text-center" data-reveal>
          <p className={badge}>Probetraining</p>
          <h2 className="font-display text-display-lg uppercase tracking-tight">Unsicher,<br /><span className="text-primary">welcher Tarif?</span></h2>
          <p className="mx-auto mb-10 mt-4 max-w-xl font-sans text-lg text-grey-light">Komm zum kostenlosen Probetraining mit 3D Scan, danach weißt du es.</p>
          <Link to="/probetraining" onClick={() => trackCta("cta_probetraining_mitgliedschaft")} className="btn-secondary btn-lg">Probetraining buchen <ArrowRight className="h-5 w-5" /></Link>
        </div>
      </section>
    </div>
  );
}
