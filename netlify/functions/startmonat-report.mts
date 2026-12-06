/* Jeden Morgen um 8:10 Uhr (7:10 UTC): Bericht Startmonat an info@ (Boris 6.12.2026). Liest die Einträge der Edge Function
   startmonat-vorschau (Blob-Store "startmonat", e/<code>/<art>/…): je Code wie oft die Vorschau geholt wurde (= Link verschickt, eher zu
   niedrig, weil WhatsApp die Vorschau zwischenspeichert und eine Gruppe einmal zählt) und wie oft Menschen den Link geöffnet haben.
   Keine Besucherdaten, nur Code und Zeit. Ohne Einträge: keine Mail. Aufruf von Hand: Netlify, Functions, startmonat-report, Run now. */
import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import { sendFrom, wrap, mailConfigured, CHECKOUT_FROM, F_MONO } from "./lib/notify";
import { STAFF_EMAIL } from "./lib/util";

export interface Row { code: string; name: string; num: string; geteilt: number; geoeffnet: number; neuGeteilt: number; neuGeoeffnet: number; zuletzt: string }
const esc = (t: string) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const stamp = (k: string) => { const m = k.match(/\/(\d{8}T\d{6})\d*Z?-/); return m ? `${m[1].slice(0, 4)}-${m[1].slice(4, 6)}-${m[1].slice(6, 8)}T${m[1].slice(9, 11)}:${m[1].slice(11, 13)}:${m[1].slice(13, 15)}Z` : ""; };

/** Einträge je Code zusammenzählen. since: Grenze für "neu seit gestern". */
export function aggregate(keys: string[], since: number): Row[] {
  const by = new Map<string, Row>();
  for (const k of keys) {
    const [, code, kind] = k.split("/"); if (!code || (kind !== "geteilt" && kind !== "geoeffnet")) continue;
    const m = code.match(/^(.+)-(\d+)$/); const r = by.get(code) || { code, name: m ? m[1][0].toUpperCase() + m[1].slice(1) : code, num: m ? m[2] : "", geteilt: 0, geoeffnet: 0, neuGeteilt: 0, neuGeoeffnet: 0, zuletzt: "" };
    const t = stamp(k); const neu = t && Date.parse(t) >= since;
    if (kind === "geteilt") { r.geteilt++; if (neu) r.neuGeteilt++; } else { r.geoeffnet++; if (neu) r.neuGeoeffnet++; }
    if (t > r.zuletzt) r.zuletzt = t;
    by.set(code, r);
  }
  return [...by.values()].sort((a, b) => b.geteilt - a.geteilt || b.geoeffnet - a.geoeffnet || a.code.localeCompare(b.code));
}

export function reportMail(rows: Row[], now = new Date()) {
  const sum = (f: (r: Row) => number) => rows.reduce((n, r) => n + f(r), 0);
  const day = now.toLocaleDateString("de-DE", { weekday: "long", day: "2-digit", month: "2-digit", timeZone: "Europe/Berlin" });
  const top = rows.slice(0, 50);
  const td = (t: string | number, right = false) => `<td style="padding:6px 10px;border-bottom:1px solid #3a4245;${right ? "text-align:right;font-family:" + F_MONO : ""}">${esc(String(t))}</td>`;
  const html = wrap(`<h1 style="font-size:30px;margin:0 0 8px">Startmonat: Links</h1>
<p style="margin:0 0 16px;color:#d4d8d9;font-size:14px">${esc(day)}. Geteilt = eine App hat die Vorschau geholt, der Link wurde also verschickt (eher zu niedrig, eine Gruppe zählt einmal). Geöffnet = ein Mensch hat den Link aufgerufen. In Klammern: seit gestern früh.</p>
<p style="margin:0 0 16px;font-size:16px;color:#fff"><b>${rows.length}</b> Mitglieder mit Aufrufen · <b>${sum(r => r.geteilt)}</b> geteilt (+${sum(r => r.neuGeteilt)}) · <b>${sum(r => r.geoeffnet)}</b> geöffnet (+${sum(r => r.neuGeoeffnet)})</p>
<table style="border-collapse:collapse;color:#fff;font-size:14px;width:100%"><tr style="color:#9aa3a6">${["Mitglied", "Nr.", "Geteilt", "Geöffnet"].map((h, i) => `<td style="padding:6px 10px;${i > 1 ? "text-align:right" : ""}">${h}</td>`).join("")}</tr>
${top.map(r => `<tr>${td(r.name)}${td("1-" + r.num)}${td(`${r.geteilt} (+${r.neuGeteilt})`, true)}${td(`${r.geoeffnet} (+${r.neuGeoeffnet})`, true)}</tr>`).join("")}</table>
${rows.length > top.length ? `<p style="color:#9aa3a6;font-size:13px">Dazu ${rows.length - top.length} weitere Mitglieder.</p>` : ""}
<p style="margin-top:16px;font-size:13px;color:#9aa3a6">Buchungen stehen im Kalender Probetraining als "Startmonat". Diese Mail kommt jeden Morgen, solange es Aufrufe gibt.</p>`);
  const text = [`Startmonat: Links, ${day}`, `${rows.length} Mitglieder, ${sum(r => r.geteilt)} geteilt, ${sum(r => r.geoeffnet)} geöffnet`, "", ...top.map(r => `${r.name} 1-${r.num}: geteilt ${r.geteilt} (+${r.neuGeteilt}), geöffnet ${r.geoeffnet} (+${r.neuGeoeffnet})`)].join("\n");
  return { subject: `Startmonat: ${sum(r => r.geteilt)} geteilt, ${sum(r => r.geoeffnet)} geöffnet (${rows.length} Mitglieder)`, html, text };
}

export default async () => {
  const keys: string[] = [];
  const { blobs } = await getStore("startmonat").list({ prefix: "e/" });
  for (const b of blobs) keys.push(b.key);
  const rows = aggregate(keys, Date.now() - 24 * 3600000);
  let sent = false;
  if (rows.length && mailConfigured()) { const m = reportMail(rows); sent = !!(await sendFrom(CHECKOUT_FROM, STAFF_EMAIL, m.subject, m.html, { text: m.text, logLabel: "startmonat-report" }).catch(e => { console.log("startmonat-report mail", String(e)); return false; })); }
  console.log(`startmonat-report: ${keys.length} Einträge, ${rows.length} Codes, Mail ${sent ? "gesendet" : "nicht gesendet"}`);
  return new Response(JSON.stringify({ entries: keys.length, codes: rows.length, sent }), { headers: { "Content-Type": "application/json" } });
};
export const config: Config = { schedule: "10 7 * * *" };
