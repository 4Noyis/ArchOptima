import { describe, expect, it } from "vitest";
import { wholeRate } from "@/components/game/levelInfo";
import { analyze } from "@/lib/game/board";
import { applyMods } from "@/lib/game/cards";
import { level as built } from "@/lib/game/levels/pastebin";
import { starsOf } from "@/lib/game/levels/stars";
import type { Build } from "@/lib/game/levels/types";
import { scenarioById } from "@/lib/game/scenario";
import { baseMods, simulate } from "@/lib/game/simulation";
import { boardOf, checkLevel, designOf, forecastOf, playRun, SEEDS } from "./kit";

checkLevel(built);

/** Beklenen sayılar elle hesaplandı: docs/arena/README.md → "How the numbers work". */
const level = built!;
const { data } = level;
const START: Build = { node: 1, postgres: 1 };
const FULL: Build = { nginx: 1, node: 3, redis: 1, minio: 1, cleaner: 1, postgres: 1 };
const at = (wave: number, build: Build, setup?: Parameters<typeof forecastOf>[3]) => forecastOf("pastebin", boardOf("pastebin", build), wave, setup);
const db = (...args: Parameters<typeof at>) => Object.entries(at(...args).loads).find(([id]) => data.dbKinds.some((k) => id === `${k}-1`))![1];

describe("Pastebin: yük", () => {
  it("metin veritabanındayken her sorgu iki kat ağırdır; MinIO bunu yarıya indirir", () => {
    // 2. dalga: 19 × 1,05 = 19,95 istek, %65 okuma, %35 yazma; eski kayıtlar %12 ekler, Redis yok
    expect(db(2, START).load).toBeCloseTo(44.7, 5);
    expect(db(2, START).util).toBeCloseTo((19.95 * 0.65 * 2.24) / 65 + (19.95 * 0.35 * 2.24) / 40, 5);
    expect(db(2, { ...START, minio: 1 }).util).toBeCloseTo(db(2, START).util / 2, 5);
  });
  it("MinIO yeni metinleri ve önbellekte bulunmayanları taşır", () => {
    // 4. dalga: 45 × 1,15 = 51,75 istek; %30 yazma + %70 okumanın %40'ı = %58
    expect(at(4, FULL).loads["minio-1"].load).toBeCloseTo(30, 5);
  });
  it("Nginx botların %40'ını keser: kendisi hepsini, sunucular kalanı görür", () => {
    // 3. dalga: 32 × 1,1 = 35,2 kullanıcı + 12,32 bot; geçen bot 7,392
    const { loads } = at(3, FULL);
    expect(loads["nginx-1"].load).toBeCloseTo(47.5, 5);
    expect(loads["node-1"].load).toBeCloseTo(14.2, 5);
  });
});

describe("Pastebin: temizlik işi", () => {
  const without = { ...FULL, cleaner: 0 };
  it("yokken yük ilk dalgadan sonra her dalga %12 artar, varken artmaz", () => {
    for (const wave of [1, 2, 3, 4, 5]) expect(db(wave, without).util / db(wave, FULL).util, `dalga ${wave}`).toBeCloseTo(1 + 0.12 * (wave - 1), 5);
  });
  it("gece yedeği (4. dalga) onsuz kaybedilir", () => {
    expect(at(4, FULL).survived).toBe(true);
    expect(at(4, without).survived).toBe(false);
    expect(db(4, without).util).toBeCloseTo(1.11, 2);
  });
  it("yalnız veritabanına bağlıyken çalışır: sunucuya bağlanınca boşta kalır", () => {
    const board = boardOf("pastebin", FULL);
    const links = board.links.filter((l) => ![l.from, l.to].includes("cleaner-1"));
    const moved = { ...board, links: [...links, { from: "cleaner-1", to: "node-1" }] };
    expect(analyze(moved).idle).toEqual(["cleaner-1"]);
    expect(forecastOf("pastebin", moved, 4).survived).toBe(false);
  });
});

