/* Six Week Challenge: Oberfläche der Coaches für die Ernährungspläne (/challenge/coach, Boris 19.12.2026). Nur POST, nichts in der Adresse.
   { action: "link" }                       → schickt den Zugang an die Team-Adresse (und nur dorthin), höchstens 5 Mal am Tag
   { t, action: "list" }                    → Teilnehmer mit Stand: Angaben da, Startscan da, Plan offen, Entwurf oder freigegeben
   { t, action: "get", who }                → Angaben, Werte des Startscans, Vorschlag der Zielwerte, gespeicherter Plan
   { t, action: "save", who, plan, release, medicalCleared } → Entwurf speichern oder freigeben. Die erste Freigabe schickt dem Teilnehmer
                                              eine Mail mit dem Link in seinen Hub. Im Betreff und in der Mail stehen keine Werte. Wird die
                                              Person gerade entfernt (challengeLocked), weder Plan noch mailedAt (409).
   { t, action: "add", name, email, phone, tariff } → Teilnehmer über eine Mitgliedschaft mit 12 Monaten eintragen (Boris 20.12.2026): legt den
                                              Platz ohne Stripe an und schickt die Bestätigung mit dem Link in den Hub. Höchstens 20 Plätze.
   { t, action: "remove", who }             → Teilnehmer entfernen (Widerruf, Storno, Testkauf, removePerson): erst der Merker mit der Sitzung
                                              des Platzes (er führt auch frühere entfernte Sitzungen der Person, lib/store.ts isRemovedSession),
                                              ab da sperrt lib/store.ts challengeLocked den alten Link, dann Angaben, Scanwerte und
                                              Plan, zuletzt der Platz, danach Abgleich des Stripe-Links (lib/challenge-seats.ts). Scheitert ein
                                              Schritt, bleibt der Platz stehen und gesperrt, ein zweiter Versuch räumt den Rest. Die Antwort nennt
                                              einen gebuchten Startscan zum Absagen. Mywellness und eine Erstattung in Stripe erledigt das Team.
   { t, action: "release", hid }            → vorbehaltenen Platz freigeben (nach Klärung in Stripe oder Magicline). hid: gehashte Kennung aus der Liste.
   { t, action: "confirm", hid }            → vorbehaltenen Platz übernehmen: offene Zahlung nur, wenn Stripe sie bezahlt meldet (dann wie ein
                                              Kauf mit Bestätigung, lib/challenge-purchase.ts), Online-Vertrag zur Prüfung nach dem Blick in
                                              Magicline (lib/challenge-enrol.ts confirmReviewHold). Ein weiterer Kauf mit derselben E-Mail lässt
                                              sich nur freigeben. Die Antwort sagt, was wirklich geschah: mailed false, wenn die Bestätigung
                                              nicht rausging, note, wenn die bezahlte Zahlung zu einer E-Mail mit Platz gehört (jetzt doppelkauf),
                                              schon als Teilnehmer eingetragen war (already) oder zu einem entfernten Platz gehört (removed), in
                                              beiden Fällen ist der Vorbehalt dann aufgeräumt, oder wenn kein Platz entstand. Bricht die
                                              Function nach dem Speichern ab, holt der stündliche Lauf die Mails nach (lib/challenge-purchase.ts
                                              resendPendingMails). Nach dem Start einer Welle schlägt sie das Eintragen nur vor, solange es im
                                              Studio noch geht (COACH_ADD_END).
   Fristen in Texten kommen aus WAVES (COACH_ADD_END, CONTRACT_OFFER_END in lib/challenge-enrol.ts), nie ein festes Datum.
   who ist die gehashte Kennung aus der Liste, nie eine Adresse. Die Angaben sind Gesundheitsdaten: Zugang nur mit dem Coach-Link
   (lib/challenge-plan.ts coachAccess), Antworten ohne E-Mail-Adressen. */
