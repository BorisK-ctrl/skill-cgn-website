/*
 * /gym29: Landingpage GYM 29 (Auftrag Boris vom 15.12.2026, Teil B, B1 bis B6, Entscheidungen B-D1 bis B-D8). Einziges Ziel der bezahlten
 * Anzeigen (Meta, Google, ChatGPT). Von keiner Seite verlinkt, noindex, nofollow, nicht in der Sitemap und nicht in robots.txt.
 * Angebot: GYM für den Preis aus dem rate-bundle, monatlich kündbar, für die ersten 500 Mitglieder (GYM29 in src/config/offers.ts). Preis und
 * Gebühr nur live aus Magicline über die Netlify-Variable VITE_BUNDLE_GYM29_1M (src/lib/useGym29.ts, Regeln in src/lib/gym29.ts), nie ein
 * Platzhalterpreis. Ohne Variable oder ohne gültigen Term leitet die Seite auf /mitgliedschaft (ohne Variable beim Build schon im
 * vorgerenderten HTML, scripts/prerender.mjs). Nie das Black-Week-Angebot. Vorschau mit Platzhalterpreis nur auf Vorschau-Hosts mit
 * ?vorschau=1 im Testmodus (B-D3).
 * Aufbau (B3): Kopf mit Logo und "Köln Innenstadt", kein Menü. Hero mit Studiofoto, Preis, Zähler und Knopf, am Handy (390 x 844) alles über
 * y 650, darunter liegt der Cookie-Banner. Alles drin, zwei Fotos, Dein Start, drei Bewertungen, Formular (src/components/StartCheckout.tsx,
 * nur SEPA, Testmodus wie die Tarife), Standort, FAQ, Footer nur mit Impressum, Datenschutz, AGB, Vertrag kündigen und Cookie-Einstellungen.
 * Feste Leiste unten (nur Handy): weg, solange der erste Knopf oder das Formular im Bild ist, der Cookie-Banner offen ist
 * (src/lib/cookieBanner.ts) oder ein Eingabefeld den Fokus hat. Die Seite hat unten Platz für die Leiste samt Safe Area, damit sie nie
 * Footer-Links oder Formularfelder verdeckt.
 * Zähler (B2, B-D4): "Noch X von 500 Plätzen zu <Preis>." aus GET /api/gym29-plaetze, ohne Zahl oder mit Zahl älter als 8 Tage kein Zähler.
 * Bei 0 kein Formular, stattdessen der Knopf "Mitgliedschaften ansehen" auf /mitgliedschaft, auch in der festen Leiste.
 * Messung (B6, B-D8): PageView und page_viewed kommen von den Pixeln, ViewContent "GYM 29" über afterConsent, InitiateCheckout und OpenAI
 * checkout_started beim Absenden von Schritt 1 (StartCheckout). Im Testmodus und auf dem Studio-Gerät nichts.
 * Bewegung: Die Leiste gleitet nur ohne prefers-reduced-motion, das Springen zum Formular ist dann ohne Animation.
 */
import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { ArrowDown, ArrowRight, Check, ChevronDown, MapPin, Minus } from "lucide-react";
import StartCheckout from "@/components/StartCheckout";
import { OPENING_HOURS } from "@/components/Footer";
import { GYM_IMAGES } from "@/components/GymGallery";
import { usePageMeta } from "@/lib/meta";
import { afterConsent, openCookieSettings, track } from "@/lib/pixel";
import { useGym29, useGym29Places } from "@/lib/useGym29";
import { closingNote, euroText, laterHint, priceLine, summaryRows, trustLine, LATER_LABEL, TARIFF_BILLING } from "@/lib/tariffText";
import { REVIEWS, GOOGLE_RATING_TEXT, GOOGLE_REVIEWS_URL } from "@/lib/reviews";
import { useResume } from "@/lib/useResume";
import { testModeActive } from "@/lib/testmode";
import { COOKIE_BANNER_EVENT, cookieBannerOpen } from "@/lib/cookieBanner";
import { GYM29, TARIFF_TEXT } from "@/config/offers";
import type { ResolvedTerm } from "@/lib/tariffs";

