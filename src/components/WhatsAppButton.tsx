/* Großer grüner WhatsApp-Knopf mit vorbefülltem Text. Klick = Ereignis Contact an Meta (Standard-Ereignis) und Google, einmal je Sitzung, nur mit Zustimmung.
   look (optional): "primary" als gelber Knopf, "ghost" als Rahmenknopf (Six Week Challenge, Grün liegt dort außerhalb der Palette).
   Ohne look bleibt der Knopf grün wie bisher, etwa auf /scan/danke. Die Messung ist in allen Fassungen gleich. */
import type { ReactNode } from "react";
import { WHATSAPP } from "@/lib/magicline";
import { trackOnce } from "@/lib/pixel";
import { utmParams } from "@/lib/events";
import { gadsLive } from "@/lib/gads";

const LOOK = {
  green: "flex min-h-16 w-full items-center justify-center gap-3 bg-[#25D366] px-6 py-4 text-center text-base font-bold uppercase tracking-[0.12em] text-black hover:bg-[#1ebe5a]",
  primary: "inline-flex min-h-[60px] w-full items-center justify-center gap-2 bg-[#FBFF00] px-8 text-center text-base font-bold uppercase tracking-[0.14em] text-black transition-colors hover:bg-white sm:w-auto",
  ghost: "inline-flex min-h-[52px] w-full items-center justify-center gap-2 border-2 border-white px-6 text-center text-sm font-bold uppercase tracking-[0.14em] text-white transition-colors hover:bg-white hover:text-black sm:w-auto",
} as const;

export default function WhatsAppButton({ text, name, className = "", look = "green", children }: { text: string; name: string; className?: string; look?: keyof typeof LOOK; children: ReactNode }) {
  const href = `${WHATSAPP}?text=${encodeURIComponent(text)}`;
  const onClick = () => {
    const data = { content_name: name, ...utmParams() };
    trackOnce("contact-" + name, "Contact", data);
    /* Google nur, solange das Tag läuft (gadsLive in src/lib/gads.ts: nach Zustimmung geladen, nicht widerrufen, nicht auf Studio-Geräten),
       wie trackEvent in src/lib/events.ts */
    try { if (gadsLive() && !sessionStorage.getItem("skill-ev-g-contact-" + name)) { sessionStorage.setItem("skill-ev-g-contact-" + name, "1"); window.gtag!("event", "contact", { event_category: "whatsapp", event_label: name }); } } catch {}
  };
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" onClick={onClick} className={`campaign-button ${LOOK[look]} ${className}`}>{children}</a>
  );
}
