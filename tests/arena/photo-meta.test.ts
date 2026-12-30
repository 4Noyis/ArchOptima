import { describe, expect, it } from "vitest";
import { wholeRate } from "@/components/game/levelInfo";
import { analyze, canConnect, type Board } from "@/lib/game/board";
import { eligibleCards } from "@/lib/game/cards";
import type { ComponentKind } from "@/lib/game/components";
import { level as built } from "@/lib/game/levels/photo-meta";
import { starsOf } from "@/lib/game/levels/stars";
import type { Build } from "@/lib/game/levels/types";
import type { Mods } from "@/lib/game/simulation";
import { boardOf, checkLevel, designOf, finalBuild, forecastOf, playRun, simulateOf, SEEDS } from "./kit";

checkLevel(built);

/** Beklenen sayılar elle hesaplandı: docs/arena/levels/08-photo-meta.md → "Load model". */
const level = built!;
const { data } = level;
const id = "photo-meta";
const { run } = designOf(id);
const LAST: Build = finalBuild(id, run);
const at = (build: Build, wave: number, setup?: Partial<Mods>) => forecastOf(id, boardOf(id, build), wave, setup);
const util = (build: Build, wave: number, kind: ComponentKind, setup?: Partial<Mods>) => at(build, wave, setup).loads[`${kind}-1`]?.util;

describe("Fotoğraf Paylaşımı: yük", () => {
  // 5. dalga: 720 / 10 × 1,25 = 90 istek; %10'u yükleme (9), %80'i okuma (72), %20'si yazma (18)
  it("izinli yükleme sunucuya 0,3 istek kadar yük bindirir; dört sunucu eşit pay alır", () => {
    expect(util(LAST, 5, "node")).toBeCloseTo((81 + 9 * 0.3) / 4 / 30, 5);
    expect(util(LAST, 5, "go")).toBeCloseTo((81 + 9 * 0.3) / 4 / 45, 5);
  });
  it("izin servisi olmadan her yükleme 8, CDN olmadan her sayfa 1,2 istek daha getirir", () => {
    // 3. dalga: 46 istek, %12'si yükleme (5,52), %77'si okuma (35,42); gürültülü komşu Go'yu 45 × 0,85'e indirir
    const go = (build: Build) => util({ haproxy: 1, go: 2, cassandra: 1, minio: 1, rabbitmq: 1, thumbnailer: 1, ...build }, 3, "go");
    expect(go({ cdn: 1 })).toBeCloseTo((40.48 + 5.52 * 8) / 2 / 38.25, 5);
    expect(go({ presigner: 1 })).toBeCloseTo((40.48 + 5.52 * 0.3 + 35.42 * 1.2) / 2 / 38.25, 5);
  });
  it("resimler depoya, kuyruğa ve küçük resim işçisine gider", () => {
    expect(util(LAST, 5, "minio")).toBeCloseTo((9 * 2) / 300, 5);
    expect(util(LAST, 5, "presigner")).toBeCloseTo(9 / 150, 5);
    expect(util(LAST, 5, "rabbitmq")).toBeCloseTo(9 / 200, 5);
    expect(util(LAST, 5, "thumbnailer")).toBeCloseTo(9 / 2 / 12, 5); // iş, dalgadan sonra 10 saniye daha sürebilir
  });
  it("beğeniler: Redis bütün okumaları görür, Cassandra kaçanları okur ve yazmaların hepsini alır", () => {
    expect(util(LAST, 5, "redis")).toBeCloseTo(72 / 600, 5);
    // aynı fotoğraf: isabet %65 + 15 puan
    expect(util(LAST, 5, "cassandra")).toBeCloseTo((72 * 0.2) / 40 + 18 / 110, 5);
    expect(util({ ...LAST, redis: 0 }, 5, "cassandra")).toBeCloseTo(72 / (40 * 0.85) + 18 / 110, 5);
    expect(util(LAST, 5, "haproxy")).toBeCloseTo(90 / 250, 5);
  });
  it("yükleme yoğunluğunda yüklemelerin payı iki katına çıkar", () => {
    expect(data.waves[1].x!.up).toBe(data.waves[0].x!.up * 2);
    // 2. dalga: 28,6 istek
    expect(util(LAST, 2, "thumbnailer")).toBeCloseTo((28.6 * 0.24) / 2 / 12, 5);
  });
});

