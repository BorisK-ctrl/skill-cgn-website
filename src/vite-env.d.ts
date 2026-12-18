/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_GADS_ID?: string; readonly VITE_GADS_LABEL?: string;
  /* Google Ads, Label der Aktion "Probetraining Anfrage" (src/lib/gads.ts, gadsLead). Leer oder Platzhalter = feuert nicht. */
  readonly VITE_GADS_LABEL_PROBETRAINING?: string;
  /* OpenAI Measurement Pixel (ChatGPT Ads, src/lib/oaiq.ts). Leer = lädt nicht. DEBUG "1" nur zum Testen. */
  readonly VITE_OPENAI_PIXEL_ID?: string; readonly VITE_OPENAI_PIXEL_DEBUG?: string;
  /* Magicline-IDs der Tarife GYM und SKILL je Laufzeit im Verkauf, "Angebot" oder "Angebot:Term" (src/config/offers.ts). GYM nur monatlich. */
  readonly VITE_BUNDLE_GYM_1M?: string;
  readonly VITE_BUNDLE_SKILL_1M?: string; readonly VITE_BUNDLE_SKILL_12M?: string;
  /* GYM 29 (Landingpage /gym29, src/lib/gym29Env.ts), "Angebot" oder "Angebot:Term". Leer = /gym29 leitet auf /mitgliedschaft. */
  readonly VITE_BUNDLE_GYM29_1M?: string;
}
interface ImportMeta { readonly env: ImportMetaEnv }
/** rate-bundle vom Build für /gym29 (vite.config.ts, scripts/snapshot-gym29.mjs), null ohne Stand. Nur src/lib/useGym29.ts liest ihn. */
declare const __GYM29_SNAPSHOT__: unknown;
/** Zeitpunkt dieses Stands (ISO), null ohne Stand */
declare const __GYM29_SNAPSHOT_AT__: unknown;
