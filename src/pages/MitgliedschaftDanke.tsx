/*
 * /mitgliedschaft/danke: Dankeseite nach dem Abschluss von GYM oder SKILL (Auftrag Tarife 2027, D5, D7, D8, D16). Noindex. Abschlüsse von
 * PERFORMANCE, die vor dem 15.12.2026 begonnen haben (Formular noch offen), landen auch hier und werden mit ihrem Namen gemessen.
 * Daten wie bei /danke aus sessionStorage "skill-contract" (src/components/StartCheckout.tsx: Angebot, Preis, Vertragsnummer, Start, Laufzeit,
 * Token), die Adresse bringt ?offer=<Tarif> mit, die Vertragsnummer gibt StartCheckout mit handOver weiter (linkValue("vertrag"),
 * src/lib/urlSecrets.ts, ein altes ?vertrag= in der Adresse nimmt src/lib/cleanAddress.ts beim Laden heraus). Gilt nur, wenn der Tarifname
 * GYM oder SKILL ist oder ein Altfall aus LEGACY_TARIFFS (tariffOrLegacyByName in src/config/offers.ts) und die Vertragsnummer zur Adresse
 * passt, sonst nur der Tarifname aus der Adresse und keine Messung. Die Regeln stehen rein in src/lib/tariffContract.ts (readTariffContract,
 * Test: npm run test:formular), die Seite liest nur Speicher, Adresse und Testmodus.
 * Nächster Schritt: Scan-Termin, Buchung wie auf den anderen Dankeseiten (src/components/OnboardingNext.tsx, als Scan-Termin mit eigener
 * Liste: Körperscan, Bändchen, Trainingsplan, Einweisung), dazu der WhatsApp-Knopf mit "Hi, ich habe gerade <Tarif> gebucht, wann passt der Scan?".
 * Messung am echten Erfolgspunkt, beide nur mit Zustimmung, sofort oder beim Erteilen auf dieser Seite: Google Ads Conversion "Kauf"
 * (src/lib/gads.ts, wie src/pages/Danke.tsx) und Meta Purchase, value = Monatspreis aus dem rate-bundle (beim Abschluss gespeichert),
 * currency EUR, content_name = Tarif, event_id und transaction_id = pseudonyme Kennung aus dem Checkout-Schlüssel des Abschlusses
 * (purchaseId, src/lib/trackerId.ts, nie aus der Vertragsnummer), je Vertrag nur einmal. Testmodus (Vertragsnummer TEST oder Netlify-Vorschau, src/lib/testmode.ts):
 * keine Messung, keine Terminbuchung, nur der Hinweis. Auch der Knopf zur App misst dann nichts (noTrack), und in der Vorschau geht auf
 * dieser Seite gar kein Ereignis an Meta oder Google, auch kein PageView (testModeSilent in src/lib/testmode.ts).
 */
import { useChallengeOffer, challengeOfferTexts } from "@/config/challengeOffer";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Check, ClipboardList, Dumbbell, MessageCircle, ScanLine, Watch } from "lucide-react";
import OnboardingNext, { type ExpectItem } from "@/components/OnboardingNext";
import { usePageMeta } from "@/lib/meta";
import { afterConsent, track } from "@/lib/pixel";
import { gadsPurchase } from "@/lib/gads";
import { utmParams } from "@/lib/events";
import { WHATSAPP } from "@/lib/magicline";
import { testModeActive, TEST_LABEL } from "@/lib/testmode";
import { linkValue } from "@/lib/urlSecrets";
import { purchaseId } from "@/lib/trackerId";
import { readTariffContract, type TariffContract } from "@/lib/tariffContract";

const kicker = "campaign-mono text-[10px] uppercase tracking-[0.22em] text-[#FBFF00]";