describe("Fotoğraf Paylaşımı: linkin ömrü", () => {
  it("1 günlük link depoya, kuyruğa ve küçük resim işçisine 3 kat resim getirir; sunuculara ve izin servisine dokunmaz", () => {
    for (const kind of ["minio", "rabbitmq", "thumbnailer"] as const) expect(util(LAST, 4, kind, { dial: "day" })! / util(LAST, 4, kind)!, kind).toBeCloseTo(3, 5);
    for (const part of ["node-2", "presigner-1", "cassandra-1", "redis-1"]) expect(at(LAST, 4, { dial: "day" }).loads[part], part).toEqual(at(LAST, 4).loads[part]);
  });
  it("1 gün 4. dalgada küçük resim işçisini taşırır; ikinci bir işçi yeter", () => {
    expect([1, 2, 3, 4].map((w) => at(LAST, w, { dial: "day" }).survived)).toEqual([true, true, true, false]);
    expect(at(LAST, 4, { dial: "day" }).bottleneck.id).toBe("thumbnailer-1");
    for (const w of [4, 5]) for (const seed of SEEDS) expect(simulateOf(id, boardOf(id, { ...LAST, thumbnailer: 2 }), w, seed, { dial: "day" }).survived, `dalga ${w}, tohum ${seed}`).toBe(true);
  });
  it("süresiz link her dalgayı kaybettirir, ama yalnız izin servisi tahtadayken", () => {
    for (const w of [1, 2, 3, 4, 5]) expect(at(LAST, w, { dial: "forever" }).broken, `dalga ${w}`).toEqual([2]);
    expect(at({ ...LAST, presigner: 0 }, 1, { dial: "forever" }).broken).toEqual([]);
    expect(util({ ...LAST, presigner: 0 }, 1, "thumbnailer", { dial: "forever" })).toBe(util(LAST, 1, "thumbnailer"));
  });
});

describe("Fotoğraf Paylaşımı: bağlantılar", () => {
  const whole = boardOf(id, LAST);
  const cut = (test: (from: string, to: string) => boolean, ...links: Board["links"]): Board => ({ ...whole, links: [...whole.links.filter((l) => !test(l.from, l.to)), ...links] });
  it("resim sunucuya uğramadan akar: istemci ve CDN MinIO'ya, MinIO RabbitMQ'ya bağlanır", () => {
    const bare: Board = { ...whole, links: [{ from: "client", to: "cdn-1" }] };
    for (const [from, to] of [["client", "minio-1"], ["cdn-1", "minio-1"], ["minio-1", "rabbitmq-1"]]) expect(canConnect(bare, from, to).ok, `${from} → ${to}`).toBe(true);
    for (const to of ["cassandra-1", "redis-1", "rabbitmq-1"]) expect(canConnect(bare, "client", to).ok, to).toBe(false);
  });
  it("istemciye bağlı olmayan depo sayılmaz: her dalga kaybedilir", () => {
    const board = cut((from, to) => from === "client" && to === "minio-1");
    expect(analyze(board).idle).toEqual(["minio-1"]);
    for (const w of [1, 2, 3, 4, 5]) expect(forecastOf(id, board, w).broken, `dalga ${w}`).toContain(0);
  });
  it("izni yalnız sunucu verir: yük dengeleyiciye bağlı izin servisi boşta kalır", () => {
    const board = cut((_, to) => to === "presigner-1", { from: "haproxy-1", to: "presigner-1" });
    expect(analyze(board).idle).toEqual(["presigner-1"]);
    expect(forecastOf(id, board, 5).survived).toBe(false);
  });
  it("yeni dosyayı kuyruğa MinIO ya da sunucu bildirir; izin servisi dosyanın geldiğini bilmez", () => {
    const from = (...kinds: string[]) => cut((_, to) => to === "rabbitmq-1", ...whole.nodes.filter((n) => kinds.includes(n.kind)).map((n) => ({ from: n.id, to: "rabbitmq-1" })));
    for (const kinds of [["minio"], ["node", "go"]]) expect(forecastOf(id, from(...kinds), 2).survived, kinds.join()).toBe(true);
    expect(forecastOf(id, from("presigner"), 2).broken).toEqual([1]);
  });
  it("küçük resim işçisi işini kuyruktan alır: doğrudan MinIO'ya bağlanırsa dalga başlamaz", () => {
    expect(analyze(cut((_, to) => to === "thumbnailer-1", { from: "minio-1", to: "thumbnailer-1" })).valid).toBe(false);
  });
  it("küçük resimler veritabanına değil depoya konur: yalnız Cassandra'ya yazan işçiyle dalga başlamaz", () => {
    const { valid, issues } = analyze(cut((from, to) => from === "thumbnailer-1" && to !== "cassandra-1"));
    expect(valid).toBe(false);
    expect(issues.find((i) => i.level === "error")).toMatchObject({ nodes: expect.arrayContaining(["thumbnailer-1"]), text: expect.stringContaining("MinIO") });
  });
});

