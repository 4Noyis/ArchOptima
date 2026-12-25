/**
 * Metni henüz yazılmamış bölümlerin yerine geçen en küçük tanımlar: sayılar ve modeller gerçek (levels/data), metinler yer tutucu.
 * Motorun 26 bölümün hepsini oynatabildiğini, bölümler yazılmadan önce sınamak için kullanılır.
 */
import fs from "node:fs";
import path from "node:path";
import type { LevelData, LevelDef } from "../../src/lib/game/levels/types";

/** Yer tutucu bölümün tanıtım metni: yazılmış bölümden ayırmaya yarar. */
export const STAND_IN = "yer tutucu";
const dir = path.join(__dirname, "../../src/lib/game/levels/data");
const quiz = { intro: [{ text: "Soru" }], answers: [{ text: "A", reply: "a", good: true }, { text: "B", reply: "b" }, { text: "C", reply: "c" }] };

const standIn = (id: string, data: LevelData): LevelDef => ({
  id, data, title: id, blurb: STAND_IN, focus: "",
  waves: data.waves.map((_, i) => `Dalga ${i + 1}`),
  rules: data.rules.map((_, i) => ({ why: `Kural ${i + 1} sağlanmadı.`, hint: `Kural ${i + 1}`, damage: "lost" })),
  story: { ...quiz, checkpoints: [{ after: 1, ...quiz }], won: { text: "Kazandın" }, lost: { text: "Kaybettin" } },
  cards: [], stars: { spent: 0, third: { text: "", ok: () => true } },
});

export async function standIns(): Promise<Record<string, LevelDef>> {
  const ids = fs.readdirSync(dir).filter((f) => f.endsWith(".ts")).map((f) => f.slice(0, -3)).sort();
  const levels = await Promise.all(ids.map(async (id) => standIn(id, ((await import(`../../src/lib/game/levels/data/${id}.ts`)) as { data: LevelData }).data)));
  return Object.fromEntries(levels.map((l) => [l.id, l]));
}
