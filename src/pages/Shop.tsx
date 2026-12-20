/*
 * SKILL CGN — Shop (manus-src/client/src/pages/Shop.tsx, optisch 1:1). Technik: Stripe Payment Links statt tRPC + Checkout-Session.
 * Kein Login, keine Datenbank. Kaufknopf öffnet den Stripe-Link des Produkts, Stripe leitet nach Zahlung auf /shop/danke.
 */
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Gift, ShoppingBag, Zap, Shield, Clock, MessageCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { usePageMeta } from "@/lib/meta";
import { afterConsent, track } from "@/lib/pixel";
import { oaiqMeasure, oaiqProduct } from "@/lib/oaiq";
import { WHATSAPP } from "@/lib/magicline";
import { SHOP_PRODUCTS, shopPrice, isBuyable, type ShopProduct } from "@/lib/shop";
import { OffersJsonLd } from "@/lib/jsonld";
import { usePromo, useXmasDay } from "@/lib/blackweek";
import { useTarifeActive } from "@/lib/useCampaigns";

function ProductCard({ product, onSelect, selected }: { product: ShopProduct; onSelect: (id: string) => void; selected: boolean }) {
  /* Nicht kaufbar (Einzeltermin ohne neuen 110-€-Link): sichtbar, aber nicht wählbar */
  const off = !isBuyable(product);
  return (
    <div onClick={() => { if (!off) onSelect(product.id); }} role="radio" aria-checked={selected} aria-disabled={off || undefined} tabIndex={off ? -1 : 0} onKeyDown={e => { if (!off && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onSelect(product.id); } }}
      className={`relative border-2 transition-all duration-200 p-6 md:p-8 group ${off ? "cursor-not-allowed border-foreground/10 bg-card opacity-60" : selected ? "cursor-pointer border-primary bg-primary/5" : "cursor-pointer border-foreground/10 hover:border-primary/50 bg-card"}`}>
      {off && <div className="absolute -top-3 left-6 bg-foreground/20 text-foreground text-[10px] font-black uppercase tracking-widest px-3 py-1">Bald online buchbar</div>}
      {product.popular && <div className="absolute -top-3 left-6 bg-primary text-primary-foreground text-[10px] font-black uppercase tracking-widest px-3 py-1">Beliebt</div>}
      {product.oneTimeOnly && <div className="absolute -top-3 left-6 bg-primary text-primary-foreground text-[10px] font-black uppercase tracking-widest px-3 py-1">Einmalig, 52 % Ersparnis</div>}
      <div className="flex items-start justify-between mb-4">
        <div>
          <h3 className="text-2xl md:text-3xl font-black uppercase tracking-tight">{product.name}</h3>
          <p className="text-foreground/50 text-sm mt-1">{product.description}</p>
        </div>
        {!off && <div className={`w-6 h-6 border-2 flex items-center justify-center flex-shrink-0 mt-1 ${selected ? "border-primary bg-primary" : "border-foreground/30"}`}>{selected && <Check className="w-4 h-4 text-primary-foreground" />}</div>}
      </div>
      <div className="flex items-baseline gap-3 mb-4">
        <span className="text-3xl md:text-4xl font-black text-primary font-mono">{shopPrice(product.price)}</span>
        {product.originalPrice && <span className="text-xl text-foreground/30 line-through font-bold font-mono">{shopPrice(product.originalPrice)}</span>}
      </div>
      <ul className="space-y-2">
        {product.features.map(f => <li key={f} className="flex items-center gap-2 text-sm text-foreground/70"><Check className="w-3.5 h-3.5 text-primary flex-shrink-0" />{f}</li>)}
      </ul>
      {off && <p className="mt-4 text-xs font-bold text-foreground/60">Gerade nur per <a href={`${WHATSAPP}?text=${encodeURIComponent(`Hallo, ich möchte einen Personal Training ${product.name} (${shopPrice(product.price)}) buchen.`)}`} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()} className="text-primary underline underline-offset-2">WhatsApp</a>.</p>}
    </div>
  );
}

