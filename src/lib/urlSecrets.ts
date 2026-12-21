/* Geheime Werte in der Seitenadresse: Schlüssel und Codes aus Mails, Rückleitungen von Stripe, Vertrags- und Sitzungsnummern. src/lib/cleanAddress.ts
   (erster Import in src/main.tsx) nimmt sie beim Laden aus der Adresse, bevor Zustimmung, Meta-Pixel, Google-Tag oder OpenAI-Pixel starten und
   bevor React rendert. Sonst stünden sie in jeder Adresse, die ein Pixel von selbst mitschickt, und im Referrer der nächsten Seite.
   Die Seiten bekommen die Werte hier (linkValue), abgelegt je Seite im Arbeitsspeicher und im sessionStorage dieses Tabs wie der Schlüssel aus der
   Erinnerungsmail (src/lib/resumeKey.ts, ?resume= bleibt dort). Neuladen und Zurück zeigen die Seite wie vorher, ein Link aus der Mail öffnet auch
   in einem neuen Tab wie vorher (der neue Tab räumt selbst). Wer dieselbe Seite neu und ohne Code aufruft, sieht sie ohne Werte, wie vorher
   (nur /onboarding behält den Buchungslink für den ganzen Tab, wie bisher).
   Seitenwechsel in der App geben Werte mit handOver an die Zielseite weiter statt über die Adresse.
   Jeder Parameter, den die App aus einer Seitenadresse liest, steht unten als geheim oder harmlos. npm run test:adresse sucht alle Lesestellen
   in src und netlify und schlägt fehl, wenn einer in keiner Liste steht. Geheime Parameter liest nur dieses Modul (und src/lib/resumeKey.ts). */

/** Geheim: werden aus jeder Seitenadresse genommen. Geprüft an den Functions (Stand 9.12.2026). */
export const SECRET_PARAMS = {
  resume: "Schlüssel aus der Erinnerungsmail. GET /api/checkout-lead?token= liefert damit Name, E-Mail und Telefon (netlify/functions/checkout-lead.mts). Nimmt src/lib/resumeKey.ts aus der Adresse.",
  express: "Derselbe Schlüssel nach der Rückleitung von Stripe auf /danke. /api/stripe/express (complete) legt damit den Vertrag an, GET /api/checkout-lead?token=&status=1 nennt Vertrags- und Kundennummer. Schlüssel älterer Express-Abschlüsse (ohne expressV) öffnen nichts mehr (netlify/functions/lib/store.ts lockedKey).",
  stripe: "Stripe-Sitzung nach der Kartenzahlung (/danke). Kennung eines Kaufs, keine Function nimmt sie an.",
  session_id: "Stripe-Sitzung nach Gutschein, Shop, Black Month und Six Week Challenge. Kennung eines Kaufs, keine Function nimmt sie an. An Pixel nur pseudonym (src/lib/trackerId.ts).",
  vertrag: "Magicline-Vertragsnummer auf den Dankeseiten. Kennung einer Person. /api/onboarding/token prüft sie nur zusätzlich zum Schlüssel. An Pixel nur pseudonym.",
  t: "Persönlicher Buchungslink /onboarding, verschlüsselt Name, E-Mail und Telefon (lib/onboarding.ts signToken). /api/onboarding/slots nennt damit Vorname und Termin, /api/onboarding/book bucht.",
  code: "Gutscheincode (/einloesen, /weihnachten/danke). /api/gift/voucher liefert damit Namen und Widmung (eingelöst ohne), /api/gift/redeem löst ihn ein (netlify/functions/gift.mts).",
  gutschein: "Derselbe Gutscheincode auf /probetraining, aus der Mail nach dem Einlösen und der Antwort von /api/gift/redeem älterer Versionen (seit 9.12.2026 ohne Code). Die Seite liest ihn nicht.",
  payment_intent: "Hängt Stripe bei der Rückleitung nach 3-D Secure an (Express). Kennung der Zahlung.",
  payment_intent_client_secret: "Hängt Stripe ebenso an. Öffnet die Zahlung mit dem öffentlichen Stripe-Schlüssel.",
  setup_intent: "Wie payment_intent, wenn Stripe statt einer Zahlung ein Mandat bestätigt.",
  setup_intent_client_secret: "Wie payment_intent_client_secret.",
} as const;
export type SecretName = keyof typeof SECRET_PARAMS;

