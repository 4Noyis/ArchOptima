import { describe, expect, it } from "vitest";
import { analyze, canConnect, CLIENT_ID, type Board } from "@/lib/game/board";
import { applyMods, eligibleCards } from "@/lib/game/cards";
import { SPECS } from "@/lib/game/components";
import { level as built } from "@/lib/game/levels/public-api";
import type { Build, RunFacts } from "@/lib/game/levels/types";
import { newRun, reduceRun } from "@/lib/game/run";
import { baseMods } from "@/lib/game/simulation";
import { boardOf, checkLevel, forecastOf } from "./kit";

checkLevel(built);

/** Beklenen sayılar elle hesaplandı: docs/arena/README.md → "How the numbers work". */
const level = built!;
const { data } = level;
const TWO: Build = { kong: 1, redis: 1, go: 2, postgres: 1, etcd: 1 };
const FULL: Build = { ...TWO, go: 3 };
type Setup = Parameters<typeof forecastOf>[3];
const on = (wave: number, board: Board, setup?: Setup) => forecastOf("public-api", board, wave, setup);
const at = (wave: number, build: Build, setup?: Setup) => on(wave, boardOf("public-api", build), setup);
/** Bir parçanın kendi bağlantıları sökülür, yerine verilenler çizilir. */
const rewired = (id: string, ...links: { from: string; to: string }[]): Board => {
  const board = boardOf("public-api", FULL);
  const cut = { ...board, links: board.links.filter((l) => l.from !== id && l.to !== id) };
  for (const l of links) expect(canConnect(cut, l.from, l.to).ok, `${l.from} > ${l.to}`).toBe(true);
  return { ...cut, links: [...cut.links, ...links] };
};

/** Tepedeki uslu istek: 15 · 27,3 · 39,9 · 52,8 · 61,6 */
const POLITE = [15, 26 * 1.05, 38 * 1.05, 48 * 1.1, 56 * 1.1];
/** Uslu isteğe göre kötüye kullanım */
const ABUSE = [0.3, 1, 1, 0.3, 2];

describe("Açık API: yük", () => {
  const goUtil = (wave: number, build: Build, setup?: Setup) => at(wave, build, setup).loads["go-1"].util;
  it("ortak sayaçla selin %10'u, tek başına sayan geçitle yarısı, Nginx ile %60'ı, sınırsız hepsi sunuculara varır", () => {
    for (const wave of [1, 2, 3, 5]) {
      const passes = (share: number) => (POLITE[wave - 1] * (1 + ABUSE[wave - 1] * share)) / 90;
      expect(goUtil(wave, TWO), `dalga ${wave} ortak`).toBeCloseTo(passes(0.1), 5);
      expect(goUtil(wave, { ...TWO, redis: 0 }), `dalga ${wave} Redis yok`).toBeCloseTo(passes(0.5), 5);
      expect(goUtil(wave, { nginx: 1, go: 2, postgres: 1 }), `dalga ${wave} Nginx`).toBeCloseTo(passes(0.6), 5);
    }
    expect(goUtil(2, { go: 1, postgres: 1 })).toBeCloseTo((27.3 * 2) / 45, 5);
  });
  it("sayaç deposu kapanınca sel sınırsız geçer; bir sunucu bunu taşıyamaz, iki sunucu taşır", () => {
    expect(goUtil(4, TWO)).toBeCloseTo((52.8 * 1.3) / 90, 5);
    expect([at(4, { ...TWO, go: 1 }).survived, at(4, TWO).survived]).toEqual([false, true]);
  });
  it("geçit, Redis ve Nginx bütün isteği görür", () => {
    const all = 61.6 * 3;
    const { loads } = at(5, FULL);
    expect(loads["kong-1"].util).toBeCloseTo(all / 220, 5);
    expect(loads["redis-1"].util).toBeCloseTo(all / 600, 5);
    expect(at(2, { nginx: 1, go: 2, postgres: 1 }).loads["nginx-1"].util).toBeCloseTo((27.3 * 2) / 170, 5);
  });
  it("gecikme yoldaki her parçayı bir kez sayar: uzak bölge, Nginx, Go sunucu, PostgreSQL", () => {
    const queue = (util: number, ms: number) => (ms * util) / (1 - util);
    const passed = 15 * 1.18;
    const db = passed * 0.45 * (0.7 / 65 + 0.3 / 40);
    const { nginx, go, postgres } = SPECS;
    const expected = 60 + nginx.baseMs! + queue(19.5 / 170, nginx.serviceMs!) + go.baseMs! + queue(passed / 45, go.serviceMs!) + queue(db, postgres.serviceMs!);
    expect(Math.abs(at(1, { nginx: 1, go: 1, postgres: 1 }).latencyMs - expected)).toBeLessThanOrEqual(1);
  });
  it("bir istek 0,45 veritabanı işidir: %70 okuma, %30 yazma", () => {
    const passed = 61.6 * 1.2 * 0.45;
    expect(at(5, FULL).loads["postgres-1"].util).toBeCloseTo((passed * 0.7) / 65 + (passed * 0.3) / 40, 5);
  });
  it("tuzaklar seli durdurmaz: CDN sunucuya varanı azaltmaz, daha çok Java veritabanını doldurur", () => {
    const START: Build = { nginx: 1, go: 2, postgres: 1 };
    expect(goUtil(2, { ...START, cdn: 1 })).toBeCloseTo(goUtil(2, START), 5);
    expect(at(5, { nginx: 1, java: 4, postgres: 1 }).loads["postgres-1"].util).toBeGreaterThan(1);
  });
});

