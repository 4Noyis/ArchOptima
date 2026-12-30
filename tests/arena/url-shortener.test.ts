import { describe, expect, it } from "vitest";
import { analyze, type Board } from "@/lib/game/board";
import { eligibleCards } from "@/lib/game/cards";
import { SPECS, type ComponentKind } from "@/lib/game/components";
import { level as built } from "@/lib/game/levels/url-shortener";
import type { Build, RunFacts } from "@/lib/game/levels/types";
import { boardOf, checkLevel, forecastOf } from "./kit";

checkLevel(built);

/** Beklenen sayılar elle hesaplandı: docs/arena/README.md → "How the numbers work". */
const level = built!;
const { data } = level;
const FULL: Build = { haproxy: 1, node: 5, redis: 1, kgs: 1, cassandra: 1 };
const FOUR: Build = { ...FULL, node: 4 };
const at = (wave: number, build: Build, setup?: Parameters<typeof forecastOf>[3]) => forecastOf("url-shortener", boardOf("url-shortener", build), wave, setup);

describe("URL Kısaltıcı: yük", () => {
  // 4. dalga: 65 × 1,2 = 78 istek; %70 okuma, %30 yazma, isabet %65
  const reads = 78 * 0.7 * 0.35;
  const writes = 78 * 0.3;
  it("anahtar servisi yokken her yeni link veritabanına bir okuma daha yazdırır", () => {
    expect(at(4, FOUR).loads["cassandra-1"].util).toBeCloseTo(reads / 40 + writes / 110, 5);
    expect(at(4, { ...FOUR, kgs: 0 }).loads["cassandra-1"].util).toBeCloseTo((reads + writes) / 40 + writes / 110, 5);
  });
  it("bu fark 4. dalganın sonucunu belirler", () => {
    expect(at(4, FOUR).survived).toBe(true);
    expect(at(4, { ...FOUR, kgs: 0 }).survived).toBe(false);
  });
  it("anahtar servisi yalnız yeni linkleri görür, Redis yalnız yönlendirmeleri", () => {
    const { loads } = at(4, FOUR);
    expect(loads["kgs-1"].load).toBeCloseTo(23.4, 5);
    expect(loads["redis-1"].load).toBeCloseTo(54.6, 5);
  });
  it("4. dalgada ilk sunucu çöker, yükü kalan üçü taşır", () => {
    const { loads, down } = at(4, FOUR);
    expect(down).toEqual(["node-1"]);
    expect(loads["node-2"].util).toBeCloseTo(78 / 3 / 30, 5);
  });
  it("2. dalgada HAProxy botların %70'ini keser", () => {
    // 22 × 1,05 = 23,1 kullanıcı, %35 bot
    expect(at(2, { haproxy: 1, node: 1, redis: 1, cassandra: 1 }).loads["node-1"].util).toBeCloseTo((23.1 * (1 + 0.35 * 0.3)) / 30, 5);
  });
  it("Nginx ile gecikme: giriş + sunucu + veritabanına inen pay", () => {
    // 1. dalga: 10 istek, kampanya okumayı %70'e indirir; kuyruk = süre × doluluk ÷ (1 − doluluk)
    const queue = (util: number, ms: number) => (ms * util) / (1 - util);
    const toDb = 0.7 * 0.35 + 0.3;
    const db = (10 * toDb) / 40 + 3 / 110;
    const expected = 4 + queue(10 / 170, 5) + 55 + queue(10 / 30, 40) + toDb * queue(db, SPECS.cassandra.serviceMs!);
    expect(at(1, { nginx: 1, node: 1, redis: 1, cassandra: 1 }).latencyMs).toBe(Math.round(expected));
  });
});

