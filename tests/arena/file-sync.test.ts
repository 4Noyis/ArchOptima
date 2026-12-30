import { describe, expect, it } from "vitest";
import { wholeRate } from "@/components/game/levelInfo";
import { analyze, type Board } from "@/lib/game/board";
import { eligibleCards } from "@/lib/game/cards";
import type { ComponentKind } from "@/lib/game/components";
import { level as built } from "@/lib/game/levels/file-sync";
import { starsOf } from "@/lib/game/levels/stars";
import type { Build } from "@/lib/game/levels/types";
import type { Mods } from "@/lib/game/simulation";
import { boardOf, checkLevel, designOf, finalBuild, forecastOf, playRun, simulateOf, SEEDS } from "./kit";

checkLevel(built);

/** Beklenen sayılar elle hesaplandı: docs/arena/levels/17-file-sync.md → "Load model". */
const level = built!;
const { data } = level;
const id = "file-sync";
const { run } = designOf(id);
const LAST: Build = finalBuild(id, run);
const at = (build: Build, wave: number, setup?: Partial<Mods>) => forecastOf(id, boardOf(id, build), wave, setup);
const util = (build: Build, wave: number, kind: ComponentKind, setup?: Partial<Mods>) => at(build, wave, setup).loads[`${kind}-1`]?.util;

describe("Dosya Eşitleme: yük", () => {
  // 4. dalga: 540 / 10 × 1,2 = 64,8 istek; dörtte biri kayıt (16,2), kalanı bilgi (48,6), bunun %65'i okuma
  const SAVE = 16.2;
  const META = 48.6;
  it("bloklar sunuculara uğramaz: HAProxy, sunucular ve Redis yalnız bilgi isteklerini görür", () => {
    expect(util(LAST, 4, "haproxy")).toBeCloseTo(META / 250, 5);
    expect(util(LAST, 4, "node")).toBeCloseTo(META / 3 / 30, 5);
    expect(util(LAST, 4, "redis")).toBeCloseTo((META * 0.65) / 600, 5);
  });
  it("kayıtlar blok sunucusuna ve depoya ikişer iş verir, kuyruğa birer mesaj yazar", () => {
    expect(util(LAST, 4, "block-server")).toBeCloseTo((SAVE * 2) / 2 / 40, 5);
    expect(util(LAST, 4, "minio")).toBeCloseTo((SAVE * 2) / 300, 5);
    expect(util(LAST, 4, "rabbitmq")).toBeCloseTo(SAVE / 200, 5);
  });
  it("PostgreSQL önbellekten kaçan okumaları, kayıtları ve bilgi yazmalarının onda üçünü taşır", () => {
    expect(util(LAST, 4, "postgres")).toBeCloseTo((META * 0.65 * 0.4) / 65 + (SAVE + META * 0.35 * 0.3) / 40, 5);
  });
  it("bildiriciyi bekleyen cihazlar doldurur; o yokken sunuculara 4 kat bilgi isteği gelir", () => {
    expect(data.waves.map((_, i) => util(LAST, i + 1, "sync-notifier"))).toEqual([400, 700, 1000, 1200, 1300].map((n) => expect.closeTo(n / 1500, 5)));
    const asked = { ...LAST, "sync-notifier": 0, rabbitmq: 0 };
    expect(util(asked, 2, "node")! / util(LAST, 2, "node")!).toBeCloseTo(4, 5);
    expect(util(asked, 2, "redis")! / util(LAST, 2, "redis")!).toBeCloseTo(4, 5);
  });
  it("hiçbir dalga hiçbir tohumda gecikme sınırının %80'ini geçmez", () => {
    for (const seed of SEEDS) for (const { run: r } of playRun(id, run, seed)) expect(r.history.at(-1)!.latencyMs, `tohum ${seed}, dalga ${r.history.length}`).toBeLessThan(data.latencyGoalMs * 0.8);
  });
});

