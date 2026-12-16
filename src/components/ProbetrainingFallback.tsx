/*
 * Rückfall-Formular fürs Probetraining, wenn der eigene Kalender (ProbetrainingBooking) nicht lädt: Lead in Magicline, dann Weiterleitung zur
 * Google-Terminseite. Gemeinsam für /probetraining und /hyrox, als fallback von ProbetrainingBooking.
 * Bleibt nie hängen: Auf Magicline wartet das Formular höchstens LEAD_WAIT_MS (4 s), danach geht es ohne Google-Ads-Conversion weiter. Der
 * Lead-Request läuft mit keepalive und überlebt so die Weiterleitung, der Interessent entsteht trotzdem. Scheitert er (etwa weil ein Browser
 * keepalive mit CORS-Vorabfrage ablehnt), folgt ein zweiter Versuch ohne keepalive im selben Zeitlimit. Kommt die Seite nach "Zurück" aus dem
 * bfcache, ist der Knopf wieder frei.
 * Ereignisse wie bisher: Meta Lead und Schedule, OpenAI lead_created, probetraining_calendar_open. Dazu Google Ads "Probetraining Anfrage"
 * (gadsLead, src/lib/gads.ts), aber nur mit Zustimmung und wenn Magicline rechtzeitig mit ok antwortet. Dann geht es erst nach dem Senden
 * weiter, höchstens etwa 1 s später. Ohne Conversion (keine Zustimmung, Fehler, Zeitablauf, kein Label, Testmodus) sofort weiter wie bisher.
 * ok heißt wie in createLead (src/lib/magicline.ts) 2xx oder 409. 409 bedeutet, Magicline kennt die Person schon. Das zählt bewusst als
 * Conversion: Die Anfrage ist echt und erreicht das Team, und im Kalender und beim Wunschtermin zählt sie ebenso, unabhängig davon, ob
 * Magicline dort neu anlegt. Google Ads zählt ohnehin nur eine Conversion pro Klick. Sollen nur neu angelegte Leads zählen, hier
 * res.status 2xx statt res.ok prüfen. Die Magicline-Notiz nennt die Quelle des Besuchs.
 */
import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { probetrainingNote } from "@/components/ProbetrainingBooking";
import { track } from "@/lib/pixel";
import { oaiqMeasure } from "@/lib/oaiq";
import { trackEvent } from "@/lib/events";
import { gadsLead } from "@/lib/gads";
import { createLead, GOOGLE_BOOKING } from "@/lib/magicline";

/** Höchstens so lange wartet die Weiterleitung auf Magiclines Antwort zum Lead */
const LEAD_WAIT_MS = 4000;

export default function ProbetrainingFallback() {
  const [busy, setBusy] = useState(false);

  /* Zurück von der Google-Terminseite: Stellt der Browser die Seite aus dem bfcache wieder her, stünde der Knopf sonst auf "Einen Moment …" */
  useEffect(() => {
    const show = (e: PageTransitionEvent) => { if (e.persisted) setBusy(false); };
    window.addEventListener("pageshow", show);
    return () => window.removeEventListener("pageshow", show);
  }, []);

  /* Rückfall ohne eigenen Kalender: Lead anlegen, dann Google-Terminseite */
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = e.currentTarget;
    if (!f.checkValidity()) { f.reportValidity(); return; }
    setBusy(true);
    const d = Object.fromEntries(new FormData(f).entries()) as Record<string, string>;
    // Lead anlegen. Ein Fehler oder eine ausbleibende Antwort darf die Terminwahl nicht blockieren.
    const lead = { firstname: d.firstname.trim(), lastname: d.lastname.trim(), email: d.email.trim(), phone: d.phone.trim(),
      notes: `${probetrainingNote()} PLZ ${d.plz.trim()}. Urban Sports Club: ${d.usc}. Terminwahl über Google Kalender.` };
    let timer = 0;
    const res = await Promise.race([
      createLead(lead, { keepalive: true })
        .catch(err => { console.warn("lead keepalive", err); return createLead(lead); })
        .catch(err => { console.warn("lead", err); return null; }),
      new Promise<null>(r => { timer = window.setTimeout(() => r(null), LEAD_WAIT_MS); }),
    ]);
    window.clearTimeout(timer);
    /* Absprung zu Google Calendar zählt als Lead (Näherungswert): Google Calendar bietet keine Rücksprung-URL nach der Terminwahl. */
    track("Lead", { content_name: "Probetraining" });
    track("Schedule", { content_name: "Probetraining" });
    /* ChatGPT Ads (src/lib/oaiq.ts): nur lead_created. Der Termin ist hier noch nicht gebucht, deshalb kein appointment_scheduled. */
    oaiqMeasure("lead_created", { type: "customer_action" });
    trackEvent("probetraining_calendar_open", { content_name: "Probetraining" });
    const go = () => { window.location.href = GOOGLE_BOOKING; };
    /* Google Ads nur mit Lead ok (auch 409, siehe oben) und mit Zustimmung (gadsLead), die Weiterleitung wartet aufs Senden (höchstens 1 s).
       Sonst sofort weiter wie bisher, ohne Zustimmung ruft gadsLead go gleich selbst auf. */
    if (res?.ok) gadsLead({ email: d.email, phone: d.phone }, { onSent: go, timeoutMs: 1000 });
    else go();
  }

  return (
    <>
      <p className="lead mute">30&nbsp;Minuten mit Coach, Erstgespräch und 3D Scan. Kurz eintragen, dann wählst du im nächsten Schritt Tag und Uhrzeit. Bestätigung kommt sofort per E-Mail.</p>
      <form onSubmit={submit} noValidate className="mt-4">
        <label className="label" htmlFor="vn">Vorname</label><input className="input" id="vn" name="firstname" required autoComplete="given-name" />
        <label className="label" htmlFor="nn">Nachname</label><input className="input" id="nn" name="lastname" required autoComplete="family-name" />
        <label className="label" htmlFor="em">E-Mail</label><input className="input" id="em" name="email" type="email" required autoComplete="email" />
        <label className="label" htmlFor="tel">Handynummer</label><input className="input" id="tel" name="phone" type="tel" required autoComplete="tel" placeholder="+49 …" />
        <label className="label" htmlFor="plz">Postleitzahl</label><input className="input" id="plz" name="plz" inputMode="numeric" pattern="[0-9]{5}" maxLength={5} required autoComplete="postal-code" placeholder="50667" />
        <p className="label">Trainierst du über Urban Sports Club?</p>
        <div className="radio-row">
          <label><input type="radio" name="usc" value="nein" required />Nein</label>
          <label><input type="radio" name="usc" value="ja" />Ja</label>
        </div>
        <p className="text-sm mute mt-4">Mit dem Absenden stimmst du zu, dass wir dich zu deinem Probetraining per E-Mail und Telefon kontaktieren. <Link to="/datenschutz" className="underline">Datenschutz</Link></p>
        <div className="btns"><button className="btn" type="submit" disabled={busy}>{busy ? "Einen Moment …" : "Weiter zur Terminwahl"}</button></div>
      </form>
    </>
  );
}
