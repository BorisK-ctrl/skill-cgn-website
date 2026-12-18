/* Hub ohne persönlichen Zugang: Link noch einmal an die Kaufadresse schicken lassen (/api/challenge/link). Die Antwort verrät nicht,
   ob die Adresse gekauft hat. Ohne Server oder bei Fehler: WhatsApp. */
import { useState, type FormEvent } from "react";
import { Loader2, Mail, MessageCircle } from "lucide-react";
import { WHATSAPP } from "@/lib/magicline";

const wa = `${WHATSAPP}?text=${encodeURIComponent("Hallo SKILL Team, ich bin bei der Six Week Challenge dabei und finde meinen Link zum Hub nicht mehr.")}`;

export default function ChallengeLinkRequest() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "sent" | "error">("idle");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (state === "busy") return;
    setState("busy");
    try {
      const r = await fetch("/api/challenge/link", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: email.trim() }) });
      const d = await r.json().catch(() => null);
      setState(r.ok && d?.ok ? "sent" : "error");
    } catch { setState("error"); }
  };
  return (
    <div className="mb-10 border-l-4 border-[#FBFF00] bg-black p-5">
      <p className="campaign-mono text-[11px] uppercase tracking-[0.18em] text-[#FBFF00]">Schon dabei?</p>
      <h3 className="campaign-display mt-2 text-3xl uppercase">Link nicht zur Hand?</h3>
      {state === "sent" ? (
        <p className="mt-3 text-sm leading-relaxed text-white/85">Wenn diese Adresse bei uns gebucht hat, ist dein Link jetzt unterwegs. Schau in dein Postfach, auch im Spam. Nichts angekommen? <a href={wa} target="_blank" rel="noopener noreferrer" className="font-bold text-[#FBFF00] underline">Schreib uns</a>.</p>
      ) : (
        <form onSubmit={submit} className="mt-3">
          <p className="text-sm leading-relaxed text-white/85">Gib die E-Mail-Adresse von deinem Kauf ein. Wir schicken dir deinen persönlichen Zugang noch einmal.</p>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <input type="email" required autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="deine@mail.de" aria-label="E-Mail-Adresse von deinem Kauf" className="min-h-12 flex-1 border border-white/25 bg-[#2A3133] px-4 text-base text-white placeholder:text-white/40 focus:border-[#FBFF00] focus:outline-none" />
            <button type="submit" disabled={state === "busy"} className="inline-flex min-h-12 items-center justify-center gap-2 bg-[#FBFF00] px-5 text-sm font-black uppercase tracking-[0.12em] text-black disabled:opacity-60">{state === "busy" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />} Link senden</button>
          </div>
          {state === "error" && <p className="mt-3 text-sm text-white/85">Das hat gerade nicht geklappt. <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-bold text-[#FBFF00] underline"><MessageCircle className="h-4 w-4" /> Schreib uns</a>, wir schicken dir den Link.</p>}
        </form>
      )}
    </div>
  );
}
