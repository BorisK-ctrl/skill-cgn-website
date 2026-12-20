/*
 * /weihnachten: Weihnachtsgutschein SKILL CGN (Entscheidung Boris 2.12.2026). Gutschein 39 € (75 € seit 6.12. aus dem Verkauf), personalisiert mit Name, Widmung, Absender.
 * Live-Vorschau beim Tippen. Kauf über Stripe Checkout (/api/gift/checkout), Kauf-Event erst auf /weihnachten/danke.
 * Verkauf 7.12. bis 24.12.2026, 12 Uhr. Davor ist die Seite sichtbar, der Kaufknopf zeigt den Starttag. Danach: Aktion beendet.
 */
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Check, Gift, Mail, Printer, Store } from "lucide-react";
import { usePageMeta } from "@/lib/meta";
import { afterConsent, consent, track, trackOnce } from "@/lib/pixel";
import { studioDevice } from "@/lib/studio";
import { utmParams } from "@/lib/events";
import { berlinToday } from "@/lib/datum";
import { GIFT, GIFT_TIERS, GIFT_ON_SALE, cleanGiftText, giftSaleState, thekeOpen, type GiftTier } from "@/lib/weihnachten";
import GiftVoucherCard from "@/components/GiftVoucherCard";

const kicker = "campaign-mono text-[10px] uppercase tracking-[0.22em] text-[#FBFF00]";
const label = "campaign-mono mb-2 block text-[10px] uppercase tracking-[0.2em] text-white/60";
type Delivery = "self" | "recipient" | "theke";
const DELIVERY: { id: Delivery; title: string; text: string; icon: typeof Mail }[] = [
  { id: "self", title: "An mich", text: "Du bekommst den Gutschein sofort per Mail, zum Ausdrucken oder Weiterleiten.", icon: Printer },
  { id: "recipient", title: "Direkt verschicken", text: "Wir schicken ihn an den Beschenkten, sofort oder an einem Tag deiner Wahl um 8 Uhr.", icon: Mail },
  { id: "theke", title: "Karte an der Theke", text: "Gedruckt im Umschlag, ab dem nächsten Öffnungstag zum Abholen in der Herzogstraße. Bis 22.12. bestellen, dann liegt sie vor Heiligabend bereit.", icon: Store },
];
const FAQ = [
  ["Wie lange gilt der Gutschein?", `${GIFT.validity}. Am besten startet man bis ${GIFT.startRecommendedBy}, dann ist der Januar noch frisch.`],
  ["Wie wird er eingelöst?", "Code auf skill-studios.com/einloesen eingeben, Termin für den 3D Körperscan wählen, danach geht es in die erste Class. Weitere Kurse bucht man selbst in der App."],
  ["Ist das ein Abo?", "Nein. Der Gutschein endet von allein. Wer danach weitermachen will, bekommt am Ende ein Gespräch und ein Angebot, ohne Pflicht."],
  ["Für wen passt der Gutschein?", "Für alle, die SKILL kennenlernen wollen: 3 Kurse mit Coach und ein 3D Körperscan zum Start, für 39 €."],
  ["Kann ich auch im Studio kaufen?", "Ja, an der Theke in der Herzogstraße 16-20 kaufen wir ihn mit dir zusammen am iPad. Online geht es mit Karte, Apple Pay oder Google Pay."],
] as const;