describe("Açık API: ayar", () => {
  const dial = level.dial!;
  it("yalnız “açık kal” bütün dalgaları geçer", () => {
    const table = dial.options.map((o) => data.waves.map((_, i) => at(i + 1, FULL, { dial: o.id }).survived));
    expect(table).toEqual([
      [true, true, true, false, true], // kapalı kal: 4. dalgada herkes geri çevrilir
      [true, true, true, true, true],
      [true, true, true, true, false], // yerel sayaçlar: selin yarısı hep geçer
    ]);
  });
  it("“kapalı kal” kuralla kaybettirir; geçidi ya da ortak sayacı olmayan tahtada kural aranmaz", () => {
    const f = at(4, FULL, { dial: "closed" });
    expect([f.broken, level.rules[1].damage]).toEqual([[1], "down"]);
    expect(f.why).toContain(level.rules[1].why);
    for (const build of [{ ...FULL, redis: 0 }, { nginx: 1, go: 3, postgres: 1 }]) expect(at(4, build, { dial: "closed" }).broken).toEqual([]);
  });
  it("“yerel sayaçlar” Redis'i yok sayar: Redis olmadan da aynı yük gelir", () => {
    const load = at(5, FULL, { dial: "local" }).loads["go-1"].util;
    expect(load).toBeCloseTo((61.6 * 2) / 135, 5);
    expect(at(5, { ...FULL, redis: 0 }).loads["go-1"].util).toBeCloseTo(load, 5);
  });
  it("oyun “kapalı kal” ile başlar", () => expect(reduceRun(newRun(1), { type: "start", scenario: "public-api" }).mods.dial).toBe("closed"));
});

describe("Açık API: bağlantılar", () => {
  it("yalnız sunuculara bağlı Redis'i kimse sayaç için sormaz: selin yarısı geçer, 5. dalga kaybedilir", () => {
    const board = rewired("redis-1", { from: "go-1", to: "redis-1" }, { from: "go-2", to: "redis-1" }, { from: "go-3", to: "redis-1" });
    expect(analyze(board).idle).toEqual(["redis-1"]);
    expect(on(5, board).loads["go-1"].util).toBeCloseTo((61.6 * 2) / 135, 5);
    expect(on(5, board).survived).toBe(false);
  });
  it("Kong'un sorduğu Redis yeter: sunuculara ayrıca bağlanması gerekmez", () => {
    const board = rewired("redis-1", { from: "kong-1", to: "redis-1" });
    expect(analyze(board).idle).toEqual([]);
    expect(on(5, board).loads["go-1"].util).toBeCloseTo((61.6 * 1.2) / 135, 5);
  });
  it("geçidin yanından geçen yol yoktur: istemci Kong'a bağlıyken sunucuya ya da Nginx'e bağlanamaz", () => {
    const board = boardOf("public-api", { ...FULL, nginx: 1 });
    expect(["go-1", "nginx-1"].map((to) => canConnect(board, CLIENT_ID, to).ok)).toEqual([false, false]);
  });
  it("istemci Nginx'e bağlıysa Kong kimseyi sınırlamaz ve kural değiştiremez", () => {
    const board = boardOf("public-api", { ...FULL, nginx: 1 });
    const around = { ...board, links: [...board.links.filter((l) => l.from !== CLIENT_ID), { from: CLIENT_ID, to: "nginx-1" }] };
    expect(analyze(around).idle).toContain("kong-1");
    expect(on(3, around).broken).toEqual([0]);
    expect(on(5, around).loads["go-1"].util).toBeCloseTo((61.6 * 2.2) / 135, 5);
  });
  it("Kong'a bağlı olmayan etcd kuralı değiştiremez", () => {
    const board = rewired("etcd-1", { from: "etcd-1", to: "go-1" });
    expect(analyze(board).idle).toEqual(["etcd-1"]);
    expect(on(3, board).broken).toEqual([0]);
  });
});

