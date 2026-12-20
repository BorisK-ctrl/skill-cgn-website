/* Welle eines Teilnehmers der Six Week Challenge im Hub (src/config/challenge.ts WAVES). Mit persönlichem Zugang fragt der Hub den Server
   (/api/challenge/plan nennt die Welle des gespeicherten Käufers). Ohne Zugang gilt die nächste offene Welle. null = noch nicht bekannt
   (Vorrendern, Laden): dann zeigt die Seite keine Termine statt der falschen. */
import { useEffect, useState } from "react";
import { wave, currentWave, type Wave } from "@/config/challenge";

export function useChallengeWave(token: string | undefined): Wave | null {
  const [w, setW] = useState<Wave | null>(null);
  useEffect(() => {
    if (token === undefined) return;
    if (!token) { setW(currentWave()); return; }
    let off = false;
    fetch(`/api/challenge/plan?t=${encodeURIComponent(token)}`).then(r => (r.ok ? r.json() : Promise.reject())).then(d => { if (!off) setW(wave(d?.wave)); }).catch(() => { if (!off) setW(currentWave()); });
    return () => { off = true; };
  }, [token]);
  return w;
}
