/*
 * /weihnachten/danke?code=…&session_id=…: Ziel nach der Stripe-Zahlung. Code und Sitzung nimmt src/lib/cleanAddress.ts beim Laden aus der
 * Adresse (linkValue, src/lib/urlSecrets.ts). Wartet, bis der Webhook den Gutschein auf bezahlt gesetzt hat,
 * zeigt ihn und den Weg zum Drucken. Kauf-Event, beide nur mit Zustimmung, sofort oder beim Erteilen auf dieser Seite: Google Ads "Kauf"
 * (transactionId aus der Stripe-Sitzung, src/lib/gads.ts) und Meta Purchase (eventID aus der Stripe-Sitzung wie beim Server-Event), je
 * Gutschein einmal. Das Server-Event (Conversions API) schickt netlify/functions/gift.mts erst auf die Bestätigung dieser Seite hin
 * (/api/gift/purchase, mit der Cookie-Wahl in diesem Moment), der Webhook meldet nichts. Beide Kennungen pseudonym (trackerId,
 * src/lib/trackerId.ts), nie der Gutscheincode oder die Sitzung selbst, und nie aus dem Gutscheincode (zu kurz, ließe sich zurückrechnen):
 * ohne Sitzung keine Google-Conversion und kein eventID.
 * ChatGPT Ads (src/lib/oaiq.ts): order_created wie im Shop, nur mit Zustimmung, einmal je Stripe-Sitzung, event_id wie bei
 * Meta. Betrag in Cent aus GIFT_TIERS. Ohne Gutscheincode und ohne Namen oder Widmung.
 * Am Studio-iPad (src/lib/studio.ts) keines dieser Ereignisse: Die Cookie-Wahl des Geräts gilt nicht für den Käufer. Das Kennzeichen wird nur
 * nach einer Zustimmung gelesen (auch wenn sie erst auf dieser Seite kommt). Ohne Zustimmung geht auch an Google nichts.
 */
import { useEffect, useState } from "react";
import { ArrowRight, Printer } from "lucide-react";
import { usePageMeta } from "@/lib/meta";
import { consent, consentForServer, CONSENT_EVENT, track } from "@/lib/pixel";
import { studioDevice } from "@/lib/studio";
import { oaiqAfterConsent, oaiqMeasureOnce, oaiqProduct } from "@/lib/oaiq";
import { gadsPurchase } from "@/lib/gads";
import { utmParams } from "@/lib/events";
import { GIFT, GIFT_TIERS, normGiftCode } from "@/lib/weihnachten";
import { useGift } from "@/lib/useGift";
import { linkValue } from "@/lib/urlSecrets";
import { trackerId } from "@/lib/trackerId";
import GiftVoucherCard from "@/components/GiftVoucherCard";

