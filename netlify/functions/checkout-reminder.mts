/* Alle 5 Minuten: Leads, die vor mehr als 10 Minuten Schritt 1 abgeschickt haben und keinen Vertrag haben, bekommen einmal die Erinnerungsmail.
   Einträge älter als 30 Tage werden gelöscht. Ohne RESEND_API_KEY passiert nichts außer Aufräumen.
   Erinnerung nur für Angebote, die man noch abschließen kann (reminderEnded, Berliner Datum der Serveruhr, keine Vorschau):
   - Tarife GYM und SKILL (Auftrag Tarife 2027, D15) enden nicht. Inhalt aus src/config/offers.ts, Preis aus dem Datensatz,
     Link zurück auf /mitgliedschaft/<tarif>?resume=TOKEN (lib/notify.ts reminderContent und reminderHtml). Ebenso GYM 29 (Auftrag vom
     15.12.2026, B-D7) mit dem Link zurück auf /gym29?resume=TOKEN.
   - PERFORMANCE wird seit 15.12.2026 nicht mehr verkauft (LEGACY_TARIFFS in src/config/offers.ts): Altfälle bekommen keine Erinnerung,
     das Formular /mitgliedschaft/performance gibt es nicht mehr.
   - START 39 und BACK 39 enden mit ihrem Ende in src/lib/campaigns.ts (derzeit 30.11.2026). Danach geht keine Erinnerung mit diesen Angeboten
     mehr raus, auch nicht die von /checkout (lib/notify.ts zeigt dort START 39).
   - Black Week endet am 30.11.2026: ab TARIFE_START (1.12.2026, src/config/offers.ts) keine Erinnerung mehr, das Formular nimmt dann nichts mehr an.
   Willkommensmails und alles andere bleiben unverändert. */
import type { Config } from "@netlify/functions";
import { getCheckoutLead, saveCheckoutLead, listCheckoutLeadTokens, deleteCheckoutLead, type CheckoutLead } from "./lib/store";
import { sendCheckoutReminder, mailConfigured, reminderIsBlackWeek } from "./lib/notify";
import { deliverWelcome, welcomeInputFromLead, WELCOME_FORCE_AFTER_MS } from "./lib/welcome";
import { tariffOfLead, isLegacy } from "./lib/tarife";
import { start39Active, back39Active } from "../../src/lib/campaigns";
import { tarifeActive } from "../../src/config/offers";
import { berlinToday } from "../../src/lib/datum";

const WAIT_MS = 10 * 60 * 1000, KEEP_MS = 30 * 24 * 60 * 60 * 1000;
/** Keine Erinnerung mehr, weil das Angebot am Berliner Tag today beendet ist? Tarife nie, Altfälle nicht mehr verkaufter Tarife
 *  (PERFORMANCE) immer, Black Week ab TARIFE_START, START 39 und BACK 39 nach ihrem Ende. Alles ohne eigenen Inhalt (etwa /checkout) bekommt
 *  den Inhalt von START 39 und endet mit ihm. */
export function reminderEnded(l: Pick<CheckoutLead, "campaign" | "path" | "page">, today: string): boolean {
  const tariff = tariffOfLead(l);
  if (tariff) return isLegacy(tariff);
  if (reminderIsBlackWeek(l.campaign)) return tarifeActive(today);
  return /BACK\s*39|BACK TO SKILL/i.test(l.campaign) ? !back39Active(today) : !start39Active(today);
}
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
    if (reminderEnded(l, today)) { ended++; continue; } // Angebot beendet: keine Erinnerung, der Datensatz bleibt für den Tagesbericht
    if (await sendCheckoutReminder(l)) { l.mailedAt = new Date().toISOString(); l.linkV = 2; await saveCheckoutLead(l); sent++; }
  }
  console.log(`checkout-reminder: ${sent} Mails, ${welcomes} Willkommensmails, ${removed} gelöscht${ended ? `, ${ended} ohne Erinnerung (Angebot beendet)` : ""}`);
  return new Response(JSON.stringify({ sent, welcomes, removed, ended }), { headers: { "Content-Type": "application/json" } });
};
export const config: Config = { schedule: "*/5 * * * *" };