const kicker = "campaign-mono text-[10px] uppercase tracking-[0.22em] text-[#FBFF00]";
const h2 = "campaign-display text-5xl uppercase leading-[0.88] md:text-7xl";
const cta = "campaign-button flex min-h-14 w-full items-center justify-center gap-3 bg-[#FBFF00] px-6 py-4 text-sm font-bold uppercase tracking-[0.14em] text-black hover:bg-white motion-reduce:transition-none";
const Stars = () => <span className="text-[#FBFF00]" aria-hidden="true">★★★★★</span>;
/* Zeiten wie im Footer und auf der Startseite (OPENING_HOURS), hier mit "bis" statt Strich */
const bis = (s: string) => s.replace(/\s*–\s*/g, " bis ");
const PHOTOS = ["07-hyrox-schlitten", "09-scaneca-3d-scan"].map(f => GYM_IMAGES.find(i => i.file === f)!);
const STEPS = ["Online abschließen.", "Termin für Körperscan und Trainingsplan wählen.", "Bändchen abholen und loslegen."] as const;
const reducedMotion = () => { try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } };

/** Kleingedrucktes unter dem ersten Knopf (B1), Preis aus dem rate-bundle */
const finePrint = (rt: ResolvedTerm) => `Preis inklusive Mehrwertsteuer. Für Neukunden ab 18. Kein Wechsel aus laufenden Verträgen. ${euroText(rt.price)} gelten für die ersten ${GYM29.places} Mitglieder, solange der Vertrag läuft.`;

/** FAQ (B3 Punkt 9, Antworten nach B-D5): Sätze aus B1, Inhalt aus GYM29, Widerruf wie auf den Tarifkarten und /mitgliedschaft/danke.
 *  "Keine Aufnahmegebühr" nur bei flatFees 0, sonst die Gebühr aus den Daten. Ohne Link, die AGB stehen im Footer (B3: Links auf die übrige
 *  Website nur dort). */
function faqs(rt: ResolvedTerm): { q: string; a: string }[] {
  const price = euroText(rt.price);
  return [
    { q: "Was kostet es?", a: `${price} im Monat. Preis inklusive Mehrwertsteuer. ${rt.fee === 0 ? "Keine Aufnahmegebühr." : `Aufnahmegebühr ${euroText(rt.fee)}.`}` },
    { q: "Wie lange läuft der Vertrag?", a: `Monatlich kündbar. ${price} gelten für die ersten ${GYM29.places} Mitglieder, solange der Vertrag läuft.` },
    { q: "Was ist drin?", a: GYM29.items.join(" ") },
    { q: "Was ist nicht drin?", a: GYM29.notIncluded },
    { q: "Wer kann buchen?", a: `Für Neukunden ab 18. Kein Wechsel aus laufenden Verträgen. Gilt für die ersten ${GYM29.places} Mitglieder.` },
    { q: "Widerruf", a: "14 Tage Widerruf beim Onlineabschluss, mehr dazu in den AGB." },
  ];
}