const kicker = "campaign-mono text-[10px] uppercase tracking-[0.22em] text-[#FBFF00]";
const day = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`;

export default function WeihnachtenDanke() {
  usePageMeta("Danke für deinen Gutschein, SKILL CGN", "Dein Weihnachtsgutschein ist fertig.", "noindex,nofollow");
  const [code, setCode] = useState(""); const [session, setSession] = useState("");
  useEffect(() => { setCode(normGiftCode(linkValue("code"))); setSession(linkValue("session_id").slice(0, 120)); }, []);
  const { gift, state, error } = useGift(code, true);

  useEffect(() => {
    if (!gift || (consent() === "accepted" && studioDevice())) return;
    const stopGads = session ? gadsPurchase({ value: gift.price, currency: "EUR", transactionId: trackerId(session) }) : () => {};
    let fired = false;
    const fire = () => {
      if (fired || studioDevice()) return; fired = true;
      const key = "skill-meta-purchase-" + gift.code;
      try { if (sessionStorage.getItem(key)) return; } catch {}
      let tries = 0;
      const send = () => {
        if (window.fbq) { track("Purchase", { value: gift.price, currency: "EUR", content_name: GIFT.pixelName, content_type: "product", ...utmParams() }, session ? { eventID: trackerId(session) } : undefined); try { sessionStorage.setItem(key, "1"); } catch {} }
        else if (++tries < 20) setTimeout(send, 300);
      };
      send();
    };
    if (consent() === "accepted") setTimeout(fire, 300);
    const onConsent = (e: Event) => { if ((e as CustomEvent).detail === "accepted") setTimeout(fire, 500); };
    window.addEventListener(CONSENT_EVENT, onConsent);
    return () => { stopGads(); window.removeEventListener(CONSENT_EVENT, onConsent); };
  }, [gift, session]);

  /* Bestätigung an den Server (netlify/functions/gift.mts, /api/gift/purchase): Erst damit meldet er den Kauf an Meta, und nur, wenn die
     Cookie-Wahl jetzt und beim Bestellen "accepted" ist. Nie ohne Zustimmung, am Studio-iPad oder im Kassen-Tab (consentForServer in
     src/lib/pixel.ts), sofort oder beim Erteilen auf dieser Seite, je Gutschein einmal. Ist der Gutschein gerade gesperrt (409), noch zweimal. */
  useEffect(() => {
    if (!gift || !session) return;
    let busy = false, tries = 0, timer = 0;
    const confirm = () => {
      if (busy || consentForServer() !== "accepted") return;
      const key = "skill-gift-purchase-" + gift.code;
      try { if (sessionStorage.getItem(key)) return; } catch {}
      busy = true;
      fetch("/api/gift/purchase", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: gift.code, session, consent: consentForServer() }) })
        .then(r => { if (r.ok) { try { sessionStorage.setItem(key, "1"); } catch {} return; } busy = false; if (r.status === 409 && ++tries < 3) timer = window.setTimeout(confirm, 3000); })
        .catch(() => { busy = false; });
    };
    confirm();
    const onConsent = (e: Event) => { if ((e as CustomEvent).detail === "accepted") confirm(); };
    window.addEventListener(CONSENT_EVENT, onConsent);
    return () => { window.clearTimeout(timer); window.removeEventListener(CONSENT_EVENT, onConsent); };
  }, [gift, session]);

  /* OpenAI order_created: erst wenn /api/gift/voucher den Gutschein als bezahlt liefert, nur mit Stripe-Sitzung (steht immer in der Rückkehr-URL) */
  useEffect(() => {
    const tier = gift ? GIFT_TIERS[gift.tier] : undefined;
    if (!gift || !tier || !session || (consent() === "accepted" && studioDevice())) return;
    return oaiqAfterConsent(() => { if (studioDevice()) return; oaiqMeasureOnce("order-" + session, "order_created", oaiqProduct(`weihnachtsgutschein-${tier.id}`, GIFT.pixelName, tier.cents), { event_id: trackerId(session) }); });
  }, [gift, session]);

  return (
    <main className="campaign-page min-h-screen bg-black text-white">
      <div className="mx-auto max-w-[860px] px-5 py-14 md:px-8 md:py-20">
        <p className={kicker}>Weihnachtsgutschein</p>
        {!gift ? <>
          <h1 className="campaign-display mt-4 text-6xl uppercase leading-[0.9] md:text-8xl">{state === "error" ? "Fast fertig." : "Einen Moment."}</h1>
          <p className="mt-5 text-lg text-white/80">{state === "error" ? `${error} Die Zahlung ist bei uns angekommen, den Gutschein schicken wir dir per Mail. Bei Fragen: WhatsApp 0176 10877603.` : "Wir bestätigen deine Zahlung und machen den Gutschein fertig."}</p>
        </> : gift.status === "redeemed" ? <>
          {/* Eingelöst: /api/gift/voucher nennt dann keine Namen und keine Widmung mehr (netlify/functions/gift.mts) */}
          <h1 className="campaign-display mt-4 text-6xl uppercase leading-[0.9] md:text-8xl">Schon <span className="text-[#FBFF00]">eingelöst.</span></h1>
          <p className="mt-5 text-lg text-white/85">Der Gutschein {gift.title} ist eingelöst. Danke, dass du Training verschenkst.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href="/weihnachten" className="campaign-button inline-flex min-h-14 items-center gap-3 border-2 border-white/30 px-6 py-4 font-bold uppercase tracking-[0.14em] hover:border-[#FBFF00] hover:text-[#FBFF00]">Noch einen verschenken <ArrowRight className="h-5 w-5" /></a>
          </div>
        </> : <>
          <h1 className="campaign-display mt-4 text-6xl uppercase leading-[0.9] md:text-8xl">Geschenk <span className="text-[#FBFF00]">fertig.</span></h1>
          <p className="mt-5 text-lg text-white/85">{gift.delivery === "recipient"
            ? `Wir schicken den Gutschein ${gift.sendDate ? `am ${day(gift.sendDate)} um 8 Uhr` : "jetzt gleich"} an ${gift.recipientName}. Du bekommst ihn auch per Mail.`
            : gift.delivery === "theke" ? "Deine gedruckte Karte liegt ab dem nächsten Öffnungstag im Umschlag an der Theke in der Herzogstraße 16-20. Per Mail hast du ihn auch."
            : "Der Gutschein ist in deinem Postfach. Hier kannst du ihn direkt drucken oder als PDF speichern."}</p>
          <div className="mt-8"><GiftVoucherCard v={gift} size="md" /></div>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href={`/gutschein/${gift.code}`} className="campaign-button inline-flex min-h-14 items-center gap-3 bg-[#FBFF00] px-6 py-4 font-bold uppercase tracking-[0.14em] text-black hover:bg-white"><Printer className="h-5 w-5" /> Drucken oder PDF</a>
            <a href="/weihnachten" className="campaign-button inline-flex min-h-14 items-center gap-3 border-2 border-white/30 px-6 py-4 font-bold uppercase tracking-[0.14em] hover:border-[#FBFF00] hover:text-[#FBFF00]">Noch einen verschenken <ArrowRight className="h-5 w-5" /></a>
          </div>
          <p className="mt-6 text-sm text-white/60">Sobald {gift.recipientName} den Gutschein einlöst, bekommst du eine Mail. Die Rechnung kommt separat von Stripe.</p>
        </>}
      </div>
    </main>
  );
}
