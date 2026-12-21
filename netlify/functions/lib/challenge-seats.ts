/* Six Week Challenge: je Welle 20 Plätze für Käufer und Vertragskunden zusammen (Boris 20.12.2026, zwei Wellen mit eigenem Zahlungslink,
   src/config/challenge.ts WAVES, lib/challenge.ts CHALLENGE_LINK und CHALLENGE_LINK_2). Stripe kennt nur die Käufe über den jeweiligen Link
   und zählt sie selbst (restrictions.completed_sessions, auch Testkäufe). Plätze über eine Mitgliedschaft mit 12 Monaten (lib/challenge-enrol.ts)
   sieht Stripe nicht. Damit je Welle nie mehr als 20 Personen teilnehmen, gleicht syncSeats beide Links ab: nach jedem Kauf (stripe-webhook.mts,
   lib/challenge-purchase.ts), nach jedem Platz über eine Mitgliedschaft (lib/challenge-enrol.ts), nach jedem Entfernen, Übernehmen oder
   Freigeben auf /challenge/coach (challenge-coach.mts), stündlich (challenge-plaetze.mts) und zu jedem Anmeldeschluss (challenge-schluss.mts).
   Belegt sind je Welle Teilnehmer plus vorbehaltene Plätze (countChallengeSeatsByWave in lib/store.ts: weiterer Kauf mit bekannter E-Mail,
   Zahlung noch offen, Online-Vertrag zur Prüfung). Das Limit eines Links wird Käufe bei Stripe plus freie Plätze der Welle (seatPlan), so
   verkauft Stripe nie mehr, als frei ist, und Testkäufe ohne Platz bremsen nicht. Sind alle Plätze einer Welle belegt oder ist ihr
   Anmeldeschluss vorbei (signupEnd), schließt syncSeats ihren Link (active false, Stripe zeigt dann seine inactive_message, nach dem
   Anmeldeschluss closedMessage, bei vollen Plätzen einer früheren Welle fullMessage). Am Limit schließt Stripe den Link meist selbst, ohne dass
   der Server den Text setzt. Darum steht fullMessage bei einer früheren Welle schon am offenen Link, solange ihre Anmeldung läuft: mit jedem
   neuen Limit, sonst allein, sobald der Text in Stripe abweicht (Prüfung 20.12.2026). Beide Texte verweisen neutral auf einen späteren Start
   und bleiben nach jedem Anmeldeschluss wahr. Einen geschlossenen Link öffnet der Server nie von selbst wieder und ändert an ihm nichts, das
   entscheidet das Team in Stripe.
   Immer nur ein Abgleich zugleich (Sperre in lib/store.ts, sie gilt bis zur Frist ihres Halters, ein kurzer Abgleich übernimmt nie die eines
   stündlichen Laufs), sonst könnte ein langsamer ein neueres Limit überschreiben. Kommt während des Abgleichs ein Platz dazu, rechnet er noch
   einmal. Lässt sich ein Eintrag der Teilnehmerliste auch beim zweiten Zählen nicht lesen, stützt er nichts auf eine geratene Zahl: Vor dem
   Anmeldeschluss einer Welle schreibt er für sie weder Limit noch Text noch Schließen. Nach dem Anmeldeschluss schließt er einen offenen Link
   wie sonst, das hängt nicht von der Zahl ab, sonst bliebe der Link über den Anmeldeschluss offen (Prüfung 21.12.2026). Danach endet er mit
   dem Fehler "Teilnehmerliste nicht vollständig lesbar". Zeitgrenze SYNC_BUDGET_MS: danach bricht er die Anfragen an Stripe ab und schreibt
   nichts mehr, der Kauf oder Abschluss wartet nicht länger, der nächste Abgleich holt es nach. Gezählt wird vor der Sperre.
   Meldung an das Team je Welle, sobald alle Plätze belegt sind (der Server schließt, oder Stripe hat am Limit geschlossen und gerade kam ein
   Platz dazu), und wenn mehr als 20 belegt sind (überbucht), auch wenn Stripe dabei nicht antwortet, je Abgleich und Welle höchstens eine.
   Voll meldet sie nur mit einer vollständig gelesenen Liste. War die Zählung in der Runde unlesbar, nimmt sie beim Schließen (durch eine
   frühere Runde oder zum Anmeldeschluss) und bei einem Fehler die zuletzt vollständig gelesene Zahl dieses Abgleichs (vor der Sperre, aus
   einer früheren Runde oder deren Nachzählung), an der Zeitgrenze immer diese, ohne sie eine neue vollständig gelesene Zählung, geschrieben
   wird damit nichts. "So zuletzt vollständig gelesen" sagt sie genau dann, wenn nach der Zählung, aus der ihre Zahl stammt, eine Zählung
   dieses Abgleichs nicht vollständig lesbar war oder scheiterte (seen.stale), nach einem Fehler von Stripe oder an der Zeitgrenze mit
   lesbarer Liste also nicht. Hat der Abgleich die Welle so schon gemeldet und endet dann mit dem Fehler, kommt auch die allgemeine
   Fehlermeldung (außer quiet). Sie nennt den Grund der Runde, die geschlossen hat, und rät nach dem Anmeldeschluss der Welle nicht, den
   Link wieder zu öffnen. "Der Link bleibt geschlossen" sagt sie dann nur, wenn dieser Abgleich den Link geschlossen oder geschlossen
   gesehen hat, sonst bittet sie, ihn nicht wieder zu öffnen.
   Ein Fehler hält nie einen Kauf oder Abschluss auf, er geht als Meldung an das Team, im stündlichen Lauf nur einmal am Tag. Braucht
   STRIPE_SECRET_KEY mit Schreibrecht für Payment Links. Test: npm run test:plaetze. */
