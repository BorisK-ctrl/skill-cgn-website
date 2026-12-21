/* Six Week Challenge: Kauf über den Payment Link verarbeiten (aus stripe-webhook.mts ausgelagert, Prüfung 20.12.2026). Der Webhook ruft es
   beim bezahlten Kauf und bei der später bezahlten Lastschrift (checkout.session.async_payment_succeeded), der stündliche Lauf
   challenge-plaetze.mts für offene Zahlungen, die Stripe ohne Ereignis bezahlt meldet (reconcileOpenHolds), und /challenge/coach, wenn das
   Team eine angekommene Zahlung übernimmt. Bestätigung an den Käufer mit Zahlungsbeleg, Teilnahmebedingungen und Widerrufsbelehrung
   (dauerhafter Datenträger), Auftrag ans Team, Platz in der Teilnehmerliste, danach Abgleich der Plätze (lib/challenge-seats.ts).
   Reihenfolge (Prüfung 20.12.2026): erst entscheiden, was der Kauf ist, dann den Platz speichern, erst danach PDF und Mails, zuletzt der
   Abgleich. Stripe zählt die Sitzung schon mit, ein Abgleich in den Sekunden der Mails sähe sonst einen Kauf ohne Platz und gäbe ihn noch
   einmal frei. Scheitert das Speichern oder schon das Lesen von Platz, Vorbehalt oder Merker, wirft es: der Webhook antwortet 500 ohne
   markEvent, Stripe liefert neu, und der Platz geht nie still verloren. Ein Lesefehler gilt nie als "kein Eintrag", sonst legte ein Kauf
   einen entfernten Platz neu an oder ließe den offenen Vorbehalt derselben Sitzung stehen (Prüfung 21.12.2026). Angelegt wird nur, wo noch
   nichts steht (lib/store.ts createChallengeBuyer und createDoppelkaufHold, onlyIfNew, ein offener Vorbehalt derselben Sitzung wird mit
   onlyIfMatch zum Doppelkauf). Das geschieht unter der Sperre des Abgleichs, hängt aber nicht an ihr, denn sie wartet höchstens 3 Sekunden
   und läuft dann ohne (zweite Prüfung 21.12.2026). Kamen zwei Aufrufe gleichzeitig, legt einer an, der andere entscheidet neu (höchstens
   drei Durchläufe, erst ein dritter Fehlschlag wirft). Ein Kauf überschreibt nie einen Platz oder Doppelkauf. Der Vertragsweg legt seinen
   Platz ebenso nur mit createChallengeBuyer an (lib/challenge-enrol.ts): kommen Kauf und Vertrag derselben Person zugleich, legt nur einer
   den Teilnehmer an, verliert der Kauf, wird er Doppelkauf, verliert der Vertrag, entsteht nichts. Auch der offene Vorbehalt entsteht nur,
   wo für die Sitzung noch keiner steht (challengePaymentPending).
   Mails (Prüfung 21.12.2026): Der neue Platz (oder Doppelkauf) trägt mailPending und mailClaimAt, der anlegende Lauf hält damit den Anspruch
   auf die Mails. Wer später kommt (erneute Lieferung, stündlicher Lauf), schickt nur, wenn er den Anspruch gewinnt: mailPending steht und
   mailClaimAt fehlt oder ist älter als MAIL_CLAIM_MS (lib/store.ts patchChallengeBuyer und patchChallengeHold, etag). So gehen die Mails
   einmal raus. Danach fallen beide Felder weg, scheitert das oder schreibt es nichts (etag ändert sich laufend), folgt nach DONE_RETRY_MS
   ein zweiter Versuch, ein inzwischen freigegebener Vorbehalt bleibt frei. Bricht die Function nach dem Speichern ab (auch beim Übernehmen
   auf /challenge/coach), holen die nächste Lieferung derselben Sitzung oder der stündliche Lauf (resendPendingMails) die Mails nach. Ein
   zweites Mal gehen sie nur raus, wenn die Felder nach dem Verschicken stehen bleiben (die Function bricht vor dem Löschen ab oder auch der
   zweite Versuch löscht sie nicht): dann schickt der stündliche Lauf sie nach MAIL_CLAIM_MS noch einmal. Einträge ohne die Felder (ältere)
   gelten als verschickt.
   Dieselbe Sitzung zweimal (Stripe liefert erneut, oder Webhook und stündlicher Lauf treffen sich) wird nur einmal verarbeitet: Gehört der
   Platz dieser E-Mail schon zu dieser Sitzung oder gibt es schon den Doppelkauf dieser Sitzung, gehen ohne Anspruch keine Mails und es
   entsteht kein Vorbehalt. Ein weiterer Kauf mit einer E-Mail, die schon einen Platz hat, belegt einen vorbehaltenen Platz (doppelkauf), eine
   noch offene Zahlung ebenso (offen), beide zählen zu den 20. Wurde der Platz dieser Sitzung auf /challenge/coach entfernt (lib/store.ts
   isRemovedSession, auch frühere entfernte Plätze derselben Person), legt ein spätes Ereignis nichts neu an und räumt einen
   liegengebliebenen Vorbehalt dieser Sitzung weg, ausstehende Mails eines noch stehenden Platzes dieser Sitzung (Entfernen halb fertig)
   fallen ohne Mails weg, ein Kauf mit neuer Sitzung gibt wieder einen Platz.
   Test: npm run test:plaetze, Bestätigung und Hub-Knopf auch npm run test:startscan. */
