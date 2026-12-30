/**
 * Dalga simülasyonu: tahtadaki gerçek topolojiden yük, kapasite, gecikme ve darboğaz türetir.
 * Bu bir OYUN FORMÜLÜDÜR; ölçülmüş p95, gerçek benchmark ya da üretim tavsiyesi değildir.
 */
import { tTr, type T } from "@/i18n/core";
import { analyze, byId, label, levelOf, type Board, type GNode, type Topology } from "./board";
import { EDGE_SHARE, QUEUE_BATCH, REPLICA_SHARE, SPECS, type ComponentKind } from "./components";
import { eventEffect, type EventId } from "./events";
import { simulateLevel } from "./levels/engine";
import { URL_SHORTENER, type Wave } from "./scenario";

/** Kartların biriktirdiği kalıcı etkiler. */
export type Mods = { appBonus: number; dbRead: number; dbWrite: number; cacheHit: number; lbMsCut: number; lbBonus: number; /** Önbellek ısıtma kartı alındı: soğuk başlangıç etkilemez. */ warm?: boolean; /** Bölümün kenar payı; yoksa EDGE_SHARE. */ edgeShare?: number; /** Bölüm ayarının seçili seçeneği. */ dial?: string; /** Alınan bölüm kartları. */ cards?: readonly string[] };
/** Senaryonun temel Redis isabeti (varsayılan %65) ile başlangıç değiştiricileri. */
export const baseMods = (cacheHit = 0.65): Mods => ({ appBonus: 0, dbRead: 0, dbWrite: 0, cacheHit, lbMsCut: 0, lbBonus: 0 });

export type NodeLoad = { load: number; capacity: number; util: number; unit: string; note: string; /** Olay nedeniyle devre dışı. */ down?: boolean; /** Oyuncu ayarını kapalı tutuyor: arızalı değil, ama iş de görmüyor. */ off?: boolean };
export type WaveResult = {
  requests: number;
  peakRate: number;
  served: number;
  errors: number;
  latencyMs: number;
  readDemand: number;
  dbReads: number;
  writeDemand: number;
  /** Veritabanına gerçekten yapılan yazma: kuyruk toplu yazdırınca kullanıcı yazmalarından azdır. */
  dbWrites: number;
  bottleneck: { id: string; label: string; util: number };
  loads: Record<string, NodeLoad>;
  survived: boolean;
  why: string;
  event?: EventId;
  /** Sisteme giren (filtrelenmemiş) bot yükü. */
  botLoad: number;
  /** Olay nedeniyle devre dışı kalan bileşenler. */
  down: string[];
  /** Bu dalgada sağlanmayan geçme kuralları: level.rules içindeki sıraları. Klasik bölümde yok. */
  broken?: readonly number[];
  /** Dalga geçilince kesilecek fatura (level.data.bill); fatura yoksa alan da yok. */
  bill?: number;
  /** Yalnız tahminde: beklenen yükte geçiyor ama en yüksek yükte kaybediyor (kıl payı). Değeri, en yüksek yükteki sonuçtur. */
  close?: WaveResult;
};
export type SimOptions = { exact?: boolean; topology?: Topology; latencyGoalMs?: number };

export const r1 = (x: number) => Math.round(x * 10) / 10;
/** Ekranda tam sayı yazılan hız. Önce motorun bir ondalığına yuvarlanır; yoksa 57,5 bir yerde 58, 57,4999… olan yerde 57 yazar. */
export const wholeRate = (perSecond: number) => Math.round(Number(perSecond.toFixed(1)));
/** İstemcinin ayrıntısı. Toplamı tahtada yazan hızdır: 87,5 + 30,6 için “88 kullanıcı + 30 bot”, tahtada 118. */
export const crowdNote = (users: number, bots: number, t: T) =>
  bots ? t("{users} kullanıcı + {bots} bot", { users: wholeRate(users), bots: wholeRate(r1(users + bots)) - wholeRate(users) }) : t("Dalganın tepe hızı");