describe("Dosya Eşitleme: ayar", () => {
  // 1. dalga: 15 istek, %20'si kayıt (3)
  it("dosyanın tamamı 6, değişen bloklar 2, küçük bloklar 1 iş verir", () => {
    const jobs = ["whole", "changed", "small"].map((dial) => util(LAST, 1, "block-server", { dial })! * 2 * 40);
    expect(jobs).toEqual([18, 6, 3].map((n) => expect.closeTo(n, 5)));
    level.dial!.options.forEach((o, i) => expect(o.effect, o.id).toContain(`${[6, 2, 1][i]} iş`));
  });
  it("küçük bloklar kayıt başına 8 satır yazar", () => {
    const writes = (dial: string) => at(LAST, 1, { dial }).dbWrites;
    expect(writes("small") - writes("changed")).toBeCloseTo(3 * 7, 1);
    expect(writes("whole")).toBe(writes("changed"));
    expect(level.dial!.options[2].effect).toContain("8 satır");
  });
  it("yanlış ayar yalnız ilk dalgayı geçirir: biri blok sunucusunu, öteki veritabanını doldurur", () => {
    const top = (dial: string, wave: number) => at(finalBuild(id, run.slice(0, wave)), wave, { dial });
    for (const dial of ["whole", "small"]) expect([1, 2].map((w) => top(dial, w).survived), dial).toEqual([true, false]);
    expect(top("whole", 2).bottleneck.id).toBe("block-server-1");
    expect(top("small", 2).bottleneck.id).toBe("postgres-1");
    // Belgedeki sayılar: tek blok sunucusu 2. dalgada %116, ikisi 3. dalgada %109
    expect(top("whole", 2).bottleneck.util).toBeCloseTo((30.8 * 0.25 * 6) / 40, 5);
    expect(util({ ...LAST }, 3, "block-server", { dial: "whole" })).toBeCloseTo((48.3 * 0.3 * 6) / 80, 5);
  });
});

describe("Dosya Eşitleme: bağlantılar", () => {
  const whole = boardOf(id, LAST);
  const cut = (test: (from: string, to: string) => boolean, ...links: Board["links"]): Board => ({ ...whole, links: [...whole.links.filter((l) => !test(l.from, l.to)), ...links] });
  it("blok sunucusu istemciden iş alır: sunucuya bağlamak yetmez, uyarı istemciyi söyler", () => {
    const board = cut((from, to) => to === "block-server-1" || to === "block-server-2", { from: "node-1", to: "block-server-1" });
    const { idle, issues } = analyze(board);
    expect(idle).toEqual(expect.arrayContaining(["block-server-1", "block-server-2", "minio-1"]));
    expect(issues.map((i) => i.text).join(" ")).toContain("İstemciler");
    expect(forecastOf(id, board, 1).broken).toContain(0);
  });
  it("arkasında depo olmayan blok sunucusu çizim saklayamaz", () => {
    const board = cut((_, to) => to === "minio-1");
    expect(analyze(board).idle).toContain("block-server-1");
    expect(forecastOf(id, board, 1).broken).toContain(0);
  });
  it("kuyruk yokken bildiriciye sunucular haber verir; kuyruk varsa bildirici onun arkasında olmalı", () => {
    expect(analyze(boardOf(id, run[0])).idle).toEqual([]);
    const board = cut((from, to) => from === "rabbitmq-1" && to === "sync-notifier-1");
    expect(analyze(board).valid).toBe(false);
    expect(analyze(board).issues.map((i) => i.text).join(" ")).toContain("Değişiklik bildirici");
  });
  it("çizim sırası sonucu değiştirmez", () => {
    const flip = { ...whole, links: [...whole.links].reverse() };
    for (let w = 1; w <= 5; w++) expect(forecastOf(id, flip, w).latencyMs, `dalga ${w}`).toBe(forecastOf(id, whole, w).latencyMs);
  });
});

describe("Dosya Eşitleme: tuzaklar ve veritabanı", () => {
  it("CDN hiçbir isteği azaltmaz: dosyalar kişiye özel", () => {
    for (let w = 1; w <= 5; w++)
      for (const kind of ["haproxy", "node", "redis", "postgres", "block-server"] as const) expect(util({ ...LAST, cdn: 1 }, w, kind), `${kind}, dalga ${w}`).toBe(util(LAST, w, kind));
  });
  it("Cassandra yazmaları taşır ama iki kaydı ayıramaz: 4. dalga kaybedilir", () => {
    const board = { ...LAST, postgres: 0, cassandra: 1 };
    expect(at(board, 4)).toMatchObject({ survived: false, broken: [2] });
    expect(at(board, 4).bottleneck.util).toBeLessThan(1);
  });
  it("MySQL kuralı geçer ama son iki dalgaya yetişmez; indeks kartıyla yetişir", () => {
    const board = { ...LAST, postgres: 0, mysql: 1 };
    const index = { dbRead: 15, dbWrite: 8 };
    for (const w of [4, 5]) {
      expect(at(board, w), `dalga ${w}`).toMatchObject({ survived: false, broken: [] });
      expect(at(board, w, index).survived, `dalga ${w}, kartla`).toBe(true);
    }
    expect(level.rules[2].hint).toContain("PostgreSQL");
    expect(level.rules[2].hint).not.toContain("MySQL");
  });
});

