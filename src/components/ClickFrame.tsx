/* Baustein eines fremden Servers (Mywellness) erst nach einem Klick laden. Vorher geht nichts an den fremden Server, auch nicht die
   IP-Adresse. Deshalb steht im vorgerenderten HTML kein iframe (npm run test:adresse prüft das). */
import { useState } from "react";
import { ArrowRight } from "lucide-react";

export default function ClickFrame({ src, title, label, height = 820 }: { src: string; title: string; label: string; height?: number }) {
  const [on, setOn] = useState(false);
  if (on) return <iframe src={src} title={title} className="mt-6 w-full border border-white/15 bg-black" style={{ height }} />;
  return (
    <div className="mt-6 border border-white/15 bg-black p-6 md:p-10">
      <button type="button" onClick={() => setOn(true)} className="inline-flex min-h-[56px] items-center gap-2 bg-[#FBFF00] px-8 text-base font-black uppercase tracking-wide text-black transition-colors hover:bg-white">{label} <ArrowRight className="h-5 w-5" /></button>
      <p className="mt-3 text-xs leading-relaxed text-white/50">Der Inhalt kommt von Mywellness, einem Dienst von Technogym. Erst mit dem Klick wird er geladen und deine IP-Adresse dorthin übertragen.</p>
    </div>
  );
}