/** Kuyruk gecikmesi: kullanım %100'e yaklaştıkça hızla büyür (M/M/1 benzeri oyun eğrisi). */
export const queue = (util: number, serviceMs: number) => (serviceMs * Math.min(util, 0.97)) / (1 - Math.min(util, 0.97));

export const appCapacity = (kind: ComponentKind, mods: Mods) => SPECS[kind].capacity! + mods.appBonus;
/** Önbelleğin bu koşudaki temel isabeti (senaryo + kart + bileşen farkı). */
export const cacheHitOf = (kind: ComponentKind, mods: Mods) => Math.min(0.95, Math.max(0, mods.cacheHit + (SPECS[kind].hitDelta ?? 0)));

/** Öndeki önbelleğin yanıtladığı okuma payı. CDN'inki senaryonun isabetinden gelir; `pageHit` sabittir ama yeni sürümle (`cold`) düşer. */
export const edgeHitOf = (kind: ComponentKind, mods: Mods, cold = 0) => {
  const { pageHit } = SPECS[kind];
  return pageHit === undefined ? Math.min(0.9, (mods.edgeShare ?? EDGE_SHARE) * mods.cacheHit) : Math.max(0, pageHit + cold);
};

/** Gerçek dalganın tepe çarpanı, tohuma göre tahmindekinden en çok bu kadar sapar. */
export const SPIKE_SPREAD = 0.02;

/** Klasik bölümlerde okuma payının sınırları. Yük modeli olan bölümde sınır yok. */
export const classicReads = (share: number) => Math.min(0.95, Math.max(0.05, share));

export function peakRate(wave: Wave, seed: number, exact = false) {
  const variation = exact ? 0 : (((seed * 17 + wave.requests) % 3) - 1) * SPIKE_SPREAD;
  return (wave.requests / wave.seconds) * (wave.spike + variation);
}

