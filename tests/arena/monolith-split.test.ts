import { describe, expect, it } from "vitest";
import { wholeRate } from "@/components/game/levelInfo";
import { analyze, type Board } from "@/lib/game/board";
import { roleOf, SPECS, type ComponentKind } from "@/lib/game/components";
import { starsOf } from "@/lib/game/levels/stars";
import type { Build, RunFacts } from "@/lib/game/levels/types";
import { level as built } from "@/lib/game/levels/monolith-split";
import { autoWire } from "@/lib/game/levels/wiring";
import { newRun, reduceRun, refundFor, type Run } from "@/lib/game/run";
import { baseMods } from "@/lib/game/simulation";
import { boardOf, checkLevel, designOf, finalBuild, forecastOf, playRun, SEEDS, simulateOf } from "./kit";

checkLevel(built);

/** Beklenen sayılar elle hesaplandı: docs/arena/levels/26-monolith-split.md → "Load model". */
const level = built!;
const id = level.id;
const { run } = designOf(id);
/** w. dalganın tahtası: hazır parçalar ve o dalgaya kadar alınanlar. */
const after = (w: number): Build => finalBuild(id, run.slice(0, w));
const FULL = after(6);
type Setup = Parameters<typeof forecastOf>[3];
const at = (wave: number, build: Build = after(wave), setup: Setup = {}) => forecastOf(id, boardOf(id, build), wave, setup);
const util = (wave: number, part: string, build?: Build, setup?: Setup) => at(wave, build, setup).loads[part].util;
/** MySQL 50 okuma ve 30 yazma, PostgreSQL 65 okuma ve 40 yazma taşır /sn. */
const mysql = (reads: number, writes: number) => reads / 50 + writes / 30;
const postgres = (reads: number, writes: number) => reads / 65 + writes / 40;

describe("Monoliti Bölmek: yük", () => {
  it("1. dalga: 30 isteğin hepsini eski sistem taşır", () => {
    // Kampanya yazma payını %22'den %32'ye çıkarır; önbellek yok
    const { loads } = at(1);
    expect([loads["java-1"].load, loads["facade-1"].load]).toEqual([30, 30]);
    expect(loads["java-1"].util).toBeCloseTo(30 / 65, 5);
    expect(loads["mysql-1"].util).toBeCloseTo(mysql(30 * 0.68, 30 * 0.32), 5);
  });
  it("Redis okumaların %55'ini alır; bütün okumalar ona sorulur", () => {
    const [reads, writes] = [43.05 * 0.78, 43.05 * 0.22];
    expect(util(2, "mysql-1")).toBeCloseTo(mysql(reads * 0.45, writes), 5);
    expect(util(2, "mysql-1", { ...after(2), redis: 0 })).toBeCloseTo(mysql(reads, writes), 5);
    expect(util(2, "redis-1")).toBeCloseTo(reads / 600, 5);
  });
  it("sunucular istekleri eşit paylaşır: 3. dalgada 53,9 istek, Java ile bir ayrılmış servis", () => {
    expect(util(3, "module-svc-1")).toBeCloseTo(53.9 / 2 / 45, 5);
    expect(util(3, "java-1")).toBeCloseTo(53.9 / 2 / 65, 5);
  });
  it("iki veritabanı çalışırken yük yarı yarıya bölünür", () => {
    const [reads, writes] = [53.9 * 0.78 * 0.45, 53.9 * 0.22];
    expect(util(3, "mysql-1")).toBeCloseTo(mysql(reads / 2, writes / 2), 5);
  });
  it("eskisi satılınca yeni veritabanı yükün hepsini taşır; soğuk önbellekte isabet %30'dur", () => {
    const [reads, writes] = [71.5 * 0.78 * 0.7, 71.5 * 0.22];
    expect(util(5, "mysql-1")).toBeCloseTo(mysql(reads / 2, writes / 2), 5);
    expect(util(5, "postgres-1", { ...after(5), "module-svc": 2, java: 0, mysql: 0 })).toBeCloseTo(postgres(reads, writes), 5);
  });
  it("4. dalgada bir cephe düşer, öteki bütün istekleri alır", () => {
    const { loads } = at(4);
    expect([loads["facade-1"].down, loads["facade-2"].load]).toEqual([true, 62.7]);
    expect(loads["facade-2"].util).toBeCloseTo(62.7 / 250, 5);
  });
  it("son dalgada Java ile MySQL kapanır: 78,1 istek iki ayrılmış servise ve PostgreSQL'e kalır", () => {
    const { loads } = at(6);
    expect([loads["java-1"].down, loads["mysql-1"].down]).toEqual([true, true]);
    expect(loads["module-svc-1"].util).toBeCloseTo(78.1 / 2 / 45, 5);
    expect(loads["postgres-1"].util).toBeCloseTo(postgres(78.1 * 0.78 * 0.45, 78.1 * 0.22), 5);
    // Sonradan alınan ikinci Java da kapanır
    expect(at(6, { ...FULL, java: 2 }).loads["java-2"].down).toBe(true);
  });
});