/* Was beim Scan-Termin passiert, der Termin zum Start mit Körperscan und Trainingsplan. Beide Tarife versprechen den Plan zum Start (GYM
   "Körperscan und Trainingsplan zum Start.", SKILL "Alles aus GYM.", src/config/offers.ts), deshalb steht er in der Liste, Wortlaut wie auf
   den anderen Dankeseiten (src/components/OnboardingNext.tsx). Kein Check-up: der ist der Termin alle 8 Wochen in SKILL. Gleich wie
   SCAN_EXPECT in netlify/functions/lib/tarife.ts (Willkommensmail), npm run test:server prüft das. */
const SCAN_EXPECT: readonly ExpectItem[] = [
  { icon: ScanLine, t: "3D Körperscan", d: "Dein Startpunkt in Zahlen. Muskeln, Körperfett und Haltung." },
  { icon: Watch, t: "Dein Bändchen", d: "Damit kommst du ab dem Tag ins Gym." },
  { icon: ClipboardList, t: "Dein Trainingsplan", d: "Wir erstellen ihn für dich, passend zu deinem Scan und deinem Ziel." },
  { icon: Dumbbell, t: "Einweisung", d: "Wir zeigen dir die Geräte und wie alles läuft. Danach legst du los." },
];

/** WhatsApp-Text wie im Auftrag (D8) */
export const scanWhatsAppText = (tariff: string) => `Hi, ich habe gerade ${tariff} gebucht, wann passt der Scan?`;

/* Start "JJJJ-MM-TT" mittags lesen, sonst zeigt ein Gerät westlich von UTC den Vortag (wie src/pages/Danke.tsx) */
const startDe = (s: unknown) => { if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return ""; const d = new Date(s + "T12:00:00"); return isNaN(d.getTime()) ? "" : d.toLocaleDateString("de-DE"); };

/** Platzhalter statt der Terminbuchung im Testmodus: nichts wird geladen oder gebucht */
function TestBooking() {
  return <div className="mt-6 border-2 border-dashed border-[#FBFF00] bg-[#1a2224] p-5"><p className="text-sm leading-relaxed text-white/80">{TEST_LABEL}. Hier steht sonst die Terminbuchung.</p></div>;
}
const Waiting = () => <div className="mt-6 min-h-[120px]" aria-hidden="true" />;

