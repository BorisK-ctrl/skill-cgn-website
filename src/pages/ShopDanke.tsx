/*
 * SKILL CGN — Shop Danke-Seite (manus-src/client/src/pages/ShopSuccess.tsx). Ziel des Stripe Payment Links:
 * /shop/danke?p=<produkt-id>&session_id={CHECKOUT_SESSION_ID}. Kaufmessung für Meta und Google nur mit Consent, einmal je Sitzung.
 * Die Sitzung nimmt src/lib/cleanAddress.ts beim Laden aus der Adresse (linkValue, src/lib/urlSecrets.ts), an Meta, Google und OpenAI geht nur
 * die pseudonyme Kennung trackerId("shop_" + Sitzung) (src/lib/trackerId.ts).
 * ChatGPT Ads (src/lib/oaiq.ts): order_created nur mit Consent, einmal je Stripe-Sitzung, event_id wie bei Meta.
 * Personal Training (Kategorie pt): statt "Kurs buchen" direkt die Terminwahl für den ersten Termin, dieselbe wie auf /personal-training-buchen
 * (ProbetrainingBooking kind="personaltraining", nur Boris, 45 Minuten). Ohne Google-Zugang WhatsApp mit Kauf und Zahlungsreferenz im Text.
 * Produkt und Sitzung erst nach dem Mount: Der Prerender kennt beide nicht, sonst Hydration-Fehler.
 */
import { useEffect, useMemo, useState } from "react";
import { Check, ArrowRight, Calendar, MessageCircle } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { usePageMeta } from "@/lib/meta";
import { CONSENT_EVENT, marketingAllowed, track } from "@/lib/pixel";
import { oaiqAfterConsent, oaiqMeasureOnce, oaiqProduct } from "@/lib/oaiq";
import { gadsPurchase } from "@/lib/gads";
import { WHATSAPP } from "@/lib/magicline";
import { findProduct, shopPrice } from "@/lib/shop";
import { linkValue } from "@/lib/urlSecrets";
import ProbetrainingBooking from "@/components/ProbetrainingBooking";
import { trackerId } from "@/lib/trackerId";

