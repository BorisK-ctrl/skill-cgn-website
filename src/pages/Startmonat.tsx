/*
 * /s/<code>: Startmonat, das Weihnachtsgeschenk unserer Mitglieder an ihre Freunde (src/lib/startmonat.ts).
 * Der Freund kommt über den weitergeleiteten WhatsApp-Link, sieht "<Name> schenkt dir einen Monat bei SKILL" und bucht seinen Start selbst
 * im Kalender (ProbetrainingBooking mit referral: Vorname, Nachname, E-Mail, Handy, ohne PLZ und Urban-Sports-Frage).
 * Netlify schreibt /s/* auf die vorgerenderte /startmonat um (netlify.toml), die Edge Function startmonat-vorschau setzt die WhatsApp-Vorschau.
 * Im Browser nimmt src/lib/cleanAddress.ts den Code beim Laden aus dem Pfad (die Adresse heißt dann /startmonat) und setzt Titel und Vorschau
 * zurück: Name und Mitgliedsnummer gehen so weder mit der Adresse noch mit dem Seitentitel an Google, Meta oder OpenAI. Der Titel bleibt
 * deshalb auch hier ohne Namen. Der Name kommt erst nach dem Laden aus linkValue (src/lib/urlSecrets.ts), damit das vorgerenderte HTML
 * zum ersten Bild passt.
 */
import { useEffect, useRef, useState } from "react";
import { ArrowDown, MessageCircle } from "lucide-react";
import { usePageMeta } from "@/lib/meta";
import { WHATSAPP, GOOGLE_BOOKING } from "@/lib/magicline";
import { parseCode, giverNote, STARTMONAT, type Giver } from "@/lib/startmonat";
import { linkValue } from "@/lib/urlSecrets";
import ProbetrainingBooking from "@/components/ProbetrainingBooking";

const LOGO = "/img/logo-white.svg";
const CSS = `
.sm-tag{transform-box:view-box;transform-origin:262px 206px;animation:sm-swing 3.2s ease-in-out infinite alternate}
@keyframes sm-swing{from{transform:rotate(-7deg)}to{transform:rotate(7deg)}}
.sm-flake{animation:sm-fall 9s linear infinite}
@keyframes sm-fall{from{transform:translateY(-20px)}to{transform:translateY(520px)}}
@media (prefers-reduced-motion:reduce){.sm-tag,.sm-flake{animation:none}}`;

/* Schnee mit festem Zufall, damit Server und Browser dasselbe zeichnen */
const FLAKES = (() => { let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; return Array.from({ length: 30 }, () => ({ x: r() * 400, y: r() * 400 - 420, r: 1 + r() * 2.2, o: 0.35 + r() * 0.5, d: r() * 9 })); })();

function Gift({ name }: { name: string }) {
  const label = name ? `Von ${name}` : "Ein Monat";
  return (
    <svg viewBox="0 0 400 400" className="mx-auto w-full max-w-[440px]" role="img" aria-label={`Geschenk mit gelber Schleife, Anhänger: ${label}`}>
      <defs>
        <radialGradient id="sm-glow" cx="50%" cy="55%" r="50%"><stop offset="0" stopColor="#FBFF00" stopOpacity=".28" /><stop offset="1" stopColor="#FBFF00" stopOpacity="0" /></radialGradient>
        <pattern id="sm-paper" width="120" height="44" patternUnits="userSpaceOnUse" patternTransform="rotate(-18)">
          <rect width="120" height="44" fill="#1f272a" />
          <image href={LOGO} x="6" y="6" width="92" height="10" opacity=".22" />
          <image href={LOGO} x="-54" y="28" width="92" height="10" opacity=".22" />
          <image href={LOGO} x="66" y="28" width="92" height="10" opacity=".22" />
        </pattern>
      </defs>
      <circle cx="200" cy="230" r="190" fill="url(#sm-glow)" />
      <ellipse cx="200" cy="352" rx="150" ry="16" fill="#000" opacity=".55" />
      <rect x="78" y="180" width="244" height="168" fill="url(#sm-paper)" stroke="#45525a" strokeWidth="2" />
      <rect x="64" y="146" width="272" height="44" fill="url(#sm-paper)" />
      <rect x="64" y="146" width="272" height="6" fill="#56656b" />
      <rect x="183" y="146" width="34" height="202" fill="#FBFF00" />
      <rect x="183" y="146" width="10" height="202" fill="#fff" opacity=".35" />
      <rect x="78" y="244" width="244" height="26" fill="#FBFF00" />
      <path d="M200 146 C150 70 92 98 118 136 C132 156 176 150 200 146Z" fill="#FBFF00" />
      <path d="M200 146 C250 70 308 98 282 136 C268 156 224 150 200 146Z" fill="#e6ea00" />
      <path d="M200 146 C160 104 128 108 134 128" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="3" />
      <circle cx="200" cy="146" r="14" fill="#FBFF00" stroke="#c9cc00" strokeWidth="3" />
      <path d="M190 158 L172 214 L186 206 L194 220 Z M210 158 L228 214 L214 206 L206 220 Z" fill="#e6ea00" />
      <g className="sm-tag">
        <path d="M212 160 C226 190 246 196 262 206" fill="none" stroke="#FBFF00" strokeWidth="2.5" />
        <g transform="rotate(14 262 206)">
          <path d="M246 206 L278 206 L298 224 L298 304 L226 304 L226 224 Z" fill="#fff" stroke="#d9dcdd" strokeWidth="1.5" />
          <circle cx="262" cy="218" r="5" fill="#07090a" />
          <text x="262" y="246" textAnchor="middle" fill="#07090a" fontFamily="Space Grotesk, Arial, sans-serif" fontSize="11" fontWeight="500">Für dich</text>
          <text x="262" y="272" textAnchor="middle" fill="#07090a" fontFamily="Bebas Neue, Impact, sans-serif" fontSize="24" textLength={label.length > 8 ? 62 : undefined} lengthAdjust="spacingAndGlyphs">{label}</text>
          <rect x="244" y="286" width="36" height="4" fill="#FBFF00" />
        </g>
      </g>
      <g fill="#fff">{FLAKES.map((f, i) => <circle key={i} className="sm-flake" cx={f.x.toFixed(1)} cy={f.y.toFixed(1)} r={f.r.toFixed(1)} opacity={f.o.toFixed(2)} style={{ animationDelay: `-${f.d.toFixed(1)}s` }} />)}</g>
    </svg>
  );
}

