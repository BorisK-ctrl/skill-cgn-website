/*
 * /gutschein/:code: der Gutschein zum Drucken oder als PDF (Browser-Druck, A5 quer). Nur bezahlte oder eingelöste Gutscheine.
 * Den Code nimmt src/lib/cleanAddress.ts beim Laden aus dem Pfad, die Adresse heißt dann /gutschein (src/lib/urlSecrets.ts, linkValue).
 * Ohne Code die 404-Seite wie zuvor unter /gutschein.
 * Beim Drucken verschwinden Navigation, Fußzeile, Leisten und Knöpfe (CSS body.gift-print in src/styles/index.css), der Rand um die
 * Karte fällt weg (gift-print-page), so passt sie auf eine Seite A5 quer.
 */
import { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { usePageMeta } from "@/lib/meta";
import { GIFT_TIERS, normGiftCode } from "@/lib/weihnachten";
import { useGift } from "@/lib/useGift";
import GiftVoucherCard from "@/components/GiftVoucherCard";
import { linkValue } from "@/lib/urlSecrets";
import NotFound from "@/pages/NotFound";
import { zusammen } from "@/lib/umbruch";

/* Wie useParams: Teil des Pfads dekodiert */
const fromPath = (raw: string) => { try { return decodeURIComponent(raw); } catch { return raw; } };

export default function Gutschein() {
  const [code] = useState(() => normGiftCode(fromPath(linkValue("code"))));
  return code ? <Voucher code={code} /> : <NotFound />;
}

function Voucher({ code }: { code: string }) {
  usePageMeta("Dein Gutschein, SKILL CGN", "Weihnachtsgutschein SKILL CGN.", "noindex,nofollow");
  const { gift, state, error } = useGift(code);
  useEffect(() => { document.body.classList.add("gift-print"); return () => document.body.classList.remove("gift-print"); }, []);
  return (
    <main className="campaign-page min-h-screen bg-black text-white">
      <div className="gift-print-page mx-auto max-w-[900px] px-5 py-12 md:px-8 md:py-16">
        {!gift ? <p className="text-lg text-white/80">{state === "error" ? error : "Gutschein wird geladen."}</p>
        /* Eingelöst: /api/gift/voucher nennt dann keine Namen und keine Widmung mehr (netlify/functions/gift.mts), zu drucken gibt es nichts */
        : gift.status === "redeemed" ? <p className="text-lg text-white/80">Dieser Gutschein ist schon eingelöst. Wenn das nicht stimmt, schreib uns kurz per WhatsApp an 0176 10877603.</p> : <>
          <div className="gift-print-area"><GiftVoucherCard v={gift} size="lg" /></div>
          <div className="no-print mt-8 grid gap-6 md:grid-cols-[1fr_auto] md:items-start">
            <div className="text-white/80">
              <p className="font-bold text-white">So wird er eingelöst</p>
              <p className="mt-2">Code auf skill-studios.com/einloesen eingeben, Termin für den 3D Körperscan wählen, danach geht es in die erste Class.</p>
              <p className="mt-2 text-sm text-white/60">Drin ist: {zusammen(GIFT_TIERS[gift.tier].afterRedeem)}.</p>
            </div>
            <button type="button" onClick={() => window.print()} className="btn-primary min-h-14 gap-3 px-6 py-4 tracking-[0.14em]"><Printer className="h-5 w-5" /> Drucken oder PDF</button>
          </div>
          <p className="no-print mt-4 text-xs text-white/50">Tipp: Im Druckfenster "Als PDF sichern" wählen und Hintergrundgrafiken einschalten.</p>
        </>}
      </div>
    </main>
  );
}