export default function ShopDanke() {
  usePageMeta("Danke für deinen Kauf — SKILL CGN", "Dein Ticket ist bestätigt.", "noindex,nofollow");
  const [params] = useSearchParams();
  const [productId, setProductId] = useState<string | null>(null);
  useEffect(() => { setProductId(params.get("p")); }, [params]);
  const product = useMemo(() => findProduct(productId), [productId]);
  /* Erst nach dem Mount lesen: Der Prerender kennt die Sitzung nicht, sonst Hydration-Fehler */
  const [sessionId, setSessionId] = useState("");
  useEffect(() => { setSessionId(linkValue("session_id")); }, []);
  const isPt = product?.category === "pt";
  const [ptDone, setPtDone] = useState(false);
  const ptWaText = `Hallo, ich habe Personal Training${product ? ` (${product.name})` : ""} gekauft und möchte meinen ersten Termin ausmachen.${sessionId ? ` Zahlungsreferenz ${sessionId.slice(-12)}.` : ""}`;

  useEffect(() => {
    if (!product || !sessionId) return;
    const value = product.price / 100;
    /* Google Ads nur mit Zustimmung, sofort oder beim Erteilen auf dieser Seite (src/lib/gads.ts), Kennung aus der Stripe-Sitzung als
       transaction_id gegen Doppelzählung */
    const eid = trackerId("shop_" + sessionId);
    const stopGads = gadsPurchase({ value, currency: "EUR", transactionId: eid });
    let fired = false;
    const fire = () => {
      if (fired || !marketingAllowed()) return; fired = true;
      const key = "skill-shop-purchase-" + sessionId;
      try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, "1"); } catch {}
      let tries = 0;
      const send = () => {
        if (window.fbq) track("Purchase", { value, currency: "EUR", content_name: product.name, content_type: "product" }, { eventID: eid });
        else if (++tries < 20) setTimeout(send, 300);
      };
      send();
    };
    /* Nur mit Zustimmung, im Kassen-Tab und auf dem Studio-Gerät nie, auch nicht die Sperre im Browser (marketingAllowed in src/lib/pixel.ts) */
    if (marketingAllowed()) setTimeout(fire, 300);
    const onConsent = (e: Event) => { if ((e as CustomEvent).detail === "accepted") setTimeout(fire, 500); };
    window.addEventListener(CONSENT_EVENT, onConsent);
    return () => { stopGads(); window.removeEventListener(CONSENT_EVENT, onConsent); };
  }, [product, sessionId]);

  /* OpenAI order_created: eigener Schlüssel skill-oaiq-order-<session_id> (nicht der von Meta), gesetzt erst beim Senden. Betrag in Cent. */
  useEffect(() => {
    if (!product || !sessionId) return;
    const sid = sessionId.slice(0, 200);
    return oaiqAfterConsent(() => { oaiqMeasureOnce("order-" + sid, "order_created", oaiqProduct(product.id, product.name, product.price), { event_id: trackerId("shop_" + sid) }); });
  }, [product, sessionId]);

  return (
    <div className="min-h-screen bg-background text-foreground flex items-center">
      <div className="container max-w-2xl py-20">
        <div className="w-20 h-20 bg-primary flex items-center justify-center mb-8"><Check className="w-10 h-10 text-primary-foreground" /></div>
        <h1 className="text-4xl md:text-5xl font-black uppercase tracking-tight leading-none mb-4">Done.</h1>
        <p className="text-xl text-foreground/70 mb-2">{isPt ? "Dein Personal Training " : "Dein "}<span className="text-primary font-bold">{product?.name || "Ticket"}</span> ist bestätigt{product ? `, ${shopPrice(product.price)}` : ""}. Die Rechnung kommt per E-Mail von Stripe.</p>
        {sessionId && <p className="text-sm text-foreground/40 font-mono mb-8">Zahlungsreferenz: {sessionId.slice(-12)}</p>}
        {isPt ? (
          <div className="border-2 border-primary p-5 md:p-8 bg-card mb-8">
            <h2 className="text-sm font-black uppercase tracking-widest text-primary">{ptDone ? "Dein erster Termin" : "Wähl deinen ersten Termin"}</h2>
            <p className="mt-2 mb-6 text-sm text-foreground/70">45 Minuten 1:1, inklusive 3D Scan und Trainingsplanung für 6 Wochen. Folgetermine stimmst du danach mit deinem Coach ab.</p>
            <ProbetrainingBooking kind="personaltraining" onBooked={setPtDone}
              fallback={<div className="border-2 border-foreground/15 p-5 text-sm leading-relaxed text-foreground/80">Die Terminwahl ist gerade nicht erreichbar. Schreib uns kurz per WhatsApp, wir machen deinen ersten Termin direkt aus.
                <a href={`${WHATSAPP}?text=${encodeURIComponent(ptWaText)}`} target="_blank" rel="noopener noreferrer" className="mt-4 flex min-h-12 items-center justify-center gap-2 bg-primary px-4 text-xs font-black uppercase tracking-widest text-primary-foreground"><MessageCircle className="h-4 w-4" /> Termin per WhatsApp</a></div>} />
          </div>
        ) : <>
        <div className="border-2 border-foreground/10 p-6 md:p-8 bg-card mb-8 space-y-4">
          <h3 className="text-sm font-black uppercase tracking-widest text-primary mb-4">Nächste Schritte</h3>
          {product?.category === "aktion" ? <div className="flex items-start gap-4"><Calendar className="w-5 h-5 text-primary flex-shrink-0 mt-0.5" /><div><p className="font-bold text-sm">Vorbeikommen</p><p className="text-foreground/50 text-sm">Komm zu den Öffnungszeiten in die Herzogstraße 16–20, nenn am Empfang deine E-Mail-Adresse. Deine sechs Monate Gym starten mit dem ersten Besuch.</p></div></div> : <div className="flex items-start gap-4"><Calendar className="w-5 h-5 text-primary flex-shrink-0 mt-0.5" /><div><p className="font-bold text-sm">Kurs buchen</p><p className="text-foreground/50 text-sm">Geh auf die Kursseite und wähle deinen nächsten Termin. Dein Ticket wird beim ersten Besuch im Studio hinterlegt.</p></div></div>}
          <div className="flex items-start gap-4"><MessageCircle className="w-5 h-5 text-primary flex-shrink-0 mt-0.5" /><div><p className="font-bold text-sm">Fragen? WhatsApp.</p><p className="text-foreground/50 text-sm">Schreib uns, wir helfen dir bei der Kurswahl.</p></div></div>
        </div>
        <div className="flex flex-col sm:flex-row gap-4">
          <Link to="/classes" className="inline-flex items-center justify-center gap-3 bg-primary text-primary-foreground font-black uppercase tracking-widest text-sm px-8 py-4 hover:bg-primary/90 transition-all">Kurs buchen <ArrowRight className="w-4 h-4" /></Link>
          <a href={WHATSAPP} target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center gap-3 border-2 border-foreground/30 text-foreground font-black uppercase tracking-widest text-sm px-8 py-4 hover:border-primary hover:text-primary transition-all"><MessageCircle className="w-4 h-4" /> WhatsApp</a>
        </div>
        </>}
      </div>
    </div>
  );
}
