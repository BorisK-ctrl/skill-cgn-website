/* Ansicht halten und Stelle merken, für den Challenge-Hub (src/pages/ChallengeHub.tsx, src/components/ChallengeSteps.tsx). Der Hub zeigt
   Schritte, Plan und Ergebnis erst, wenn er den Zugang gelesen hat, danach kommen Welle, freie Termine, Plan und Ergebnis noch vom Server.
   Alles davon, das oberhalb der Stelle erscheint, schiebt sie nach unten. Und nach Neuladen, Zurück oder Vor stellt Chromium die alte
   Stelle schon im vorgerenderten Hub ohne diese Teile her, Scroll-Anchoring hielt dann den falschen Abschnitt fest (am Handy 2000 bis
   3000 px unter Schritt 3, im Abschnitt zur App). Der Hub merkt sich seine Stelle deshalb selbst, im Tab-Speicher je Eintrag des Verlaufs,
   und stellt sie her, sobald er den Zugang gelesen hat. */
import { keepRestoredView, restoresScroll, entryId } from "./urlSecrets";

/* Wie lange der Hub nach dem Sprung zu Schritt 3 oder nach dem Herstellen der Stelle dort bleibt, während darüber noch Inhalt lädt */
export const HOLD_MS = 8000;
/* So lange nach dem Beginn und nach dem Ende des Ladens zählt Scrollen ohne Eingabe als das des Browsers: Er stellt die alte Stelle nach
   Zurück oder Vor in der App her, und Safari stellt sie nach Neuladen, Zurück oder Vor beim Ende des Ladens noch einmal her, solange niemand
   selbst gescrollt hat. Höchstens MAX_GRACE_MS nach dem Beginn, auch wenn das Laden nie endet. */
export const GRACE_MS = 300;
export const MAX_GRACE_MS = 3000;
/* Stelle im Tab-Speicher (sessionStorage), als {id, top}: VIEW_KEY und die Kennung des Eintrags (entryId in src/lib/urlSecrets.ts). Nicht im Eintrag selbst:
   Ein replaceState beim Verlassen (pagehide) übernimmt Chromium nicht mehr in das nächste Dokument, und Safari sperrt replaceState nach 100
   Aufrufen in 30 Sekunden, dann auch für die Seitenwechsel von React Router. */
export const VIEW_KEY = "skill-view-";
/* So lange nach dem letzten Scrollen wird die Stelle gemerkt */
export const SAVE_MS = 250;
/* Stelle: Abschnitt (id, leer für root) und dessen Abstand zum Anfang der Ansicht */
export interface View { id: string; top: number }

/** Abstand zum Anfang der Ansicht, an den scrollIntoView ein Element setzt: scroll-margin-top des Elements und scroll-padding-top des
 *  html-Elements (src/styles/index.css, im Hub 96 und 80 px). Unlesbar zählt 0. */
function snapTop(el: Element): number {
  try {
    const m = parseFloat(getComputedStyle(el).scrollMarginTop), p = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop);
    return (Number.isFinite(m) ? m : 0) + (Number.isFinite(p) ? p : 0);
  } catch { return 0; }
}

/** Sofort um d Pixel scrollen, nie weich (scroll-behavior smooth am html-Element). Ältere Browser ohne "instant" werfen, dann kurz ohne
 *  weiches Scrollen am html-Element. */
function scrollNow(d: number): void {
  try { window.scrollBy({ top: d, left: 0, behavior: "instant" as ScrollBehavior }); return; } catch { /* ohne instant */ }
  try {
    const st = document.documentElement.style, before = st.scrollBehavior;
    st.scrollBehavior = "auto";
    void getComputedStyle(document.documentElement).scrollBehavior;
    window.scrollTo(0, window.scrollY + d);
    st.scrollBehavior = before;
  } catch { /* bleibt, wo es ist */ }
}

/* Tasten, mit denen jemand die Seite scrollt. In Feldern bewegen Pfeile, Leertaste, Pos1 und Ende nur die Einfügemarke, die Leertaste auf
   einem Knopf (Chips des Formulars) wählt aus, beides scrollt die Seite nicht. Tab nicht: Bleibt der Fokus in der Ansicht (von Chip zu
   Chip), scrollt nichts, und scrollt der Browser zum Fokus, beendet das Scrollen selbst das Halten. */
