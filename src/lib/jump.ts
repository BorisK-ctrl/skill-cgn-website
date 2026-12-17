/* Sprung zu einem Abschnitt derselben Seite (feste Leiste unten und Navbar auf /challenge springen zum Abschluss #buchen).
   Weich scrollen nur ohne "Bewegung reduzieren". Danach bekommt die Überschrift des Abschnitts den Fokus, damit Tastatur und Screenreader
   dort weitermachen. Gibt es den Abschnitt nicht, folgt der Browser dem Link wie gewohnt. */
export function jumpTo(id: string, e?: { preventDefault(): void }) {
  const el = document.getElementById(id);
  if (!el) return;
  e?.preventDefault();
  const reduce = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  el.querySelector<HTMLElement>("h2[tabindex]")?.focus({ preventScroll: true });
}
