import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import fs from "fs";

/* GYM 29: rate-bundle vom Build (scripts/snapshot-gym29.mjs, Teil von npm run build), für Browser und Prerendering derselbe Stand, damit das
   vorgerenderte /gym29 den Preis fest im HTML hat und der erste Render gleich bleibt. Ohne Datei oder ohne Stand null (npm run dev). */
function gym29Snapshot(): unknown {
  try {
    const raw = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, ".cache/gym29-snapshot.json"), "utf8"));
    return Array.isArray(raw?.bundles) ? raw.bundles : null;
  } catch { return null; }
}

export default defineConfig(({ isSsrBuild }) => ({
  plugins: [react()],
  define: { __GYM29_SNAPSHOT__: JSON.stringify(gym29Snapshot()) },
  server: { proxy: { "/api": { target: "http://localhost:9999", changeOrigin: true } } },
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "./src") } },
  /* Räumung der Seitenadresse (src/lib/cleanAddress.ts) als eigener Teil, den die Startdatei als Erstes nach React lädt: Geteilte Teile wie
     das Meta-Pixel (src/lib/pixel.ts) laufen sonst vor dem Code der Startdatei. npm run test:adresse prüft die Reihenfolge im Build. */
  build: isSsrBuild ? {} : { rolldownOptions: { output: { codeSplitting: { groups: [{ name: "adresse", test: /[\\/]src[\\/]lib[\\/](cleanAddress|urlSecrets|resumeKey)\.ts$/ }] } } } },
}));
