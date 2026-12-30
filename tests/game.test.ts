import { describe, expect, it, vi } from "vitest";
import { analyze, canConnect, initialBoard, type Board } from "../src/lib/game/board";
import { CARDS, cardOffer, eligibleCards, type CardId } from "../src/lib/game/cards";
import { EVENTS } from "../src/lib/game/events";
import { SPECS, type ComponentKind } from "../src/lib/game/components";
import { newSeed } from "../src/components/game/seed";
import { newRun, reduceRun, type Action, type Run } from "../src/lib/game/run";
import { URL_SHORTENER } from "../src/lib/game/scenario";
import { baseMods, forecast, simulate } from "../src/lib/game/simulation";

/** Klasik motorun sınamaları: yeni sözleşmeyle yazılan bölümler devre dışı bırakılır, böylece hangi bölümün dönüştürüldüğü sonucu değiştirmez. */
vi.mock("../src/lib/game/levels", async (original) => ({ ...(await original<object>()), LEVELS: {} }));

const go = (r: Run, ...a: Action[]) => a.reduce(reduceRun, r);
const started = (seed = 1) => go(newRun(seed), { type: "start" });
const ids = (r: Run, kind: string) => r.board.nodes.filter((n) => n.kind === kind).map((n) => n.id);
/** İstemci → (HAProxy →) tüm sunucular → veritabanı + Redis bağlantılarını kurar; zaten varsa/engelliyse atlar. */
function wire(r: Run): Run {
  const lb = ids(r, "haproxy")[0];
  const apps = [...ids(r, "node"), ...ids(r, "go")];
  const db = [...ids(r, "postgres"), ...ids(r, "sqlite")][0];
  const cache = ids(r, "redis")[0];
  const link = (from: string, to: string) => (canConnect(r.board, from, to).ok ? (r = reduceRun(r, { type: "connect", from, to })) : r);
  if (lb) {
    const direct = r.board.links.find((l) => l.from === "client" && l.to !== lb);
    if (direct) r = reduceRun(r, { type: "disconnect", ...direct });
    link("client", lb);
    apps.forEach((a) => link(lb, a));
  } else link("client", apps[0]);
  apps.forEach((a) => {
    const old = r.board.links.find((l) => l.from === a && l.to !== db && r.board.nodes.find((n) => n.id === l.to)?.kind.match(/sqlite|postgres/));
    if (old) r = reduceRun(r, { type: "disconnect", ...old });
    if (db) link(a, db);
    if (cache) link(a, cache);
  });
  return r;
}
/** Olaysız dalga: çekirdek kapasite modelini olaylardan bağımsız sınar. */
const plain = (i: number) => ({ ...URL_SHORTENER.waves[i], event: undefined });
const prefer = (r: Run, order: CardId[]) => go(r, { type: "pick", card: order.find((c) => r.offer.includes(c)) ?? r.offer[0] });

describe("bütçe", () => {
  it("yerleştirmede maliyeti düşer, satışta iade eder", () => {
    const r = go(started(), { type: "place", kind: "node" });
    expect(r.budget).toBe(URL_SHORTENER.budget - SPECS.node.cost);
    expect(r.spent).toBe(SPECS.node.cost);
    const sold = go(r, { type: "remove", id: "node-1" });
    expect(sold.budget).toBe(URL_SHORTENER.budget); // aynı turda alınan tam iade
    expect(sold.board.nodes.map((n) => n.id)).toEqual(["client"]);
  });
  it("bütçe yetmeyince işlemi engeller ve nedenini söyler", () => {
    const r = go(started(), { type: "place", kind: "postgres" }, { type: "place", kind: "go" });
    expect(r.budget).toBe(100 - 60);
    expect(ids(r, "go")).toEqual([]);
    expect(r.notice?.tone).toBe("error");
    expect(r.notice?.text).toMatch(/Bütçe yetersiz: Go sunucu \$45, kalan \$40/);
  });
  it("önceki turdan kalan bileşen yarı fiyatına satılır", () => {
    let r = wire(go(started(), { type: "place", kind: "node" }, { type: "place", kind: "sqlite" }));
    r = go(r, { type: "test" });
    r = prefer(r, ["appTune", "dbTune", "cacheWarm"]);
    const before = r.budget;
    r = go(r, { type: "remove", id: "node-1" });
    expect(r.budget).toBe(before + 15);
    expect(r.board.links.some((l) => l.from === "node-1" || l.to === "node-1")).toBe(false);
  });
});