export default function Gym29() {
  usePageMeta("GYM 29 bei SKILL CGN in Köln", "GYM bei SKILL CGN, HYROX Official Gym in der Kölner Innenstadt. Monatlich kündbar, online abschließen.", "noindex,nofollow");
  const { status, rt, preview } = useGym29();
  const places = useGym29Places();
  const { search } = useLocation();
  const resume = useResume(testModeActive);
  /* Vorschau ohne eigenes Angebot: Plätze als Platzhalter, wenn der Zähler keine Zahl hat (B-D3) */
  const free = places ?? (preview ? GYM29.places : places);
  const soldOut = !!rt && free === 0;

  /* ViewContent "GYM 29", einmal beim Öffnen, sobald der Preis da ist. Nur nach Zustimmung (afterConsent), nie im Testmodus. */
  const vc = useRef<number | null>(null);
  vc.current = rt && !preview ? rt.price : null;
  const ready = status === "ready" && !preview;
  useEffect(() => {
    if (!ready || testModeActive()) return;
    return afterConsent(() => { const v = vc.current; if (v) track("ViewContent", { content_name: GYM29.name, content_category: "Membership", value: v, currency: "EUR" }); });
  }, [ready]);

  /* Feste Leiste: weg, solange der erste Knopf (oder etwas darüber) oder das Formular im Bild ist, der Cookie-Banner offen ist oder ein
     Eingabefeld den Fokus hat */
  const formRef = useRef<HTMLElement>(null);
  const heroCtaRef = useRef<HTMLDivElement>(null);
  const [formVisible, setFormVisible] = useState(false);
  const [heroCtaVisible, setHeroCtaVisible] = useState(true);
  const [banner, setBanner] = useState(false);
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const el = formRef.current; if (!el) return;
    const io = new IntersectionObserver(es => setFormVisible(es.some(e => e.isIntersecting)), { threshold: 0.02 });
    io.observe(el); return () => io.disconnect();
  }, []);
  useEffect(() => {
    const el = heroCtaRef.current; if (!el) return;
    const io = new IntersectionObserver(es => es.forEach(e => setHeroCtaVisible(e.isIntersecting || e.boundingClientRect.top > 0)), { threshold: 0 });
    io.observe(el); return () => io.disconnect();
  }, []);
  useEffect(() => {
    setBanner(cookieBannerOpen());
    const onBanner = (e: Event) => setBanner(!!(e as CustomEvent).detail);
    const field = (t: EventTarget | null) => t instanceof HTMLElement && t.matches("input, select, textarea");
    const onIn = (e: FocusEvent) => { if (field(e.target)) setTyping(true); };
    const onOut = () => window.setTimeout(() => setTyping(field(document.activeElement)), 0);
    window.addEventListener(COOKIE_BANNER_EVENT, onBanner);
    document.addEventListener("focusin", onIn);
    document.addEventListener("focusout", onOut);
    return () => { window.removeEventListener(COOKIE_BANNER_EVENT, onBanner); document.removeEventListener("focusin", onIn); document.removeEventListener("focusout", onOut); };
  }, []);
  const barHidden = !rt || formVisible || heroCtaVisible || banner || typing;

  /* Knopf "Jetzt starten": ins erste leere Eingabefeld, Feld mittig im Bild und fokussiert. Lädt das Formular noch, kurz darauf warten. */
  const toForm = () => {
    const sec = formRef.current; if (!sec) return;
    const behavior: ScrollBehavior = reducedMotion() ? "auto" : "smooth";
    const go = (i: HTMLInputElement) => { i.scrollIntoView({ behavior, block: "center" }); i.focus({ preventScroll: true }); };
    const first = () => [...sec.querySelectorAll<HTMLInputElement>("input:not([type=hidden])")].find(i => !i.value) || sec.querySelector<HTMLInputElement>("input:not([type=hidden])");
    const input = first();
    if (input) { go(input); return; }
    sec.scrollIntoView({ behavior, block: "start" });
    let n = 0; const t = window.setInterval(() => { const i = first(); if (i || ++n > 30) { window.clearInterval(t); if (i) go(i); } }, 100);
  };

  /* Kein Angebot: weiter auf /mitgliedschaft, die Query (etwa UTM) geht mit */
  if (status === "none") return <Navigate to={{ pathname: "/mitgliedschaft", search }} replace />;

  const price = rt ? euroText(rt.price) : "";
  const allMemberships = (cls: string) => <Link to="/mitgliedschaft" className={cls}>Mitgliedschaften ansehen <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>;

  return (
    <main className="campaign-page bg-black pb-[calc(5rem+env(safe-area-inset-bottom))] text-white md:pb-0">
      {preview && (
        <p role="status" className="campaign-mono border-b-2 border-[#FBFF00] bg-[#2A3133] px-5 py-3 text-[11px] uppercase leading-relaxed tracking-[0.12em] text-[#FBFF00]">Vorschau. Das Angebot GYM 29 fehlt noch in Magicline. Preis und Plätze sind Platzhalter, es wird nichts gesendet.</p>
      )}

      {/* 1. Kopf: Logo, rechts der Ort, kein Menü und kein Link */}
      <header className="border-b border-white/10 bg-black">
        <div className="mx-auto flex max-w-[1480px] items-center justify-between gap-4 px-5 py-4 md:px-10">
          <img src="/img/logo-white.svg" alt="SKILL CGN" className="h-5 w-auto md:h-7" width={160} height={28} />
          <span className="campaign-mono text-[10px] uppercase tracking-[0.22em] text-white/70">Köln Innenstadt</span>
        </div>
      </header>

      {/* 2. Hero mit Studiofoto: am Handy als Hintergrund, am Rechner rechts daneben */}
      <section className="relative isolate overflow-hidden border-b border-white/10">
        <div className="mx-auto max-w-[1480px] lg:grid lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:gap-16 lg:px-10 lg:py-14">
          <div className="absolute inset-0 -z-10 lg:relative lg:inset-auto lg:z-0 lg:order-2">
            <picture>
              <source media="(max-width: 1023px)" srcSet="/img/gym/hero-racks-freihanteln-m.webp" width={800} height={1000} />
              <img src="/img/gym/hero-racks-freihanteln.webp" alt="Freihantelbereich mit Racks bei SKILL CGN" width={1086} height={1358} {...{ fetchpriority: "high" } as Record<string, string>} decoding="async" className="h-full w-full object-cover lg:aspect-[4/5] lg:h-auto" />
            </picture>
            <div className="absolute inset-0 bg-gradient-to-t from-black via-black/80 to-black/10 lg:hidden" aria-hidden="true" />
          </div>
          <div className="px-5 pb-8 pt-36 md:px-10 md:pt-64 lg:order-1 lg:px-0 lg:py-0">
            <p className={kicker}>HYROX Official Gym</p>
            <h1 className="campaign-display mt-3 uppercase leading-[0.86] text-[60px] min-[390px]:text-[64px] sm:text-[96px] lg:text-[120px]">
              <span className="block">GYM.</span>
              <span className="block min-h-[0.86em] text-[#FBFF00]">{rt ? `${price} im Monat.` : <span className="sr-only">Preis wird geladen</span>}</span>
            </h1>
            <p className="campaign-display mt-3 text-[26px] uppercase leading-[1.05] text-white/85 sm:text-4xl">
              <span className="block">Monatlich kündbar.</span>
              <span className="block min-h-[1.05em]">{rt && rt.fee === 0 ? "Keine Aufnahmegebühr." : ""}</span>
            </p>
            {/* Zähler: Platz frei halten, damit nichts springt, wenn er kommt oder ausbleibt */}
            <div className="mt-4 min-h-[2.75rem]" aria-live="polite">
              {rt && typeof free === "number" && (free > 0
                ? <p className="campaign-mono inline-flex items-center gap-2 border border-[#FBFF00] bg-black/60 px-3 py-2 text-xs font-bold text-white"><span className="h-2 w-2 shrink-0 bg-[#FBFF00]" aria-hidden="true" />Noch {free} von {GYM29.places} Plätzen zu {price}.</p>
                : <p className="campaign-mono inline-flex items-center gap-2 border border-white/40 bg-black/60 px-3 py-2 text-xs font-bold text-white">Die {GYM29.places} Plätze zu {price} sind vergeben.</p>)}
            </div>
            <div ref={heroCtaRef} className="mt-4 lg:max-w-md">
              {soldOut ? allMemberships(cta) : <button type="button" onClick={toForm} className={cta}>{TARIFF_TEXT.cta} <ArrowDown className="h-4 w-4" aria-hidden="true" /></button>}
            </div>
            <p className="mt-3 min-h-[4.25rem] text-[11px] leading-relaxed text-white/55 lg:max-w-md">{rt ? finePrint(rt) : ""}</p>
          </div>
        </div>
      </section>

      {/* 3. Alles drin, die letzte Zeile grau */}
      <section className="border-b border-white/10 bg-[#2A3133] py-14 md:py-20">
        <div className="mx-auto max-w-[1480px] px-5 md:px-10">
          <h2 className={h2}>Alles drin.</h2>
          <ul className="mt-8 grid gap-4 md:max-w-2xl">
            {GYM29.items.map(i => <li key={i} className="flex items-start gap-3 text-lg font-bold leading-snug text-white md:text-xl"><span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center bg-[#FBFF00]" aria-hidden="true"><Check className="h-4 w-4 text-black" strokeWidth={3} /></span>{i}</li>)}
            <li className="flex items-start gap-3 text-lg leading-snug text-white/55 md:text-xl"><span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center border border-white/30" aria-hidden="true"><Minus className="h-4 w-4 text-white/45" /></span>{GYM29.notIncluded}</li>
          </ul>
        </div>
      </section>

      {/* 4. Zwei Fotos: HYROX Schlitten und 3D Körperscan */}
      <section className="border-b border-white/10 bg-black py-14 md:py-20">
        <div className="mx-auto grid max-w-[1480px] gap-px bg-white/15 px-5 sm:grid-cols-2 md:px-10">
          {PHOTOS.map(p => (
            <figure key={p.file} className="bg-black">
              <img src={`/img/gym/${p.file}-m.webp`} srcSet={`/img/gym/${p.file}-m.webp 720w, /img/gym/${p.file}.webp 1080w`} sizes="(min-width: 640px) 50vw, 100vw" alt={p.label} width={720} height={960} loading="lazy" decoding="async" className="aspect-[3/4] w-full object-cover" />
              <figcaption className="px-1 pb-2 pt-4"><span className={kicker}>{p.label}</span><span className="mt-2 block text-sm leading-relaxed text-white/65">{p.text}</span></figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* 5. Dein Start, drei Schritte */}
      <section className="border-b border-white/10 bg-[#2A3133] py-14 md:py-20">
        <div className="mx-auto max-w-[1480px] px-5 md:px-10">
          <h2 className={h2}>Dein Start.</h2>
          <ol className="mt-8 grid gap-px bg-white/15 md:grid-cols-3">
            {STEPS.map((s, i) => <li key={s} className="flex items-start gap-4 bg-black p-6"><span className="campaign-display text-4xl leading-none text-[#FBFF00]">0{i + 1}</span><span className="pt-1 text-base font-bold leading-snug text-white">{s}</span></li>)}
          </ol>
        </div>
      </section>

      {/* 6. Drei Bewertungen, Zitate unverändert (src/lib/reviews.ts) */}
      <section className="border-b border-white/10 bg-black py-14 md:py-20">
        <div className="mx-auto max-w-[1480px] px-5 md:px-10">
          <a href={GOOGLE_REVIEWS_URL} target="_blank" rel="noopener noreferrer" className="campaign-mono inline-flex items-center gap-2 text-[10px] uppercase tracking-[0.16em] text-white/70 hover:text-[#FBFF00]"><Stars /> {GOOGLE_RATING_TEXT}</a>
          <ul className="mt-6 grid gap-px bg-white/15 md:grid-cols-3">
            {REVIEWS.map(r => <li key={r.name} className="bg-[#2A3133] px-5 py-5"><blockquote className="text-base font-bold leading-snug text-white">{r.text}</blockquote><p className="campaign-mono mt-3 text-[10px] uppercase tracking-[0.2em] text-white/60"><Stars /> {r.name}, Google</p></li>)}
          </ul>
        </div>
      </section>

      {/* 7. Formular, nur SEPA. Ausverkauft: kein Formular, nur der Weg zu den Mitgliedschaften. */}
      <section ref={formRef} id="formular" className="scroll-mt-4 border-b border-white/10 bg-black py-14 md:py-20">
        <div className="mx-auto max-w-2xl px-5 md:px-0">
          {status === "error" ? (
            <div className="border-2 border-[#FBFF00] bg-[#2A3133] p-6" role="status">
              <p className="campaign-display text-3xl uppercase leading-none">Die Preise laden gerade nicht.</p>
              <p className="mt-3 text-sm leading-relaxed text-white/70">Lade die Seite gleich noch einmal.</p>
            </div>
          ) : soldOut ? (
            <div className="border-2 border-white/40 bg-[#2A3133] p-6" role="status">
              <p className="campaign-display text-3xl uppercase leading-none">Die {GYM29.places} Plätze zu {price} sind vergeben.</p>
              {allMemberships(`${cta} mt-6`)}
            </div>
          ) : rt ? (
            <StartCheckout term={rt.term} offerName={GYM29.name} path={GYM29.path} months={1} priceLine={priceLine(rt)} resume={resume}
              summary={summaryRows({ name: GYM29.name }, rt)} cancelNote={closingNote(rt)} successPath={GYM29.thanks} testMode
              notes={{ lead: `${GYM29.name} Website, Schritt 1 abgeschickt`, contract: `Onlineabschluss ${GYM29.name}, monatlich kündbar` }}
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
      </section>

      {/* 8. Standort, ohne Karte */}
      <section className="border-b border-white/10 bg-[#2A3133] py-14 md:py-20">
        <div className="mx-auto grid max-w-[1480px] gap-10 px-5 md:grid-cols-2 md:px-10">
          <div>
            <p className={kicker}>Standort</p>
            <h2 className={`${h2} mt-4`}>So findest du uns.</h2>
            <p className="mt-6 flex items-start gap-3 text-base font-bold text-white"><MapPin className="mt-0.5 h-5 w-5 shrink-0 text-[#FBFF00]" aria-hidden="true" />Herzogstraße 16 bis 20, 50667 Köln</p>
            <p className="mt-3 pl-8 text-sm leading-relaxed text-white/65">Das Parkhaus Brückenstraße liegt zwei Minuten zu Fuß entfernt.</p>
          </div>
          <div>
            <p className={kicker}>Öffnungszeiten</p>
            <ul className="mt-4 border border-white/15">
              {OPENING_HOURS.map(o => <li key={o.days} className="flex items-center justify-between gap-3 border-b border-white/15 px-4 py-3 last:border-0"><span className="text-sm font-bold uppercase tracking-wide text-white/75">{bis(o.days)}</span><span className="campaign-mono whitespace-nowrap text-sm font-bold text-[#FBFF00]">{bis(o.hours)}</span></li>)}
            </ul>
          </div>
        </div>
      </section>

      {/* 9. FAQ, mit Tastatur bedienbar (details und summary) */}
      {rt && (
        <section className="border-b border-white/10 bg-black py-14 md:py-20">
          <div className="mx-auto grid max-w-[1100px] gap-8 px-5 md:grid-cols-[1fr_2fr] md:px-10">
            <div><p className={kicker}>FAQ</p><h2 className={`${h2} mt-4`}>Häufige Fragen.</h2></div>
            <div className="space-y-2">
              {faqs(rt).map(f => (
                <details key={f.q} className="group border-l-4 border-white/20 open:border-[#FBFF00] open:bg-[#FBFF00]/5">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBFF00] [&::-webkit-details-marker]:hidden">
                    <span className="text-sm font-black uppercase tracking-wide md:text-base">{f.q}</span>
                    <ChevronDown className="h-5 w-5 shrink-0 text-[#FBFF00] transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
                  </summary>
                  <p className="px-5 pb-5 text-sm leading-relaxed text-white/70">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      )}

      <footer className="bg-black">
        <div className="mx-auto flex max-w-[1480px] flex-col gap-4 px-5 py-8 text-[11px] text-white/55 md:flex-row md:items-center md:justify-between md:px-10">
          <span className="flex items-center gap-2"><MapPin className="h-3.5 w-3.5 text-[#FBFF00]" aria-hidden="true" /> SKILL CGN, Herzogstraße 16 bis 20, 50667 Köln</span>
          <nav aria-label="Rechtliches" className="campaign-mono flex flex-wrap gap-x-5 gap-y-3 uppercase tracking-[0.16em]">
            <Link to="/impressum" className="py-1 hover:text-white">Impressum</Link>
            <Link to="/datenschutz" className="py-1 hover:text-white">Datenschutz</Link>
            <Link to="/agb" className="py-1 hover:text-white">AGB</Link>
            <Link to="/kuendigung" className="py-1 hover:text-white">Vertrag kündigen</Link>
            <button type="button" onClick={openCookieSettings} className="py-1 uppercase hover:text-white">Cookie-Einstellungen</button>
          </nav>
        </div>
      </footer>

      {/* 10. Feste Leiste, nur Handy: Preis und Knopf, mit Safe Area */}
      <div className={`fixed inset-x-0 bottom-0 z-40 border-t-2 border-[#FBFF00] bg-black transition-transform duration-200 motion-reduce:transition-none md:hidden ${barHidden ? "translate-y-full" : "translate-y-0"}`} style={{ paddingBottom: "env(safe-area-inset-bottom)" }} aria-hidden={barHidden}>
        <div className="flex items-center justify-between gap-3 px-4 py-2.5">
          {/* Ausverkauft: kein Preis in der Leiste, dort fehlt der Satz, dass die Plätze vergeben sind */}
          <span className="campaign-mono min-w-0 text-[11px] uppercase tracking-[0.12em] text-white">{GYM29.name}{price && !soldOut && <span className="block text-[#FBFF00]">{price} {TARIFF_TEXT.perMonth}</span>}</span>
          {soldOut
            ? <Link to="/mitgliedschaft" tabIndex={barHidden ? -1 : 0} className="campaign-button flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap bg-[#FBFF00] px-4 py-2.5 text-xs font-bold uppercase tracking-[0.14em] text-black motion-reduce:transition-none">Mitgliedschaften ansehen</Link>
            : <button type="button" onClick={toForm} tabIndex={barHidden ? -1 : 0} className="campaign-button flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap bg-[#FBFF00] px-4 py-2.5 text-xs font-bold uppercase tracking-[0.14em] text-black motion-reduce:transition-none">{TARIFF_TEXT.cta} <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" /></button>}
        </div>
      </div>
    </main>
  );
}