const SCROLL_KEYS = ["PageUp", "PageDown", "Home", "End", "ArrowUp", "ArrowDown", " ", "Spacebar"];
function scrollKey(e: KeyboardEvent): boolean {
  if (!SCROLL_KEYS.includes(e.key)) return false;
  const t = e.target as HTMLElement | null, tag = String(t && t.tagName ? t.tagName : "").toLowerCase();
  if ((t && t.isContentEditable) || tag === "input" || tag === "textarea" || tag === "select") return false;
  if ((e.key === " " || e.key === "Spacebar") && tag === "button") return false;
  return true;
}

/** Ansicht bei target halten, während sich darüber noch etwas ändert: target steht top Pixel unter dem Anfang der Ansicht, ohne top dort, wo
 *  scrollIntoView es hinsetzt. Gleich zu Beginn und nach jeder Größenänderung der Seite (ResizeObserver an body) rückt target sofort, nicht
 *  weich, dorthin. Schluss, sobald jemand selbst scrollt: Rad, Wischen um mehr als 10 px, Tasten zum Scrollen, mittlere Maustaste,
 *  Druck auf die Bildlaufleiste, und jedes Scrollen, das target in der Ansicht verschiebt, während es in der Seite an seiner Stelle bleibt
 *  (Bildlaufleiste ohne Ereignis, Suchen, Fokus auf ein Feld außerhalb der Ansicht, Ankerlink). Kein Schluss, wenn der Browser mitscrollt,
 *  weil sich die Seite darüber geändert hat (Scroll-Anchoring), oder wenn der ScrollManager in src/App.tsx noch einmal zum selben Ziel
 *  springt, dann rückt target nur zurück. Bis GRACE_MS nach dem Ende des Ladens (war es schon geladen, nach dem Beginn, höchstens
 *  MAX_GRACE_MS nach dem Beginn) zählt Scrollen ohne vorherige Eingabe als das des Browsers, der die alte Stelle herstellt, auch dann rückt
 *  target zurück. Tippen, Tippen in ein Feld und Tab beenden es nicht, so bleibt das Formular unter dem Finger, wenn die Termine darüber
 *  erscheinen. Spätestens nach ms ist Schluss. Ohne ResizeObserver tut es nichts. Rückgabe: aufräumen. */
export function holdInView(target: Element, ms: number, top?: number): () => void {
  if (typeof window === "undefined" || typeof ResizeObserver === "undefined") return () => {};
  const held = top ?? snapTop(target), t0 = Date.now();
  let on = true, timer = 0, input = false, lastY = NaN, lastDoc = NaN, touchY = NaN, loadedAt = document.readyState === "complete" ? t0 : 0;
  const onLoad = () => { loadedAt = Date.now(); };
  /* Scrollen ohne Eingabe bis GRACE_MS nach dem Ende des Ladens, war es schon geladen, nach dem Beginn: das des Browsers */
  const browserScroll = () => {
    if (input) return false;
    const now = Date.now();
    if (now - t0 >= MAX_GRACE_MS) return false;
    return !loadedAt || now - loadedAt < GRACE_MS;
  };
  /* target an seine Stelle in der Ansicht. Gemerkt: die Position der Seite danach und die von target in der Seite (ändert sich nur mit dem
     Layout, nie durch Scrollen) */
  const keep = () => {
    if (!on) return;
    try {
      const r = target.getBoundingClientRect().top;
      lastDoc = r + window.scrollY;
      if (Math.abs(r - held) > 1) scrollNow(r - held);
      lastY = window.scrollY;
    } catch { /* bleibt */ }
  };
  const onScroll = () => {
    if (!on) return;
    const y = window.scrollY;
    if (Math.abs(y - lastY) <= 1) return;
    let doc = lastDoc;
    try { doc = target.getBoundingClientRect().top + y; } catch { /* wie zuletzt */ }
    if (Math.abs(doc - lastDoc) > 1 || browserScroll()) keep();
    else stop();
  };
  const onTouchStart = (e: Event) => { input = true; const t = (e as TouchEvent).touches; touchY = t && t[0] ? t[0].clientY : NaN; };
  const onTouchMove = (e: Event) => { const t = (e as TouchEvent).touches; const y = t && t[0] ? t[0].clientY : NaN; if (!(Math.abs(y - touchY) <= 10)) stop(); };
  const onKey = (e: Event) => { input = true; if (scrollKey(e as KeyboardEvent)) stop(); };
  const onPress = (e: Event) => { input = true; const m = e as MouseEvent; if (m.button === 1 || m.target === document.documentElement) stop(); };
  const onWheel = () => stop();
  const inputs: [string, (e: Event) => void][] = [["wheel", onWheel], ["touchstart", onTouchStart], ["touchmove", onTouchMove], ["keydown", onKey], ["pointerdown", onPress], ["mousedown", onPress]];
  const opts: AddEventListenerOptions = { passive: true, capture: true };
  const ro = new ResizeObserver(keep);
  function stop() {
    if (!on) return;
    on = false;
    ro.disconnect();
    window.clearTimeout(timer);
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("load", onLoad);
    for (const [n, f] of inputs) window.removeEventListener(n, f, opts);
  }
  keep();
  window.addEventListener("scroll", onScroll, { passive: true });
  if (!loadedAt) window.addEventListener("load", onLoad);
  for (const [n, f] of inputs) window.addEventListener(n, f, opts);
  ro.observe(document.body || document.documentElement);
  timer = window.setTimeout(stop, ms);
  return stop;
}

