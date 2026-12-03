/*
 * /cyberweek: Cyber Week, GYM Only (1. bis 6.12.2026, Entscheidung Boris 30.11.2026). Gleiches Angebot, gleiche Abschlussstrecke, gleiche Texte zu
 * Leistungen und Konditionen wie /blackweek, nur neu verpackt (CampaignLanding theme="cyber"). Angebot 1215762330, Term 1215762340.
 * Preis und Abrechnungsrhythmus live aus dem rate-bundle (src/lib/cyberweek.ts), nie hart codiert. Vertragsstart am Abschlusstag, Dankeseite /cyberweek/danke.
 * Zeitsteuerung: vor dem 1.12. leitet /cyberweek auf /blackweek, ab 7.12. auf /mitgliedschaft (App.tsx, netlify/edge-functions/zeitweiche.ts).
 * Fehlt das Angebot im rate-bundle, zeigt die Seite einen Hinweis mit WhatsApp statt des Formulars.
 */
import { useEffect, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import CampaignLanding from "@/components/CampaignLanding";
import CyberCountdown from "@/components/CyberCountdown";
import StartCheckout from "@/components/StartCheckout";
import { usePageMeta } from "@/lib/meta";
import { consent, track, CONSENT_EVENT } from "@/lib/pixel";
import { useRateBundles } from "@/lib/useRateBundles";
import { CYBER_WEEK, CYBER_WEEK_PHOTO, cyberWeekActive, cyberOffer, cyberWeekVideo, cyberCountdownLabel, useCyberWeekMsLeft } from "@/lib/cyberweek";
import { PARKING } from "@/lib/tarife";
import { WHATSAPP } from "@/lib/magicline";
import { FaqJsonLd, OffersJsonLd } from "@/lib/jsonld";
import { useResume } from "@/pages/Start39";

const forYou = [
  "Du trainierst lieber allein und brauchst keine Classes.",
  "Du willst ein gutes Gym in der Innenstadt, ohne lange Bindung.",
  "Du willst wissen, wo du stehst: 3D Scan und Assessment zum Start.",
] as const;

/* Stempel hinter dem Preis, im Cyber-Look: eckige Klammern, Mono, blinkender Punkt. Kein Preisvergleich. */
const CyberStamp = () => (
  <span className="cyber-edge ml-3 inline-flex flex-col bg-black px-2.5 py-2 align-middle font-sans leading-none sm:ml-5 sm:px-3.5 sm:py-2.5">
    <span className="cyber-tag whitespace-nowrap text-[11px] font-bold tracking-[0.18em] sm:text-sm"><span className="cyber-dot" aria-hidden="true" />Cyber Deal</span>
    <span className="campaign-mono mt-1.5 whitespace-nowrap text-[10px] tracking-[0.18em] text-white/70 sm:text-xs">NUR BIS {CYBER_WEEK.endShort}</span>
  </span>
);

export default function CyberWeek() {
  const { bundles, error } = useRateBundles();
  const { term, price: p, billing, missing } = cyberOffer(bundles);
  usePageMeta(`Cyber Week: GYM Only für ${p} € ${billing.per}, SKILL CGN Köln`, `Cyber Week bei SKILL CGN in Köln: GYM Only für ${p} € ${billing.per}, monatlich kündbar, 0 € Aufnahmegebühr. Nur bis ${CYBER_WEEK.endLabel}.`);
  const left = useCyberWeekMsLeft(60000);
  const ended = left != null && left <= 0;
  const resume = useResume();
  const video = cyberWeekVideo();

  /* ViewContent "Cyber Week" nur mit Consent, sobald der Preis aus dem rate-bundle da ist (oder das Laden scheitert) */
  useEffect(() => {
    if (!cyberWeekActive()) return;
    let fired = false;
    const fire = () => { if (fired) return; fired = true; let tries = 0; const send = () => { if (!cyberWeekActive()) return; if (window.fbq) track("ViewContent", { content_name: CYBER_WEEK.pixelName, content_category: "Membership", value: CYBER_WEEK.price, currency: "EUR" }); else if (++tries < 20) setTimeout(send, 300); }; send(); };
    if (consent() === "accepted") fire();
    const onConsent = (e: Event) => { if ((e as CustomEvent).detail === "accepted") setTimeout(fire, 300); };
    window.addEventListener(CONSENT_EVENT, onConsent);
    return () => window.removeEventListener(CONSENT_EVENT, onConsent);
  }, []);

  /* Texte zu Leistungen und Konditionen wie /blackweek. Rhythmus aus dem rate-bundle: bei 4 WEEK "alle 4 Wochen" plus 13 Abbuchungen im Jahr. */
  const faqs = [
    ["Was kostet es?", `${p} € ${billing.per}, dauerhaft. Kein Preissprung.${billing.weeks4 ? " Abrechnung alle 4 Wochen, das sind 13 Abbuchungen im Jahr." : billing.monthly ? " Abrechnung monatlich." : ""}`],
    ["Wie lange läuft der Vertrag?", "Laufzeit 1 Monat, verlängert sich automatisch um jeweils 1 Monat. Kündigungsfrist 1 Monat zum Laufzeitende, Kündigung per Mail reicht."],
    ["Gibt es eine Aufnahmegebühr?", "Nein, keine Aufnahmegebühr."],
    ["Was ist drin?", "Gym komplett, Dusche, Getränke, Trainingshandtuch, 3D Scan und Assessment zum Start."],
    ["Was ist nicht drin?", "Kurse und Coaching. Dafür gibt es Drop In und Trial Pass im Shop."],
    ["Wer kann buchen?", "Alle ab 18 ohne laufenden SKILL Vertrag. Ein Wechsel aus einem laufenden Vertrag ist nicht möglich."],
    ["Bis wann?", `Abschluss bis ${CYBER_WEEK.endLabel}, 23:59 Uhr. Für dich bleibt es danach dauerhaft bei ${p} € ${billing.per}, solange dein Vertrag läuft.`],
    ["Widerruf?", "14 Tage ab Abschluss, Details in den AGB."],
    [PARKING.faqQ, "Parken ist im Cyber Week Angebot nicht enthalten. Das Parkhaus Brückenstraße liegt zwei Minuten zu Fuß entfernt."],
    ["Wann habt ihr geöffnet?", "Montag bis Donnerstag 7 bis 22 Uhr, Freitag 7 bis 20 Uhr, Samstag und Sonntag 9 bis 20 Uhr. Herzogstraße 16 bis 20, zwei Minuten vom Neumarkt."],
  ] as const;

  const placeholder = (title: string, text: ReactNode) => (
    <div className="cyber-edge bg-[#2A3133] p-6">
      <div className="flex items-start gap-4"><ShieldCheck className="h-7 w-7 shrink-0 text-[#FBFF00]" /><div><p className="font-bold uppercase tracking-[0.12em]">{title}</p><p className="mt-3 text-sm leading-relaxed text-white/60">{text}</p></div></div>
    </div>
  );
  const priceLine = `${p} € ${billing.per}, monatlich kündbar, keine Aufnahmegebühr`;
  /* Formular erst mit Term aus dem rate-bundle, vorher ein Platzhalter (wie /mitgliedschaft/<tarif>). Sonst zeigte StartCheckout nach dem
     Neuladen in Schritt 3 kurz "Vertrag abschließen für 39 €" (Ersatzpreis), Prüfung 1.12.2026. Die gemerkte Sitzung kommt beim Laden zurück. */
  const loading = (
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
  );

  return (
    <>
    <FaqJsonLd items={faqs} />
    <OffersJsonLd offers={[{ name: "CYBER WEEK GYM Only", price: term?.price ?? CYBER_WEEK.price, path: "/cyberweek", billingIncrement: billing.iso, description: `GYM Only, monatlich kündbar, 0 € Aufnahmegebühr, Abschluss bis ${CYBER_WEEK.endLabel}` }]} />
    <CampaignLanding
      theme="cyber"
      ticker={["Cyber Week", "GYM Only", `${p} € ${billing.per}`, "Monatlich kündbar", "0 € Aufnahmegebühr", `Nur bis ${CYBER_WEEK.endShort}`]}
      campaign="GYM Only"
      badge={`Cyber Week · bis ${CYBER_WEEK.endShort}`}
      h1Sub="Fitnessstudio in Köln · Herzogstraße, zwei Minuten vom Neumarkt"
      headline={`CYBER WEEK.\nGYM ONLY.\n${p} €`}
      ctaEarly
      compactIncluded
      accent={`${p} €`}
      afterAccent={<CyberStamp />}
      subline={`${billing.monthly ? "Im Monat" : billing.per.charAt(0).toUpperCase() + billing.per.slice(1)}. Monatlich kündbar.\n0 € Aufnahmegebühr.`}
      sublineAccent={"0 €"}
      video={video ? { ...video, label: `Boris, Founder von SKILL CGN, erklärt den Deal: GYM Only für ${p} € ${billing.per}` } : undefined}
      /* Ohne eigenes Cyber-Week-Video ein Gym-Foto (GYM Only), nicht das Black-Week-Video und nicht das START-39-Kampagnenvideo */
      image={video ? undefined : CYBER_WEEK_PHOTO}
      /* Konditionszeile (Boris 30.11.2026), Rhythmus wie im rate-bundle */
      priceLine={`${p} € ${billing.per}, monatlich kündbar, 0 € Aufnahmegebühr, nur bis ${CYBER_WEEK.endLabel}.`}
      priceNote={<><span className="block font-bold text-white">{p}&nbsp;€ {billing.per} · dauerhaft</span><span className="block">Monatlich kündbar · 0&nbsp;€ Aufnahmegebühr</span><span className="mt-2 block">Enthalten sind Gym-Zugang und freies Training, Getränke, Duschen, Trainingshandtuch sowie 3D-Körperscan und Assessment zum Start. Kurse und Coaching sind nicht enthalten.</span></>}
      bullets={[]}
      included={[
        { label: "Gym komplett", short: "Gym komplett", sub: "Alle Geräte, Freihantelbereich, Kunstrasenbahn" },
        { label: "Dusche", short: "Dusche", sub: "Duschen und Umkleiden" },
        { label: "Getränke", short: "Getränke", sub: "Wasser und Mineraldrinks" },
        { label: "Trainingshandtuch", short: "Handtuch", sub: "Bei jedem Training" },
        { label: "3D Scan und Assessment", short: "3D Scan zum Start", sub: "Zum Start", wide: true },
        { label: "Monatlich kündbar", short: "Monatlich kündbar", sub: "Laufzeit 1 Monat", wide: true },
      ]}
      feeNote={{ label: "Cyber Week Preis", now: `${p} € ${billing.per}` }}
      notIncluded={<><span className="font-bold text-white">Nicht drin: Kurse und Coaching.</span> Dafür gibt es Drop In und Trial Pass im <Link to="/shop" className="underline hover:text-[#FBFF00]">Shop</Link>.</>}
      cta="Jetzt sichern"
      ctaNote={`Nur bis ${CYBER_WEEK.endLabel}. Nicht für Mitglieder mit laufendem Vertrag. Preis inkl. MwSt.`}
      stickyLabel={`${p} € ${billing.per}`}
      countdown={ended || left == null ? "" : cyberCountdownLabel(left)}
      timer={ended ? null : <CyberCountdown variant="campaign" />}
      forYou={forYou}
      frame={[
        { t: "SCAN ZUM START.", c: "Scaneca 3D-Körperscan und Assessment. Dein Nullpunkt, gemessen, nicht geschätzt." },
        { t: "TRAINING DAZWISCHEN.", c: "Gym komplett: alle Geräte, Freihantelbereich, Kunstrasenbahn. Du trainierst, wann es dir passt." },
        { t: "MONATLICH KÜNDBAR.", c: "Laufzeit 1 Monat, Kündigung per Mail. Du bleibst, solange es dir etwas bringt." },
      ]}
      urbanText="Dann kennst du unsere Classes schon. GYM Only gibt dir, was Urban Sports nicht hat: das Gym mit allen Geräten, so oft du willst, dazu 3D Scan und Assessment zum Start."
      coachQuote="Progression vor Perfektion. Mit effektivem und effizientem Programming bringe ich jeden Kunden zum Ziel."
      faqs={faqs}
      form={error ? placeholder("Angebot gerade nicht erreichbar", <>Das Mitgliedersystem antwortet nicht. Lade die Seite neu oder schreib uns per <a href={WHATSAPP} className="underline">WhatsApp</a>.</>)
        : ended ? placeholder("Cyber Week ist beendet", <>Das Angebot war bis {CYBER_WEEK.endLabel} buchbar. Alle Mitgliedschaften findest du unter <Link to="/mitgliedschaft" className="underline">Mitgliedschaft</Link>.</>)
        : missing || (bundles && !term) ? placeholder("Gerade nicht online buchbar", <>Das Angebot ist im Mitgliedersystem gerade nicht freigeschaltet. Schreib uns per <a href={WHATSAPP} className="underline">WhatsApp</a>, wir legen deinen Vertrag direkt an.</>)
        : !term ? loading
        : (
          <>
            <StartCheckout term={term} offerName={CYBER_WEEK.offer} path="/cyberweek" priceLine={priceLine} resume={resume} billing={billing.sepa} priceUnit={billing.per}
              startToday successPath="/cyberweek/danke" utmContent
              notes={{ lead: "CYBER WEEK 29 Website, Schritt 1 abgeschickt", contract: "CYBER WEEK 29 Website, Vertrag abgeschlossen" }}
              summary={[{ label: "Tarif", value: "CYBER WEEK GYM Only" }, { label: "Laufzeit", value: "1 Monat, verlängert sich um je 1 Monat" }, { label: "Preis", value: `${p} € ${billing.per}, dauerhaft` }, { label: "Aufnahmegebühr", value: "Keine" }, { label: "Kündigung", value: "1 Monat Frist zum Laufzeitende" }, { label: "Start", value: "Heute, am Tag des Abschlusses" }, { label: "Classes", value: "Nicht enthalten" }]}
              cancelNote={`Nur für Neukunden ohne laufenden SKILL Vertrag. Laufzeit 1 Monat, verlängert sich automatisch um jeweils 1 Monat. Beitrag ${p} € ${billing.per}, kündbar mit 1 Monat Frist zum Laufzeitende. Erste Abbuchung zum Vertragsstart.`} />
            <p className="campaign-mono mt-3 text-center text-[10px] uppercase tracking-[0.16em] text-white/45">Fragen? <a href={WHATSAPP} target="_blank" rel="noopener noreferrer" className="underline hover:text-[#FBFF00]">WhatsApp</a> · <Link to="/datenschutz" className="underline hover:text-[#FBFF00]">Datenschutz</Link></p>
          </>
        )}
    />
    </>
  );
}