export default function Startmonat() {
  const [giver, setGiver] = useState<Giver | null>(null);
  useEffect(() => { setGiver(parseCode(linkValue("code"))); }, []);
  const name = giver?.name || "";
  usePageMeta("Dein Startmonat bei SKILL CGN", "Ein Monat Training mit Coach, 3D-Körperscan und Plan nach Maß. Schon im Dezember zusammen starten.", "noindex,nofollow");
  const bookRef = useRef<HTMLElement>(null);
  const toBook = () => bookRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  const wa = `${WHATSAPP}?text=${encodeURIComponent(`Hi, ich möchte meinen Startmonat${name ? ` von ${name}` : ""} einlösen${giver ? `. Code ${giver.code}` : ""}.`)}`;

  return (
    <main className="campaign-page bg-[#07090a] text-white">
      <style>{CSS}</style>
      <section className="relative overflow-hidden border-t-4 border-[#FBFF00]" style={{ background: "radial-gradient(120% 80% at 75% 30%,#2a2a12 0%,#11140f 40%,#07090a 75%)" }}>
        <div className="mx-auto grid max-w-[1180px] items-center gap-6 px-5 py-10 md:grid-cols-2 md:px-10 md:py-16">
          <div>
            <img src={LOGO} alt="SKILL CGN" width={180} height={18} className="mb-7 h-5 w-auto" />
            <p className="text-lg text-[#FBFF00]">{name ? `Ein Geschenk von ${name}` : "Ein Geschenk für dich"}</p>
            <h1 className="campaign-display mt-2 text-[64px] uppercase leading-[0.9] sm:text-[88px] md:text-[112px]">Zu zweit fit <span className="text-[#FBFF00]">ins neue Jahr.</span></h1>
            <p className="mt-5 max-w-[34ch] text-lg leading-relaxed text-white/90 md:text-xl">{name ? `${name} schenkt dir einen Monat bei SKILL.` : "Dein Monat bei SKILL."} Schon im Dezember gemeinsam trainieren, vor Neujahr starten.</p>
            <button type="button" onClick={toBook} className="campaign-button mt-7 inline-flex min-h-14 items-center gap-3 bg-[#FBFF00] px-7 py-4 text-sm font-bold uppercase tracking-[0.14em] text-black hover:bg-white">Geschenk annehmen <ArrowDown className="h-5 w-5" /></button>
          </div>
          <Gift name={name} />
        </div>
      </section>

      <section className="mx-auto max-w-[1180px] px-5 py-12 md:px-10">
        <h2 className="campaign-display text-5xl uppercase leading-none md:text-6xl">Im <span className="text-[#FBFF00]">Geschenk</span></h2>
        <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
          {STARTMONAT.items.map(([t, s]) => <div key={t} className="border-t-[6px] border-[#FBFF00] bg-[#1b2224] px-4 py-5"><p className="campaign-display text-3xl uppercase leading-none md:text-4xl">{t}</p><p className="mt-1 text-sm text-white/75">{s}</p></div>)}
        </div>
      </section>

      <section ref={bookRef} id="buchen" className="mx-auto max-w-[760px] scroll-mt-4 px-5 pb-16 md:px-8">
        <h2 className="campaign-display text-5xl uppercase leading-none md:text-6xl">Wann <span className="text-[#FBFF00]">startest</span> du?</h2>
        <p className="mt-3 text-white/80">Wähl deinen Termin für Scan und Einweisung mit Coach. Ab dem Termin läuft dein Monat.</p>
        <ProbetrainingBooking referral={giver ? { code: giver.code, note: giverNote(giver) } : undefined}
          fallback={<a href={giver ? wa : GOOGLE_BOOKING} target="_blank" rel="noopener noreferrer" className="campaign-button mt-6 inline-flex min-h-14 items-center gap-3 bg-[#FBFF00] px-6 py-4 text-sm font-bold uppercase tracking-[0.14em] text-black"><MessageCircle className="h-5 w-5" /> Termin per WhatsApp</a>} />
        <p className="mt-8 text-sm text-white/60">Einlösen bis {STARTMONAT.until}. Einmal pro Person, für alle, die noch nicht bei SKILL trainieren. Fragen? <a href={wa} target="_blank" rel="noopener noreferrer" className="text-[#FBFF00] underline">WhatsApp</a></p>
      </section>
    </main>
  );
}
