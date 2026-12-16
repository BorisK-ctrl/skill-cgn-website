/* Athletic Brutalism – Global Navbar (manus-src/client/src/components/Navbar.tsx), Sprachwechsel entfernt, Routen dieses Projekts */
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
const tarifeLinks = [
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
  const desktopLinks = navLinks.filter(l => l.href !== promo.path && !(tarife && start39 && l.href === "/probetraining"));
  const go = (href: string) => { setMobileMenuOpen(false); navigate(href); };

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-background border-b-2 border-primary">
      <div className="container flex items-center justify-between h-20">
        <Link to="/" className="inline-block hover:opacity-80 transition-opacity">
          <img src="/img/logo-white.svg" alt="SKILL CGN — Performance Training Köln" className="h-7 md:h-10 xl:h-8 min-[1400px]:h-10 w-auto max-w-[180px] md:max-w-none" />
        </Link>

        {/* Die ganze Leiste braucht mit Logo etwa 1230 px. Darunter gilt das Menü wie am Handy, sonst fielen Shop, WhatsApp und das Angebot
            rechts aus dem Bild (Prüfung 16.12.2026, vorher schon ab 768 px und bei 1440 px abgeschnitten). Ab 1400 px ist der Container breit
            genug für das große Logo. */}
        <div className="hidden xl:flex items-center gap-6 ml-8 min-[1400px]:ml-10">
          {desktopLinks.map(item => (
            <Link key={item.href} to={item.href} className="text-sm font-bold tracking-wide hover:text-primary transition-colors duration-200 uppercase whitespace-nowrap">{item.label}</Link>
          ))}
          {/* Beide als Rahmenknopf (DESIGN.md, Knöpfe): Die Leiste steht am Rechner in jedem Bild, der eine gelbe Knopf je Bildschirm gehört der Seite */}
          <a href={WHATSAPP} target="_blank" rel="noopener noreferrer" className="btn-secondary btn-sm whitespace-nowrap">
            <MessageCircle className="w-4 h-4" /> WhatsApp
          </a>
          <Link to={promo.path} className="btn-secondary btn-sm whitespace-nowrap">
            {promo.nav} <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="xl:hidden flex items-center gap-3">
          <button className="flex h-11 w-11 items-center justify-center hover:bg-foreground/10 transition-colors" onClick={() => setMobileMenuOpen(!mobileMenuOpen)} aria-label="Menü öffnen" aria-expanded={mobileMenuOpen}>
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="xl:hidden bg-background border-t-2 border-primary">
          <div className="container py-4 space-y-1">
            {navLinks.map(item => (
              <a key={item.href} href={item.href} onClick={e => { e.preventDefault(); go(item.href); }} className="block text-sm font-bold tracking-wide hover:text-primary transition-colors duration-200 uppercase py-3 border-b border-line">{item.label}</a>
            ))}
            <div className="pt-4 flex flex-col gap-3">
              <a href={WHATSAPP} target="_blank" rel="noopener noreferrer" className="btn-secondary w-full"><MessageCircle className="w-4 h-4" /> WhatsApp</a>
              <a href={promo.path} onClick={e => { e.preventDefault(); go(promo.path); }} className="btn-primary w-full">{promo.nav}</a>
            </div>
          </div>
        </div>
      )}
    </nav>
  );
}