export function simulate(board: Board, wave: Wave, seed = 1, mods: Mods = baseMods(), opts: SimOptions = {}, t: T = tTr): WaveResult {
  const topo = opts.topology ?? analyze(board, t);
  if (!topo.valid) throw new Error(topo.issues.filter((i) => i.level === "error").map((i) => i.text).join(" "));
  const level = levelOf(board);
  if (level) return simulateLevel(level, board, topo, wave, seed, mods, opts, t);
  const goal = opts.latencyGoalMs ?? URL_SHORTENER.latencyGoalMs;
  const ev = eventEffect(wave.event);
  const userRate = peakRate(wave, seed, opts.exact);
  const readShare = classicReads(wave.readShare + ev.readShareDelta);
  const loads: Record<string, NodeLoad> = {};
  const lat: number[] = [];

  const cold = ev.cacheHitDelta < 0 && !mods.warm ? ev.cacheHitDelta : 0; // ısıtılmış önbellek soğuk başlangıçtan etkilenmez

  // Kenar (CDN, Varnish): okumaların bir kısmını içeri girmeden yanıtlar; CDN botları da süzer.
  const botRaw = userRate * ev.botExtra;
  const edgeHit = topo.edge ? edgeHitOf(topo.edge.kind, mods, cold) : 0;
  const edgeServed = userRate * readShare * edgeHit;
  const userOrigin = userRate - edgeServed;
  const botsAfterEdge = topo.edge ? botRaw * (1 - (SPECS[topo.edge.kind].botFilter ?? 0)) : botRaw;
  const botLoad = topo.lb ? botsAfterEdge * (1 - (SPECS[topo.lb.kind].botFilter ?? 0)) : botsAfterEdge;
  const P = userOrigin + botLoad;
  // Kenarda yanıtlanan yalnız okumadır: yazmaların tamamı kökene iner.
  const W = (userRate + botLoad) * (1 - readShare);
  const R = P - W;
  /** İstek başına ortalama gecikmeye katkıda, yalnız kökene (origin) inen payın ağırlığı. */
  const originShare = (userOrigin + botLoad) / Math.max(userRate + botLoad, 1e-9);

  loads.client = { load: r1(userRate + botRaw), capacity: Infinity, util: 0, unit: t("istek/sn"), note: crowdNote(userRate, botRaw, t) };
  if (topo.edge) {
    const spec = SPECS[topo.edge.kind];
    const u = (userRate + botRaw) / spec.capacity!;
    loads[topo.edge.id] = { load: r1(userRate + botRaw), capacity: spec.capacity!, util: u, unit: t("istek/sn"), note: [t("{n} okuma burada yanıtlandı (%{pct})", { n: r1(edgeServed), pct: Math.round(edgeHit * 100) }), botRaw ? t("{n} bot kesildi", { n: r1(botRaw - botsAfterEdge) }) : ""].filter(Boolean).join(" · ") };
    lat.push(spec.baseMs!);
  }
  const crashed = ev.crashFirstApp ? firstInstalled(board, topo.apps) : undefined;
  const apps = topo.apps.filter((a) => a !== crashed);
  const n = apps.length;
  const down = crashed ? [crashed.id] : [];
  if (topo.lb) {
    const spec = SPECS[topo.lb.kind];
    const cap = spec.capacity! + mods.lbBonus;
    const lbIn = userOrigin + botsAfterEdge;
    const u = lbIn / cap;
    loads[topo.lb.id] = { load: r1(lbIn), capacity: cap, util: u, unit: t("istek/sn"), note: botsAfterEdge ? t("{bots} bot isteği kesildi · {n} sunucuya dağıtım", { bots: r1(botsAfterEdge - botLoad), n }) : t("{n} sunucuya eşit dağıtım", { n }) };
    lat.push((Math.max(0, spec.baseMs! - mods.lbMsCut) + queue(u, spec.serviceMs!)) * originShare);
  }
  if (crashed) loads[crashed.id] = { load: 0, capacity: 0, util: 0, unit: t("istek/sn"), note: t("Arızalı: bu dalga trafik almıyor"), down: true };

  if (n === 0) {
    const name = label(board, crashed!.id, t);
    return {
      requests: wave.requests, peakRate: r1(P), served: 0, errors: wave.requests, latencyMs: 0, readDemand: r1(R), dbReads: 0, writeDemand: r1(W), dbWrites: 0,
      bottleneck: { id: crashed!.id, label: name, util: 0 }, loads, survived: false, event: wave.event, botLoad: r1(botLoad), down,
      why: t("{name} çöktü ve yerine geçecek başka sunucu yok: tüm istekler düştü. Yük dengeleyici arkasında en az iki sunucu tek arıza noktasını kaldırır.", { name }),
    };
  }

  // Uygulama: round-robin, her sunucu eşit pay alır; en dolu sunucunun kuyruğu gecikmeyi belirler.
  const capOf = (kind: ComponentKind) => appCapacity(kind, mods) * ev.appCapMult * (SPECS[kind].gc ? ev.nodeCapMult : 1);
  let appQueue = 0;
  for (const a of apps) {
    const cap = r1(capOf(a.kind));
    const u = P / n / cap;
    const via = [topo.cacheOf.has(a.id) ? t("okumalarda önce {name}", { name: label(board, topo.cacheOf.get(a.id)!.id, t) }) : t("tüm okumalar veritabanına"), topo.queueOf.has(a.id) ? t("yazmalar kuyruğa") : ""].filter(Boolean).join(" · ");
    loads[a.id] = { load: r1(P / n), capacity: cap, util: u, unit: t("istek/sn"), note: via };
    appQueue = Math.max(appQueue, queue(u, SPECS[a.kind].serviceMs!));
  }
  lat.push((apps.reduce((s, a) => s + SPECS[a.kind].baseMs! + (SPECS[a.kind].gc ? ev.nodeExtraMs : 0), 0) / n + appQueue) * originShare);
  // CDN kullanıcının yakınındadır: yanıtladığı istek uzak bölgeyi beklemez. Varnish sunucuların yanında durur, yolu kısaltmaz.
  lat.push(ev.extraMs * (topo.edge?.kind === "cdn" ? originShare : 1));

  // Önbellek: her sunucu kendi bağlı önbelleğine sorar; isabet edenler veritabanına gitmez.
  const hitOf = (kind: ComponentKind) => Math.min(0.95, Math.max(0, cacheHitOf(kind, mods) + cold + (ev.hotKey ? 0.15 : 0)));
  const perApp = R / n;
  let dbReads = 0;
  const caches = new Map<string, { lookups: number; kind: ComponentKind }>();
  for (const a of apps) {
    const c = topo.cacheOf.get(a.id);
    if (!c) {
      dbReads += perApp;
      continue;
    }
    dbReads += perApp * (1 - hitOf(c.kind));
    const prev = caches.get(c.id);
    caches.set(c.id, { lookups: (prev?.lookups ?? 0) + perApp, kind: c.kind });
  }
  const cachedShare = apps.filter((a) => topo.cacheOf.has(a.id)).length / n;
  for (const [id, { lookups, kind }] of caches) {
    const spec = SPECS[kind];
    const u = lookups / spec.capacity!;
    loads[id] = { load: r1(lookups), capacity: spec.capacity!, util: u, unit: t("işlem/sn"), note: t("%{pct} isabet", { pct: Math.round(hitOf(kind) * 100) }) };
    lat.push(queue(u, spec.serviceMs!) * (lookups / P) * originShare);
  }

  // Kuyruk: bağlı sunucuların yazmaları kuyruğa gider, veritabanına toplu yazılır.
  const queuedShare = apps.filter((a) => topo.queueOf.has(a.id)).length / n;
  const Wq = W * queuedShare;
  const Wd = W - Wq;
  for (const q of new Set(topo.queueOf.values())) {
    const spec = SPECS[q.kind];
    const u = Wq / spec.capacity!;
    loads[q.id] = { load: r1(Wq), capacity: spec.capacity!, util: u, unit: t("mesaj/sn"), note: t("Veritabanına toplu yazma: {n} yazma/sn", { n: r1(Wq * QUEUE_BATCH) }) };
    lat.push((spec.baseMs! + queue(u, spec.serviceMs!)) * (Wq / P) * originShare);
  }
  const dbWrites = Wd + Wq * QUEUE_BATCH;

  // Veritabanı + okuma replikaları: okumalar okuma kapasitesine göre paylaşılır, yazmalar yalnız birincile.
  const db = topo.db!;
  const spec = SPECS[db.kind];
  const contention = ev.hotKey ? 1 - 0.15 * (1 - cachedShare) : 1;
  const readCap = r1((spec.readCapacity! + mods.dbRead) * contention * ev.dbCapMult);
  const writeCap = r1((spec.writeCapacity! + mods.dbWrite) * ev.dbCapMult);
  const repCap = r1(spec.readCapacity! * REPLICA_SHARE * contention);
  const totalReadCap = readCap + repCap * topo.replicas.length;
  const primaryReads = dbReads * (readCap / totalReadCap);
  const dbU = primaryReads / readCap + dbWrites / writeCap;
  loads[db.id] = {
    load: r1(primaryReads + dbWrites),
    capacity: r1((primaryReads + dbWrites) / Math.max(dbU, 1e-9)),
    util: dbU,
    unit: t("sorgu/sn"),
    note: [t("{reads} okuma / {readCap} + {writes} yazma / {writeCap}", { reads: r1(primaryReads), readCap, writes: r1(dbWrites), writeCap }), topo.replicas.length ? t("{n} replika", { n: topo.replicas.length }) : ""].filter(Boolean).join(" · "),
  };
  lat.push(queue(dbU, spec.serviceMs!) * ((primaryReads + Wd) / P) * originShare);
  for (const rep of topo.replicas) {
    const reads = dbReads * (repCap / totalReadCap);
    const u = reads / repCap;
    loads[rep.id] = { load: r1(reads), capacity: repCap, util: u, unit: t("okuma/sn"), note: t("{name} kopyası", { name: label(board, db.id, t) }) };
    lat.push(queue(u, SPECS[rep.kind].serviceMs!) * (reads / P) * originShare);
  }

  const ranked = Object.entries(loads).filter(([id, l]) => id !== "client" && !l.down).sort((x, y) => y[1].util - x[1].util);
  const [bId, bLoad] = ranked[0];
  const pressure = bLoad.util;
  const served = Math.min(wave.requests, Math.floor(wave.requests / Math.max(1, pressure)));
  const errors = wave.requests - served;
  const latencyMs = Math.round(lat.reduce((s, x) => s + x, 0));
  const survived = errors === 0 && latencyMs < goal;
  const bLabel = label(board, bId, t);
  const why =
    errors > 0
      ? t("{name} taşıyabileceğinden fazla yük aldı (%{pct}); kapasiteyi aşan {errors} istek düştü.", { name: bLabel, pct: Math.round(pressure * 100), errors })
      : !survived
        ? t("Tüm istekler işlendi ama {name} %{pct} dolulukta kuyruk biriktirdi; tahmini gecikme {latency} ms ≥ {goal} ms.", { name: bLabel, pct: Math.round(pressure * 100), latency: latencyMs, goal })
        : t("Kapasite ve gecikme hedefi karşılandı. En yoğun bileşen: {name} (%{pct}).", { name: bLabel, pct: Math.round(pressure * 100) });
  return { requests: wave.requests, peakRate: r1(P), served, errors, latencyMs, readDemand: r1(R), dbReads: r1(dbReads), writeDemand: r1(W), dbWrites: r1(dbWrites), bottleneck: { id: bId, label: bLabel, util: pressure }, loads, survived, why, event: wave.event, botLoad: r1(botLoad), down };
}

