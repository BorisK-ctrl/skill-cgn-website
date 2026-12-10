/* Schlüssel aus dem Link der Erinnerungsmail (?resume=…, netlify/functions/lib/notify.ts). Er öffnet die Angaben aus Schritt 1 des Kaufs
   (GET /api/checkout-lead), deshalb nimmt src/lib/cleanAddress.ts (erster Import in src/main.tsx) ihn beim Laden sofort aus der Adresse, bevor Google Ads, Meta Pixel oder das
   OpenAI-Pixel sie sehen. Abgelegt für diesen Tab im sessionStorage, zusammen mit der Seite aus dem Link, und nur dort gültig
   (src/lib/useResume.ts). Technisch notwendig für den Link, keine Werbe-Kennung. Sobald das Formular die Daten übernommen und in seinem
   eigenen Stand gespeichert hat (src/components/StartCheckout.tsx), wird er vergessen: Neuladen und Rückkehr ins Formular zeigen dann
   diesen Stand mit allen Änderungen seither. Ist der sessionStorage gesperrt, gilt er nur bis zum nächsten Laden der Seite
   (Arbeitsspeicher) und jede Rückkehr ins Formular holt die Daten noch einmal; die Adresse bleibt trotzdem ohne Schlüssel.
   Wer die Seite in einen anderen Browser gibt (etwa „In Safari öffnen“ aus der Mail-App), startet dort bei Schritt 1: Der Schlüssel steht
   nicht mehr in der Adresse und der sessionStorage gehört zum Tab. */
const KEY = "skill-resume";
export const RESUME_TOKEN = /^[a-z0-9]{16,48}$/;
const norm = (p: string) => p.replace(/\/+$/, "") || "/";
let memo: { t: string; p: string } | null = null;

/** Beim Laden der Seite, vor allem anderen: ?resume= aus der Adresse nehmen und für diese Seite merken. */
export function takeResumeFromUrl(): void {
  let u: URL;
  try { u = new URL(window.location.href); } catch { return; }
  if (!u.searchParams.has("resume")) return;
  const t = u.searchParams.get("resume") || "";
  u.searchParams.delete("resume");
  try { window.history.replaceState(window.history.state, "", u.pathname + u.search + u.hash); } catch { return; /* Adresse nicht änderbar: useResume liest ihn dort */ }
  if (!RESUME_TOKEN.test(t)) return;
  memo = { t, p: norm(u.pathname) };
  try { sessionStorage.setItem(KEY, JSON.stringify(memo)); } catch { /* gesperrt: nur Arbeitsspeicher */ }
}

/** Schlüssel für diese Seite oder "". */
export function resumeFor(pathname: string): string {
  const here = norm(pathname);
  if (memo && memo.p === here) return memo.t;
  try {
    const s = JSON.parse(sessionStorage.getItem(KEY) || "null");
    if (s && typeof s.t === "string" && s.p === here && RESUME_TOKEN.test(s.t)) return s.t;
  } catch { /* gesperrt oder kaputt */ }
  return "";
}

/** Daten im gespeicherten Stand des Formulars, Kauf abgeschlossen oder Link unbekannt: Schlüssel vergessen. */
export function forgetResume(): void {
  memo = null;
  try { sessionStorage.removeItem(KEY); } catch { /* gesperrt */ }
}

/** Eigenen Stand des Formulars speichern (save) und erst danach den Schlüssel vergessen, und nur wenn dieser Stand die Daten aus dem Link
    enthält (token === ref.current, src/components/StartCheckout.tsx). Wirft save (sessionStorage gesperrt oder voll), wirft auch diese
    Funktion und der Schlüssel bleibt: Die nächste Rückkehr ins Formular holt die Daten noch einmal. */
export function saveThenForget(save: () => void, token: string, ref: { current: string }): void {
  save();
  if (ref.current && token === ref.current) { ref.current = ""; forgetResume(); }
}

/** Schritt 1 selbst abgeschickt (src/components/StartCheckout.tsx): Ein noch offener Schlüssel für diese Seite, der nicht zum Token des
    Formulars gehört (etwa weil die erste Abfrage gescheitert ist), wird vergessen. Sonst ersetzt eine spätere Antwort die eigenen Eingaben. */
export function keepOwnEntry(pathname: string, token: string): void {
  const k = resumeFor(pathname);
  if (k && k !== token) forgetResume();
}

type Get = (url: string) => Promise<{ ok: boolean; status: number; json(): Promise<any> }>;
/** Angaben aus Schritt 1 für das Formular auf pathname holen (src/lib/useResume.ts). fromUrl: Schlüssel, der noch in der Adresse steht,
    weil src/lib/cleanAddress.ts sie nicht ändern konnte. Antwort 404 (Kauf abgeschlossen, Link unbekannt oder abgelaufen): Schlüssel vergessen. Andere
    Fehler: behalten, das nächste Öffnen des Formulars versucht es noch einmal. */
export async function loadResume(fromUrl: string, pathname: string, get: Get = (u) => fetch(u)): Promise<({ token: string } & Record<string, any>) | null> {
  const token = fromUrl || resumeFor(pathname);
  if (!RESUME_TOKEN.test(token)) return null;
  try {
    const r = await get(`/api/checkout-lead?token=${encodeURIComponent(token)}`);
    if (r.status === 404) { forgetResume(); return null; }
    if (!r.ok) return null;
    const j = await r.json();
    /* Inzwischen vergessen (Schritt 1 selbst abgeschickt, keepOwnEntry): die eigenen Eingaben gelten, die späte Antwort nicht */
    if (!fromUrl && resumeFor(pathname) !== token) return null;
    return j?.email ? { ...j, token } : null;
  } catch { return null; }
}
