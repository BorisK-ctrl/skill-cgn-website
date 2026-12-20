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
  /* GYM 29 auf /gym29 (src/lib/gym29.ts), "Angebot" oder "Angebot:Term". Ohne Wert leitet /gym29 auf /mitgliedschaft. */
  readonly VITE_BUNDLE_GYM29_1M?: string;
  /* Stripe Payment Link Personal Training Einzeltermin (110 €), sonst src/lib/shop.ts PT_SINGLE_LINK_MANUAL */
  readonly VITE_STRIPE_LINK_PT_SINGLE?: string;
}
interface ImportMeta { readonly env: ImportMetaEnv }