/** Sunucu arızası olayı: tahtaya ilk kurulan (en eski) uygulama sunucusu dalga boyunca devre dışı. */
function firstInstalled(board: Board, apps: GNode[]): GNode | undefined {
  const order = new Map(board.nodes.map((x, i) => [x.id, i]));
  return [...apps].sort((a, b) => order.get(a.id)! - order.get(b.id)!)[0];
}

/** Oyuncuya kurarken gösterilen tahmin (tohum sapması yok). Geçersiz topolojide null. Sonucu `outlookOf` ile okunur. */
export function forecast(board: Board, wave: Wave, mods: Mods, latencyGoalMs?: number, t: T = tTr): WaveResult | null {
  const topo = analyze(board, t);
  if (!topo.valid) return null;
  const at = (spike: number) => simulate(board, { ...wave, spike }, 1, mods, { exact: true, topology: topo, latencyGoalMs }, t);
  const expected = at(wave.spike);
  // Yük artınca sonuç hiç iyileşmez: en yüksek yükte kazanan, her tohumda kazanır.
  const worst = expected.survived ? at(wave.spike + SPIKE_SPREAD) : expected;
  return expected.survived && !worst.survived ? { ...expected, close: worst } : expected;
}

/**
 * Tahminin sözü. `wins`: her tohumda geçer · `close`: kıl payı, yük biraz fazla gelirse kaybedilir · `loses`: beklenen yükte kaybedilir.
 * `loses` olan kurulum, yükü hafif gelen bir tohumda yine de geçebilir. Bu bilerek böyledir: panel beklenen yükü söyler, şansa güvenmeyi önermez.
 */
export type Outlook = "wins" | "close" | "loses";
export const outlookOf = (f: WaveResult): Outlook => (!f.survived ? "loses" : f.close ? "close" : "wins");

export const nodeName = (board: Board, id: string, t: T = tTr) => (byId(board, id) ? label(board, id, t) : id);
