/** Yük modeli olan bölümlerin ortak motoru: kurallar, bağlantılar, arızalar, fatura, ayar, kartlar ve hazır parçalar. Bölümlerin sayıları tests/arena altında sınanır. */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { makeT, tTr } from "../src/i18n/core";
import { en } from "../src/i18n/en";
import { analyze, canConnect, initialBoard, type Board } from "../src/lib/game/board";
import { CARDS, cardOffer, eligibleCards, type CardId } from "../src/lib/game/cards";
import { SPECS, type ComponentKind } from "../src/lib/game/components";
import { LEVELS } from "../src/lib/game/levels";
import { simulateLevel } from "../src/lib/game/levels/engine";
import type { Build, LevelCard, LevelDef } from "../src/lib/game/levels/types";
import { newRun, reduceRun, refundFor, scenarioOf, type Action, type Run } from "../src/lib/game/run";
import { scenarioById } from "../src/lib/game/scenario";
import { baseMods, forecast } from "../src/lib/game/simulation";
import { boardOf, finalBuild, forecastOf, simulateOf } from "./arena/kit";

/** Metni yazılmamış bölümler + ayarı, kartları ve ek bağlantısı olan bir video bölümü. */
vi.mock("../src/lib/game/levels", async (original) => {
  const levels = await (await import("./arena/proof-levels")).standIns();
  const card = (id: string, more: Partial<LevelCard> = {}): LevelCard => ({ id, icon: "•", category: "Kapasite", title: id, benefit: "", tradeoff: "", prerequisite: "", ...more });
  const { data } = levels.video;
  const video: LevelDef = {
    ...levels.video,
    wires: [["client", "minio"]],
    dial: { on: "cdn", title: "CDN'e ne gider?", initial: "none", options: [{ id: "none", label: "Hiçbiri", effect: "" }, { id: "hot", label: "Popüler", effect: "" }, { id: "all", label: "Hepsi", effect: "" }] },
    cards: [card("light"), card("edge", { needs: ["cdn"] }), card("gift", { grant: { budget: 15, part: "encoder" } })],
    data: {
      ...data,
      bill: { kind: "cdn", perWave: (s) => (s.dial === "all" ? 20 : s.dial === "hot" ? 6 : 0) },
      model: (s) => {
        const m = data.model(s);
        return { ...m, app: m.app! * (s.card("light") ? 0.5 : 1) * (s.dial === "all" ? 0.8 : 1) };
      },
    },
  };
  return { ...(await original<object>()), LEVELS: { ...levels, video } };
});

const go = (r: Run, ...a: Action[]) => a.reduce(reduceRun, r);
const start = (id: string, seed = 1) => go(newRun(seed), { type: "start", scenario: id });
/** Bağlantısız parçalar; `links` "a>b" biçiminde. */
const bare = (level: string, build: Build, links: string[] = []): Board => ({
  ...boardOf(level, build),
  links: links.map((l) => l.split(">")).map(([from, to]) => ({ from, to })),
});
/** Koşunun kendi tahtası, ayarı ve kartlarıyla bir dalganın tahmini. */
const ahead = (r: Run, wave: number) => forecast(r.board, scenarioOf(r).waves[wave - 1], r.mods)!;
const errors = (b: Board) => analyze(b).issues.filter((i) => i.level === "error").map((i) => i.text);
const VIDEO: Build = { haproxy: 1, node: 2, minio: 1, presigner: 1, rabbitmq: 1, encoder: 2, mysql: 1, "stream-origin": 1 };

