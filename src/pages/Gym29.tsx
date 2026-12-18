/*
 * /gym29: Landingpage GYM 29 (Auftrag Boris vom 15.12.2026, Teil B, B1 bis B6, Entscheidungen B-D1 bis B-D8, am Abend auf Verkauf
 * ausgelegt). Einziges Ziel der bezahlten Anzeigen (Meta, Google, ChatGPT). Von keiner Seite verlinkt, noindex, nofollow, nicht in der
 * Sitemap und nicht in robots.txt.
 * Angebot: GYM für den Preis aus dem rate-bundle, Abrechnung alle 4 Wochen (GYM29.per, Entscheidung Boris 17.12.2026), monatlich kündbar,
 * für die ersten 500 Mitglieder (GYM29 in src/config/offers.ts). Preis und Gebühr nur aus Magicline über die Netlify-Variable
 * VITE_BUNDLE_GYM29_1M (src/lib/useGym29.ts, Regeln in src/lib/gym29.ts), nie ein Platzhalterpreis. Ohne Variable oder ohne gültigen Term
 * leitet die Seite auf /mitgliedschaft (ohne Variable beim Build schon im vorgerenderten HTML, scripts/prerender.mjs). Nie das
 * Black-Week-Angebot. Vorschau mit Platzhalterpreis nur auf Vorschau-Hosts mit ?vorschau=1 im Testmodus (B-D3).
 * Preis fest im HTML (Boris 18.12.2026): Preis, Rhythmus, Gebühr, Kleingedrucktes und FAQ kommen im vorgerenderten HTML aus dem Stand vom
 * Build (scripts/snapshot-gym29.mjs), danach entscheidet das live geladene rate-bundle (live). Formular und ViewContent erst mit live.
 * Streichpreis (Boris 15.12.2026, laut Boris vom Anwalt freigegeben): "statt" mit dem regulären GYM-Preis aus dem rate-bundle (anchor aus
 * useGym29, gym29Anchor in src/lib/gym29.ts), nur wenn er höher ist und beide im selben Rhythmus abrechnen, nie in der Vorschau, nie
 * ausverkauft, nie als Zahl im Code. Derzeit aus: GYM jeden Monat, GYM 29 alle 4 Wochen. Er steht neben der gelben Preiszeile (außerhalb der
 * h1), im Abschluss, in der festen Leiste und im Kopf des Formulars (strikePrice). Nur Anzeige: Ereignisse und Server bekommen den Preis von
 * GYM 29.
 * Aufbau (B3): Kopf mit Logo und "Köln Innenstadt", kein Menü. Hero mit Studiofoto, Preis mit Streichpreis, Zähler mit Balken, Knopf und
 * Kleingedrucktem, am Handy (390 x 844) Preis, Streichpreis und Knopf über y 650, darunter liegt der Cookie-Banner. Direkt darunter ein
 * Streifen mit der Google-Bewertung, der Aufnahmegebühr (nur bei 0) und den Öffnungszeiten. Alles drin, zwei Fotos, Dein Start mit Knopf,
 * drei Bewertungen, Formular (src/components/StartCheckout.tsx, nur SEPA, Testmodus wie die Tarife), Standort, FAQ, Abschluss mit Claim,
 * Preis, Zähler und Knopf, Footer nur mit Impressum, Datenschutz, AGB, Vertrag kündigen und Cookie-Einstellungen
 * (src/components/Gym29Footer.tsx, derselbe auf /gym29/danke). Flächen abwechselnd schwarz und #2A3133, jede Überschrift mit kurzer gelber
 * Zeile darüber, Gelb sonst nur für den einen Knopf im Bild, Preise, die Preiszeile im Hero und die feste Leiste.
 * Feste Leiste unten (nur Handy): Name, Streichpreis, Preis und Knopf. Weg, solange der Hero-Knopf noch nicht oben hinaus ist, solange der
 * Knopf in Dein Start, das Formular oder der Knopf im Abschluss im Bild ist oder gleich von unten ins Bild kommt, ab dem Knopf im Abschluss
 * bis zum Seitenende, solange der Cookie-Banner offen ist (src/lib/cookieBanner.ts) oder ein Eingabefeld den Fokus hat. Über Standort und
 * FAQ ist sie da. Sie kommt erst nach 250 ms freier Bahn und geht sofort, so blitzt sie nicht auf. Ihr Pfeil zeigt zum Formular, unter dem
 * Formular also nach oben. So stehen nie zwei gelbe Knöpfe der Seite im Bild. Die Seite hat unten Platz für die Leiste samt Safe Area,
 * damit sie nie Footer-Links oder Formularfelder verdeckt.
 * Hohe Bildschirme (ab 1040 px Höhe): Die Knöpfe in Dein Start und im Abschluss sind dort weiß umrandet statt gelb (skill-cta-second),
 * weil sonst der gelbe Knopf des Formulars mit im Bild stünde.
 * Zähler (B2, B-D4): "Noch X von 500 Plätzen zu <Preis>." aus GET /api/gym29-plaetze, ohne Zahl oder mit Zahl älter als 8 Tage kein Zähler.
 * Darunter nur als Bild ein dünner Balken mit dem Anteil der vergebenen Plätze, erst ab einem vergebenen Platz. Bei 0 kein Formular,
 * stattdessen der Knopf "Mitgliedschaften ansehen" auf /mitgliedschaft, auch in Dein Start, im Abschluss und in der festen Leiste.
 * Messung (B6, B-D8): PageView und page_viewed kommen von den Pixeln, ViewContent "GYM 29" über afterConsent, InitiateCheckout und OpenAI
 * checkout_started beim Absenden von Schritt 1 (StartCheckout). Im Testmodus und auf dem Studio-Gerät nichts.
 * Bewegung: ein Auftritt beim Laden im Hero (skill-enter, nie das Bild, es ist das LCP-Element), die Leiste gleitet. Mit
 * prefers-reduced-motion bewegt sich nichts (skill-calm am main), das Springen zum Formular ist dann ohne Animation. Die Hilfsklassen
 * skill-noise, skill-lines, skill-shade, skill-enter, skill-cta, skill-cta-second und skill-calm stehen in src/styles/index.css.
 */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { ArrowDown, ArrowRight, ArrowUp, Check, ChevronDown, MapPin, Minus, type LucideIcon } from "lucide-react";
