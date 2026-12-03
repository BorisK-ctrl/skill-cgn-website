/*
 * Strukturierte Daten (Schema.org JSON-LD) pro Seite.
 * Beim Prerendering werden die Blöcke gesammelt und in den <head> der statischen HTML-Datei geschrieben (scripts/prerender.mjs).
 * Im Browser rendert <JsonLd> nichts, damit es keinen Hydrations-Unterschied gibt; Crawler lesen das vorgerenderte HTML.
 * Stammt das HTML von einem Build vor dem Ende eines Angebots (src/lib/campaigns.ts), räumt useStaleJsonLd die alten Blöcke im Browser weg.
 */
import { useEffect } from "react";
import { SITE_URL } from "@/routes";

export const jsonLdCollector: string[] = [];
export function resetJsonLd() { jsonLdCollector.length = 0; }

const ldString = (data: Record<string, unknown>) => JSON.stringify({ "@context": "https://schema.org", ...data });

export function JsonLd({ data }: { data: Record<string, unknown> }) {
  if (import.meta.env.SSR) {
    const s = ldString(data);
    if (!jsonLdCollector.includes(s)) jsonLdCollector.push(s);
  }
  return null;
}

type FaqItems = readonly (readonly [string, string])[] | readonly { q: string; a: string }[];
/** FAQPage-Daten aus einem sichtbaren FAQ-Block, Fragen und Antworten identisch zum Text. */
export function faqLd(items: FaqItems): Record<string, unknown> {
  const list = (items as readonly unknown[]).map(i => Array.isArray(i) ? { q: i[0] as string, a: i[1] as string } : (i as { q: string; a: string }));
  return { "@type": "FAQPage", mainEntity: list.map(f => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) };
}
/** FAQPage aus einem sichtbaren FAQ-Block, Fragen und Antworten identisch zum Text. */
export function FaqJsonLd({ items }: { items: FaqItems }) {
  return <JsonLd data={faqLd(items)} />;
}

/**
 * Im Browser: vorgerenderte JSON-LD-Blöcke im <head>, auf die stale passt, durch data ersetzen (ohne data entfernen), solange on gilt.
 * Für HTML aus einem Build vor dem Ende von START 39 oder BACK 39 (src/lib/campaigns.ts), etwa Product "START 39" auf /start39 oder die
 * FAQ mit START 39 auf der Startseite. Hilft nur Crawlern mit JavaScript. Ohne JavaScript hilft nur ein neuer Build nach Mitternacht.
 */
export function useStaleJsonLd(on: boolean, stale: (json: string) => boolean, data?: Record<string, unknown>) {
  const next = data ? ldString(data) : "";
  useEffect(() => {
    if (!on) return;
    let replaced = false;
    document.querySelectorAll<HTMLScriptElement>('script[type="application/ld+json"]').forEach(s => {
      const t = s.textContent || "";
      if (t === next || !stale(t)) return;
      if (next && !replaced) { s.textContent = next; replaced = true; } else s.remove();
    });
  }, [on, next]); // eslint-disable-line react-hooks/exhaustive-deps
}

/* billingIncrement = ISO-Dauer je Abrechnung (z. B. "P4W"); im Schema landet sie als billingDuration, billingIncrement ist dort eine Zahl (4 Wochen). */
export interface OfferSpec { name: string; price: number; description: string; path: string; billingIncrement?: string; category?: string; image?: string }
/** Product-Daten eines Angebots, so wie OffersJsonLd sie in den Kopf schreibt. Auch für useStaleJsonLd (Ersatz eines veralteten Blocks). */
export function offerLd(o: OfferSpec): Record<string, unknown> {
  return {
    "@type": "Product", name: o.name, description: o.description, url: SITE_URL + o.path, image: SITE_URL + (o.image || "/img/og.jpg"), brand: { "@type": "Brand", name: "SKILL CGN" }, category: o.category || "Fitnessstudio",
    offers: { "@type": "Offer", url: SITE_URL + o.path, price: o.price, priceCurrency: "EUR", availability: "https://schema.org/InStock", seller: { "@id": SITE_URL + "/#org" },
      ...(o.billingIncrement ? { priceSpecification: { "@type": "UnitPriceSpecification", price: o.price, priceCurrency: "EUR", billingDuration: o.billingIncrement, billingIncrement: 4, unitCode: "WEE" } } : {}),
      description: o.description },
  };
}
/** Angebote mit Preis, z. B. START 39 (Abo alle 4 Wochen) oder Tickets (Einmalkauf). */
export function OffersJsonLd({ offers }: { offers: readonly OfferSpec[] }) {
  return <>{offers.map(o => <JsonLd key={o.name} data={offerLd(o)} />)}</>;
}
