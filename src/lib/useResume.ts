/* Wiederherstellung aus der Erinnerungsmail (?resume=TOKEN): holt die Daten aus Schritt 1 (GET /api/checkout-lead), das Formular
   (src/components/StartCheckout.tsx) macht dann in Schritt 2 weiter. Genutzt von /start39, /back39, /blackweek und den Tarif-Formularen
   /mitgliedschaft/<tarif>. skip: true = nichts laden (Testmodus der Tarif-Formulare, src/lib/testmode.ts), geprüft erst im Browser. */
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { ResumeData } from "@/components/StartCheckout";

export function useResume(skip?: () => boolean): ResumeData | null {
  const [params] = useSearchParams();
  const token = params.get("resume") || "";
  const [data, setData] = useState<ResumeData | null>(null);
  useEffect(() => {
    if (!/^[a-z0-9]{16,48}$/.test(token) || skip?.()) return;
    fetch(`/api/checkout-lead?token=${encodeURIComponent(token)}`).then(r => (r.ok ? r.json() : null)).then(j => { if (j?.email) setData({ token, ...j }); }).catch(() => {});
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  return data;
}
