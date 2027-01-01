/*
 * START 39 und BACK 39 enden am 30.11.2026 (Berliner Kalenderdatum, einschließlich) und kommen nicht wieder (Boris, 28.11.2026).
 * Eine Quelle für das Ende, für die Website und für den Server (netlify/functions/checkout-reminder.mts).
 * Bis 30.11.2026 bleibt alles wie bisher. Ab 1.12.2026 00:00 Berliner Zeit zeigt die Website weder START 39 noch BACK 39: Menü, Footer,
 * Startseite, /memberships, /vor-ort und alle Knöpfe blenden beide aus, /start39 und /back39 zeigen den Hinweis "beendet"
 * (src/components/CampaignEnded.tsx), das Formular sperrt den Abschluss (src/components/StartCheckout.tsx). Beworben wird dann das
 * Probetraining (usePromo in src/lib/blackweek.ts). Neue Tarife folgen in einem eigenen Schritt.
 * Ohne React und ohne Vite-Variablen, damit die Functions die Datei bündeln können. Die Hooks stehen in src/lib/useCampaigns.ts.
 */
import { campaignToday, fmtDatum } from "./datum.ts"; // mit Endung: die Edge Function (Deno) und Node-Tests laden die Datei direkt

/** Magicline: START 39 = Vertragsangebot 1214568070 (Laufzeit-Term START39_TERM_ID in src/lib/magicline.ts), BACK 39 = 1214725300. */
export const START39 = { name: "START 39", rateBundleId: 1214568070, end: "2026-11-30" } as const;
export const BACK39 = { name: "BACK 39", rateBundleId: 1214725300, end: "2026-11-30" } as const;
/** Letzter Tag des Neujahrsangebots GYM 29, einschließlich (Boris 27.12.2026, Streichpreis in src/lib/gymDeal.ts). Steht hier und nicht dort,
 *  weil der Neubau am Tag danach (src/lib/umschalttage.ts) das Datum ohne React braucht. */
export const GYM_DEAL_END = "2027-01-29";

/** true bis einschließlich 30.11.2026. Ohne Datum: heute in Berlin, in Vorschauen auch ?datum= (src/lib/datum.ts). */
export const start39Active = (today: string = campaignToday()) => today <= START39.end;
export const back39Active = (today: string = campaignToday()) => today <= BACK39.end;

/* Angebot aus dem rate-bundle oder Angebotsname im Formular, per ID und per Name ("START 39", "BACK 39", "BACK TO SKILL") */
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
type OfferRef = { id?: number; name?: string } | null | undefined;
export const isStart39Offer = (o: OfferRef) => !!o && (o.id === START39.rateBundleId || /\bstart ?39\b/.test(norm(o.name || "")));
export const isBack39Offer = (o: OfferRef) => !!o && (o.id === BACK39.rateBundleId || /\bback ?39\b|\bback to skill\b/.test(norm(o.name || "")));

/** Texte für ein beendetes Angebot (/start39, /back39, /blackweek, Formular), Ende als TT.MM.JJJJ aus den Daten oben. */
export const endedTitle = (name: string) => `${name} ist beendet`;
export const endedSince = (end: string) => `Das Angebot war bis ${fmtDatum(end)} buchbar.`;
export const endedText = (end: string) => `${endedSince(end)} Lern uns beim Probetraining kennen.`;
