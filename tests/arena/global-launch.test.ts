import { describe, expect, it } from "vitest";
import { analyze, canConnect, type Board } from "@/lib/game/board";
import { applyMods, eligibleCards } from "@/lib/game/cards";
import { SPECS, type ComponentKind } from "@/lib/game/components";
import { level as built } from "@/lib/game/levels/global-launch";
import { starsOf } from "@/lib/game/levels/stars";
import type { Build, RunFacts } from "@/lib/game/levels/types";
import { baseMods } from "@/lib/game/simulation";
import { boardOf, checkLevel, designOf, forecastOf, playRun, SEEDS } from "./kit";

checkLevel(built);

/** Beklenen sayılar elle hesaplandı: docs/arena/README.md → "How the numbers work". */
const level = built!;
const { data } = level;
const FULL: Build = { go: 1, node: 4, postgres: 1, cdn: 1, "geo-dns": 1, "region-b": 1, redis: 1, haproxy: 1, "x-repl": 1 };
type Setup = Parameters<typeof forecastOf>[3];
const on = (wave: number, board: Board, setup?: Setup) => forecastOf("global-launch", board, wave, setup);
const at = (wave: number, build: Build, setup?: Setup) => on(wave, boardOf("global-launch", build), setup);
const without = (...kinds: ComponentKind[]): Build => ({ ...FULL, ...Object.fromEntries(kinds.map((k) => [k, 0])) });
/** Bir parçanın kendi bağlantıları sökülür, yerine tek bir bağlantı çizilir. */
const rewired = (build: Build, id: string, link: { from: string; to: string }): Board => {
  const board = boardOf("global-launch", build);
  const cut = { ...board, links: board.links.filter((l) => l.from !== id && l.to !== id) };
  expect(canConnect(cut, link.from, link.to).ok, `${link.from} > ${link.to}`).toBe(true);
  return { ...cut, links: [...cut.links, link] };
};

describe("Küresel Lansman: yük", () => {
  // CDN okumaların 0,5 × 0,7 = %35'ini yanıtlar; yazmaların hepsi içeri girer.
  const inside = (U: number, r: number) => ({ R: U * 0.65 * r, W: U * (1 - r) });
  it("6. dalgada tek bölge bütün yükü taşır, 7. dalgada yarısını", () => {
    const [six, seven] = [inside(168, 0.9), inside(212.5, 0.9)];
    const cap = 45 + 4 * 30;
    const load = (wave: number) => ["go-1", "node-1", "node-2", "node-3", "node-4"].reduce((sum, id) => sum + at(wave, FULL).loads[id].load, 0);
    expect(load(6)).toBeCloseTo(six.R + six.W, 0);
    expect(load(7)).toBeCloseTo((seven.R + seven.W) / 2, 0);
    expect(at(6, FULL).loads["node-1"].util).toBeCloseTo((six.R + six.W) / 5 / 30, 5);
    expect(six.R + six.W).toBeLessThan(cap);
  });
  it("okumaların bir kısmını kopya yanıtlar; bölge kapanınca kopya birincilin bütün işini alır", () => {
    const five = inside(132.25, 0.89); // soğuk önbellek: %70 − 25 puan = %45 isabet
    expect(at(5, FULL).loads["postgres-1"].util).toBeCloseTo((five.R * 0.55 * 0.55) / 65 + five.W / 40, 5);
    expect(at(5, without("x-repl")).loads["postgres-1"].util).toBeCloseTo((five.R * 0.55) / 65 + five.W / 40, 5);
    const six = inside(168, 0.9);
    const { loads, down } = at(6, FULL);
    expect(down).toEqual(["postgres-1"]);
    expect(loads["x-repl-1"].util).toBeCloseTo((six.R * 0.3) / 65 + six.W / 40, 5);
  });
  it("CDN yazmaları azaltmaz, Kafka yarıya indirir", () => {
    const writes = 99 * 0.11;
    const db = (build: Build) => at(4, build).loads["postgres-1"].util;
    // Yedek gecesi: kapasite × 0,75
    expect(db(FULL) - db({ ...FULL, kafka: 1 })).toBeCloseTo(writes / 2 / (40 * 0.75), 5);
    expect(at(4, { ...FULL, kafka: 1 }).loads["kafka-1"].load).toBeCloseTo(writes, 1);
  });
  it("önbellek bölge başına okumaları görür, CDN her şeyi", () => {
    const { R } = inside(99, 0.89);
    expect(at(4, FULL).loads["redis-1"].util).toBeCloseTo(R / 2 / 600, 5);
    expect(at(4, FULL).loads["cdn-1"].util).toBeCloseTo(99 / 5000, 5);
  });
  it("HAProxy basın gününde botların beşte birini görür, CDN yoksa hepsini", () => {
    const [U, bots] = [42, 42 * 0.35];
    expect(at(2, FULL).loads["haproxy-1"].util).toBeCloseTo((U * (1 - 0.88 * 0.35) + bots * 0.2) / 2 / 250, 5);
    expect(at(2, without("cdn")).loads["haproxy-1"].util).toBeCloseTo((U + bots) / 2 / 250, 5);
  });
});

