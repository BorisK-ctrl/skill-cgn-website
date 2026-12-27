/* Athletic Brutalism – Global Navbar (manus-src/client/src/components/Navbar.tsx), Sprachwechsel entfernt, Routen dieses Projekts */
import { CHALLENGE_STATUS } from "@/config/challenge";
import { useState } from "react";
import { ArrowRight, Menu, X, MessageCircle } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { WHATSAPP } from "@/lib/magicline";
import { useBlackMonthActive } from "@/lib/blackmonth";
import { usePromo } from "@/lib/blackweek";
import { useStart39Active, useTarifeActive } from "@/lib/useCampaigns";

const baseLinks = [
  { href: "/classes", label: "Classes" },
  { href: "/memberships", label: "Memberships" },
  { href: "/probetraining", label: "Probetraining" },
  { href: "/personal-training", label: "Personal Training" },
  { href: "/shop", label: "Shop" },
  { href: "/start39", label: "START 39" },
];
/* Ab 1.12.2026 (Tarifleiter, src/config/offers.ts): "Mitgliedschaft" auf /mitgliedschaft statt "Memberships", START 39 nur solange es läuft
   (src/lib/campaigns.ts). Der gelbe Knopf wirbt dann für SKILL (usePromo). */
/* Six Week Challenge (src/config/challenge.ts): eigener Menüpunkt an erster Stelle. Am Rechner weicht dafür "Shop" (bleibt am Handy
   und im Footer), sonst passt die Leiste bei 1440 px nicht. */
const tarifeLinks = [
  ...(CHALLENGE_STATUS.live ? [{ href: "/challenge", label: "Challenge" }] : []),
  { href: "/classes", label: "Classes" },
  { href: "/mitgliedschaft", label: "Mitgliedschaft" },
  { href: "/probetraining", label: "Probetraining" },
  { href: "/personal-training", label: "Personal Training" },
  { href: "/shop", label: "Shop" },
];

export default function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navigate = useNavigate();
  const promo = usePromo();
  const tarife = useTarifeActive(), start39 = useStart39Active();
  /* START 39 nur im Menü, solange es das beworbene Angebot ist: nicht während Black Week (nur ein Angebot). Ab 1.12.2026 neue Leiste,
     START 39 darin, solange es läuft. */
  const links = tarife ? [...tarifeLinks, ...(start39 ? [{ href: "/start39", label: "START 39" }] : [])]
    : promo.key === "start39" ? baseLinks : baseLinks.filter(l => l.href !== "/start39");
  const navLinks = useBlackMonthActive() ? [{ href: "/blackmonth", label: "Black Month" }, ...links] : links;
  /* Ab 1.12.2026 steht START 39, solange es läuft, auch am Rechner im Menü (Auftrag Abschnitt 3: erst ab dem Ende weg aus Menü, Footer und
     Startseite). START 39, "Mitgliedschaft" und "Probetraining" zusammen passten bei 1440 px nicht in die Leiste, der gelbe Knopf SKILL fiel
     hinaus (Prüfung 29.11.2026). Deshalb weicht am Rechner in dieser Zeit das Probetraining. Es bleibt im Menü am Handy, im Footer, im Hero
     der Startseite und auf /mitgliedschaft, und kommt in die Leiste zurück, sobald START 39 endet.
     Desktop: kein Menüpunkt, der zum selben Ziel führt wie der gelbe Knopf. Ab 1.12.2026 stünde sonst das Probetraining doppelt in der Leiste
     und "Probetraining buchen" passte bei 1440 px nicht mehr hinein (Prüfung 28.11.2026). Während der Black Week ändert das nichts. */
  const desktopLinks = navLinks.filter(l => l.href !== promo.path && !(tarife && start39 && l.href === "/probetraining") && !(tarife && CHALLENGE_STATUS.live && l.href === "/shop"));
  const go = (href: string) => { setMobileMenuOpen(false); navigate(href); };
  /* Leiste am Rechner erst ab 1280 px (xl), darunter das Menü wie am Handy. Fünf Menüpunkte, WhatsApp und der gelbe Knopf passen erst ab
     rund 1360 px nebeneinander (Container höchstens 1400 px). Live gemessen am 20.12.2026: bei 768 px lagen Probetraining, Personal Training,
     WhatsApp und der gelbe Knopf außerhalb des Bildschirms, bei 1024 px Personal Training, WhatsApp und Knopf, bei 1280 px der Knopf "SKILL"
     (schon am 3.12. mit "Cyber Week"). Deshalb: gelber Knopf ohne Umbruch, WhatsApp unter 1360 px nur als Symbol. */

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-background/95 backdrop-blur-md border-b-2 border-primary">
      <div className="container flex items-center justify-between h-20">
        <Link to="/" className="inline-block hover:opacity-80 transition-opacity">
          <img src="/img/logo-white.svg" alt="SKILL CGN — Performance Training Köln" className="h-7 md:h-10 w-auto max-w-[180px] md:max-w-none" />
        </Link>

        <div className="hidden xl:flex items-center gap-6 ml-8">
          {desktopLinks.map(item => (
            <Link key={item.href} to={item.href} className="text-sm font-bold tracking-wide hover:text-primary transition-colors duration-200 uppercase whitespace-nowrap">{item.label}</Link>
          ))}
          <a href={WHATSAPP} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" className="inline-flex items-center gap-2 bg-primary text-primary-foreground font-black uppercase text-sm px-3.5 py-3 hover:bg-white transition-all duration-200 hover:scale-[1.02]">
            <MessageCircle className="w-4 h-4" /> <span className="hidden min-[1360px]:inline">WhatsApp</span>
          </a>
          <Link to={promo.path} className="inline-flex items-center gap-2 bg-primary text-primary-foreground font-black uppercase text-sm px-5 py-3 whitespace-nowrap hover:bg-white transition-all duration-200 hover:scale-[1.02]">
            {promo.nav} <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="xl:hidden flex items-center gap-3">
          <button className="p-2 hover:bg-foreground/10 rounded transition-colors" onClick={() => setMobileMenuOpen(!mobileMenuOpen)} aria-label="Menü öffnen" aria-expanded={mobileMenuOpen}>
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="xl:hidden bg-background border-t-2 border-primary">
          <div className="container py-4 space-y-1">
            {navLinks.map(item => (
              <a key={item.href} href={item.href} onClick={e => { e.preventDefault(); go(item.href); }} className="block text-sm font-bold tracking-wide hover:text-primary transition-colors duration-200 uppercase py-3 border-b border-foreground/10">{item.label}</a>
            ))}
            <div className="pt-4 flex flex-col gap-3">
              <a href={WHATSAPP} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 w-full bg-primary text-primary-foreground font-black uppercase text-sm px-6 py-4 hover:bg-white transition-all"><MessageCircle className="w-4 h-4" /> WhatsApp</a>
              <a href={promo.path} onClick={e => { e.preventDefault(); go(promo.path); }} className="block w-full bg-primary text-primary-foreground font-black uppercase text-sm px-6 py-4 hover:bg-white transition-all text-center">{promo.nav}</a>
            </div>
          </div>
        </div>
      )}
    </nav>
  );
}
