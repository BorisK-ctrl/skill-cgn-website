/* Der Weihnachtsgutschein als Karte: Live-Vorschau auf /weihnachten, druckbar auf /gutschein/:code, klein auf /einloesen.
   Format 3:2 wie eine Postkarte. Schriften und Farben aus der SKILL CI, keine runden Ecken. */
import { GIFT, GIFT_TIERS, type GiftTier } from "@/lib/weihnachten";
import { zusammen } from "@/lib/umbruch";

export interface VoucherData { tier: GiftTier; recipientName: string; dedication: string; fromName: string; code?: string }

export default function GiftVoucherCard({ v, size = "md" }: { v: VoucherData; size?: "sm" | "md" | "lg" }) {
  const t = GIFT_TIERS[v.tier];
  const big = size === "lg", small = size === "sm";
  return (
    <div className={`gift-card relative w-full overflow-hidden border border-white/15 bg-black text-white ${small ? "p-5 pr-14" : "p-6 pr-20 md:aspect-[3/2] md:p-9 md:pr-32"}`} style={{ borderTop: "6px solid #FBFF00" }}>
      <div className="campaign-grid pointer-events-none absolute inset-0 opacity-60" />
      {/* Geschenkband mit Schleife (Boris 6.12.2026: "bisschen weihnachtlicher"), rechts, damit kein Text darunter liegt */}
      <div aria-hidden="true" className={`pointer-events-none absolute inset-y-0 bg-[#FBFF00] ${small ? "right-5 w-2.5" : "right-7 w-3 md:right-12 md:w-4"}`} />
      <svg aria-hidden="true" viewBox="0 0 64 40" className={`pointer-events-none absolute top-2 ${small ? "right-0 w-14" : "right-0.5 w-[4.5rem] md:right-3 md:w-24"}`}>
        <path d="M32 20 C22 4 4 2 6 14 C8 24 24 24 32 20 Z" fill="none" stroke="#FBFF00" strokeWidth="4" strokeLinejoin="round" />
        <path d="M32 20 C42 4 60 2 58 14 C56 24 40 24 32 20 Z" fill="none" stroke="#FBFF00" strokeWidth="4" strokeLinejoin="round" />
        <path d="M30 22 L22 38 M34 22 L42 38" stroke="#FBFF00" strokeWidth="4" strokeLinecap="round" />
        <circle cx="32" cy="20" r="5" fill="#FBFF00" />
      </svg>
      <div className="relative flex h-full flex-col">
        <div className="flex items-start justify-between gap-4">
          <img src="/img/logo-white.svg" alt="SKILL CGN" className={small ? "h-3" : "h-3.5 md:h-4"} />
        </div>
        <p className="campaign-mono mt-3 text-[10px] uppercase tracking-[0.24em] text-[#FBFF00]">Frohe Weihnachten · Gutschein {`${t.price}\u00a0€`}</p>
        <p className={`campaign-display mt-2 uppercase leading-[0.9] ${small ? "text-3xl" : big ? "text-[44px] md:text-7xl" : "text-4xl md:text-6xl"}`}>{t.title}</p>
        <p className={`mt-3 ${small ? "text-sm" : "text-base md:text-lg"}`}>Für <strong>{v.recipientName || "Name"}</strong></p>
        {v.dedication
          ? <p className={`mt-2 whitespace-pre-line italic leading-snug text-white/90 ${small ? "text-sm" : "text-sm md:text-base"}`}>„{v.dedication}“</p>
          : !small && <p className="mt-2 text-sm italic text-white/35">Deine Widmung erscheint hier.</p>}
        <p className={`mt-2 text-white/70 ${small ? "text-xs" : "text-sm"}`}>Von {v.fromName || "dir"}</p>
        <div className="mt-auto flex flex-col gap-1 pt-5">
          <div>
            <p className={`campaign-mono tracking-[0.12em] text-[#FBFF00] ${small ? "text-sm" : "text-base md:text-xl"}`}>{v.code || "SKILL-XXXX-XXXX"}</p>
            <p className="mt-1 text-[11px] text-white/60">Einlösen auf skill-studios.com/einloesen · gültig {zusammen(GIFT.validity)}</p>
          </div>
          {!small && <p className="campaign-mono text-[10px] uppercase tracking-[0.2em] text-white/50">SKILL CGN · Herzogstraße 16-20 · Köln</p>}
        </div>
      </div>
    </div>
  );
}
