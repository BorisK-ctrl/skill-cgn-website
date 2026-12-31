/* Warnmail ans Team, wenn ein Onlineabschluss in Magicline scheitert (Boris 27.12.2026). Auslöser ist der Eintrag "contract-error" im Protokoll
   (checkout-log.mts, geschickt von src/components/StartCheckout.tsx). Vorher stand der Fehler nur im Protokoll und niemand hat ihn gesehen.
   Grenzen, weil die Adresse öffentlich ist und sonst jeder das Postfach füllen könnte: eine Mail je Abschluss in 6 Stunden (eine zweite nur, wenn
   nach einer klaren Absage ein unklarer Versuch folgt), höchstens 3 je Anschluss und Stunde, höchstens 10 in 24 Stunden, danach einmal der Hinweis
   auf viele Fehler. Einträge, zu denen der Server keinen Checkout kennt (Schritt 1 nicht gespeichert oder erfunden), haben eine eigene Grenze von
   3 in 24 Stunden und nehmen echten Abschlüssen keine Mail weg. Scheitert der Versand, zählt er nicht für den Tag. Vom iPad keine Mail, dort
   steht das Team daneben.
   Die IBAN steht nie in der Meldung, checkout-log.mts nimmt sie vorher heraus. */
import { acquireLock, releaseLock, allowHit, giveBackHit, getCheckoutLead, hashKey, type CheckoutLead } from "./store";
import { sendContractErrorMail, sendContractErrorFlood } from "./notify";

const HOUR = 3600000, DAY = 24 * HOUR;
export const MAILS_PER_DAY = 10, MAILS_PER_CLIENT = 3, MAILS_UNKNOWN_PER_DAY = 3;

export interface LogEntry { at: string; stage: string; campaign: string; token: string; request: unknown; response: unknown; error: string | null }
const obj = (v: unknown): Record<string, unknown> => (v !== null && typeof v === "object" ? (v as Record<string, unknown>) : {});
/** Eine Zeile Text aus fremder Eingabe: ohne Steuerzeichen und Umbrüche, gekürzt */
const line = (v: unknown, max: number) => (typeof v === "string" || typeof v === "number" ? String(v) : "").replace(/[\u0000-\u001f\u007f\s]+/g, " ").trim().slice(0, max);

/** Der gespeicherte Checkout, das Formular legt ihn nach Schritt 1 an (checkout-lead.mts). null, wenn der Server ihn nicht kennt. */
async function checkoutOf(token: string): Promise<CheckoutLead | null> { try { return token ? await getCheckoutLead(token) : null; } catch { return null; } }

/** true, wenn für diesen Eintrag eine Mail rausging. client = clientKey(req), gehashter Anschluss. */
export async function alertContractError(e: LogEntry, client: string): Promise<boolean> {
  const r = obj(e.request), a = obj(e.response);
  if (e.stage !== "contract-error" || r.pos === true) return false;
  const status = typeof a.status === "number" ? a.status : 0;
  /* Nur eine Antwort 4xx ist eine klare Absage. Ohne Antwort, bei 408, 409 und 5xx oder ohne Vertragsnummer kann der Vertrag trotzdem angelegt sein. */
  const refused = status >= 400 && status < 500 && status !== 408 && status !== 409;
  const checkout = await checkoutOf(e.token);
  /* Der Kauf ist schon abgeschlossen: Die Absage gehört zu einem früheren Versuch und kommt nur verspätet an (das Formular sendet sie nach einem
     Funkloch nach). Ein unklarer Versuch meldet sich weiter, dann kann es zwei Verträge geben. */
  if (refused && checkout?.done) return false;
  /* Eigene Sperre für unklare Versuche: Nach einer klaren Absage muss das Team erfahren, dass ein weiterer Versuch vielleicht doch geklappt hat */
  const key = "vertragsfehler/" + hashKey(e.token || line(r.email, 120).toLowerCase() || client), lock = refused ? key : key + "/unklar";
  const owner = await acquireLock(lock, 6 * HOUR);
  if (!owner) return false;
  let sent = false, counted = "";
  try {
    if (!(await allowHit("vertragsfehler/" + client, MAILS_PER_CLIENT, HOUR))) return false;
    const known = !!checkout, day = known ? "vertragsfehler/alle" : "vertragsfehler/unbekannt";
    if (!(await allowHit(day, known ? MAILS_PER_DAY : MAILS_UNKNOWN_PER_DAY, DAY))) {
      const flood = known ? await acquireLock("vertragsfehler/viele", DAY) : null;
      if (flood && !(await sendContractErrorFlood(MAILS_PER_DAY).catch(() => false))) await releaseLock("vertragsfehler/viele", flood);
      return false;
    }
    counted = day;
    sent = await sendContractErrorMail({
      at: e.at, offer: line(e.campaign, 40), name: line(`${line(r.firstname, 60)} ${line(r.lastname, 60)}`, 121), email: line(r.email, 120), phone: line(r.phone, 40),
      price: r.price, startDate: line(r.startDate, 10), status, customerNumber: line(a.customerNumber, 30), message: line(e.error, 400), refused,
    });
    /* Nach "Vertrag unklar" keine Mail "Vertrag nicht angelegt" für denselben Abschluss */
    if (sent && !refused) await acquireLock(key, 6 * HOUR);
    return sent;
  } finally { if (!sent) { await releaseLock(lock, owner); if (counted) await giveBackHit(counted); } }
}
