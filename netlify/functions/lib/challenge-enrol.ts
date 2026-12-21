/* Six Week Challenge: Platz über eine Mitgliedschaft mit 12 Monaten (Boris 20.12.2026, "Tür 2"). Wer bis zum Anmeldeschluss der letzten
   Welle (14.01.2027) eine Mitgliedschaft mit 12 Monaten abschließt, bekommt den Platz ohne Aufpreis, solange Plätze frei sind (20 je Welle,
   Käufer und Vertragskunden zusammen). Der Platz liegt in der nächsten offenen Welle mit freiem Platz: bis 31.12. Start 02.01., danach
   Start 16.01. (src/config/challenge.ts WAVES).
   Zwei Wege rufen enrolByContract: das Team auf /challenge/coach (Abschluss im Studio, challenge-coach.mts) und der Online-Abschluss von
   SKILL mit 12 Monaten (checkout-lead.mts, nur beim ersten Abschluss-Aufruf). Der Platz entsteht ohne Stripe (via "vertrag"), der Teilnehmer
   bekommt die Bestätigung mit dem Link in den Hub, das Team eine Meldung mit den To-dos. Wer schon einen Platz hat, bekommt keinen zweiten.
   Garantie für diese Teilnehmer: ein beitragsfreier Monat statt Erstattung (Teilnahmebedingungen Ziffer 7). */
import { listChallengeBuyers, getChallengeBuyer, createChallengeBuyer, countChallengeSeatsByWave, allowHit, listChallengeHolds, saveChallengeHold, deleteChallengeHold, hashKey } from "./store";
import { challengeAccess } from "./challenge";
import { send, wrap, sendStaffAlert } from "./notify";
import { WAVES, openWaves, wave as waveOf, type Wave } from "../../../src/config/challenge";
import { syncSeats, withSeatLock } from "./challenge-seats";

export const SEATS = 20;
export const CONTRACT_TARIFFS = ["SKILL 12 Monate", "GYM 12 Monate"] as const;
/** Angebot gilt für Abschlüsse bis zum Anmeldeschluss der letzten Welle (14.01.2027, 24 Uhr Berliner Zeit). */
export const CONTRACT_OFFER_END = WAVES[WAVES.length - 1].signupEnd;
export const contractOfferOpen = (now = Date.now()) => now <= CONTRACT_OFFER_END;