describe("Monoliti Bölmek: ayar", () => {
  it("ödeme 2. dalgayı, hepsi birden ayrılmış servisi olan her dalgayı kaybettirir", () => {
    expect(level.dial?.initial).toBe("checkout");
    const broken = (dial: string) => [1, 2, 3, 4, 5, 6].map((w) => at(w, after(w), { dial }).broken);
    expect(broken("checkout")).toEqual([[], [2], [], [], [], []]);
    expect(broken("catalog")).toEqual([[], [], [], [], [], []]);
    expect(broken("all")).toEqual([[], [3], [3], [3], [3], [3]]);
    for (const seed of SEEDS) for (const dial of ["checkout", "all"]) expect(simulateOf(id, boardOf(id, after(2)), 2, seed, { dial }).survived, `${dial} ${seed}`).toBe(false);
  });
});

describe("Monoliti Bölmek: kurallar", () => {
  it("her parça kendi dalgasında aranır", () => {
    const gone = (wave: number, kind: ComponentKind, left = 0) => at(wave, { ...after(wave), [kind]: left }).broken;
    expect([gone(2, "module-svc"), gone(2, "acl"), gone(4, "facade", 1), gone(4, "keepalived"), gone(6, "module-svc", 1)]).toEqual([[1], [1], [5], [5], [6]]);
    expect([gone(5, "acl"), gone(5, "keepalived"), gone(3, "acl")]).toEqual([[], [], []]);
    expect(forecastOf(id, boardOf(id, level.data.prebuilt!), 1).broken).toEqual([0]);
    expect(level.rules.map((r) => r.damage)).toEqual(["late", "wrong", "down", "late", "wrong", "down", "down"]);
  });

  /** Bir parçanın (ya da türün) bağlantılarından seçilenleri söker, yerine verilenleri koyar. */
  const rewired = (wave: number, cut: (l: Board["links"][number]) => boolean, ...links: [string, string][]): Board => {
    const board = boardOf(id, after(wave));
    return { ...board, links: [...board.links.filter((l) => !cut(l)), ...links.map(([from, to]) => ({ from, to }))] };
  };
  const said = (board: Board) => analyze(board).issues.map((i) => i.text).join(" ");
  it("yalnız eşitlemeye bağlı PostgreSQL yeni veritabanı sayılmaz: 3. ve 6. dalga kaybedilir", () => {
    const cut = (l: Board["links"][number]) => l.from === "module-svc-1" && l.to === "postgres-1";
    const board = rewired(3, cut);
    expect(forecastOf(id, board, 3).broken).toEqual([4]);
    expect(said(board)).toContain(SPECS["module-svc"].name);
    const last = rewired(6, (l) => l.from.startsWith("module-svc") && l.to === "postgres-1");
    expect(forecastOf(id, last, 6).survived).toBe(false);
  });
  it("eşitleme iki veritabanına da bağlı değilse kopyalayacak bir şeyi yoktur", () => {
    for (const lost of ["mysql-1", "postgres-1"]) {
      const board = rewired(3, (l) => l.from === "cdc-sync-1" && l.to === lost);
      expect(analyze(board).valid && forecastOf(id, board, 3).survived, lost).toBe(false);
      expect(said(board), lost).toContain(lost === "mysql-1" ? "MySQL" : "PostgreSQL");
    }
  });
  it("istemciden trafik almayan ya da sunucuya göndermeyen ikinci cephe devralamaz", () => {
    const unfed = rewired(4, (l) => l.from === "client" && l.to === "facade-2", ["acl-1", "facade-2"]);
    const blind = rewired(4, (l) => l.from === "facade-2", ["facade-2", "acl-1"]);
    for (const board of [unfed, blind]) {
      expect(analyze(board).idle).toContain("facade-2");
      expect(forecastOf(id, board, 4).broken).toEqual([5]);
    }
  });
  it("çeviri yalnız Java'ya, keepalived yalnız sunucuya bağlıyken boştadır", () => {
    expect(forecastOf(id, rewired(2, (l) => l.from === "acl-1" && l.to !== "java-1"), 2).broken).toEqual([1]);
    expect(forecastOf(id, rewired(4, (l) => l.from === "keepalived-1", ["keepalived-1", "java-1"]), 4).broken).toEqual([5]);
  });
  it("yalnız bir yardımcının dokunduğu sunucu istek taşımaz", () => {
    for (const app of ["java-1", "module-svc-1"]) for (const helper of ["cdc-sync-1", "acl-1", "keepalived-1"]) {
      const board = rewired(5, (l) => l.to === app, [helper, app]);
      expect(analyze(board).idle, `${helper} > ${app}`).toContain(app);
      expect(forecastOf(id, board, 5).loads[app]?.load ?? 0, `${helper} > ${app}`).toBe(0);
    }
  });
  it("Java'yı ayıran 2. dalga kurulumu tahminde de bütün tohumlarda da kaybeder", () => {
    const board = rewired(2, (l) => l.from === "java-1" || l.to === "java-1");
    expect(forecastOf(id, board, 2).survived).toBe(false);
    for (const seed of SEEDS) expect(simulateOf(id, board, 2, seed).survived, `tohum ${seed}`).toBe(false);
  });
});

