# Auftrag an den Coding-Agenten: Zwei Tarife, Landingpage GYM 29, Design-Aufwertung (Stand 15.12.2026)

Repo: BorisK-ctrl/skill-cgn-website (Vite, React, TypeScript, Tailwind, Netlify stellular-lokum-05d42f). Das Repo ist öffentlich.
Lies zuerst CLAUDE.md. Sie gilt vor diesem Auftrag. Wo dieser Auftrag der Datei widerspricht, frag nach, statt zu raten.
Texte auf Deutsch. Nur Punkt, Komma, Fragezeichen. Keine Gedankenstriche, keine Emojis. Claims bleiben Englisch (Show up. Earn it. Put in the work.).

Dieser Auftrag ersetzt claude/codex-brief-tarife-2027.md in den Punkten Tarife, Startseite und Mitgliederpreise.

## Arbeitsweise
1. Eigener Branch `zwei-tarife-gym29`. Drei getrennte Pull Requests in dieser Reihenfolge: A Tarife, B Landingpage GYM 29, C Design.
2. Kein Merge nach main und kein Deploy auf Production, bevor Boris die Netlify Deploy Preview abgenommen hat.
3. Keine Testverträge in Magicline. Formulare bis zur Zusammenfassung testen, nicht absenden. Den echten Testkauf macht Boris.
4. Keine Namen, Telefonnummern oder Mitgliederdaten ins Repo. Keine Schlüssel ins Repo.
5. Rechtstexte (Impressum, Datenschutz, AGB) nicht anfassen.
6. Preise nie hart codieren. Alle Mitgliedschaftspreise, Laufzeiten und Gebühren kommen aus dem rate-bundle (src/lib/tariffs.ts, src/lib/useTariffs.ts).

## A. Zwei Tarife statt drei

Entscheidung Boris 14. und 15.12.2026: Es gibt nur noch GYM und SKILL. PERFORMANCE wird nicht mehr neu verkauft. Bestandsverträge bleiben unberührt.

### A1. src/config/offers.ts
- `TariffKey` wird `"gym" | "skill"`. PERFORMANCE aus `TARIFFS`, `IDS`, `MOBILE_ORDER`, `COMPARE_ROWS`, `MEMBER_PRICE_ROWS`, Icons und Reihenfolge-Klassen entfernen.
- `tariffByName("PERFORMANCE")` darf auf dem Server weiter einen Namen für Mails und Berichte liefern, falls alte Verträge durchlaufen. Löse das ohne die Karte wieder sichtbar zu machen.
- GYM, Satz: "Du trainierst allein." Inhalt genau so:
  1. "Gym, Dusche, Getränke, Handtuch."
  2. "Körperscan und Trainingsplan zum Start."
- SKILL, Satz: "Dein Coach bleibt dran." Inhalt genau so:
  1. "Alles aus GYM."
  2. "4 Kurse im Monat."
  3. "Check-up alle 8 Wochen. 30 Minuten 1:1 mit deinem Coach. Körperscan, Auswertung, neuer Trainingsplan."
- Das Wort "Check-up" ersetzt überall "Körperscan und Gespräch mit dem Coach" und "Coach-Gespräch" (Karten, Vergleich, FAQ, Mails, iPad). Nicht "Personal Training" dafür schreiben. Personal Training ist ein eigenes Produkt.
- Etikett SKILL bleibt `RECOMMENDED_LABEL` ("Unsere Empfehlung").

### A2. Laufzeiten
- GYM: nur "Monatlich kündbar". Kein Laufzeit-Schalter, auch wenn Magicline einen 12-Monats-Term liefert.
- SKILL: Schalter "Monatlich kündbar" und "12 Monate, 1 Monat geschenkt" wie bisher, Geschenktext nur wenn Magicline ihn bestätigt (freeFirstMonth).
- Zeile unter den Karten: "Monatlich kündbar. Keine Aufnahmegebühr." Der Satz zur Aufnahmegebühr nur bei flatFees 0.

### A3. Preise
- Zielpreise: GYM 39 €, SKILL 69 €. Die Preise stellt das Team in Magicline um. Der Code zeigt, was das rate-bundle liefert. Prüfe nur, dass nirgends 37, 75 oder 169 als Text steht.
- Bundle-IDs bleiben: GYM 1215946530, SKILL 1215946560. Bundle 1215946600 (PERFORMANCE) nicht mehr laden.

