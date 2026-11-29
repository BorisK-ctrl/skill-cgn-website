/// <reference types="vite/client" />
interface ImportMetaEnv { readonly VITE_GADS_ID?: string; readonly VITE_GADS_LABEL?: string; readonly VITE_BUNDLE_GYM?: string; readonly VITE_BUNDLE_SKILL?: string; readonly VITE_BUNDLE_PERFORMANCE?: string }
interface ImportMeta { readonly env: ImportMetaEnv }
