/*
 * /gym29: GYM für 29 € alle 4 Wochen, einziges Ziel der bezahlten Anzeigen (Auftrag 15.12.2026, Abschnitt B). Nicht verlinkt, noindex.
 * Aufbau wie /blackweek (CampaignLanding + StartCheckout), nur SEPA. Preis und Rhythmus live aus dem rate-bundle (src/lib/gym29.ts),
 * nie aus dem Code. Ohne ID (VITE_BUNDLE_GYM29_1M) oder ohne gültiges Angebot leitet die Seite auf /mitgliedschaft.
 * Der Zähler "Noch X von 500 Plätzen" fehlt bewusst, bis eine echte Zahl dahinter steht (Auftrag B2: ohne Wert kein Zähler).
 * Pflicht: immer "29 € alle 4 Wochen", nie "im Monat". Das Wort kommt aus dem Bundle (everyText).
 * Kündigungsfrist (gym29Cancel): Wortlaut nach der Regel in Magicline, vor der Unterschrift in der Zusammenfassung. Ohne Angabe keine Zeile.
 * Testmodus in Netlify-Vorschauen (src/lib/testmode.ts): Das Formular läuft bis zur Dankeseite, gesendet und gemessen wird nichts.
 * Kampagnenvideo (GYM29_VIDEO): Der Preis steht fest im Bild. Es läuft nur, solange Magicline genau diesen Preis und Rhythmus liefert, sonst
 * steht am Rechner ein Foto da. Bis das rate-bundle geladen ist, bleibt der Rahmen leer.
 */
import { useEffect } from "react";
import { Navigate } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import CampaignLanding from "@/components/CampaignLanding";
import StartCheckout from "@/components/StartCheckout";
import { usePageMeta } from "@/lib/meta";
import { afterConsent, track } from "@/lib/pixel";
import { useRateBundles, fmtPrice } from "@/lib/useRateBundles";
import { GYM29, GYM29_DEFAULT_REF, GYM29_VIDEO, gym29Cancel, gym29Configured, gym29VideoFits, resolveGym29 } from "@/lib/gym29";
import { GYM_DEAL_END } from "@/lib/gymDeal";
import { campaignToday } from "@/lib/datum";
import { WHATSAPP } from "@/lib/magicline";
import { testModeActive } from "@/lib/testmode";
import { useResume } from "@/lib/useResume";

const ENV_ID = ((import.meta.env.VITE_BUNDLE_GYM29_1M as string | undefined) || "").trim() || GYM29_DEFAULT_REF;

/** Frist wie in den Anzeigen und am Streichpreis (gymDeal.ts), danach von selbst weg. */
const UNTIL = `${GYM_DEAL_END.slice(8)}.${GYM_DEAL_END.slice(5, 7)}.`;

const forYou = [
  "Du trainierst lieber allein und brauchst keine Kurse.",
  "Du willst ein gutes Gym in der Innenstadt, ohne lange Bindung.",
  "Du willst wissen, wo du stehst. Körperscan, Trainingseinweisung und Trainingsplan zum Start.",
] as const;