describe("URL Kısaltıcı: tuzaklar", () => {
  it("Java: tek sunucu çökünce bütün istekler, iki sunucuda kalanın sığdıramadıkları düşer", () => {
    expect(at(4, { ...FULL, node: 0, java: 1 }).errors).toBe(650);
    expect(at(4, { ...FULL, node: 0, java: 2 }).loads["java-2"].util).toBeCloseTo(78 / 65, 5);
  });
  it("okuma replikası MySQL'i 4. dalgada kurtarmaz", () => {
    expect(at(4, { ...FULL, cassandra: 0, mysql: 1, replica: 1 }).survived).toBe(false);
  });
});

describe("URL Kısaltıcı: anahtar servisi, kart ve yıldızlar", () => {
  it("servis yalnız bir sunucudan bağlanınca çalışır", () => {
    const board = boardOf("url-shortener", FOUR);
    const moved: Board = { ...board, links: [...board.links.filter((l) => l.to !== "kgs-1"), { from: "haproxy-1", to: "kgs-1" }] };
    expect(analyze(moved).idle).toEqual(["kgs-1"]);
    expect(forecastOf("url-shortener", moved, 4).survived).toBe(false);
  });
  it("sunucular veritabanına kendileri de bağlanmalı: yalnız anahtar servisinin arkasındaki veritabanı boşta kalır", () => {
    const board = boardOf("url-shortener", FOUR);
    const servers = board.nodes.filter((n) => ["node", "go", "java"].includes(n.kind)).map((n) => n.id);
    const behind: Board = { ...board, links: [...board.links.filter((l) => l.to !== "cassandra-1"), { from: "kgs-1", to: "cassandra-1" }] };
    const { idle, valid, issues } = analyze(behind);
    expect([idle, valid]).toEqual([["cassandra-1"], false]);
    expect(issues.filter((i) => i.level === "error").flatMap((i) => i.nodes).sort()).toEqual(servers.sort());
  });
  it("“Ayrılmış anahtarlar” servisin yükünü yüzde bire indirir ve beklemesini siler; veritabanı aynı kalır", () => {
    const [without, withCard] = [at(4, FOUR), at(4, FOUR, { cards: ["block"] })];
    expect(withCard.loads["kgs-1"].util).toBeCloseTo(23.4 / 200 / 100, 5);
    expect(without.latencyMs - withCard.latencyMs).toBe(1); // kimse fark etmez: kart bu yüzden para da verir
    expect(level.cards[0].grant).toEqual({ budget: 20 });
    expect(withCard.loads["cassandra-1"]).toEqual(without.loads["cassandra-1"]);
  });
  it("kart, servis tahtada yokken sunulmaz", () => {
    expect(eligibleCards(boardOf("url-shortener", FOUR), [])).toContain("block");
    expect(eligibleCards(boardOf("url-shortener", { ...FOUR, kgs: 0 }), [])).not.toContain("block");
  });
  it("üçüncü yıldız servisi 2. dalgadan itibaren her dalgada ister", () => {
    const facts = (from: number): RunFacts => ({ spent: 0, history: data.waves.map((_, i) => at(i + 1, { ...FULL, kgs: i + 1 >= from ? 1 : 0 })), rightAnswers: 0, cards: [], dial: "", n: (k) => FULL[k] ?? 0 });
    expect([1, 2, 3, 4].map((from) => level.stars.third.ok(facts(from)))).toEqual([true, true, false, false]);
    expect(level.stars.third.ok({ ...facts(2), history: facts(2).history.slice(0, 3) })).toBe(false);
  });
  it("servis 2. dalgada alınabilir, toplam para değişmez", () => {
    const cost = (build: Build) => (Object.entries(build) as [ComponentKind, number][]).reduce((sum, [k, n]) => sum + SPECS[k].cost * n, 0);
    expect(cost({ node: 1, cassandra: 1, haproxy: 1, redis: 1, kgs: 1 })).toBeLessThanOrEqual(data.budget + data.waves[0].reward);
    expect(cost(FULL)).toBe(level.stars.spent);
  });
});