/** Harmlos: bleiben in der Adresse. */
export const HARMLESS_PARAMS = {
  offer: "Angebots- oder Tarifname (Dankeseiten, /checkout)",
  laufzeit: "Laufzeit im Tarif-Formular und auf /checkout",
  p: "Produkt im Shop (/shop/danke)",
  datum: "Datum für Vorschauen, nur auf Vorschau-Adressen (src/lib/datum.ts, Edge Function datum-weiterleitungen)",
  test: "Vorschau des Gutscheinverkaufs (/weihnachten)",
  abbruch: "Zahlung abgebrochen (/weihnachten)",
  redirect_status: "Stripe: succeeded oder failed, ohne Kennung",
  utm_source: "Kampagne", utm_medium: "Kampagne", utm_campaign: "Kampagne", utm_content: "Kampagne, auch Variante der Black-Month-Seite", utm_term: "Kampagne",
  gclid: "Klick-Kennung der Anzeige, für Google bestimmt", wbraid: "wie gclid", gbraid: "wie gclid", fbclid: "Klick-Kennung, für Meta bestimmt",
  msclkid: "Klick-Kennung Microsoft", ttclid: "Klick-Kennung TikTok", oppref: "Klick-Kennung einer ChatGPT-Anzeige, für OpenAI bestimmt (src/lib/oaiq.ts)",
} as const;

/** Codes im Pfad: geheim. Die Adresse wechselt auf die Seite ohne Code, die Netlify ebenso ausliefert, der Code steht dann als "code" bereit. */
export const SECRET_PATHS = {
  "/gutschein/:code": "Gutscheincode wie ?code=, Seite /gutschein",
  "/s/:code": "Vorname und Mitgliedsnummer des Mitglieds, das den Startmonat verschenkt (src/lib/startmonat.ts). Seite /startmonat",
} as const;
export const HARMLESS_PATHS = { "/mitgliedschaft/:tarif": "Tarifname" } as const;
export const HARMLESS_HASHES = { formular: "Sprungmarke zum Formular", angaben: "Sprungmarke zu Schritt 3 im Challenge-Hub (src/components/ChallengeSteps.tsx)" } as const;

/** Parameter, die Functions annehmen (keine Seitenadressen). Geheim heißt: Zugang zu Daten oder Handlung einer Person. */
export const API_PARAMS = {
  token: { secret: true, why: "/api/checkout-lead: Angaben aus Schritt 1, Status mit Vertragsnummer" },
  status: { secret: false, why: "/api/checkout-lead: nur Status statt Angaben" },
  t: { secret: true, why: "/api/onboarding/slots und /api/cancel: Buchungslink bzw. Storno-Schlüssel" },
  id: { secret: true, why: "/api/cancel: Buchung, nur zusammen mit t" },
  code: { secret: true, why: "/api/gift/voucher: Namen und Widmung des Gutscheins" },
  email: { secret: true, why: "/api/ticket: E-Mail eines Ticketkäufers (Personenbezug, nur an den eigenen Server)" },
  d: { secret: false, why: "/api/termin.ics: signiert, nur Art und Zeit des Termins (lib/onboarding.ts signData)" },
  from: { secret: false, why: "/api/schedule: Datum" },
  days: { secret: false, why: "/api/schedule: Anzahl Tage" },
} as const;

/* Auch mit weiteren Abschnitten hinter dem Code (/s/<code>/x, abgeschnittene oder ergänzte Links) und in jeder Schreibweise (/S/<code>, der
   Router unterscheidet sie nicht): Sonst bliebe der Code in der Adresse einer Fehlerseite, die ein Pixel mitschickt. */
const PATH_RULES: { re: RegExp; to: string; title?: string }[] = [
  { re: /^\/gutschein\/+([^/]+)(?:\/.*)?$/i, to: "/gutschein" },
  /* Titel wie in src/routes.ts für /startmonat. Die Edge Function startmonat-vorschau setzt Namen in Titel und Vorschau-Angaben (für WhatsApp
     und Co.), im Browser kommen sie hier wieder heraus, bevor ein Pixel den Titel lesen kann. */
  { re: /^\/s\/+([^/]+)(?:\/.*)?$/i, to: "/startmonat", title: "Dein Startmonat bei SKILL CGN" },
];
const NAMED_META = ['meta[name="description"]', 'meta[property="og:title"]', 'meta[property="og:description"]', 'meta[property="og:url"]', 'meta[property="og:image:alt"]'];