import StartCheckout from "@/components/StartCheckout";
import { scrollMotion } from "@/lib/motion";
import Gym29Footer from "@/components/Gym29Footer";
import { OPENING_HOURS } from "@/components/Footer";
import { GYM_IMAGES } from "@/components/GymGallery";
import { usePageMeta } from "@/lib/meta";
import { afterConsent, track } from "@/lib/pixel";
import { useGym29, useGym29Places } from "@/lib/useGym29";
import { closingNote, euroText, laterHint, priceLine, summaryRows, trustLine, LATER_LABEL } from "@/lib/tariffText";
import { REVIEWS, GOOGLE_RATING, GOOGLE_RATING_TEXT } from "@/lib/reviews";
import { useResume } from "@/lib/useResume";
import { testModeActive } from "@/lib/testmode";
import { COOKIE_BANNER_EVENT, cookieBannerOpen } from "@/lib/cookieBanner";
import { GYM29_BUILD } from "@/lib/gym29Env";
import { GYM29, TARIFF_TEXT } from "@/config/offers";
import type { ResolvedTerm } from "@/lib/tariffs";

/** Kurze gelbe Zeile über jeder Überschrift */
const eyebrow = "campaign-mono text-[11px] uppercase tracking-[0.22em] text-[#FBFF00]";
const h2 = "campaign-display text-5xl uppercase leading-[0.88] md:text-7xl";
const cta = "skill-cta flex min-h-14 w-full items-center justify-center gap-3 px-6 py-4 text-sm font-bold uppercase tracking-[0.14em]";
/** Knopf in Dein Start und im Abschluss: auf hohen Bildschirmen weiß umrandet statt gelb (skill-cta-second in src/styles/index.css), dort
 *  steht sonst der gelbe Knopf des Formulars mit im Bild. Der Rahmen ist sonst durchsichtig, so bleibt die Größe gleich. */
const cta2 = `${cta} skill-cta-second border border-transparent`;
const barCta = "skill-cta flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap px-4 py-2.5 text-xs font-bold uppercase tracking-[0.14em]";
/** Zweiter Knopf ohne Gelb (ausverkauft im Formularbereich, dort steht der gelbe Knopf aus Dein Start oft im selben Bild) */
const ghost = "flex min-h-14 w-full items-center justify-center gap-3 border border-white px-6 py-4 text-sm font-bold uppercase tracking-[0.14em] text-white hover:bg-white hover:text-black active:bg-[#d4d9db] active:text-black";
const label = "campaign-mono block text-[11px] uppercase leading-snug tracking-[0.14em] text-[#b0b8bc]";
/** Platz im Auftritt des Hero (skill-enter): je Schritt 70 ms später */
const at = (i: number) => ({ "--i": i }) as CSSProperties;
/* Zeiten wie im Footer und auf der Startseite (OPENING_HOURS), hier mit "bis" statt Strich */
const bis = (s: string) => s.replace(/\s*–\s*/g, " bis ");
/* Der Scan-Text der Galerie spricht vom Fortschritt (SKILL scannt alle 8 Wochen). GYM 29 hat nur den Scan zum Start, deshalb ein eigener Satz. */
const PHOTOS = ["07-hyrox-schlitten", "09-scaneca-3d-scan"].map(f => GYM_IMAGES.find(i => i.file === f)!)
  .map(p => (p.file === "09-scaneca-3d-scan" ? { ...p, text: "3D-Körperscan zum Start. Dein Startpunkt in Zahlen." } : p));
const STEPS = ["Online abschließen.", "Termin für Körperscan und Trainingsplan wählen.", "Bändchen abholen und loslegen."] as const;
/* Bewertung als große Zahl, daneben der Rest des Satzes, beides aus src/lib/reviews.ts. Keine Sterne als Zeichen oder Grafik. */
const RATING_LABEL = GOOGLE_RATING_TEXT.startsWith(GOOGLE_RATING) ? GOOGLE_RATING_TEXT.slice(GOOGLE_RATING.length).trim() : GOOGLE_RATING_TEXT;
const HOURS = OPENING_HOURS[0];

