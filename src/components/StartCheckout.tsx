/*
 * Abschlussformular für /start39 und /back39: drei Schritte auf Karten, sofort sichtbar, kein Klick davor.
 * Schritt 1 Kontakt → Lead in Magicline + Abbrecher-Token (Netlify Function). Schritt 2 Adresse, Geburtsdatum, Start.
 * Schritt 3 IBAN mit Live-Prüfung, Zustimmungssatz, Unterschrift (Magicline verlangt sie: contractSignaturesRequired=true im rate-bundle).
 * Eingaben liegen in sessionStorage (ohne IBAN und Unterschrift), Reload macht an derselben Stelle weiter.
 * Befristete Angebote (Black Week, START 39, BACK 39, alle bis 30.11.2026): jedes Absenden prüft das Datum neu. Ist das Angebot inzwischen
 * beendet (Tab über Mitternacht offen), geht es nicht weiter, kein Interessent, kein Vertrag, kein Tracking, nur der Hinweis mit dem Probetraining.
 * Tarife GYM und SKILL (Auftrag Tarife 2027, D6, D7, D16): path /mitgliedschaft/<tarif>, eigener sessionStorage und eigene
 * Tracking-Sperren je Tarif, InitiateCheckout schon beim Absenden von Schritt 1 (alle anderen Seiten wie bisher in Schritt 2), Abrechnung
 * jeden Monat im SEPA-Satz (billing). Testmodus (testMode, src/lib/testmode.ts): in Netlify-Vorschauen wird nichts gesendet, weder
 * Interessent noch Vertrag, /api/checkout-lead, /api/checkout-log, Pixel oder Google Ads. Nach Schritt 3 geht es mit Vertragsnummer TEST weiter.
 * SEPA-Mandat: Über der Unterschrift steht der Text, den Magicline für das Angebot hinterlegt hat (getSepaAgreement in src/lib/magicline.ts). Er
 * nennt das Unternehmen, das wirklich abbucht. Lädt er nicht, nennt das Formular keinen Gläubiger, statt einen falschen zu nennen.
 * Preis nur aus dem Term (rate-bundle). Ohne Preis steht kein Betrag im Knopf und die Ereignisse gehen ohne value und currency raus, nie mit
 * einem festen Ersatzbetrag (Entscheidung 15.12.2026).
 */
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertCircle, Check, Loader2, Eraser, Pencil } from "lucide-react";
import { createContract, createLead, getSepaAgreement, ibanValid, WHATSAPP, START39_TERM_ID, type RateBundleTerm, type ContractResult } from "@/lib/magicline";
import { BLACK_WEEK, blackWeekActive } from "@/lib/blackweek";
import { START39, BACK39, start39Active, back39Active, isStart39Offer, isBack39Offer, endedTitle, endedSince, endedText } from "@/lib/campaigns";
import { trackOnce, trackCustom, trackCustomOnce } from "@/lib/pixel";
import { utmParams, landingSource, setSessionSource } from "@/lib/events";
import { membershipPaymentLink } from "@/lib/stripe";
import { consentForServer, marketingAllowed } from "@/lib/pixel";
import { testModeActive, TEST_CONTRACT, TEST_LABEL } from "@/lib/testmode";
import { forgetResume, saveThenForget, keepOwnEntry } from "@/lib/resumeKey";
import { handOver } from "@/lib/urlSecrets";
import type { TariffKey } from "@/config/offers";
import type { Prefill } from "@/components/ProbeSuche";
const cookie = (n: string) => { try { return document.cookie.split("; ").find(c => c.startsWith(n + "="))?.split("=")[1] || ""; } catch { return ""; } };
/* Meta-Kennungen für die Conversions API nur mit Cookie-Zustimmung lesen und mitschicken (§ 25 TDDDG), auf Studio-Geräten nie (marketingAllowed,
   consentForServer in src/lib/pixel.ts). Auch der Server meldet den Kauf nur mit Zustimmung an Meta (netlify/functions/checkout-lead.mts beim
   SEPA-Abschluss, lib/membership.ts bei Karte und Express), ohne Ausnahme. */
const metaIds = () => marketingAllowed() ? { fbp: cookie("_fbp"), fbc: cookie("_fbc") || (utmParams().fbclid ? `fb.1.${Date.now()}.${utmParams().fbclid}` : "") } : { fbp: "", fbc: "" };

/** Unter 18: kein Onlineabschluss, Hinweis mit WhatsApp-Knopf (Express-Block und Formular). */
export const MINOR_TEXT = "Onlineabschluss nur ab 18 Jahren";
export function MinorNotice({ offerName }: { offerName: string }) {
  return (
    <div className="mt-2 border border-[#FBFF00] bg-[#2A3133] p-4">
      <p className="text-sm font-bold text-white">Unter 18? Dann geht es persönlich weiter.</p>
      <p className="mt-1 text-xs leading-relaxed text-white/70">Für den Vertrag brauchen wir die Unterschrift eines Erziehungsberechtigten. Komm mit ihm ins Studio, wir machen den Rest vor Ort.</p>
      <a href={`${WHATSAPP}?text=${encodeURIComponent(`Hi, ich bin unter 18 und möchte ${offerName} abschließen. Wann kann ich mit meinen Eltern vorbeikommen?`)}`} target="_blank" rel="noopener noreferrer" className="campaign-button mt-3 inline-flex min-h-11 items-center gap-2 bg-[#FBFF00] px-5 py-2.5 text-xs font-bold uppercase tracking-[0.14em] text-black hover:bg-white">Termin per WhatsApp</a>
    </div>
  );
}
export interface ResumeData { token: string; firstName: string; lastName: string; email: string; phone: string; months?: number | null; leadUuid?: string; customerNumber?: string; utm?: string }
/** Quelle der Sitzung, auf der Einstiegsseite bestimmt (lib/events.ts), auch wenn der Weg über die Startseite führt.
    Nur beim Absenden aufrufen: sichert die Quelle dann im Tab (übersteht Neuladen bis Schritt 3). */
export const utmSource = (withContent = false): string => landingSource(withContent, true);

interface Form { firstName: string; lastName: string; email: string; phone: string; birthDate: string; street: string; streetNumber: string; zipCode: string; city: string; startDate: string; iban: string; accountHolder: string }
type Errors = Partial<Record<keyof Form, string>>;

/** Nächster Montag als YYYY-MM-DD (heute Montag → in einer Woche). */
export function nextMonday(from = new Date()) {
  const d = new Date(from); d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7));
  return d.toISOString().slice(0, 10);
}
const today = () => { const d = new Date(); d.setHours(12, 0, 0, 0); return d.toISOString().slice(0, 10); };
/** Vertragsbeginn wie in Magicline (Boris 27.11.2026): steht das Angebot dort auf CONTRACT_CONCLUSION, beginnt die Mitgliedschaft am Tag des
 *  Abschlusses, ohne Datumsfeld. Andere Einstellungen: wie bisher frei wählbar, vorbelegt mit dem nächsten Montag. */
export const startsAtConclusion = (term?: RateBundleTerm | null) => term?.contractStartType === "CONTRACT_CONCLUSION";
/** Start wählbar, online und am iPad (Boris 27.11.2026): sofort (heute) oder später, höchstens 8 Wochen nach heute ("Deal sichern").
 *  Magicline steht auf CONTRACT_CONCLUSION, nimmt aber ein späteres Startdatum an (defaultContractStartDate ist nur die Vorgabe). */
export const START_WINDOW_DAYS = 56;
export const addDaysIso = (iso: string, days: number) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + days); d.setHours(12, 0, 0, 0); return d.toISOString().slice(0, 10); };
export const maxStart = () => addDaysIso(today(), START_WINDOW_DAYS);
/** Startdatum ins Fenster holen: vor heute → heute, nach 8 Wochen → letzter erlaubter Tag. */
export const clampStart = (iso: string) => (!iso || iso < today() ? today() : iso > maxStart() ? maxStart() : iso);
const fmtLong = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" });
/** Vertragsbeginn für einen Abschluss genau jetzt (für den Express-Abschluss ohne Formular). */
export const contractStart = (term?: RateBundleTerm | null) => (startsAtConclusion(term) ? today() : nextMonday());
/* Geburtsdatum mit Startwert 01.01.1990, damit der native Datumswähler auf mobil dort beginnt (Vorgabe Boris 27.09.2026). */
const emptyForm = (): Form => ({ firstName: "", lastName: "", email: "", phone: "", birthDate: "1990-01-01", street: "", streetNumber: "", zipCode: "", city: "", startDate: today(), iban: "", accountHolder: "" });
const PERSIST: (keyof Form)[] = ["firstName", "lastName", "email", "phone", "birthDate", "street", "streetNumber", "zipCode", "city", "startDate", "accountHolder"];
const newToken = () => { const a = "abcdefghijkmnpqrstuvwxyz23456789"; let s = ""; for (const x of crypto.getRandomValues(new Uint8Array(24))) s += a[x % a.length]; return s; };
const fmtDe = (iso: string) => (iso ? new Date(iso + "T12:00:00").toLocaleDateString("de-DE") : "");
const formatIban = (raw: string) => raw.replace(/[^A-Za-z0-9]/g, "").toUpperCase().replace(/(.{4})(?=.)/g, "$1 ").slice(0, 42);

