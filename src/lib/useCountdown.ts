/* Countdown bis zum Ende eines Berliner Kalendertags (START 39 auf /start39, Auftrag Tarife 2027, D12). Gleiche Zeitbasis wie der
   Black-Week-Countdown (src/lib/blackweek.ts): Serverzeit aus dem Date-Header einer HEAD-Anfrage, die Gerätezeit nur als Ersatz, und die
   Vorschau mit ?datum= verschiebt die Uhr (src/lib/datum.ts). Erster Render ohne Wert (Prerender), danach jede Sekunde. */
import { useEffect, useState } from "react";
import { berlinToday, previewShiftMs } from "./datum";

/** Zeitpunkt (ms) von 23:59:59 Berliner Zeit am Tag iso (JJJJ-MM-TT), Winter- und Sommerzeit. */
export function berlinDayEnd(iso: string): number {
  for (const off of ["+01:00", "+02:00"]) {
    const ts = Date.parse(`${iso}T23:59:59${off}`);
    if (!Number.isNaN(ts) && berlinToday(new Date(ts)) === iso && berlinToday(new Date(ts + 1000)) !== iso) return ts;
  }
  return Date.parse(`${iso}T23:59:59+01:00`);
}

/** Millisekunden bis target nach Serverzeit, null bis nach dem Mount. */
export function useMsUntil(target: number, tickMs = 1000): number | null {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    let offset = 0, timer = 0, on = true;
    const tick = () => { if (on) setLeft(target - (Date.now() + offset + previewShiftMs())); };
    fetch("/", { method: "HEAD", cache: "no-store" })
      .then(r => { const d = Date.parse(r.headers.get("date") || ""); if (d) offset = d - Date.now(); })
      .catch(() => {})
      .finally(() => { tick(); timer = window.setInterval(tick, tickMs); });
    return () => { on = false; window.clearInterval(timer); };
  }, [target, tickMs]);
  return left;
}

/** Tage, Stunden, Minuten, Sekunden aus Millisekunden (nie negativ). */
export function splitMs(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor(s / 3600) % 24, m: Math.floor(s / 60) % 60, s: s % 60 };
}
