/**
 * Motorun kanıtı: docs/arena içindeki 26 tasarımın hepsi gerçek motorda, gerçek bütçeyle oynanır ve sonuç tasarımdaki tabloyla karşılaştırılır.
 */
import fs from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { BOARD } from "../../src/lib/game/components";
import { analyze } from "../../src/lib/game/board";
import { LEVEL_ORDER, LEVELS } from "../../src/lib/game/levels";
import type { Build } from "../../src/lib/game/levels/types";
import { SCENARIOS } from "../../src/lib/game/scenario";
import { boardOf, designOf, expectIntro, expectLoses, expectNumbers, expectRows, expectRules, expectWins, finalBuild, forecastOf, playRun, SEEDS, type Losing, type Row } from "./kit";
import { STAND_IN } from "./proof-levels";
import json from "./proof.json";

vi.mock("../../src/lib/game/levels", async (original) => {
  const real = await original<typeof import("../../src/lib/game/levels")>();
  return { ...real, LEVELS: { ...(await (await import("./proof-levels")).standIns()), ...real.LEVELS } };
});

const proof = json as unknown as Record<string, { run: Build[]; rows: (Omit<Row, "top"> & { top: string })[]; loses: Losing[] }>;

const ids = LEVEL_ORDER.filter((id) => id in proof);

it("kanıt dosyası 26 bölümün hepsini içerir ve hepsi yazılmış, oyuna yüklenir", () => {
  expect(ids).toHaveLength(26);
  expect(ids.filter((id) => LEVELS[id].blurb === STAND_IN)).toEqual([]);
  expect(Object.keys(proof).sort()).toEqual([...ids].sort());
  expect(SCENARIOS.filter((s) => s.level).map((s) => s.id).sort()).toEqual([...ids].sort());
});

describe.each(ids)("%s", (id) => {
  const doc = designOf(id);

  it("sayılar, dalgalar ve mağaza tasarım dosyasındakiyle aynı", () => {
    expectNumbers(LEVELS[id]);
  });

  it("geçme kuralları tasarımla aynı dalgada, aynı formülle; parça eksilince dalga kaybedilir", () => {
    expect(expectRules(LEVELS[id])).toEqual([]);
  });

  it("örnek kurulum her tohumda kazanır; bütün parçalar bağlı", () => expectWins(id, doc.run));

  it("doluluk, gecikme ve para tasarımdaki tabloyla aynı", () => expectRows(id, doc.run, doc.rows));

  it.each(doc.loses.map((l) => [l.name, l] as const))("kaybeden kurulum: %s", (_, lose) => expectLoses(id, lose));
});

it("autocomplete: üçüncü yıldızın sınırı örnek kurulumdan fazlasını ister, ama kartsız ulaşılır", () => {
  const limit = Number(/^- ★★★ Stay under (\d+) ms/m.exec(fs.readFileSync("docs/arena/levels/15-autocomplete.md", "utf8"))![1]);
  const slowest = (run: Build[]) => {
    expectWins("autocomplete", run);
    return Math.max(...SEEDS.map((seed) => playRun("autocomplete", run, seed).at(-1)!.run.history.at(-1)!.latencyMs));
  };
  // Üç Go (CDN 4. dalgada) ya da altı Node.js.
  expect(slowest([{ go: 1, mongodb: 1, "trie-cache": 1 }, { go: 1, haproxy: 1, redis: 1 }, { go: 1, kafka: 1, "trie-builder": 1 }, { cdn: 1 }, {}])).toBeLessThan(limit);
  expect(slowest([{ cdn: 1, mongodb: 1, node: 1, "trie-cache": 1 }, { haproxy: 1, node: 1 }, { kafka: 1, redis: 1, "trie-builder": 1 }, { node: 2 }, { node: 2 }])).toBeLessThan(limit);
  const row = designOf("autocomplete").rows.at(-1)!;
  expect(row.latency).toBeGreaterThanOrEqual(limit);
});

it("sınama takımı, gevşetilen ya da başka dalgaya taşınan her kuralı yakalar", () => {
  const missed: string[] = [];
  let rules = 0;
  for (const id of ids) {
    const level = LEVELS[id];
    const last = level.data.waves.length;
    level.data.rules.forEach((rule, i) => {
      rules++;
      const tries = [{ ...rule, ok: () => true }, ...[rule.wave - 1, rule.wave + 1].filter((wave) => wave >= 0 && wave <= last).map((wave) => ({ ...rule, wave }))];
      for (const changed of tries) {
        const data = { ...level.data, rules: level.data.rules.map((r, j) => (j === i ? changed : r)) };
        try {
          expectRules({ ...level, data });
          missed.push(`${id} ${i + 1}: dalga ${changed.wave}`);
        } catch {}
      }
    });
  }
  expect(missed).toEqual([]);
  expect(rules).toBeGreaterThanOrEqual(67);
});

it.each(ids)("%s: tasarımdaki sorular bölümden istenen metin kurallarına uyar", (id) => {
  const { entry, checkpoints, debrief } = designOf(id);
  expectIntro(entry.lines, LEVELS[id].data);
  for (const q of [entry, ...checkpoints, ...(debrief ? [debrief] : [])]) {
    expect([q.answers.length, q.answers.filter((a) => a[1] === "✔").length]).toEqual([3, 1]);
    for (const text of [...q.lines, ...q.answers.flatMap((a) => [a[0], a[2]])]) {
      expect(text.length).toBeGreaterThan(0);
      expect(text.length, text).toBeLessThanOrEqual(190);
    }
  }
  const after = checkpoints.map((c) => c.after);
  expect(after.filter((n, i) => n >= LEVELS[id].data.waves.length || after.indexOf(n) !== i)).toEqual([]);
});

it("7×4 tahta, en kalabalık örnek kuruluma ve birkaç fazla parçaya yeter", () => {
  const sizes = ids.map((id) => boardOf(id, finalBuild(id, designOf(id).run)).nodes.length);
  expect(Math.max(...sizes)).toBe(16); // bildirim merkezi: 15 parça + istemci
  expect(BOARD.cols * BOARD.rows - Math.max(...sizes)).toBeGreaterThanOrEqual(8);
});

it("tahmin, modelin her parçasını tahtada gösterir", () => {
  for (const id of ids) {
    const doc = designOf(id);
    const { run } = playRun(id, doc.run).at(-1)!;
    const f = forecastOf(id, run.board, doc.waves.length);
    expect(Object.keys(f.loads).sort(), id).toEqual([...analyze(run.board).active].sort());
  }
});
