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
   der Wert in index.css. */
import { useCallback, useRef } from "react";

/** Fokusrahmen 3 px mit 3 px Abstand (:focus-visible in src/styles/index.css), dazu 8 px Luft. Derselbe Wert steht als Ersatz in index.css. */
const FOCUS_ROOM = 14;
const bars = new Set<HTMLElement>();
let observer: ResizeObserver | null = null;

/** Abstand der Leiste zum unteren Rand des Bildschirms (bottom), 0 bei bottom-0. */
const gap = (b: HTMLElement) => parseFloat(getComputedStyle(b).bottom) || 0;

function update() {
  const root = document.documentElement;
  if (!bars.size) { root.style.removeProperty("--bottom-bar"); return; }
  const h = Math.max(0, ...[...bars].map(b => b.offsetHeight && b.offsetHeight + gap(b)));
  root.style.setProperty("--bottom-bar", `${h + FOCUS_ROOM}px`);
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
