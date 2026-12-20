import { usePageMeta } from "@/lib/meta";

/* Text 1:1 aus reference-site/datenschutz.html. Abschnitt 4 (ChatGPT-Ads-Messpixel) ist ein Entwurf vom 6.12.2026, siehe Kommentar dort. */
export default function Datenschutz() {
  usePageMeta("Datenschutz — SKILL CGN", "Datenschutzerklärung der Impetus Kraftkonzept UG.", "noindex,nofollow");
  return (
    <section className="sec legal"><div className="wrap">
      <h1>Datenschutz</h1>
      <h2>1. Verantwortlicher</h2>
      <p>Impetus Kraftkonzept UG (haftungsbeschränkt), Herzogstraße 16–20, 50667 Köln, vertreten durch Boris Kurowski. E-Mail: info@skill-studios.com</p>
      <h2>2. Hosting</h2>
      <p>Diese Website wird bei Netlify, Inc., San Francisco, USA, gehostet. Beim Aufruf werden technisch notwendige Daten wie IP-Adresse, Zeitpunkt des Zugriffs, aufgerufene Seite und Browsertyp in Server-Logs verarbeitet. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO, unser berechtigtes Interesse an einem sicheren Betrieb der Website.</p>
      <h2>3. Meta-Pixel</h2>
      <p>Nur wenn du im Cookie-Hinweis auf „Marketing akzeptieren" klickst, laden wir das Meta-Pixel der Meta Platforms Ireland Ltd., Dublin. Damit messen wir, ob unsere Anzeigen auf Facebook und Instagram zu Abschlüssen führen, und können dir passende Anzeigen zeigen. Dabei werden Daten an Meta übertragen, auch in die USA. Rechtsgrundlage ist deine Einwilligung nach Art. 6 Abs. 1 lit. a DSGVO und § 25 Abs. 1 TDDDG. Du kannst die Einwilligung jederzeit über „Cookie-Einstellungen" im Fußbereich widerrufen. Deine Wahl speichern wir lokal in deinem Browser.</p>
      <p><b>Meta Conversions API.</b> Wenn du eine Mitgliedschaft online abschließt, übermitteln wir das Kaufereignis zusätzlich von unserem Server an Meta Platforms Ireland Ltd. Dabei werden deine E-Mail-Adresse, Telefonnummer, Name, Postleitzahl und Ort vor der Übermittlung gehasht (SHA-256), außerdem deine IP-Adresse, deine Browserkennung und, sofern vorhanden, die Meta-Cookie-Kennungen. Zweck ist die Messung und Zuordnung unserer Werbeanzeigen. Das geschieht nur, wenn du im Cookie-Hinweis auf „Marketing akzeptieren“ geklickt hast. Ohne deine Einwilligung übermitteln wir kein Kaufereignis an Meta. Rechtsgrundlage ist deine Einwilligung nach Art. 6 Abs. 1 lit. a DSGVO. Du kannst sie jederzeit über „Cookie-Einstellungen“ im Fußbereich widerrufen. Meta verarbeitet die Daten auch in den USA; Grundlage sind die Standardvertragsklauseln und das EU-US Data Privacy Framework.</p>
      {/* Abschnitt 4: Entwurf 6.12.2026, vor dem Live-Gang vom Anwalt prüfen lassen. Wortlaut 1:1 aus der IT-Anweisung OpenAI-Pixel vom 6.12.2026
          (Abschnitt 7, Entwurf für Datenschutz.tsx), Auftrag von Boris. Offen laut Anweisung: Grundlage der Übermittlung in die USA, AVV mit OpenAI. */}
      <h2>4. ChatGPT-Ads-Messpixel (OpenAI)</h2>
      <p>Nur wenn du im Cookie-Hinweis auf „Marketing akzeptieren“ klickst, laden wir das Measurement Pixel der OpenAI Ireland Ltd. bzw. OpenAI, USA, von den Domains bzrcdn.openai.com und bzr.openai.com. Damit messen wir, ob Anzeigen in ChatGPT zu Seitenaufrufen, Probetraining-Anfragen, Terminbuchungen oder Käufen (zum Beispiel Trial Pass oder Kurskarten im Shop) führen.</p>
      <p>Dabei können geräte- und nutzungsbezogene Daten sowie die URL-Parameter der Anzeige verarbeitet werden. Nach der Einwilligung setzt das Pixel die First-Party-Cookies __oppref (Speicherdauer laut Anbieter 30 Tage nach dem Schreiben, zum Zuordnen eines Anzeigenklicks) und __obref (Speicherdauer laut Anbieter 365 Tage, zufällige Browser-Referenz). Die automatische erweiterte Zuordnung kann vom Pixel unterstützte Angaben aus Formularen im Browser erkennen, mit SHA-256 hashen und mit den Ereignissen mitsenden.</p>
      <p>Rechtsgrundlage ist deine Einwilligung nach Art. 6 Abs. 1 lit. a DSGVO und § 25 Abs. 1 TDDDG. Du kannst die Einwilligung jederzeit über „Cookie-Einstellungen“ im Fußbereich widerrufen. Deine Wahl speichern wir lokal in deinem Browser. Anbieter für Nutzer im Europäischen Wirtschaftsraum ist die OpenAI Ireland Limited, 1st Floor, The Liffey Trust Centre, 117 bis 126 Sheriff Street Upper, Dublin 1, Irland. OpenAI verarbeitet die Daten im Rahmen seiner Werbedienste nach eigenen Angaben als eigenständig Verantwortlicher. Eine Verarbeitung außerhalb des Europäischen Wirtschaftsraums, insbesondere in den USA, ist möglich. OpenAI stützt sich dafür nach eigenen Angaben auf Angemessenheitsbeschlüsse der Europäischen Kommission oder auf Standardvertragsklauseln. Körpermesswerte und andere Gesundheitsdaten übermitteln wir nicht an Werbeplattformen. Weitere Informationen findest du in der Datenschutzerklärung von OpenAI unter openai.com/policies/eu-privacy-policy.</p>
      {/* Abschnitt 4a: eingefügt 20.12.2026 mit dem Einschalten der Google-Ads-Messung (src/lib/gads.ts), Auftrag Boris, der Anwalt hat laut Boris
          zugestimmt. Der Wortlaut beschreibt genau, was der Code tut. Ändert sich der Code (zum Beispiel erweiterte Conversions), ändert sich
          dieser Abschnitt im selben Commit. */}
      <h2>4a. Google Ads Conversion-Messung</h2>
      <p>Nur wenn du im Cookie-Hinweis auf „Marketing akzeptieren“ klickst, laden wir das Google Tag der Google Ireland Ltd., Gordon House, Barrow Street, Dublin 4, Irland, von der Domain googletagmanager.com. Damit messen wir, ob ein Klick auf eine unserer Anzeigen bei Google zu einem Abschluss oder Kauf auf unserer Website führt. Ohne deine Zustimmung wird kein Skript von Google geladen und es werden keine Daten an Google Ads übertragen.</p>
      <p>Nach der Einwilligung verarbeitet Google deine IP-Adresse, Angaben zu Browser und Gerät, die aufgerufene Seite sowie die Klick-Kennung der Anzeige (gclid, wbraid oder gbraid). Das Tag setzt dafür Cookies mit dem Präfix _gcl_ mit einer Laufzeit von bis zu 90 Tagen. Bei einem Abschluss übermitteln wir den Wert des Kaufs und eine pseudonyme Kennung, damit derselbe Kauf nicht doppelt gezählt wird. Deinen Namen, deine E-Mail-Adresse oder deine Telefonnummer geben wir dabei nicht an Google weiter. Google Analytics setzen wir nicht ein.</p>
      <p>Rechtsgrundlage ist deine Einwilligung nach Art. 6 Abs. 1 lit. a DSGVO und § 25 Abs. 1 TDDDG. Du kannst die Einwilligung jederzeit über „Cookie-Einstellungen“ im Fußbereich widerrufen, dann löschen wir die genannten Cookies und übertragen nichts mehr. Google kann die Daten auch in den USA verarbeiten. Die Google LLC ist nach dem EU-US Data Privacy Framework zertifiziert. Weitere Informationen findest du in der Datenschutzerklärung von Google unter policies.google.com/privacy.</p>
      <h2>5. Vertragsabschluss und Mitgliederverwaltung</h2>
      <p>Mitgliedschaften werden über die Schnittstelle unseres Mitgliedersystems Magicline der Sport Alliance GmbH, Hamburg, abgeschlossen und verwaltet. Die dort eingegebenen Daten verarbeiten wir zur Erfüllung des Vertrags nach Art. 6 Abs. 1 lit. b DSGVO. Für die Datenverarbeitung auf den Magicline-Seiten gilt ergänzend die Datenschutzerklärung von Sport Alliance.</p>
      <h2>6. Kursplan</h2>
      <p>Der Kursplan wird als eingebettetes Element von Technogym (mywellness) geladen. Beim Aufruf der Seite „Classes" werden deine IP-Adresse und Browserdaten an Technogym S.p.A., Italien, übertragen. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO.</p>
      <h2>6a. Probetraining</h2>
      <p>Deine Angaben zum Probetraining speichern wir als Interessent in Magicline. Den Termin wählst du direkt auf unserer Website. Wir tragen ihn in unseren Terminkalender bei Google (Google Ireland Ltd.) ein und bestätigen ihn dir per E-Mail. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO.</p>
      <h2>6b. Widerrufsformular</h2>
      <p>Über das Formular „Vertrag widerrufen“ übermittelte Daten verwenden wir ausschließlich zur Bearbeitung deines Widerrufs nach Art. 6 Abs. 1 lit. b und lit. c DSGVO. Du erhältst sofort eine Eingangsbestätigung per E-Mail.</p>
      <h2>7. Kündigungsformular</h2>
      <p>Über das Kündigungsformular übermittelte Daten verwenden wir ausschließlich zur Bearbeitung deiner Kündigung nach Art. 6 Abs. 1 lit. b DSGVO. Du erhältst eine Eingangsbestätigung per E-Mail.</p>
      <h2>8. WhatsApp und Kontakt</h2>
      <p>Wenn du uns per WhatsApp, Telefon oder E-Mail kontaktierst, verarbeiten wir deine Angaben zur Beantwortung deiner Anfrage. Bei WhatsApp werden Daten an WhatsApp Ireland Ltd. übertragen. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b oder lit. f DSGVO.</p>
      <h2>9. Schriftarten</h2>
      <p>Zur einheitlichen Darstellung verwenden wir Schriftarten, die auf unserem eigenen Server liegen. Beim Laden der Schriften werden keine Daten an externe Schriftanbieter übermittelt.</p>
      <h2>10. Deine Rechte</h2>
      <p>Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und Widerspruch. Schreib dazu an info@skill-studios.com. Du kannst dich außerdem bei einer Aufsichtsbehörde beschweren, zuständig ist die Landesbeauftragte für Datenschutz und Informationsfreiheit Nordrhein-Westfalen.</p>
      <h2>11. Speicherdauer</h2>
      <p>Wir speichern personenbezogene Daten nur so lange, wie es für den jeweiligen Zweck erforderlich ist oder gesetzliche Aufbewahrungsfristen es verlangen.</p>
      <p className="text-sm">Stand: Dezember 2026</p>
    </div></section>
  );
}