describe("yerleştirme ve taşıma", () => {
  it("dolu hücreye ve tahta dışına yerleştirmez", () => {
    const r = go(started(), { type: "place", kind: "node", at: [3, 2] }, { type: "place", kind: "go", at: [3, 2] });
    expect(r.notice?.text).toMatch(/zaten Node.js sunucu var/);
    expect(r.budget).toBe(70);
    expect(go(r, { type: "place", kind: "go", at: [9, 9] }).notice?.text).toMatch(/dışında/);
  });
  it("taşıma konumu değiştirir, bağlantıyı korur; istemci sabittir", () => {
    let r = go(started(), { type: "place", kind: "node" }, { type: "connect", from: "client", to: "node-1" });
    r = go(r, { type: "move", id: "node-1", at: [4, 0] });
    expect(r.board.nodes.find((n) => n.id === "node-1")!.at).toEqual([4, 0]);
    expect(r.board.links).toEqual([{ from: "client", to: "node-1" }]);
    expect(go(r, { type: "move", id: "client", at: [1, 1] }).notice?.text).toMatch(/sabittir/);
  });
  it("kurulum dışında tahta düzenlenemez", () => {
    const r = go(newRun(1), { type: "place", kind: "node" });
    expect(r.board.nodes).toHaveLength(1);
    expect(r.notice?.tone).toBe("error");
  });
});

describe("bağlantı ve geçersiz mimari", () => {
  const board = (): Board => {
    const r = go(started(), { type: "place", kind: "haproxy" }, { type: "place", kind: "node" }, { type: "place", kind: "sqlite" }, { type: "place", kind: "redis" });
    return r.board;
  };
  it("yanlış yönleri ve katman atlamayı nedeniyle reddeder", () => {
    const b = board();
    const why = (f: string, t: string) => { const c = canConnect(b, f, t); return c.ok ? "ok" : c.reason; };
    expect(why("client", "sqlite-1")).toMatch(/doğrudan bağlanamaz/);
    expect(why("node-1", "client")).toMatch(/İstemciye bağlantı çizilmez/);
    expect(why("haproxy-1", "sqlite-1")).toMatch(/yalnız HTTP/);
    expect(why("node-1", "haproxy-1")).toMatch(/Ters yön/);
    expect(why("redis-1", "sqlite-1")).toMatch(/istek başlatmaz/);
    expect(why("node-1", "node-1")).toMatch(/kendisine/);
    expect(why("client", "haproxy-1")).toBe("ok");
  });
  it("istemcinin tek giriş noktası olur; sunucu tek veritabanına yazar", () => {
    let r = go(started(), { type: "place", kind: "node" }, { type: "place", kind: "node" }, { type: "place", kind: "sqlite" }, { type: "place", kind: "sqlite" });
    r = go(r, { type: "connect", from: "client", to: "node-1" }, { type: "connect", from: "client", to: "node-2" });
    expect(r.notice?.text).toMatch(/tek giriş noktası/);
    r = go(r, { type: "connect", from: "node-1", to: "sqlite-1" }, { type: "connect", from: "node-1", to: "sqlite-2" });
    expect(r.notice?.text).toMatch(/tek birincil veritabanı/);
  });
  it("eksik bağlantıları açıklar ve dalgayı başlatmaz", () => {
    expect(analyze(initialBoard()).issues[0].text).toMatch(/İstemci hiçbir bileşene bağlı değil/);
    let r = go(started(), { type: "place", kind: "node" }, { type: "connect", from: "client", to: "node-1" });
    const t = analyze(r.board);
    expect(t.valid).toBe(false);
    expect(t.issues[0].text).toMatch(/veritabanına bağlı değil/);
    r = go(r, { type: "test" });
    expect(r.phase).toBe("build");
    expect(r.history).toHaveLength(0);
    expect(r.notice?.text).toMatch(/Dalga başlatılamadı/);
    expect(() => simulate(r.board, URL_SHORTENER.waves[0])).toThrow();
  });
  it("sunucular farklı veritabanlarına bölünürse hata; boşta bileşen ve tek sunuculu HAProxy uyarı", () => {
    let r = go(started(), { type: "place", kind: "haproxy" }, { type: "place", kind: "node" }, { type: "place", kind: "sqlite" }, { type: "place", kind: "redis" });
    r = go(r, { type: "connect", from: "client", to: "haproxy-1" }, { type: "connect", from: "haproxy-1", to: "node-1" }, { type: "connect", from: "node-1", to: "sqlite-1" });
    const t = analyze(r.board);
    expect(t.valid).toBe(true);
    expect(t.issues.map((i) => i.text).join(" ")).toMatch(/tek sunucuya dağıtıyor/);
    expect(t.idle).toEqual(["redis-1"]);
    r = go(r, { type: "place", kind: "node" });
    expect(r.notice?.tone).toBe("error"); // kalan $20 < $30
    expect(r.notice?.text).toMatch(/Bütçe yetersiz/);
    r = go(r, { type: "remove", id: "redis-1" }, { type: "place", kind: "node" }, { type: "place", kind: "sqlite" }, { type: "connect", from: "haproxy-1", to: "node-2" }, { type: "connect", from: "node-2", to: "sqlite-2" });
    expect(analyze(r.board).issues.some((i) => i.level === "error" && /bölünmüş/.test(i.text))).toBe(true);
  });
});

