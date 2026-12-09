/*
 * /einloesen?code=…: Weihnachtsgutschein einlösen. Schritt 1 Code (aus dem QR-Link vorausgefüllt), Schritt 2 Widmung sehen und Daten eintragen,
 * Schritt 3 eingelöst: weiter zur Terminwahl für Scan und erste Class (/probetraining?gutschein=…). Prüfung und Mails: /api/gift/redeem.
 */
import { useEffect, useState } from "react";
import { ArrowRight, Calendar, MessageCircle } from "lucide-react";
import { usePageMeta } from "@/lib/meta";
import { WHATSAPP } from "@/lib/magicline";
import { GIFT_TIERS, normGiftCode } from "@/lib/weihnachten";
import { useGift } from "@/lib/useGift";
import { linkValue } from "@/lib/urlSecrets";
import GiftVoucherCard from "@/components/GiftVoucherCard";

const kicker = "campaign-mono text-[10px] uppercase tracking-[0.22em] text-[#FBFF00]";
const label = "campaign-mono mb-2 block text-[10px] uppercase tracking-[0.2em] text-white/60";

export default function Einloesen() {
  usePageMeta("Gutschein einlösen, SKILL CGN", "Weihnachtsgutschein von SKILL CGN einlösen und Termin für Scan und erste Class wählen.", "noindex,nofollow");
  const [input, setInput] = useState(""); const [code, setCode] = useState("");
  /* Code aus dem QR-Link, beim Laden aus der Adresse genommen (src/lib/urlSecrets.ts) */
  useEffect(() => { const c = linkValue("code"); setInput(c); setCode(normGiftCode(c)); }, []);
  const { gift, state, error } = useGift(code);
  const [f, setF] = useState({ firstName: "", lastName: "", email: "", phone: "" }); const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(""); const [done, setDone] = useState<{ next: string; title: string } | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  function check(e: React.FormEvent) { e.preventDefault(); const c = normGiftCode(input); setErr(c ? "" : "Der Code sieht so aus: SKILL-XXXX-XXXX."); setCode(c); }
  async function redeem(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    if (!consent) return setErr("Bitte AGB und Datenschutz bestätigen.");
    setBusy(true);
    try {
      const r = await fetch("/api/gift/redeem", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, ...f, consent }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(d.error || "Das hat nicht geklappt. Bitte noch einmal."); setBusy(false); return; }
      setDone({ next: d.next || "/probetraining", title: d.title || "" });
    } catch { setErr("Keine Verbindung. Bitte noch einmal."); }
    setBusy(false);
  }

  return (
    <main className="campaign-page min-h-screen bg-black text-white">
      <div className="mx-auto max-w-[760px] px-5 py-14 md:px-8 md:py-20">
        <p className={kicker}>Gutschein einlösen</p>
        {done ? <>
          <h1 className="campaign-display mt-4 text-6xl uppercase leading-[0.9] md:text-8xl">Du bist <span className="text-[#FBFF00]">drin.</span></h1>
          <p className="mt-5 text-lg text-white/85">Dein Gutschein {done.title} ist eingelöst. Jetzt wählst du den Termin für deinen 3D Körperscan, 30 Minuten vor deiner ersten Class. Die Bestätigung kommt per Mail.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href={done.next} className="campaign-button inline-flex min-h-14 items-center gap-3 bg-[#FBFF00] px-6 py-4 font-bold uppercase tracking-[0.14em] text-black hover:bg-white"><Calendar className="h-5 w-5" /> Termin wählen</a>
            <a href={`${WHATSAPP}?text=${encodeURIComponent(`Hi, ich habe gerade meinen Gutschein ${code} eingelöst. Wann passt der Scan?`)}`} target="_blank" rel="noopener noreferrer" className="campaign-button inline-flex min-h-14 items-center gap-3 border-2 border-white/30 px-6 py-4 font-bold uppercase tracking-[0.14em] hover:border-[#FBFF00] hover:text-[#FBFF00]"><MessageCircle className="h-5 w-5" /> Lieber per WhatsApp</a>
          </div>
          <p className="mt-6 text-sm text-white/60">Mitbringen: Sportkleidung und saubere Trainingsschuhe. Handtuch und Getränke bekommst du bei uns.</p>
        </> : !gift ? <>
          <h1 className="campaign-display mt-4 text-6xl uppercase leading-[0.9] md:text-8xl">Dein Geschenk wartet.</h1>
          <form onSubmit={check} className="mt-8 flex flex-col gap-3 sm:flex-row">
            <input className="campaign-field campaign-mono text-lg uppercase tracking-[0.1em]" value={input} onChange={e => setInput(e.target.value)} placeholder="SKILL-XXXX-XXXX" aria-label="Gutschein-Code" autoComplete="off" />
            <button type="submit" className="campaign-button inline-flex min-h-14 shrink-0 items-center justify-center gap-3 bg-[#FBFF00] px-6 font-bold uppercase tracking-[0.14em] text-black hover:bg-white">Prüfen <ArrowRight className="h-5 w-5" /></button>
          </form>
          {(err || state === "error") && <p role="alert" className="mt-4 border border-[#FBFF00] p-4 text-sm">{err || error}</p>}
          {state === "loading" && <p className="mt-4 text-sm text-white/60">Code wird geprüft.</p>}
        </> : gift.status === "redeemed" ? <>
          <h1 className="campaign-display mt-4 text-6xl uppercase leading-[0.9] md:text-8xl">Schon eingelöst.</h1>
          <p className="mt-5 text-lg text-white/80">Dieser Gutschein ist bereits eingelöst. Wenn das nicht stimmt, schreib uns kurz.</p>
          <a href={WHATSAPP} target="_blank" rel="noopener noreferrer" className="campaign-button mt-8 inline-flex min-h-14 items-center gap-3 border-2 border-white/30 px-6 py-4 font-bold uppercase tracking-[0.14em] hover:border-[#FBFF00]"><MessageCircle className="h-5 w-5" /> WhatsApp</a>
        </> : <>
          <h1 className="campaign-display mt-4 text-5xl uppercase leading-[0.9] md:text-7xl">Für dich, {gift.recipientName}.</h1>
          <div className="mt-8"><GiftVoucherCard v={gift} size="md" /></div>
          <p className="mt-6 text-white/80">Drin ist: {GIFT_TIERS[gift.tier].items.join(", ")}. Die Zeit startet mit deinem Scan.</p>
          <form onSubmit={redeem} className="mt-10 grid gap-5 md:grid-cols-2">
            <label><span className={label}>Vorname</span><input className="campaign-field" value={f.firstName} onChange={set("firstName")} autoComplete="given-name" required /></label>
            <label><span className={label}>Nachname</span><input className="campaign-field" value={f.lastName} onChange={set("lastName")} autoComplete="family-name" required /></label>
            <label><span className={label}>E-Mail</span><input type="email" className="campaign-field" value={f.email} onChange={set("email")} autoComplete="email" required /></label>
            <label><span className={label}>Handy</span><input type="tel" className="campaign-field" value={f.phone} onChange={set("phone")} autoComplete="tel" required /></label>
            <label className="flex items-start gap-3 text-sm text-white/80 md:col-span-2"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} className="mt-1 h-4 w-4 accent-[#FBFF00]" /><span>Ich akzeptiere die <a href="/agb" className="underline" target="_blank">AGB</a> und habe die <a href="/datenschutz" className="underline" target="_blank">Datenschutzerklärung</a> gelesen. SKILL CGN darf mich für meinen Start per Mail, Telefon und WhatsApp kontaktieren.</span></label>
            <button type="submit" disabled={busy} className="campaign-button inline-flex min-h-16 items-center justify-center gap-3 bg-[#FBFF00] px-8 py-4 font-bold uppercase tracking-[0.14em] text-black hover:bg-white disabled:opacity-50 md:col-span-2">{busy ? "Einen Moment" : "Jetzt einlösen"} <ArrowRight className="h-5 w-5" /></button>
          </form>
          {err && <p role="alert" className="mt-4 border border-[#FBFF00] p-4 text-sm">{err}</p>}
        </>}
      </div>
    </main>
  );
}
