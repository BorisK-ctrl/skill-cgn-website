/** Ansicht bei target halten, während darüber watch noch wächst oder schrumpft (Challenge-Hub: Schritt 2 lädt die freien Termine nach, wenn
 *  die Seite schon bei Schritt 3 steht, src/components/ChallengeSteps.tsx). Gleich zu Beginn und nach jeder Größenänderung von watch rückt
 *  target sofort (nicht weich) an den Anfang der Ansicht. Schluss, sobald die Seite anders steht als zuletzt von hier gesetzt, also nach
 *  jedem Scrollen durch jemand anderen: Rad, Wischen, Tasten, Bildlaufleiste, Fokus auf ein Feld außerhalb der Ansicht, auch der Browser
 *  selbst. Ein Tippen oder Tippen in ein Feld ohne Scrollen beendet es nicht, so bleibt das Formular unter dem Finger, wenn die Termine
 *  darüber erscheinen. Spätestens nach ms ist Schluss. Ohne ResizeObserver tut es nichts. Rückgabe: aufräumen. */
export function holdInView(target: Element, watch: Element, ms: number): () => void {
  if (typeof window === "undefined" || typeof ResizeObserver === "undefined") return () => {};
  let on = true, at = NaN, timer = 0;
  const keep = () => {
    if (!on) return;
    try { target.scrollIntoView({ behavior: "instant" as ScrollBehavior }); } catch { /* bleibt, wo es ist */ }
    at = window.scrollY;
  };
  const ro = new ResizeObserver(keep);
  const onScroll = () => { if (on && Math.abs(window.scrollY - at) > 1) stop(); };
  const stop = () => {
    if (!on) return;
    on = false;
    ro.disconnect();
    window.clearTimeout(timer);
    window.removeEventListener("scroll", onScroll);
  };
  keep();
  window.addEventListener("scroll", onScroll, { passive: true });
  ro.observe(watch);
  timer = window.setTimeout(stop, ms);
  return stop;
}
