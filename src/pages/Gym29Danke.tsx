/* /gym29/danke: Ziel nach dem Abschluss von GYM 29 (src/pages/Gym29.tsx). Gleiche Seite wie /blackweek/danke: Vertrag, Terminbuchung für
   Körperscan und Trainingsplan, Kauf-Ereignisse nur mit Zustimmung. value ist der Preis aus dem rate-bundle beim Abschluss
   (sessionStorage skill-contract). Ohne diesen Wert (Seite nur über den Link geöffnet) zählt der Ersatz 0 nicht als Kaufwert. */
import { GymOnlyDanke } from "@/pages/BlackWeekDanke";
import { GYM29 } from "@/lib/gym29";

export default function Gym29Danke() {
  return <GymOnlyDanke campaign="GYM" pixelName={GYM29.offer} fallbackPrice={0} />;
}