import { stripe, stripeConfigured } from "./stripe";
import { countChallengeSeatsByWave, acquireLock, releaseLock } from "./store";
import { CHALLENGE_LINK, CHALLENGE_LINK_2 } from "./challenge";
import { sendStaffAlert } from "./notify";
import { CHALLENGE, WAVES, type Wave, type WaveId } from "../../../src/config/challenge";

const esc = (t: string) => String(t || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Plätze je Welle, Käufer und Vertragskunden zusammen (src/config/challenge.ts) */
export const SEATS: number = CHALLENGE.seats;
/** Zahlungslink je Welle */
export const WAVE_LINKS: Record<WaveId, string> = { 1: CHALLENGE_LINK, 2: CHALLENGE_LINK_2 };
/** Letzter Anmeldeschluss (Welle 2, 14.01.2027, 24 Uhr Berliner Zeit). Je Welle gilt ihr signupEnd. */
export const SIGNUP_END = Math.max(...WAVES.map(w => w.signupEnd));
/** Stündlicher Abgleich nur bis 3 Tage nach dem letzten Anmeldeschluss, danach ruht er */
export const SYNC_UNTIL = SIGNUP_END + 3 * 86400000;
/** So lange wartet ein Kauf, Abschluss oder das Team höchstens auf den Abgleich (der stündliche Lauf darf länger) */
export const SYNC_BUDGET_MS = 3000;
/** Text des geschlossenen Links nach dem Anmeldeschluss seiner Welle. Bei einer früheren Welle neutral: Ob ein späterer Start frei ist, sagt
 *  die Seite, der Text bleibt so auch nach dem nächsten Anmeldeschluss wahr. Bei vollen Plätzen der letzten Welle bleibt der Text aus Stripe. */
export const closedMessage = (W: Wave) => W.id === WAVES[WAVES.length - 1].id ? "Die Anmeldung zur Six Week Challenge ist beendet."
  : `Die Anmeldung für den Start am ${W.short} ist beendet. Ob ein späterer Start frei ist, siehst du auf skill-studios.com/challenge.`;
/** Text des Links einer früheren Welle, wenn ihre Plätze voll sind: verweist auf einen späteren Start, sonst hielte ein Käufer die ganze
 *  Challenge für ausgebucht. Steht schon am offenen Link (syncSeats), denn am Limit schließt Stripe meist selbst. Neutral wie closedMessage,
 *  der Link kann nach dem Anmeldeschluss so geschlossen bleiben. Die letzte Welle behält den Text, den das Team in Stripe eingetragen hat (leer). */
export const fullMessage = (W: Wave) => W.id === WAVES[WAVES.length - 1].id ? ""
  : `Die Plätze für den Start am ${W.short} sind vergeben. Ob ein späterer Start frei ist, siehst du auf skill-studios.com/challenge.`;
/** Sperre: ein Abgleich zugleich (und die Umwandlung eines Vorbehalts in einen Teilnehmer, withSeatLock). Hängt ein Lauf, gibt sie nach
 *  seiner Zeitgrenze plus LOCK_SLACK_MS frei, nie früher als der Lauf selbst aufhört. */
const LOCK = "challenge-seats", LOCK_SLACK_MS = 5000;

/** fn unter der Sperre des Abgleichs ausführen (lib/challenge-purchase.ts und lib/challenge-enrol.ts: Vorbehalt wird Teilnehmer, ohne dass
 *  ein Abgleich dazwischen einen Platz doppelt zählt, der Vertragsweg zählt darunter neu und wählt die Welle). Bekommt sie die Sperre nicht
 *  binnen waitMs, läuft fn trotzdem, ein Kauf scheitert nie an der Sperre. */
export async function withSeatLock<T>(fn: () => Promise<T>, waitMs = 3000): Promise<T> {
  const until = Date.now() + waitMs;
  let owner: string | null = null;
  while (!(owner = await acquireLock(LOCK, waitMs + LOCK_SLACK_MS).catch(() => null)) && Date.now() < until) await new Promise(r => setTimeout(r, 150));
  if (!owner) console.log("challenge-seats withSeatLock: Sperre nicht bekommen, läuft ohne");
  try { return await fn(); } finally { if (owner) await releaseLock(LOCK, owner).catch(() => null); }
}

export interface SeatState { active: boolean; count: number; limit: number | null; taken: number; seats: number; now: number; end: number }
export type SeatPlan = { action: "none"; why: string } | { action: "limit"; limit: number; why: string } | { action: "close"; why: string };

/** Was mit dem Link geschehen soll. count: abgeschlossene Käufe bei Stripe, taken: Plätze laut Teilnehmerliste. */
export function seatPlan(s: SeatState): SeatPlan {
  if (!s.active) return { action: "none", why: "Link ist geschlossen" };
  if (s.now > s.end) return { action: "close", why: "Anmeldeschluss vorbei" };
  const free = s.seats - s.taken;
  if (free <= 0) return { action: "close", why: `alle ${s.seats} Plätze vergeben` };
  const limit = s.count + free;
  return s.limit === limit ? { action: "none", why: `${free} Plätze frei, Limit stimmt` } : { action: "limit", limit, why: `${free} Plätze frei` };
}

/** taken: belegte Plätze der Welle, null wenn die Teilnehmerliste in dieser Runde nicht vollständig lesbar war */
export interface WaveSync { wave: WaveId; action: SeatPlan["action"]; why: string; taken: number | null; limit?: number }
/** taken: belegte Plätze der Welle aus opt.wave, sonst beider Wellen zusammen (-1 unbekannt). waves: Ergebnis je Welle, bei einem Fehler
 *  das, was der Abgleich bis dahin getan hat. */
export interface SeatSync { ok: boolean; action: SeatPlan["action"] | "error"; why: string; taken: number; limit?: number; waves: WaveSync[] }
type Counts = { 1: number; 2: number };
type SyncOpt = { quiet?: boolean; added?: boolean; wave?: WaveId; budgetMs?: number };
/** taken: zuletzt vollständig gelesene Zahlen dieses Abgleichs, stale: danach war eine Zählung nicht vollständig lesbar oder scheiterte,
 *  alerted: schon gemeldete Wellen, shut: Wellen, deren Link dieser Abgleich geschlossen oder geschlossen gesehen hat */
type Seen = { taken: Counts | null; stale: boolean; alerted: Set<WaveId>; shut: Set<WaveId> };
const UNREADABLE = "Teilnehmerliste nicht vollständig lesbar";
/** Hinweis in der Meldung, wenn nach der Zählung, aus der ihre Zahl stammt, eine Zählung nicht vollständig lesbar war oder scheiterte (seen.stale) */
const LAST_READ = "so zuletzt vollständig gelesen, danach ließ sich die Teilnehmerliste nicht mehr ganz lesen";
const late = (signal: AbortSignal, deadline: number) => signal.aborted || Date.now() > deadline - 150;
const total = (c: Counts | null, w?: WaveId) => !c ? -1 : w ? c[w] : c[1] + c[2];

/** Meldung bei voll oder überbucht, je Abgleich und Welle höchstens eine. line: was mit dem Link geschah oder warum er nicht geprüft werden konnte.
 *  taken null: Teilnehmerliste nicht vollständig lesbar, auch keine frühere Zählung dieses Abgleichs (nur beim Schließen zum Anmeldeschluss).
 *  last: taken ist die zuletzt vollständig gelesene Zahl dieses Abgleichs und danach war eine Zählung nicht vollständig lesbar oder scheiterte
 *  (seen.stale), nur dann sagt die Meldung "so zuletzt vollständig gelesen". Nach dem Anmeldeschluss der Welle (now) kein Rat, das Limit zu
 *  erhöhen und den Link zu aktivieren: der nächste Abgleich oder der Lauf zum Anmeldeschluss schlösse ihn sofort wieder. "Der Link bleibt
 *  geschlossen" nur, wenn dieser Abgleich ihn geschlossen oder geschlossen gesehen hat (seen.shut). */
async function alertFull(seen: Seen, W: Wave, taken: number | null, reason: string, line: string, closedNow: boolean, now: number, last = false) {
  if (seen.alerted.has(W.id)) return;
  seen.alerted.add(W.id);
  const over = taken !== null && taken > SEATS, tag = `Six Week Challenge, Start ${W.short}`;
  await sendStaffAlert(over ? `${tag}: überbucht, ${taken} von ${SEATS} Plätzen` : closedNow ? `${tag}: Stripe-Link geschlossen` : `${tag}: alle ${SEATS} Plätze vergeben`, [
    line, taken === null ? `Welle ${W.id} (${W.range}): Belegte Plätze unbekannt, die Teilnehmerliste ließ sich nicht vollständig lesen. Anlass: ${esc(reason)}.`
      : `Welle ${W.id} (${W.range}): ${taken} von ${SEATS} Plätzen belegt laut /challenge/coach (Teilnehmer und vorbehaltene Plätze)${last ? `, ${LAST_READ}` : ""}. Anlass: ${esc(reason)}.`,
    over ? "Mehr Teilnehmer als Plätze. Bitte klären, ob ihr einen Zusatzplatz gebt, in die andere Welle verschiebt oder erstattet. Bei Erstattung den Platz auf /challenge/coach entfernen." : "",
    now > W.signupEnd ? (seen.shut.has(W.id) ? `Die Anmeldung für den Start am ${W.short} ist vorbei, der Link bleibt geschlossen.` : `Die Anmeldung für den Start am ${W.short} ist vorbei. Den Link bitte nicht wieder öffnen.`)
      : "Wird ein Platz frei (Widerruf, Storno), öffnet der Server den Link nicht von selbst. Bei Bedarf in Stripe das Limit erhöhen und den Link aktivieren, der nächste Abgleich setzt das Limit wieder passend.",
  ].filter(Boolean)).catch(() => false);
}
/** Eine Zählung dieses Abgleichs: vollständig gelesen wird sie seen.taken und seen.stale fällt weg, ein unlesbarer Eintrag oder ein Fehler
 *  setzt seen.stale (der Fehler geht weiter) */
async function countSeen(seen: Seen) {
  try {
    const c = await countChallengeSeatsByWave();
    if (c.unknown) seen.stale = true; else { seen.taken = c; seen.stale = false; }
    return c;
  } catch (e) { seen.stale = true; throw e; }
}
/** Belegte Plätze je Welle für das Schreiben in Stripe. Ließ sich ein Eintrag nicht lesen (unknown), einmal neu zählen. Bleibt er unlesbar,
 *  null: Ein Limit oder Schließen auf eine geratene Zahl verkaufte zu viel oder sperrte freie Plätze (Prüfung 20.12.2026). */
async function readCounts(seen: Seen): Promise<Counts | null> {
  let c = await countSeen(seen);
  if (c.unknown) c = await countSeen(seen);
  return c.unknown ? null : c;
}
const waveOfId = (id: WaveId) => WAVES.find(w => w.id === id) || WAVES[0];

/** Beide Links abgleichen. reason steht in Log und Meldung. added mit wave: gerade kam in dieser Welle ein Platz dazu (Kauf, Vertrag,
 *  Vorbehalt), dann Meldung bei voll auch ohne Schließen durch den Server. quiet: Fehler nur ins Log (stündlicher Lauf außerhalb der
 *  Meldestunde). budgetMs: Zeitgrenze, danach kommt ein Fehler zurück und der Lauf schreibt nichts mehr (der nächste Abgleich holt es nach). */
export async function syncSeats(reason: string, now = Date.now(), opt: SyncOpt = {}): Promise<SeatSync> {
  const budget = opt.budgetMs ?? SYNC_BUDGET_MS, deadline = Date.now() + budget, ctl = new AbortController();
  const seen: Seen = { taken: null, stale: false, alerted: new Set(), shut: new Set() };
  const addedWave: WaveId | null = opt.added ? opt.wave ?? 1 : null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<"late">(res => { timer = setTimeout(() => { ctl.abort(); res("late"); }, budget); });
  try {
    const run = runSync(reason, now, opt, addedWave, seen, deadline, ctl.signal, budget + LOCK_SLACK_MS);
    const r = await Promise.race([run, timeout]);
    if (r !== "late") return r;
    console.log(`challenge-seats ${reason}: Zeitgrenze ${budget} ms erreicht, der nächste Abgleich holt es nach`);
    /* Abgebrochen: kurz warten, bis der Lauf seine Sperre wieder abgegeben hat, sonst blieben die nächsten Abgleiche bis zum Ablauf der Sperre stehen */
    await Promise.race([run.catch(() => null), new Promise(r => setTimeout(r, 1000))]);
    /* Voll oder überbucht weiß der Speicher auch ohne Stripe: die Meldung darf an der Zeitgrenze nicht verloren gehen. Sie nennt die zuletzt
       vollständig gelesene Zahl dieses Abgleichs, mit dem Hinweis, wenn danach eine Zählung nicht vollständig lesbar war oder scheiterte
       (seen.stale, vierte Prüfung 21.12.2026). Ohne sie wird neu gezählt, das zählt nur eine vollständig gelesene Liste, ein unlesbarer
       Eintrag stünde sonst in beiden Wellen und meldete eine Welle voll, die es nicht ist. */
    if (addedWave && !seen.alerted.has(addedWave)) {
      const last = !!seen.taken && seen.stale;
      const c = seen.taken || await countChallengeSeatsByWave().then(x => (x.unknown ? null : x)).catch(() => null);
      if (c && c[addedWave] >= SEATS) await alertFull(seen, waveOfId(addedWave), c[addedWave], reason, "Stripe hat nicht rechtzeitig geantwortet. Bitte in Stripe prüfen, dass der Link dieser Welle geschlossen ist.", false, now, last);
    }
    return { ok: false, action: "error", why: `Zeitgrenze ${budget} ms erreicht`, taken: total(seen.taken, opt.wave), waves: [] };
  } finally { clearTimeout(timer); }
}

async function runSync(reason: string, now: number, opt: SyncOpt, addedWave: WaveId | null, seen: Seen, deadline: number, signal: AbortSignal, lockTtlMs: number): Promise<SeatSync> {
  let lock: string | null = null, counts: Counts | null = null, results: WaveSync[] = [];
  /* Wellen, deren Link dieser Abgleich geschlossen hat, mit dem Grund der Runde, die geschlossen hat. Eine Runde danach sieht nur noch
     "Link ist geschlossen", die Meldung nennt aber den echten Grund (voll oder Anmeldeschluss). */
  const closed = new Map<WaveId, string>();
  try {
    /* Zuerst zählen, noch vor der Sperre: Scheitert danach etwas, weiß die Meldung trotzdem, ob die Plätze voll sind. Ist die Liste hier nicht
       lesbar, geht es trotzdem weiter, ein Anmeldeschluss darf daran nicht scheitern (die Runde zählt selbst noch einmal). */
    counts = await readCounts(seen);
    if (!stripeConfigured()) throw new Error("STRIPE_SECRET_KEY fehlt");
    while (!(lock = await acquireLock(LOCK, lockTtlMs))) {
      if (late(signal, deadline)) throw new Error("ein anderer Abgleich läuft noch");
      await new Promise(r => setTimeout(r, 200));
    }
    /* Höchstens drei Runden: kam während einer Runde ein Platz dazu, stimmt ihr Limit nicht mehr. Ist die Liste in einer Runde nicht lesbar
       (counts null), ist sie die letzte. */
    for (let round = 0; round < 3; round++) {
      counts = await readCounts(seen);
      results = [];
      for (const W of WAVES) {
        const link = WAVE_LINKS[W.id], taken = counts ? counts[W.id] : null;
        const r = await stripe("GET", `/payment_links/${link}`, undefined, { signal });
        if (!r.ok) throw new Error(`Stripe ${r.status} ${r.data?.error?.message || ""}`.trim());
        const cs = r.data?.restrictions?.completed_sessions, active = r.data?.active === true;
        if (!active) seen.shut.add(W.id);
        /* Ohne lesbare Liste: nach dem Anmeldeschluss entscheidet seatPlan ohne die Zahl (offen heißt schließen, geschlossen bleibt), davor
           schreibt diese Runde für die Welle nichts */
        const plan: SeatPlan = taken !== null || now > W.signupEnd
          ? seatPlan({ active, count: Number(cs?.count) || 0, limit: typeof cs?.limit === "number" ? cs.limit : null, taken: taken ?? 0, seats: SEATS, now, end: W.signupEnd })
          : { action: "none", why: UNREADABLE };
        /* Frühere Welle, Link offen, Anmeldung läuft: der Text für volle Plätze steht schon am Link, mit jedem neuen Limit, sonst allein, wenn er
           in Stripe abweicht. Einen geschlossenen Link fasst der Server nie an, die letzte Welle behält den Text aus Stripe (fullMessage leer). */
        const text = taken !== null && active && now <= W.signupEnd ? fullMessage(W) : "";
        const textOnly = plan.action === "none" && !!text && String(r.data?.inactive_message ?? "") !== text;
        if (plan.action !== "none" || textOnly) {
          if (late(signal, deadline)) throw new Error("Zeitgrenze vor dem Schreiben");
          const body = plan.action === "limit" ? { restrictions: { completed_sessions: { limit: plan.limit } }, ...(text ? { inactive_message: text } : {}) }
            : plan.action === "none" ? { inactive_message: text }
            : now > W.signupEnd ? { active: false, inactive_message: closedMessage(W) } : fullMessage(W) ? { active: false, inactive_message: fullMessage(W) } : { active: false };
          const w = await stripe("POST", `/payment_links/${link}`, body, { signal });
          if (!w.ok) throw new Error(`Stripe ${w.status} ${w.data?.error?.message || ""}`.trim());
          if (plan.action === "close") { closed.set(W.id, plan.why); seen.shut.add(W.id); }
        }
        const why = closed.get(W.id) ?? (textOnly ? `${plan.why}, Text für volle Plätze nachgetragen` : plan.why);
        results.push(plan.action === "limit" ? { wave: W.id, action: "limit", why: plan.why, taken, limit: plan.limit } : { wave: W.id, action: closed.has(W.id) ? "close" : plan.action, why, taken });
      }
      if (!counts) break;
      const again = await countSeen(seen);
      if (!again.unknown && again[1] === counts[1] && again[2] === counts[2]) break;
    }
    console.log(`challenge-seats ${reason}: ${results.map(x => `Welle ${x.wave} ${x.action} (${x.why}), ${x.taken ?? "?"} von ${SEATS}`).join("; ")}`);
    if (lock) { await releaseLock(LOCK, lock).catch(() => null); lock = null; }
    /* Nach dem Abbruch meldet syncSeats selbst (Zeitgrenze), hier dann keine zweite Mail. War die Liste in der letzten Runde nicht lesbar
       (geschlossen hat eine frühere Runde oder diese zum Anmeldeschluss), nennt die Meldung die zuletzt vollständig gelesene Zahl dieses
       Abgleichs, sonst ginge überbucht verloren (dritte Prüfung 21.12.2026). Den Hinweis gibt sie, wenn danach eine Zählung nicht
       vollständig lesbar war oder scheiterte (seen.stale), auch wenn nur die Nachzählung der letzten Runde unlesbar war, dann ist es die Zahl
       dieser Runde. Nur für die Meldung, geschrieben wird damit nichts. */
    if (!signal.aborted) for (const x of results) {
      const W = waveOfId(x.wave);
      if (closed.has(x.wave)) {
        const t = x.taken ?? seen.taken?.[x.wave] ?? null;
        await alertFull(seen, W, t, reason, `Der Server hat den Stripe-Link dieser Welle geschlossen. Grund: ${x.why}.`, true, now, seen.stale);
      }
      else if (addedWave === x.wave && x.taken !== null && x.taken >= SEATS) await alertFull(seen, W, x.taken, reason, "Der Stripe-Link dieser Welle ist geschlossen.", false, now, seen.stale);
    }
    /* Liste nicht lesbar: nach dem Schließen zum Anmeldeschluss und seiner Meldung als Fehler enden, die Meldung dazu folgt den Regeln für quiet */
    if (!counts) throw new Error(UNREADABLE);
    const main = opt.wave ? results.find(x => x.wave === opt.wave) : undefined;
    const action: SeatPlan["action"] = results.some(x => x.action === "close") ? "close" : results.some(x => x.action === "limit") ? "limit" : "none";
    return { ok: true, action: main ? main.action : action, why: (main || results.find(x => x.action !== "none") || results[0])?.why || "", taken: total(counts, opt.wave), limit: main?.limit, waves: results };
  } catch (e) {
    /* Abgebrochen an der Zeitgrenze: syncSeats hat schon geantwortet (und wenn nötig gemeldet), hier keine zweite Meldung */
    if (signal.aborted) { console.log(`challenge-seats ${reason}: abgebrochen`); return { ok: false, action: "error", why: "abgebrochen", taken: total(counts, opt.wave), waves: [] }; }
    const msg = String((e as Error)?.message || e).slice(0, 200);
    console.log(`challenge-seats ${reason}: Fehler ${msg}`);
    /* Voll und überbucht nach der zuletzt vollständig gelesenen Zahl: war nur die Zählung in der Runde unlesbar, kennt seen.taken sie noch
       (vor der Sperre, aus einer früheren Runde oder deren Nachzählung), sonst ginge die Meldung überbucht verloren (zweite Prüfung
       21.12.2026). Den Hinweis darauf gibt sie, wenn danach eine Zählung nicht vollständig lesbar war oder scheiterte (seen.stale), bei einem
       Fehler von Stripe mit lesbarer Liste nicht (vierte Prüfung 21.12.2026). Nur für die Meldung, geschrieben wird damit nichts. Hat dieser
       Abgleich die Welle schon gemeldet (geschlossen, danach Liste unlesbar), kommt der Fehler wie sonst als allgemeine Meldung, außer quiet
       (dritte Prüfung 21.12.2026). */
    const known = seen.taken;
    if (addedWave && known && known[addedWave] >= SEATS && !seen.alerted.has(addedWave)) await alertFull(seen, waveOfId(addedWave), known[addedWave], reason, `Der Abgleich mit Stripe ist fehlgeschlagen (${esc(msg)}). Bitte in Stripe prüfen, dass der Link dieser Welle geschlossen ist.`, false, now, seen.stale);
    else if (!opt.quiet) await sendStaffAlert("Six Week Challenge: Plätze im Stripe-Link nicht abgeglichen", [
      `Anlass: ${esc(reason)}. Fehler: ${esc(msg)}.`,
      counts ? WAVES.map(W => `Welle ${W.id} (Start ${W.short}): ${counts![W.id]} von ${SEATS} Plätzen belegt`).join(". ") + "." : "Belegte Plätze unbekannt.",
      "Bitte in Stripe bei den Payment Links der Challenge das Limit prüfen, sonst kann Stripe mehr Plätze verkaufen, als frei sind.",
    ]).catch(() => false);
    return { ok: false, action: "error", why: msg, taken: total(counts, opt.wave), waves: results };
  } finally { if (lock) await releaseLock(LOCK, lock).catch(() => null); }
}