describe("Fotoğraf Paylaşımı: kart ve yıldız", () => {
  it("küçük resmi ilk bakışta hazırlamak yalnız işçinin yükünü yarıya indirir", () => {
    const lazy = at(LAST, 4, { cards: ["lazy"] });
    expect(lazy.loads["thumbnailer-1"].util * 2).toBeCloseTo(util(LAST, 4, "thumbnailer")!, 5);
    expect({ ...lazy.loads, "thumbnailer-1": null }).toEqual({ ...at(LAST, 4).loads, "thumbnailer-1": null });
  });
  it("beğenileri toplu yazmak veritabanı yazmalarını %30 azaltır, okumalara dokunmaz", () => {
    const [plain, batch] = [at(LAST, 5), at(LAST, 5, { cards: ["batch"] })];
    expect([plain.dbWrites, batch.dbWrites]).toEqual([18, 12.6]);
    expect(batch.dbReads).toBe(plain.dbReads);
    expect(level.cards[1].benefit).toContain("%30");
  });
  it("küçük resim kartı küçük resim işçisi ister", () => {
    const own = (build: Build) => eligibleCards(boardOf(id, build), []).filter((c) => level.cards.some((x) => x.id === c));
    expect(own(run[0])).toEqual(["batch"]);
    expect(own(LAST)).toEqual(["lazy", "batch"]);
  });
  it("üçüncü yıldız: CDN'i 2. dalgada alan örnek koşu kaçırır; ilk dalgada alan üç yıldızla biter", () => {
    const early: Build[] = [{ cassandra: 1, node: 1, minio: 1, presigner: 1, cdn: 1 }, { rabbitmq: 1, thumbnailer: 1 }, { haproxy: 1, node: 1, redis: 1 }, { go: 1, node: 1 }, {}];
    const end = (steps: readonly Build[], seed: number) => playRun(id, steps, seed).at(-1)!.run;
    for (const seed of SEEDS) {
      expect(starsOf(end(run, seed)), `tohum ${seed}`).toEqual([true, true, false]);
      expect(starsOf(end(early, seed)), `tohum ${seed}`).toEqual([true, true, true]);
    }
    expect([end(run, 1).spent, end(early, 1).spent]).toEqual([400, 385]);
    expect(level.stars.third.text).toContain("ilk dalgadan beri");
  });
});

describe("Fotoğraf Paylaşımı: ilk kaybedilen dalga", () => {
  it("belgedeki kaybeden kurulumlar, yazan dalgadan önceki dalgaları geçer", () => {
    for (const { name, build, wave } of designOf(id).loses)
      for (let w = 1; w < wave; w++) expect(at(build, w).survived, `${name}, dalga ${w}`).toBe(true);
  });
  it("bozuk sürüm ilk kurulan sunucuyu düşürür: üç sunucu 4. dalgaya yetmez, dört yeter", () => {
    const three = finalBuild(id, [...run.slice(0, 3), { go: 1 }]);
    for (const seed of SEEDS) {
      expect(simulateOf(id, boardOf(id, three), 4, seed).survived, `tohum ${seed}`).toBe(false);
      expect(simulateOf(id, boardOf(id, LAST), 4, seed).survived, `tohum ${seed}`).toBe(true);
    }
  });
});

describe("Fotoğraf Paylaşımı: metindeki sayılar", () => {
  it("giriş, dalga verisindeki sayıları söyler", () => {
    const { requests, spike, x } = data.waves[4];
    const intro = level.story.intro.map((l) => l.text).join(" ");
    for (const part of [`saniyede ${wholeRate((requests / 10) * spike)} istek`, `$${data.budget}`, `${data.waves.length} dalga`, `${data.latencyGoalMs} ms`]) expect(intro).toContain(part);
    expect(x!.up).toBe(0.1); // "Onda biri"
    expect(level.dial!.options[1].effect).toContain("3 kat");
  });
});
