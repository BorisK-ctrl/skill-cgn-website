import Hero from "@/components/Hero";
import { usePageMeta } from "@/lib/meta";

export default function KuendigungBestaetigt() {
  usePageMeta("Kündigung eingegangen — SKILL CGN", "Bestätigung deiner Kündigung.", "noindex,nofollow");
  return (
    <Hero kick="Kündigung" title="Eingegangen."
      lead="Deine Kündigung ist bei uns eingegangen. Du bekommst in wenigen Minuten eine Eingangsbestätigung mit Datum, Uhrzeit und Inhalt an deine E-Mail-Adresse. Das genaue Ende deiner Mitgliedschaft schicken wir dir nach Prüfung in einer zweiten Mail.">
      <p className="mute mt-4">Keine E-Mail bekommen? Schreib an <a href="mailto:info@skill-studios.com" className="underline">info@skill-studios.com</a>.</p>
    </Hero>
  );
}
