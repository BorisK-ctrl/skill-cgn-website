/* /challenge/danke: Ziel nach der Zahlung bei Stripe (Payment Link, /challenge/danke?session_id={CHECKOUT_SESSION_ID}). Kaufmessung im
   Browser für Meta und Google nur mit Zustimmung, einmal je Stripe-Sitzung und nur mit Sitzung (ohne Sitzung zählt ein bloßer Aufruf nie als
   Kauf). Die Sitzung nimmt src/lib/cleanAddress.ts aus der Adresse (linkValue), an die Pixel geht nur trackerId("challenge_" + Sitzung).
   Der Server meldet nichts (Payment Link ohne Cookie-Wahl, wie Black Month). Wert ist der Listenpreis, der Mitgliedercode ist hier unbekannt.
   Die Seite misst den Kauf (Boris 21.12.2026), die Angaben für den Ernährungsplan (Gesundheitsdaten) gibt es deshalb nur im werbefreien Hub:
   Schritt 3 führt dorthin (ChallengeSteps mit formInHub), den Zugang gibt die Seite mit handOver an /challenge/hub weiter, nie in der Adresse.
   Ist ein Werbe-Skript geladen, lädt der Hub dabei ganz neu (src/lib/adFree.ts), der Zugang übersteht das. */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, MessageCircle } from "lucide-react";
import { usePageMeta } from "@/lib/meta";
import { CHALLENGE as C } from "@/config/challenge";
import { useChallengeWave } from "@/lib/challengeWave";
import WhatsAppButton from "@/components/WhatsAppButton";
import ChallengeSteps from "@/components/ChallengeSteps";
import { CONSENT_EVENT, adFreePath, marketingAllowed, track } from "@/lib/pixel";
import { gadsPurchase } from "@/lib/gads";
import { linkValue, handOver } from "@/lib/urlSecrets";
import { trackerId } from "@/lib/trackerId";

