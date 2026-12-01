/*
 * /cyberweek/danke: Ziel nach dem Cyber-Week-Abschluss (StartCheckout navigiert mit ?vertrag=<Vertragsnummer>). Gleiche Seite wie /blackweek/danke:
 * Google Ads Conversion "Kauf" und Meta Purchase (nur mit Zustimmung) mit der Vertragsnummer als ID, je Vertrag einmal, value aus dem rate-bundle.
 */
import { GymOnlyDanke } from "@/pages/BlackWeekDanke";
import { CYBER_WEEK } from "@/lib/cyberweek";

export default function CyberWeekDanke() {
  return <GymOnlyDanke campaign="Cyber Week" pixelName={CYBER_WEEK.pixelName} fallbackPrice={CYBER_WEEK.price} />;
}