describe("simülasyon topolojiyi yansıtır", () => {
  const twoServers = () => wire(go(started(), { type: "place", kind: "haproxy" }, { type: "place", kind: "node" }, { type: "place", kind: "node" }, { type: "place", kind: "sqlite" }));
  it("HAProxy arkasındaki her sunucu kapasite ekler; boştaki sunucu eklemez", () => {
    const wave = plain(2);
    const two = forecast(twoServers().board, wave, baseMods())!;
    const one = forecast(wire(go(started(), { type: "place", kind: "node" }, { type: "place", kind: "sqlite" })).board, wave, baseMods())!;
    expect(two.loads["node-1"].load).toBeCloseTo(one.loads["node-1"].load / 2, 0);
    const idle = go(started(), { type: "place", kind: "node" }, { type: "place", kind: "node" }, { type: "place", kind: "sqlite" });
    const f = forecast(wire(go(idle)).board, wave, baseMods())!; // HAProxy yok → yalnız node-1 trafik alır
    expect(f.loads["node-2"]).toBeUndefined();
    expect(f.errors).toBeGreaterThan(0);
  });
  it("Redis yalnız bağlı sunucuların okumalarını veritabanından alır", () => {
    let r = { ...twoServers(), budget: 500 };
    const wave = plain(2);
    const none = forecast(r.board, wave, baseMods())!;
    r = go(r, { type: "place", kind: "redis" }, { type: "connect", from: "node-1", to: "redis-1" });
    const half = forecast(r.board, wave, baseMods())!;
    r = go(r, { type: "connect", from: "node-2", to: "redis-1" });
    const full = forecast(r.board, wave, baseMods())!;
    expect(half.dbReads).toBeLessThan(none.dbReads);
    expect(full.dbReads).toBeLessThan(half.dbReads);
    expect(full.dbReads).toBeCloseTo(none.readDemand * 0.35, 0);
    expect(analyze(go(r, { type: "disconnect", from: "node-2", to: "redis-1" }).board).issues.some((i) => /1\/2 sunucuya/.test(i.text))).toBe(true);
  });
  it("aynı tohum aynı sonucu verir; darboğaz ve gecikme açıklanır", () => {
    const b = twoServers().board;
    const a = simulate(b, plain(3), 4);
    expect(simulate(b, plain(3), 4)).toEqual(a);
    expect(a.survived).toBe(false);
    expect(a.bottleneck.label).toBe("SQLite");
    expect(a.why).toMatch(/SQLite/);
  });
});

