/*
 * Quelle des Besuchs als Text fürs Team (Magicline-Notiz, Mail "Neuer Vertrag", Tagesbericht). Rein: ohne Browser-APIs und ohne Speicher,
 * damit der Node-Test (npm run test:gym29) jeden Fall prüft. Adresse und Referrer liest src/lib/events.ts, dort stehen auch die Regeln, wann
 * die Quelle im Browser gespeichert wird (nur mit Zustimmung).
 * Format: "utm_source / utm_medium / utm_campaign[ / utm_content] · Anzeige · Einstieg /pfad". Ohne UTM: Kanal aus der Klick-ID (gclid,
 * wbraid, gbraid = Google-Anzeige; fbclid = Instagram/Facebook, bezahlt oder nicht) oder aus dem Referrer, sonst "direkt".
 * Vom Referrer zählt nur der Hostname (bzw. das Android-Paket), nie Pfad, Parameter oder Klick-IDs. Mit UTM, aber ohne Klick-ID kommt der
 * Kanal des Referrers dazu (Auftrag Boris vom 15.12.2026, B-D8: UTM und Referrer in Vertragsnotiz und Mail, Quellen meta, google, chatgpt),
 * außer er ist direkt oder intern. Mit Klick-ID nennt die Anzeige den Kanal schon.
 */

const srcClean = (v: string) => v.replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);

/** Kanal aus Hostname oder Android-Paket (android-app://com.google.android.gm). Gleiche Regeln im Tagesbericht (lib/sales-report.ts). */
export function channelOf(host: string, app = false): string {
  const h = host.replace(/^www\./, "").toLowerCase();
  if (/^com\.google\.android\.(googlequicksearchbox|apps\.maps)$/.test(h)) return "Google Suche/Maps";
  if (h === "com.google.android.gm" || h === "mail.google.com") return "E-Mail (Gmail)";
  if (h === "com.google.android.apps.messaging") return "SMS";
  if (h === "com.google.android.youtube" || /(^|\.)youtube\.com$/.test(h)) return "YouTube";
  if (/^com\.instagram\./.test(h) || /(^|\.)instagram\.com$/.test(h)) return "Instagram";
  if (/^com\.facebook\./.test(h) || /(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/.test(h)) return "Facebook";
  if (/^com\.whatsapp/.test(h) || /(^|\.)whatsapp\.com$/.test(h)) return "WhatsApp";
  if (/^(com\.zhiliaoapp\.musically|com\.ss\.android\.)/.test(h) || /(^|\.)tiktok\.com$/.test(h)) return "TikTok";
  if (/^(maps\.)?google\.[a-z]{2,3}(\.[a-z]{2})?$/.test(h)) return "Google Suche/Maps";
  if (h === "skill-studios.com" || h.endsWith(".skill-studios.com")) return "intern";
  return (app ? "App " : "Referrer ") + h;
}

/** Kanal aus document.referrer, nur über den Hostnamen. ownHost: Hostname der Seite (gleicher Host = intern). */
export function refChannel(ref: string, ownHost: string): string {
  let u: URL; try { u = new URL(ref); } catch { return "direkt"; }
  if (u.protocol === "android-app:") { const pkg = (u.hostname || u.pathname.replace(/^\/+/, "").split("/")[0]).toLowerCase(); return pkg ? channelOf(srcClean(pkg), true) : "direkt"; }
  if (u.protocol !== "http:" && u.protocol !== "https:") return "direkt";
  const host = u.hostname.toLowerCase();
  if (!host) return "direkt";
  if (host.replace(/^www\./, "") === String(ownHost || "").toLowerCase().replace(/^www\./, "")) return "intern";
  return channelOf(host);
}

export interface SourceInput {
  /** location.search der Landung */
  search: string;
  /** document.referrer */
  referrer: string;
  /** location.pathname der Landung */
  pathname: string;
  /** location.hostname */
  host: string;
}

/** Quelle als Text, höchstens 160 Zeichen (die Magicline-Notiz bleibt so unter 300). withContent: mit utm_content (welche Anzeige). */
export function sourceFrom(i: SourceInput, withContent: boolean): string {
  const p = new URLSearchParams(i.search || "");
  const utm = ["utm_source", "utm_medium", "utm_campaign", ...(withContent ? ["utm_content"] : [])].map(k => srcClean(p.get(k) || "")).filter(Boolean);
  const ref = refChannel(i.referrer || "", i.host);
  const ad = p.get("gclid") || p.get("wbraid") || p.get("gbraid") ? "Google-Anzeige" : p.get("msclkid") ? "Microsoft-Anzeige" : p.get("ttclid") ? "TikTok-Anzeige"
    : p.get("fbclid") ? (ref === "Instagram" || ref === "Facebook" ? ref : "Instagram/Facebook") : "";
  const viaRef = !ad && ref !== "direkt" && ref !== "intern" ? " · " + ref : "";
  const head = utm.length ? utm.join(" / ") + (ad ? " · " + ad : viaRef) : ad || ref;
  return `${head} · Einstieg ${srcClean(i.pathname) || "/"}`.slice(0, 160);
}
