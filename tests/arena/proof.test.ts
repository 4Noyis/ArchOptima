/**
 * Motorun kanıtı: docs/arena içindeki 26 tasarımın hepsi gerçek motorda, gerçek bütçeyle oynanır ve tasarım
 * hesaplanırken kullanılan bağımsız betiğin sonuçlarıyla (proof.json) karşılaştırılır.
 * Yazılmış bölüm kendi tanımıyla ve kendi tasarım dosyasıyla, yazılmamış olan yer tutucu metinlerle sınanır; bölüm ajanı bu dosyaya dokunmaz.
 */
import fs from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { BOARD } from "../../src/lib/game/components";
import { analyze } from "../../src/lib/game/board";
import { LEVEL_ORDER, LEVELS } from "../../src/lib/game/levels";
import type { Build } from "../../src/lib/game/levels/types";
import { SCENARIOS } from "../../src/lib/game/scenario";
import { boardOf, designOf, expectIntro, expectLoses, expectNumbers, expectRows, expectRules, expectWins, finalBuild, forecastOf, playRun, SEEDS, simulateOf, TOLERANCE, type Losing, type Row } from "./kit";
import { STAND_IN } from "./proof-levels";
import json from "./proof.json";

vi.mock("../../src/lib/game/levels", async (original) => {
  const real = await original<typeof import("../../src/lib/game/levels")>();
  return { ...real, LEVELS: { ...(await (await import("./proof-levels")).standIns()), ...real.LEVELS } };
});

const proof = json as unknown as Record<string, { run: Build[]; rows: (Omit<Row, "top"> & { top: string })[]; loses: Losing[] }>;

/**
 * Motorun tasarımla uyuşmadığı örnek kurulumlar. Motor bölüme göre eğilmez; aynı parçalar başka sırayla alınınca her tohumda kazanılır.
 * Yazılmış bölümde istisna geçmez: tasarım düzeltilmeden bölüm yazılamaz. Düzeltilince "istisnalar" sınaması buradaki satırın silinmesini ister.
 *  - photo-meta, autocomplete: arıza, tahtaya İLK KURULAN sunucuyu düşürür (oyunun kuralı ve olay metni); tasarım betiği Node.js'i düşürmüştü.
 *  - pastebin, release-day: tohum sapması (ani yükselme ±0,02) gecikmeyi hedefin üstüne çıkarır.
 */
/** `rows`: düzeltilmiş kurulumun `wave` dalgasından sonrası (doluluk, en dolu parça, gecikme, harcama); scripts/balance.ts içindeki ikinci hesaptan. */
const REORDERED: Record<string, { wave: number; run: Build[]; rows: [util: number, top: Row["top"], latency: number, spent: number][] }> = {
  "photo-meta": { wave: 4, run: [{ cassandra: 1, go: 1, minio: 1, presigner: 1 }, { cdn: 1, rabbitmq: 1, thumbnailer: 1 }, { haproxy: 1, node: 1, redis: 1 }, { go: 1, node: 1 }, {}], rows: [[0.684, "app", 158, 400], [0.698, "app", 154, 400]] },
  autocomplete: { wave: 4, run: [{ go: 1, mongodb: 1, "trie-cache": 1 }, { cdn: 1 }, { haproxy: 1, kafka: 1, node: 1, redis: 1, "trie-builder": 1 }, { node: 2 }, { node: 1 }], rows: [[0.653, "app", 76, 345], [0.51, "app", 87, 375]] },
  pastebin: { wave: 2, run: [{ node: 1, postgres: 1 }, { minio: 1, nginx: 1, node: 1 }, { cleaner: 1, redis: 1 }, { node: 1 }, {}], rows: [[0.443, "app", 165, 150], [0.71, "app", 182, 185], [0.815, "postgres", 188, 215], [0.747, "app", 209, 215]] },
  "release-day": { wave: 3, run: [{ rollouts: 1 }, { readiness: 1 }, { "feature-flags": 1, node: 1 }, { "canary-analysis": 1 }, { node: 1 }], rows: [[0.587, "app", 133, 80], [0.754, "app", 212, 100], [0.822, "postgres", 212, 130]] },
};
/** Yalnız bu tohumlarda kıl payı kazanan "kaybeden" kurulumlar: video, 5. dalgada yayın kaynağı %101 dolu; −0,02 sapmayla %99,9. */
const NARROW: Record<string, { id: string; name: string; seeds: number[] }> = { "video/No CDN at all": { id: "video", name: "No CDN at all", seeds: [1, 4, 7] } };

const ids = LEVEL_ORDER.filter((id) => id in proof);
const isStandIn = (id: string) => LEVELS[id].blurb === STAND_IN;

