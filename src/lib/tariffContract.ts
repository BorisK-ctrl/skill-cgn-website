/*
 * Abschluss eines Tarifs auf /mitgliedschaft/danke lesen (src/pages/MitgliedschaftDanke.tsx). Rein: ohne sessionStorage, Adresse und window,
 * damit der Node-Test (npm run test:formular, scripts/test-tariff-checkout.mjs) jeden Fall prüft. Die Seite liest selbst und gibt hier hinein:
 * den gespeicherten Abschluss (sessionStorage "skill-contract" aus src/components/StartCheckout.tsx), die Vertragsnummer aus der Adresse
 * (linkValue("vertrag"), src/lib/urlSecrets.ts), den Tarif aus ?offer= und ob der Testmodus aktiv ist (testModeActive, src/lib/testmode.ts).
 *
 * Regeln:
 * - Tarif nur GYM oder SKILL oder ein Altfall aus LEGACY_TARIFFS (PERFORMANCE, Abschluss aus einem Tab von vor dem 15.12.2026), über
 *   tariffOrLegacyByName in src/config/offers.ts. Jeder andere Name zählt nicht, dann gilt der allgemeine Text ohne Tarif.
 * - Eigener Abschluss (own): Tarif im Speicher bekannt, Vertragsnummer im Speicher, und die Adresse nennt keine oder genau diese
 *   (ein älterer Vertrag im selben Tab zählt nicht). Sonst nur der Tarif aus ?offer= und die Vertragsnummer aus der Adresse, ohne Vorname,
 *   Start, Laufzeit, Preis und Checkout-Schlüssel.
 * - Testmodus: aktiv (Vorschau oder lokaler Schalter), Vertragsnummer TEST oder ein eigener Abschluss, der im Testmodus entstand.
 * - Gemessen wird (measure) nur ein eigener Abschluss außerhalb des Testmodus mit Vertragsnummer und Preis über 0 aus dem rate-bundle.
 *   So feuern Meta Purchase und Google Kauf auch für einen Altfall PERFORMANCE, nie ohne echten Preis.
 */
import { tariffOrLegacyByName, type TariffInfo } from "../config/offers.ts";
import { TEST_CONTRACT } from "./testmode.ts";

export interface TariffContract {
  /** Tarifname aus src/config/offers.ts (GYM, SKILL oder Altfall), leer = kein Tarif bekannt */
  tariff: string;
  cid: string;
  /** Vorname, nur beim eigenen Abschluss */
  first: string;
  /** Start "JJJJ-MM-TT", nur beim eigenen Abschluss */
  start: string;
  /** Monatsbeitrag aus dem rate-bundle, 0 = unbekannt */
  price: number;
  months?: 1 | 12;
  /** Checkout-Schlüssel des Abschlusses (für purchaseId und die Terminbuchung) */
  t?: string;
  test: boolean;
  measure: boolean;
}

/** known: welcher Angebotsname hier zählt, Standard GYM, SKILL und Altfälle (tariffOrLegacyByName). /gym29/danke (src/pages/Gym29Danke.tsx)
 *  gibt nur GYM 29 an (Auftrag vom 15.12.2026, B-D6), dort zählt kein anderer Tarif und hier nie GYM 29. */
export function readTariffContract(stored: unknown, urlCid: unknown, offerParam: unknown, testActive: boolean,
  known: (name: unknown) => TariffInfo | null = tariffOrLegacyByName): TariffContract {
  const s = stored !== null && typeof stored === "object" ? (stored as Record<string, unknown>) : null;
  const url = String(urlCid ?? "").trim().slice(0, 40);
  const storedTariff = s ? known(s.offer) : null;
  const own = !!s && !!storedTariff && !!s.cid && (!url || String(s.cid) === url);
  const tariff = own ? storedTariff : known(offerParam);
  const cid = own && s ? String(s.cid).slice(0, 40) : url;
  const test = testActive || cid === TEST_CONTRACT || (own && s?.test === true);
  const price = own && typeof s?.price === "number" && Number.isFinite(s.price) && s.price > 0 ? s.price : 0;
  return {
    tariff: tariff?.name || "", cid, test, price,
    first: own ? String(s?.name || "").trim().slice(0, 60) : "",
    start: own ? String(s?.start || "") : "",
    months: own ? (s?.months === 12 ? 12 : s?.months === 1 ? 1 : undefined) : undefined,
    t: own && typeof s?.t === "string" ? s.t : undefined,
    measure: own && !test && !!cid && price > 0,
  };
}