/** Kleingedrucktes unter dem ersten Knopf und im Abschluss (B1), Preis aus dem rate-bundle */
const finePrint = (rt: ResolvedTerm, per: string) => `Preis inklusive Mehrwertsteuer.${rt.fee > 0 ? ` Einmalige Aufnahmegebühr ${euroText(rt.fee)}.` : ""} Für Neukunden ab 18. Kein Wechsel aus laufenden Verträgen. ${euroText(rt.price)} ${per} gelten für die ersten ${GYM29.places} Mitglieder, solange der Vertrag läuft.`;

/** FAQ (B3 Punkt 9, Antworten nach B-D5): Sätze aus B1, Inhalt aus GYM29, Widerruf wie auf den Tarifkarten und /mitgliedschaft/danke, mit
 *  Link auf /agb (B-D5). "Keine Aufnahmegebühr" nur bei flatFees 0, sonst die Gebühr aus den Daten. */
function faqs(rt: ResolvedTerm, per: string): { q: string; a: ReactNode }[] {
  const price = euroText(rt.price);
  const year = per === GYM29.per ? ` Abgebucht wird alle 4 Wochen, das sind ${GYM29.perYear} Abbuchungen im Jahr.` : "";
  return [
    { q: "Was kostet es?", a: `${price} ${per}.${year} Preis inklusive Mehrwertsteuer. ${rt.fee === 0 ? "Keine Aufnahmegebühr." : `Aufnahmegebühr ${euroText(rt.fee)}.`}` },
    { q: "Wie lange läuft der Vertrag?", a: `Laufzeit 1 Monat, monatlich kündbar. ${price} ${per} gelten für die ersten ${GYM29.places} Mitglieder, solange der Vertrag läuft.` },
    { q: "Was ist drin?", a: GYM29.items.join(" ") },
    { q: "Was ist nicht drin?", a: GYM29.notIncluded },
    { q: "Wer kann buchen?", a: `Für Neukunden ab 18. Kein Wechsel aus laufenden Verträgen. Gilt für die ersten ${GYM29.places} Mitglieder.` },
    { q: "Widerruf", a: <>14 Tage Widerruf beim Onlineabschluss, mehr dazu in den <Link to="/agb" className="text-white underline underline-offset-2 hover:text-[#d4d9db]">AGB</Link>.</> },
  ];
}

/** Streichpreis: "statt" und der reguläre GYM-Preis durchgestrichen, grau, nie gelb. amount kommt fertig aus anchor (euroText). */
function Strike({ amount, className = "text-[#b0b8bc]", amountClass = "" }: { amount: string; className?: string; amountClass?: string }) {
  return <span className={`campaign-mono uppercase ${className}`}>statt <s className={amountClass}>{amount}</s></span>;
}

/** Zähler (B2): der Satz bleibt Text für alle, darunter ein dünner Balken mit dem Anteil der vergebenen Plätze (500 minus frei), nur als Bild
 *  (aria-hidden) und erst ab einem vergebenen Platz. Ausverkauft: der Satz zu den vergebenen Plätzen und der volle Balken. */
function Places({ free, price }: { free: number; price: string }) {
  const taken = Math.min(GYM29.places, Math.max(0, GYM29.places - free));
  return (
    <div>
      {free > 0
        ? <p className="campaign-mono text-[13px] leading-tight text-white">Noch <span className="text-[26px] leading-none">{free}</span> von {GYM29.places} Plätzen zu {price}.</p>
        : <p className="campaign-mono text-[13px] leading-tight text-white">Die {GYM29.places} Plätze zu {price} sind vergeben.</p>}
      {taken > 0 && <div className="mt-2 h-1 w-full max-w-xs bg-[#3a4547]" aria-hidden="true"><div className="h-full bg-white" style={{ width: `${(taken / GYM29.places) * 100}%` }} /></div>}
    </div>
  );
}

/* Feste Leiste (nur Handy), Zonen in denen sie weg ist:
   hero   Hero-Knopf noch im Bild oder darunter (noch nicht oben hinaus)
   start  Knopf nach Dein Start im Bild
   form   Formular im Bild (B-D5)
   end    Knopf im Abschluss im Bild oder schon darüber, also auch Kleingedrucktes und Footer am Seitenende
   "Im Bild" heißt hier: bis AHEAD px unter dem unteren Rand, so ist die Leiste weg, bevor ein gelber Knopf unter ihr auftaucht. Oben gilt der
   Rand selbst, damit die Leiste über Standort und FAQ wieder da ist. formAbove: das Formular liegt über dem Bild, der Pfeil der Leiste zeigt
   dann nach oben. */
const AHEAD = 80;
/** Die Leiste kommt erst, wenn sie so lange frei sein darf (ms), weg ist sie sofort. So blitzt sie in kurzen Lücken zwischen zwei Zonen
 *  nicht auf. */
const SHOW_DELAY = 250;
type Zones = { hero: boolean; start: boolean; form: boolean; end: boolean; formAbove: boolean };
const sameZones = (a: Zones, b: Zones) => a.hero === b.hero && a.start === b.start && a.form === b.form && a.end === b.end && a.formAbove === b.formAbove;

