# Termin-Kalender: Onboarding (Dankeseite, /onboarding) und Probetraining (/probetraining)

Stand 2026-11-18. Nach jedem Abschluss einer Mitgliedschaft (Black Week, START 39, BACK 39, Mitgliedschaften) bucht der Kunde seinen Onboarding-Termin direkt auf der Dankeseite. Das Onboarding dauert 90 Minuten: 3D-Scan, Bändchen, Trainingsplan, Einweisung. Die freien Zeiten kommen live aus unseren Google-Kalendern. Der Termin landet im Kalender **Onboarding**, Kunde und Team bekommen eine Mail. Wer die Dankeseite verlässt, bucht später über den persönlichen Link in der Willkommensmail (`/onboarding?t=…`).

Probetraining (30 Minuten) nutzt dieselbe Logik und dieselben Kalender (`KINDS` in `netlify/functions/lib/onboarding.ts`). Auf /probetraining stehen die freien Zeiten sofort oben (`/api/probetraining/slots`, öffentlich, höchstens 15 Sekunden alt). Der Kunde tippt eine Uhrzeit an, trägt dann Name, E-Mail, Telefon, PLZ und Urban Sports Club ein und bucht. Der Termin landet im Kalender **Probetraining**, der Lead in Magicline (mit der gebuchten Zeit). Ohne Google-Anbindung nimmt die Seite Wunschtermine an (siehe unten).

Schutz beim Probetraining (jeder kann sich selbst einen Buchungszugang ausstellen, die E-Mail ist nicht bestätigt):
- Ist für eine E-Mail schon ein Probetraining eingetragen, nennt die Seite weder Zeit noch Coach. Die Bestätigung geht stattdessen noch einmal an die hinterlegte Adresse (höchstens einmal am Tag).
- Je Person ein Probetraining: `anna+2@…` und Gmail-Varianten mit Punkten zählen als dieselbe Adresse.
- Namen nur mit Buchstaben, Leerzeichen, Bindestrich, Apostroph (keine Links in der Bestätigungsmail).
- Bremsen je Anschluss (IPv6 je /64): 6 Zugänge pro Stunde, 5 Buchungsversuche pro Tag, 600 Abrufe der freien Zeiten pro Stunde. Zugänge gelten 2 Stunden.

**Wichtig nach dem Einschalten:** Die alte Google-Terminseite für Probetrainings (Terminplan in info@) kennt die Onboardings und Probetrainings der Website nicht. Sie kann einen Coach doppelt belegen. Deshalb nach dem ersten erfolgreichen Test die Terminseite in Google Kalender deaktivieren. Bis dahin liest die Website ihre Buchungen aus info@ mit und plant drumherum. Die Website verlinkt die alte Terminseite nur, solange sie Wunschtermine annimmt (wenn nichts frei ist oder der Kalender nicht lädt). Mit Google-Anbindung bietet sie dort WhatsApp an, ein Abschalten hinterlässt also keinen toten Link.

## Ohne Google-Zugang: Wunschtermin (seit 19.11.2026)

Solange die Google-Werte in Netlify fehlen (oder Google gerade nicht antwortet), zeigen Dankeseiten, /onboarding und /probetraining trotzdem den Kalender, nicht WhatsApp und nicht die Weiterleitung zu Google. Der Kunde wählt einen **Wunschtermin**, das Team bestätigt.

- Uhrzeiten: feste Fenster aus den echten Schichten (`PLAN` in `netlify/functions/lib/anfrage.ts`).
  - Onboarding (90 Minuten): Mo 9:00 bis 10:00, Di 14:00 bis 16:30, Mi 14:00 bis 15:00, Do 9:00 und 14:00 bis 16:30, Fr 9:00, 9:30 und 14:00 bis 17:30. Frühestens 30 Stunden im Voraus.
  - Probetraining (30 Minuten): nur Zeiten, die in mindestens zwei von drei Wochen frei waren, Mo bis Fr zwischen 9:00 und 19:00. Frühestens 24 Stunden im Voraus.
  - Drei Wochen sichtbar, 24. bis 26.12., 31.12. und 1.1. gesperrt.
