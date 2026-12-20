/* Erster Import in src/main.tsx: läuft vor allen anderen Modulen der App, vor Zustimmung, Meta-Pixel, Google-Tag und OpenAI-Pixel und vor
   dem Rendern. Nimmt Schlüssel und Codes aus der Seitenadresse (?resume= src/lib/resumeKey.ts, alles andere src/lib/urlSecrets.ts).
   Ein Aufruf im Rumpf von main.tsx käme zu spät: Importe laufen vor dem Rumpf. */
import { takeResumeFromUrl } from "./resumeKey.ts"; // mit Endung: Node-Test scripts/test-adresse.mjs lädt die Datei direkt
import { takeSecretsFromUrl } from "./urlSecrets.ts";

if (typeof window !== "undefined") {
  takeResumeFromUrl();
  takeSecretsFromUrl();
}
