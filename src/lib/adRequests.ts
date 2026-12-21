/* Netzwerk-Sperre für ein stummes Dokument (blockAdRequests, aufgerufen nur von silenceForReload in src/lib/adFree.ts). Verstummen ersetzt
   nur die eigenen Einstiege (fbq-Warteschlange, window.oaiq, gtag und dataLayer). Ein Ereignis, das ein geladenes fbevents.js schon
   übernommen hat und das noch auf dessen Konfiguration wartet, liegt im SDK und könnte mit der Adresse der werbefreien Seite noch rausgehen,
   ebenso, was das OpenAI-SDK und gtag.js intern noch vorhaben. Deshalb verwirft das Dokument ab dem Verstummen jede Anfrage an einen
   Werbe-Endpunkt (isAdUrl), die über navigator.sendBeacon, fetch, XMLHttpRequest, die Eigenschaft src von img, script und iframe,
   setAttribute("src") an diesen Elementen oder submit und requestSubmit eines Formulars läuft. Alles andere geht unverändert durch (eigene
   Seite, /api, Netlify Forms, Stripe, Magicline, Google Kalender, mywellness, Schriften).
   Grenzen: Das gilt nur für Aufrufe über diese globalen Funktionen und Element-Eigenschaften dieses Fensters ab dem Verstummen. Eine
   Referenz, die sich ein SDK vorher genommen hat (etwa ein gebundenes sendBeacon oder eine schon geöffnete XMLHttpRequest), und andere Wege
   (srcset, link, CSS, setAttributeNS, die Funktionen eines eigenen iframe) erreicht die Sperre nicht. Das Neuladen beendet das Dokument
   ohnehin. Ohne Speicher (kein Neuladen) bleibt sie bis zum nächsten Laden.
   Test: npm run test:werbefrei. */

/* Werbe-Endpunkte: Meta, Google Ads und OpenAI, je mit Subdomains. google.<tld> nur mit den Pfaden der Messung, sonst wären Google Kalender
   (calendar.google.com) und Links zu Google Maps gesperrt. Jeder Werbe-Host der CSP in netlify.toml muss hier zählen, der Test prüft das. */
const AD_HOSTS = ["facebook.com", "facebook.net", "doubleclick.net", "googleadservices.com", "googlesyndication.com", "googletagmanager.com", "google-analytics.com", "analytics.google.com", "openai.com"];
const GOOGLE_HOST = /(^|\.)google\.[a-z]{2,3}(\.[a-z]{2})?$/;
const GOOGLE_AD_PATH = /^\/(pagead|ccm|rmkt|ads)\//i;
const SRC_TAGS = new Set(["img", "script", "iframe"]);

/* Adresse aus string, URL oder Request (fetch) */
function urlText(input: unknown): string {
  if (typeof input === "string") return input;
  const url = input && typeof input === "object" ? (input as { url?: unknown }).url : undefined;
  return typeof url === "string" ? url : String(input);
}
/** Anfrage an einen Werbe-Endpunkt? Relative Adressen gelten zur aktuellen Seite. Was sich nicht lesen lässt, gilt nicht als Werbung. */
export function isAdUrl(input: unknown): boolean {
  let u: URL;
  try { u = new URL(urlText(input), typeof window !== "undefined" ? window.location.href : undefined); } catch { return false; }
  const h = u.hostname.toLowerCase().replace(/\.$/, "");
  if (AD_HOSTS.some(d => h === d || h.endsWith("." + d))) return true;
  return GOOGLE_HOST.test(h) && GOOGLE_AD_PATH.test(u.pathname);
}

let blocking = false;
/** Ab jetzt verwirft dieses Dokument jede Anfrage an einen Werbe-Endpunkt (siehe oben). Nur für ein stummes Dokument, aufgerufen von
 *  silenceForReload in src/lib/adFree.ts, sonst nie. Einmal genügt, jeder Teil ist für sich abgesichert. Die Originale bekommen immer
 *  dieselben Argumente (arguments), sonst wäre etwa open(method, url) mit einem dritten undefined synchron. */
