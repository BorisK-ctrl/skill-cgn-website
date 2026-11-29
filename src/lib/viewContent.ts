/* ViewContent nur mit Consent (Meta Pixel lädt erst nach Zustimmung): sofort, wenn schon erteilt, sonst beim Erteilen auf dieser Seite.
   Einmal je Seitenaufruf und Schlüssel. Gleiches Muster wie /start39 und /blackweek. */
import { useEffect } from "react";
import { consent, track, CONSENT_EVENT } from "@/lib/pixel";

export function useViewContent(key: string | null, params: () => Record<string, unknown>) {
  useEffect(() => {
    if (!key) return;
    let fired = false;
    const fire = () => { if (fired) return; fired = true; let tries = 0; const send = () => { if (window.fbq) track("ViewContent", params()); else if (++tries < 20) setTimeout(send, 300); }; send(); };
    if (consent() === "accepted") fire();
    const onConsent = (e: Event) => { if ((e as CustomEvent).detail === "accepted") setTimeout(fire, 300); };
    window.addEventListener(CONSENT_EVENT, onConsent);
    return () => window.removeEventListener(CONSENT_EVENT, onConsent);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}
