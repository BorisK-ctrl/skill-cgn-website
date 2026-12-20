/*
 * Probetraining buchen auf /probetraining, Kalender zuerst (Boris, 19.11.2026): freie Zeiten sofort sichtbar (/api/probetraining/slots, live aus
 * unseren Google-Kalendern, gleiche Kollisionsprüfung wie das Onboarding), Uhrzeit antippen, dann Name, E-Mail, Telefon, PLZ, Urban Sports Club.
 * Buchen: /api/probetraining/start (Token, 2 Stunden gültig) → /api/termin/book → bei Erfolg Lead in Magicline mit der gebuchten Zeit.
 * Fehler stehen direkt am Knopf. Nur wenn die Zeit wirklich weg ist (409), wird die Auswahl gelöscht; Eingaben bleiben immer stehen.
 * Live: lädt jede Minute neu (höchstens 30 Minuten) und beim Zurückkehren in den Tab. Ohne Google-Anbindung (oder bei zu vielen Abrufen)
 * zeigt die Seite fallback: Formular mit Weiterleitung zur Google-Terminseite.
 * kind="onboarding": dieselbe Buchung für die offene Seite /onboarding (Mitglieder ohne persönlichen Link, z. B. aus der Magicline-Mail):
 * 90 Minuten, /api/onboarding/frei und /api/onboarding/start, Vertragsnummer optional, kein Lead (ist schon Mitglied).
 * kind="personaltraining": /personal-training-buchen, nur Boris, 45 Minuten. Formular nur Name, E-Mail, Telefon. Kein Lead. Mehrere Termine.
 * Wunschtermin (Boris 19.11.2026: Kalender statt WhatsApp bzw. statt Formular mit Weiterleitung): ohne Google-Zugang liefern /api/onboarding/frei
 * und /api/probetraining/slots {anfrage:true, byDay} mit festen Zeitfenstern. Gleicher Kalender, Absenden an /api/<art>/anfrage, das Team bestätigt
 * per Mail. Probetraining: danach Lead in Magicline wie bisher. Onboarding auf der Dankeseite (checkoutToken): Name, E-Mail und Telefon kommen aus
 * dem Kauf, Zeit antippen, absenden. Kein Nachladen im Hintergrund (feste Zeiten).
 * Lead-Messung nur beim Probetraining (auch Startmonat), einmal je Person und Seitenaufruf, nur bei Erfolg: Meta Lead, OpenAI lead_created und
 * Google Ads "Probetraining Anfrage" (gadsLead in src/lib/gads.ts). Die Magicline-Notiz nennt die Quelle des Besuchs (probetrainingNote),
 * beim Startmonat steht dort stattdessen der Schenkende.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CalendarPlus, Check, Loader2, MessageCircle } from "lucide-react";
import { createLead, GOOGLE_BOOKING, WHATSAPP } from "@/lib/magicline";
import { track } from "@/lib/pixel";
import { oaiqMeasure } from "@/lib/oaiq";
import { landingSource, trackEvent } from "@/lib/events";
import { gadsLead } from "@/lib/gads";

interface Free { start: string; end: string }
interface Booked extends Free { coach?: string; google?: string; ics?: string }
type Phase = "loading" | "pick" | "booked" | "requested" | "fallback" | "error";
type Mode = "live" | "anfrage";

const TZ = "Europe/Berlin";
const REFRESH_MS = 60000, REFRESH_MAX = 30, REFRESH_GAP_MS = 15000;
const dayChip = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: TZ });
const longDay = (iso: string) => new Date(iso).toLocaleDateString("de-DE", { weekday: "long", day: "2-digit", month: "2-digit", timeZone: TZ });
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
const dayOf = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: TZ });
const when = (iso: string) => `${dayChip(dayOf(iso))}, ${timeOf(iso)} Uhr`;

const CFG = {
  probetraining: { label: "Probetraining", slots: "/api/probetraining/slots", start: "/api/probetraining/start", anfrage: "/api/probetraining/anfrage", lead: true, google: true,
    intro: "30 Minuten mit Coach, Erstgespräch und 3D Scan. Tipp auf Tag und Uhrzeit, dann trägst du dich ein. Die Bestätigung kommt sofort per E-Mail.",
    anfrageIntro: "30 Minuten mit Coach, Erstgespräch und 3D Scan. Wähl Tag und Uhrzeit, die dir passen. Wir bestätigen dir den Termin innerhalb von 24 Stunden per Mail.",
    wa: "Hallo, ich möchte ein Probetraining buchen." },
  onboarding: { label: "Onboarding", slots: "/api/onboarding/frei", start: "/api/onboarding/start", anfrage: "/api/onboarding/anfrage", lead: false, google: false,
    intro: "Tipp auf Tag und Uhrzeit, dann trägst du dich ein. Die Bestätigung kommt sofort per E-Mail.",
    anfrageIntro: "Wähl Tag und Uhrzeit, die dir passen. Wir bestätigen dir den Termin innerhalb von 24 Stunden per Mail.",
    wa: "Hallo SKILL Team, ich möchte meinen Onboarding-Termin ausmachen." },
  personaltraining: { label: "Personal Training", slots: "/api/personal-training/slots", start: "/api/personal-training/start", anfrage: "/api/personal-training/anfrage", lead: false, google: false,
    intro: "45 Minuten mit Boris. Tipp auf Tag und Uhrzeit, dann Name, E-Mail und Handynummer. Die Bestätigung kommt sofort per E-Mail. Weitere Termine kannst du danach direkt dazubuchen.",
    anfrageIntro: "Die Online-Buchung ist gerade nicht erreichbar. Schreib uns, wir finden einen Termin mit Boris.",
    wa: "Hallo Boris, ich möchte Personal Training buchen." },
} as const;
const ANFRAGE_LABEL = "Wunschtermin, Bestätigung per Mail";
/** Anfang der Magicline-Notiz eines Probetraining-Leads mit der Quelle des Besuchs (landingSource in src/lib/events.ts), z. B.
 *  "Probetraining über Website (Quelle: google / cpc / hyrox · Google-Anzeige · Einstieg /hyrox)." Nur beim Absenden aufrufen, das sichert
 *  die Quelle im Tab. Auch im Rückfall-Formular (src/components/ProbetrainingFallback.tsx).
 *  Die Quelle kommt schon auf höchstens 160 Zeichen gekürzt (computeSource) und bleibt hier ganz, damit Anzeige und Einstieg am Ende nicht
 *  wegfallen. Länger ist sie nur nach der Erinnerungsmail eines Tarif-Formulars (setSessionSource hängt etwas an), dann wird vorn der
 *  UTM-Teil gekürzt. So bleiben die Notizen bei höchstens 300 Zeichen: Kalender 299, Rückfall 267, Wunschtermin ohne Anmerkung 300 (danach ohnehin gekürzt). */
