# SKILL CGN — Website

## Optische Referenz: manus-src (Vorrang)
Die optische Referenz ist ab jetzt der Ordner manus-src, das ist die frühere Website des Kunden, deren Design er zurück will. Bei Optik hat manus-src Vorrang vor dem Brand Book, also Farben, Flächen, Schatten, Effekte, Abstände, Schnitte und Animationen exakt wie dort. Das Brand Book gilt nur noch für Logo, Schriften und Texte. Was vom Brand Book bleibt:
- Logo nur aus /public/img (logo-white.svg, logo-black.svg, favicon.svg). Nie nachbauen.
- Schriften: Bebas Neue (Headlines, Versalien), Space Grotesk (Text, Buttons), IBM Plex Mono (Preise, Zeiten, Labels).
- Deutsch für Website-Text, Englisch nur für Claims (Show up. Earn it. Put in the work.).

Projekt: Marketing-Website für SKILL CGN, HYROX Official Gym, Köln. Vite + React + TypeScript + Tailwind. Deploy auf Netlify (dist/).

## 21st.dev Bausteine
Komponenten von 21st.dev werden als Prompt eingefügt. Danach IMMER an die Tokens anpassen: Farben ersetzen, rounded-* entfernen, shadow-* entfernen, Schriften auf font-display / font-sans / font-mono setzen.

## Fachliches
- Verträge entstehen über die Magicline Connect API, siehe src/lib/magicline.ts. Kein Server nötig. STUDIO_ID 1210006110.
- Angebote ab 1.12.2026: GYM, SKILL, PERFORMANCE aus src/config/offers.ts, Preise aus rate-bundle. START 39 (Term-ID kommt live aus rate-bundle) bis zum Ende in src/lib/campaigns.ts. Alte Tarife (Classic, Elite, Starter, Kraftwerk, SKILL Mitgliedschaft, SKILL Unlimited) werden NICHT angezeigt.
- Preise NIE hart codieren, immer aus rate-bundle laden (Term = Laufzeit, price, flatFees = Aufnahmegebühr).
- Probetraining (auch /hyrox): eigener Kalender in src/components/ProbetrainingBooking.tsx (/api/probetraining/slots, /api/probetraining/start, /api/termin/book), ohne Google-Anbindung Wunschtermin (/api/probetraining/anfrage). Nur als Rückfall: Formular -> createLead -> Redirect auf GOOGLE_BOOKING (src/components/ProbetrainingFallback.tsx). Die Magicline-Notiz nennt die Quelle des Besuchs (landingSource).
- Google Ads (src/lib/gads.ts): Das Google-Tag lädt auf jeder Seite mit Consent Mode v2, ohne Zustimmung alles denied (keine Cookies). Conversions: Kauf (VITE_GADS_LABEL, gadsConversion) und Probetraining Anfrage (VITE_GADS_LABEL_PROBETRAINING, gadsLead nach erfolgreicher Buchung, Wunschtermin oder Rückfall-Lead, ohne value, Google nimmt den festen Wert der Aktion). Label nur in Netlify (Kontext Production), für npm run deploy in .env.production.local, scripts/check-deploy-env.mjs warnt ohne Label. Das Label ist nie die Conversion-ID oder Konto-ID (nur Ziffern, AW-…) und nie das Kauf-Label, sonst feuert gadsLead nicht (cleanLabel in gads.ts, gleiche Regel im Skript). Auf Vorschau-Hosts und im Testmodus keine Probetraining-Conversion. Erweiterte Conversions (E-Mail, Telefon) sind vorbereitet, aber aus (ENHANCED_CONVERSIONS = false). Einschalten nur zusammen mit einem Datenschutz-Abschnitt Google Ads und dem OK des Anwalts, im selben Commit. Eigene Klick-Ereignisse an Google (auch WhatsApp-Knopf), Klick-IDs, die Quelle des Besuchs (skill-src) und die Sperre der Kauf-Conversion im Browser-Speicher nur mit Zustimmung (src/lib/events.ts, gads.ts), sonst nur im Arbeitsspeicher. Der Checkout liest _fbp und _fbc nur mit Zustimmung. Kommt die Zustimmung erst nach dem Landen, sichert App.tsx die Klick-IDs der Landung sofort nach (CONSENT_EVENT).
- Meta Pixel nur nach Consent (src/lib/pixel.ts). Widerruf über Cookie-Einstellungen (nach einer Zustimmung, auch aus einem anderen Tab) stoppt Meta sofort (fbq consent revoke, track prüft consent()) und löscht Klick-IDs und UTM (auch im Arbeitsspeicher), die gesicherte Quelle skill-src sowie die Werbe-Cookies _gcl_*, _fbp, _fbc. Die Einmal-Sperren skill-ev-* bleiben gegen Doppelzählung. Die erste Wahl "Nur notwendige" fasst den Browser-Speicher nicht an. Ohne Browser-Speicher gilt die Wahl im Arbeitsspeicher (consent() in pixel.ts). Events: PageView, ViewContent (start39, probetraining), InitiateCheckout, Purchase mit value.
- OpenAI Measurement Pixel (ChatGPT Ads) nur nach Consent, gleicher Knopf "Marketing akzeptieren" (src/lib/oaiq.ts, Kopplung in CookieConsent.tsx). Events: page_viewed (Seitenwechsel), lead_created und appointment_scheduled (Probetraining, Termin nur bei fester Buchung), checkout_started (Shop), order_created (Shop-Danke und Weihnachtsgutschein, einmal je Stripe-Sitzung, event_id). Beträge in Cent, EUR, nur Felder aus der OpenAI-Doku (Supported Events). ID nur über VITE_OPENAI_PIXEL_ID in Netlify (Kontext Production), ohne ID lädt nichts. Für npm run deploy vom eigenen Rechner die ID in .env.production.local (gitignored), scripts/check-deploy-env.mjs warnt ohne ID und bricht mit VITE_OPENAI_PIXEL_DEBUG=1 ab. Einwilligung zählt für OpenAI nur zum aktuellen Bannertext (localStorage skill-cgn-consent-version = 2), ältere Zustimmungen laden nur Meta und Google, der Banner kommt dann einmal neu. CSP-Hosts bzrcdn.openai.com und bzr.openai.com in netlify.toml.
- Kündigungsbutton /kuendigung mit Netlify Forms (form name="kuendigung", data-netlify).
- Rechtstexte 1:1 aus reference-site/impressum.html, datenschutz.html, agb.html übernehmen.

## Referenz
/reference-site enthält die aktuell live geschaltete statische Version aller Seiten. Inhalte und Texte von dort übernehmen, Design mit 21st.dev-Bausteinen aufwerten.

## Befehle
npm install · npm run dev · npm run build · npm run deploy (braucht `netlify login` einmalig und `netlify link` auf das Projekt stellular-lokum-05d42f)
