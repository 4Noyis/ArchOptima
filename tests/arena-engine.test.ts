/** Yük modeli olan bölümlerin ortak motoru: kurallar, bağlantılar, arızalar, fatura, ayar, kartlar ve hazır parçalar. Bölümlerin sayıları tests/arena altında sınanır. */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { makeT, tTr } from "../src/i18n/core";
import { en } from "../src/i18n/en";
import { analyze, canConnect, initialBoard, label, type Board } from "../src/lib/game/board";
import { CARDS, cardOffer, eligibleCards, type CardId } from "../src/lib/game/cards";
import { SPECS, type ComponentKind } from "../src/lib/game/components";
import { EVENTS } from "../src/lib/game/events";
import { LEVELS } from "../src/lib/game/levels";
import { simulateLevel } from "../src/lib/game/levels/engine";
import type { Build, LevelCard, LevelDef } from "../src/lib/game/levels/types";
import { newRun, reduceRun, refundFor, scenarioOf, type Action, type Run } from "../src/lib/game/run";
import { scenarioById } from "../src/lib/game/scenario";
import { baseMods, forecast, outlookOf, simulate } from "../src/lib/game/simulation";
import { boardOf, cardDoes, designOf, expectFeeds, expectWorksWith, finalBuild, forecastOf, playRun, simulateOf } from "./arena/kit";

/**
 * Gerçek bölümler; yalnız kuralı sınanan birkaçı değişir. Ortak bağlantı kurallarını sınayan bölümler kendi izinleri olmadan oynanır (plain),
 * video ise ayarın, kartın, faturanın ve kuralın her türünü taşıyan küçük bir örnektir.
 */
