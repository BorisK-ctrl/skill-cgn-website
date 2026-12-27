/* /widerruf: elektronische Widerrufsfunktion (§ 356a BGB, Boris 20.12.2026). Zwei Schritte: Angaben, dann Bestätigen. Die Erklärung geht an
   /api/widerruf (netlify/functions/widerruf.mts), der Kunde bekommt sofort eine Eingangsbestätigung per E-Mail mit Inhalt, Datum und Uhrzeit.
   Im Fußbereich jeder Seite verlinkt ("Vertrag widerrufen"). */
import { CHALLENGE_STATUS } from "@/config/challenge";
import { useState, type FormEvent } from "react";
import Hero from "@/components/Hero";
import Section from "@/components/Section";
import { usePageMeta } from "@/lib/meta";

const VERTRAEGE = ["Mitgliedschaft", ...(CHALLENGE_STATUS.live ? ["Six Week Challenge"] : []), "Kauf im Shop (Trial Pass, Kurskarte, Personal Training)", "Gutschein", "Anderer Vertrag"];

export default function Widerruf() {
  usePageMeta("Vertrag widerrufen — SKILL CGN", "Widerrufe einen online abgeschlossenen Vertrag. Bestätigung sofort per E-Mail.", "noindex,nofollow");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<{ at: string; confirmation: boolean } | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setErr("");
    const f = e.currentTarget;
    if (!f.checkValidity()) { f.reportValidity(); return; }
    setBusy(true);
    try {
      const data = Object.fromEntries(new FormData(f).entries()) as Record<string, string>;
      const r = await fetch("/api/widerruf", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) { setBusy(false); setErr(j.error || "Das Absenden hat nicht geklappt. Bitte schick deinen Widerruf an info@skill-studios.com."); return; }
      setDone({ at: j.at || new Date().toISOString(), confirmation: !!j.confirmation }); window.scrollTo(0, 0);
    } catch {
      setBusy(false); setErr("Das Absenden hat nicht geklappt. Bitte schick deinen Widerruf an info@skill-studios.com.");
    }
  }

  if (done) return (
    <Hero kick="Widerruf" title="Eingegangen."
      lead={`Dein Widerruf ist am ${new Date(done.at).toLocaleString("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })} Uhr bei uns eingegangen. ${done.confirmation ? "Die Eingangsbestätigung mit Inhalt, Datum und Uhrzeit ist an deine E-Mail-Adresse unterwegs." : "Die Bestätigung per E-Mail konnten wir gerade nicht senden. Wir bestätigen dir den Eingang von Hand."}`}>
      <p className="mute mt-4">Keine E-Mail bekommen? Schreib an <a href="mailto:info@skill-studios.com" className="underline">info@skill-studios.com</a>.</p>
    </Hero>
  );

  return (
    <>
      <Hero kick="Widerruf" title={<>Vertrag<br />widerrufen.</>} lead="Hier widerrufst du einen Vertrag, den du online bei uns abgeschlossen hast. Du bekommst sofort eine Bestätigung an deine E-Mail-Adresse." />
      <Section>
        <form onSubmit={submit} noValidate>
          <p className="hidden"><label>Website <input name="website" tabIndex={-1} autoComplete="off" /></label></p>
          <label className="label" htmlFor="w-name">Vor- und Nachname</label><input className="input" id="w-name" name="name" required minLength={3} autoComplete="name" />
          <label className="label" htmlFor="w-email">E-Mail-Adresse für die Bestätigung</label><input className="input" id="w-email" name="email" type="email" required autoComplete="email" />
          <label className="label" htmlFor="w-vertrag">Welchen Vertrag widerrufst du?</label>
          <select className="input" id="w-vertrag" name="vertrag" required defaultValue="">
            <option value="" disabled>Bitte wählen</option>
            {VERTRAEGE.map(v => <option key={v} value={v}>{v}</option>)}
          </select>
          <label className="label" htmlFor="w-nummer">Vertrags- oder Buchungsnummer, falls bekannt</label><input className="input" id="w-nummer" name="nummer" />
          <label className="label" htmlFor="w-datum">Bestellt oder abgeschlossen am, falls bekannt</label><input className="input" id="w-datum" name="datum" type="date" />
          <label className="label" htmlFor="w-hinweis">Hinweis an uns, optional</label><textarea className="input" id="w-hinweis" name="hinweis" rows={3} maxLength={500} />
          <label className="mt-5 flex items-start gap-3 font-sans text-sm leading-relaxed"><input type="checkbox" name="bestaetigt" required className="mt-1 h-5 w-5 shrink-0" /><span>Hiermit widerrufe ich den oben genannten Vertrag.</span></label>
          <div className="btns"><button className="btn" type="submit" disabled={busy}>{busy ? "Wird gesendet …" : "Widerruf bestätigen"}</button></div>
          {err && <p className="err" role="alert">{err}</p>}
          <p className="text-sm mute mt-4">Einen Grund musst du nicht nennen. Die Widerrufsfrist beträgt 14 Tage ab Vertragsschluss. Du kannst deinen Widerruf auch per E-Mail an info@skill-studios.com oder per Post an Impetus Kraftkonzept UG (haftungsbeschränkt), SKILL CGN, Herzogstraße 16-20, 50667 Köln erklären. Eine Mitgliedschaft nach Ablauf der Widerrufsfrist beendest du über die Kündigung.</p>
        </form>
      </Section>
    </>
  );
}
