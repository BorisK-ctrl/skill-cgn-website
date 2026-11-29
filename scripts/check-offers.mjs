/* Build-Hinweis: Bundle-IDs der Tarifleiter GYM, SKILL, PERFORMANCE (ab 1.12.2026). Bricht den Build nicht ab.
   Quelle je Tarif: Netlify-Variable VITE_BUNDLE_GYM / VITE_BUNDLE_SKILL / VITE_BUNDLE_PERFORMANCE, sonst der dokumentierte Wert
   in src/lib/magicline.ts (BUNDLE_IDS, live geprüft 29.11.2026: GYM 1215946530, SKILL 1215946560, PERFORMANCE 1215946600).
   Ist eine Variable gesetzt, aber keine positive Zahl (leer, 0, "aus"), zeigt die Seite diesen Tarif nicht. Term-IDs werden nie gepflegt. */
import fs from "node:fs";
import path from "node:path";
const src = fs.readFileSync(path.resolve(import.meta.dirname, "../src/lib/magicline.ts"), "utf8");
const m = /export const BUNDLE_IDS = \{([^}]*)\}/.exec(src);
const doc = Object.fromEntries([...(m?.[1] || "").matchAll(/(\w+):\s*(\d+)/g)].map(([, k, v]) => [k, Number(v)]));
const warnings = [], lines = [];
for (const [key, env] of [["gym", "VITE_BUNDLE_GYM"], ["skill", "VITE_BUNDLE_SKILL"], ["performance", "VITE_BUNDLE_PERFORMANCE"]]) {
  const raw = process.env[env];
  if (raw === undefined) { if (doc[key]) lines.push(`${key.toUpperCase()} ${doc[key]} (BUNDLE_IDS)`); else warnings.push(`${key.toUpperCase()}: weder ${env} noch BUNDLE_IDS gesetzt, Karte fehlt`); continue; }
  const n = Number(String(raw).trim());
  if (Number.isInteger(n) && n > 0) lines.push(`${key.toUpperCase()} ${n} (${env})`);
  else warnings.push(`${key.toUpperCase()}: ${env}="${raw}" ist keine Bundle-ID, Tarif wird nicht angezeigt`);
}
if (lines.length) console.log("Magicline-Bundles: " + lines.join(", "));
if (warnings.length) { console.warn("\nHINWEIS Tarife:"); for (const w of warnings) console.warn("  - " + w); console.warn(""); }
