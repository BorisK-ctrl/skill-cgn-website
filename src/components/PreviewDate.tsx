/* Kleiner Hinweis oben links, solange ein Vorschau-Datum gilt (?datum=JJJJ-MM-TT, nur lokal und in Netlify-Vorschauen, src/lib/datum.ts).
   Nur wenn es wirkt, also später als heute liegt, mit dem Datum, mit dem die Aktionsschalter gerade rechnen.
   Erst nach dem Mount, damit der Prerender nichts davon enthält. */
import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { berlinToday, fmtDatum, previewDatum } from "@/lib/datum";
import { useCampaignToday } from "@/lib/useCampaigns";

export default function PreviewDate() {
  const { pathname, search } = useLocation();
  const today = useCampaignToday();
  const [on, setOn] = useState(false);
  useEffect(() => { const p = previewDatum(); setOn(!!p && p > berlinToday()); }, [pathname, search, today]);
  if (!on) return null;
  return <div className="pointer-events-none fixed left-0 top-0 z-[60] bg-[#FBFF00] px-2 py-px font-mono text-[10px] leading-tight text-black">Vorschau mit Datum {fmtDatum(today)}</div>;
}
