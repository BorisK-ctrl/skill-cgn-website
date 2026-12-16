import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Hero from "@/components/Hero";
import { usePageMeta } from "@/lib/meta";
import { WHATSAPP } from "@/lib/magicline";
import { CONSENT_EVENT, consentForServer, marketingAllowed, track } from "@/lib/pixel";
import { gadsPurchase } from "@/lib/gads";
import { utmParams } from "@/lib/events";
import OnboardingNext from "@/components/OnboardingNext";
import { linkValue } from "@/lib/urlSecrets";
import { purchaseId } from "@/lib/trackerId";

const DEFAULT = "Dein Vertrag ist angelegt. Die Bestätigung mit allen Unterlagen kommt in den nächsten Minuten per\u00a0E-Mail.";

/* Start "YYYY-MM-DD" mittags lesen: sonst zeigt ein Gerät westlich von UTC den Vortag (Prüfung 27.11.2026) */
const startDe = (s: unknown) => { if (typeof s !== "string" || !s) return ""; const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? s + "T12:00:00" : s); return isNaN(d.getTime()) ? "" : d.toLocaleDateString("de-DE"); };
export default function Danke() {
  usePageMeta("Willkommen im Team — SKILL CGN", "Dein Vertrag ist angelegt.", "noindex,nofollow");
  const [text, setText] = useState(DEFAULT);
  /* WhatsApp-Knopf: Vorname und Angebot aus dem Vertrag (sessionStorage), Text je nach START 39 / BACK 39 */
  const [wa, setWa] = useState<{ name: string; offer: string; t?: string; cid?: string }>({ name: "", offer: "" });
  /* ?stripe= und ?express= nimmt src/lib/cleanAddress.ts beim Laden aus der Adresse, hier aus linkValue (src/lib/urlSecrets.ts). Express ohne
     Weiterleitung übergibt den Schlüssel mit handOver (src/components/ExpressCheckout.tsx). */
  const stripeSession = linkValue("stripe");
  /* Express-Abschluss: nach einer Weiterleitung (3-D Secure) kommt ?express=TOKEN zurück; der Vertrag entsteht über "complete" der Express-Function,
     mit der Cookie-Wahl in diesem Moment (an Meta meldet der Server nur, wenn sie wie beim Bestellen "accepted" ist, lib/membership.ts). */
  const expressRaw = linkValue("express");
  const expressToken = /^[a-z0-9]{16,48}$/.test(expressRaw) ? expressRaw : "";
  const pendingKey = stripeSession || expressToken;
  /* Kartenweg: Stripe leitet mit ?stripe=SESSION zurück. Der Vertrag entsteht im Webhook; hier bis zu 40 s auf die Vertragsnummer warten, dann wie gewohnt messen. */
  const [ready, setReady] = useState(!pendingKey);
  const [waiting, setWaiting] = useState(!!pendingKey);
  useEffect(() => {
    if (!pendingKey) return;
    let p: any = null; try { p = JSON.parse(sessionStorage.getItem("skill-contract-pending") || "null"); } catch {}
    if (expressToken) p = { ...(p || {}), token: expressToken };
    if (!p?.token) { setWaiting(false); setText("Deine Zahlung ist eingegangen. Dein Vertrag wird gerade angelegt, die Bestätigung kommt per\u00a0E-Mail."); return; }
    let tries = 0; let t = 0; let stopped = false;
    const poll = async () => {
      try {
        const r = expressToken
          ? await fetch("/api/stripe/express", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "complete", token: p.token, consent: consentForServer() }) })
          : await fetch(`/api/checkout-lead?token=${encodeURIComponent(p.token)}&status=1`);
        const j = r.ok ? await r.json() : null;
        if (j?.done && j.contractId) {
          try { sessionStorage.setItem("skill-contract", JSON.stringify({ offer: p.offer || "START 39", cid: j.contractId, customer: j.customerNumber, name: p.name || "", start: p.start, price: p.price, payment: expressToken ? "express" : "card", t: p.token })); sessionStorage.removeItem("skill-contract-pending"); } catch {}
          if (!stopped) { setWaiting(false); setReady(true); }
          return;
        }
      } catch {}
      if (++tries < 20 && !stopped) t = window.setTimeout(poll, 2000);
      else if (!stopped) { setWaiting(false); setText(`${p.name ? `Hey ${p.name}, deine` : "Deine"} Zahlung ist eingegangen. Dein ${p.offer || "START 39"} Vertrag wird gerade angelegt, die Bestätigung mit allen Unterlagen kommt in den nächsten Minuten per\u00a0E-Mail.`); }
    };
    poll();
    return () => { stopped = true; window.clearTimeout(t); };
  }, [pendingKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!ready) return;
    try {
      const c = JSON.parse(sessionStorage.getItem("skill-contract") || "null");
      if (c) setWa({ name: c.name || "", offer: c.offer || "", t: typeof c.t === "string" ? c.t : undefined, cid: c.cid ? String(c.cid) : undefined });
      if (c?.cid) setText(`${c.name ? `Hey ${c.name}, dein` : "Dein"} ${c.offer} Vertrag ist angelegt (Vertragsnummer ${c.cid}).${startDe(c.start) ? ` Start am ${startDe(c.start)}.` : ""} Die Bestätigung mit allen Unterlagen kommt in den nächsten Minuten per\u00a0E-Mail.`);
    } catch {}
  }, [ready]);

  /* Kauf messen am echten Erfolgspunkt (Vertragsnummer liegt vor). Google Ads Conversion (src/lib/gads.ts) und Meta Purchase nur mit
     Zustimmung, sofort oder beim Erteilen auf dieser Seite. Beide mit derselben Kennung aus dem Checkout-Schlüssel des Abschlusses (pseudonym,
     purchaseId in src/lib/trackerId.ts, wie das Server-Event in netlify/functions/checkout-lead.mts), nie aus der Vertragsnummer, je Vertrag
     nur einmal. Ohne Schlüssel (älterer Stand im Tab) keine Kennung: Meta Purchase dann ohne eventID, Google ohne Conversion. */
  useEffect(() => {
    if (!ready) return;
    let c: any = null; try { c = JSON.parse(sessionStorage.getItem("skill-contract") || "null"); } catch {}
    /* Echter Monatsbeitrag aus dem Abschluss (rate-bundle, beim Abschluss gespeichert). Fehlt er, gehen Meta und Google ohne value und
       currency raus, nie mit einem Listen- oder Ersatzpreis (Entscheidung 15.12.2026, wie src/components/StartCheckout.tsx). */
    const value = typeof c?.price === "number" && Number.isFinite(c.price) && c.price > 0 ? c.price : undefined;
    const money = value === undefined ? {} : { value, currency: "EUR" };
    const cid: string | undefined = c?.cid || undefined;
    const eid = purchaseId(c?.t);
    const stopGads = eid ? gadsPurchase({ ...money, transactionId: eid }) : undefined;
    let fired = false;
    const fire = () => {
      if (fired || !cid || !marketingAllowed()) return; fired = true;
      /* Meta Purchase: Pixel lädt nach Consent asynchron, daher kurz warten, bis fbq da ist. Sperre je Vertrag gegen Doppelzählung. */
      const key = "skill-meta-purchase-" + cid;
      let done = false; try { done = !!sessionStorage.getItem(key); } catch {}
      if (!done) {
        let tries = 0;
        const send = () => {
          /* eventID aus dem Checkout-Schlüssel (Dublettenschutz bei Meta, gleiche Kennung wie transaction_id bei Google) */
          if (window.fbq) { track("Purchase", { ...money, content_name: c?.offer || "SKILL Mitgliedschaft", content_type: "product", ...utmParams() }, eid ? { eventID: eid } : undefined); try { sessionStorage.setItem(key, "1"); } catch {} }
          else if (++tries < 20) setTimeout(send, 300);
        };
        send();
      }
    };
    /* Nur mit Zustimmung, im Kassen-Tab und auf dem Studio-Gerät nie, auch nicht die Sperre im Browser (marketingAllowed in src/lib/pixel.ts) */
    if (marketingAllowed()) setTimeout(fire, 300);
    const onConsent = (e: Event) => { if ((e as CustomEvent).detail === "accepted") setTimeout(fire, 500); };
    window.addEventListener(CONSENT_EVENT, onConsent);
    return () => { stopGads?.(); window.removeEventListener(CONSENT_EVENT, onConsent); };
  }, [ready]);
  return (
    <Hero kick={waiting ? "Zahlung eingegangen" : "Willkommen im Team"} title={<>Du bist<br />dabei.</>} titleClass="!text-[clamp(2.6rem,9vw,5.5rem)]" lead={waiting ? "Einen Moment, dein Vertrag wird gerade in unserem Mitgliedersystem angelegt …" : text}>
      {/* Nächster Schritt: Onboarding-Termin live aus unserem Kalender buchen (sonst Google-Terminplan oder WhatsApp) */}
      {!waiting && <div className="max-w-2xl"><OnboardingNext checkoutToken={wa.t} contractId={wa.cid} waText={`Hi Boris, ich habe gerade ${wa.offer || "meine Mitgliedschaft"} abgeschlossen${wa.name ? `, ${wa.name}` : ""}. Wann passt mein Onboarding?`} /></div>}
      <div className="btns"><Link className="btn" to="/classes">Kursplan ansehen</Link><a className="btn-ghost" href={WHATSAPP} rel="noopener">Fragen per WhatsApp</a></div>
    </Hero>
  );
}
