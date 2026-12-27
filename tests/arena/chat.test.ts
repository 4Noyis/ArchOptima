import { describe, expect, it } from "vitest";
import { wholeRate } from "@/components/game/levelInfo";
import { analyze, type Board } from "@/lib/game/board";
import { eligibleCards } from "@/lib/game/cards";
import { SPECS, type ComponentKind } from "@/lib/game/components";
import { level as built } from "@/lib/game/levels/chat";
import { starsOf } from "@/lib/game/levels/stars";
import type { Build } from "@/lib/game/levels/types";
import { boardOf, checkLevel, designOf, finalBuild, forecastOf, playRun, simulateOf, SEEDS } from "./kit";

checkLevel(built);

/** Beklenen sayılar elle hesaplandı: docs/arena/levels/11-chat.md → "Load model". */
const level = built!;
const { data } = level;
const id = "chat";
const { run } = designOf(id);
const LAST: Build = finalBuild(id, run);
const at = (build: Build, wave: number, cards: string[] = []) => forecastOf(id, boardOf(id, build), wave, { cards });
/** Türün ayakta kalan bir parçasının doluluğu; çalışmıyorsa tanımsız. */
const util = (build: Build, wave: number, kind: ComponentKind, cards: string[] = []) => Object.entries(at(build, wave, cards).loads).find(([key, l]) => key.startsWith(`${kind}-`) && !l.down)?.[1].util;

describe("Sohbet Uygulaması: yük", () => {
  it("ağ geçidini istek değil, açık bağlantı doldurur", () => {
    expect(SPECS["ws-gateway"].capacity).toBe(800);
    expect(util({ ...LAST, "ws-gateway": 1 }, 1, "ws-gateway")).toBeCloseTo(500 / 800, 5);
    expect(util({ ...LAST, "ws-gateway": 2 }, 3, "ws-gateway")).toBeCloseTo(1300 / 2 / 800, 5);
  });
  it("son dalgada bir geçit çöker, 2000 bağlantı kalan üçüne dağılır", () => {
    expect(util(LAST, 5, "ws-gateway")).toBeCloseTo(2000 / 3 / 800, 5);
    expect(at(LAST, 5).down).toEqual(["ws-gateway-1"]);
    expect(at({ ...LAST, "ws-gateway": 3 }, 5).survived).toBe(false);
  });
  it("geçit yokken telefonlar sorar: okuma işi 9 katına çıkar, mesajları da sunucu taşır", () => {
    // 2. dalga: 22 istek, %40'ı okuma. GC molası Go'ya dokunmaz.
    const poll = at({ envoy: 1, go: 3, redis: 1, cassandra: 1 }, 2);
    expect(poll.loads["go-1"].util).toBeCloseTo((22 * 0.4 * 9 + 22 * 0.6) / 3 / 45, 5);
    expect(at({ envoy: 1, go: 3, redis: 1, cassandra: 1, "ws-gateway": 2 }, 2).loads["go-1"].util).toBeCloseTo((22 * 0.4) / 3 / 45, 5);
  });
  it("NATS her mesajı bütün geçitlere iletir", () => {
    expect(util(LAST, 5, "nats")).toBeCloseTo((62.5 * 0.6 * 4) / 500, 5);
    expect(util(LAST, 5, "snowflake")).toBeCloseTo((62.5 * 0.6) / 1000, 5);
  });
  it("Envoy her isteği, sunucu ve Redis yalnız okumaları taşır", () => {
    expect(util(LAST, 5, "envoy")).toBeCloseTo(62.5 / 300, 5);
    expect(util(LAST, 5, "node")).toBeCloseTo(25 / 30, 5);
    expect(util(LAST, 5, "redis")).toBeCloseTo(25 / 600, 5);
  });
});

describe("Sohbet Uygulaması: kurallar", () => {
  it("NATS 3. dalgada, kimlik üretici 4. dalgada aranır; tek okuyuculu kuyruk NATS'in yerini tutmaz", () => {
    const broken = (build: Build) => [1, 2, 3, 4, 5].map((w) => at(build, w).broken);
    expect(broken({ ...LAST, nats: 0, snowflake: 0 })).toEqual([[], [], [0], [1], []]);
    expect(broken({ ...LAST, nats: 0, rabbitmq: 1 })).toEqual([[], [], [0], [], []]);
    expect(broken(LAST).flat()).toEqual([]);
    expect(level.rules.map((r) => r.damage)).toEqual(["lost", "wrong"]);
  });
  it("yalnız Cassandra'ya yazan NATS işe yaramaz: mesajı ağ geçitlerine iletmesi gerekir", () => {
    const whole = boardOf(id, LAST);
    const board: Board = { ...whole, links: whole.links.filter((l) => !(l.from === "nats-1" && l.to.startsWith("ws-gateway"))) };
    const { valid, issues } = analyze(board);
    expect(valid).toBe(false);
    expect(issues.find((i) => i.level === "error")).toMatchObject({ nodes: ["nats-1"], text: expect.stringContaining(SPECS["ws-gateway"].name) });
    // Bir geçit yayınlar, ötekiler dinler: tasarımdaki yol.
    const first: Board = { ...board, links: [...board.links.filter((l) => l.to !== "nats-1"), { from: "ws-gateway-1", to: "nats-1" }, ...[2, 3, 4].map((n) => ({ from: "nats-1", to: `ws-gateway-${n}` }))] };
    expect(analyze(first)).toMatchObject({ valid: true, idle: [] });
    expect(forecastOf(id, first, 3).broken).toEqual([]);
  });
  it("yalnız Envoy'a bağlı kimlik üretici işe yaramaz: kimliği mesajı yazan ister", () => {
    const whole = boardOf(id, LAST);
    const board: Board = { ...whole, links: [...whole.links.filter((l) => l.to !== "snowflake-1"), { from: "envoy-1", to: "snowflake-1" }] };
    expect(analyze(board).idle).toEqual(["snowflake-1"]);
    expect(forecastOf(id, board, 4).broken).toEqual([1]);
    expect(forecastOf(id, { ...board, links: [...board.links, ...board.nodes.filter((n) => n.kind === "ws-gateway").map((n) => ({ from: n.id, to: "snowflake-1" }))] }, 4).broken).toEqual([]);
  });
});