describe("Küresel Lansman: mesafe", () => {
  it("ikinci bölge yoksa uzaktakiler 35 ms, Amerika uyanınca 90 ms bekler; ikinci bölgeyle kimse beklemez", () => {
    const queue = (util: number, ms: number) => (ms * util) / (1 - util);
    // 1. dalga: 20 istek, kampanya yazmaları %12'den %22'ye çıkarır
    const db = queue((20 * 0.78) / 65 + (20 * 0.22) / 40, SPECS.postgres.serviceMs!);
    const server = (load: number) => SPECS.go.baseMs! + queue(load / 45, SPECS.go.serviceMs!);
    const near = (got: number, expected: number) => expect(Math.abs(got - expected), `${got} ~ ${expected}`).toBeLessThanOrEqual(1);
    near(at(1, { go: 1, postgres: 1 }).latencyMs, server(20) + db + 35);
    near(at(1, { go: 1, postgres: 1, "geo-dns": 1, "region-b": 1 }).latencyMs, server(10) + db);
    // Tek bölgede iki sunucu ile iki bölgede birer sunucu aynı yükü taşır: fark yalnız yoldur.
    const one: Build = { go: 2, cdn: 1, haproxy: 1, redis: 1, postgres: 1 };
    const two: Build = { ...one, go: 1, "geo-dns": 1, "region-b": 1 };
    near(at(3, one).latencyMs - at(3, two).latencyMs, 90);
    near(at(4, one).latencyMs - at(4, two).latencyMs, 35);
  });
  it("bölge kapanınca geçiş 30 ms sürer; “Bölge tatbikatı” bunu siler, başka dalgada bir şey değiştirmez", () => {
    const saved = data.waves.map((_, i) => at(i + 1, FULL).latencyMs - at(i + 1, FULL, { cards: ["drill"] }).latencyMs);
    expect(saved).toEqual([0, 0, 0, 0, 0, 30, 0]);
  });
});

