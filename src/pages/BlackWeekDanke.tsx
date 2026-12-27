/*
 * /blackweek/danke: Ziel nach dem Black-Week-Abschluss (StartCheckout gibt die Vertragsnummer mit handOver weiter, linkValue("vertrag"),
 * src/lib/urlSecrets.ts, nicht über die Adresse).
 * Kauf-Event genau hier, beide nur mit Zustimmung, sofort oder beim Erteilen auf dieser Seite: Google Ads Conversion "Kauf" (src/lib/gads.ts)
 * und Meta Purchase (value 29, EUR, content_name "ONLY GYM 29"). Beide mit der pseudonymen Kennung aus dem Checkout-Schlüssel des
 * Abschlusses (purchaseId, src/lib/trackerId.ts, nie aus der Vertragsnummer), je Vertrag nur einmal (sessionStorage), Dedup mit der
 * Conversions API aus checkout-lead. Ohne Schlüssel (Vertragsnummer nur aus dem Link) keine Kennung: Meta ohne eventID, Google ohne Conversion.
 * Dieselbe Seite dient als /cyberweek/danke (src/pages/CyberWeekDanke.tsx): nur Kampagnenname und content_name "Cyber Week" sind anders.
 * value ist der Preis aus dem rate-bundle beim Abschluss (sessionStorage skill-contract), der Kampagnenpreis nur als Ersatz.
 * Testmodus (/gym29/danke in einer Netlify-Vorschau, auch direkt aufgerufen, oder Vertragsnummer TEST, src/lib/testmode.ts): Hinweis oben, kein
 * Kauf-Ereignis, statt der Terminbuchung nur ein Platzhalter.
 */
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Check } from "lucide-react";
import OnboardingNext from "@/components/OnboardingNext";
import { usePageMeta } from "@/lib/meta";
import { CONSENT_EVENT, marketingAllowed, track } from "@/lib/pixel";
import { gadsPurchase } from "@/lib/gads";
import { utmParams } from "@/lib/events";
import { WHATSAPP } from "@/lib/magicline";
import { BLACK_WEEK } from "@/lib/blackweek";
import { linkValue } from "@/lib/urlSecrets";
import { purchaseId } from "@/lib/trackerId";
import { testModeSilent, TEST_CONTRACT, TEST_LABEL } from "@/lib/testmode";

const kicker = "campaign-mono text-[10px] uppercase tracking-[0.22em] text-[#FBFF00]";

export interface GymOnlyDankeProps { campaign: string; pixelName: string; fallbackPrice: number }
export default function BlackWeekDanke() {
  return <GymOnlyDanke campaign="Black Week" pixelName={BLACK_WEEK.pixelName} fallbackPrice={BLACK_WEEK.price} />;
}

