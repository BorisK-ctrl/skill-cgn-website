/* Build-Warnung: fehlende Magicline-IDs in src/lib/magicline.ts (OFFERS). Bricht den Build nicht ab. */
import fs from "node:fs";
import path from "node:path";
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

/* Tarifleiter ab 1.12.2026 (src/config/offers.ts): Hinweis, solange weder IDs im Code noch VITE_BUNDLE_* gesetzt sind. Bricht nichts ab,
   die Seite sucht dann das Angebot mit genau dem Tarifnamen im rate-bundle, ohne Treffer zeigt sie den Weg zum Probetraining. */
const cfg = fs.readFileSync(path.resolve(import.meta.dirname, "../src/config/offers.ts"), "utf8");
const idsBlock = cfg.slice(cfg.indexOf("const IDS"), cfg.indexOf("};", cfg.indexOf("const IDS")));
const envNames = ["GYM", "SKILL", "PERFORMANCE"].flatMap(t => [`VITE_BUNDLE_${t}_1M`, `VITE_BUNDLE_${t}_12M`]);
const envSet = envNames.filter(n => String(process.env[n] || "").trim());
if (/\d{6,}/.test(idsBlock) || envSet.length) console.log(`Tarife GYM, SKILL, PERFORMANCE: IDs ${envSet.length ? "aus " + envSet.join(", ") : "aus src/config/offers.ts"}.`);
else console.warn("HINWEIS Tarife GYM, SKILL, PERFORMANCE: keine Magicline-IDs (src/config/offers.ts oder VITE_BUNDLE_*), Suche über den Namen im rate-bundle.");