export default function Gym29() {
  usePageMeta("GYM 29 bei SKILL CGN in Köln", "GYM bei SKILL CGN, HYROX Official Gym in der Kölner Innenstadt. Monatlich kündbar, online abschließen.", "noindex,nofollow");
  const { status, rt, live, preview, anchor } = useGym29();
  /* Rhythmus nach dem Preis: GYM 29 alle 4 Wochen, der Platzhalter der Vorschau ist GYM und rechnet jeden Monat ab */
  const per = preview ? TARIFF_TEXT.perMonth : GYM29.per;
  const places = useGym29Places();
  const { search } = useLocation();
  const resume = useResume(testModeActive);
  /* Vorschau ohne eigenes Angebot: Plätze als Platzhalter, wenn der Zähler keine Zahl hat (B-D3) */
  const free = places ?? (preview ? GYM29.places : places);
  const soldOut = !!rt && free === 0;
  /* Streichpreis nur mit bekanntem, höherem regulärem GYM-Preis (anchor, nie in der Vorschau) und nie ausverkauft */
  const strike = anchor && !soldOut ? euroText(anchor) : "";

  /* ViewContent "GYM 29", einmal beim Öffnen, sobald der Preis live bestätigt ist (nicht schon mit dem Stand vom Build). Nur nach Zustimmung
     (afterConsent), nie im Testmodus. Immer der Preis von GYM 29, nie der Streichpreis. */
  const vc = useRef<number | null>(null);
  vc.current = rt && live && !preview ? rt.price : null;
  const ready = status === "ready" && live && !preview;
  useEffect(() => {
    if (!ready || testModeActive()) return;
    return afterConsent(() => { const v = vc.current; if (v) track("ViewContent", { content_name: GYM29.name, content_category: "Membership", value: v, currency: "EUR" }); });
  }, [ready]);

  /* Feste Leiste: weg in den Zonen oben (Zones), solange der Cookie-Banner offen ist und solange ein Eingabefeld den Fokus hat. Gemessen
     wird die Lage der Knöpfe und des Formulars bei jedem Scrollen (einmal je Bild), bei neuer Fenstergröße und wenn die Seite ihre Höhe
     ändert (FAQ auf, Schritte im Formular). So stimmt der Stand auch nach einem Sprung, etwa ans Seitenende. */
  const heroCtaRef = useRef<HTMLDivElement>(null);
  const startCtaRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLElement>(null);
  const endCtaRef = useRef<HTMLDivElement>(null);
  const [zones, setZones] = useState<Zones>({ hero: true, start: false, form: false, end: false, formAbove: false });
  const [banner, setBanner] = useState(false);
  const [typing, setTyping] = useState(false);
  const hasRt = !!rt;
  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const h = window.innerHeight;
      const box = (el: Element | null) => (el ? el.getBoundingClientRect() : null);
      const inView = (r: DOMRect | null) => !!r && r.bottom >= 0 && r.top <= h + AHEAD;
      const hero = box(heroCtaRef.current), form = box(formRef.current), end = box(endCtaRef.current);
      const next: Zones = {
        hero: !!hero && hero.bottom >= 0,
        start: inView(box(startCtaRef.current)),
        form: inView(form),
        end: !!end && end.top <= h + AHEAD,
        formAbove: !!form && form.bottom < 0,
      };
      setZones(z => (sameZones(z, next) ? z : next));
    };
    const schedule = () => { if (!frame) frame = window.requestAnimationFrame(measure); };
    measure();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(schedule) : null;
    ro?.observe(document.body);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      ro?.disconnect();
    };
  }, [hasRt]);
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
  const hideNow = !rt || banner || typing || zones.hero || zones.start || zones.form || zones.end;
  /* barReady: die Leiste darf seit SHOW_DELAY ms ununterbrochen da sein */
  const [barReady, setBarReady] = useState(false);
  useEffect(() => {
    setBarReady(false);
    if (hideNow) return;
    const t = window.setTimeout(() => setBarReady(true), SHOW_DELAY);
    return () => window.clearTimeout(t);
  }, [hideNow]);
  const barHidden = hideNow || !barReady;
  const BarIcon = zones.formAbove ? ArrowUp : ArrowDown;

  /* Knöpfe "Jetzt starten": ins erste leere Eingabefeld, Feld mittig im Bild und fokussiert. Lädt das Formular noch, kurz darauf warten. */
  const toForm = () => {
    const sec = formRef.current; if (!sec) return;
    const behavior = scrollMotion();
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
  /* Aufnahmegebühr im Streifen nur bei 0 aus dem rate-bundle und solange es Plätze gibt. Beim Laden hält ein leeres Feld den Platz, so steht
     im vorgerenderten HTML kein Betrag und nichts springt. */
  const fee = status === "loading" ? "loading" : rt && rt.fee === 0 && !soldOut ? "zero" : "none";
  const allMemberships = (cls: string) => <Link to="/mitgliedschaft" className={cls}>Mitgliedschaften ansehen <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>;
  /* Pfeil in Richtung Formular: nach unten im Hero und in Dein Start, nach oben im Abschluss (dort liegt das Formular darüber) */
  const startButton = (cls: string, Icon: LucideIcon) => (soldOut ? allMemberships(cls) : <button type="button" onClick={toForm} className={cls}>{TARIFF_TEXT.cta} <Icon className="h-4 w-4" aria-hidden="true" /></button>);

  return (
    <main className="skill-calm campaign-page bg-black pb-[calc(5rem+env(safe-area-inset-bottom))] text-white md:pb-0">
      {preview && (
        <p role="status" className="campaign-mono border-b-2 border-[#FBFF00] bg-[#2A3133] px-5 py-3 text-[11px] uppercase leading-relaxed tracking-[0.12em] text-[#FBFF00]">{GYM29_BUILD ? "Vorschau. Das Angebot GYM 29 fehlt in Magicline oder rechnet nicht alle 4 Wochen ab." : "Vorschau ohne Angebot GYM 29 (Netlify-Variable VITE_BUNDLE_GYM29_1M fehlt)."} Preis und Plätze sind Platzhalter, es wird nichts gesendet.</p>
      )}

      {/* 1. Kopf: Logo, rechts der Ort, kein Menü und kein Link */}
      <header className="border-b border-[#3a4547] bg-black">
        <div className="mx-auto flex max-w-[1480px] items-center justify-between gap-4 px-5 py-4 md:px-10">
          <img src="/img/logo-white.svg" alt="SKILL CGN" className="h-5 w-auto md:h-7" width={160} height={28} />
          <span className="campaign-mono text-[10px] uppercase tracking-[0.22em] text-[#d4d9db]">Köln Innenstadt</span>
        </div>
      </header>

      {/* 2. Hero mit Studiofoto: am Handy als Hintergrund, am Rechner rechts daneben. Das Foto ist das LCP-Element und bewegt sich nie. */}
      <section className="relative isolate overflow-hidden border-b border-[#3a4547]">
        <div className="mx-auto max-w-[1480px] lg:grid lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:gap-16 lg:px-10 lg:py-14">
          <div className="absolute inset-0 -z-10 lg:relative lg:inset-auto lg:z-0 lg:order-2">
            <picture>
              <source media="(max-width: 1023px)" srcSet="/img/gym/hero-racks-freihanteln-m.webp" width={800} height={1000} />
              <img src="/img/gym/hero-racks-freihanteln.webp" alt="Freihantelbereich mit Racks bei SKILL CGN" width={1086} height={1358} {...{ fetchpriority: "high" } as Record<string, string>} decoding="async" className="h-full w-full object-cover lg:aspect-[4/5] lg:h-auto" />
            </picture>
            <div className="absolute inset-0 bg-gradient-to-t from-black via-black/80 to-black/10 lg:hidden" aria-hidden="true" />
          </div>
          <div className="px-5 pb-8 pt-36 max-md:[@media(max-height:740px)]:pt-16 md:px-10 md:pt-64 lg:order-1 lg:px-0 lg:py-0">
            <p className={`${eyebrow} skill-enter`} style={at(0)}>HYROX Official Gym</p>
            {/* Streichpreis rechts in der Zeile "GYM.", über dem Ende der Preiszeile, außerhalb der h1. Weiß, weil er am Handy über dem hellen
                oberen Teil des Fotos steht (Kontrast). Ab lg 112 px, ab xl 120 px: so bleibt die Preiszeile von 1024 px an einzeilig und der
                Streichpreis steht über ihrem Ende. */}
            <div className="relative mt-3 w-fit max-w-full">
              <h1 className="campaign-display uppercase leading-[0.86] text-[60px] min-[390px]:text-[64px] sm:text-[96px] lg:text-[112px] xl:text-[120px]">
                <span className="skill-enter block" style={at(1)}>GYM.</span>
                {/* Preis groß, der Rhythmus direkt dahinter in derselben Zeile (Preis, dann "alle 4 Wochen."), nie der Preis allein */}
                <span className="block min-h-[0.86em] text-[#FBFF00]">{rt ? <span key="preis" className="skill-enter block" style={at(2)}>{price}{" "}<span className="whitespace-nowrap text-[0.4em] leading-none [word-spacing:0.12em]">{per}.</span></span> : ""}</span>
              </h1>
              {strike && (
                <p className="skill-enter absolute right-0 top-0 flex h-[0.86em] items-end pb-[0.1em] text-[60px] leading-none min-[390px]:text-[64px] sm:text-[96px] lg:text-[112px] xl:text-[120px]" style={at(3)}>
                  <Strike amount={strike} className="text-[11px] tracking-[0.16em] text-white sm:text-sm" amountClass="text-[28px] tracking-normal decoration-[3px] sm:text-[40px] lg:text-5xl" />
                </p>
              )}
            </div>
            <p className="campaign-display mt-3 text-[26px] uppercase leading-[1.05] text-[#d4d9db] sm:text-4xl">
              <span className="skill-enter block" style={at(3)}>Monatlich kündbar.</span>
              <span className="block min-h-[1.05em]">{rt ? <span key="gebuehr" className="skill-enter block" style={at(4)}>{rt.fee === 0 ? "Keine Aufnahmegebühr." : `Aufnahmegebühr ${euroText(rt.fee)}.`}</span> : ""}</span>
            </p>
            {/* Zähler: Platz frei halten, damit nichts springt, wenn er kommt oder ausbleibt */}
            {/* Platz für den Zähler. Auf kurzen Handy-Bildschirmen nicht freigehalten, damit "Jetzt starten" über dem Cookie-Banner bleibt */}
            <div className="mt-4 min-h-[2.75rem] max-md:[@media(max-height:740px)]:min-h-0" aria-live="polite">
              {rt && typeof free === "number" && <div key="zaehler" className="skill-enter" style={at(5)}><Places free={free} price={`${price} ${per}`} /></div>}
            </div>
            <div ref={heroCtaRef} className="skill-enter mt-4 lg:max-w-md" style={at(6)}>{startButton(cta, ArrowDown)}</div>
            <p className="mt-3 min-h-[4.25rem] text-[11px] leading-relaxed text-[#b0b8bc] lg:max-w-md">{rt ? <span key="klein" className="skill-enter block" style={at(7)}>{finePrint(rt, per)}</span> : ""}</p>
          </div>
        </div>
      </section>

      {/* 3. Beleg direkt unter dem Hero: Google-Bewertung als große Zahl ohne Sterne, Aufnahmegebühr nur bei 0, Öffnungszeiten aus den Daten */}
      <div className="skill-noise border-b border-[#3a4547] bg-[#2A3133]">
        <ul className={`skill-lines mx-auto grid max-w-[1480px] grid-cols-2 ${fee === "none" ? "md:grid-cols-2" : "md:grid-cols-3"}`}>
          <li className={`bg-[#2A3133] px-5 py-5 md:px-10 md:py-8 ${fee === "none" ? "col-span-2 md:col-span-1" : ""}`}>
            <span className="campaign-mono block text-[44px] leading-none text-white md:text-6xl">{GOOGLE_RATING}</span>{" "}
            <span className={`${label} mt-2`}>{RATING_LABEL}</span>
          </li>
          {fee !== "none" && (
            <li className="bg-[#2A3133] px-5 py-5 md:px-10 md:py-8" aria-hidden={fee === "loading" || undefined}>
              {fee === "zero" && rt && <><span className="campaign-mono block text-[44px] leading-none text-white md:text-6xl">{euroText(rt.fee)}</span>{" "}<span className={`${label} mt-2`}>Aufnahmegebühr</span></>}
            </li>
          )}
          <li className="col-span-2 bg-[#2A3133] px-5 py-5 md:col-span-1 md:px-10 md:py-8">
            <span className="campaign-mono block text-2xl leading-none text-white md:text-4xl">{bis(HOURS.hours)}</span>{" "}
            <span className={`${label} mt-2`}>{bis(HOURS.days)}</span>
          </li>
        </ul>
      </div>

      {/* 4. Alles drin, die letzte Zeile grau */}
      <section className="skill-noise border-b border-[#3a4547] bg-black py-14 md:py-20">
        <div className="mx-auto max-w-[1480px] px-5 md:px-10">
          <p className={eyebrow}>Inklusive</p>
          <h2 className={`${h2} mt-4`}>Alles drin.</h2>
          <ul className="mt-8 border-t border-[#3a4547] md:max-w-2xl">
            {GYM29.items.map(i => <li key={i} className="flex items-start gap-4 border-b border-[#3a4547] py-4 text-lg font-bold leading-snug text-white md:text-xl"><span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center border border-white" aria-hidden="true"><Check className="h-4 w-4 text-white" strokeWidth={3} /></span>{i}</li>)}
            <li className="flex items-start gap-4 border-b border-[#3a4547] py-4 text-lg leading-snug text-[#b0b8bc] md:text-xl"><span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center border border-[#3a4547]" aria-hidden="true"><Minus className="h-4 w-4 text-[#b0b8bc]" /></span>{GYM29.notIncluded}</li>
          </ul>
        </div>
      </section>

      {/* 5. Zwei Fotos: HYROX Schlitten und 3D Körperscan, Beschriftung auf dem Foto über einem dunklen Verlauf */}
      <section className="skill-noise border-b border-[#3a4547] bg-[#2A3133] py-14 md:py-20">
        <div className="mx-auto max-w-[1480px] px-5 md:px-10">
          <div className="skill-lines grid border border-[#3a4547] sm:grid-cols-2">
            {PHOTOS.map(p => (
              <figure key={p.file} className="skill-shade bg-black">
                <img src={`/img/gym/${p.file}-m.webp`} srcSet={`/img/gym/${p.file}-m.webp 720w, /img/gym/${p.file}.webp 1080w`} sizes="(min-width: 640px) 50vw, 100vw" alt={p.label} width={720} height={960} loading="lazy" decoding="async" className="block aspect-[3/4] w-full object-cover" />
                <figcaption className="absolute inset-x-0 bottom-0 z-[1] p-5 md:p-7"><span className="campaign-mono text-[11px] uppercase tracking-[0.22em] text-white">{p.label}</span><span className="mt-2 block max-w-sm text-sm leading-relaxed text-[#d4d9db]">{p.text}</span></figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Dein Start, drei Schritte, danach der Knopf zum Formular */}
      <section className="skill-noise border-b border-[#3a4547] bg-black py-14 md:py-20">
        <div className="mx-auto max-w-[1480px] px-5 md:px-10">
          <p className={eyebrow}>So startest du</p>
          <h2 className={`${h2} mt-4`}>Dein Start.</h2>
          <ol className="skill-lines mt-8 grid border border-[#3a4547] md:grid-cols-3">
            {STEPS.map((s, i) => <li key={s} className="flex items-start gap-5 bg-black p-6"><span className="campaign-mono text-4xl leading-none text-white md:text-5xl">0{i + 1}</span><span className="pt-1 text-base font-bold leading-snug text-white">{s}</span></li>)}
          </ol>
          <div ref={startCtaRef} className="mt-8 md:max-w-md">{startButton(cta2, ArrowDown)}</div>
        </div>
      </section>

      {/* 7. Drei Bewertungen, Zitate unverändert (src/lib/reviews.ts), ohne Sterne und ohne Link nach außen */}
      <section className="skill-noise border-b border-[#3a4547] bg-[#2A3133] py-14 md:py-20">
        <div className="mx-auto max-w-[1480px] px-5 md:px-10">
          <p className={eyebrow}>Bewertungen</p>
          <p className="campaign-mono mt-4 text-[11px] uppercase tracking-[0.16em] text-[#d4d9db]">{GOOGLE_RATING_TEXT}</p>
          <ul className="skill-lines mt-6 grid border border-[#3a4547] md:grid-cols-3">
            {REVIEWS.map(r => <li key={r.name} className="bg-[#2A3133] px-5 py-6 md:px-7 md:py-7"><blockquote className="text-base font-bold leading-snug text-white md:text-lg">{r.text}</blockquote><p className="campaign-mono mt-4 text-[10px] uppercase tracking-[0.2em] text-[#b0b8bc]">{r.name}, Google</p></li>)}
          </ul>
        </div>
      </section>

      {/* 8. Formular, nur SEPA. Ausverkauft: kein Formular, nur der Weg zu den Mitgliedschaften. */}
      <section ref={formRef} id="formular" className="skill-noise scroll-mt-4 border-b border-[#3a4547] bg-black py-14 md:py-20">
        <div className="mx-auto max-w-2xl px-5 md:px-0">
          {status !== "error" && !soldOut && <p className={`${eyebrow} mb-4`}>Online abschließen</p>}
          {status === "error" ? (
            <div className="border-2 border-[#d4d9db] bg-[#2A3133] p-6" role="status">
              <p className="campaign-display text-3xl uppercase leading-none">{rt ? "Das Formular lädt gerade nicht." : "Die Preise laden gerade nicht."}</p>
              <p className="mt-3 text-sm leading-relaxed text-[#d4d9db]">Lade die Seite gleich noch einmal.</p>
            </div>
          ) : soldOut ? (
            <div className="border-2 border-[#3a4547] bg-[#2A3133] p-6" role="status">
              <p className="campaign-display text-3xl uppercase leading-none">Die {GYM29.places} Plätze zu {price} {per} sind vergeben.</p>
              {allMemberships(`${ghost} mt-6`)}
            </div>
          ) : rt && live ? (
            /* Formular nur mit live bestätigtem Angebot, nie mit dem Stand vom Build allein (im vorgerenderten HTML steht der Platzhalter) */
            <StartCheckout term={rt.term} offerName={GYM29.name} path={GYM29.path} months={1} priceLine={priceLine(rt, per)} resume={resume}
              summary={summaryRows({ name: GYM29.name }, rt, per)} cancelNote={closingNote(rt)} successPath={GYM29.thanks} testMode
              notes={{ lead: `${GYM29.name} Website, Schritt 1 abgeschickt`, contract: `Onlineabschluss ${GYM29.name}, monatlich kündbar` }}
              billing={preview ? "jeden Monat" : GYM29.sepa} priceUnit={per} strikePrice={strike || undefined} trustNote={trustLine(rt)} laterLabel={LATER_LABEL} laterHint={latest => laterHint(rt, latest)} />
          ) : (
            <div className="border border-white/10 bg-[#1a2224] p-5 md:p-7" aria-busy="true">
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

      {/* 9. Standort, ohne Karte */}
      <section className="skill-noise border-b border-[#3a4547] bg-[#2A3133] py-14 md:py-20">
        <div className="mx-auto grid max-w-[1480px] gap-10 px-5 md:grid-cols-2 md:px-10">
          <div>
            <p className={eyebrow}>Standort</p>
            <h2 className={`${h2} mt-4`}>So findest du uns.</h2>
            <p className="mt-6 flex items-start gap-3 text-base font-bold text-white"><MapPin className="mt-0.5 h-5 w-5 shrink-0 text-white" aria-hidden="true" />Herzogstraße 16 bis 20, 50667 Köln</p>
            <p className="mt-3 pl-8 text-sm leading-relaxed text-[#b0b8bc]">Das Parkhaus Brückenstraße liegt zwei Minuten zu Fuß entfernt.</p>
          </div>
          <div>
            <p className="campaign-mono text-[11px] uppercase tracking-[0.22em] text-[#b0b8bc]">Öffnungszeiten</p>
            <ul className="mt-4 border border-[#3a4547]">
              {OPENING_HOURS.map(o => <li key={o.days} className="flex items-center justify-between gap-3 border-b border-[#3a4547] px-4 py-3 last:border-0"><span className="text-sm font-bold uppercase tracking-wide text-[#d4d9db]">{bis(o.days)}</span><span className="campaign-mono whitespace-nowrap text-sm text-white">{bis(o.hours)}</span></li>)}
            </ul>
          </div>
        </div>
      </section>

      {/* 10. FAQ, mit Tastatur bedienbar (details und summary) */}
      {rt && (
        <section className="skill-noise border-b border-[#3a4547] bg-black py-14 md:py-20">
          <div className="mx-auto grid max-w-[1100px] gap-8 px-5 md:grid-cols-[1fr_2fr] md:px-10">
            <div><p className={eyebrow}>FAQ</p><h2 className={`${h2} mt-4`}>Häufige Fragen.</h2></div>
            <div className="border-t border-[#3a4547]">
              {faqs(rt, per).map(f => (
                <details key={f.q} className="group border-b border-l-2 border-[#3a4547] open:border-l-white open:bg-[#2A3133]">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 [&::-webkit-details-marker]:hidden">
                    <span className="text-sm font-black uppercase tracking-wide md:text-base">{f.q}</span>
                    <ChevronDown className="h-5 w-5 shrink-0 text-[#b0b8bc] transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
                  </summary>
                  <p className="px-5 pb-5 text-sm leading-relaxed text-[#d4d9db]">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 11. Abschluss: Claim, Preis mit Streichpreis, Zähler, Knopf zum Formular (Pfeil nach oben, das Formular liegt darüber) und
          Kleingedrucktes. Ausverkauft: Satz und Mitgliedschaften. */}
      {rt && (
        <section className="skill-noise border-b border-[#3a4547] bg-[#2A3133] py-16 md:py-24">
          <div className="mx-auto grid max-w-[1480px] gap-10 px-5 md:px-10 lg:grid-cols-[1.25fr_0.75fr] lg:items-end">
            <div>
              <p className={eyebrow}>{GYM29.name}</p>
              <h2 className="campaign-display mt-4 text-[64px] uppercase leading-[0.86] sm:text-8xl lg:text-[136px]">Put in the work.</h2>
            </div>
            <div className="w-full lg:max-w-md lg:justify-self-end">
              {!soldOut && (
                <p className="campaign-mono flex flex-wrap items-baseline gap-x-3 gap-y-2">
                  <span className="text-5xl leading-none text-[#FBFF00] md:text-6xl">{price}</span>{" "}
                  <span className="text-xs uppercase tracking-[0.14em] text-white">{per}</span>
                  {strike && <>{" "}<Strike amount={strike} className="text-xs tracking-[0.14em] text-[#b0b8bc]" amountClass="text-lg tracking-normal decoration-2" /></>}
                </p>
              )}
              {typeof free === "number" && <div className="mt-5"><Places free={free} price={`${price} ${per}`} /></div>}
              <div ref={endCtaRef} className="mt-6">{startButton(cta2, ArrowUp)}</div>
              {!soldOut && <p className="mt-3 text-[11px] leading-relaxed text-[#b0b8bc]">{finePrint(rt, per)}</p>}
            </div>
          </div>
        </section>
      )}

      <Gym29Footer />

      {/* 12. Feste Leiste, nur Handy: Name und Streichpreis, darunter der Preis, rechts der Knopf, mit Safe Area. Versteckt gleitet sie nach unten
          und ist danach unsichtbar, so blitzt sie auch beim Nachfedern am Seitenende nicht auf. */}
      <div className={`fixed inset-x-0 bottom-0 z-40 border-t-2 border-[#FBFF00] bg-black transition-[transform,visibility] duration-200 motion-reduce:transition-none md:hidden ${barHidden ? "invisible translate-y-full" : "visible translate-y-0"}`} style={{ paddingBottom: "env(safe-area-inset-bottom)" }} aria-hidden={barHidden}>
        <div className="flex items-center justify-between gap-3 px-4 py-2.5">
          {/* Ausverkauft: kein Preis und kein Streichpreis in der Leiste, dort fehlt der Satz, dass die Plätze vergeben sind */}
          <p className="campaign-mono min-w-0 uppercase">
            <span className="flex flex-wrap items-baseline gap-x-2 text-[10px] tracking-[0.14em] text-[#d4d9db]"><span>{GYM29.name}</span>{strike && <>{" "}<Strike amount={strike} className="tracking-[0.14em] text-[#b0b8bc]" amountClass="decoration-2" /></>}</span>{" "}
            {/* Rhythmus nie geteilt: passt er nicht neben den Preis (320 px), rutscht er ganz in die nächste Zeile */}
            {price && !soldOut && <span className="mt-1 flex flex-wrap items-baseline gap-x-1.5"><span className="text-lg leading-none text-[#FBFF00]">{price}</span>{" "}<span className="whitespace-nowrap text-[10px] tracking-[0.12em] text-white">{per}</span></span>}
          </p>
          {soldOut
            ? <Link to="/mitgliedschaft" tabIndex={barHidden ? -1 : 0} className={barCta}>Mitgliedschaften ansehen</Link>
            : <button type="button" onClick={toForm} tabIndex={barHidden ? -1 : 0} className={barCta}>{TARIFF_TEXT.cta} <BarIcon className="h-3.5 w-3.5" aria-hidden="true" /></button>}
        </div>
      </div>
    </main>
  );
}
