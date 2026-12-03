/* Der Weihnachtsgutschein als Karte: Live-Vorschau auf /weihnachten, druckbar auf /gutschein/:code, klein auf /einloesen.
   Format 3:2 wie eine Postkarte. Schriften und Farben aus der SKILL CI, keine runden Ecken. */
import { GIFT, GIFT_TIERS, type GiftTier } from "@/lib/weihnachten";

export interface VoucherData { tier: GiftTier; recipientName: string; dedication: string; fromName: string; code?: string }

export default function GiftVoucherCard({ v, size = "md" }: { v: VoucherData; size?: "sm" | "md" | "lg" }) {
  const t = GIFT_TIERS[v.tier];
  const big = size === "lg", small = size === "sm";
  return (
    <div className={`gift-card relative w-full border border-white/15 bg-black text-white ${small ? "p-5" : "p-6 md:p-9"}`} style={{ aspectRatio: small ? undefined : "3 / 2", borderTop: "6px solid #FBFF00" }}>
      <div className="campaign-grid pointer-events-none absolute inset-0 opacity-60" />
      <div className="relative flex h-full flex-col">
        <div className="flex items-start justify-between gap-4">
          <p className="campaign-mono text-[10px] uppercase tracking-[0.24em] text-[#FBFF00]">Weihnachtsgutschein · {t.price} €</p>
          <img src="/img/logo-white.svg" alt="SKILL CGN" className={small ? "h-3" : "h-3.5 md:h-4"} />
        </div>
        <p className={`campaign-display mt-3 uppercase leading-[0.9] ${small ? "text-3xl" : big ? "text-5xl md:text-7xl" : "text-4xl md:text-6xl"}`}>{t.title}</p>
        <p className={`mt-3 ${small ? "text-sm" : "text-base md:text-lg"}`}>Für <strong>{v.recipientName || "Name"}</strong></p>
        {v.dedication
          ? <p className={`mt-2 whitespace-pre-line italic leading-snug text-white/90 ${small ? "text-sm" : "text-sm md:text-base"}`}>„{v.dedication}“</p>
          : !small && <p className="mt-2 text-sm italic text-white/35">Deine Widmung erscheint hier.</p>}
        <p className={`mt-2 text-white/70 ${small ? "text-xs" : "text-sm"}`}>Von {v.fromName || "dir"}</p>
        <div className="mt-auto flex flex-wrap items-end justify-between gap-3 pt-4">
          <div>
            <p className={`campaign-mono tracking-[0.12em] text-[#FBFF00] ${small ? "text-sm" : "text-base md:text-xl"}`}>{v.code || "SKILL-XXXX-XXXX"}</p>
            <p className="mt-1 text-[11px] text-white/60">Einlösen auf skill-studios.com/einloesen · gültig {GIFT.validity}</p>
          </div>
          {!small && <p className="campaign-mono text-[10px] uppercase tracking-[0.2em] text-white/50">Herzogstraße 16-20 · Köln</p>}
        </div>
      </div>
    </div>
  );
}