export default function MitgliedschaftDanke() {
  usePageMeta("Willkommen bei SKILL CGN", "Dein Vertrag ist angelegt.", "noindex,nofollow");
  const [params] = useSearchParams();
  /* undefined = noch nicht gelesen (Prerendering, erster Render). tariff leer = kein Tarif bekannt, dann allgemeiner Text. */
  const [c, setC] = useState<TariffContract | undefined>(undefined);
  useEffect(() => {
    let s: unknown = null; try { s = JSON.parse(sessionStorage.getItem("skill-contract") || "null"); } catch {}
    /* Abschluss aus diesem Tab, genau der aus der Adresse, gemessen nur mit Preis aus dem rate-bundle (Regeln in src/lib/tariffContract.ts) */
    setC(readTariffContract(s, linkValue("vertrag"), params.get("offer"), testModeActive()));
  }, [params]);

  /* Kauf messen: Google Ads und Meta Purchase nur mit Zustimmung, sofort oder beim Erteilen auf dieser Seite. Beide mit der Kennung aus dem
     Checkout-Schlüssel (purchaseId), je Vertrag nur einmal. Ohne Schlüssel keine Kennung: Meta dann ohne eventID, Google ohne Conversion. */
  useEffect(() => {
    if (!c?.measure) return;
    const eid = purchaseId(c.t);
    const stopGads = eid ? gadsPurchase({ value: c.price, currency: "EUR", transactionId: eid }) : () => {};
    const key = "skill-meta-purchase-" + c.cid;
    const stopMeta = afterConsent(() => {
      try { if (sessionStorage.getItem(key)) return; } catch {}
      track("Purchase", { value: c.price, currency: "EUR", content_name: c.tariff, content_type: "product", ...utmParams() }, eid ? { eventID: eid } : undefined);
      try { sessionStorage.setItem(key, "1"); } catch {}
    });
    return () => { stopGads(); stopMeta(); };
  }, [c]);

  const challengeOn = useChallengeOffer();
  const name = c?.tariff || "";
  const waText = scanWhatsAppText(name || "meine Mitgliedschaft");
  const start = startDe(c?.start);
  const facts = c ? [c.cid && `Vertragsnummer ${c.cid}`, c.months && (c.months === 12 ? "12 Monate" : "monatlich kündbar"), start && `Start am ${start}`].filter(Boolean).join(", ") : "";
  /* Terminbuchung erst, wenn klar ist, ob es ein Test ist. Im Test nur der Platzhalter. */
  const booking = c === undefined ? () => <Waiting /> : c.test ? () => <TestBooking /> : undefined;

  return (
    <section className="container py-12 md:py-20">
      <div className="mx-auto w-full min-w-0 max-w-2xl">
        {c?.test && <p role="status" className="campaign-mono mb-6 inline-block border border-[#FBFF00] px-2 py-1 text-[10px] uppercase tracking-[0.16em] text-[#FBFF00]">{TEST_LABEL}</p>}
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center bg-primary" aria-hidden="true"><Check className="h-6 w-6 text-primary-foreground" strokeWidth={3} /></span>
          <p className={kicker}>{name ? `Mitgliedschaft ${name}` : "Mitgliedschaft"}</p>
        </div>
        <h1 className="mt-5 font-display text-6xl uppercase leading-[0.85] tracking-tight md:text-8xl">Du bist dabei{c?.first ? "," : "."}{c?.first && <><br /><span className="text-primary">{c.first}.</span></>}</h1>
        <p className="mt-5 font-sans text-lg leading-relaxed text-foreground/80">{name ? `Dein Vertrag für ${name} ist angelegt.` : "Dein Vertrag ist angelegt."} Die Bestätigung mit allen Unterlagen kommt in den nächsten Minuten per E-Mail.</p>
        {facts && <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.16em] text-foreground/45">{facts}</p>}
        {/* Six Week Challenge inklusive bei 12 Monaten (src/config/challengeOffer.ts). Den Platz vergibt der Server, solange welche frei sind, deshalb "kommt per Mail". */}
        {challengeOn && c?.months === 12 && !c.test && <p className="mt-5 max-w-xl border-l-4 border-primary bg-primary/10 px-4 py-3 font-sans text-sm leading-relaxed text-foreground" role="note"><b>Six Week Challenge inklusive.</b> Solange Plätze frei sind, ist deiner reserviert. Die Bestätigung mit dem Link in deinen Challenge Hub kommt gleich per Mail. Start ist am {challengeOfferTexts().start}</p>}

        <div className="mt-8 flex flex-col gap-4 border-l-4 border-primary bg-card p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-sans text-sm leading-relaxed text-foreground/80">Lieber kurz schreiben? Dann finden wir per WhatsApp einen Termin für deinen Scan.</p>
          <a href={`${WHATSAPP}?text=${encodeURIComponent(waText)}`} target="_blank" rel="noopener noreferrer" className="campaign-button inline-flex min-h-12 shrink-0 items-center justify-center gap-2 bg-primary px-5 py-3 font-sans text-xs font-black uppercase tracking-widest text-primary-foreground hover:bg-white"><MessageCircle className="h-4 w-4" aria-hidden="true" /> Scan-Termin per WhatsApp</a>
        </div>

        <OnboardingNext checkoutToken={c?.t} contractId={c?.cid || undefined} waText={waText} title="Scan-Termin." expectTitle="Das erwartet dich beim Scan-Termin" expect={SCAN_EXPECT} booking={booking} noTrack={c === undefined || c.test} />

        <div className="mt-12 space-y-2 border-t border-foreground/10 pt-6 font-sans text-sm text-foreground/60">
          <p><strong className="text-foreground">So findest du uns.</strong> SKILL CGN, Herzogstraße 16 bis 20, 50667 Köln, zwei Minuten vom Neumarkt.</p>
          <p>14 Tage Widerruf ab Abschluss, mehr dazu in den <Link to="/agb" className="text-primary underline">AGB</Link>.</p>
        </div>
      </div>
    </section>
  );
}