describe("2D–3D durum korunumu", () => {
  it("görünüm değişince tahta, bütçe, seçim ve dalga aynı kalır", () => {
    let r = wire(go(started(), { type: "place", kind: "node" }, { type: "place", kind: "sqlite" }));
    r = go(r, { type: "select", id: "sqlite-1" }, { type: "test" });
    const in3d = go(r, { type: "setView", view: "3d" });
    expect(in3d.view).toBe("3d");
    expect({ ...in3d, view: "2d" }).toEqual(r);
    expect(in3d.board).toBe(r.board); // aynı nesne: görünüm tahtayı kopyalamaz/değiştirmez
    const back = go(in3d, { type: "setView", view: "2d" }, { type: "setView", view: "3d" });
    expect(back.selection).toBe("sqlite-1");
    expect(back.phase).toBe("cards");
    expect(go(back, { type: "restart" }).view).toBe("3d"); // yeniden başlatma seçilen görünümü korur
  });
  it("seçim yalnız var olan bileşene yapılır, satılınca temizlenir", () => {
    const r = go(started(), { type: "place", kind: "node" }, { type: "select", id: "node-1" }, { type: "select", id: "yok" });
    expect(r.selection).toBe("node-1");
    expect(go(r, { type: "remove", id: "node-1" }).selection).toBeNull();
  });
});

