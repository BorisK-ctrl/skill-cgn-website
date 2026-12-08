/* Vor `npm run deploy` vom eigenen Rechner: ohne VITE_GADS_ID und VITE_GADS_LABEL baut Vite die Google-Ads-Conversions still aus
   (src/lib/gads.ts). Netlify baut mit seinen eigenen Variablen; diese Prüfung läuft nur beim Deploy von Hand. */
import { loadEnv } from "vite";
const env = { ...loadEnv("production", process.cwd(), "VITE_"), ...Object.fromEntries(Object.entries(process.env).filter(([k]) => k.startsWith("VITE_"))) };
const id = (env.VITE_GADS_ID || "").trim(), label = (env.VITE_GADS_LABEL || "").trim();
const bad = [];
if (!/^AW-\d{6,}$/.test(id)) bad.push(`VITE_GADS_ID ist "${id || "leer"}"`);
if (!label || /^x+$/i.test(label)) bad.push(`VITE_GADS_LABEL ist "${label || "leer"}"`);
if (bad.length) {
  console.error(`Deploy abgebrochen: ${bad.join(", ")}. Ohne beide Werte zählt Google Ads keine Käufe mehr.\nWerte stehen in Netlify (Environment variables) und in .env.production.`);
  process.exit(1);
}
console.log(`Google Ads ok: ${id}`);

/* Google Ads, Aktion "Probetraining Anfrage" (src/lib/gads.ts, gadsLead): ohne gültiges VITE_GADS_LABEL_PROBETRAINING baut Vite diese
   Conversion still aus. Das Label steht in Netlify (Kontext Production), nicht in .env.production. Für den Deploy von Hand gehört es in
   .env.production.local. Solange es das Label noch nicht gibt, nur ein Hinweis statt Abbruch. Gleiche Regel wie cleanLabel in src/lib/gads.ts:
   nur Buchstaben, Ziffern, - und _, das ganze send_to (AW-…/Label) gilt nur mit derselben Konto-ID wie VITE_GADS_ID. */
const ptRaw = (env.VITE_GADS_LABEL_PROBETRAINING || "").trim();
const ptParts = ptRaw.split("/").map(x => x.trim());
const ptLabel = ptParts.length === 1 ? ptParts[0] : ptParts.length === 2 && ptParts[0] === id ? ptParts[1] : "";
const ptWhy = !ptRaw ? "leer" : /X{4,}/i.test(ptRaw) ? "ein Platzhalter"
  : !ptLabel ? `"${ptRaw}" und passt nicht (das ganze send_to nur mit der Konto-ID ${id} davor)` : !/^[\w-]+$/.test(ptLabel) ? `"${ptRaw}", erlaubt sind nur Buchstaben, Ziffern, - und _`
  : /^(AW-)?\d+$/i.test(ptLabel) ? `"${ptRaw}", das ist die Conversion-ID oder Konto-ID, nicht das Label` : label && ptLabel === label ? `gleich dem Label der Aktion Kauf (VITE_GADS_LABEL), jede Anfrage zählte dann als Kauf` : "";
if (ptWhy) {
  console.warn(`Hinweis: VITE_GADS_LABEL_PROBETRAINING ist ${ptWhy}. Nach diesem Deploy meldet die Website keine Probetraining-Anfragen an Google Ads, bis Netlify wieder selbst baut.\nFür den Deploy von Hand das Label aus Netlify (Environment variables, Kontext Production) in .env.production.local eintragen.`);
} else console.log(`Google Ads Probetraining ok: Label ${ptLabel}`);

/* OpenAI Measurement Pixel (src/lib/oaiq.ts): ohne VITE_OPENAI_PIXEL_ID baut Vite die ChatGPT-Ads-Messung ebenso still aus. Die ID steht nur in
   Netlify (Kontext Production), nie im Repo. Für den Deploy von Hand gehört sie in .env.production.local (steht in .gitignore, gilt nur für den
   Build, nicht für npm run dev). Solange es noch keine ID gibt, nur ein Hinweis statt Abbruch. Debug-Logs des Pixels gehen nie live. */
const oaiqId = (env.VITE_OPENAI_PIXEL_ID || "").trim();
if ((env.VITE_OPENAI_PIXEL_DEBUG || "").trim() === "1") {
  console.error("Deploy abgebrochen: VITE_OPENAI_PIXEL_DEBUG=1 ist gesetzt. Die SDK-Logs des OpenAI-Pixels sind nur zum Testen, vor dem Deploy entfernen.");
  process.exit(1);
}
if (!oaiqId || /^[x-]+$/i.test(oaiqId) || /[<>\s"']/.test(oaiqId)) {
  console.warn(`Hinweis: VITE_OPENAI_PIXEL_ID ist ${oaiqId ? "ein Platzhalter" : "leer"}. Nach diesem Deploy misst die Website keine ChatGPT Ads, bis Netlify wieder selbst baut.\nFür den Deploy von Hand die ID aus Netlify (Environment variables, Kontext Production) in .env.production.local eintragen.`);
} else console.log("OpenAI-Pixel ok: VITE_OPENAI_PIXEL_ID gesetzt");
