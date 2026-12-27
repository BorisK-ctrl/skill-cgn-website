/* Hochkant-Video mit eingebrannten Untertiteln: startet stumm, sobald es fast im Bild ist, Ton per Knopf.
   Bei prefers-reduced-motion kein Autoplay, nur Poster mit Play-Knopf. Quelle per src + load(), sonst zeigt Safari kein Bild.
   Video ohne Tonspur (sound false): statt "Ton an" ein Knopf "Pause", und ein Tipp auf das Video ruft onCta. So führt auch ein im Bild
   gezeichneter Knopf ("START NOW") zum Formular.
   pending: Das Angebot lädt noch, dann steht nur der leere Rahmen in gleicher Größe da (kein Preis im Bild, den Magicline noch nicht bestätigt
   hat, und kein Sprung im Layout). */
import { useEffect, useRef, useState } from "react";
import { Pause, Play, Volume2, VolumeX } from "lucide-react";

export interface PromoVideoProps { src: string; poster: string; label: string; className?: string; width?: number; height?: number; sound?: boolean; pending?: boolean; onCta?: () => void; ctaLabel?: string }

export default function PromoVideo({ src, poster, label, className = "", width = 720, height = 1280, sound = true, pending = false, onCta, ctaLabel }: PromoVideoProps) {
  const ref = useRef<HTMLVideoElement>(null);
  const [on, setOn] = useState<string | undefined>(undefined);
  const [muted, setMuted] = useState(true);
  const [playing, setPlaying] = useState(false);
  /* Ohne Ton lösen sich zwei Knöpfe ab (Abspielen, Pause). Hatte der gedrückte den Fokus, bekommt ihn der nächste, sonst müsste man mit der
     Tastatur nach jedem Druck neu anfangen. */
  const toggleRef = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);
  const keepFocus = () => { refocus.current = !sound && !!toggleRef.current && document.activeElement === toggleRef.current; };
  useEffect(() => { if (refocus.current) { refocus.current = false; toggleRef.current?.focus({ preventScroll: true }); } }, [playing]);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { setOn(src); io.disconnect(); } }, { rootMargin: "300px" });
    io.observe(el); return () => io.disconnect();
  }, [src, pending]);
  useEffect(() => { const v = ref.current; if (!on || !v) return; v.load(); v.play().catch(() => {}); }, [on]);
  /* Nach einem Ladefehler (Funkloch) braucht das Video erst load(), play() allein bliebe für immer stehen */
  const start = () => { const v = ref.current; if (!v) return; if (!on) { setOn(src); return; } if (v.error) v.load(); v.play().catch(() => {}); };
  const toggleSound = () => {
    const v = ref.current; if (!v) return;
    const next = !muted; v.muted = next; setMuted(next);
    if (!next) { v.currentTime = 0; v.play().catch(() => {}); }
  };
  const corner = "absolute bottom-3 right-3 flex items-center gap-2 bg-black/80 px-3 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-white hover:text-primary";
  const ratio = { aspectRatio: `${width} / ${height}` };
  return (
    <div className={`relative border-2 border-primary bg-black ${className}`}>
      {pending ? <div className="w-full" style={ratio} aria-hidden="true" /> : <>
        <video ref={ref} data-steuerbar="" src={on} poster={poster} muted={muted} loop playsInline preload="none" aria-label={label} width={width} height={height} style={ratio}
          onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} className="block w-full object-cover" />
        {!playing && <button ref={toggleRef} type="button" onClick={() => { keepFocus(); start(); }} aria-label="Video abspielen" className="absolute inset-0 flex items-center justify-center"><span className="flex h-16 w-16 items-center justify-center bg-primary text-black"><Play className="h-7 w-7" /></span></button>}
        {playing && !sound && onCta && <button type="button" onClick={onCta} aria-label={ctaLabel || "Zum Formular"} className="absolute inset-0" />}
        {playing && (sound
          ? <button type="button" onClick={toggleSound} aria-label={muted ? "Ton an" : "Ton aus"} className={corner}>
              {muted ? <><VolumeX className="h-4 w-4" /> Ton an</> : <><Volume2 className="h-4 w-4" /> Ton aus</>}</button>
          : <button ref={toggleRef} type="button" onClick={() => { keepFocus(); ref.current?.pause(); }} aria-label="Pause, Video anhalten" className={corner}><Pause className="h-4 w-4" /> Pause</button>)}
      </>}
    </div>
  );
}