describe("dalga ve kart döngüsü", () => {
  it("başarılı dalga ödül verir ve üç farklı uygun kart sunar", () => {
    const r = go(wire(go(started(), { type: "place", kind: "node" }, { type: "place", kind: "sqlite" })), { type: "test" });
    expect(r.phase).toBe("cards");
    expect(r.budget).toBe(60 + URL_SHORTENER.waves[0].reward);
    expect(r.offer).toHaveLength(3);
    expect(new Set(r.offer).size).toBe(3);
    r.offer.forEach((c) => expect(eligibleCards(r.board, r.picked)).toContain(c));
    expect(cardOffer(r.board, r.picked, 0, 1)).toEqual(r.offer);
    expect(eligibleCards(r.board, [])).not.toContain("cacheWarm"); // Redis yokken sunulmaz
  });
  it("kart etkileri tahtaya, bütçeye ve kapasiteye yansır", () => {
    const base = go(wire(go(started(), { type: "place", kind: "node" }, { type: "place", kind: "sqlite" })), { type: "test" });
    const forced = (card: CardId) => go({ ...base, offer: [card] }, { type: "pick", card });
    expect(forced("funding").budget).toBe(base.budget + 50);
    const free = forced("freeServer");
    expect(free.board.nodes.filter((n) => n.kind === "node")).toHaveLength(2);
    expect(free.board.nodes.at(-1)!.paid).toBe(0);
    expect(go(free, { type: "remove", id: "node-2" }).budget).toBe(free.budget); // bedava sunucu para getirmez
    const tuned = forced("appTune");
    const w = URL_SHORTENER.waves[1];
    expect(forecast(tuned.board, w, tuned.mods)!.loads["node-1"].capacity).toBe(38);
    const db = forced("dbTune");
    expect(forecast(db.board, w, db.mods)!.bottleneck.util).toBeLessThanOrEqual(forecast(base.board, w, base.mods)!.bottleneck.util);
    expect(tuned.waveIndex).toBe(1);
    expect(tuned.phase).toBe("build");
    expect(go(tuned, { type: "pick", card: "funding" })).toBe(tuned); // kart aşaması dışında seçilmez
  });
  it("hibe sunucu, satın alınan en güçlü sunucunun türünde gelir", () => {
    const last = (...kinds: ComponentKind[]) => {
      const nodes = kinds.map((kind, i) => ({ id: `${kind}-${i}`, kind, at: [i, 0] as [number, number], boughtWave: 0, paid: SPECS[kind].cost }));
      const board = { ...initialBoard(), nodes: [...initialBoard().nodes, ...nodes] };
      return go({ ...started(), board, phase: "cards", offer: ["freeServer"] }, { type: "pick", card: "freeServer" }).board.nodes.at(-1)!.kind;
    };
    expect([last("node", "go", "python"), last("java", "go"), last("python"), last("postgres")]).toEqual(["go", "java", "python", "node"]);
  });
  it("\"Açık tutulan bağlantılar\" sunulmaz; yerine başka kart gelir", () => {
    const board = wire(go({ ...started(), budget: 500 }, { type: "place", kind: "haproxy" }, { type: "place", kind: "node" }, { type: "place", kind: "sqlite" })).board;
    expect(eligibleCards(board, [])).toEqual(["funding", "freeServer", "appTune", "dbTune"]);
    for (let seed = 1; seed <= 40; seed++) expect(new Set(cardOffer(board, [], 1, seed)).size).toBe(3);
  });
  it("teklifte olmayan kart seçilemez; kayıpta kart yok ve aynı tohumla sıfırlanır", () => {
    let r = go(wire(go(started(), { type: "place", kind: "node" }, { type: "place", kind: "sqlite" })), { type: "test" });
    const notOffered = (Object.keys(CARDS) as CardId[]).find((c) => !r.offer.includes(c))!;
    expect(go(r, { type: "pick", card: notOffered })).toBe(r);
    r = go(r, { type: "pick", card: r.offer[0] }, { type: "test" }); // dalga 2: HAProxy'siz tek Node bot yükünü taşıyamaz
    expect(r.phase).toBe("lost");
    expect(r.history).toHaveLength(2);
    expect(r.history[1].event).toBe("bots");
    expect(r.offer).toEqual([]);
    expect(r.history.at(-1)!.survived).toBe(false);
    expect(go(r, { type: "restart" })).toEqual({ ...newRun(1), phase: "build" }); // aynı senaryoyu baştan kurar
    expect(go(r, { type: "menu" })).toEqual(newRun(1));
  });
  it("bütçeyi planlayan oyuncu beş dalgayı geçer (PostgreSQL + Redis yolu)", () => {
    for (const seed of [1, 2, 3, 7]) {
      let r = wire(go(started(seed), { type: "place", kind: "node" }, { type: "place", kind: "sqlite" }));
      r = prefer(go(r, { type: "test" }), ["funding", "freeServer", "appTune"]);
      r = wire(go(r, { type: "place", kind: "haproxy" })); // dalga 2 bot taraması: girişte HAProxy
      r = prefer(go(r, { type: "test" }), ["funding", "freeServer", "appTune"]);
      expect(r.history[1].survived, `seed ${seed} dalga 2`).toBe(true);
      r = wire(go(r, { type: "place", kind: "redis" }));
      if (ids(r, "node").length < 2) r = wire(go(r, { type: "place", kind: "node" }));
      // Dalga 3 soğuk önbellek: tahmin başarısızsa oyuncu SQLite'ı PostgreSQL ile değiştirir (olay önceden duyurulur).
      if (!forecast(r.board, URL_SHORTENER.waves[2], r.mods)!.survived) r = wire(go(r, { type: "remove", id: "sqlite-1" }, { type: "place", kind: "postgres" }));
      r = go(r, { type: "test" });
      expect(r.phase, `seed ${seed} dalga 3`).toBe("cards");
      r = prefer(r, ["funding", "freeServer", "cacheWarm", "appTune"]);
      if (ids(r, "sqlite").length) r = go(r, { type: "remove", id: "sqlite-1" }, { type: "place", kind: "postgres" });
      while (ids(r, "node").length < 4 && r.budget >= 30) r = go(r, { type: "place", kind: "node" });
      r = go(wire(r), { type: "test" });
      expect(r.phase, `seed ${seed} dalga 4: ${r.notice?.text}`).toBe("cards");
      r = prefer(r, ["freeServer", "funding", "appTune", "cacheWarm"]);
      while (ids(r, "node").length < 5 && r.budget >= 30) r = go(r, { type: "place", kind: "node" });
      r = go(wire(r), { type: "test" });
      expect(r.phase, `seed ${seed} dalga 5: ${r.notice?.text}`).toBe("won");
      expect(r.history).toHaveLength(5);
      expect(r.history.every((h) => h.survived)).toBe(true);
    }
  });
});

