/*
 * /cyberweek/danke: Dankeseite der beendeten Cyber Week (1. bis 6.12.2026, die Aktionsseite gibt es nicht mehr). Bleibt wie /blackweek/danke
 * erreichbar, damit Käufer mit offenem Tab oder beim Neuladen ihre Bestätigung und den Onboarding-Termin behalten. Keine Werbung, noindex.
 * Gleiche Seite wie /blackweek/danke: Google Ads Conversion "Kauf" und Meta Purchase (nur mit Zustimmung) mit der Vertragsnummer als ID,
 * je Vertrag einmal, value aus dem rate-bundle beim Abschluss (sessionStorage skill-contract). Ersatzpreis BLACK_WEEK.price, die Cyber Week
 * lief über dasselbe Magicline-Angebot 1215762330 wie die Black Week.
 */
import { GymOnlyDanke } from "@/pages/BlackWeekDanke";
import { BLACK_WEEK } from "@/lib/blackweek";

export default function CyberWeekDanke() {
  return <GymOnlyDanke campaign="Cyber Week" pixelName="Cyber Week" fallbackPrice={BLACK_WEEK.price} />;
}