export default function Gym29() {
  usePageMeta("GYM bei SKILL CGN in Köln, monatlich kündbar", "GYM bei SKILL CGN in der Kölner Innenstadt. Monatlich kündbar, keine Aufnahmegebühr, Körperscan, Trainingseinweisung und Trainingsplan zum Start.", "noindex,nofollow");
  const { bundles, error } = useRateBundles();
  const offer = resolveGym29(bundles, ENV_ID);
  const resume = useResume(testModeActive);
  const value = offer?.price;
  useEffect(() => {
    if (!value || testModeActive()) return;
    return afterConsent(() => track("ViewContent", { content_name: GYM29.offer, content_category: "Membership", value, currency: "EUR" }));
  }, [value]);

  /* Ohne ID sofort, sonst sobald das rate-bundle da ist und das Angebot fehlt */
  if (!gym29Configured(ENV_ID) || (bundles && !offer)) return <Navigate to="/mitgliedschaft" replace />;

  const p = offer ? fmtPrice(offer.price) : "";
  const every = offer?.every ?? "";
  const priceText = offer ? `${p}\u00a0€ ${every}` : "";
  const noFee = offer?.fee === 0;
  const per4 = every === "alle 4 Wochen";
  const cancel = offer ? gym29Cancel(offer.term) : "";
  const running = campaignToday() <= GYM_DEAL_END;
  const photo = error || (!!offer && !gym29VideoFits(offer));

  const faqs = offer ? [
    ["Was kostet es?", `${p} € ${every}, dauerhaft. Kein Preissprung.${per4 ? " Abgebucht wird alle 4 Wochen, das sind 13 Abbuchungen im Jahr." : ""}`],
    ["Wie lange läuft der Vertrag?", `Laufzeit 1 Monat, verlängert sich automatisch um jeweils 1 Monat. Monatlich kündbar.${cancel ? ` Die Kündigungsfrist ist ${cancel}.` : ""}`],
    ["Was ist drin?", "Gym, Dusche, Getränke, Handtuch. Zum Start ein Termin mit Körperscan, Trainingseinweisung und deinem Trainingsplan."],
    ["Kann ich Kurse dazu buchen?", "Ja. Ein Kurs kostet einzeln 15 €. Wer regelmäßig Kurse will, nimmt SKILL mit 4 Kursen im Monat."],
    ["Wer kann buchen?", `${running ? `Das Neujahrsangebot gilt bis ${UNTIL} ` : ""}Neukunden ab 18. Kein Wechsel aus laufenden Verträgen. ${p} € gelten für die ersten ${GYM29.seats} Mitglieder, solange der Vertrag läuft.`],
    ["Widerruf?", "14 Tage ab Abschluss, Details in den AGB."],
  ] as const : [] as const;

  const box = (title: string, text: string) => (
    <div className="border-2 border-[#FBFF00] bg-[#2A3133] p-6"><div className="flex items-start gap-4"><ShieldCheck className="h-7 w-7 shrink-0 text-[#FBFF00]" /><div><p className="font-bold uppercase tracking-[0.12em]">{title}</p><p className="mt-3 text-sm leading-relaxed text-white/60">{text}</p></div></div></div>
  );

  return (
    <CampaignLanding
      campaign="GYM"
      badge="HYROX Official Gym"
      h1Sub="Fitnessstudio in Köln · Herzogstraße, Innenstadt"
      headline={offer ? `GYM.\n${p}\u00a0€` : "GYM."}
      accent={offer ? `${p}\u00a0€` : "GYM."}
      ctaEarly
      compactIncluded
      subline={offer ? `${every[0].toUpperCase()}${every.slice(1)}. Monatlich kündbar.${noFee ? "\nKeine Aufnahmegebühr." : ""}` : "Monatlich kündbar."}
      priceLine={`${running ? `Neujahrsangebot bis ${UNTIL} · ` : ""}Nur online · Neukunden ab 18 · für die ersten ${GYM29.seats} Mitglieder`}
      priceNote={offer ? <><span className="block font-bold text-white">{priceText} · dauerhaft</span><span className="block">Monatlich kündbar{noFee ? " · keine Aufnahmegebühr" : ""}</span>{cancel && <span className="block">Kündigungsfrist {cancel}</span>}<span className="mt-2 block">Preis inklusive Mehrwertsteuer. Für Neukunden ab 18. Kein Wechsel aus laufenden Verträgen. {p}&nbsp;€ gelten für die ersten {GYM29.seats} Mitglieder, solange der Vertrag läuft.</span></> : undefined}
      bullets={[]}
      included={[
        { label: "Gym komplett", short: "Gym komplett", sub: "Alle Geräte, Freihantelbereich, Kunstrasenbahn" },
        { label: "Dusche", short: "Dusche", sub: "Duschen und Umkleiden" },
        { label: "Getränke", short: "Getränke", sub: "Wasser und Mineraldrinks" },
        { label: "Handtuch", short: "Handtuch", sub: "Bei jedem Training" },
        { label: "Körperscan und Trainingsplan", short: "Körperscan und Plan zum Start", sub: "Zum Start", wide: true },
        { label: "Monatlich kündbar", short: "Monatlich kündbar", sub: cancel ? `Laufzeit 1 Monat, Frist ${cancel}` : "Laufzeit 1 Monat", wide: true },
      ]}
      notIncluded={<><span className="font-bold text-white">Kurse buchst du einzeln dazu.</span> Ein Kurs kostet 15&nbsp;€.</>}
      cta="Jetzt starten"
      ctaNote={`${running ? `Neujahrsangebot bis ${UNTIL} ` : ""}Für Neukunden ab 18. Kein Wechsel aus laufenden Verträgen. Preis inklusive Mehrwertsteuer.`}
      stickyLabel={offer ? `${p} € ${every}` : "GYM"}
      forYou={forYou}
      frame={[
        { t: "ONLINE ABSCHLIESSEN.", c: "Drei Schritte, zwei Minuten. Alle Bedingungen siehst du vorher." },
        { t: "TERMIN WÄHLEN.", c: "Du wählst deinen Termin für Körperscan, Trainingseinweisung und Trainingsplan selbst." },
        { t: "LOSLEGEN.", c: "Bändchen abholen und trainieren, wann es dir passt." },
      ]}
      video={photo ? undefined : { src: GYM29_VIDEO.src, poster: GYM29_VIDEO.poster, label: GYM29_VIDEO.label, width: GYM29_VIDEO.width, height: GYM29_VIDEO.height, sound: false, pending: !offer, kicker: "Real people. Real coaching.", title: ["SHOW UP.", "EARN IT."] }}
      image={photo ? { src: "/img/gym/05-kurzhanteln.webp", alt: "Kurzhanteln und Freihantelbereich bei SKILL CGN" } : undefined}
      urbanText="Dann kennst du unsere Kurse schon. GYM gibt dir, was Urban Sports nicht hat: das Gym mit allen Geräten, so oft du willst, dazu Körperscan und Trainingsplan zum Start."
      coachQuote="Progression vor Perfektion. Mit effektivem und effizientem Programming bringe ich jeden Kunden zum Ziel."
      faqs={faqs}
      form={error ? box("Angebot gerade nicht erreichbar", "Das Mitgliedersystem antwortet nicht. Lade die Seite gleich noch einmal.")
        : !offer ? box("Angebot wird geladen", "Einen Moment, wir holen den aktuellen Preis.")
        : (
          <>
            <StartCheckout term={offer.term} offerName={GYM29.offer} path={GYM29.path} priceLine={`${p} € ${every}, monatlich kündbar${noFee ? ", keine Aufnahmegebühr" : ""}`} resume={resume}
              successPath={GYM29.successPath} testMode utmContent billing={per4 ? "alle vier Wochen" : "jeden Monat"} trustNote={noFee ? "Sicher bezahlen per SEPA-Lastschrift, keine Aufnahmegebühr" : "Sicher bezahlen per SEPA-Lastschrift"}
              notes={{ lead: "GYM 29 Website, Schritt 1 abgeschickt", contract: "GYM 29 Website, Vertrag abgeschlossen" }}
              summary={[{ label: "Tarif", value: "GYM" }, { label: "Laufzeit", value: "1 Monat, verlängert sich um je 1 Monat" }, ...(cancel ? [{ label: "Kündigungsfrist", value: cancel }] : []), { label: "Preis", value: `${p} € ${every}, dauerhaft` }, { label: "Aufnahmegebühr", value: noFee ? "Keine" : `${fmtPrice(offer.fee)} €` }, { label: "Kurse", value: "Nicht enthalten" }]}
              cancelNote={`Nur für Neukunden ohne laufenden SKILL Vertrag. Laufzeit 1 Monat, verlängert sich automatisch um jeweils 1 Monat zu ${p} € ${every}, monatlich kündbar${cancel ? `, Kündigungsfrist ${cancel}` : ""}. Erste Abbuchung zum Vertragsstart.`} />
            <p className="campaign-mono mt-3 text-center text-[10px] uppercase tracking-[0.16em] text-white/45">Fragen? <a href={WHATSAPP} target="_blank" rel="noopener noreferrer" className="underline hover:text-[#FBFF00]">WhatsApp</a></p>
          </>
        )}
    />
  );
}