describe("yük modeli", () => {
  it("elle hesaplanan dalga: pastebin 1. dalga", () => {
    // 100 istek ÷ 10 = 10/sn; kampanya okuma payını %65'ten %55'e indirir. Önbellek ve nesne deposu yok: satırlar 2 kat ağır.
    // PostgreSQL: 10·0,55·2 = 11 okuma / 65 + 10·0,45·2 = 9 yazma / 40 = 0,394 · Node.js: 10 / 30 = 0,333
    // Gecikme: Node.js 55 + 40·0,333/0,667 = 75 · PostgreSQL 25·0,394/0,606 = 16,3 · toplam 91
    const f = forecastOf("pastebin", boardOf("pastebin", { node: 1, postgres: 1 }), 1);
    expect(f.loads["postgres-1"].util).toBeCloseTo(11 / 65 + 9 / 40, 10);
    expect(f.loads["node-1"].util).toBeCloseTo(1 / 3, 10);
    expect([f.latencyMs, f.errors, f.survived, f.bottleneck.id]).toEqual([91, 0, true, "postgres-1"]);
    expect([f.peakRate, f.readDemand, f.writeDemand, f.dbReads]).toEqual([10, 5.5, 4.5, 11]);
  });
  it("aynı türden parçalar yükü eşit bölüşür; kapasitenin üstü düşer", () => {
    const one = forecastOf("video", boardOf("video", { ...VIDEO, node: 1 }), 3);
    const two = forecastOf("video", boardOf("video", VIDEO), 3);
    expect(two.loads["node-1"].util).toBeCloseTo(one.loads["node-1"].util / 2, 10);
    expect(two.loads["node-2"].util).toBe(two.loads["node-1"].util);
    expect(one.errors).toBe(620 - Math.floor(620 / one.loads["node-1"].util));
    expect(one.why).toMatch(/kapasitesinin %\d+'i kadar yük aldı/);
  });
  it("trafiğe bağlı olmayan parça ne yük taşır ne kural sağlar", () => {
    const build: Build = { haproxy: 2, node: 3, redis: 1, postgres: 1, ansible: 1, keepalived: 1 };
    const full = boardOf("office-portal", build);
    expect(forecastOf("office-portal", full, 4).broken).toEqual([]);
    for (const lost of ["haproxy-2", "keepalived-1"]) {
      const f = forecastOf("office-portal", { ...full, links: full.links.filter((l) => l.from !== lost && l.to !== lost) }, 4);
      expect(f.broken, lost).toEqual([1]);
      expect(lost in f.loads, lost).toBe(false);
    }
  });
  it("önbellek yalnız ona bağlı sunucuların okumalarını azaltır", () => {
    const board = boardOf("pastebin", { nginx: 1, node: 2, postgres: 1, minio: 1, cleaner: 1, redis: 1 });
    const reads = (b: Board) => forecastOf("pastebin", b, 3).dbReads;
    const half = { ...board, links: board.links.filter((l) => !(l.from === "node-2" && l.to === "redis-1")) };
    const none = { ...board, links: board.links.filter((l) => l.to !== "redis-1") };
    expect(reads(half)).toBeCloseTo((reads(board) + reads(none)) / 2, 0);
    expect(reads(none)).toBeCloseTo(reads(board) / 0.4, 0); // isabet %60
    expect(analyze(half).issues.map((i) => [i.level, i.nodes])).toEqual([["warn", ["redis-1"]]]); // oyuncu da uyarılır
    expect(analyze(board).issues).toEqual([]);
  });
  it("sıcak kayıt: önbellek yoksa veritabanının okuma kapasitesi %15 düşer, varsa isabet 15 puan artar", () => {
    const wave = LEVELS.pastebin.data.waves.findIndex((w) => w.event === "hotKey") + 1;
    const at = (cache: number) => forecastOf("pastebin", boardOf("pastebin", { nginx: 1, node: 2, postgres: 1, minio: 1, redis: cache }), wave);
    expect(at(0).loads["postgres-1"].note).toMatch(/\/ 55\.3 /); // 65 · 0,85
    expect(at(1).loads["postgres-1"].note).toMatch(/\/ 65 /);
    expect(at(1).dbReads / at(0).dbReads).toBeCloseTo(1 - 0.75, 1); // isabet %60 + 15 puan
  });
  it("okuma replikası yalnız okuma kapasitesi ekler (+%90)", () => {
    const at = (replica: number) => forecastOf("pastebin", boardOf("pastebin", { nginx: 1, node: 2, postgres: 1, minio: 1, replica }), 1);
    const [one, two] = [at(0), at(1)];
    const [reads, writes] = [one.dbReads, one.loads["postgres-1"].load - one.dbReads];
    expect(two.dbReads).toBe(reads);
    expect(two.loads["postgres-1"].util).toBeCloseTo(reads / (65 * 1.9) + writes / 40, 2);
    expect(two.loads["replica-1"]).toMatchObject({ capacity: 58.5, unit: "okuma/sn" });
    expect(two.loads["replica-1"].util).toBeCloseTo(reads / (65 * 1.9), 2);
  });
  it("önbelleği modellenmeyen bölümde (noCacheModel) isabet, önbellek kurulmadan da tamdır", () => {
    const { pastebin } = LEVELS;
    const board = boardOf("pastebin", { nginx: 1, node: 2, postgres: 1, minio: 1 });
    const reads = (noCacheModel: boolean) => simulateLevel({ ...pastebin, data: { ...pastebin.data, noCacheModel } }, board, analyze(board), scenarioById("pastebin").waves[0], 1, { ...baseMods(0.6), cards: [] }, { exact: true }, tTr).dbReads;
    expect(reads(true)).toBeCloseTo(reads(false) * 0.4, 1);
  });
  it("kartların genel etkileri modelde de geçerli", () => {
    const board = boardOf("pastebin", { nginx: 1, node: 2, postgres: 1, redis: 1 });
    const at = (setup = {}) => forecastOf("pastebin", board, 1, setup);
    expect(at({ appBonus: 8 }).loads["node-1"].capacity).toBe(38);
    expect(at({ lbBonus: 150, lbMsCut: 4 }).loads["nginx-1"].capacity).toBe(320);
    expect(at({ dbRead: 15, dbWrite: 8 }).loads["postgres-1"].note).toMatch(/\/ 80 .*\/ 48/);
    expect(at({ cacheHit: 0.8 }).dbReads).toBeCloseTo(at().dbReads / 2, 1);
  });
  it("modelde adı geçmeyen giriş parçası bedava kapasite değildir: bütün trafiği taşır", () => {
    const f = forecastOf("chat", boardOf("chat", { haproxy: 1, go: 2, "ws-gateway": 3, cassandra: 1, nats: 1 }), 3);
    expect(f.loads["haproxy-1"].util).toBeCloseTo((300 / 10) * 1.15 / 250, 10);
    const cut = forecastOf("chat", boardOf("chat", { haproxy: 1, go: 2, "ws-gateway": 3, cassandra: 1, nats: 1 }), 3, { lbMsCut: 6 });
    expect(f.latencyMs - cut.latencyMs).toBeGreaterThanOrEqual(2); // gecikmesi de yola, sunucuların payı kadar eklenir (6 ms × %42)
  });
});

describe("kurallar", () => {
  it("bozuk kural tahminde de görünür, nedeni yazar ve dalgayı kaybettirir", () => {
    const board = boardOf("video", { ...VIDEO, encoder: 0, rabbitmq: 0 });
    const f = forecastOf("video", board, 1);
    expect([f.broken, f.survived, f.errors, f.why]).toEqual([[1], false, 0, "Kural 2 sağlanmadı."]);
    expect(forecastOf("video", board, 2).broken).toEqual([]); // yalnız 1. dalganın kuralı
    const r = go({ ...start("video"), board }, { type: "test" });
    expect([r.phase, r.notice]).toEqual(["lost", { tone: "error", text: "Kural 2 sağlanmadı." }]);
  });
  it("0 numaralı dalganın kuralı her dalgada aranır; bozulanların hepsi söylenir", () => {
    const board = boardOf("video", { node: 1, mysql: 1 });
    for (const wave of [2, 4, 5]) expect(forecastOf("video", board, wave).broken).toEqual([0]);
    expect(forecastOf("video", board, 3)).toMatchObject({ broken: [0, 2], why: "Kural 1 sağlanmadı. Kural 3 sağlanmadı." });
  });
});

describe("arızalar", () => {
  it("çökenin işini aynı türden öteki devralır; tek ise bütün istekler düşer", () => {
    const two = forecastOf("video", boardOf("video", VIDEO), 3);
    expect([two.down, two.loads["encoder-1"].down, two.broken]).toEqual([["encoder-1"], true, []]);
    const alone = forecastOf("video", boardOf("video", { ...VIDEO, encoder: 1 }), 2);
    const calm = forecastOf("video", boardOf("video", VIDEO), 2);
    expect(alone.loads["encoder-1"].util).toBeCloseTo(calm.loads["encoder-1"].util * 2, 10);
    const one = forecastOf("video", boardOf("video", { ...VIDEO, encoder: 1 }), 3);
    expect([one.served, one.errors, one.bottleneck.id, one.broken]).toEqual([0, 620, "encoder-1", [2]]);
  });
  it("sunucu arızası tahtaya ilk kurulan sunucuyu düşürür", () => {
    const f = forecastOf("photo-meta", boardOf("photo-meta", { cdn: 1, haproxy: 1, go: 2, node: 1, cassandra: 1, minio: 1, rabbitmq: 1, presigner: 1, thumbnailer: 1 }), 4);
    expect(f.down).toEqual(["go-1"]);
    const single = forecastOf("url-shortener", boardOf("url-shortener", { haproxy: 1, go: 1, redis: 1, cassandra: 1 }), 4);
    expect([single.survived, single.served]).toEqual([false, 0]);
    expect(single.why).toMatch(/yerine geçecek başka sunucu yok/);
  });
  it("halkada düğümler kapasitelerini toplar; düşen düğümün payı ötekilere kalır", () => {
    const build: Build = { envoy: 1, go: 1, node: 1, "data-service": 1, scylla: 4 };
    const board = boardOf("message-archive", build);
    // 3. dalga: 360/10·1,1 = 39,6/sn, yarısı okuma: 39,6 okuma ve 59,4 yazma, üç düğüme bölünür (35 okuma, 70 yazma)
    const f = forecastOf("message-archive", board, 3);
    expect(f.down).toEqual(["scylla-1"]);
    expect(f.loads["scylla-2"].util).toBeCloseTo((39.6 / 35 + 59.4 / 70) / 3, 10);
    expect(forecastOf("message-archive", board, 3, { dbRead: 15, dbWrite: 8 }).loads["scylla-2"].util).toBeCloseTo(39.6 / 120 + 59.4 / 218, 10);
  });
  it("eski sistem kapanınca hazır duran sunucu ve veritabanı türü gider", () => {
    const board = boardOf("monolith-split", { java: 1, mysql: 1, facade: 2, redis: 1, "module-svc": 2, acl: 1, "cdc-sync": 1, postgres: 1, keepalived: 1 });
    const f = forecastOf("monolith-split", board, 6);
    expect(f.down.sort()).toEqual(["java-1", "mysql-1"]);
    expect(f.loads["postgres-1"].util).toBeGreaterThan(forecastOf("monolith-split", board, 4).loads["postgres-1"].util);
    const stuck = forecastOf("monolith-split", boardOf("monolith-split", { java: 2, mysql: 1, facade: 2 }), 6);
    expect(stuck.served).toBe(0);
  });
});

describe("bağlantı kuralları", () => {
  const link = (level: string, build: Build, from: string, to: string, links: string[] = []) => canConnect(bare(level, build, links), from, to);
  const ok = { ok: true };
  it.each<[string, Build, string, string, string[]?]>([
    ["telemetry", { collector: 2 }, "client", "collector-2", ["client>collector-1"]], // uygulaması olmayan bölümde kapı
    ["supply-chain", { "secret-scan": 1, sca: 1 }, "secret-scan-1", "sca-1"],
    ["web-crawler", { frontier: 1, fetcher: 1 }, "frontier-1", "fetcher-1"],
    ["web-crawler", { "dns-cache": 1, fetcher: 1 }, "dns-cache-1", "fetcher-1"],
    ["office-portal", { haproxy: 2 }, "client", "haproxy-2", ["client>haproxy-1"]],
    ["ticketing", { "waiting-room": 1, cdn: 1 }, "waiting-room-1", "cdn-1"],
    ["notification", { node: 1, rabbitmq: 2 }, "node-1", "rabbitmq-2", ["node-1>rabbitmq-1"]],
    ["order-events", { postgres: 1, "outbox-relay": 1 }, "postgres-1", "outbox-relay-1"],
    ["leaderboard", { zset: 1, "zset-replica": 1 }, "zset-1", "zset-replica-1"],
    ["global-launch", { cassandra: 1, "x-repl": 1 }, "cassandra-1", "x-repl-1"],
    ["message-archive", { go: 1, scylla: 2 }, "go-1", "scylla-2", ["go-1>scylla-1"]],
    ["message-archive", { scylla: 2 }, "scylla-1", "scylla-2"],
    ["nearby", { node: 1, mysql: 1, elasticsearch: 1 }, "node-1", "elasticsearch-1", ["node-1>mysql-1"]], // yardımcı veritabanı birinciyi bölmez
    ["video", { minio: 1, node: 1 }, "client", "minio-1", ["client>node-1"]], // bölümün kendi izni (wires)
    ["video", { minio: 1, node: 1 }, "client", "node-1", ["client>minio-1"]],
  ])("%s: %o içinde %s → %s kurulur", (level, build, from, to, links) => expect(link(level, build, from, to, links)).toEqual(ok));

  it.each<[string, Build, string, string, RegExp, string[]?]>([
    ["notification", { node: 1, "worker-mail": 1 }, "node-1", "worker-mail-1", /araya bir kuyruk koyun/],
    ["pastebin", { node: 1, cleaner: 1 }, "node-1", "cleaner-1", /Bağlantıyı ondan başlatın/],
    ["office-portal", { haproxy: 1, keepalived: 1 }, "haproxy-1", "keepalived-1", /yönetir\. Bağlantıyı ondan başlatın/],
    ["telemetry", { influxdb: 1 }, "client", "influxdb-1", /önce kapıdaki parçaya varır\. Kapıda durabilenler: /],
    ["video", { mysql: 1 }, "client", "mysql-1", /Arada bir uygulama sunucusu olmalı/],
    ["global-launch", { node: 2 }, "client", "node-2", /önce bir yük dengeleyiciye bağlayın/, ["client>node-1"]],
    ["photo-meta", { cdn: 1, haproxy: 1 }, "client", "haproxy-1", /yanına yalnız aynı türden bir parça eklenebilir/, ["client>cdn-1"]],
    ["web-crawler", { fetcher: 2 }, "fetcher-1", "fetcher-2", /Aynı türden parçalar yükü paylaşır/],
    ["leaderboard", { postgres: 1, "zset-replica": 1 }, "postgres-1", "zset-replica-1", /kopyalayamaz/],
    ["global-launch", { cassandra: 1, standby: 1 }, "cassandra-1", "standby-1", /Kopyalayabildikleri: PostgreSQL/],
    ["leaderboard", { node: 1, "zset-replica": 1 }, "node-1", "zset-replica-1", /kopyaladığı parçadan başlatın/],
    ["ledger", { postgres: 2, standby: 1 }, "postgres-2", "standby-1", /zaten başka bir parçayı kopyalıyor/, ["postgres-1>standby-1"]],
    ["message-archive", { go: 1, scylla: 1, cassandra: 1 }, "go-1", "cassandra-1", /aynı türden olur/, ["go-1>scylla-1"]],
    ["ledger", { go: 1, postgres: 2 }, "go-1", "postgres-2", /zaten bir veritabanına bağlı/, ["go-1>postgres-1"]],
    ["supply-chain", { "secret-scan": 1, "feature-flags": 1 }, "secret-scan-1", "feature-flags-1", /yönetir/],
    ["video", { minio: 1, node: 1 }, "minio-1", "node-1", /içindekileri işleyen işçilere/],
    ["video", { rabbitmq: 1, node: 1 }, "rabbitmq-1", "node-1", /kuyruktan okumaz/],
    ["video", { encoder: 1, node: 1 }, "encoder-1", "node-1", /isteğin arkasında çalışır/],
  ])("%s: %o içinde %s → %s reddedilir", (level, build, from, to, reason, links) => {
    const check = link(level, build, from, to, links);
    expect(check.ok ? "bağlandı" : check.reason).toMatch(reason);
  });

  it("26 bölümde her parça çifti için ya bağlantı kurulur ya da iki dilde kısa bir neden gösterilir", () => {
    const t = makeT(en);
    for (const level of Object.values(LEVELS)) {
      const kinds = [...new Set([...level.data.catalog, ...(Object.keys(level.data.prebuilt ?? {}) as ComponentKind[])])];
      const board = bare(level.id, Object.fromEntries(kinds.map((k) => [k, 1])));
      for (const a of board.nodes)
        for (const b of board.nodes) {
          const [tr, english] = [canConnect(board, a.id, b.id), canConnect(board, a.id, b.id, t)];
          expect(tr.ok).toBe(english.ok);
          if (tr.ok || english.ok) continue;
          expect(tr.reason.length, tr.reason).toBeLessThanOrEqual(220);
          expect(english.reason, english.reason).not.toMatch(/[çğışÇĞİŞ]/);
        }
    }
  });
});

describe("kurulum denetimi", () => {
  it("uygulaması, dengeleyicisi, veritabanı ya da önbelleği olmayan bölümlerde bunlar istenmez", () => {
    expect(errors(boardOf("supply-chain", { "secret-scan": 1 }))).toEqual([]);
    expect(errors(boardOf("telemetry", { collector: 1, influxdb: 1 }))).toEqual([]);
    expect(errors(boardOf("web-crawler", { frontier: 1, fetcher: 1, parser: 1, elasticsearch: 1, minio: 1 }))).toEqual([]);
    expect(errors(boardOf("ad-clicks", { collector: 1, clickhouse: 1 }))).toEqual([]);
  });
  it.each<[string, Build, string[], RegExp]>([
    ["telemetry", { collector: 1 }, [], /İstemciyi kapıdaki parçaya bağlayın/],
    ["telemetry", { collector: 1 }, ["client>collector-1"], /hiçbir veritabanına ulaşmıyor/],
    ["video", { haproxy: 1 }, ["client>haproxy-1"], /arkasında sunucu yok/],
    ["ticketing", { "waiting-room": 1 }, ["client>waiting-room-1"], /arkasında parça yok/],
    ["video", { node: 1 }, ["client>node-1"], /bir veritabanına bağlı değil/],
    ["video", { node: 1, mysql: 1, rabbitmq: 1 }, ["client>node-1", "node-1>mysql-1", "node-1>rabbitmq-1"], /kuyruğunu boşaltan parça yok/],
    ["order-events", { node: 1, kafka: 1, postgres: 1 }, ["client>node-1", "node-1>kafka-1", "kafka-1>postgres-1"], /Node\.js sunucu bir veritabanına bağlı değil/], // kuyruktan okunmaz
    ["ledger", { haproxy: 1, go: 2, postgres: 2 }, ["client>haproxy-1", "haproxy-1>go-1", "haproxy-1>go-2", "go-1>postgres-1", "go-2>postgres-2"], /arasında bölünmüş.*tek bir veritabanına/],
    ["monolith-split", { facade: 1, java: 1, "module-svc": 1, mysql: 1, postgres: 1 }, ["client>facade-1", "facade-1>java-1", "facade-1>module-svc-1", "java-1>mysql-1", "module-svc-1>postgres-1"], /aralarına .+ bağlayın/],
    ["monolith-split", { java: 1, "module-svc": 1, acl: 1, mysql: 1 }, ["client>module-svc-1", "module-svc-1>acl-1", "acl-1>java-1", "java-1>mysql-1", "module-svc-1>mysql-1"], /önlerinde yük dengeleyici yok/],
  ])("%s: %o, %o", (level, build, links, reason) => {
    const board = bare(level, build, links);
    expect(errors(board).join(" ")).toMatch(reason);
    expect(forecast(board, scenarioById(level).waves[0], baseMods())).toBeNull();
  });
  it("işçiye iş veren kuyruktan veritabanı istenmez", () => {
    const links = ["client>node-1", "node-1>mysql-1", "node-1>rabbitmq-1", "rabbitmq-1>worker-mail-1"];
    const board = bare("notification", { node: 1, mysql: 1, rabbitmq: 1, "worker-mail": 1 }, links);
    expect(analyze(board).issues).toEqual([]); // ne kuyruk ne işçi veritabanına bağlı
    expect(errors({ ...board, links: board.links.slice(0, 3) }).join(" ")).toMatch(/kuyruğunu boşaltan parça yok/);
    // Veritabanı isteyen sunucudur, kuyruk değil: bağlantı kesilince hata sunucuyu gösterir.
    const without = analyze({ ...board, links: board.links.filter((l) => l.to !== "mysql-1") }).issues.filter((i) => i.level === "error");
    expect(without.map((i) => i.nodes)).toEqual([["node-1"]]);
  });
  it("eşitleyici iki veritabanını birlikte tutar", () => {
    const links = ["client>facade-1", "facade-1>java-1", "facade-1>module-svc-1", "java-1>mysql-1", "module-svc-1>postgres-1"];
    const build: Build = { facade: 1, java: 1, "module-svc": 1, mysql: 1, postgres: 1, "cdc-sync": 1 };
    for (const sync of [["mysql-1>cdc-sync-1", "cdc-sync-1>postgres-1"], ["cdc-sync-1>mysql-1", "cdc-sync-1>postgres-1"]]) expect(errors(bare("monolith-split", build, [...links, ...sync]))).toEqual([]);
  });
  it("denetim parçası trafik iletmez: yalnız ona bağlı önbellek boşta sayılır", () => {
    const links = ["client>node-1", "node-1>postgres-1", "ansible-1>node-1", "ansible-1>redis-1"];
    expect(analyze(bare("office-portal", { node: 1, postgres: 1, ansible: 1, redis: 1 }, links)).idle).toEqual(["redis-1"]);
  });
  it("boşta kalan parça uyarı verir, dalgayı engellemez", () => {
    const board = bare("video", { node: 1, mysql: 1, minio: 1, cdn: 1 }, ["client>node-1", "node-1>mysql-1"]);
    const topo = analyze(board);
    expect([topo.valid, topo.idle]).toEqual([true, ["minio-1", "cdn-1"]]);
  });
});

describe("hazır parçalar", () => {
  it("oyun başında tahtada ve bağlıdır; bedavadır, satılınca para getirmez", () => {
    const r = start("release-day");
    expect(r.board.nodes.map((n) => n.kind)).toEqual(["client", "haproxy", "node", "node", "redis", "postgres"]);
    expect([analyze(r.board).issues, r.budget, r.spent]).toEqual([[], 65, 0]);
    const sold = go(r, { type: "remove", id: "node-1" });
    expect([refundFor(r, "node-1"), sold.budget, sold.spent, sold.board.level]).toEqual([0, 65, 0, "release-day"]);
    expect(go(sold, { type: "restart" }).board).toEqual(r.board);
  });
  it("hazır parçası olmayan bölüm boş tahtayla başlar", () => expect(start("video").board).toEqual(initialBoard("video")));
});

describe("fatura", () => {
  const cdn: Build = { ...VIDEO, cdn: 1, redis: 1, node: 4 };
  it("geçilen dalgadan sonra kesilir, harcamaya yazılır; son dalgada ve parça yokken kesilmez", () => {
    const at = (board: Board, waveIndex: number, dial: string) => ({ ...start("video"), board, waveIndex, dial, mods: { ...start("video").mods, dial } });
    const r = at(boardOf("video", cdn), 3, "hot");
    const next = go(r, { type: "test" });
    expect([next.phase, next.spent, next.budget, next.history[0].bill]).toEqual(["cards", 6, 210 + 60 - 6, 6]);
    expect(next.notice?.text).toMatch(/Ödül: \+\$60\. Fatura: −\$6\.$/);
    expect(go(at(boardOf("video", cdn), 3, "all"), { type: "test" }).spent).toBe(20); // fatura ayara göre değişebilir
    const last = go(at(boardOf("video", cdn), 4, "hot"), { type: "test" });
    expect([last.phase, last.spent, "bill" in last.history[0]]).toEqual(["won", 0, false]);
    expect(forecastOf("video", boardOf("video", VIDEO), 3)).not.toHaveProperty("bill");
  });
});

describe("ayar", () => {
  it("parçası tahtadayken değişir, modele ve tahmine geçer", () => {
    let r = start("video");
    expect([r.dial, r.mods.dial]).toEqual(["none", "none"]);
    expect(go(r, { type: "dial", option: "all" })).toBe(r); // CDN yok: kilitli
    r = { ...r, board: boardOf("video", { ...VIDEO, cdn: 1 }) };
    const all = go(r, { type: "dial", option: "all" });
    expect([all.dial, all.mods.dial, all.budget]).toEqual(["all", "all", r.budget]);
    expect(ahead(all, 2).loads["node-1"].util).toBeCloseTo(ahead(r, 2).loads["node-1"].util * 0.8, 10);
    expect(go(r, { type: "dial", option: "yok" })).toBe(r);
  });
});

describe("kartlar", () => {
  const board = boardOf("video", VIDEO);
  const general = (ids: CardId[]) => ids.filter((c) => c in CARDS);
  it("bölüm kartı genel kartların yanında bir yer alır; koşulu tutmayan ve alınmış olan sunulmaz", () => {
    const seen = new Set<CardId>();
    for (let seed = 1; seed <= 40; seed++) {
      const offer = cardOffer(board, [], 1, seed);
      expect([offer.length, general(offer).length, new Set(offer).size]).toEqual([3, 2, 3]);
      expect(cardOffer(board, [], 1, seed)).toEqual(offer);
      offer.forEach((c) => seen.add(c));
    }
    expect([seen.has("light"), seen.has("gift"), seen.has("edge")]).toEqual([true, true, false]); // CDN yok
    expect(eligibleCards(boardOf("video", { ...VIDEO, cdn: 1 }), ["light"])).toEqual(expect.arrayContaining(["edge", "gift"]));
    expect(eligibleCards(board, ["light", "gift"]).filter((c) => !(c in CARDS))).toEqual([]);
  });
  it("yalnız bölüme uyan genel kartlar sunulur", () => {
    const of = (level: string) => eligibleCards(boardOf(level, finalBuild(level, [])), []);
    expect(of("release-day")).toEqual(["funding", "freeServer", "appTune", "dbTune", "cacheWarm", "lbTune"]);
    expect(of("monolith-split")).toEqual(["funding", "appTune", "dbTune"]); // Node.js satılmıyor
    expect(eligibleCards(boardOf("supply-chain", { "secret-scan": 1, redis: 1 }), [])).toEqual(["funding"]);
    expect(eligibleCards(boardOf("telemetry", { collector: 1, influxdb: 1, redis: 1 }), [])).toEqual(["funding", "dbTune"]);
    expect(eligibleCards(boardOf("ledger", { haproxy: 1, go: 1, postgres: 1, redis: 1, "psp-adapter": 1 }), [])).toEqual(["funding", "appTune", "dbTune", "lbTune"]); // model önbelleği okumuyor
  });
  const offered = (card: CardId, b = board): Run => ({ ...start("video"), board: b, phase: "cards", offer: [card] });
  it("alınan kart modelde görünür ve bir kez alınır", () => {
    const r = go(offered("light"), { type: "pick", card: "light" });
    expect([r.phase, r.picked, r.mods.cards]).toEqual(["build", ["light"], ["light"]]);
    expect(ahead(r, 2).loads["node-1"].util).toBeCloseTo(ahead(offered("light"), 2).loads["node-1"].util / 2, 10);
    const again = { ...r, phase: "cards" as const, offer: ["light"] };
    expect(go(again, { type: "pick", card: "light" })).toBe(again);
  });
  it("hemen verilenler: para ve bedava parça", () => {
    const before = offered("gift");
    const r = go(before, { type: "pick", card: "gift" });
    expect([r.budget - before.budget, r.earned, r.spent]).toEqual([15, 15, 0]);
    const part = r.board.nodes.at(-1)!;
    expect([part.kind, part.paid, refundFor(r, part.id)]).toEqual(["encoder", 0, 0]);
    const both = go({ ...r, phase: "cards", offer: ["light"] }, { type: "pick", card: "light" });
    expect(both.mods.cards).toEqual(["gift", "light"]); // önceki kart da etkisini korur
  });
});

describe("dil değişimi", () => {
  it("bölümün ayarı, kartları, hazır parçaları ve geçmişi korunur", () => {
    let r: Run = { ...start("video"), board: boardOf("video", { ...VIDEO, cdn: 1 }) };
    r = go(r, { type: "dial", option: "hot" }, { type: "test" });
    expect(r.phase).toBe("question");
    r = go(go({ ...go(r, { type: "continue" }), offer: ["light"] }, { type: "pick", card: "light" }), { type: "dial", option: "all" }, { type: "test" });
    const moved = reduceRun(newRun(1), { type: "restore", run: JSON.parse(JSON.stringify(r)) }, makeT(en));
    expect(moved.history.map((h) => [h.latencyMs, h.bottleneck.util, h.bill])).toEqual(r.history.map((h) => [h.latencyMs, h.bottleneck.util, h.bill]));
    expect([moved.dial, moved.mods, moved.board, moved.picked]).toEqual([r.dial, r.mods, r.board, r.picked]);
    expect(moved.history[0].loads["encoder-1"].unit).toBe("jobs/s");
  });
  it("bölümün eski haliyle başlamış koşu taşınmaz", () => {
    const run = start("video");
    const old = { ...run, board: { nodes: run.board.nodes, links: [] } };
    const now = newRun(1);
    expect(reduceRun(now, { type: "restore", run: old })).toBe(now);
  });
});

it("tohum yalnız tepe hızını oynatır: sonuç tahminin ±%2 çevresindedir", () => {
  const board = boardOf("video", VIDEO);
  const exact = forecastOf("video", board, 2).peakRate;
  for (const seed of [1, 2, 3]) expect(Math.abs(simulateOf("video", board, 2, seed).peakRate / exact - 1)).toBeLessThan(0.021);
});

it("parçaların sayıları katalog belgesiyle aynı; belgede olmayan özellik oyunda da yok", () => {
  const doc = fs.readFileSync(path.join(__dirname, "../docs/arena/catalog.md"), "utf8");
  const rows = [...doc.matchAll(/^\| [^|]+ \| `([a-z0-9-]+)` \| \$(\d+) \| ([^|]+) \|/gm)];
  expect(rows).toHaveLength(Object.keys(SPECS).length - 1); // istemci dışında hepsi
  for (const [, kind, cost, text] of rows) {
    const s = SPECS[kind as ComponentKind];
    const pair = /^(\d+) (?:reads|queries)\/s · (\d+) /.exec(text);
    const one = pair ? null : /^(\d+) /.exec(text);
    const ms = /(\d+) ms\b/.exec(text);
    const num = (m: RegExpExecArray | null, i = 1) => (m ? Number(m[i]) : undefined);
    expect({ kind, cost: s.cost, capacity: s.capacity, read: kind === "replica" ? undefined : s.readCapacity, write: s.writeCapacity || undefined, ms: ms ? s.baseMs : undefined, bots: s.botFilter && Math.round(s.botFilter * 100), gc: !!s.gc }).toEqual({
      kind, cost: Number(cost), capacity: num(one), read: num(pair), write: num(pair, 2), ms: num(ms), bots: num(/bots −(\d+)%/.exec(text)), gc: / GC\b/.test(text),
    });
  }
});