const escHtml = (t: string) => String(t || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const para = (t: string) => `<p style="margin:0 0 12px;line-height:1.6">${t}</p>`;
const btn = (href: string, label: string) => `<p style="margin:18px 0 22px"><a href="${href}" style="display:inline-block;background:#FBFF00;color:#000;font-weight:700;text-transform:uppercase;letter-spacing:1px;padding:16px 22px;text-decoration:none">${label}</a></p>`;
/** Bestätigung für Teilnehmer über eine Mitgliedschaft: gleiche drei Schritte wie nach dem Kauf, ohne Betrag und ohne Beleg. */
export const contractMail = (name: string, tariff: string, hub: string, W: Wave = waveOf(1)) => wrap(
  para(`Hi ${escHtml(name.split(" ")[0] || "") || "du"},`)
  + para(`dein Platz in der Six Week Challenge ist reserviert. Er ist in deiner Mitgliedschaft ${escHtml(tariff)} enthalten, du zahlst dafür nichts extra. Zeitraum: ${W.range}.`)
  + `<h2 style="font-size:20px;margin:18px 0 8px">3 Schritte bis zum Start</h2>`
  + para("In deinem Challenge Hub erledigst du alles an einem Ort: App laden, Termin für den Startscan wählen, Angaben für deinen Ernährungsplan machen.")
  + btn(hub, "Zu meinem Challenge Hub")
  + para(`Im Startscan machen wir deinen 3D Körperscan, koppeln deinen Sensor mit der App und besprechen dein Ziel. Dauer 30 Minuten, im Zeitraum ${W.scan1}`)
  + para(`Der ganze Ablauf als PDF: https://skill-studios.com${W.pdf}`)
  + para("Es gelten die Teilnahmebedingungen: https://skill-studios.com/challenge/teilnahmebedingungen")
  + para("Fragen? Antworte auf diese Mail oder schreib uns per WhatsApp: https://wa.me/4917610877603") + para("Dein SKILL Team"), "Dein Platz ist reserviert. So geht es weiter.");

/** Online höchstens so viele Plätze über Verträge je Stunde, darüber prüft das Team zuerst. /api/checkout-lead kann den Vertrag nicht bei
 *  Magicline nachprüfen, ein vorgetäuschter Abschluss könnte sonst Plätze füllen und den Stripe-Link schließen (Prüfung 20.12.2026). Dazu
 *  höchstens ONLINE_PER_CLIENT je Anschluss und Stunde. */
export const ONLINE_PER_HOUR = 4, ONLINE_PER_CLIENT = 2;
/** Höchstens so viele Plätze zur Prüfung gleichzeitig (Vorbehalt pruefung). Darüber wird nichts vorbehalten, nur gemeldet, sonst könnte ein
 *  Angreifer mit vorgetäuschten Abschlüssen über die Vorbehalte doch alle Plätze belegen. */
export const MAX_REVIEW_HOLDS = 3;
/** Das Team trägt Verträge, die bis zum Ende des Angebots abgeschlossen sind (CONTRACT_OFFER_END), noch bis zum letzten Start ein (Tag des
 *  Starts der letzten Welle, 24 Uhr Berliner Zeit), dann in die letzte Welle, etwa nach der Prüfung in Magicline. Online nur bis CONTRACT_OFFER_END. */
export const COACH_ADD_END = Date.parse(`${WAVES[WAVES.length - 1].startIso}T22:59:59Z`);
/** Ende des Starttags einer Welle (24 Uhr Berliner Zeit). Danach bestätigt das Team keinen Vorbehalt mehr in diese Welle, sie läuft schon. */
export const waveStartEnd = (W: Wave) => Date.parse(`${W.startIso}T22:59:59Z`);
export type EnrolResult = { status: "added" | "exists" | "full" | "closed" | "unavailable" | "held"; mailed: boolean; taken: number; wave?: 1 | 2 };
type EnrolInput = { name: string; email: string; phone?: string; tariff: string; source: "studio" | "online"; contractId?: string; verified?: boolean; client?: string };
/** Wellen, in die ein Vertrag jetzt passt: die offenen (Anmeldung läuft), im Studio nach dem letzten Anmeldeschluss bis COACH_ADD_END die letzte */
const candidateWaves = (source: EnrolInput["source"], now: number): Wave[] => {
  const open = openWaves(now);
  return open.length ? open : source === "studio" && now <= COACH_ADD_END ? [WAVES[WAVES.length - 1]] : [];
};

/** Teilnehmer anlegen, Bestätigung an ihn, Meldung ans Team. Unter der Sperre des Abgleichs wird ohne Vorbehalt neu gezählt und die Welle neu
 *  gewählt wie in enrolByContract (erste passende Welle mit freiem Platz, sonst "full", nichts geschrieben), W0 und taken0 sind nur der
 *  Stand davor. Angelegt wird nur, wo die Person noch keinen Platz hat (createChallengeBuyer, onlyIfNew, wie beim Kauf): ein gleichzeitiger
 *  Kauf oder Vertrag derselben Person wird nie überschrieben, auch ohne die Sperre, dieser Aufruf endet dann mit "exists", ohne Mail und
 *  Meldung. fromHold: der Platz war schon als Prüfung in Welle W0 vorbehalten, er bleibt dort und der Vorbehalt wird zum Teilnehmer (keine
 *  zweite Meldung voll). Hat die Person inzwischen einen Platz, fällt der Vorbehalt weg und der Abgleich gibt ihn in Stripe frei. Nur die
 *  Sperre sichert, dass zwei Verträge verschiedener Personen nicht beide den letzten Platz einer Welle bekommen und ein gleichzeitiger
 *  Abgleich Vorbehalt und neuen Teilnehmer nicht doppelt zählt, und withSeatLock wartet höchstens 3 Sekunden, dann läuft es ohne sie. */
async function addParticipant(p: EnrolInput & { contract: string }, W0: Wave, taken0: number, now: number, fromHold?: string): Promise<EnrolResult> {
  const email = p.email.trim().toLowerCase(), name = p.name.trim(), phone = (p.phone || "").trim();
  const reason = p.source === "online" ? "Platz über Mitgliedschaft online" : "Platz über Mitgliedschaft im Studio";
  const got = await withSeatLock(async () => {
    let W = W0, taken = taken0;
    if (!fromHold) {
      const counts = await countChallengeSeatsByWave();
      const free = candidateWaves(p.source, now).find(w => counts[w.id] < SEATS);
      if (!free) return { full: true, W, taken: counts[1] + counts[2], created: false };
      W = free; taken = counts[free.id];
    }
    const created = await createChallengeBuyer({ email, name, ...(phone ? { phone } : {}), sessionId: "vertrag-" + now, paidAt: new Date(now).toISOString(), ...(W.id === 2 ? { wave: 2 as const } : {}), via: "vertrag", tariff: p.tariff });
    if (fromHold) await deleteChallengeHold(fromHold);
    return { full: false, W, taken, created };
  });
  const { W, taken } = got;
  if (got.full) { console.log(`challenge enrol via=vertrag source=${p.source} voll unter der Sperre`); return { status: "full", mailed: false, taken }; }
  if (!got.created) {
    if (fromHold) await syncSeats(reason, now).catch(() => null);
    console.log(`challenge enrol via=vertrag source=${p.source} schon ein Platz, nichts angelegt${fromHold ? ", Prüfung aufgeräumt" : ""}`);
    return { status: "exists", mailed: false, taken };
  }
  /* Stripe kennt diesen Platz nicht: Limit des Links dieser Welle nachziehen, bei 20 schließen (lib/challenge-seats.ts) */
  await syncSeats(reason, now, { added: !fromHold, wave: W.id }).catch(() => null);
  const seat = fromHold ? taken : taken + 1;
  const hub = challengeAccess.hubLink(challengeAccess.token({ name, email, phone, wave: W.id }));
  const mailed = !!(await send(email, "Du bist dabei: Six Week Challenge bei SKILL CGN", contractMail(name, p.tariff, hub, W), "info@skill-studios.com").catch(e => { console.log("challenge contract mail error", String(e)); return false; }));
  await sendStaffAlert("Six Week Challenge: Platz über Mitgliedschaft vergeben", [
    `${escHtml(name)}, ${escHtml(p.tariff)}, ${p.source === "online" ? "online abgeschlossen" : "im Studio eingetragen"}. Welle ${W.id} (${W.range}), Platz ${seat} von ${SEATS}.`,
    fromHold ? "Vom Team nach der Prüfung bestätigt." : p.source === "online" ? `Der Vertrag kam über die Website${p.contract ? ` (Vertrag ${escHtml(p.contract)})` : ""}. Bitte kurz in Magicline prüfen, dass er echt ist, sonst den Platz auf /challenge/coach entfernen.` : "To-do: In Magicline prüfen, dass der Vertrag mit 12 Monaten wirklich angelegt ist.",
    `To-do: In Mywellness den Kontakt in die Gruppe ${W.group} setzen. Dann erscheint er automatisch in der Challenge mit Start ${W.short}`,
    "Pflicht beim Startscan: Sensor koppeln und in Mywellness prüfen, dass der Kontakt als Teilnehmer erscheint.",
    mailed ? "Die Bestätigung mit dem Link in den Hub ist verschickt." : "Achtung: Die Bestätigungsmail ging nicht raus. Der Teilnehmer kann den Link auf skill-studios.com/challenge/hub anfordern.",
  ]).catch(() => false);
  console.log(`challenge enrol via=vertrag source=${p.source} welle=${W.id} mail=${mailed}${fromHold ? " aus Prüfung" : ""}`);
  return { status: "added", mailed, taken: seat, wave: W.id };
}

/** Platz über eine Mitgliedschaft mit 12 Monaten: nächste passende Welle mit freiem Platz (Teilnehmer und Vorbehalte, lib/store.ts).
 *  verified: der Server hat den Vertrag selbst bei Magicline angelegt (Karte, lib/membership.ts), dann ohne Bremse. SEPA legt ihn im Browser an.
 *  client: gehashter Anschluss des Aufrufs (checkout-lead.mts), für die Bremse je Anschluss. */
export async function enrolByContract(p: EnrolInput, now = Date.now()): Promise<EnrolResult> {
  const email = p.email.trim().toLowerCase();
  const contract = String(p.contractId || "").replace(/[^\w.-]/g, "").slice(0, 40);
  const buyers = await listChallengeBuyers();
  /* Gleiche Person nach personKey (lib/store.ts, ohne +Zusatz, Gmail ohne Punkte), nicht nach der rohen Adresse: der Platz liegt unter diesem
     Schlüssel (Prüfung 20.12.2026). Nur der schnelle Weg, addParticipant legt ohnehin nur an, wo noch kein Platz steht. */
  if (await getChallengeBuyer(email)) return { status: "exists", mailed: false, taken: buyers.length };
  if (p.source === "studio" ? now > COACH_ADD_END : !contractOfferOpen(now)) return { status: "closed", mailed: false, taken: buyers.length };
  /* Welle vorläufig, addParticipant zählt unter der Sperre neu und wählt nach derselben Regel */
  const counts = await countChallengeSeatsByWave();
  const W = candidateWaves(p.source, now).find(w => counts[w.id] < SEATS);
  if (!W) return { status: "full", mailed: false, taken: counts[1] + counts[2] };
  if (!challengeAccess.configured()) return { status: "unavailable", mailed: false, taken: counts[W.id] };
  if (p.source === "online" && !p.verified) {
    const perClient = p.client ? await allowHit("challenge-online-ip/" + p.client, ONLINE_PER_CLIENT, 3600000).catch(() => true) : true;
    const perHour = perClient && await allowHit("challenge-online-platz", ONLINE_PER_HOUR, 3600000).catch(() => true);
    if (!perClient || !perHour) return holdForReview({ ...p, contract }, W, counts[W.id], now);
  }
  return addParticipant({ ...p, contract }, W, counts[W.id], now);
}

/* Über der Bremse: Platz zur Prüfung in Welle W vorbehalten (zählt, damit der Kunde seinen Platz behält und Stripe ihn nicht verkauft),
   höchstens MAX_REVIEW_HOLDS zugleich. Das Team bestätigt nach dem Blick in Magicline auf /challenge/coach (confirmReviewHold), bis zum Start der Welle. */
async function holdForReview(p: EnrolInput & { contract: string }, W: Wave, taken: number, now: number): Promise<EnrolResult> {
  const email = p.email.trim().toLowerCase(), name = p.name.trim();
  const pending = (await listChallengeHolds()).filter(h => h.kind === "pruefung").length;
  const reserve = pending < MAX_REVIEW_HOLDS;
  if (reserve) {
    await saveChallengeHold({ sessionId: `pruefung-${now}-${hashKey(email).slice(0, 8)}`, kind: "pruefung", name, at: new Date(now).toISOString(), ...(W.id === 2 ? { wave: 2 as const } : {}), email, ...(p.phone ? { phone: p.phone.trim() } : {}), tariff: p.tariff, ...(p.contract ? { contractId: p.contract } : {}) });
    await syncSeats("Platz über Online-Vertrag zur Prüfung", now, { added: true, wave: W.id }).catch(() => null);
  }
  await sendStaffAlert("Six Week Challenge: Platz über Online-Vertrag zur Prüfung", [
    `${escHtml(name)}, ${escHtml(p.tariff)}, online abgeschlossen${p.contract ? `, Vertrag ${escHtml(p.contract)}` : ""}. Welle ${W.id} (${W.range}).`,
    "In der letzten Stunde kamen schon viele Plätze über Online-Verträge, von diesem Anschluss oder insgesamt. Zum Schutz vor vorgetäuschten Abschlüssen ist der Platz noch nicht vergeben.",
    reserve ? `Der Platz ist vorbehalten. To-do: In Magicline prüfen, dass der Vertrag echt ist, dann auf /challenge/coach bei den vorbehaltenen Plätzen bestätigen, sonst freigeben. Das geht bis zum Start am ${W.short}.`
      : `Achtung: Schon ${MAX_REVIEW_HOLDS} Plätze warten auf Prüfung, dieser ist nicht vorbehalten. Ist der Vertrag echt, die Person auf /challenge/coach als Teilnehmer über Mitgliedschaft eintragen, solange Plätze frei sind.`,
  ]).catch(() => false);
  console.log(`challenge enrol online zur Prüfung welle=${W.id} vorbehalten=${reserve}`);
  return { status: "held", mailed: false, taken: reserve ? taken + 1 : taken, wave: W.id };
}

/** Vorbehalt pruefung bestätigen (/challenge/coach action confirm): legt den Teilnehmer in der vorbehaltenen Welle an, mit Bestätigung. Bis
 *  zum Ende des Starttags dieser Welle (waveStartEnd), danach "closed": das Team trägt die Person dann über "add" ein (nächste passende Welle)
 *  und gibt den Vorbehalt frei. */
export async function confirmReviewHold(hid: string, now = Date.now()): Promise<EnrolResult | { status: "notfound" }> {
  const h = (await listChallengeHolds()).find(x => x.hid === hid && x.kind === "pruefung");
  if (!h || !h.email || !h.tariff) return { status: "notfound" };
  const W = waveOf(h.wave || 1);
  if (now > waveStartEnd(W)) return { status: "closed", mailed: false, taken: 0, wave: W.id };
  /* Gleiche Person nach personKey wie in enrolByContract. Bekommt sie erst danach einen Platz (gleichzeitiger Kauf), legt addParticipant
     nichts an und räumt den Vorbehalt ebenso weg. */
  if (await getChallengeBuyer(h.email)) { await deleteChallengeHold(hid); return { status: "exists", mailed: false, taken: 0 }; }
  if (!challengeAccess.configured()) return { status: "unavailable", mailed: false, taken: 0 };
  return addParticipant({ name: h.name, email: h.email, phone: h.phone, tariff: h.tariff, source: "online", contract: h.contractId || "" }, W, (await countChallengeSeatsByWave())[W.id], now, hid);
}
