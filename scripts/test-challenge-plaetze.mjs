/* Plätze der Six Week Challenge: zwei Wellen (Start 02.01. und 16.01.) mit eigenem Stripe-Link und je 20 Plätzen, Käufer über Stripe und
   Vertragskunden teilen sich die Plätze ihrer Welle (Boris 20.12.2026). Geprüft wird der Abgleich beider Links
   (netlify/functions/lib/challenge-seats.ts): Limit = Käufe bei Stripe plus freie Plätze der Welle, belegt sind Teilnehmer plus vorbehaltene
   Plätze (weiterer Kauf mit bekannter E-Mail, Zahlung offen, Online-Vertrag zur Prüfung), bei 20 und zum Anmeldeschluss der Welle schließen,
   nie von selbst wieder öffnen, ein Abgleich zugleich, Zeitgrenze ohne spätes Schreiben, Meldungen je Welle bei voll und überbucht. Dazu
   Webhook, Vertragsweg mit Bremse und Wahl der Welle, /challenge/coach (Entfernen, Freigeben, Übernehmen, Umzug), die Sperre des alten Links
   nach dem Entfernen, die Erinnerungen, der stündliche Lauf und der Lauf zum Anmeldeschluss. Seit der Prüfung vom 20.12.2026 auch: der Platz
   steht vor den Mails (mailPending, Speicherfehler wirft bis zum Webhook), Text der vollen früheren Welle schon am offenen Link, keine Zahl
   aus einer unlesbaren Teilnehmerliste, Sperre bis zur Frist ihres Halters, Grund und Rat der Meldungen, Code über 100 Prozent, Antworten
   beim Übernehmen, kein neuer Platz aus einem entfernten, gleiche Person nach personKey, Plan während des Entfernens, Prüfung nach dem Start.
   Seit der Prüfung vom 21.12.2026 (P1 bis P9): Mails mit Anspruch (mailClaimAt) und stündlichem Nachholen, auch nach einem Abbruch beim
   Übernehmen, Anmeldeschluss trotz unlesbarer Teilnehmerliste, offener Vorbehalt und Lesefehler werfen bis zum Webhook, Text der Meldung
   nach dem Anmeldeschluss, Liste entfernter Sitzungen, Hinweis bei schon eingetragener Zahlung, Termine aus WAVES, Zugang zum Hub mit einem
   Code über 100 Prozent. Die Mails gehen einmal raus, ein zweites Mal nur, wenn mailPending nach dem Verschicken stehen bleibt (das Löschen
   scheitert auch beim zweiten Versuch oder die Function bricht davor ab, R2).
   Seit der zweiten Prüfung vom 21.12.2026 (R1 bis R5): Teilnehmer und Doppelkauf entstehen nur, wo noch nichts steht (onlyIfNew), auch wenn
   die Sperre nicht greift, zweiter Versuch beim Löschen der Felder nach den Mails, Meldung überbucht aus der zuletzt gelesenen Zahl,
   Nachholen reihum je Stunde, halb entfernter Platz ohne Mails, dazu Tests gegen die Mutanten der Prüfung.
   Seit der dritten Prüfung vom 21.12.2026 (V1 bis V6): der Vertragsweg legt nur mit onlyIfNew an und zählt unter der Sperre neu (Kauf und
   Vertrag derselben Person, zwei Verträge um den letzten Platz, Prüfung bestätigen während eines Kaufs), Meldung überbucht beim Schließen
   mit der zuletzt gelesenen Zahl, dritter Durchlauf beim Kauf, zweiter Versuch auch nach false, offener Vorbehalt nur mit onlyIfNew, die
   Sperre greift wirklich. Gleichzeitige Aufrufe laufen dabei über Tore im Ersatz für Netlify Blobs (withGates) in fester Reihenfolge, mit
   freier und mit belegter Sperre.
   Seit der vierten Prüfung vom 21.12.2026 (W1 und W3): der Hinweis "so zuletzt vollständig gelesen" genau dann, wenn nach der Zählung, aus
   der die Zahl der Meldung stammt, eine Zählung scheiterte (Zeitgrenze, Fehler, Schließen, Nachzählung), die Sperre wartet 3 Sekunden
   (nicht 2, nicht 4), der Abgleich nach einem Vertrag ohne neuen Platz meldet nichts, ein Vertrag, der in Welle 2 landet, nennt sie in
   Mail, Meldung und Abgleich. test:plaetze läuft mit --test-timeout=120000 (package.json): Node prüft die Grenze für die ganze Datei,
   eine endlose Schleife bricht so nach 2 Minuten ab, statt hängen zu bleiben.
   Ohne Netz: Stripe und Resend sind nachgebaut, gespeichert wird im Arbeitsspeicher (einzelne Tests mit einem Ersatz für Netlify Blobs, der
   Lese- und Schreibfehler vortäuscht), die Uhr der Functions steht auf dem 20.12.2026 (läuft weiter). Erfundene Personen, Schlüssel sind
   Platzhalter. Aufruf: npm run test:plaetze */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import { createHmac, generateKeyPairSync } from "node:crypto";

/* Netlify Blobs: ohne Ersatz kein Blobs-Kontext, lib/store.ts speichert dann im Arbeitsspeicher. withBlobs schaltet für einen Test einen
   Ersatz ein, der wie der echte Dienst jeden Eintrag als JSON ablegt (etag, onlyIfNew, onlyIfMatch) und Lese- oder Schreibfehler vortäuscht. */