- Absenden: `/api/onboarding/anfrage` bzw. `/api/probetraining/anfrage`. Auf der Dankeseite kommen Name, E-Mail und Telefon aus dem Kauf (Zeit antippen, absenden). Auf /onboarding trägt der Kunde sie ein, Vertragsnummer und Anmerkung optional. Auf /probetraining wie bisher Name, E-Mail, Telefon, PLZ, Urban Sports Club, dazu Anmerkung optional; danach legt die Seite den Lead in Magicline an (mit dem Wunschtermin in den Notizen).
- Mail ans Team (info@), Betreff "Onboarding-Anfrage: …" bzw. "Probetraining-Anfrage: Name, Tag Uhrzeit, bitte bestätigen", mit zwei Knöpfen: **In Kalender eintragen** (Google Kalender, passenden Kalender wählen) und **Bestätigung schreiben** (fertige Mail an den Kunden). Antworten auf die Teammail gehen direkt an den Kunden. Hat dieselbe Person schon einmal angefragt, steht die frühere Anfrage dabei.
- Mail an den Kunden: Wunschtermin, "wir bestätigen innerhalb von 24 Stunden", was ihn erwartet (Onboarding mit App).
- **Es entsteht kein Kalendereintrag.** Zwei Kunden können dieselbe Zeit anfragen. Das Team bestätigt oder schlägt die nächste freie Zeit vor.
- Die Willkommensmail verlinkt ohne Google-Zugang https://skill-studios.com/onboarding statt WhatsApp.

Sobald Google eingerichtet ist, zeigt derselbe Kalender automatisch echte freie Zeiten und bucht sofort. Am Code muss dafür nichts geändert werden.

## Regel für freie Zeiten

Onboardings machen Peter, Nic, Noah und Boris (`STAFF` in `netlify/functions/lib/onboarding.ts`). Ein Start ist buchbar, wenn mindestens einer von ihnen

1. im Kalender **SERVICE** eine Schicht hat, die den ganzen Termin abdeckt. Als Schicht zählt nur ein Eintrag mit Uhrzeit, dessen Titel nur der Name ist, optional mit "Service" oder "Schicht" ("Peter", "Noah", "Nic Service"),
2. in der Zeit keinen eigenen Kurs gibt (Kalender **SKILL Classes** und **Classes**, beide, weil sie voneinander abweichen),
3. nicht abwesend ist: ganztägiger SERVICE-Eintrag ("Nic Uni"), jeder SERVICE-Eintrag mit seinem Namen, der keine reine Schicht ist ("Nic Uni 8-13", "Peter Arzt"), Kalender Urlaub und Urlaub Coaches,
4. keinen anderen Termin hat: Onboarding, Probetraining, Personal Training, Erstgespräch, Six Week onboarding, **info@** (dort landen die Buchungen der Google-Terminseite) und sein eigener Kalender (Boris: boris.k@, nur frei/belegt).

Grundsatz: lieber eine freie Zeit zu wenig anbieten als eine belegte.

- Ein Termin ohne sicheren Coach (kein Gast, keine Zeile "Coach:") belegt zusätzlich einen der freien Coaches. Angeboten wird dann nur, wenn danach noch ein Coach frei ist, und die Teammail sagt "Bitte prüfen". **Tipp: Coach als Gast in den Termin eintragen, dann ist es eindeutig.**
- Eine Abwesenheit oder ein ganztägiger SERVICE-Eintrag ohne erkennbaren Namen ("Studio geschlossen") blockt alle.
- Kurse anderer Coaches (Antonia/Toni, Mario, Saidu, Fabian …) blocken niemanden. Kommt ein neuer Coach dazu, seinen Vornamen in `OTHERS` ergänzen, sonst blockt sein Kurs vorsichtshalber einen unserer Coaches.
- Raster 30 Minuten, Onboarding frühestens 12 Stunden, Probetraining frühestens 3 Stunden im Voraus, drei Wochen sichtbar. Wer keine Schicht in SERVICE hat, ist nicht buchbar.
- Je E-Mail ein Onboarding und ein Probetraining. Ist der Termin vorbei, bucht der Link keinen neuen (dann WhatsApp). /api/probetraining/start nimmt höchstens 6 Anfragen je IP und Stunde an.

Immer aktuell: Jede Abfrage liest die Kalender frisch (kein Zwischenspeicher), die offene Seite lädt jede Minute neu und sofort beim Zurückkehren in den Tab. Löscht ihr einen Kurs, ist die Lücke beim nächsten Laden buchbar.