export function GymOnlyDanke({ campaign, pixelName, fallbackPrice }: GymOnlyDankeProps) {
  usePageMeta(`Du bist drin, ${campaign} bei SKILL CGN`, "Dein Vertrag ist angelegt.", "noindex,nofollow");
  const { key: entry } = useLocation();
  /* Vertrag aus dem Abschluss (sessionStorage), sonst aus dem Link (linkValue). undefined = noch nicht gelesen (Prerendering, erster Render),
     null = kein Abschluss bekannt */
  const [c, setC] = useState<{ cid: string; name: string; price: number; t?: string; test: boolean } | null | undefined>(undefined);
  useEffect(() => {
    let s: any = null; try { s = JSON.parse(sessionStorage.getItem("skill-contract") || "null"); } catch {}
    const cid = String(s?.cid || linkValue("vertrag") || "").slice(0, 40);
    const test = testModeSilent() || cid === TEST_CONTRACT || s?.test === true;
    setC(prev => !cid && !test ? prev ?? null : { cid, name: s?.name || "", price: typeof s?.price === "number" && s.price > 0 ? s.price : fallbackPrice, t: typeof s?.t === "string" ? s.t : undefined, test });
  }, [entry]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!c || c.test) return;
    const eid = purchaseId(c.t);
    const stopGads = eid ? gadsPurchase({ value: c.price, currency: "EUR", transactionId: eid }) : () => {};
    let fired = false;
    const fire = () => {
      if (fired || !marketingAllowed()) return; fired = true;
      const key = "skill-meta-purchase-" + c.cid;
      try { if (sessionStorage.getItem(key)) return; } catch {}
      let tries = 0;
      const send = () => {
        if (window.fbq) { track("Purchase", { value: c.price, currency: "EUR", content_name: pixelName, content_type: "product", ...utmParams() }, eid ? { eventID: eid } : undefined); try { sessionStorage.setItem(key, "1"); } catch {} }
        else if (++tries < 20) setTimeout(send, 300);
      };
      send();
    };
    /* Nur mit Zustimmung, im Kassen-Tab und auf dem Studio-Gerät nie, auch nicht die Sperre im Browser (marketingAllowed in src/lib/pixel.ts) */
    if (marketingAllowed()) setTimeout(fire, 300);
    const onConsent = (e: Event) => { if ((e as CustomEvent).detail === "accepted") setTimeout(fire, 500); };
    window.addEventListener(CONSENT_EVENT, onConsent);
    return () => { stopGads(); window.removeEventListener(CONSENT_EVENT, onConsent); };
  }, [c, pixelName]);

  /* Terminbuchung erst, wenn klar ist, ob es ein Test ist (wie src/pages/MitgliedschaftDanke.tsx). Im Test wird nichts geladen oder gebucht. */
  const booking = c === undefined ? () => <div className="mt-6 min-h-[120px]" aria-hidden="true" />
    : c?.test ? () => <div className="mt-6 border-2 border-dashed border-[#FBFF00] bg-[#1a2224] p-5"><p className="text-sm leading-relaxed text-white/80">{TEST_LABEL}. Hier steht sonst die Terminbuchung.</p></div> : undefined;

  return (
    <main className="campaign-page min-h-screen overflow-x-clip bg-black text-white">
      <header className="border-b border-white/10">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-5 py-4">
          <Link to="/" aria-label="SKILL CGN Startseite"><img src="/img/logo-white.svg" alt="SKILL CGN" width={160} height={17} className="h-5 w-auto" /></Link>
          <span className="campaign-mono text-[10px] uppercase tracking-[0.18em] text-[#FBFF00]">Vertrag angelegt</span>
        </div>
      </header>
      <div className="mx-auto w-full max-w-2xl min-w-0 px-5 pb-20 pt-10 md:pt-16">
        {c?.test && <p role="status" className="campaign-mono mb-6 inline-block border border-[#FBFF00] px-2 py-1 text-[10px] uppercase tracking-[0.16em] text-[#FBFF00]">{TEST_LABEL}</p>}
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center bg-[#FBFF00]"><Check className="h-6 w-6 text-black" strokeWidth={3} /></span>
          <p className={kicker}>{campaign} · Gym Only</p>
        </div>
        <h1 className="campaign-display mt-5 text-6xl uppercase leading-[0.85] md:text-8xl">Du bist drin{c?.name ? "," : "."}{c?.name && <><br /><span className="text-[#FBFF00]">{c.name}.</span></>}</h1>
        <p className="mt-5 text-lg leading-relaxed text-white/80">Dein Vertrag ist angelegt. Eine Mail mit Vertrag und SEPA-Mandat ist unterwegs.</p>
        {c?.cid && <p className="campaign-mono mt-2 text-[10px] uppercase tracking-[0.16em] text-white/40">Vertragsnummer {c.cid}</p>}

        <OnboardingNext checkoutToken={c?.t} contractId={c?.cid} waText={`Hallo SKILL Team, ich habe gerade Gym Only 29 gebucht${c?.name ? `, ${c.name}` : ""}. Wann passt mein Onboarding?`} booking={booking} noTrack={c === undefined || !!c?.test} />

        <div className="mt-12 space-y-2 border-t border-white/10 pt-6 text-sm text-white/60">
          <p><strong className="text-white">Adresse:</strong> SKILL CGN, Herzogstraße 16–20, 50667 Köln, zwei Minuten vom Neumarkt.</p>
          <p><strong className="text-white">Öffnungszeiten:</strong> Montag bis Donnerstag 7 bis 22 Uhr, Freitag 7 bis 20 Uhr, Samstag und Sonntag 9 bis 20 Uhr.</p>
          <p>Widerruf 14 Tage ab Abschluss, Details in den <Link to="/agb" className="underline text-[#FBFF00]">AGB</Link>. Fragen: <a href={WHATSAPP} className="underline text-[#FBFF00]">WhatsApp 0176 10877603</a>.</p>
        </div>
      </div>
    </main>
  );
}
