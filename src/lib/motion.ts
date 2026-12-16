/** Bewegung reduzieren (prefers-reduced-motion): Sprünge per scrollIntoView oder scrollTo mit behavior "smooth" setzen sich über die
 *  CSS-Regel in src/styles/index.css hinweg und gleiten sonst auch dann. Deshalb fragen Seiten und Formulare hier nach. */
export const reducedMotion = (): boolean => {
  try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; }
};
/** "auto" (springt ohne Animation) bei reduzierter Bewegung, sonst "smooth" */
export const scrollMotion = (): ScrollBehavior => (reducedMotion() ? "auto" : "smooth");
