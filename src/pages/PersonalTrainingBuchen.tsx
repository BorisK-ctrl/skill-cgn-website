/*
 * /personal-training-buchen: ungelistete Buchung für Personal Training mit Boris (45 Minuten).
 * Nicht in Navigation, Footer oder Sitemap. noindex. Die Verkaufsseite /personal-training bleibt unverändert.
 * Kalender zuerst (ProbetrainingBooking). Ohne Google-Zugang oder ONBOARDING_SECRET: Hinweis auf WhatsApp und Kontakt, kein Abbruch.
 */
import { Link } from "react-router-dom";
import Hero from "@/components/Hero";
import Section from "@/components/Section";
import ProbetrainingBooking from "@/components/ProbetrainingBooking";
import { usePageMeta } from "@/lib/meta";
import { PHONE_HREF, WHATSAPP } from "@/lib/magicline";
import { PARKHAUS, PARK_PT } from "@/config/parken";

const WA_TEXT = "Hallo Boris, ich möchte Personal Training buchen.";
const WA = `${WHATSAPP}?text=${encodeURIComponent(WA_TEXT)}`;

export default function PersonalTrainingBuchen() {
  usePageMeta("Personal Training mit Boris buchen — SKILL CGN", "45 Minuten Personal Training mit Boris. Termin wählen, Bestätigung per E-Mail.", "noindex,nofollow");

  const fallback = (
    <>
      <p className="lead mute">Die Online-Buchung ist gerade nicht erreichbar. Schreib uns, wir finden einen Termin mit Boris.</p>
      <div className="btns">
        <a className="btn" href={WA} target="_blank" rel="noopener noreferrer">Per WhatsApp schreiben</a>
        <a className="btn-ghost" href="mailto:info@skill-studios.com">info@skill-studios.com</a>
      </div>
      <p className="text-sm mute mt-4">Oder ruf an: <a href={PHONE_HREF} className="underline">+49 221 70093636</a>. Adresse: Herzogstraße 16–20, 50667 Köln.</p>
    </>
  );

  return (
    <>
      <Hero kick="1:1 mit Boris" title={<>Personal Training<br />mit Boris <span className="text-primary">buchen.</span></>}
        lead="45 Minuten im Gym, täglich von 12 bis 20 Uhr, auch am Wochenende. Du wählst Tag und Uhrzeit. Die Bestätigung kommt per E-Mail. Parken ist inklusive.">
        <div className="btns"><a className="btn" href="#buchen">Termin wählen</a><a className="btn-ghost" href={WA} target="_blank" rel="noopener noreferrer">Per WhatsApp anfragen</a></div>
      </Hero>

      <Section id="buchen">
        <h2>Termin wählen.</h2>
        <ProbetrainingBooking kind="personaltraining" fallback={fallback} />
      </Section>

      <Section variant="panel">
        <h2>Vor Ort.</h2>
        <p>SKILL CGN, Herzogstraße 16–20, 50667 Köln, zwei Minuten vom Neumarkt. Bring Sportkleidung und saubere Sportschuhe mit. Handtuch, Getränke und Dusche haben wir.</p>
        <p className="mt-4"><b>{PARK_PT}</b> {PARKHAUS.name}, {PARKHAUS.street}, {PARKHAUS.walk}. Zieh ein Ticket und zeig es an der Rezeption. <a href={PARKHAUS.maps} target="_blank" rel="noopener noreferrer" className="underline">Route öffnen</a></p>
        <p className="mt-4 text-sm mute">Fragen: <a href={WA} target="_blank" rel="noopener noreferrer" className="underline">WhatsApp</a>, <a href="mailto:info@skill-studios.com" className="underline">info@skill-studios.com</a> oder <Link to="/datenschutz" className="underline">Datenschutz</Link>.</p>
      </Section>
    </>
  );
}