Schutz gegen Doppelbuchungen: Je Kunde läuft nur eine Buchung gleichzeitig. Zwei Buchungen, die sich zeitlich überschneiden, laufen nacheinander (Sperre je 30-Minuten-Zelle in Netlify Blobs), und vor dem Eintragen wird frisch nachgerechnet. Löscht das Team einen gebuchten Termin im Kalender, kann der Kunde über seinen Link neu buchen. Verschiebt es ihn, zeigt die Seite die neue Zeit.

## Einrichtung (einmalig, etwa 15 Minuten)

Empfohlen: **Dienstkonto mit domainweiter Delegation**. Dann liest und schreibt die Website im Namen von info@ und es muss kein Kalender einzeln geteilt werden.

1. [Google Cloud Console](https://console.cloud.google.com): Projekt anlegen (z. B. "skill-website"), unter "APIs und Dienste" die **Google Calendar API** aktivieren.
2. "IAM und Verwaltung" → Dienstkonten → Dienstkonto anlegen (Name z. B. "website-kalender"). Beim Dienstkonto unter "Schlüssel" einen JSON-Schlüssel erstellen und herunterladen. Die **Client-ID** (lange Zahl) notieren.
3. [Google Admin-Konsole](https://admin.google.com) mit dem Admin-Konto: Sicherheit → Zugriffs- und Datenverwaltung → API-Steuerung → **Domainweite Delegation verwalten** → Neu hinzufügen:
   - Client-ID aus Schritt 2
   - OAuth-Bereiche: `https://www.googleapis.com/auth/calendar.events,https://www.googleapis.com/auth/calendar.freebusy`
4. Boris: in deinem Kalender boris.k@ unter "Für bestimmte Personen freigeben" info@skill-studios.com mindestens "Nur Verfügbarkeit (frei/belegt)" geben, falls info@ ihn noch nicht sieht. Ist er nicht lesbar, bietet die Website Boris gar nicht an.
5. Netlify → Site configuration → Environment variables:

| Variable | Inhalt |
|---|---|
| `GOOGLE_SA_EMAIL` | `client_email` aus der JSON-Datei |
| `GOOGLE_SA_KEY` | `private_key` aus der JSON-Datei (mit `\n`, so wie er dort steht) |
| `GOOGLE_SA_SUBJECT` | `info@skill-studios.com` |
| `ONBOARDING_SECRET` | lange Zufallszeichenkette (mind. 32 Zeichen). Verschlüsselt die Links. Ändern macht alle verschickten Links ungültig. |

Danach einmal neu veröffentlichen (Deploys → Trigger deploy).

**Prüfen: https://skill-studios.com/api/kalender-check** (seit 3.12.2026). Die Seite prüft die Variablen, die Anmeldung bei Google, alle 11 Kalender (Leserecht, bei Onboarding, Probetraining und Personal Training Schreibrecht), Boris' Frei/Gebucht und rechnet die freien Zeiten aus wie die Website. Grüne Überschrift „Live“ = die Website bucht direkt in Google. Bei Rot steht in der Zeile, was zu tun ist. Nötig, weil die Website bei jedem Google-Fehler still auf Wunschtermine zurückfällt und von außen gleich aussieht. Die Seite ändert nichts und trägt keine Termine ein (höchstens 60 Abrufe je Stunde und Anschluss).

Ohne Delegation geht es auch: `GOOGLE_SA_SUBJECT` leer lassen und jeden Kalender aus `CALENDARS` in Google Kalender mit der Adresse des Dienstkontos teilen (Onboarding, Probetraining und Personal Training: "Änderungen an Terminen vornehmen", alle anderen: "Alle Termindetails sehen", info@ und boris.k@ ebenso). Achtung: Die Workspace-Einstellung für externe Freigaben kann das Schreiben verbieten. Deshalb ist die Delegation einfacher.

Solange eine Variable fehlt, zeigen Dankeseite, /onboarding und /probetraining den Kalender mit Wunschterminen (siehe oben), die Willkommensmail verlinkt /onboarding.

## Erster Test nach dem Einrichten

1. https://skill-studios.com/api/kalender-check: Überschrift grün („Live“), alle Zeilen mit Haken.
2. /probetraining mit deiner eigenen E-Mail ausfüllen, eine Zeit wählen: Termin im Kalender Probetraining, Mail an dich und an info@.
3. Den Termin im Kalender löschen, Seite neu laden: Die Zeit ist wieder frei.
4. Einen Kurs testweise in "Classes" eintragen: Die Zeit verschwindet beim nächsten Laden (spätestens nach einer Minute auf der offenen Seite).
5. Erst danach die Google-Terminseite für Probetrainings deaktivieren.

## Test

Kalender-Export als JSON `{service, classes, absences, appointments, personal}` (Format Google events.list, enthält Kundennamen, **nicht einchecken**):

    node scripts/test-onboarding-slots.mjs export.json --now 2026-11-18T23:00:00+01:00

Zeigt alle buchbaren Starts je Tag für Onboarding (90 Min) und Probetraining (30 Min) und prüft sie mit eigener, einfacher Logik gegen alle Termine (Schicht, Kurs, Abwesenheit, Termine, eigener Kalender). Exit-Code 1 bei einer Kollision. Stand 18.11.2026 mit echten Daten (19.11. bis 10.12.): Onboarding 57 Starts, Probetraining 155 Starts, 0 Kollisionen.

Personal Training (festes Fenster, nur Boris, ohne Schichtzwang): `npm run test:pt`.

## Personal Training buchen (`/personal-training-buchen`)

Ungelistete Seite, nicht in Navigation, Footer oder Sitemap, `noindex`. Buchbar ist nur Boris, täglich 12:00–20:00 (Europe/Berlin), 45 Minuten Training plus 15 Minuten Pause im Kalender, letzter Start 19:00, frühestens 24 Stunden vorher, drei Wochen sichtbar. Der Termin landet im bestehenden Kalender **Personal Training**. Mehrere künftige Termine je Person sind erlaubt.

Bevor die Seite live Zeiten zeigt, muss Boris seinen Kalender `boris.k@skill-studios.com` für `info@skill-studios.com` mindestens auf "Nur Verfügbarkeit (frei/belegt)" freigeben. Solange Google diesen Kalender nicht lesen kann, gilt Boris als belegt und die Seite zeigt WhatsApp und Kontakt statt freier Zeiten. Dieselbe Freigabe steht schon bei der Onboarding-Einrichtung (Schritt 4). Mit domainweiter Delegation schreibt die Website in den Kalender Personal Training, ohne ihn einzeln zu teilen. Ohne Delegation braucht dieser Kalender für das Dienstkonto das Recht "Änderungen an Terminen vornehmen".

## Personal Training nach dem Kauf im Shop (`/shop/danke`)

Die Verkaufsseite `/personal-training` verkauft Einzeltermin, 5er- und 10er-Karte über Stripe Payment Links (`src/lib/shop.ts`, Kategorie `pt`). Stripe leitet nach der Zahlung auf `/shop/danke?p=pt-…&session_id={CHECKOUT_SESSION_ID}`. Dort steht dieselbe Terminwahl wie auf `/personal-training-buchen` (`ProbetrainingBooking kind="personaltraining"`, gleiche Regeln: nur Boris, 12:00–20:00, 45 Minuten, frühestens 24 Stunden vorher). Name, E-Mail und Telefon gibt der Kunde dort ein. Folgetermine stimmt er mit seinem Coach ab. Ohne Google-Zugang zeigt die Dankeseite WhatsApp statt freier Zeiten.

Der Kauf selbst läuft wie jeder Shop-Kauf über den Stripe-Webhook (`PRODUCTS` in `netlify/functions/stripe-webhook.mts`): PT-Guthaben je E-Mail und Shop-Mails an Kunde und Team.

| Variable | Inhalt |
|---|---|
| `VITE_STRIPE_LINK_PT_SINGLE` | optional, Payment Link Einzeltermin 110 € (Build-Variable, danach neu bauen). Ohne Wert gilt `PT_SINGLE_LINK_MANUAL` in `src/lib/shop.ts`. Weiterleitung im Link: `https://skill-studios.com/shop/danke?p=pt-single&session_id={CHECKOUT_SESSION_ID}`, Metadaten `product_id=pt-single`, `purchase_type=shop`. |