describe("dalga olayları (istek dışı konular)", () => {
  /** Bol bütçeyle bileşenleri yerleştirip standart bağlantıları kurar. */
  const run = (...kinds: Exclude<ComponentKind, "client">[]) => wire(go({ ...started(), budget: 1000 }, ...kinds.map((kind): Action => ({ type: "place", kind }))));
  const w = (i: number) => URL_SHORTENER.waves[i];
  it("her aşamanın farklı bir konusu var ve kurulumda duyurulur", () => {
    const events = URL_SHORTENER.waves.map((x) => x.event);
    expect(new Set(events).size).toBe(URL_SHORTENER.waves.length);
    events.forEach((e) => expect(EVENTS[e!].counter.length).toBeGreaterThan(10));
    const b = run("haproxy", "node", "node", "sqlite").board;
    expect(forecast(b, w(1), baseMods())!.event).toBe("bots");
    expect(forecast(b, w(1), baseMods())!.peakRate).toBeGreaterThan(forecast(b, plain(1), baseMods())!.peakRate);
  });
  it("olaysız dalgada çekirdek davranış değişmez", () => {
    const f = forecast(run("node", "sqlite").board, plain(0), baseMods())!;
    expect(f.botLoad).toBe(0);
    expect(f.down).toEqual([]);
    expect(f.peakRate).toBe(10);
  });
  it("kampanya yazma payını artırır", () => {
    const b = run("node", "sqlite").board;
    expect(forecast(b, w(0), baseMods())!.writeDemand).toBeGreaterThan(forecast(b, plain(0), baseMods())!.writeDemand);
  });
  it("bot taramasını girişteki HAProxy büyük ölçüde keser", () => {
    const direct = forecast(run("node", "sqlite").board, w(1), baseMods())!;
    const behind = forecast(run("haproxy", "node", "sqlite").board, w(1), baseMods())!;
    expect(behind.botLoad).toBeCloseTo(direct.botLoad * 0.3, 0);
    expect(direct.errors).toBeGreaterThan(0); // HAProxy'siz tek Node bot yüküyle taşar
    expect(behind.errors).toBe(0);
  });
  it("soğuk önbellek veritabanı okumalarını artırır; önbellek ısıtma kartı etkiyi siler", () => {
    const b = run("haproxy", "node", "node", "sqlite", "redis").board;
    const cold = forecast(b, w(2), baseMods())!;
    const normal = forecast(b, plain(2), baseMods())!;
    expect(cold.dbReads).toBeGreaterThan(normal.dbReads);
    const warm = { ...baseMods(), cacheHit: 0.8, warm: true };
    expect(forecast(b, w(2), warm)!.dbReads).toBe(forecast(b, plain(2), warm)!.dbReads);
  });
  it("sunucu arızası: tek sunucuda tüm istekler düşer, yedekli kurulumda yük diğerine geçer", () => {
    const single = forecast(run("node", "postgres").board, w(3), baseMods())!;
    expect(single.served).toBe(0);
    expect(single.errors).toBe(single.requests);
    expect(single.down).toEqual(["node-1"]);
    expect(single.why).toMatch(/çöktü/);
    const pair = forecast(run("haproxy", "go", "go", "go", "postgres", "redis").board, w(3), baseMods())!;
    expect(pair.loads["go-1"].down).toBe(true);
    expect(pair.loads["go-1"].load).toBe(0);
    expect(pair.loads["go-2"].load).toBeCloseTo(pair.peakRate / 2, 0);
    expect(pair.bottleneck.id).not.toBe("go-1");
    // Arıza kimliğe değil kurulum sırasına göre: önce kurulan Node.js çöker, sonra eklenen Go değil.
    const mixed = forecast(run("haproxy", "node", "go", "postgres").board, w(3), baseMods())!;
    expect(mixed.down).toEqual(["node-1"]);
  });
  it("viral sıcak link Redis'li sunuculara yarar, Redis'siz veritabanını zorlar", () => {
    const withCache = run("haproxy", "go", "go", "postgres", "redis").board;
    const noCache = run("haproxy", "go", "go", "postgres").board;
    expect(forecast(withCache, w(4), baseMods())!.dbReads).toBeLessThan(forecast(withCache, plain(4), baseMods())!.dbReads);
    expect(forecast(noCache, w(4), baseMods())!.loads["postgres-1"].util).toBeGreaterThan(forecast(noCache, plain(4), baseMods())!.loads["postgres-1"].util);
  });
});