export default function Shop() {
  const promo = usePromo();
  const xmas = useXmasDay();
  /* Ab 1.12.2026 (Tarifleiter, seit 15.12.2026 GYM und SKILL): Hinweis und Knopf auf /mitgliedschaft, Text ohne alte Leistungen */
  const neu = useTarifeActive();
  usePageMeta("Tickets und Pässe fürs Gym in Köln — SKILL CGN", "Drop In 20 €, Trial Pass 29 €, 5er und 10er Pass, Personal Training in Köln. Kein Abo, kein Account. Sicher bezahlen mit Apple Pay, Karte, SEPA oder Klarna.");
  const [selected, setSelected] = useState<string | null>(null);
  /* ViewContent über afterConsent, sonst fehlte es beim direkten Aufruf (Pixel lädt erst nach dem Einhängen, wie src/pages/Probetraining.tsx) */
  useEffect(() => afterConsent(() => track("ViewContent", { content_name: "Shop", content_category: "Tickets" })), []);

  const tickets = SHOP_PRODUCTS.filter(p => p.category !== "pt" && p.category !== "aktion");
  const pt = SHOP_PRODUCTS.filter(p => p.category === "pt");
  const product = SHOP_PRODUCTS.find(p => p.id === selected && isBuyable(p)) || null;
  const waText = product ? `Hallo, ich möchte ${product.name} (${shopPrice(product.price)}) kaufen.` : "";

  const buy = () => {
    if (!product || !isBuyable(product)) return;
    track("InitiateCheckout", { content_name: product.name, value: product.price / 100, currency: "EUR" });
    /* ChatGPT Ads (src/lib/oaiq.ts): vor der Weiterleitung zu Stripe, Betrag in Cent aus src/lib/shop.ts. Ohne Payment Link (WhatsApp) kein Checkout. */
    if (product.paymentLink) oaiqMeasure("checkout_started", oaiqProduct(product.id, product.name, product.price));
    window.location.href = product.paymentLink || `${WHATSAPP}?text=${encodeURIComponent(waText)}`;
  };

  const grid = (items: ShopProduct[]) => (
    <div className="grid md:grid-cols-2 gap-4 md:gap-6" role="radiogroup">
      {items.map(p => <ProductCard key={p.id} product={p} onSelect={setSelected} selected={selected === p.id} />)}
    </div>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <OffersJsonLd offers={[{ name: "Drop In", price: 20, path: "/shop", description: "1 Kurs deiner Wahl bei SKILL CGN Köln, flexibel, ohne Bindung" }, { name: "Trial Pass", price: 29, path: "/shop", description: "3 Kurse zum Kennenlernen bei SKILL CGN Köln, einmalig pro Person, gültig 3 Wochen" }]} />
      {/* Hero */}
      <section className="relative overflow-hidden py-16 md:py-20 border-b-4 border-primary">
        <div className="absolute inset-0 opacity-[0.04]" style={{ backgroundImage: "repeating-linear-gradient(0deg, transparent, transparent 40px, #fbff00 40px, #fbff00 41px), repeating-linear-gradient(90deg, transparent, transparent 40px, #fbff00 40px, #fbff00 41px)" }} />
        <div className="absolute -top-20 -left-20 w-80 h-80 rounded-full bg-primary/10 blur-3xl pointer-events-none" />
        <div className="container relative">
          <Link to="/" className="inline-flex items-center gap-2 text-primary hover:text-primary/80 transition-colors mb-10 font-black uppercase text-xs tracking-widest"><ArrowLeft className="w-4 h-4" /> Zurück</Link>
          <div className="max-w-3xl">
            <div className="inline-block bg-primary text-primary-foreground text-xs font-black uppercase tracking-widest px-4 py-1.5 mb-5"><ShoppingBag className="w-3.5 h-3.5 inline mr-2" />Tickets & Pässe</div>
            <h1 className="text-5xl md:text-7xl font-black uppercase tracking-tight leading-none mb-4">Kein Abo.<br /><span className="text-primary">Kein Account.</span><br />Einfach trainieren.<span className="mt-4 block font-mono text-xs font-bold tracking-[0.22em] text-foreground/50 md:text-sm">Tickets und Pässe fürs Gym in Köln</span></h1>
            <p className="text-lg text-foreground/60 max-w-xl">Wähle dein Ticket, bezahle in Sekunden mit Apple Pay, Kreditkarte, SEPA oder Klarna. Kein Login nötig.</p>
          </div>
        </div>
      </section>

      {/* Trust bar */}
      <section className="py-4 bg-card border-b border-foreground/10">
        <div className="container">
          <div className="flex flex-wrap items-center justify-center gap-6 md:gap-12 text-xs font-bold uppercase tracking-widest text-foreground/50">
            <span className="flex items-center gap-2"><Shield className="w-4 h-4 text-primary" />Sichere Zahlung über Stripe</span>
            <span className="flex items-center gap-2"><Zap className="w-4 h-4 text-primary" />Sofort gültig</span>
            <span className="flex items-center gap-2"><Clock className="w-4 h-4 text-primary" />Keine Bindung</span>
          </div>
        </div>
      </section>

      {/* Produkte */}
      <section className="py-16 md:py-24">
        <div className="container max-w-5xl">
          {/* Wortlaut wie im Gutschein (src/lib/weihnachten.ts), Entscheidung Boris 15.12.2026 */}
          {xmas && <Link to="/weihnachten" className="campaign-button mb-14 flex flex-col gap-4 border-2 border-primary bg-primary/5 p-6 md:flex-row md:items-center md:justify-between md:p-8 hover:bg-primary/10">
            <div><p className="font-mono text-[11px] uppercase tracking-[0.2em] text-primary">Weihnachtsgutschein · bis 24.12., 12 Uhr</p>
              <p className="mt-2 flex items-center gap-3 text-3xl font-black uppercase leading-none tracking-tight md:text-4xl"><Gift className="h-8 w-8 shrink-0 text-primary" aria-hidden="true" />Training unter den Baum.</p>
              <p className="mt-3 text-sm text-foreground/70">3 Kurse mit Coach, dazu Check-up zum Start mit 3D Körperscan und Trainingsplan. Mit Namen und deiner Widmung.</p></div>
            <span className="inline-flex shrink-0 items-center gap-3 bg-primary px-6 py-4 text-sm font-black uppercase tracking-widest text-primary-foreground">39&nbsp;€ verschenken <ArrowRight className="h-4 w-4" /></span>
          </Link>}
          <h2 className="text-xs font-black uppercase tracking-widest text-primary mb-6">Kurse</h2>
          {grid(tickets)}
          <div className="mt-14 mb-6 flex flex-wrap items-end justify-between gap-3"><h2 className="text-xs font-black uppercase tracking-widest text-primary">Personal Training</h2><Link to="/personal-training" className="inline-flex items-center gap-1 text-xs font-black uppercase tracking-widest text-foreground/70 hover:text-primary">Alles zum Personal Training <ArrowRight className="h-3.5 w-3.5" /></Link></div>
          <p className="mb-6 text-sm text-foreground/55">Jede Einheit 45 Minuten 1:1 mit deinem Coach. 3D Scan und Trainingsplanung für 6 Wochen immer inklusive, Geld-zurück-Garantie ab der 5er-Karte. Ersten Termin direkt nach dem Kauf online wählen.</p>
          {grid(pt)}

          <div className="sticky bottom-4 z-20 mt-12">
            <button type="button" onClick={buy} disabled={!product}
              className={`w-full flex items-center justify-center gap-3 font-black uppercase tracking-widest text-sm py-5 transition-all duration-200 ${product ? "bg-primary text-primary-foreground hover:bg-primary/90 hover:scale-[1.01] shadow-xl" : "bg-foreground/10 text-foreground/30 cursor-not-allowed"}`}>
              {product ? (product.paymentLink ? <>{product.name}, {shopPrice(product.price)}, zur Zahlung <ArrowRight className="w-5 h-5" /></> : <>{product.name}, {shopPrice(product.price)}, per WhatsApp buchen <MessageCircle className="w-5 h-5" /></>) : <>Ticket auswählen <ArrowRight className="w-5 h-5" /></>}
            </button>
          </div>
          <p className="text-center text-foreground/30 text-xs mt-4">Sichere Zahlung über Stripe. Apple Pay, Kreditkarte, SEPA, Klarna. Rechnung kommt per E-Mail.</p>
        </div>
      </section>

      {/* Memberships Hinweis */}
      <section className="py-16 bg-card border-t border-foreground/10">
        <div className="container max-w-3xl text-center">
          <h2 className="text-2xl md:text-3xl font-black uppercase tracking-tight mb-4">Regelmäßig trainieren?</h2>
          <p className="text-foreground/50 mb-8">{neu ? "Mit einer Mitgliedschaft trainierst du günstiger. Der Körperscan zum Start ist in jedem Tarif dabei." : "Mit einer Membership trainierst du günstiger, bekommst 3D-Körperscans, Trainingspläne und mehr."} {promo.key === "blackweek" ? "Nur bis 30.11.: Gym Only für 29\u00a0€ alle 4 Wochen, monatlich kündbar." : promo.key === "skill" || promo.key === "weihnachten" ? "Neu hier? Starte mit SKILL, dein Coach bleibt dran." : promo.key === "start39" ? "Neu bei SKILL? Starte mit START 39." : "Neu bei SKILL? Lern uns beim Probetraining kennen."}</p>
          <div className="flex flex-col sm:flex-row justify-center gap-4">
            {promo.key !== "weihnachten" && <Link to={promo.formPath} className="inline-flex items-center justify-center gap-3 bg-primary text-primary-foreground font-black uppercase tracking-widest text-sm px-8 py-4 hover:bg-primary/90 transition-all">{promo.cta} <ArrowRight className="w-4 h-4" /></Link>}
            <Link to={neu ? "/mitgliedschaft" : "/memberships"} className="inline-flex items-center justify-center gap-3 border-2 border-primary text-primary font-black uppercase tracking-widest text-sm px-8 py-4 hover:bg-primary hover:text-primary-foreground transition-all">{neu ? "Mitgliedschaft ansehen" : "Memberships ansehen"} <ArrowRight className="w-4 h-4" /></Link>
          </div>
        </div>
      </section>
    </div>
  );
}
