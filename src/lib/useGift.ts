/* Gutscheindaten von /api/gift/voucher laden. poll: so lange nachfragen, bis die Zahlung bestätigt ist (Dankeseite, höchstens rund 40 Sekunden). */
import { useEffect, useState } from "react";
import type { GiftTier } from "@/lib/weihnachten";
export interface GiftPublic { code: string; tier: GiftTier; price: number; title: string; recipientName: string; dedication: string; fromName: string; status: "paid" | "redeemed"; delivery: "self" | "recipient" | "theke"; sendDate: string | null }
export function useGift(code: string, poll = false) {
  const [gift, setGift] = useState<GiftPublic | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "pending" | "ok" | "error">("idle");
  const [error, setError] = useState("");
  useEffect(() => {
    if (!code) { setState("idle"); return; }
    let stop = false, tries = 0, timer = 0;
    const load = async () => {
      setState(s => s === "pending" ? s : "loading");
      try {
        const r = await fetch(`/api/gift/voucher?code=${encodeURIComponent(code)}`, { cache: "no-store" });
        const d = await r.json().catch(() => ({}));
        if (stop) return;
        if (r.status === 202 && poll && ++tries < 20) { setState("pending"); timer = window.setTimeout(load, 2000); return; }
        if (!r.ok || r.status === 202) { setState("error"); setError(d.error || "Gutschein nicht gefunden."); return; }
        setGift(d); setState("ok");
      } catch { if (!stop) { setState("error"); setError("Keine Verbindung. Bitte neu laden."); } }
    };
    load();
    return () => { stop = true; window.clearTimeout(timer); };
  }, [code, poll]);
  return { gift, state, error };
}
