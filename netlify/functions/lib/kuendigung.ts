/* Kündigung über die Website (/kuendigung, § 312k BGB). Vorfall 6.12.2026: Das Formular lief über Netlify Forms, ohne Mail ans Team und
   ohne Bestätigung an den Kunden, obwohl die Seite eine Bestätigung verspricht (Ilka, Kündigung zum 3.1., keine Rückmeldung).
   Jetzt: Eingang speichern, Team-Mail an info@ (Antwort geht an den Kunden), sofort Eingangsbestätigung mit Datum, Uhrzeit und Inhalt
   an den Kunden. Das Vertragsende prüft das Team in Magicline und bestätigt es in einer zweiten Mail. */
import { wrap, F_MONO } from "./notify";

export interface Kuendigung { name: string; email: string; mitgliedsnummer?: string; zahlungsart?: string; art: "ordentlich" | "ausserordentlich"; datum?: string; grund?: string; at: string }
const esc = (t: string) => String(t || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const clean = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim().slice(0, max);
const ZAHLUNG: Record<string, string> = { sepa: "SEPA-Lastschrift (Magicline)", karte: "Karte, Apple Pay oder Google Pay (Stripe)", unbekannt: "weiß ich nicht" };

/** Eingaben prüfen. Fehlertext für die Seite oder der saubere Datensatz. */
export function parseKuendigung(b: Record<string, unknown>, now = new Date()): { error: string; field?: string } | { k: Kuendigung } {
  const name = clean(b.name, 80), email = clean(b.email, 120).toLowerCase();
  if (name.length < 3) return { error: "Bitte Vor- und Nachnamen eintragen.", field: "name" };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { error: "Bitte eine gültige E-Mail-Adresse eintragen.", field: "email" };
  const art = b.art === "ausserordentlich" ? "ausserordentlich" : "ordentlich";
  const datum = /^\d{4}-\d{2}-\d{2}$/.test(String(b.datum || "")) ? String(b.datum) : undefined;
  const grund = clean(b.grund, 1500) || undefined;
  if (art === "ausserordentlich" && !grund) return { error: "Bitte gib bei einer außerordentlichen Kündigung den Grund an.", field: "grund" };
  return { k: { name, email, mitgliedsnummer: clean(b.mitgliedsnummer, 20) || undefined, zahlungsart: ZAHLUNG[String(b.zahlungsart)] ? String(b.zahlungsart) : undefined, art, datum, grund, at: now.toISOString() } };
}

const when = (iso: string) => new Date(iso).toLocaleString("de-DE", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" }) + " Uhr";
const dateDe = (d: string) => d.split("-").reverse().join(".");
function rows(k: Kuendigung): [string, string][] {
  return [["Eingegangen", when(k.at)], ["Name", k.name], ["E-Mail", k.email], ["Mitgliedsnummer", k.mitgliedsnummer || "nicht angegeben"],
    ["Zahlungsart", k.zahlungsart ? ZAHLUNG[k.zahlungsart] : "nicht angegeben"],
    ["Art", k.art === "ausserordentlich" ? "Außerordentliche Kündigung aus wichtigem Grund" : "Ordentliche Kündigung zum nächstmöglichen Termin"],
    ["Gewünschtes Datum", k.datum ? dateDe(k.datum) : "nächstmöglicher Termin"], ...(k.grund ? [["Grund", k.grund] as [string, string]] : [])];
}
const table = (r: [string, string][]) => `<table role="presentation" style="border-collapse:collapse;color:#fff;font-size:14px;line-height:1.5">${r.map(([a, b]) => `<tr><td style="padding:4px 14px 4px 0;color:#9aa3a6;vertical-align:top;white-space:nowrap">${a}</td><td>${esc(b)}</td></tr>`).join("")}</table>`;

export function kundenMail(k: Kuendigung) {
  const first = k.name.split(/\s+/)[0];
  const html = wrap(`<p style="margin:0 0 14px;font-family:${F_MONO};font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#FBFF00">Eingangsbestätigung</p>
<h1 style="margin:0 0 16px;font-size:40px;color:#fff">Deine Kündigung ist da, ${esc(first)}.</h1>
<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#d4d8d9">Wir haben deine Kündigung am ${esc(when(k.at))} erhalten. Das hast du uns geschickt:</p>
${table(rows(k))}
<p style="margin:18px 0 0;font-size:15px;line-height:1.6;color:#d4d8d9">Wir prüfen deinen Vertrag und schicken dir das genaue Ende deiner Mitgliedschaft in einer zweiten Mail. Es gilt die Kündigungsfrist deines Vertrags.</p>
<p style="margin:14px 0 0;font-size:15px;line-height:1.6;color:#d4d8d9">Fragen? Antworte einfach auf diese Mail.</p>
<p style="margin:14px 0 0;font-size:15px;line-height:1.6;color:#d4d8d9">Dein Team von SKILL CGN<br>Impetus Kraftkonzept UG, Herzogstraße 16–20, 50667 Köln</p>`, `Eingang deiner Kündigung am ${when(k.at)}`);
  const text = [`Deine Kündigung ist da, ${first}.`, "", `Wir haben deine Kündigung am ${when(k.at)} erhalten. Das hast du uns geschickt:`, ...rows(k).map(([a, b]) => `${a}: ${b}`), "",
    "Wir prüfen deinen Vertrag und schicken dir das genaue Ende deiner Mitgliedschaft in einer zweiten Mail. Es gilt die Kündigungsfrist deines Vertrags.", "", "Dein Team von SKILL CGN", "Impetus Kraftkonzept UG, Herzogstraße 16–20, 50667 Köln"].join("\n");
  return { subject: "Eingangsbestätigung deiner Kündigung bei SKILL CGN", html, text };
}

export function teamMail(k: Kuendigung, kundeOk: boolean) {
  const html = wrap(`<h1 style="font-size:28px;margin:0 0 12px">Kündigung über die Website</h1>${table(rows(k))}
<p style="margin:16px 0 0;padding:12px 14px;border-left:6px solid #FBFF00;background:#2A3133;font-size:14px;line-height:1.5;color:#fff">Bitte in Magicline eintragen und dem Kunden das Vertragsende bestätigen (Antwort auf diese Mail geht an ihn). Eingangsbestätigung an den Kunden: ${kundeOk ? "verschickt" : "NICHT verschickt, bitte selbst bestätigen"}.</p>`);
  const text = ["Kündigung über die Website", ...rows(k).map(([a, b]) => `${a}: ${b}`), "", `Eingangsbestätigung an den Kunden: ${kundeOk ? "verschickt" : "NICHT verschickt"}`].join("\n");
  return { subject: `Kündigung: ${k.name}${k.mitgliedsnummer ? ` (${k.mitgliedsnummer})` : ""}, ${k.art === "ausserordentlich" ? "außerordentlich" : "ordentlich"}`, html, text };
}