describe("Monoliti Bölmek: hazır parçalar", () => {
  const start = (): Run => reduceRun(newRun(1), { type: "start", scenario: id });
  it("oyun, istemciye bağlı bir Java sunucusu ve MySQL ile başlar; parası ödenmemiştir", () => {
    const r = start();
    expect(r.board.nodes.map((n) => n.kind).sort()).toEqual(["client", "java", "mysql"]);
    expect(analyze(r.board)).toMatchObject({ valid: true, idle: [] });
    expect([r.budget, r.spent]).toEqual([115, 0]);
    expect(level.story.intro[0].text).toMatch(/Java.*MySQL/);
  });
  it("satılınca para gelmez; MySQL mağazada yoktur ve onsuz 3. dalga geçilmez", () => {
    let r = start();
    for (const kind of ["java", "mysql"]) {
      const part = r.board.nodes.find((n) => n.kind === kind)!.id;
      expect(refundFor(r, part), kind).toBe(0);
      r = reduceRun(r, { type: "remove", id: part });
      expect([r.budget, r.spent, r.board.nodes.some((n) => n.id === part)], kind).toEqual([115, 0, false]);
    }
    expect(level.data.catalog).not.toContain("mysql");
    expect(at(3, { ...after(3), mysql: 0, "module-svc": 2 }).broken).toEqual([4]);
  });
  it("yeniden oynayınca hazır parçalar geri gelir", () => {
    const sold = reduceRun(start(), { type: "remove", id: start().board.nodes.find((n) => n.kind === "java")!.id });
    expect(reduceRun(sold, { type: "restart" }).board.nodes.map((n) => n.kind).sort()).toEqual(["client", "java", "mysql"]);
  });
});