export default function ChallengeDanke() {
  usePageMeta("Du bist dabei, Six Week Challenge — SKILL CGN", "Deine Zahlung ist angekommen.", "noindex,nofollow");
  /* Erst nach dem Mount lesen: Der Prerender kennt die Sitzung nicht, sonst Hydration-Fehler */
  const [sessionId, setSessionId] = useState("");
  useEffect(() => { setSessionId(linkValue("session_id").slice(0, 200)); }, []);

  /* Persönlicher Zugang sofort nach der Zahlung (/api/challenge/zugang prüft die Stripe-Sitzung). Der Webhook kann ein paar Sekunden
     brauchen, deshalb bis zu 6 Versuche. Ohne Zugang zeigt die Seite die Schritte mit Hinweis auf die Mail. undefined = wird geholt. */
  const [access, setAccess] = useState<string | undefined>(undefined);
  /* Termine der gekauften Welle erst mit Zugang, ohne Zugang neutral (keine falschen Daten) */
  const W = useChallengeWave(access || undefined);
  useEffect(() => {
    if (!sessionId) { const id = window.setTimeout(() => setAccess(a => a ?? ""), 1500); return () => window.clearTimeout(id); }
    let stop = false;
    (async () => {
      for (let i = 0; i < 6 && !stop; i++) {
        try {
          const r = await fetch("/api/challenge/zugang", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ session: sessionId }) });
          const j = await r.json().catch(() => ({}));
          if (stop) return;
          /* Zugang für den Hub gleich ablegen, noch bevor Schritt 3 und der Link unten erscheinen: Sie öffnen den Hub dann mit diesem
             Zugang, auch über das Neuladen für die werbefreie Seite. Ohne Zugang zeigt der Hub den Weg über die Mail. */
          if (j.available && j.t) { handOver("/challenge/hub", { t: j.t }); setAccess(j.t); return; }
          if (r.status === 400 || r.status === 429) break;
        } catch { /* gleich noch einmal */ }
        await new Promise(res => setTimeout(res, 2000));
      }
      if (!stop) setAccess("");
    })();
    return () => { stop = true; };
  }, [sessionId]);

  useEffect(() => {
    /* Stummes Dokument (adFreePath in src/lib/pixel.ts, etwa zurück aus dem werbefreien Hub, wenn ohne Speicher nicht neu geladen wurde):
       Der Kauf wird gar nicht erst vorgemerkt. Sonst stünde die Sperre unten, ohne dass etwas rausging, und nach dem nächsten Laden käme
       der Kauf nie mehr. */
    if (!sessionId || adFreePath()) return;
    const value = 290; /* Listenpreis in EUR, wie InitiateCheckout in src/pages/Challenge.tsx */
    const eid = trackerId("challenge_" + sessionId);
    const stopGads = gadsPurchase({ value, currency: "EUR", transactionId: eid });
    /* Alles, was dieser Effekt plant, endet mit ihm: Zeitgeber merken und beim Aufräumen löschen, stopped hält auch einen schon laufenden an */
    let fired = false, stopped = false;
    const timers = new Set<number>();
    const later = (fn: () => void, ms: number) => { const id = window.setTimeout(() => { timers.delete(id); if (!stopped) fn(); }, ms); timers.add(id); };
    const fire = () => {
      if (stopped || fired || !marketingAllowed()) return; fired = true;
      const key = "skill-challenge-purchase-" + eid;
      try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, "1"); } catch {}
      let tries = 0;
      const send = () => {
        if (stopped) return;
        if (window.fbq) track("Purchase", { value, currency: "EUR", content_name: "Six Week Challenge", content_type: "product" }, { eventID: eid });
        else if (++tries < 20) later(send, 300);
      };
      send();
    };
    /* Nur mit Zustimmung, auf dem Studio-Gerät nie, auch nicht die Sperre im Browser (marketingAllowed in src/lib/pixel.ts) */
    if (marketingAllowed()) later(fire, 300);
    const onConsent = (e: Event) => { if ((e as CustomEvent).detail === "accepted") later(fire, 500); };
    window.addEventListener(CONSENT_EVENT, onConsent);
    return () => { stopped = true; for (const id of timers) window.clearTimeout(id); timers.clear(); stopGads(); window.removeEventListener(CONSENT_EVENT, onConsent); };
  }, [sessionId]);

  return (
    <div className="campaign-page">
      <div className="mx-auto max-w-2xl px-5 py-14 md:px-10 md:py-24">
        <p className="campaign-mono text-xs uppercase tracking-[0.18em] text-[#FBFF00]">Zahlung angekommen</p>
        <h1 className="campaign-display mt-3 text-[56px] uppercase leading-[0.88] sm:text-7xl">Du bist dabei.</h1>
        <p className="mt-5 text-lg leading-relaxed text-white/85">Deine Bestätigung mit Zahlungsbeleg und Teilnahmebedingungen ist per E-Mail unterwegs. Drei Schritte, dann bist du startklar:</p>
        <div className="mt-10">{access === undefined ? <p className="text-sm text-white/60">Deine Schritte werden geladen.</p> : <ChallengeSteps token={access} W={W} formInHub />}</div>
        <p className="mt-10 text-sm leading-relaxed text-white/70">Dein persönlicher Zugang zum Hub steht auch in der Bestätigungsmail. Dort kannst du alles später erledigen oder ändern.</p>
        <WhatsAppButton text="Hallo SKILL Team, ich habe gerade meinen Platz in der Six Week Challenge gebucht und habe eine Frage." name="whatsapp_challenge_danke" className="mt-6"><MessageCircle className="h-5 w-5" /> Frage per WhatsApp</WhatsAppButton>
        {W && <a href={W.pdf} target="_blank" rel="noopener" className="mt-4 inline-flex min-h-[52px] items-center gap-2 border-2 border-[#FBFF00] px-6 text-sm font-bold uppercase tracking-wide text-[#FBFF00] transition-colors hover:bg-[#FBFF00] hover:text-black">Ablauf als PDF öffnen</a>}
        <p className="mt-6 text-sm text-white/60"><Link to="/challenge/hub" className="font-bold text-[#FBFF00] underline">Zum Challenge Hub</Link> <ArrowRight className="inline h-3.5 w-3.5 text-[#FBFF00]" /></p>
      </div>
    </div>
  );
}