const KEY = "skill-link";
const MAX_PAGES = 12;
const MAX_LEN = 2048;
type Values = Partial<Record<SecretName, string>>;
const norm = (p: string) => p.replace(/\/+$/, "") || "/";
/** Seite ohne Code im Pfad: /gutschein/ABC wird /gutschein, /s/name-12 wird /startmonat. code: der Teil aus dem Pfad, wie er dort steht. */
export function pagePath(pathname: string): { path: string; code?: string; title?: string } {
  const p = norm(pathname);
  for (const r of PATH_RULES) { const m = p.match(r.re); if (m) return { path: r.to, code: m[1], title: r.title }; }
  return { path: p };
}

/* Frühere Version: Buchungslink von /onboarding unter skill-onboarding-t im sessionStorage. Tabs von damals finden ihn noch. */
const LEGACY: Record<string, [SecretName, string]> = { "/onboarding": ["t", "skill-onboarding-t"] };
/* Seiten, deren Werte auch ein neuer Aufruf ohne Link im selben Tab weiter nutzt, wie bisher: /onboarding hielt den Buchungslink für den
   ganzen Tab (skill-onboarding-t), ein Aufruf von /onboarding danach zeigte weiter die persönliche Buchung. Ein neuer Link ersetzt ihn. */
const KEEP_ON_VISIT = new Set(["/onboarding"]);
function dropLegacy(path: string) {
  const l = LEGACY[path]; if (!l) return;
  try { sessionStorage.removeItem(l[1]); } catch { /* gesperrt */ }
}

let memo: Record<string, Values> = {};
function stored(): Record<string, Values> {
  try {
    const s = JSON.parse(sessionStorage.getItem(KEY) || "null");
    if (s && typeof s === "object" && !Array.isArray(s)) return s;
  } catch { /* gesperrt oder kaputt */ }
  return {};
}
/* Werte einer Seite festhalten (ersetzt die alten Werte dieser Seite). Im sessionStorage höchstens MAX_PAGES Seiten, die zuletzt gesetzte zuletzt. */
function remember(path: string, v: Values, persist: boolean) {
  memo[path] = v;
  dropLegacy(path);
  if (!persist) return;
  try {
    const all = stored(); delete all[path]; all[path] = v;
    const keys = Object.keys(all); for (const k of keys.slice(0, Math.max(0, keys.length - MAX_PAGES))) delete all[k];
    sessionStorage.setItem(KEY, JSON.stringify(all));
  } catch { /* gesperrt oder voll: gilt bis zum nächsten Laden (Arbeitsspeicher) */ }
}
function forget(path: string) {
  delete memo[path];
  dropLegacy(path);
  try { const all = stored(); if (path in all) { delete all[path]; sessionStorage.setItem(KEY, JSON.stringify(all)); } } catch { /* gesperrt */ }
}
/* Art des Ladens: "navigate" (Link oder Adresse neu), "reload", "back_forward". Unbekannt: wie Neuladen, also nichts vergessen. Auch für die
   Übergabe der Quelle beim Neuladen für eine werbefreie Seite (src/lib/events.ts). */
export function navType(): string {
  try { const e = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined; return e?.type || ""; } catch { return ""; }
}

/** Beim Laden der Seite, vor allem anderen (src/lib/cleanAddress.ts): geheime Parameter und Codes im Pfad aus der Adresse nehmen und für diese
 *  Seite merken. ?resume= bleibt src/lib/resumeKey.ts. Steht nichts Geheimes in der Adresse und ist es ein neuer Aufruf (kein Neuladen, kein
 *  Zurück), gelten die gemerkten Werte dieser Seite nicht mehr (außer KEEP_ON_VISIT). Ist die Adresse nicht änderbar, gelten die Werte nur bis zum nächsten Laden,
 *  und addressClean() bleibt false: Dann laden Meta-Pixel, Google-Tag und OpenAI-Pixel auf dieser Seite nicht. */
