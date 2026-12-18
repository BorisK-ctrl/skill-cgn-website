/* Sofortige Weiterleitung einer vorgerenderten Seite ohne Angebot, derzeit nur /gym29 ohne die Netlify-Variable VITE_BUNDLE_GYM29_1M beim
   Build (Auftrag Boris vom 15.12.2026, B-D5). scripts/prerender.mjs bindet die Datei nur dann ein, mit dem Ziel in data-ziel, und lässt die
   Seite leer: kein Zwischenbild, keine Startseite. Ohne JavaScript greift das meta refresh im noscript. Die Query (etwa UTM) geht mit.
   Ausnahme nur in Vorschauen (B-D3): lokal mit Testmodus (localStorage skill-testmodus = 1), deploy-preview-... und ...--....netlify.app, nie
   auf skill-studios.com, www.skill-studios.com oder stellular-lokum-05d42f.netlify.app, und nur mit ?vorschau=1 (im Tab gemerkt,
   ?vorschau=0 beendet es). Dann bleibt die Seite und zeigt den Platzhalter. Gleiche Regeln wie gym29Preview in src/lib/useGym29.ts. */
(function () {
  var script = document.currentScript;
  var ziel = (script && script.getAttribute("data-ziel")) || "/mitgliedschaft";
  try {
    var h = location.hostname.toLowerCase();
    var prod = h === "skill-studios.com" || h === "www.skill-studios.com" || h === "stellular-lokum-05d42f.netlify.app";
    var local = h === "localhost" || h === "127.0.0.1";
    var vorschauHost = !prod && (local || h.indexOf("deploy-preview-") === 0 || (/\.netlify\.app$/.test(h) && h.indexOf("--") >= 0));
    var test = false;
    try { test = local ? localStorage.getItem("skill-testmodus") === "1" : vorschauHost; } catch (e) { test = false; }
    var wert = new URLSearchParams(location.search).get("vorschau");
    var an = false;
    if (wert !== null) { an = wert === "1"; if (!an) { try { sessionStorage.removeItem("skill-gym29-vorschau"); } catch (e) { /* gesperrt */ } } }
    else { try { an = sessionStorage.getItem("skill-gym29-vorschau") === "1"; } catch (e) { an = false; } }
    if (vorschauHost && test && an) return;
  } catch (e) { /* im Zweifel weiterleiten */ }
  location.replace(ziel + location.search + location.hash);
})();