const NOTE_SOURCE_MAX = 160;
const noteSource = (s: string) => {
  if (s.length <= NOTE_SOURCE_MAX) return s;
  const tail = s.slice(Math.max(0, s.indexOf(" · "))); // ab Anzeige bzw. Einstieg
  return tail.length <= NOTE_SOURCE_MAX - 20 ? s.slice(0, NOTE_SOURCE_MAX - tail.length) + tail : s.slice(0, NOTE_SOURCE_MAX);
};
export const probetrainingNote = () => `Probetraining über Website (Quelle: ${noteSource(landingSource(false, true))}).`;

export default function ProbetrainingBooking({ fallback, kind = "probetraining", onBooked, checkoutToken, contractId, referral }: { fallback: ReactNode; kind?: "probetraining" | "onboarding" | "personaltraining"; onBooked?: (booked: boolean) => void; checkoutToken?: string; contractId?: string;
  /** Startmonat (/s/<code>): ohne PLZ und Urban-Sports-Frage, Code geht mit, der Lead nennt den Schenkenden */ referral?: { code: string; note: string } }) {
  const cfg = CFG[kind];
  const [mode, setMode] = useState<Mode>("live");
  const modeRef = useRef<Mode>("live"); modeRef.current = mode;
  /* Alte Google-Terminseite nur als Ausweg, solange die Website Wunschtermine annimmt. Ist Google angebunden, wird sie abgeschaltet
     (docs/onboarding-setup.md): kein toter Link, wenn nichts frei ist oder der Kalender nicht lädt, dann WhatsApp. Beim Startmonat nie (referral). */
  const googleAlt = cfg.google && !referral && mode === "anfrage";
  const [needForm, setNeedForm] = useState(false); // Dankeseite: Kauf nicht gefunden, dann doch Name, E-Mail, Telefon
  const rootRef = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [byDay, setByDay] = useState<Record<string, Free[]>>({});
  const [day, setDay] = useState("");
  const [pick, setPick] = useState<Free | null>(null);
  const [note, setNote] = useState<string | null>(null);         // Hinweis am Kalender (Zeit weg)
  const [formNote, setFormNote] = useState<string | null>(null); // Hinweis am Knopf (Eingaben, Verbindung, schon gebucht)
  const [busy, setBusy] = useState(false);
  const [booked, setBooked] = useState<Booked | null>(null);
  const [first, setFirst] = useState("");
  const [showForm, setShowForm] = useState(false); // bleibt stehen, auch wenn die Zeit weggeht: Eingaben gehen nicht verloren
  const tokenRef = useRef<{ key: string; t: string } | null>(null);
  const leadRef = useRef<string>("");
  const pickRef = useRef<Free | null>(null); pickRef.current = pick;
  const busyRef = useRef(false); busyRef.current = busy;
  const phaseRef = useRef<Phase>("loading"); phaseRef.current = phase;
  const lastLoad = useRef(0), autoCount = useRef(0);
  const formRef = useRef<HTMLFormElement>(null);
  const toCalendar = () => window.setTimeout(() => (rootRef.current?.closest("section") || rootRef.current)?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);

  /* Freie Zeiten laden. silent = im Hintergrund: Fehler lassen die Liste stehen */
  const load = useCallback(async (silent = false) => {
    lastLoad.current = Date.now();
    try {
      const r = await fetch(cfg.slots, { cache: "no-store" });
      const j = await r.json().catch(() => ({}));
      if (phaseRef.current === "booked" || phaseRef.current === "requested") return;
      /* Wunschtermine: ohne Google-Zugang oder wenn Google gerade nicht antwortet */
      const wish = r.ok && j.available === false && j.anfrage === true && !!j.byDay;
      if (wish && silent && modeRef.current === "live") return; // Google kurz weg: die echte Liste bleibt stehen
      if (!wish && ((r.ok && j.available === false) || (r.status === 429 && !silent))) { if (!silent) setPhase("fallback"); return; }
      if (!r.ok || !j.byDay) { if (!silent) { setNote(j.error || "Kalender gerade nicht erreichbar."); setPhase("error"); } return; }
      const next: Record<string, Free[]> = j.byDay;
      const days = Object.keys(next).sort();
      setMode(wish ? "anfrage" : "live");
      setByDay(next);
      setDay(cur => (cur && next[cur] ? cur : days[0] || ""));
      const p = pickRef.current;
      if (p && !Object.values(next).some(list => list.some(f => f.start === p.start))) { setPick(null); setNote(`${when(p.start)} ist inzwischen vergeben. Bitte wähle eine andere Zeit.`); toCalendar(); }
      setPhase("pick");
    } catch { if (!silent) { setNote("Kalender gerade nicht erreichbar."); setPhase("error"); } }
  }, [cfg.slots]);
  useEffect(() => { load(); }, [load]);

  /* Live halten: jede Minute (höchstens 30-mal) und beim Zurückkehren in den Tab */
  useEffect(() => {
    if (phase !== "pick" || mode === "anfrage") return;
    const visible = () => document.visibilityState === "visible" && !busyRef.current;
    const tick = () => { if (visible() && autoCount.current < REFRESH_MAX) { autoCount.current++; load(true); } };
    const back = () => { if (visible() && Date.now() - lastLoad.current > REFRESH_GAP_MS) { autoCount.current = 0; load(true); } };
    const id = window.setInterval(tick, REFRESH_MS);
    document.addEventListener("visibilitychange", back);
    window.addEventListener("focus", back);
    return () => { window.clearInterval(id); document.removeEventListener("visibilitychange", back); window.removeEventListener("focus", back); };
  }, [phase, mode, load]);

  useEffect(() => { onBooked?.(phase === "booked"); }, [phase, onBooked]);
  const slim = mode === "anfrage" && kind === "onboarding" && !!checkoutToken && !needForm; // Dankeseite: Daten aus dem Kauf
  const days = useMemo(() => Object.keys(byDay).sort(), [byDay]);
  const free = byDay[day] || [];
  const choose = (f: Free) => {
    const firstPick = !showForm; setPick(f); setShowForm(true); setNote(null); setFormNote(null);
    if (firstPick) window.setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = e.currentTarget;
    if (busy) return;
    if (!pick) { setFormNote("Bitte oben eine Uhrzeit wählen."); toCalendar(); return; }
    if (!f.checkValidity()) { f.reportValidity(); return; }
    setBusy(true); setFormNote(null); setNote(null);
    const d = Object.fromEntries(new FormData(f).entries()) as Record<string, string>;
    if (referral) d.ref = referral.code;
    const start = pick.start;
    if (mode === "anfrage") {
      /* Wunschtermin absenden. Doppelte Mails verhindert der Server (gleiche Person, gleiche Zeit). */
      try {
        const r = await fetch(cfg.anfrage, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...d, start, ...(checkoutToken && kind === "onboarding" ? { ct: checkoutToken, cid: contractId } : {}) }) });
        const j = await r.json().catch(() => null);
        if (j?.ok && j.start) {
          /* Probetraining: Lead in Magicline mit dem Wunschtermin (einmal je Person und Seitenaufruf, Fehler blockieren nichts) */
          const leadKey = JSON.stringify([d.firstname, d.lastname, d.email, d.phone].map(v => (v || "").trim().toLowerCase()));
          if (cfg.lead && leadRef.current !== leadKey && d.email) {
            leadRef.current = leadKey;
            /* Notiz höchstens 300 Zeichen wie überall bei Magicline (createContract, connect.ts). Gilt bewusst auch beim Startmonat: Dort konnte
               eine lange Anmerkung die Notiz bisher auf gut 400 Zeichen bringen. Gekürzt wird nur die Anmerkung am Ende, Anfang und Wunschtermin
               bleiben stehen, die Anmerkung steht vollständig in der Mail ans Team. */
            createLead({ firstname: d.firstname.trim(), lastname: d.lastname.trim(), email: d.email.trim(), phone: d.phone.trim(),
              notes: `${referral ? referral.note + "." : `${probetrainingNote()} PLZ ${(d.plz || "").trim()}. Urban Sports Club: ${d.usc || "?"}.`} Wunschtermin (noch zu bestätigen): ${longDay(j.start)}, ${timeOf(j.start)} Uhr.${d.note?.trim() ? ` Anmerkung: ${d.note.trim().slice(0, 300)}` : ""}`.slice(0, 300) }).catch(err => console.warn("lead", err));
            track("Lead", { content_name: cfg.label });
            oaiqMeasure("lead_created", { type: "customer_action" }); // ChatGPT Ads (src/lib/oaiq.ts), kein Betrag. Wunschtermin ist nicht fest gebucht, deshalb kein appointment_scheduled
            if (kind === "probetraining") gadsLead({ email: d.email, phone: d.phone }); // Google Ads "Probetraining Anfrage" (src/lib/gads.ts), auch Startmonat
          }
          setFirst(j.firstName || (d.firstname || "").trim()); setBooked({ start: j.start, end: j.end }); setPhase("requested");
          trackEvent(`${kind}_requested`, { content_name: cfg.label }); toCalendar();
        } else if (j?.needForm) { setNeedForm(true); setFormNote(j.error || "Bitte trag kurz deine Daten ein."); }
        else if (r.status === 409) { setPick(null); setNote(j?.error || "Diese Zeit ist nicht mehr wählbar. Bitte wähle eine andere."); load(true); toCalendar(); }
        else setFormNote(j?.error || "Verbindung gestört. Bitte noch einmal tippen.");
      } catch { setFormNote("Verbindung fehlgeschlagen. Bitte noch einmal tippen."); }
      finally { setBusy(false); }
      return;
    }
    const key = JSON.stringify([d.firstname, d.lastname, d.email, d.phone, d.plz, d.usc, d.vertrag].map(v => (v || "").trim().toLowerCase()));
    try {
      /* 1. Zugang für diese Person (bei Wiederholung mit gleichen Daten wiederverwenden) */
      if (tokenRef.current?.key !== key) {
        const r = await fetch(cfg.start, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(d) });
        const j = await r.json().catch(() => null);
        if (r.ok && j?.available === false) { setPhase("fallback"); return; }
        if (!r.ok || !j?.t) { setFormNote(j?.error || "Verbindung gestört. Bitte noch einmal tippen."); return; }
        tokenRef.current = { key, t: j.t };
      }
      /* 2. Buchen */
      const r = await fetch("/api/termin/book", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ t: tokenRef.current!.t, start }) });
      const j = await r.json().catch(() => null);
      if (j?.ok) {
        /* 3. Lead in Magicline mit der wirklich gebuchten Zeit (einmal je Person und Seitenaufruf, Fehler blockieren nichts) */
        if (cfg.lead && leadRef.current !== key) {
          leadRef.current = key;
          createLead({ firstname: d.firstname.trim(), lastname: d.lastname.trim(), email: d.email.trim(), phone: d.phone.trim(),
            notes: referral ? `${referral.note}. Termin über die Startmonat-Seite: ${longDay(j.start)}, ${timeOf(j.start)} Uhr.` : `${probetrainingNote()} PLZ ${d.plz.trim()}. Urban Sports Club: ${d.usc}. Termin über den Website-Kalender: ${longDay(j.start)}, ${timeOf(j.start)} Uhr.` }).catch(err => console.warn("lead", err));
          track("Lead", { content_name: "Probetraining" });
          oaiqMeasure("lead_created", { type: "customer_action" }); // ChatGPT Ads (src/lib/oaiq.ts), kein Betrag
          if (kind === "probetraining") gadsLead({ email: d.email, phone: d.phone }); // Google Ads "Probetraining Anfrage" (src/lib/gads.ts), auch Startmonat
        }
        setFirst(d.firstname.trim()); setBooked({ start: j.start, end: j.end, coach: j.coach, google: j.google, ics: j.ics }); setPhase("booked");
        track("Schedule", { content_name: cfg.label }); trackEvent(`${kind}_booked`, { content_name: cfg.label });
        /* ChatGPT Ads: fest gebuchter Termin nur beim Probetraining (auch Startmonat /s/<code>), nicht bei Onboarding und Personal Training */
        if (kind === "probetraining") oaiqMeasure("appointment_scheduled", { type: "customer_action" });
        toCalendar();
      } else if (j?.alreadyBooked) {
        setFormNote(j.error);
      } else if (r.status === 409) {
        /* Zeit weg (oder gerade in Buchung bei jemand anderem): Auswahl löschen, Liste neu, zurück zum Kalender */
        setPick(null); setNote(j?.error || "Diese Zeit ist gerade weggegangen. Bitte wähle eine andere."); load(true); toCalendar();
      } else if (r.status === 401) {
        tokenRef.current = null; setFormNote("Die Sitzung ist abgelaufen. Bitte noch einmal tippen.");
      } else {
        /* 429, 5xx, Zeitüberschreitung ohne JSON: Auswahl behalten, einfach noch einmal tippen (doppelte Einträge verhindert der Server) */
        setFormNote(j?.error && r.status === 429 ? j.error : "Verbindung oder Kalender gestört. Bitte noch einmal tippen.");
      }
    } catch { setFormNote("Verbindung fehlgeschlagen. Bitte noch einmal tippen."); }
    finally { setBusy(false); }
  }

  const wa = `${WHATSAPP}?text=${encodeURIComponent(referral ? "Hallo, es geht um meinen Starttermin für den Startmonat." : cfg.wa)}`;

  if (phase === "fallback") return <>{fallback}</>;

  if (phase === "loading") return (
    <div className="mt-6 flex min-h-[220px] items-start gap-3 text-sm text-foreground/60" role="status"><Loader2 className="h-5 w-5 animate-spin text-primary" /> Freie Termine werden geladen …</div>
  );

  if (phase === "error") return (
    <div className="mt-6 border-l-4 border-primary bg-card p-5 text-sm text-foreground/80" role="alert">
      <p>{note}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" onClick={() => { setNote(null); setPhase("loading"); load(); }} className="btn">Noch einmal laden</button>
        {googleAlt ? <a href={GOOGLE_BOOKING} className="btn-ghost" onClick={() => track("Schedule", { content_name: "Probetraining" })}>Termin über Google wählen</a>
          : <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-ghost"><MessageCircle className="h-4 w-4" /> Termin per WhatsApp</a>}
      </div>
    </div>
  );

  if (phase === "requested" && booked) return (
    <div ref={rootRef} className="mt-6 max-w-2xl border-2 border-primary bg-card p-5 md:p-7" role="status" aria-live="polite">
      <div className="flex items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center bg-primary"><Check className="h-5 w-5 text-primary-foreground" strokeWidth={3} /></span><p className="font-display text-4xl uppercase leading-[0.9]">Anfrage ist da{first ? `, ${first}` : ""}.</p></div>
      <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.2em] text-foreground/50">Dein Wunschtermin</p>
      <p className="mt-1 font-mono text-lg text-primary">{longDay(booked.start)}<br />{timeOf(booked.start)} bis {timeOf(booked.end)} Uhr</p>
      <p className="mt-2 text-sm leading-relaxed text-foreground/70">Wir schauen, welcher Coach Zeit hat, und bestätigen dir den Termin innerhalb von 24 Stunden per Mail. Passt die Zeit nicht, schlagen wir dir die nächste freie vor.</p>
    </div>
  );

  if (phase === "booked" && booked) return (
    <div ref={rootRef} className="mt-6 max-w-2xl border-2 border-primary bg-card p-5 md:p-7" role="status" aria-live="polite">
      <div className="flex items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center bg-primary"><Check className="h-5 w-5 text-primary-foreground" strokeWidth={3} /></span><p className="font-display text-4xl uppercase leading-[0.9]">Termin steht{first ? `, ${first}` : ""}.</p></div>
      <p className="mt-4 font-mono text-lg text-primary">{longDay(booked.start)}<br />{timeOf(booked.start)} bis {timeOf(booked.end)} Uhr</p>
      <p className="mt-2 text-sm leading-relaxed text-foreground/70">{kind === "personaltraining"
        ? "45 Minuten mit Boris, Herzogstraße 16 bis 20, 50667 Köln. Die Bestätigung kommt per Mail. Bring Sportkleidung und saubere Sportschuhe mit."
        : `${booked.coach ? `Mit ${booked.coach}, ` : ""}Herzogstraße 16 bis 20, zwei Minuten vom Neumarkt. Die Bestätigung kommt per Mail. Bring Sportkleidung und saubere Sportschuhe mit.`}</p>
      {(booked.google || booked.ics) && (
        <div className="mt-4 grid grid-cols-2 gap-2">
          {booked.google && <a href={booked.google} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center justify-center gap-2 border-2 border-foreground/30 px-3 text-[11px] font-black uppercase tracking-widest hover:border-primary"><CalendarPlus className="h-4 w-4 shrink-0" /> Google</a>}
          {booked.ics && <a href={booked.ics} className="flex min-h-12 items-center justify-center gap-2 border-2 border-foreground/30 px-3 text-[11px] font-black uppercase tracking-widest hover:border-primary"><CalendarPlus className="h-4 w-4 shrink-0" /> Apple / Outlook</a>}
        </div>
      )}
      <a href={wa} target="_blank" rel="noopener noreferrer" className="mt-4 flex items-center gap-2 text-sm text-foreground/70 underline underline-offset-4 hover:text-primary"><MessageCircle className="h-4 w-4" /> Termin verschieben? Schreib uns</a>
      {kind === "personaltraining" && <button type="button" className="btn mt-4" onClick={() => { setBooked(null); setPick(null); setShowForm(false); setNote(null); setFormNote(null); phaseRef.current = "loading"; setPhase("loading"); load(); }}>Weiteren Termin buchen</button>}
    </div>
  );

  const otherDay = pick && dayOf(pick.start) !== day;
  return (
    <div ref={rootRef} className="max-w-2xl">
      <p className="lead mute">{mode === "anfrage" ? cfg.anfrageIntro : cfg.intro}</p>
      <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.2em] text-foreground/50">Uhrzeiten in Köln. {mode === "anfrage" ? ANFRAGE_LABEL : "Live aus unserem Kalender"}</p>
      {note && <p role="alert" className="mt-3 border-l-4 border-primary bg-primary/10 px-3 py-2 text-sm font-bold text-primary">{note}</p>}
      {days.length === 0 ? (
        <div className="mt-3 border-2 border-foreground/15 p-5 text-sm leading-relaxed text-foreground/75">
          In den nächsten drei Wochen ist online gerade nichts frei. Schreib uns kurz{googleAlt ? " oder wähl einen Termin über Google" : ", wir finden einen Termin"}.
          <div className="mt-4 flex flex-wrap gap-3">
            <a href={wa} target="_blank" rel="noopener noreferrer" className="btn"><MessageCircle className="h-4 w-4" /> Termin per WhatsApp</a>
            {googleAlt && <a href={GOOGLE_BOOKING} className="btn-ghost" onClick={() => track("Schedule", { content_name: "Probetraining" })}>Termin über Google wählen</a>}
          </div>
        </div>
      ) : (
        <>
          <div className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-2" role="tablist" aria-label="Tag wählen">
            {days.map(d => (
              <button key={d} type="button" role="tab" aria-selected={day === d} onClick={() => setDay(d)}
                className={`shrink-0 border-2 px-3 py-2.5 font-mono text-xs font-bold uppercase tracking-[0.1em] ${day === d ? "border-primary bg-primary text-primary-foreground" : "border-foreground/20 text-foreground/75 hover:border-primary/60"}`}>{dayChip(d)}</button>
            ))}
          </div>
          {otherDay && <p className="mt-2 font-mono text-xs uppercase tracking-[0.14em] text-primary">Gewählt ist {when(pick!.start)}</p>}
          <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5" role="radiogroup" aria-label={`Uhrzeit am ${day ? dayChip(day) : ""} wählen`}>
            {free.map(f => (
              <button key={f.start} type="button" role="radio" aria-checked={pick?.start === f.start} onClick={() => choose(f)}
                className={`min-h-12 border-2 font-mono text-base font-bold ${pick?.start === f.start ? "border-primary bg-primary text-primary-foreground" : "border-foreground/20 hover:border-primary"}`}>{timeOf(f.start)}</button>
            ))}
          </div>
          {!pick && (mode === "anfrage"
            ? <p className="mt-4 text-sm text-foreground/60">Keine passende Zeit dabei? Wähl die nächstbeste und schreib deine Wunschzeit dazu.</p>
            : <a href={wa} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-2 text-sm text-foreground/70 underline underline-offset-4 hover:text-primary"><MessageCircle className="h-4 w-4" /> Keine passende Zeit? Schreib uns</a>)}
        </>
      )}

      {showForm && (
        <form ref={formRef} onSubmit={submit} noValidate className="mt-8 scroll-mt-24 border-t-2 border-primary pt-6">
          <p className="font-mono text-xs uppercase tracking-[0.16em] text-primary">{pick ? `${mode === "anfrage" ? "Dein Wunschtermin" : "Dein Termin"} ist ${when(pick.start)}` : "Bitte oben eine Uhrzeit wählen"}</p>
          {slim ? <p className="mt-3 text-sm leading-relaxed text-foreground/70">Name, E-Mail und Telefon nehmen wir aus deinem Vertrag.</p> : <>
          <label className="label" htmlFor="pt-vn">Vorname</label><input className="input" id="pt-vn" name="firstname" required maxLength={40} autoComplete="given-name" />
          <label className="label" htmlFor="pt-nn">Nachname</label><input className="input" id="pt-nn" name="lastname" required maxLength={40} autoComplete="family-name" />
          <label className="label" htmlFor="pt-em">E-Mail</label><input className="input" id="pt-em" name="email" type="email" required maxLength={120} autoComplete="email" pattern="[^\s@]+@[^\s@]+\.[^\s@]{2,}" title="Bitte eine gültige E-Mail-Adresse, z. B. max@beispiel.de" />
          <label className="label" htmlFor="pt-tel">Handynummer</label><input className="input" id="pt-tel" name="phone" type="tel" required maxLength={40} autoComplete="tel" placeholder="+49 …" pattern="(?:\D*\d){6,}\D*" title="Bitte eine Handynummer mit mindestens 6 Ziffern" />
          {kind === "probetraining" && !referral ? <>
            <label className="label" htmlFor="pt-plz">Postleitzahl</label><input className="input" id="pt-plz" name="plz" inputMode="numeric" pattern="[0-9]{5}" maxLength={5} required autoComplete="postal-code" placeholder="50667" title="Bitte eine fünfstellige Postleitzahl" />
            <p className="label">Trainierst du über Urban Sports Club?</p>
            <div className="radio-row">
              <label><input type="radio" name="usc" value="nein" required />Nein</label>
              <label><input type="radio" name="usc" value="ja" />Ja</label>
            </div>
          </> : kind === "onboarding" ? <>
            <label className="label" htmlFor="pt-vertrag">Vertragsnummer <span className="font-normal text-foreground/50">optional, steht in deiner Mail von Magicline</span></label><input className="input" id="pt-vertrag" name="vertrag" inputMode="numeric" maxLength={20} placeholder="z. B. 1215769690" />
          </> : null}
          </>}
          {mode === "anfrage" && <>
            <label className="label" htmlFor="pt-note">Anmerkung <span className="font-normal text-foreground/50">optional, etwa eine andere Wunschzeit</span></label>
            <textarea className="input min-h-[96px] py-3" id="pt-note" name="note" maxLength={300} rows={3} />
            <div className="hidden" aria-hidden="true"><label htmlFor="pt-web">Website</label><input id="pt-web" name="website" type="text" tabIndex={-1} autoComplete="off" /></div>
          </>}
          <p className="text-sm mute mt-4">Mit dem Absenden stimmst du zu, dass wir dich zu deinem {referral ? "Starttermin" : cfg.label} per E-Mail und Telefon kontaktieren. <Link to="/datenschutz" className="underline">Datenschutz</Link></p>
          {formNote && <p role="alert" className="mt-4 border-l-4 border-primary bg-primary/10 px-3 py-2 text-sm font-bold text-primary">{formNote}</p>}
          <div className="btns"><button className="btn w-full justify-center sm:w-auto" type="submit" disabled={busy || !pick}>{busy ? <><Loader2 className="h-4 w-4 animate-spin" /> {mode === "anfrage" ? "Wird gesendet …" : "Wird eingetragen …"}</> : pick ? <>{referral ? "Starttermin" : cfg.label} {when(pick.start)} {mode === "anfrage" ? "anfragen" : "buchen"} <ArrowRight className="h-4 w-4" /></> : "Erst Uhrzeit wählen"}</button></div>
        </form>
      )}
    </div>
  );
}