describe("tohum", () => {
  /** İlk dalgayı geçen aynı kurulum; yalnız tohum farklı. */
  const played = (seed: number) => {
    const r = go(newRun(1), { type: "start", scenario: "blog", seed }, { type: "place", kind: "python" }, { type: "place", kind: "sqlite" }, { type: "connect", from: "client", to: "python-1" }, { type: "connect", from: "python-1", to: "sqlite-1" }, { type: "test" });
    return r.phase === "question" ? go(r, { type: "continue" }) : r;
  };
  it("başlangıçta ve yeniden oynarken eylemdeki tohum geçerli; verilmezse koşununki kalır", () => {
    const r = go(newRun(1), { type: "start", scenario: "blog", seed: 42 });
    expect([r.phase, r.seed]).toEqual(["build", 42]);
    expect(go(r, { type: "restart", seed: 77 })).toMatchObject({ phase: "build", seed: 77, scenario: "blog" });
    expect(go(r, { type: "restart" }).seed).toBe(42);
    expect(go(r, { type: "menu" }, { type: "start", scenario: "blog" }).seed).toBe(42);
  });
  it("farklı tohum farklı kartlar ve farklı yük getirir, aynı tohum aynısını", () => {
    const seeds = Array.from({ length: 30 }, (_, i) => 1 + i * 131);
    const runs = seeds.map(played);
    expect(runs.every((r) => r.phase === "cards")).toBe(true);
    expect(new Set(runs.map((r) => r.offer.join())).size).toBeGreaterThan(10);
    expect(new Set(runs.map((r) => r.history[0].loads.client.load)).size).toBe(3);
    expect(played(5)).toEqual(played(5));
  });
  // Ardışık üç tohum üç ayrı yük sapması verir: sonucu başka bir tohumla hesaplayan geri yükleme en az ikisinde yakalanır.
  it.each([4321, 4322, 4323])("kaydedilip geri yüklenen koşu aynı tohumu, kartları ve sonucu verir: %i", (seed) => {
    const r = played(seed);
    const back = go(newRun(1), { type: "restore", run: JSON.parse(JSON.stringify(r)) });
    expect([back.seed, back.offer, back.history]).toEqual([seed, r.offer, r.history]);
    const next = (x: Run) => go(x, { type: "pick", card: r.offer[0] }, { type: "test" });
    expect(next(back).offer).toEqual(next(r).offer);
  });
  it("arayüzün seçtiği tohum öncekinden farklı bir pozitif tamsayıdır; indirgeyici rastgele sayı kullanmaz", () => {
    const random = vi.spyOn(Math, "random");
    for (const x of [0, 0.5, 0.999999999]) {
      random.mockReturnValue(x);
      const first = newSeed(0);
      const second = newSeed(first);
      expect([Number.isInteger(first), first > 0, second > 0, second !== first]).toEqual([true, true, true, true]);
    }
    random.mockClear();
    played(9);
    expect(random).not.toHaveBeenCalled();
    random.mockRestore();
  });
});
