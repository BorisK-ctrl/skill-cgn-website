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