import { normEmail, berlinDate } from "./util";
import { challengeAccess, challengePaid, isChallengeSession, sessionWave } from "./challenge";
import { wave as waveOf } from "../../../src/config/challenge";
import { TECHNOGYM_APP } from "./onboarding-mail";
import { getChallengeBuyer, createChallengeBuyer, patchChallengeBuyer, createChallengeHold, getChallengeHold, patchChallengeHold, createDoppelkaufHold, deleteChallengeHoldOf, listChallengeHolds, listChallengeBuyers, isRemovedSession } from "./store";
import { syncSeats, withSeatLock } from "./challenge-seats";
import { stripe, stripeConfigured } from "./stripe";
import { sendStaffAlert, send, wrap } from "./notify";
import { TERMS, WITHDRAWAL, TERMS_VERSION } from "../../../src/config/challengeTerms";

const escHtml = (t: string) => String(t || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** participant: neuer Teilnehmer, doppelkauf: weiterer Kauf mit einer E-Mail, die schon einen Platz hat, already: diese Sitzung war schon
 *  verarbeitet, removed: der Platz dieser Sitzung wurde entfernt, noemail: Stripe nennt keine E-Mail (kein Platz). */
export type PurchaseOutcome = "participant" | "doppelkauf" | "already" | "removed" | "noemail";
export type PurchaseResult = { sessionId: string; outcome: PurchaseOutcome; already?: true; customer: boolean; staff: boolean };
/** So lange gehört der Anspruch auf die Mails einem Lauf (mailClaimAt), länger als jeder Lauf einer Function. Danach gilt er als verwaist. */
export const MAIL_CLAIM_MS = 5 * 60 * 1000;
/** Höchstens so viele Einträge holt der stündliche Lauf je Stunde nach, die anderen kommen in den nächsten Stunden dran (resendWindow) */
export const RESEND_MAX = 5;
/** Scheitert das Löschen von mailPending und mailClaimAt nach den Mails, nach dieser Pause ein zweiter Versuch */
export const DONE_RETRY_MS = 300;
/** Anspruch frei: keiner eingetragen oder älter als MAIL_CLAIM_MS */
const claimFree = (at: string | undefined, now: number) => !at || !(now - Date.parse(at) < MAIL_CLAIM_MS);
/** Jetzt als ISO aus Date.now, dieselbe Uhr wie claimFree und die Sperren (lib/store.ts) */
const nowIso = () => new Date(Date.now()).toISOString();

/** Bezahlter Kauf (auch eine später bezahlte Lastschrift). already true und outcome "already", wenn diese Sitzung schon verarbeitet war.
 *  Wirft, wenn Platz, Vorbehalt oder Merker nicht gelesen oder Platz und Doppelkauf nicht gespeichert werden können, damit Stripe neu liefert.
 *  pass: nur intern, Nummer des Durchlaufs, ein weiterer folgt, wenn ein gleichzeitiger Aufruf den Eintrag schon angelegt hatte. */
export async function handleChallengePurchase(s: any, pass = 1): Promise<PurchaseResult> {
  const sid = String(s.id);
  const email = normEmail(s.customer_details?.email || s.customer_email || "");
  const name = String(s.customer_details?.name || "").trim(); const first = name.split(/\s+/)[0] || "";
  const phone = String(s.customer_details?.phone || ""); const amount = ((s.amount_total ?? 29000) / 100).toLocaleString("de-DE", { minimumFractionDigits: 2 }) + " €";
  /* Welle aus dem Zahlungslink (Start 02.01. oder 16.01.), alle Termine in Mail und Meldung kommen aus src/config/challenge.ts */
  const W = waveOf(sessionWave(s));
  /* Platz dieser Sitzung auf /challenge/coach entfernt (auch ein früherer Platz derselben Person): ein spätes Ereignis (erneute Lieferung,
     spätere Zahlung, stündlicher Lauf) legt ihn nicht neu an, ohne Mails. Ein liegengebliebener Vorbehalt dieser Sitzung zählte sonst weiter
     und käme jede Stunde in reconcileOpenHolds, er wird gelöscht und abgeglichen. Ein Kauf mit neuer Sitzung gibt wieder einen Platz.
     Steht der Platz dieser Sitzung noch (Entfernen auf /challenge/coach halb fertig, Merker gesetzt) und warten seine Mails, fallen
     mailPending und mailClaimAt ohne Mails weg, nur solange er zu dieser Sitzung gehört. Sonst käme er jede Stunde in resendPendingMails.
     Scheitert das, nur ins Log, der nächste Lauf versucht es wieder. */
  if (email && await isRemovedSession(email, sid)) {
    const left = !!(await getChallengeHold(sid));
    if (left) { await deleteChallengeHoldOf(sid); await syncSeats("Vorbehalt eines entfernten Platzes aufgeräumt", Date.now()).catch(() => null); }
    const dropped = await patchChallengeBuyer(email, b => { if (b.sessionId !== sid || !b.mailPending) return false; delete b.mailPending; delete b.mailClaimAt; })
      .catch(e => { console.log("challenge purchase removed mail mark", String(e)); return false; });
    console.log(`challenge purchase ${sid} gehört zu einem entfernten Platz, nichts angelegt${left ? ", Vorbehalt gelöscht" : ""}${dropped ? ", ausstehende Mails gestrichen" : ""}`);
    return { sessionId: sid, outcome: "removed", customer: false, staff: false };
  }
  /* Kein catch: ein Lesefehler ist kein fehlender Eintrag (Webhook 500, Stripe liefert neu) */
  const existing = email ? await getChallengeBuyer(email) : null;
  const prev = await getChallengeHold(sid);

  /* Bestätigung an den Käufer und Meldungen ans Team. at: Zeitpunkt des gespeicherten Platzes, für den Beleg auch beim Nachholen. */
  const sendMails = async (kind: "participant" | "doppelkauf" | "noemail", at: string) => {
    const p = (t: string) => `<p style="margin:0 0 12px;line-height:1.6">${t}</p>`;
    const total = s.amount_total ?? 29000;
    const vat = (Math.round(total * 19 / 119) / 100).toLocaleString("de-DE", { minimumFractionDigits: 2 }) + " €";
    const paidOn = berlinDate(new Date(at)).split("-").reverse().join(".");
    const receiptRef = String(typeof s.payment_intent === "string" ? s.payment_intent : s.payment_intent?.id || s.id).slice(-12).toUpperCase();
    const CHALLENGE_PDF = "https://skill-studios.com" + W.pdf;
    const hub = email && challengeAccess.configured() ? challengeAccess.hubLink(challengeAccess.token({ name, email, phone, wave: W.id })) : "";
    const body = `<h1 style="font-size:30px;margin:0 0 12px">Du bist dabei${first ? ", " + escHtml(first) : ""}.</h1>`
      + p(`Dein Platz in der Six Week Challenge ist gebucht. Bezahlt: ${amount}. Zeitraum: ${W.range}.`)
      /* Zahlungsbeleg in der Mail: Stripe stellt für diesen Payment Link keine Rechnung aus (Boris 18.12.2026), die Quittung steht hier. */
      + `<div style="border:1px solid #FBFF00;padding:14px 16px;margin:0 0 16px">`
      + p("<strong>Zahlungsbeleg</strong>")
      + p(`Leistung: SKILL Six Week Challenge 2027, ${W.range}<br>Bezahlt am: ${paidOn}<br>Betrag: ${amount}, darin 19 % Umsatzsteuer ${vat}<br>Zahlung über Stripe, Beleg ${escHtml(receiptRef)}${name ? `<br>Zahler: ${escHtml(name)}` : ""}`)
      + `<p style="margin:0;line-height:1.6">Impetus Kraftkonzept UG (haftungsbeschränkt), Turiner Str. 10, 50668 Köln, USt-IdNr. DE369181654</p></div>`
      /* Drei Schritte, überall gleich (Dankeseite, Mail, Hub; Boris 18.12.2026): App, Termin selbst wählen, Angaben für den Ernährungsplan.
         Der Knopf ist der persönliche Zugang zum Hub, ohne Passwort, gültig bis nach der Siegerehrung. Ohne ONBOARDING_SECRET bleibt der Weg über WhatsApp. */
      + p("<strong>Deine 3 Schritte bis zum Start</strong>")
      + p(`1. <strong>App laden und Profil ausfüllen.</strong> Lade die Technogym App und trag dort Größe, Gewicht und Ziel ein. Dann liegen deine Daten zum Termin schon bei uns: <a href="${TECHNOGYM_APP}" style="color:#FBFF00">App herunterladen</a>`)
      + (hub
        ? p(`2. <strong>Termin für deinen Startscan wählen.</strong> 30 Minuten mit 3D Körperscan und erster Beratung, im Zeitraum ${W.scan1} Du suchst dir die Zeit selbst aus.`)
          + p("3. <strong>Angaben für deinen Ernährungsplan.</strong> Ernährungsweise, Unverträglichkeiten und Alltag, in 2 Minuten erledigt.")
          + `<p style="margin:18px 0 22px"><a href="${hub}" style="display:inline-block;background:#FBFF00;color:#000;font-weight:700;text-transform:uppercase;letter-spacing:1px;padding:16px 22px;text-decoration:none">Zu meinem Challenge Hub</a></p>`
          + p("Der Knopf ist dein persönlicher Zugang, ohne Passwort. Heb diese Mail auf und gib den Link nicht weiter. Im Hub findest du später auch Kurse, Rangliste und Regeln.")
        : p(`2. <strong>Termin für deinen Startscan.</strong> 30 Minuten mit 3D Körperscan und erster Beratung, im Zeitraum ${W.scan1} Schreib uns per WhatsApp, wann du kannst: https://wa.me/4917610877603`)
          + p("3. <strong>Kurse, Rangliste und Regeln</strong> findest du hier: https://skill-studios.com/challenge/hub"))
      + p("<strong>Danach</strong>")
      + p(`Ab ${W.start} zählt jede Einheit im Studio. Halbzeit-Scan vom ${W.scanMid}, Schlussscan vom ${W.scan2}, Siegerehrung am ${W.finaleDate}.`)
      + p(`Der ganze Ablauf mit App und Ernährungsplan hängt als PDF an. Du findest ihn auch hier: ${CHALLENGE_PDF}`)
      + `<h2 style="font-size:20px;margin:28px 0 8px">Teilnahmebedingungen (Stand ${TERMS_VERSION})</h2>`
      + TERMS.map(([t, x]) => p(`<strong>${escHtml(t)}</strong><br>${escHtml(x)}`)).join("")
      + `<h2 style="font-size:20px;margin:28px 0 8px">Widerrufsbelehrung</h2>` + WITHDRAWAL.map(x => p(escHtml(x))).join("")
      + p("Dein SKILL Team");
    /* Ablauf als PDF im Anhang (public/docs, Quelle scripts/pdf/challenge-ablauf.html). Lässt sich die Datei nicht laden, geht die Mail ohne Anhang raus, der Link steht im Text. */
    const pdf = await fetch(CHALLENGE_PDF).then(async r => r.ok ? [{ filename: "Six-Week-Challenge-Dein-Ablauf.pdf", content: Buffer.from(await r.arrayBuffer()).toString("base64") }] : []).catch(() => []);
    const customer = email ? await send(email, "Du bist dabei: Six Week Challenge bei SKILL CGN", wrap(body, "Dein Platz ist gebucht. So geht es weiter."), "info@skill-studios.com", pdf).catch(e => { console.log("challenge mail error", String(e)); return false; }) : false;
    const staff = await sendStaffAlert("Six Week Challenge: neuer Platz bezahlt", [
      `Name: ${escHtml(name) || "-"}`, `E-Mail: ${escHtml(email) || "-"}`, `Telefon: ${escHtml(phone) || "-"}`, `Bezahlt: ${amount}`, `Stripe: ${escHtml(s.id)}`, `Welle ${W.id}: ${W.range}`,
      W.id === 1 ? "To-do 1: In Mywellness dem Kontakt das Produkt SKILL SIX WEEK CHALLENGE 2027 zuweisen (als bezahlt). Dann landet er automatisch in der Gruppe und in der Challenge. Stripe meldet den Kauf nicht an Mywellness, ohne diesen Schritt fehlt er im Ranking." : `To-do 1: In Mywellness den Kontakt in die Gruppe ${W.group} setzen (NICHT in die Gruppe der ersten Welle). Nur diese Gruppe nimmt an der Challenge mit Start ${W.short} teil. Stripe meldet den Kauf nicht an Mywellness, ohne diesen Schritt fehlt er im Ranking.`,
      `Pflicht beim Startscan: Sensor koppeln und in Mywellness prüfen, dass der Kontakt in der Gruppe ${W.group} steht und in der Challenge als Teilnehmer erscheint.`,
      hub ? `To-do 2: Der Käufer wählt seinen Startscan selbst im Hub (${W.scan1}). Du bekommst eine eigene Mail, sobald er gebucht hat. Hat er kurz vor dem Fenster nicht gebucht, bitte nachfassen.` : `To-do 2: Termin für den Startscan ausmachen (${W.scan1}).`,
      hub ? "Die Angaben für den Ernährungsplan kommen ebenfalls per Mail, sobald er sie im Hub einträgt." : "",
      `To-do 3: Halbzeit-Scan mit Gespräch einplanen (${W.scanMid}).`,
      `Persönlicher Zugang zum Hub: ${hub ? "in der Bestätigung" : "NICHT ausgestellt (ONBOARDING_SECRET fehlt)"}`,
      `Bestätigung an den Käufer: ${customer ? `gesendet, ${pdf.length ? "mit" : "OHNE"} PDF zum Ablauf` : "NICHT gesendet, bitte von Hand schicken"}`,
    ].filter(Boolean)).catch(e => { console.log("challenge staff error", String(e)); return false; });
    /* Weiterer Kauf mit einer E-Mail, die schon einen Platz hat (zweite Person mit derselben Adresse oder doppelt bezahlt) */
    if (kind === "doppelkauf") await sendStaffAlert("Six Week Challenge: weiterer Kauf mit derselben E-Mail", [
      `Name: ${escHtml(name) || "-"}`, `E-Mail: ${escHtml(email)}`, `Bezahlt: ${amount}`, `Stripe: ${escHtml(s.id)}`,
      "Diese E-Mail hat schon einen Platz. Der Kauf belegt bis zur Klärung einen vorbehaltenen Platz, damit Stripe ihn nicht noch einmal verkauft.",
      "Doppelt bezahlt: in Stripe erstatten und den vorbehaltenen Platz auf /challenge/coach freigeben. Zweite Person: erstatten und mit eigener E-Mail neu buchen lassen, oder den Platz stehen lassen und die Person von Hand betreuen.",
    ]).catch(() => false);
    return { customer: !!customer, staff: !!staff };
  };
  /* Anspruch auf die Mails: nur wenn sie ausstehen und kein anderer Lauf sie gerade schickt (etag, lib/store.ts patchJSON). Danach die Felder
     löschen, beim Teilnehmer nur, solange der Platz noch zu dieser Sitzung gehört, beim Doppelkauf nur, solange er steht. Scheitert das
     Löschen oder schreibt es nichts (patchJSON gibt nach 5 Konflikten false), nach DONE_RETRY_MS ein zweiter Versuch, sonst schickte der
     stündliche Lauf die Mails noch einmal. Lehnt der patch ab (Platz gehört einer anderen Sitzung, Vorbehalt freigegeben), lehnt er auch
     dann ab, das kostet nur die Pause. Klappt auch der zweite nicht, nur ins Log, die Mails sind raus. */
  const claimBuyer = () => patchChallengeBuyer(email, b => {
    if (b.sessionId !== sid || !b.mailPending || !claimFree(b.mailClaimAt, Date.now())) return false;
    b.mailClaimAt = nowIso();
  });
  const settle = async (what: string, f: () => Promise<boolean>) => {
    try { if (await f()) return true; } catch { /* zweiter Versuch nach der Pause */ }
    await new Promise(r => setTimeout(r, DONE_RETRY_MS));
    return f().then(ok => { if (!ok) console.log(what, "nichts geschrieben"); return ok; }, e => { console.log(what, String(e)); return false; });
  };
  const doneBuyer = () => settle("challenge buyer mail mark", () => patchChallengeBuyer(email, b => { if (b.sessionId !== sid) return false; delete b.mailPending; delete b.mailClaimAt; }));
  const claimHold = () => patchChallengeHold(sid, h => {
    if (h.kind !== "doppelkauf" || !h.mailPending || !claimFree(h.mailClaimAt, Date.now())) return false;
    h.mailClaimAt = nowIso();
  });
  const doneHold = () => settle("challenge hold mail mark", () => patchChallengeHold(sid, h => { delete h.mailPending; delete h.mailClaimAt; }));

  /* Dieselbe Sitzung noch einmal: schon verarbeitet, kein Vorbehalt. Stehen ihre Mails noch aus (mailPending, die Function brach nach dem
     Speichern ab) und gewinnt dieser Lauf den Anspruch, gehen sie jetzt raus, sonst keine zweite Bestätigung. Ein liegengebliebener Vorbehalt
     dieser Sitzung (offene Zahlung) wird dabei aufgeräumt, scheitert das, wirft es (/challenge/coach meldet dann, der Vorbehalt steht noch). */
  if (existing && existing.sessionId === sid) {
    let m = { customer: false, staff: false };
    const claimed = !!existing.mailPending && await claimBuyer();
    if (claimed) { m = await sendMails("participant", existing.paidAt); await doneBuyer(); }
    if (prev) { await deleteChallengeHoldOf(sid); await syncSeats("Kauf über Stripe, schon verarbeitet", Date.now()).catch(() => null); }
    console.log(`challenge purchase ${sid} schon verarbeitet${claimed ? ", Mails nachgeholt" : ""}`);
    return { sessionId: sid, outcome: "already", already: true, ...m };
  }
  /* Derselbe Doppelkauf noch einmal (Stripe liefert erneut): ein Vorbehalt, Mails nur, wenn sie noch ausstehen und der Anspruch frei ist */
  if (prev?.kind === "doppelkauf") {
    let m = { customer: false, staff: false };
    const claimed = !!prev.mailPending && await claimHold();
    if (claimed) { m = await sendMails("doppelkauf", prev.at); await doneHold(); }
    console.log(`challenge purchase ${sid} Doppelkauf schon verarbeitet${claimed ? ", Mails nachgeholt" : ""}`);
    return { sessionId: sid, outcome: "already", already: true, ...m };
  }

  /* Erst entscheiden, dann den Platz speichern, erst danach die Mails. Lief für diese Sitzung eine offene Zahlung, zählt ihr Vorbehalt den
     Platz schon: er wird unter der Sperre des Abgleichs zum Teilnehmer, so zählt ein gleichzeitiger Abgleich den Platz nicht doppelt, solange
     die Sperre greift (lib/challenge-seats.ts withSeatLock). Dann kein added, sonst käme die Meldung voll ein zweites Mal. Kein catch:
     scheitert das Speichern, wirft es bis zum Webhook (500, Stripe liefert neu). Angelegt wird nur, wo noch nichts steht (onlyIfNew,
     lib/store.ts), auch wenn withSeatLock nach 3 Sekunden ohne die Sperre weiterläuft: hat ein gleichzeitiger Aufruf den Teilnehmer oder
     Doppelkauf schon angelegt, legt dieser nichts an und entscheidet neu (dieselbe Sitzung ist dann schon verarbeitet, eine andere Sitzung
     derselben E-Mail wird Doppelkauf, der Platz wird nie überschrieben). Der neue Eintrag hält den Anspruch (mailClaimAt). */
  const outcome: PurchaseOutcome = !email ? "noemail" : existing ? "doppelkauf" : "participant";
  const at = nowIso();
  const hadHold = !!prev;
  const created = outcome === "noemail" || await withSeatLock(async () => {
    if (outcome === "participant") {
      if (!(await createChallengeBuyer({ email, name, ...(phone ? { phone } : {}), sessionId: sid, paidAt: at, ...(W.id === 2 ? { wave: 2 as const } : {}), mailPending: true, mailClaimAt: at }))) return false;
      if (hadHold) await deleteChallengeHoldOf(sid);
      return true;
    }
    /* Weiterer Kauf mit einer E-Mail, die schon einen Platz hat: belegt einen vorbehaltenen Platz, bis das Team ihn auf /challenge/coach
       freigibt (lib/store.ts ChallengeHold), sonst verkaufte Stripe ihn noch einmal. Ein offener Vorbehalt derselben Sitzung wird dabei zum
       Doppelkauf (gleicher Schlüssel), der Platz zählt weiter einmal. Ein bestehender Doppelkauf bleibt, wie er ist (createDoppelkaufHold). */
    return createDoppelkaufHold({ sessionId: sid, kind: "doppelkauf", name, at, ...(W.id === 2 ? { wave: 2 as const } : {}), mailPending: true, mailClaimAt: at });
  });
  /* Jeder Fehlschlag heißt, ein gleichzeitiger Aufruf hat den Platz dieser E-Mail oder den Doppelkauf dieser Sitzung angelegt. Mehr als zwei
     sind nicht zu erwarten (erst verliert der Platz, dann der Doppelkauf, etwa bei einer doppelt gelieferten Sitzung neben einer anderen
     derselben E-Mail), der dritte Durchlauf findet dann "schon verarbeitet". Erst ein dritter Fehlschlag wirft. */
  if (!created) {
    if (pass >= 3) throw new Error(`challenge purchase ${sid}: Eintrag ändert sich laufend, bitte neu liefern`);
    console.log(`challenge purchase ${sid}: gleichzeitig schon angelegt, neu entschieden`);
    return handleChallengePurchase(s, pass + 1);
  }
  const m = await sendMails(outcome, at);
  if (outcome === "participant") await doneBuyer();
  else if (outcome === "doppelkauf") await doneHold();
  const added = outcome !== "noemail" && !hadHold;
  /* Plätze mit den Vertragskunden abgleichen: Limit des Links nachziehen, bei 20 schließen, Meldung bei voll oder überbucht (lib/challenge-seats.ts) */
  await syncSeats("Kauf über Stripe", Date.now(), { added, wave: W.id }).catch(() => null);
  console.log(`challenge purchase ${sid} ${outcome} customer=${m.customer} staff=${m.staff} added=${added}`);
  return { sessionId: sid, outcome, ...m };
}

/* Zahlung noch offen (payment_status unpaid, etwa SEPA-Lastschrift): Stripe zählt die Sitzung schon mit. Der Platz wird vorbehalten (zählt zu
   den 20), das Team bekommt Bescheid. Bestätigung und Zugang erst, wenn die Zahlung da ist: sofort über async_payment_succeeded, sofern am
   Webhook eingeschaltet, sonst spätestens mit dem stündlichen Lauf (reconcileOpenHolds), oder das Team übernimmt auf /challenge/coach.
   Lese- und Speicherfehler werfen bis zum Webhook (500 ohne markEvent, Stripe liefert neu), bis auf einen: das zweite Lesen des Platzes nach
   dem Anlegen schluckt seinen Fehler mit Absicht, dann bleibt der Vorbehalt stehen (zählt eher zu viel), Meldung und Abgleich gehen raus,
   und gehört der Platz doch schon dieser Sitzung, räumt der stündliche Lauf den Vorbehalt weg (reconcileOpenHolds, vierte Prüfung
   21.12.2026). Meldung und Abgleich erst nach dem Speichern, sonst hieße es "vorbehalten", während Stripe den Platz wieder verkauft
   (Prüfung 21.12.2026). Angelegt wird nur, wo für die Sitzung noch kein Vorbehalt steht (createChallengeHold, onlyIfNew): eine späte oder
   gleichzeitige Meldung überschreibt keinen Doppelkauf derselben Sitzung, und von zwei gleichzeitigen Meldungen meldet nur eine (dritte
   Prüfung 21.12.2026). */
export async function challengePaymentPending(s: any) {
  const sid = String(s.id), email = normEmail(s.customer_details?.email || s.customer_email || ""), name = String(s.customer_details?.name || "").trim();
  /* Platz dieser Sitzung wurde entfernt: eine verspätete Meldung legt keinen Vorbehalt neu an (wie handleChallengePurchase) */
  if (email && await isRemovedSession(email, sid)) {
    console.log(`challenge purchase offen ${s.id} gehört zu einem entfernten Platz, kein Vorbehalt`);
    return { sessionId: s.id, outcome: "removed" as const };
  }
  const existing = email ? await getChallengeBuyer(email) : null;
  if (existing && existing.sessionId === sid) return { sessionId: s.id, hold: "participant" };
  if (await getChallengeHold(sid)) return { sessionId: s.id, hold: "exists" };
  const W = waveOf(sessionWave(s));
  if (!(await createChallengeHold({ sessionId: sid, kind: "offen", name, at: new Date().toISOString(), ...(W.id === 2 ? { wave: 2 as const } : {}) }))) {
    console.log(`challenge purchase offen ${s.id}: Vorbehalt steht schon`);
    return { sessionId: s.id, hold: "exists" };
  }
  /* Lief die bezahlte Verarbeitung derselben Sitzung gleichzeitig und gehört der Platz jetzt dieser Sitzung, ist der Vorbehalt überflüssig. Ein
     Lesefehler wird mit Absicht geschluckt und lässt ihn stehen (zählt eher zu viel), Meldung und Abgleich gehen raus. Entsteht der Teilnehmer
     erst nach diesem Lesen, bleibt der Vorbehalt ebenso neben ihm stehen, bis der stündliche Lauf ihn wegräumt (reconcileOpenHolds, der Weg
     "schon verarbeitet" löscht ihn). */
  const mine = email ? await getChallengeBuyer(email).catch(() => null) : null;
  if (mine && mine.sessionId === sid) {
    await deleteChallengeHoldOf(sid);
    console.log(`challenge purchase offen ${s.id}: inzwischen Teilnehmer, Vorbehalt wieder gelöscht`);
    return { sessionId: s.id, hold: "participant" };
  }
  await sendStaffAlert("Six Week Challenge: Zahlung noch offen, Platz vorbehalten", [
    `Name: ${escHtml(name) || "-"}`, `E-Mail: ${escHtml(email) || "-"}`, `Stripe: ${escHtml(s.id)}`, `Welle ${W.id}: ${W.range}`, `Zahlungsstatus: ${escHtml(String(s.payment_status || "-"))}`,
    "Die Zahlung läuft noch, etwa per SEPA-Lastschrift. Der Platz ist vorbehalten und zählt zu den 20.",
    "Der Server prüft die Zahlung jede Stunde bei Stripe. Ist sie da, gehen Bestätigung und Zugang zum Hub automatisch raus. Kommt sie nicht, gibt er den Platz frei und meldet sich. Ihr könnt den Platz auch selbst auf /challenge/coach übernehmen, sobald die Zahlung in Stripe da ist.",
  ]).catch(() => false);
  await syncSeats("Zahlung noch offen", Date.now(), { added: true, wave: W.id }).catch(() => null);
  console.log(`challenge purchase offen ${s.id} vorbehalten`);
  return { sessionId: s.id, hold: true as const };
}

/* Zahlung fehlgeschlagen: vorbehaltenen Platz freigeben, Team informieren. Ein Lesefehler wirft (Webhook 500, Stripe liefert neu), sonst
   hieße es "kein Platz vorbehalten" und der Vorbehalt bliebe stehen. */
export async function challengePaymentFailed(s: any) {
  const email = normEmail(s.customer_details?.email || s.customer_email || ""), name = String(s.customer_details?.name || "").trim();
  const had = !!(await getChallengeHold(String(s.id)));
  if (had) await deleteChallengeHoldOf(String(s.id)).catch(e => console.log("challenge hold delete", String(e)));
  await sendStaffAlert("Six Week Challenge: Zahlung fehlgeschlagen", [
    `Name: ${escHtml(name) || "-"}`, `E-Mail: ${escHtml(email) || "-"}`, `Stripe: ${escHtml(s.id)}`,
    had ? "Der vorbehaltene Platz ist wieder frei." : "Für diese Zahlung war kein Platz vorbehalten.",
    "Bitte bei Bedarf Kontakt aufnehmen. Ein Platz entsteht erst mit einer neuen, bezahlten Buchung.",
  ]).catch(() => false);
  if (had) await syncSeats("Zahlung fehlgeschlagen", Date.now()).catch(() => null);
  return { sessionId: s.id, released: had };
}

/** Stand einer offenen Zahlung bei Stripe: paid (bezahlt, auch no_payment_required bei einem Code über 100 %, challengePaid), failed
 *  (Lastschrift geplatzt oder abgebrochen), open (läuft noch), unknown */
export async function sessionPaymentState(sessionId: string): Promise<{ state: "paid" | "failed" | "open" | "unknown"; session?: any }> {
  if (!stripeConfigured() || !/^cs_(live|test)_[A-Za-z0-9_]{6,200}$/.test(sessionId)) return { state: "unknown" };
  const r = await stripe("GET", `/checkout/sessions/${sessionId}`, { expand: ["payment_intent"] }).catch(() => null);
  const s = r?.ok ? r.data : null;
  if (!s || !isChallengeSession(s)) return { state: "unknown" };
  if (challengePaid(s)) return { state: "paid", session: s };
  const pi = typeof s.payment_intent === "object" ? s.payment_intent : null;
  if (pi && (pi.status === "requires_payment_method" || pi.status === "canceled")) return { state: "failed", session: s };
  return { state: "open", session: s };
}

/** Offene Zahlungen nachsehen (stündlich, challenge-plaetze.mts): bezahlt wird Teilnehmer wie beim Kauf, fehlgeschlagen gibt den Platz frei.
 *  Zahl der geklärten Vorbehalte. */
export async function reconcileOpenHolds(): Promise<number> {
  let done = 0;
  for (const h of (await listChallengeHolds()).filter(x => x.kind === "offen")) {
    try {
      const st = await sessionPaymentState(h.sessionId);
      if (st.state === "paid") { await handleChallengePurchase(st.session); done++; }
      else if (st.state === "failed") { await challengePaymentFailed(st.session); done++; }
    } catch (e) { console.log("challenge reconcile", String(e).slice(0, 200)); }
  }
  return done;
}

/** Welche ausstehenden Einträge der Lauf zur Stunde von now nachholt: Sitzungen sortiert, höchstens RESEND_MAX, Beginn bei Stunde mal
 *  RESEND_MAX (im Kreis). So halten Einträge, die Stripe nie bezahlt meldet, die anderen nicht dauerhaft auf (zweite Prüfung 21.12.2026). */
export function resendWindow(ids: string[], now: number): string[] {
  const all = [...ids].sort(), n = all.length;
  if (n <= RESEND_MAX) return all;
  const start = (Math.floor(now / 3600000) * RESEND_MAX) % n;
  return Array.from({ length: RESEND_MAX }, (_, i) => all[(start + i) % n]);
}

/** Ausstehende Mails nachholen (stündlich nach reconcileOpenHolds, challenge-plaetze.mts): Teilnehmer mit mailPending und einer
 *  Stripe-Sitzung und Doppelkäufe mit mailPending, deren Anspruch frei ist (mailClaimAt fehlt oder älter als MAIL_CLAIM_MS). Sonst gingen
 *  Bestätigung und Auftrag ans Team verloren, wenn die Function nach dem Speichern abbrach und Stripe nichts mehr liefert, etwa nach dem
 *  Übernehmen auf /challenge/coach oder einem Lauf von reconcileOpenHolds (Prüfung 21.12.2026). Höchstens RESEND_MAX je Lauf (resendWindow).
 *  Nur was Stripe bezahlt meldet: handleChallengePurchase geht dann den Weg "schon verarbeitet", sichert sich den Anspruch und schickt. Fehler
 *  je Eintrag nur ins Log. Zahl der Einträge, deren Mails rausgingen. */
export async function resendPendingMails(now = Date.now()): Promise<number> {
  const ids = [
    ...(await listChallengeBuyers()).filter(b => b.mailPending && /^cs_(live|test)_/.test(b.sessionId) && claimFree(b.mailClaimAt, now)).map(b => b.sessionId),
    ...(await listChallengeHolds()).filter(h => h.kind === "doppelkauf" && h.mailPending && claimFree(h.mailClaimAt, now)).map(h => h.sessionId),
  ];
  if (ids.length > RESEND_MAX) console.log(`challenge Mails nachholen: ${ids.length - RESEND_MAX} warten auf einen späteren Lauf`);
  let sent = 0;
  for (const sid of resendWindow(ids, now)) {
    try {
      const st = await sessionPaymentState(sid);
      if (st.state !== "paid") { console.log(`challenge Mails nachholen ${sid}: Stripe meldet ${st.state}`); continue; }
      const r = await handleChallengePurchase(st.session);
      if (r.customer || r.staff) sent++;
    } catch (e) { console.log("challenge Mails nachholen", String(e).slice(0, 200)); }
  }
  return sent;
}
