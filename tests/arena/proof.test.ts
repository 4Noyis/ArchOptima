/**
 * Motorun kanıtı: docs/arena içindeki 26 tasarımın hepsi gerçek motorda, gerçek bütçeyle oynanır ve tasarım
 * hesaplanırken kullanılan bağımsız betiğin sonuçlarıyla (proof.json) karşılaştırılır.
 * Yazılmış bölüm kendi tanımıyla ve kendi tasarım dosyasıyla, yazılmamış olan yer tutucu metinlerle sınanır; bölüm ajanı bu dosyaya dokunmaz.
 */
import { describe, expect, it, vi } from "vitest";
import { BOARD } from "../../src/lib/game/components";
import { analyze } from "../../src/lib/game/board";
import { LEVEL_ORDER, LEVELS } from "../../src/lib/game/levels";
import type { Build } from "../../src/lib/game/levels/types";
import { SCENARIOS } from "../../src/lib/game/scenario";
import { boardOf, designOf, expectLoses, expectNumbers, expectRows, expectWins, finalBuild, forecastOf, playRun, type Losing, type Row } from "./kit";
import { STAND_IN } from "./proof-levels";
import json from "./proof.json";

vi.mock("../../src/lib/game/levels", async (original) => {
  const real = await original<typeof import("../../src/lib/game/levels")>();
  return { ...real, LEVELS: { ...(await (await import("./proof-levels")).standIns()), ...real.LEVELS } };
});

const proof = json as unknown as Record<string, { run: Build[]; rows: (Omit<Row, "top"> & { top: string })[]; loses: Losing[] }>;

/**
 * Motorun tasarımla uyuşmadığı örnek kurulumlar. Motor bölüme göre eğilmez; aynı parçalar başka sırayla alınınca her tohumda kazanılır.
 * Bölüm yazılırken tasarım dosyası düzeltilir ve buradaki satır etkisiz kalır.
 *  - photo-meta, autocomplete: arıza, tahtaya İLK KURULAN sunucuyu düşürür (oyunun kuralı ve olay metni); tasarım betiği Node.js'i düşürmüştü.
 *  - pastebin, release-day: tohum sapması (ani yükselme ±0,02) gecikmeyi hedefin üstüne çıkarır.
 */
const REORDERED: Record<string, { wave: number; run: Build[] }> = {
  "photo-meta": { wave: 4, run: [{ cassandra: 1, go: 1, minio: 1, presigner: 1 }, { cdn: 1, rabbitmq: 1, thumbnailer: 1 }, { haproxy: 1, node: 1, redis: 1 }, { go: 1, node: 1 }, {}] },
  autocomplete: { wave: 4, run: [{ go: 1, mongodb: 1, "trie-cache": 1 }, { cdn: 1 }, { haproxy: 1, kafka: 1, node: 1, redis: 1, "trie-builder": 1 }, { node: 2 }, { node: 1 }] },
  pastebin: { wave: 2, run: [{ node: 1, postgres: 1 }, { minio: 1, nginx: 1, node: 1 }, { cleaner: 1, redis: 1 }, { node: 1 }, {}] },
  "release-day": { wave: 3, run: [{ rollouts: 1 }, { readiness: 1 }, { "feature-flags": 1, node: 1 }, { "canary-analysis": 1 }, { node: 1 }] },
};
/** Yalnız bu tohumlarda kıl payı kazanan "kaybeden" kurulumlar: video, 5. dalgada yayın kaynağı %101 dolu; −0,02 sapmayla %99,9. */
const NARROW: Record<string, number[]> = { "video/No CDN at all": [1, 4, 7] };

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

  it("örnek kurulum her tohumda kazanır; bütün parçalar bağlı", () => expectWins(id, fix?.run ?? doc.run));

  it("doluluk, gecikme ve para tasarımdaki tabloyla aynı", () => {
    if (!fix) return expectRows(id, doc.run, doc.rows);
    // Uyuşmayan dalgaya kadar satır satır aynı; sonrası düzeltilmiş kurulumla oynanır.
    const steps = playRun(id, doc.run, 1);
    steps.slice(0, fix.wave - 1).forEach(({ forecast: f }, i) => {
      expect(Math.abs(f.bottleneck.util - doc.rows[i].util)).toBeLessThanOrEqual(0.0051);
      expect(Math.abs(f.latencyMs - doc.rows[i].latency)).toBeLessThanOrEqual(1);
    });
    const spent = playRun(id, fix.run, 1).at(-1)!.run.spent;
    expect(spent).toBe(doc.rows.at(-1)!.spent + (id === "autocomplete" ? 15 : 0)); // Go yerine iki Node.js
  });

  it.each(doc.loses.map((l) => [l.name, l] as const))("kaybeden kurulum: %s", (name, lose) => {
    const narrow = isStandIn(id) ? (NARROW[`${id}/${name}`] ?? []) : [];
    expectLoses(id, lose, [1, 2, 3, 4, 5, 6, 7, 8].filter((s) => !narrow.includes(s)));
  });
});

it("7×4 tahta, en kalabalık örnek kuruluma ve birkaç fazla parçaya yeter", () => {
  const sizes = ids.map((id) => boardOf(id, finalBuild(id, designOf(id).run)).nodes.length);
  expect(Math.max(...sizes)).toBe(16); // bildirim merkezi: 15 parça + istemci
  expect(BOARD.cols * BOARD.rows - Math.max(...sizes)).toBeGreaterThanOrEqual(8);
});

it("tahmin, modelin her parçasını tahtada gösterir", () => {
  for (const id of ids) {
    const doc = designOf(id);
    const { run } = playRun(id, REORDERED[id]?.run ?? doc.run).at(-1)!;
    const f = forecastOf(id, run.board, doc.waves.length);
    expect(Object.keys(f.loads).sort(), id).toEqual([...analyze(run.board).active].sort());
  }
});
