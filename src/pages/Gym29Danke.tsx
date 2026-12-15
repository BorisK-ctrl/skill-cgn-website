/*
 * /gym29/danke: Dankeseite nach dem Abschluss von GYM 29 (Auftrag Boris vom 15.12.2026, B5, B-D6 und B-D8). Noindex, ohne Navbar und Footer
 * der Website (src/components/Layout.tsx), nicht verlinkt. Unten derselbe Fuß wie auf /gym29 (src/components/Gym29Footer.tsx): Impressum,
 * Datenschutz, AGB, Vertrag kündigen und Cookie-Einstellungen, damit der Widerruf hier so leicht ist wie die Zustimmung.
 * Daten wie auf /mitgliedschaft/danke (src/pages/MitgliedschaftDanke.tsx): sessionStorage "skill-contract" aus src/components/StartCheckout.tsx
 * und die Vertragsnummer über linkValue("vertrag") (src/lib/urlSecrets.ts), Regeln rein in src/lib/tariffContract.ts. Hier zählt nur ein
 * Abschluss von GYM 29 (onlyGym29 in src/config/offers.ts), kein anderer Tarif. Ohne eigenen Abschluss wie dort derselbe Satz, aber ohne
 * Vertragsdaten.
 * Inhalt: "Du bist drin.", Vertrag angelegt und Bestätigung per Mail, direkt darunter die Buchung für Körperscan und Trainingsplan
 * (src/components/OnboardingNext.tsx als Scan-Termin wie auf /mitgliedschaft/danke, ohne dessen Block Mitbringen), dann Adresse,
 * Öffnungszeiten und was mitbringen in einem Satz. Kein Link zum Probetraining und kein Satz zu Kursen.
 * Aussehen wie /gym29 (Boris 15.12.2026): Linien #3a4547, feines Korn (skill-noise), Adresse und Zeiten ohne Gelb, mit
 * prefers-reduced-motion keine Bewegung (skill-calm, src/styles/index.css).
 * Messung am echten Erfolgspunkt, nur mit Zustimmung, sofort oder beim Erteilen auf dieser Seite, je Vertrag einmal: Meta Purchase (value =
 * Monatsbeitrag aus dem rate-bundle, beim Abschluss gespeichert, EUR, content_name "GYM 29"), Google Ads "Kauf" (src/lib/gads.ts) und OpenAI
 * subscription_created (plan_enrollment, Betrag in Cent, src/lib/oaiq.ts). Kennung jeweils purchaseId aus dem Checkout-Schlüssel
 * (src/lib/trackerId.ts), nie die Vertragsnummer. Kein appointment_scheduled für den Scan-Termin (B-D8). Im Testmodus (Vertragsnummer TEST,
 * Vorschau oder lokaler Schalter, src/lib/testmode.ts) nichts davon und keine Terminbuchung, auf dem Studio-Gerät misst ohnehin nichts.
 */
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Check, MapPin } from "lucide-react";
import OnboardingNext from "@/components/OnboardingNext";
import Gym29Footer from "@/components/Gym29Footer";
import { OPENING_HOURS } from "@/components/Footer";
import { SCAN_EXPECT, scanWhatsAppText } from "@/pages/MitgliedschaftDanke";
import { usePageMeta } from "@/lib/meta";
import { afterConsent, track } from "@/lib/pixel";
import { gadsPurchase } from "@/lib/gads";
import { oaiqAfterConsent, oaiqEnrollment, oaiqMeasureOnce } from "@/lib/oaiq";
import { utmParams } from "@/lib/events";
import { testModeActive, TEST_LABEL } from "@/lib/testmode";
import { linkValue } from "@/lib/urlSecrets";
import { purchaseId } from "@/lib/trackerId";
import { readTariffContract, type TariffContract } from "@/lib/tariffContract";
import { GYM29, onlyGym29 } from "@/config/offers";

const kicker = "campaign-mono text-[10px] uppercase tracking-[0.22em] text-[#FBFF00]";
const bis = (s: string) => s.replace(/\s*–\s*/g, " bis ");

function TestBooking() {
  return <div className="mt-6 border-2 border-dashed border-[#FBFF00] bg-[#1a2224] p-5"><p className="text-sm leading-relaxed text-white/80">{TEST_LABEL}. Hier steht sonst die Terminbuchung.</p></div>;
}
const Waiting = () => <div className="mt-6 min-h-[120px]" aria-hidden="true" />;

