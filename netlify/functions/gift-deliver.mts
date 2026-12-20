/* Zeitgesteuert alle 15 Minuten: Weihnachtsgutscheine mit Wunschtag an den Beschenkten schicken, ab 8 Uhr Berliner Zeit am Wunschtag.
   Merker "due/<JJJJ-MM-TT>_<Code>" legt stripe-webhook.mts an. Nach dem Versand wird der Merker gelöscht, ein Fehlversuch bleibt für den nächsten Lauf. */
import type { Config } from "@netlify/functions";
import { berlinDate, berlinTime } from "./lib/util";
import { getGift, saveGift, listGiftDue, removeGiftDue } from "./lib/store";
import { sendGiftRecipient } from "./lib/gift";

export default async () => {
  const now = new Date(); const today = berlinDate(now); const hour = Number(berlinTime(now).slice(0, 2));
  const keys = await listGiftDue(); let sent = 0, failed = 0;
  for (const key of keys) {
    const m = key.match(/^due\/(\d{4}-\d{2}-\d{2})_(SKILL-[A-Z0-9-]+)$/); if (!m) continue;
    const [, date, code] = m;
    if (date > today || (date === today && hour < 8)) continue;
    const g = await getGift(code);
    if (!g || g.status === "pending" || g.mails?.recipient?.startsWith("20")) { await removeGiftDue(key); continue; }
    const ok = await sendGiftRecipient(g).catch(() => false);
    if (ok) { g.mails = { ...(g.mails || {}), recipient: new Date().toISOString() }; await saveGift(g); await removeGiftDue(key); sent++; } else failed++;
  }
  console.log(`gift-deliver ${today} offen=${keys.length} gesendet=${sent} fehler=${failed}`);
  return new Response(JSON.stringify({ sent, failed }), { headers: { "Content-Type": "application/json" } });
};
export const config: Config = { schedule: "*/15 * * * *" };
