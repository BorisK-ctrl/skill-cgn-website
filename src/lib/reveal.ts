/*
 * Scroll-Einblendung (DESIGN.md, Bewegung): Ein Element mit dem Attribut data-reveal blendet einmal ein, 16 px von unten, sobald es ins Bild
 * kommt. Je Abschnitt höchstens ein Element, nie ein Formular und nie das LCP-Element.
 * Versteckt wird nur, was der IntersectionObserver beim ersten Blick außerhalb des Bildes sieht (data-reveal-state "wait"). Was beim Laden
 * sichtbar ist, bekommt "shown" und bewegt sich nie. Den Zustand setzt nur dieses Modul, React kennt das Attribut nicht und lässt es stehen.
 * Ohne JavaScript (vorgerendertes HTML), beim Drucken und bei prefers-reduced-motion bleibt alles sichtbar (src/styles/index.css), bei
 * reduzierter Bewegung startet dieses Modul gar nicht. Elemente, die später dazukommen (Seitenwechsel in der App, nachgeladene Abschnitte),
 * findet ein MutationObserver.
 */
import { reducedMotion } from "./motion";

const SELECTOR = "[data-reveal]";

export function startReveal(): void {
  if (typeof window === "undefined" || typeof document === "undefined" || !("IntersectionObserver" in window) || reducedMotion()) return;
  const watched = new WeakSet<Element>();
  const io = new IntersectionObserver(entries => {
    for (const e of entries) {
      const el = e.target as HTMLElement;
      if (!el.isConnected) { io.unobserve(el); continue; }
      const state = el.getAttribute("data-reveal-state");
      if (e.isIntersecting) {
        el.setAttribute("data-reveal-state", state === "wait" ? "in" : "shown");
        io.unobserve(el);
      } else if (!state) el.setAttribute("data-reveal-state", "wait");
    }
  });
  const watch = (el: Element) => { if (!watched.has(el)) { watched.add(el); io.observe(el); } };
  const scan = (root: Element | Document) => root.querySelectorAll(SELECTOR).forEach(watch);
  scan(document);
  new MutationObserver(records => {
    for (const r of records) r.addedNodes.forEach(n => {
      if (n.nodeType !== 1) return;
      const el = n as Element;
      if (el.matches(SELECTOR)) watch(el);
      scan(el);
    });
  }).observe(document.body, { childList: true, subtree: true });
}
