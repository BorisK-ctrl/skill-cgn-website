/* Alle 5 Minuten: Leads, die vor mehr als 10 Minuten Schritt 1 abgeschickt haben und keinen Vertrag haben, bekommen einmal die Erinnerungsmail.
   Einträge älter als 30 Tage werden gelöscht. Ohne RESEND_API_KEY passiert nichts außer Aufräumen.
   START 39 und BACK 39 enden am 30.11.2026 (Berliner Datum, src/lib/campaigns.ts): ab 1.12.2026 geht keine Erinnerung mit diesen Angeboten mehr
   raus. Das betrifft jede Erinnerung ohne Black-Week-Inhalt, auch die von /checkout (lib/notify.ts reminderContent zeigt dort START 39).
   Black Week und alle anderen Mails bleiben unverändert. */
import type { Config } from "@netlify/functions";
import { getCheckoutLead, saveCheckoutLead, listCheckoutLeadTokens, deleteCheckoutLead } from "./lib/store";
import { sendCheckoutReminder, mailConfigured, reminderIsBlackWeek } from "./lib/notify";
import { deliverWelcome, welcomeInputFromLead, WELCOME_FORCE_AFTER_MS } from "./lib/welcome";
import { start39Active, back39Active } from "../../src/lib/campaigns";
import { berlinToday } from "../../src/lib/datum";

const WAIT_MS = 10 * 60 * 1000, KEEP_MS = 30 * 24 * 60 * 60 * 1000;
/** Erinnerung mit START 39 oder BACK 39, deren Angebot am Berliner Tag today schon beendet ist (Serveruhr, keine Vorschau). */
const offer39Ended = (campaign: string, today: string) => !reminderIsBlackWeek(campaign) && !(/BACK\s*39|BACK TO SKILL/i.test(campaign) ? back39Active(today) : start39Active(today));
export default async () => {
  const now = Date.now(); let sent = 0, removed = 0, welcomes = 0, ended = 0;
  const today = berlinToday(new Date(now));
  for (const token of await listCheckoutLeadTokens()) {
    const l = await getCheckoutLead(token); if (!l) continue;
    const age = now - new Date(l.createdAt).getTime();
    if (age > KEEP_MS) { await deleteCheckoutLead(token); removed++; continue; }
    /* Willkommensmail nachreichen (Issue #2): sobald Vertrag und SEPA-Mandat in Magicline liegen, spätestens nach 10 Minuten */
    if (l.done && l.welcome && !l.welcome.sentAt && !l.welcome.skipped && mailConfigured()) {
      const input = welcomeInputFromLead(l);
      if (input) {
        const r = await deliverWelcome(l, input, { budgetMs: 4000, force: now - Date.parse(l.welcome.pendingSince) >= WELCOME_FORCE_AFTER_MS }).catch(e => { console.log("welcome error", String(e)); return "pending"; });
        await saveCheckoutLead(l); if (r === "sent") welcomes++;
      }
      continue;
    }
    if (l.done || l.mailedAt || age < WAIT_MS || !mailConfigured()) continue;
    if (offer39Ended(l.campaign, today)) { ended++; continue; } // Angebot beendet: keine Erinnerung, der Datensatz bleibt für den Tagesbericht
    if (await sendCheckoutReminder(l)) { l.mailedAt = new Date().toISOString(); await saveCheckoutLead(l); sent++; }
  }
  console.log(`checkout-reminder: ${sent} Mails, ${welcomes} Willkommensmails, ${removed} gelöscht${ended ? `, ${ended} ohne Erinnerung (START 39 oder BACK 39 beendet)` : ""}`);
  return new Response(JSON.stringify({ sent, welcomes, removed, ended }), { headers: { "Content-Type": "application/json" } });
};
export const config: Config = { schedule: "*/5 * * * *" };
