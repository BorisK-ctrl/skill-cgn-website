/* Sprung zu einer Stelle derselben Seite (feste Leiste unten und Navbar auf /challenge springen zur Preiskarte #buchen-karte im
   Abschluss, dort steht der Kaufknopf im Bild). Weich scrollen nur ohne "Bewegung reduzieren". Danach bekommt das Ziel den Fokus (es hat
   tabindex -1), sonst eine Überschrift darin mit tabindex, damit Tastatur und Screenreader dort weitermachen. Den Abstand zur Navbar
   hält scroll-padding-top der Seite (src/styles/index.css). Gibt es das Ziel nicht, folgt der Browser dem Link wie gewohnt. */
export function jumpTo(id: string, e?: { preventDefault(): void }) {
  const el = document.getElementById(id);
  if (!el) return;
  e?.preventDefault();
  const reduce = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  (el.hasAttribute("tabindex") ? el : el.querySelector<HTMLElement>("h2[tabindex]"))?.focus({ preventScroll: true });
}
