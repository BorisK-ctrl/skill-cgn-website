/* Neubau nach Mitternacht an Umschalttagen (Auftrag Tarife 2027, D19). Das vorgerenderte HTML zeigt den Stand des Build-Tags: ein Build vom
   30.11.2026 liefert ab 1.12. bis zum Laden von JavaScript noch Black Week, alte Tarife und im Kopf "statt 89 €" (src/lib/umschalttage.ts).
   Läuft jeden Tag um 23:05 und 23:35 UTC, also kurz nach Mitternacht Berliner Zeit (im Sommer eine Stunde später). Ist heute in Berlin ein
   Umschalttag (1.12.2026, Tag nach dem Ende von START 39 bzw. BACK 39, 25.12.2026 nach dem Weihnachtsgutschein), löst sie einmal den Build Hook aus. Der zweite Lauf baut nur, wenn
   der erste nicht geklappt hat (Eintrag im Blob-Store "neubau").
   Einrichten: in Netlify unter Build and deploy, Build hooks einen Hook für den Branch main anlegen und die Adresse als Variable
   BUILD_HOOK_URL eintragen (https://api.netlify.com/build_hooks/…). Ohne Variable baut sie nicht und schreibt nur ins Log, dann am Umschalttag
   nach 00:00 von Hand neu bauen (Push auf main oder npm run deploy). Sendet nichts außer dem einen Aufruf des Build Hooks. */
import type { Config } from "@netlify/functions";
import { berlinToday } from "../../src/lib/datum";
import { buildHookUrl, rebuildDue, SWITCH_DAYS } from "../../src/lib/umschalttage";
import { getRebuildMark, saveRebuildMark, type RebuildMark } from "./lib/store";

export interface NeubauResult { today: string; due: boolean; triggered: boolean; note: string }
type Post = (url: string) => Promise<{ ok: boolean; status: number }>;

/** Ein Lauf. now, hook und post nur für den Test (scripts/test-server-tarife.mjs), sonst Uhr, BUILD_HOOK_URL und fetch. */
export async function runNeubau(opts: { now?: Date; hook?: unknown; post?: Post } = {}): Promise<NeubauResult> {
  const today = berlinToday(opts.now ?? new Date());
  if (!rebuildDue(today)) return { today, due: false, triggered: false, note: `kein Umschalttag (${SWITCH_DAYS.join(", ")})` };
  const hook = buildHookUrl(opts.hook ?? process.env.BUILD_HOOK_URL);
  if (!hook) return { today, due: true, triggered: false, note: "BUILD_HOOK_URL fehlt oder ist kein Netlify Build Hook, bitte von Hand neu bauen" };
  let mark: RebuildMark | null = null;
  try { mark = await getRebuildMark(today); } catch (e) { console.log("datum-neubau Eintrag lesen", String(e)); }
  if (mark) return { today, due: true, triggered: false, note: `schon ausgelöst ${mark.at}` };
  const post: Post = opts.post ?? (url => fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }));
  const r = await post(`${hook}?trigger_title=${encodeURIComponent(`Neubau Umschalttag ${today}`)}`).catch(e => { console.log("datum-neubau Aufruf", String(e)); return { ok: false, status: 0 }; });
  if (!r.ok) return { today, due: true, triggered: false, note: `Build Hook antwortet ${r.status}` };
  await saveRebuildMark(today, { at: new Date().toISOString(), status: r.status }).catch(e => console.log("datum-neubau Eintrag speichern", String(e)));
  return { today, due: true, triggered: true, note: "Build ausgelöst" };
}

export default async () => {
  const r = await runNeubau().catch((e): NeubauResult => ({ today: berlinToday(), due: false, triggered: false, note: `Fehler ${String(e)}` }));
  if (r.due || r.triggered) console.log(`datum-neubau ${r.today}: ${r.note}`);
  return new Response(JSON.stringify(r), { headers: { "Content-Type": "application/json" } });
};
export const config: Config = { schedule: "5,35 23 * * *" };