describe("Sohbet Uygulaması: kart ve yıldız", () => {
  const three: Build = { ...LAST, "ws-gateway": 3 };
  it("dağınık yeniden bağlanma: fırtınada üç geçit yeter, öteki dalgalar değişmez, tek geçit yine kaybeder", () => {
    expect(util(three, 5, "ws-gateway")).toBeCloseTo(1.25, 5);
    expect(util(three, 5, "ws-gateway", ["jitter"])).toBeCloseTo((2000 * (2 / 3)) / 2 / 800, 5);
    for (const seed of SEEDS) {
      expect(simulateOf(id, boardOf(id, three), 5, seed, { cards: ["jitter"] }).survived).toBe(true);
      expect(simulateOf(id, boardOf(id, { ...LAST, "ws-gateway": 1 }), 5, seed, { cards: ["jitter"] }).survived).toBe(false);
    }
    for (const wave of [1, 2, 3, 4]) expect(at(three, wave, ["jitter"])).toEqual(at(three, wave));
  });
  it("yazıyor bilgisi kapanınca mesajlar %15 azalır, bağlantılar ve okumalar aynı kalır", () => {
    const [plain, card] = [at(LAST, 5), at(LAST, 5, ["typing"])];
    for (const part of ["nats-1", "snowflake-1"]) expect(card.loads[part].util / plain.loads[part].util, part).toBeCloseTo(0.85, 5);
    // Cassandra: saniyede 40 okuma, 110 yazma. 25 okumanın %45'i Redis'te bulunmaz.
    expect(plain.loads["cassandra-1"].util).toBeCloseTo((25 * 0.45) / 40 + 37.5 / 110, 5);
    expect(card.loads["cassandra-1"].util).toBeCloseTo((25 * 0.45) / 40 + (37.5 * 0.85) / 110, 5);
    expect([card.dbReads, card.loads["ws-gateway-2"].util]).toEqual([plain.dbReads, plain.loads["ws-gateway-2"].util]);
    expect(level.cards[1].benefit).toContain("%15");
  });
  it("kartlar ağ geçidi ister", () => {
    const own = (build: Build) => eligibleCards(boardOf(id, build), []).filter((c) => level.cards.some((x) => x.id === c));
    expect(own({ envoy: 1, node: 1, cassandra: 1 })).toEqual([]);
    expect(own({ envoy: 1, node: 1, cassandra: 1, "ws-gateway": 1 })).toEqual(["jitter", "typing"]);
  });
  it("üçüncü yıldız: örnek koşu kimlik üreticiyi geç alır; ikinci geçitle alınırsa aynı parayla üç yıldız", () => {
    const early = [run[0], { ...run[1], snowflake: 1 }, run[2], { ...run[3], snowflake: 0 }, run[4]];
    const end = (steps: readonly Build[], seed: number) => playRun(id, steps, seed).at(-1)!.run;
    for (const seed of SEEDS) {
      expect(starsOf(end(run, seed))).toEqual([true, true, false]);
      expect(starsOf(end(early, seed))).toEqual([true, true, true]);
    }
    expect([end(run, 1).spent, end(early, 1).spent]).toEqual([345, 345]);
    // İlk iki dalganın parası son dolarına kadar yeter.
    expect(playRun(id, early)[1].run.spent).toBe(data.budget + data.waves[0].reward);
  });
});

describe("Sohbet Uygulaması: ilk kaybedilen dalga", () => {
  it("belgedeki kaybeden kurulumlar, yazan dalgadan önceki dalgaları geçer", () => {
    for (const { name, build, wave } of designOf(id).loses)
      for (let w = 1; w < wave; w++) expect(forecastOf(id, boardOf(id, build), w).survived, `${name}, dalga ${w}`).toBe(true);
  });
  it("1. dalgada oyunun hazır dediği en ucuz kurulum (ağ geçidi olmayan tek Go sunucu) her tohumda kazanır", () => {
    const board = boardOf(id, { cassandra: 1, go: 1 });
    expect(forecastOf(id, board, 1).survived).toBe(true);
    for (const seed of SEEDS) expect(simulateOf(id, board, 1, seed).survived, `tohum ${seed}`).toBe(true);
  });
});

describe("Sohbet Uygulaması: metindeki sayılar", () => {
  it("giriş ve sorular, dalga verisindeki sayıları söyler", () => {
    const { requests, spike, readShare } = data.waves[4];
    const intro = level.story.intro.map((l) => l.text).join(" ");
    for (const part of [`saniyede ${wholeRate((requests / 10) * spike)} istek`, `$${data.budget}`, `${data.waves.length} dalga`, `${data.latencyGoalMs} ms`]) expect(intro).toContain(part);
    expect(Math.round((1 - readShare) * 10)).toBe(6);
    expect(level.story.checkpoints![0].answers[2].reply).toContain(`${SPECS["ws-gateway"].capacity} bağlantı`);
  });
});
