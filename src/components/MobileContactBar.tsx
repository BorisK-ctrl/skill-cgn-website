/* Feste Leiste unten, nur mobil: ein gelber Knopf zum aktuellen Angebot (usePromo, Ereignis cta_<angebot>_sticky).
   Anrufen und WhatsApp stehen im Footer. Auf /probetraining und /checkout ausgeblendet. Ab 1.12.2026 ist das Angebot das Probetraining
   (src/lib/blackweek.ts), auf /probetraining selbst erscheint die Leiste deshalb nie. */
import { useEffect, useState } from "react";
import { ArrowRight, MessageCircle } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { trackCta } from "@/lib/events";
import { track } from "@/lib/pixel";
import { WHATSAPP } from "@/lib/magicline";
import { usePromo, useDaysLeft, promoCtaKey } from "@/lib/blackweek";
import { useChallengeBuyable } from "@/lib/useCampaigns";
import { CHALLENGE } from "@/config/challenge";
import { jumpTo } from "@/lib/jump";

export default function MobileContactBar() {
  const p = useLocation().pathname;
  const promo = usePromo();
  const challengeOpen = useChallengeBuyable();
  /* Six Week Challenge: eigene Leiste nur auf /challenge und nur solange buchbar, mit den Tagen bis zum Anmeldeschluss */
  const challengeBar = p === "/challenge" && challengeOpen;
  const challengeDays = useDaysLeft(challengeBar ? CHALLENGE.signupEnd : undefined);
  /* Nie zwei gleiche Knöpfe übereinander: Leiste aus, solange ein Angebotsknopf der Seite ([data-promo-cta]) im Bild ist
     oder der erste davon noch unterhalb liegt (Seite ganz oben, Hero-Knopf sichtbar). Neu verbinden bei Seitenwechsel und beim Wechsel
     des Angebots im offenen Tab (nach Mitternacht Black Week zu Probetraining), sonst beobachtet die Leiste noch die alten Knöpfe. */
  /* Auf /challenge startet die Leiste ausgeblendet, auch im vorgerenderten HTML: Dort steht der Kaufknopf schon im ersten Bild, sonst
     lagen bis zum Laden des Skripts zwei gelbe Kaufknöpfe im Bild (Gegenprüfung 17.12.2026, bei 320 px über dem Hero-Knopf) */
  const [hide, setHide] = useState(() => challengeBar);
  useEffect(() => {
    setHide(challengeBar);
    let io: IntersectionObserver | null = null; let tries = 0; const seen = new Map<Element, boolean>();
    const attach = () => {
      const els = [...document.querySelectorAll("[data-promo-cta]")];
      if (!els.length) { if (++tries < 20) t = window.setTimeout(attach, 150); else setHide(false); return; }
      io = new IntersectionObserver(es => {
        es.forEach(e => seen.set(e.target, e.isIntersecting || (e.target === els[0] && e.boundingClientRect.top > 0)));
        setHide([...seen.values()].some(Boolean));
      });
      els.forEach(el => io!.observe(el));
    };
    let t = window.setTimeout(attach, 0);
    return () => { window.clearTimeout(t); io?.disconnect(); };
  }, [p, promo.key, challengeOpen, challengeBar]);
  /* Fokus mit der Tastatur nie hinter der Leiste: solange eine Leiste zu sehen ist, Platz unten beim Scrollen (src/styles/index.css,
     html.mit-leiste, nur unter 1024 px wie die Leiste selbst) */
  const none = p.startsWith("/checkout") || p.startsWith("/danke") || p.startsWith("/probetraining") || p === "/personal-training-buchen" || p.startsWith("/personal-training-buchen/")
    || p.startsWith("/s/") || p === "/startmonat" || p.startsWith("/mitgliedschaft/") || p.startsWith("/challenge/");
  const shown = !none && (p.startsWith("/personal-training") || !hide);
  useEffect(() => {
    document.documentElement.classList.toggle("mit-leiste", shown);
    return () => document.documentElement.classList.remove("mit-leiste");
  }, [shown]);
  if (p.startsWith("/checkout") || p.startsWith("/danke") || p.startsWith("/probetraining") || p === "/personal-training-buchen" || p.startsWith("/personal-training-buchen/")) return null; // Probetraining und die ungelistete PT-Buchung: gelbe Leiste sähe aus wie der Buchen-Knopf
  if (p.startsWith("/s/") || p === "/startmonat") return null; // Startmonat (Boris 6.12.2026): nichts lenkt vom Geschenk ab, nie ein Knopf zu Probetraining oder Aktion
  /* Six Week Challenge (src/config/challenge.ts): auf /challenge bis zum Anmeldeschluss eine eigene Leiste "Platz sichern" mit den Tagen
     bis Schluss. Sie springt zum Abschluss (#buchen), nicht direkt zu Stripe: Dort sieht jeder vor dem Kauf Preis, MwSt., Alter,
     Bedingungen und den Hinweis zu den Gesundheitsdaten. Kein Preis in der Leiste, daneben fehlte der Platz für "inkl. MwSt.".
     Kein InitiateCheckout hier, das kommt erst am Kaufknopf. Vorher lag dort die Leiste der Aktion (bis 24.12. der Weihnachtsgutschein)
     und führte vom Kauf weg. Aus, solange ein Kaufknopf der Seite ([data-promo-cta]) im Bild ist oder noch darunter liegt. Ab dem Tag
     nach dem Anmeldeschluss und bei ausgebucht gilt auf /challenge die Leiste der Website. Hub, Dankeseite und Teilnahmebedingungen
     ohne Leiste: dort kauft niemand, und ein Knopf zu einer anderen Aktion lenkt ab. */
  if (p.startsWith("/challenge/")) return null;
  if (challengeBar) return (
    <div className={`fixed bottom-0 left-0 right-0 z-50 border-t-2 border-primary bg-background transition-transform duration-200 motion-reduce:transition-none lg:hidden ${hide ? "translate-y-full" : "translate-y-0"}`} style={{ paddingBottom: "env(safe-area-inset-bottom)" }} aria-hidden={hide}>
      {/* Eine Zeile ab 320 px auch mit "nur noch bis morgen": kein Umbruch, unter 360 px engere Abstände */}
      <a href="#buchen-karte" tabIndex={hide ? -1 : 0} onClick={e => { jumpTo("buchen-karte", e); trackCta("cta_challenge_sticky"); }} className="flex min-h-[56px] items-center justify-center gap-2 bg-primary px-3 text-primary-foreground min-[360px]:gap-3 min-[360px]:px-4">
        <span className="whitespace-nowrap text-xs font-bold uppercase tracking-[0.08em] min-[360px]:tracking-[0.14em]">Platz sichern</span>
        {challengeDays && <><span className="h-4 w-px shrink-0 bg-black" aria-hidden="true" /><span className="whitespace-nowrap font-mono text-xs">{challengeDays}</span></>}
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </a>
    </div>
  );
  if (p.startsWith("/mitgliedschaft/")) return null; // Formular je Tarif und Dankeseite (Tarifleiter ab 1.12.2026): kein zweiter Knopf zu SKILL
  if (p.startsWith("/personal-training")) return (
    <div className="fixed bottom-0 left-0 right-0 z-50 border-t-2 border-primary bg-background lg:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      <a href={`${WHATSAPP}?text=${encodeURIComponent("Hallo Boris, ich interessiere mich für Personal Training. Wann passt ein Termin für das Assessment?")}`} target="_blank" rel="noopener noreferrer" onClick={() => { track("Contact", { content_name: "Personal Training", content_category: "PT" }); trackCta("cta_pt_whatsapp_sticky"); }} className="flex min-h-[56px] items-center justify-center gap-2 bg-primary px-4 text-xs font-black uppercase tracking-widest text-primary-foreground"><MessageCircle className="h-4 w-4" /> Personal Training: Termin anfragen</a>
    </div>
  );
  return (
    <div className={`fixed bottom-0 left-0 right-0 z-50 border-t-2 border-primary bg-background transition-transform duration-200 motion-reduce:transition-none lg:hidden ${hide ? "translate-y-full" : "translate-y-0"}`} style={{ paddingBottom: "env(safe-area-inset-bottom)" }} aria-hidden={hide}>
      <Link to={promo.formPath} tabIndex={hide ? -1 : 0} onClick={() => trackCta(`cta_${promoCtaKey(promo)}_sticky`)} className="flex min-h-[56px] items-center justify-center gap-2 bg-primary px-4 text-xs font-black uppercase tracking-widest text-primary-foreground">{promo.sticky} <ArrowRight className="h-4 w-4" /></Link>
    </div>
  );
}
