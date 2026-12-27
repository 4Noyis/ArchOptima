import { describe, expect, it } from "vitest";
import { wholeRate } from "@/components/game/levelInfo";
import { analyze, type Board } from "@/lib/game/board";
import { eligibleCards } from "@/lib/game/cards";
import { SPECS, type ComponentKind } from "@/lib/game/components";
import { level as built } from "@/lib/game/levels/notification";
import { starsOf } from "@/lib/game/levels/stars";
import type { Build } from "@/lib/game/levels/types";
import { boardOf, checkLevel, designOf, forecastOf, playRun, simulateOf, SEEDS } from "./kit";

checkLevel(built);

/** Beklenen sayılar elle hesaplandı: docs/arena/levels/07-notification.md → "Load model". */
const level = built!;
const { data } = level;
const id = "notification";
const W1: Build = { node: 1, mysql: 1, rabbitmq: 1, "worker-push": 1, "worker-mail": 1 };
const W2: Build = { ...W1, nginx: 1, node: 2, rabbitmq: 2 };
const W3: Build = { ...W2, dlq: 1, redis: 1 };
const W4: Build = { ...W3, node: 3, "idem-store": 1, "worker-push": 2 };
const W5: Build = { ...W4, node: 4, "worker-mail": 2 };
/** Türün bir parçasının doluluğu; çalışmıyorsa tanımsız. */
const util = (build: Build, wave: number, kind: ComponentKind, cards: string[] = []) => forecastOf(id, boardOf(id, build), wave, { cards }).loads[`${kind}-1`]?.util;
/** Verilen türler arasındaki bağlantıları söker, yerine yenilerini çizer. */
const rewire = (board: Board, cut: (from: string, to: string) => boolean, add: [string, string][] = []): Board => ({ ...board, links: [...board.links.filter((l) => !cut(l.from, l.to)), ...add.map(([from, to]) => ({ from, to }))] });

describe("Bildirim Merkezi: yük", () => {
  it("işçiler kuyruğu dalgadan sonraki 10 saniyede de boşaltır: saniyelik işin yarısı kadar yük taşırlar", () => {
    // 1. dalga: 15 iş, %35'i e-posta. İşçi 20 iş taşır.
    expect(util(W1, 1, "worker-mail")).toBeCloseTo((15 * 0.35) / 2 / 20, 5);
    expect(util(W1, 1, "worker-push")).toBeCloseTo((15 * 0.65) / 2 / 20, 5);
  });
  it("yavaş sağlayıcı e-posta işini ikiye katlar, push'a dokunmaz", () => {
    expect(util(W2, 2, "worker-mail")).toBeCloseTo((30 * 0.35 * 2) / 2 / 20, 5);
    expect(util(W2, 2, "worker-push")).toBeCloseTo((30 * 0.65) / 2 / 20, 5);
  });
  it("bozuk mesaj, ölü mektup kuyruğu yokken bütün işleri %80 artırır", () => {
    // 3. dalga: 47,25 iş
    expect(util(W3, 3, "worker-push")).toBeCloseTo((47.25 * 0.65) / 2 / 20, 5);
    expect(util({ ...W3, dlq: 0 }, 3, "worker-push")).toBeCloseTo((47.25 * 0.65 * 1.8) / 2 / 20, 5);
  });
  it("büyük bültende on işin altısı e-posta: tek işçi yetmez, iki işçi yeter", () => {
    // 5. dalga: 87,4 iş
    expect(util(W5, 5, "worker-mail")).toBeCloseTo((87.4 * 0.6) / 2 / 40, 5);
    expect(util({ ...W5, "worker-mail": 1 }, 5, "worker-mail")).toBeCloseTo(1.311, 3);
  });
  it("kullanıcı işçileri beklemez: işçi eklemek gecikmeyi değiştirmez", () => {
    const ms = (build: Build) => forecastOf(id, boardOf(id, build), 5).latencyMs;
    expect(ms({ ...W5, "worker-mail": 3, "worker-push": 3 })).toBe(ms(W5));
  });
});

