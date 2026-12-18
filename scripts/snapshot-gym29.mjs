/*
 * Preis fest im HTML für /gym29 (Boris 18.12.2026, "kein Preis wird geladen"): Beim Build einmal das öffentliche rate-bundle von Magicline
 * laden und als Stand ablegen (.cache/gym29-snapshot.json). vite.config.ts setzt ihn für den Browser-Build und den Build fürs Prerendering
 * gleich ein (__GYM29_SNAPSHOT__), so zeigen das vorgerenderte HTML und der erste Render denselben Preis. Danach lädt die Seite das
 * rate-bundle live und richtet sich nach ihm (gym29View in src/lib/gym29.ts). Keine Zahl im Code: Der Stand kommt nur aus Magicline.
 * Nur mit VITE_BUNDLE_GYM29_1M (ohne Variable leitet /gym29 ohnehin auf /mitgliedschaft). Bricht den Build nie ab: Antwortet Magicline nicht,
 * gibt es keinen Stand und eine Warnung, dann erscheint der Preis erst im Browser.
 * Adresse und Studio aus src/lib/magicline.ts (API, STUDIO_ID), gelesen als Text wie in scripts/check-offers.mjs. Die Variable liest das
 * Skript wie vite build (loadEnv, Modus production): aus Netlify oder für npm run deploy aus .env.production.local.
 */
import fs from "node:fs";
import path from "node:path";
import { loadEnv } from "vite";

const root = path.resolve(import.meta.dirname, "..");
/** Ablage des Stands, die vite.config.ts liest. GYM29_SNAPSHOT_FILE nur für npm run test:gym29 (eigene Datei, der Build bleibt unberührt). */
export const SNAPSHOT_FILE = process.env.GYM29_SNAPSHOT_FILE || path.join(root, ".cache", "gym29-snapshot.json");

/** API und STUDIO_ID aus src/lib/magicline.ts */
export function rateBundleUrl(source = fs.readFileSync(path.join(root, "src/lib/magicline.ts"), "utf8")) {
  const api = /export const API = "([^"]+)"/.exec(source)?.[1];
  const studio = /export const STUDIO_ID = (\d+)/.exec(source)?.[1];
  if (!api || !studio) throw new Error("API oder STUDIO_ID in src/lib/magicline.ts nicht gefunden");
  return `${api}/rate-bundle?studioId=${studio}`;
}

/** Nur eine Liste von Angeboten mit id und terms zählt als Stand */
export const validBundles = (v) => Array.isArray(v) && v.length > 0 && v.every(b => b && typeof b.id === "number" && Array.isArray(b.terms));

async function load(url, tries = 3) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(10000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const body = await r.json();
      if (!validBundles(body)) throw new Error("Antwort ist keine Liste von Angeboten");
      return body;
    } catch (e) { last = e; if (i < tries - 1) await new Promise(res => setTimeout(res, 1500 * (i + 1))); }
  }
  throw last;
}

async function main() {
  fs.mkdirSync(path.dirname(SNAPSHOT_FILE), { recursive: true });
  const write = (bundles) => fs.writeFileSync(SNAPSHOT_FILE, JSON.stringify({ fetchedAt: new Date().toISOString(), bundles }));
  const env = loadEnv("production", root, "VITE_");
  if (!String(env.VITE_BUNDLE_GYM29_1M || "").trim()) { write(null); console.log("GYM 29: ohne VITE_BUNDLE_GYM29_1M kein Stand vom Build."); return; }
  try {
    const bundles = await load(rateBundleUrl());
    write(bundles);
    console.log(`GYM 29: Stand vom Build aus dem rate-bundle (${bundles.length} Angebote), Preis steht fest im HTML.`);
  } catch (e) {
    write(null);
    console.warn(`WARNUNG GYM 29: rate-bundle beim Build nicht erreichbar (${e?.message || e}). /gym29 zeigt den Preis erst im Browser.`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) await main();