### A4. Mitgliederpreise und Vergleich
- Tabelle Mitgliederpreise: nur noch Zeile "Extra-Kurs, normal 20 €" mit GYM 15 € und SKILL 12 €, und die Zeile "Freund mitbringen" wie bisher.
- Zeile Personal Training entfernen. Die Werte sind veraltet. Stattdessen ein Link "Personal Training ansehen" auf die PT-Seite. PT-Preise bleiben dort wie sie sind.
- Vergleichstabelle: Gym und Dusche, Getränke und Handtuch, Kurse im Monat, Check-up, Laufzeit. Zeile Parken entfernen. Spalte SKILL hinterlegt.

### A5. Seiten, Navigation, Weiterleitungen
- /mitgliedschaft: zwei Karten. Am Rechner GYM links, SKILL rechts und größer. Am Handy SKILL zuerst.
- /mitgliedschaft/performance leitet auf /mitgliedschaft (Client und netlify.toml). Dankeseite bleibt für laufende Abschlüsse erreichbar.
- Startseite: Überschrift "Zwei Tarife. Ein Ziel." Die Überschrift zählt bereits die buchbaren Tarife, prüfe den Text.
- FAQ: Antwort zum Parken für PERFORMANCE entfernen. Antwort Wechsel: "Von GYM auf SKILL jederzeit zum nächsten Abrechnungstermin. Von SKILL auf GYM zum Laufzeitende."
- Mails und Tagesbericht "Verkauf gestern": Zeilen GYM, GYM 29, SKILL. PERFORMANCE nur noch in der Summe, falls Altfälle auftauchen.
- Sitemap, Prerender und strukturierte Daten prüfen, dort darf kein dritter Tarif mehr stehen. Der Prerender von /mitgliedschaft zeigte zuletzt noch Cyber-Week-Text, bitte mit bereinigen.

## B. Landingpage GYM 29 unter /gym29

Zweck: einziges Ziel aller bezahlten Anzeigen (Meta, Google, ChatGPT). Die Seite ist von der Startseite, vom Menü und vom Footer aus NICHT verlinkt. `noindex, nofollow`, nicht in der Sitemap. Auf der Startseite und auf /mitgliedschaft steht GYM mit dem regulären Preis aus dem rate-bundle.

### B1. Angebot
- GYM für 29 € alle 4 Wochen, dauerhaft, monatlich kündbar, keine Aufnahmegebühr. Gilt für die ersten 500 Mitglieder. Danach zahlen neue Mitglieder den regulären GYM-Preis.
- Entscheidung Boris 17.12.2026: Abbuchung alle 4 Wochen, das sind 13 Abbuchungen im Jahr. Wie in der Black Week. GYM 39 € und SKILL 69 € bleiben monatlich.
- Pflicht für jeden Text zu diesem Angebot: immer "29 € alle 4 Wochen". Nie "29 € im Monat", nie "monatlich 29 €". "Monatlich kündbar" bleibt richtig und darf stehen. Die Wortwahl kommt aus dem Bundle: paymentFrequency 4 WEEK ergibt "alle 4 Wochen", 1 MONTH ergibt "im Monat". Nicht fest in den Code schreiben.
- Eigenes Magicline-Angebot "GYM 29" auf dem Tarif ONLY GYM, Laufzeit 1 Monat, Abrechnung alle 4 Wochen. Das Team legt es an. Bundle-ID kommt über `VITE_BUNDLE_GYM29_1M` (Format wie die anderen VITE_BUNDLE-Variablen).
- Ohne gesetzte ID oder ohne Preis im rate-bundle: /gym29 leitet auf /mitgliedschaft. Kein Platzhalterpreis, kein Absturz. Das alte Black-Week-Bundle 1215762330 nicht verwenden.
- Inhalt wie GYM: Gym, Dusche, Getränke, Handtuch, Körperscan und Trainingsplan zum Start. Nicht enthalten: Kurse. Dafür Extra-Kurs 15 € oder Wechsel auf SKILL.
- Kleingedrucktes: "Preis inklusive Mehrwertsteuer. Für Neukunden ab 18. Kein Wechsel aus laufenden Verträgen. 29 € gelten für die ersten 500 Mitglieder, solange der Vertrag läuft."

