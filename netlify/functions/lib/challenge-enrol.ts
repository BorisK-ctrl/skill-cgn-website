/* Six Week Challenge: Platz über eine Mitgliedschaft mit 12 Monaten (Boris 20.12.2026, "Tür 2"). Wer bis zum Anmeldeschluss der letzten
   Welle (14.01.2027) eine Mitgliedschaft mit 12 Monaten abschließt, bekommt den Platz ohne Aufpreis, solange Plätze frei sind (20 je Welle,
   Käufer und Vertragskunden zusammen). Der Platz liegt in der nächsten offenen Welle mit freiem Platz: bis 31.12. Start 02.01., danach
   Start 16.01. (src/config/challenge.ts WAVES).
   Zwei Wege rufen enrolByContract: das Team auf /challenge/coach (Abschluss im Studio, challenge-coach.mts) und der Online-Abschluss von
   SKILL mit 12 Monaten (checkout-lead.mts, nur beim ersten Abschluss-Aufruf). Der Platz entsteht ohne Stripe (via "vertrag"), der Teilnehmer
   bekommt die Bestätigung mit dem Link in den Hub, das Team eine Meldung mit den To-dos. Wer schon einen Platz hat, bekommt keinen zweiten.
   Garantie für diese Teilnehmer: ein beitragsfreier Monat statt Erstattung (Teilnahmebedingungen Ziffer 7). */
import { listChallengeBuyers, saveChallengeBuyer } from "./store";
import { challengeAccess } from "./challenge";
import { send, wrap, sendStaffAlert } from "./notify";
import { WAVES, CHALLENGE_STATUS, openWaves, wave as waveOf, type Wave } from "../../../src/config/challenge";

export const SEATS = 20;
export const CONTRACT_TARIFFS = ["SKILL 12 Monate", "GYM 12 Monate"] as const;
/** Angebot gilt für Abschlüsse bis zum Anmeldeschluss der letzten Welle (14.01.2027, 24 Uhr Berliner Zeit). */
export const CONTRACT_OFFER_END = WAVES[WAVES.length - 1].signupEnd;
export const contractOfferOpen = (now = Date.now()) => CHALLENGE_STATUS.live && now <= CONTRACT_OFFER_END;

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

export type EnrolResult = { status: "added" | "exists" | "full" | "closed" | "unavailable"; mailed: boolean; taken: number; wave?: 1 | 2 };
export async function enrolByContract(p: { name: string; email: string; phone?: string; tariff: string; source: "studio" | "online" }, now = Date.now()): Promise<EnrolResult> {
  const email = p.email.trim().toLowerCase(), name = p.name.trim(), phone = (p.phone || "").trim();
  const buyers = await listChallengeBuyers();
  if (buyers.some(x => x.email.trim().toLowerCase() === email)) return { status: "exists", mailed: false, taken: buyers.length };
  if (!contractOfferOpen(now)) return { status: "closed", mailed: false, taken: buyers.length };
  /* Nächste offene Welle mit freiem Platz */
  const inWave = (id: number) => buyers.filter(x => (x.wave || 1) === id).length;
  const W = openWaves(now).find(w => inWave(w.id) < SEATS);
  if (!W) return { status: "full", mailed: false, taken: buyers.length };
  if (!challengeAccess.configured()) return { status: "unavailable", mailed: false, taken: inWave(W.id) };
  await saveChallengeBuyer({ email, name, ...(phone ? { phone } : {}), sessionId: "vertrag-" + now, paidAt: new Date(now).toISOString(), ...(W.id === 2 ? { wave: 2 as const } : {}), via: "vertrag", tariff: p.tariff });
  const hub = challengeAccess.hubLink(challengeAccess.token({ name, email, phone, wave: W.id }));
  const mailed = !!(await send(email, "Du bist dabei: Six Week Challenge bei SKILL CGN", contractMail(name, p.tariff, hub, W), "info@skill-studios.com").catch(e => { console.log("challenge contract mail error", String(e)); return false; }));
  await sendStaffAlert("Six Week Challenge: Platz über Mitgliedschaft vergeben", [
    `${name}, ${p.tariff}, ${p.source === "online" ? "online abgeschlossen" : "im Studio eingetragen"}. Welle ${W.id} (${W.range}), Platz ${inWave(W.id) + 1} von ${SEATS}.`,
    p.source === "online" ? "Der Vertrag kam über die Website, er steht in Magicline." : "To-do: In Magicline prüfen, dass der Vertrag mit 12 Monaten wirklich angelegt ist.",
    `To-do: In Mywellness den Kontakt in die Gruppe ${W.group} setzen. Dann erscheint er automatisch in der Challenge mit Start ${W.short}`,
    "Pflicht beim Startscan: Sensor koppeln und in Mywellness prüfen, dass der Kontakt als Teilnehmer erscheint.",
    mailed ? "Die Bestätigung mit dem Link in den Hub ist verschickt." : "Achtung: Die Bestätigungsmail ging nicht raus. Der Teilnehmer kann den Link auf skill-studios.com/challenge/hub anfordern.",
  ]).catch(() => false);
  console.log(`challenge enrol via=vertrag source=${p.source} mail=${mailed}`);
  return { status: "added", mailed, taken: inWave(W.id) + 1, wave: W.id };
}