export function takeSecretsFromUrl(): void {
  let u: URL;
  try { u = new URL(window.location.href); } catch { return; }
  const { path, code, title } = pagePath(u.pathname);
  const v: Values = {};
  let changed = code !== undefined;
  if (code && code.length <= MAX_LEN) v.code = code;
  for (const name of Object.keys(SECRET_PARAMS) as SecretName[]) {
    if (name === "resume" || !u.searchParams.has(name)) continue;
    const val = u.searchParams.get(name) || "";
    u.searchParams.delete(name); changed = true;
    if (val && val.length <= MAX_LEN && v[name] === undefined) v[name] = val;
  }
  if (!changed) { if (navType() === "navigate" && !KEEP_ON_VISIT.has(path)) forget(path); return; }
  if (title && typeof document !== "undefined") {
    document.title = title;
    for (const sel of NAMED_META) document.head?.querySelector(sel)?.remove();
  }
  let replaced = false;
  try { window.history.replaceState(window.history.state, "", (code !== undefined ? path : u.pathname) + u.search + u.hash); replaced = true; } catch { /* nicht änderbar */ }
  remember(path, v, replaced);
}

/** Wert aus dem Link dieser Seite (oder von handOver), sonst "". Liest nur, wer ihn vorher selbst aus der Adresse gelesen hat. */
export function linkValue(name: SecretName, pathname?: string): string {
  if (typeof window === "undefined") return "";
  const path = pagePath(pathname ?? window.location.pathname).path;
  const v = memo[path] ?? stored()[path];
  if (v && typeof v === "object") return typeof v[name] === "string" ? String(v[name]) : "";
  const l = LEGACY[path];
  if (l && l[0] === name) { try { return sessionStorage.getItem(l[1]) || ""; } catch { /* gesperrt */ } }
  return "";
}

/** Seitenwechsel in der App: Werte für die Zielseite ablegen, dann ohne sie navigieren (navigate(path)). */
export function handOver(pathname: string, v: Values): void {
  if (typeof window === "undefined") return;
  remember(pagePath(pathname).path, v, true);
}

/** Seite ganz neu laden, als "reload" (werbefreie Seiten, src/lib/adFree.ts): mit to erst einen Eintrag im Verlauf anlegen, ohne to die
 *  aktuelle Adresse. Beim Neuladen vergisst takeSecretsFromUrl die Werte der Seite nicht, das tut nur ein neuer Aufruf. Werte aus handOver
 *  und aus einem früheren Link dieser Seite bleiben so wie beim Wechsel in der App. Steht im Ziel doch etwas Geheimes, nimmt die Räumung beim
 *  Laden es heraus, bevor ein Pixel startet.
 *  top: oben öffnen, für ein Ziel ohne Sprungmarke (das weiß der Aufrufer, src/lib/adFree.ts). Beim Neuladen stellt der Browser die
 *  Scroll-Position her, die das Dokument beim Verlassen hatte, nach pushState also die der alten Seite: /kuendigung öffnete sonst so weit
 *  unten, wie der Link im Footer stand. Deshalb nach pushState, damit nur der neue Eintrag oben beginnt, und vor dem Neuladen nach oben.
 *  Sofort statt weich (instantScroll unten), sonst steht beim Neuladen noch die alte Position. Ohne top behält das Neuladen die Position, die
 *  das Dokument im Moment des Aufrufs hat. Mit Sprungmarke springt die Seite danach selbst zum Ziel. Bei Zurück und Vor ruft
 *  src/lib/adFree.ts reloadAt erst nach dem nächsten Bild und einem Task nach popstate auf (afterRestore), wenn der Browser die Position des Eintrags hergestellt hat, sonst bliebe
 *  die der verlassenen Seite. Hat to eine Sprungmarke, steht im neuen Eintrag ein Merker (JUMP_MARK unten): Nur dieses eine Neuladen springt
 *  zur Sprungmarke, ein späteres Neuladen dieses Eintrags oder Zurück und Vor dorthin öffnen an der Stelle, an der man war (keepRestoredView).
 *  false: Ohne to warf das Neuladen, das Dokument bleibt (src/lib/adFree.ts nimmt dann roomForRestore zurück). */
