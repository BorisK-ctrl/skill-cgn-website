/* Protokoll der Vertragsanlage: je Aufruf Request-Zusammenfassung und Magicline-Antwort (ohne IBAN).
   Ablage in Netlify Blobs "checkout-log", zusätzlich im Function-Log (app.netlify.com → Logs → Functions).
   Scheitert ein Onlineabschluss (stage "contract-error"), geht eine Warnmail ans Team (lib/vertragsfehler.ts). */
import type { Config } from "@netlify/functions";
import { json, clientKey } from "./lib/util";
import { saveCheckoutLog } from "./lib/store";
import { alertContractError, type LogEntry } from "./lib/vertragsfehler";

/* Die IBAN gehört weder ins Protokoll noch in die Mail. Wiederholt Magicline sie in einer Fehlermeldung, steht dort nur der Ersatz. Vorher wies
   die Function so einen Eintrag ganz ab, der Fehler war dann nirgends zu sehen. */
const IBAN = /[A-Z]\s*[A-Z]\s*\d\s*\d(?:\s*[A-Z0-9]){11,30}/g;
/* Zuerst die deutsche IBAN mit ihren genau 20 Ziffern: Das allgemeine Muster begänne in "HTTP 400 BAD REQUEST IBAN DE12..." schon bei "TP 40" und
   ließe das Ende der IBAN stehen */
const IBAN_DE = /DE(?:\s*\d){20}/gi;

export default async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  let b: any; try { b = await req.json(); } catch { return json({ error: "Ungültige Anfrage" }, 400); }
  const stage = String(b.stage || "").slice(0, 40); if (!stage) return json({ error: "stage fehlt" }, 400);
  const raw = JSON.stringify({ at: new Date().toISOString(), stage, campaign: String(b.campaign || "").slice(0, 40), token: String(b.token || "").slice(0, 48), request: b.request ?? null, response: b.response ?? null, error: b.error ? String(b.error).slice(0, 1000) : null });
  if (raw.length > 20000) return json({ error: "zu groß" }, 413);
  const s = raw.replace(IBAN_DE, "[IBAN entfernt]").replace(IBAN, "[IBAN entfernt]"); const entry: LogEntry = JSON.parse(s);
  console.log(`checkout-log ${stage} ${entry.campaign} ${entry.token}: ${s.slice(0, 1500)}`);
  await saveCheckoutLog(entry);
  try { await alertContractError(entry, clientKey(req)); } catch (e) { console.log("checkout-log: Warnmail fehlgeschlagen", String(e).slice(0, 200)); }
  return json({ ok: true });
};
export const config: Config = { path: "/api/checkout-log" };
