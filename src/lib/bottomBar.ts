/* Leisten unten (MobileContactBar, die Leisten auf /gym29 und /scan, der Cookie-Banner, der klebende Kaufknopf auf /shop): Was per Tab
   den Fokus bekommt, scrollt der Browser ganz über die Leiste, mit Fokusrahmen (DESIGN.md, Knöpfe). Jede Leiste gibt dafür useBottomBar()
   als ref. Die Höhe der höchsten Leiste samt ihrem Abstand zum unteren Rand plus Platz für den Fokusrahmen steht dann als --bottom-bar auf
   <html>, src/styles/index.css macht daraus scroll-padding-bottom.
   Die Höhe misst der Browser (ResizeObserver über die ganze Leiste samt Innenabstand, box: "border-box"), sie stimmt also auch, wenn ein
   Text in der Leiste umbricht, ein Preis länger wird oder sich am iPhone der Abstand zur Home-Leiste ändert (die Leisten tragen
   env(safe-area-inset-bottom) als Innenabstand, den misst die Standard-Box ohne Innenabstand nicht mit). Der Abstand zum unteren Rand
   (bottom, 0 bei den festen Leisten, 1rem beim Kaufknopf auf /shop) zählt mit. Eine ausgeblendete Leiste (md:hidden, lg:hidden) ist 0 hoch
   und zählt nicht. Eine weggeschobene Leiste (translate-y-full, invisible) zählt mit ihrer Höhe, dann ist der Platz größer als nötig. Ohne
   Leiste bleibt der Platz für den Fokusrahmen, so steht der Rahmen auch am unteren Bildschirmrand ganz im Bild. Bis das Skript läuft, gilt
   der Wert in index.css.
   Wächst eine Leiste, während der Fokus schon steht, scrollt der Browser nicht von selbst. Beispiel: Auf /shop bekommt der Kaufknopf nach
   der Auswahl einer Karte je nach Produkt unter etwa 400 px Breite eine zweite Zeile (Einzelstunde bis 399 px, 5 Pass bis 333 px) und
   wächst von 64 auf 84 px. Dann rückt keepFocus das fokussierte Element wieder über die Leiste, nur solange sein Fokusrahmen zu sehen ist
   (:focus-visible). Nach bloßem Tippen oder Klicken auf Karten und Knöpfe bleibt die Seite stehen, Textfelder zeigen den Rahmen auch nach
   Tippen und rücken mit. Eine Grenze bleibt. Wer eine Karte mit der Maus anklickt und dann die Leertaste drückt, sieht den Rahmen, die Seite
   rückt aber nicht. Stand die Karte vorher ganz über dem Kaufknopf, liegt der Rahmen danach bis 26 px darunter, war sie schon zum Teil
   verdeckt, mehr. */
import { useCallback, useRef } from "react";
import { scrollMotion } from "@/lib/motion";

/** Fokusrahmen 3 px mit 3 px Abstand (:focus-visible in src/styles/index.css), dazu 8 px Luft. Derselbe Wert steht als Ersatz in index.css. */
const FOCUS_ROOM = 14;
const bars = new Set<HTMLElement>();
let observer: ResizeObserver | null = null;
/** Zuletzt gemessene Höhe samt Abstand, daran sieht update(), ob eine Leiste gewachsen ist. */
let last = 0;
let frame = 0;

/** Abstand der Leiste zum unteren Rand des Bildschirms (bottom), 0 bei bottom-0. */
const gap = (b: HTMLElement) => parseFloat(getComputedStyle(b).bottom) || 0;

/** Fokus per Tastatur. Browser ohne :focus-visible werfen hier einen Fehler, dann gilt nein und die Seite scrollt nie von selbst. */
const keyboardFocus = (el: Element) => { try { return el.matches(":focus-visible"); } catch { return false; } };

/** Nach dem Wachsen einer Leiste, im nächsten Bild (Umbruch und neue Höhe stehen dann fest): Liegt das fokussierte Element jetzt ganz oder
    teilweise im Platz der Leisten, scrollt die Seite es knapp darüber. block "nearest" nutzt dabei das neue scroll-padding-bottom. Ein
    Element in einer Leiste selbst bleibt, wo es ist, ebenso eines, das ganz außerhalb des Bildschirms liegt. */
function keepFocus() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => {
    const el = document.activeElement;
    if (!(el instanceof HTMLElement) || !keyboardFocus(el) || [...bars].some(b => b.contains(el))) return;
    const r = el.getBoundingClientRect();
    if (r.top < innerHeight && r.bottom > innerHeight - last - FOCUS_ROOM) el.scrollIntoView({ block: "nearest", behavior: scrollMotion() });
  });
}

function update() {
  const root = document.documentElement;
  if (!bars.size) { root.style.removeProperty("--bottom-bar"); last = 0; return; }
  const h = Math.max(0, ...[...bars].map(b => b.offsetHeight && b.offsetHeight + gap(b)));
  root.style.setProperty("--bottom-bar", `${h + FOCUS_ROOM}px`);
  const grew = h > last;
  last = h;
  if (grew) keepFocus();
}

/** ref für eine Leiste unten. Zeigt die Seite die Leiste nicht mehr, nimmt React den ref zurück und die Leiste zählt nicht mehr. */
export function useBottomBar() {
  const current = useRef<HTMLElement | null>(null);
  return useCallback((el: HTMLElement | null) => {
    if (current.current) { bars.delete(current.current); observer?.unobserve(current.current); }
    current.current = el;
    if (el) {
      bars.add(el);
      if (typeof ResizeObserver !== "undefined") (observer ??= new ResizeObserver(update)).observe(el, { box: "border-box" });
    }
    update();
  }, []);
}