export function reloadAt(to?: string, top = false): boolean {
  try {
    if (to !== undefined) window.history.pushState(to.includes("#") ? { [JUMP_MARK]: 1 } : null, "", to);
    if (top) {
      instantScroll();
      try { window.scrollTo(0, 0); } catch { /* dann ohne nach oben zu scrollen */ }
    }
    window.location.reload();
    return true;
  } catch {
    if (to === undefined) return false;
    window.location.assign(to);
    return true;
  }
}

/** Ab jetzt sofort statt weich scrollen (scroll-behavior smooth in src/styles/index.css), vor einem Neuladen. Den geänderten Stil gleich
 *  anwenden lassen (getComputedStyle), sonst scrollt Chromium noch weich, auch beim Herstellen der Position nach Zurück und Vor, und das
 *  Neuladen behielte eine Position mitten im Weg. */
export function instantScroll(): void {
  try {
    const root = document.documentElement;
    root.style.scrollBehavior = "auto";
    void getComputedStyle(root).scrollBehavior;
  } catch { /* dann weich */ }
}

/* Mindesthöhe für roomForRestore: die längste werbefreie Seite ist am Handy rund 12000 px hoch (Challenge-Hub, 21.12.2026) */
const ROOM = "100000px";
/* Werte am html-Element von vor dem Platz, einmal gemerkt, bis undoRoom sie zurückgibt. Ein zweites roomForRestore davor merkt sich so nie
   die Werte des Platzes als die alten. h null: die Mindesthöhe ist schon zurück (undoRoom mit keepAnchor), nur overflow-anchor steht noch aus. */
let beforeRoom: { h: string | null; a: string } | null = null;
/** Zurück und Vor auf eine werbefreie Seite, noch in popstate (src/lib/adFree.ts): Bis zum Neuladen zeigt das Dokument die verlassene Seite,
 *  und zwei Dinge verfälschten die Stelle des Eintrags, die das Neuladen behält. Ist die Seite kürzer als die Stelle, kürzt der Browser die
 *  Stelle auf ihr Ende. Und Chromium stellt sie nach dem Neuladen über ein Anker-Element her, das es sich im alten Dokument gemerkt hat
 *  (Scroll-Anchoring, über den Pfad des Elements). Das wäre ein Element der verlassenen Seite, und derselbe Pfad trifft auf der neuen ein
 *  anderes (am Handy öffnete /kuendigung so bei 1959 statt 958). Deshalb eine große Mindesthöhe und overflow-anchor none am html-Element.
 *  Das Layout gleich anwenden (scrollHeight lesen) ist Vorsicht für Browser, die die Stelle ohne neues Layout herstellen, Chromium braucht
 *  es nicht. Nie beim Link, nie beim Sicherheitsnetz in src/App.tsx und nie ohne Neuladen. Bleibt das Dokument trotzdem, nimmt undoRoom
 *  den Platz zurück, aber nur in drei Fällen: gleich, wenn location.reload wirft, zu Beginn jedes popstate in diesem Dokument, etwa
 *  wenn Vor oder ein zweites Zurück das ausstehende Neuladen abgebrochen hat (onAdFreePop in src/lib/adFree.ts), und bei navigateerror,
 *  wo der Browser die Navigation API hat, außer während eines eigenen reloadAt (guardAdFreeLinks in src/lib/adFree.ts, geprüft in
 *  Chromium, dort auch nach einem Stopp mit Esc oder Stopp-Knopf, dann nur die Mindesthöhe, siehe undoRoom). Ohne diese API bleibt der Platz nach einem Stopp bis zum nächsten
 *  Zurück oder Vor oder bis zum nächsten ganzen Laden, auch auf Seiten, die man danach in der App über Links öffnet. Rückgabe: undoRoom. */
export function roomForRestore(): () => void {
  try {
    const root = document.documentElement, st = root.style;
    if (!beforeRoom) beforeRoom = { h: st.minHeight || "", a: st.overflowAnchor || "" };
    else if (beforeRoom.h === null) beforeRoom.h = st.minHeight || "";
    st.minHeight = ROOM; st.overflowAnchor = "none";
    void root.scrollHeight;
  } catch { /* dann ohne Platz */ }
  return undoRoom;
}

