import { useEffect } from "react";
import Hero from "@/components/Hero";
import Section from "@/components/Section";
import Faq from "@/components/Faq";
import ProbetrainingBooking from "@/components/ProbetrainingBooking";
import ProbetrainingFallback from "@/components/ProbetrainingFallback";
import { usePageMeta } from "@/lib/meta";
import { FaqJsonLd } from "@/lib/jsonld";
import { afterConsent, track } from "@/lib/pixel";
import { WHATSAPP } from "@/lib/magicline";

const PROBETRAINING_FAQ: [string, string][] = [
  ["Wann soll ich da sein?", "Zu deiner gebuchten Uhrzeit. In den 30\u00a0Minuten machen wir das Erstgespräch und den 3D Scan."],
  ["Was passiert beim 3D Scan?", "Der Scaneca Scan dauert wenige Minuten. Du bekommst Körperfett, Muskelmasse und Haltung als Zahlen, der Coach erklärt dir, was sie bedeuten."],
  ["Was soll ich mitbringen?", "Sportkleidung und saubere Sportschuhe. Handtuch und Getränke bekommst du von uns."],
  ["Ich habe keine Erfahrung. Geht das?", "Ja. Das Probetraining ist genau dafür da. Der Coach passt alles an dein Level an."],
  ["Ich habe eine Verletzung oder Einschränkung.", "Sag es dem Coach vorher. Wir finden Übungen, die passen, oder sagen dir ehrlich, wenn etwas nicht geht."],
  ["Kann ich den Termin verschieben?", "Ja, kurz per WhatsApp oder als Antwort auf die Bestätigungsmail."],
];

/*
 * Probetraining (30 Minuten mit Coach). Kalender zuerst (ProbetrainingBooking): freie Zeiten live aus unseren Google-Kalendern, Uhrzeit wählen,
 * dann Daten. Ohne Google-Anbindung derselbe Kalender mit Wunschterminen (Team bestätigt per Mail, Lead in Magicline wie bisher).
 * Nur wenn auch das nicht lädt, der alte Weg: Formular → Lead in Magicline → Weiterleitung zur Google-Terminseite (ProbetrainingFallback,
 * gemeinsam mit /hyrox).
 */
export default function Probetraining() {
  usePageMeta("Kostenloses Probetraining in Köln mit 3D Scan — SKILL CGN", "30 Minuten mit Coach, 3D Körperscan inklusive. Du siehst deinen Startpunkt in Zahlen. Kostenlos, unverbindlich. Jetzt Termin wählen.");
  /* ViewContent über afterConsent wie auf /hyrox: Beim direkten Aufruf hängt die Seite vor dem Banner ein, der das Pixel erst lädt. Ein
     einfacher Aufruf beim Einhängen ginge dann ins Leere. Auch wenn die Zustimmung erst hier kommt, höchstens einmal. */
  useEffect(() => afterConsent(() => track("ViewContent", { content_name: "Probetraining" })), []);

  return (
    <>
      <Hero kick="Kostenlos und unverbindlich" title={<>Probe-<br />training <span className="text-primary">in&nbsp;Köln.</span></>}
        lead="30&nbsp;Minuten mit Coach, 3D Körperscan inklusive. Du siehst deinen Startpunkt in Zahlen und bekommst einen Plan, der zu dir passt. Keine Zahlung, keine Bindung.">
        <div className="btns"><a className="btn" href="#buchen">Termin wählen</a><a className="btn-ghost" href={`${WHATSAPP}?text=${encodeURIComponent("Hallo, ich möchte ein Probetraining buchen.")}`} rel="noopener">Per WhatsApp anfragen</a></div>
      </Hero>

      <Section id="buchen">
        <h2>Termin wählen.</h2>
        <ProbetrainingBooking fallback={<ProbetrainingFallback />} />
      </Section>

      <Section variant="panel">
        <h2>Gut zu wissen.</h2>
        <Faq items={PROBETRAINING_FAQ} />
        <FaqJsonLd items={PROBETRAINING_FAQ} />
      </Section>
    </>
  );
}
