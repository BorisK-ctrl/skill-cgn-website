/* Feste Leiste unten, nur mobil: ein gelber Knopf zum aktuellen Angebot (usePromo, Ereignis cta_<angebot>_sticky).
   Anrufen und WhatsApp stehen im Footer. Auf /probetraining und /checkout ausgeblendet. Ab 1.12.2026 ist das Angebot das Probetraining
   (src/lib/blackweek.ts), auf /probetraining selbst erscheint die Leiste deshalb nie.
   Auf /personal-training: gelber Knopf zu den Preisen (mit Preis je Einheit aus src/lib/shop.ts) und daneben WhatsApp, gleiche Ausblend-Regel. */
import { useEffect, useState } from "react";
import { ArrowRight, MessageCircle } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { trackCta } from "@/lib/events";
import { track } from "@/lib/pixel";
import { WHATSAPP } from "@/lib/magicline";
import { usePromo } from "@/lib/blackweek";
import { ptMinPerUnit, shopPrice, PT_WHATSAPP_TEXT } from "@/lib/shop";
import { CHALLENGE } from "@/config/challenge";

export default function MobileContactBar() {
  const p = useLocation().pathname;
  const promo = usePromo();
  /* Nie zwei gleiche Knöpfe übereinander: Leiste aus, solange ein Angebotsknopf der Seite ([data-promo-cta]) im Bild ist
     oder der erste davon noch unterhalb liegt (Seite ganz oben, Hero-Knopf sichtbar). Neu verbinden bei Seitenwechsel und beim Wechsel
     des Angebots im offenen Tab (nach Mitternacht Black Week zu Probetraining), sonst beobachtet die Leiste noch die alten Knöpfe. */
  const [hide, setHide] = useState(false);
  useEffect(() => {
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
  }, [p, promo.key]);
  if (p.startsWith("/shop/danke")) return null; // Dankeseite Shop: nach dem Kauf kein Knopf zu einem anderen Angebot, bei PT läge er über der Terminwahl
  if (p.startsWith("/checkout") || p.startsWith("/danke") || p.startsWith("/probetraining") || p === "/personal-training-buchen" || p.startsWith("/personal-training-buchen/")) return null; // Probetraining und die ungelistete PT-Buchung: gelbe Leiste sähe aus wie der Buchen-Knopf
  if (p.startsWith("/s/") || p === "/startmonat") return null; // Startmonat (Boris 6.12.2026): nichts lenkt vom Geschenk ab, nie ein Knopf zu Probetraining oder Aktion
  if (p.startsWith("/mitgliedschaft/")) return null; // Formular je Tarif und Dankeseite (Tarifleiter ab 1.12.2026): kein zweiter Knopf zu SKILL
  /* Six Week Challenge (Boris 19.12.2026): Auf Dankeseite, Hub und Bedingungen keine Leiste. Ein Tipp daneben führte vom Hub weg, und der
     persönliche Zugang lebt nur in diesem Tab. Auf der Landingpage führt die Leiste zum Kauf der Challenge statt zur Mitgliedschaft. */
  if (p.startsWith("/challenge/")) return null;
  if (p === "/challenge") return (
    <div className="fixed bottom-0 left-0 right-0 z-50 border-t-2 border-primary bg-background lg:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      <a href="#buchen" onClick={() => { track("InitiateCheckout", { content_name: "Six Week Challenge", value: 290, currency: "EUR" }); trackCta("cta_challenge_sticky"); }} className="flex min-h-[56px] items-center justify-center gap-2 bg-primary px-4 text-xs font-black uppercase tracking-widest text-primary-foreground">Platz sichern · {CHALLENGE.price} <ArrowRight className="h-4 w-4" /></a>
    </div>
  );
  if (p.startsWith("/personal-training")) return (
    <div className={`fixed bottom-0 left-0 right-0 z-50 flex border-t-2 border-primary bg-background transition-transform duration-200 lg:hidden ${hide ? "translate-y-full" : "translate-y-0"}`} style={{ paddingBottom: "env(safe-area-inset-bottom)" }} aria-hidden={hide}>
      <a href="#preise" tabIndex={hide ? -1 : 0} onClick={() => trackCta("cta_pt_karte_sticky")} className="flex min-h-[56px] flex-1 items-center justify-center gap-3 bg-primary px-4 text-primary-foreground">
        <span className="flex flex-col items-start leading-tight"><span className="text-xs font-black uppercase tracking-widest">Karte wählen</span><span className="font-mono text-[11px] uppercase tracking-[0.12em]">ab {shopPrice(ptMinPerUnit())} je Einheit</span></span>
        <ArrowRight className="h-4 w-4" />
      </a>
      <a href={`${WHATSAPP}?text=${encodeURIComponent(PT_WHATSAPP_TEXT)}`} target="_blank" rel="noopener noreferrer" tabIndex={hide ? -1 : 0} aria-label="Fragen zum Personal Training per WhatsApp" onClick={() => { track("Contact", { content_name: "Personal Training", content_category: "PT" }); trackCta("cta_pt_whatsapp_sticky"); }} className="flex min-h-[56px] w-16 items-center justify-center bg-background text-primary"><MessageCircle className="h-6 w-6" /></a>
    </div>
  );
  return (
    <div className={`fixed bottom-0 left-0 right-0 z-50 border-t-2 border-primary bg-background transition-transform duration-200 lg:hidden ${hide ? "translate-y-full" : "translate-y-0"}`} style={{ paddingBottom: "env(safe-area-inset-bottom)" }} aria-hidden={hide}>
      <Link to={promo.formPath} tabIndex={hide ? -1 : 0} onClick={() => trackCta(`cta_${promo.key}_sticky`)} className="flex min-h-[56px] items-center justify-center gap-2 bg-primary px-4 text-xs font-black uppercase tracking-widest text-primary-foreground">{promo.sticky} <ArrowRight className="h-4 w-4" /></Link>
    </div>
  );
}
