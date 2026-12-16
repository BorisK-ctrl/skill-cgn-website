/* Cookie-Banner (manus-src/client/src/components/CookieConsent.tsx) mit src/lib/pixel.ts.
   "Marketing akzeptieren" gilt für das Meta-Pixel und das OpenAI-Pixel der ChatGPT Ads (src/lib/oaiq.ts), kein zweites Banner. Google Ads
   (src/lib/gads.ts) erst, wenn dieser Text Google nennt und GADS_BANNERSTAND auf seinen Stand gesetzt ist, bis dahin nie. */
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { Link } from "react-router-dom";
import { consent, setConsent, loadPixel, OPEN_COOKIE_SETTINGS_EVENT } from "@/lib/pixel";
import { syncOaiq, markConsentVersion, oaiqNeedsConsent } from "@/lib/oaiq";
import { syncGads, gadsNeedsConsent } from "@/lib/gads";
import { setCookieBannerOpen } from "@/lib/cookieBanner";
import { useBottomBar } from "@/lib/bottomBar";

type Choice = "accepted" | "denied";

export default function CookieConsent() {
  const [choice, setChoice] = useState<Choice | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  /* Fokus mit der Tastatur landet nicht hinter dem offenen Banner (scroll-padding in seiner Höhe, src/lib/bottomBar.ts). Solange er offen ist,
     bekommt die Seite unten Platz in seiner Höhe (data-cookie-banner in src/styles/index.css), sonst blieben Footer und Cookie-Einstellungen
     am Ende der Seite darunter. */
  const barRef = useBottomBar();

  useEffect(() => {
    const stored = consent();
    setChoice(stored);
    if (stored === "accepted") loadPixel();
    syncOaiq(); // gespeicherte Zustimmung zum aktuellen Bannertext: OpenAI-Pixel laden wie das Meta-Pixel, sonst nichts
    /* Banner ohne gespeicherte Wahl, und einmal neu bei einer Zustimmung von vor der ChatGPT-Ads-Messung (src/lib/oaiq.ts, oaiqNeedsConsent)
       oder, sobald Google Ads eingeschaltet ist, von vor dem Text, der Google nennt (src/lib/gads.ts, gadsNeedsConsent). Bis zum neuen Klick
       läuft Meta wie gespeichert, OpenAI und Google nicht. */
    if (!stored || oaiqNeedsConsent() || gadsNeedsConsent()) { const timer = window.setTimeout(() => setIsVisible(true), 800); return () => window.clearTimeout(timer); }
  }, []);

  /* Erst die Wahl (setConsent), dann der Stand des Bannertextes (markConsentVersion): Ein anderer offener Tab sieht den neuen Stand so nie
     zusammen mit der alten Wahl. Sonst lüde OpenAI dort bei einer Zustimmung von vor der ChatGPT-Ads-Messung kurz, obwohl hier gerade
     "Nur notwendige" gewählt wird (storage-Ereignis des Stands, src/lib/oaiq.ts). setConsent lädt bei "accepted" das Meta-Pixel. syncOaiq
     danach lädt das OpenAI-Pixel, jetzt mit dem neuen Stand, bzw. setzt dort bei "denied" consent false. syncGads ebenso für das Google-Tag,
     nur wenn der Stand GADS_BANNERSTAND ist (src/lib/gads.ts, derzeit nie). */
  const choose = (next: Choice) => { setConsent(next); markConsentVersion(); syncOaiq(); syncGads(); setChoice(next); setIsVisible(false); };

  /* Wiederöffnen über den Textlink "Cookie-Einstellungen" im Footer */
  useEffect(() => {
    const open = () => { setChoice(null); setIsVisible(true); };
    window.addEventListener(OPEN_COOKIE_SETTINGS_EVENT, open);
    return () => window.removeEventListener(OPEN_COOKIE_SETTINGS_EVENT, open);
  }, []);

  /* Offen oder zu melden (src/lib/cookieBanner.ts): Die feste Leiste auf /gym29 bleibt weg, solange der Banner offen ist (Auftrag vom 15.12.2026) */
  useEffect(() => { setCookieBannerOpen(isVisible); return () => setCookieBannerOpen(false); }, [isVisible]);

  if (!isVisible) return null;

  return (
    <div ref={barRef} data-cookie-banner className="fixed bottom-0 left-0 right-0 z-50 animate-slide-in-from-bottom">
      <div className="border-t-2 border-[#FBFF00] bg-[#2A3133] px-4 py-4 md:px-8 md:py-5">
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-4 md:flex-row md:items-center">
          <div className="min-w-0 flex-1">
            <p className="text-xs leading-relaxed text-white/90 md:text-sm">
              Notwendige Funktionen laufen ohne Marketing-Cookies. Meta-Pixel, die ChatGPT-Ads-Messung von OpenAI und personalisierte Werbemessung werden erst nach deiner Zustimmung geladen.{" "}
              <Link to="/datenschutz" className="font-medium text-[#FBFF00] hover:underline">Datenschutz</Link>{" · "}
              <Link to="/impressum" className="font-medium text-[#FBFF00] hover:underline">Impressum</Link>
            </p>
          </div>
          <div className="flex w-full flex-shrink-0 items-center gap-3 md:w-auto">
            <button type="button" onClick={() => choose("denied")} className="btn-secondary btn-sm flex-1 px-3 tracking-wider md:flex-none md:px-5">Nur notwendige</button>
            <button type="button" onClick={() => choose("accepted")} className="btn-primary btn-sm flex-1 px-3 tracking-wider md:flex-none md:px-5">Marketing akzeptieren</button>
            <button type="button" onClick={() => choose("denied")} className="flex h-11 w-11 shrink-0 items-center justify-center text-grey transition-colors hover:text-white md:hidden" aria-label="Cookie-Banner schließen und nur notwendige Cookies verwenden"><X className="h-4 w-4" /></button>
          </div>
        </div>
      </div>
    </div>
  );
}
