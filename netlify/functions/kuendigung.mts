/* POST /api/kuendigung → Kündigung speichern (Blob-Store "kuendigungen"), Eingangsbestätigung an den Kunden, Mail ans Team (lib/kuendigung.ts).
   Erfolg nur, wenn der Eingang gesichert ist (gespeichert oder Team-Mail raus); sonst Fehler, die Seite nennt dann info@ als Weg. */
import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import { json, clientKey, STAFF_EMAIL } from "./lib/util";
import { allowHit } from "./lib/store";
import { sendFrom, mailConfigured, CHECKOUT_FROM } from "./lib/notify";
import { parseKuendigung, kundenMail, teamMail } from "./lib/kuendigung";

export default async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const raw = await req.json().catch(() => null);
  const b = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  if (String(b.website || "")) return json({ ok: true }); // Honeypot
  const p = parseKuendigung(b);
  if ("error" in p) return json(p, 400);
  if (!(await allowHit("kuend/" + clientKey(req), 10, 3600000).catch(() => true))) return json({ error: "Zu viele Versuche. Schick deine Kündigung bitte an info@skill-studios.com." }, 429);
  const k = p.k;
  let saved = false;
  try { await getStore({ name: "kuendigungen", consistency: "strong" }).setJSON(`${k.at.replace(/[:.]/g, "")}-${crypto.randomUUID().slice(0, 8)}`, k); saved = true; }
  catch (e) { console.log("kuendigung speichern", String(e)); }
  let kunde = false, team = false;
  if (mailConfigured()) {
    const km = kundenMail(k);
    kunde = !!(await sendFrom(CHECKOUT_FROM, k.email, km.subject, km.html, { replyTo: STAFF_EMAIL, text: km.text, logLabel: "kuendigung kunde" }).catch(e => { console.log("kuendigung kunde", String(e)); return false; }));
    const tm = teamMail(k, kunde);
    team = !!(await sendFrom(CHECKOUT_FROM, STAFF_EMAIL, tm.subject, tm.html, { replyTo: k.email, text: tm.text, logLabel: "kuendigung team" }).catch(e => { console.log("kuendigung team", String(e)); return false; }));
  }
  console.log(`kuendigung ${k.at} saved=${saved} kunde=${kunde} team=${team}`);
  if (!saved && !team) return json({ error: "Das Absenden hat nicht geklappt. Bitte schick deine Kündigung an info@skill-studios.com." }, 502);
  return json({ ok: true, at: k.at, confirmation: kunde });
};
export const config: Config = { path: "/api/kuendigung" };
