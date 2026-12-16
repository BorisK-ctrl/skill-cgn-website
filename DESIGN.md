# DESIGN.md, Gestaltung von skill-studios.com

Gilt für alle Seiten. CLAUDE.md geht vor (Logo, Schriften, Texte, Fachliches, Messung).
Optische Referenz laut CLAUDE.md ist der Ordner manus-src. Er liegt nicht im Repo (steht in .gitignore). Solange er fehlt, gelten diese Datei und der Look von Startseite und /mitgliedschaft.
Kein neues Design, sondern mehr Sorgfalt im bestehenden. Die Werte hier sind die Werte im Code (tailwind.config.js, src/styles/index.css, Abschnitt "Grundlagen nach DESIGN.md"). Wer einen Wert ändert, ändert beide Stellen.

## Marke in einem Satz
Schwarz, große eng gesetzte Versalien, ein gelber Akzent, echte Fotos aus dem Studio. Klar und hart, ohne Deko.

## Farben
Es gibt genau diese Farben. Neue Farben gibt es nicht. Zwischentöne gibt es nur als Deckkraft einer Farbe aus der Palette und nur in den Stufen unter der Tabelle.

| Rolle | Wert | Tailwind (alte Namen in Klammern) |
|---|---|---|
| Grund | #000000 | bg-black (bg-background) |
| Fläche | #2A3133 | bg-anthracite (bg-card, bg-secondary) |
| Akzent | #FBFF00 | bg-primary, text-primary, border-primary (yellow, accent, ring) |
| Text auf Gelb | #000000 | text-primary-foreground |
| Text | #FFFFFF | text-white (text-foreground) |
| Text ruhig, Fließtext auf Flächen | #d4d9db | text-grey-light |
| Nebeninfo, Labels, Kleingedrucktes | #b0b8bc | text-grey (text-muted-foreground) |
| Linie | #3a4547 | border-line (border-border, bg-muted) |