const BLOBS = "data:text/javascript," + encodeURIComponent(`export function getStore(o) { const f = globalThis.__testBlobs; if (!f) throw new Error("kein Blobs-Kontext im Test"); return f(typeof o === "string" ? o : o.name); }`);
register("data:text/javascript," + encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  if (spec === "@netlify/blobs") return { url: ${JSON.stringify(BLOBS)}, shortCircuit: true };
  try { return await next(spec, ctx); }
  catch (e) { if ((spec.startsWith("./") || spec.startsWith("../")) && !/\\.[mc]?[jt]sx?$/.test(spec)) return next(spec + ".ts", ctx); throw e; }
}`));
Object.assign(process.env, { ONBOARDING_SECRET: "nur-ein-testgeheimnis-ohne-produktionswert-32", STRIPE_SECRET_KEY: "sk_test_platzhalter_nur_fuer_den_test",
  RESEND_API_KEY: "re_test_platzhalter", STRIPE_WEBHOOK_SECRET: "whsec_platzhalter", MAGICLINE_DRY_RUN: "1", GOOGLE_SA_EMAIL: "test@example.iam.gserviceaccount.com" });
process.env.GOOGLE_SA_KEY = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" });
delete process.env.META_CAPI_TOKEN; delete process.env.MAGICLINE_OPEN_API_KEY;

/* Uhr: Functions ohne festen Zeitpunkt (Webhook, /challenge/coach, Sperren) rechnen mit Date.now. Sie steht auf dem 20.12.2026, 12 Uhr UTC,
   und läuft weiter, so hängen die Tests nicht vom echten Datum ab. clock stellt sie für einen Test um (danach zurück auf BEFORE). */
const BEFORE = Date.parse("2026-12-20T12:00:00Z"), AFTER = Date.parse("2027-01-01T08:00:00Z");
const realNow = Date.now.bind(Date);
const clock = (t) => { const shift = t - realNow(); Date.now = () => realNow() + shift; };
clock(BEFORE);

/* Stripe nachgebaut: zwei Payment Links (GET/POST), Sitzungen für /api/challenge/zugang und den stündlichen Lauf. Je Link: hang antwortet
   nie, bricht aber wie fetch bei Abbruch ab. slowPost: der nächste POST wartet so lange. onGet: wird beim nächsten GET einmal ausgeführt
   (Platz kommt mitten im Abgleich dazu). text: inactive_message des Links (ohne eigenen Text null). Welle 1 startet mit 4 Testkäufen und
   Limit 24, Welle 2 ohne Käufe mit Limit 20. mailFail: Mails, für die es true liefert, lehnt Resend ab (500). pdfHang: das PDF zum Ablauf
   lädt nie, so bleibt eine Function nach dem Speichern des Platzes stehen wie eine abgebrochene. */
const L1 = "plink_1UnkciHMQZbugHGZNQU220fp", L2 = "plink_1UopANHMQZbugHGZ538P3Qas";
const fresh = (w) => ({ active: true, count: w === 2 ? 0 : 4, limit: w === 2 ? 20 : 24, text: null, fail: 0, hang: false, slowPost: 0, onGet: null, getDelay: 0, gets: 0 });
const link = fresh(1), link2 = fresh(2);
let mailHook = null, mailFail = null, pdfHang = false;
const writes = [], writes2 = [], mails = [], sessions = {};
const ok = (d) => new Response(JSON.stringify(d), { status: 200, headers: { "Content-Type": "application/json" } });
const abortable = (signal, ms) => new Promise((res, rej) => {
  const t = ms == null ? null : setTimeout(res, ms);
  signal?.addEventListener("abort", () => { if (t) clearTimeout(t); rej(new DOMException("Abgebrochen", "AbortError")); });
});
const PL = "https://api.stripe.com/v1/payment_links/";
globalThis.fetch = async (url, init = {}) => {
  const u = String(url), method = init.method || "GET";
  if (u.startsWith(PL)) {
    const id = u.slice(PL.length).split("?")[0], L = id === L1 ? link : id === L2 ? link2 : null, W = L === link ? writes : writes2;
    if (!L) return new Response(JSON.stringify({ error: { message: "unbekannter Link" } }), { status: 404 });
    if (L.hang) return abortable(init.signal, null);
    if (L.fail) return new Response(JSON.stringify({ error: { message: "keine <b>Berechtigung</b>" } }), { status: L.fail });
    if (method === "GET") L.gets++;
    if (method === "GET" && L.onGet) { const f = L.onGet; L.onGet = null; await f(); }
    if (method === "GET" && L.getDelay) await abortable(init.signal, L.getDelay);
    if (method === "POST") {
      if (L.slowPost) { const ms = L.slowPost; L.slowPost = 0; await abortable(init.signal, ms); }
      const p = new URLSearchParams(String(init.body || ""));
      W.push(Object.fromEntries(p));
      if (p.has("active")) L.active = p.get("active") === "true";
      if (p.has("restrictions[completed_sessions][limit]")) L.limit = Number(p.get("restrictions[completed_sessions][limit]"));
      if (p.has("inactive_message")) L.text = p.get("inactive_message");
    }
    return ok({ id, active: L.active, inactive_message: L.text, restrictions: { completed_sessions: { count: L.count, limit: L.limit } } });
  }
  if (u.startsWith("https://api.stripe.com/v1/checkout/sessions/")) { const id = u.split("/").pop().split("?")[0]; return sessions[id] ? ok(sessions[id]) : new Response("{}", { status: 404 }); }
  if (u === "https://api.resend.com/emails") { const m = JSON.parse(init.body); if (mailFail && mailFail(m)) return new Response("{}", { status: 500 }); mails.push(m); if (mailHook) { const h = mailHook; await h(m); } return new Response("{}", { status: 200 }); }
  if (u.startsWith("https://skill-studios.com/docs/")) return pdfHang ? new Promise(() => {}) : new Response("", { status: 404 });
  throw new Error("Netz im Test gesperrt: " + method + " " + u);
};

const F = "../netlify/functions/";
const seats = await import(F + "lib/challenge-seats.ts");
const enrol = await import(F + "lib/challenge-enrol.ts");
const store = await import(F + "lib/store.ts");
const acc = await import(F + "lib/challenge.ts");
const plan = await import(F + "lib/challenge-plan.ts");
const { CHALLENGE, WAVES } = await import("../src/config/challenge.ts");
const coachMod = await import(F + "challenge-coach.mts");
const coach = coachMod.default;
const erinnerung = await import(F + "challenge-erinnerung.mts");
const plaetze = await import(F + "challenge-plaetze.mts");
const webhook = (await import(F + "stripe-webhook.mts")).default;
const profil = (await import(F + "challenge-profil.mts")).default;
const zugang = (await import(F + "challenge-zugang.mts")).default;
const book = (await import(F + "onboarding-book.mts")).default;
const slots = (await import(F + "onboarding-slots.mts")).default;
const schluss = await import(F + "challenge-schluss.mts");
const purchase = await import(F + "lib/challenge-purchase.ts");
const offer = await import("../src/config/challengeOffer.ts");

const reset = async (o = {}, o2 = {}) => {
  for (const b of await store.listChallengeBuyers()) await store.deleteChallengeBuyer(b.email);
  for (const h of await store.listChallengeHolds()) await store.deleteChallengeHold(h.hid);
  Object.assign(link, fresh(1), o); Object.assign(link2, fresh(2), o2);
  writes.length = 0; writes2.length = 0; mails.length = 0; mailHook = null; mailFail = null; pdfHang = false;
};
const fill = async (n, prefix = "kauf", wave = 1) => { for (let i = 0; i < n; i++) await store.saveChallengeBuyer({ email: `${prefix}${i}@example.com`, name: `Person ${prefix} ${i}`, sessionId: "cs_test_" + prefix + i, paidAt: new Date().toISOString(), ...(wave === 2 ? { wave: 2 } : {}) }); };
const hold = (id, kind = "doppelkauf", wave = 1) => store.saveChallengeHold({ sessionId: id, kind, name: "Vera Vorbehalt", at: new Date().toISOString(), ...(wave === 2 ? { wave: 2 } : {}) });
const subjects = () => mails.map(m => m.subject);
const tag = (w) => `Six Week Challenge, Start ${w === 2 ? "16.01." : "02.01."}`;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const fmt = (t) => new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", dateStyle: "short", timeStyle: "medium" }).format(t);
const coachPost = async (body) => { const r = await coach(new Request("https://skill-studios.com/api/challenge/coach", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })); return { status: r.status, j: await r.json() }; };
/* id: Kennung des Ereignisses, gleich bei einer erneuten Lieferung desselben Ereignisses durch Stripe */
const signed = async (type, object, id = "evt_" + Math.random().toString(36).slice(2)) => {
  const payload = JSON.stringify({ id, type, data: { object } });
  const ts = Math.floor(Date.now() / 1000), sig = createHmac("sha256", "whsec_platzhalter").update(`${ts}.${payload}`).digest("hex");
  const r = await webhook(new Request("https://skill-studios.com/api/stripe/webhook", { method: "POST", headers: { "stripe-signature": `t=${ts},v1=${sig}` }, body: payload }));
  return r.json();
};
/* Ersatz für Netlify Blobs (siehe BLOBS oben): je Store eine Map mit JSON und etag. fail.read und fail.write (name, key) täuschen Fehler vor. */
const fakeBlobs = () => {
  const stores = new Map(), fail = { read: null, write: null }; let n = 0;
  const open = (name) => {
    const m = stores.get(name) || new Map(); stores.set(name, m);
    const read = (v, o) => (o && o.type === "json") ? JSON.parse(v.data) : v.data;
    const check = (key) => { if (fail.read && fail.read(name, key)) throw new Error("Lesefehler im Speicher"); };
    const put = (key, data, o) => {
      if (fail.write && fail.write(name, key)) throw new Error("Speicher antwortet 500");
      const cur = m.get(key);
      if (o && o.onlyIfNew && cur !== undefined) return { modified: false };
      if (o && o.onlyIfMatch && (!cur || cur.etag !== o.onlyIfMatch)) return { modified: false };
      const etag = "e" + (++n); m.set(key, { data, etag }); return { modified: true, etag };
    };
    return {
      async get(key, o) { check(key); const v = m.get(key); return v === undefined ? null : read(v, o); },
      async getWithMetadata(key, o) { check(key); const v = m.get(key); return v === undefined ? null : { data: read(v, o), etag: v.etag, metadata: {} }; },
      async setJSON(key, value, o) { return put(key, JSON.stringify(value), o); },
      async set(key, value, o) { return put(key, String(value), o); },
      async list(o) { const pre = (o && o.prefix) || ""; return { blobs: [...m.keys()].filter(k => k.startsWith(pre)).map(key => ({ key, etag: m.get(key).etag })), directories: [] }; },
      async delete(key) { m.delete(key); },
    };
  };
  return { open, fail };
};
/** fn mit dem Ersatz für Netlify Blobs (leer), danach wieder ohne */
const withBlobs = async (fn) => { const b = fakeBlobs(); globalThis.__testBlobs = b.open; try { return await fn(b); } finally { delete globalThis.__testBlobs; } };
/** Wie withBlobs, jede Anfrage an den Speicher dauert ms (wie über das Netz), so verschränken sich gleichzeitige Aufrufe */
const withSlowBlobs = async (ms, fn) => {
  const b = fakeBlobs(), wait = () => new Promise(r => setTimeout(r, ms));
  globalThis.__testBlobs = (name) => { const st = b.open(name); return {
    async get(k, o) { await wait(); return st.get(k, o); }, async getWithMetadata(k, o) { await wait(); return st.getWithMetadata(k, o); },
    async setJSON(k, v, o) { await wait(); return st.setJSON(k, v, o); }, async set(k, v, o) { await wait(); return st.set(k, v, o); },
    async list(o) { await wait(); return st.list(o); }, async delete(k) { await wait(); return st.delete(k); } }; };
  try { return await fn(b); } finally { delete globalThis.__testBlobs; }
};
const session = (id, email, name, paid = true, wave = 1) => ({ id, object: "checkout.session", mode: "payment", payment_link: wave === 2 ? L2 : L1, metadata: { campaign: "six_week_2027" },
  payment_status: paid ? "paid" : "unpaid", amount_total: 29000, created: Math.floor(Date.now() / 1000), payment_intent: "pi_test_" + id, customer_details: { email, name, phone: "+49 170 0000000" } });

test("Regeln rein: Limit = Käufe bei Stripe plus freie Plätze, bei 20 und nach dem Anmeldeschluss schließen, geschlossen bleibt geschlossen", () => {
  const end = WAVES[0].signupEnd;
  const p = o => seats.seatPlan({ active: true, count: 4, limit: 24, taken: 0, seats: 20, now: BEFORE, end, ...o });
  assert.deepEqual(p({}), { action: "none", why: "20 Plätze frei, Limit stimmt" }, "4 Testkäufe ohne Eintrag in der Liste: 24 ist richtig");
  assert.deepEqual(p({ taken: 2 }), { action: "limit", limit: 22, why: "18 Plätze frei" });
  assert.deepEqual(p({ taken: 5, count: 7, limit: 24 }), { action: "limit", limit: 22, why: "15 Plätze frei" }, "3 echte Käufe und 2 Vertragsplätze");
  assert.equal(p({ taken: 19 }).limit, 5, "ein Platz frei: Stripe darf genau einen Kauf mehr");
  assert.equal(p({ taken: 20 }).action, "close"); assert.equal(p({ taken: 23 }).action, "close", "überbucht: sofort schließen");
  assert.deepEqual(p({ now: end + 1 }), { action: "close", why: "Anmeldeschluss vorbei" });
  assert.equal(p({ now: end }).action, "none", "bis 31.12. 24 Uhr offen");
  assert.deepEqual(p({ active: false, taken: 3 }), { action: "none", why: "Link ist geschlossen" }, "nie von selbst wieder öffnen");
  assert.equal(p({ limit: null, taken: 2 }).limit, 22, "Link ohne Limit bekommt eines");
});

test("Gleiche Zahlen wie Seite und Vertragsweg: 20 Plätze je Welle, Anmeldeschluss je Welle 24 Uhr Berliner Zeit, eigener Link je Welle, Texte der Links", () => {
  assert.equal(seats.SEATS, 20); assert.equal(seats.SEATS, CHALLENGE.seats); assert.equal(seats.SEATS, enrol.SEATS);
  assert.deepEqual(WAVES.map(w => w.id), [1, 2]);
  assert.deepEqual(WAVES.map(w => fmt(w.signupEnd)), ["31.12.26, 23:59:59", "14.01.27, 23:59:59"]);
  assert.equal(seats.SIGNUP_END, WAVES[1].signupEnd); assert.equal(seats.SIGNUP_END, enrol.CONTRACT_OFFER_END);
  assert.equal(fmt(enrol.COACH_ADD_END), "16.01.27, 23:59:59", "im Studio eintragen bis zum letzten Start");
  assert.deepEqual(WAVES.map(w => fmt(enrol.waveStartEnd(w))), ["02.01.27, 23:59:59", "16.01.27, 23:59:59"]);
  assert.deepEqual([acc.CHALLENGE_LINK, acc.CHALLENGE_LINK_2], [L1, L2]); assert.deepEqual(seats.WAVE_LINKS, { 1: L1, 2: L2 });
  assert.equal(seats.SYNC_UNTIL - seats.SIGNUP_END, 3 * 86400000); assert.equal(seats.SYNC_BUDGET_MS, 3000);
  assert.equal(fmt(plaetze.HOLD_UNTIL), "27.02.27, 23:59:59", "offene Zahlungen bis zur letzten Siegerehrung");
  /* Neutral, auch nach jedem späteren Anmeldeschluss wahr (Prüfung 20.12.2026) */
  assert.equal(seats.closedMessage(WAVES[0]), "Die Anmeldung für den Start am 02.01. ist beendet. Ob ein späterer Start frei ist, siehst du auf skill-studios.com/challenge.");
  assert.equal(seats.closedMessage(WAVES[1]), "Die Anmeldung zur Six Week Challenge ist beendet.");
  assert.equal(seats.fullMessage(WAVES[0]), "Die Plätze für den Start am 02.01. sind vergeben. Ob ein späterer Start frei ist, siehst du auf skill-studios.com/challenge.");
  assert.equal(seats.fullMessage(WAVES[1]), "", "letzte Welle voll: Text aus Stripe bleibt");
  for (const t of [seats.closedMessage(WAVES[0]), seats.closedMessage(WAVES[1]), seats.fullMessage(WAVES[0])]) assert.ok(!/[:\u2013\u2014]| - /.test(t), "nur Punkt und Komma: " + t);
});

test("Abgleich Welle 1: setzt das Limit nach der Teilnehmerliste, schließt bei 20 mit Verweis auf den nächsten Start, lässt einen geschlossenen Link zu", async () => {
  await reset(); await fill(2);
  let r = await seats.syncSeats("Test", BEFORE);
  assert.deepEqual([r.ok, r.action, r.taken], [true, "limit", 2]);
  assert.deepEqual(r.waves.map(x => [x.wave, x.action, x.taken, x.limit]), [[1, "limit", 2, 22], [2, "none", 0, undefined]]);
  assert.deepEqual(writes, [{ "restrictions[completed_sessions][limit]": "22", inactive_message: seats.fullMessage(WAVES[0]) }], "das neue Limit trägt den Text für volle Plätze mit");
  assert.deepEqual(writes2, [], "Welle 2 stimmt schon, kein Schreiben");
  r = await seats.syncSeats("Test", BEFORE);
  assert.equal(r.action, "none", "zweiter Lauf ändert nichts"); assert.equal(writes.length, 1);
  await fill(18, "voll");
  r = await seats.syncSeats("Test", BEFORE);
  assert.deepEqual([r.action, r.taken, link.active, link2.active], ["close", 20, false, true], "Welle 2 bleibt offen");
  assert.deepEqual(writes.at(-1), { active: "false", inactive_message: seats.fullMessage(WAVES[0]) }, "Welle 1 voll: der Link verweist auf den nächsten Start");
  assert.deepEqual(subjects(), [`${tag(1)}: Stripe-Link geschlossen`]); assert.match(mails[0].html, /Grund: alle 20 Plätze vergeben/);
  assert.match(mails[0].html, /Welle 1 \(02\.01\. bis 12\.02\.2027\): 20 von 20 Plätzen belegt/);
  assert.ok(!JSON.stringify(mails[0]).includes("@example.com"), "keine Adressen der Teilnehmer in der Meldung");
  await store.deleteChallengeBuyer("voll0@example.com");
  r = await seats.syncSeats("Test", BEFORE);
  assert.deepEqual([r.action, link.active, writes.length], ["none", false, 2], "Platz frei, aber der Server öffnet den Link nicht von selbst und schreibt nichts");
});

test("Abgleich Welle 2: eigener Link und eigene 20 Plätze, Welle 1 bleibt unberührt, voll behält der letzte Link den Text aus Stripe", async () => {
  await reset(); await fill(3, "zwei", 2); await hold("cs_test_w2_offen", "offen", 2);
  assert.deepEqual(await store.countChallengeSeatsByWave(), { 1: 0, 2: 4, unknown: 0 }, "Teilnehmer und Vorbehalt zählen in ihrer Welle");
  let r = await seats.syncSeats("Kauf über Stripe", BEFORE, { added: true, wave: 2 });
  assert.deepEqual([r.ok, r.action, r.taken, r.limit], [true, "limit", 4, 16], "Zahlen der Welle aus opt.wave");
  assert.deepEqual(writes2, [{ "restrictions[completed_sessions][limit]": "16" }], "letzte Welle: Limit ohne Text");
  assert.deepEqual(writes, [{ inactive_message: seats.fullMessage(WAVES[0]) }], "Welle 1: Limit stimmt, nur der Text für volle Plätze wird nachgetragen");
  await fill(16, "zweivoll", 2);
  r = await seats.syncSeats("Kauf über Stripe", BEFORE, { added: true, wave: 2 });
  assert.deepEqual([r.action, r.taken, link2.active, link.active], ["close", 20, false, true]);
  assert.deepEqual(writes2.at(-1), { active: "false" }, "letzte Welle voll: kein eigener Text");
  assert.deepEqual(subjects(), [`${tag(2)}: Stripe-Link geschlossen`], "eine Meldung, mit dem Start der Welle im Betreff");
  assert.match(mails[0].html, /Welle 2 \(16\.01\. bis 26\.02\.2027\): 20 von 20 Plätzen belegt/);
});

test("Anmeldeschluss je Welle: nach dem 31.12. schließt Welle 1 mit Verweis auf den nächsten Start, nach dem 14.01. Welle 2 mit dem Schlusstext", async () => {
  await reset(); await fill(3);
  let r = await seats.syncSeats("stündlicher Abgleich", AFTER, { quiet: true });
  assert.deepEqual([r.action, r.why, link.active, link2.active], ["close", "Anmeldeschluss vorbei", false, true]);
  assert.deepEqual(writes, [{ active: "false", inactive_message: seats.closedMessage(WAVES[0]) }]); assert.deepEqual(writes2, []);
  assert.equal(mails.length, 1); assert.equal(mails[0].subject, `${tag(1)}: Stripe-Link geschlossen`); assert.match(mails[0].html, /Grund: Anmeldeschluss vorbei/);
  r = await seats.syncSeats("stündlicher Abgleich", Date.parse("2027-01-15T08:00:00Z"), { quiet: true });
  assert.deepEqual([link.active, link2.active, writes.length], [false, false, 1], "der geschlossene Link der Welle 1 bleibt unberührt");
  assert.deepEqual(writes2, [{ active: "false", inactive_message: "Die Anmeldung zur Six Week Challenge ist beendet." }]);
  assert.equal(mails[1].subject, `${tag(2)}: Stripe-Link geschlossen`);
});

test("Meldungen: voll auch dann, wenn Stripe am Limit selbst geschlossen hat, überbucht ab 21, sonst still", async () => {
  await reset({ active: false, count: 24, limit: 24 }); await fill(19);
  let r = await seats.syncSeats("Kauf über Stripe", BEFORE, { added: true });
  assert.deepEqual([r.action, mails.length, writes.length], ["none", 0, 0], "19 von 20: keine Meldung, geschlossener Link bleibt unberührt");
  await fill(1, "letzter");
  r = await seats.syncSeats("Kauf über Stripe", BEFORE, { added: true });
  assert.deepEqual([r.action, r.taken, writes.length], ["none", 20, 0]);
  assert.deepEqual(subjects(), [`${tag(1)}: alle 20 Plätze vergeben`]);
  assert.match(mails[0].html, /Der Stripe-Link dieser Welle ist geschlossen\./); assert.match(mails[0].html, /Anlass: Kauf über Stripe\./);
  await seats.syncSeats("stündlicher Abgleich", BEFORE, { quiet: true });
  assert.equal(mails.length, 1, "der stündliche Lauf meldet voll nicht jede Stunde neu");
  await fill(1, "zuviel");
  await seats.syncSeats("Kauf über Stripe", BEFORE, { added: true });
  assert.equal(mails[1].subject, `${tag(1)}: überbucht, 21 von 20 Plätzen`); assert.match(mails[1].html, /Zusatzplatz gebt, in die andere Welle verschiebt oder erstattet/);
  await reset(); await fill(21);
  await seats.syncSeats("Kauf über Stripe", BEFORE, { added: true });
  assert.deepEqual([link.active, mails.length], [false, 1], "offener Link und überbucht: schließen, eine Meldung");
  assert.match(mails[0].subject, /Start 02\.01\.: überbucht, 21 von 20/); assert.match(mails[0].html, /Der Server hat den Stripe-Link dieser Welle geschlossen/);
});

test("Vorbehaltene Plätze zählen in ihrer Welle: 18 Teilnehmer und 2 Vorbehalte schließen den Link, Freigeben gibt Stripe den Platz zurück", async () => {
  await reset(); await fill(18); await hold("cs_test_doppel_a"); await hold("cs_test_offen_b", "offen");
  assert.equal(await store.countChallengeSeats(), 20); assert.deepEqual(await store.countChallengeSeatsByWave(), { 1: 20, 2: 0, unknown: 0 });
  let r = await seats.syncSeats("Test", BEFORE);
  assert.deepEqual([r.action, r.taken], ["close", 20]);
  link.active = true; // das Team öffnet den Link in Stripe von Hand
  const h = (await store.listChallengeHolds()).find(x => x.kind === "offen");
  await store.deleteChallengeHold(h.hid);
  r = await seats.syncSeats("Test", BEFORE, { wave: 1 });
  assert.deepEqual([r.action, r.limit], ["limit", 5], "ein Platz frei: Stripe darf genau einen mehr");
  assert.ok(!h.hid.includes("cs_test"), "Kennung gehasht, keine Stripe-Sitzung in der Liste");
  await hold("cs_test_w2_doppel", "doppelkauf", 2);
  assert.deepEqual(await store.countChallengeSeatsByWave(), { 1: 19, 2: 1, unknown: 0 });
  r = await seats.syncSeats("Test", BEFORE, { wave: 2 });
  assert.deepEqual([r.action, r.limit, link.limit], ["limit", 19, 5], "der Vorbehalt der Welle 2 bremst nur ihren Link");
});

test("Ein Abgleich zugleich: ein langsamer Lauf überschreibt nie ein neueres Limit, ein Platz mitten im Lauf wird nachgerechnet", async () => {
  await reset(); await fill(17);
  link.slowPost = 300;
  const a = seats.syncSeats("Lauf A", BEFORE);
  await sleep(50); await fill(1, "neu");
  const b = seats.syncSeats("Lauf B", BEFORE);
  const [ra, rb] = await Promise.all([a, b]);
  assert.equal(ra.ok, true); assert.equal(rb.ok, true);
  assert.equal(link.limit, 4 + 2, "18 belegt: Stripe darf noch 2 verkaufen");
  await reset(); await fill(10);
  link.onGet = () => fill(1, "mitten");
  const r = await seats.syncSeats("Test", BEFORE);
  assert.equal(r.taken, 11); assert.equal(link.limit, 4 + 9, "zweite Runde mit dem Platz, der während des Abgleichs kam");
});

test("Zeitgrenze: hängt Stripe, kommt der Abgleich zurück, schreibt danach nichts mehr, gibt die Sperre frei, meldet nur bei voll", async () => {
  await reset({ hang: true }); await fill(2);
  const t0 = Date.now();
  const r = await seats.syncSeats("Platz über Mitgliedschaft online", BEFORE, { added: true, budgetMs: 50 });
  assert.ok(Date.now() - t0 < 1500, "kehrt zurück, obwohl Stripe nie antwortet");
  assert.deepEqual([r.ok, r.action], [false, "error"]); assert.match(r.why, /Zeitgrenze 50 ms/);
  link.hang = false; await sleep(250);
  assert.deepEqual([writes.length, writes2.length, mails.length], [0, 0, 0], "kein spätes Schreiben, keine Meldung bei freien Plätzen");
  assert.equal((await seats.syncSeats("Test", BEFORE)).action, "limit", "Sperre ist frei, der nächste Abgleich läuft sofort");
  await reset({ hang: true }); await fill(20);
  await seats.syncSeats("Kauf über Stripe", BEFORE, { added: true, budgetMs: 50 });
  assert.deepEqual(subjects(), [`${tag(1)}: alle 20 Plätze vergeben`], "voll weiß der Speicher auch ohne Stripe");
  assert.match(mails[0].html, /nicht rechtzeitig geantwortet/);
  link.hang = false; await sleep(250);
  assert.equal(mails.length, 1, "keine zweite Meldung aus dem abgebrochenen Lauf");
});

test("Fehler: hält nichts auf, Meldung escaped mit beiden Wellen, stündlich nur ins Log, bei voll die Meldung voll statt der allgemeinen", async () => {
  await reset({ fail: 403 }); await fill(1); await fill(2, "zwei", 2);
  let r = await seats.syncSeats("Kauf über Stripe", BEFORE);
  assert.deepEqual([r.ok, r.action], [false, "error"]); assert.match(r.why, /Stripe 403 keine <b>Berechtigung<\/b>/);
  assert.deepEqual(subjects(), ["Six Week Challenge: Plätze im Stripe-Link nicht abgeglichen"]); assert.match(mails[0].html, /Limit prüfen/);
  assert.match(mails[0].html, /Welle 1 \(Start 02\.01\.\): 1 von 20 Plätzen belegt\. Welle 2 \(Start 16\.01\.\): 2 von 20 Plätzen belegt\./);
  assert.match(mails[0].html, /keine &lt;b&gt;Berechtigung&lt;\/b&gt;/, "Text von Stripe kommt escaped in die Mail");
  r = await seats.syncSeats("stündlicher Abgleich", BEFORE, { quiet: true });
  assert.equal(r.ok, false); assert.equal(mails.length, 1, "stündlich keine Meldung");
  await reset({}, { fail: 500 }); await fill(20, "zwei", 2);
  await seats.syncSeats("Kauf über Stripe", BEFORE, { added: true, wave: 2 });
  assert.deepEqual(subjects(), [`${tag(2)}: alle 20 Plätze vergeben`], "Fehler am Link der Welle 2, Welle 2 voll"); assert.match(mails[0].html, /Abgleich mit Stripe ist fehlgeschlagen/);
});

test("Vertragsweg: erste offene Welle mit freiem Platz, senkt deren Limit sofort, zählt Vorbehalte mit, beide voll heißt kein Platz und kein Schreiben", async () => {
  await reset(); await fill(2);
  let r = await enrol.enrolByContract({ name: "Vera Vertrag", email: "vera.vertrag@example.com", tariff: "SKILL 12 Monate", source: "studio" }, BEFORE);
  assert.deepEqual([r.status, r.taken, r.wave], ["added", 3, 1]);
  assert.equal(link.limit, 4 + 17, "Stripe darf in Welle 1 nur noch 17 verkaufen"); assert.deepEqual(writes2, []);
  assert.ok(mails.some(m => /Welle 1 \(02\.01\. bis 12\.02\.2027\), Platz 3 von 20/.test(m.html)), "Meldung nennt Welle und Platz");
  await fill(16, "fast"); await hold("cs_test_vorbehalt_x");
  mails.length = 0;
  r = await enrol.enrolByContract({ name: "Zoe Zwei", email: "zoe@example.com", tariff: "SKILL 12 Monate", source: "studio" }, BEFORE);
  assert.deepEqual([r.status, r.taken, r.wave], ["added", 1, 2], "19 Teilnehmer und 1 Vorbehalt füllen Welle 1, der Platz liegt in Welle 2");
  assert.equal((await store.getChallengeBuyer("zoe@example.com")).wave, 2); assert.equal(link2.limit, 0 + 19);
  assert.ok(mails.some(m => m.subject === "Du bist dabei: Six Week Challenge bei SKILL CGN" && /Zeitraum: 16\.01\. bis 26\.02\.2027/.test(m.html)), "Bestätigung mit den Terminen der Welle 2");
  await fill(19, "zwei", 2);
  const n = writes.length + writes2.length;
  r = await enrol.enrolByContract({ name: "Xaver Zuviel", email: "xaver@example.com", tariff: "SKILL 12 Monate", source: "studio" }, BEFORE);
  assert.equal(r.status, "full", "beide Wellen voll");
  assert.equal(writes.length + writes2.length, n, "ohne neuen Platz kein Abgleich nötig");
});

test("Bremse gegen vorgetäuschte SEPA-Abschlüsse: höchstens 2 je Anschluss und 4 je Stunde, darüber zur Prüfung, Karte und Studio ohne Bremse", async () => {
  await reset();
  const go = (i, client, o = {}) => enrol.enrolByContract({ name: `Online ${i}`, email: `online${i}@example.com`, tariff: "SKILL 12 Monate", source: "online", contractId: "12345" + i, client, ...o }, BEFORE);
  assert.equal((await go(1, "anschluss-a")).status, "added");
  assert.equal((await go(2, "anschluss-a")).status, "added");
  assert.equal((await go(3, "anschluss-a")).status, "held", "höchstens 2 je Anschluss und Stunde");
  assert.equal((await go(4, "anschluss-b")).status, "added");
  assert.equal((await go(5, "anschluss-c")).status, "added");
  assert.ok(mails.some(m => /Vertrag 123451/.test(m.html) && /in Magicline prüfen/.test(m.html)), "Vertragsnummer zum Nachprüfen in der Meldung");
  mails.length = 0;
  const r = await go(6, "anschluss-d");
  assert.equal(r.status, "held", "höchstens 4 je Stunde insgesamt"); assert.equal(await store.getChallengeBuyer("online6@example.com"), null, "kein Teilnehmer ohne Prüfung");
  assert.deepEqual(subjects(), ["Six Week Challenge: Platz über Online-Vertrag zur Prüfung"]); assert.match(mails[0].html, /Vertrag 123456/); assert.match(mails[0].html, /Der Platz ist vorbehalten/);
  assert.match(mails[0].html, /Das geht bis zum Start am 02\.01\./, "bestätigen bis zum Start seiner Welle");
  assert.deepEqual((await store.listChallengeHolds()).map(h => [h.kind, h.wave || 1]), [["pruefung", 1], ["pruefung", 1]], "beide zur Prüfung sind in Welle 1 vorbehalten und zählen");
  assert.equal(await store.countChallengeSeats(), 6);
  assert.equal((await go(7, "anschluss-e", { verified: true })).status, "added", "Karte: der Server hat den Vertrag selbst angelegt");
  assert.equal((await enrol.enrolByContract({ name: "Studio Acht", email: "studio8@example.com", tariff: "GYM 12 Monate", source: "studio" }, BEFORE)).status, "added");
  assert.deepEqual([enrol.ONLINE_PER_HOUR, enrol.ONLINE_PER_CLIENT, enrol.MAX_REVIEW_HOLDS], [4, 2, 3]);
});

test("Prüfung: höchstens 3 Plätze vorbehalten, das Team bestätigt bis zum Start der Welle, Eintragen im Studio nach dem 31.12. in Welle 2", async () => {
  await reset(); // die Bremse je Stunde ist aus dem Test davor noch ausgeschöpft
  const go = (i) => enrol.enrolByContract({ name: `Pruef ${i}`, email: `pruef${i}@example.com`, tariff: "SKILL 12 Monate", source: "online", contractId: "777" + i, client: "anschluss-p" + i }, BEFORE);
  for (let i = 1; i <= 3; i++) assert.equal((await go(i)).status, "held");
  assert.equal(await store.countChallengeSeats(), 3, "vorbehalten, zählen zu den 20");
  mails.length = 0;
  assert.equal((await go(4)).status, "held");
  assert.equal((await store.listChallengeHolds()).length, 3, "Obergrenze: der vierte wird nicht vorbehalten");
  assert.match(mails[0].html, /dieser ist nicht vorbehalten/);
  const t = plan.coachAccess.token();
  const l = await coachPost({ t, action: "list" });
  assert.ok(!JSON.stringify(l.j).includes("@") && !JSON.stringify(l.j).includes("777"), "keine Adressen und Vertragsnummern in der Liste");
  assert.deepEqual(l.j.holds.map(h => h.wave), [1, 1, 1]); assert.deepEqual(l.j.taken, { 1: 3, 2: 0 });
  const hid = (n) => l.j.holds.find(h => h.name === n).hid;
  const c = await enrol.confirmReviewHold(hid("Pruef 1"), Date.parse("2027-01-01T10:00:00Z"));
  assert.deepEqual([c.status, c.wave], ["added", 1], "nach dem Anmeldeschluss, vor dem Start: in die vorbehaltene Welle"); assert.ok(await store.getChallengeBuyer("pruef1@example.com"));
  assert.equal(await store.countChallengeSeats(), 3, "der Vorbehalt wurde Teilnehmer, zählt einmal");
  assert.ok(subjects().includes("Du bist dabei: Six Week Challenge bei SKILL CGN"));
  assert.deepEqual(await enrol.confirmReviewHold(hid("Pruef 2"), Date.parse("2027-01-03T10:00:00Z")), { status: "closed", mailed: false, taken: 0, wave: 1 }, "Welle 1 läuft schon");
  const r = await coachPost({ t, action: "confirm", hid: hid("Pruef 3") });
  assert.equal(r.status, 200); assert.ok(await store.getChallengeBuyer("pruef3@example.com"));
  const studio = (n, at) => enrol.enrolByContract({ name: `Studio ${n}`, email: `studio.${n}@example.com`, tariff: "GYM 12 Monate", source: "studio" }, Date.parse(at));
  assert.deepEqual(await studio("a", "2027-01-01T12:00:00Z").then(x => [x.status, x.wave]), ["added", 2], "nach dem 31.12. in Welle 2");
  assert.deepEqual(await studio("b", "2027-01-15T12:00:00Z").then(x => [x.status, x.wave]), ["added", 2], "nach dem letzten Anmeldeschluss bis zum letzten Start in die letzte Welle");
  assert.equal((await studio("c", "2027-01-17T12:00:00Z")).status, "closed");
  const online = (n, at) => enrol.enrolByContract({ name: `Online ${n}`, email: `online.${n}@example.com`, tariff: "SKILL 12 Monate", source: "online", verified: true }, Date.parse(at));
  assert.deepEqual(await online("a", "2027-01-01T12:00:00Z").then(x => [x.status, x.wave]), ["added", 2]);
  assert.equal((await online("b", "2027-01-15T12:00:00Z")).status, "closed", "online nur bis 14.01.");
});

test("Webhook: neuer Kauf ist ein Teilnehmer seiner Welle, weiterer Kauf mit derselben E-Mail ein vorbehaltener Platz mit Meldung", async () => {
  await reset(); link.count = 4;
  let j = await signed("checkout.session.completed", session("cs_test_kauf_eins", "kai.kauf@example.com", "Kai Kauf"));
  assert.ok(j.challenge); assert.ok(await store.getChallengeBuyer("kai.kauf@example.com"));
  assert.ok(subjects().includes("Du bist dabei: Six Week Challenge bei SKILL CGN"));
  assert.equal(link.limit, 4 + 19); assert.deepEqual(writes2, [], "Welle 2 unberührt");
  link.count = 5; mails.length = 0;
  j = await signed("checkout.session.completed", session("cs_test_kauf_zwei", "kai.kauf@example.com", "Kai Kauf"));
  assert.deepEqual((await store.listChallengeHolds()).map(h => h.kind), ["doppelkauf"]);
  assert.ok(subjects().includes("Six Week Challenge: weiterer Kauf mit derselben E-Mail"));
  assert.equal(await store.countChallengeSeats(), 2);
  assert.equal(link.limit, 5 + 18, "der zweite Kauf belegt einen Platz, Stripe verkauft ihn nicht noch einmal");
  link2.count = 3; mails.length = 0;
  j = await signed("checkout.session.completed", session("cs_test_kauf_w2", "wanda@example.com", "Wanda Welle", true, 2));
  assert.ok(j.challenge); assert.equal((await store.getChallengeBuyer("wanda@example.com")).wave, 2, "Welle aus dem Zahlungslink");
  assert.deepEqual(await store.countChallengeSeatsByWave(), { 1: 2, 2: 1, unknown: 0 });
  assert.deepEqual([link2.limit, link.limit], [3 + 19, 5 + 18], "nur der Link der Welle 2 folgt");
  const conf = mails.find(m => m.subject === "Du bist dabei: Six Week Challenge bei SKILL CGN");
  assert.match(conf.html, /Zeitraum: 16\.01\. bis 26\.02\.2027/);
  assert.ok(mails.some(m => m.subject === "Six Week Challenge: neuer Platz bezahlt" && /Welle 2: 16\.01\. bis 26\.02\.2027/.test(m.html)));
  link2.count = 4;
  await signed("checkout.session.completed", session("cs_test_kauf_w2b", "kai.kauf@example.com", "Kai Kauf", true, 2));
  assert.deepEqual((await store.listChallengeHolds()).map(h => [h.kind, h.wave || 1]).sort(), [["doppelkauf", 1], ["doppelkauf", 2]]);
  assert.deepEqual(await store.countChallengeSeatsByWave(), { 1: 2, 2: 2, unknown: 0 }); assert.equal(link2.limit, 4 + 18);
});

test("Webhook: offene Zahlung (SEPA) wird vorbehalten statt verworfen, später bezahlt ein Teilnehmer, fehlgeschlagen wieder frei", async () => {
  await reset(); link.count = 6;
  let j = await signed("checkout.session.completed", session("cs_test_sepa_eins", "sara.sepa@example.com", "Sara Sepa", false));
  assert.ok(j.challengePending);
  assert.deepEqual((await store.listChallengeHolds()).map(h => h.kind), ["offen"]);
  assert.equal(await store.getChallengeBuyer("sara.sepa@example.com"), null, "noch kein Teilnehmer");
  assert.ok(subjects().includes("Six Week Challenge: Zahlung noch offen, Platz vorbehalten"));
  assert.ok(!subjects().includes("Du bist dabei: Six Week Challenge bei SKILL CGN"), "keine Bestätigung vor der Zahlung");
  assert.equal(link.limit, 6 + 19);
  mails.length = 0;
  j = await signed("checkout.session.async_payment_succeeded", session("cs_test_sepa_eins", "sara.sepa@example.com", "Sara Sepa"));
  assert.ok(j.challenge); assert.ok(await store.getChallengeBuyer("sara.sepa@example.com"));
  assert.deepEqual(await store.listChallengeHolds(), [], "Vorbehalt ist jetzt der Teilnehmer");
  assert.ok(subjects().includes("Du bist dabei: Six Week Challenge bei SKILL CGN"));
  assert.equal(await store.countChallengeSeats(), 1);
  link.count = 7;
  await signed("checkout.session.completed", session("cs_test_sepa_zwei", "olaf.offen@example.com", "Olaf Offen", false));
  assert.equal(await store.countChallengeSeats(), 2); mails.length = 0;
  j = await signed("checkout.session.async_payment_failed", session("cs_test_sepa_zwei", "olaf.offen@example.com", "Olaf Offen", false));
  assert.equal(j.challengeFailed.released, true); assert.equal(await store.countChallengeSeats(), 1);
  assert.ok(subjects().includes("Six Week Challenge: Zahlung fehlgeschlagen"));
  assert.equal(link.limit, 7 + 19);
  link2.count = 1;
  await signed("checkout.session.completed", session("cs_test_sepa_w2", "paula@example.com", "Paula Zwei", false, 2));
  assert.deepEqual((await store.listChallengeHolds()).map(h => [h.kind, h.wave]), [["offen", 2]], "offene Zahlung der Welle 2 hält dort den Platz");
  assert.equal(link2.limit, 1 + 19);
});

test("/challenge/coach Teilnehmer entfernen: nur mit Zugang, löscht alles der Person und nur das, sperrt den alten Link, nennt den Startscan", async () => {
  await reset();
  const email = "tina.test@example.com", other = "otto.other@example.com";
  const now = new Date().toISOString(), soon = new Date(Date.now() + 3 * 86400000);
  for (const [e, n] of [[email, "Tina Test"], [other, "Otto Other"]]) {
    await store.saveChallengeBuyer({ email: e, name: n, sessionId: "cs_test_" + n, paidAt: now });
    await store.saveChallengeProfile({ email: e, name: n, goal: "Fett verlieren", diet: "Alles", avoid: [], intolerances: "", dislikes: "", meals: "3", cooking: "", work: "", tracking: "", medical: false, notes: "", consentAt: now, consentText: "x", updatedAt: now });
    await store.saveChallengeResults({ email: e, name: n, consentAt: now, consentText: "x", scans: [], updatedAt: now });
    await store.saveChallengePlan({ email: e, name: n, status: "draft", kcal: 2000, proteinG: 150, fatG: 70, carbsG: 200, days: [], note: "", updatedAt: now });
  }
  await store.saveOnboarding({ email, name: "Tina Test", kind: "startscan", start: soon.toISOString(), end: new Date(soon.getTime() + 1800000).toISOString(), staff: "x", eventId: "ev1", bookedAt: now, mails: { customer: true, staff: true } });
  await seats.syncSeats("Test", BEFORE); assert.equal(link.limit, 22);
  const who = store.challengePersonId(email), t = plan.coachAccess.token();
  const all = async (e) => [await store.getChallengeBuyer(e), await store.getChallengeProfile(e), await store.getChallengeResults(e), await store.getChallengePlan(e)].map(Boolean);
  assert.equal((await coachPost({ action: "remove", who })).status, 401, "ohne Coach-Zugang nichts");
  assert.equal((await coachPost({ t, action: "remove", who: "unbekannt" })).status, 404);
  assert.deepEqual(await all(email), [true, true, true, true], "401 und 404 lassen alles stehen");
  const r = await coachPost({ t, action: "remove", who });
  assert.equal(r.status, 200); assert.deepEqual([r.j.ok, r.j.taken, r.j.seats], [true, { 1: 1, 2: 0, unknown: 0 }, 20]);
  assert.equal(r.j.startscan, soon.toISOString(), "gebuchter Startscan für den Hinweis an das Team");
  assert.ok(!JSON.stringify(r.j).includes("@") && !JSON.stringify(r.j).includes("Tina"), "keine Adresse und kein Name in der Antwort");
  assert.deepEqual(await all(email), [false, false, false, false]);
  assert.deepEqual(await all(other), [true, true, true, true], "die andere Person bleibt unberührt");
  assert.equal(link.limit, 23, "der freie Platz geht in Stripe wieder in den Verkauf");
  /* Der alte Link schreibt nichts mehr: Angaben, Startscan, Zugang über die Dankeseite */
  const hub = acc.challengeAccess.token({ name: "Tina Test", email });
  const p = await profil(new Request("https://skill-studios.com/api/challenge/profil", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ t: hub, consent: true, goal: "x", diet: "x", meals: "3" }) }));
  assert.equal(p.status, 403); assert.equal(await store.getChallengeProfile(email), null);
  const bk = await book(new Request("https://skill-studios.com/api/termin/book", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ t: hub, start: soon.toISOString() }) }));
  assert.equal(bk.status, 403);
  assert.equal((await slots(new Request("https://skill-studios.com/api/termin/slots?t=" + encodeURIComponent(hub)))).status, 403);
  sessions.cs_live_aaaaaaaaaaaaaaaaaaaaaaaa = session("cs_live_aaaaaaaaaaaaaaaaaaaaaaaa", email, "Tina Test");
  const z = await (await zugang(new Request("https://skill-studios.com/api/challenge/zugang", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ session: "cs_live_aaaaaaaaaaaaaaaaaaaaaaaa" }) }))).json();
  assert.equal(z.available, false, "kein neuer Zugang aus der alten Zahlung");
  const op = await profil(new Request("https://skill-studios.com/api/challenge/profil?t=" + encodeURIComponent(acc.challengeAccess.token({ name: "Otto Other", email: other }))));
  assert.equal(op.status, 200, "andere Teilnehmer nicht gesperrt");
  /* Neuer Platz (neuer Kauf oder Vertrag) gibt den Link wieder frei */
  await store.saveChallengeBuyer({ email, name: "Tina Test", sessionId: "cs_test_neu", paidAt: new Date().toISOString() });
  assert.equal(await store.challengeLocked(email), false);
});

test("/challenge/coach Vorbehalte: Liste ohne Adressen und Sitzungen, Plätze je Welle, Freigeben nur mit gültiger Kennung, danach mehr Plätze in Stripe", async () => {
  await reset(); await fill(3, "liste"); await hold("cs_test_liste_doppel"); await fill(1, "liste-zwei", 2);
  await seats.syncSeats("Test", BEFORE); assert.deepEqual([link.limit, link2.limit], [4 + 16, 0 + 19]);
  const t = plan.coachAccess.token();
  const l = await coachPost({ t, action: "list" });
  assert.deepEqual(l.j.taken, { 1: 4, 2: 1 }); assert.equal(l.j.holds.length, 1); assert.deepEqual([l.j.holds[0].kind, l.j.holds[0].wave], ["doppelkauf", 1]);
  assert.deepEqual(l.j.waves.map(w => w.short), ["02.01.", "16.01."]); assert.deepEqual(l.j.people.map(x => x.wave).sort(), [1, 1, 1, 2]);
  assert.ok(!JSON.stringify(l.j).includes("@") && !JSON.stringify(l.j).includes("cs_test"), "keine Adressen, keine Stripe-Sitzung");
  assert.equal((await coachPost({ t, action: "release", hid: "kaputt" })).status, 404);
  assert.equal((await coachPost({ t, action: "release", hid: "0".repeat(32) })).status, 404);
  assert.equal((await coachPost({ action: "release", hid: l.j.holds[0].hid })).status, 401);
  const r = await coachPost({ t, action: "release", hid: l.j.holds[0].hid });
  assert.equal(r.status, 200); assert.deepEqual(r.j.taken, { 1: 3, 2: 1, unknown: 0 }); assert.equal(link.limit, 4 + 17);
});

test("/challenge/coach Umzug in die andere Welle: Platz zählt dort, beide Links folgen, volle Welle nimmt niemanden, Vermerke bleiben", async () => {
  await reset(); await fill(3);
  await seats.syncSeats("Test", BEFORE); assert.deepEqual([link.limit, link2.limit], [21, 20]);
  const t = plan.coachAccess.token(), who = store.challengePersonId("kauf0@example.com");
  await store.patchChallengeBuyer("kauf0@example.com", b => { b.remind = { book: "x" }; });
  assert.equal((await coachPost({ action: "move", who, wave: 2 })).status, 401);
  assert.equal((await coachPost({ t, action: "move", who: "unbekannt", wave: 2 })).status, 404);
  assert.equal((await coachPost({ t, action: "move", who, wave: 3 })).status, 404);
  mails.length = 0;
  const r = await coachPost({ t, action: "move", who, wave: 2 });
  assert.equal(r.status, 200); assert.deepEqual([r.j.ok, r.j.wave, r.j.mailed], [true, 2, true]);
  const b = await store.getChallengeBuyer("kauf0@example.com");
  assert.deepEqual([b.wave, b.remind?.book, b.sessionId], [2, "x", "cs_test_kauf0"], "nur die Welle nachgetragen, Vermerk und Sitzung bleiben");
  assert.deepEqual(await store.countChallengeSeatsByWave(), { 1: 2, 2: 1, unknown: 0 });
  assert.deepEqual([link.limit, link2.limit], [4 + 18, 0 + 19], "Welle 1 verkauft einen mehr, Welle 2 einen weniger");
  assert.ok(subjects().includes("Six Week Challenge: dein Start ist am 16.01.2027"));
  assert.deepEqual((await coachPost({ t, action: "move", who, wave: 2 })).j, { ok: true, mailed: false, wave: 2 }, "schon in der Welle: nichts zu tun");
  await fill(19, "zwei", 2);
  const n = writes.length + writes2.length;
  const full = await coachPost({ t, action: "move", who: store.challengePersonId("kauf1@example.com"), wave: 2 });
  assert.equal(full.status, 409); assert.equal((await store.getChallengeBuyer("kauf1@example.com")).wave ?? 1, 1);
  assert.equal(writes.length + writes2.length, n, "kein Abgleich ohne Umzug");
});

test("Erinnerungen: ein entfernter Platz entsteht durch den Vermerk nicht neu, der Lauf prüft vor der Mail", async () => {
  await reset();
  await store.saveChallengeBuyer({ email: "rita@example.com", name: "Rita", sessionId: "cs_test_rita", paidAt: new Date().toISOString() });
  assert.equal(await store.patchChallengeBuyer("rita@example.com", b => { b.remind = { book: "x" }; }), true);
  assert.equal((await store.getChallengeBuyer("rita@example.com")).remind.book, "x");
  await store.deleteChallengeBuyer("rita@example.com");
  assert.equal(await store.patchChallengeBuyer("rita@example.com", b => { b.remind = { book: "y" }; }), false);
  assert.equal(await store.getChallengeBuyer("rita@example.com"), null, "kein neuer Eintrag");
  const job = readFileSync(new URL("../netlify/functions/challenge-erinnerung.mts", import.meta.url), "utf8");
  assert.ok(!/saveChallengeBuyer\(/.test(job), "der Lauf schreibt nie den ganzen Eintrag zurück");
  assert.ok(job.indexOf("if (!(await getChallengeBuyer(b.email))) continue;") < job.indexOf("await sendFrom(") && job.indexOf("await sendFrom(") < job.indexOf("await patchChallengeBuyer("));
});

test("Anmeldeschluss genau um 24 Uhr: eigener Lauf alle 5 Minuten ab 23:00 UTC am 31.12. und 14.01., schließt die Welle einmal, sonst ruht er", async () => {
  await reset(); await fill(5);
  assert.equal(schluss.config.schedule, "*/5 23 14,31 1,12 *");
  assert.equal(await schluss.closeAtDeadline(new Date("2026-12-31T22:55:00Z")), "ruht", "vor 24 Uhr Berliner Zeit nichts");
  assert.equal(await schluss.closeAtDeadline(new Date("2026-12-14T23:00:00Z")), "ruht", "am 14.12. kein Anmeldeschluss");
  assert.equal(await schluss.closeAtDeadline(new Date("2026-12-31T23:00:00Z")), "close Welle 1 close, Welle 2 none");
  assert.deepEqual(writes, [{ active: "false", inactive_message: seats.closedMessage(WAVES[0]) }]); assert.deepEqual(writes2, []);
  assert.equal(await schluss.closeAtDeadline(new Date("2026-12-31T23:05:00Z")), "none Welle 1 none, Welle 2 none", "geschlossen bleibt unberührt");
  assert.equal(writes.length, 1);
  assert.equal(await schluss.closeAtDeadline(new Date("2027-01-14T22:55:00Z")), "ruht");
  assert.equal(await schluss.closeAtDeadline(new Date("2027-01-14T23:00:00Z")), "close Welle 1 none, Welle 2 close");
  assert.deepEqual(writes2, [{ active: "false", inactive_message: seats.closedMessage(WAVES[1]) }]);
  assert.equal(await schluss.closeAtDeadline(new Date("2027-01-31T23:00:00Z")), "ruht", "nach dem Abgleich nichts mehr");
  assert.equal(await schluss.closeAtDeadline(new Date("2027-12-31T23:00:00Z")), "ruht", "in späteren Jahren nichts");
});

test("Sperre: ein zweiter Abgleich fragt Stripe erst, wenn der erste fertig ist", async () => {
  await reset(); await fill(3);
  let open; const gate = new Promise(r => { open = r; });
  link.onGet = () => gate;
  const a = seats.syncSeats("Lauf A", BEFORE);
  await sleep(60);
  const getsDuringA = link.gets + link2.gets;
  const b = seats.syncSeats("Lauf B", BEFORE);
  await sleep(400);
  assert.equal(link.gets + link2.gets, getsDuringA, "Lauf B wartet auf die Sperre und stellt keine Anfrage");
  open(); const [ra, rb] = await Promise.all([a, b]);
  assert.deepEqual([ra.ok, rb.ok], [true, true]); assert.ok(link.gets + link2.gets > getsDuringA, "danach fragt B");
  assert.equal(link.limit, 4 + 17);
});

test("Zeitgrenze vor dem Schreiben: antwortet Stripe zu spät, schreibt der Abgleich nichts mehr", async () => {
  await reset(); await fill(2); link.getDelay = 200;
  const r = await seats.syncSeats("Test", BEFORE, { budgetMs: 300 });
  assert.equal(r.ok, false); await sleep(400);
  assert.deepEqual([writes.length, writes2.length], [0, 0], "kein POST nach der Zeitgrenze");
});

test("Fehler vor der Sperre: bei voll kommt trotzdem die Meldung voll, nie 0 von 20", async () => {
  await reset(); await fill(20);
  const own = await store.acquireLock("challenge-seats", 60000);
  const r = await seats.syncSeats("Platz über Mitgliedschaft im Studio", BEFORE, { added: true, budgetMs: 600 });
  assert.equal(r.ok, false);
  assert.deepEqual(subjects(), [`${tag(1)}: alle 20 Plätze vergeben`]);
  assert.ok(!mails.some(m => /\b0 von 20/.test(m.html)), "keine falsche Zahl");
  await store.releaseLock("challenge-seats", own);
});

test("Webhook: dieselbe Sitzung zweimal ist nur ein Kauf, keine zweite Bestätigung, kein Vorbehalt", async () => {
  await reset(); link.count = 4;
  await signed("checkout.session.completed", session("cs_test_dup_eins", "dora@example.com", "Dora Doppelt"));
  const n = mails.length;
  const j = await signed("checkout.session.completed", session("cs_test_dup_eins", "dora@example.com", "Dora Doppelt"));
  assert.equal(j.challenge.already, true);
  assert.equal(mails.length, n, "keine zweite Bestätigung, keine zweite Meldung");
  assert.deepEqual(await store.listChallengeHolds(), []); assert.equal(await store.countChallengeSeats(), 1);
  await signed("checkout.session.completed", { ...session("cs_test_dup_eins", "dora@example.com", "Dora Doppelt", false) });
  assert.deepEqual(await store.listChallengeHolds(), [], "auch eine verspätete offene Meldung derselben Sitzung legt keinen Vorbehalt an");
});

test("Offene Zahlung ohne Ereignis von Stripe: der stündliche Lauf macht bezahlte zum Teilnehmer, fehlgeschlagene frei, offene bleiben", async () => {
  await reset(); link.count = 6; await fill(19);
  sessions.cs_test_sepa_h = { ...session("cs_test_sepa_h", "hanna@example.com", "Hanna Hold", false), payment_intent: { id: "pi_h", status: "processing" } };
  await signed("checkout.session.completed", sessions.cs_test_sepa_h);
  assert.equal(await store.countChallengeSeats(), 20); assert.equal(link.active, false, "der vorbehaltene 20. Platz schließt den Link");
  assert.match(await plaetze.hourly(new Date("2026-12-22T09:50:00Z")), /offen geklärt 0/);
  assert.equal((await store.listChallengeHolds()).length, 1, "noch offen: bleibt vorbehalten");
  sessions.cs_test_sepa_h = { ...session("cs_test_sepa_h", "hanna@example.com", "Hanna Hold"), payment_intent: { id: "pi_h", status: "succeeded" } };
  mails.length = 0;
  assert.match(await plaetze.hourly(new Date("2026-12-22T10:50:00Z")), /offen geklärt 1/);
  assert.ok(await store.getChallengeBuyer("hanna@example.com")); assert.deepEqual(await store.listChallengeHolds(), []);
  assert.ok(subjects().includes("Du bist dabei: Six Week Challenge bei SKILL CGN"), "Bestätigung mit Zahlungsbeleg");
  assert.ok(!subjects().some(x => /alle 20 Plätze vergeben|Stripe-Link geschlossen|überbucht/.test(x)), "keine zweite Meldung voll für denselben Platz");
  assert.equal(await store.countChallengeSeats(), 20);
  const again = await signed("checkout.session.async_payment_succeeded", sessions.cs_test_sepa_h);
  assert.equal(again.challenge.already, true, "kommt das Ereignis später doch, bleibt es bei einem Kauf");
  await reset(); link.count = 6;
  sessions.cs_test_sepa_f = { ...session("cs_test_sepa_f", "fred@example.com", "Fred Fehl", false), payment_intent: { id: "pi_f", status: "processing" } };
  await signed("checkout.session.completed", sessions.cs_test_sepa_f);
  sessions.cs_test_sepa_f = { ...sessions.cs_test_sepa_f, payment_intent: { id: "pi_f", status: "requires_payment_method" } };
  mails.length = 0;
  await plaetze.hourly(new Date("2026-12-22T11:50:00Z"));
  assert.deepEqual(await store.listChallengeHolds(), []); assert.ok(subjects().includes("Six Week Challenge: Zahlung fehlgeschlagen"));
  assert.equal(plaetze.config.schedule, "50 * * * *");
  assert.equal(await plaetze.hourly(new Date("2027-02-20T10:50:00Z")), "offen geklärt 0, Mails nachgeholt 0, Abgleich ruht", "nach dem Abgleich bis zur letzten Siegerehrung nur noch offene Zahlungen und ausstehende Mails");
  assert.equal(await plaetze.hourly(new Date("2027-02-28T10:50:00Z")), "ruht", "nach der letzten Siegerehrung nichts mehr");
});

test("/challenge/coach Übernehmen: offene Zahlung nur, wenn Stripe sie bezahlt meldet, ein Doppelkauf nur freigeben", async () => {
  await reset(); link.count = 6;
  sessions.cs_test_sepa_c = { ...session("cs_test_sepa_c", "cora@example.com", "Cora Coach", false), payment_intent: { id: "pi_c", status: "processing" } };
  await signed("checkout.session.completed", sessions.cs_test_sepa_c);
  const t = plan.coachAccess.token();
  const hid = (await coachPost({ t, action: "list" })).j.holds[0].hid;
  assert.equal((await coachPost({ action: "confirm", hid })).status, 401);
  assert.equal((await coachPost({ t, action: "confirm", hid })).status, 409, "noch nicht bezahlt");
  sessions.cs_test_sepa_c = { ...session("cs_test_sepa_c", "cora@example.com", "Cora Coach"), payment_intent: { id: "pi_c", status: "succeeded" } };
  const r = await coachPost({ t, action: "confirm", hid });
  assert.equal(r.status, 200); assert.ok(await store.getChallengeBuyer("cora@example.com")); assert.deepEqual(await store.listChallengeHolds(), []);
  await hold("cs_test_doppel_coach");
  const h2 = (await coachPost({ t, action: "list" })).j.holds[0].hid;
  assert.equal((await coachPost({ t, action: "confirm", hid: h2 })).status, 400);
});

test("Entfernen: Merker zuerst, ab da ist der alte Link gesperrt, scheitert ein Schritt, bleibt der Platz und ein zweiter Versuch räumt auf", async () => {
  await reset();
  const now = new Date().toISOString(), email = "lena.lock@example.com";
  await store.saveChallengeBuyer({ email, name: "Lena Lock", sessionId: "cs_test_lena", paidAt: now });
  await store.saveChallengeProfile({ email, name: "Lena Lock", goal: "x", diet: "x", avoid: [], intolerances: "", dislikes: "", meals: "3", cooking: "", work: "", tracking: "", medical: true, notes: "", consentAt: now, consentText: "x", updatedAt: now });
  const b = await store.getChallengeBuyer(email);
  const real = { mark: store.markChallengeRemoved, profile: store.deleteChallengeProfile, results: store.deleteChallengeResults, plan: store.deleteChallengePlan, seat: store.deleteChallengeBuyer };
  await assert.rejects(coachMod.removePerson(b, { ...real, results: async () => { throw new Error("Speicher antwortet 500"); } }));
  assert.ok(await store.getChallengeBuyer(email), "Platz bleibt stehen");
  assert.equal(await store.challengeLocked(email), true, "der alte Link ist gesperrt, obwohl der Platz noch steht");
  await coachMod.removePerson(b);
  assert.equal(await store.getChallengeBuyer(email), null); assert.equal(await store.getChallengeProfile(email), null);
  const order = [];
  const log = (k) => async () => { order.push(k); };
  await coachMod.removePerson(b, { mark: log("merker"), profile: log("angaben"), results: log("scanwerte"), plan: log("plan"), seat: log("platz") });
  assert.equal(order[0], "merker"); assert.equal(order.at(-1), "platz");
  await store.saveChallengeBuyer({ email, name: "Lena Lock", sessionId: "vertrag-neu", paidAt: now, via: "vertrag", tariff: "SKILL 12 Monate" });
  assert.equal(await store.challengeLocked(email), false, "neuer Platz mit neuer Sitzung gibt den Link frei");
});

test("Erinnerungen: wer während des Laufs entfernt wird, bekommt keine Mail und keinen neuen Eintrag", async () => {
  await reset();
  const now = new Date("2026-12-22T10:00:00Z"), paid = new Date(now.getTime() - 3 * 86400000).toISOString();
  await store.saveChallengeBuyer({ email: "anna.a@example.com", name: "Anna A", sessionId: "cs_test_anna", paidAt: paid });
  await store.saveChallengeBuyer({ email: "bert.b@example.com", name: "Bert B", sessionId: "cs_test_bert", paidAt: paid });
  mailHook = async (m) => { mailHook = null; const to = JSON.stringify(m.to); await store.deleteChallengeBuyer(to.includes("anna.a") ? "bert.b@example.com" : "anna.a@example.com"); };
  await erinnerung.runReminders(now);
  const reminders = mails.filter(m => /Startscan fehlt/.test(m.subject));
  assert.equal(reminders.length, 1, "nur die noch vorhandene Person bekommt eine Erinnerung");
  const left = await store.listChallengeBuyers();
  assert.equal(left.length, 1, "der entfernte Platz entsteht nicht neu"); assert.ok(left[0].remind?.book, "Vermerk beim verbliebenen Platz");
});

test("Aufrufe im Code: Kauf, Webhook, Vertragsweg, Coach, stündlicher Lauf, Sperre an allen Zugängen des Hubs, Hub zeigt die Sperre", () => {
  const src = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");
  const buy = src("netlify/functions/lib/challenge-purchase.ts");
  const lock = buy.indexOf("await withSeatLock(async () => {"), save = buy.indexOf("await createChallengeBuyer({ email, name", lock), del = buy.indexOf("if (hadHold) await deleteChallengeHoldOf(", lock);
  assert.ok(lock > 0 && save > lock && del > save && del - lock < 500, "Vorbehalt wird unter der Sperre zum Teilnehmer, angelegt nur, wo noch keiner steht");
  assert.ok(buy.indexOf("return createDoppelkaufHold({ sessionId: sid", del) > del && !/saveChallengeBuyer\(/.test(buy), "Doppelkauf ebenso, der Kauf schreibt nie einen ganzen Platz");
  assert.ok(buy.includes("if (!(await createChallengeHold({ sessionId: sid, kind: \"offen\"") && !/saveChallengeHold\(/.test(buy), "auch der offene Vorbehalt nur mit onlyIfNew, nie über einen Doppelkauf");
  assert.ok(buy.indexOf('await syncSeats("Kauf über Stripe", Date.now(), { added, wave: W.id })') > del, "Abgleich nach dem Speichern, mit der Welle des Kaufs");
  const hook = src("netlify/functions/stripe-webhook.mts");
  assert.match(hook, /"checkout\.session\.async_payment_succeeded", "checkout\.session\.async_payment_failed"\]/);
  assert.match(hook, /import \{ handleChallengePurchase, challengePaymentPending, challengePaymentFailed \} from "\.\/lib\/challenge-purchase";/);
  const en = src("netlify/functions/lib/challenge-enrol.ts");
  const enLock = en.indexOf("const got = await withSeatLock(async () => {"), enCount = en.indexOf("await countChallengeSeatsByWave();", enLock), enCreate = en.indexOf("await createChallengeBuyer({ email, name", enLock);
  assert.ok(enLock > 0 && enCount > enLock && enCreate > enCount && !/saveChallengeBuyer\(/.test(en), "Vertragsweg zählt unter der Sperre neu und legt nur mit onlyIfNew an");
  assert.ok(en.indexOf("await syncSeats(reason, now, { added: !fromHold, wave: W.id })") > enCreate, "Vertragsweg gleicht nach dem Speichern ab, mit der Welle aus der Sperre");
  assert.match(src("netlify/functions/checkout-lead.mts"), /source: "online", contractId: l\.contractId, client: clientKey\(req\) \}\)/);
  assert.match(src("netlify/functions/lib/membership.ts"), /source: "online", contractId: String\(r\.contractId \|\| ""\), verified: true \}\)/);
  const co = src("netlify/functions/challenge-coach.mts");
  assert.ok(!/saveChallengeBuyer\(/.test(co), "die Coach-Seite schreibt nie den ganzen Eintrag eines Teilnehmers");
  const mv = co.indexOf("await patchChallengeBuyer(x.email, y => { y.wave = W.id; })");
  assert.ok(mv > 0 && co.indexOf("await syncSeats(`Teilnehmer in die Runde ${W.short} gesetzt`", mv) > mv, "Umzug: erst die Welle nachtragen, dann beide Links abgleichen");
  const job = src("netlify/functions/challenge-erinnerung.mts");
  assert.ok(!/syncSeats/.test(job), "die Erinnerungen warten nie auf Stripe");
  const re = job.indexOf("if (!(await getChallengeBuyer(b.email))) continue;"), send = job.indexOf("await sendFrom("), patch = job.indexOf("await patchChallengeBuyer(");
  assert.ok(re >= 0 && re < send && send < patch, "erst prüfen, dann senden, dann nur nachtragen");
  for (const f of ["challenge-profil", "challenge-ergebnis", "challenge-plan", "challenge-zugang", "onboarding-slots", "onboarding-book"])
    assert.match(src(`netlify/functions/${f}.mts`), /await challengeLocked\(/, `${f} prüft die Sperre`);
  assert.equal((src("netlify/functions/challenge-profil.mts").match(/challengeLocked\(/g) || []).length, 3, "Angaben: beim Lesen und vor beiden Speichern");
  for (const f of ["ChallengeSteps", "ChallengeResults", "ChallengePlan"]) assert.match(src(`src/components/${f}.tsx`), /r\.status === 403/, `${f} zeigt den Text der Sperre`);
  const ui = src("src/pages/ChallengeCoach.tsx");
  assert.match(ui, /action: "remove", who/); assert.match(ui, /action: mode, hid: h\.hid/);
  assert.ok(!/Selbst erledigen:/.test(ui), "kein Doppelpunkt im Hinweistext");
});

/* ---------- Prüfung 20.12.2026 (F1 bis F12) ---------- */
const UI = () => readFileSync(new URL("../src/pages/ChallengeCoach.tsx", import.meta.url), "utf8");
const CONFIRM = "Du bist dabei: Six Week Challenge bei SKILL CGN";

test("F1 Kauf: erst der Platz, dann PDF und Mails, ein Abgleich währenddessen verkauft nicht zu viel, mailPending ist danach weg", async () => {
  await reset(); link.count = 5; // Stripe zählt den Kauf schon mit: 4 Testkäufe und dieser
  const seen = [];
  mailHook = async (m) => {
    if (seen.length) return;
    const b = await store.getChallengeBuyer("mara.mail@example.com");
    seen.push({ subject: m.subject, saved: !!b, pending: b?.mailPending === true });
    await seats.syncSeats("Abgleich während der Mails", BEFORE);
    seen.push({ limit: link.limit });
  };
  const j = await signed("checkout.session.completed", session("cs_test_mail_eins", "mara.mail@example.com", "Mara Mail"));
  assert.deepEqual([j.challenge.outcome, j.challenge.customer, j.challenge.staff], ["participant", true, true]);
  assert.deepEqual(seen[0], { subject: CONFIRM, saved: true, pending: true }, "die Bestätigung geht erst raus, wenn der Platz gespeichert ist");
  assert.equal(seen[1].limit, 5 + 19, "ein Abgleich während der Mails zählt den Platz schon, Stripe verkauft ihn nicht noch einmal");
  assert.equal((await store.getChallengeBuyer("mara.mail@example.com")).mailPending, undefined, "nach dem Versuch der Mails kein mailPending mehr");
  assert.equal(link.limit, 5 + 19);
  /* Ohne E-Mail von Stripe: kein Platz, nur die Meldung ans Team */
  mails.length = 0;
  const n = await signed("checkout.session.completed", { ...session("cs_test_ohne_mail", "", "Nora Ohne"), customer_details: { name: "Nora Ohne" } });
  assert.equal(n.challenge.outcome, "noemail"); assert.equal(await store.countChallengeSeats(), 1);
  assert.deepEqual(subjects(), ["Six Week Challenge: neuer Platz bezahlt"]); assert.match(mails[0].html, /NICHT gesendet, bitte von Hand schicken/);
});

test("F1 Kauf: scheitert das Speichern, wirft es, der Webhook markiert das Ereignis nicht, Stripe liefert neu, Mails erst danach und nur einmal", async () => {
  await reset();
  await withBlobs(async (b) => {
    b.fail.write = (name, key) => name === "challenge" && key.startsWith("kauf/");
    const evt = "evt_test_speichern_eins", s1 = session("cs_test_speichern", "sven.save@example.com", "Sven Save");
    await assert.rejects(signed("checkout.session.completed", s1, evt), /Speicher antwortet 500/, "der Webhook antwortet 500");
    assert.equal(await store.seenEvent(evt), false, "kein markEvent, Stripe liefert neu");
    assert.equal(await store.getChallengeBuyer("sven.save@example.com"), null);
    assert.deepEqual([mails.length, writes.length + writes2.length], [0, 0], "keine Bestätigung ohne gespeicherten Platz, kein Abgleich");
    b.fail.write = null;
    const j = await signed("checkout.session.completed", s1, evt);
    assert.equal(j.challenge.outcome, "participant"); assert.ok(await store.getChallengeBuyer("sven.save@example.com"));
    assert.equal(subjects().filter(x => x === CONFIRM).length, 1); assert.equal(await store.seenEvent(evt), true);
    assert.deepEqual(await signed("checkout.session.completed", s1, evt), { received: true, duplicate: true });
    /* Doppelkauf: derselbe Weg am Vorbehalt */
    b.fail.write = (name, key) => name === "challenge" && key.startsWith("vorbehalt/");
    mails.length = 0;
    const evt2 = "evt_test_speichern_zwei", s2 = session("cs_test_speichern_zwei", "sven.save@example.com", "Sven Save");
    await assert.rejects(signed("checkout.session.completed", s2, evt2), /Speicher antwortet 500/);
    assert.deepEqual([await store.seenEvent(evt2), mails.length, (await store.listChallengeHolds()).length], [false, 0, 0]);
    b.fail.write = null;
    const k = await signed("checkout.session.completed", s2, evt2);
    assert.equal(k.challenge.outcome, "doppelkauf");
    const h = await store.getChallengeHold("cs_test_speichern_zwei");
    assert.deepEqual([h.kind, h.mailPending], ["doppelkauf", undefined]);
    assert.ok(subjects().includes(CONFIRM) && subjects().includes("Six Week Challenge: weiterer Kauf mit derselben E-Mail"));
  });
});

test("F1 Kauf: brach die Function nach dem Speichern ab (mailPending), holt die nächste Lieferung die Mails nach, sonst nie eine zweite Bestätigung", async () => {
  await reset(); link.count = 5;
  await store.saveChallengeBuyer({ email: "nina.nach@example.com", name: "Nina Nach", sessionId: "cs_test_nina", paidAt: "2026-12-19T10:00:00.000Z", mailPending: true });
  let j = await signed("checkout.session.completed", session("cs_test_nina", "nina.nach@example.com", "Nina Nach"));
  assert.deepEqual([j.challenge.outcome, j.challenge.already, j.challenge.customer, j.challenge.staff], ["already", true, true, true]);
  assert.deepEqual(subjects(), [CONFIRM, "Six Week Challenge: neuer Platz bezahlt"]);
  assert.match(mails[0].html, /Bezahlt am: 19\.12\.2026/, "Beleg mit dem Tag des gespeicherten Platzes");
  assert.equal((await store.getChallengeBuyer("nina.nach@example.com")).mailPending, undefined); assert.equal(await store.countChallengeSeats(), 1);
  mails.length = 0;
  j = await signed("checkout.session.async_payment_succeeded", session("cs_test_nina", "nina.nach@example.com", "Nina Nach"));
  assert.deepEqual([j.challenge.outcome, mails.length], ["already", 0], "Mails sind versucht, keine zweite Bestätigung");
  /* Ältere Einträge ohne mailPending gelten als verschickt */
  await store.saveChallengeBuyer({ email: "otto.alt@example.com", name: "Otto Alt", sessionId: "cs_test_otto_alt", paidAt: new Date().toISOString() });
  j = await signed("checkout.session.completed", session("cs_test_otto_alt", "otto.alt@example.com", "Otto Alt"));
  assert.deepEqual([j.challenge.outcome, mails.length], ["already", 0]);
  /* Doppelkauf mit ausstehenden Mails: gleiche Regel am Vorbehalt */
  await store.saveChallengeHold({ sessionId: "cs_test_nina_zwei", kind: "doppelkauf", name: "Nina Nach", at: "2026-12-19T11:00:00.000Z", mailPending: true });
  j = await signed("checkout.session.completed", session("cs_test_nina_zwei", "nina.nach@example.com", "Nina Nach"));
  assert.deepEqual([j.challenge.outcome, j.challenge.customer], ["already", true]);
  assert.ok(subjects().includes("Six Week Challenge: weiterer Kauf mit derselben E-Mail"));
  assert.deepEqual(Object.keys(await store.getChallengeHold("cs_test_nina_zwei")).includes("mailPending"), false);
  /* Ein normaler Doppelkauf, den Stripe erneut liefert: ein Vorbehalt, keine zweite Mail (gleiche Sitzung am Vorbehalt erkannt) */
  await signed("checkout.session.completed", session("cs_test_dk_eins", "dana.dk@example.com", "Dana Doppel"));
  await signed("checkout.session.completed", session("cs_test_dk_zwei", "dana.dk@example.com", "Dana Doppel"));
  mails.length = 0;
  j = await signed("checkout.session.completed", session("cs_test_dk_zwei", "dana.dk@example.com", "Dana Doppel"));
  assert.deepEqual([j.challenge.outcome, mails.length], ["already", 0]);
  assert.deepEqual((await store.listChallengeHolds()).map(h => h.kind).sort(), ["doppelkauf", "doppelkauf"]);
  assert.equal(await store.countChallengeSeats(), 5);
});

test("F2 Text am Link der früheren Welle: steht schon am offenen Link, allein oder mit jedem Limit, geschlossener Link und letzte Welle unberührt", async () => {
  await reset({ text: "Alter Text aus Stripe" }, { text: "Text des Teams für Welle 2" });
  let r = await seats.syncSeats("Test", BEFORE);
  assert.deepEqual(writes, [{ inactive_message: seats.fullMessage(WAVES[0]) }], "Limit stimmt, nur der Text weicht ab: allein schreiben");
  assert.deepEqual(writes2, [], "letzte Welle: der Text des Teams bleibt");
  assert.deepEqual([r.waves[0].action, link.text, link2.text], ["none", seats.fullMessage(WAVES[0]), "Text des Teams für Welle 2"]);
  await seats.syncSeats("Test", BEFORE);
  assert.equal(writes.length, 1, "Text stimmt: nichts zu schreiben");
  await fill(3);
  await seats.syncSeats("Kauf über Stripe", BEFORE, { added: true });
  assert.deepEqual(writes.at(-1), { "restrictions[completed_sessions][limit]": "21", inactive_message: seats.fullMessage(WAVES[0]) }, "jedes neue Limit trägt den Text mit");
  /* Stripe schließt am Limit selbst: der Link zeigt dann den Verweis auf einen späteren Start, der Server fasst ihn nicht mehr an */
  link.active = false; link.text = "Von Hand im Dashboard geändert";
  const n = writes.length;
  await seats.syncSeats("Test", BEFORE);
  assert.equal(writes.length, n, "geschlossener Link: auch kein Text");
  /* Nach dem Anmeldeschluss: kein Text allein, der offene Link schließt mit closedMessage */
  await reset({ text: "" });
  await seats.syncSeats("stündlicher Abgleich", AFTER, { quiet: true });
  assert.deepEqual(writes, [{ active: "false", inactive_message: seats.closedMessage(WAVES[0]) }]); assert.deepEqual(writes2, []);
});

test("F3 Teilnehmerliste nicht lesbar: einmal neu zählen, bleibt ein Eintrag unlesbar, kein Schreiben in Stripe, Fehler als Meldung", async () => {
  await reset();
  await withBlobs(async (b) => {
    await fill(2); await fill(1, "zwei", 2);
    const bad = (await b.open("challenge").list({ prefix: "kauf/" })).blobs[0].key;
    let once = 1;
    b.fail.read = (name, key) => name === "challenge" && key === bad && once-- > 0;
    let r = await seats.syncSeats("Test", BEFORE);
    assert.deepEqual([r.ok, r.action, link.limit, link2.limit], [true, "limit", 4 + 18, 0 + 19], "einmal unlesbar: neu gezählt, dann richtig");
    await fill(18, "fast"); // Welle 1: 19 lesbar und 1 unlesbar, geraten wären es 20
    b.fail.read = (name, key) => name === "challenge" && key === bad;
    const n = writes.length + writes2.length, gets = link.gets + link2.gets; mails.length = 0;
    r = await seats.syncSeats("Kauf über Stripe", BEFORE);
    assert.deepEqual([r.ok, r.action, r.why], [false, "error", "Teilnehmerliste nicht vollständig lesbar"]);
    assert.deepEqual([writes.length + writes2.length, link.active, link2.active], [n, true, true], "weder Limit noch Text noch Schließen auf eine geratene 20 (vor dem Anmeldeschluss)");
    assert.ok(link.gets + link2.gets > gets, "Stripe wird gefragt, damit ein Anmeldeschluss trotzdem schließt (Prüfung 21.12.2026)");
    assert.deepEqual(subjects(), ["Six Week Challenge: Plätze im Stripe-Link nicht abgeglichen"]); assert.match(mails[0].html, /Teilnehmerliste nicht vollständig lesbar/);
    assert.deepEqual(await store.countChallengeSeatsByWave(), { 1: 20, 2: 2, unknown: 1 }, "andere Aufrufe zählen den unlesbaren Eintrag weiter in beiden Wellen");
    r = await seats.syncSeats("stündlicher Abgleich", BEFORE, { quiet: true });
    assert.deepEqual([r.ok, mails.length], [false, 1], "stündlich nur ins Log");
  });
});

test("F4 Sperre gilt bis zur Frist ihres Halters: ein kurzer Abgleich übernimmt nie die eines stündlichen Laufs, ältere Einträge ohne Frist wie bisher", async () => {
  const at = (ms) => clock(BEFORE + ms);
  try {
    /* Arbeitsspeicher (wie in allen anderen Tests) */
    at(0); const a = await store.acquireLock("test-lauf", 25000); assert.ok(a);
    at(9000); assert.equal(await store.acquireLock("test-lauf", 8000), null, "nach 9 Sekunden arbeitet der Lauf mit 25 Sekunden noch");
    at(24500); assert.equal(await store.acquireLock("test-lauf", 8000), null);
    at(25500); assert.ok(await store.acquireLock("test-lauf", 8000), "verwaist erst nach seiner eigenen Frist");
    /* Ein Abgleich nach einem Kauf (Sperre 8 Sekunden) wartet auf den stündlichen Lauf (25 Sekunden), statt ihn zu übernehmen */
    await reset(); await fill(2);
    at(0); const hourly = await store.acquireLock("challenge-seats", 25000); assert.ok(hourly);
    try {
      at(9000);
      const r = await seats.syncSeats("Kauf über Stripe", BEFORE, { budgetMs: 1100 });
      assert.equal(r.ok, false); assert.match(r.why, /ein anderer Abgleich läuft noch|Zeitgrenze/);
      assert.equal(writes.length + writes2.length, 0, "kein Schreiben, während der stündliche Lauf arbeitet");
      at(20000); assert.equal(await store.acquireLock("challenge-seats", 8000), null, "die Sperre gehört weiter dem stündlichen Lauf");
    } finally { await store.releaseLock("challenge-seats", hourly); }
    await withBlobs(async (b) => {
      at(0); const h = await store.acquireLock("challenge-seats", 25000); assert.ok(h);
      const rec = await b.open("locks").get("challenge-seats", { type: "json" });
      assert.equal(rec.until - rec.at, 25000, "der Halter trägt seine Frist ein");
      at(9000); assert.equal(await store.acquireLock("challenge-seats", 8000), null);
      at(25500); const t = await store.acquireLock("challenge-seats", 8000); assert.ok(t, "nach der Frist des Halters übernommen");
      await store.releaseLock("challenge-seats", h);
      assert.equal(await store.acquireLock("challenge-seats", 8000), null, "der alte Halter gibt die übernommene Sperre nicht frei");
      await store.releaseLock("challenge-seats", t);
      /* Älterer Eintrag ohne until: Zeitpunkt plus die eigene Frist, wie bisher */
      await b.open("locks").setJSON("alt-ohne-frist", { owner: "alt", at: BEFORE });
      at(9000); assert.equal(await store.acquireLock("alt-ohne-frist", 25000), null); assert.ok(await store.acquireLock("alt-ohne-frist", 8000));
      /* Feste Fristen (Gutschein, Buchungen, Webhook): unverändert */
      at(0); assert.ok(await store.acquireLock("gift-redeem/TESTCODE", 60000));
      at(59000); assert.equal(await store.acquireLock("gift-redeem/TESTCODE", 60000), null);
      at(60500); assert.ok(await store.acquireLock("gift-redeem/TESTCODE", 60000));
    });
  } finally { clock(BEFORE); }
});

test("F5 Meldung beim Schließen: Grund der Runde, die geschlossen hat, nach dem Anmeldeschluss kein Rat, den Link wieder zu öffnen", async () => {
  await reset(); await fill(20);
  link.onGet = () => fill(1, "nachzaehlen", 2); // während der ersten Runde kommt in Welle 2 ein Platz dazu, es gibt eine zweite Runde
  const r = await seats.syncSeats("Kauf über Stripe", BEFORE, { added: true });
  assert.deepEqual(r.waves.map(x => [x.wave, x.action, x.why]), [[1, "close", "alle 20 Plätze vergeben"], [2, "limit", "19 Plätze frei"]]);
  assert.deepEqual(subjects(), [`${tag(1)}: Stripe-Link geschlossen`]);
  assert.match(mails[0].html, /Grund: alle 20 Plätze vergeben\./); assert.doesNotMatch(mails[0].html, /Link ist geschlossen\./);
  assert.match(mails[0].html, /Bei Bedarf in Stripe das Limit erhöhen und den Link aktivieren/, "vor dem Anmeldeschluss bleibt der Rat");
  await reset(); await fill(3);
  await seats.syncSeats("Anmeldeschluss", AFTER);
  assert.deepEqual(subjects(), [`${tag(1)}: Stripe-Link geschlossen`]); assert.match(mails[0].html, /Grund: Anmeldeschluss vorbei\./);
  assert.doesNotMatch(mails[0].html, /Limit erhöhen|Link aktivieren/, "der nächste Lauf schlösse ihn sofort wieder");
  assert.match(mails[0].html, /Die Anmeldung für den Start am 02\.01\. ist vorbei, der Link bleibt geschlossen\./);
});

test("F6 /challenge/coach Eintragen: der Haken nennt das Ende des Angebots aus WAVES, kein festes Datum", () => {
  const ui = UI();
  assert.equal(WAVES[WAVES.length - 1].signupUntil.replace(/^\S+\s+/, ""), "14.01.2027");
  assert.ok(ui.includes('const OFFER_UNTIL = WAVES[WAVES.length - 1].signupUntil.replace(/^\\S+\\s+/, "");'));
  assert.ok(ui.includes("<span>Der Vertrag mit 12 Monaten ist bis {OFFER_UNTIL} abgeschlossen, in Magicline angelegt und unterschrieben.</span>"));
  assert.doesNotMatch(ui, /ist bis 31\.12\. abgeschlossen/);
});

test("F7 Code über 100 Prozent: no_payment_required zählt bei der Challenge wie bezahlt, im Webhook und im stündlichen Lauf, andere Produkte unverändert", async () => {
  await reset(); link.count = 5;
  const free = (id, email, name) => ({ ...session(id, email, name), payment_status: "no_payment_required", amount_total: 0 });
  let j = await signed("checkout.session.completed", free("cs_test_frei_eins", "fiona.frei@example.com", "Fiona Frei"));
  assert.deepEqual([j.challenge?.outcome, j.challengePending], ["participant", undefined]);
  assert.ok(await store.getChallengeBuyer("fiona.frei@example.com")); assert.deepEqual(await store.listChallengeHolds(), [], "kein offener Vorbehalt, den keine Zahlung je klärt");
  assert.ok(subjects().includes(CONFIRM));
  /* Ein offener Vorbehalt aus der Zeit davor: der stündliche Lauf macht ihn zum Teilnehmer (sessionPaymentState) */
  sessions.cs_test_frei_alt = { ...free("cs_test_frei_alt", "felix.frei@example.com", "Felix Frei"), payment_intent: null };
  await store.saveChallengeHold({ sessionId: "cs_test_frei_alt", kind: "offen", name: "Felix Frei", at: new Date().toISOString() });
  assert.match(await plaetze.hourly(new Date("2026-12-22T09:50:00Z")), /offen geklärt 1/);
  assert.ok(await store.getChallengeBuyer("felix.frei@example.com")); assert.deepEqual(await store.listChallengeHolds(), []);
  /* Andere Produkte wie bisher: ohne Zahlung kein Guthaben */
  j = await signed("checkout.session.completed", { id: "cs_test_shop_frei", object: "checkout.session", mode: "payment", metadata: { product_id: "drop-in" }, payment_status: "no_payment_required", amount_total: 0, customer_details: { email: "sam.shop@example.com", name: "Sam Shop" } });
  assert.equal(j.ignored, "not a paid shop purchase"); assert.equal(await store.getTicket("sam.shop@example.com"), null);
  const hook = readFileSync(new URL("../netlify/functions/stripe-webhook.mts", import.meta.url), "utf8");
  assert.equal((hook.match(/challengePaid\(s\)/g) || []).length, 2, "nur die beiden Wege der Challenge");
});

test("F8 /challenge/coach Übernehmen: E-Mail mit Platz wird Doppelkauf mit Hinweis, ging die Bestätigung nicht raus, sagt die Antwort das", async () => {
  await reset(); link.count = 6;
  const t = plan.coachAccess.token();
  await store.saveChallengeBuyer({ email: "doro@example.com", name: "Doro Da", sessionId: "cs_test_doro_eins", paidAt: new Date().toISOString() });
  sessions.cs_test_doro_zwei = { ...session("cs_test_doro_zwei", "doro@example.com", "Doro Da", false), payment_intent: { id: "pi_d", status: "processing" } };
  await signed("checkout.session.completed", sessions.cs_test_doro_zwei);
  sessions.cs_test_doro_zwei = { ...session("cs_test_doro_zwei", "doro@example.com", "Doro Da"), payment_intent: { id: "pi_d", status: "succeeded" } };
  let r = await coachPost({ t, action: "confirm", hid: (await coachPost({ t, action: "list" })).j.holds[0].hid });
  assert.equal(r.status, 200);
  assert.equal(r.j.note, "Die Zahlung ist da, aber diese E-Mail hat schon einen Platz. Der Kauf zählt jetzt als weiterer Kauf mit derselben E-Mail, bitte in Stripe erstatten und hier freigeben.");
  assert.deepEqual([(await store.listChallengeHolds()).map(h => h.kind), r.j.mailed], [["doppelkauf"], undefined]);
  await reset(); link.count = 6;
  sessions.cs_test_mia_mailfrei = { ...session("cs_test_mia_mailfrei", "mia.mailfrei@example.com", "Mia Mailfrei", false), payment_intent: { id: "pi_m", status: "processing" } };
  await signed("checkout.session.completed", sessions.cs_test_mia_mailfrei);
  sessions.cs_test_mia_mailfrei = { ...session("cs_test_mia_mailfrei", "mia.mailfrei@example.com", "Mia Mailfrei"), payment_intent: { id: "pi_m", status: "succeeded" } };
  mailFail = (m) => JSON.stringify(m.to).includes("mia.mailfrei");
  r = await coachPost({ t, action: "confirm", hid: (await coachPost({ t, action: "list" })).j.holds[0].hid });
  assert.deepEqual([r.status, r.j.mailed, r.j.note], [200, false, undefined]);
  assert.ok(await store.getChallengeBuyer("mia.mailfrei@example.com")); assert.deepEqual(await store.listChallengeHolds(), []);
  mailFail = null;
  const ui = UI();
  assert.ok(ui.includes('onDone(r.d.note || (mode === "confirm" ? (r.d.mailed === false ? "Eingetragen, aber die Mail ging nicht raus. Bitte den Link in den Hub selbst schicken." : `${h.name || "Die Person"} ist jetzt Teilnehmer, die Bestätigung ist unterwegs.`)'));
});

test("F9 Entfernter Platz: ein spätes Ereignis derselben Sitzung legt weder Platz noch Vorbehalt neu an, ohne Mails und Abgleich, ein neuer Kauf schon", async () => {
  await reset(); link.count = 5;
  const email = "rosa.raus@example.com", s1 = session("cs_test_rosa", email, "Rosa Raus");
  await signed("checkout.session.completed", s1);
  const t = plan.coachAccess.token();
  assert.equal((await coachPost({ t, action: "remove", who: store.challengePersonId(email) })).status, 200);
  assert.equal(await store.isRemovedSession(email, "cs_test_rosa"), true);
  mails.length = 0; const n = writes.length + writes2.length;
  assert.equal((await signed("checkout.session.completed", s1)).challenge.outcome, "removed", "Stripe liefert neu");
  assert.equal((await signed("checkout.session.async_payment_succeeded", s1)).challenge.outcome, "removed");
  assert.equal((await signed("checkout.session.completed", { ...s1, payment_status: "unpaid" })).challengePending.outcome, "removed");
  assert.equal(await store.getChallengeBuyer(email), null); assert.deepEqual(await store.listChallengeHolds(), []);
  assert.deepEqual([mails.length, writes.length + writes2.length, await store.challengeLocked(email)], [0, n, true], "keine Mails, kein Abgleich, alter Link bleibt gesperrt");
  const j = await signed("checkout.session.completed", session("cs_test_rosa_neu", email, "Rosa Raus"));
  assert.equal(j.challenge.outcome, "participant"); assert.equal(await store.challengeLocked(email), false, "neue Sitzung, neuer Platz");
});

test("F10 Vertragsweg: dieselbe Person mit anderer Schreibweise der Adresse überschreibt keinen Teilnehmer", async () => {
  await reset();
  await store.saveChallengeBuyer({ email: "anna.bauer@example.com", name: "Anna Bauer", sessionId: "cs_test_anna_bauer", paidAt: new Date().toISOString() });
  const r = await enrol.enrolByContract({ name: "Anna Bauer", email: "Anna.Bauer+studio@example.com", tariff: "SKILL 12 Monate", source: "studio" }, BEFORE);
  assert.equal(r.status, "exists");
  assert.deepEqual(await store.getChallengeBuyer("anna.bauer@example.com").then(b => [b.sessionId, b.via]), ["cs_test_anna_bauer", undefined], "der Kauf über Stripe bleibt stehen");
  await store.saveChallengeHold({ sessionId: "pruefung-test-anna", kind: "pruefung", name: "Anna Bauer", at: new Date().toISOString(), email: "anna.bauer+online@example.com", tariff: "SKILL 12 Monate" });
  assert.equal((await enrol.confirmReviewHold((await store.listChallengeHolds())[0].hid, BEFORE)).status, "exists");
  assert.deepEqual(await store.listChallengeHolds(), [], "Vorbehalt aufgeräumt");
  assert.equal((await store.getChallengeBuyer("anna.bauer@example.com")).sessionId, "cs_test_anna_bauer");
});

test("F11 /challenge/coach Plan: läuft das Entfernen schon (Merker), kein Plan und kein mailedAt", async () => {
  await reset();
  const now = new Date().toISOString(), t = plan.coachAccess.token();
  const day = ["Haferflocken mit Beeren", "", "Reis mit Huhn und Gemüse", "", "Lachs mit Kartoffeln"];
  const body = (who) => ({ t, action: "save", who, release: true, plan: { kcal: 2200, proteinG: 160, fatG: 70, carbsG: 230, days: Array.from({ length: 7 }, () => day), note: "" } });
  await store.saveChallengeBuyer({ email: "paul.plan@example.com", name: "Paul Plan", sessionId: "cs_test_paul", paidAt: now });
  await store.markChallengeRemoved("paul.plan@example.com", "cs_test_paul"); // removePerson hat begonnen, der Platz steht noch
  let r = await coachPost(body(store.challengePersonId("paul.plan@example.com")));
  assert.deepEqual([r.status, r.j.error], [409, "Dieser Teilnehmer ist nicht mehr in der Liste."]);
  assert.equal(await store.getChallengePlan("paul.plan@example.com"), null, "kein Plan für eine Person, die gerade entfernt wird");
  await store.saveChallengeBuyer({ email: "pia.plan@example.com", name: "Pia Plan", sessionId: "cs_test_pia", paidAt: now });
  mailHook = async (m) => { if (m.subject === "Dein Ernährungsplan ist fertig") await store.markChallengeRemoved("pia.plan@example.com", "cs_test_pia"); };
  r = await coachPost(body(store.challengePersonId("pia.plan@example.com")));
  assert.deepEqual([r.status, r.j.mailed], [200, true]);
  assert.equal((await store.getChallengePlan("pia.plan@example.com")).mailedAt, undefined, "Entfernen begann während der Mail: kein mailedAt");
});

test("F12 /challenge/coach Prüfung nach dem Start: Eintragen nur vorschlagen, solange es im Studio geht, danach informieren und freigeben", async () => {
  await reset();
  await store.saveChallengeHold({ sessionId: "pruefung-test-spaet", kind: "pruefung", name: "Selma Spät", at: new Date().toISOString(), email: "selma.spaet@example.com", tariff: "SKILL 12 Monate" });
  const hid = (await store.listChallengeHolds())[0].hid;
  try {
    clock(Date.parse("2027-01-05T10:00:00Z"));
    let r = await coachPost({ t: plan.coachAccess.token(), action: "confirm", hid });
    assert.equal(r.status, 409); assert.match(r.j.error, /^Die Runde mit Start 02\.01\. läuft schon\. Ist der Vertrag echt, die Person unten als Teilnehmer über Mitgliedschaft eintragen/);
    clock(Date.parse("2027-01-17T10:00:00Z"));
    const t = plan.coachAccess.token();
    r = await coachPost({ t, action: "confirm", hid });
    assert.deepEqual([r.status, r.j.error], [409, "Eintragen ging bis zum letzten Start am 16.01.2027. Bitte die Person informieren und diesen Vorbehalt freigeben."]);
    assert.equal((await coachPost({ t, action: "add", name: "Selma Spät", email: "selma.spaet@example.com", tariff: "SKILL 12 Monate" })).status, 409, "Eintragen geht dann wirklich nicht mehr");
    assert.equal(await store.getChallengeBuyer("selma.spaet@example.com"), null);
  } finally { clock(BEFORE); }
  assert.ok(UI().includes('h.kind === "pruefung" ? "In Magicline geprüft. Der Vertrag ist nicht echt oder kann nicht mehr eingetragen werden."'), "Haken beim Freigeben ohne falsche Aussage");
});

/* ---------- Prüfung 21.12.2026 (P1 bis P9) ---------- */
const STAFF_NEW = "Six Week Challenge: neuer Platz bezahlt", DOPPEL = "Six Week Challenge: weiterer Kauf mit derselben E-Mail";
const ago = (ms) => new Date(Date.now() - ms).toISOString();
const count = (subject) => subjects().filter(x => x === subject).length;
/** Sitzung bei Stripe als bezahlt hinterlegen (für sessionPaymentState) */
const paid = (id, email, name, wave = 1) => (sessions[id] = { ...session(id, email, name, true, wave), payment_intent: { id: "pi_" + id, status: "succeeded" } });
/** Warten, bis f() wahr ist */
const until = async (f, ms = 3000) => { const end = Date.now() + ms; while (!(await f())) { if (Date.now() > end) throw new Error("Zeitgrenze im Test"); await sleep(20); } };
/** fn mit der Uhr der Functions auf t, danach wieder BEFORE */
const at = async (t, fn) => { clock(t); try { return await fn(); } finally { clock(BEFORE); } };

test("P1 Mails nachholen: mailPending mit altem Anspruch bekommt ohne Ereignis von Stripe stündlich genau eine Bestätigung und eine Meldung, ein frischer Anspruch wartet", async () => {
  await reset(); link.count = 6;
  const old = ago(10 * 60000), fresh = ago(60000);
  await store.saveChallengeBuyer({ email: "ole.offen@example.com", name: "Ole Offen", sessionId: "cs_test_ole_nach", paidAt: old, mailPending: true, mailClaimAt: old });
  await store.saveChallengeBuyer({ email: "fia.frisch@example.com", name: "Fia Frisch", sessionId: "cs_test_fia_frisch", paidAt: fresh, mailPending: true, mailClaimAt: fresh });
  await store.saveChallengeBuyer({ email: "dirk.da@example.com", name: "Dirk Da", sessionId: "cs_test_dirk_eins", paidAt: old });
  await store.saveChallengeHold({ sessionId: "cs_test_dirk_zwei", kind: "doppelkauf", name: "Dirk Da", at: old, mailPending: true, mailClaimAt: old });
  paid("cs_test_ole_nach", "ole.offen@example.com", "Ole Offen"); paid("cs_test_fia_frisch", "fia.frisch@example.com", "Fia Frisch"); paid("cs_test_dirk_zwei", "dirk.da@example.com", "Dirk Da");
  let out = await plaetze.hourly(new Date(Date.now()));
  assert.deepEqual([count(CONFIRM), count(STAFF_NEW), count(DOPPEL)], [2, 2, 1], "Ole und der Doppelkauf von Dirk, je eine Bestätigung und eine Meldung ans Team");
  assert.match(out, /^offen geklärt 0, Mails nachgeholt 2, Abgleich /);
  assert.deepEqual([purchase.MAIL_CLAIM_MS, purchase.RESEND_MAX], [5 * 60000, 5]);
  assert.ok(mails.some(m => m.subject === CONFIRM && JSON.stringify(m.to).includes("ole.offen")));
  assert.ok(!mails.some(m => JSON.stringify(m).includes("fia.frisch")), "frischer Anspruch: ein anderer Lauf schickt gerade");
  const ole = await store.getChallengeBuyer("ole.offen@example.com"), dk = await store.getChallengeHold("cs_test_dirk_zwei");
  assert.deepEqual([ole.mailPending, ole.mailClaimAt, dk.kind, dk.mailPending, dk.mailClaimAt], [undefined, undefined, "doppelkauf", undefined, undefined]);
  mails.length = 0;
  assert.match(await plaetze.hourly(new Date(Date.now())), /Mails nachgeholt 0/); assert.equal(mails.length, 0, "der zweite Lauf schickt nichts");
  /* Ist der Anspruch von Fia verwaist (älter als MAIL_CLAIM_MS), holt der Lauf auch sie nach, einmal */
  out = await at(Date.now() + purchase.MAIL_CLAIM_MS, () => plaetze.hourly(new Date(Date.now())));
  assert.match(out, /Mails nachgeholt 1/); assert.deepEqual([count(CONFIRM), count(STAFF_NEW)], [1, 1]);
  assert.equal((await store.getChallengeBuyer("fia.frisch@example.com")).mailPending, undefined);
  /* Höchstens RESEND_MAX je Lauf, der Rest kommt in der nächsten Stunde */
  await reset(); mails.length = 0;
  for (let i = 0; i < 7; i++) { await store.saveChallengeBuyer({ email: `viele${i}@example.com`, name: `Viele ${i}`, sessionId: `cs_test_viele_${i}`, paidAt: old, mailPending: true }); paid(`cs_test_viele_${i}`, `viele${i}@example.com`, `Viele ${i}`); }
  assert.match(await plaetze.hourly(new Date(Date.now())), /Mails nachgeholt 5/); assert.equal(count(CONFIRM), 5);
  assert.match(await plaetze.hourly(new Date(Date.now())), /Mails nachgeholt 2/); assert.equal(count(CONFIRM), 7);
});

test("P1 Mails genau einmal: zwei Aufrufe derselben neuen Sitzung mit langsamen Mails schicken eine Bestätigung, ein neuer Doppelkauf hält den Anspruch", async () => {
  /* a. beide starten zugleich (Webhook und stündlicher Lauf): nur der erste legt an, der zweite entscheidet unter der Sperre neu */
  await reset(); link.count = 5;
  mailHook = () => sleep(120);
  const s1 = session("cs_test_gleich_eins", "gina.gleich@example.com", "Gina Gleich");
  const both = await Promise.all([purchase.handleChallengePurchase(s1), purchase.handleChallengePurchase(s1)]);
  assert.deepEqual(both.map(x => x.outcome).sort(), ["already", "participant"]);
  assert.deepEqual([count(CONFIRM), count(STAFF_NEW), await store.countChallengeSeats()], [1, 1, 1], "eine Bestätigung, eine Meldung, ein Platz");
  assert.deepEqual(Object.keys(await store.getChallengeBuyer("gina.gleich@example.com")).filter(k => k.startsWith("mail")), [], "danach weder mailPending noch mailClaimAt");
  /* b. Stripe liefert neu, während der erste Lauf noch die Mails schickt */
  await reset(); link.count = 5;
  const s2 = session("cs_test_gleich_zwei", "hugo.hinterher@example.com", "Hugo Hinterher");
  let started = false, second = null;
  mailHook = async (m) => { if (!started && m.subject === CONFIRM) { started = true; second = await purchase.handleChallengePurchase(s2); } await sleep(60); };
  const first = await purchase.handleChallengePurchase(s2);
  assert.deepEqual([first.outcome, first.customer, second?.outcome, second?.customer, second?.staff], ["participant", true, "already", false, false]);
  assert.deepEqual([count(CONFIRM), count(STAFF_NEW)], [1, 1], "der zweite Lauf verliert den Anspruch und schickt nichts");
  /* c. zwei Sitzungen derselben E-Mail zugleich: ein Teilnehmer und ein Doppelkauf, kein überschriebener Platz */
  await reset(); link.count = 6; mailHook = () => sleep(50);
  const [x, y] = await Promise.all([purchase.handleChallengePurchase(session("cs_test_zwei_a", "zora.zwei@example.com", "Zora Zwei")), purchase.handleChallengePurchase(session("cs_test_zwei_b", "zora.zwei@example.com", "Zora Zwei"))]);
  assert.deepEqual([x.outcome, y.outcome].sort(), ["doppelkauf", "participant"]); assert.equal(await store.countChallengeSeats(), 2);
  /* d. ein neuer Doppelkauf trägt mailPending und den Anspruch des anlegenden Laufs, solange die Mails laufen */
  await reset(); link.count = 6;
  await signed("checkout.session.completed", session("cs_test_dk_neu_eins", "dana.neu@example.com", "Dana Neu"));
  let during = null;
  mailHook = async (m) => { if (!during && m.subject === CONFIRM) during = await store.getChallengeHold("cs_test_dk_neu_zwei"); };
  const j = await signed("checkout.session.completed", session("cs_test_dk_neu_zwei", "dana.neu@example.com", "Dana Neu"));
  assert.equal(j.challenge.outcome, "doppelkauf");
  assert.equal(during?.mailPending, true); assert.ok(Math.abs(Date.now() - Date.parse(during?.mailClaimAt)) < 60000, "der anlegende Lauf hält den Anspruch");
  const h = await store.getChallengeHold("cs_test_dk_neu_zwei");
  assert.deepEqual([h.kind, h.mailPending, h.mailClaimAt], ["doppelkauf", undefined, undefined]);
});

test("P1 Doppelkauf: wird der Vorbehalt während der Mails freigegeben, schreibt der Kauf ihn nicht zurück", async () => {
  /* Arbeitsspeicher: Freigabe während der Mails */
  await reset(); link.count = 6;
  await signed("checkout.session.completed", session("cs_test_rel_mem_eins", "rita.release@example.com", "Rita Release"));
  mailHook = async (m) => { if (m.subject === DOPPEL) await store.deleteChallengeHoldOf("cs_test_rel_mem_zwei"); };
  await signed("checkout.session.completed", session("cs_test_rel_mem_zwei", "rita.release@example.com", "Rita Release"));
  assert.equal(await store.getChallengeHold("cs_test_rel_mem_zwei"), null);
  /* Netlify Blobs: Freigabe genau zwischen dem Lesen und dem Schreiben nach den Mails */
  await reset();
  await withBlobs(async (b) => {
    await signed("checkout.session.completed", session("cs_test_rel_eins", "rea.release@example.com", "Rea Release"));
    const key = "vorbehalt/" + store.hashKey("cs_test_rel_zwei");
    let armed = false;
    mailHook = async (m) => { if (m.subject === DOPPEL) armed = true; };
    b.fail.write = (name, k) => { if (armed && name === "challenge" && k === key) { armed = false; b.open("challenge").delete(k); } return false; };
    const j = await signed("checkout.session.completed", session("cs_test_rel_zwei", "rea.release@example.com", "Rea Release"));
    assert.equal(j.challenge.outcome, "doppelkauf"); assert.equal(count(DOPPEL), 1);
    assert.equal(await store.getChallengeHold("cs_test_rel_zwei"), null, "freigegeben bleibt freigegeben");
    assert.equal(await store.countChallengeSeats(), 1, "nur der Teilnehmer zählt");
    assert.equal(await store.patchChallengeHold("cs_test_rel_zwei", h => { h.name = "x"; }), false, "ein fehlender Vorbehalt entsteht durch patchChallengeHold nie neu");
    assert.equal(await store.getChallengeHold("cs_test_rel_zwei"), null);
  });
});

test("P1 /challenge/coach Übernehmen: bricht die Function nach dem Speichern ab, holt der stündliche Lauf Bestätigung und Meldung genau einmal nach", async () => {
  await reset(); link.count = 6;
  const email = "kai.kill@example.com", id = "cs_test_kai_kill";
  sessions[id] = { ...session(id, email, "Kai Kill", false), payment_intent: { id: "pi_kill", status: "processing" } };
  await signed("checkout.session.completed", sessions[id]);
  paid(id, email, "Kai Kill");
  const t = plan.coachAccess.token(), hid = (await coachPost({ t, action: "list" })).j.holds[0].hid;
  mails.length = 0; pdfHang = true;
  coachPost({ t, action: "confirm", hid }); // bleibt beim PDF stehen, nach dem Speichern läuft nichts mehr
  await until(async () => !!(await store.getChallengeBuyer(email)) && (await store.listChallengeHolds()).length === 0);
  pdfHang = false;
  const b = await store.getChallengeBuyer(email);
  assert.deepEqual([b.mailPending, mails.length], [true, 0], "Platz gespeichert, Vorbehalt weg, noch keine Mail");
  const soon = await plaetze.hourly(new Date(Date.now()));
  assert.equal(mails.length, 0, "der Anspruch des abgebrochenen Laufs ist noch frisch");
  const out = await at(Date.now() + 6 * 60000, () => plaetze.hourly(new Date(Date.now())));
  assert.deepEqual([count(CONFIRM), count(STAFF_NEW)], [1, 1], "Bestätigung an den Käufer und Auftrag ans Team");
  assert.match(soon, /^offen geklärt 0, Mails nachgeholt 0/); assert.match(out, /Mails nachgeholt 1/);
  assert.equal(typeof b.mailClaimAt, "string", "der anlegende Lauf hielt den Anspruch");
  assert.equal((await store.getChallengeBuyer(email)).mailPending, undefined);
  mails.length = 0; await plaetze.hourly(new Date(Date.now()));
  assert.equal(mails.length, 0, "danach nie wieder");
});

test("P2 Anmeldeschluss trotz unlesbarer Teilnehmerliste: der Link der Welle schließt um 24 Uhr, Welle 2 bleibt unberührt, Fehler als Meldung", async () => {
  await reset();
  await withBlobs(async (b) => {
    await fill(3); await fill(1, "zwei", 2);
    const bad = (await b.open("challenge").list({ prefix: "kauf/" })).blobs[0].key;
    b.fail.read = (name, key) => name === "challenge" && key === bad;
    const out = await schluss.closeAtDeadline(new Date("2026-12-31T23:00:00Z"));
    assert.deepEqual(writes, [{ active: "false", inactive_message: seats.closedMessage(WAVES[0]) }], "geschlossen mit dem Text zum Anmeldeschluss");
    assert.equal(out, "error Welle 1 close, Welle 2 none");
    assert.deepEqual([writes2, link.active, link2.active], [[], false, true], "Welle 2 vor ihrem Anmeldeschluss: weder Limit noch Text");
    assert.deepEqual(subjects(), [`${tag(1)}: Stripe-Link geschlossen`, "Six Week Challenge: Plätze im Stripe-Link nicht abgeglichen"]);
    assert.match(mails[0].html, /Grund: Anmeldeschluss vorbei\./); assert.match(mails[0].html, /Belegte Plätze unbekannt, die Teilnehmerliste ließ sich nicht vollständig lesen\./);
    assert.doesNotMatch(mails[0].html, /von 20 Plätzen belegt/, "keine geratene Zahl"); assert.match(mails[0].html, /der Link bleibt geschlossen\./);
    assert.match(mails[1].html, /Teilnehmerliste nicht vollständig lesbar/); assert.match(mails[1].html, /Belegte Plätze unbekannt\./);
    /* Lauf um 23:05: der Link ist zu, nichts zu schreiben, Meldungen nur um 23:00 und 23:30 */
    mails.length = 0;
    assert.equal(await schluss.closeAtDeadline(new Date("2026-12-31T23:05:00Z")), "error Welle 1 none, Welle 2 none");
    assert.deepEqual([writes.length, writes2.length, mails.length], [1, 0, 0]);
    /* Der stündliche Lauf nach dem Anmeldeschluss schließt genauso */
    b.fail.read = null; await reset(); await fill(2);
    b.fail.read = (name, key) => name === "challenge" && key.startsWith("kauf/");
    assert.match(await plaetze.hourly(new Date("2027-01-01T00:50:00Z")), /Abgleich error$/);
    assert.deepEqual([writes, link.active], [[{ active: "false", inactive_message: seats.closedMessage(WAVES[0]) }], false]);
  });
});

test("P2 Teilnehmerliste: in der Runde unlesbar heißt kein Limit und ein Fehler, nur vor der Sperre unlesbar ein normales Limit, an der Zeitgrenze keine geratene Meldung voll", async () => {
  await reset();
  await withBlobs(async (b) => {
    await fill(3);
    const bad = (await b.open("challenge").list({ prefix: "kauf/" })).blobs[0].key;
    /* Nur vor der Sperre unlesbar (beide Zählungen dort), in der Runde wieder lesbar: normales Limit */
    let left = 2;
    b.fail.read = (name, key) => name === "challenge" && key === bad && left-- > 0;
    let r = await seats.syncSeats("Test", BEFORE);
    assert.deepEqual(writes, [{ "restrictions[completed_sessions][limit]": "21", inactive_message: seats.fullMessage(WAVES[0]) }]);
    assert.deepEqual([r.ok, r.action, r.taken, mails.length], [true, "limit", 3, 0]);
    /* Vor der Sperre lesbar, in der Runde nicht mehr: kein Limit, Fehler */
    await fill(1, "neu"); writes.length = 0;
    let reads = 0;
    b.fail.read = (name, key) => name === "challenge" && key === bad && ++reads > 1;
    r = await seats.syncSeats("Kauf über Stripe", BEFORE);
    assert.deepEqual([writes.length, writes2.length], [0, 0], "kein Limit auf eine geratene Zahl");
    assert.deepEqual([r.ok, r.action, r.why], [false, "error", "Teilnehmerliste nicht vollständig lesbar"]);
    assert.deepEqual(r.waves.map(x => [x.wave, x.action, x.why, x.taken]), [[1, "none", "Teilnehmerliste nicht vollständig lesbar", null], [2, "none", "Teilnehmerliste nicht vollständig lesbar", null]]);
    assert.deepEqual(subjects(), ["Six Week Challenge: Plätze im Stripe-Link nicht abgeglichen"]);
    /* Zeitgrenze: 19 lesbar und einer unlesbar wären geraten 20, das ist keine Meldung voll */
    await fill(16, "fast"); link.hang = true; mails.length = 0;
    b.fail.read = (name, key) => name === "challenge" && key === bad;
    r = await seats.syncSeats("Kauf über Stripe", BEFORE, { added: true, wave: 1, budgetMs: 80 });
    assert.equal(r.ok, false); link.hang = false; await sleep(250);
    assert.ok(!subjects().some(x => /alle 20 Plätze vergeben|überbucht/.test(x)), "keine Meldung voll aus einer geratenen Zahl");
  });
});

test("P3 Offene Zahlung: scheitert das Speichern des Vorbehalts, wirft der Webhook ohne Meldung und markEvent, die neue Lieferung hält den Platz mit einer Meldung", async () => {
  await reset(); link.count = 6;
  await withBlobs(async (b) => {
    b.fail.write = (name, key) => name === "challenge" && key.startsWith("vorbehalt/");
    const evt = "evt_test_offen_speichern", s1 = { ...session("cs_test_offen_speichern", "olga.offen@example.com", "Olga Offen", false), payment_intent: { id: "pi_olga", status: "processing" } };
    await assert.rejects(signed("checkout.session.completed", s1, evt), /Speicher antwortet 500/, "der Webhook antwortet 500");
    assert.deepEqual([await store.seenEvent(evt), (await store.listChallengeHolds()).length, mails.length, writes.length + writes2.length], [false, 0, 0, 0], "kein markEvent, kein Vorbehalt, keine Meldung, kein Abgleich");
    b.fail.write = null;
    const j = await signed("checkout.session.completed", s1, evt);
    assert.equal(j.challengePending.hold, true);
    assert.deepEqual((await store.listChallengeHolds()).map(h => h.kind), ["offen"]);
    assert.deepEqual(subjects(), ["Six Week Challenge: Zahlung noch offen, Platz vorbehalten"], "genau eine Meldung, nach dem Speichern");
    assert.deepEqual([await store.seenEvent(evt), link.limit], [true, 6 + 19]);
  });
});

test("P4 Lesefehler gelten nie als kein Eintrag: kein Überschreiben, kein neuer entfernter Platz, keine falsche Meldung, die neue Lieferung klappt", async () => {
  await reset(); link.count = 6;
  await withBlobs(async (b) => {
    const email = "lea.lesen@example.com", key = "kauf/" + store.hashKey(store.personKey(email));
    await store.saveChallengeBuyer({ email, name: "Lea Lesen", sessionId: "cs_test_lea_eins", paidAt: new Date().toISOString() });
    b.fail.read = (name, k) => name === "challenge" && k === key;
    const evt = "evt_test_lesen", s2 = session("cs_test_lea_zwei", email, "Lea Lesen");
    await assert.rejects(signed("checkout.session.completed", s2, evt), /Lesefehler/);
    b.fail.read = null;
    assert.equal((await store.getChallengeBuyer(email)).sessionId, "cs_test_lea_eins", "der Platz wird nicht überschrieben");
    assert.deepEqual([(await store.listChallengeHolds()).length, mails.length, await store.seenEvent(evt)], [0, 0, false], "nichts gespeichert, keine Mail, Stripe liefert neu");
    const j = await signed("checkout.session.completed", s2, evt);
    assert.equal(j.challenge.outcome, "doppelkauf"); assert.deepEqual([count(CONFIRM), count(DOPPEL)], [1, 1]);
    /* Merker eines entfernten Platzes unlesbar: kein neuer Platz aus der alten Sitzung */
    const gone = "gero.gone@example.com", mark = "entfernt/" + store.hashKey(store.personKey(gone));
    await store.markChallengeRemoved(gone, "cs_test_gero");
    b.fail.read = (name, k) => name === "challenge" && k === mark; mails.length = 0;
    await assert.rejects(signed("checkout.session.completed", session("cs_test_gero", gone, "Gero Gone")), /Lesefehler/);
    await assert.rejects(signed("checkout.session.completed", session("cs_test_gero", gone, "Gero Gone", false)), /Lesefehler/, "auch die offene Zahlung");
    assert.deepEqual([await store.getChallengeBuyer(gone), (await store.listChallengeHolds()).length, mails.length], [null, 1, 0]);
    /* Vorbehalt unlesbar bei fehlgeschlagener Zahlung: wirft, statt "kein Platz vorbehalten" zu melden */
    const hk = "vorbehalt/" + store.hashKey("cs_test_lea_zwei");
    b.fail.read = (name, k) => name === "challenge" && k === hk;
    await assert.rejects(signed("checkout.session.async_payment_failed", session("cs_test_lea_zwei", email, "Lea Lesen", false)), /Lesefehler/);
    b.fail.read = null;
    assert.deepEqual([!!(await store.getChallengeHold("cs_test_lea_zwei")), mails.length], [true, 0]);
    assert.equal((await signed("checkout.session.completed", session("cs_test_gero", gone, "Gero Gone"))).challenge.outcome, "removed", "wieder lesbar: entfernt bleibt entfernt");
  });
});

test("P5 Meldung nach dem Anmeldeschluss: bei Fehler und Zeitgrenze kein \"der Link bleibt geschlossen\", nur wenn der Abgleich den Link geschlossen oder geschlossen gesehen hat", async () => {
  const known = "Die Anmeldung für den Start am 02.01. ist vorbei, der Link bleibt geschlossen.", open = "Die Anmeldung für den Start am 02.01. ist vorbei. Den Link bitte nicht wieder öffnen.";
  /* Fehler bei Stripe, Welle 1 voll, nach dem 31.12. */
  await reset({ fail: 500 }); await fill(20);
  await seats.syncSeats("Kauf über Stripe", AFTER, { added: true, wave: 1 });
  assert.deepEqual(subjects(), [`${tag(1)}: alle 20 Plätze vergeben`]); assert.ok(mails[0].html.includes(open)); assert.ok(!mails[0].html.includes("bleibt geschlossen"));
  /* Zeitgrenze */
  await reset({ hang: true }); await fill(20);
  await seats.syncSeats("Kauf über Stripe", AFTER, { added: true, wave: 1, budgetMs: 50 });
  link.hang = false; await sleep(250);
  assert.deepEqual(subjects(), [`${tag(1)}: alle 20 Plätze vergeben`]); assert.ok(mails[0].html.includes(open)); assert.match(mails[0].html, /nicht rechtzeitig geantwortet/);
  /* Stripe hat den Link schon geschlossen (geschlossen gesehen) */
  await reset({ active: false }); await fill(20);
  await seats.syncSeats("Kauf über Stripe", AFTER, { added: true, wave: 1 });
  assert.deepEqual(subjects(), [`${tag(1)}: alle 20 Plätze vergeben`]); assert.ok(mails[0].html.includes(known)); assert.ok(!mails[0].html.includes(open));
  /* Vom Abgleich geschlossen */
  await reset(); await fill(3);
  await seats.syncSeats("Anmeldeschluss", AFTER);
  assert.ok(mails[0].html.includes(known)); assert.ok(!mails[0].html.includes(open));
  /* Vor dem Anmeldeschluss unverändert */
  await reset({ fail: 500 }); await fill(20);
  await seats.syncSeats("Kauf über Stripe", BEFORE, { added: true, wave: 1 });
  assert.match(mails[0].html, /Wird ein Platz frei \(Widerruf, Storno\), öffnet der Server den Link nicht von selbst\. Bei Bedarf in Stripe das Limit erhöhen und den Link aktivieren/);
  assert.ok(!mails[0].html.includes("ist vorbei"));
  for (const x of [known, open]) assert.ok(!/[:\u2013\u2014]| - /.test(x), "nur Punkt und Komma: " + x);
});

test("P6 Entfernte Sitzungen als Liste: nach zwei Entfernen legt ein spätes Ereignis der ersten Sitzung nichts an, ein liegengebliebener Vorbehalt verschwindet", async () => {
  await reset(); link.count = 6;
  const email = "kim.kehr@example.com", t = plan.coachAccess.token(), who = store.challengePersonId(email);
  const s1 = session("cs_test_kim_eins", email, "Kim Kehr"), s2 = session("cs_test_kim_zwei", email, "Kim Kehr");
  await signed("checkout.session.completed", s1);
  assert.equal((await coachPost({ t, action: "remove", who })).status, 200);
  assert.equal((await signed("checkout.session.completed", s2)).challenge.outcome, "participant", "neuer Kauf, neuer Platz");
  assert.equal((await coachPost({ t, action: "remove", who })).status, 200);
  mails.length = 0; const n = writes.length + writes2.length;
  assert.equal((await signed("checkout.session.completed", s1)).challenge.outcome, "removed", "spätes Ereignis der ersten Sitzung");
  assert.deepEqual(await Promise.all(["cs_test_kim_eins", "cs_test_kim_zwei", "cs_test_kim_drei"].map(x => store.isRemovedSession(email, x))), [true, true, false]);
  assert.equal((await signed("checkout.session.async_payment_succeeded", s1)).challenge.outcome, "removed");
  assert.equal((await signed("checkout.session.completed", { ...s1, payment_status: "unpaid" })).challengePending.outcome, "removed");
  assert.deepEqual([await store.getChallengeBuyer(email), (await store.listChallengeHolds()).length, mails.length, writes.length + writes2.length], [null, 0, 0, n]);
  assert.equal(await store.challengeLocked(email), true, "der alte Link bleibt gesperrt");
  /* Liegengebliebener offener Vorbehalt einer entfernten Sitzung: der stündliche Lauf löscht ihn, er zählt nicht mehr */
  await store.saveChallengeHold({ sessionId: "cs_test_kim_eins", kind: "offen", name: "Kim Kehr", at: new Date().toISOString() });
  paid("cs_test_kim_eins", email, "Kim Kehr");
  assert.equal(await store.countChallengeSeats(), 1);
  await plaetze.hourly(new Date(Date.now()));
  assert.deepEqual([await store.countChallengeSeats(), await store.getChallengeBuyer(email), count(CONFIRM)], [0, null, 0], "gelöscht, kein Platz, keine Bestätigung");
  assert.equal(link.limit, 6 + 20, "Stripe darf den Platz wieder verkaufen");
  /* Dasselbe beim Übernehmen auf /challenge/coach: der Hinweis sagt, dass der Vorbehalt schon aufgeräumt ist */
  await store.saveChallengeHold({ sessionId: "cs_test_kim_zwei", kind: "offen", name: "Kim Kehr", at: new Date().toISOString() });
  paid("cs_test_kim_zwei", email, "Kim Kehr");
  const c = await coachPost({ t, action: "confirm", hid: (await coachPost({ t, action: "list" })).j.holds[0].hid });
  assert.deepEqual([c.status, c.j.note, await store.countChallengeSeats()], [200, "Dieser Kauf gehört zu einem entfernten Platz und wird nicht neu eingetragen. Der Vorbehalt ist aufgeräumt, bitte in Stripe prüfen und bei Bedarf erstatten.", 0]);
  /* Die Liste behält die letzten 20, ältere Merker ohne Liste gelten weiter */
  for (let i = 0; i < 25; i++) await store.markChallengeRemoved("liste@example.com", "cs_test_l" + i);
  assert.deepEqual(await Promise.all(["cs_test_l24", "cs_test_l5", "cs_test_l4"].map(x => store.isRemovedSession("liste@example.com", x))), [true, true, false]);
  await withBlobs(async (b) => {
    await b.open("challenge").setJSON("entfernt/" + store.challengePersonId("alt@example.com"), { at: new Date().toISOString(), sessionId: "cs_test_alt" });
    assert.equal(await store.isRemovedSession("alt@example.com", "cs_test_alt"), true);
    await store.markChallengeRemoved("alt@example.com", "cs_test_neu");
    assert.deepEqual((await b.open("challenge").get("entfernt/" + store.challengePersonId("alt@example.com"), { type: "json" })).sessions, ["cs_test_alt", "cs_test_neu"]);
    assert.deepEqual([await store.isRemovedSession("alt@example.com", "cs_test_alt"), await store.isRemovedSession("alt@example.com", "cs_test_neu")], [true, true]);
  });
});

test("P7 /challenge/coach Übernehmen: war die Zahlung schon Teilnehmer, sagt die Antwort das und der Vorbehalt ist weg", async () => {
  await reset(); link.count = 6;
  const email = "ali.already@example.com", id = "cs_test_ali_already";
  await store.saveChallengeBuyer({ email, name: "Ali Already", sessionId: id, paidAt: new Date().toISOString() });
  await store.saveChallengeHold({ sessionId: id, kind: "offen", name: "Ali Already", at: new Date().toISOString() });
  paid(id, email, "Ali Already");
  const t = plan.coachAccess.token(), hid = (await coachPost({ t, action: "list" })).j.holds[0].hid;
  mails.length = 0;
  const r = await coachPost({ t, action: "confirm", hid });
  assert.equal(r.status, 200);
  assert.equal(r.j.note, "Diese Zahlung war schon als Teilnehmer eingetragen. Der Vorbehalt ist aufgeräumt.");
  assert.deepEqual([await store.listChallengeHolds(), r.j.mailed, count(CONFIRM)], [[], undefined, 0]);
  assert.ok(!/[:\u2013\u2014]| - /.test(r.j.note), "nur Punkt und Komma");
  assert.ok(UI().includes("onDone(r.d.note ||"), "die Seite zeigt den Hinweis statt \"ist jetzt Teilnehmer\"");
});

test("P8 Termine aus WAVES: Hinweis und Fehlertext beim Eintragen ohne festes Datum, die Werte stimmen", async () => {
  const strip = (src) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const DATE = /\b(0[1-9]|[12]\d|3[01])\.(0[1-9]|1[0-2])\./;
  const ui = strip(UI()), co = strip(readFileSync(new URL("../netlify/functions/challenge-coach.mts", import.meta.url), "utf8"));
  assert.doesNotMatch(ui, DATE, "kein Datum der Challenge auf der Coach-Seite"); assert.doesNotMatch(co, DATE, "kein Datum der Challenge in challenge-coach.mts");
  assert.ok(ui.includes("{coachAddHint()}"), "Hinweis aus src/config/challengeOffer.ts"); assert.ok(ui.includes("|| waveOf(x.wave).short}"), "Rückfall aus WAVES");
  assert.ok(co.includes("${deDay(CONTRACT_OFFER_END)}") && co.includes("${deDay(COACH_ADD_END)}"));
  assert.equal(offer.coachAddHint(), "Nur für neue Verträge mit 12 Monaten Laufzeit, GYM oder SKILL, abgeschlossen bis 14.01. Bis 31.12. liegt der Platz in der Runde mit Start 02.01., danach in der Runde mit Start 16.01. Wer online SKILL mit 12 Monaten abschließt, wird automatisch eingetragen. Erst den Vertrag in Magicline anlegen, dann hier eintragen.");
  const { wave } = await import("../src/config/challenge.ts");
  assert.deepEqual([wave(undefined).short, wave(1).short, wave(2).short], ["02.01.", "02.01.", "16.01."]);
  await reset();
  const r = await at(Date.parse("2027-01-17T10:00:00Z"), () => coachPost({ t: plan.coachAccess.token(), action: "add", name: "Paula Spät", email: "paula.spaet@example.com", tariff: "SKILL 12 Monate" }));
  assert.deepEqual([r.status, r.j.error], [409, "Das Angebot galt für Abschlüsse bis 14.01.2027, eintragen ging bis zum letzten Start am 16.01.2027."]);
});

test("P9 Zugang über die Dankeseite: auch ein Code über 100 Prozent öffnet den Hub, eine offene Zahlung nicht", async () => {
  await reset();
  const free = "cs_live_" + "frei".repeat(6), open = "cs_live_" + "offen".repeat(5);
  sessions[free] = { ...session(free, "frida.frei@example.com", "Frida Frei"), payment_status: "no_payment_required", amount_total: 0 };
  sessions[open] = session(open, "otto.offen@example.com", "Otto Offen", false);
  const ask = async (s) => (await zugang(new Request("https://skill-studios.com/api/challenge/zugang", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ session: s }) }))).json();
  const z = await ask(free);
  assert.equal(z.available, true); assert.equal(typeof z.t, "string");
  assert.equal((await ask(open)).available, false);
  assert.match(readFileSync(new URL("../netlify/functions/challenge-zugang.mts", import.meta.url), "utf8"), /!challengePaid\(s\)/);
});

/* ---------- Zweite Prüfung 21.12.2026 (R1 bis R5) ---------- */
/** fn, während ein langsamer Abgleich die Sperre hält: withSeatLock wartet 3 Sekunden und läuft dann ohne sie. Mit der ersten Mail ist der
 *  Abgleich fertig und gibt die Sperre frei, sonst wartete auch jeder Abgleich nach dem Kauf bis zu seiner Zeitgrenze. */
const whileLocked = async (fn) => {
  const owner = await store.acquireLock("challenge-seats", 60000); assert.ok(owner, "Sperre gehalten wie von einem langen Abgleich");
  let held = true; const free = async () => { if (held) { held = false; await store.releaseLock("challenge-seats", owner); } };
  mailHook = free;
  try { return await fn(); } finally { mailHook = null; await free(); }
};
/** Mails an eine Adresse, Meldungen ans Team mit dieser Adresse im Text */
const to = (email) => mails.filter(m => JSON.stringify(m.to).includes(email)).map(m => m.subject);
const about = (subject, email) => mails.filter(m => m.subject === subject && m.html.includes(email)).length;
const outcomes = (xs) => xs.map(x => (x.challenge || x).outcome).sort();

test("R1 Anlegen ohne Sperre: hält ein langsamer Abgleich die Sperre, legt dieselbe neue Sitzung zweimal zugleich einen Platz an, zwei Sitzungen derselben E-Mail einen Platz und einen Doppelkauf", async () => {
  const run = async (where) => {
    await reset(); link.count = 6;
    /* Probe A4: Stripe liefert dieselbe neue Sitzung zweimal zugleich. Probe A2: zwei bezahlte Sitzungen derselben E-Mail zugleich. */
    const ada = session("cs_test_r1_ada", "ada.vier@example.com", "Ada Vier"), evt = "evt_test_r1_ada_" + where;
    const anna1 = session("cs_test_r1_anna_eins", "anna.zwei@example.com", "Anna Zwei"), anna2 = session("cs_test_r1_anna_zwei", "anna.zwei@example.com", "Anna Zwei");
    const [a, b, x, y] = await whileLocked(() => Promise.all([signed("checkout.session.completed", ada, evt), signed("checkout.session.completed", ada, evt),
      purchase.handleChallengePurchase(anna1), purchase.handleChallengePurchase(anna2)]));
    assert.deepEqual(outcomes([a, b]), ["already", "participant"], `${where}: dieselbe Sitzung ist ein Kauf`);
    assert.deepEqual([to("ada.vier@example.com"), about(STAFF_NEW, "ada.vier@example.com")], [[CONFIRM], 1], `${where}: eine Bestätigung, eine Meldung ans Team`);
    assert.deepEqual(outcomes([x, y]), ["doppelkauf", "participant"], `${where}: die zweite Sitzung derselben E-Mail wird Doppelkauf`);
    const anna = await store.getChallengeBuyer("anna.zwei@example.com"), other = anna.sessionId === anna1.id ? anna2.id : anna1.id;
    assert.deepEqual([(await store.getChallengeHold(other))?.kind, about(DOPPEL, "anna.zwei@example.com")], ["doppelkauf", 1], `${where}: ein Doppelkauf mit einer Meldung`);
    assert.deepEqual([(await store.getChallengeBuyer("ada.vier@example.com")).sessionId, await store.countChallengeSeats(), (await store.listChallengeHolds()).length], [ada.id, 3, 1], `${where}: drei Plätze, nichts überschrieben`);
    for (const e of ["ada.vier@example.com", "anna.zwei@example.com"]) assert.deepEqual(Object.keys(await store.getChallengeBuyer(e)).filter(k => k.startsWith("mail")), [], `${where}: Mails sind raus`);
  };
  await withSlowBlobs(10, () => run("Netlify Blobs"));
  await run("Arbeitsspeicher");
});

test("R1 Doppelkauf ohne Sperre: derselbe Doppelkauf zweimal zugleich und eine bezahlte offene Zahlung zweimal zugleich ergeben je einen Vorbehalt und eine Meldung", async () => {
  const run = async (where) => {
    await reset(); link.count = 6;
    const now = new Date().toISOString();
    await store.saveChallengeBuyer({ email: "dora.dk@example.com", name: "Dora Dk", sessionId: "cs_test_r1_dora_eins", paidAt: now });
    await store.saveChallengeBuyer({ email: "otto.ok@example.com", name: "Otto Ok", sessionId: "cs_test_r1_otto_eins", paidAt: now });
    await store.saveChallengeHold({ sessionId: "cs_test_r1_otto_zwei", kind: "offen", name: "Otto Ok", at: now }); // Lastschrift lief, jetzt bezahlt
    const dora = session("cs_test_r1_dora_zwei", "dora.dk@example.com", "Dora Dk"), otto = session("cs_test_r1_otto_zwei", "otto.ok@example.com", "Otto Ok");
    const [a, b, c, d] = await whileLocked(() => Promise.all([signed("checkout.session.completed", dora, "evt_test_r1_dora_" + where), signed("checkout.session.completed", dora, "evt_test_r1_dora_" + where),
      signed("checkout.session.async_payment_succeeded", otto, "evt_test_r1_otto_" + where), signed("checkout.session.async_payment_succeeded", otto, "evt_test_r1_otto_" + where)]));
    assert.deepEqual([outcomes([a, b]), outcomes([c, d])], [["already", "doppelkauf"], ["already", "doppelkauf"]], `${where}: je ein Kauf`);
    assert.deepEqual([about(DOPPEL, "dora.dk@example.com"), about(DOPPEL, "otto.ok@example.com")], [1, 1], `${where}: je eine Meldung Doppelkauf`);
    for (const id of [dora.id, otto.id]) {
      const h = await store.getChallengeHold(id);
      assert.deepEqual([h.kind, h.mailPending, h.mailClaimAt], ["doppelkauf", undefined, undefined], `${where}: ${id} ist ein Doppelkauf, die offene Zahlung wurde umgewandelt`);
    }
    assert.equal(await store.countChallengeSeats(), 4, `${where}: zwei Teilnehmer und zwei Vorbehalte, der umgewandelte zählt einmal`);
  };
  await withSlowBlobs(10, () => run("Netlify Blobs"));
  await run("Arbeitsspeicher");
});

test("R1 Speicher: createChallengeBuyer und createDoppelkaufHold legen nur an, wo nichts steht, ein offener Vorbehalt wird Doppelkauf, nie über einen Doppelkauf", async () => {
  const run = async (where) => {
    await reset();
    const b = { email: "nele.neu@example.com", name: "Nele Neu", sessionId: "cs_test_r1_nele", paidAt: new Date().toISOString() };
    assert.deepEqual([await store.createChallengeBuyer(b), await store.createChallengeBuyer({ ...b, sessionId: "cs_test_r1_nele_zwei" })], [true, false], where);
    assert.equal((await store.getChallengeBuyer("nele.neu@example.com")).sessionId, "cs_test_r1_nele", `${where}: der erste Platz bleibt`);
    const dk = (id, name) => ({ sessionId: id, kind: "doppelkauf", name, at: new Date().toISOString() });
    assert.equal(await store.createDoppelkaufHold(dk("cs_test_r1_dk", "Erster")), true);
    assert.equal(await store.createDoppelkaufHold(dk("cs_test_r1_dk", "Zweiter")), false, `${where}: nie über einen Doppelkauf`);
    assert.equal((await store.getChallengeHold("cs_test_r1_dk")).name, "Erster");
    await hold("cs_test_r1_offen", "offen");
    assert.equal(await store.createDoppelkaufHold(dk("cs_test_r1_offen", "Umgewandelt")), true);
    assert.deepEqual(await store.getChallengeHold("cs_test_r1_offen").then(h => [h.kind, h.name]), ["doppelkauf", "Umgewandelt"], `${where}: offen wird Doppelkauf`);
    await store.saveChallengeHold({ sessionId: "pruefung-test-r1", kind: "pruefung", name: "Prüfung", at: new Date().toISOString() });
    assert.equal(await store.createDoppelkaufHold(dk("pruefung-test-r1", "x")), false, `${where}: ein anderer Vorbehalt bleibt`);
  };
  await withBlobs(() => run("Netlify Blobs"));
  await run("Arbeitsspeicher");
});

test("R2 Felder nach den Mails: scheitert das Löschen einmal, klappt der zweite Versuch und der stündliche Lauf schickt nichts zweimal, scheitert es auch dann, schickt er die Mails nach MAIL_CLAIM_MS ein zweites Mal", async () => {
  await reset(); link.count = 6;
  await withBlobs(async (b) => {
    let sent = null, n = 0;
    mailHook = async (m) => { if (m.subject === CONFIRM || m.subject === DOPPEL) sent = m.subject; };
    /* Teilnehmer: das erste Löschen nach den Mails scheitert */
    const key = (e) => "kauf/" + store.hashKey(store.personKey(e));
    b.fail.write = (name, k) => sent === CONFIRM && name === "challenge" && k === key("rudi.retry@example.com") && ++n === 1;
    await purchase.handleChallengePurchase(paid("cs_test_r2_rudi", "rudi.retry@example.com", "Rudi Retry"));
    assert.equal(n, 2, "zweiter Versuch nach dem Fehler"); assert.equal((await store.getChallengeBuyer("rudi.retry@example.com")).mailPending, undefined);
    /* Doppelkauf: dasselbe am Vorbehalt */
    sent = null; n = 0;
    const hk = "vorbehalt/" + store.hashKey("cs_test_r2_rudi_zwei");
    b.fail.write = (name, k) => sent === DOPPEL && name === "challenge" && k === hk && ++n === 1;
    assert.equal((await purchase.handleChallengePurchase(paid("cs_test_r2_rudi_zwei", "rudi.retry@example.com", "Rudi Retry"))).outcome, "doppelkauf");
    assert.deepEqual([n, (await store.getChallengeHold("cs_test_r2_rudi_zwei")).mailPending], [2, undefined]);
    b.fail.write = null; mails.length = 0;
    await at(Date.now() + purchase.MAIL_CLAIM_MS + 60000, () => plaetze.hourly(new Date(Date.now())));
    assert.deepEqual([count(CONFIRM), count(DOPPEL)], [0, 0], "keine zweite Bestätigung, keine zweite Meldung");
    /* Scheitert auch der zweite Versuch, bleibt mailPending: der stündliche Lauf schickt die Mails nach MAIL_CLAIM_MS noch einmal (höchstens so oft) */
    sent = null;
    b.fail.write = (name, k) => sent === CONFIRM && name === "challenge" && k === key("dauer.fehler@example.com");
    await purchase.handleChallengePurchase(paid("cs_test_r2_dauer", "dauer.fehler@example.com", "Dauer Fehler"));
    assert.equal((await store.getChallengeBuyer("dauer.fehler@example.com")).mailPending, true);
    b.fail.write = null;
    await at(Date.now() + purchase.MAIL_CLAIM_MS + 60000, () => plaetze.hourly(new Date(Date.now())));
    assert.deepEqual([to("dauer.fehler@example.com"), (await store.getChallengeBuyer("dauer.fehler@example.com")).mailPending], [[CONFIRM, CONFIRM], undefined]);
  });
});

test("R3 Meldung überbucht: ist nur die Zählung in der Runde unlesbar, kommt sie mit der zuletzt gelesenen Zahl genau einmal, Stripe bleibt vor dem Anmeldeschluss unberührt", async () => {
  await reset(); link.count = 24;
  await withBlobs(async (b) => {
    await fill(21);
    const bad = (await b.open("challenge").list({ prefix: "kauf/" })).blobs[0].key;
    let reads = 0;
    b.fail.read = (name, key) => name === "challenge" && key === bad && ++reads > 1; // vor der Sperre lesbar, in der Runde nicht mehr
    const r = await seats.syncSeats("Kauf über Stripe", BEFORE, { added: true, wave: 1 });
    assert.deepEqual([r.ok, r.why], [false, "Teilnehmerliste nicht vollständig lesbar"]);
    assert.deepEqual(subjects(), [`${tag(1)}: überbucht, 21 von 20 Plätzen`], "die Meldung überbucht statt der allgemeinen, genau eine");
    assert.match(mails[0].html, /Der Abgleich mit Stripe ist fehlgeschlagen \(Teilnehmerliste nicht vollständig lesbar\)\. Bitte in Stripe prüfen, dass der Link dieser Welle geschlossen ist\./);
    assert.match(mails[0].html, /Welle 1 \(02\.01\. bis 12\.02\.2027\): 21 von 20 Plätzen belegt/);
    assert.match(mails[0].html, /, so zuletzt vollständig gelesen, danach ließ sich die Teilnehmerliste nicht mehr ganz lesen\./, "die Meldung sagt, dass die Zahl die zuletzt gelesene ist");
    assert.deepEqual([writes, writes2, link.active], [[], [], true], "keine Zahl aus einer unlesbaren Liste in Stripe");
  });
});

test("R4 Nachholen reihum: fünf Einträge, die Stripe nie bezahlt meldet, halten einen bezahlten nicht auf, er bekommt seine Mails spätestens im Lauf der nächsten Stunde", async () => {
  await reset(); link.count = 6;
  const old = ago(10 * 60000);
  for (let i = 0; i < 5; i++) await store.saveChallengeBuyer({ email: `haengt${i}@example.com`, name: `Haengt ${i}`, sessionId: `cs_test_r4_haengt_${i}`, paidAt: old, mailPending: true });
  await store.saveChallengeBuyer({ email: "echt.wartet@example.com", name: "Echt Wartet", sessionId: "cs_test_r4_zahlt", paidAt: old, mailPending: true });
  paid("cs_test_r4_zahlt", "echt.wartet@example.com", "Echt Wartet");
  const t0 = Date.now(), outs = [await plaetze.hourly(new Date(t0)), await plaetze.hourly(new Date(t0 + 3600000))];
  assert.deepEqual([to("echt.wartet@example.com"), count(STAFF_NEW)], [[CONFIRM], 1], "der bezahlte kommt dran, einmal");
  assert.equal(outs.filter(o => /Mails nachgeholt 1/.test(o)).length, 1);
  assert.deepEqual((await store.listChallengeBuyers()).filter(x => x.mailPending).map(x => x.sessionId).sort(), [0, 1, 2, 3, 4].map(i => `cs_test_r4_haengt_${i}`), "nie bezahlte warten weiter");
  /* resendWindow: sortiert, höchstens RESEND_MAX, je Stunde um RESEND_MAX weiter, im Kreis */
  const ids = ["cs_e", "cs_a", "cs_c", "cs_f", "cs_b", "cs_d"], H = 3600000, w = (h) => purchase.resendWindow(ids, h * H);
  assert.deepEqual(purchase.resendWindow(["cs_c", "cs_a", "cs_b"], 7 * H), ["cs_a", "cs_b", "cs_c"], "bis RESEND_MAX alle, keiner doppelt");
  assert.deepEqual([w(0), w(1), w(2)], [["cs_a", "cs_b", "cs_c", "cs_d", "cs_e"], ["cs_f", "cs_a", "cs_b", "cs_c", "cs_d"], ["cs_e", "cs_f", "cs_a", "cs_b", "cs_c"]]);
  for (let h = 0; h < 6; h++) assert.equal(new Set([...w(h), ...w(h + 1)]).size, 6, "in zwei Stunden kommt jeder dran");
});

test("R4 Entfernen halb fertig: ausstehende Mails eines Platzes, dessen Sitzung im Merker steht, streicht der stündliche Lauf ohne Mails, ein neuer Platz derselben Person behält seine", async () => {
  await reset(); link.count = 6;
  const email = "hanna.halb@example.com";
  await store.saveChallengeBuyer({ email, name: "Hanna Halb", sessionId: "cs_test_r4_halb", paidAt: ago(10 * 60000), mailPending: true, mailClaimAt: ago(10 * 60000) });
  await store.markChallengeRemoved(email, "cs_test_r4_halb"); // removePerson hat begonnen, der Platz steht noch
  paid("cs_test_r4_halb", email, "Hanna Halb");
  assert.match(await plaetze.hourly(new Date(Date.now())), /Mails nachgeholt 0/);
  const b = await store.getChallengeBuyer(email);
  assert.deepEqual([b.sessionId, b.mailPending, b.mailClaimAt, mails.length], ["cs_test_r4_halb", undefined, undefined, 0], "keine Mail, nichts steht mehr aus, den Platz räumt das Team");
  mails.length = 0; await plaetze.hourly(new Date(Date.now()));
  assert.equal(mails.length, 0, "auch in der nächsten Stunde nichts");
  /* Neuer Kauf derselben Person mit neuer Sitzung: ein spätes Ereignis der entfernten Sitzung lässt dessen ausstehende Mails stehen */
  await store.saveChallengeBuyer({ email, name: "Hanna Halb", sessionId: "cs_test_r4_neu", paidAt: new Date().toISOString(), mailPending: true, mailClaimAt: new Date().toISOString() });
  assert.equal((await purchase.handleChallengePurchase(sessions.cs_test_r4_halb)).outcome, "removed");
  assert.equal((await store.getChallengeBuyer(email)).mailPending, true, "nur der Platz der entfernten Sitzung");
});

test("R5 derselbe Doppelkauf zweimal zugleich bei freier Sperre: eine Meldung, eine Bestätigung, ein Vorbehalt (Arbeitsspeicher und Netlify Blobs)", async () => {
  /* Probe B: langsame Mails, der zweite Aufruf entscheidet neu, während der erste noch schickt (Anspruch frisch) */
  await reset(); link.count = 6;
  await signed("checkout.session.completed", session("cs_test_r5_bea_eins", "bea.probe@example.com", "Bea Probe"));
  mails.length = 0; mailHook = () => sleep(80);
  const s2 = session("cs_test_r5_bea_zwei", "bea.probe@example.com", "Bea Probe");
  const both = await Promise.all([purchase.handleChallengePurchase(s2), purchase.handleChallengePurchase(s2)]);
  assert.deepEqual([outcomes(both), count(DOPPEL), count(CONFIRM), (await store.listChallengeHolds()).length], [["already", "doppelkauf"], 1, 1, 1]);
  /* Probe B2: langsamer Speicher */
  await reset(); link.count = 6;
  await withSlowBlobs(20, async () => {
    await purchase.handleChallengePurchase(session("cs_test_r5_cem_eins", "cem.probe@example.com", "Cem Probe"));
    mails.length = 0;
    const s3 = session("cs_test_r5_cem_zwei", "cem.probe@example.com", "Cem Probe");
    const two = await Promise.all([purchase.handleChallengePurchase(s3), purchase.handleChallengePurchase(s3)]);
    assert.deepEqual([outcomes(two), count(DOPPEL), count(CONFIRM), (await store.listChallengeHolds()).length], [["already", "doppelkauf"], 1, 1, 1]);
  });
});

test("R5 Anspruch mit etag: zwei Aufrufe und ein Nachhol-Lauf zugleich für denselben verwaisten Eintrag schicken eine Bestätigung", async () => {
  await reset(); link.count = 6;
  await withSlowBlobs(20, async () => {
    const old = ago(10 * 60000);
    await store.saveChallengeBuyer({ email: "lars.lauf@example.com", name: "Lars Lauf", sessionId: "cs_test_r5_lars", paidAt: old, mailPending: true, mailClaimAt: old });
    const s = paid("cs_test_r5_lars", "lars.lauf@example.com", "Lars Lauf");
    await Promise.all([purchase.handleChallengePurchase(s), purchase.handleChallengePurchase(s), purchase.resendPendingMails()]);
    assert.deepEqual([count(CONFIRM), count(STAFF_NEW), (await store.getChallengeBuyer("lars.lauf@example.com")).mailPending], [1, 1, undefined]);
  });
});

test("R5 Lesefehler: Kauf mit unlesbarem Platz oder einmal unlesbarem offenem Vorbehalt und offene Zahlung mit unlesbarem Platz oder Vorbehalt werfen, ohne etwas anzulegen", async () => {
  await reset(); link.count = 6;
  await withBlobs(async (b) => {
    /* Kauf, Platz der E-Mail unlesbar (noch keiner da): kein Platz, keine Mail, Stripe liefert neu */
    const email = "uwe.unlesbar@example.com", key = "kauf/" + store.hashKey(store.personKey(email)), evt = "evt_test_r5_uwe", s1 = session("cs_test_r5_uwe", email, "Uwe Unlesbar");
    b.fail.read = (name, k) => name === "challenge" && k === key;
    await assert.rejects(signed("checkout.session.completed", s1, evt), /Lesefehler/);
    b.fail.read = null;
    assert.deepEqual([await store.getChallengeBuyer(email), mails.length, writes.length + writes2.length, await store.seenEvent(evt)], [null, 0, 0, false]);
    assert.equal((await signed("checkout.session.completed", s1, evt)).challenge.outcome, "participant", "die neue Lieferung legt an");
    /* Kauf, offener Vorbehalt derselben Sitzung einmal unlesbar: wirft, statt einen Teilnehmer neben dem Vorbehalt anzulegen */
    const id = "cs_test_r5_mona", hk = "vorbehalt/" + store.hashKey(id); let n = 0;
    await store.saveChallengeHold({ sessionId: id, kind: "offen", name: "Mona Vier", at: new Date().toISOString() });
    b.fail.read = (name, k) => name === "challenge" && k === hk && ++n === 1;
    await assert.rejects(purchase.handleChallengePurchase(session(id, "mona.vier@example.com", "Mona Vier")), /Lesefehler/);
    assert.deepEqual([await store.getChallengeBuyer("mona.vier@example.com"), await store.countChallengeSeats()], [null, 2], "der Platz zählt nie doppelt");
    assert.equal((await purchase.handleChallengePurchase(session(id, "mona.vier@example.com", "Mona Vier"))).outcome, "participant");
    assert.deepEqual([await store.getChallengeHold(id), await store.countChallengeSeats()], [null, 2], "der Vorbehalt wurde der Teilnehmer");
    /* Offene Zahlung: Platz derselben Sitzung unlesbar, dann Vorbehalt derselben Sitzung unlesbar */
    const fred = "fred.frei@example.com", fk = "kauf/" + store.hashKey(store.personKey(fred));
    await store.saveChallengeBuyer({ email: fred, name: "Fred Frei", sessionId: "cs_test_r5_fred", paidAt: new Date().toISOString() });
    b.fail.read = (name, k) => name === "challenge" && k === fk; mails.length = 0;
    await assert.rejects(purchase.challengePaymentPending({ ...session("cs_test_r5_fred", fred, "Fred Frei", false), payment_intent: { id: "pi_fred", status: "processing" } }), /Lesefehler/);
    b.fail.read = null;
    assert.deepEqual([await store.getChallengeHold("cs_test_r5_fred"), mails.length], [null, 0]);
    const gabi = { ...session("cs_test_r5_gabi", "gabi.gleich@example.com", "Gabi Gleich", false), payment_intent: { id: "pi_gabi", status: "processing" } };
    await purchase.challengePaymentPending(gabi); mails.length = 0;
    const gk = "vorbehalt/" + store.hashKey("cs_test_r5_gabi");
    b.fail.read = (name, k) => name === "challenge" && k === gk;
    await assert.rejects(purchase.challengePaymentPending(gabi), /Lesefehler/);
    b.fail.read = null;
    assert.deepEqual([mails.length, (await store.listChallengeHolds()).filter(h => h.sessionId === "cs_test_r5_gabi").length], [0, 1], "keine zweite Meldung, ein Vorbehalt");
  });
});

test("R5 entfernte Sitzung mit liegengebliebenem Vorbehalt: Übernehmen räumt ihn weg und Stripe darf den Platz wieder verkaufen", async () => {
  await reset(); link.count = 6;
  const email = "ina.weg@example.com", t = plan.coachAccess.token();
  await signed("checkout.session.completed", session("cs_test_r5_ina", email, "Ina Weg"));
  assert.equal((await coachPost({ t, action: "remove", who: store.challengePersonId(email) })).status, 200);
  await store.saveChallengeHold({ sessionId: "cs_test_r5_ina", kind: "offen", name: "Ina Weg", at: new Date().toISOString() });
  await seats.syncSeats("Test", BEFORE); assert.equal(link.limit, 6 + 19, "der Vorbehalt zählt");
  paid("cs_test_r5_ina", email, "Ina Weg");
  const c = await coachPost({ t, action: "confirm", hid: (await coachPost({ t, action: "list" })).j.holds[0].hid });
  assert.deepEqual([c.status, await store.countChallengeSeats(), link.limit], [200, 0, 6 + 20], "aufgeräumt und abgeglichen");
});

test("R5 Nachholen nur, was Stripe bezahlt meldet: offene oder fehlgeschlagene Zahlung bekommt keine Mail, mailPending bleibt", async () => {
  await reset(); link.count = 6;
  const old = ago(10 * 60000), state = { cs_test_r5_offen: "processing", cs_test_r5_geplatzt: "requires_payment_method" };
  for (const [id, status] of Object.entries(state)) {
    const email = id.slice(8) + "@example.com";
    await store.saveChallengeBuyer({ email, name: "Nicht Bezahlt", sessionId: id, paidAt: old, mailPending: true });
    sessions[id] = { ...session(id, email, "Nicht Bezahlt", false), payment_intent: { id: "pi_" + id, status } };
  }
  await store.saveChallengeHold({ sessionId: "cs_test_r5_dk_offen", kind: "doppelkauf", name: "Nicht Bezahlt", at: old, mailPending: true });
  sessions.cs_test_r5_dk_offen = { ...session("cs_test_r5_dk_offen", "r5_offen@example.com", "Nicht Bezahlt", false), payment_intent: { id: "pi_dk", status: "processing" } };
  assert.match(await plaetze.hourly(new Date(Date.now())), /Mails nachgeholt 0/);
  assert.equal(mails.length, 0, "keine Bestätigung ohne Zahlung");
  assert.deepEqual([(await store.listChallengeBuyers()).filter(b => b.mailPending).length, (await store.getChallengeHold("cs_test_r5_dk_offen")).mailPending], [2, true]);
});

test("R5 stündlicher Lauf: die Zeitgrenze des Abgleichs ist 24 Sekunden abzüglich der Zeit für offene Zahlungen und Mails, mindestens 5", async () => {
  await reset(); link.count = 6;
  await withBlobs(async (b) => {
    const ttl = [];
    /* Bei jeder Anfrage an den Link der Welle 1 die Frist der Sperre notieren: sie ist die Zeitgrenze des Abgleichs plus 5 Sekunden */
    link.onGet = async function note() { const r = await b.open("locks").get("challenge-seats", { type: "json" }); ttl.push(r ? r.until - r.at : null); link.onGet = note; };
    for (const [i, jump] of [[0, 10000], [1, 22000]]) {
      const email = `zeit${i}@example.com`, id = `cs_test_r5_zeit_${i}`;
      await store.saveChallengeHold({ sessionId: id, kind: "offen", name: "Zeit Lauf", at: new Date().toISOString() });
      paid(id, email, "Zeit Lauf");
      /* Die offene Zahlung braucht im Lauf lange: die Uhr springt bei ihrer Bestätigung um jump weiter */
      mailHook = async (m) => { if (m.subject === CONFIRM) { mailHook = null; clock(Date.now() + jump); } };
      ttl.length = 0;
      try { assert.match(await plaetze.hourly(new Date(Date.now())), /^offen geklärt 1, /); } finally { clock(BEFORE); }
      const last = ttl.at(-1);
      if (i === 0) assert.ok(last > 18000 && last <= 19000, `24 - 10 Sekunden plus 5 Sekunden Frist, war ${last}`);
      else assert.equal(last, 10000, "mindestens 5 Sekunden plus 5 Sekunden Frist");
    }
    link.onGet = null;
  });
});

test("R5 Teilnehmerliste in der Runde unlesbar: genau eine Anfrage je Link, kein Text für volle Plätze, auch wenn der Text in Stripe abweicht", async () => {
  await reset({ text: "Alter Text aus Stripe" });
  await withBlobs(async (b) => {
    await fill(3);
    const bad = (await b.open("challenge").list({ prefix: "kauf/" })).blobs[0].key;
    b.fail.read = (name, key) => name === "challenge" && key === bad;
    const g1 = link.gets, g2 = link2.gets;
    const r = await seats.syncSeats("Kauf über Stripe", BEFORE, { quiet: true });
    assert.deepEqual([r.ok, r.why], [false, "Teilnehmerliste nicht vollständig lesbar"]);
    assert.deepEqual([link.gets - g1, link2.gets - g2], [1, 1], "nach einer Runde ohne lesbare Liste keine weitere");
    assert.deepEqual([writes, writes2, link.text], [[], [], "Alter Text aus Stripe"], "weder Limit noch Text aus einer unlesbaren Liste");
  });
});

/* ---------- Dritte Prüfung 21.12.2026 (V1 bis V6) ---------- */
/** Sperre des Abgleichs ms lang halten wie ein langer Abgleich, dann freigeben. released: Zusage auf die Freigabe */
const holdLock = async (ms) => {
  const owner = await store.acquireLock("challenge-seats", 60000); assert.ok(owner, "Sperre gehalten wie von einem langen Abgleich");
  return { released: sleep(ms).then(() => store.releaseLock("challenge-seats", owner)) };
};
/** Wie withSlowBlobs, dazu ein Tor vor jedem Schreiben: tor(key, value, g) darf warten. g.gelesen(key): wie oft der Schlüssel schon gelesen
 *  wurde (get), g.raw(key): Eintrag im Store challenge ohne Wartezeit, g.b: der Ersatz selbst. So kommen gleichzeitige Aufrufe in eine feste
 *  Reihenfolge, ohne die Sperre anzufassen. */
const withGates = async (ms, tor, fn) => {
  const b = fakeBlobs(), wait = () => sleep(ms), n = new Map();
  const g = { b, gelesen: (k) => n.get(k) || 0, raw: (k) => b.open("challenge").get(k, { type: "json" }) };
  globalThis.__testBlobs = (name) => { const st = b.open(name); return {
    async get(k, o) { await wait(); const v = await st.get(k, o); n.set(k, g.gelesen(k) + 1); return v; },
    async getWithMetadata(k, o) { await wait(); return st.getWithMetadata(k, o); },
    async setJSON(k, v, o) { await wait(); await tor(k, v, g); return st.setJSON(k, v, o); },
    async set(k, v, o) { await wait(); return st.set(k, v, o); },
    async list(o) { await wait(); return st.list(o); }, async delete(k) { await wait(); return st.delete(k); } }; };
  try { return await fn(g); } finally { delete globalThis.__testBlobs; }
};
/** Zwei Aufrufe wollen denselben Platz anlegen (Schlüssel key). prepare() legt die Vorbedingungen an und gibt [first, second] zurück. first legt
 *  zuerst an, second hat vorher schon geprüft, dass kein Platz steht, und legt danach an. isFirst(value): stammt ein geschriebener Eintrag
 *  von first. mode "frei": Netlify Blobs mit Latenz, die Sperre greift (second startet, wenn first sie hält). "belegt": Blobs, ein langer
 *  Abgleich hält die Sperre länger, als withSeatLock wartet, beide legen ohne sie an. "speicher": Arbeitsspeicher, die Sperre gibt die
 *  Reihenfolge vor (first wartet zuerst auf sie). check([Ergebnis first, Ergebnis second]) prüft danach, noch im selben Speicher. */
const seatRace = async (mode, key, isFirst, prepare, check) => {
  if (mode === "speicher") {
    const [first, second] = await prepare();
    const own = await store.acquireLock("challenge-seats", 60000); assert.ok(own);
    const a = first(); await sleep(40); const b = second(); await sleep(40);
    await store.releaseLock("challenge-seats", own);
    return check(await Promise.all([a, b]));
  }
  let base = 0;
  const tor = async (k, v, g) => {
    if (k !== key) return;
    if (isFirst(v)) await until(() => g.gelesen(key) - base >= 2, 8000);
    else await until(async () => { const cur = await g.raw(key); return !!cur && isFirst(cur); }, 8000);
  };
  return withGates(10, tor, async (g) => {
    const [first, second] = await prepare();
    base = g.gelesen(key);
    const held = mode === "belegt" ? await holdLock(3300) : null;
    const a = first();
    await until(async () => mode === "frei" ? !!(await g.b.open("locks").get("challenge-seats", { type: "json" })) : g.gelesen(key) > base, 8000);
    const b = second();
    const out = await Promise.all([a, b]);
    if (held) await held.released;
    return check(out);
  });
};
const buyerKeyOf = (email) => "kauf/" + store.hashKey(store.personKey(email));
const VERGEBEN = "Six Week Challenge: Platz über Mitgliedschaft vergeben", OFFEN = "Six Week Challenge: Zahlung noch offen, Platz vorbehalten";
/** Bestätigungen an email: über eine Mitgliedschaft (ohne Zahlung) und nach einem Kauf (mit Zahlungsbeleg) */
const confirmsTo = (email) => { const xs = mails.filter(m => m.subject === CONFIRM && JSON.stringify(m.to).includes(email)); return { vertrag: xs.filter(m => /in deiner Mitgliedschaft/.test(m.html)).length, kauf: xs.filter(m => /Zahlungsbeleg/.test(m.html)).length }; };
/** console.log während fn mitschreiben (die Ausgabe bleibt sichtbar). Rückgabe: { result, lines } */
const logs = async (fn) => {
  const lines = [], orig = console.log;
  console.log = (...a) => { lines.push(a.map(String).join(" ")); orig(...a); };
  try { return { result: await fn(), lines }; } finally { console.log = orig; }
};

test("V1 Kauf und Vertrag derselben Person zugleich: ein Teilnehmer, verliert der Vertrag, exists ohne Mail und Meldung, verliert der Kauf, Doppelkauf mit Meldung", async () => {
  const email = "vera.gleich@example.com";
  for (const mode of ["frei", "belegt", "speicher"]) for (const order of ["Kauf zuerst", "Vertrag zuerst"]) {
    const where = `${mode}, ${order}`;
    await reset(); link.count = 6;
    const s = session(`cs_test_v1_${mode}_${order === "Kauf zuerst" ? "k" : "v"}`, email, "Vera Gleich");
    const buy = () => purchase.handleChallengePurchase(s);
    const contract = () => enrol.enrolByContract({ name: "Vera Gleich", email, tariff: "SKILL 12 Monate", source: "studio" }, BEFORE);
    const check = async ([k, v]) => {
      const b = await store.getChallengeBuyer(email), holds = await store.listChallengeHolds(), c = confirmsTo(email);
      if (order === "Kauf zuerst") {
        assert.deepEqual([k.outcome, v.status, v.mailed, b?.sessionId, b?.via, holds.length], ["participant", "exists", false, s.id, undefined, 0], `${where}: der bezahlte Kauf bleibt der Teilnehmer`);
        assert.deepEqual([c.vertrag, count(VERGEBEN), c.kauf, about(STAFF_NEW, email), count(DOPPEL)], [0, 0, 1, 1, 0], `${where}: keine Mail und keine Meldung zum Vertrag`);
      } else {
        assert.deepEqual([v.status, k.outcome, b?.via, holds.map(h => [h.kind, h.sessionId])], ["added", "doppelkauf", "vertrag", [["doppelkauf", s.id]]], `${where}: der Kauf wird Doppelkauf`);
        assert.deepEqual([c.vertrag, count(VERGEBEN), c.kauf, about(STAFF_NEW, email), about(DOPPEL, email)], [1, 1, 1, 1, 1], `${where}: Bestätigung und Meldung Doppelkauf, damit das Team erstattet`);
      }
      const n = await store.countChallengeSeats();
      assert.deepEqual([n, link.limit], [1 + holds.length, link.count + seats.SEATS - n], `${where}: Plätze in Liste und Stripe stimmen`);
    };
    if (order === "Kauf zuerst") await seatRace(mode, buyerKeyOf(email), x => x.sessionId === s.id, async () => [buy, contract], check);
    else await seatRace(mode, buyerKeyOf(email), x => x.via === "vertrag", async () => [contract, buy], ([v, k]) => check([k, v]));
  }
});

test("V1 zwei Verträge zugleich bei 19 von 20 in Welle 1: einer bekommt den letzten Platz, der andere Welle 2, nie 21, ohne freien Platz full ohne Eintrag", async () => {
  const run = async (where) => {
    await reset(); await fill(19);
    const go = (n) => enrol.enrolByContract({ name: `Vertrag ${n}`, email: `vertrag.${n}@example.com`, tariff: "SKILL 12 Monate", source: "studio" }, BEFORE);
    const rs = await Promise.all([go("eins"), go("zwei")]);
    assert.deepEqual(rs.map(r => [r.status, r.wave, r.taken]).sort(), [["added", 1, 20], ["added", 2, 1]], `${where}: unter der Sperre neu gezählt`);
    assert.deepEqual(await store.countChallengeSeatsByWave(), { 1: 20, 2: 1, unknown: 0 }, `${where}: nie 21 in Welle 1`);
    for (const n of ["eins", "zwei"]) {
      const w = (await store.getChallengeBuyer(`vertrag.${n}@example.com`)).wave || 1, m = mails.find(x => x.subject === CONFIRM && JSON.stringify(x.to).includes(`vertrag.${n}@`));
      assert.match(m.html, w === 2 ? /Zeitraum: 16\.01\. bis 26\.02\.2027/ : /Zeitraum: 02\.01\. bis 12\.02\.2027/, `${where}: Bestätigung mit den Terminen der gewählten Welle`);
    }
    assert.deepEqual(mails.filter(m => m.subject === VERGEBEN).map(m => (m.html.match(/Welle \d \([^)]*\), Platz \d+ von 20/) || [""])[0]).sort(),
      ["Welle 1 (02.01. bis 12.02.2027), Platz 20 von 20", "Welle 2 (16.01. bis 26.02.2027), Platz 1 von 20"], `${where}: Meldung mit Welle und Platz aus der Zählung unter der Sperre`);
    /* Welle 1 voll, in Welle 2 ein freier Platz: einer bekommt ihn, der andere "full", nichts geschrieben, keine Mail */
    await fill(18, "zweite", 2); mails.length = 0;
    const rest = await Promise.all([go("drei"), go("vier")]);
    assert.deepEqual(rest.map(r => r.status).sort(), ["added", "full"], where);
    assert.deepEqual(await store.countChallengeSeatsByWave(), { 1: 20, 2: 20, unknown: 0 }, `${where}: nie 21 in Welle 2`);
    const lost = rest[0].status === "full" ? "drei" : "vier";
    assert.deepEqual([await store.getChallengeBuyer(`vertrag.${lost}@example.com`), to(`vertrag.${lost}@example.com`), mails.filter(m => m.subject === VERGEBEN).length], [null, [], 1], `${where}: ohne Platz kein Eintrag und keine Mail`);
  };
  await withSlowBlobs(10, () => run("Netlify Blobs"));
  await run("Arbeitsspeicher");
});

test("V1 Prüfung bestätigen, während ein Kauf derselben Person den Teilnehmer anlegt: exists, Vorbehalt weg und abgeglichen, keine Mail zum Vertrag", async () => {
  const email = "pia.pruef@example.com";
  for (const mode of ["frei", "belegt", "speicher"]) {
    await reset(); link.count = 6;
    const s = session(`cs_test_v1_pruef_${mode}`, email, "Pia Pruef");
    const out = await logs(() => seatRace(mode, buyerKeyOf(email), x => x.sessionId === s.id, async () => {
      await store.saveChallengeHold({ sessionId: `pruefung-test-v1-${mode}`, kind: "pruefung", name: "Pia Pruef", at: new Date().toISOString(), email, tariff: "SKILL 12 Monate", contractId: "12345" });
      const hid = (await store.listChallengeHolds())[0].hid;
      return [() => purchase.handleChallengePurchase(s), () => enrol.confirmReviewHold(hid, BEFORE)];
    }, async ([k, c]) => {
      const b = await store.getChallengeBuyer(email);
      assert.deepEqual([k.outcome, c.status, c.mailed, b?.sessionId, await store.listChallengeHolds()], ["participant", "exists", false, s.id, []], `${mode}: der Kauf bleibt, der Vorbehalt ist weg`);
      assert.deepEqual([confirmsTo(email), count(VERGEBEN), count(DOPPEL)], [{ vertrag: 0, kauf: 1 }, 0, 0], `${mode}: keine Mail zum Vertrag, keine Meldung Platz vergeben`);
      assert.deepEqual([await store.countChallengeSeats(), link.limit], [1, link.count + 19], `${mode}: Stripe verkauft den Platz des Vorbehalts wieder`);
    }));
    assert.ok(out.lines.some(l => l.startsWith("challenge-seats Platz über Mitgliedschaft online:")), `${mode}: der freigewordene Vorbehalt wird abgeglichen`);
  }
});

test("V2 Abgleich schließt bei 21, danach ist die Liste unlesbar: Meldung überbucht mit der zuletzt gelesenen Zahl und Hinweis, dazu die allgemeine Meldung, stündlich nur die überbucht", async () => {
  const LAST = /: 21 von 20 Plätzen belegt laut \/challenge\/coach \(Teilnehmer und vorbehaltene Plätze\), so zuletzt vollständig gelesen, danach ließ sich die Teilnehmerliste nicht mehr ganz lesen\./;
  const GENERIC = "Six Week Challenge: Plätze im Stripe-Link nicht abgeglichen";
  for (const quiet of [false, true]) {
    /* P5: vor der Sperre und in Runde 1 lesbar, Runde 1 schließt, danach nicht mehr lesbar */
    await reset(); link.count = 24;
    await withBlobs(async (b) => {
      await fill(21);
      const bad = (await b.open("challenge").list({ prefix: "kauf/" })).blobs[0].key;
      let reads = 0;
      b.fail.read = (name, key) => name === "challenge" && key === bad && ++reads >= 3;
      const r = await seats.syncSeats("Kauf über Stripe", BEFORE, { added: true, wave: 1, quiet });
      assert.deepEqual([r.ok, r.why], [false, "Teilnehmerliste nicht vollständig lesbar"]);
      assert.deepEqual(subjects(), [`${tag(1)}: überbucht, 21 von 20 Plätzen`, ...(quiet ? [] : [GENERIC])], `quiet ${quiet}: überbucht statt Belegte Plätze unbekannt`);
      assert.match(mails[0].html, LAST); assert.match(mails[0].html, /Der Server hat den Stripe-Link dieser Welle geschlossen\. Grund: alle 20 Plätze vergeben\./);
      if (!quiet) assert.match(mails[1].html, /Fehler: Teilnehmerliste nicht vollständig lesbar\./);
      assert.deepEqual([writes, writes2], [[{ active: "false", inactive_message: seats.fullMessage(WAVES[0]) }], []], "geschlossen nach der lesbaren Runde, aus der unlesbaren nichts geschrieben");
    });
    /* P6: Anmeldeschluss vorbei, Link offen, nur vor der Sperre lesbar, die Runde schließt zum Anmeldeschluss */
    await reset(); link.count = 24;
    await withBlobs(async (b) => {
      await fill(21);
      const bad = (await b.open("challenge").list({ prefix: "kauf/" })).blobs[0].key;
      let reads = 0;
      b.fail.read = (name, key) => name === "challenge" && key === bad && ++reads > 1;
      const r = await seats.syncSeats("Platz über Mitgliedschaft im Studio", AFTER, { added: true, wave: 1, quiet });
      assert.deepEqual([r.ok, r.why], [false, "Teilnehmerliste nicht vollständig lesbar"]);
      assert.deepEqual(subjects(), [`${tag(1)}: überbucht, 21 von 20 Plätzen`, ...(quiet ? [] : [GENERIC])], `quiet ${quiet}: Anmeldeschluss`);
      assert.match(mails[0].html, LAST); assert.match(mails[0].html, /Grund: Anmeldeschluss vorbei\./); assert.match(mails[0].html, /der Link bleibt geschlossen\./);
      assert.deepEqual([writes, writes2], [[{ active: "false", inactive_message: seats.closedMessage(WAVES[0]) }], []]);
    });
  }
  /* Mit lesbarer Liste nennt die Meldung die Zahl der Runde, ohne Hinweis */
  await reset(); link.count = 24; await fill(21);
  await seats.syncSeats("Kauf über Stripe", BEFORE, { added: true, wave: 1 });
  assert.deepEqual(subjects(), [`${tag(1)}: überbucht, 21 von 20 Plätzen`]);
  assert.match(mails[0].html, /21 von 20 Plätzen belegt laut \/challenge\/coach \(Teilnehmer und vorbehaltene Plätze\)\. Anlass/); assert.doesNotMatch(mails[0].html, /zuletzt vollständig gelesen/);
});

/** Wie withSlowBlobs, jede Anfrage an den Speicher dauert zufällig 0 bis max ms */
const withJitterBlobs = async (max, fn) => {
  const b = fakeBlobs(), wait = () => sleep(Math.floor(Math.random() * max));
  globalThis.__testBlobs = (name) => { const st = b.open(name); return {
    async get(k, o) { await wait(); return st.get(k, o); }, async getWithMetadata(k, o) { await wait(); return st.getWithMetadata(k, o); },
    async setJSON(k, v, o) { await wait(); return st.setJSON(k, v, o); }, async set(k, v, o) { await wait(); return st.set(k, v, o); },
    async list(o) { await wait(); return st.list(o); }, async delete(k) { await wait(); return st.delete(k); } }; };
  try { return await fn(b); } finally { delete globalThis.__testBlobs; }
};
const shuffle = (xs) => { for (let i = xs.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [xs[i], xs[j]] = [xs[j], xs[i]]; } return xs; };

test("V3 Stress: drei Sitzungen einer E-Mail, jede ein bis dreimal zugleich geliefert, eine mit offenem Vorbehalt, Sperre frei und belegt: nie ein Fehler, ein Teilnehmer, zwei Doppelkäufe", async () => {
  /* Eine Runde: eine E-Mail, drei Sitzungen, die dritte mit offenem Vorbehalt, jede ein bis dreimal geliefert, in zufälliger Reihenfolge */
  const round = async (name, wave) => {
    const email = `${name}@example.com`, ids = [0, 1, 2].map(i => `cs_test_v3_${name}_${i}`);
    await store.saveChallengeHold({ sessionId: ids[2], kind: "offen", name: "Stress Test", at: new Date().toISOString(), ...(wave === 2 ? { wave: 2 } : {}) });
    const calls = shuffle(ids.flatMap(id => Array.from({ length: 1 + Math.floor(Math.random() * 3) }, () => () => purchase.handleChallengePurchase(session(id, email, "Stress Test", true, wave)))));
    return { email, ids, n: calls.length, run: () => Promise.allSettled(calls.map(f => f())) };
  };
  const check = async (r, res, where) => {
    const errs = res.filter(x => x.status === "rejected").map(x => String(x.reason).slice(0, 120));
    const b = await store.getChallengeBuyer(r.email), holds = (await store.listChallengeHolds()).filter(h => r.ids.includes(h.sessionId));
    assert.deepEqual([errs, r.ids.includes(b?.sessionId), holds.map(h => h.kind).sort(), to(r.email).filter(x => x === CONFIRM).length, about(DOPPEL, r.email), about(STAFF_NEW, r.email)],
      [[], true, ["doppelkauf", "doppelkauf"], 3, 2, 3], `${where} (${r.n} Lieferungen): kein Fehler, ein Teilnehmer, zwei Doppelkäufe, drei Bestätigungen, zwei Meldungen Doppelkauf, drei Aufträge`);
    assert.deepEqual([!!b.mailPending, holds.some(h => h.mailPending)], [false, false], `${where}: alle Mails sind raus`);
  };
  /* Sperre frei: 8 Runden nacheinander */
  for (let it = 0; it < 8; it++) await withJitterBlobs(12, async () => {
    await reset(); link.count = 6;
    const r = await round(`v3frei${it}`, 1);
    await check(r, await r.run(), `Sperre frei, Runde ${it}`);
  });
  /* Sperre belegt: 8 Runden zugleich (Wellen abwechselnd), ein langer Abgleich hält die Sperre länger, als withSeatLock wartet */
  await withJitterBlobs(12, async () => {
    await reset(); link.count = 6; link2.count = 6;
    const rs = []; for (let it = 0; it < 8; it++) rs.push(await round(`v3belegt${it}`, 1 + (it % 2)));
    const held = await holdLock(3300);
    const res = await Promise.all(rs.map(r => r.run()));
    await held.released;
    for (const [i, r] of rs.entries()) await check(r, res[i], `Sperre belegt, Runde ${i}`);
  });
});

test("V3 dritter Fehlschlag: legt der Speicher nie an und findet nichts, wirft der Kauf erst nach dem dritten Durchlauf, ohne Mails und Abgleich", async () => {
  await reset(); link.count = 6;
  await withBlobs(async (b) => {
    let creates = 0;
    const open = b.open;
    /* Store challenge: onlyIfNew schreibt nie, Lesen findet nichts. Die Sperre (Store locks) arbeitet normal. */
    globalThis.__testBlobs = (name) => { const st = open(name); return name !== "challenge" ? st : { ...st,
      async get() { return null; }, async getWithMetadata() { return null; }, async list() { return { blobs: [], directories: [] }; },
      async setJSON(k, v, o) { if (o?.onlyIfNew) { creates++; return { modified: false }; } return st.setJSON(k, v, o); } }; };
    await assert.rejects(purchase.handleChallengePurchase(session("cs_test_v3_nie", "nie.da@example.com", "Nie Da")), /Eintrag ändert sich laufend, bitte neu liefern/);
    assert.deepEqual([creates, mails.length, writes.length + writes2.length], [3, 0, 0], "drei Durchläufe, keine Mail, kein Abgleich, Stripe liefert neu");
  });
});

/** Nach der Bestätigung an email stört der Speicher das Löschen der Felder am Platz: art "false" (fünfmal schreibt ein fremder Lauf
 *  dazwischen, jedes onlyIfMatch findet einen neuen etag, patchJSON gibt false) oder "Fehler" (das erste Schreiben antwortet 500).
 *  t: Zeitpunkte, an denen der Platz gelesen (lesen) und das Schreiben gestört wurde (stoer). */
const disturbClearing = (b, email, art) => {
  const key = buyerKeyOf(email), open = b.open, t = [];
  let sent = false, left = art === "false" ? 5 : 1;
  mailHook = async (m) => { if (m.subject === CONFIRM) sent = true; };
  globalThis.__testBlobs = (name) => { const st = open(name); return name !== "challenge" ? st : { ...st,
    async getWithMetadata(k, o) { if (sent && k === key) t.push(["lesen", Date.now()]); return st.getWithMetadata(k, o); },
    async setJSON(k, v, o) {
      if (sent && k === key && o?.onlyIfMatch && left > 0) {
        left--; t.push(["stoer", Date.now()]);
        if (art === "Fehler") throw new Error("Speicher antwortet 500");
        const cur = await st.getWithMetadata(k, { type: "json" }); await st.setJSON(k, cur.data);
      }
      return st.setJSON(k, v, o);
    } }; };
  return { t, done: () => { globalThis.__testBlobs = open; mailHook = null; } };
};

test("V4 Felder nach den Mails: schreibt das Löschen nichts, weil sich der Eintrag fünfmal dazwischen ändert, löscht der zweite Versuch, der stündliche Lauf schickt nichts zweimal", async () => {
  await reset(); link.count = 6;
  await withBlobs(async (b) => {
    const email = "konrad.konflikt@example.com", d = disturbClearing(b, email, "false");
    await purchase.handleChallengePurchase(paid("cs_test_v4_konflikt", email, "Konrad Konflikt"));
    d.done();
    assert.equal(d.t.filter(x => x[0] === "stoer").length, 5, "der erste Versuch gibt nach 5 Konflikten false");
    const b1 = await store.getChallengeBuyer(email);
    assert.deepEqual([b1.mailPending, b1.mailClaimAt], [undefined, undefined], "der zweite Versuch löscht beide Felder");
    await at(Date.now() + purchase.MAIL_CLAIM_MS + 60000, () => plaetze.hourly(new Date(Date.now())));
    assert.deepEqual([confirmsTo(email).kauf, about(STAFF_NEW, email)], [1, 1], "keine zweite Bestätigung, kein zweiter Auftrag");
  });
});

test("V4 zweiter Versuch erst nach DONE_RETRY_MS: nach false wie nach einem Fehler wartet er mindestens 300 ms", async () => {
  assert.equal(purchase.DONE_RETRY_MS, 300);
  await reset(); link.count = 6;
  await withBlobs(async (b) => {
    for (const art of ["false", "Fehler"]) {
      const email = `pause.${art === "false" ? "konflikt" : "fehler"}@example.com`, d = disturbClearing(b, email, art);
      await purchase.handleChallengePurchase(paid(`cs_test_v4_pause_${art === "false" ? "k" : "f"}`, email, "Paula Pause"));
      d.done();
      const i = d.t.findLastIndex(x => x[0] === "stoer"), last = d.t[i][1], next = d.t.slice(i + 1).find(x => x[0] === "lesen");
      assert.ok(next, `${art}: es gibt einen zweiten Versuch`);
      assert.ok(next[1] - last >= purchase.DONE_RETRY_MS - 20, `${art}: Pause vor dem zweiten Versuch, war ${next[1] - last} ms`);
      assert.equal((await store.getChallengeBuyer(email)).mailPending, undefined, `${art}: der zweite Versuch löscht`);
    }
  });
});

/** Offene Zahlung (SEPA) einer Sitzung, wie Stripe sie vor der Zahlung meldet */
const unpaidOf = (id, email, name) => ({ ...session(id, email, name, false), payment_intent: { id: "pi_" + id, status: "processing" } });

test("V5 zwei offene Meldungen derselben Sitzung zugleich: ein Vorbehalt, eine Meldung, die zweite findet ihn", async () => {
  const run = async (where) => {
    await reset(); link.count = 6;
    const s = unpaidOf("cs_test_v5_zweimal", "zora.zweimal@example.com", "Zora Zweimal");
    const rs = await Promise.all([purchase.challengePaymentPending(s), purchase.challengePaymentPending(s)]);
    assert.deepEqual(rs.map(r => String(r.hold)).sort(), ["exists", "true"], where);
    assert.deepEqual([(await store.listChallengeHolds()).map(h => h.kind), count(OFFEN)], [["offen"], 1], `${where}: ein Vorbehalt, eine Meldung`);
    assert.equal(link.limit, 6 + 19, `${where}: der Platz zählt einmal`);
  };
  await withSlowBlobs(10, () => run("Netlify Blobs"));
  await run("Arbeitsspeicher");
});

test("V5 offene Meldung und bezahlte Verarbeitung derselben Sitzung zugleich: nach dem stündlichen Lauf kein offener Vorbehalt neben dem Teilnehmer, nie eine zweite Meldung Doppelkauf", async () => {
  const email = "olivia.overlap@example.com", K = buyerKeyOf(email);
  const cases = [
    /* Der Teilnehmer entsteht, nachdem die offene Meldung geprüft hat und bevor sie schreibt: sie findet ihn beim zweiten Lesen */
    { name: "Teilnehmer vor dem Schreiben", doppel: false, tor: (HS, S) => async (k, v, g) => {
      if (k === K && v.sessionId === S) await until(() => g.gelesen(HS) >= 2, 8000);
      if (k === HS && v.kind === "offen") await until(async () => (await g.raw(K))?.sessionId === S, 8000);
    } },
    /* Der Teilnehmer entsteht erst nach dem zweiten Lesen: der Vorbehalt bleibt neben ihm, bis der stündliche Lauf ihn wegräumt */
    { name: "Teilnehmer nach dem zweiten Lesen", doppel: false, tor: (HS, S) => async (k, v, g) => {
      if (k === HS && v.kind === "offen") await until(() => g.gelesen(HS) >= 2, 8000);
      if (k === K && v.sessionId === S) await until(() => count(OFFEN) >= 1, 8000);
    } },
    /* Die E-Mail hat schon einen Platz: der Doppelkauf entsteht, nachdem die offene Meldung geprüft hat und bevor sie schreibt */
    { name: "Doppelkauf vor dem Schreiben", doppel: true, tor: (HS) => { let first = true; return async (k, v, g) => {
      if (k === HS && v.kind === "doppelkauf") await until(() => g.gelesen(HS) >= 2, 8000);
      if (k === HS && v.kind === "offen" && first) { first = false; await until(async () => (await g.raw(HS))?.kind === "doppelkauf", 8000); }
    }; } },
  ];
  /* Nach dem stündlichen Lauf: Teilnehmer ohne Vorbehalt daneben, oder genau ein Doppelkauf, je eine Bestätigung und Meldung */
  const after = async (c, S, where) => {
    await plaetze.hourly(new Date(Date.now()));
    const holds = (await store.listChallengeHolds()).map(h => [h.kind, h.sessionId]), b = await store.getChallengeBuyer(email);
    assert.deepEqual([b?.sessionId, holds], c.doppel ? ["cs_test_v5_frueher", [["doppelkauf", S]]] : [S, []], `${where}: nach dem stündlichen Lauf`);
    assert.deepEqual([confirmsTo(email).kauf, about(STAFF_NEW, email), about(DOPPEL, email)], [1, 1, c.doppel ? 1 : 0], `${where}: je eine Bestätigung und Meldung, keine zweite Meldung Doppelkauf`);
  };
  const setup = async (c, S) => { if (c.doppel) await store.saveChallengeBuyer({ email, name: "Olivia Overlap", sessionId: "cs_test_v5_frueher", paidAt: new Date().toISOString() }); paid(S, email, "Olivia Overlap"); };
  for (const [i, c] of cases.entries()) {
    await reset(); link.count = 6;
    const S = `cs_test_v5_overlap_${i}`, HS = "vorbehalt/" + store.hashKey(S);
    await withGates(10, c.tor(HS, S), async () => {
      await setup(c, S);
      const [k, u] = await Promise.all([purchase.handleChallengePurchase(sessions[S]), purchase.challengePaymentPending(unpaidOf(S, email, "Olivia Overlap"))]);
      const holds = (await store.listChallengeHolds()).map(h => [h.kind, h.sessionId]);
      if (i === 0) assert.deepEqual([k.outcome, u.hold, holds, count(OFFEN)], ["participant", "participant", [], 0], `${c.name}: Vorbehalt gleich wieder gelöscht, keine Meldung offen`);
      if (i === 1) assert.deepEqual([k.outcome, u.hold, holds, count(OFFEN)], ["participant", true, [["offen", S]], 1], `${c.name}: Vorbehalt bleibt bis zum stündlichen Lauf`);
      if (i === 2) assert.deepEqual([k.outcome, u.hold, holds, count(OFFEN)], ["doppelkauf", "exists", [["doppelkauf", S]], 0], `${c.name}: der Doppelkauf bleibt, keine Meldung offen`);
      await after(c, S, c.name);
    });
  }
  /* Arbeitsspeicher, beide Reihenfolgen des Starts */
  for (const doppel of [false, true]) for (const unpaidFirst of [false, true]) {
    await reset(); link.count = 6;
    const S = `cs_test_v5_speicher_${doppel ? "d" : "t"}_${unpaidFirst ? "o" : "b"}`, c = { doppel };
    await setup(c, S);
    const calls = [() => purchase.handleChallengePurchase(sessions[S]), () => purchase.challengePaymentPending(unpaidOf(S, email, "Olivia Overlap"))];
    await Promise.all((unpaidFirst ? calls.reverse() : calls).map(f => f()));
    await after(c, S, `Arbeitsspeicher, ${doppel ? "Doppelkauf" : "Teilnehmer"}, ${unpaidFirst ? "offen zuerst" : "bezahlt zuerst"}`);
  }
});

test("V6 Sperre greift: hält ein Abgleich die Sperre 1,5 Sekunden, legen Kauf und Vertrag erst nach der Freigabe an, nicht erst nach 3 Sekunden", async () => {
  await reset(); link.count = 6;
  const kauf = "sina.sperre@example.com", vertrag = "viktor.sperre@example.com", t0 = Date.now(), held = await holdLock(1500);
  const k = purchase.handleChallengePurchase(session("cs_test_v6_sperre", kauf, "Sina Sperre"));
  const v = enrol.enrolByContract({ name: "Viktor Sperre", email: vertrag, tariff: "SKILL 12 Monate", source: "studio" }, BEFORE);
  await sleep(700);
  assert.deepEqual([await store.getChallengeBuyer(kauf), await store.getChallengeBuyer(vertrag), mails.length], [null, null, 0], "nach 0,7 Sekunden weder Platz noch Mail");
  await until(async () => !!(await store.getChallengeBuyer(kauf)) && !!(await store.getChallengeBuyer(vertrag)), 3000);
  const took = Date.now() - t0;
  assert.ok(took >= 1450 && took < 2700, `angelegt nach der Freigabe, nicht ohne Sperre, war ${took} ms`);
  const [a, b] = await Promise.all([k, v]); await held.released;
  assert.deepEqual([a.outcome, b.status], ["participant", "added"]);
});

test("V6 entfernte Sitzung: scheitert das Streichen der ausstehenden Mails, nur ins Log, outcome removed ohne Fehler und ohne Mail", async () => {
  await reset(); link.count = 6;
  await withBlobs(async (b) => {
    const email = "erna.entfernt@example.com", key = buyerKeyOf(email);
    await store.saveChallengeBuyer({ email, name: "Erna Entfernt", sessionId: "cs_test_v6_erna", paidAt: ago(10 * 60000), mailPending: true, mailClaimAt: ago(10 * 60000) });
    await store.markChallengeRemoved(email, "cs_test_v6_erna");
    b.fail.write = (name, k) => name === "challenge" && k === key;
    const out = await logs(() => purchase.handleChallengePurchase(session("cs_test_v6_erna", email, "Erna Entfernt")));
    b.fail.write = null;
    assert.equal(out.result.outcome, "removed");
    assert.ok(out.lines.some(l => l.startsWith("challenge purchase removed mail mark") && /Speicher antwortet 500/.test(l)), "der Fehler steht im Log");
    assert.deepEqual([(await store.getChallengeBuyer(email)).mailPending, mails.length], [true, 0], "nichts gestrichen, keine Mail, der nächste Lauf versucht es wieder");
  });
});

test("V5 zweites Lesen nach dem Anlegen scheitert: der Vorbehalt bleibt (zählt eher zu viel), die Meldung geht raus, kein Fehler", async () => {
  await reset(); link.count = 6;
  await withBlobs(async (b) => {
    const email = "lena.lesefehler@example.com", key = buyerKeyOf(email);
    let reads = 0;
    b.fail.read = (name, k) => name === "challenge" && k === key && ++reads === 2;
    const r = await purchase.challengePaymentPending(unpaidOf("cs_test_v5_lesen", email, "Lena Lesefehler"));
    b.fail.read = null;
    assert.deepEqual([reads, r.hold, (await store.listChallengeHolds()).map(h => h.kind), count(OFFEN), link.limit], [2, true, ["offen"], 1, 6 + 19]);
  });
});

/* ---------- Vierte Prüfung 21.12.2026 (W1 und W3) ---------- */
const HINT = "so zuletzt vollständig gelesen, danach ließ sich die Teilnehmerliste nicht mehr ganz lesen";
const RANGE1 = "Welle 1 (02.01. bis 12.02.2027)", RANGE2 = "Welle 2 (16.01. bis 26.02.2027)";
/** Zeile einer Meldung voll oder überbucht zu Welle w, bis zum Ende ihres Absatzes */
const seatLine = (m, w) => (m.html.match(new RegExp(`Welle ${w} \\([^)]*\\): [^<]*`)) || [""])[0];
/** So soll die Zeile lauten, mit oder ohne Hinweis */
const belegt = (range, n, hint, reason = "Kauf über Stripe") => `${range}: ${n} von 20 Plätzen belegt laut /challenge/coach (Teilnehmer und vorbehaltene Plätze)${hint ? `, ${HINT}` : ""}. Anlass: ${reason}.`;

test("W1 Zeitgrenze nach einer unlesbaren Runde (RV5-E): die Meldung nennt die zuletzt vollständig gelesene Zahl mit Hinweis", async () => {
  await reset(); link.count = 24;
  await withBlobs(async (b) => {
    await fill(21);
    const bad = (await b.open("challenge").list({ prefix: "kauf/" })).blobs[0].key;
    /* Vor der Sperre und in Runde 1 lesbar (Runde 1 schließt bei 21), Nachzählung und Runde 2 nicht, dazu hängt Stripe in Runde 2 */
    let reads = 0;
    b.fail.read = (name, key) => { if (name !== "challenge" || key !== bad || ++reads < 3) return false; link.hang = true; return true; };
    const r = await seats.syncSeats("Kauf über Stripe", BEFORE, { added: true, wave: 1, budgetMs: 400 });
    link.hang = false; b.fail.read = null;
    assert.deepEqual([r.ok, r.why, reads], [false, "Zeitgrenze 400 ms erreicht", 5]);
    assert.deepEqual([writes, writes2], [[{ active: "false", inactive_message: seats.fullMessage(WAVES[0]) }], []], "geschlossen in Runde 1, danach nichts geschrieben");
    assert.deepEqual(subjects(), [`${tag(1)}: überbucht, 21 von 20 Plätzen`]);
    assert.equal(seatLine(mails[0], 1), belegt(RANGE1, 21, true));
    assert.match(mails[0].html, /Stripe hat nicht rechtzeitig geantwortet\./);
  });
});

test("W1 Zeitgrenze mit lesbarer Liste: die Zahl der Runde ohne Hinweis, ohne vollständig gelesene Zahl dieses Abgleichs neu gezählt, auch ohne", async () => {
  /* Stripe hängt in Runde 1, die Liste ist lesbar */
  await reset({ hang: true }); await fill(21);
  let r = await seats.syncSeats("Kauf über Stripe", BEFORE, { added: true, wave: 1, budgetMs: 100 });
  link.hang = false;
  assert.deepEqual([r.ok, r.why], [false, "Zeitgrenze 100 ms erreicht"]);
  assert.deepEqual(subjects(), [`${tag(1)}: überbucht, 21 von 20 Plätzen`]);
  assert.equal(seatLine(mails[0], 1), belegt(RANGE1, 21, false));
  /* Vor der Sperre und in Runde 1 unlesbar, Stripe hängt: an der Zeitgrenze neu gezählt und jetzt lesbar, die Zahl ist die neueste */
  await reset({ hang: true });
  await withBlobs(async (b) => {
    await fill(20);
    const bad = (await b.open("challenge").list({ prefix: "kauf/" })).blobs[0].key;
    let reads = 0;
    b.fail.read = (name, key) => name === "challenge" && key === bad && ++reads <= 4;
    r = await seats.syncSeats("Kauf über Stripe", BEFORE, { added: true, wave: 1, budgetMs: 100 });
    link.hang = false; b.fail.read = null;
    assert.deepEqual([r.ok, reads], [false, 5], "zwei Zählungen vor der Sperre, zwei in Runde 1, eine neue an der Zeitgrenze");
    assert.deepEqual(subjects(), [`${tag(1)}: alle 20 Plätze vergeben`]);
    assert.equal(seatLine(mails[0], 1), belegt(RANGE1, 20, false));
  });
});

test("W1 lesbare Liste: nach einem Fehler von Stripe und nach einem Eintrag, der erst beim zweiten Zählen lesbar ist, nennt die Meldung die Zahl der Runde ohne Hinweis", async () => {
  await reset({ fail: 500 }); await fill(21);
  let r = await seats.syncSeats("Kauf über Stripe", BEFORE, { added: true, wave: 1 });
  assert.deepEqual([r.ok, r.why], [false, "Stripe 500 keine <b>Berechtigung</b>"]);
  assert.deepEqual(subjects(), [`${tag(1)}: überbucht, 21 von 20 Plätzen`]);
  assert.match(mails[0].html, /Der Abgleich mit Stripe ist fehlgeschlagen \(Stripe 500 keine &lt;b&gt;Berechtigung&lt;\/b&gt;\)\./);
  assert.equal(seatLine(mails[0], 1), belegt(RANGE1, 21, false));
  /* Vor der Sperre beim ersten Zählen unlesbar, beim zweiten lesbar, danach immer: die Meldung beim Schließen ohne Hinweis */
  await reset();
  await withBlobs(async (b) => {
    await fill(21);
    const bad = (await b.open("challenge").list({ prefix: "kauf/" })).blobs[0].key;
    let reads = 0;
    b.fail.read = (name, key) => name === "challenge" && key === bad && ++reads === 1;
    r = await seats.syncSeats("Kauf über Stripe", BEFORE, { added: true, wave: 1 });
    b.fail.read = null;
    assert.deepEqual([r.ok, r.action, reads], [true, "close", 4]);
    assert.deepEqual(subjects(), [`${tag(1)}: überbucht, 21 von 20 Plätzen`]);
    assert.equal(seatLine(mails[0], 1), belegt(RANGE1, 21, false));
  });
});

test("W1 Nachzählung scheitert mit einem Fehler des Speichers: die Meldung beim Fehler nennt die Zahl der Runde mit Hinweis", async () => {
  await reset();
  await withBlobs(async (b) => {
    await fill(21);
    /* Je Zählung zwei Abfragen der Liste (kauf/ und vorbehalt/): vor der Sperre die 1. und 2., in Runde 1 die 3. und 4., die Nachzählung scheitert */
    const open = b.open; let lists = 0;
    globalThis.__testBlobs = (name) => { const st = open(name); return name !== "challenge" ? st : { ...st, async list(o) { if (++lists >= 5) throw new Error("Speicher antwortet 500"); return st.list(o); } }; };
    const r = await seats.syncSeats("Kauf über Stripe", BEFORE, { added: true, wave: 1 });
    globalThis.__testBlobs = open;
    assert.deepEqual([r.ok, r.why], [false, "Speicher antwortet 500"]);
    assert.deepEqual(writes, [{ active: "false", inactive_message: seats.fullMessage(WAVES[0]) }], "Runde 1 hat mit lesbarer Liste geschlossen");
    assert.deepEqual(subjects(), [`${tag(1)}: überbucht, 21 von 20 Plätzen`]);
    assert.match(mails[0].html, /Der Abgleich mit Stripe ist fehlgeschlagen \(Speicher antwortet 500\)\./);
    assert.equal(seatLine(mails[0], 1), belegt(RANGE1, 21, true));
  });
});

test("W1 Welle 2 schließt, danach ist die Liste unlesbar: die Meldung nennt die zuletzt gelesene Zahl der Welle 2 mit Hinweis, nicht die der Welle 1", async () => {
  await reset();
  await withBlobs(async (b) => {
    await fill(21, "zwei", 2); await fill(3);
    const bad = (await b.open("challenge").list({ prefix: "kauf/" })).blobs[0].key;
    let reads = 0;
    b.fail.read = (name, key) => name === "challenge" && key === bad && ++reads >= 3;
    const r = await seats.syncSeats("Kauf über Stripe", BEFORE, { added: true, wave: 2 });
    b.fail.read = null;
    assert.deepEqual([r.ok, r.why], [false, "Teilnehmerliste nicht vollständig lesbar"]);
    assert.deepEqual(writes2, [{ active: "false" }], "Runde 1 schließt Welle 2, die letzte Welle ohne eigenen Text");
    assert.deepEqual(subjects(), [`${tag(2)}: überbucht, 21 von 20 Plätzen`, "Six Week Challenge: Plätze im Stripe-Link nicht abgeglichen"]);
    assert.equal(seatLine(mails[0], 2), belegt(RANGE2, 21, true));
  });
});

test("W1 vollständige Nachzählung mit neuer Zahl, danach unlesbar oder ein Fehler: die Meldung nennt die Zahl der Nachzählung mit Hinweis", async () => {
  await reset();
  await withBlobs(async (b) => {
    await fill(20);
    const bad = (await b.open("challenge").list({ prefix: "kauf/" })).blobs[0].key;
    let reads = 0;
    b.fail.read = (name, key) => name === "challenge" && key === bad && ++reads >= 4;
    /* Runde 1 zählt 20 und schließt, dabei kommt ein 21. Platz dazu, die Nachzählung liest 21 vollständig, Runde 2 ist unlesbar */
    link.onGet = () => fill(1, "spaet");
    const r = await seats.syncSeats("Kauf über Stripe", BEFORE, { added: true, wave: 1 });
    b.fail.read = null;
    assert.deepEqual([r.ok, r.why, reads], [false, "Teilnehmerliste nicht vollständig lesbar", 5]);
    assert.deepEqual(writes, [{ active: "false", inactive_message: seats.fullMessage(WAVES[0]) }]);
    assert.deepEqual(subjects(), [`${tag(1)}: überbucht, 21 von 20 Plätzen`, "Six Week Challenge: Plätze im Stripe-Link nicht abgeglichen"]);
    assert.match(mails[0].html, /Grund: alle 20 Plätze vergeben\./);
    assert.equal(seatLine(mails[0], 1), belegt(RANGE1, 21, true));
  });
  /* Dasselbe, nur scheitert die Zählung der Runde 2 mit einem Fehler: auch die Meldung beim Fehler nennt die Zahl der Nachzählung */
  await reset();
  await withBlobs(async (b) => {
    await fill(20);
    /* Je Zählung zwei Abfragen der Liste: vor der Sperre die 1. und 2., Runde 1 die 3. und 4., Nachzählung die 5. und 6., Runde 2 scheitert */
    const open = b.open; let lists = 0;
    globalThis.__testBlobs = (name) => { const st = open(name); return name !== "challenge" ? st : { ...st, async list(o) { if (++lists >= 7) throw new Error("Speicher antwortet 500"); return st.list(o); } }; };
    link.onGet = () => fill(1, "spaet");
    const r = await seats.syncSeats("Kauf über Stripe", BEFORE, { added: true, wave: 1 });
    globalThis.__testBlobs = open;
    assert.deepEqual([r.ok, r.why], [false, "Speicher antwortet 500"]);
    assert.deepEqual(subjects(), [`${tag(1)}: überbucht, 21 von 20 Plätzen`]);
    assert.match(mails[0].html, /Der Abgleich mit Stripe ist fehlgeschlagen \(Speicher antwortet 500\)\./);
    assert.equal(seatLine(mails[0], 1), belegt(RANGE1, 21, true));
  });
});

test("W1 nur die Nachzählung der letzten Runde unlesbar: die Meldung nennt die Zahl dieser Runde mit Hinweis, beim Schließen wie bei voll", async () => {
  for (const active of [true, false]) {
    const where = active ? "Link offen, der Abgleich schließt" : "Link von Stripe geschlossen";
    await reset({ active });
    await withBlobs(async (b) => {
      await fill(20);
      const bad = (await b.open("challenge").list({ prefix: "kauf/" })).blobs[0].key;
      /* Die Zählung jeder Runde liest vollständig, jede Nachzählung nicht: drei Runden, die letzte endet mit ihrer Zahl und ohne Fehler */
      let reads = 0;
      b.fail.read = (name, key) => name === "challenge" && key === bad && [3, 5, 7].includes(++reads);
      const r = await seats.syncSeats("Kauf über Stripe", BEFORE, { added: true, wave: 1 });
      b.fail.read = null;
      assert.deepEqual([r.ok, r.taken, reads], [true, 20, 7], `${where}: drei Runden, kein Fehler`);
      assert.deepEqual(subjects(), [`${tag(1)}: ${active ? "Stripe-Link geschlossen" : "alle 20 Plätze vergeben"}`], where);
      assert.equal(seatLine(mails[0], 1), belegt(RANGE1, 20, true), where);
    });
  }
});

test("W3 withSeatLock wartet 3 Sekunden: hält ein Abgleich die Sperre 3,7 Sekunden, hat ein Kauf nach 2,4 Sekunden noch keinen Platz, nach 3,45 Sekunden schon", async () => {
  await reset(); link.count = 6;
  const email = "wanda.warten@example.com";
  const out = await logs(async () => {
    const t0 = Date.now(), held = await holdLock(3700);
    const k = purchase.handleChallengePurchase(session("cs_test_w3_warten", email, "Wanda Warten"));
    /* Auch wenn eine Prüfung scheitert: erst den Kauf zu Ende laufen lassen und die Sperre freigeben, sonst stören beide die nächsten Tests */
    try {
      await sleep(2400 - (Date.now() - t0));
      assert.equal(await store.getChallengeBuyer(email), null, "nach 2,4 Sekunden wartet der Kauf noch auf die Sperre, nicht nur 2 Sekunden");
      await sleep(3450 - (Date.now() - t0));
      assert.ok(await store.getChallengeBuyer(email), "nach 3,45 Sekunden hat er ohne die Sperre angelegt, er wartet nicht 4 Sekunden");
    } finally { await k.catch(() => null); await held.released; }
    assert.equal((await k).outcome, "participant");
  });
  assert.ok(out.lines.includes("challenge-seats withSeatLock: Sperre nicht bekommen, läuft ohne"));
});

test("W3 Prüfung bestätigen, während der Kauf derselben Person die Welle füllt: der Abgleich des Vertragswegs ohne neuen Platz meldet nichts", async () => {
  const email = "paula.platz@example.com";
  for (const mode of ["frei", "speicher"]) {
    await reset({ active: false, count: 24, limit: 24 }); // Stripe hat den Link am Limit geschlossen, kein Abgleich schließt ihn
    const s = session(`cs_test_w3_voll_${mode}`, email, "Paula Platz");
    const out = await logs(() => seatRace(mode, buyerKeyOf(email), x => x.sessionId === s.id, async () => {
      await fill(19);
      await store.saveChallengeHold({ sessionId: `pruefung-test-w3-${mode}`, kind: "pruefung", name: "Paula Platz", at: new Date().toISOString(), email, tariff: "SKILL 12 Monate", contractId: "12345" });
      const hid = (await store.listChallengeHolds())[0].hid;
      return [() => purchase.handleChallengePurchase(s), () => enrol.confirmReviewHold(hid, BEFORE)];
    }, async ([k, c]) => {
      assert.deepEqual([k.outcome, c.status, await store.listChallengeHolds(), await store.countChallengeSeatsByWave()], ["participant", "exists", [], { 1: 20, 2: 0, unknown: 0 }], `${mode}: der Kauf füllt die Welle, der Vorbehalt ist weg`);
      const full = mails.filter(m => /alle 20 Plätze vergeben|überbucht|Stripe-Link geschlossen/.test(m.subject));
      assert.ok(full.some(m => m.html.includes("Anlass: Kauf über Stripe.")), `${mode}: der Abgleich nach dem Kauf meldet die volle Welle`);
      assert.deepEqual(full.filter(m => m.html.includes("Anlass: Platz über Mitgliedschaft online.")).map(m => m.subject), [], `${mode}: der Abgleich des Vertragswegs hat keinen Platz dazugegeben und meldet nichts`);
    }));
    assert.ok(out.lines.some(l => l.startsWith("challenge-seats Platz über Mitgliedschaft online:")), `${mode}: der Vertragsweg hat abgeglichen`);
  }
});

test("W3 Vertrag nach Welle 2, weil ein anderer Vertrag zwischen Vorprüfung und Sperre den letzten Platz der Welle 1 nimmt: Mail, Meldung und Abgleich nennen Welle 2", async () => {
  /* Beide Links hat Stripe am Limit geschlossen: kein Abgleich schließt, nur die Meldung voll zeigt, für welche Welle er den neuen Platz bekam */
  await reset({ active: false }, { active: false });
  await fill(19); await fill(19, "zwei", 2);
  const a = "anton.ausweich@example.com", b = "berta.bereit@example.com";
  const own = await store.acquireLock("challenge-seats", 60000); assert.ok(own);
  /* Anton prüft vor der Sperre: Welle 1 hat noch einen Platz, dann wartet er auf die Sperre */
  const pa = enrol.enrolByContract({ name: "Anton Ausweich", email: a, tariff: "SKILL 12 Monate", source: "studio" }, BEFORE);
  await sleep(40);
  /* Ist die Sperre frei, kommt Berta vor Antons nächstem Versuch dran und nimmt den letzten Platz der Welle 1 */
  await store.releaseLock("challenge-seats", own);
  const pb = enrol.enrolByContract({ name: "Berta Bereit", email: b, tariff: "SKILL 12 Monate", source: "online", verified: true }, BEFORE);
  const [ra, rb] = await Promise.all([pa, pb]);
  assert.deepEqual([rb.status, rb.wave, ra.status, ra.wave, ra.taken], ["added", 1, "added", 2, 20], "Berta in Welle 1, Anton unter der Sperre neu gezählt in Welle 2");
  assert.deepEqual(await store.countChallengeSeatsByWave(), { 1: 20, 2: 20, unknown: 0 });
  assert.match(mails.find(m => m.subject === CONFIRM && JSON.stringify(m.to).includes(a)).html, /Zeitraum: 16\.01\. bis 26\.02\.2027/, "Antons Bestätigung nennt Welle 2");
  assert.ok(mails.some(m => m.subject === VERGEBEN && m.html.includes("Anton Ausweich") && m.html.includes(`${RANGE2}, Platz 20 von 20`)), "Antons Meldung nennt Welle 2");
  const fullFrom = (src) => mails.filter(m => /alle 20 Plätze vergeben|überbucht|Stripe-Link geschlossen/.test(m.subject) && m.html.includes(`Anlass: Platz über Mitgliedschaft ${src}.`)).map(m => m.subject);
  assert.deepEqual(fullFrom("im Studio"), [`${tag(2)}: alle 20 Plätze vergeben`], "Antons Abgleich gilt Welle 2, nicht Welle 1");
  assert.deepEqual(fullFrom("online"), [`${tag(1)}: alle 20 Plätze vergeben`], "Bertas Abgleich gilt Welle 1");
});
