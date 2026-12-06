/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_GADS_ID?: string; readonly VITE_GADS_LABEL?: string;
  /* OpenAI Measurement Pixel (ChatGPT Ads, src/lib/oaiq.ts). Leer = lädt nicht. DEBUG "1" nur zum Testen. */
  readonly VITE_OPENAI_PIXEL_ID?: string; readonly VITE_OPENAI_PIXEL_DEBUG?: string;
  /* Magicline-IDs der Tarife GYM, SKILL, PERFORMANCE je Laufzeit, "Angebot" oder "Angebot:Term" (src/config/offers.ts) */
  readonly VITE_BUNDLE_GYM_1M?: string; readonly VITE_BUNDLE_GYM_12M?: string;
  readonly VITE_BUNDLE_SKILL_1M?: string; readonly VITE_BUNDLE_SKILL_12M?: string;
  readonly VITE_BUNDLE_PERFORMANCE_1M?: string; readonly VITE_BUNDLE_PERFORMANCE_12M?: string;
}
interface ImportMeta { readonly env: ImportMetaEnv }
