import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
export default defineConfig(({ isSsrBuild }) => ({
  plugins: [react()],
  server: { proxy: { "/api": { target: "http://localhost:9999", changeOrigin: true } } },
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "./src") } },
  /* Räumung der Seitenadresse (src/lib/cleanAddress.ts) als eigener Teil, den die Startdatei als Erstes nach React lädt: Geteilte Teile wie
     das Meta-Pixel (src/lib/pixel.ts) laufen sonst vor dem Code der Startdatei. npm run test:adresse prüft die Reihenfolge im Build. */
  build: isSsrBuild ? {} : { rolldownOptions: { output: { codeSplitting: { groups: [{ name: "adresse", test: /[\\/]src[\\/]lib[\\/](cleanAddress|urlSecrets|resumeKey)\.ts$/ }] } } } },
}));
