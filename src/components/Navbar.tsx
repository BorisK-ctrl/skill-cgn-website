/* Athletic Brutalism – Global Navbar (manus-src/client/src/components/Navbar.tsx), Sprachwechsel entfernt, Routen dieses Projekts */
import { useState } from "react";
import { ArrowRight, Menu, X, MessageCircle } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { WHATSAPP } from "@/lib/magicline";
import { useBlackMonthActive } from "@/lib/blackmonth";
import { usePromo } from "@/lib/blackweek";
import { useStart39Active, useTarifeActive, useChallengeBuyable } from "@/lib/useCampaigns";
import { trackCta } from "@/lib/events";
import { jumpTo } from "@/lib/jump";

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
  { href: "/challenge", label: "Challenge" },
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
  const pathname = useLocation().pathname;
  /* Auf /challenge selbst steht der Menüpunkt "Challenge" nicht in der Leiste am Rechner: Dort steht der Rahmenknopf "Platz sichern",
     sonst liefe die Leiste bei 1280 px rechts aus dem Bild (bis 24.12. ist der Angebotsknopf der Gutschein, der Punkt blieb stehen) */
  const desktopLinks = navLinks.filter(l => l.href !== promo.path && !(tarife && start39 && l.href === "/probetraining") && !(tarife && l.href === "/shop") && !(pathname === "/challenge" && l.href === "/challenge"));
  const go = (href: string) => { setMobileMenuOpen(false); navigate(href); };
  /* Six Week Challenge: auf /challenge und den Seiten darunter kein Knopf für eine andere Aktion und WhatsApp nur umrandet, der einzige
     gelbe Knopf im Bild ist der Kaufknopf der Seite (bis 24.12. stand hier gelb "Gutschein", danach "SKILL") */
  const challengePage = pathname.startsWith("/challenge");
  /* Am Rechner auf /challenge, solange buchbar, an der Stelle des Angebotsknopfs ein Rahmenknopf "Platz sichern". Er springt wie die
     Leiste unten zum Abschluss (#buchen). Kein data-promo-cta: die Navbar steht in jedem Bild. */
  const challengeBuyable = useChallengeBuyable();
  const challengeJump = pathname === "/challenge" && challengeBuyable;

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-background/95 backdrop-blur-md border-b-2 border-primary">
      <div className="container flex items-center justify-between h-20">
        <Link to="/" className="inline-block hover:opacity-80 transition-opacity">
          <img src="/img/logo-white.svg" alt="SKILL CGN — Performance Training Köln" className="h-7 md:h-10 w-auto max-w-[180px] md:max-w-none" />
        </Link>

        <div className="hidden md:flex items-center gap-6 lg:gap-7 ml-8">
          {desktopLinks.map(item => (
            <Link key={item.href} to={item.href} className="text-sm font-bold tracking-wide hover:text-primary transition-colors duration-200 uppercase whitespace-nowrap">{item.label}</Link>
          ))}
          {/* Auf /challenge mit "Platz sichern" daneben nur das Symbol, sonst liefe die Leiste bei 1440 px rechts aus dem Bild */}
          <a href={WHATSAPP} target="_blank" rel="noopener noreferrer" aria-label={challengeJump ? "WhatsApp" : undefined} title={challengeJump ? "WhatsApp" : undefined} className={challengePage ? `inline-flex items-center gap-2 border-2 border-white text-white font-black uppercase text-sm ${challengeJump ? "px-3" : "px-4"} py-2.5 hover:bg-white hover:text-black transition-colors duration-200` : "inline-flex items-center gap-2 bg-primary text-primary-foreground font-black uppercase text-sm px-4 py-3 hover:bg-white transition-all duration-200 hover:scale-[1.02]"}>
            <MessageCircle className="w-4 h-4" aria-hidden={challengeJump || undefined} />{challengeJump ? null : " WhatsApp"}
          </a>
          {!challengePage && <Link to={promo.path} className="inline-flex items-center gap-2 bg-primary text-primary-foreground font-black uppercase text-sm px-6 py-3 hover:bg-white transition-all duration-200 hover:scale-[1.02]">
            {promo.nav} <ArrowRight className="w-4 h-4" />
          </Link>}
          {challengeJump && <a href="#buchen-karte" onClick={e => { jumpTo("buchen-karte", e); trackCta("cta_challenge_navbar"); }} className="inline-flex items-center gap-2 border-2 border-white text-white font-black uppercase text-sm px-4 py-2.5 whitespace-nowrap hover:bg-white hover:text-black transition-colors duration-200">
            Platz sichern <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </a>}
        </div>

        <div className="md:hidden flex items-center gap-3">
          <button className="p-2 hover:bg-foreground/10 rounded transition-colors" onClick={() => setMobileMenuOpen(!mobileMenuOpen)} aria-label="Menü öffnen" aria-expanded={mobileMenuOpen}>
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="md:hidden bg-background border-t-2 border-primary">
          <div className="container py-4 space-y-1">
            {navLinks.map(item => (
              <a key={item.href} href={item.href} onClick={e => { e.preventDefault(); go(item.href); }} className="block text-sm font-bold tracking-wide hover:text-primary transition-colors duration-200 uppercase py-3 border-b border-foreground/10">{item.label}</a>
            ))}
            <div className="pt-4 flex flex-col gap-3">
              <a href={WHATSAPP} target="_blank" rel="noopener noreferrer" className={challengePage ? "flex items-center justify-center gap-2 w-full border-2 border-white text-white font-black uppercase text-sm px-6 py-3.5 hover:bg-white hover:text-black transition-colors" : "flex items-center justify-center gap-2 w-full bg-primary text-primary-foreground font-black uppercase text-sm px-6 py-4 hover:bg-white transition-all"}><MessageCircle className="w-4 h-4" /> WhatsApp</a>
              {!challengePage && <a href={promo.path} onClick={e => { e.preventDefault(); go(promo.path); }} className="block w-full bg-primary text-primary-foreground font-black uppercase text-sm px-6 py-4 hover:bg-white transition-all text-center">{promo.nav}</a>}
            </div>
          </div>
        </div>
      )}
    </nav>
  );
}