/** Platz von roomForRestore zurücknehmen, mit genau den Werten von vorher. Ohne Platz tut es nichts. keepAnchor (navigateerror, etwa nach
 *  einem Stopp, src/lib/adFree.ts): nur die Mindesthöhe, overflow-anchor none bleibt bis zum nächsten undoRoom ohne keepAnchor (popstate)
 *  oder bis zum nächsten ganzen Laden. Das Dokument zeigt dann weiter die verlassene Seite unter der Adresse des werbefreien Eintrags. Mit
 *  Anker merkte sich Chromium wieder ein Element von ihr, und ein späteres Neuladen dieses Eintrags öffnete über dieses an falscher Stelle.
 *  Grenze: Ist die verlassene Seite kürzer als die Stelle des Eintrags, kürzt der Browser die Stelle ohne Mindesthöhe auf ihr Ende, und ein
 *  späteres Neuladen öffnet den Eintrag dort (am Rechner, 272 statt 1337 auf /kuendigung). Die Mindesthöhe zu behalten hieße nach dem Stopp
 *  eine leere Fläche statt der Seite, das wiegt schwerer. */
export function undoRoom(keepAnchor = false): void {
  if (!beforeRoom) return;
  try {
    const st = document.documentElement.style;
    if (beforeRoom.h !== null) { st.minHeight = beforeRoom.h; beforeRoom.h = null; }
    if (keepAnchor) return;
    st.overflowAnchor = beforeRoom.a; beforeRoom = null;
  } catch { /* bleibt */ }
}

/** Neuladen oder Zurück und Vor aus einem anderen Dokument: Dann stellt der Browser nach dem Laden die alte Scroll-Position her, und
 *  src/App.tsx springt beim ersten Anzeigen nicht nach oben. */
export function restoresScroll(): boolean { const t = navType(); return t === "reload" || t === "back_forward"; }

/* Merker im Eintrag (history.state), den reloadAt für einen Link mit Sprungmarke setzt (oben). Das neue Dokument liest ihn einmal und nimmt
   ihn gleich wieder heraus, die übrigen Werte des Eintrags (etwa die von React Router) bleiben. */
const JUMP_MARK = "skillHashJump";
let jumpMarked: boolean | null = null;
function takeJumpMark(): boolean {
  if (jumpMarked !== null) return jumpMarked;
  jumpMarked = false;
  try {
    const st = window.history.state as Record<string, unknown> | null;
    if (st && typeof st === "object" && st[JUMP_MARK]) {
      jumpMarked = true;
      const rest: Record<string, unknown> = { ...st };
      delete rest[JUMP_MARK];
      window.history.replaceState(rest, "");
    }
  } catch { /* ohne Merker */ }
  return jumpMarked;
}
/* Zeigt das Dokument noch die Seite, mit der es geladen wurde? Bis zum ersten Seitenwechsel in der App (leftFirstView) */
let firstView = true;
/** Soll die Ansicht beim Anzeigen dort bleiben, wo man zuletzt war? Ja, solange das Dokument die Seite zeigt, mit der es nach einem Neuladen
 *  oder Zurück und Vor aus einem anderen Dokument geladen wurde (restoresScroll): Dann springt src/App.tsx weder nach oben noch zur
 *  Sprungmarke, und src/components/ChallengeSteps.tsx hält sie nicht bei Schritt 3. Sonst öffnete etwa der Hub nach Neuladen oder Zurück
 *  immer bei Schritt 3, denn die Sprungmarke angaben entsteht erst nach dem Lesen des Zugangs, also nach dem Herstellen der Stelle. Die Stelle
 *  stellt der Browser her, im Hub die Seite selbst (restoreView in src/lib/holdView.ts). Ausnahme: das eine Neuladen, das reloadAt für einen
 *  Link mit Sprungmarke startet (Merker JUMP_MARK), dort soll die Seite zur Sprungmarke. Beim Vorrendern (ohne window) nie. */
export function keepRestoredView(): boolean {
  if (typeof window === "undefined" || !firstView || !restoresScroll()) return false;
  return !takeJumpMark();
}
/** Erster Seitenwechsel in der App (ScrollManager in src/App.tsx): Ab jetzt zeigt das Dokument eine andere Seite, keepRestoredView gilt nicht
 *  mehr, Sprungmarken springen wie gewohnt. */
