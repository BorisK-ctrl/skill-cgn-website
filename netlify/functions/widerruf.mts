/* POST /api/widerruf → elektronische Widerrufsfunktion (§ 356a BGB, Boris 20.12.2026). Speichert die Erklärung (Blob-Store "widerrufe"),
   schickt dem Kunden sofort eine Eingangsbestätigung mit Inhalt, Datum und Uhrzeit auf einem dauerhaften Datenträger (E-Mail) und meldet
   den Widerruf dem Team. Erfolg nur, wenn der Eingang gesichert ist (gespeichert oder Team-Mail raus). Die Funktion prüft nicht, ob der
   Widerruf berechtigt oder fristgerecht ist, das klärt das Team. Sie erstattet nichts und ändert keinen Vertrag. */
import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import { json, clientKey, STAFF_EMAIL } from "./lib/util";
import { allowHit } from "./lib/store";
import { sendFrom, wrap, mailConfigured, CHECKOUT_FROM } from "./lib/notify";

export const VERTRAEGE = ["Mitgliedschaft", "Six Week Challenge", "Kauf im Shop (Trial Pass, Kurskarte, Personal Training)", "Gutschein", "Anderer Vertrag"] as const;
const esc = (t: string) => String(t || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const clean = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const berlin = (iso: string) => new Date(iso).toLocaleString("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) + " Uhr";
export interface Widerruf { at: string; name: string; email: string; vertrag: string; nummer: string; datum: string; hinweis: string }

export function parseWiderruf(b: Record<string, unknown>, now = new Date()): { w: Widerruf } | { error: string } {
  const name = clean(b.name, 80), email = clean(b.email, 120).toLowerCase(), vertrag = VERTRAEGE.find(x => x === b.vertrag) || "";
  if (name.length < 3) return { error: "Bitte gib deinen Vor- und Nachnamen an." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { error: "Bitte gib eine gültige E-Mail-Adresse an." };
  if (!vertrag) return { error: "Bitte wähle den Vertrag, den du widerrufen willst." };
  if (b.bestaetigt !== true && b.bestaetigt !== "on" && b.bestaetigt !== "true") return { error: "Bitte bestätige den Widerruf mit dem Haken." };
  return { w: { at: now.toISOString(), name, email, vertrag, nummer: clean(b.nummer, 60), datum: /^\d{4}-\d{2}-\d{2}$/.test(String(b.datum || "")) ? String(b.datum) : "", hinweis: clean(b.hinweis, 500) } };
}
const zeilen = (w: Widerruf) => [["Name", w.name], ["E-Mail", w.email], ["Vertrag", w.vertrag], ["Vertrags- oder Buchungsnummer", w.nummer || "nicht angegeben"],
  ["Bestellt oder abgeschlossen am", w.datum ? w.datum.split("-").reverse().join(".") : "nicht angegeben"], ["Hinweis", w.hinweis || "keiner"], ["Eingang", berlin(w.at)]];
const tabelle = (w: Widerruf) => zeilen(w).map(([k, v]) => `<p style="margin:0 0 8px;line-height:1.5"><strong>${esc(k)}:</strong> ${esc(v)}</p>`).join("");
export const kundenMail = (w: Widerruf) => ({ subject: "Dein Widerruf ist eingegangen", html: wrap(
  `<p style="margin:0 0 12px;line-height:1.6">Hi ${esc(w.name.split(" ")[0])},</p>`
  + `<p style="margin:0 0 12px;line-height:1.6">dein Widerruf ist am ${esc(berlin(w.at))} bei uns eingegangen. Das ist deine Eingangsbestätigung. Heb diese Mail auf.</p>`
  + `<div style="border:1px solid #FBFF00;padding:14px 16px;margin:0 0 16px"><p style="margin:0 0 8px"><strong>Deine Erklärung</strong></p><p style="margin:0 0 8px;line-height:1.5">Hiermit widerrufe ich den von mir abgeschlossenen Vertrag.</p>${tabelle(w)}</div>`
  + `<p style="margin:0 0 12px;line-height:1.6">Wir prüfen deinen Widerruf und melden uns mit dem Ergebnis. Zahlungen, die zu erstatten sind, zahlen wir spätestens binnen 14 Tagen ab Eingang auf dem Zahlungsweg des Kaufs zurück.</p>`
  + `<p style="margin:0 0 12px;line-height:1.6">Fragen? Antworte einfach auf diese Mail.</p><p style="margin:0;line-height:1.6">Dein SKILL Team</p>`
  + `<p style="margin:18px 0 0;line-height:1.5;font-size:13px">Impetus Kraftkonzept UG (haftungsbeschränkt), SKILL CGN, Herzogstraße 16-20, 50667 Köln, info@skill-studios.com</p>`, "Dein Widerruf ist bei uns eingegangen.") });
export const teamMail = (w: Widerruf, kunde: boolean) => ({ subject: `Widerruf eingegangen: ${w.name} (${w.vertrag})`, html: wrap(
  `<p style="margin:0 0 12px;line-height:1.6"><strong>Ein Kunde hat online einen Vertrag widerrufen.</strong> Bitte Frist und Vertrag prüfen und dem Kunden antworten. Erstattung spätestens 14 Tage nach Eingang.</p>${tabelle(w)}`
  + `<p style="margin:12px 0 0;line-height:1.6">Eingangsbestätigung an den Kunden: ${kunde ? "gesendet" : "NICHT gesendet, bitte von Hand bestätigen"}.</p>`, "Widerruf eingegangen.") });

export default async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const raw = await req.json().catch(() => null);
  const b = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  if (String(b.website || "")) return json({ ok: true }); // Honeypot
  const p = parseWiderruf(b);
  if ("error" in p) return json(p, 400);
  if (!(await allowHit("widerruf/" + clientKey(req), 10, 3600000).catch(() => true))) return json({ error: "Zu viele Versuche. Schick deinen Widerruf bitte an info@skill-studios.com." }, 429);
  const w = p.w;
  let saved = false;
  try { await getStore({ name: "widerrufe", consistency: "strong" }).setJSON(`${w.at.replace(/[:.]/g, "")}-${crypto.randomUUID().slice(0, 8)}`, w); saved = true; }
  catch (e) { console.log("widerruf speichern", String(e)); }
  let kunde = false, team = false;
  if (mailConfigured()) {
    const km = kundenMail(w);
    kunde = !!(await sendFrom(CHECKOUT_FROM, w.email, km.subject, km.html, { replyTo: STAFF_EMAIL, logLabel: "widerruf kunde" }).catch(e => { console.log("widerruf kunde", String(e)); return false; }));
    const tm = teamMail(w, kunde);
    team = !!(await sendFrom(CHECKOUT_FROM, STAFF_EMAIL, tm.subject, tm.html, { replyTo: w.email, logLabel: "widerruf team" }).catch(e => { console.log("widerruf team", String(e)); return false; }));
  }
  console.log(`widerruf ${w.at} saved=${saved} kunde=${kunde} team=${team}`);
  if (!saved && !team) return json({ error: "Das Absenden hat nicht geklappt. Bitte schick deinen Widerruf an info@skill-studios.com." }, 502);
  return json({ ok: true, at: w.at, confirmation: kunde });
};
export const config: Config = { path: "/api/widerruf" };