export default function Weihnachten() {
  usePageMeta("Weihnachtsgutschein: Training verschenken in Köln, SKILL CGN", "Schenk Training bei SKILL CGN in Köln. Gutschein mit Namen und persönlicher Widmung, 39 € für 3 Kurse und Körperscan. Bis 24.12., 12 Uhr.", "index,follow");
  const [state, setState] = useState<"before" | "open" | "ended">("open");
  useEffect(() => { setState(new URLSearchParams(location.search).has("test") ? "open" : giftSaleState()); }, []);
  const [tier, setTier] = useState<GiftTier>(GIFT_ON_SALE[0]);
  const [recipientName, setRecipient] = useState("");
  const [fromName, setFrom] = useState("");
  const [dedication, setDedication] = useState("");
  const [delivery, setDelivery] = useState<Delivery>("self");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [sendDate, setSendDate] = useState("2026-12-24");
  const [theke, setTheke] = useState(true); useEffect(() => { setTheke(thekeOpen()); }, []);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(""); const [cancelled, setCancelled] = useState(false);
  useEffect(() => { setCancelled(new URLSearchParams(location.search).has("abbruch")); }, []);
  /* ViewContent nur mit Zustimmung, auch wenn sie erst auf dieser Seite oder in einem anderen Tab kommt (afterConsent). Nie nach einem Widerruf
     (track prüft die Zustimmung hier nicht selbst) und nie am Studio-iPad (src/lib/studio.ts, Kennzeichen erst nach der Zustimmung gelesen). */
  useEffect(() => afterConsent(() => { if (consent() !== "accepted" || studioDevice()) return; trackOnce("vc-weihnachten", "ViewContent", { content_name: GIFT.pixelName, content_category: "Gutschein", ...utmParams() }); }), []);
  const t = GIFT_TIERS[tier];
  const preview = useMemo(() => ({ tier, recipientName: cleanGiftText(recipientName, GIFT.nameMax), fromName: cleanGiftText(fromName, GIFT.nameMax), dedication: cleanGiftText(dedication, GIFT.dedicationMax) }), [tier, recipientName, fromName, dedication]);
  const today = berlinToday();

  async function buy(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    if (!preview.recipientName) return setErr("Für wen ist der Gutschein?");
    if (!preview.fromName) return setErr("Von wem ist der Gutschein?");
    if (delivery === "recipient" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(recipientEmail.trim())) return setErr("E-Mail-Adresse des Beschenkten prüfen.");
    setBusy(true);
    /* Nur mit Zustimmung, auch nach einem Widerruf im selben Tab. Studio-iPad (src/lib/studio.ts, Kennzeichen nur nach einer Zustimmung gelesen):
       kein Tracking, Kauf wie ohne Zustimmung. */
    const accepted = consent() === "accepted"; const studio = accepted && studioDevice();
    if (accepted && !studio) track("InitiateCheckout", { content_name: GIFT.pixelName, content_category: "Gutschein", value: t.price, currency: "EUR", ...utmParams() });
    const u = utmParams(); const utm = ["utm_source", "utm_medium", "utm_campaign", "utm_content"].map(k => u[k]).filter(Boolean).join("__");
    try {
      const r = await fetch("/api/gift/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...preview, delivery, recipientEmail: recipientEmail.trim(), sendDate: delivery === "recipient" && sendDate > today ? sendDate : "", utm, cookies: studio ? "denied" : consent(), studio: studio || undefined }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.url) { setErr(d.error || "Das hat nicht geklappt. Bitte noch einmal."); setBusy(false); return; }
      location.href = d.url;
    } catch { setErr("Keine Verbindung. Bitte noch einmal."); setBusy(false); }
  }

  if (state === "ended") return (
    <main className="campaign-page flex min-h-screen items-center bg-black text-white"><div className="mx-auto max-w-[760px] px-5 py-24 md:px-8">
      <p className={kicker}>Weihnachtsgutschein</p>
      <h1 className="campaign-display mt-4 text-6xl uppercase leading-[0.9] md:text-8xl">Der Verkauf ist vorbei.</h1>
      <p className="mt-6 text-lg text-white/80">Du hast einen Gutschein bekommen? Hier einlösen.</p>
      <a href="/einloesen" className="campaign-button mt-8 inline-flex min-h-14 items-center gap-3 bg-[#FBFF00] px-6 py-4 font-bold uppercase tracking-[0.14em] text-black hover:bg-white">Gutschein einlösen <ArrowRight className="h-5 w-5" /></a>
    </div></main>
  );

  return (
    <main className="campaign-page min-h-screen bg-black text-white">
      <section className="campaign-grid border-b border-white/10">
        <div className="mx-auto grid max-w-[1180px] gap-10 px-5 py-14 md:px-8 md:py-20 lg:grid-cols-[1fr_1.05fr] lg:items-center">
          <div>
            <p className={kicker}>Weihnachtsgutschein · bis 24.12., 12 Uhr</p>
            <h1 className="campaign-display mt-4 text-[64px] uppercase leading-[0.85] sm:text-[88px] md:text-[112px]">Training<br /><span className="text-[#FBFF00]">unter den Baum.</span></h1>
            <p className="mt-5 max-w-xl text-lg text-white/85">Ein Gutschein mit Namen und deiner Widmung. Der Beschenkte startet mit 3D Körperscan und Coach, dann geht es direkt in die erste Class.</p>
            <ul className="mt-6 space-y-2">
              {["Personalisiert mit Name und Widmung", "Per Mail, zum Wunschtermin oder an der Theke", "Kein Abo, endet von allein"].map(p => <li key={p} className="flex items-center gap-3 font-bold"><span className="flex h-6 w-6 shrink-0 items-center justify-center bg-[#FBFF00]"><Check className="h-4 w-4 text-black" /></span>{p}</li>)}
            </ul>
          </div>
          <div><GiftVoucherCard v={preview} size="lg" /><p className="mt-3 text-xs text-white/50">Live-Vorschau. Der Code entsteht nach der Zahlung.</p></div>
        </div>
      </section>

      <form onSubmit={buy} className="mx-auto max-w-[1180px] px-5 py-14 md:px-8 md:py-20">
        {cancelled && <p className="mb-8 border border-white/20 p-4 text-sm text-white/80">Die Zahlung wurde abgebrochen. Deine Angaben sind noch da, du kannst es einfach noch einmal versuchen.</p>}
        <p className={kicker}>1. Gutschein wählen</p>
        <div className={`mt-4 grid gap-4 ${GIFT_ON_SALE.length > 1 ? "md:grid-cols-2" : "max-w-xl"}`}>
          {GIFT_ON_SALE.map(id => { const x = GIFT_TIERS[id]; const on = tier === id; return (
            <button type="button" key={id} onClick={() => setTier(id)} aria-pressed={on} className={`campaign-button border-2 p-6 text-left ${on ? "border-[#FBFF00] bg-[#FBFF00]/5" : "border-white/15 hover:border-white/40"}`}>
              <p className="campaign-mono text-[10px] uppercase tracking-[0.2em] text-white/60">{x.short}</p>
              <p className="campaign-display mt-2 text-4xl uppercase leading-none">{x.title}</p>
              <p className="campaign-mono mt-2 text-2xl text-[#FBFF00]">{x.price} €</p>
              <ul className="mt-4 space-y-1.5 text-sm text-white/80">{x.items.map(i => <li key={i} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-[#FBFF00]" />{i}</li>)}</ul>
            </button>); })}
        </div>

        <p className={`${kicker} mt-12`}>2. Persönlich machen</p>
        <div className="mt-4 grid gap-5 md:grid-cols-2">
          <label><span className={label}>Für</span><input className="campaign-field" value={recipientName} onChange={e => setRecipient(e.target.value)} maxLength={GIFT.nameMax} placeholder="Vorname des Beschenkten" required /></label>
          <label><span className={label}>Von</span><input className="campaign-field" value={fromName} onChange={e => setFrom(e.target.value)} maxLength={GIFT.nameMax} placeholder="Dein Name" required /></label>
          <label className="md:col-span-2"><span className={label}>Widmung, freiwillig ({dedication.length}/{GIFT.dedicationMax})</span>
            <textarea className="campaign-field min-h-28" value={dedication} onChange={e => setDedication(e.target.value.slice(0, GIFT.dedicationMax))} placeholder="Für dein bestes Jahr. Ich trainier mit." /></label>
        </div>
        <p className="mt-2 text-xs text-white/50">Emojis lassen wir weg, die kann die Schrift auf dem Gutschein nicht.</p>

        <p className={`${kicker} mt-12`}>3. Zustellung</p>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {DELIVERY.filter(d => d.id !== "theke" || theke).map(d => { const on = delivery === d.id; const Icon = d.icon; return (
            <button type="button" key={d.id} onClick={() => setDelivery(d.id)} aria-pressed={on} className={`campaign-button border-2 p-5 text-left ${on ? "border-[#FBFF00] bg-[#FBFF00]/5" : "border-white/15 hover:border-white/40"}`}>
              <Icon className="h-5 w-5 text-[#FBFF00]" /><p className="mt-3 font-bold">{d.title}</p><p className="mt-1 text-sm text-white/70">{d.text}</p>
            </button>); })}
        </div>
        {delivery === "recipient" && <div className="mt-5 grid gap-5 md:grid-cols-2">
          <label><span className={label}>E-Mail des Beschenkten</span><input type="email" className="campaign-field" value={recipientEmail} onChange={e => setRecipientEmail(e.target.value)} placeholder="name@beispiel.de" required /></label>
          <label><span className={label}>Versand am</span><input type="date" className="campaign-field campaign-date" value={sendDate} min={today} max="2027-01-31" onChange={e => setSendDate(e.target.value)} /><span className="mt-1 block text-xs text-white/50">Um 8 Uhr. Heute gewählt: sofort nach der Zahlung.</span></label>
        </div>}

        <div className="mt-12 grid gap-6 border-t border-white/10 pt-10 md:grid-cols-[1fr_auto] md:items-center">
          <div><p className="campaign-display text-3xl uppercase leading-none">{t.title}, {t.price} €</p><p className="mt-2 text-sm text-white/60">Bezahlen mit Karte, Apple Pay oder Google Pay. Preis inkl. MwSt. Kein Abo.</p></div>
          <button type="submit" disabled={busy || state === "before"} className="campaign-button inline-flex min-h-16 items-center justify-center gap-3 bg-[#FBFF00] px-8 py-4 text-base font-bold uppercase tracking-[0.14em] text-black hover:bg-white disabled:opacity-50">
            <Gift className="h-5 w-5" />{state === "before" ? "Verkauf ab 7.12." : busy ? "Einen Moment" : `Jetzt verschenken, ${t.price} €`}
          </button>
        </div>
        {err && <p role="alert" className="mt-4 border border-[#FBFF00] p-4 text-sm">{err}</p>}
        <p className="mt-4 text-[11px] leading-relaxed text-white/50">Gutschein gültig {GIFT.validity}. Einlösung bei SKILL CGN, Herzogstraße 16-20, 50667 Köln. {GIFT.closedText} Keine Barauszahlung. Es gelten die <a href="/agb" className="underline">AGB</a> und die <a href="/datenschutz" className="underline">Datenschutzerklärung</a>.</p>
      </form>

      <section className="border-t border-white/10 bg-[#2A3133]/40">
        <div className="mx-auto max-w-[900px] px-5 py-14 md:px-8">
          <p className={kicker}>Fragen</p>
          <div className="mt-6 divide-y divide-white/10 border-y border-white/10">
            {FAQ.map(([q, a]) => <details key={q} className="group py-4"><summary className="cursor-pointer list-none font-bold">{q}</summary><p className="mt-2 text-white/75">{a}</p></details>)}
          </div>
          <p className="mt-8 text-sm text-white/70">Gutschein bekommen? <a href="/einloesen" className="text-[#FBFF00] underline">Hier einlösen</a>.</p>
        </div>
      </section>
    </main>
  );
}
