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

- Gelb mit Deckkraft nur in diesen Stufen, so wie auf Startseite und /mitgliedschaft: 5 % als Fläche hinter einem gelben Rahmen (offene FAQ-Frage, gewählte Option), 10 % als Fläche der hervorgehobenen Spalte (SKILL in Vergleich und Mitgliederpreisen) und von Hinweisen mit gelbem Balken, 20 % hinter Häkchen (Liste der empfohlenen Tarifkarte), 60 % als Rahmen beim Überfahren (FAQ-Frage). Dazu die Linien des Rasters im Hero (.campaign-grid) mit 4,5 %. npm run test:design lässt für Gelb nur diese Stufen zu, ältere Seiten mit weiteren Stufen stehen dort mit ihrer Anzahl (TINT_LEGACY), dort darf es nur weniger werden.
- Weiß mit Deckkraft: Text von 60 bis 90 % (siehe unten), 55 % für Beispieltext in Formularfeldern (placeholder, klar dunkler als eine Eingabe, Kontrast über 4,5:1), 5 bis 10 % als Platzhalter, solange ein Preis oder ein Formular lädt, und als Fläche beim Überfahren (Menüknopf der Navbar), 4 % im Korn.
- Schwarz mit Deckkraft nur im dunklen Verlauf unter Text auf Fotos (.skill-shade, auf /gym29 der Verlauf über dem Hero-Foto am Handy).
- Ältere Seiten haben weitere Zwischentöne, etwa border-white/10 statt border-line. Neue Stellen nehmen nur die Stufen hier.
- Farbbudget je Bildschirm: rund 60 % Schwarz und Anthrazit, 30 % Weiß und Grau für Text, höchstens 10 % Gelb.
- Gelb nur für den einen wichtigsten Knopf je Bildschirm, für Preise, für eine Zeile der Überschrift und für die Mono-Dachzeile (.eyebrow). Kleine Zeichen wie Häkchen und Icons dürfen gelb sein.
- Gelb nie als große Fläche, außer in der Aktionsleiste oben und in der festen Leiste unten am Handy (MobileContactBar). Abschlüsse von Seiten sind schwarz oder anthrazit, nicht gelb.
- Fehler und Hinweise in Gelb mit klarem Text (destructive zeigt auf Gelb), nie Rot oder Grün.
- Grauer Text nur über text-grey und text-grey-light. Beide halten auf Schwarz und Anthrazit mindestens 4,5 zu 1 (#b0b8bc auf #2A3133 rund 6,6 zu 1). Weiß mit Deckkraft für Text nur von 60 bis 90 % (text-white/60 bis /90, text-foreground/60 bis /90), darunter reicht der Kontrast auf Anthrazit nicht.
- Text auf Gelb immer Schwarz.
- Ältere Seiten schreiben Werte der Palette noch direkt, etwa bg-[#FBFF00] oder bg-[#2A3133]. Neue Stellen nehmen die Tokens.
- Dieselben Werte stehen als CSS-Variablen in :root (src/styles/index.css), etwa --line, --grey, --grey-light.

## Schrift
- Bebas Neue (font-display, auf Kampagnenseiten campaign-display) nur für Headlines in Versalien, Gewicht 400, kein künstliches Fett.
- Space Grotesk (font-sans) für Text und Knöpfe.
- IBM Plex Mono (font-mono, campaign-mono) für Preise, Zeiten, Kennzahlen, Labels und Dachzeilen.
- Keine weiteren Schriften.
- Umbruch: Überschriften, Absätze, Beschriftungen und Knöpfe (h1 bis h6, p, li, dt, dd, blockquote, figcaption, button, summary, label) haben text-wrap-style: pretty. Kein einzelnes kurzes Wort allein in der letzten Zeile, sonst normaler Umbruch. Zahl und Einheit stehen mit geschütztem Leerzeichen (\u00a0 oder &nbsp;): 39 €, 12 Uhr, 8 Tage. Ein Browser ohne pretty bricht normal um, deshalb gilt die Regel mit dem geschützten Leerzeichen trotzdem.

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
- Ausnahme: die Aktionsleiste oben auf der Startseite, am Handy 11 px (ab 640 px 12 px). Die Tage bis zum Ende des Angebots kommen erst im Browser dazu. Bei 412 bis 430 px Breite (Lighthouse mobil misst mit 412 px) bleibt die Leiste mit 11 px dabei bei zwei Zeilen, mit 12 px bekäme sie eine dritte und schöbe die Seite (CLS, Kommentar in src/pages/Home.tsx). Zwischen 360 und 390 px bekommt sie die dritte Zeile auch mit 11 px (CLS rund 0,016), das ist noch offen.
- Preise und Kennzahlen in Mono als eigenes Gestaltungselement, die Bewertung als Zahl aus src/lib/reviews.ts, nie als Sterne.

## Abstände
- Nur diese Stufen: 4, 8, 12, 16, 24, 32, 48, 64, 96, 128 px (Tailwind 1, 2, 3, 4, 6, 8, 12, 16, 24, 32).
- Abschnitte mit .section-black oder .section-anthracite: am Handy 56 px oben und unten, ab 768 px 96 px. Die ältere Klasse .sec hat dieselben Werte.
- Innenabstand von Karten 24 bis 32 px (p-6, p-8), die empfohlene Tarifkarte mehr.
- Inhaltsbreite: container auf Startseite und /mitgliedschaft (bis 1400 px mit Rand), max-w-site (1180 px) auf Formular- und Kampagnenseiten.

## Kanten, Flächen, Schatten, Effekte
- Keine Rundungen und keine Schatten. Rundungen sind global aus (src/styles/index.css). Schatten hält npm run test:design aus dem Code (keine Klassen shadow-* und drop-shadow, in CSS kein box-shadow und kein text-shadow außer none), rounded-* ebenso.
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

- Höhe: Standard 52 px, .btn-sm 44 px, .btn-lg 60 px. Nie unter 44 px.
- Zustände: Hover nur mit Maus (gelb wird weiß, Rahmenknopf wird weiß gefüllt), Fokus mit sichtbarem Rahmen 3 px (weiß um Gelb, gelb um den Rahmenknopf, nie entfernt), Gedrückt (#d4d9db, leicht kleiner), gesperrt oder Laden (halb deckend, der Text sagt, was passiert, aria-busy zeigt den Wartezeiger).
- Ein gelber Knopf je Bildschirm. Die feste Leiste unten am Handy zählt mit, sie blendet sich aus, solange ein Knopf mit data-promo-cta im Bild ist. Die Navbar steht am Rechner in jedem Bild, deshalb hat sie nur Rahmenknöpfe (im aufgeklappten Menü unter 1280 px ist das Angebot gelb). Die ganze Leiste zeigt sie erst ab 1280 px, darunter das Menü, damit nichts rechts aus dem Bild fällt. Ein neuer Menüpunkt oder ein längerer Knopftext wird bei 1280 und 1440 px geprüft.
- .btn-bar für Knöpfe über die ganze Breite (Aktionsleiste oben, feste Leiste unten): mindestens 44 px hoch (die feste Leiste 56 px), Fokusrahmen innen.
- Die feste Leiste unten verdeckt keinen Fokus: Seiten mit der Leiste (data-mobile-bar in src/components/MobileContactBar.tsx) haben unter 1024 px unten scroll-padding in ihrer Höhe (src/styles/index.css). So scrollt der Browser ein Element, das per Tab den Fokus bekommt, über die Leiste. /gym29 hat eine eigene Leiste, ebenfalls mit data-mobile-bar.
- Alte Namen: .btn wie .btn-primary, .btn-ghost wie .btn-secondary. .skill-cta (Verkaufsseiten wie /gym29) hat Farben und Zustände von .btn-primary, die Maße setzt die Seite. .skill-cta-second sieht auf sehr hohen Bildschirmen (ab 1040 px Höhe) wie .btn-secondary aus, damit nie zwei gelbe Knöpfe im Bild stehen.
- Umbruch: In den Knopfklassen steht text-wrap-style: pretty. Der Browser lässt dann kein einzelnes kurzes Wort allein in der letzten Zeile und bricht sonst normal um. Nicht balance, das trennt bei 390 px "Kostenloses / Probetraining mit 3D Scan" und "Jetzt / verschenken, 39 €". Nur die Langform text-wrap-style, die Kurzform text-wrap hebt ein geerbtes whitespace-nowrap auf. Was zusammengehört, steht mit geschütztem Leerzeichen (\u00a0 oder &nbsp;): Betrag und €, "mit 3D Scan". Kurze Knöpfe in schmalen Leisten bekommen whitespace-nowrap. Der Rahmen von 2 px nimmt jedem Knopf 4 px Breite, ein neuer oder umgestellter Knopf wird deshalb bei 320, 360, 375, 390 und 414 px Breite geprüft.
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
- neue Schriften, neue Farben, Rundungen, Schatten
- Text unter 12 px, Text in Weiß unter 60 % Deckkraft
- Parallax, Animations-Bibliotheken
- Preise im Code (immer aus dem rate-bundle, siehe CLAUDE.md)

## Bausteine von 21st.dev
Wie in CLAUDE.md: nach dem Einfügen Farben auf die Tokens oben setzen, rounded-* und shadow-* entfernen, Schriften auf font-display, font-sans und font-mono, Knöpfe auf .btn-primary und .btn-secondary.

## Prüfen vor dem Commit
- Suche im Diff: rounded-, shadow-, backdrop-blur, Farbwerte außerhalb der Palette, Emojis.
- Kein Querscrollen bei 390 und 1440 px Breite.
- Lighthouse mobil: Performance über 85, Barrierefreiheit über 90, CLS unter 0,1.
- Mit reduzierter Bewegung ist document.getAnimations() nach dem Laden und nach dem Scrollen leer.