/** Sofort nach oben, nie weich (ältere Browser ohne "instant" werfen, dann wie bisher) */
export function toTopNow(): void {
  try { window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior }); } catch { window.scrollTo(0, 0); }
}
/** Stelle in root: der letzte Abschnitt mit id (in der Reihenfolge der Seite), der spätestens auf halber Höhe der Ansicht beginnt, und sein
 *  Abstand zum Anfang der Ansicht. Ohne solchen Abschnitt root selbst (id leer). Nur Elemente mit Größe (nicht ausgeblendet) und feste ids
 *  aus Buchstaben, Ziffern und Bindestrich. */
export function viewAnchor(root: Element): View {
  const mid = window.innerHeight / 2;
  let v: View = { id: "", top: Math.round(root.getBoundingClientRect().top) || 0 };
  root.querySelectorAll("[id]").forEach(el => {
    if (!/^[a-z][a-z0-9-]*$/i.test(el.id)) return;
    const r = el.getBoundingClientRect();
    if (!r.width && !r.height) return;
    if (r.top <= mid) v = { id: el.id, top: Math.round(r.top) || 0 };
  });
  return v;
}

/* Hat seit dem Start des Bündels jemand selbst gescrollt, bevor der Hub seine Stelle herstellt? (watchUserScroll) */
const early = { scrolled: false, off: () => {} };
/* So lange höchstens achtet watchUserScroll auf Eingaben, falls der Hub nie seine Stelle herstellt (andere Seite) */
export const WATCH_MS = 20000;

/** Beim Start (src/main.tsx), vor dem Rendern, nur nach Neuladen, Zurück oder Vor (restoresScroll): merken, ob jemand selbst scrollt (Rad,
 *  Wischen, Tasten zum Scrollen, mittlere Maustaste, Bildlaufleiste), bevor der Hub seine Stelle herstellt. Chromium bricht sein eigenes
 *  Herstellen ab, sobald jemand scrollt, restoreView tut es dann auch. Bis zur ersten solchen Eingabe, bis restoreView entschieden hat,
 *  höchstens WATCH_MS. Wo die Seite beim Start steht, sagt nichts: Chromium stellt dort schon über ein Anker-Element im vorgerenderten Hub
 *  her, an einer anderen Position als der gemerkten (etwa im Abschnitt zur App), und setzt am Ende des Ladens noch einmal die alte Position.
 *  Grenze: Scrollen, bevor das Bündel läuft (langsames Netz), sieht es nicht, dann holt der Hub danach an die gemerkte Stelle. */
export function watchUserScroll(): void {
  if (typeof window === "undefined" || !restoresScroll()) return;
  let touchY = NaN, timer = 0;
  const opts: AddEventListenerOptions = { passive: true, capture: true };
  const off = () => { window.clearTimeout(timer); for (const [n, f] of evs) window.removeEventListener(n, f, opts); };
  const mark = () => { early.scrolled = true; off(); };
  const onPress = (e: Event) => { const m = e as MouseEvent; if (m.button === 1 || m.target === document.documentElement) mark(); };
  const evs: [string, (e: Event) => void][] = [
    ["wheel", mark],
    ["touchstart", (e) => { const t = (e as TouchEvent).touches; touchY = t && t[0] ? t[0].clientY : NaN; }],
    ["touchmove", (e) => { const t = (e as TouchEvent).touches; const y = t && t[0] ? t[0].clientY : NaN; if (!(Math.abs(y - touchY) <= 10)) mark(); }],
    ["keydown", (e) => { if (scrollKey(e as KeyboardEvent)) mark(); }],
    ["pointerdown", onPress], ["mousedown", onPress],
  ];
  for (const [n, f] of evs) window.addEventListener(n, f, opts);
  early.off = off;
  timer = window.setTimeout(off, WATCH_MS);
}