### B2. Zähler freie Plätze
- Text: "Noch X von 500 Plätzen zu 29 €." X muss echt sein. Eine erfundene Zahl ist irreführende Werbung.
- Quelle: Netlify Function `gym29-plaetze`, liest eine Zahl mit Zeitstempel aus Netlify Blobs. Geschrieben wird der Wert über die bestehende Team-Schnittstelle von SKILLTOOL2 (gleiche Anmeldung, neuer Endpunkt `POST /api/skilltool2/gym29` mit `{ mitglieder: Zahl }`). X = 500 minus mitglieder, nie unter 0.
- Ist der Wert älter als 8 Tage oder fehlt er, wird der Zähler ausgeblendet. Der Rest der Seite bleibt.
- Bei X = 0 zeigt die Seite "Die 500 Plätze zu 29 € sind vergeben." und einen Button auf /mitgliedschaft. Kein Kauf mehr über /gym29.

### B3. Aufbau der Seite, mobil zuerst (390 px)
1. Kopf: Logo, rechts "Köln Innenstadt". Kein Menü.
2. Hero mit Studiofoto: Dachzeile "HYROX Official Gym", Überschrift "GYM. 29 € alle 4 Wochen." (Preis und Rhythmus aus dem Bundle), darunter "Monatlich kündbar. Keine Aufnahmegebühr.", Zähler, Button "Jetzt starten". Preis, Bild und Button müssen ohne Scrollen sichtbar sein.
3. "Alles drin." als Liste mit Haken. Letzte Zeile grau: "Kurse und Coaching: nicht enthalten."
4. Zwei Fotos (Schlitten, 3D Körperscan).
5. "Dein Start." in drei Schritten: Online abschließen. Termin für Körperscan und Trainingsplan wählen. Bändchen abholen und loslegen.
6. Drei Bewertungen aus dem bestehenden Bewertungsblock.
7. Formular, gleiche drei Schritte wie /mitgliedschaft/:tarif (StartCheckout), eingebettet auf der Seite.
8. Standort: Herzogstraße 16 bis 20, Parkhaus Brückenstraße.
9. FAQ, nur diese Fragen: Was kostet es? Wie lange läuft der Vertrag? Was ist drin? Was ist nicht drin? Wer kann buchen? Widerruf. Antworten aus B1, nichts dazu erfinden. Antwort auf "Was kostet es?": "29 € alle 4 Wochen, dauerhaft. Kein Preissprung. Abgebucht wird alle 4 Wochen, das sind 13 Abbuchungen im Jahr."
10. Feste Leiste unten: "29 € alle 4 Wochen" (aus dem Bundle) und Button "Jetzt starten". Sie darf Formularfelder und den Cookie-Banner nicht verdecken.
- Keine Challenge, kein SKILL-Vergleich, kein Link zur Startseite außer im Fußbereich zu Impressum, Datenschutz, AGB, Vertrag kündigen.
- Nie das Wort "Hallenschuhe". Ehemalige Coaches (Tommy, Cat, Björn, Franzi) nicht nennen oder zeigen.

### B4. Zahlung
- Bekannter Fehler: Karte und Apple Pay (ExpressCheckout) erzeugen in Magicline keinen Vertrag. Auf /gym29 deshalb nur SEPA-Lastschrift, bis ein Abschluss mit Karte nachweislich einen Vertrag über createContract anlegt.
- Bitte den Fehler in einem eigenen Issue beschreiben: Ursache, Lösungsvorschlag, Aufwand. Nicht in diesem Auftrag umbauen, ohne Rückfrage.

### B5. Dankeseite /gym29/danke
- "Du bist drin." Vertrag ist angelegt, Bestätigung kommt per Mail.
- Direkt darunter die Terminbuchung für Körperscan und Trainingsplan (bestehende Komponente OnboardingBooking). Der Kunde wählt den Termin selbst.
- Adresse, Öffnungszeiten, was mitbringen: Sportsachen, saubere Sportschuhe.
- Willkommensnachricht nach Kauf ohne Probetraining-Link und ohne Satz zu Kursen.

