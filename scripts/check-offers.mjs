/* Build-Warnung: fehlende Magicline-IDs in src/lib/magicline.ts (OFFERS). Bricht den Build nicht ab. */
import fs from "node:fs";
import path from "node:path";
import { loadEnv } from "vite";
/* Variablen wie vite build (Modus production): aus Netlify oder für npm run deploy aus .env.production.local */
const ENV = loadEnv("production", path.resolve(import.meta.dirname, ".."), "VITE_");
const src = fs.readFileSync(path.resolve(import.meta.dirname, "../src/lib/magicline.ts"), "utf8");
const block = src.slice(src.indexOf("export const OFFERS"), src.indexOf("} as const;", src.indexOf("export const OFFERS")));
const warnings = [];
for (const m of block.matchAll(/(\w+): \{ bundle: "([^"]+)"[\s\S]*?ids: (\{[^}]*\}|null)/g)) {
  const [, key, title, ids] = m; if (ids === "null") continue;
  const missing = ["rateBundleId", "term12Id", "term1Id"].filter(f => new RegExp(`${f}: null`).test(ids));
  if (missing.length) warnings.push(`${title} (${key}): ${missing.join(", ")}`);
}
if (warnings.length) { console.warn("\nWARNUNG Magicline-IDs fehlen in src/lib/magicline.ts:"); for (const w of warnings) console.warn("  - " + w); console.warn("  Bis dahin werden die Angebote über den Namen im rate-bundle gesucht; fehlt auch der, zeigt der Checkout einen Platzhalter.\n"); }
else console.log("Magicline-IDs vollständig.");

/* Tarifleiter ab 1.12.2026 (src/config/offers.ts), seit 15.12.2026 GYM und SKILL: Hinweis, solange weder IDs im Code noch VITE_BUNDLE_*
   gesetzt sind. Bricht nichts ab, die Seite sucht dann das Angebot mit genau dem Tarifnamen im rate-bundle, ohne Treffer zeigt sie den Weg
   zum Probetraining. Die Variablen sind dieselben wie in src/lib/useTariffs.ts (BUNDLE_ENV): GYM nur monatlich kündbar, SKILL mit beiden
   Laufzeiten, PERFORMANCE liest die Website nicht mehr. */
const cfg = fs.readFileSync(path.resolve(import.meta.dirname, "../src/config/offers.ts"), "utf8");
const idsBlock = cfg.slice(cfg.indexOf("const IDS"), cfg.indexOf("};", cfg.indexOf("const IDS")));
const envNames = ["VITE_BUNDLE_GYM_1M", "VITE_BUNDLE_SKILL_1M", "VITE_BUNDLE_SKILL_12M"];
const envSet = envNames.filter(n => String(ENV[n] || "").trim());
if (/\d{6,}/.test(idsBlock) || envSet.length) console.log(`Tarife GYM und SKILL: IDs ${envSet.length ? "aus " + envSet.join(", ") : "aus src/config/offers.ts"}.`);
else console.warn("HINWEIS Tarife GYM und SKILL: keine Magicline-IDs (src/config/offers.ts oder VITE_BUNDLE_*), Suche über den Namen im rate-bundle.");

/* GYM 29 (Auftrag Boris vom 15.12.2026, Teil B): Angebot nur aus VITE_BUNDLE_GYM29_1M ("Angebot" oder "Angebot:Term"). Ohne die Variable
   leitet /gym29 schon im vorgerenderten HTML auf /mitgliedschaft (src/routes.ts, scripts/prerender.mjs). Das alte Black-Week-Angebot
   (src/lib/blackweek.ts) gilt nie, auch nicht über die Variable (src/lib/gym29.ts). Bricht nichts ab. */
const gym29 = String(ENV.VITE_BUNDLE_GYM29_1M || "").trim();
const bw = fs.readFileSync(path.resolve(import.meta.dirname, "../src/lib/blackweek.ts"), "utf8").match(/rateBundleId: (\d+), termId: (\d+)/);
const gym29Ids = gym29.match(/\d+/g) || [];
if (!gym29) console.warn("HINWEIS GYM 29: VITE_BUNDLE_GYM29_1M fehlt, /gym29 leitet auf /mitgliedschaft.");
else if (bw && gym29Ids.some(id => id === bw[1] || id === bw[2])) console.warn("WARNUNG GYM 29: VITE_BUNDLE_GYM29_1M nennt das Black-Week-Angebot, das gilt nie. /gym29 leitet auf /mitgliedschaft.");
else console.log("GYM 29: Angebot aus VITE_BUNDLE_GYM29_1M.");
