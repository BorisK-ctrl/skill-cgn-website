/* Warnmail ans Team, wenn ein Onlineabschluss in Magicline scheitert (Boris 27.12.2026). Auslöser ist der Eintrag "contract-error" im Protokoll
   (checkout-log.mts, geschickt von src/components/StartCheckout.tsx). Vorher stand der Fehler nur im Protokoll und niemand hat ihn gesehen.
   Grenzen, weil die Adresse öffentlich ist und sonst jeder das Postfach füllen könnte: eine Mail je Abschluss in 6 Stunden, höchstens 3 je
   Anschluss und Stunde, höchstens 10 in 24 Stunden, danach einmal der Hinweis auf viele Fehler. Vom iPad keine Mail, dort steht das Team daneben.
   Die IBAN steht nie in der Meldung, checkout-log.mts nimmt sie vorher heraus. */
import { acquireLock, releaseLock, allowHit, hashKey } from "./store";
import { sendContractErrorMail, sendContractErrorFlood } from "./notify";

const HOUR = 3600000, DAY = 24 * HOUR;
export const MAILS_PER_DAY = 10, MAILS_PER_CLIENT = 3;

export interface LogEntry { at: string; stage: string; campaign: string; token: string; request: unknown; response: unknown; error: string | null }
const obj = (v: unknown): Record<string, unknown> => (v !== null && typeof v === "object" ? (v as Record<string, unknown>) : {});
/** Eine Zeile Text aus fremder Eingabe: ohne Steuerzeichen und Umbrüche, gekürzt */
const line = (v: unknown, max: number) => (typeof v === "string" || typeof v === "number" ? String(v) : "").replace(/[\u0000-\u001f\u007f\s]+/g, " ").trim().slice(0, max);

/** true, wenn für diesen Eintrag eine Mail rausging. client = clientKey(req), gehashter Anschluss. */
export async function alertContractError(e: LogEntry, client: string): Promise<boolean> {
  const r = obj(e.request), a = obj(e.response);
  if (e.stage !== "contract-error" || r.pos === true) return false;
  const key = "vertragsfehler/" + hashKey(e.token || line(r.email, 120).toLowerCase() || client);
  const owner = await acquireLock(key, 6 * HOUR);
  if (!owner) return false;
  let sent = false;
  try {
    if (!(await allowHit("vertragsfehler/" + client, MAILS_PER_CLIENT, HOUR))) return false;
    if (!(await allowHit("vertragsfehler/alle", MAILS_PER_DAY, DAY))) {
      const flood = await acquireLock("vertragsfehler/viele", DAY);
      if (flood && !(await sendContractErrorFlood(MAILS_PER_DAY))) await releaseLock("vertragsfehler/viele", flood);
      return false;
    }
    const status = typeof a.status === "number" ? a.status : 0;
    sent = await sendContractErrorMail({
      at: e.at, offer: line(e.campaign, 40), name: line(`${line(r.firstname, 60)} ${line(r.lastname, 60)}`, 121), email: line(r.email, 120), phone: line(r.phone, 40),
      price: r.price, startDate: line(r.startDate, 10), status, customerNumber: line(a.customerNumber, 30), message: line(e.error, 400),
      /* Nur eine Antwort 4xx ist eine klare Absage. Ohne Antwort, bei 5xx oder ohne Vertragsnummer kann der Vertrag trotzdem angelegt sein. */
      refused: status >= 400 && status < 500,
    });
    return sent;
  } finally { if (!sent) await releaseLock(key, owner); }
}
