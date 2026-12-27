/* /challenge/danke: Ziel nach der Zahlung bei Stripe (Payment Link, /challenge/danke?session_id={CHECKOUT_SESSION_ID}). Kaufmessung im
   Browser für Meta und Google nur mit Zustimmung und nur mit Sitzung (ohne Sitzung zählt ein bloßer Aufruf nie als Kauf), je Stripe-Sitzung
   immer mit derselben eventID und transaction_id (startChallengePurchase unten). Die Sitzung nimmt src/lib/cleanAddress.ts aus der Adresse
   (linkValue), an die Pixel geht nur trackerId("challenge_" + Sitzung).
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
import { CONSENT_EVENT, SILENCE_EVENT, adFreePath, marketingAllowed, track } from "@/lib/pixel";
import { gadsPurchase } from "@/lib/gads";
import { linkValue, handOver } from "@/lib/urlSecrets";
import { trackerId } from "@/lib/trackerId";
import { testModeActive } from "@/lib/testmode";

/* Meta hält einen Kauf nach track noch kurz fest (Konfiguration des Pixels), bis er rausgeht. Verstummt das Dokument in dieser Zeit für eine
   werbefreie Seite (Schritt 3 in den Hub, src/lib/adFree.ts), verwirft es ihn. */
export const PURCHASE_HOLD_MS = 5000;

/** Kauf der Challenge melden: Meta Purchase und Google-Conversion "Kauf", Wert ist der Listenpreis 290 EUR (wie InitiateCheckout in
 *  src/pages/Challenge.tsx). Nur mit Zustimmung (marketingAllowed, also nie auf dem Studio-Gerät), nie im Testmodus (Netlify-Vorschau, sonst
 *  ginge jeder Probeaufruf als echter Kauf an Meta und Google, testModeActive liest dafür auf skill-studios.com nichts aus dem Speicher), nie
 *  auf einer werbefreien Seite und nie in einem stummen Dokument (adFreePath). Sperre gegen das Doppelzählen im sessionStorage: Sie entsteht
 *  erst, wenn das Meta-Pixel geladen ist und den Kauf gleich nimmt, nie für einen Kauf, der nur in der Warteschlange stünde (die verwirft das
 *  Verstummen). Verstummt das Dokument binnen PURCHASE_HOLD_MS nach dem Senden für eine werbefreie Seite (SILENCE_EVENT, etwa Schritt 3 in
 *  den Hub), fällt die Sperre in dem Moment wieder weg, denn Meta hielt den Kauf vielleicht noch fest: Ein späterer Besuch der Dankeseite in
 *  diesem Tab meldet ihn dann erneut. War er schon draußen, kommt er so ein zweites Mal, mit derselben eventID, über die Meta ihn einmal
 *  zählt. Kommt kein späterer Besuch, fehlt ein Kauf, den Meta noch festhielt. Die Sperre der Google-Conversion regelt gadsPurchase
 *  (src/lib/gads.ts) ebenso, mit derselben transaction_id. Rückgabe: aufräumen, alles, was die Funktion plant, endet damit. */
export function startChallengePurchase(sessionId: string): () => void {
  if (typeof window === "undefined" || !sessionId || adFreePath() || testModeActive()) return () => {};
  const value = 290;
  const eid = trackerId("challenge_" + sessionId);
  const key = "skill-challenge-purchase-" + eid;
  const stopGads = gadsPurchase({ value, currency: "EUR", transactionId: eid });
  let fired = false, stopped = false, sentAt = 0;
  const timers = new Set<number>();
  const later = (fn: () => void, ms: number) => { const id = window.setTimeout(() => { timers.delete(id); if (!stopped) fn(); }, ms); timers.add(id); };
  const send = (tries: number) => {
    if (stopped || !marketingAllowed() || adFreePath()) return;
    /* Erst wenn fbevents.js geladen ist (callMethod): Bis dahin stünde der Kauf nur in der Warteschlange des Pixels */
    if (!(window.fbq as unknown as { callMethod?: unknown } | undefined)?.callMethod) { if (tries < 40) later(() => send(tries + 1), 300); return; }
    try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, "1"); } catch {}
    sentAt = Date.now();
    track("Purchase", { value, currency: "EUR", content_name: "Six Week Challenge", content_type: "product" }, { eventID: eid });
  };
  const fire = () => { if (stopped || fired || !marketingAllowed() || adFreePath()) return; fired = true; send(0); };
  const giveBack = () => { if (sentAt && Date.now() - sentAt < PURCHASE_HOLD_MS && adFreePath()) { sentAt = 0; try { sessionStorage.removeItem(key); } catch {} } };
  if (marketingAllowed()) later(fire, 300);
  const onConsent = (e: Event) => { if ((e as CustomEvent).detail === "accepted") later(fire, 500); };
  window.addEventListener(CONSENT_EVENT, onConsent);
  window.addEventListener(SILENCE_EVENT, giveBack);
  return () => {
    stopped = true;
    for (const id of timers) window.clearTimeout(id);
    timers.clear(); stopGads();
    window.removeEventListener(CONSENT_EVENT, onConsent); window.removeEventListener(SILENCE_EVENT, giveBack);
  };
}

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

  useEffect(() => startChallengePurchase(sessionId), [sessionId]);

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