describe("Dosya Eşitleme: kart ve yıldız", () => {
  it("aynı bloğu bir kez saklamak blok sunucusunun ve deponun yükünü %25 azaltır, başkasınınkini değil", () => {
    const setup = { cards: ["dedupe"] };
    for (const kind of ["block-server", "minio"] as const) expect(util(LAST, 5, kind, setup)! / util(LAST, 5, kind)!, kind).toBeCloseTo(0.75, 5);
    for (const kind of ["node", "postgres", "rabbitmq"] as const) expect(util(LAST, 5, kind, setup), kind).toBe(util(LAST, 5, kind));
    expect(level.cards[0].benefit).toContain("%25");
  });
  it("ucuz depo kartı $20 verir, yükü ve gecikmeyi değiştirmez", () => {
    expect(level.cards[1].grant).toEqual({ budget: 20 });
    expect(level.cards[1].benefit).toContain("+$20");
    expect(at(LAST, 5, { cards: ["coldStore"] })).toEqual(at(LAST, 5));
  });
  it("kartlar ilk dalganın parçalarıyla gelir", () => {
    expect(eligibleCards(boardOf(id, run[0]), []).filter((c) => level.cards.some((x) => x.id === c))).toEqual(["dedupe", "coldStore"]);
  });
  it("üçüncü yıldız: kuyruğu bir dalga erken almak aynı $330 ile üç yıldız getirir; örnek koşu iki yıldızda kalır", () => {
    const { rabbitmq, ...rest } = run[2];
    const early: Build[] = [run[0], { ...run[1], rabbitmq }, rest, ...run.slice(3)];
    for (const seed of SEEDS) {
      const [late, soon] = [run, early].map((steps) => playRun(id, steps, seed).at(-1)!.run);
      expect(starsOf(late), `tohum ${seed}`).toEqual([true, true, false]);
      expect(starsOf(soon), `tohum ${seed}`).toEqual([true, true, true]);
      expect([late.spent, soon.spent]).toEqual([330, 330]);
    }
  });
  it("bağlanmamış kuyruk üçüncü yıldızı getirmez", () => {
    const board = boardOf(id, { ...run[0], rabbitmq: 1 });
    const loose = { ...board, links: board.links.filter((l) => l.to !== "rabbitmq-1") };
    const star = (b: Board) => level.stars.third.ok({ history: [1, 2].map((w) => forecastOf(id, b, w)) } as never);
    expect([star(board), star(loose)]).toEqual([true, false]);
  });
});

describe("Dosya Eşitleme: ilk kaybedilen dalga", () => {
  it("belgedeki kaybeden kurulumlar, yazan dalgadan önceki dalgaları geçer", () => {
    for (const { name, build, wave } of designOf(id).loses) {
      for (let w = 1; w < wave; w++) expect(at(build, w).survived, `${name}, dalga ${w}`).toBe(true);
      for (const seed of SEEDS) expect(simulateOf(id, boardOf(id, build), wave, seed).survived, `${name}, tohum ${seed}`).toBe(false);
    }
    expect(designOf(id).loses.map((l) => l.wave)).toEqual([2, 5]);
  });
});

describe("Dosya Eşitleme: metindeki sayılar", () => {
  it("giriş, dalga verisindeki sayıları söyler", () => {
    const { requests, spike } = data.waves[4];
    const intro = level.story.intro.map((l) => l.text).join(" ");
    for (const part of [`saniyede ${wholeRate((requests / 10) * spike)} istek`, `$${data.budget}`, `${data.waves.length} dalga`, `${data.latencyGoalMs} ms`]) expect(intro).toContain(part);
  });
  it("belgedeki tepe hızları dalga çubuğundaki gibi yuvarlanır", () => {
    expect(data.waves.map((w) => wholeRate((w.requests / 10) * w.spike))).toEqual([15, 31, 48, 65, 70]);
  });
});
