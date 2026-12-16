/*
 * Fuß der Seiten /gym29 und /gym29/danke (Auftrag vom 15.12.2026, B3, B-D5 und B-D6). Beide Seiten zeigen weder Navbar noch den Footer
 * der Website (hideChrome in src/components/Layout.tsx). Hier stehen nur Impressum, Datenschutz, AGB, Vertrag kündigen und
 * Cookie-Einstellungen (openCookieSettings), damit Rechtstexte und Widerruf auf beiden Seiten so leicht erreichbar bleiben wie die
 * Zustimmung im Banner. Auf der Dankeseite feuern nach Zustimmung Purchase, subscription_created und der Google-Kauf. Kein Link zur
 * Startseite (B3). Farben wie /gym29: Linien #3a4547, Text #b0b8bc, kein Gelb (Boris 15.12.2026, Seite auf Verkauf ausgelegt).
 */
import { Link } from "react-router-dom";
import { MapPin } from "lucide-react";
import { openCookieSettings } from "@/lib/pixel";

export default function Gym29Footer({ className = "" }: { className?: string }) {
  return (
    <footer className={`bg-black ${className}`.trim()}>
      <div className="mx-auto flex max-w-[1480px] flex-col gap-4 px-5 py-8 text-[11px] text-[#b0b8bc] md:flex-row md:items-center md:justify-between md:px-10">
        <span className="flex items-center gap-2"><MapPin className="h-3.5 w-3.5 text-[#b0b8bc]" aria-hidden="true" /> SKILL CGN, Herzogstraße 16 bis 20, 50667&nbsp;Köln</span>
        <nav aria-label="Rechtliches" className="campaign-mono flex flex-wrap gap-x-5 gap-y-3 uppercase tracking-[0.16em]">
          <Link to="/impressum" className="py-1 hover:text-white">Impressum</Link>
          <Link to="/datenschutz" className="py-1 hover:text-white">Datenschutz</Link>
          <Link to="/agb" className="py-1 hover:text-white">AGB</Link>
          <Link to="/kuendigung" className="py-1 hover:text-white">Vertrag kündigen</Link>
          <button type="button" onClick={openCookieSettings} className="py-1 uppercase hover:text-white">Cookie-Einstellungen</button>
        </nav>
      </div>
    </footer>
  );
}
