/* Wiederherstellung aus der Erinnerungsmail (?resume=TOKEN, beim Laden aus der Adresse genommen, src/lib/resumeKey.ts): holt die Daten aus Schritt 1 (GET /api/checkout-lead), das Formular
   (src/components/StartCheckout.tsx) macht dann in Schritt 2 weiter. Genutzt von /start39, /back39, /blackweek, den Tarif-Formularen
   /mitgliedschaft/<tarif> und /gym29. skip: true = nichts laden (Testmodus der Tarif-Formulare, src/lib/testmode.ts), geprüft erst im Browser. */
import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import type { ResumeData } from "@/components/StartCheckout";
import { loadResume } from "./resumeKey";
import { stillInAddress } from "./urlSecrets";

export function useResume(skip?: () => boolean): ResumeData | null {
  useLocation(); // neu lesen, wenn sich die Adresse ändert
  /* In der Adresse steht er nur noch, wenn src/lib/cleanAddress.ts sie nicht ändern konnte (src/lib/resumeKey.ts) */
  const fromUrl = stillInAddress("resume");
  const [data, setData] = useState<ResumeData | null>(null);
  useEffect(() => {
    if (skip?.()) return;
    let on = true;
    /* Den Schlüssel vergisst erst das Formular, wenn es die Daten in seinem eigenen Stand gespeichert hat (src/components/StartCheckout.tsx).
       Wird die Seite vorher verlassen, etwa solange die Preise noch laden, holt das nächste Öffnen die Daten noch einmal. */
    loadResume(fromUrl, window.location.pathname).then(d => { if (d && on) setData(d as ResumeData); });
    return () => { on = false; };
  }, [fromUrl]); // eslint-disable-line react-hooks/exhaustive-deps
  return data;
}