/* Gemerkte Stelle des aktuellen Eintrags aus dem Tab-Speicher, sonst null */
function readView(): View | null {
  const e = entryId();
  if (!e) return null;
  try {
    const v = JSON.parse(sessionStorage.getItem(VIEW_KEY + e) || "null") as Partial<View> | null;
    if (!v || typeof v !== "object" || typeof v.id !== "string" || !/^([a-z][a-z0-9-]*)?$/i.test(v.id)) return null;
    if (typeof v.top !== "number" || !Number.isFinite(v.top)) return null;
    return { id: v.id, top: v.top };
  } catch { return null; }
}

/** Stelle in root laufend im Tab-Speicher merken, je Eintrag des Verlaufs (VIEW_KEY und entryId), damit Neuladen, Zurück und Vor sie wieder
 *  herstellen (restoreView): SAVE_MS nach dem letzten Scrollen, bei jedem Tippen und jeder Taste (vor einem Link in der App) und sofort bei
 *  pagehide (Neuladen, Verlassen) und wenn der Tab in den Hintergrund geht. Nur solange die Adresse den Pfad von root zeigt (auch mit
 *  Sprungmarke, jeder Eintrag für sich), sonst landete die Stelle beim Eintrag der nächsten Seite. Die Kennung bekommt ein Eintrag gleich zu
 *  Beginn und nach jedem Ankerlink, Zurück oder Vor, nie erst beim Verlassen. Ohne Tab-Speicher nichts. Rückgabe: aufräumen. */
export function trackView(root: Element): () => void {
  if (typeof window === "undefined") return () => {};
  const path = window.location.pathname, last = new Map<string, string>();
  let t = 0;
  const name = () => { if (window.location.pathname === path) entryId(true); };
  const save = () => {
    window.clearTimeout(t); t = 0;
    try {
      if (window.location.pathname !== path) return;
      const e = entryId(true);
      if (!e) return;
      const s = JSON.stringify(viewAnchor(root));
      if (last.get(e) === s) return;
      sessionStorage.setItem(VIEW_KEY + e, s);
      last.set(e, s);
    } catch { /* ohne Tab-Speicher keine Stelle */ }
  };
  const later = () => { window.clearTimeout(t); t = window.setTimeout(save, SAVE_MS); };
  const hidden = () => { if (document.visibilityState === "hidden") save(); };
  /* Optionen als Objekt, auch beim Entfernen (Node nimmt ein bloßes true dort nicht als capture) */
  const cap: AddEventListenerOptions = { capture: true, passive: true };
  name();
  window.addEventListener("scroll", later, { passive: true });
  window.addEventListener("pointerdown", save, cap);
  window.addEventListener("keydown", save, cap);
  window.addEventListener("pagehide", save);
  window.addEventListener("hashchange", name);
  window.addEventListener("popstate", name);
  document.addEventListener("visibilitychange", hidden);
  return () => {
    window.clearTimeout(t);
    window.removeEventListener("scroll", later);
    window.removeEventListener("pointerdown", save, cap);
    window.removeEventListener("keydown", save, cap);
    window.removeEventListener("pagehide", save);
    window.removeEventListener("hashchange", name);
    window.removeEventListener("popstate", name);
    document.removeEventListener("visibilitychange", hidden);
  };
}

/** Nach Neuladen, Zurück oder Vor aus einem anderen Dokument (keepRestoredView in src/lib/urlSecrets.ts) die gemerkte Stelle herstellen und
 *  halten wie holdInView, höchstens ms lang. Nichts, wenn jemand seit dem Start schon selbst gescrollt hat (watchUserScroll), ohne gemerkte
 *  Stelle, ohne den Abschnitt in root und bei einem neuen Aufruf. Dann bleibt die Stelle des Browsers. Rückgabe: aufräumen. */
export function restoreView(root: Element, ms: number): () => void {
  if (typeof window === "undefined" || !keepRestoredView()) return () => {};
  early.off();
  if (early.scrolled) return () => {};
  const v = readView();
  if (!v) return () => {};
  const el = v.id ? document.getElementById(v.id) : root;
  if (!el || !root.contains(el)) return () => {};
  return holdInView(el, ms, v.top);
}

/** Erst die gemerkte Stelle herstellen (restoreView), dann die Stelle laufend merken (trackView). Erst aufrufen, wenn root seinen Inhalt
 *  zeigt (im Hub nach dem Lesen des Zugangs), sonst merkte trackView die Stelle des Browsers im vorgerenderten Hub, bevor restoreView sie
 *  gelesen hat. Rückgabe: aufräumen. */
export function keepView(root: Element, ms: number): () => void {
  const a = restoreView(root, ms), b = trackView(root);
  return () => { a(); b(); };
}