### B6. Messung (alles nur nach Zustimmung, wie in CLAUDE.md)
- Meta Pixel: PageView, ViewContent mit content_name "GYM 29", InitiateCheckout beim Absenden von Schritt 1, Purchase auf der Dankeseite mit value aus dem Bundle, EUR, einmal je Vertragsnummer.
- OpenAI Pixel (src/lib/oaiq.ts): page_viewed, checkout_started, und auf der Dankeseite subscription_created mit Betrag in Cent, EUR, event_id je Vertragsnummer. Nur Felder aus der OpenAI-Doku. Falls subscription_created dort nicht passt, vor dem Bau Rückfrage.
- Google Ads Conversion "Kauf" auf der Dankeseite wie bisher.
- UTM-Parameter und Referrer in Vertragsnotiz und Mail "Neuer Vertrag". Erwartete Quellen: utm_source meta, google, chatgpt.
- CSP in netlify.toml prüfen.

## C. Design-Aufwertung

Ziel: Die Seite soll moderner und hochwertiger wirken, ohne die Marke zu verlassen. Kein neues Design, sondern mehr Sorgfalt im bestehenden.

### C1. Was fest bleibt
- Schriften: Bebas Neue (Headlines, Versalien), Space Grotesk (Text, Buttons), IBM Plex Mono (Preise, Zeiten, Labels). Keine weiteren Schriften.
- Farben: Schwarz #000, Anthrazit #2A3133, Gelb #FBFF00, Grau #b0b8bc und #d4d9db, Weiß.
- Logo nur aus /public/img. Nie nachbauen.
- Optische Referenz laut CLAUDE.md ist der Ordner manus-src. Der Ordner liegt auf main aktuell nicht im Repo. Liegt er bei dir lokal, gilt er. Fehlt er, gilt der Look der bestehenden Seiten /mitgliedschaft und Startseite, und du meldest das im PR.

### C2. Neue Datei DESIGN.md im Repo-Wurzelordner
Lege DESIGN.md an und verweise in CLAUDE.md darauf. Lege zusätzlich AGENTS.md mit einem Satz an, der auf CLAUDE.md und DESIGN.md zeigt, damit auch Codex beide liest. Inhalt von DESIGN.md:
- Farbrollen und Farbbudget: rund 60 % Schwarz und Anthrazit, 30 % Weiß und Grau für Text, höchstens 10 % Gelb. Gelb ist für den einen wichtigsten Knopf je Bildschirm, für Preise und für eine Zeile der Überschrift. Nie als große Fläche außer in der Aktionsleiste oben und der festen Leiste unten.
- Schriftgrößen als feste Stufen mit clamp, Headlines sehr groß und eng gesetzt, Zeilenhöhe 0,88 bis 0,95. Fließtext 16 bis 18 px, Zeilenhöhe 1,5.
- Abstände als feste Stufen (4, 8, 12, 16, 24, 32, 48, 64, 96, 128). Abschnitte am Rechner mindestens 96 px Luft, am Handy 56 px.
- Kanten, Flächen, Schatten und Effekte so wie in der Referenz. Pro Seite einheitlich.
- Liste "Nie": Verläufe in Lila oder Blau, Glas-Effekte, Emojis, Sterne-Grafiken, Stockfotos, zentrierte Textwüsten, drei gleiche Kacheln mit Icon oben, mehr als ein gelber Knopf je Bildschirm.

### C3. Konkrete Verbesserungen
1. Hero Startseite: ein einziger abgestimmter Auftritt beim Laden. Dachzeile, Headline zeilenweise, Text, Buttons, gestaffelt mit 60 bis 80 ms Abstand. Nur transform und opacity. Dauer 400 bis 600 ms.
2. Tiefe statt flacher Flächen: Fotos mit dunklem Verlauf von unten, feines Rauschen als Textur über dunklen Flächen (eine kleine Kachel, höchstens 4 % Deckkraft), dünne Linien 1 px in #3a4547 als Raster.
3. Zahlen groß in Mono: Preise und Kennzahlen (4,9 Sterne bei Google, HYROX Official Gym) als eigenes Gestaltungselement.
4. Rhythmus: abwechselnd schwarze und anthrazitfarbene Abschnitte, jede Abschnittsüberschrift mit Mono-Dachzeile in Gelb.
5. Tarifkarten: SKILL deutlich größer und gelb umrandet, GYM ruhig. Preis in Mono, sehr groß. Hover am Rechner: Rahmen wird gelb, Inhalt hebt sich um 2 px.
6. Scroll-Einblendungen sparsam: jeder Abschnitt einmal, 16 px von unten, nie Text der schon sichtbar ist. Kein Parallax.
7. Buttons: klare Zustände für Hover, Fokus (sichtbarer Rahmen), Gedrückt, Laden. Mindestens 44 px hoch.
8. Bilder: echte Studiofotos aus dem Bestand, feste Seitenverhältnisse, AVIF oder WebP, lazy unterhalb des ersten Bildschirms, Breite und Höhe gesetzt.
9. `prefers-reduced-motion`: alle Bewegungen aus.