import type { Config } from "@netlify/functions";
import { json, clientKey, STAFF_EMAIL, berlinDate } from "./lib/util";
import { patchChallengeBuyer, allowHit, listChallengeBuyers, getChallengeProfile, getChallengeResults, getChallengePlan, saveChallengePlan, challengePersonId, deleteChallengeBuyer, deleteChallengeProfile, deleteChallengeResults, deleteChallengePlan, markChallengeRemoved, listChallengeHolds, deleteChallengeHold, countChallengeSeatsByWave, getOnboarding, getChallengeBuyer, challengeLocked, type ChallengePlan } from "./lib/store";
import { syncSeats } from "./lib/challenge-seats";
import { coachAccess, cleanPlan, planHasMeals, suggestTargets, PLAN_DAYS, PLAN_SLOTS } from "./lib/challenge-plan";
import { challengeAccess } from "./lib/challenge";
import { send, wrap } from "./lib/notify";
import { SEATS, CONTRACT_TARIFFS, COACH_ADD_END, CONTRACT_OFFER_END, enrolByContract, contractMail, confirmReviewHold } from "./lib/challenge-enrol";
import { handleChallengePurchase, challengePaymentFailed, sessionPaymentState } from "./lib/challenge-purchase";
import { WAVES, wave as waveOf, type Wave } from "../../src/config/challenge";
import type { ChallengeBuyer } from "./lib/store";
export { contractMail };