export function leftFirstView(): void { firstView = false; }

/** Wert aus dem aktuellen Eintrag im Verlauf (history.state), sonst undefined. */
export function entryValue(key: string): unknown {
  try { const st = window.history.state as Record<string, unknown> | null; return st && typeof st === "object" ? st[key] : undefined; } catch { return undefined; }
}
/** Wert im aktuellen Eintrag ablegen (history.state), ohne die Adresse zu ändern und ohne die übrigen Werte (React Router, Sprungmarke), nur
 *  Werte ohne Persönliches. Ein Eintrag ohne Zustand (etwa nach einem Ankerlink) bekommt dazu idx null, wie React Router ihn ohne Zustand
 *  liest, sonst zählte der nächste Seitenwechsel von dort mit NaN statt 1. false: Verlauf gesperrt oder gedrosselt (Safari wirft nach 100
 *  Aufrufen in 30 Sekunden, auch für React Router, deshalb sparsam: entryId einmal je Eintrag). */
export function setEntryValue(key: string, value: unknown): boolean {
  try {
    const st = window.history.state as Record<string, unknown> | null;
    window.history.replaceState({ ...(st && typeof st === "object" ? st : { idx: null }), [key]: value }, "");
    return true;
  } catch { return false; }
}
/* Kennung des Eintrags im Verlauf, für Werte im Tab-Speicher, die zu genau diesem Eintrag gehören (die Stelle im Challenge-Hub,
   src/lib/holdView.ts). Ein Zufallswert, nie aus Persönlichem. */
const ENTRY_MARK = "skillEntry";
/** Kennung des aktuellen Eintrags, mit create beim ersten Mal vergeben (ein replaceState je Eintrag). Leer: keine Kennung oder Verlauf
 *  gesperrt. Neuladen, Zurück und Vor behalten sie, denn sie steht im Eintrag. */
export function entryId(create = false): string {
  const v = entryValue(ENTRY_MARK);
  if (typeof v === "string" && /^[a-z0-9]{6,40}$/.test(v)) return v;
  if (!create) return "";
  const id = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  return setEntryValue(ENTRY_MARK, id) ? id : "";
}

/** Beim Start (src/main.tsx): index.html beginnt mit scroll-behavior auto am html-Element. So stellt der Browser die alte Position beim
 *  Neuladen und bei Zurück oder Vor in einem Schritt her. Weich über mehrere Bilder brach das Nachladen der Schriften das oft ab, und die
 *  Seite stand oben. Eine Sekunde nach dem Laden gilt wieder das weiche Scrollen aus src/styles/index.css. */
export function smoothScrollAfterLoad(): void {
  if (typeof window === "undefined") return;
  const later = () => window.setTimeout(() => { try { document.documentElement.style.scrollBehavior = ""; } catch { /* bleibt sofort */ } }, 1000);
  if (document.readyState === "complete") later(); else window.addEventListener("load", later, { once: true });
}

/** Kann dieser Tab etwas für das nächste Dokument ablegen (sessionStorage beschreibbar)? Nur dann übersteht ein Neuladen die Werte aus Links
 *  und handOver, sonst stehen sie nur im Arbeitsspeicher (remember). src/lib/adFree.ts lädt für eine werbefreie Seite nur dann neu. */
export function sessionWritable(): boolean {
  try { const k = "skill-link-probe"; sessionStorage.setItem(k, "1"); sessionStorage.removeItem(k); return true; } catch { return false; }
}

/** Geheimer Wert, der noch in der Adresse steht, weil sie beim Laden nicht änderbar war, sonst "". */
export function stillInAddress(name: SecretName): string {
  try { return new URLSearchParams(window.location.search).get(name) || ""; } catch { return ""; }
}

/** Steht in der aktuellen Adresse nichts Geheimes mehr? Pixel und Google-Tag laden nur dann. */
export function addressClean(): boolean {
  try {
    const u = new URL(window.location.href);
    if (pagePath(u.pathname).code !== undefined) return false;
    return !(Object.keys(SECRET_PARAMS) as SecretName[]).some(n => u.searchParams.has(n));
  } catch { return true; }
}