- Gelb mit Deckkraft nur in diesen Stufen, so wie auf Startseite und /mitgliedschaft: 5 % als Fläche hinter einem gelben Rahmen (offene FAQ-Frage, gewählte Option), 10 % als Fläche der hervorgehobenen Spalte (SKILL in Vergleich und Mitgliederpreisen) und von Hinweisen mit gelbem Balken, 20 % hinter Häkchen (Liste der empfohlenen Tarifkarte), 60 % als Rahmen beim Überfahren (FAQ-Frage). Dazu die Linien des Rasters im Hero (.campaign-grid) mit 4,5 %. npm run test:design lässt für Gelb nur diese Stufen zu, ältere Seiten mit weiteren Stufen stehen dort mit ihrer Anzahl (TINT_LEGACY), dort darf es nur weniger werden. Der Cookie-Banner behält Gelb 90 % beim Hover wie im Live-Stand (siehe Knöpfe).
- Weiß mit Deckkraft: Text von 60 bis 90 % (siehe unten), 55 % nur für Beispieltext in Formularfeldern (placeholder, klar dunkler als eine Eingabe, 6,2:1 auf Schwarz und 5,2:1 auf Anthrazit). Er kommt nur aus den Regeln in src/styles/index.css, nie aus Klassen placeholder: in den Seiten, npm run test:design prüft das. 5 bis 10 % als Platzhalter, solange ein Preis oder ein Formular lädt, und als Fläche beim Überfahren (Menüknopf der Navbar), 4 % im Korn.
- Schwarz mit Deckkraft nur im dunklen Verlauf unter Text auf Fotos (.skill-shade, auf /gym29 der Verlauf über dem Hero-Foto am Handy).
- Ältere Seiten haben weitere Zwischentöne, etwa border-white/10 statt border-line. Neue Stellen nehmen nur die Stufen hier.
- Farbbudget je Bildschirm: rund 60 % Schwarz und Anthrazit, 30 % Weiß und Grau für Text, höchstens 10 % Gelb.
- Gelb nur für den einen wichtigsten Knopf je Bildschirm, für Preise, für eine Zeile der Überschrift und für die Mono-Dachzeile (.eyebrow). Kleine Zeichen wie Häkchen und Icons dürfen gelb sein.
- Gelb nie als große Fläche, außer in der Aktionsleiste oben und in der festen Leiste unten am Handy (MobileContactBar). Abschlüsse von Seiten sind schwarz oder anthrazit, nicht gelb.
- Fehler und Hinweise in Gelb mit klarem Text (destructive zeigt auf Gelb), nie Rot oder Grün.
- Grauer Text nur über text-grey und text-grey-light. Beide halten auf Schwarz und Anthrazit mindestens 4,5 zu 1 (#b0b8bc auf #2A3133 rund 6,6 zu 1). Weiß mit Deckkraft für Text von 60 bis 90 % (text-white/60 bis /90, text-foreground/60 bis /90), Ausnahmen sind der Beispieltext in Formularfeldern mit 55 % (siehe oben) und der Cookie-Banner wie im Live-Stand (Schließen-Knopf 50 %, siehe Knöpfe). Die Grenze 60 % lässt Luft: auf Anthrazit reicht der Kontrast bei 50 % nur noch knapp (4,5 zu 1), darunter nicht mehr.
- Text auf Gelb immer Schwarz.
- Ältere Seiten schreiben Werte der Palette noch direkt, etwa bg-[#FBFF00] oder bg-[#2A3133]. Neue Stellen nehmen die Tokens.
- Dieselben Werte stehen als CSS-Variablen in :root (src/styles/index.css), etwa --line, --grey, --grey-light.

## Schrift
- Bebas Neue (font-display, auf Kampagnenseiten campaign-display) nur für Headlines in Versalien, Gewicht 400, kein künstliches Fett.
- Space Grotesk (font-sans) für Text und Knöpfe.
- IBM Plex Mono (font-mono, campaign-mono) für Preise, Zeiten, Kennzahlen, Labels und Dachzeilen.
- Keine weiteren Schriften.
- Umbruch: Überschriften, Absätze, Beschriftungen und Knöpfe (h1 bis h6, p, li, dt, dd, blockquote, figcaption, button, summary, label) haben text-wrap-style: pretty, außer im Cookie-Banner (er bricht um wie im Live-Stand, siehe Knöpfe). Das ist ein Hinweis an den Browser, keine Garantie: Chromium vermeidet damit meist ein einzelnes kurzes Wort in der letzten Zeile, Browser ohne pretty brechen normal um, nachgemessen ist nur Chromium. Wo trotzdem ein kurzes Wort allein steht, verbindet ein geschütztes Leerzeichen (\u00a0 in Zeichenketten, &nbsp; in JSX) die letzten zwei Wörter: "unter den&nbsp;Baum.", "per&nbsp;E-Mail.", "50667&nbsp;Köln". Zahl und Einheit stehen mit geschütztem Leerzeichen, das hält in jedem Browser: 39 €, 12 Uhr, 8 Tage, 30 Minuten. Texte aus Daten, die auch Mails, Stripe oder Tests mit genauem Wortlaut nutzen (src/config/offers.ts, src/lib/weihnachten.ts), behalten das normale Leerzeichen, die Seite setzt das geschützte erst beim Anzeigen mit zusammen() aus src/lib/umbruch.ts, kurze Zusätze in schmalen Zellen mit ohneEinzelwort(). Zwei Stellen bleiben, gemessen am 16.12.2026 in Chromium: Auf /gym29 steht die Öffnungszeit im Kopf von 768 bis 828 px als "07:00 / bis / 22:00" und von 830 bis rund 1220 px als "07:00 bis / 22:00", ein geschütztes Leerzeichen vor 22:00 ließe die Zeile von 768 bis 828 px überlaufen. Auf /startmonat steht die Überschrift von 768 bis 808 px als "Zu zweit / fit ins / neue / Jahr.", dort reicht die Breite nicht für "neue Jahr." in einer Zeile. npm run test:design prüft Zahl und Einheit in den festen Texten der Seiten und Komponenten (Einheiten aus src/lib/umbruch.ts), außer den Rechtstexten (nicht anfassen) und beendeten oder weitergeleiteten Seiten (UMBRUCH_SKIP in scripts/test-design.mjs). Was Hilfsfunktionen oder Daten liefern, sieht der Test nicht: Die Preisformate für /vor-ort (src/lib/magicline.ts) setzen das geschützte Leerzeichen selbst, Texte aus Daten brauchen zusammen().

Stufen mit clamp, Headlines sehr groß und eng gesetzt:

| Stufe | Klasse | Größe | Zeilenhöhe |
|---|---|---|---|
| Hero | text-display-xl | clamp(3.5rem, 12vw, 8rem) | 0,88 |
| Abschnitt | text-display-lg | clamp(2.5rem, 7vw, 4.5rem) | 0,9 |
| Unterüberschrift | text-display-md | clamp(1.75rem, 3.5vw, 2.25rem) | 0,95 |
| Preis, Kennzahl (Mono) | text-figure | clamp(2.75rem, 8vw, 4.5rem) | 1 |
| Preis der empfohlenen Tarifkarte (Mono) | text-figure-xl | clamp(4rem, 14vw, 6.5rem) | 1 |
| Fließtext groß | text-body-lg | 18 px | 1,5 |
| Fließtext | text-body | 16 px | 1,5 |
| Dachzeile (Mono) | text-eyebrow oder .eyebrow | 12 px, Laufweite 0,2em | 1,3 |

- Abschnittsüberschrift: font-display text-display-lg uppercase tracking-tight, eine Zeile davon in text-primary.
- Fließtext 16 bis 18 px mit Zeilenhöhe 1,5, Zeilen höchstens rund 65 Zeichen breit (max-w-xl bis max-w-2xl).
- Neuer Text nie unter 12 px (text-xs). Bestehende 10 und 11 px Labels werden beim nächsten Umbau ihrer Seite angehoben.
- Ausnahme: die Aktionsleiste oben auf der Startseite, am Handy 11 px (ab 640 px 12 px). Die Tage bis zum Ende des Angebots kommen erst im Browser dazu. Gemessen am 16.12.2026 in Chromium mit "noch 8 Tage": Von 412 bis 569 px Breite (Lighthouse mobil misst mit 412 px) bleibt die Leiste mit 11 px auch mit den Tagen bei zwei Zeilen (57 px), mit 12 px bekäme sie bei 412 px eine dritte und schöbe die Seite (Kommentar in src/pages/Home.tsx). Von 328 bis 411 px hat sie vorgerendert zwei Zeilen und mit den Tagen drei (57 auf 74 px), die Seite rutscht dort 17 px nach unten (CLS meist 0,016 bis 0,022 je nach Höhe des Bildschirms, bei 328 px je nach Höhe und Lauf mit einem zweiten Sprung, dann bis 0,046). Unter 328 px hat sie schon vorgerendert drei Zeilen. Am Tablet wird sie mit den Tagen von einer auf zwei Zeilen höher: von 570 bis 639 px um 13 px und von 645 bis 772 px um 12 px (CLS rund 0,015 bei 600 px, 0,025 bei 700 px, 0,055 bei 768 px, iPad hochkant, an den Rändern bei 570, 639 und 645 px meist mit einem zweiten Sprung, bis 0,037, je Breite vier Läufe). Ab 773 px bleibt sie in einer Zeile. Grenze für gut ist 0,1. Das ist noch offen, die Länge hängt vom Angebot und von der Zahl der Tage ab.
- Preise und Kennzahlen in Mono als eigenes Gestaltungselement, die Bewertung als Zahl aus src/lib/reviews.ts, nie als Sterne.

## Abstände
- Nur diese Stufen: 4, 8, 12, 16, 24, 32, 48, 64, 96, 128 px (Tailwind 1, 2, 3, 4, 6, 8, 12, 16, 24, 32).
- Abschnitte mit .section-black oder .section-anthracite: am Handy 56 px oben und unten, ab 768 px 96 px. Die ältere Klasse .sec hat dieselben Werte.
- Innenabstand von Karten 24 bis 32 px (p-6, p-8), die empfohlene Tarifkarte mehr.
- Inhaltsbreite: container auf Startseite und /mitgliedschaft (bis 1400 px mit Rand), max-w-site (1180 px) auf Formular- und Kampagnenseiten.

## Kanten, Flächen, Schatten, Effekte
- Keine Rundungen und keine Schatten. Rundungen sind global aus (src/styles/index.css). Schatten hält npm run test:design aus dem Code (keine Klassen shadow-* und drop-shadow, in CSS kein box-shadow und kein text-shadow außer none), rounded-* ebenso. Einzige Ausnahme ist der Schatten nach oben am Cookie-Banner wie im Live-Stand (siehe Knöpfe).
- Linien 1 px in #3a4547: border-line für Rahmen, .skill-lines für Raster zwischen Karten (Linienfarbe als Hintergrund, 1 px Abstand, die Karten haben eine eigene Fläche). Einzige Ausnahme ist das Raster im Hintergrund des Hero (.campaign-grid), gelb mit 4,5 % (siehe Farben).
- Hervorhebung mit 2 px Gelb (border-2 border-primary), nur für die empfohlene Tarifkarte und gewählte Optionen.
- Feines Korn über dunklen Flächen: eine kleine SVG-Kachel (140 px, weiß, höchstens 4 % Deckkraft). Kommt mit .section-black und .section-anthracite, einzeln über .skill-noise.
- Fotos mit festem Seitenverhältnis. Steht Text auf einem Foto, liegt mit .skill-shade ein dunkler Verlauf von unten darunter.
- Keine Glas-Effekte (backdrop-blur, halbdurchsichtige Flächen über Inhalt). Navbar, Banner und Leisten sind deckend.
- Diagonale Schnitte (campaign-cut) nur auf Kampagnenseiten wie bisher. Pro Seite einheitlich.

## Rhythmus
- Abschnitte wechseln zwischen .section-black und .section-anthracite. Karten auf Schwarz sind bg-card, auf Anthrazit bg-background.
- Vor dem Footer (Anthrazit mit gelber Linie oben) steht ein schwarzer Abschnitt. Wo sich zwei gleiche Flächen treffen, trennt sie die gelbe Linie unter dem Hero.
- Jede Abschnittsüberschrift bekommt eine Mono-Dachzeile in Gelb (.eyebrow, alter Name .kick).

## Knöpfe
Genau zwei Stile, beide mit Space Grotesk 700, Versalien, Laufweite 0,14em:

| Klasse | Aussehen | Wofür |
|---|---|---|
| .btn-primary | gelb, Text schwarz | die eine wichtigste Handlung je Bildschirm |
| .btn-secondary | weiß umrandet, Text weiß | alles andere |

- Höhe: Standard 52 px, .btn-sm 44 px, .btn-lg 60 px. Nie unter 44 px, außer im Cookie-Banner.
- Ausnahme Cookie-Banner (src/components/CookieConsent.tsx): Er ist die Einwilligung und bleibt in Text, Knöpfen und Aussehen wie im Live-Stand. Seine Knöpfe haben 11 px Schrift und sind 36,5 bis 55 px hoch ("Nur notwendige" bis 370 px Breite 55 px, darüber 38,5 px, "Marketing akzeptieren" bis 457 px 53 px, darüber 36,5 px), der Schließen-Knopf unter 768 px 32 px, dazu der Schatten nach oben, Gelb 90 % beim Hover, Weiß 50 % am Schließen-Knopf und der Umbruch ohne pretty (Regel [data-cookie-banner] in src/styles/index.css). Eine Änderung nur mit dem Anwalt. npm run test:design hält Elemente, Klassen, Texte, Links und Knöpfe samt ihrer Wahl fest, dazu die Ausnahmen für Schatten, Gelb 90 % und Umbruch. Nachgemessen am 16.12.2026 in Chromium: Höhe, Zeilen, Knöpfe und Links des Banners sind von 320 bis 1440 px Breite auf der Startseite und auf /gym29 gleich wie vor Teil C (#27).
- Zustände: Hover nur mit Maus (gelb wird weiß, Rahmenknopf wird weiß gefüllt), Fokus mit sichtbarem Rahmen 3 px (weiß um Gelb, gelb um den Rahmenknopf, nie entfernt), Gedrückt (#d4d9db, leicht kleiner), gesperrt oder Laden (halb deckend, der Text sagt, was passiert, aria-busy zeigt den Wartezeiger).
- Ein gelber Knopf je Bildschirm. Die feste Leiste unten am Handy zählt mit, sie blendet sich aus, solange ein Knopf mit data-promo-cta im Bild ist. Auf /shop fehlt sie ganz, dort klebt unten der eigene gelbe Kaufknopf (sie lag am Handy darüber und verdeckte ihn zu zwei Dritteln). Einzige Ausnahme ist der Weihnachts-Teaser oben auf /shop mit gelbem Feld "39 € verschenken" (ein Link auf /weihnachten), am Handy zusammen mit dem Kaufknopf im Bild. Er steht dort, solange die Seite für den Gutschein wirbt (useXmasDay in src/lib/blackweek.ts), und bleibt bis dahin so (Wortlaut von Boris am 15.12.2026). Die Navbar steht am Rechner in jedem Bild, deshalb hat sie nur Rahmenknöpfe (im aufgeklappten Menü unter 1280 px ist das Angebot gelb). Die ganze Leiste zeigt sie erst ab 1280 px, darunter das Menü, damit nichts rechts aus dem Bild fällt. Ein neuer Menüpunkt oder ein längerer Knopftext wird bei 1280 und 1440 px geprüft.
- .btn-bar für Knöpfe über die ganze Breite (Aktionsleiste oben, feste Leiste unten): mindestens 44 px hoch (die feste Leiste 56 px), Fokusrahmen innen.
- Leisten unten verdecken keinen Fokus. Jede Leiste unten (MobileContactBar, die Leisten auf /gym29 und /scan, die Leiste der beendeten Kampagnenseiten in src/components/CampaignLanding.tsx, der Cookie-Banner, der klebende Kaufknopf auf /shop) gibt useBottomBar() aus src/lib/bottomBar.ts als ref.
  - Gemessen wird die ganze Leiste samt Innenabstand, also auch mit dem Abstand zur Home-Leiste am iPhone, und samt ihrem Abstand zum unteren Rand (beim Kaufknopf 16 px). Daraus setzt die Seite --bottom-bar, die Höhe der höchsten eingeblendeten Leiste (auch eine weggeschobene zählt) plus 14 px für den Fokusrahmen, als scroll-padding unten (src/styles/index.css). Ohne Leiste bleiben die 14 px, damit der Rahmen auch am unteren Bildschirmrand ganz im Bild steht. So scrollt der Browser ein Element, das per Tab den Fokus bekommt, samt Rahmen über die Leiste.
  - Bis das Skript gemessen hat, nehmen Seiten mit data-mobile-bar unter 1024 px 90 px plus Abstand zur Home-Leiste, /shop (data-buy-bar) auf jeder Breite 94 px plus Abstand zur Home-Leiste. Solange der Cookie-Banner offen ist, bekommt die Seite unten Platz in seiner Höhe plus 14 px, damit auch der Footer über den Banner scrollt.
  - Wächst eine Leiste, während der Fokus schon steht, scrollt der Browser nicht von selbst. Beispiel ist der Kaufknopf auf /shop, er bekommt nach der Auswahl einer Karte je nach Produkt unter etwa 400 px Breite eine zweite Zeile (Einzelstunde bis 399 px, 5 Pass bis 333 px, bei 390 px nur die Einzelstunde, bei 320 px alle) und wächst von 64 auf 84 px. Dann rückt keepFocus das fokussierte Element wieder darüber, nur solange sein Fokusrahmen zu sehen ist (:focus-visible). Nach bloßem Tippen oder Klicken auf Karten und Knöpfe bleibt die Seite stehen, Textfelder zeigen den Rahmen auch nach Tippen und rücken mit.
  - Am Ende der Seite kann der Browser nicht weiter scrollen, dort braucht die Seite unten eigenen Platz. Der Footer hat am Handy 3,5rem plus Abstand zur Home-Leiste (src/components/Footer.tsx), /gym29 und /scan haben eigenen Innenabstand.
  - Wo die MobileContactBar fehlt (Checkout, /danke und /mitgliedschaft/danke, Probetraining, PT-Buchung, Startmonat, Formulare unter /mitgliedschaft/, /shop) und welche Seiten ganz ohne Navbar, Footer und Leiste sind, steht in src/lib/path.ts. Die Dankeseiten von /shop und /weihnachten behalten die Leiste. Der Pfad wird dort vereinheitlicht (dekodiert wie in React Router, Kleinbuchstaben, ohne Schrägstrich am Ende), die Regeln gelten also auch für /SHOP/, /Vor-Ort oder /sh%6Fp.
  - Geprüft am 16.12.2026 in Chromium mit Playwright (außerhalb des Repos), mit und ohne 34 px Abstand zur Home-Leiste, /shop auch bei 768 × 1024 und 1280 × 800 px.
  - Grenzen. In einem Textfeld holt der Browser die Schreibmarke ins Bild, nicht das ganze Feld. Ein Element, das höher ist als der freie Bereich zwischen Navigation und Leiste, steht nur zum Teil im Bild, so der Fotostreifen der Startseite, der Tarifvergleich und manches bei offenem Cookie-Banner auf kleinen Handys. Auf /shop bei 320 × 568 px mit 34 px Abstand zur Home-Leiste liegen bei Trial Pass und 5 Pass oben 8 px unter der Navbar, bei den Karten für 5er und 10er Personal Training oben 12 px unter der Navbar und unten 16 px unter dem Kaufknopf. Ebenso stehen die Karten am Handy quer und bei 200 % Zoom nur zum Teil im Bild. Wer auf /shop eine Karte mit der Maus anklickt und dann die Leertaste drückt, sieht den Rahmen, die Seite rückt aber nicht. Stand die Karte vorher ganz über dem Kaufknopf, liegt sie danach bis 20 px und ihr Rahmen bis 26 px darunter, war sie schon zum Teil verdeckt, mehr.
  - Oben hat die Seite 80 px Platz für die 82 px hohe Navbar (scroll-padding-top 5rem), beim Zurück-Tabben liegen deshalb bis 8 px des Fokusrahmens unter der Navbar, auf /shop bei 320 × 568 px ohne Abstand zur Home-Leiste nach der Auswahl der Karten für 5er und 10er Personal Training 2 px (auf allen Seiten so, Vorschlag für einen eigenen Schritt).
  - Solange der Cookie-Banner offen ist, liegt er am Handy über dem Kaufknopf auf /shop und bei wenig Höhe über dem Startknopf auf /gym29. Auf /gym29 ist der Startknopf ab dieser Höhe des sichtbaren Bereichs frei (gemessen am 16.12.2026 in Chromium auf jeder Breite von 320 bis 1440 px, mit 29 € und 123 freien Plätzen): bis 365 px Breite ab 740 px (bis 326 px ab 752 px, dort bricht der Zähler um), von 366 bis 457 px ab 709 bis 721 px, von 458 bis 639 px ab 682 bis 701 px, von 640 bis 767 px ab 743 bis 762 px, von 768 bis 1023 px ab 837 bis 877 px, ab 1024 px ab 665 bis 753 px. Preis und Zähler verschieben die Werte um einige Pixel, mit 129 € etwa ab 1024 px auf 668 bis 761 px. Das ist auf jeder Breite von 320 bis 1440 px genau wie vor Teil C (#27): Der Banner ist gleich, und die Dachzeile über dem Titel ist mit ihrer schwarzen Fläche so hoch wie vorher (ohne Innenabstand oben und unten, Zeilenhöhe 16,5 px). Sonst sind die Knöpfe erst nach der Wahl frei. Der Banner selbst hat unten keinen Abstand zur Home-Leiste, am iPhone enden seine Knöpfe 16 px über dem Rand im Bereich der Home-Leiste. Beides bleibt, der Banner ändert sich nur mit dem Anwalt.
  - npm run test:design prüft im Syntaxbaum jede Leiste unten, also jedes Element mit fixed oder sticky und bottom-… (auch mit Präfix wie md: oder [&>*]:, mit ! davor oder dahinter, als [position:fixed], in cn(…), Listen, Bedingungen und Schlüsseln wie cx({ fixed: true }), über Konstanten und Hilfsfunktionen derselben Datei), mit style position fixed oder sticky und bottom oder inset (auch als Konstante, mit Spread oder Kurzschreibweise), mit einer Klasse aus den CSS-Dateien in src, die so eine Leiste macht (auch CSS-Module und Regeln mit Attribut oder id), eine Hülle über den ganzen Bildschirm (inset-0, Inhalt unten, pointer-events-none) mit Bedienelementen und ein absolute bottom-… mit Bedienelementen in einem festen Element. Über eine Variante für Kinder ([&>div]:) zählt ein Element nur als Leiste, wenn Lage und Kante unten beide so gesetzt sind, eine klebende erste Spalte (sticky left-0) oder Kopfzeile (sticky top-0) ist keine Leiste. Jede Leiste ist ein HTML-Element, braucht als ref einen Namen aus const … = useBottomBar() in derselben Komponente (auch mit umbenanntem Import, über einen Rückruf, der ihn mit dem Element aufruft, auch aus useCallback, oder über mergeRefs) und data-mobile-bar, data-cookie-banner oder data-buy-bar. Derselbe ref steht an keiner zweiten Leiste, außer beide schließen sich über ? :, if und else oder ein eigenes return aus. Zwei Bedingungen mit && erkennt der Test nicht als Ausschluss, dann bekommt jede Leiste ihr eigenes useBottomBar(). Eine klebende Zeile in einem eigenen Scrollbereich, der auf jeder Breite senkrecht mit Absicht scrollt (overflow-y-auto wie im Fenster auf /kursplan), ist keine Leiste der Seite, auch wenn eine Komponente wie ein Dialog {children} in den Scrollbereich legt. Scrollt der Bereich nur ab einer Breite (lg:overflow-y-auto), prüft der Test die Zeile wie eine Leiste der Seite. Liegt über einer klebenden Leiste dagegen zuerst ein Bereich, der nur nebenbei scrollt (overflow-hidden, overflow-x-…, auch als [overflow-x:hidden], mit Präfix wie md:, aus CSS wie .campaign-page, section { … } oder .bento > div, auch in @media), klebt sie dort nicht. Das meldet der Test, auch an jeder Stelle, an der die Komponente mit der Leiste steht, und über Hüllen, die {children} in so einen Bereich legen (auch mit Klassen aus Konstanten, style oder als Klasse mit this.props.children, aus derselben oder einer anderen Datei, auch über export default, umbenannte Exporte, memo und forwardRef). Abhilfe ist die Leiste außerhalb oder overflow-x-clip statt hidden. In .campaign-page hilft die Klasse overflow-x-clip nicht, index.css setzt dort overflow-x: hidden nach Tailwind, dort muss die Leiste außerhalb stehen. overflow in CSS über einen Selektor, den der Test keinem Element zuordnen kann (main > div, *, html, body), meldet er als unbekannt. Bedienelemente und eigene Komponenten in einer Leiste mit pointer-events-none brauchen pointer-events-auto, keine Stufe darf pointer-events-none tragen, auch nicht mit Präfix oder per style.
  - Dazu prüft der Test bottomBar.ts im Verhalten in einer nachgebauten Seite (Höhe, Abstand zum Rand, ganze Box, Abmelden, die höchste von mehreren Leisten in jeder Reihenfolge, keepFocus mit und ohne Fokusrahmen, in und außerhalb der Leiste, im Band der 14 px), scrollMotion bei reduzierter Bewegung und die CSS-Regeln in jeder Schreibweise. Unten an der Wurzel scroll-padding nur aus --bottom-bar (keine Kurzschreibweise, auch nicht per @apply), keine zweite Stelle setzt --bottom-bar, kein overflow an html, :root, #root oder main, die Ersatzwerte, Platz unter dem Cookie-Banner, der Fokusrahmen samt Abstand passt in 14 px (auch in rem und als Klasse wie outline-offset-…), Platz im Footer. scroll-padding in Seiten und Komponenten nur an eigenen Scrollbereichen. Weiter prüft er den Kaufknopf auf /shop (sticky auf jeder Breite, bottom-4, Abstand zur Home-Leiste, nie ausgeblendet, im Block mit den Karten nach allen Karten, damit er über allen klebt (als eigene Komponente an jeder Stelle, an der sie auf /shop steht, Karten auch aus Komponenten wie <ProductGrid />), kein Scrollbereich darüber, auch nicht über eine Klasse aus den CSS-Dateien, style, eine Komponente, die {children} in einen Scrollbereich legt, oder eine Hülle um Outlet, Routes oder App), dass jede Seite mit eigener Leiste (data-mobile-bar ohne den Wert kontakt) oder eigenem Kaufknopf unten (data-buy-bar) ohne MobileContactBar ist, dass data-mobile-bar="kontakt" nur an der MobileContactBar steht, die Pfadregeln als Tabelle mit jeder Schreibweise (auch kodiert wie /sh%6Fp, klein werden nur A bis Z wie in React Router, das Kelvin-Zeichen bleibt), dass MobileContactBar und Layout sie fragen und die Leiste erst nach allen Hooks fehlt, und die Regeln für Hooks in allen Dateien in src (auch try, catch und finally, nicht die Liste in for … of, die nur einmal ausgewertet wird). Liegt in dist ein Build, der neuer ist als jede Quelldatei, prüft er, dass jede vorgerenderte Seite (auch 404.html) die MobileContactBar (data-mobile-bar="kontakt") genau nach den Pfadregeln hat, auch die Seiten ohne Navbar, und dass keine Seite sie zweimal oder zusammen mit einer eigenen Leiste oder einem Kaufknopf unten zeigt. Die Leisten auf /gym29, /scan und den Kampagnenseiten tragen data-mobile-bar ohne den Wert kontakt (im HTML steht dann data-mobile-bar="true").
  - Nicht geprüft werden Klassen aus Konstanten anderer Dateien, Leisten aus {children} oder Render-Props, Leisten, die erst im Browser entstehen, CSS mit Verschachtelung (&), und ob im Browser wirklich nichts verdeckt ist. Das ist mit Playwright nachgemessen, nicht im Repo. Gibt eine Komponente den ref als Prop an eine andere weiter, meldet der Test einen Fehler. useBottomBar() steht immer in der Komponente, die die Leiste zeichnet.
- Dialoge über die ganze Seite (role="dialog" oder aria-modal mit fixed, etwa beim Buchen auf /kursplan) liegen über allen Leisten unten, die höchste hat z-50, der Dialog auf /kursplan hat z-[60]. Mit z-50 lag die MobileContactBar am iPhone SE (375 × 553 und 320 × 568 px) über "Platz sichern", ein Tipp ging an die Leiste und öffnete am 16.12.2026 /weihnachten. Das war auch live so. npm run test:design prüft, dass jeder Dialog mit fixed einen höheren z-index hat als jede Leiste unten.
- Alte Namen: .btn wie .btn-primary, .btn-ghost wie .btn-secondary. .skill-cta (Verkaufsseiten wie /gym29) hat Farben und Zustände von .btn-primary, die Maße setzt die Seite. .skill-cta-second sieht auf sehr hohen Bildschirmen (ab 1040 px Höhe) wie .btn-secondary aus, damit nie zwei gelbe Knöpfe im Bild stehen.
- Umbruch: In den Knopfklassen steht text-wrap-style: pretty. Das ist ein Hinweis an den Browser, keine Garantie: Chromium vermeidet damit meist ein einzelnes kurzes Wort in der letzten Zeile, Browser ohne pretty brechen normal um, nachgemessen ist nur Chromium. Nicht balance: Gemessen am 16.12.2026 in Chromium steht der Schlussknopf der Startseite von 374 bis 490 px mit pretty als "Kostenloses Probetraining / mit 3D Scan", mit balance als "Kostenloses / Probetraining mit 3D Scan". Ab 492 px steht er mit beiden in einer Zeile. Nur die Langform text-wrap-style, die Kurzform text-wrap hebt ein geerbtes whitespace-nowrap auf. Was zusammengehört, steht mit geschütztem Leerzeichen (\u00a0 oder &nbsp;): Betrag und €, "mit 3D Scan", "verschenken, 39 €". Der Kaufknopf auf /weihnachten steht deshalb bei 320 und 360 px als "Jetzt / verschenken, 39 €", ab 375 px in einer Zeile. Kurze Knöpfe in schmalen Leisten bekommen whitespace-nowrap. Der Rahmen von 2 px nimmt jedem Knopf 4 px Breite, ein neuer oder umgestellter Knopf wird deshalb bei 320, 360, 375, 390 und 414 px Breite geprüft.
- Auswahlkacheln (role radio, Tarif, Laufzeit, Uhrzeit) sind keine Knöpfe in diesem Sinn. Sie zeigen die Wahl mit gelbem Rahmen oder gelber Fläche.
- Was ein Knopf tut, sein Text und seine Messung ändern sich mit dem Stil nicht.

## Bewegung
- Nur CSS, keine Animations-Bibliothek. Nur transform und opacity.
- Auftritt beim Laden: .skill-enter, gestaffelt über --i (je 70 ms später), 520 ms. Nie auf das LCP-Element.
- Headline und Text im Hero der Startseite: .skill-rise, gleicher Takt, nur transform ohne Deckkraft. Sie sind ab dem ersten Bild gemalt, so kommt das LCP-Element nicht später (gemessen am Handy mit vierfach gebremster CPU: mit Deckkraft rund 1,06 s statt 0,24 s). Eine Headline, deren Zeilen einzeln auftreten, zerfällt für das LCP in einzelne Zeilen. Am Handy ist dann der Text darunter das LCP-Element, deshalb auch er nur mit transform, am Rechner das Foto im Hero. Dachzeile und Knöpfe mit .skill-enter.
- Scroll-Einblendung: data-reveal am Kopf oder Inhalt eines Abschnitts, höchstens einmal je Abschnitt. src/lib/reveal.ts versteckt nur, was beim ersten Blick außerhalb des Bildes liegt, und blendet es beim Hereinkommen einmal 16 px von unten ein (560 ms). Was beim Laden sichtbar ist, bleibt stehen. Ohne JavaScript und beim Drucken ist alles sichtbar. Kein CLS, weil nur transform.
- Nie data-reveal auf Formulare, Preise im ersten Bildschirm, Knöpfe mit data-promo-cta oder Text, der schon sichtbar ist.
- Hover am Rechner: .skill-lift macht den Rahmen gelb und hebt die Karte um 2 px.
- Übergänge an Knöpfen 150 ms.
- Kein Parallax.
- Beim Seitenwechsel in der App springt die Seite sofort nach oben (ScrollManager in src/App.tsx, behavior instant), nie weich. Sonst liefe der Auftritt im Hero ab, während die Seite noch nach oben gleitet.
- prefers-reduced-motion: eine Regel in src/styles/index.css schaltet jede Animation und jeden Übergang aus (auch Cookie-Banner und feste Leiste), Videos mit autoplay bleiben auf dem ersten Bild stehen (/classes), alles ist sofort sichtbar. Sprünge per JavaScript nehmen scrollMotion() aus src/lib/motion.ts, nie behavior "smooth" direkt.

## Bilder
- Nur echte Studiofotos aus public/img. Keine Stockfotos. Ehemalige Coaches nicht zeigen.
- WebP (oder AVIF), Breite und Höhe gesetzt, festes Seitenverhältnis (aspect-*).
- Unterhalb des ersten Bildschirms loading="lazy" und decoding="async". Nur das LCP-Bild lädt eager mit fetchpriority="high" (auf /gym29 das Hero-Foto, auf der Startseite das Foto im Hero, das am Rechner LCP-Element ist). Kleine Bilder im ersten Bildschirm, die nicht das LCP-Element sind, dürfen lazy laden.
- GymGallery lädt lazy, eager nur mit der Eigenschaft eager (die ersten vier Bilder), wenn die Galerie im ersten Bildschirm steht.
- Kleinere Varianten mit srcset und sizes (etwa coach-boris-v2-240.webp, scan-scaneca-640.webp). Originale bleiben liegen. Varianten mit Python und PIL erzeugen.

## Nie
- Verläufe in Lila oder Blau
- Glas-Effekte
- Emojis
- Sterne-Grafiken (Bewertung als Zahl in Mono)
- Stockfotos
- zentrierte Textwüsten
- drei gleiche Kacheln mit Icon oben
- mehr als ein gelber Knopf je Bildschirm
- große gelbe Flächen außer Aktionsleiste oben und fester Leiste unten
- neue Schriften, neue Farben, Rundungen, Schatten (der Schatten des Cookie-Banners bleibt, siehe Knöpfe)
- Text unter 12 px, Text in Weiß unter 60 % Deckkraft (Ausnahmen: Beispieltext in Formularfeldern, 55 %, und der Cookie-Banner wie im Live-Stand)
- Parallax, Animations-Bibliotheken
- Preise im Code (immer aus dem rate-bundle, siehe CLAUDE.md)

## Bausteine von 21st.dev
Wie in CLAUDE.md: nach dem Einfügen Farben auf die Tokens oben setzen, rounded-* und shadow-* entfernen, Schriften auf font-display, font-sans und font-mono, Knöpfe auf .btn-primary und .btn-secondary.

## Prüfen vor dem Commit
- Suche im Diff: rounded-, shadow-, backdrop-blur, Farbwerte außerhalb der Palette, Emojis.
- Kein Querscrollen bei 390 und 1440 px Breite.
- Lighthouse mobil: Performance über 85, Barrierefreiheit über 90, CLS unter 0,1.
- Mit reduzierter Bewegung ist document.getAnimations() nach dem Laden und nach dem Scrollen leer.