it("kanıt dosyası 26 bölümün hepsini içerir ve hepsi oyuna yüklenir", () => {
  expect(ids).toHaveLength(26);
  expect(Object.keys(proof).sort()).toEqual([...ids].sort());
  expect(SCENARIOS.filter((s) => s.level).map((s) => s.id).sort()).toEqual([...ids].sort());
});

describe.each(ids)("%s", (id) => {
  const doc = designOf(id);
  const fix = isStandIn(id) ? REORDERED[id] : undefined;

  it("sayılar, dalgalar ve mağaza tasarım dosyasındakiyle aynı", () => {
    expectNumbers(LEVELS[id]);
    if (!isStandIn(id)) return;
    expect(proof[id].run).toEqual(doc.run);
    expect(proof[id].rows.map((r) => ({ ...r, top: r.top === "servers" ? "app" : r.top }))).toEqual(doc.rows);
    expect(proof[id].loses).toEqual(doc.loses);
  });

  it("geçme kuralları tasarımla aynı dalgada, aynı formülle; parça eksilince dalga kaybedilir", () => {
    // Tek istisna: flash-sale'de birden çok sunucu zaten ancak pod yönlendiriciyle bağlanabilir, ilk kural oyunda hiç bozulamaz.
    expect(expectRules(LEVELS[id])).toEqual(id === "flash-sale" ? ["flash-sale 1"] : []);
  });

  it("örnek kurulum her tohumda kazanır; bütün parçalar bağlı", () => expectWins(id, fix?.run ?? doc.run));

  it("doluluk, gecikme ve para tasarımdaki tabloyla aynı", () => {
    if (!fix) return expectRows(id, doc.run, doc.rows);
    // Tasarımın kurulumu yalnız kaybettiği dalgada tablodan ayrılabilir; ondan sonraki dalgalar da satır satır aynı.
    doc.rows.forEach((row, i) => {
      if (i + 1 === fix.wave) return;
      const f = forecastOf(id, boardOf(id, finalBuild(id, doc.run.slice(0, i + 1))), i + 1);
      expect(Math.abs(f.bottleneck.util - row.util), `${id} dalga ${i + 1} doluluk: motor ${f.bottleneck.util.toFixed(3)}, belge ${row.util}`).toBeLessThanOrEqual(TOLERANCE.util);
      expect(Math.abs(f.latencyMs - row.latency), `${id} dalga ${i + 1} gecikme: motor ${f.latencyMs}, belge ${row.latency}`).toBeLessThanOrEqual(TOLERANCE.latency);
    });
    // Düzeltilmiş kurulum baştan sona.
    expect(fix.rows).toHaveLength(doc.rows.length - fix.wave + 1);
    const later = fix.rows.map(([util, top, latency, spent], i) => ({ util, top, latency, spent, available: doc.rows[fix.wave - 1 + i].available }));
    expectRows(id, fix.run, [...doc.rows.slice(0, fix.wave - 1), ...later]);
  });

  it.each(doc.loses.map((l) => [l.name, l] as const))("kaybeden kurulum: %s", (name, lose) => {
    const narrow = isStandIn(id) ? (NARROW[`${id}/${name}`]?.seeds ?? []) : [];
    expectLoses(id, lose, SEEDS.filter((s) => !narrow.includes(s)));
  });
});

describe("istisnalar yalnız gerektiği sürece durur", () => {
  it.each(Object.entries(REORDERED))("%s: tasarımdaki sıra hâlâ kaybediyor", (id, { wave }) => {
    const lost = SEEDS.filter((seed) => {
      const { run } = playRun(id, designOf(id).run, seed).at(-1)!;
      return run.phase === "lost" && run.waveIndex === wave - 1;
    });
    expect(lost.length, `${id} tasarımı artık ${wave}. dalgada kaybetmiyor: REORDERED içindeki satırını silin`).toBeGreaterThan(0);
  });
  it.each(Object.values(NARROW))("$id: “$name” hâlâ bazı tohumlarda kazanıyor", ({ id, name, seeds }) => {
    const lose = designOf(id).loses.find((l) => l.name === name);
    const wins = lose ? SEEDS.filter((seed) => simulateOf(id, boardOf(id, lose.build), lose.wave, seed).survived) : [];
    expect(wins, `${id} “${name}” artık başka tohumlarda kazanıyor ya da hiç kazanmıyor: NARROW içindeki satırı düzeltin ya da silin`).toEqual(seeds);
  });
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
  expect(Math.min(row.latency, ...REORDERED.autocomplete.rows.slice(-1).map((r) => r[2]))).toBeGreaterThanOrEqual(limit);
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
    const { run } = playRun(id, (isStandIn(id) && REORDERED[id]?.run) || doc.run).at(-1)!;
    const f = forecastOf(id, run.board, doc.waves.length);
    expect(Object.keys(f.loads).sort(), id).toEqual([...analyze(run.board).active].sort());
  }
});