const escHtml = (t: string) => String(t || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/* Tag eines Zeitpunkts in Berliner Zeit (TT.MM.JJJJ), für Fristen aus WAVES */
const deDay = (t: number) => berlinDate(new Date(t)).split("-").reverse().join(".");
const btn = (href: string, label: string) => `<p style="margin:18px 0 22px"><a href="${href}" style="display:inline-block;background:#FBFF00;color:#000;font-weight:700;text-transform:uppercase;letter-spacing:1px;padding:16px 22px;text-decoration:none">${label}</a></p>`;
export const coachMail = (link: string) => wrap(
  `<h1 style="font-size:24px;margin:0 0 12px">Ernährungspläne der Six Week Challenge</h1>`
  + `<p style="margin:0 0 12px;line-height:1.6">Über diesen Link erstellt ihr die Ernährungspläne der Teilnehmer und gebt sie frei. Der Link gilt 14 Tage.</p>${btn(link, "Pläne öffnen")}`
  + `<p style="margin:0;line-height:1.6">Hinter dem Link stehen Gesundheitsdaten der Teilnehmer. Bitte nicht weiterleiten.</p>`, "Zugang für Coaches.");
export const planMail = (name: string, hub: string) => wrap(
  `<p style="margin:0 0 12px;line-height:1.6">Hi ${escHtml(name.split(" ")[0] || "") || "du"},</p>`
  + `<p style="margin:0 0 12px;line-height:1.6">dein Ernährungsplan ist fertig. Du findest ihn in deinem Challenge Hub: deine Tagesziele und dein Wochenplan von Montag bis Sonntag.</p>${btn(hub + "#ernaehrung", "Zu meinem Ernährungsplan")}`
  + `<p style="margin:0 0 12px;line-height:1.6">Fragen dazu? Antworte auf diese Mail oder sprich uns im Studio an.</p><p style="margin:0;line-height:1.6">Dein SKILL Team</p>`, "Dein Ernährungsplan ist fertig.");

/* Umzug in die andere Welle (Teilnahmebedingungen Ziffer 8): nur mit Zustimmung des Teilnehmers, das Team holt sie vorher ein. Die Mail
   bestätigt den Wechsel mit den neuen Terminen und dem neuen Knopf in den Hub. */
export const moveMail = (name: string, W: Wave, hub: string) => wrap(
  `<p style="margin:0 0 12px;line-height:1.6">Hi ${escHtml(name.split(" ")[0] || "") || "du"},</p>`
  + `<p style="margin:0 0 12px;line-height:1.6">wie besprochen liegt dein Platz in der Six Week Challenge jetzt in der Runde mit Start am ${W.start}. Dein Platz, dein Preis und alle Leistungen bleiben gleich.</p>`
  + `<p style="margin:0 0 12px;line-height:1.6"><strong>Deine Termine:</strong><br>Startscan: ${W.scan1}<br>Wertung: ${W.range}<br>Halbzeit-Scan: ${W.scanMid}<br>Schlussscan: ${W.scan2}<br>Siegerehrung: ${W.finaleDate}</p>`
  + `<p style="margin:0 0 12px;line-height:1.6">Deinen Startscan wählst du wie gewohnt selbst im Hub. Ein schon gebuchter Termin bleibt bestehen, sag uns kurz Bescheid, wenn du ihn verlegen willst.</p>${btn(hub, "Zu meinem Challenge Hub")}`
  + `<p style="margin:0 0 12px;line-height:1.6">Der Wechsel gilt nur mit deiner Zustimmung. Passt dir der neue Zeitraum doch nicht, antworte auf diese Mail. Dann bekommst du deine Teilnahmegebühr vollständig zurück.</p><p style="margin:0;line-height:1.6">Dein SKILL Team</p>`, `Dein Platz liegt jetzt in der Runde mit Start am ${W.start}.`);

const stateOf = (p: ChallengePlan | null) => (p ? p.status : "none");
/** Teilnehmer entfernen, in dieser Reihenfolge: Merker mit der Sitzung des Platzes (ab hier ist der alte Link gesperrt, lib/store.ts
 *  challengeLocked), Angaben, Scanwerte und Plan, zuletzt der Platz. Scheitert ein Schritt, wirft es, der Platz bleibt stehen und gesperrt.
 *  d: die Löschschritte, im Test ersetzbar. */
export async function removePerson(b: ChallengeBuyer, d = { mark: markChallengeRemoved, profile: deleteChallengeProfile, results: deleteChallengeResults, plan: deleteChallengePlan, seat: deleteChallengeBuyer }) {
  await d.mark(b.email, b.sessionId);
  const parts = await Promise.allSettled([d.profile(b.email), d.results(b.email), d.plan(b.email)]);
  if (parts.some(x => x.status === "rejected")) throw new Error("Angaben, Scanwerte oder Plan nicht gelöscht");
  await d.seat(b.email);
}

export default async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const raw = await req.json().catch(() => null);
  const b = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  if (!coachAccess.configured()) return json({ ok: false, available: false });
  if (b.action === "link") {
    if (!(await allowHit("challenge-coach-link/" + clientKey(req), 5, 3600000).catch(() => true))) return json({ ok: false, error: "Zu viele Versuche. Bitte später noch einmal." }, 429);
    if (await allowHit("challenge-coach-link-mail", 5, 86400000).catch(() => false))
      await send(STAFF_EMAIL, "Six Week Challenge: Zugang für die Ernährungspläne", coachMail(coachAccess.link(coachAccess.token()))).catch(e => console.log("challenge coach mail error", String(e)));
    return json({ ok: true });
  }
  if (!coachAccess.valid(b.t)) return json({ error: "Der Zugang ist ungültig oder abgelaufen. Fordere einen neuen an." }, 401);
  if (!(await allowHit("challenge-coach/" + clientKey(req), 600, 3600000).catch(() => true))) return json({ error: "Zu viele Anfragen. Bitte später noch einmal." }, 429);
  const buyers = (await listChallengeBuyers()).sort((a, z) => a.name.localeCompare(z.name, "de"));
  if (b.action === "list") {
    const people = await Promise.all(buyers.map(async x => {
      const [profile, results, plan] = await Promise.all([getChallengeProfile(x.email), getChallengeResults(x.email), getChallengePlan(x.email)]);
      return { who: challengePersonId(x.email), name: x.name, wave: x.wave || 1, via: x.via === "vertrag" ? x.tariff || "Mitgliedschaft" : "Kauf", profile: !!profile, medical: !!profile?.medical, scan: !!results?.scans.some(s => s.kind === "start"), plan: stateOf(plan) };
    }));
    /* Vorbehaltene Plätze zählen mit (lib/store.ts ChallengeHold), ohne E-Mail und ohne Stripe-Sitzung in der Antwort. taken je Welle. */
    const holds = (await listChallengeHolds()).sort((a, z) => a.at.localeCompare(z.at)).map(h => ({ hid: h.hid, kind: h.kind, name: h.name, at: h.at, wave: h.wave || 1 }));
    const taken = Object.fromEntries(WAVES.map(w => [w.id, people.filter(x => x.wave === w.id).length + holds.filter(h => h.wave === w.id).length]));
    return json({ ok: true, people, holds, taken, days: PLAN_DAYS, slots: PLAN_SLOTS, seats: SEATS, tariffs: CONTRACT_TARIFFS, waves: WAVES.map(w => ({ id: w.id, short: w.short, range: w.range })) });
  }
  if (b.action === "add") {
    const name = String(b.name ?? "").replace(/[<>\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
    const email = String(b.email ?? "").trim().toLowerCase().slice(0, 120);
    const phone = String(b.phone ?? "").replace(/[^\d+ ]/g, "").trim().slice(0, 30);
    const tariff = CONTRACT_TARIFFS.find(x => x === b.tariff);
    if (name.length < 3 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || !tariff) return json({ error: "Bitte Vor- und Nachname, eine gültige E-Mail-Adresse und den Tarif angeben." }, 400);
    const r = await enrolByContract({ name, email, phone, tariff, source: "studio" });
    if (r.status === "exists") return json({ error: "Diese Person hat schon einen Platz. Den Link in den Hub kann sie auf skill-studios.com/challenge/hub neu anfordern." }, 409);
    if (r.status === "full") return json({ error: `Alle Plätze der offenen Runden sind vergeben.` }, 409);
    if (r.status === "closed") return json({ error: `Das Angebot galt für Abschlüsse bis ${deDay(CONTRACT_OFFER_END)}, eintragen ging bis zum letzten Start am ${deDay(COACH_ADD_END)}.` }, 409);
    if (r.status !== "added") return json({ error: "Der Zugang zum Hub ist gerade nicht eingerichtet. Bitte später noch einmal." }, 503);
    return json({ ok: true, mailed: r.mailed, taken: r.taken, seats: SEATS, wave: r.wave, start: waveOf(r.wave).short });
  }
  /* Teilnehmer in die andere Welle setzen, mit Mail an den Teilnehmer. Das Team setzt ihn in Mywellness von Hand in die andere Gruppe. */
  if (b.action === "move") {
    const x = buyers.find(y => challengePersonId(y.email) === b.who), W = WAVES.find(w => w.id === Number(b.wave));
    if (!x || !W) return json({ error: "Teilnehmer oder Runde nicht gefunden." }, 404);
    if ((x.wave || 1) === W.id) return json({ ok: true, mailed: false, wave: W.id });
    if ((await countChallengeSeatsByWave())[W.id] >= SEATS) return json({ error: `Die Runde mit Start ${W.short} ist voll.` }, 409);
    /* Nur die Welle nachtragen (patchChallengeBuyer): wurde die Person inzwischen entfernt, entsteht sie nicht neu, und Vermerke der Erinnerungen bleiben */
    if (!(await patchChallengeBuyer(x.email, y => { y.wave = W.id; }))) return json({ error: "Teilnehmer oder Runde nicht gefunden." }, 404);
    x.wave = W.id;
    /* Der Platz zählt jetzt in der anderen Welle: beide Stripe-Links abgleichen (lib/challenge-seats.ts) */
    await syncSeats(`Teilnehmer in die Runde ${W.short} gesetzt`, Date.now(), { added: true, wave: W.id }).catch(() => null);
    const hub = challengeAccess.hubLink(challengeAccess.token({ name: x.name, email: x.email, phone: x.phone, wave: W.id }));
    const mailed = !!(await send(x.email, `Six Week Challenge: dein Start ist am ${W.start}`, moveMail(x.name, W, hub), "info@skill-studios.com").catch(() => false));
    return json({ ok: true, mailed, wave: W.id });
  }
  if (b.action === "confirm") {
    const hid = String(b.hid ?? "");
    const h = /^[a-f0-9]{32}$/.test(hid) ? (await listChallengeHolds()).find(x => x.hid === hid) : undefined;
    if (!h) return json({ error: "Vorbehaltener Platz nicht gefunden." }, 404);
    if (h.kind === "doppelkauf") return json({ error: "Ein weiterer Kauf mit derselben E-Mail lässt sich nur freigeben. Eine zweite Person bucht mit eigener E-Mail." }, 400);
    if (h.kind === "pruefung") {
      const r = await confirmReviewHold(hid);
      if (r.status === "notfound") return json({ error: "Vorbehaltener Platz nicht gefunden." }, 404);
      /* Eintragen über "add" nur vorschlagen, solange es im Studio noch geht (bis zum letzten Start), danach bleibt nur Freigeben */
      if (r.status === "closed") return json({ error: Date.now() <= COACH_ADD_END
        ? `Die Runde mit Start ${waveOf(r.wave).short} läuft schon. Ist der Vertrag echt, die Person unten als Teilnehmer über Mitgliedschaft eintragen und diesen Vorbehalt freigeben.`
        : `Eintragen ging bis zum letzten Start am ${WAVES[WAVES.length - 1].start}. Bitte die Person informieren und diesen Vorbehalt freigeben.` }, 409);
      if (r.status === "exists") return json({ ok: true, taken: await countChallengeSeatsByWave().catch(() => ({ 1: 0, 2: 0 })), seats: SEATS, note: "Diese Person hatte schon einen Platz, der Vorbehalt ist aufgeräumt." });
      if (r.status !== "added") return json({ error: "Der Zugang zum Hub ist gerade nicht eingerichtet. Bitte später noch einmal." }, 503);
      return json({ ok: true, mailed: r.mailed, taken: await countChallengeSeatsByWave().catch(() => ({ 1: 0, 2: 0 })), seats: SEATS });
    }
    /* Offene Zahlung: nur übernehmen, was Stripe wirklich bezahlt meldet. Die Antwort sagt, was daraus wurde: Teilnehmer (mailed: ging die
       Bestätigung raus), schon Teilnehmer (already), weiterer Kauf mit derselben E-Mail (die E-Mail hat schon einen Platz) oder kein Platz.
       Scheitert Lesen oder Speichern, bleibt der Vorbehalt stehen (lib/challenge-purchase.ts wirft). */
    const st = await sessionPaymentState(h.sessionId);
    if (st.state === "paid") {
      const m = await handleChallengePurchase(st.session).catch(e => { console.log("challenge coach confirm", String(e).slice(0, 200)); return null; });
      if (!m) return json({ error: "Speichern hat nicht geklappt. Bitte noch einmal versuchen, der Vorbehalt steht noch." }, 502);
      const note = m.outcome === "already" ? "Diese Zahlung war schon als Teilnehmer eingetragen. Der Vorbehalt ist aufgeräumt."
        : m.outcome === "doppelkauf" ? "Die Zahlung ist da, aber diese E-Mail hat schon einen Platz. Der Kauf zählt jetzt als weiterer Kauf mit derselben E-Mail, bitte in Stripe erstatten und hier freigeben."
        : m.outcome === "removed" ? "Dieser Kauf gehört zu einem entfernten Platz und wird nicht neu eingetragen. Der Vorbehalt ist aufgeräumt, bitte in Stripe prüfen und bei Bedarf erstatten."
        : m.outcome === "noemail" ? "Stripe nennt zu dieser Zahlung keine E-Mail, eingetragen ist niemand. Bitte in Stripe nachsehen und diesen Vorbehalt danach freigeben." : "";
      return json({ ok: true, taken: await countChallengeSeatsByWave().catch(() => ({ 1: 0, 2: 0 })), seats: SEATS, ...(note ? { note } : {}), ...(m.outcome === "participant" ? { mailed: m.customer } : {}) });
    }
    if (st.state === "failed") {
      /* Ein Lesefehler wirft (lib/challenge-purchase.ts), dann bleibt der Vorbehalt stehen */
      if (!(await challengePaymentFailed(st.session).catch(e => { console.log("challenge coach confirm failed", String(e).slice(0, 200)); return null; })))
        return json({ error: "Das hat nicht geklappt. Bitte noch einmal versuchen, der Vorbehalt steht noch." }, 502);
      return json({ ok: true, taken: await countChallengeSeatsByWave().catch(() => ({ 1: 0, 2: 0 })), seats: SEATS, note: "Die Zahlung ist laut Stripe fehlgeschlagen, der Platz ist wieder frei." });
    }
    return json({ error: st.state === "open" ? "Die Zahlung ist bei Stripe noch nicht da. Bitte später noch einmal." : "Stripe ist gerade nicht erreichbar. Bitte später noch einmal." }, 409);
  }
  if (b.action === "release") {
    const hid = String(b.hid ?? "");
    if (!/^[a-f0-9]{32}$/.test(hid) || !(await listChallengeHolds()).some(h => h.hid === hid)) return json({ error: "Vorbehaltener Platz nicht gefunden." }, 404);
    await deleteChallengeHold(hid);
    const s = await syncSeats("Vorbehaltener Platz auf /challenge/coach freigegeben").catch(() => null);
    const taken = await countChallengeSeatsByWave().catch(() => ({ 1: 0, 2: 0 }));
    console.log(`challenge coach release stripe=${s?.action || "error"}`);
    return json({ ok: true, taken, seats: SEATS, stripe: s?.action || "error" });
  }
  const buyer = buyers.find(x => challengePersonId(x.email) === b.who);
  if (!buyer) return json({ error: "Teilnehmer nicht gefunden." }, 404);
  if (b.action === "remove") {
    try { await removePerson(buyer); }
    catch (e) {
      console.log("challenge coach remove", String(e));
      return json({ error: "Entfernen hat nicht ganz geklappt. Bitte noch einmal versuchen, der Platz steht noch in der Liste." }, 502);
    }
    /* Gebuchter Startscan: nur aus dem eigenen Eintrag, ohne Kalender-Abfrage. Absagen macht das Team im Kalender. */
    const booking = await getOnboarding(buyer.email, "startscan").catch(() => null);
    const startscan = booking && !booking.cancelledAt && Date.parse(booking.end) > Date.now() ? booking.start : "";
    const s = await syncSeats("Teilnehmer auf /challenge/coach entfernt").catch(() => null);
    const taken = await countChallengeSeatsByWave().catch(() => ({ 1: 0, 2: 0 }));
    console.log(`challenge coach remove via=${buyer.via || "kauf"} stripe=${s?.action || "error"} startscan=${!!startscan}`);
    return json({ ok: true, taken, seats: SEATS, stripe: s?.action || "error", ...(startscan ? { startscan } : {}) });
  }
  const [profile, results, plan] = await Promise.all([getChallengeProfile(buyer.email), getChallengeResults(buyer.email), getChallengePlan(buyer.email)]);
  const start = results?.scans.find(s => s.kind === "start") || null;
  const detail = (p: ChallengePlan | null) => ({ ok: true, who: b.who, name: buyer.name, days: PLAN_DAYS, slots: PLAN_SLOTS,
    profile: profile ? { goal: profile.goal, diet: profile.diet, avoid: profile.avoid, intolerances: profile.intolerances, dislikes: profile.dislikes, meals: profile.meals, cooking: profile.cooking, work: profile.work, tracking: profile.tracking, medical: profile.medical, notes: profile.notes } : null,
    scan: start ? { day: start.day, weightKg: start.weightKg, fatPct: start.fatPct, muscleKg: start.muscleKg } : null,
    suggestion: suggestTargets(profile, start),
    plan: p ? { status: p.status, kcal: p.kcal, proteinG: p.proteinG, fatG: p.fatG, carbsG: p.carbsG, days: p.days, note: p.note, medicalCleared: !!p.medicalCleared, updatedAt: p.updatedAt, releasedAt: p.releasedAt } : null });
  if (b.action === "get") return json(detail(plan));
  if (b.action !== "save") return json({ error: "Unbekannte Aktion." }, 400);
  const input = cleanPlan(b.plan);
  if (!input) return json({ error: "Bitte Kalorien, Eiweiß, Fett und Kohlenhydrate mit plausiblen Werten eintragen." }, 400);
  const release = b.release === true, cleared = b.medicalCleared === true;
  if (release && !planHasMeals(input)) return json({ error: "Für die Freigabe braucht jeder Tag mindestens 2 Mahlzeiten." }, 400);
  if (release && profile?.medical && !cleared) return json({ error: "Dieser Teilnehmer hat Erkrankung, Medikamente oder Schwangerschaft angegeben. Freigabe erst nach Rücksprache, bitte den Haken setzen." }, 400);
  const now = new Date().toISOString();
  const next: ChallengePlan = { email: buyer.email, name: buyer.name, ...input, status: release || plan?.status === "released" ? "released" : "draft",
    medicalCleared: cleared || plan?.medicalCleared, updatedAt: now, releasedAt: plan?.releasedAt || (release ? now : undefined), mailedAt: plan?.mailedAt };
  /* Wurde die Person inzwischen entfernt oder wird sie gerade entfernt, schreibt der Plan sie nicht zurück. removePerson setzt zuerst den
     Merker (challengeLocked) und löscht danach den Plan, der Platz verschwindet zuletzt: nur die Prüfung des Platzes legte sonst einen schon
     gelöschten Plan neu an. */
  const gone = async () => !(await getChallengeBuyer(buyer.email)) || await challengeLocked(buyer.email);
  if (await gone()) return json({ error: "Dieser Teilnehmer ist nicht mehr in der Liste." }, 409);
  await saveChallengePlan(next);
  let mailed = false;
  if (next.status === "released" && !next.mailedAt && challengeAccess.configured()) {
    const hub = challengeAccess.hubLink(challengeAccess.token({ name: buyer.name, email: buyer.email, phone: buyer.phone, wave: buyer.wave }));
    mailed = !!(await send(buyer.email, "Dein Ernährungsplan ist fertig", planMail(buyer.name, hub), "info@skill-studios.com").catch(e => { console.log("challenge plan mail error", String(e)); return false; }));
    if (mailed && !(await gone())) { next.mailedAt = now; await saveChallengePlan(next).catch(() => {}); }
  }
  console.log(`challenge-coach plan status=${next.status} mail=${mailed}`);
  return json({ ...detail(next), mailed });
};
export const config: Config = { path: "/api/challenge/coach" };