vi.mock("../src/lib/game/levels", async (original) => {
  const real = await original<{ LEVELS: Record<string, LevelDef> }>();
  const levels = real.LEVELS;
  const card = (id: string, more: Partial<LevelCard> = {}): LevelCard => ({ id, icon: "•", category: "Kapasite", title: id, benefit: "", tradeoff: "", prerequisite: "", ...more });
  /** Bölümün kendi bağlantı izinleri, bağımlılıkları ve kartları olmadan: yalnız ortak kurallar kalır. */
  const plain = (id: string): LevelDef => ({ ...levels[id], wires: undefined, worksWith: undefined, feeds: undefined, cards: [] });
  const { data } = levels.video;
  const video: LevelDef = {
    ...plain("video"),
    rules: [1, 2, 3].map((n) => ({ why: `Kural ${n} sağlanmadı.`, hint: `Kural ${n}`, damage: "lost" as const })),
    wires: [["client", "minio"]],
    dial: { on: "cdn", title: "CDN'e ne gider?", initial: "none", options: [{ id: "none", label: "Hiçbiri", effect: "" }, { id: "hot", label: "Popüler", effect: "" }, { id: "all", label: "Hepsi", effect: "" }] },
    cards: [card("light"), card("edge", { needs: ["cdn"] }), card("gift", { grant: { budget: 15, part: "encoder" } })],
    data: {
      ...data,
      // Kuralın üç türü: her dalgada, yalnız 1. dalgada, yalnız 3. dalgada. Bölümün kendi kuralları değişebilir.
      rules: [
        { wave: 0, ok: (s) => s.n("minio") > 0 && s.n("stream-origin") > 0 },
        { wave: 1, ok: (s) => s.n("encoder") > 0 && s.n("rabbitmq") > 0 },
        { wave: 3, ok: (s) => s.n("encoder") >= 2 },
      ],
      bill: { kind: "cdn", perWave: (s) => (s.dial === "all" ? 20 : s.dial === "hot" ? 6 : 0) },
      model: (s) => {
        const m = data.model(s);
        return { ...m, app: m.app! * (s.card("light") ? 0.5 : 1) * (s.dial === "all" ? 0.8 : 1) };
      },
    },
  };
  /** Yalnız belli bir parçaya bağlıyken çalışanlar: bölümlerin yazacağı biçimde. */
  const works = (id: string, worksWith: LevelDef["worksWith"]) => ({ [id]: { ...levels[id], worksWith } });
  const gates = ["client", "secret-scan", "sast", "isolated-runner", "sca", "image-scan", "signer", "admission"] as const;
  return {
    ...real,
    LEVELS: {
      ...levels, video,
      "photo-meta": plain("photo-meta"), "file-sync": plain("file-sync"), autocomplete: plain("autocomplete"),
      ...works("notification", { "worker-push": ["rabbitmq"], "worker-mail": ["rabbitmq"], dlq: ["rabbitmq"] }),
      "office-portal": { ...levels["office-portal"], worksWith: { keepalived: ["haproxy"] }, cards: [card("spare", { grant: { server: true } })] },
      "message-archive": { ...levels["message-archive"], feeds: { "data-service": ["scylla"] } },
      "public-api": { ...levels["public-api"], wires: [["kong", "redis"], ["kong", "etcd"]], worksWith: { redis: ["kong"], etcd: ["kong"] } },
      ...works("supply-chain", Object.fromEntries(gates.slice(1).map((g, i) => [g, gates.slice(0, i + 1)]))),
    },
  };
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
    expect(one.why).toMatch(/taşıyabileceğinden fazla yük aldı \(%1\d\d\)/);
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
    expect(at(0).loads["postgres-1"].note).toMatch(/\/ 55,3 /); // 65 · 0,85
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
    const f = forecastOf("message-archive", board, 3, { dial: "w2r2" }); // okuma iki kopyaya gider
    expect(f.down).toEqual(["scylla-1"]);
    expect(f.loads["scylla-2"].util).toBeCloseTo((39.6 / 35 + 59.4 / 70) / 3, 10);
    expect(forecastOf("message-archive", board, 3, { dial: "w2r2", dbRead: 15, dbWrite: 8 }).loads["scylla-2"].util).toBeCloseTo(39.6 / 120 + 59.4 / 218, 10);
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

describe("yedeği devralan arıza yalnız gösterilir", () => {
  const cases: [string, number, string, string][] = [["office-portal", 4, "haproxy-1", "haproxy-2"], ["office-portal", 5, "postgres-1", "standby-1"], ["leaderboard", 4, "zset-1", "zset-replica-1"], ["ledger", 5, "postgres-1", "standby-1"], ["global-launch", 6, "postgres-1", "x-repl-1"]];
  const boardAt = (id: string, wave: number) => boardOf(id, finalBuild(id, designOf(id).run.slice(0, wave)));
  /** Aynı dalga, gösterim alanı olmadan: motorun hesabı. */
  const plain = (id: string, board: Board, wave: number) => {
    const { struck, ...rest } = scenarioById(id).waves[wave - 1];
    expect(struck, id).toBeDefined();
    return forecast(board, rest, { ...baseMods(LEVELS[id].data.cacheHit), edgeShare: LEVELS[id].data.edgeShare, cards: [] }, scenarioById(id).latencyGoalMs)!;
  };
  it.each(cases)("%s %i. dalga: %s arızalı görünür, işini %s yapar; sonuç aynı kalır", (id, wave, hit, spare) => {
    const board = boardAt(id, wave);
    const [now, before] = [forecastOf(id, board, wave), plain(id, board, wave)];
    expect([now.latencyMs, now.errors, now.served, now.survived, now.broken, now.bottleneck.util]).toEqual([before.latencyMs, before.errors, before.served, before.survived, before.broken, before.bottleneck.util]);
    expect(now.down).toEqual([hit]);
    expect(now.loads[hit]).toMatchObject({ load: 0, down: true });
    expect(now.loads[spare].note).toMatch(/arızalı, işini bu parça yapıyor/);
    expect(now.loads[spare].util).toBeCloseTo(before.loads[hit].util + (hit.startsWith("haproxy") ? before.loads[spare].util : 0), 10);
    expect(now.bottleneck.id).toBe(before.bottleneck.id === hit ? spare : before.bottleneck.id);
    expect(plain(id, board, wave).down).toEqual([]);
  });
  it("yedek yoksa parça yine arızalı görünür ve kimse onun işini yapıyor sayılmaz", () => {
    const board = boardAt("ledger", 5);
    const alone = { ...board, links: board.links.filter((l) => l.to !== "standby-1") };
    const f = forecastOf("ledger", alone, 5);
    expect([f.down, f.survived, f.loads["postgres-1"].down]).toEqual([["postgres-1"], false, true]);
    expect(Object.values(f.loads).filter((l) => /işini bu parça/.test(l.note))).toEqual([]);
  });
  it("kural tutmuyorsa yedek işi devralmış görünmez: keepalived yoksa ikinci HAProxy boş durur", () => {
    const board = boardAt("office-portal", 4);
    const f = forecastOf("office-portal", { ...board, nodes: board.nodes.filter((n) => n.kind !== "keepalived"), links: board.links.filter((l) => !/keepalived/.test(l.from + l.to)) }, 4);
    expect([f.survived, f.broken, f.down]).toEqual([false, [1], ["haproxy-1"]]);
    expect(Object.values(f.loads).filter((l) => /işini bu parça/.test(l.note))).toEqual([]);
  });
  it.each([["public-api", 4, "redis-1"], ["order-events", 2, "kafka-1"]] as const)("%s %i. dalga: %s yeniden başlar, yerine geçen yok; sonuç aynı kalır", (id, wave, hit) => {
    const board = boardAt(id, wave);
    const [now, before] = [forecastOf(id, board, wave), plain(id, board, wave)];
    const { loads, down, ...rest } = now;
    expect([down, loads[hit]]).toEqual([[hit], expect.objectContaining({ load: 0, down: true })]);
    expect({ ...rest, down: [], loads: { ...loads, [hit]: before.loads[hit] } }).toEqual(before);
    expect(now.survived).toBe(true);
  });
  it("metni bir parçanın çalışmadığını söyleyen olayda tahtada arızalı parça vardır", () => {
    // Ödeme sağlayıcısı ve kargo servisi tahtada durmaz.
    const outside = ["pspOutage", "serviceDown"];
    const silent: string[] = [];
    for (const { id, data } of Object.values(LEVELS))
      data.waves.forEach((w, i) => {
        if (!/dalga boyunca (?:kapalı|çalışmaz|çöker|yanıt vermez)|kapatılır|biri çöker|ulaşamaz|yeniden başlıyor/.test(EVENTS[w.event].effect) || outside.includes(w.event)) return;
        if (!forecastOf(id, boardOf(id, finalBuild(id, designOf(id).run)), i + 1).down.length) silent.push(`${id} ${i + 1} ${w.event}`);
      });
    expect(silent).toEqual([]);
  });
});

describe("yalnız belli bir parçaya bağlıyken çalışanlar (worksWith)", () => {
  const issuesOf = (b: Board, id: string, t = tTr) => analyze(b, t).issues.filter((i) => i.nodes.includes(id)).map((i) => [i.level, i.text]);
  it("sınama takımı üç örnek bölümde de alanı doğrular; alanı olmayan bölümde bir şey istemez", () => {
    for (const id of ["notification", "office-portal", "supply-chain", "video"]) expectWorksWith(LEVELS[id]);
    expect(() => expectWorksWith({ ...LEVELS.notification, worksWith: { dlq: ["minio"] } })).toThrow();
  });
  it("örnek kurulumlar koşulu sağlar", () => {
    for (const id of ["notification", "office-portal", "supply-chain"]) expect([id, playRun(id, designOf(id).run).at(-1)!.run.phase]).toEqual([id, "won"]);
  });
  it("yalnız veritabanına asılı işçi boşta kalır: kural bozulur, ne bağlanacağı söylenir", () => {
    const links = ["client>node-1", "node-1>mysql-1", "node-1>rabbitmq-1", "rabbitmq-1>worker-mail-1", "mysql-1>worker-push-1", "node-1>dlq-1"];
    const build: Build = { node: 1, mysql: 1, rabbitmq: 1, "worker-mail": 1, "worker-push": 1, dlq: 1 };
    const board = bare("notification", build, links);
    expect(analyze(board).idle).toEqual(["worker-push-1", "dlq-1"]);
    expect(issuesOf(board, "worker-push-1")).toEqual([["warn", "Push işçisi işe yaramıyor: ona RabbitMQ parçasından bağlantı çizin."]]);
    expect(issuesOf(board, "dlq-1", makeT(en))).toEqual([["warn", "Dead-letter queue does nothing yet: draw a connection to it from RabbitMQ."]]);
    expect(forecastOf("notification", board, 3).broken).toEqual([0, 2]);
    const fixed = bare("notification", build, [...links, "rabbitmq-1>worker-push-1", "rabbitmq-1>dlq-1"]);
    expect([analyze(fixed).issues, forecastOf("notification", fixed, 3).broken]).toEqual([[], []]);
  });
  it("yardımcıda yönün önemi yok; başka parçaya bağlı keepalived çalışmaz", () => {
    const build: Build = { haproxy: 2, node: 1, redis: 1, postgres: 1, keepalived: 1 };
    const path = ["client>haproxy-1", "client>haproxy-2", "haproxy-1>node-1", "haproxy-2>node-1", "node-1>postgres-1", "node-1>redis-1"];
    const wrong = bare("office-portal", build, [...path, "keepalived-1>redis-1"]);
    expect(analyze(wrong).idle).toEqual(["keepalived-1"]);
    expect(issuesOf(wrong, "keepalived-1")).toEqual([["warn", "keepalived işe yaramıyor: onu HAProxy parçasına bağlayın."]]);
    expect(forecastOf("office-portal", wrong, 4).broken).toEqual([1]);
    expect(analyze(bare("office-portal", build, [...path, "keepalived-1>haproxy-1"])).issues).toEqual([]);
  });
  it("denetim kapıları sıraya uyar: imzadan sonra gelen kod taraması ve arkasındakiler sayılmaz", () => {
    const build: Build = { "secret-scan": 1, sast: 1, signer: 1, admission: 1 };
    const right = bare("supply-chain", build, ["client>secret-scan-1", "secret-scan-1>sast-1", "sast-1>signer-1", "signer-1>admission-1"]);
    expect(analyze(right).issues).toEqual([]);
    const wrong = bare("supply-chain", build, ["client>secret-scan-1", "secret-scan-1>signer-1", "signer-1>sast-1", "sast-1>admission-1"]);
    expect(analyze(wrong).idle).toEqual(["sast-1", "admission-1"]);
    expect(issuesOf(wrong, "sast-1")[0][1]).toMatch(/işe yaramıyor: ona Sır tarayıcı parçasından bağlantı çizin/);
  });
});

it("hazır dizilen tahtada bölümün kendi açtığı bağlantılar da vardır (wires)", () => {
  const has = (from: string, to: string) => boardOf("public-api", { kong: 1, go: 1, redis: 1, postgres: 1 }).links.some((l) => l.from === from && l.to === to);
  const { wires } = LEVELS["public-api"];
  try {
    LEVELS["public-api"].wires = undefined;
    expect(has("kong-1", "redis-1")).toBe(false);
    LEVELS["public-api"].wires = [["kong", "redis"]];
    expect([has("kong-1", "redis-1"), has("go-1", "redis-1")]).toEqual([true, true]);
  } finally {
    LEVELS["public-api"].wires = wires;
  }
});

describe("yalnız işini belli bir parçaya verebilirken çalışanlar (feeds)", () => {
  /** Alanı bölüme geçici olarak yazar. */
  const feeding = (id: string, feeds: LevelDef["feeds"], play: () => void) => {
    const { feeds: before } = LEVELS[id];
    LEVELS[id].feeds = feeds;
    try {
      play();
    } finally {
      LEVELS[id].feeds = before;
    }
  };
  const issuesOf = (b: Board, id: string, t = tTr) => analyze(b, t).issues.filter((i) => i.nodes.includes(id)).map((i) => [i.level, i.text]);
  const messages: LevelDef["feeds"] = { rabbitmq: ["worker-push", "worker-mail"] };
  const samples: LevelDef["feeds"] = { collector: ["kafka", "influxdb"], kafka: ["influxdb"] };

  it("sınama takımı alanı doğrular; bölümde olmayan parçayı kabul etmez", () => {
    feeding("notification", messages, () => expectFeeds(LEVELS.notification));
    feeding("telemetry", samples, () => expectFeeds(LEVELS.telemetry));
    feeding("notification", { rabbitmq: ["order-worker"] }, () => expect(() => expectFeeds(LEVELS.notification)).toThrow());
  });
  it("yalnız veritabanına boşalan ikinci kuyruk kurulumu durdurur, ne bağlanacağı söylenir", () => {
    const build: Build = { node: 1, mysql: 1, rabbitmq: 2, "worker-mail": 1, "worker-push": 1 };
    const links = ["client>node-1", "node-1>mysql-1", "node-1>rabbitmq-1", "node-1>rabbitmq-2", "rabbitmq-1>worker-mail-1", "rabbitmq-1>worker-push-1"];
    const dummy = bare("notification", build, [...links, "rabbitmq-2>mysql-1"]);
    feeding("notification", undefined, () => expect(analyze(dummy).valid).toBe(true));
    feeding("notification", messages, () => {
      expect(analyze(dummy).valid).toBe(false);
      expect(issuesOf(dummy, "rabbitmq-2")).toEqual([["error", "RabbitMQ #2 işe yaramıyor: ondan Push işçisi ya da E-posta işçisi parçasına bağlantı çizin."]]);
      expect(issuesOf(dummy, "rabbitmq-2", makeT(en))).toEqual([["error", "RabbitMQ #2 does nothing yet: draw a connection from it to Push worker or Mail worker."]]);
      expect(issuesOf(bare("notification", build, links), "rabbitmq-2")[0][1]).toMatch(/kuyruğunu boşaltan parça yok/);
      expect(analyze(bare("notification", build, [...links, "rabbitmq-2>worker-push-1"])).issues).toEqual([]);
    });
  });
  it("trafiğin önündeki CDN işini veremiyorsa hata onun eksik bağlantısını söyler, arkasındaki sunucuların yokluğunu değil", () => {
    const build: Build = { cdn: 1, haproxy: 1, node: 1, minio: 1, mysql: 1 };
    const path = ["client>cdn-1", "cdn-1>haproxy-1", "haproxy-1>node-1", "node-1>mysql-1"];
    const all = (links: string[], t = tTr) => analyze(bare("video", build, links), t).issues.filter((i) => i.level === "error").map((i) => [i.nodes, i.text]);
    feeding("video", { cdn: ["minio"] }, () => {
      const lost = bare("video", build, path);
      expect(all(path)).toEqual([[["cdn-1"], "Cloudflare CDN işe yaramıyor: ondan MinIO nesne deposu parçasına bağlantı çizin."]]);
      expect(all(path, makeT(en))).toEqual([[["cdn-1"], "Cloudflare CDN does nothing yet: draw a connection from it to MinIO object storage."]]);
      expect(analyze(lost).idle).toEqual(["minio-1"]); // sunucular boşta görünmez
      expect(all([...path, "cdn-1>minio-1"])).toEqual([]);
      // Arkası bütünüyle boşsa ya da sunucu gerçekten yoksa hata bunu söyler.
      expect(all(["client>cdn-1"])).toEqual([[["cdn-1"], expect.stringMatching(/arkasında parça yok/)]]);
      expect(all(["client>cdn-1", "cdn-1>minio-1"])).toEqual([[["cdn-1"], expect.stringMatching(/uygulama sunucusu yok/)]]);
    });
    // Kopukluk bir sonraki parçadaysa o söylenir, bir kez.
    feeding("video", { cdn: ["stream-origin"], "stream-origin": ["minio"] }, () => {
      const chain = bare("video", { ...build, "stream-origin": 1 }, [...path, "cdn-1>stream-origin-1"]);
      expect(analyze(chain).issues.filter((i) => i.nodes.includes("cdn-1"))).toEqual([{ level: "error", text: "Yayın sunucusu işe yaramıyor: ondan MinIO nesne deposu parçasına bağlantı çizin.", nodes: ["cdn-1", "stream-origin-1"] }]);
    });
    feeding("video", undefined, () => expect(all(path)).toEqual([]));
  });
  it("kuyruğa yazan servisler onu dinler de; ama kuyruğun tek yazarı kendi kendine konuşur", () => {
    const build: Build = { envoy: 1, go: 1, "ws-gateway": 2, nats: 1, cassandra: 1 };
    const path = ["client>envoy-1", "envoy-1>go-1", "envoy-1>ws-gateway-1", "envoy-1>ws-gateway-2", "go-1>cassandra-1", "nats-1>cassandra-1"];
    feeding("chat", { nats: ["ws-gateway"] }, () => {
      const both = bare("chat", build, [...path, "ws-gateway-1>nats-1", "ws-gateway-2>nats-1"]);
      expect(analyze(both).issues).toEqual([]);
      const alone = bare("chat", build, [...path, "ws-gateway-1>nats-1"]);
      expect(issuesOf(alone, "nats-1")).toEqual([["error", "NATS işe yaramıyor: ondan WebSocket ağ geçidi parçasına bağlantı çizin."]]);
      expect(analyze(bare("chat", build, [...path, "ws-gateway-1>nats-1", "nats-1>ws-gateway-2"])).issues).toEqual([]);
    });
  });
  it("tahtada uygun parça yoksa önerilenler arasında tuzak bulunmaz", () => {
    expect(LEVELS.telemetry.data.traps).toContain("postgres");
    const board = bare("telemetry", { collector: 1 }, ["client>collector-1"]);
    feeding("telemetry", { collector: ["influxdb", "postgres"] }, () => expect(issuesOf(board, "collector-1")).toEqual([["warn", "Metrik toplayıcı işe yaramıyor: ondan InfluxDB parçasına bağlantı çizin."]]));
  });
  it("zincirin ilerisi kopuksa var olan bağlantı istenmez: kopan yer bir kez söylenir, bekleyen parçaların hepsinde görünür", () => {
    const build: Build = { collector: 1, kafka: 1, influxdb: 1, downsampler: 1 };
    const board = bare("telemetry", build, ["client>collector-1", "collector-1>kafka-1", "kafka-1>downsampler-1", "downsampler-1>influxdb-1"]);
    feeding("telemetry", samples, () => {
      const said = analyze(board).issues.filter((i) => i.nodes.includes("collector-1") || i.nodes.includes("kafka-1"));
      expect(said.map((i) => i.text)).toEqual(["Apache Kafka işe yaramıyor: ondan InfluxDB parçasına bağlantı çizin."]);
      expect([...said[0].nodes].sort()).toEqual(["collector-1", "kafka-1"]);
    });
  });
  it("arkası boş kuyruk için de bölümün istediği parçalar önerilir", () => {
    const board = bare("telemetry", { collector: 1, kafka: 1, influxdb: 1, downsampler: 1 }, ["client>collector-1", "collector-1>influxdb-1", "collector-1>kafka-1"]);
    feeding("telemetry", samples, () => expect(issuesOf(board, "kafka-1")).toEqual([["error", "Apache Kafka kuyruğunu boşaltan parça yok: mesajlar birikir, kimse işlemez. Arkasına şunlardan birini bağlayın: InfluxDB."]]));
  });
  it("hiçbir yere yazmayan toplayıcı boşta kalır; işini, kendisi de veremeyen bir parçaya vermek yetmez", () => {
    feeding("telemetry", samples, () => {
      const two: Build = { collector: 2, influxdb: 1 };
      const path = ["client>collector-1", "client>collector-2", "collector-1>influxdb-1"];
      const lazy = bare("telemetry", two, path);
      expect(analyze(lazy).idle).toEqual(["collector-2"]);
      expect(issuesOf(lazy, "collector-2")).toEqual([["warn", "Metrik toplayıcı #2 işe yaramıyor: ondan InfluxDB parçasına bağlantı çizin."]]);
      expect(analyze(bare("telemetry", two, [...path, "collector-2>influxdb-1"])).issues).toEqual([]);

      const chain: Build = { collector: 1, kafka: 1, influxdb: 1, downsampler: 1 };
      const links = ["client>collector-1", "collector-1>kafka-1", "kafka-1>downsampler-1", "downsampler-1>influxdb-1"];
      expect(analyze(bare("telemetry", chain, links)).idle).toContain("collector-1");
      expect(analyze(bare("telemetry", chain, [...links, "kafka-1>influxdb-1"])).idle).toEqual([]);
    });
  });
});

describe("yan yana duran parçalar aynı bağlantıları ister", () => {
  /** Eksik bağlantı iletileri: "parça → hedef" biçiminde. */
  const gaps = (b: Board, t = tTr) => analyze(b, t).issues.filter((i) => i.level === "error").flatMap((i) => i.text.match(/(?:kalır|dağıtamaz)\. (.+ → .+) bağlantısını da çizin\.$/)?.[1] ?? []);
  const APPS3 = ["client>nginx-1", "nginx-1>node-1", "nginx-1>node-2", "nginx-1>node-3", "node-1>postgres-1", "node-2>postgres-1", "node-3>postgres-1"];

  it("üç sunucudan yalnız birine bağlı MinIO dalgayı durdurur; ileti parçayı ve eksik bağlantıyı söyler", () => {
    const build: Build = { nginx: 1, node: 3, postgres: 1, minio: 1 };
    const one = bare("pastebin", build, [...APPS3, "node-1>minio-1"]);
    expect(analyze(one).valid).toBe(false);
    expect(gaps(one)).toEqual(["Node.js sunucu #2 → MinIO", "Node.js sunucu #3 → MinIO"].map((x) => x.replace("MinIO", label(one, "minio-1", tTr))));
    const say = analyze(one).issues.find((i) => i.nodes.includes("node-2"))!;
    expect([say.level, say.text]).toEqual(["error", `Node.js sunucu #2, işini Node.js sunucu #1 ile bölüşüyor ama ${label(one, "minio-1", tTr)} parçasına bağlı değil: ona düşen iş yarım kalır. Node.js sunucu #2 → ${label(one, "minio-1", tTr)} bağlantısını da çizin.`]);
    const t = makeT(en);
    expect(analyze(one, t).issues.find((i) => i.nodes.includes("node-2"))!.text).toMatch(/^Node\.js server #2 shares its work with Node\.js server #1 but is not connected to .+ Draw Node\.js server #2 → .+ as well\.$/);
    expect(gaps(bare("pastebin", build, [...APPS3, "node-1>minio-1", "node-2>minio-1", "node-3>minio-1"]))).toEqual([]);
    // Hiçbiri bağlı değilse bölüşülen bir iş de yoktur: parça yalnız boşta kalır.
    expect(gaps(bare("pastebin", build, APPS3))).toEqual([]);
  });
  it("yük dengeleyici arkasındaki takımın her üyesine ulaşır", () => {
    const build: Build = { haproxy: 2, node: 2, postgres: 1 };
    const links = ["client>haproxy-1", "client>haproxy-2", "haproxy-1>node-1", "haproxy-1>node-2", "haproxy-2>node-1", "node-1>postgres-1", "node-2>postgres-1"];
    const b = bare("office-portal", build, links);
    expect(gaps(b)).toEqual(["HAProxy #2 → Node.js sunucu #2"]);
    expect(analyze(b, makeT(en)).issues.find((i) => i.nodes.includes("haproxy-2"))!.text).toContain("it cannot spread the requests over everything behind it");
    expect(gaps(bare("office-portal", build, [...links, "haproxy-2>node-2"]))).toEqual([]);
  });
  it("ikinci Kong da sayaçlar için aynı Redis'e bağlanır; sunucuların önbelleği yalnız uyarıdır", () => {
    const build: Build = { nginx: 1, kong: 2, go: 1, postgres: 1, redis: 1 };
    const links = ["client>nginx-1", "nginx-1>kong-1", "nginx-1>kong-2", "kong-1>go-1", "kong-2>go-1", "go-1>postgres-1", "kong-1>redis-1"];
    expect(gaps(bare("public-api", build, links))).toEqual(["Kong #2 → Redis"]);
    expect(gaps(bare("public-api", build, [...links, "kong-2>redis-1"]))).toEqual([]);
    const cache = bare("pastebin", { nginx: 1, node: 3, postgres: 1, redis: 1 }, [...APPS3, "node-1>redis-1"]);
    expect([gaps(cache), analyze(cache).valid]).toEqual([[], true]);
  });
  it("dinlemek de bağlantıdır, ayrı işlerin kuyrukları da bağlantı istemez", () => {
    // Bir ağ geçidi yayınlar, ötekiler dinler: hepsi NATS'a bağlıdır.
    const chat: Build = { envoy: 1, "ws-gateway": 3, node: 1, cassandra: 1, nats: 1 };
    const room = ["client>envoy-1", ...[1, 2, 3].flatMap((i) => [`envoy-1>ws-gateway-${i}`, `ws-gateway-${i}>node-1`]), "node-1>cassandra-1", "ws-gateway-1>nats-1", "nats-1>ws-gateway-2"];
    expect(gaps(bare("chat", chat, [...room, "nats-1>ws-gateway-3"]))).toEqual([]);
    expect(gaps(bare("chat", chat, room)).length).toBe(1);
    // Sunucu yayınlar, geçitlerden yalnız biri dinler: ötekiler için NATS'tan gelen bağlantı istenir.
    const heard = [...room.filter((l) => !l.includes("nats")), "node-1>nats-1", "nats-1>ws-gateway-1"];
    expect(gaps(bare("chat", chat, heard))).toEqual(["NATS → WebSocket ağ geçidi #2", "NATS → WebSocket ağ geçidi #3"]);
    expect(gaps(bare("chat", chat, [...heard, "nats-1>ws-gateway-2", "nats-1>ws-gateway-3"]))).toEqual([]);
    // E-postaların kuyruğu ile bildirimlerin kuyruğu yan yana durur; her birinin işçisi başkadır.
    const mail = bare("notification", { node: 1, mysql: 1, rabbitmq: 2, "worker-push": 1, "worker-mail": 1 }, ["client>node-1", "node-1>mysql-1", "node-1>rabbitmq-1", "node-1>rabbitmq-2", "rabbitmq-1>worker-push-1", "rabbitmq-2>worker-mail-1"]);
    expect(gaps(mail)).toEqual([]);
  });
  it("tuzak parça için bağlantı istenmez, tuzak sunucu ise yük dengeleyiciden ayrı tutulamaz", () => {
    const loose = Object.values(LEVELS).flatMap((level) => level.data.traps.map((k) => [level, k] as const));
    expect(loose.length).toBeGreaterThan(20);
    for (const [level, trap] of loose) {
      const run = finalBuild(level.id, designOf(level.id).run);
      const full = boardOf(level.id, { ...run, [trap]: 1 });
      // Tuzağın bütün bağlantılarından yalnız ilki kalırsa iletilerin hiçbiri tuzağı hedef göstermez.
      const [first] = full.links.filter((l) => l.to === `${trap}-1`);
      if (!first || SPECS[trap].role === "app") continue;
      const b = { ...full, links: full.links.filter((l) => l.to !== `${trap}-1` || l === first) };
      expect(gaps(b).filter((x) => x.endsWith(`→ ${label(b, `${trap}-1`, tTr)}`)), `${level.id}: ${trap}`).toEqual([]);
    }
    expect(LEVELS["public-api"].data.traps).toContain("java");
    const two = ["client>nginx-1", "nginx-1>java-1", "nginx-1>java-2", "client>nginx-2", "nginx-2>java-1", "java-1>postgres-1", "java-2>postgres-1"];
    expect(gaps(bare("public-api", { nginx: 2, java: 2, postgres: 1 }, two))).toEqual(["Nginx #2 → Java (Spring Boot) #2"]);
  });
  it("26 bölümün örnek koşusunda hiçbir dalgada bağlantı istenmez", () => {
    for (const { id, data } of Object.values(LEVELS)) {
      const total: Build = { ...data.prebuilt };
      for (const step of designOf(id).run) {
        for (const [k, n] of Object.entries(step)) total[k as ComponentKind] = (total[k as ComponentKind] ?? 0) + n;
        expect(gaps(boardOf(id, total)), id).toEqual([]);
      }
    }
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
    ["video", { minio: 1, node: 1 }, "minio-1", "node-1", /bağlantı çıkabilir: Video kodlayıcı\.$/],
    ["video", { rabbitmq: 1, node: 1 }, "rabbitmq-1", "node-1", /mesajları okumaz\. Mesajları şunlar alabilir: Video kodlayıcı\.$/],
    ["video", { encoder: 1, node: 1 }, "encoder-1", "node-1", /isteğin arkasında çalışır/],
    // Dosyanın sunuculara uğramadan gittiği bölümler: ileti bunu yanlışlamaz, tahtada ne bağlanacağını söyler.
    ["photo-meta", { minio: 1 }, "client", "minio-1", /doğrudan gidebilir, ama izni sunucudan alınır.*Yükleme izni servisi/],
    ["photo-meta", { minio: 1, cdn: 1 }, "cdn-1", "minio-1", /doğrudan gidip gelir, sunuculara uğramaz/],
    ["video", { "stream-origin": 1 }, "client", "stream-origin-1", /doğrudan gidip gelir, sunuculara uğramaz/],
    ["file-sync", { "block-server": 1 }, "client", "block-server-1", /doğrudan gidip gelir, sunuculara uğramaz/],
    ["file-sync", { minio: 1 }, "client", "minio-1", /Blok sunucusu üzerinden yazılır/],
    ["pastebin", { minio: 1 }, "client", "minio-1", /yetki denetimi atlanır/],
    // Yedekler sorgu yanıtlamaz; okuma replikası yanıtlar.
    ["office-portal", { standby: 1, postgres: 1 }, "standby-1", "postgres-1", /kopyaladığı parçayı izler/],
    ["leaderboard", { "zset-replica": 1, zset: 1 }, "zset-replica-1", "zset-1", /kopyaladığı parçayı izler/],
    ["global-launch", { "x-repl": 1, postgres: 1 }, "x-repl-1", "postgres-1", /kopyaladığı parçayı izler/],
    ["office-portal", { replica: 1, postgres: 1 }, "replica-1", "postgres-1", /sorguları yanıtlar/],
    ["supply-chain", { "secret-scan": 1, redis: 1, sast: 1 }, "redis-1", "sast-1", /sorguları yanıtlar/],
    ["pastebin", { postgres: 1, replica: 3 }, "postgres-1", "replica-3", /en çok iki okuma replikası/, ["postgres-1>replica-1", "postgres-1>replica-2"]],
  ])("%s: %o içinde %s → %s reddedilir", (level, build, from, to, reason, links) => {
    const check = link(level, build, from, to, links);
    expect(check.ok ? "bağlandı" : check.reason).toMatch(reason);
  });

  it("dosya parçasının reddi bağlantıyı bölümün istediği yerden (worksWith) başlatır; söylenen bağlantılar çizilebilir", () => {
    const said = (level: string, build: Build, from: string, t = tTr) => {
      const check = canConnect(bare(level, build), from, "minio-1", t);
      return check.ok ? "bağlandı" : check.reason;
    };
    const sync: Build = { "block-server": 1, minio: 1, node: 1 };
    const { wires, worksWith: works } = LEVELS["file-sync"];
    expect(said("file-sync", sync, "client")).toMatch(/\. Sunucu → Blok sunucusu → MinIO nesne deposu bağlantılarını çizin\.$/);
    try {
      Object.assign(LEVELS["file-sync"], { wires: [["client", "block-server"]], worksWith: { "block-server": ["client"], minio: ["block-server"] } });
      expect(said("file-sync", sync, "client")).toBe("Dosyalar MinIO nesne deposu parçasına Blok sunucusu üzerinden yazılır. İstemci → Blok sunucusu → MinIO nesne deposu bağlantılarını çizin.");
      expect(said("file-sync", sync, "client", makeT(en))).toMatch(/^Files are written to .+ through (.+)\. Draw Client → \1 → MinIO object storage\.$/);
      for (const [from, to] of [["client", "block-server-1"], ["block-server-1", "minio-1"]]) expect(link("file-sync", sync, from, to)).toEqual(ok);
      LEVELS["file-sync"].worksWith = { "block-server": ["node", "go"] };
      expect(said("file-sync", sync, "client")).toMatch(/ Node\.js sunucu ya da Go sunucu → Blok sunucusu → /);
    } finally {
      Object.assign(LEVELS["file-sync"], { wires, worksWith: works });
    }
    const { worksWith } = LEVELS.video;
    try {
      expect(said("video", { cdn: 1, minio: 1 }, "cdn-1")).toMatch(/: Sunucu → MinIO nesne deposu bağlantısını çizin\.$/);
      LEVELS.video.worksWith = { minio: ["client"] };
      expect(said("video", { cdn: 1, minio: 1 }, "cdn-1")).toMatch(/: İstemci → MinIO nesne deposu bağlantısını çizin\.$/);
    } finally {
      LEVELS.video.worksWith = worksWith;
    }
  });

  it("dolu girişe parça ekleyen oyuncu, iletinin dediğini yapınca hep geçerli bağlantılara varır", () => {
    const told = { between: 0, behind: 0 };
    for (const level of Object.values(LEVELS)) {
      const kinds = [...new Set([...level.data.catalog, ...(Object.keys(level.data.prebuilt ?? {}) as ComponentKind[])])];
      const all = bare(level.id, Object.fromEntries(kinds.map((k) => [k, 1])));
      const join = (b: Board, from: string, to: string): Board | null => (canConnect(b, from, to).ok ? { ...b, links: [...b.links, { from, to }] } : null);
      const named = (text: string) => all.nodes.find((n) => label(all, n.id) === text)!.id;
      const doors = all.nodes.filter((n) => canConnect(all, "client", n.id).ok);
      for (const x of doors)
        for (const y of [null, ...doors])
          for (const z of doors) {
            const start = join(all, "client", x.id)!;
            const board = y && y !== x ? join(start, x.id, y.id) : start;
            if (!board || z === x || z === y) continue;
            const check = canConnect(board, "client", z.id);
            if (check.ok) continue;
            const at = `${level.id}: istemci → ${x.id}${y ? ` → ${y.id}` : ""}, sonra istemci → ${z.id}: ${check.reason}`;
            const put = /^Önce (.+) → (.+) bağlantısını kaldırın, sonra araya (.+) koyun: \1 → \3 → \2\.$/.exec(check.reason);
            const back = /^(.+) trafiği zaten (.+) parçasına gidiyor; yanına.* (.+) parçasını onun arkasına bağlayın\.$/.exec(check.reason);
            if (put) {
              const [from, to, mid] = put.slice(1).map(named);
              const cut = { ...board, links: board.links.filter((l) => !(l.from === from && l.to === to)) };
              expect(cut.links.length, at).toBe(board.links.length - 1);
              const first = join(cut, from, mid);
              expect(first && join(first, mid, to), at).not.toBeNull();
              told.between++;
            } else if (back) {
              expect(join(board, named(back[2]), z.id), at).not.toBeNull();
              told.behind++;
            } else expect(check.reason, at).toMatch(/bir yük dengeleyiciye bağlayın|arkasına yük dengeleyici koyun|tek kademeli yük dengeleme|Önde tek bir önbellek yeter|Aynı türden parçalar/);
          }
    }
    expect(told.between).toBeGreaterThan(100);
    expect(told.behind).toBeGreaterThan(50);
  });
  it("en sık rastlanan sıra: önce sunucu, sonra CDN ya da yük dengeleyici", () => {
    const step = (build: Build, from: string, to: string, links: string[]) => canConnect(bare("photo-meta", build, links), from, to);
    expect(step({ go: 1, cdn: 1 }, "client", "cdn-1", ["client>go-1"])).toEqual({ ok: false, reason: "Önce İstemciler → Go sunucu bağlantısını kaldırın, sonra araya Cloudflare CDN koyun: İstemciler → Cloudflare CDN → Go sunucu." });
    // CDN'in arkası da doluysa oradaki yolu söyler.
    expect(step({ go: 1, cdn: 1, haproxy: 1 }, "client", "haproxy-1", ["client>cdn-1", "cdn-1>go-1"])).toEqual({ ok: false, reason: "Önce Cloudflare CDN → Go sunucu bağlantısını kaldırın, sonra araya HAProxy koyun: Cloudflare CDN → HAProxy → Go sunucu." });
    expect(step({ go: 1, cdn: 1 }, "client", "go-1", ["client>cdn-1", "cdn-1>go-1"])).toMatchObject({ reason: expect.stringMatching(/onun arkasında, ayrı bir bağlantı gerekmez/) });
  });
  it("iki yol da kurulabiliyorsa mimarideki sırayı söyler", () => {
    const told = (id: string, first: string, then: string) => (canConnect(bare(id, { [first.slice(0, -2)]: 1, [then.slice(0, -2)]: 1 }, [`client>${first}`]), "client", then) as { reason: string }).reason;
    for (const [id, first, then] of [["global-launch", "cdn-1", "geo-dns-1"], ["telemetry", "kafka-1", "collector-1"], ["telemetry", "alerting-1", "kafka-1"], ["supply-chain", "sca-1", "sast-1"], ["supply-chain", "sca-1", "isolated-runner-1"]]) {
      expect(told(id, first, then), `${id}: ${first}, ${then}`).toMatch(/^Önce .* sonra araya/);
      expect(told(id, then, first), `${id}: ${then}, ${first}`).toMatch(/onun arkasına bağlayın\.$/);
    }
  });
  it("iletiler yalnız bölümde bulunan parça türlerinden söz eder", () => {
    const words: [RegExp, string[]][] = [[/işçi/i, ["worker"]], [/servis/i, ["service"]], [/kuyru/i, ["queue"]], [/yük dengeleyici/i, ["lb"]], [/önbelle/i, ["cache", "edge"]], [/replika/i, ["replica"]]];
    const wrong = new Set<string>();
    for (const level of Object.values(LEVELS)) {
      const kinds = [...new Set([...level.data.catalog, ...(Object.keys(level.data.prebuilt ?? {}) as ComponentKind[])])];
      const roles = new Set<string>(kinds.map((k) => SPECS[k].role));
      const board = bare(level.id, Object.fromEntries(kinds.map((k) => [k, 1])));
      const bareText = (text: string) => Object.values(SPECS).map((s) => s.name).sort((a, b) => b.length - a.length).reduce((x, name) => x.replaceAll(name, "…"), text);
      const texts = board.nodes.flatMap((a) => board.nodes.map((z) => canConnect(board, a.id, z.id))).flatMap((c) => (c.ok ? [] : [c.reason]));
      for (const q of kinds.filter((k) => SPECS[k].role === "queue")) texts.push(...errors(bare(level.id, { [q]: 1 }, [`client>${q}-1`])));
      for (const text of texts) {
        expect(text, level.id).not.toMatch(/: \.|: ?$|'(?:den|dan|ten|tan)/);
        for (const [word, needs] of words) if (word.test(bareText(text)) && !needs.some((r) => roles.has(r))) wrong.add(`${level.id}: ${text}`);
      }
    }
    expect([...wrong]).toEqual([]);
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
    ["autocomplete", { cdn: 1, go: 2, postgres: 1 }, ["client>cdn-1", "cdn-1>go-1", "cdn-1>go-2", "go-1>postgres-1", "go-2>postgres-1"], /önlerinde yük dengeleyici yok/],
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
  it("yardımcı istek iletmez: yalnız ondan ok alan sunucu ve dengeleyici boşta kalır, yazdığı depo çalışır", () => {
    const build: Build = { haproxy: 1, go: 2, postgres: 1, "trie-cache": 1, "trie-builder": 1 };
    const links = ["client>haproxy-1", "haproxy-1>go-1", "go-1>postgres-1", "go-2>postgres-1", "go-1>trie-cache-1", "trie-builder-1>postgres-1"];
    const idle = (...more: string[]) => analyze(bare("autocomplete", build, [...links, ...more])).idle;
    expect(idle("trie-builder-1>go-2", "trie-builder-1>trie-cache-1")).toEqual(["go-2"]);
    expect(idle("haproxy-1>go-2", "trie-builder-1>trie-cache-1")).toEqual([]);
    // Yardımcının yazdığı depo, sunucuya bağlı olmasa da işin içindedir.
    const fed = bare("autocomplete", { go: 1, postgres: 1, "trie-cache": 1, "trie-builder": 1 }, ["client>go-1", "go-1>postgres-1", "trie-builder-1>postgres-1", "trie-builder-1>trie-cache-1"]);
    expect(analyze(fed).idle).toEqual([]);
    const old = ["client>module-svc-1", "module-svc-1>acl-1", "acl-1>java-1", "java-1>mysql-1", "module-svc-1>mysql-1"];
    expect(analyze(bare("monolith-split", { java: 1, "module-svc": 1, acl: 1, mysql: 1 }, old)).idle).toEqual(["java-1"]);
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

describe("tahminin sözü, yük modeli olan bölümlerde", () => {
  it("“kazanır” her tohumda kazanan, “kıl payı” birinde kaybeden kurulumdur; 26 bölüm, her dalga", () => {
    const seen = { wins: 0, close: 0, loses: 0 };
    for (const level of Object.values(LEVELS)) {
      const { run, goal } = { run: designOf(level.id).run, goal: scenarioById(level.id).latencyGoalMs };
      scenarioById(level.id).waves.forEach((wave, i) => {
        const build = finalBuild(level.id, run.slice(0, i + 1));
        const variants: Build[] = [build, ...Object.keys(build).filter((k) => (build[k as ComponentKind] ?? 0) > 1).map((k) => ({ ...build, [k]: build[k as ComponentKind]! - 1 }))];
        for (const parts of variants)
          for (const scale of [0.9, 1, 1.05, 1.1, 1.15, 1.2, 1.3]) {
            const board = boardOf(level.id, parts);
            const w = { ...wave, requests: Math.round(wave.requests * scale) };
            const mods = { ...baseMods(level.data.cacheHit), edgeShare: level.data.edgeShare };
            const f = forecast(board, w, mods, goal);
            if (!f) continue;
            const lost = [1, 2, 3].filter((seed) => !simulate(board, w, seed, mods, { latencyGoalMs: goal }).survived).length;
            const outlook = outlookOf(f);
            seen[outlook]++;
            expect(outlook, `${level.id} ${i + 1} ×${scale}`).toBe(lost === 0 ? "wins" : lost === 1 ? "close" : "loses");
          }
      });
    }
    expect(Math.min(seen.wins, seen.loses)).toBeGreaterThan(300);
    expect(seen.close).toBeGreaterThan(20);
  });
});

describe("sınır değerler", () => {
  it.each<[string, () => Board]>([
    ["video", () => boardOf("video", VIDEO)],
    ["blog", () => ["python", "sqlite"].reduce((r, kind) => go(r, { type: "place", kind: kind as ComponentKind }), start("blog")).board],
  ])("%s: gecikme hedefe eşitse dalga kaybedilir, 1 ms altındaysa kazanılır", (id, make) => {
    const board = id === "blog" ? { ...make(), links: [{ from: "client", to: "python-1" }, { from: "python-1", to: "sqlite-1" }] } : make();
    const wave = scenarioById(id).waves[1 - 1];
    const at = (latencyGoalMs: number) => simulate(board, wave, 1, baseMods(), { exact: true, latencyGoalMs });
    const { latencyMs } = at(10_000);
    expect([at(latencyMs).latencyMs, at(latencyMs).errors, at(latencyMs).survived, at(latencyMs + 1).survived]).toEqual([latencyMs, 0, false, true]);
  });
  it("denetim kapısı veritabanına bağlanmaz", () => {
    // Bugün hiçbir bölüm ikisini birlikte satmıyor; kural yine de rol bazında geçerli.
    const board = bare("supply-chain", { "secret-scan": 1, postgres: 1 });
    expect(canConnect(board, "secret-scan-1", "postgres-1")).toMatchObject({ ok: false, reason: expect.stringMatching(/denetim kapısıdır/) });
  });
  it("fatura eldeki paradan çoksa kalan para biter, bütçe eksiye düşmez", () => {
    const base = { ...start("video"), board: boardOf("video", { ...VIDEO, cdn: 1, redis: 1, node: 4 }), dial: "all", mods: { ...start("video").mods, dial: "all" }, waveIndex: 3 };
    const pay = (budget: number) => {
      const r = go({ ...base, budget }, { type: "test" });
      return [r.phase, r.budget, r.spent];
    };
    const { reward } = LEVELS.video.data.waves[3];
    expect(pay(0)).toEqual(["cards", reward - 20, 20]);
    expect(pay(5 - reward)).toEqual(["cards", 0, 5]); // fatura 20, elde yalnız 5 var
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
  it("gecikmeyi ayarın bekletmesi aştırıyorsa kayıp metni en dolu parçayı değil ayarı söyler", () => {
    const { video } = LEVELS;
    const { data } = video;
    const goal = data.latencyGoalMs;
    const board = boardOf("video", { ...VIDEO, cdn: 1 });
    const why = (dial: string, slow = 0, t = tTr) => simulate(board, { ...scenarioById("video").waves[0], struck: undefined }, 1, { ...baseMods(data.cacheHit), dial }, { exact: true, latencyGoalMs: goal - slow }, t);
    try {
      video.data = { ...data, rules: [], model: (s) => ({ ...data.model(s), extraMs: s.dial === "all" ? goal : s.dial === "hot" ? 30 : 10 }) };
      const base = why("none").latencyMs;
      expect(base).toBeLessThan(goal);
      // En az bekleten seçenek 10 ms ekler; ayarın suçu yalnız onun üstüdür.
      expect(why("all").why).toBe(`Parçalar yetişti ama “Hepsi” ayarı her yanıtı ${goal - 10} ms bekletti; tahmini gecikme ${why("all").latencyMs} ms ≥ ${goal} ms.`);
      expect(why("all", 0, makeT(en)).why).toMatch(/^The parts kept up, but the setting “.+” held every answer back for \d+ ms; /);
      // Sınırı parçalar aşıyorsa ya da ayarın payı küçükse suçlu yine en dolu parçadır.
      for (const lost of [why("all", goal - base + 10), why("hot", goal - base - 5)]) expect([lost.survived, lost.why.startsWith("Tüm istekler işlendi ama ")]).toEqual([false, true]);
      expect(why("none").why).toMatch(/^Kapasite ve gecikme hedefi karşılandı/);
    } finally {
      video.data = data;
    }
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
    const of = (level: string) => general(eligibleCards(boardOf(level, finalBuild(level, [])), []));
    expect(of("release-day")).toEqual(["funding", "freeServer", "appTune", "dbTune", "cacheWarm"]);
    expect(of("monolith-split")).toEqual(["funding", "appTune", "dbTune"]); // Node.js satılmıyor
    expect(general(eligibleCards(boardOf("supply-chain", { "secret-scan": 1, redis: 1 }), []))).toEqual(["funding"]);
    expect(general(eligibleCards(boardOf("telemetry", { collector: 1, influxdb: 1, redis: 1 }), []))).toEqual(["funding", "dbTune"]);
    expect(general(eligibleCards(boardOf("ledger", { haproxy: 1, go: 1, postgres: 1, redis: 1, "psp-adapter": 1 }), []))).toEqual(["funding", "appTune", "dbTune"]); // Node.js satılmıyor, model önbelleği okumuyor
  });
  const offered = (card: CardId, b = board): Run => ({ ...start("video"), board: b, phase: "cards", offer: [card] });
  it("alınan kart modelde görünür ve bir kez alınır", () => {
    const r = go(offered("light"), { type: "pick", card: "light" });
    expect([r.phase, r.picked, r.mods.cards]).toEqual(["build", ["light"], ["light"]]);
    expect(ahead(r, 2).loads["node-1"].util).toBeCloseTo(ahead(offered("light"), 2).loads["node-1"].util / 2, 10);
    const again = { ...r, phase: "cards" as const, offer: ["light"] };
    expect(go(again, { type: "pick", card: "light" })).toBe(again);
  });
  it("bölüm sınaması, hiçbir sayıyı değiştirmeyen ve para da vermeyen kartı yakalar", () => {
    const { video } = LEVELS;
    expect(video.cards.map((c) => [c.id, cardDoes("video", c)])).toEqual([["light", true], ["edge", false], ["gift", true]]);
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

describe("bedava sunucu", () => {
  /** Parçaları oyundaki gibi satın alır (hazır parçalar bedavadır), sonra kartı seçer. */
  const buy = (level: string, ...kinds: ComponentKind[]) => go({ ...start(level), budget: 1000 }, ...kinds.map((kind): Action => ({ type: "place", kind })));
  const given = (r: Run, card: CardId = "freeServer") => go({ ...r, phase: "cards", offer: [card] }, { type: "pick", card });
  const kindOf = (r: Run, card?: CardId) => given(r, card).board.nodes.at(-1)!.kind;
  it("satın alınan en güçlü sunucunun türünde gelir", () => {
    expect(kindOf(buy("flash-sale", "node", "node", "go"))).toBe("go");
    expect(kindOf(buy("flash-sale", "go", "node", "node"))).toBe("go");
    expect(kindOf(buy("flash-sale", "node"))).toBe("node");
  });
  it("Java'nın tuzak olduğu bölümde de kural aynı: Java alana Java gelir", () => {
    expect(LEVELS["flash-sale"].data.traps).toContain("java");
    expect(kindOf(buy("flash-sale", "java", "node"))).toBe("java");
  });
  it("satın alınmış sunucu yoksa Node.js gelir; hazır ve bedava gelenler sayılmaz", () => {
    expect(kindOf(buy("release-day"))).toBe("node"); // hazır iki Node.js
    const onlyGift = go(given(buy("flash-sale", "go")), { type: "remove", id: "go-1" });
    expect(onlyGift.board.nodes.map((n) => [n.kind, n.paid])).toEqual([["client", 0], ["go", 0]]);
    expect(kindOf(onlyGift)).toBe("node");
  });
  it("bölümün kendi bedava sunucusu da aynı kurala uyar", () => {
    expect([kindOf(buy("office-portal", "node", "java"), "spare"), kindOf(buy("office-portal", "node"), "spare"), kindOf(buy("office-portal"), "spare")]).toEqual(["java", "node", "node"]);
  });
  it("bölümün kendi bedava sunucusu varsa genel kart sunulmaz; o kart alındıktan sonra da", () => {
    const { board } = buy("office-portal", "node");
    expect(eligibleCards(board, [])).toEqual(expect.arrayContaining(["funding", "spare"]));
    for (const picked of [[], ["spare"]]) expect(eligibleCards(board, picked)).not.toContain("freeServer");
    expect(eligibleCards(buy("flash-sale", "node").board, [])).toContain("freeServer");
  });
  it("sunulduğu her bölümde, satılan hangi sunucular alınırsa alınsın, gelen tür o bölümde satılır", () => {
    for (const [id, { data }] of Object.entries(LEVELS)) {
      const apps = data.catalog.filter((k) => SPECS[k].role === "app");
      for (const kinds of [[], ...apps.map((k) => [k]), apps]) {
        const r = buy(id, ...kinds);
        if (eligibleCards(r.board, []).includes("freeServer")) expect(data.catalog, `${id}: ${kinds}`).toContain(kindOf(r));
      }
    }
  });
  it("bildirim gelen türü söyler", () => {
    const pick = (lang?: Parameters<typeof reduceRun>[2]) => reduceRun({ ...buy("flash-sale", "go"), phase: "cards", offer: ["freeServer"] }, { type: "pick", card: "freeServer" }, lang).notice!.text;
    expect(pick()).toBe("Kart: Hibe sunucu. Go sunucu #2 tahtaya geldi; şimdi bağlantılarını kurun.");
    expect(pick(makeT(en))).toBe("Card: Donated server. Go server #2 is on the board; now connect it.");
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
