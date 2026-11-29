/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_GADS_ID?: string; readonly VITE_GADS_LABEL?: string;
  /* Magicline-IDs der Tarife GYM, SKILL, PERFORMANCE je Laufzeit, "Angebot" oder "Angebot:Term" (src/config/offers.ts) */
  readonly VITE_BUNDLE_GYM_1M?: string; readonly VITE_BUNDLE_GYM_12M?: string;
  readonly VITE_BUNDLE_SKILL_1M?: string; readonly VITE_BUNDLE_SKILL_12M?: string;
  readonly VITE_BUNDLE_PERFORMANCE_1M?: string; readonly VITE_BUNDLE_PERFORMANCE_12M?: string;
  /* Stripe Payment Link Personal Training Einzeltermin (110 €), sonst src/lib/shop.ts PT_SINGLE_LINK_MANUAL */
  readonly VITE_STRIPE_LINK_PT_SINGLE?: string;
}
interface ImportMeta { readonly env: ImportMetaEnv }
