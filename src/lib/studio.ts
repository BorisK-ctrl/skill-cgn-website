/*
 * Studio-Gerät: das iPad an der Theke, genauer jeder Browser, in dem /vor-ort schon einmal offen war (src/pages/VorOrt.tsx legt dafür
 * skill-pos-staff an, auch leer). Ein anderes Browser-Profil oder eine Home-Bildschirm-App hat eigenen Speicher und zählt als eigener Browser.
 * Nach dem Löschen der Website-Daten fehlt das Kennzeichen, bis /vor-ort wieder geöffnet wird. Dort kaufen und buchen nacheinander
 * verschiedene Kunden, eine dort gespeicherte Cookie-Zustimmung hat also nicht der jeweilige Kunde gegeben. Was auf so einem Gerät abgeschaltet
 * ist, steht bei den Aufrufern. Sie fragen das Kennzeichen nur nach einer Zustimmung ab: Ohne Zustimmung misst die Website ohnehin nicht mit
 * Cookies und liest dafür nichts aus dem Browser-Speicher (§ 25 TDDDG). Liest nur diesen einen Schlüssel, schreibt nichts.
 */
export const STUDIO_KEY = "skill-pos-staff";
export function studioDevice(): boolean {
  try { return typeof window !== "undefined" && window.localStorage.getItem(STUDIO_KEY) !== null; } catch { return false; }
}
