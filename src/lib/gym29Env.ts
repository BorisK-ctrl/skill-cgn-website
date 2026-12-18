/*
 * Netlify-Variable VITE_BUNDLE_GYM29_1M für GYM 29 (Auftrag Boris vom 15.12.2026, B-D2), "Angebot" oder "Angebot:Term" in Magicline.
 * Wörtlich gelesen, damit Vite den Wert beim Build sicher einsetzt (wie BUNDLE_ENV in src/lib/useTariffs.ts). Eigene kleine Datei ohne
 * React und nur mit src/config/offers.ts als Import: src/routes.ts (Prerender) und src/lib/useGym29.ts lesen sie. Die Variable gehört nur
 * in Netlify (Kontext Deploy Previews für die Vorschau, Production erst beim Go) bzw. für npm run deploy in .env.production.local, nie ins
 * Repo. Wirkt erst nach einem neuen Build.
 */
import { parseMagiclineRef } from "../config/offers";

export const GYM29_ENV: string | undefined = import.meta.env.VITE_BUNDLE_GYM29_1M;
/** Variable beim Build gesetzt und lesbar (gleiche Regel wie gym29Configured in src/lib/gym29.ts). Ohne sie leitet /gym29 sofort auf
 *  /mitgliedschaft (scripts/prerender.mjs, src/pages/Gym29.tsx). */
export const GYM29_BUILD: boolean = !!parseMagiclineRef(GYM29_ENV).bundleId;