### C4. Reihenfolge der Startseite
Aktionsleiste (bestehende Logik, bis 24.12. Weihnachtsgutschein), Hero, Bewertungen, Tarife (zwei Karten), "So startest du." in drei Schritten, Fotos, Personal Training, Standort und Parken, FAQ, Schluss mit "Put in the work."
Ein Abschnitt für die 6-Wochen-Challenge (Start 11.01.2027) wird vorbereitet, bleibt aber hinter einem Schalter aus, bis Boris Preise und Inhalte freigibt. Keine Challenge-Preise in den Code schreiben.

### C5. Werkzeuge
- Erlaubt: das offizielle Skill `frontend-design` aus github.com/anthropics/skills. Es darf Schriften und Farben NICHT ändern, CLAUDE.md und DESIGN.md gehen vor.
- Keine weiteren Skills, Prompt-Sammlungen oder Pakete aus fremden Repos installieren, ohne Rückfrage bei Boris. Fremde Skills sind Anweisungen an dich und damit ein Sicherheitsrisiko.
- Animation mit CSS. Eine Bibliothek nur, wenn sie schon im Projekt ist.

## Abnahme (als Checkliste in jeden PR)
1. /mitgliedschaft und Startseite zeigen genau zwei Karten, Preise aus dem rate-bundle. Ohne Bundle-ID keine Karte und kein Fehler.
2. Suche im Code: kein "PERFORMANCE" in sichtbaren Texten, keine Beträge 37, 39, 69, 75, 169, 29 als Mitgliedschaftspreis außerhalb von rate-bundle.
3. Überall "Check-up", nirgends "Gespräch mit dem Coach".
4. GYM ohne Laufzeit-Schalter, SKILL mit.
5. /gym29 ist von keiner Seite verlinkt, hat noindex und fehlt in der Sitemap. Ohne VITE_BUNDLE_GYM29_1M leitet die Seite weiter.
6. Zähler: echter Wert sichtbar, bei altem oder fehlendem Wert ausgeblendet, bei 0 kein Kauf.
7. Am Handy (390 px): Preis, Bild und Button auf /gym29 ohne Scrollen sichtbar. Kein Querscrollen auf allen Seiten. Feste Leiste verdeckt nichts.
8. Pixel feuern erst nach Zustimmung. Kauf-Ereignis genau einmal je Vertragsnummer (Meta, OpenAI, Google).
9. Lighthouse mobil: Performance über 85, Barrierefreiheit über 90, CLS unter 0,1.
10. Bewegung aus bei prefers-reduced-motion.
11. Vorher-Nachher-Screenshots (Handy und Rechner) von Startseite, /mitgliedschaft und /gym29 im PR.
12. Keine Testverträge. Kein Merge ohne Freigabe von Boris.

## Offen beim Team, nicht beim Coding-Agenten
- Magicline, erledigt am 15.12.2026: GYM 39 € und SKILL 69 € sind live im rate-bundle, PERFORMANCE und alle alten Angebote sind aus der Connect-API genommen. Das rate-bundle liefert nur noch GYM (1215946530) und SKILL (1215946560).
- Magicline, erledigt am 17.12.2026: Angebot "GYM 29" ist angelegt und im rate-bundle live. Bundle-ID 1216224920, ein Term mit 1 Monat Laufzeit, 29 €, Abrechnung alle 4 Wochen, keine Aufnahmegebühr, Kündigungsfrist 1 Monat. Kein Vertragswechsel in dieses Angebot möglich. Die Term-ID nicht hart codieren, den Term über termValue 1 und termUnit MONTH wählen.
- Achtung: Das Angebot ist damit über die Schnittstelle schon buchbar. Die Website darf es bis zur Abnahme von /gym29 nirgends anzeigen, auch nicht auf /vor-ort, wenn Boris das nicht ausdrücklich will. Bitte prüfen und im PR melden.
- Netlify: VITE_BUNDLE_GYM29_1M setzen.
- Challenge: Preise und Inhalte.
- Öffnungszeiten für den Standort-Block bestätigen.