describe("Açık API: kartlar", () => {
  const offered = (build: Build) => eligibleCards(boardOf("public-api", build), []) as string[];
  it("bölüm kartları Kong olmadan önerilmez", () => {
    for (const id of ["dark", "retry"]) {
      expect(offered({ go: 1, postgres: 1 })).not.toContain(id);
      expect(offered(TWO)).toContain(id);
    }
  });
  it("“Retry-After başlığı” yalnız 5. dalgadaki seli yarıya indirir, o da bir geçit varsa", () => {
    const cards = ["retry"];
    for (const wave of [1, 2, 3, 4]) expect(at(wave, FULL, { cards }).loads).toEqual(at(wave, FULL).loads);
    expect(at(5, FULL, { cards }).loads["kong-1"].util).toBeCloseTo((61.6 * 2) / 220, 5);
    expect(at(5, { nginx: 1, go: 3, postgres: 1 }, { cards }).loads["nginx-1"].util).toBeCloseTo((61.6 * 3) / 170, 5);
  });
  it("“Sessiz deneme” selin geçen payını %10'dan %5'e indirir; sayaçlar ortak değilse ya da kaybolduysa etkisi yok", () => {
    const cards = ["dark"];
    // 5. dalga: 61,6 uslu istek, selde iki katı
    expect(at(5, FULL, { cards }).loads["go-1"].util).toBeCloseTo((61.6 * (1 + 2 * 0.05)) / 3 / 45, 5);
    expect(at(5, FULL).loads["go-1"].util).toBeCloseTo((61.6 * (1 + 2 * 0.1)) / 3 / 45, 5);
    expect(at(4, FULL, { cards })).toEqual(at(4, FULL));
    expect(at(5, { ...FULL, redis: 0 }, { cards })).toEqual(at(5, { ...FULL, redis: 0 }));
    expect(at(5, FULL, { cards, dial: "local" })).toEqual(at(5, FULL, { dial: "local" }));
    for (const part of ["%10", "%5"]) expect(level.cards[0].benefit).toContain(part);
  });
});

describe("Açık API: yıldızlar", () => {
  const third = (build: Build, setup?: Setup) => {
    const facts: RunFacts = { spent: 0, history: data.waves.map((_, i) => at(i + 1, build, setup)), rightAnswers: 0, cards: [], dial: "open", n: (k) => build[k] ?? 0 };
    return level.stars.third.ok(facts);
  };
  it("üçüncü yıldız en ucuz kazanan kurulumla gelmez; güçlü bir sunucu ya da bir kart ister", () => {
    expect(at(5, TWO).survived).toBe(true);
    expect([TWO, { ...TWO, node: 1 }, { ...TWO, kong: 2 }].map((b) => third(b))).toEqual([false, false, false]);
    expect([FULL, { ...TWO, go: 0, java: 2 }].map((b) => third(b))).toEqual([true, true]);
    expect(third(TWO, { cards: ["retry"] })).toBe(true);
    expect(third(TWO, applyMods(baseMods(data.cacheHit), "appTune"))).toBe(true);
  });
  it("son dalga oynanmadıysa üçüncü yıldız yok", () => {
    expect(level.stars.third.ok({ spent: 0, history: [], rightAnswers: 0, cards: [], dial: "open", n: () => 0 })).toBe(false);
  });
});