describe("Bildirim Merkezi: hiç dolmayan parçaların yükü", () => {
  it("sunucu, Nginx, Redis, RabbitMQ ve idempotency deposu her isteği taşır; MySQL yalnız Redis'in kaçırdığını okur", () => {
    // 5. dalga: 87,4 istek
    expect(util(W5, 5, "node")).toBeCloseTo(87.4 / 4 / 30, 5);
    expect(util(W5, 5, "nginx")).toBeCloseTo(87.4 / 170, 5);
    expect(util(W5, 5, "redis")).toBeCloseTo(87.4 / 600, 5);
    expect(util(W5, 5, "rabbitmq")).toBeCloseTo(87.4 / 2 / 200, 5);
    expect(util(W5, 5, "idem-store")).toBeCloseTo(87.4 / 500, 5);
    expect(util(W5, 5, "mysql")).toBeCloseTo((87.4 * 0.2) / 50, 5);
  });
});

describe("Bildirim Merkezi: kurallar ve bağlantılar", () => {
  const broken = (build: Build, wave: number) => forecastOf(id, boardOf(id, build), wave).broken;
  it("her kural kendi dalgasında, kendi zararıyla bozulur", () => {
    expect([1, 2, 3, 4, 5].map((w) => broken(W1, w))).toEqual([[], [1], [2], [3], []]);
    expect(broken({ ...W1, "worker-mail": 0 }, 1)).toEqual([0]);
    expect(level.rules.map((r) => r.damage)).toEqual(["lost", "late", "down", "duplicate"]);
  });
  it("işçisi olmayan ikinci kuyruk sayılmaz: dalga başlamaz, eksik bağlantı söylenir", () => {
    const dummy = rewire(boardOf(id, W5), (from) => from === "rabbitmq-2", [["rabbitmq-2", "mysql-1"]]);
    const { valid, issues } = analyze(dummy);
    expect(valid).toBe(false);
    const said = issues.find((i) => i.level === "error")!;
    expect(said.nodes).toEqual(["rabbitmq-2"]);
    for (const kind of ["worker-push", "worker-mail"] as const) expect(said.text).toContain(SPECS[kind].name);
    expect(level.rules[1].hint).toContain("kendi işçisine bağlı ayrı bir RabbitMQ");
  });
  it("işçiler yalnız MySQL'e, ölü mektup kuyruğu yalnız sunucuya bağlıyken bölüm başlatılamaz", () => {
    const loose = rewire(boardOf(id, W5), (from, to) => (/^worker/.test(to) && /^rabbitmq/.test(from)) || to === "dlq-1", [
      ["mysql-1", "worker-push-1"], ["mysql-1", "worker-push-2"], ["mysql-1", "worker-mail-1"], ["mysql-1", "worker-mail-2"], ["node-1", "dlq-1"], ["rabbitmq-1", "mysql-1"], ["rabbitmq-2", "mysql-1"],
    ]);
    const { idle, valid, issues } = analyze(loose);
    expect(valid).toBe(false);
    expect(idle).toEqual(expect.arrayContaining(["worker-push-1", "worker-push-2", "worker-mail-1", "worker-mail-2", "dlq-1", "idem-store-1"]));
    expect(issues.filter((i) => i.level === "error").flatMap((i) => i.nodes)).toEqual(["rabbitmq-1", "rabbitmq-2"]);
    expect(issues.find((i) => i.nodes.includes("dlq-1"))!.text).toContain("RabbitMQ");
  });
  it("yalnız sunucuya bağlı ölü mektup kuyruğu işe yaramaz: 3. dalga kaybedilir", () => {
    const board = rewire(boardOf(id, W3), (_, to) => to === "dlq-1", [["node-1", "dlq-1"]]);
    expect(analyze(board).idle).toEqual(["dlq-1"]);
    for (const seed of SEEDS) expect(simulateOf(id, board, 3, seed).broken, `tohum ${seed}`).toEqual([2]);
  });
  it("yalnız sunucuya bağlı idempotency deposu işe yaramaz: 4. dalga kaybedilir", () => {
    const board = rewire(boardOf(id, W4), (from, to) => to === "idem-store-1" && /^worker/.test(from));
    expect(board.links.some((l) => l.from === "node-1" && l.to === "idem-store-1")).toBe(true);
    expect(forecastOf(id, board, 4).broken).toEqual([3]);
  });
});