describe("Küresel Lansman: geçme kuralları", () => {
  it.each([
    [3, ["region-b"], 0, "late"],
    [3, ["geo-dns"], 0, "late"],
    [6, ["x-repl"], 1, "down"],
    [6, ["region-b"], 1, "down"],
    [6, ["geo-dns"], 1, "down"],
  ] as [number, ComponentKind[], number, string][])("%i. dalga %j olmadan kaybedilir", (wave, missing, rule, damage) => {
    const f = at(wave, without(...missing));
    expect([f.survived, f.broken]).toEqual([false, [rule]]);
    expect(level.rules[rule].damage).toBe(damage);
    expect(f.why).toContain(level.rules[rule].why);
  });
  it("aynı bölgedeki yedek ve okuma replikası, öteki bölgedeki kopyanın yerini tutmaz", () => {
    for (const kind of ["standby", "replica"] as const) expect(at(6, { ...without("x-repl"), [kind]: 1 }).broken, kind).toEqual([1]);
  });
  it.each([
    ["region-b-1", { from: "region-b-1", to: "postgres-1" }, 3],
    ["region-b-1", { from: "region-b-1", to: "geo-dns-1" }, 3],
    ["region-b-1", { from: "region-b-1", to: "cdn-1" }, 3],
    ["x-repl-1", { from: "region-b-1", to: "x-repl-1" }, 6],
  ])("%s yanlış yere bağlanınca boşta kalır: %j", (id, link, wave) => {
    const board = rewired(FULL, id, link);
    expect(analyze(board).idle).toContain(id);
    expect(on(wave, board).survived).toBe(false);
  });
  it("veritabanına yazmayan Kafka dalgayı başlatmaz: mesajlar öteki bölgenin kopyasına değil, ana veritabanına gider", () => {
    const board = boardOf("global-launch", { ...FULL, kafka: 1 });
    expect(analyze(board).valid).toBe(true);
    const stuck = { ...board, links: [...board.links.filter((l) => l.from !== "kafka-1"), { from: "kafka-1", to: "redis-1" }] };
    expect(analyze(stuck).issues.filter((i) => i.level === "error").map((i) => i.nodes)).toEqual([["kafka-1"]]);
  });
  it("istemcinin geçmediği coğrafi DNS kimseyi yönlendirmez", () => {
    const board = boardOf("global-launch", FULL);
    const around = { ...board, links: [...board.links.filter((l) => l.from !== "geo-dns-1" && l.to !== "geo-dns-1"), { from: "client", to: "cdn-1" }] };
    expect(analyze(around).idle).toEqual(["geo-dns-1"]);
    expect(on(3, around).broken).toEqual([0]);
  });
});

describe("Küresel Lansman: kartlar", () => {
  it("bölüm kartları ikinci bölge olmadan önerilmez", () => {
    const offered = (build: Build) => eligibleCards(boardOf("global-launch", build), []) as string[];
    for (const id of ["drill", "sun"]) {
      expect(offered({ go: 1, postgres: 1 })).not.toContain(id);
      expect(offered({ go: 1, postgres: 1, "geo-dns": 1, "region-b": 1 })).toContain(id);
    }
  });
  it("“Güneşi takip et” yalnız yedek gecesinde veritabanını eski kapasitesine döndürür", () => {
    const cards = ["sun"];
    const { R, W } = { R: 99 * 0.65 * 0.89, W: 99 * 0.11 };
    expect(at(4, without("x-repl"), { cards }).loads["postgres-1"].util).toBeCloseTo((R * 0.3) / 65 + W / 40, 5);
    for (const wave of [1, 2, 3, 5, 6, 7]) expect(at(wave, FULL, { cards }).loads).toEqual(at(wave, FULL).loads);
  });
});

describe("Küresel Lansman: yıldızlar", () => {
  const third = (build: Build, setup?: Setup) => {
    const facts: RunFacts = { spent: 0, history: data.waves.map((_, i) => at(i + 1, build, setup)), rightAnswers: 0, cards: [], dial: "", n: (k) => build[k] ?? 0 };
    return level.stars.third.ok(facts);
  };
  const GO: Build = { ...FULL, node: 0, go: 3 };
  it("üçüncü yıldız örnek kurulumla gelmez; tatbikat, dördüncü Go ya da Kafka ister", () => {
    expect([third(FULL), third(GO)]).toEqual([false, false]);
    expect([third(FULL, { cards: ["drill"] }), third({ ...GO, go: 4 }), third({ ...GO, kafka: 1 })]).toEqual([true, true, true]);
    expect(third(FULL, applyMods(baseMods(data.cacheHit), "appTune"))).toBe(true);
    expect(level.stars.third.ok({ spent: 0, history: [], rightAnswers: 0, cards: [], dial: "", n: () => 0 })).toBe(false);
  });
  it("örnek kurulum tatbikat kartıyla her tohumda üç yıldız alır", () => {
    for (const seed of SEEDS)
      expect(starsOf(playRun("global-launch", designOf("global-launch").run, seed, [undefined, undefined, "drill"]).at(-1)!.run), `tohum ${seed}`).toEqual([true, true, true]);
  });
});
