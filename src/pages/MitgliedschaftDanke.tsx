/*
 * /mitgliedschaft/danke: Ziel nach dem Abschluss von GYM, SKILL oder PERFORMANCE (StartCheckout navigiert mit ?offer=TARIF&vertrag=NUMMER).
 * Purchase (Meta) mit value = Preis aus dem rate-bundle beim Abschluss (sessionStorage skill-contract), currency EUR, content_name Tarif,
 * eventID = Vertragsnummer, einmal pro Vertragsnummer. Google Ads Conversion "Kauf" wie bisher (gadsConversion, transaction_id = Vertragsnummer).
 * Nächster Schritt Scan-Termin, WhatsApp-Knopf mit "Hi, ich habe gerade TARIF gebucht, wann passt der Scan?".
 */
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Check, MessageCircle } from "lucide-react";
import OnboardingNext from "@/components/OnboardingNext";
import { usePageMeta } from "@/lib/meta";
import { consent, CONSENT_EVENT, track } from "@/lib/pixel";
import { gadsConversion } from "@/lib/gads";
import { utmParams } from "@/lib/events";
import { tarifByName } from "@/config/offers";

const kicker = "font-mono text-[10px] uppercase tracking-[0.22em] text-primary";
const WA_NUMBER = "https://wa.me/4917610877603";

export default function MitgliedschaftDanke() {
  usePageMeta("Du bist drin, SKILL CGN", "Dein Vertrag ist angelegt.", "noindex,nofollow");
  const [params] = useSearchParams();
  const [c, setC] = useState<{ cid: string; offer: string; name: string; price: number | null; t?: string } | null>(null);
  useEffect(() => {
    let s: any = null; try { s = JSON.parse(sessionStorage.getItem("skill-contract") || "null"); } catch {}
    const cid = String(s?.cid || params.get("vertrag") || "").slice(0, 40);
    const offer = tarifByName(String(s?.offer || params.get("offer") || ""))?.name || "";
    setC({ cid, offer, name: typeof s?.name === "string" ? s.name : "", price: typeof s?.price === "number" && s.price > 0 ? s.price : null, t: typeof s?.t === "string" ? s.t : undefined });
  }, [params]);

  /* Kauf messen: nur mit Vertragsnummer und Preis aus dem Abschluss. Kein Listenpreis als Ersatz (Preise nie hart codiert). */
  useEffect(() => {
    if (!c?.cid || c.price == null) return;
    gadsConversion({ value: c.price, currency: "EUR", transactionId: c.cid });
    let fired = false;
    const fire = () => {
      if (fired) return; fired = true;
      const key = "skill-meta-purchase-" + c.cid;
      try { if (sessionStorage.getItem(key)) return; } catch {}
      let tries = 0;
      const send = () => {
        if (window.fbq) { track("Purchase", { value: c.price, currency: "EUR", content_name: c.offer || "Mitgliedschaft", content_type: "product", ...utmParams() }, { eventID: c.cid }); try { sessionStorage.setItem(key, "1"); } catch {} }
        else if (++tries < 20) setTimeout(send, 300);
      };
      send();
    };
    if (consent() === "accepted") setTimeout(fire, 300);
    const onConsent = (e: Event) => { if ((e as CustomEvent).detail === "accepted") setTimeout(fire, 500); };
    window.addEventListener(CONSENT_EVENT, onConsent);
    return () => window.removeEventListener(CONSENT_EVENT, onConsent);
  }, [c]);

  const tarif = c?.offer || "meine Mitgliedschaft";
  const waText = `Hi, ich habe gerade ${tarif} gebucht, wann passt der Scan?`;
  const wa = `${WA_NUMBER}?text=${encodeURIComponent(waText)}`;
  return (
    <main className="min-h-screen overflow-x-clip bg-black text-white">
      <div className="mx-auto w-full max-w-2xl min-w-0 px-5 pb-20 pt-10 md:pt-16">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center bg-primary"><Check className="h-6 w-6 text-black" strokeWidth={3} /></span>
          <p className={kicker}>{c?.offer ? `Mitgliedschaft ${c.offer}` : "Mitgliedschaft"}</p>
        </div>
        <h1 className="mt-5 font-display text-6xl uppercase leading-[0.85] md:text-8xl">Du bist drin{c?.name ? "," : "."}{c?.name && <><br /><span className="text-primary">{c.name}.</span></>}</h1>
        <p className="mt-5 text-lg leading-relaxed text-white/80">{c?.offer ? <>Dein Vertrag für <strong className="text-white">{c.offer}</strong> ist angelegt.</> : "Dein Vertrag ist angelegt."} Eine Mail mit Vertrag und SEPA-Mandat ist unterwegs.</p>
        {c?.cid && <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.16em] text-white/40">Vertragsnummer {c.cid}</p>}

        <div className="mt-10 border-2 border-primary bg-[#1a2224] p-5">
          <p className={kicker}>Dein nächster Schritt</p>
          <p className="mt-3 font-display text-4xl uppercase leading-none">Scan-Termin.</p>
          <p className="mt-3 text-sm leading-relaxed text-white/75">Zum Start machen wir deinen 3D Körperscan. Schreib uns kurz, wann es dir passt, oder buch unten direkt einen Termin.</p>
          <a href={wa} target="_blank" rel="noopener noreferrer" className="campaign-button mt-4 flex min-h-14 w-full items-center justify-center gap-3 bg-primary px-4 py-4 text-sm font-bold uppercase tracking-[0.1em] text-black hover:bg-white"><MessageCircle className="h-4 w-4 shrink-0" /> Scan-Termin per WhatsApp</a>
        </div>

        <OnboardingNext checkoutToken={c?.t} contractId={c?.cid || undefined} waText={waText} />

        <div className="mt-12 space-y-2 border-t border-white/10 pt-6 text-sm text-white/60">
          <p><strong className="text-white">Adresse.</strong> SKILL CGN, Herzogstraße 16 bis 20, 50667 Köln, zwei Minuten vom Neumarkt.</p>
          <p><strong className="text-white">Öffnungszeiten.</strong> Montag bis Donnerstag 7 bis 22 Uhr, Freitag 7 bis 20 Uhr, Samstag und Sonntag 9 bis 20 Uhr.</p>
          <p>Widerruf 14 Tage ab Abschluss, Details in den <Link to="/agb" className="text-primary underline">AGB</Link>.</p>
        </div>
      </div>
    </main>
  );
}