export default function Gym29Danke() {
  usePageMeta("Willkommen bei SKILL CGN", "Dein Vertrag ist angelegt.", "noindex,nofollow");
  const [params] = useSearchParams();
  /* undefined = noch nicht gelesen (Prerendering, erster Render) */
  const [c, setC] = useState<TariffContract | undefined>(undefined);
  useEffect(() => {
    let s: unknown = null; try { s = JSON.parse(sessionStorage.getItem("skill-contract") || "null"); } catch {}
    setC(readTariffContract(s, linkValue("vertrag"), params.get("offer"), testModeActive(), onlyGym29));
  }, [params]);

  /* Kauf messen, nur ein eigener Abschluss außerhalb des Testmodus mit Preis aus dem rate-bundle (measure). Ohne Checkout-Schlüssel keine
     Kennung: dann Meta ohne eventID, ohne Google-Conversion und ohne OpenAI-Ereignis (event_id ist dort Pflicht für die Einmaligkeit). */
  useEffect(() => {
    if (!c?.measure) return;
    const eid = purchaseId(c.t);
    const stopGads = eid ? gadsPurchase({ value: c.price, currency: "EUR", transactionId: eid }) : () => {};
    const key = "skill-meta-purchase-" + c.cid;
    const stopMeta = afterConsent(() => {
      try { if (sessionStorage.getItem(key)) return; } catch {}
      track("Purchase", { value: c.price, currency: "EUR", content_name: GYM29.name, content_type: "product", ...utmParams() }, eid ? { eventID: eid } : undefined);
      try { sessionStorage.setItem(key, "1"); } catch {}
    });
    const stopOaiq = eid ? oaiqAfterConsent(() => { oaiqMeasureOnce("sub-" + c.cid, "subscription_created", oaiqEnrollment(GYM29.key, c.price * 100), { event_id: eid }); }) : () => {};
    return () => { stopGads(); stopMeta(); stopOaiq(); };
  }, [c]);

  const waText = scanWhatsAppText(GYM29.name);
  /* Terminbuchung erst, wenn klar ist, ob es ein Test ist. Im Test nur der Platzhalter. */
  const booking = c === undefined ? () => <Waiting /> : c.test ? () => <TestBooking /> : undefined;

  return (
    <main className="skill-calm skill-noise campaign-page bg-black text-white">
      <header className="border-b border-[#3a4547] bg-black">
        <div className="mx-auto flex max-w-[1480px] items-center justify-between gap-4 px-5 py-4 md:px-10">
          <img src="/img/logo-white.svg" alt="SKILL CGN" className="h-5 w-auto md:h-7" width={160} height={28} />
          <span className="campaign-mono text-[10px] uppercase tracking-[0.22em] text-[#d4d9db]">Köln Innenstadt</span>
        </div>
      </header>

      <section className="mx-auto w-full min-w-0 max-w-2xl px-5 py-12 md:py-20">
        {c?.test && <p role="status" className="campaign-mono mb-6 inline-block border border-[#FBFF00] px-2 py-1 text-[10px] uppercase tracking-[0.16em] text-[#FBFF00]">{TEST_LABEL}</p>}
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center bg-[#FBFF00]" aria-hidden="true"><Check className="h-6 w-6 text-black" strokeWidth={3} /></span>
          <p className={kicker}>{GYM29.name}</p>
        </div>
        <h1 className="campaign-display mt-5 text-6xl uppercase leading-[0.85] md:text-8xl">Du bist drin.</h1>
        {/* Wie auf /mitgliedschaft/danke: der Satz immer, die Vertragsnummer nur aus dem Abschluss oder der Übergabe (readTariffContract) */}
        <p className="mt-5 text-lg leading-relaxed text-white/80">Dein Vertrag ist angelegt. Die Bestätigung kommt per Mail.</p>
        <p className="campaign-mono mt-2 min-h-[1rem] text-[10px] uppercase tracking-[0.16em] text-white/55">{c?.cid ? `Vertragsnummer ${c.cid}` : ""}</p>

        <OnboardingNext checkoutToken={c?.t} contractId={c?.cid || undefined} waText={waText} title="Scan-Termin." expectTitle="Das erwartet dich beim Scan-Termin" expect={SCAN_EXPECT} booking={booking} noTrack={c === undefined || c.test} bring={false} />

        <div className="mt-12 border-t border-[#3a4547] pt-8">
          <p className={kicker}>So findest du uns</p>
          <p className="mt-4 flex items-start gap-3 text-base font-bold text-white"><MapPin className="mt-0.5 h-5 w-5 shrink-0 text-white" aria-hidden="true" />SKILL CGN, Herzogstraße 16 bis 20, 50667 Köln</p>
          <ul className="mt-6 border border-[#3a4547]">
            {OPENING_HOURS.map(o => <li key={o.days} className="flex items-center justify-between gap-3 border-b border-[#3a4547] px-4 py-3 last:border-0"><span className="text-sm font-bold uppercase tracking-wide text-[#d4d9db]">{bis(o.days)}</span><span className="campaign-mono whitespace-nowrap text-sm text-white">{bis(o.hours)}</span></li>)}
          </ul>
          <p className="mt-6 text-base font-bold text-white">Bring Sportsachen und saubere Sportschuhe mit.</p>
        </div>
      </section>

      <Gym29Footer className="border-t border-[#3a4547]" />
    </main>
  );
}