function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <div data-err={error ? "1" : undefined}>
      <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-white/55">{label}</label>
      {children}
      {error ? <p className="mt-1.5 flex items-center gap-1 text-xs font-bold text-[#FBFF00]"><AlertCircle className="h-3 w-3" /> {error}</p> : hint ? <p className="mt-1.5 text-[11px] text-white/40">{hint}</p> : null}
    </div>
  );
}
function Input(p: { value: string; onChange: (v: string) => void; placeholder?: string; type?: string; inputMode?: "text" | "email" | "tel" | "numeric" | "decimal"; autoComplete?: string; hasError?: boolean; min?: string; max?: string; onFocus?: () => void; ok?: boolean; className?: string }) {
  return (
    <div className="relative">
      <input type={p.type || "text"} inputMode={p.inputMode} autoComplete={p.autoComplete} value={p.value} min={p.min} max={p.max} onFocus={p.onFocus} onChange={e => p.onChange(e.target.value)} placeholder={p.placeholder}
        className={`campaign-field min-h-[52px] text-base ${p.className || ""} ${p.hasError ? "!border-[#FBFF00]" : p.ok ? "!border-emerald-400" : ""}`} />
      {p.ok && <Check className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-400" />}
    </div>
  );
}
function DoneCard({ n, title, summary, onEdit, wrap }: { n: number; title: string; summary: string; onEdit: () => void; wrap?: boolean }) {
  return (
    <div className="flex items-start gap-3 border border-white/10 bg-[#141a1b] px-4 py-3">
      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center bg-[#FBFF00]"><Check className="h-3 w-3 text-black" /></span>
      <div className="min-w-0 flex-1"><p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/50">Schritt {n} · {title}</p><p className={`mt-0.5 text-sm text-white/80 ${wrap ? "break-words" : "truncate"}`}>{summary}</p></div>
      <button type="button" onClick={onEdit} className="flex shrink-0 items-center gap-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#FBFF00] hover:text-white"><Pencil className="h-3 w-3" /> Bearbeiten</button>
    </div>
  );
}

/* Vor Ort: steht in Schritt 1 noch der übernommene Interessent? Anderer Name, oder E-Mail und Handy beide anders = andere Person. */
const normText = (v: string) => v.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
const normPhone = (v: string) => {
  const t = v.replace(/\(0\)/g, "").trim(), d = t.replace(/\D/g, "");
  if (/^\+\s*49/.test(t)) return "0" + d.slice(2);
  if (d.startsWith("0049")) return "0" + d.slice(4);
  return d.startsWith("49") && d.length > 10 ? "0" + d.slice(2) : d;
};
/* Ein in Magicline leeres Feld, das der Kunde ausfüllt, ist keine Änderung (Prüfung 26.11.2026, Runde 2) */
const contactChanged = (p: Prefill, f: { email: string; phone: string }) => ({
  email: !!normText(p.email) && normText(p.email) !== normText(f.email), phone: !!normPhone(p.phone) && normPhone(p.phone) !== normPhone(f.phone) });
function otherPerson(p: Prefill, f: { firstName: string; lastName: string; email: string; phone: string }) {
  if (normText(p.firstName) !== normText(f.firstName) || normText(p.lastName) !== normText(f.lastName)) return true;
  const c = contactChanged(p, f);
  return c.email && c.phone;
}
export interface PosOptions { staff: string; startDate: string }
export interface SummaryRow { label: string; value: string }
/** Formular eines Tarifs der Tarifleiter (src/config/offers.ts) */
export type TariffCheckoutPath = `/mitgliedschaft/${TariffKey}`;
export const isTariffCheckoutPath = (p: string): p is TariffCheckoutPath => p.startsWith("/mitgliedschaft/");
export default function StartCheckout({ term, offerName, path, priceLine, months, resume, onStepChange, pos, onSuccess, summary, cancelNote, startToday, successPath = "/danke", utmContent, notes, prefill, onStartChange, testMode, billing = "alle vier Wochen", priceUnit, trustNote, laterLabel = "Später starten, Deal sichern", laterHint }: { term: RateBundleTerm | null; offerName: string; path: "/start39" | "/back39" | "/vor-ort" | "/checkout" | "/blackweek" | "/gym29" | TariffCheckoutPath; priceLine: string; months?: 1 | 12; resume?: ResumeData | null; onStepChange?: (step: number) => void;
  /** Testmodus erlaubt (Tarif-Formulare, nicht am iPad): aktiv nur in Netlify-Vorschauen oder lokal mit localStorage skill-testmodus=1
      (src/lib/testmode.ts), geprüft bei jedem Absenden. Dann wird nichts gesendet. */ testMode?: boolean;
  /** Abrechnung im Satz zum SEPA-Mandat, Standard "alle vier Wochen", Tarife "jeden Monat". */ billing?: string;
  /** Text nach dem Preis im Knopf zum Abschließen, etwa "im Monat". */ priceUnit?: string;
  /** Eigene Zeile zur sicheren Zahlung unter den Knöpfen (Tarife: "keine Aufnahmegebühr" nur bei 0 € laut Magicline). */ trustNote?: string;
  /** Später starten (Schritt 2): Text der Wahl und Satz unter dem Datum, latest = letzter möglicher Start (etwa 24.1.2027). Standard für die
      Aktionen "Später starten, Deal sichern" und "Du sicherst dir den Deal heute. Erste Abbuchung zum Startdatum, spätestens …". Tarife
      (src/lib/tariffText.ts LATER_LABEL, laterHint): ohne "Deal", mit bestätigtem Gratismonat ohne "Erste Abbuchung zum Startdatum". */
  laterLabel?: string; laterHint?: (latest: string) => string;
  /** Zusammenfassung vor der Unterschrift: Tarif, Laufzeit, Preis, Classes, Parken. */ summary?: SummaryRow[]; cancelNote?: string;
  /** Vor-Ort-Modus (iPad): kein Interessent, kein Tracking, keine Abbrecher-Mail, Startdatum aus der Auswahl, Erfolg inline statt /danke. */
  pos?: PosOptions; onSuccess?: (r: ContractResult, info: { firstName: string; lastName: string; email: string }) => void;
  /** Vertragsstart immer am Tag des Abschlusses (contractStartType CONTRACT_CONCLUSION, z. B. Black Week): kein Datumsfeld. */ startToday?: boolean;
  /** Ziel nach dem Abschluss, Standard /danke. */ successPath?: string;
  /** utm_content zusätzlich in die Magicline-Notizen schreiben. */ utmContent?: boolean;
  /** Eigene Notizen statt "<Angebot> Website, Schritt 1 abgeschickt" und "Onlineabschluss <Angebot> Landingpage". */ notes?: { lead: string; contract: string };
  /** Vor Ort: Interessent aus Magicline (Suche im Team-Modus, components/ProbeSuche.tsx). Füllt das Formular; seine uuid wird identityToken,
      der Vertrag hängt also am selben Kunden statt an einem zweiten. */ prefill?: Prefill;
  /** Meldet den gewählten Start (YYYY-MM-DD), damit die Seite ihn neben dem Formular zeigen kann (/vor-ort, Angebotsspalte). */ onStartChange?: (iso: string) => void }) {
  const KEY = "skill-checkout-" + path.slice(1);
  const isPos = !!pos;
  /* Tarif-Formular /mitgliedschaft/<tarif>: InitiateCheckout schon in Schritt 1 (Auftrag Tarife 2027, D7) */
  const tariffForm = isTariffCheckoutPath(path);
  /* Testmodus (D16): bei jedem Absenden neu geprüft, nie am iPad. Der Hinweis erscheint erst nach dem Mount (Prerendering ohne window). */
  const testRef = useRef(!!testMode); testRef.current = !!testMode;
  const dry = () => !isPos && testRef.current && testModeActive();
  const [dryLabel, setDryLabel] = useState(false);
  useEffect(() => { setDryLabel(!isPos && !!testMode && testModeActive()); }, [testMode, isPos]);
  /* Start: sofort oder später ("Deal sichern"), bis 8 Wochen. Nur mit startToday gibt es keine Wahl (derzeit nutzt das keine Seite). */
  const onlyNow = !!startToday;
  const [startLater, setStartLater] = useState(false);
  /* Zuletzt gewähltes späteres Datum: Sofort → Später holt es zurück, auch nach Neuladen oder Laufzeitwechsel (/checkout baut das Formular neu) */
  const lastLater = useRef("");
  const navigate = useNavigate();
  const [form, setForm] = useState<Form>(emptyForm);
  const [step, setStepRaw] = useState(1);
  const [token, setToken] = useState("");
  /* Interessent aus Schritt 1: uuid wird in Schritt 3 als identityToken mitgegeben, damit derselbe Kunde den Vertrag bekommt. */
  const [lead, setLead] = useState<{ uuid: string; customerNumber: string }>({ uuid: "", customerNumber: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [apiErrorCustomer, setApiErrorCustomer] = useState("");
  /* Request und Antwort jeder Vertragsanlage ins Protokoll (Netlify Function), ohne IBAN. Scheitert still. Im Testmodus nichts.
     "contract-error" löst eine Warnmail ans Team aus (netlify/functions/lib/vertragsfehler.ts), mit pos (iPad) nicht. Ist gerade das Netz des
     Geräts weg, versucht es die offene Seite dafür noch viermal, nur aus dem Arbeitsspeicher. */
  const log = (stage: string, data: Record<string, unknown>) => {
    if (dry()) return;
    const body = JSON.stringify({ token, campaign: offerName, stage, ...data });
    const send = (waits: number[]) => { fetch("/api/checkout-log", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => { if (waits.length) setTimeout(() => send(waits.slice(1)), waits[0]); }); };
    send(stage === "contract-error" ? [15000, 30000, 60000, 120000] : []);
  };
  const [pending, setPending] = useState(false);
  const [sigError, setSigError] = useState("");
  const [submitHint, setSubmitHint] = useState("");
  const [idle, setIdle] = useState(false);
  /* Zahlart: SEPA über Magicline oder Karte/Wallet über Stripe (nur wenn ein Payment Link für das Angebot existiert, nicht vor Ort) */
  /* Entscheidung 2026-10-31: Mitgliedschaften online nur per SEPA-Lastschrift. Karte und Apple Pay gibt es nur für Einmalkäufe im Shop. */
  const cardAvailable = false as boolean;
  const [payMethod, setPayMethod] = useState<"sepa" | "card">("sepa");
  const [restored, setRestored] = useState(false);
  /* Mandatstext aus Magicline, schon ab Schritt 2 geladen, damit er in Schritt 3 steht. for = Angebot, zu dem er gehört (Wechsel am iPad).
     Kommt er erst, wenn jemand schon unterschreibt, bleibt er weg: Der Kasten schöbe das Feld unter dem Finger nach unten. */
  const bundleId = term?.rateBundleId;
  const [sepa, setSepa] = useState<{ for: number; text: string } | null>(null);
  useEffect(() => {
    if (step < 2 || payMethod !== "sepa" || !bundleId) return;
    let on = true;
    getSepaAgreement(bundleId).then(text => { if (on && text && !drawing.current && !strokes.current.length) setSepa({ for: bundleId, text }); });
    return () => { on = false; };
  }, [step, payMethod, bundleId]);
  const sepaText = sepa && sepa.for === bundleId ? sepa.text : "";
  const userNav = useRef(false);
  const stepRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  /* Preis nur aus dem rate-bundle. Ohne gültigen Preis undefined: kein Betrag im Knopf, kein value in den Ereignissen (money) */
  const price = typeof term?.price === "number" && Number.isFinite(term.price) && term.price > 0 ? term.price : undefined;
  const money = price === undefined ? {} : { value: price, currency: "EUR" };
  /* Betrag im Knopf wie sonst auf der Seite: ganze Euro ohne Komma, sonst mit zwei Nachkommastellen */
  const priceLabel = price === undefined ? "" : Number.isInteger(price) ? String(price) : price.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const priceSuffix = priceLabel ? `${priceLabel}\u00a0€${priceUnit ? " " + priceUnit : ""}` : "";
  /* Befristetes Angebot schon beendet? Geprüft beim Absenden, mit dem Datum von jetzt (src/lib/campaigns.ts, src/lib/blackweek.ts) */
  const [ended, setEnded] = useState<{ name: string; end: string } | null>(null);
  const endedOffer = (): { name: string; end: string } | null => {
    if ((path === "/blackweek" || term?.id === BLACK_WEEK.termId || /black\s*week/i.test(offerName)) && !blackWeekActive()) return { name: "Black Week", end: BLACK_WEEK.end };
    if ((path === "/start39" || term?.id === START39_TERM_ID || isStart39Offer({ name: offerName })) && !start39Active()) return { name: START39.name, end: START39.end };
    if ((path === "/back39" || isBack39Offer({ name: offerName })) && !back39Active()) return { name: BACK39.name, end: BACK39.end };
    return null;
  };
  const blockIfEnded = () => { const e = endedOffer(); if (!e) return false; setEnded(e); setPending(false); log("offer-ended", { request: { ended: e.name, step } }); return true; };
  /* Hinweis ins Bild holen: aus dem langen Formular wird eine kurze Karte, ohne Scrollen läge sie weit über dem sichtbaren Bereich und man
     sähe weiter das Angebot (Prüfung 28.11.2026, Oberkante bis -832 px). Ist er schon ganz zu sehen (iPad), bleibt die Seite stehen.
     Danach Fokus auf den Hinweis, der Knopf zum Absenden ist weg. */
  const endedRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = endedRef.current; if (!ended || !el) return;
    const r = el.getBoundingClientRect();
    if (r.top < 0 || r.bottom > window.innerHeight) el.scrollIntoView({ block: "center" });
    el.focus({ preventScroll: true });
  }, [ended]);

  /* Sitzung wiederherstellen: erst sessionStorage, dann Token aus der Erinnerungsmail (startet in Schritt 2). */
  useEffect(() => {
    try {
      const s = JSON.parse(sessionStorage.getItem(KEY) || "null");
      if (s?.form) { const sd = clampStart(String(s.form.startDate || "")); setForm(f => ({ ...f, ...s.form, startDate: sd })); setStartLater(sd > today()); if (typeof s.lastLater === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s.lastLater)) lastLater.current = s.lastLater; if (s.step > 1) setStepRaw(Math.min(3, s.step)); if (s.token) setToken(s.token); if (s.lead?.uuid) setLead(s.lead); }
    } catch {}
    setRestored(true);
  }, [KEY]);
  /* Vor Ort mit Interessent aus Magicline: Formular einmal füllen, sobald die Sitzung geladen ist. Schritt 1 nur überspringen, wenn die
     Kontaktdaten gültig sind und die uuid da ist (sonst legt erst Schritt 1 den Interessenten an); Schritt 2 nur, wenn Magicline Geburtsdatum
     (volljährig) und vollständige Adresse hat und der Start nicht in der Vergangenheit liegt. Der Kunde sieht alles in den erledigten Schritten,
     auch Handy und Geburtsdatum, und kann es dort ändern. Es gilt nur, was bei der Übergabe schon da war: eine Antwort, die erst danach kommt,
     ändert nichts mehr (Prüfung 26.11.2026). */
  const initialPrefill = useRef(isPos ? prefill : undefined);
  const fromMagicline = useRef("");
  useEffect(() => {
    const p = initialPrefill.current;
    if (!restored || !p || fromMagicline.current) return;
    fromMagicline.current = p.uuid || p.email || "ja";
    const fill: Partial<Form> = {};
    for (const k of ["firstName", "lastName", "email", "phone", "birthDate", "street", "streetNumber", "zipCode", "city"] as const) if (p[k]?.trim()) fill[k] = p[k].trim();
    setForm(f => ({ ...f, ...fill }));
    if (!p.uuid) return;
    setLead({ uuid: p.uuid, customerNumber: p.customerNumber || "" });
    const contactOk = !!(p.firstName.trim() && p.lastName.trim() && /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(p.email.trim()) && p.phone.replace(/\D/g, "").length >= 8);
    const adult = /^\d{4}-\d{2}-\d{2}$/.test(p.birthDate) && (Date.now() - new Date(p.birthDate).getTime()) / 31557600000 >= 18;
    const addressOk = !!(p.street.trim() && p.streetNumber.trim() && /^\d{5}$/.test(p.zipCode.trim()) && p.city.trim());
    const startOk = !!startToday || (!!pos?.startDate && pos.startDate >= today() && pos.startDate <= maxStart());
    if (contactOk) { setToken(t => t || newToken()); setStepRaw(adult && addressOk && startOk ? 3 : 2); }
  }, [restored]); // eslint-disable-line react-hooks/exhaustive-deps
  /* Notiz im Vertrag: nur wenn er wirklich am übernommenen Interessenten hängt; geänderte Kontaktdaten markieren, damit das Team sie prüft */
  const prospectNote = () => {
    const p = initialPrefill.current;
    if (!p?.uuid || lead.uuid !== p.uuid) return "";
    const c = contactChanged(p, form);
    const addr = (["birthDate", "street", "streetNumber", "zipCode", "city"] as const).some(k => !!p[k].trim() && normText(p[k]) !== normText(form[k]));
    return `, Daten aus Interessent in Magicline${c.email || c.phone ? ", Kontakt am iPad geändert" : ""}${addr ? ", Adresse am iPad geändert" : ""}`;
  };
  /* Im Protokoll: hat Magicline den Vertrag wirklich dem übernommenen Kunden gegeben (gleiche Kundennummer) oder einen neuen angelegt? */
  const prospectMatch = (r: ContractResult) => {
    const p = initialPrefill.current;
    if (!p?.uuid || lead.uuid !== p.uuid) return undefined;
    return !p.customerNumber || !r.customerNumber ? "unbekannt" : r.customerNumber === p.customerNumber ? "gleich" : "neu";
  };
  /* Schlüssel der übernommenen Daten aus der Erinnerungsmail, bis sie im eigenen Stand gespeichert sind (Effekt unten) */
  const resumeKeyRef = useRef("");
  useEffect(() => {
    if (!resume) return;
    resumeKeyRef.current = resume.token;
    setForm(f => ({ ...f, firstName: resume.firstName || f.firstName, lastName: resume.lastName || f.lastName, email: resume.email || f.email, phone: resume.phone || f.phone }));
    setToken(resume.token); setStepRaw(s => Math.max(s, 2));
    if (resume.leadUuid) setLead({ uuid: resume.leadUuid, customerNumber: resume.customerNumber || "" });
    /* Rückkehr über die Erinnerungsmail (nur dort steht ?resume=): Quelle aus Schritt 1 behalten und markieren */
    const orig = (resume.utm || "").trim().slice(0, 170) || "unbekannt";
    setSessionSource(/Erinnerungsmail/.test(orig) ? orig : `${orig} · über Erinnerungsmail`);
    /* Gleich im Tab sichern wie beim Absenden: Der Schlüssel wird vergessen, sobald das Formular gespeichert hat, und nach einem Neuladen
       holt niemand die Daten noch einmal vom Server. Sonst stünde im Vertrag dann die Quelle des neuen Besuchs statt der aus Schritt 1. */
    landingSource(false, true); landingSource(true, true);
  }, [resume]);
  useEffect(() => {
    if (!restored) return;
    const keep: Partial<Form> = {}; for (const k of PERSIST) (keep as any)[k] = form[k];
    /* Stehen die Daten aus der Erinnerungsmail jetzt im gespeicherten Stand, wird der Schlüssel vergessen (src/lib/resumeKey.ts). Neuladen
       und Rückkehr zeigen diesen Stand mit allen Änderungen, Schritt 1 kommt nicht noch einmal vom Server. Ist der sessionStorage gesperrt,
       wirft das Speichern, der Schlüssel bleibt bis zum Neuladen im Arbeitsspeicher und die nächste Rückkehr holt die Daten noch einmal. */
    try { saveThenForget(() => sessionStorage.setItem(KEY, JSON.stringify({ step, form: keep, token, lead, lastLater: lastLater.current })), token, resumeKeyRef); } catch {}
  }, [form, step, token, lead, restored, KEY]);
  /* Abbruch in Schritt 2 oder 3 merken (Seite verlassen, Tab zu). Der Interessent aus Schritt 1 bleibt bestehen. */
  const stepRef2 = useRef(step); stepRef2.current = step;
  const tokenRef = useRef(token); tokenRef.current = token;
  /* Gesetzt, solange Magicline den Vertrag anlegt (submit). Verlässt jemand dann die Seite, weiß niemand, ob es ihn gibt: Das geht als Abschluss
     ohne Antwort ans Protokoll und damit als "Vertrag unklar" ans Team. Nicht beim Wechsel in eine andere App, da läuft die Anlage weiter. */
  const unanswered = useRef<(() => void) | null>(null);
  useEffect(() => {
    const mark = () => { if (!isPos && !dry() && stepRef2.current >= 2 && tokenRef.current) fetch("/api/checkout-lead", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: tokenRef.current, abandonedStep: stepRef2.current }), keepalive: true }).catch(() => {}); };
    const onHide = () => { if (document.visibilityState === "hidden") mark(); };
    const onLeave = () => { mark(); unanswered.current?.(); };
    window.addEventListener("pagehide", onLeave); document.addEventListener("visibilitychange", onHide);
    return () => { window.removeEventListener("pagehide", onLeave); document.removeEventListener("visibilitychange", onHide); };
  }, []);
  useEffect(() => { onStepChange?.(step); }, [step, onStepChange]);
  useEffect(() => { if (pos?.startDate) { setForm(f => ({ ...f, startDate: pos.startDate })); setStartLater(pos.startDate > today()); if (pos.startDate > today()) lastLater.current = pos.startDate; } }, [pos?.startDate]); // eslint-disable-line react-hooks/exhaustive-deps
  /* Vertragsstart am Abschlusstag: Datum immer auf heute halten, auch nach Wiederherstellung aus sessionStorage */
  useEffect(() => { if (onlyNow && form.startDate !== today()) setForm(f => ({ ...f, startDate: today() })); }, [onlyNow, form.startDate]);
  /* Sofort: heute. Später: das angezeigte Datum, sonst das zuletzt gewählte spätere, sonst der nächste Montag, immer im Fenster bis 8 Wochen.
     Tippen auf die schon gewählte Option ändert nichts: sonst sprang ein gerade geändertes Datum auf das gemerkte zurück (Prüfung 27.11.2026) */
  const later = startLater && !onlyNow;
  const chooseStart = (wantLater: boolean) => {
    if (wantLater === later) return;
    setStartLater(wantLater); setErrors(e => { if (!e.startDate) return e; const n = { ...e }; delete n.startDate; return n; });
    setForm(f => {
      if (!wantLater) { if (f.startDate > today()) lastLater.current = f.startDate; return { ...f, startDate: today() }; }
      const keep = [f.startDate, lastLater.current].find(d => !!d && d > today() && d <= maxStart());
      return { ...f, startDate: keep || clampStart(nextMonday()) };
    });
  };
  useEffect(() => { onStartChange?.(later ? form.startDate : today()); }, [later, form.startDate]); // eslint-disable-line react-hooks/exhaustive-deps
  const startLabel = later ? fmtLong(form.startDate) : `Heute, ${fmtLong(today())}`;

  const setStep = (n: number) => { userNav.current = true; setStepRaw(n); setErrors({}); setApiError(null); };
  /* Autofocus auf das erste Feld des Schritts, nur nach einem Klick des Nutzers, nicht beim Laden. */
  useEffect(() => {
    if (!userNav.current) return;
    const el = stepRef.current?.querySelector<HTMLInputElement>("input:not([type=checkbox])");
    const t = window.setTimeout(() => { el?.focus({ preventScroll: true }); stepRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }, 60);
    return () => window.clearTimeout(t);
  }, [step]);
  /* Kontoinhaber aus Schritt 1 vorbelegen */
  useEffect(() => { if (step === 3 && !form.accountHolder.trim()) setForm(f => ({ ...f, accountHolder: `${f.firstName} ${f.lastName}`.trim() })); }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  /* 60 Sekunden ohne Eingabe in Schritt 2 oder 3: dezenter WhatsApp-Hinweis unter dem Formular. */
  useEffect(() => {
    if (step < 2 || isPos) { setIdle(false); return; }
    let t = 0; const arm = () => { setIdle(false); window.clearTimeout(t); t = window.setTimeout(() => setIdle(true), 60000); };
    const el = rootRef.current; arm();
    const ev = ["input", "keydown", "pointerdown", "touchstart"] as const; ev.forEach(e => el?.addEventListener(e, arm));
    return () => { window.clearTimeout(t); ev.forEach(e => el?.removeEventListener(e, arm)); };
  }, [step]);

  const set = (k: keyof Form) => (v: string | boolean) => { setForm(f => ({ ...f, [k]: v })); setErrors(e => { if (!e[k]) return e; const n = { ...e }; delete n[k]; return n; }); };
  const validate = (s: number): Errors => {
    const e: Errors = {};
    if (s === 1) {
      if (!form.firstName.trim()) e.firstName = "Bitte Vornamen eingeben";
      if (!form.lastName.trim()) e.lastName = "Bitte Nachnamen eingeben";
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(form.email.trim())) e.email = "Bitte gültige E-Mail eingeben";
      if (form.phone.replace(/\D/g, "").length < 8) e.phone = "Bitte Handynummer eingeben";
    }
    if (s === 2) {
      if (!form.birthDate) e.birthDate = "Bitte Geburtsdatum eingeben";
      else if ((Date.now() - new Date(form.birthDate).getTime()) / 31557600000 < 18) e.birthDate = MINOR_TEXT;
      if (!form.street.trim()) e.street = "Bitte Straße eingeben";
      if (!form.streetNumber.trim()) e.streetNumber = "Nr. fehlt";
      if (!/^\d{5}$/.test(form.zipCode.trim())) e.zipCode = "5-stellige PLZ";
      if (!form.city.trim()) e.city = "Bitte Ort eingeben";
      /* Sofort: immer heute, auch wenn die Seite über Mitternacht offen war. Später: ab morgen bis höchstens 8 Wochen */
      if (later) {
        if (!form.startDate || form.startDate <= today()) e.startDate = "Startdatum ab morgen wählen, oder sofort starten";
        else if (form.startDate > maxStart()) e.startDate = "Start höchstens 8 Wochen im Voraus";
      }
    }
    if (s === 3 && payMethod === "sepa") {
      if (!ibanValid(form.iban)) e.iban = "Die IBAN ist nicht gültig";
      if (!form.accountHolder.trim()) e.accountHolder = "Bitte Kontoinhaber eingeben";
    }
    return e;
  };

  /* Abbrecher-Token an die Netlify Function; scheitert still, wenn die Function nicht erreichbar ist (lokaler Dev). Im Testmodus nichts.
     value = Monatsbeitrag des gewählten Terms aus dem rate-bundle: der Datensatz merkt ihn sich für die Erinnerungsmail der Tarife. */
  const saveLead = (tok: string, extra: Record<string, unknown> = {}) => dry() ? Promise.resolve() : fetch("/api/checkout-lead", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: tok, path, firstName: form.firstName.trim(), lastName: form.lastName.trim(), email: form.email.trim(), phone: form.phone.trim(), months, value: term?.price, utm: utmSource(true), offer: offerName, ...extra }) }).catch(() => {});

  const submitStep1 = () => {
    if (blockIfEnded()) return;
    const e = validate(1); setErrors(e); if (Object.keys(e).length) return;
    const tok = token || newToken(); setToken(tok);
    /* Eigene Eingaben: Ein noch offener Link aus der Erinnerungsmail (etwa nach gescheiterter erster Abfrage) ersetzt sie nicht mehr */
    if (!isPos) keepOwnEntry(window.location.pathname, tok);
    /* Am Tresen ebenfalls als Interessent anlegen: so taucht jeder Abschluss in Magicline unter Interessenten → Eingang auf und wird mit dem Vertrag "Gewonnen". */
    if (isPos) {
      /* Übernommener Interessent, aber jetzt steht eine andere Person in Schritt 1 (anderer Name, oder E-Mail und Handy beide anders, etwa nach
         einem falschen Treffer bei gleichem Namen): nicht an dessen Datensatz hängen und seine Adresse und sein Geburtsdatum nicht weiterverwenden,
         sondern wie ohne Suche einen neuen Interessenten anlegen. Korrigiert dieselbe Person nur E-Mail oder Handy, bleibt sie verknüpft. */
      const pf = initialPrefill.current, swap = !!(pf?.uuid && lead.uuid === pf.uuid && otherPerson(pf, form));
      if (swap && pf) {
        const keep = (k: "birthDate" | "street" | "streetNumber" | "zipCode" | "city", v: string) => (pf[k] && v.trim() === pf[k].trim() ? "" : v);
        setLead({ uuid: "", customerNumber: "" });
        setForm(f => ({ ...f, birthDate: keep("birthDate", f.birthDate), street: keep("street", f.street), streetNumber: keep("streetNumber", f.streetNumber), zipCode: keep("zipCode", f.zipCode), city: keep("city", f.city), accountHolder: "" }));
        log("prospect-switch", {});
      }
      if (swap || !lead.uuid) createLead({ firstname: form.firstName.trim(), lastname: form.lastName.trim(), email: form.email.trim(), phone: form.phone.trim(), notes: `${offerName} vor Ort (iPad)${pos?.staff ? ", Berater:in " + pos.staff : ""}` })
        .then(l => { if (l.uuid) setLead({ uuid: l.uuid, customerNumber: l.customerNumber }); log("lead", { response: { status: l.status, customerNumber: l.customerNumber, uuid: !!l.uuid } }); })
        .catch(e => log("lead-error", { error: String(e?.message || e) }));
      setStep(2); return;
    }
    /* Testmodus: kein Interessent, kein Abbrecher-Token, kein Tracking */
    if (dry()) { setStep(2); return; }
    /* Interessent in Magicline, einmal je Sitzung. Notiz mit Quelle; die uuid macht ihn in Schritt 3 zum Mitglied. */
    if (!lead.uuid) {
      createLead({ firstname: form.firstName.trim(), lastname: form.lastName.trim(), email: form.email.trim(), phone: form.phone.trim(), notes: `${notes?.lead || `${offerName} Website, Schritt 1 abgeschickt`}, Quelle: ${utmSource(utmContent)}` })
        .then(l => { if (l.uuid) { setLead({ uuid: l.uuid, customerNumber: l.customerNumber }); saveLead(tok, { leadUuid: l.uuid, customerNumber: l.customerNumber }); } else saveLead(tok); log("lead", { response: { status: l.status, customerNumber: l.customerNumber, uuid: l.uuid ? "ja" : "nein" } }); })
        .catch(e => { saveLead(tok); log("lead-error", { error: String(e?.message || e) }); });
    } else saveLead(tok);
    trackOnce("lead-" + path, "Lead", { content_name: offerName, content_category: "Membership", ...money, ...utmParams() });
    /* Tarif-Formular: InitiateCheckout beim Absenden von Schritt 1, einmal je Sitzung und Tarif (D7) */
    if (tariffForm) trackOnce("ic-" + path, "InitiateCheckout", { content_name: offerName, content_category: "Membership", ...money, ...utmParams() });
    trackCustomOnce("schritt2-" + path, "Schritt2", { content_name: offerName });
    setStep(2);
  };
  const submitStep2 = () => {
    if (blockIfEnded()) return;
    const e = validate(2); setErrors(e); if (Object.keys(e).length) return;
    /* Zahlungsschritt erreicht: InitiateCheckout, einmal je Sitzung (Tarif-Formulare schon in Schritt 1) */
    if (!isPos && !dry()) { if (!tariffForm) trackOnce("ic-" + path, "InitiateCheckout", { content_name: offerName, content_category: "Membership", ...money, ...utmParams() }); trackCustomOnce("schritt3-" + path, "Schritt3", { content_name: offerName }); }
    setStep(3);
  };
  const onIban = (v: string) => { const f = formatIban(v); set("iban")(f); setApiError(null); };
  const onFirstFocus = () => {};

  /* Unterschrift: Striche auf Canvas, Export als SVG (Base64) für Magicline. */
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<number[][][]>([]); const cur = useRef<number[][]>([]); const drawing = useRef(false);
  useEffect(() => {
    if (step !== 3) return; const c = canvasRef.current; if (!c) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2); c.width = c.offsetWidth * dpr; c.height = c.offsetHeight * dpr;
    const ctx = c.getContext("2d")!; ctx.scale(dpr, dpr); strokes.current = [];
    const pos = (e: PointerEvent) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const down = (e: PointerEvent) => { drawing.current = true; cur.current = [pos(e)]; c.setPointerCapture(e.pointerId); e.preventDefault(); };
    const move = (e: PointerEvent) => { if (!drawing.current) return; const p = pos(e); const a = cur.current[cur.current.length - 1]; cur.current.push(p); ctx.lineWidth = 2.2; ctx.lineCap = "round"; ctx.strokeStyle = "#fff"; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(p[0], p[1]); ctx.stroke(); e.preventDefault(); };
    const up = () => { if (drawing.current && cur.current.length > 1) { strokes.current.push(cur.current); setSigError(""); } drawing.current = false; };
    c.addEventListener("pointerdown", down); c.addEventListener("pointermove", move); c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up); c.addEventListener("pointerleave", up);
    return () => { c.removeEventListener("pointerdown", down); c.removeEventListener("pointermove", move); c.removeEventListener("pointerup", up); c.removeEventListener("pointercancel", up); c.removeEventListener("pointerleave", up); };
  }, [step]);
  const clearSig = () => { strokes.current = []; const c = canvasRef.current; if (c) c.getContext("2d")!.clearRect(0, 0, c.width, c.height); };
  const sigSvg = () => { const c = canvasRef.current!; const w = c.offsetWidth, h = c.offsetHeight; const paths = strokes.current.map(s => `<path d="M${s.map(p => p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" L")}" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round"/>`).join(""); return btoa(unescape(encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${paths}</svg>`))); };

  const submit = async () => {
    /* Angebot beendet (Tab über Mitternacht offen): kein Vertrag, createContract wird nicht aufgerufen */
    if (blockIfEnded()) return;
    /* Start noch einmal prüfen: blieb die Seite über Nacht offen, kann ein gewähltes späteres Datum inzwischen vorbei sein (Prüfung 27.11.2026) */
    if (later && (form.startDate <= today() || form.startDate > maxStart())) { setStep(2); setErrors({ startDate: form.startDate <= today() ? "Dein Startdatum ist inzwischen vorbei. Bitte neu wählen oder sofort starten." : "Start höchstens 8 Wochen im Voraus" }); return; }
    const e = validate(3); setErrors(e); setSigError(strokes.current.length ? "" : "Bitte unterschreibe im Feld");
    if (Object.keys(e).length || !strokes.current.length) {
      /* Fehler stehen oft weit oberhalb des Knopfs (IBAN, Kontoinhaber): Hinweis direkt am Knopf und zum ersten Fehler springen */
      const missing = [...Object.values(e), ...(strokes.current.length ? [] : ["Unterschrift fehlt"])];
      setSubmitHint(missing.join(" · "));
      window.setTimeout(() => { const el = document.querySelector<HTMLElement>("[data-err]"); if (el) { el.scrollIntoView({ behavior: "smooth", block: "center" }); el.querySelector("input")?.focus({ preventScroll: true }); } }, 50);
      return;
    }
    setSubmitHint("");
    if (!term) { setApiError("Das Angebot ist gerade nicht erreichbar. Bitte lade die Seite neu."); return; }
    /* Testmodus (D16): kein Vertrag, nichts gesendet. Wie nach einem echten Abschluss weiter zur Dankeseite, Vertragsnummer TEST. */
    if (dry()) {
      const startTest = later ? form.startDate : today();
      try { sessionStorage.setItem("skill-contract", JSON.stringify({ offer: offerName, cid: TEST_CONTRACT, name: form.firstName.trim(), start: startTest, price: term.price, months, path, test: true })); sessionStorage.removeItem(KEY); } catch {}
      forgetResume();
      /* Vertragsnummer nicht in die Adresse (Pixel und Google-Tag schicken sie mit), sondern direkt an die Dankeseite (src/lib/urlSecrets.ts) */
      handOver(successPath, { vertrag: TEST_CONTRACT });
      navigate(`${successPath}?offer=${encodeURIComponent(offerName)}`);
      return;
    }
    /* Zahlungsdaten abgeschickt: AddPaymentInfo, einmal je Sitzung */
    if (!isPos) trackOnce("payment-" + path, "AddPaymentInfo", { content_name: offerName, ...money, payment: payMethod, ...utmParams() });
    setPending(true); setApiError(null); setApiErrorCustomer("");
    const sig = sigSvg();
    /* Start am Abschlusstag: heute zum Zeitpunkt des Absendens, nicht der Stand beim Laden der Seite */
    const startDate = later ? form.startDate : today();
    if (payMethod === "card") {
      /* Karte, Apple Pay, Google Pay: Vertragsdaten sichern, dann zu Stripe. Der Webhook legt den Magicline-Vertrag nach der Zahlung an, /danke wartet darauf. */
      const tok = token || newToken(); if (!token) setToken(tok);
      try {
        const r = await fetch("/api/checkout-lead", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: tok, path, firstName: form.firstName.trim(), lastName: form.lastName.trim(), email: form.email.trim(), phone: form.phone.trim(), months, utm: utmSource(true), offer: offerName, leadUuid: lead.uuid || undefined, customerNumber: lead.customerNumber || undefined }) });
        if (!r.ok) throw new Error("Sitzung konnte nicht gespeichert werden");
        const r2 = await fetch("/api/checkout-lead", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: tok, card: { rateBundleTermId: term.id, startDate, dob: form.birthDate, street: form.street.trim(), houseNumber: form.streetNumber.trim(), zip: form.zipCode.trim(), city: form.city.trim(), signatureSvgBase64: sig, price: term.price, offerName, sourceUrl: location.href, consent: consentForServer(), ...metaIds() } }) });
        if (!r2.ok) throw new Error("Vertragsdaten konnten nicht gespeichert werden");
        try { sessionStorage.setItem("skill-contract-pending", JSON.stringify({ token: tok, offer: offerName, name: form.firstName.trim(), start: startDate, price: term.price })); } catch {}
        log("card-redirect", { request: { rateBundleTermId: term.id, startDate, price: term.price, payment: "card", identityToken: lead.uuid || null, consent: consentForServer() } });
        window.location.href = membershipPaymentLink(offerName, tok, form.email.trim())!;
      } catch (ex: any) { setApiError(String(ex?.message || ex)); setPending(false); }
      return;
    }
    const request = { rateBundleTermId: term.id, startDate, price: term.price, identityToken: lead.uuid || null, leadCustomerNumber: lead.customerNumber || null, signatureChars: sig.length, strokes: strokes.current.length, firstname: form.firstName.trim(), lastname: form.lastName.trim(), email: form.email.trim(), phone: form.phone.trim(), dob: form.birthDate, zip: form.zipCode.trim(), city: form.city.trim(), accountHolder: form.accountHolder.trim(), ibanValid: ibanValid(form.iban), sepaText: !!sepaText, ...(isPos ? { pos: true } : {}) };
    unanswered.current = () => log("contract-error", { request, response: null, error: "Seite verlassen, bevor Magicline geantwortet hat" });
    try {
      const r: ContractResult = await createContract({
        rateBundleTermId: term.id, startDate, signatureSvgBase64: sig,
        /* identityToken nur am Tresen (Interessent von Hand gewählt). Online nie: am 30.11.2026 hat ein Online-Abschluss über die
           Erinnerungsmail mit identityToken den Kunden 1-9093 (Theke-Vertrag eines anderen Mitglieds) überschrieben. Ohne Token legt Magicline einen neuen Kunden an. */
        identityToken: isPos ? lead.uuid || undefined : undefined, notes: isPos ? `Abschluss vor Ort (iPad)${pos?.staff ? ", Berater:in " + pos.staff : ""}, ${offerName}${prospectNote()}` : `${notes?.contract || `Onlineabschluss ${offerName} Landingpage`}, Quelle: ${utmSource(utmContent)}`,
        firstname: form.firstName.trim(), lastname: form.lastName.trim(), email: form.email.trim(), phone: form.phone.trim(), dob: form.birthDate,
        street: form.street.trim(), houseNumber: form.streetNumber.trim(), zip: form.zipCode.trim(), city: form.city.trim(), accountHolder: form.accountHolder.trim(), iban: form.iban,
      });
      unanswered.current = null;
      /* Nur mit Vertrags-ID von Magicline geht es weiter. createContract wirft sonst. */
      log("contract-ok", { request: { ...request, prospect: prospectMatch(r), consent: consentForServer(), fbp: !!metaIds().fbp, fbc: !!metaIds().fbc }, response: { status: r.status, contractId: r.contractId, customerId: r.customerId, customerNumber: r.customerNumber, paymentUrl: r.paymentUrl, followUpActionToken: r.followUpActionToken, raw: r.raw } });
      if (isPos) { const info = { firstName: form.firstName.trim(), lastName: form.lastName.trim(), email: form.email.trim() }; try { sessionStorage.removeItem(KEY); } catch {} setForm(emptyForm()); setStepRaw(1); setToken(""); clearSig(); onSuccess?.(r, info); return; }
      /* Vertrag bestätigt: Abbrecher-Token schließen und Purchase serverseitig (Conversions API) mit derselben event_id anstoßen */
      if (token) fetch("/api/checkout-lead", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, done: true, contractId: r.contractId, customerId: r.customerId, customerNumber: r.customerNumber, startDate, value: term.price, path, offer: offerName, months, consent: consentForServer(), sourceUrl: location.href, zip: form.zipCode.trim(), city: form.city.trim(), ...metaIds() }), keepalive: true }).catch(() => {});
      /* months und path für die Dankeseite der Tarife (/mitgliedschaft/danke: Laufzeit, Purchase), die anderen Dankeseiten lesen sie nicht */
      try { sessionStorage.setItem("skill-contract", JSON.stringify({ offer: offerName, cid: r.contractId, customer: r.customerNumber, name: form.firstName.trim(), start: startDate, price: term.price, months, path, t: token || undefined })); sessionStorage.removeItem(KEY); } catch {}
      /* Schlüssel aus der Erinnerungsmail gleich mit vergessen (src/lib/resumeKey.ts), nicht erst, wenn der Server den Kauf als abgeschlossen führt */
      forgetResume();
      /* Verlangt Magicline noch einen Zahlungsschritt, dorthin statt auf /danke. */
      if (r.paymentUrl) { window.location.href = r.paymentUrl; return; }
      /* Purchase (Meta) und Conversion (Google) feuern auf /danke, erst jetzt. Vertragsnummer wie im Testmodus über handOver, nicht über die Adresse. */
      handOver(successPath, { vertrag: String(r.contractId) });
      navigate(`${successPath}?offer=${encodeURIComponent(offerName)}`);
    } catch (ex: any) {
      unanswered.current = null;
      const res: ContractResult | undefined = ex?.result;
      const msg = String(ex?.message || ex);
      log("contract-error", { request, response: res ? { status: res.status, contractId: res.contractId, customerId: res.customerId, customerNumber: res.customerNumber, raw: res.raw } : null, error: msg });
      setApiError(msg); setApiErrorCustomer(res?.customerNumber || "");
      /* Kunde bleibt Interessent mit Notiz, damit das Team nachfasst. */
      if (!lead.uuid) createLead({ firstname: form.firstName.trim(), lastname: form.lastName.trim(), email: form.email.trim(), phone: form.phone.trim(), notes: `Checkout Fehler ${offerName}: ${msg}${res?.customerNumber ? ` (Kunde ${res.customerNumber} angelegt, kein Vertrag)` : ""}`.slice(0, 300) }).catch(() => {});
      if (!isPos) trackCustom("CheckoutError", { content_name: offerName });
    } finally { setPending(false); }
  };

  const btn = "campaign-button flex min-h-14 w-full items-center justify-center gap-2 bg-[#FBFF00] px-4 py-4 text-center text-sm font-bold uppercase leading-snug tracking-[0.1em] text-black sm:px-6 sm:tracking-[0.14em] hover:bg-white disabled:opacity-60";
  const trust = <p className="campaign-mono mt-3 text-center text-[10px] uppercase tracking-[0.16em] text-white/45">{trustNote ?? (cardAvailable ? "Sicher bezahlen per Karte, Apple Pay, Google Pay oder SEPA · keine Gebühr" : "Sicher bezahlen per SEPA-Lastschrift · keine Gebühr")}</p>;
  const contactNote = <p className="mt-2 text-center text-[11px] text-white/45">Wir melden uns bei Fragen per WhatsApp oder E-Mail. <Link to="/datenschutz" target="_blank" className="underline hover:text-white">Datenschutz</Link></p>;
  const ibanOk = ibanValid(form.iban);

  /* Angebot beim Absenden schon beendet: statt der Schritte nur der Hinweis. Am iPad ohne Link nach außen, dort übernimmt das Team. */
  if (ended) return (
    <div ref={rootRef} className="border border-white/10 bg-[#1a2224] p-5 md:p-7">
      <div ref={endedRef} role="alert" tabIndex={-1} className="border-2 border-[#FBFF00] bg-[#2A3133] p-5 focus:outline-none">
        <p className="font-bold uppercase tracking-[0.12em] text-white">{endedTitle(ended.name)}</p>
        <p className="mt-3 text-sm leading-relaxed text-white/70">{isPos ? `${endedSince(ended.end)} Bitte gib das iPad an das Team zurück.` : endedText(ended.end)} Es wurde kein Vertrag angelegt und nichts abgebucht.</p>
        {!isPos && <Link to="/probetraining" className="campaign-button mt-5 inline-flex min-h-12 items-center gap-3 bg-[#FBFF00] px-6 py-3 text-sm font-bold uppercase tracking-[0.16em] text-black hover:bg-white">Probetraining buchen</Link>}
      </div>
    </div>
  );

  return (
    <div ref={rootRef} className="border border-white/10 bg-[#1a2224] p-5 md:p-7">
      {dryLabel && <p role="status" className="campaign-mono mb-4 inline-block border border-[#FBFF00] px-2 py-1 text-[10px] uppercase tracking-[0.16em] text-[#FBFF00]">{TEST_LABEL}</p>}
      <div className="mb-5 flex items-end justify-between gap-4">
        <div><h2 className="campaign-display text-3xl uppercase leading-none md:text-4xl">{isPos ? "Vertrag in drei Schritten." : "Dein Start in drei Schritten."}</h2><p className="mt-2 text-xs text-white/50">{offerName} · {priceLine}</p></div>
        <p className="campaign-mono shrink-0 text-[10px] uppercase tracking-[0.16em] text-[#FBFF00]">{step} von 3</p>
      </div>
      <div className="mb-6 flex gap-1" aria-hidden="true">{[1, 2, 3].map(i => <div key={i} className={`h-1 flex-1 ${i <= step ? "bg-[#FBFF00]" : "bg-white/10"}`} />)}</div>

      <div className="space-y-3">
        {/* Am iPad auch Handy und Geburtsdatum: dort können Schritte aus Magicline übersprungen sein, der Kunde soll alles sehen, was er unterschreibt */}
        {step > 1 && <DoneCard n={1} title="Kontakt" summary={`${form.firstName} ${form.lastName} · ${form.email}${isPos ? ` · ${form.phone}` : ""}`} onEdit={() => setStep(1)} wrap={isPos} />}
        {step > 2 && <DoneCard n={2} title="Adresse & Start" summary={`${form.street} ${form.streetNumber}, ${form.zipCode} ${form.city} · Start ${later ? fmtDe(form.startDate) : `heute, ${fmtDe(today())}`}${isPos ? ` · Geboren ${fmtDe(form.birthDate)}` : ""}`} onEdit={() => setStep(2)} wrap={isPos} />}

        {step === 1 && (
          <div ref={stepRef} className="scroll-mt-4 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Vorname" error={errors.firstName}><Input value={form.firstName} onChange={set("firstName")} onFocus={onFirstFocus} placeholder="Max" autoComplete="given-name" hasError={!!errors.firstName} /></Field>
              <Field label="Nachname" error={errors.lastName}><Input value={form.lastName} onChange={set("lastName")} onFocus={onFirstFocus} placeholder="Muster" autoComplete="family-name" hasError={!!errors.lastName} /></Field>
            </div>
            <Field label="E-Mail" error={errors.email}><Input type="email" inputMode="email" autoComplete="email" value={form.email} onChange={set("email")} onFocus={onFirstFocus} placeholder="max@beispiel.de" hasError={!!errors.email} /></Field>
            <Field label="Handy" error={errors.phone}><Input type="tel" inputMode="tel" autoComplete="tel" value={form.phone} onChange={set("phone")} onFocus={onFirstFocus} placeholder="+49 151 …" hasError={!!errors.phone} /></Field>
            <button type="button" onClick={submitStep1} className={btn}>Weiter zu Schritt 2</button>
            {trust}
            {!isPos && contactNote}
          </div>
        )}

        {step === 2 && (
          <div ref={stepRef} className="scroll-mt-4 space-y-4">
            <Field label="Geburtsdatum" error={errors.birthDate === MINOR_TEXT ? undefined : errors.birthDate}><Input type="date" autoComplete="bday" placeholder="TT.MM.JJJJ" value={form.birthDate} onChange={set("birthDate")} min="1920-01-01" max={today()} hasError={!!errors.birthDate} className="campaign-date" />{errors.birthDate === MINOR_TEXT && <MinorNotice offerName={offerName} />}</Field>
            <div className="grid grid-cols-[1fr_88px] gap-3">
              <Field label="Straße" error={errors.street}><Input value={form.street} onChange={set("street")} autoComplete="address-line1" placeholder="Musterstraße" hasError={!!errors.street} /></Field>
              <Field label="Nr." error={errors.streetNumber}><Input value={form.streetNumber} onChange={set("streetNumber")} placeholder="12a" hasError={!!errors.streetNumber} /></Field>
            </div>
            <div className="grid grid-cols-[104px_1fr] gap-3">
              <Field label="PLZ" error={errors.zipCode}><Input inputMode="numeric" autoComplete="postal-code" value={form.zipCode} onChange={v => set("zipCode")(v.replace(/\D/g, "").slice(0, 5))} placeholder="50667" hasError={!!errors.zipCode} /></Field>
              <Field label="Ort" error={errors.city}><Input value={form.city} onChange={set("city")} autoComplete="address-level2" placeholder="Köln" hasError={!!errors.city} /></Field>
            </div>
            {/* Start: sofort oder später mit Wunschdatum bis 8 Wochen, "Deal sichern" (Boris 27.11.2026). Tarife ohne "Deal" (laterLabel, laterHint) */}
            {onlyNow ? <p className="border-l-4 border-[#FBFF00] bg-[#2A3133] px-4 py-3 text-xs leading-relaxed text-white/75">Dein Vertrag startet heute, am Tag des Abschlusses.</p> : (
              <div>
                <p className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-white/55">Start</p>
                <div className="grid gap-px bg-white/15 sm:grid-cols-2" role="radiogroup" aria-label="Start">
                  {([[false, "Sofort starten", `Heute, ${fmtLong(today())}`], [true, laterLabel, `Wunschtermin bis ${fmtLong(maxStart())}`]] as const).map(([v, t, sub]) => { const active = later === v; return (
                    <button key={t} type="button" role="radio" aria-checked={active} onClick={() => chooseStart(v)} className={`campaign-button flex min-h-[64px] flex-col items-start justify-center p-3 text-left ${active ? "bg-[#FBFF00] text-black" : "bg-[#2A3133] text-white hover:bg-[#33403f]"}`}>
                      <span className="text-xs font-bold uppercase tracking-[0.08em]">{t}</span><span className={`mt-1 text-[11px] ${active ? "text-black/70" : "text-white/55"}`}>{sub}</span>
                    </button>
                  ); })}
                </div>
                {later && <div className="mt-3"><Field label="Startdatum" error={errors.startDate} hint={laterHint ? laterHint(fmtDe(maxStart())) : `Du sicherst dir den Deal heute. Erste Abbuchung zum Startdatum, spätestens ${fmtDe(maxStart())}.`}><Input type="date" value={form.startDate} onChange={set("startDate")} min={addDaysIso(today(), 1)} max={maxStart()} hasError={!!errors.startDate} className="campaign-date" /></Field></div>}
              </div>
            )}
            <button type="button" onClick={submitStep2} className={btn}>Weiter zur Zahlung</button>
            {trust}
          </div>
        )}

        {step === 3 && (
          <div ref={stepRef} className="scroll-mt-4 space-y-4">
            {cardAvailable && (
              <div className="grid grid-cols-2 gap-px bg-white/15" role="radiogroup" aria-label="Zahlart">
                {([["sepa", "SEPA-Lastschrift", "IBAN, Abbuchung alle 4 Wochen"], ["card", "Karte · Apple Pay · Google Pay", "Sicher über Stripe"]] as const).map(([k, t, sub]) => { const active = payMethod === k; return (
                  <button key={k} type="button" role="radio" aria-checked={active} onClick={() => { setPayMethod(k); setErrors({}); }} className={`campaign-button flex min-h-[64px] flex-col items-start justify-center p-3 text-left ${active ? "bg-[#FBFF00] text-black" : "bg-[#2A3133] text-white"}`}>
                    <span className="text-xs font-bold uppercase tracking-[0.08em]">{t}</span><span className={`mt-1 text-[11px] ${active ? "text-black/70" : "text-white/55"}`}>{sub}</span>
                  </button>
                ); })}
              </div>
            )}
            {payMethod === "sepa" && <Field label="IBAN" error={errors.iban} hint={ibanOk ? "IBAN geprüft" : "Wird beim Tippen geprüft"}><Input inputMode="text" autoComplete="off" value={form.iban} onChange={onIban} placeholder="DE12 3456 7890 1234 5678 90" hasError={!!errors.iban} ok={ibanOk} /></Field>}
            {payMethod === "sepa" && <Field label="Kontoinhaber" error={errors.accountHolder}><Input value={form.accountHolder} onChange={set("accountHolder")} autoComplete="name" placeholder="Max Muster" hasError={!!errors.accountHolder} /></Field>}
            {/* Zusammenfassung mit dem gewählten Start, auch auf Seiten ohne eigene Zeilen (/back39): der Kunde sieht den Start vor der Unterschrift */}
            {(
              <div className="border-l-4 border-[#FBFF00] bg-[#2A3133] p-4">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/55">Zusammenfassung</p>
                <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">{[...(summary || []).filter(r => r.label !== "Start"), { label: "Start", value: startLabel }].map(r => <div key={r.label} className="contents"><dt className="text-white/50">{r.label}</dt><dd className="font-bold text-white">{r.value}</dd></div>)}</dl>
              </div>
            )}
            {payMethod === "card" && <p className="border-l-4 border-[#FBFF00] bg-[#2A3133] p-4 text-xs leading-relaxed text-white/70">Nach der Unterschrift geht es zu Stripe. Dort zahlst du das Abo per Karte, Apple Pay oder Google Pay, {priceLine}. Danach kommst du automatisch zurück.</p>}
            {payMethod === "sepa" && sepaText && (
              <div className="border border-white/15 p-4">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/55">SEPA-Lastschriftmandat</p>
                <p className="mt-2 text-xs leading-relaxed text-white/80">{sepaText}</p>
                <p className="mt-2 text-xs leading-relaxed text-white/55">Das hier genannte Unternehmen bucht deinen Beitrag ab.</p>
              </div>
            )}
            <p className="border-t border-white/10 pt-4 text-xs leading-relaxed text-white/70">Mit deiner Unterschrift {payMethod === "sepa" ? `erteilst du das SEPA-Lastschriftmandat für den Beitrag ${billing} von diesem Konto, akzeptierst` : `schließt du den Vertrag ab, zahlst den Beitrag ${billing} per Karte über Stripe, akzeptierst`} die <Link to="/agb" target="_blank" className="underline text-white hover:text-[#FBFF00]">AGB</Link> und die <Link to="/datenschutz" target="_blank" className="underline text-white hover:text-[#FBFF00]">Datenschutzerklärung</Link> und verlangst ausdrücklich, dass SKILL CGN vor Ablauf der 14-tägigen Widerrufsfrist mit der Leistung beginnt. Bei voller Erfüllung erlischt dein Widerrufsrecht, für erbrachte Leistungen kann anteiliger Wertersatz anfallen.</p>
            <div>
              <div className="mb-1.5 flex items-center justify-between"><p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/55">Unterschrift</p><button type="button" onClick={clearSig} className="flex items-center gap-1 text-[11px] text-white/45 hover:text-white"><Eraser className="h-3 w-3" /> Löschen</button></div>
              <div className={`relative border bg-black ${sigError ? "border-[#FBFF00]" : "border-white/45"}`}>
                <canvas ref={canvasRef} className={`block w-full touch-none ${isPos ? "h-64" : "h-44"}`} aria-label="Unterschriftsfeld" />
                <p className="pointer-events-none absolute bottom-2 left-3 text-[11px] text-white/35">Mit dem Finger unterschreiben</p>
              </div>
              {sigError && <p className="mt-1.5 flex items-center gap-1 text-xs font-bold text-[#FBFF00]"><AlertCircle className="h-3 w-3" /> {sigError}</p>}
              <p className="mt-1.5 text-[11px] text-white/40">Eine Unterschrift für Vertrag und SEPA-Mandat.</p>
            </div>
            {apiError && (
              <div className="border-2 border-[#FBFF00] bg-[#FBFF00]/5 px-4 py-4">
                <div className="flex items-start gap-3"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FBFF00]" /><div><p className="text-sm font-bold text-white">Der Vertrag wurde nicht angelegt.</p><p className="mt-1 text-xs leading-relaxed text-white/70">Magicline meldet: {apiError}{apiErrorCustomer ? ` Deine Daten sind als Interessent gespeichert (${apiErrorCustomer}), es wurde nichts abgebucht.` : " Es wurde nichts abgebucht."}</p></div></div>
                {!isPos && <a href={`${WHATSAPP}?text=${encodeURIComponent(`Hallo SKILL Team, mein Abschluss ${offerName} auf der Website hat nicht geklappt: ${apiError}`)}`} target="_blank" rel="noopener noreferrer" className="campaign-button mt-3 inline-flex min-h-11 items-center gap-2 bg-[#FBFF00] px-5 py-2.5 text-xs font-bold uppercase tracking-[0.14em] text-black hover:bg-white">Boris per WhatsApp schreiben</a>}
              </div>
            )}
            {submitHint && <p role="alert" className="flex items-start gap-2 border-l-4 border-[#FBFF00] bg-[#FBFF00]/10 px-3 py-2.5 text-sm font-bold text-[#FBFF00]"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> Bitte prüfen: {submitHint}</p>}
            <button type="button" onClick={submit} disabled={pending} className={btn}>{pending ? <><Loader2 className="h-4 w-4 animate-spin" /> {payMethod === "card" ? "Weiter zu Stripe …" : "Wird angelegt …"}</> : payMethod === "card" ? (priceSuffix ? `Weiter zur Kartenzahlung, ${priceSuffix}` : "Weiter zur Kartenzahlung") : (priceSuffix ? `Vertrag abschließen für ${priceSuffix}` : "Vertrag abschließen")}</button>
            <p className="text-center text-[11px] text-white/45">{isPos ? cancelNote || "Erste Abbuchung zum Startdatum. Bestätigung kommt per E-Mail." : cancelNote || (months === 12 ? "12 Monate Laufzeit. Erste Abbuchung zum Startdatum." : "Monatlich kündbar. Erste Abbuchung zum Startdatum.")}</p>
            {trust}
          </div>
        )}
      </div>

      {idle && step >= 2 && !isPos && (
        <p className="mt-5 border-t border-white/10 pt-4 text-xs text-white/55">Hakt etwas? Schreib uns kurz per <a href={`${WHATSAPP}?text=${encodeURIComponent("Hallo SKILL Team, ich hänge beim Start fest.")}`} target="_blank" rel="noopener noreferrer" className="font-bold text-[#FBFF00] underline">WhatsApp</a>.</p>
      )}
      {/* InitiateCheckout, Lead, AddPaymentInfo, Schritt2, Schritt3 feuern hier je einmal pro Sitzung (Tarif-Formulare: InitiateCheckout in Schritt 1, im Testmodus nichts); ViewContent auf der Seite, Purchase auf der Dankeseite. */}
    </div>
  );
}