export function blockAdRequests() {
  if (blocking || typeof window === "undefined") return;
  blocking = true;
  const w = window;
  /* sendBeacon: angenommen (true), aber nicht gesendet */
  try {
    const p = w.Navigator?.prototype, send = p?.sendBeacon;
    if (p && typeof send === "function") p.sendBeacon = function (this: Navigator, url: string | URL) { return isAdUrl(url) ? true : Reflect.apply(send, this, arguments); };
  } catch { /* dann ohne */ }
  /* fetch: leere Antwort 204, ohne Anfrage */
  try {
    const f = w.fetch;
    if (typeof f === "function") w.fetch = function (this: unknown, input: RequestInfo | URL) {
      return isAdUrl(input) ? Promise.resolve(new Response(null, { status: 204 })) : Reflect.apply(f, this, arguments);
    } as typeof fetch;
  } catch { /* dann ohne */ }
  /* XMLHttpRequest: open merkt sich ein Werbe-Ziel, send tut dann nichts. Ein neues open am selben Objekt gilt für sein eigenes Ziel. */
  try {
    const p = w.XMLHttpRequest?.prototype, open = p?.open, send = p?.send;
    if (p && typeof open === "function" && typeof send === "function") {
      const dropped = new WeakSet<object>();
      p.open = function (this: XMLHttpRequest, _method: string, url: string | URL) {
        if (isAdUrl(url)) dropped.add(this); else dropped.delete(this);
        return Reflect.apply(open, this, arguments);
      } as typeof open;
      p.send = function (this: XMLHttpRequest) { if (!dropped.has(this)) Reflect.apply(send, this, arguments); };
    }
  } catch { /* dann ohne */ }
  /* src von img, script und iframe: ein Werbe-Ziel wird nicht gesetzt, also auch nicht geladen */
  for (const C of [w.HTMLImageElement, w.HTMLScriptElement, w.HTMLIFrameElement]) {
    try {
      const p = C?.prototype, d = p ? Object.getOwnPropertyDescriptor(p, "src") : undefined, set = d?.set;
      if (p && d && set && d.configurable) Object.defineProperty(p, "src", { ...d, set(this: Element, v: unknown) { if (!isAdUrl(v)) set.call(this, v); } });
    } catch { /* dann ohne */ }
  }
  /* setAttribute("src", …) an denselben Elementen, der Name in jeder Schreibweise wie bei HTML-Attributen im Browser */
  try {
    const p = w.Element?.prototype, set = p?.setAttribute;
    if (p && typeof set === "function") p.setAttribute = function (this: Element, name: string, value: string) {
      if (String(name).toLowerCase() === "src" && SRC_TAGS.has(String(this.localName).toLowerCase()) && isAdUrl(value)) return;
      Reflect.apply(set, this, arguments);
    };
  } catch { /* dann ohne */ }
  /* Formulare mit Werbe-Ziel: submit und requestSubmit tun nichts. Ziel über den Getter des Prototyps (ein Feld namens action verdeckt
     form.action), bei requestSubmit mit Knopf und formaction dessen Ziel. */
  try {
    const p = w.HTMLFormElement?.prototype, action = p ? Object.getOwnPropertyDescriptor(p, "action")?.get : undefined;
    const target = (form: HTMLFormElement, by?: unknown): string => {
      const b = by as HTMLButtonElement | null | undefined;
      try { if (b && typeof b.hasAttribute === "function" && b.hasAttribute("formaction")) return b.formAction; } catch { /* Formular zählt */ }
      return String(action ? action.call(form) : form.action);
    };
    for (const k of ["submit", "requestSubmit"] as const) {
      const orig = p?.[k];
      if (p && typeof orig === "function") p[k] = function (this: HTMLFormElement, by?: HTMLElement | null) {
        if (!isAdUrl(target(this, k === "requestSubmit" ? by : undefined))) Reflect.apply(orig, this, arguments);
      };
    }
  } catch { /* dann ohne */ }
}