describe("Monoliti Bölmek: kartlar ve yıldızlar", () => {
  it("\"Gölge okumalar\" sayıları ve kuralları değiştirmez, \"İki ekip\" bir ayrılmış servis verir", () => {
    for (const w of [2, 3, 6]) expect(at(w, after(w), { cards: ["shadow"] }).loads).toEqual(at(w).loads);
    expect(at(3, { ...after(3), "cdc-sync": 0, mysql: 0, "module-svc": 2 }, { cards: ["shadow"] }).broken).toEqual([4]);
    expect(level.cards.map((c) => c.grant)).toEqual([{ budget: 20 }, { part: "module-svc" }]);
    expect(level.cards[1].benefit).toContain(`${SPECS["module-svc"].capacity} istek/sn`);
  });
  const third = (history: RunFacts["history"]) => level.stars.third.ok({ spent: 0, history, rightAnswers: 0, cards: [], dial: "", n: () => 0 });
  it("üçüncü yıldız: 5. dalgada Java da MySQL de trafikte olmamalı; satmak da bağlantısını kesmek de yeter", () => {
    const early: Build = { ...after(5), "module-svc": 2, java: 0, mysql: 0 };
    const history = (w5: RunFacts["history"][number]) => [1, 2, 3, 4].map((w) => simulateOf(id, boardOf(id, after(w)), w, 1)).concat(w5);
    expect(third(history(simulateOf(id, boardOf(id, after(5)), 5, 1)))).toBe(false);
    expect(third(history(simulateOf(id, boardOf(id, early), 5, 1)))).toBe(true);
    expect(third(history(simulateOf(id, boardOf(id, { ...early, java: 1 }), 5, 1)))).toBe(false);
    const board = boardOf(id, { ...early, java: 1, mysql: 1 });
    const old = board.nodes.filter((n) => n.kind === "java" || n.kind === "mysql").map((n) => n.id);
    const cut = { ...board, links: board.links.filter((l) => !old.includes(l.from) && !old.includes(l.to)) };
    expect(third(history(simulateOf(id, cut, 5, 1)))).toBe(true);
    expect(third([])).toBe(false);
  });
  it("eski sistem 5. dalgada kartsız kapatılamaz; ısıtılmış önbellek ya da sorgu optimizasyonu yeter", () => {
    const board = boardOf(id, { ...after(5), "module-svc": 2, java: 0, mysql: 0 });
    const tuned = { ...baseMods(level.data.cacheHit), dbRead: 15, dbWrite: 8 };
    const survived = (setup: Setup) => SEEDS.map((s) => simulateOf(id, board, 5, s, setup).survived);
    expect(survived({})).not.toContain(true);
    for (const setup of [{ warm: true }, { dbRead: tuned.dbRead, dbWrite: tuned.dbWrite }]) expect(survived(setup)).not.toContain(false);
  });
  it("sorgu kartıyla, eski sistem 5. dalgadan önce satılır ve ikinci servis bir dalga erken alınırsa $245'e üç yıldız", () => {
    for (const seed of SEEDS) {
      let r: Run = { ...playRun(id, run.slice(0, 4), seed, ["dbTune"]).at(-1)!.run, phase: "build", waveIndex: 4, offer: [] };
      for (const old of r.board.nodes.filter((n) => n.kind === "java" || n.kind === "mysql")) r = reduceRun(r, { type: "remove", id: old.id });
      r = reduceRun(r, { type: "place", kind: "module-svc" });
      r = reduceRun({ ...r, board: autoWire(level, r.board) }, { type: "test" });
      expect(r.history.at(-1)!.survived, `tohum ${seed}`).toBe(true);
      r = reduceRun({ ...r, phase: "build", waveIndex: 5, offer: [] }, { type: "test" });
      expect([r.phase, r.spent, starsOf(r)], `tohum ${seed}`).toEqual(["won", 245, [true, true, true]]);
    }
  });
});

it("Monoliti Bölmek: giriş, son dalganın sayılarını söyler; mağazada tek veritabanı var", () => {
  const last = level.data.waves.at(-1)!;
  expect(level.story.intro[0].text).toContain(`saniyede ${wholeRate((last.requests / 10) * last.spike)} istek`);
  expect(level.data.catalog.filter((k) => roleOf(k) === "db")).toEqual(["postgres"]);
});