it("Pastebin: MinIO yalnız sunucuya bağlıyken çalışır: metni oraya temizlik işi değil sunucu yazar", () => {
  const board = boardOf("pastebin", FULL);
  const links = board.links.filter((l) => ![l.from, l.to].includes("minio-1"));
  const moved = { ...board, links: [...links, { from: "cleaner-1", to: "minio-1" }] };
  expect(analyze(moved).idle).toEqual(["minio-1"]);
  expect(forecastOf("pastebin", moved, 4).survived).toBe(false);
});

describe("Pastebin: kart ve yıldız", () => {
  it("“Metin sıkıştırma” veritabanındaki metni 2 yerine 1,5 kat sayar; MinIO varken etkisi yoktur", () => {
    const cards = ["compress"];
    expect(level.cards.map((c) => c.id)).toEqual(cards);
    expect(db(3, START, { cards }).util / db(3, START).util).toBeCloseTo(0.75, 5);
    expect(at(3, FULL, { cards }).loads).toEqual(at(3, FULL).loads);
  });
  it("üçüncü yıldız MySQL ister; MySQL yedek gecesini tek başına geçemez, bir yardımla geçer", () => {
    const ok = (build: Build) => level.stars.third.ok({ spent: 0, history: [], rightAnswers: 0, cards: [], dial: "", n: (k) => build[k] ?? 0 });
    const MYSQL: Build = { ...FULL, postgres: 0, mysql: 1 };
    expect([FULL, MYSQL, { ...FULL, postgres: 0, sqlite: 1 }].map(ok)).toEqual([false, true, false]);
    expect(at(4, MYSQL).survived).toBe(false);
    for (const card of ["dbTune", "cacheWarm"]) expect(at(4, MYSQL, applyMods(baseMods(data.cacheHit), card)).survived, card).toBe(true);
    expect(at(4, { ...MYSQL, replica: 1 }).survived).toBe(true);
  });
  it("örnek kurulum MySQL ve iki karttan biriyle her tohumda üç yıldız alır", () => {
    const run = designOf("pastebin").run.map(({ postgres, ...rest }): Build => (postgres ? { ...rest, mysql: postgres } : rest));
    for (const seed of SEEDS)
      for (const cards of [["dbTune"], [undefined, undefined, "cacheWarm"]])
        expect(starsOf(playRun("pastebin", run, seed, cards).at(-1)!.run), `${cards.at(-1)}, tohum ${seed}`).toEqual([true, true, true]);
  });
  it("kapanış sorusu: replika okumaları paylaşır, yazmalara yer açmaz; nesne deposu ve güçlü birincil açar", () => {
    // Yalnız yazma gelen bir dalgada veritabanının yükü
    const writes = (build: Build) => {
      const wave = { ...scenarioById("pastebin").waves[3], readShare: 0 };
      const { loads } = simulate(boardOf("pastebin", build), wave, 1, { ...baseMods(data.cacheHit), edgeShare: data.edgeShare }, { latencyGoalMs: data.latencyGoalMs, exact: true });
      return Object.entries(loads).find(([id]) => /^(mysql|postgres)-/.test(id))![1].util;
    };
    const MYSQL: Build = { ...FULL, postgres: 0, mysql: 1 };
    expect(writes({ ...MYSQL, replica: 1 })).toBeCloseTo(writes(MYSQL), 5);
    expect(writes({ ...MYSQL, minio: 0 })).toBeCloseTo(2 * writes(MYSQL), 5);
    expect(writes(FULL)).toBeLessThan(writes(MYSQL));
  });
});

it("Pastebin: girişteki sayılar dalga verisinden gelir", () => {
  const last = data.waves.at(-1)!;
  const intro = level.story.intro.map((l) => l.text).join(" ");
  for (const part of [`saniyede ${wholeRate((last.requests / 10) * last.spike)} istek`, `$${data.budget}`, `${data.waves.length} dalga`, `${data.latencyGoalMs} ms`]) expect(intro).toContain(part);
  expect(1 - last.readShare).toBeCloseTo(0.28, 5); // "üçte bire yakını"
});