describe("Bildirim Merkezi: kart ve yıldız", () => {
  it("öncelik şeridi bülteni dalgadan sonraya bırakır: 5. dalgada tek e-posta işçisi yeter, push payı değişmez", () => {
    const one: Build = { ...W5, "worker-mail": 1 };
    expect(util(one, 5, "worker-mail", ["priority"])).toBeCloseTo((87.4 * 0.35) / 2 / 20, 5);
    expect(util(one, 5, "worker-push", ["priority"])).toBe(util(one, 5, "worker-push"));
    expect(util(W2, 2, "worker-mail", ["priority"])).toBe(util(W2, 2, "worker-mail"));
  });
  it("prefetch e-posta işçilerinin yükünü her dalgada %20 azaltır", () => {
    [W1, W2, W3, W4, W5].forEach((b, i) => {
      expect(util(b, i + 1, "worker-mail", ["prefetch"])! / util(b, i + 1, "worker-mail")!, `dalga ${i + 1}`).toBeCloseTo(0.8, 5);
      expect(util(b, i + 1, "worker-push", ["prefetch"])).toBe(util(b, i + 1, "worker-push"));
    });
    expect(level.cards[1].benefit).toContain("%20");
  });
  it("kartlar e-posta işçisi ister ve ikinci kez gelmez", () => {
    const own = (build: Build, picked: string[] = []) => eligibleCards(boardOf(id, build), picked).filter((c) => level.cards.some((x) => x.id === c));
    expect(own({ node: 1, mysql: 1 })).toEqual([]);
    expect(own(W1)).toEqual(["priority", "prefetch"]);
    expect(own(W1, ["priority"])).toEqual(["prefetch"]);
  });
  it("üçüncü yıldız: örnek koşuda 3. dalgada push işçisi %77 dolu; ikinci işçi bir dalga erken gelirse aynı parayla üç yıldız", () => {
    const REF: Build[] = [W1, { nginx: 1, node: 1, rabbitmq: 1 }, { dlq: 1, redis: 1 }, { "idem-store": 1, node: 1, "worker-push": 1 }, { node: 1, "worker-mail": 1 }];
    const EARLY: Build[] = [W1, REF[1], { ...REF[2], "worker-push": 1 }, { "idem-store": 1, node: 1 }, REF[4]];
    const end = (run: Build[], seed: number) => playRun(id, run, seed).at(-1)!.run;
    expect(util(W3, 3, "worker-push")).toBeCloseTo(0.768, 3);
    for (const seed of SEEDS) {
      expect(starsOf(end(REF, seed))).toEqual([true, true, false]);
      expect(starsOf(end(EARLY, seed))).toEqual([true, true, true]);
    }
    expect([end(REF, 1).spent, end(EARLY, 1).spent]).toEqual([350, 350]);
    expect(level.stars.third.text).toContain("%75");
  });
});

describe("Bildirim Merkezi: ilk kaybedilen dalga", () => {
  it("belgedeki kaybeden kurulumlar, yazan dalgadan önceki dalgaları geçer", () => {
    for (const { name, build, wave } of designOf(id).loses)
      for (let w = 1; w < wave; w++) expect(forecastOf(id, boardOf(id, build), w).survived, `${name}, dalga ${w}`).toBe(true);
  });
});

describe("Bildirim Merkezi: metindeki sayılar", () => {
  it("giriş, dalga verisindeki sayıları söyler", () => {
    const { requests, spike } = data.waves[4];
    const intro = level.story.intro.map((l) => l.text).join(" ");
    for (const part of [`saniyede ${wholeRate((requests / 10) * spike)} istek`, `$${data.budget}`, `${data.waves.length} dalga`, `${data.latencyGoalMs} ms`]) expect(intro).toContain(part);
    expect(SPECS["worker-push"].capacity).toBe(20);
  });
});
