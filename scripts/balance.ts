/**
 * Mimari Arenası denge ölçümleri: docs/arena/balance-report.md içindeki sayıların kaynağı.
 *
 *   npx tsx scripts/balance.ts                  engine, cards, prices ve levels (4 süreçle, boş bir makinede iki dakikadan az)
 *   npx tsx scripts/balance.ts ideas            önerilen kart kuralları (bir dakikadan az)
 *   npx tsx scripts/balance.ts cards prices     yalnız istenenler
 *
 * Rastgelelik yok: aynı kod her zaman aynı çıktıyı verir. Oyunu değiştirmez, yalnız ölçer.
 * 1–4. kısımlar kendi yük modeli olmayan (klasik) bölümleri, 5–6. kısımlar 26 yeni bölümü ölçer. Klasik bir bölüm
 * dönüştürülünce ilk kısımlardan kendiliğinden çıkar.
 */
import { fork } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { SHOP, SPECS, type ComponentKind } from "../src/lib/game/components";
import { analyze, CLIENT_ID, type Board, type GNode } from "../src/lib/game/board";
import { applyMods, CARD_ORDER, eligibleCards, FUNDING, giftServer, type CardId } from "../src/lib/game/cards";
import { eventEffect } from "../src/lib/game/events";
import { data as weatherApi } from "../src/lib/game/levels/data/weather-api";
import { data as pastebin } from "../src/lib/game/levels/data/pastebin";
import { data as officePortal } from "../src/lib/game/levels/data/office-portal";
import { data as urlShortener } from "../src/lib/game/levels/data/url-shortener";
import { data as publicApi } from "../src/lib/game/levels/data/public-api";
import { data as notification } from "../src/lib/game/levels/data/notification";
import { data as photoMeta } from "../src/lib/game/levels/data/photo-meta";
import { data as newsFeed } from "../src/lib/game/levels/data/news-feed";
import { data as ticketing } from "../src/lib/game/levels/data/ticketing";
import { data as chat } from "../src/lib/game/levels/data/chat";
import { data as nearby } from "../src/lib/game/levels/data/nearby";
import { data as telemetry } from "../src/lib/game/levels/data/telemetry";
import { data as leaderboard } from "../src/lib/game/levels/data/leaderboard";
import { data as autocomplete } from "../src/lib/game/levels/data/autocomplete";
import { data as video } from "../src/lib/game/levels/data/video";
import { data as fileSync } from "../src/lib/game/levels/data/file-sync";
import { data as webCrawler } from "../src/lib/game/levels/data/web-crawler";
import { data as flashSale } from "../src/lib/game/levels/data/flash-sale";
import { data as releaseDay } from "../src/lib/game/levels/data/release-day";
import { data as supplyChain } from "../src/lib/game/levels/data/supply-chain";
import { data as ledger } from "../src/lib/game/levels/data/ledger";
import { data as orderEvents } from "../src/lib/game/levels/data/order-events";
import { data as adClicks } from "../src/lib/game/levels/data/ad-clicks";
import { data as messageArchive } from "../src/lib/game/levels/data/message-archive";
import { data as monolithSplit } from "../src/lib/game/levels/data/monolith-split";
import { data as globalLaunch } from "../src/lib/game/levels/data/global-launch";
import { LEVELS } from "../src/lib/game/levels";
import type { LevelData, LevelDef, Model, Sym } from "../src/lib/game/levels/types";
import { buildBoard } from "../src/lib/game/levels/wiring";
import { newRun, reduceRun, refundFor, scenarioOf, type Action, type Run } from "../src/lib/game/run";
import { catalogOf, SCENARIOS, type Scenario, type Wave } from "../src/lib/game/scenario";
import { baseMods, forecast, simulate, type Mods } from "../src/lib/game/simulation";
import proof from "../tests/arena/proof.json";
import { badness, improve, rewire } from "../tests/autoplay";

/* ------------------------------------------------------------------ */
/* 1. Elle hesap: belgelerdeki formüller, simulation.ts'e bakılmadan    */
/* ------------------------------------------------------------------ */

/** Tahtanın özeti: bağlantıları tam bir kurulum. `apps` kurulum sırasındadır, `cached` ilk kaç sunucunun önbelleğe bağlı olduğu. */
export type Build = { edge?: ComponentKind; lb?: ComponentKind; apps: readonly ComponentKind[]; cache?: ComponentKind; queues?: number; db: ComponentKind; replicas?: number; cached?: number };

export const wait = (load: number, serviceMs: number) => {
  const u = Math.min(load, 0.97);
  return (serviceMs * u) / (1 - u);
};
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Bir isteğin yolu üzerinden beklenen değerle hesap: her istek türü için uğradığı parçaların süresi × o türün payı. */
export function byHand(b: Build, wave: Wave, mods: Mods, variation = 0): { fullest: number; latency: number; util: Record<string, number> } {
  const e = eventEffect(wave.event);
  const users = (wave.requests / wave.seconds) * (wave.spike + variation);
  const read = clamp(wave.readShare + e.readShareDelta, 0.05, 0.95);
  const bots = users * e.botExtra;
  const cold = mods.warm ? 0 : e.cacheHitDelta;
  const util: Record<string, number> = {};
  const edge = b.edge && SPECS[b.edge];
  const lb = b.lb && SPECS[b.lb];

  // Kapıda yanıtlanan okuma ve süzülen botlar
  const page = !edge ? 0 : edge.pageHit === undefined ? Math.min(0.9, 0.5 * mods.cacheHit) : Math.max(0, edge.pageHit + cold);
  const botsIn = bots * (1 - (edge?.botFilter ?? 0));
  const botsLeft = botsIn * (1 - (lb?.botFilter ?? 0));
  const atEdge = users * read * page;
  const reads = users * read - atEdge + botsLeft * read;
  const writes = (users + botsLeft) * (1 - read);
  const inside = reads + writes;
  const all = users + botsLeft;
  let ms = 0;
  if (edge) {
    util.edge = (users + bots) / edge.capacity!;
    ms += edge.baseMs!;
  }
  if (lb) {
    util.lb = (users - atEdge + botsIn) / (lb.capacity! + mods.lbBonus);
    ms += (inside / all) * (Math.max(0, lb.baseMs! - mods.lbMsCut) + wait(util.lb, lb.serviceMs!));
  }

  const apps = b.apps.map((kind, i) => ({ s: SPECS[kind], cached: !!b.cache && i < (b.cached ?? b.apps.length) })).slice(e.crashFirstApp ? 1 : 0);
  if (!apps.length) return { fullest: Infinity, latency: 0, util };
  const each = inside / apps.length;
  const appUtil = apps.map(({ s }) => each / ((s.capacity! + mods.appBonus) * e.appCapMult * (s.gc ? e.nodeCapMult : 1)));
  util.app = Math.max(...appUtil);
  const base = apps.reduce((sum, { s }) => sum + s.baseMs! + (s.gc ? e.nodeExtraMs : 0), 0) / apps.length;
  ms += (inside / all) * (base + Math.max(...apps.map(({ s }, i) => wait(appUtil[i], s.serviceMs!))));
  ms += e.extraMs * (b.edge === "cdn" ? inside / all : 1); // Varnish uzak bölgenin yolunu kısaltmaz

  // Önbellek
  const share = apps.filter((a) => a.cached).length / apps.length;
  const c = b.cache && SPECS[b.cache];
  let toDb = reads;
  if (c && share) {
    const hit = clamp(Math.min(0.95, mods.cacheHit + (c.hitDelta ?? 0)) + cold + (e.hotKey ? 0.15 : 0), 0, 0.95);
    util.cache = (reads * share) / c.capacity!;
    ms += ((reads * share) / all) * wait(util.cache, c.serviceMs!);
    toDb = reads * (1 - share) + reads * share * (1 - hit);
  }

  // Yazma kuyruğu: her kuyruk kendi payını taşır
  const q = SPECS.kafka;
  const queued = b.queues ? writes : 0;
  if (queued) {
    util.queue = queued / b.queues! / q.capacity!;
    ms += (queued / all) * (q.baseMs! + wait(util.queue, q.serviceMs!));
  }
  const direct = writes - queued;
  const dbWrites = direct + queued * 0.5;

  // Veritabanı ve replikalar: okumalar kapasiteyle orantılı bölünür, yazmalar birincilde
  const d = SPECS[b.db];
  const lock = e.hotKey ? 1 - 0.15 * (1 - share) : 1;
  const readCap = (d.readCapacity! + mods.dbRead) * lock * e.dbCapMult;
  const writeCap = (d.writeCapacity! + mods.dbWrite) * e.dbCapMult;
  const copyCap = d.readCapacity! * 0.9 * lock;
  const n = b.replicas ?? 0;
  const totalRead = readCap + n * copyCap;
  util.db = toDb / totalRead + dbWrites / writeCap;
  ms += (((toDb * readCap) / totalRead + direct) / all) * wait(util.db, d.serviceMs!);
  if (n) {
    util.replica = toDb / totalRead;
    ms += n * ((toDb * copyCap) / totalRead / all) * wait(util.replica, SPECS.replica.serviceMs!);
  }
  return { fullest: Math.max(...Object.values(util)), latency: ms, util };
}

/** Kurulumun gerçek tahtası (bütçe ve hücre sınırı olmadan). */
export function boardOf(b: Build): Board {
  const nodes: GNode[] = [{ id: CLIENT_ID, kind: "client", at: [0, 2], boughtWave: 0, paid: 0 }];
  const links: Board["links"] = [];
  const add = (kind: ComponentKind) => {
    const id = `${kind}-${nodes.filter((x) => x.kind === kind).length + 1}`;
    nodes.push({ id, kind, at: [nodes.length % 7, Math.floor(nodes.length / 7)], boughtWave: 0, paid: SPECS[kind].cost });
    return id;
  };
  let front: string = CLIENT_ID;
  for (const kind of [b.edge, b.lb]) if (kind) {
    const id = add(kind);
    links.push({ from: front, to: id });
    front = id;
  }
  const apps = b.apps.map(add);
  for (const a of b.lb ? apps : apps.slice(0, 1)) links.push({ from: front, to: a });
  const db = add(b.db);
  for (const a of apps) links.push({ from: a, to: db });
  if (b.cache) {
    const id = add(b.cache);
    for (const a of apps.slice(0, b.cached ?? apps.length)) links.push({ from: a, to: id });
  }
  const queues = Array.from({ length: b.queues ?? 0 }, () => add("kafka"));
  for (const id of queues) links.push({ from: id, to: db });
  if (queues.length) apps.forEach((a, i) => links.push({ from: a, to: queues[i % queues.length] }));
  for (let i = 0; i < (b.replicas ?? 0); i++) links.push({ from: db, to: add("replica") });
  return { nodes, links };
}

/** Sabit tohumlu sayı üreteci (yalnız ölçüm için). */
export function dice(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x9e3779b9) >>> 0;
    let x = Math.imul(a ^ (a >>> 16), 0x21f0aaad);
    x = Math.imul(x ^ (x >>> 15), 0x735a2d97);
    return ((x ^ (x >>> 15)) >>> 0) / 4294967296;
  };
}

const MODS: (keyof Mods)[] = ["appBonus", "dbRead", "cacheHit", "lbMsCut"];
export function randomCase(rand: () => number): { build: Build; wave: Wave; mods: Mods; sc: Scenario; waveIndex: number } {
  const pick = <X,>(xs: readonly X[]) => xs[Math.floor(rand() * xs.length)];
  const sc = pick(SCENARIOS);
  const sold = sc.level ? SHOP : catalogOf(sc); // dönüştürülen bölümün yalnız dalgaları ve hedefi kullanılır
  const role = (r: string) => sold.filter((k) => SPECS[k].role === r);
  const lb = rand() < 0.85 ? pick(role("lb")) : undefined;
  const n = lb ? 1 + Math.floor(rand() * 7) : 1;
  const db = pick(role("db"));
  const cache = rand() < 0.7 ? pick(role("cache")) : undefined;
  const build: Build = {
    edge: rand() < 0.4 ? pick(role("edge")) : undefined, lb, apps: Array.from({ length: n }, () => pick(role("app"))), cache,
    cached: cache && rand() < 0.3 ? Math.ceil(rand() * n) : undefined,
    queues: sold.includes("kafka") && rand() < 0.4 ? 1 : 0, db, replicas: SPECS[db].replicable && sold.includes("replica") ? Math.floor(rand() * 3) : 0,
  };
  let mods = baseMods(sc.cacheHit);
  for (const m of MODS) if (rand() < 0.3) mods = m === "appBonus" ? { ...mods, appBonus: 8 } : m === "dbRead" ? { ...mods, dbRead: 15, dbWrite: 8 } : m === "cacheHit" ? { ...mods, cacheHit: Math.min(0.95, Math.max(0.8, mods.cacheHit + 0.15)), warm: true } : { ...mods, lbMsCut: 4, lbBonus: 150 };
  const waveIndex = Math.floor(rand() * sc.waves.length);
  return { build, wave: sc.waves[waveIndex], mods, sc, waveIndex };
}
export { forecast, simulate, CARD_ORDER, SPECS, type CardId };

/* ------------------------------------------------------------------ */
/* 2. Çözücü: bir bölümü kalan dalgalarıyla birlikte en ucuza geçmek    */
/* ------------------------------------------------------------------ */

/** Karışık sunucular dahil bir bölümdeki bütün anlamlı kurulumlar. En çok iki tür ve MAX_APPS sunucu. */
const MAX_APPS = 9;
type Space = {
  sc: Scenario; edges: (ComponentKind | undefined)[]; lbs: (ComponentKind | undefined)[]; appKinds: ComponentKind[]; apps: number[][];
  caches: (ComponentKind | undefined)[]; queues: number[]; dbs: { kind?: ComponentKind; copies: number }[]; size: number;
  /** Bir boyutta eldeki seçenekten hedefe geçmenin parası: alış tam, satış yarım fiyat. */
  cost: Float32Array[];
};
const priceOf = (k?: ComponentKind) => (k ? SPECS[k].cost : 0);
const half = (k?: ComponentKind) => Math.floor(priceOf(k) / 2);
const spaces = new Map<string, Space>();
export function spaceOf(sc: Scenario): Space {
  const known = spaces.get(sc.id);
  if (known) return known;
  const sold = catalogOf(sc);
  const role = (r: string) => sold.filter((k) => SPECS[k].role === r);
  const appKinds = role("app");
  const apps: number[][] = [appKinds.map(() => 0)];
  appKinds.forEach((_, i) => { for (let n = 1; n <= MAX_APPS; n++) apps.push(appKinds.map((__, k) => (k === i ? n : 0))); });
  appKinds.forEach((_, i) => appKinds.forEach((__, j) => {
    if (i < j) for (let a = 1; a < MAX_APPS; a++) for (let b = 1; a + b <= MAX_APPS; b++) apps.push(appKinds.map((___, k) => (k === i ? a : k === j ? b : 0)));
  }));
  const dbs: Space["dbs"] = [{ copies: 0 }];
  for (const kind of role("db")) for (let copies = 0; copies <= (SPECS[kind].replicable && sold.includes("replica") ? 2 : 0); copies++) dbs.push({ kind, copies });
  const s: Space = { sc, edges: [undefined, ...role("edge")], lbs: [undefined, ...role("lb")], appKinds, apps, caches: [undefined, ...role("cache")], queues: role("queue").length ? [0, 1] : [0], dbs, size: 0, cost: [] };
  s.size = s.edges.length * s.lbs.length * s.apps.length * s.caches.length * s.queues.length * s.dbs.length;
  const swap = (xs: (ComponentKind | undefined)[]) => Float32Array.from(xs.flatMap((from) => xs.map((to) => (from === to ? 0 : priceOf(to) - half(from)))));
  const kafka = SPECS.kafka.cost;
  s.cost = [
    swap(s.edges), swap(s.lbs),
    Float32Array.from(apps.flatMap((from) => apps.map((to) => appKinds.reduce((sum, k, i) => sum + (to[i] > from[i] ? (to[i] - from[i]) * priceOf(k) : (to[i] - from[i]) * half(k)), 0)))),
    swap(s.caches),
    Float32Array.from(s.queues.flatMap((from) => s.queues.map((to) => (from === to ? 0 : to ? kafka : -Math.floor(kafka / 2))))),
    Float32Array.from(dbs.flatMap((from) => dbs.map((to) => (from.kind === to.kind ? 0 : priceOf(to.kind) - half(from.kind)) + (to.copies > from.copies ? (to.copies - from.copies) * priceOf("replica") : (to.copies - from.copies) * half("replica"))))),
  ];
  spaces.set(sc.id, s);
  return s;
}
export const dimsOf = (s: Space) => [s.edges.length, s.lbs.length, s.apps.length, s.caches.length, s.queues.length, s.dbs.length];
export const planAt = (s: Space, index: number): Build & { counts: number[] } => {
  const at: number[] = [];
  for (const n of dimsOf(s).reverse()) { at.unshift(index % n); index = Math.floor(index / n); }
  const [e, l, a, c, q, d] = at;
  return { edge: s.edges[e], lb: s.lbs[l], apps: s.apps[a].flatMap((n, i) => Array<ComponentKind>(n).fill(s.appKinds[i])), counts: s.apps[a], cache: s.caches[c], queues: s.queues[q], db: s.dbs[d].kind as ComponentKind, replicas: s.dbs[d].copies };
};

/** Kurulum bu dalgayı geçiyor mu? Bütün kurulumlar için; oyunun kuralıyla aynı (gecikme yuvarlanır). Çöken sunucu türlerin kötüsüdür. */
export function passes(s: Space, wave: Wave, mods: Mods, variation: number, margin = 1): Uint8Array {
  const goal = s.sc.latencyGoalMs * margin;
  const e = eventEffect(wave.event);
  const users = (wave.requests / wave.seconds) * (wave.spike + variation);
  const read = clamp(wave.readShare + e.readShareDelta, 0.05, 0.95);
  const bots = users * e.botExtra;
  const cold = mods.warm ? 0 : e.cacheHitDelta;
  const r1 = (x: number) => Math.round(x * 10) / 10;
  const ok = new Uint8Array(s.size);
  const [E, L, A, C, Q, D] = dimsOf(s);
  const caps = s.appKinds.map((k) => r1((SPECS[k].capacity! + mods.appBonus) * e.appCapMult * (SPECS[k].gc ? e.nodeCapMult : 1)));
  const bases = s.appKinds.map((k) => SPECS[k].baseMs! + (SPECS[k].gc ? e.nodeExtraMs : 0));
  const db = s.dbs.map(({ kind, copies }) => {
    if (!kind) return null;
    const d = SPECS[kind];
    const of = (lock: number) => {
      const readCap = r1((d.readCapacity! + mods.dbRead) * lock * e.dbCapMult);
      const copy = r1(d.readCapacity! * 0.9 * lock);
      return { readCap, copy, total: readCap + copies * copy };
    };
    return { copies, ms: d.serviceMs!, writeCap: r1((d.writeCapacity! + mods.dbWrite) * e.dbCapMult), locked: of(e.hotKey ? 0.85 : 1), free: of(1) };
  });
  const hits = s.caches.map((k) => (k ? clamp(clamp(mods.cacheHit + (SPECS[k].hitDelta ?? 0), 0, 0.95) + cold + (e.hotKey ? 0.15 : 0), 0, 0.95) : 0));
  let at = 0;
  for (let ei = 0; ei < E; ei++) {
    const edge = s.edges[ei] && SPECS[s.edges[ei]!];
    const page = !edge ? 0 : edge.pageHit === undefined ? Math.min(0.9, 0.5 * mods.cacheHit) : Math.max(0, edge.pageHit + cold);
    const origin = users * (1 - read * page);
    const botsIn = bots * (1 - (edge?.botFilter ?? 0));
    for (let li = 0; li < L; li++) {
      const lb = s.lbs[li] && SPECS[s.lbs[li]!];
      const left = botsIn * (1 - (lb?.botFilter ?? 0));
      const all = users + left;
      const inside = origin + left;
      const writes = all * (1 - read);
      const reads = inside - writes;
      const lbU = lb ? (origin + botsIn) / (lb.capacity! + mods.lbBonus) : 0;
      const front = (edge?.baseMs ?? 0) + (lb ? (inside / all) * (Math.max(0, lb.baseMs! - mods.lbMsCut) + wait(lbU, lb.serviceMs!)) : 0);
      const bad0 = lbU > 1 || (edge ? (users + bots) / edge.capacity! > 1 : false);
      for (let ai = 0; ai < A; ai++) {
        const counts = s.apps[ai];
        const total = counts.reduce((x, y) => x + y, 0);
        const alive = total - (e.crashFirstApp ? 1 : 0);
        if (bad0 || alive < 1 || (total > 1 && !lb)) { at += C * Q * D; continue; }
        // Çökme: hangi türden bir sunucu giderse gitsin geçmeli
        let ms = 0;
        let full = false;
        for (let k = 0; k < counts.length; k++) {
          if (e.crashFirstApp ? !counts[k] : k) continue;
          let base = 0;
          let q = 0;
          for (let j = 0; j < counts.length; j++) {
            const n = counts[j] - (e.crashFirstApp && j === k ? 1 : 0);
            if (!n) continue;
            const u = inside / alive / caps[j];
            if (u > 1) full = true;
            base += n * bases[j];
            q = Math.max(q, wait(u, SPECS[s.appKinds[j]].serviceMs!));
          }
          ms = Math.max(ms, base / alive + q);
        }
        const upTo = front + (inside / all) * (ms + e.extraMs);
        if (full || upTo >= goal) { at += C * Q * D; continue; }
        for (let ci = 0; ci < C; ci++) {
          const cache = s.caches[ci] && SPECS[s.caches[ci]!];
          const cu = cache ? reads / cache.capacity! : 0;
          const cms = cache ? (reads / all) * wait(cu, cache.serviceMs!) : 0;
          const toDb = reads * (1 - hits[ci]);
          for (let qi = 0; qi < Q; qi++) {
            const qms = qi ? (writes / all) * (3 + wait(writes / 400, 3)) : 0;
            const dbW = qi ? writes * 0.5 : writes;
            for (let di = 0; di < D; di++, at++) {
              const d = db[di];
              if (!d) continue;
              const cap = cache ? d.free : d.locked;
              const ru = toDb / cap.total;
              const u = ru + dbW / d.writeCap;
              if (u > 1) continue;
              const lat = upTo + cms + qms + ((ru * cap.readCap + (qi ? 0 : writes)) / all) * wait(u, d.ms) + (d.copies ? d.copies * ((ru * cap.copy) / all) * wait(ru, 25) : 0);
              if (Math.round(lat) < goal) ok[at] = 1;
            }
          }
        }
      }
    }
  }
  return ok;
}

export const NEVER = 1e9;
/** g[b] = min_{b'} (b→b' parası + f[b']): boyut boyut en küçük toplam. */
function reach(s: Space, f: Float32Array): Float32Array {
  const dims = dimsOf(s);
  let from = f;
  let step = 1;
  for (let d = dims.length - 1; d >= 0; d--) {
    const n = dims[d];
    const c = s.cost[d];
    const to = new Float32Array(s.size);
    const block = step * n;
    for (let o = 0; o < s.size; o += block)
      for (let i = 0; i < step; i++)
        for (let a = 0; a < n; a++) {
          let best = NEVER;
          for (let b = 0; b < n; b++) {
            const v = from[o + i + b * step] + c[a * n + b];
            if (v < best) best = v;
          }
          to[o + i + a * step] = best;
        }
    from = to;
    step = block;
  }
  return from;
}

const memo = new Map<string, Float32Array[]>();
/**
 * after[i][b]: i. dalgaya b kurulumuyla girince bölümün sonuna kadar gereken en az para. ±%2 sapmanın kötüsüne göre, kartsız ve soru ödülsüz.
 *   "purse"  o anda elde olması gereken para: sonraki ödüllerin karşıladığı harcama sayılmaz. Oyuncu bununla satın alır.
 *   "spend"  sonuna kadar harcanacak para, ödüller düşülmeden. Kartın değeri bununla ölçülür.
 */
export function moneyAfter(sc: Scenario, mods: Mods, what: "purse" | "spend" = "purse"): Float32Array[] {
  const key = [what, sc.id, mods.appBonus, mods.dbRead, mods.cacheHit, mods.warm, mods.lbMsCut].join();
  const hit = memo.get(key);
  if (hit) return hit;
  const s = spaceOf(sc);
  const after: Float32Array[] = [];
  let next: Float32Array | null = null;
  for (let i = sc.waves.length - 1; i >= 0; i--) {
    const ok = passes(s, sc.waves[i], mods, 0.02);
    const need: Float32Array | null = next && reach(s, next);
    const f = new Float32Array(s.size);
    for (let b = 0; b < s.size; b++) f[b] = !ok[b] ? NEVER : !need ? 0 : what === "purse" ? Math.max(0, need[b] - sc.waves[i].reward) : Math.min(NEVER, need[b]);
    after[i] = next = f;
  }
  memo.set(key, after);
  return after;
}

const okMemo = new Map<string, Uint8Array[]>();
/** Kartsız en ucuz oyun: baştan gereken en az para (`start`) ya da en az toplam harcama (`total`). `ban`: bu araç satılmasaydı. */
export function cheapestGame(sc: Scenario, what: "start" | "total", ban?: ComponentKind): number {
  const s = spaceOf(sc);
  let ok = okMemo.get(sc.id);
  if (!ok) okMemo.set(sc.id, (ok = sc.waves.map((w) => passes(s, w, baseMods(sc.cacheHit), 0.02))));
  const dims = dimsOf(s);
  const uses = new Uint8Array(s.size);
  if (ban) for (let b = 0; b < s.size; b++) {
    let x = b;
    const at = [0, 0, 0, 0, 0, 0];
    for (let d = 5; d >= 0; d--) { at[d] = x % dims[d]; x = Math.floor(x / dims[d]); }
    const has = s.edges[at[0]] === ban || s.lbs[at[1]] === ban || s.apps[at[2]][s.appKinds.indexOf(ban)] > 0 || s.caches[at[3]] === ban || (ban === "kafka" && s.queues[at[4]] > 0) || s.dbs[at[5]].kind === ban || (ban === "replica" && s.dbs[at[5]].copies > 0);
    if (has) uses[b] = 1;
  }
  let next: Float32Array | null = null;
  for (let i = sc.waves.length - 1; i >= 0; i--) {
    const need: Float32Array | null = next && reach(s, next);
    const f = new Float32Array(s.size);
    for (let b = 0; b < s.size; b++) f[b] = !ok[i][b] || uses[b] ? NEVER : !need ? 0 : what === "start" ? Math.max(0, need[b] - sc.waves[i].reward) : Math.min(NEVER, need[b]);
    next = f;
  }
  return Math.round(reach(s, next!)[0]);
}

/* ------------------------------------------------------------------ */
/* 3. Oyuncular: gerçek motorda, gerçek kurallarla oynar                */
/* ------------------------------------------------------------------ */

const go = (r: Run, ...a: Action[]) => a.reduce((x, y) => reduceRun(x, y), r);
type Owned = { counts: Map<ComponentKind, number>; /** Türün satılınca getireceği paralar, büyükten küçüğe. */ back: Map<ComponentKind, number[]> };
export function owned(run: Run): Owned {
  const counts = new Map<ComponentKind, number>();
  const back = new Map<ComponentKind, number[]>();
  for (const n of run.board.nodes.slice(1)) {
    counts.set(n.kind, (counts.get(n.kind) ?? 0) + 1);
    back.set(n.kind, [...(back.get(n.kind) ?? []), n.boughtWave === run.waveIndex ? n.paid : Math.floor(n.paid / 2)].sort((a, b) => b - a));
  }
  return { counts, back };
}
/** Eldekinden `kind` türünden `to` tane kalacak biçimde geçmenin gerçek parası. */
function moveCost(o: Owned, kind: ComponentKind, to: number): number {
  const have = o.counts.get(kind) ?? 0;
  if (to >= have) return (to - have) * priceOf(kind);
  return -(o.back.get(kind) ?? []).slice(0, have - to).reduce((a, b) => a + b, 0);
}
/** Her boyutun her seçeneği için eldekinden geçme parası. Satılacak bir şey kalmışsa satılmış sayılır. */
function costsFrom(s: Space, o: Owned): number[][] {
  const only = (kinds: (ComponentKind | undefined)[], to?: ComponentKind) => kinds.reduce((sum, k) => sum + (k ? moveCost(o, k, k === to ? 1 : 0) : 0), 0);
  return [
    s.edges.map((to) => only(s.edges, to)),
    s.lbs.map((to) => only(s.lbs, to)),
    // Bağlanmayan sunucu satılmak zorunda değil: bedava olan durur
    s.apps.map((n) => s.appKinds.reduce((sum, k, i) => sum + moveCost(o, k, n[i]), 0)),
    s.caches.map((to) => only(s.caches, to)),
    s.queues.map((to) => (s.queues.length > 1 ? moveCost(o, "kafka", to) : 0)),
    s.dbs.map((to) => [...new Set(s.dbs.map((d) => d.kind))].reduce((sum, k) => sum + (k ? moveCost(o, k, k === to.kind ? 1 : 0) : 0), 0) + (s.dbs.some((d) => d.copies) ? moveCost(o, "replica", to.copies) : 0)),
  ];
}
type Move = { total: number; now: number; index: number };
const moves = new WeakMap<Float32Array, Map<string, Move>>();
/** Bütün hedefler içinde (geçiş parası + sonrası) en küçük olan; eşitlikte şimdi az harcayan. `cap`: eldeki para. `purse`: hedeften sonra elde kalması gereken para. */
export function cheapest(s: Space, o: Owned, after: Float32Array, cap = Infinity, purse?: Float32Array): Move {
  const c = costsFrom(s, o);
  const key = `${cap}|${!!purse}|${c.join("|")}`;
  let seen = moves.get(after);
  if (!seen) moves.set(after, (seen = new Map()));
  const known = seen.get(key);
  if (known) return known;
  const [E, L, A, C, Q, D] = dimsOf(s);
  let best: Move = { total: NEVER, now: NEVER, index: -1 };
  let at = 0;
  for (let e = 0; e < E; e++) for (let l = 0; l < L; l++) for (let a = 0; a < A; a++) {
    const front = c[0][e] + c[1][l] + c[2][a];
    for (let k = 0; k < C; k++) for (let q = 0; q < Q; q++) for (let d = 0; d < D; d++, at++) {
      const rest = after[at];
      if (rest >= NEVER) continue;
      const now = front + c[3][k] + c[4][q] + c[5][d];
      const total = now + rest;
      if (now + (purse?.[at] ?? 0) <= cap && (total < best.total - 1e-6 || (total < best.total + 1e-6 && now < best.now))) best = { total, now, index: at };
    }
  }
  seen.set(key, best);
  return best;
}

/** Tahtayı hedef kuruluma getirir: fazlayı sat, eksiği al, baştan bağla. Her adım oyunun kendi kurallarından geçer. */
export function build(run: Run, target: Build): Run {
  const want = new Map<ComponentKind, number>();
  for (const k of [target.edge, target.lb, ...target.apps, target.cache, ...Array<ComponentKind>(target.queues ?? 0).fill("kafka"), target.db, ...Array<ComponentKind>(target.replicas ?? 0).fill("replica")]) if (k) want.set(k, (want.get(k) ?? 0) + 1);
  let r = run;
  const o = owned(run);
  for (const [kind, have] of o.counts) {
    const spare = r.board.nodes.filter((n) => n.kind === kind).sort((a, b) => refundFor(r, b.id) - refundFor(r, a.id));
    for (const n of spare.slice(0, Math.max(0, have - (want.get(kind) ?? 0)))) if (refundFor(r, n.id) > 0) r = go(r, { type: "remove", id: n.id });
  }
  for (const [kind, n] of want) for (let i = r.board.nodes.filter((x) => x.kind === kind).length; i < n; i++) {
    const next = go(r, { type: "place", kind });
    if (next.notice?.tone === "error") throw new Error(`${run.scenario}: ${next.notice.text}`);
    r = next;
  }
  return wire(r, target);
}
function wire(r: Run, target: Build): Run {
  r = { ...r, board: { ...r.board, links: [] } };
  const left = new Map<ComponentKind, string[]>();
  for (const n of r.board.nodes) left.set(n.kind, [...(left.get(n.kind) ?? []), n.id]);
  const take = (k?: ComponentKind) => (k ? left.get(k)?.shift() : undefined);
  const [edge, lb] = [take(target.edge), take(target.lb)];
  const apps = target.apps.map((k) => take(k)!);
  const [cache, queue, db] = [take(target.cache), target.queues ? take("kafka") : undefined, take(target.db)!];
  const links: [string, string][] = [];
  let front: string = CLIENT_ID;
  for (const id of [edge, lb]) if (id) { links.push([front, id]); front = id; }
  for (const a of apps) links.push([front, a], [a, db], ...(cache ? [[a, cache] as [string, string]] : []), ...(queue ? [[a, queue] as [string, string]] : []));
  if (queue) links.push([queue, db]);
  for (let i = 0; i < (target.replicas ?? 0); i++) links.push([db, take("replica")!]);
  for (const [from, to] of links) {
    const next = go(r, { type: "connect", from, to });
    if (next.notice?.tone === "error") throw new Error(next.notice.text);
    r = next;
  }
  return { ...r, notice: null };
}

/**
 * planner: bütün dalgaları bilir, her kurulumda elinde en çok parayı bırakır (sonraki ödüllere güvenir).
 * saver:   bütün dalgaları bilir, bölüm boyunca en az parayı harcar.
 * careful: yalnız sıradaki dalgaya bakar, en ucuz kurulumu alır, tahminin %2 üstüne pay bırakır.
 * trusting: careful gibi, ama tahmin yeşil olur olmaz başlatır.
 */
export type Style = "planner" | "saver" | "careful" | "trusting";
const tableOf = (sc: Scenario, mods: Mods, i: number, style: Style, what?: "purse" | "spend") => (style === "planner" || style === "saver" ? moneyAfter(sc, mods, what)[i] : stepTable(sc, mods, i, style === "careful" ? 0.02 : 0));
/** Kart olmadan ya da `card` alınınca, sıradaki dalgadan sona kadar gereken para (bugünkü tahtadan). */
export function needed(run: Run, waveIndex: number, mods: Mods, gift: ComponentKind | undefined, style: Style): number {
  const sc = scenarioOf(run);
  const s = spaceOf(sc);
  const o = owned({ ...run, waveIndex });
  const f = tableOf(sc, mods, waveIndex, style, "spend");
  const plain = cheapest(s, o, f).total;
  if (!gift) return plain;
  o.counts.set(gift, (o.counts.get(gift) ?? 0) + 1);
  o.back.set(gift, [...(o.back.get(gift) ?? []), 0]);
  return Math.min(plain, cheapest(s, o, f).total);
}
const steps = new Map<string, Float32Array>();
/** Yalnız sıradaki dalgaya bakan oyuncunun tablosu: tahmin yeşilse 0. */
function stepTable(sc: Scenario, mods: Mods, i: number, variation: number): Float32Array {
  const key = [sc.id, i, variation, mods.appBonus, mods.dbRead, mods.cacheHit, mods.warm, mods.lbMsCut].join();
  let f = steps.get(key);
  if (!f) {
    const ok = passes(spaceOf(sc), sc.waves[i], mods, variation);
    steps.set(key, (f = Float32Array.from(ok, (x) => (x ? 0 : NEVER))));
  }
  return f;
}

/** Kartın para değeri: bölümün sonuna kadar kaç dolar az harcanır? (careful, trusting: yalnız sıradaki dalgada.) */
export function worth(run: Run, card: CardId, style: Style = "planner"): number {
  if (card === "funding") return FUNDING;
  const w = run.waveIndex + 1;
  return needed(run, w, run.mods, undefined, style) - needed(run, w, applyMods(run.mods, card), card === "freeServer" ? giftServer(run.board) : undefined, style);
}
/** Denenen kart kuralı: yatırımın tutarı. `ordinary` içindeki `after` olarak kullanılır. */
export const newRules = (o: { funding?: number }) => (r: Run, card: CardId): Run => (card === "funding" ? { ...r, budget: r.budget + (o.funding ?? FUNDING) - FUNDING } : r);

export type Seat = { run: Run; offer: CardId[]; /** Uygun her kartın oyuncunun gözüyle değeri ($). */ values: Partial<Record<CardId, number>>; picked: CardId };
export type Played = { won: boolean; run: Run; seats: Seat[] };
export type Options = { style: Style; seed: number; /** Hiç kart alınmaz. */ noCards?: boolean; /** Denenen kart kuralı. */ rules?: { funding?: number } };
/** Bir koşuyu baştan sona oynar. Kart önünde bütün uygun kartların değerini de not eder. */
export function play(sc: Scenario, o: Options): Played {
  const s = spaceOf(sc);
  let r = go(newRun(o.seed), { type: "start", scenario: sc.id });
  const seats: Seat[] = [];
  const price = (run: Run, c: CardId) => (c === "funding" ? o.rules?.funding ?? FUNDING : worth(run, c, o.style));
  while (r.phase !== "won" && r.phase !== "lost") {
    if (r.phase === "build") {
      const purse = tableOf(sc, r.mods, r.waveIndex, o.style);
      const mine = owned(r);
      let t: Move = { total: NEVER, now: NEVER, index: -1 };
      if (o.style === "saver") t = cheapest(s, mine, tableOf(sc, r.mods, r.waveIndex, o.style, "spend"), r.budget, purse);
      if (t.index < 0) t = cheapest(s, mine, purse, r.budget);
      // Sonuna kadar yetmiyor: hiç değilse bu dalgayı geçen en ucuz kurulum
      if (t.index < 0) {
        const one = stepTable(sc, r.mods, r.waveIndex, 0.02);
        t = cheapest(s, mine, one, r.budget);
      }
      if (t.index < 0) return { won: false, run: r, seats };
      r = go(build(r, planAt(s, t.index)), { type: "test" });
    } else if (r.phase === "question") r = go(r, { type: "continue" });
    else {
      if (o.noCards) { r = { ...r, phase: "build", waveIndex: r.waveIndex + 1, offer: [] }; continue; }
      const values = Object.fromEntries(eligibleCards(r.board, r.picked).map((c) => [c, price(r, c)])) as Seat["values"];
      const order: readonly string[] = CARD_ORDER;
      const best = [...r.offer].sort((x, y) => values[y]! - values[x]! || order.indexOf(x) - order.indexOf(y))[0];
      seats.push({ run: r, offer: r.offer, values, picked: best });
      r = go(r, { type: "pick", card: best });
      if (o.rules) r = newRules(o.rules)(r, best);
    }
  }
  return { won: r.phase === "won", run: r, seats };
}

/* ------------------------------------------------------------------ */
/* 4. Sıradan oyuncu: tests/autoplay.ts gibi adım adım iyileştirir       */
/* ------------------------------------------------------------------ */

/**
 * Kart seçme biçimi:
 *   smart   her kartı sıradaki dalgada dener, veri katmanını da düşünür (tests/autoplay.ts ile aynı kural)
 *   preview yalnız kartın üstündeki önizlemeye bakar
 *   first   ilk kartı alır (rastgele seçim gibi)
 *   none    kart almaz
 */
export type Policy = "smart" | "preview" | "first" | "none";
export type Ordinary = { won: boolean; run: Run; seats: Run[]; picks: (CardId | undefined)[] };

/** Kalan dalgalarda veri katmanının en yüksek doluluğu; %85 altı 0 sayılır (tests/autoplay.ts ile aynı). */
function dataPressure(r: Run): number {
  const sc = scenarioOf(r);
  let worst = 0;
  for (const wave of sc.waves.slice(r.waveIndex)) {
    const f = forecast(r.board, wave, r.mods, sc.latencyGoalMs);
    if (!f) return 9;
    for (const [id, l] of Object.entries(f.loads)) if (/postgres|mysql|sqlite|redis/.test(id)) worst = Math.max(worst, l.util);
  }
  return worst < 0.85 ? 0 : worst;
}
const less = (a: number[], b: number[]) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i]; return false; };
const taking = (r: Run, card: CardId) => go({ ...r, offer: [card] }, { type: "pick", card });
function choose(r: Run, offer: CardId[], policy: Policy, after: (r: Run, card: CardId) => Run = (x) => x): CardId | undefined {
  if (policy === "none" || !offer.length) return undefined;
  if (policy === "first") return offer[0];
  let best: CardId | undefined;
  let bestKey = [Infinity];
  for (const card of offer) {
    const next = after(taking(r, card), card);
    let key: number[];
    if (policy === "preview") key = [Math.round(badness(next)), card === "funding" ? 0 : 1];
    else {
      const after = improve(rewire(next));
      key = [badness(after) >= 1000 ? 1 : 0, Math.round(dataPressure(after) * 20), -after.budget];
    }
    if (!best || less(key, bestKey)) { best = card; bestKey = key; }
  }
  return best;
}
export function ordinary(sc: Scenario, seed: number, policy: Policy, o: { /** Sunulsa da alınmaz. */ ban?: CardId; force?: CardId; budget?: number; /** Dalga i geçilince eklenen para (soru ödülü). */ bonus?: (wave: number) => number; /** Kartın etkisini değiştirerek denemek için: kart alındıktan sonraki koşu. */ after?: (r: Run, card: CardId) => Run; /** Baştan değil, kartı `take` olan bu andan sürdür. */ from?: { seat: Run; take: CardId } } = {}): Ordinary {
  let r = o.from ? { ...o.from.seat, offer: [o.from.take] } : go(newRun(seed), { type: "start", scenario: sc.id });
  r = { ...r, budget: r.budget + (o.budget ?? 0) };
  const seats: Run[] = [];
  const picks: (CardId | undefined)[] = [];
  while (r.phase !== "won" && r.phase !== "lost") {
    if (r.phase === "build") {
      const b = improve(r);
      const t = go(b, { type: "test" });
      if (t.phase === "build") return { won: false, run: b, seats, picks };
      r = t;
    } else if (r.phase === "question") r = go(r, { type: "continue" });
    else {
      r = { ...r, budget: r.budget + (o.bonus?.(r.waveIndex) ?? 0) };
      seats.push(r);
      const offer = r.offer.filter((c) => c !== o.ban);
      const card = o.force && offer.includes(o.force) ? o.force : choose(r, offer, policy, o.after);
      picks.push(card);
      if (!card) r = { ...r, phase: "build", waveIndex: r.waveIndex + 1, offer: [] };
      else {
        r = taking(r, card);
        r = rewire(o.after ? o.after(r, card) : r);
      }
    }
  }
  return { won: r.phase === "won", run: r, seats, picks };
}

/* ------------------------------------------------------------------ */
/* 5. Yeni 26 bölüm: README.md'deki formüllerle ayrı bir hesap.         */
/*    levels/engine.ts'e bakılmadan yazıldı, onunla karşılaştırıldı.    */
/* ------------------------------------------------------------------ */

export const LEVEL_DATA: Readonly<Record<string, LevelData>> = {
  "weather-api": weatherApi,
  "pastebin": pastebin,
  "office-portal": officePortal,
  "url-shortener": urlShortener,
  "public-api": publicApi,
  "notification": notification,
  "photo-meta": photoMeta,
  "news-feed": newsFeed,
  "ticketing": ticketing,
  "chat": chat,
  "nearby": nearby,
  "telemetry": telemetry,
  "leaderboard": leaderboard,
  "autocomplete": autocomplete,
  "video": video,
  "file-sync": fileSync,
  "web-crawler": webCrawler,
  "flash-sale": flashSale,
  "release-day": releaseDay,
  "supply-chain": supplyChain,
  "ledger": ledger,
  "order-events": orderEvents,
  "ad-clicks": adClicks,
  "message-archive": messageArchive,
  "monolith-split": monolithSplit,
  "global-launch": globalLaunch,
};
export type Parts = Partial<Record<ComponentKind, number>>;
export type Proof = { run: Parts[]; rows: { util: number; top: string; latency: number; spent: number; available: number }[]; loses: { name: string; build: Parts; wave: number }[] };
export const PROOF = proof as unknown as Record<string, Proof>;
const DOCS = path.join(process.cwd(), "docs/arena/levels");
const docs = new Map<string, string>();
/** Bölümün tasarım belgesi. */
const docOf = (id: string) => {
  if (!docs.has(id)) docs.set(id, readFileSync(path.join(DOCS, readdirSync(DOCS).find((f) => f.slice(3) === `${id}.md`)!), "utf8"));
  return docs.get(id)!;
};
/** Bir dalganın faturası: sabit sayı ya da en iyi ayarla kesilen tutar. */
const billOf = (id: string) => {
  const fee = LEVEL_DATA[id].bill!.perWave;
  return typeof fee === "number" ? fee : fee({ dial: bestDial(id), card: () => false } as unknown as Sym);
};
/** İkinci yıldızın para sınırı ("Do it for $X or less"). */
export const starLimit = (id: string) => Number(/^- ★★ .*?\$(\d+)/m.exec(docOf(id))![1]);
export const checkpointsOf = (id: string) => [...docOf(id).matchAll(/^### Checkpoint after wave (\d+)/gm)].map((m) => Number(m[1]));
/** Yazılmış bölümde belgede ✔ ile işaretli ayar; yazılmamış bölümde "". */
const bestDial = (id: string) => {
  const options = LEVELS[id]?.dial?.options;
  const marks = [...(docOf(id).split("\n## Dial\n")[1]?.split(/\n## /)[0] ?? "").matchAll(/^- (✔ )?\*\*/gm)];
  return options?.[marks.findIndex((m) => m[1])]?.id ?? "";
};

/** Bölüm kartının etkisi: tasarım belgesindeki cümlenin sayıya çevrilmiş hali. */
export type Twist = {
  /** Etkisi silinen olaylar. */ calm?: string[];
  users?: number; bots?: number; hit?: number; edge?: number; /** Yalnız bu olayda geçerli ek değerler. */ x?: { on: string; to: Record<string, number> };
  model?: (m: Model, s: Sym) => Model;
  appBonus?: number; dbRead?: number; dbWrite?: number; warm?: boolean; lbCut?: number;
  free?: Parts; /** Bedava sunucu: türü tahtaya bağlıdır (given). */ server?: boolean; cash?: number; billCut?: number;
  /** Yazılmış bölümün kendi kartı ve ayarı (id). */ card?: string; dial?: string;
};
export type Reading = { util: number; top: string; latency: number; broken: number[]; utils: Record<string, number> };

export function levelWave(id: string, have: Parts, i: number, o: { variation?: number; twist?: Twist } = {}): Reading {
  const d = LEVEL_DATA[id];
  const w = d.waves[i];
  const tw = o.twist ?? {};
  const calm = tw.calm?.includes(w.event) ?? false;
  const e = eventEffect(calm ? undefined : w.event);
  const n = (k: ComponentKind) => have[k] ?? 0;
  const kinds = (Object.keys(have) as ComponentKind[]).filter((k) => n(k) > 0);
  const U = (w.requests / 10) * (w.spike + (o.variation ?? 0)) * (tw.users ?? 1);
  const r = w.readShare + e.readShareDelta;
  const bots = e.botExtra * (tw.bots ?? 1);
  const cache = n("redis") > 0 || n("memcached") > 0;
  const base = Math.min(0.95, d.cacheHit + (tw.hit ?? 0));
  let hit = clamp(base + (tw.warm ? 0 : e.cacheHitDelta) + (e.hotKey ? 0.15 : 0) - (n("memcached") && !n("redis") ? 0.1 : 0), 0, 0.95);
  let dbMult = e.dbCapMult;
  if (!cache && !d.noCacheModel) { hit = 0; if (e.hotKey) dbMult *= 0.85; }
  const B = U * bots * kinds.reduce((f, k) => f * (1 - (SPECS[k].botFilter ?? 0)), 1);
  const s: Sym = {
    wave: i + 1, event: calm ? undefined : w.event, U, B, P: U + B, RAW: U * (1 + bots), r, w: 1 - r, hit,
    edge: n("cdn") ? (tw.edge ?? d.edgeShare) * base : 0, n, x: (k) => (tw.x?.on === w.event ? tw.x?.to[k] : undefined) ?? w.x?.[k] ?? 0,
    job: (a) => (a * 10) / (10 + d.drainSeconds), dial: tw.dial ?? bestDial(id), card: (c) => tw.card === c,
  };
  const m = tw.model ? tw.model(d.model(s), s) : d.model(s);
  const utils: Record<string, number> = {};
  const never: Reading = { util: 9, top: "none", latency: 9999, broken: [], utils };
  const old = d.prebuilt as Parts | undefined;
  const off = s.event === "legacyOff"; // hazır duran eski parçalar kapanır
  let appMs = 0;
  let paused = 0;
  if (m.app !== undefined) {
    let apps = kinds.filter((k) => SPECS[k].role === "app").flatMap((k) => Array<ComponentKind>(n(k)).fill(k));
    if (apps.length > 1 && !kinds.some((k) => SPECS[k].role === "lb")) return never;
    if (e.crashFirstApp) apps = apps.slice(1); // ilk alınan; `have` alış sırasındadır
    if (off) apps = apps.filter((k) => !old?.[k]);
    if (!apps.length) return never;
    const each = m.app / apps.length;
    utils.servers = Math.max(...apps.map((k) => each / ((SPECS[k].capacity! + (tw.appBonus ?? 0)) * e.appCapMult * (SPECS[k].gc ? e.nodeCapMult : 1))));
    appMs = apps.reduce((a, k) => a + SPECS[k].baseMs!, 0) / apps.length + Math.max(...apps.map((k) => wait(each / ((SPECS[k].capacity! + (tw.appBonus ?? 0)) * e.appCapMult * (SPECS[k].gc ? e.nodeCapMult : 1)), SPECS[k].serviceMs!)));
    paused = apps.filter((k) => SPECS[k].gc).length / apps.length;
  }
  let dbMs = 0;
  if (m.db) {
    const dbs = d.dbKinds.filter((k) => n(k) > 0 && !(off && old?.[k]));
    if (!dbs.length) return never;
    const f = d.dbFactor ?? 1;
    dbs.forEach((k, j) => {
      const alive = (d.dbRing ? n(k) : 1) - (calm ? 0 : w.dbDown ?? 0);
      utils[k] = alive <= 0 ? 9 : (m.db!.reads * f) / ((SPECS[k].readCapacity! * alive * (1 + 0.9 * n("replica")) + (tw.dbRead ?? 0)) * dbMult) + (m.db!.writes * f) / ((SPECS[k].writeCapacity! * alive + (tw.dbWrite ?? 0)) * e.dbCapMult);
      if (!j) dbMs = (SPECS[k].baseMs ?? 0) + wait(utils[k], SPECS[k].serviceMs!);
    });
  }
  // Modelde adı geçmeyen yük dengeleyici de bütün trafiği taşır
  const parts: Parts = { ...Object.fromEntries(kinds.filter((k) => SPECS[k].role === "lb" || SPECS[k].role === "edge").map((k) => [k, s.RAW])), ...m.parts };
  for (const [k, load] of Object.entries(parts) as [ComponentKind, number][]) if (n(k) && SPECS[k].capacity) {
    const up = n(k) - (calm ? 0 : w.down?.[k] ?? 0);
    if (up <= 0 && load > 0) return never;
    utils[k] = load / (SPECS[k].capacity! * up);
  }
  // Bölge gecikmesini yalnız CDN'in yanıtlamadığı istekler görür.
  const inside = n("cdn") && m.path.some(([p]) => p === "cdn") ? (m.path.find(([p]) => p === "app")?.[1] ?? 1) : 1;
  let ms = (m.extraMs ?? 0) + e.extraMs * inside + e.nodeExtraMs * paused;
  const inFront = kinds.filter((k) => SPECS[k].role === "lb" && !m.path.some(([p]) => p === k)).map((k) => [k, m.path.find(([p]) => p === "app")?.[1] ?? 1] as const);
  for (const [k, weight] of [...m.path, ...inFront]) {
    if (k === "app") ms += weight * appMs;
    else if (k === "db") ms += weight * dbMs;
    else if (n(k)) ms += weight * (Math.max(0, (SPECS[k].baseMs ?? 0) - (SPECS[k].role === "lb" ? tw.lbCut ?? 0 : 0)) + wait(utils[k] ?? 0, SPECS[k].serviceMs ?? 0));
  }
  const top = Object.keys(utils).reduce((a, b) => ((utils[b] ?? 0) > (utils[a] ?? 0) ? b : a), "none");
  return { util: utils[top] ?? 0, top, latency: Math.round(ms), broken: d.rules.flatMap((rule, j) => ((rule.wave === 0 || rule.wave === i + 1) && !rule.ok(s) ? [j] : [])), utils };
}
export const levelPasses = (id: string, x: Reading, margin = 1) => x.util <= 1 * margin && (margin === 1 ? x.latency < LEVEL_DATA[id].latencyGoalMs : x.latency <= margin * LEVEL_DATA[id].latencyGoalMs) && !x.broken.length;

export type LevelRun = { ok: boolean; rows: (Reading & { spent: number; available: number })[]; spent: number; available: number; tightest: number };
/** Bir satın alma planını baştan sona dener. `from`: kartın alındığı dalga (bu dalgadan itibaren geçerli). */
export function levelRun(id: string, plan: readonly Parts[], o: { variation?: number; twist?: Twist; from?: number; margin?: number } = {}): LevelRun {
  const d = LEVEL_DATA[id];
  const have: Parts = { ...(d.prebuilt as Parts) };
  let available = d.budget;
  let spent = 0;
  let tightest = Infinity;
  let ok = true;
  const rows: LevelRun["rows"] = [];
  d.waves.forEach((w, i) => {
    const on = o.twist && i >= (o.from ?? 0) ? o.twist : undefined;
    if (o.twist && i === (o.from ?? 0)) {
      available += o.twist.cash ?? 0;
      for (const [k, c] of Object.entries(o.twist.free ?? {}) as [ComponentKind, number][]) have[k] = (have[k] ?? 0) + c;
    }
    for (const [k, c] of Object.entries(plan[i] ?? {}) as [ComponentKind, number][]) {
      have[k] = (have[k] ?? 0) + c;
      spent += c > 0 ? SPECS[k].cost * c : Math.floor(SPECS[k].cost / 2) * c; // eksi: yarı fiyatına satış
    }
    const x = levelWave(id, have, i, { variation: o.variation, twist: on });
    if (!levelPasses(id, x, o.margin) || spent > available) ok = false;
    tightest = Math.min(tightest, available - spent);
    rows.push({ ...x, spent, available });
    available += w.reward;
    if (d.bill && have[d.bill.kind] && i < d.waves.length - 1) spent += Math.max(0, billOf(id) - (on?.billCut ?? 0));
  });
  return { ok, rows, spent, available, tightest };
}

export type Plan = { spent: number; plan: Parts[] };
/**
 * En ucuz kazanan plan: her dalga +%2 sapmayla geçer, para hiçbir dalgada eksiye düşmez, hiçbir parça satılmaz.
 * Son dalgayı geçen bütün kurulumlar ucuzdan pahalıya denenir; önceki dalgalar onların alt kümeleriyle geçilebiliyorsa ilk bulunan en ucuzudur.
 * Tek sınır: tek başına %35'in altında kalan parçadan bir tane daha denenmez. `twist`: `from` dalgasından itibaren (kart: 1). `must`, `ban`: bu araçlar olsun, bu araç olmasın.
 */
export function cheapestPlan(id: string, o: { twist?: Twist; from?: number; must?: ComponentKind | ComponentKind[]; ban?: ComponentKind; upTo?: number; /** 1. dalgada alınan en güçlü sunucu bu tür olsun (hibe sunucu onun türünde gelir). */ strongest?: ComponentKind; /** Geçmenin yanında her dalgada istenen (üçüncü yıldız gibi). */ also?: (x: Reading, have: Parts, i: number) => boolean } = {}): Plan | null {
  const d = LEVEL_DATA[id];
  const final = d.waves.length - 1;
  const from = o.twist ? o.from ?? 1 : Infinity;
  const kinds = d.catalog.filter((k) => k !== o.ban).sort((a, b) => SPECS[b].cost - SPECS[a].cost);
  const price = kinds.map((k) => SPECS[k].cost);
  const ready = (d.prebuilt ?? {}) as Parts;
  const isApp = (k: ComponentKind) => SPECS[k].role === "app";
  const purse = d.waves.map((_, i) => d.budget + d.waves.slice(0, i).reduce((a, w) => a + w.reward, 0) + (i >= from ? o.twist!.cash ?? 0 : 0));
  /** `first`: tahtaya ilk konan sunucu türü; çökme onu düşürür. */
  const have = (count: readonly number[], first: number, i: number): Parts => {
    const h: Parts = { ...ready };
    if (first >= 0) h[kinds[first]] ??= 0;
    kinds.forEach((k, j) => { if (count[j]) h[k] = (h[k] ?? 0) + count[j]; });
    if (i >= from) for (const [k, n] of Object.entries(o.twist!.free ?? {}) as [ComponentKind, number][]) h[k] = (h[k] ?? 0) + n;
    return h;
  };
  const wins = (count: readonly number[], first: number, i: number) => {
    const h = have(count, first, i);
    const x = levelWave(id, h, i, { variation: 0.02, twist: i >= from ? o.twist : undefined });
    return levelPasses(id, x) && (!o.also || o.also(x, h, i));
  };

  // Geçme kurallarının istediği en az sayı ve denemeye değer en çok sayı
  const ruleHolds = (k: ComponentKind, n: number) => d.rules.every((rule) => {
    const at = (own: number) => rule.ok({ wave: 1, U: 1, B: 0, P: 1, RAW: 1, r: 0.5, w: 0.5, hit: 0, edge: 0, n: (x) => (x === k ? own : 9), x: () => 0, job: (a) => a, dial: bestDial(id), card: () => false });
    return !rule.wave || !at(9) || at(n);
  });
  const wanted = [o.must ?? []].flat();
  const free = (k: ComponentKind) => (ready[k] ?? 0) + (from <= final ? o.twist?.free?.[k] ?? 0 : 0);
  const least = kinds.map((k) => Math.max(wanted.includes(k) ? 1 : 0, [0, 1, 2].find((n) => ruleHolds(k, n + free(k))) ?? 3));
  const single = d.waves.map((_, i) => levelWave(id, have(kinds.map(() => 1), -1, i), i, { variation: 0.02 }).utils);
  const most = kinds.map((k, j) => {
    if (isApp(k)) return 9;
    if (d.dbKinds.includes(k)) return d.dbRing ? 8 : 1;
    if (k === "replica") return 2;
    const need = SPECS[k].capacity ? Math.max(...d.waves.map((w, i) => { const u = single[i][k] ?? 0; return Math.max(Math.ceil((u >= 9 ? 1 : u * 1.6) / 0.35), 1 + (w.down?.[k] ?? 0)); })) : 1;
    return Math.max(1, least[j], Math.min(6, need));
  });

  const ends: { count: number[]; cost: number; first: number }[] = [];
  const upTo = o.upTo ?? purse[final];
  const count = [...least];
  const readyApp = (Object.keys(ready) as ComponentKind[]).some(isApp);
  const grow = (j: number, cost: number) => {
    if (j === kinds.length) {
      const firsts = readyApp ? [] : kinds.flatMap((k, x) => (isApp(k) && count[x] ? [x] : []));
      for (const first of firsts.length ? firsts : [-1]) if (wins(count, first, final)) ends.push({ count: [...count], cost, first });
      return;
    }
    for (let n = least[j]; n <= most[j] && cost + (n - least[j]) * price[j] <= upTo; n++) {
      count[j] = n;
      grow(j + 1, cost + (n - least[j]) * price[j]);
    }
    count[j] = least[j];
  };
  grow(0, least.reduce((a, n, j) => a + n * price[j], 0));
  ends.sort((a, b) => a.cost - b.cost);

  // Bu kuruluma alışla varılabiliyor mu? Varılıyorsa o ana kadarki en az fatura ve bir önceki kurulum
  const billed = d.bill ? kinds.indexOf(d.bill.kind) : -1;
  type Way = { bills: number; before?: number[] } | null;
  const memo = new Map<string, Way>();
  const reached = (i: number, now: number[], first: number, cost: number): Way => {
    const key = `${first}|${i}|${now}`;
    const known = memo.get(key);
    if (known !== undefined) return known;
    let best: Way = null;
    if (cost <= purse[i] && (i || first < 0 || now[first]) && wins(now, first, i)) {
      if (!i) best = !o.strongest || strongestIn(Object.fromEntries(kinds.map((k, j) => [k, now[j]]))) === o.strongest ? { bills: 0 } : null;
      else {
        const old = [...now];
        const shrink = (j: number, left: number): boolean => {
          if (j === kinds.length) {
            const way = left <= purse[i - 1] ? reached(i - 1, [...old], first, left) : null;
            if (!way) return false;
            const bills = way.bills + (billed >= 0 && old[billed] ? Math.max(0, (d.bill!.perWave as number) - (i - 1 >= from ? o.twist!.billCut ?? 0 : 0)) : 0);
            if (cost + bills > purse[i] || (best && bills >= best.bills)) return false;
            best = { bills, before: [...old] };
            return !bills;
          }
          for (let n = now[j]; n >= 0; n--) {
            old[j] = n;
            if (shrink(j + 1, left - (now[j] - n) * price[j])) return true;
          }
          return false;
        };
        shrink(0, cost);
      }
    }
    memo.set(key, best);
    return best;
  };
  let best: Plan | null = null;
  for (const end of ends) {
    if (best && end.cost >= best.spent) break;
    const way = reached(final, end.count, end.first, end.cost);
    if (!way || (best && end.cost + way.bills >= best.spent)) continue;
    const plan: Parts[] = [];
    for (let i = final, now: number[] = end.count; i >= 0; i--) {
      const before: number[] = reached(i, now, end.first, now.reduce((a, n, j) => a + n * price[j], 0))!.before ?? kinds.map(() => 0);
      const order = kinds.map((_, j) => j).sort((x, y) => Number(y === end.first) - Number(x === end.first));
      plan.unshift(Object.fromEntries(order.flatMap((j) => (now[j] > before[j] ? [[kinds[j], now[j] - before[j]]] : []))));
      now = before;
    }
    best = { spent: end.cost + way.bills, plan };
  }
  return best;
}
/** İşi biten parçalar sonraki kurulumda yarı fiyatına satılırsa planın net maliyeti (soldan sağa, açgözlü). */
export function withSales(id: string, plan: readonly Parts[]): number {
  let now = plan.map((x) => ({ ...x }));
  for (let i = 1; i < now.length; i++) for (const k of LEVEL_DATA[id].catalog) for (;;) {
    const next = now.map((x, j) => (j === i ? { ...x, [k]: (x[k] ?? 0) - 1 } : x));
    const owned = now.slice(0, i + 1).reduce((a, x) => a + (x[k] ?? 0), 0);
    if ((now[i][k] ?? 0) > 0 || owned < 1 || !levelRun(id, next, { variation: 0.02 }).ok) break;
    now = next;
  }
  return levelRun(id, now).spent;
}

const db = (read: number, write: number) => (m: Model): Model => ({ ...m, db: m.db && { reads: m.db.reads * read, writes: m.db.writes * write } });
const part = (k: ComponentKind, f: number) => (m: Model): Model => ({ ...m, parts: { ...m.parts, [k]: (m.parts[k] ?? 0) * f } });
const both = (...fs: ((m: Model, s: Sym) => Model)[]) => (m: Model, s: Sym) => fs.reduce((a, f) => f(a, s), m);
/**
 * Belgelerdeki 51 bölüm kartının etkisi (docs/arena/levels/*.md → "Cards"). `null`: yazıldığı haliyle dalgayı geçmeye etkisi yok.
 * Sayısı belgede olmayanlar yorumdur; `guess` ile işaretlidir.
 */
/** Örnek koşusu bugünkü sayılarla (ya da +%2 ile) kaybeden bölümler için en küçük düzeltme. */
export const REPAIR: Record<string, readonly Parts[]> = {
  pastebin: PROOF.pastebin.run.map((x, i) => (i === 0 ? { ...x, redis: 1 } : i === 2 ? { ...x, redis: 0 } : x)),
  "photo-meta": PROOF["photo-meta"].run.map((x, i) => (i === 3 ? { ...x, node: 1 } : i === 4 ? { ...x, node: 0 } : x)),
  autocomplete: PROOF.autocomplete.run.map((x, i) => (i === 3 ? { ...x, go: 0, node: 2 } : i === 4 ? { ...x, node: 0 } : x)),
  "release-day": PROOF["release-day"].run.map((x, i) => (i === 0 ? { ...x, node: 1 } : i === 3 ? { ...x, node: 0 } : x)),
};
export const LEVEL_CARDS: Record<string, [title: string, twist: Twist | null, guess?: string][]> = {
  "weather-api": [["Stale while refresh", { card: "stale" }]],
  pastebin: [["Compression", { model: (m, s) => (s.n("minio") ? m : db(0.75, 0.75)(m)) }], ["Index + query tuning", { dbRead: 15, dbWrite: 8 }]],
  "office-portal": [["Fire drill", { calm: ["serverCrash"] }, "the server crash has no effect"], ["Spare parts", { server: true }]],
  "url-shortener": [["HAProxy keep-alive", { lbCut: 4 }], ["Reserved key block", null]],
  "public-api": [["Dark launch", null], ["Retry-After header", { x: { on: "retryStorm", to: { ab: 1 } } }]],
  notification: [["Priority lane", { calm: ["bigNewsletter"] }, "the big newsletter has no effect"], ["Prefetch = 1", { calm: ["providerSlow"] }, "the slow provider has no effect"]],
  "photo-meta": [["Lazy thumbnails", { model: part("thumbnailer", 0.5) }], ["Batch likes", { model: db(1, 0.7) }]],
  "news-feed": [["Active users only", { model: (m, s) => ({ ...part("fanout", 0.6)(m), parts: { ...m.parts, fanout: (m.parts.fanout ?? 0) * 0.6, redis: s.P * s.r + ((m.parts.redis ?? 0) - s.P * s.r) * 0.6 } }) }], ["Feed length 200", null]],
  ticketing: [["Verified fan list", { bots: 0.5 }], ["Seat map snapshot", { hit: 0.15 }]],
  chat: [["Reconnect with jitter", { calm: ["reconnectStorm"] }, "no gateway is lost"], ["Typing indicators off", { model: both(db(1, 0.85), part("nats", 0.85), part("snowflake", 0.85)) }]],
  nearby: [["Split the hot cell", { calm: ["hotCell"] }], ["Update only when moving", { model: (m, s) => {
    const cut = s.P * s.x("up") * 0.3;
    const quiet = s.n("geo-index") && s.n("kafka");
    return { ...m, db: { reads: m.db!.reads, writes: m.db!.writes - (quiet ? 0 : cut) }, parts: { ...m.parts, kafka: m.parts.kafka! - cut, "geo-index": m.parts["geo-index"]! - cut * (s.event === "hotCell" ? 2 : 1) } };
  } }]],
  telemetry: [["Drop unused labels", { calm: ["cardinality"] }], ["Batch size 500", { model: db(1, 0.8) }]],
  leaderboard: [["Top 10 in memory", { model: (m, s) => ({ ...m, parts: { ...m.parts, zset: m.parts.zset! - 0.4 * s.P * s.r * (s.event === "hotKey" ? 1.5 : 1) } }) }], ["Season archive", { dbRead: 15 }]],
  autocomplete: [["Wait 50 ms between letters", { users: 0.7 }], ["Longer TTL on the edge", { edge: 0.8 }]],
  video: [["Encode on demand", { model: part("encoder", 0.7) }], ["Off-peak fill", { billCut: 2 }]],
  "file-sync": [["Deduplicate across users", { model: both(part("minio", 0.75), part("block-server", 0.75)) }], ["Cold storage for old versions", { cash: 20 }]],
  "web-crawler": [["Crawl by importance", { users: 0.8 }], ["Contact page", { calm: ["slowSite"] }]],
  "flash-sale": [["Virtual queue for the sale", { users: 0.8 }], ["Rehearsal", null]],
  "release-day": [["Smaller releases", null], ["Error budget", null]],
  "supply-chain": [["Pinned versions", { model: part("sca", 0.7) }], ["Trusted base image", { model: part("image-scan", 0.5) }]],
  ledger: [["Second pair of eyes", null], ["Provider discount", { cash: 10 }, "$10 when the second adapter is bought"]],
  "order-events": [["Schema registry", null], ["Compacted topic", { model: (m, s) => (s.event === "replay" ? part("order-worker", 0.5)(m) : m) }]],
  "ad-clicks": [["Checkpoints every second", { calm: ["aggregatorCrash"] }], ["Split the hot ad", null]],
  "message-archive": [["Hinted handoff", null], ["Repair at night", null]],
  "monolith-split": [["Shadow reads", null], ["Two teams, two backlogs", { free: { "module-svc": 1 } }]],
  "global-launch": [["Region drill", { calm: ["regionDown"] }, "the second region keeps half of the load"], ["Follow the sun", { calm: ["dbBackup"] }]],
};
/** Genel kartların yeni bölümlerdeki karşılığı (aynı sayılar). */
export const GENERAL_TWIST: Partial<Record<CardId, Twist>> = { freeServer: { server: true }, appTune: { appBonus: 8 }, dbTune: { dbRead: 15, dbWrite: 8 }, cacheWarm: { hit: 0.15, warm: true } };
/** Parayla alınanların en güçlü sunucusu; yoksa Node.js (cards.ts giftServer'ın sayılarla yazılmışı). */
const strongestIn = (bought: Parts): ComponentKind =>
  (Object.entries(bought) as [ComponentKind, number][]).reduce<ComponentKind | null>((a, [k, n]) => (n > 0 && SPECS[k].role === "app" && (!a || SPECS[k].capacity! > SPECS[a].capacity!) ? k : a), null) ?? "node";
/** Kartın bu tahtaya verdikleri: bedava sunucu türünü bulur. */
const given = (twist: Twist, bought: Parts): Twist => (twist.server ? { ...twist, free: { [strongestIn(bought)]: 1 } } : twist);
/** Hibe sunucu bu bölümde sunulur mu: modelin sunucu yükü var ve Node.js satılıyor. */
const givesServer = (id: string) => LEVEL_DATA[id].catalog.includes("node") && LEVEL_DATA[id].model({ wave: 1, U: 1, B: 0, P: 1, RAW: 1, r: 0.5, w: 0.5, hit: 0, edge: 0, n: () => 1, x: () => 0, job: (a) => a, dial: bestDial(id), card: () => false }).app !== undefined;

/** Seçilmemesi gereken ayarların sayıya çevrilmiş hali; `null`: belge bir dalganın kaybedildiğini söyler (kural). */
export const LEVEL_DIALS: Record<string, [option: string, twist: Twist | null][]> = {
  "weather-api": [["10 seconds", { dial: "10s" }], ["1 hour", { dial: "1h" }]],
  "public-api": [["Fail closed", null], ["Local counters (half of the flood, only during the outage)", { x: { on: "counterOutage", to: { ab: 0.15 } } }],
    ["Local counters (half of the flood, always)", { model: (m, s) => {
      const f = (1 + s.x("ab") * 0.5) / (m.app! / s.U);
      return s.n("kong") && s.n("redis") ? { ...db(f, f)(m), app: m.app! * f } : m;
    } }]],
  "photo-meta": [["1 day", { model: part("thumbnailer", 3) }], ["No limit", null]],
  "news-feed": [["Push to everyone", { model: (m, s) => (s.event === "celebrity" ? { ...m, parts: { ...m.parts, fanout: m.parts.fanout! * 8, redis: s.P * s.r + (m.parts.redis! - s.P * s.r) * 8 } } : m) }],
    ["Pull when opened", { model: (m, s) => ({ ...m, db: { reads: s.P * s.r * 5, writes: m.db!.writes }, parts: { ...m.parts, fanout: 0, redis: s.P * s.r } }) }]],
  ticketing: [["None: check, then write", null], ["Optimistic lock", { model: (m, s) => (s.event === "onSale" ? db(1, 2 / 1.1)(m) : m) }]],
  nearby: [["City district", { model: (m, s) => ({ ...m, parts: { ...m.parts, "geo-index": m.parts["geo-index"]! + 2 * 1.3 * s.P * (1 - s.x("up")) * (s.event === "hotCell" ? 2 : 1) } }) }],
    ["One building", { model: (m, s) => ({ ...m, parts: { ...m.parts, "geo-index": m.parts["geo-index"]! + 3 * 1.3 * s.P * (1 - s.x("up")) * (s.event === "hotCell" ? 2 : 1) } }) }]],
  leaderboard: [["One set, no split", { model: (m, s) => ({ ...m, parts: { ...m.parts, zset: m.parts.zset! * Math.max(1, s.n("zset")) } }) }],
    ["By user hash", { model: (m, s) => ({ ...m, parts: { ...m.parts, zset: m.parts.zset! + 2 * s.P * s.r * (s.event === "hotKey" ? 1.5 : 1) } }) }]],
  video: [["Everything", { billCut: -14, model: (m, s) => (s.n("cdn") ? { ...m, parts: { ...m.parts, cdn: s.P * 0.5, "stream-origin": 0, minio: s.P * s.x("up") * 4 } } : m) }],
    ["Nothing", { model: (m, s) => ({ ...m, parts: { ...m.parts, cdn: 0, "stream-origin": s.P * 0.5, minio: s.P * 0.5 + s.P * s.x("up") * 4 } }) }]],
  "file-sync": [["The whole file", { model: both(part("block-server", 3), part("minio", 3)) }], ["Changed blocks, 64 KB", { model: (m, s) => ({ ...m, db: { reads: m.db!.reads, writes: m.db!.writes + 7 * s.P * s.x("up") } }) }]],
  "flash-sale": [["Off", { model: (m, s) => (s.n("autoscaler") ? { ...m, app: m.app! / 0.7 } : m) }], ["By CPU load", null]],
  "release-day": [["1% for 1 minute", null], ["50% for 1 minute", {}]],
  "supply-chain": [["Report only", null], ["Block everything", { model: (m) => ({ ...m, parts: Object.fromEntries(Object.entries(m.parts).map(([k, v]) => [k, v! * 1.25])) }) }]],
  ledger: [["Do nothing", null], ["Retry with a new key", null]],
  "ad-clicks": [["0 seconds", null], ["5 minutes", null]],
  "message-archive": [["Write 1, read 1", null], ["Write 3, read 1", null]],
  "monolith-split": [["The checkout", null], ["Everything at once", null]],
};

/* ------------------------------------------------------------------ */
/* 6. Yeni bölümlerde kısa görüşlü oyuncu                                */
/* ------------------------------------------------------------------ */

const merge = (a: Twist, b: Twist): Twist => ({
  calm: [...(a.calm ?? []), ...(b.calm ?? [])], users: (a.users ?? 1) * (b.users ?? 1), bots: (a.bots ?? 1) * (b.bots ?? 1), hit: (a.hit ?? 0) + (b.hit ?? 0), edge: b.edge ?? a.edge, x: b.x ?? a.x,
  model: a.model && b.model ? both(a.model, b.model) : a.model ?? b.model, appBonus: (a.appBonus ?? 0) + (b.appBonus ?? 0), dbRead: (a.dbRead ?? 0) + (b.dbRead ?? 0), dbWrite: (a.dbWrite ?? 0) + (b.dbWrite ?? 0),
  warm: a.warm || b.warm, lbCut: Math.max(a.lbCut ?? 0, b.lbCut ?? 0), billCut: (a.billCut ?? 0) + (b.billCut ?? 0), card: b.card ?? a.card, dial: b.dial ?? a.dial,
});
/** Rafta nereye kadar bakıldı, bulunduysa hangi alım? Raf fiyata göre sıralı olduğu için her para tutarına yeter. */
const steps6 = new Map<string, { at: number; buy: Purchase | null }>();
type Purchase = [cost: number, parts: [ComponentKind, number][]];
let shelf: { id: string; list: Purchase[] } = { id: "", list: [] };
/** Bölümde en çok 7 parçalık bütün alımlar, ucuzdan pahalıya. */
function purchases(id: string): Purchase[] {
  if (shelf.id === id) return shelf.list;
  const d = LEVEL_DATA[id];
  const most = d.budget + d.waves.reduce((a, w) => a + w.reward, 0);
  const list: Purchase[] = [];
  const grow = (at: number, cost: number, size: number, parts: [ComponentKind, number][]) => {
    if (at === d.catalog.length) return void list.push([cost, parts]);
    const price = SPECS[d.catalog[at]].cost;
    for (let n = 0; size + n <= 7 && cost + n * price <= most; n++) grow(at + 1, cost + n * price, size + n, n ? [...parts, [d.catalog[at], n]] : parts);
  };
  grow(0, 0, 0, []);
  shelf = { id, list: list.sort((a, b) => a[0] - b[0]) };
  return shelf.list;
}
/** Yalnız sıradaki dalgayı (+%2 ile) geçiren en ucuz ek alım; en çok 7 parça, satış yok. Bulunamazsa null. */
function nextBuy(id: string, have: Parts, i: number, twist: Twist, names: string, money: number, margin: number): Parts | null {
  const key = `${margin}|${id}|${i}|${names}|${JSON.stringify(have)}`;
  const known = steps6.get(key) ?? { at: 0, buy: null };
  steps6.set(key, known);
  const list = purchases(id);
  for (; !known.buy && known.at < list.length && list[known.at][0] <= money; known.at++) {
    const all: Parts = { ...have };
    for (const [k, c] of list[known.at][1]) all[k] = (all[k] ?? 0) + c;
    if (levelPasses(id, levelWave(id, all, i, { variation: 0.02, twist }), margin)) known.buy = list[known.at];
  }
  return known.buy && known.buy[0] <= money ? (Object.fromEntries(known.buy[1]) as Parts) : null;
}
const costOf = (p: Parts) => (Object.entries(p) as [ComponentKind, number][]).reduce((a, [k, c]) => a + SPECS[k].cost * c, 0);
export type LevelPlay = { won: boolean; spent: number; waves: number; picks: string[] };
/**
 * Kartlar motorun kuralıyla sunulur: üç kart, uygun bölüm kartı varsa en az biri odur. `extra(wave)`: soru ödülü. `margin`: 0.75 ise en çok %75
 * doluluk ve gecikme hedefinin %75'i. `funding`: yatırım kartının tutarı. `gift(title)`: bölüm kartının yanında gelen para.
 */
export function levelPlayer(id: string, cards: "none" | "first" | "smart", seed = 1, o: { extra?: (wave: number) => number; margin?: number; funding?: number; gift?: (title: string) => number } = {}): LevelPlay {
  const { extra = () => 0, margin = 1, funding = FUNDING, gift = () => 0 } = o;
  const d = LEVEL_DATA[id];
  const have: Parts = { ...(d.prebuilt as Parts) };
  const rand = dice(seed * 1000 + d.number);
  const picks: string[] = [];
  const bought: Parts = {};
  let money = d.budget;
  let spent = 0;
  let twist: Twist = {};
  for (let i = 0; i < d.waves.length; i++) {
    // Pay bırakmak isteyen oyuncu, parası yetmeyince yalnız geçmeye bakar
    const add = nextBuy(id, have, i, twist, picks.join(), money, margin) ?? nextBuy(id, have, i, twist, picks.join(), money, 1);
    if (!add) return { won: false, spent, waves: i, picks };
    for (const [k, c] of Object.entries(add) as [ComponentKind, number][]) { have[k] = (have[k] ?? 0) + c; bought[k] = (bought[k] ?? 0) + c; }
    const cost = costOf(add);
    money -= cost;
    spent += cost;
    if (i === d.waves.length - 1) break;
    const bill = d.bill && have[d.bill.kind] ? Math.max(0, billOf(id) - (twist.billCut ?? 0)) : 0;
    money += d.waves[i].reward + extra(i + 1) - bill;
    spent += bill;
    if (cards === "none") continue;
    const m = d.model({ wave: 1, U: 1, B: 0, P: 1, RAW: 1, r: 0.5, w: 0.5, hit: 0, edge: 0, n: () => 1, x: () => 0, job: (a) => a, dial: bestDial(id), card: () => false });
    const max = (c: CardId, n: number) => picks.filter((p) => p === c).length < n;
    const general = CARD_ORDER.filter((c) => c === "funding" || (c === "freeServer" ? givesServer(id) && !LEVEL_CARDS[id].some(([, twist]) => twist?.server) : c === "appTune" ? m.app !== undefined && max(c, 2) : c === "dbTune" ? !!m.db && max(c, 2) : !!have.redis && !d.noCacheModel && max(c, 1)));
    const own = LEVEL_CARDS[id].filter(([title]) => !picks.includes(title));
    const mix = <X,>(xs: X[]) => xs.map((x) => [rand(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
    const offer: [string, Twist][] = [...mix(own).slice(0, Math.max(own.length ? 1 : 0, 3 - general.length)).map(([t, w]) => [t, { ...w, cash: (w?.cash ?? 0) + gift(t) }] as [string, Twist]), ...mix(general).map((c) => [c, c === "funding" ? { cash: funding } : GENERAL_TWIST[c]!] as [string, Twist])].slice(0, 3).map(([t, w]) => [t, given(w, bought)]);
    let pick = mix(offer)[0];
    if (cards === "smart") {
      // Sıradaki dalgada kaç dolar kazandırıyor? Eşitlikte para, sonra bölüm kartı.
      const after = (w: Twist, name: string) => {
        const h: Parts = { ...have };
        for (const [k, c] of Object.entries(w.free ?? {}) as [ComponentKind, number][]) h[k] = (h[k] ?? 0) + c;
        const buy = nextBuy(id, h, i + 1, merge(twist, w), [...picks, name].join(), money + (w.cash ?? 0), margin);
        return buy ? costOf(buy) - (w.cash ?? 0) * 0.5 : 1e6;
      };
      pick = offer.map((o) => [after(o[1], o[0]), o] as const).sort((a, b) => a[0] - b[0])[0][1];
    }
    picks.push(pick[0]);
    money += pick[1].cash ?? 0;
    for (const [k, c] of Object.entries(pick[1].free ?? {}) as [ComponentKind, number][]) have[k] = (have[k] ?? 0) + c;
    twist = merge(twist, pick[1]);
  }
  return { won: true, spent, waves: d.waves.length, picks };
}

/* ------------------------------------------------------------------ */
/* 7. Ölçümler ve çıktı                                                  */
/* ------------------------------------------------------------------ */

export const CLASSIC = SCENARIOS.filter((s) => !s.level);
const STYLES = ["planner", "saver", "careful", "trusting"] as const;
const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const pct = (x: number) => `${Math.round(x * 100)}%`;
const wins = (xs: { won: boolean }[]) => xs.filter((x) => x.won).length;

const variationOf = (seed: number, requests: number) => (((seed * 17 + requests) % 3) - 1) * 0.02;
/** Eski bölümlerin motoru: rastgele tahtalar elle hesapla, daha çok yükle ve bir Node.js fazlasıyla karşılaştırılır. */
const BOARDS = 25000;
function engineJob(part: number) {
  const rand = dice(part);
  const out = { cases: BOARDS, differ: 0, flipped: 0, stricter: 0, farthest: 0, down: 0, farms: 0, fuller: 0, slower: 0, lost: 0 };
  for (let i = 0; i < BOARDS; i++) {
    const { build: b, wave, mods, sc } = randomCase(rand);
    const seed = 1 + Math.floor(rand() * 3);
    const real = simulate(boardOf(b), wave, seed, mods, { latencyGoalMs: sc.latencyGoalMs });
    const mine = byHand(b, wave, mods, variationOf(seed, wave.requests));
    if (mine.fullest === Infinity) { if (real.survived) out.differ++; continue; }
    if (real.survived !== (mine.fullest <= 1 && Math.round(mine.latency) < sc.latencyGoalMs)) { out.flipped++; if (!real.survived) out.stricter++; }
    out.farthest = Math.max(out.farthest, Math.abs(real.bottleneck.util - mine.fullest) / mine.fullest);
    if (Math.abs(real.bottleneck.util - mine.fullest) > 0.002 * mine.fullest || Math.abs(real.latencyMs - mine.latency) > 1 + 0.02 * mine.latency) out.differ++;
    const now = simulate(boardOf(b), wave, 1, mods, { exact: true });
    const more = simulate(boardOf(b), { ...wave, requests: Math.round(wave.requests * 1.1) }, 1, mods, { exact: true });
    if (more.latencyMs < now.latencyMs || more.bottleneck.util < now.bottleneck.util - 1e-9) out.down++;
    if (!b.lb) continue;
    out.farms++;
    const wider = simulate(boardOf({ ...b, apps: [...b.apps, "node"], cached: b.cache && (b.cached ?? b.apps.length) + 1 }), wave, 1, mods, { exact: true });
    if (wider.bottleneck.util > now.bottleneck.util + 1e-9) out.fuller++;
    if (wider.latencyMs > now.latencyMs || wider.errors > now.errors) out.slower++;
    if (now.errors === 0 && now.latencyMs < sc.latencyGoalMs && (wider.errors > 0 || wider.latencyMs >= sc.latencyGoalMs)) out.lost++;
  }
  return out;
}

/** Yeni bölümlerin motoru: levelWave ile rastgele tahtalarda; örnek, düzeltilmiş, en ucuz ve kaybetmesi gereken kurulumlar 8 tohumda. */
async function modelJob() {
  const { standIns } = await import("../tests/arena/proof-levels");
  const levels = LEVELS as Record<string, LevelDef>;
  for (const [id, def] of Object.entries(await standIns())) levels[id] ??= def; // yazılmamış bölümler yer tutucuyla
  const mods = (id: string): Mods => ({ ...baseMods(LEVEL_DATA[id].cacheHit), edgeShare: LEVEL_DATA[id].edgeShare, dial: bestDial(id), cards: [] });
  /** `tidy`: boşta parça bırakan tahtayı atla. Oyun boşta parçayla başlatır ama levelWave onu da çalışıyor sayar. */
  const real = (id: string, parts: Parts, i: number, seed: number, tidy = false) => {
    const board = buildBoard(levels[id], Object.fromEntries(Object.entries(parts).filter(([, n]) => n)));
    const topo = analyze(board);
    return topo.valid && !(tidy && topo.idle.length) ? simulate(board, { ...LEVEL_DATA[id].waves[i], seconds: 10, label: "" }, seed, mods(id), { latencyGoalMs: LEVEL_DATA[id].latencyGoalMs }) : null;
  };
  const rand = dice(7);
  const seeds = range(8);
  let boards = 0;
  let differ = 0;
  const plans: { id: string; name: string; lost: string[] }[] = [];
  const survivors: string[] = [];
  for (const [id, p] of Object.entries(PROOF)) {
    const d = LEVEL_DATA[id];
    const whole: Parts = { ...(d.prebuilt as Parts) };
    for (const step of p.run) for (const [k, n] of Object.entries(step) as [ComponentKind, number][]) whole[k] = (whole[k] ?? 0) + n;
    for (let t = 0; t < 400; t++) {
      const b: Parts = {};
      for (const k of (Object.keys(whole) as ComponentKind[]).sort(() => rand() - 0.5)) { const n = whole[k]! + (rand() < 0.25 ? -1 : rand() < 0.3 ? 1 : 0); if (n > 0) b[k] = n; }
      if (rand() < 0.4) { const k = d.catalog[Math.floor(rand() * d.catalog.length)]; b[k] = (b[k] ?? 0) + 1; }
      if (Object.values(b).reduce((x, n) => x + n, 0) > 26) continue;
      const i = Math.floor(rand() * d.waves.length);
      const seed = 1 + Math.floor(rand() * 8);
      const e = real(id, b, i, seed, true);
      if (!e) continue;
      const mine = levelWave(id, b, i, { variation: variationOf(seed, d.waves[i].requests) });
      boards++;
      if (e.survived !== levelPasses(id, mine) || (mine.util !== 9 && e.latencyMs && (Math.abs(e.bottleneck.util - mine.util) > 1e-6 || Math.abs(e.latencyMs - mine.latency) > 1))) differ++;
    }
    const good = REPAIR[id] ?? p.run;
    const cheap = cheapestPlan(id, { upTo: levelRun(id, good).spent })!.plan;
    for (const [name, plan] of [["örnek", p.run], ...(id in REPAIR ? [["düzeltilmiş", good]] : []), ["en ucuz", cheap]] as [string, Parts[]][]) {
      const lost = seeds.flatMap((seed) => {
        const have: Parts = { ...(d.prebuilt as Parts) };
        for (let i = 0; i < d.waves.length; i++) {
          for (const [k, n] of Object.entries(plan[i] ?? {}) as [ComponentKind, number][]) have[k] = (have[k] ?? 0) + n;
          const e = real(id, have, i, seed);
          if (!e?.survived) return [`tohum ${seed}: dalga ${i + 1}, ${e ? `${pct(e.bottleneck.util)}, ${e.latencyMs} ms` : "geçersiz tahta"}`];
        }
        return [];
      });
      plans.push({ id, name, lost });
    }
    for (const l of p.loses) { const alive = seeds.filter((seed) => real(id, l.build, l.wave - 1, seed)?.survived); if (alive.length) survivors.push(`"${l.name}" (${id}): tohum ${alive.join(", ")}`); }
  }
  return { boards, differ, plans, survivors };
}

type Effect = { size: number[]; full: number[]; ms: number[] };
const effect = (): Effect => ({ size: [], full: [], ms: [] });
function cardsJob(sc: Scenario) {
  const without = (m: Mods, c: CardId): Mods => (c === "appTune" ? { ...m, appBonus: m.appBonus - 8 } : c === "dbTune" ? { ...m, dbRead: m.dbRead - 15, dbWrite: m.dbWrite - 8 } : c === "cacheWarm" ? { ...m, cacheHit: sc.cacheHit, warm: false } : m);
  const each = <X,>(f: (c: CardId) => X) => Object.fromEntries(CARD_ORDER.map((c) => [c, f(c)])) as Record<CardId, X>;
  const now = each(effect);
  const last = each(effect);
  const lastLost = each(() => 0);
  const record = (e: Effect, a: ReturnType<typeof forecast>, b: ReturnType<typeof forecast>) => {
    if (!a || !b || !a.bottleneck.util || !b.bottleneck.util) return;
    e.size.push(a.bottleneck.util / b.bottleneck.util - 1);
    e.full.push(b.bottleneck.util - a.bottleneck.util);
    e.ms.push(b.latencyMs - a.latencyMs);
  };
  const seeds = range(30);
  const usual = seeds.map((s) => ordinary(sc, s, "smart"));
  for (const u of usual) {
    for (const seat of u.seats) for (const c of eligibleCards(seat.board, seat.picked)) if (c !== "funding") {
      const wave = sc.waves[seat.waveIndex + 1];
      const b = rewire({ ...taking(seat, c), phase: "build" });
      record(now[c], forecast(rewire({ ...seat, phase: "build" }).board, wave, seat.mods, sc.latencyGoalMs), forecast(b.board, wave, b.mods, sc.latencyGoalMs));
    }
    if (!u.won) continue;
    const wave = sc.waves.at(-1)!;
    for (const c of new Set(u.picks)) if (c && c !== "funding") {
      const gift = c === "freeServer" ? u.run.board.nodes.find((n) => SPECS[n.kind].role === "app" && n.paid === 0) : undefined;
      if (c === "freeServer" && !gift) continue;
      const bare = gift ? rewire({ ...u.run, phase: "build", board: { ...u.run.board, nodes: u.run.board.nodes.filter((n) => n !== gift) } }).board : u.run.board;
      const before = forecast(bare, wave, without(u.run.mods, c), sc.latencyGoalMs);
      const after = forecast(u.run.board, wave, u.run.mods, sc.latencyGoalMs);
      record(last[c], before, after);
      if (before && !before.survived) lastLost[c]++;
    }
  }
  const few = range(24);
  const styles = Object.fromEntries(STYLES.map((style) => {
    const runs = few.map((seed) => play(sc, { seed, style }));
    const seats = runs.flatMap((r) => r.seats);
    const greens = runs.reduce((a, r) => a + r.run.history.length, 0);
    return [style, {
      best: [50, 40, 30, 25, 20].map((money) => seats.filter((x) => x.offer.includes("funding") && x.offer.every((c) => c === "funding" || x.values[c]! <= money + 1e-6)).length), withFunding: seats.filter((x) => x.offer.includes("funding")).length,
      others: seats.flatMap((x) => (x.offer.includes("funding") ? [Math.max(...x.offer.flatMap((c) => (c === "funding" ? [] : [x.values[c]!])))] : [])),
      won: wins(runs), none: wins(few.map((seed) => play(sc, { seed, style, noCards: true }))), greens, lostGreen: runs.filter((r) => r.run.phase === "lost").length,
      value: each((c) => seats.flatMap((x) => (c in x.values ? [x.values[c]!] : []))), offered: each((c) => seats.filter((x) => x.offer.includes(c)).length), taken: each((c) => seats.filter((x) => x.picked === c).length),
    }];
  })) as Record<Style, { best: number[]; withFunding: number; others: number[]; won: number; none: number; greens: number; lostGreen: number; value: Record<CardId, number[]>; offered: Record<CardId, number>; taken: Record<CardId, number> }>;
  return {
    id: sc.id, budget: sc.budget, start: cheapestGame(sc, "start"), now, last, lastLost, styles,
    smart: wins(usual), smartGreen: usual.filter((u) => u.run.phase === "lost" && forecast(u.run.board, sc.waves[u.run.waveIndex], u.run.mods, sc.latencyGoalMs)?.survived).length, taken: each((c) => usual.reduce((a, u) => a + u.picks.filter((p) => p === c).length, 0)), offered: each((c) => usual.reduce((a, u) => a + u.seats.filter((x) => x.offer.includes(c)).length, 0)),
    preview: wins(seeds.map((s) => ordinary(sc, s, "preview"))), first: wins(seeds.map((s) => ordinary(sc, s, "first"))), none: wins(seeds.map((s) => ordinary(sc, s, "none"))),
    never: each((c) => wins(seeds.map((s) => ordinary(sc, s, "smart", { ban: c })))), always: each((c) => wins(seeds.map((s) => ordinary(sc, s, "smart", { force: c })))),
    pairs: pairsOf(sc, usual),
  };
}
type Pairs = Record<string, { both: number; card: number; funding: number; neither: number }>;
/** Yatırımın da sunulduğu her seçimde: sıradan oyuncu bu kartı ya da yatırımı alıp oyunu sürdürürse kim kazanır? */
function pairsOf(sc: Scenario, runs: Ordinary[], after?: (r: Run, card: CardId) => Run): Pairs {
  const out: Pairs = Object.fromEntries(CARD_ORDER.map((c) => [c, { both: 0, card: 0, funding: 0, neither: 0 }]));
  for (const seat of runs.flatMap((u) => u.seats)) if (seat.offer.includes("funding")) {
    const ends = (take: CardId) => ordinary(sc, seat.seed, "smart", { from: { seat, take }, after }).won;
    const funding = ends("funding");
    for (const c of seat.offer) if (c !== "funding") out[c][ends(c) ? (funding ? "both" : "card") : funding ? "funding" : "neither"]++;
  }
  return out;
}

/** Denenen sayılar: her biri sıradan oyuncuyla (akıllı ve ilk kart) 30 tohumda oynanır; yatırımın planner için payı da ölçülür. */
const IDEAS: [name: string, o: { funding?: number; bonus?: number }][] = [
  ["bugün", {}], ["yatırım $40", { funding: 40 }], ["yatırım $30", { funding: 30 }], ["soru ödülü +$10", { bonus: 10 }], ["soru ödülü +$20", { bonus: 20 }], ["soru ödülü +$30", { bonus: 30 }],
];
const PLANNER_IDEAS = IDEAS.filter(([, o]) => !o.bonus);
function ideasJob(sc: Scenario) {
  const seeds = range(30);
  const options = (o: (typeof IDEAS)[number][1]) => ({ bonus: (w: number) => (w === 0 || w === 2 ? o.bonus ?? 0 : 0), after: newRules(o) });
  const both = newRules({ funding: 30 });
  const few = range(24);
  const seats = few.flatMap((seed) => play(sc, { seed, style: "planner" }).seats);
  const offers = seats.filter((x) => x.offer.includes("funding")).map((x) => ({ x, rest: x.offer.flatMap((c) => (c === "funding" ? [] : [x.values[c]!])) }));
  return {
    id: sc.id,
    wins: IDEAS.map(([, o]) => (["smart", "first"] as const).map((p) => wins(seeds.map((seed) => ordinary(sc, seed, p, options(o)))))),
    planner: PLANNER_IDEAS.map(([, rules]) => few.map((seed) => play(sc, { seed, style: "planner", rules })).map((x) => ({ won: x.won, left: x.run.budget }))),
    always: (["funding", "freeServer"] as const).map((force) => wins(seeds.map((seed) => ordinary(sc, seed, "smart", { force, after: both })))),
    pairs: pairsOf(sc, seeds.map((seed) => ordinary(sc, seed, "smart", { after: both })), both),
    offers: offers.length, best: [50, 40, 30].map((money) => offers.filter(({ rest }) => rest.every((v) => v <= money + 1e-6)).length),
  };
}

function pricesJob(sc: Scenario) {
  const total = cheapestGame(sc, "total");
  return { id: sc.id, total, money: sc.budget + sc.waves.reduce((a, w) => a + w.reward, 0), worth: Object.fromEntries(catalogOf(sc).map((k) => [k, cheapestGame(sc, "total", k) - total])) };
}

/** Bölüm modellerine önerilen düzeltmeler: örnek koşu yine kazanıyor mu, en ucuz plan ne oluyor? */
const javaPause = (m: Model, s: Sym): Model => (s.n("java") && s.event === "hotKey" ? { ...m, extraMs: (m.extraMs ?? 0) + 250 } : m);
const LEVEL_FIXES: Record<string, [name: string, twist: Twist][]> = {
  "global-launch": [["P8: Java son dalgada 250 ms duraklar", { model: javaPause }]],
  "news-feed": [["B8: karma akışta okumalar 1,1 yerine 1,2 kat", { model: (m, s) => (s.n("fanout") && s.n("rabbitmq") && s.n("neo4j") ? db(1.2 / 1.1, 1)(m) : m) }]],
};
/** P6: bölümün öğrettiği ama en ucuz planda olmayan parçalar. */
const LESSONS: Record<string, ComponentKind[][]> = { video: [["cdn"]], "flash-sale": [["cdn"], ["rabbitmq"], ["order-worker"], ["rabbitmq", "order-worker"], ["cdn", "rabbitmq", "order-worker"]] };
const partsText = (plan: readonly Parts[]) => plan.map((x) => Object.entries(x).filter(([, n]) => n).map(([k, n]) => (n > 1 ? `${n}×${k}` : k)).join("+") || "-").join(" | ");
/** Örnek koşudan 1. dalgadan sonra alınan hangi parçalar hiç alınmasa da olur? En az para (+%2 ile). */
function leaner(id: string, plan: readonly Parts[], twist?: Twist): number {
  const units = plan.flatMap((x, i) => (i ? (Object.keys(x) as ComponentKind[]).flatMap((k) => Array.from({ length: x[k] ?? 0 }, () => [i, k] as const)) : []));
  let least = Infinity;
  const without = (now: readonly Parts[], from: number) => {
    const r = levelRun(id, now, { twist, from: 1, variation: 0.02 });
    if (!r.ok) return;
    least = Math.min(least, r.spent);
    for (let u = from; u < units.length; u++) {
      const [i, k] = units[u];
      if (u > from && units[u - 1][0] === i && units[u - 1][1] === k) continue; // aynı parçadan ikincisi: aynı kurulum
      without(now.map((x, j) => (j === i ? { ...x, [k]: x[k]! - 1 } : x)), u + 1);
    }
  };
  without(plan, 0);
  return least;
}
/** Kart 1. dalgadan sonra alınırsa örnek koşuda en çok neyi düşürür? Yük: en dolu parça ve tek tek parçalar (puan). `saves`: örnek koşudan kaç dolarlık parça ve fatura eksilir. */
function onReference(id: string, run: readonly Parts[], twist: Twist) {
  const [plain, carded] = [levelRun(id, run), levelRun(id, run, { twist, from: 1 })];
  const [before, after] = [plain.rows, carded.rows];
  const most = (xs: { by: number; at: string }[]) => xs.reduce((a, x) => (x.by < a.by - 1e-9 ? x : a), { by: 0, at: "" });
  const each = <X,>(f: (i: number) => X) => range(before.length - 1).map(f);
  return {
    fullest: most(each((i) => ({ by: 100 * (after[i].util - before[i].util), at: `w${i + 1}` }))),
    part: most(each((i) => i).flatMap((i) => Object.keys(before[i].utils).map((k) => ({ by: 100 * ((after[i].utils[k] ?? 0) - before[i].utils[k]), at: `${k} w${i + 1}` })))),
    ms: most(each((i) => ({ by: after[i].latency - before[i].latency, at: `w${i + 1}` }))),
    saves: Math.max(plain.spent - carded.spent, leaner(id, run) - leaner(id, run, twist)) + (twist.cash ?? 0),
  };
}
function levelsJob(id: string) {
  const run = PROOF[id].run;
  const d = LEVEL_DATA[id];
  const exact = levelRun(id, run);
  const high = levelRun(id, run, { variation: 0.02 });
  const lost = (r: LevelRun) => r.rows.flatMap((x, i) => (levelPasses(id, x) ? [] : [`w${i + 1} ${pct(x.util)} ${x.latency} ms`]));
  const good = REPAIR[id] ?? run;
  const fixed = [-0.02, 0, 0.02].map((v) => levelRun(id, good, { variation: v }));
  const ref = Math.max(...fixed.map((x) => x.spent));
  const cheap = cheapestPlan(id, { upTo: ref })!;
  /** Kart 1. dalgadan sonra gelecekse en ucuz plan kaç dolar ucuzlar? (chat: yük dengeleyicisiz tek sunucunun yanına gelen hibe sunucu işe yaramaz, $0'a satılır.) */
  const saves = (twist: Twist, strongest?: ComponentKind) => cheap.spent - (cheapestPlan(id, { twist, upTo: cheap.spent, strongest })?.spent ?? cheap.spent) + (twist.cash ?? 0);
  /** Hibe sunucu, 1. dalgada alınan en güçlü sunucunun türünde gelir: her tür için en ucuz planın kazancı. */
  const servers = givesServer(id) ? d.catalog.filter((k) => SPECS[k].role === "app").map((k) => ({ kind: k, value: saves({ free: { [k]: 1 } }, k) })) : [];
  const best = (twist: Twist) => (twist.server ? Math.max(0, ...servers.map((x) => x.value)) : saves(twist));
  const cards = LEVEL_CARDS[id].map(([title, twist]) => {
    const [value, on] = twist ? [best(twist), onReference(id, good, given(twist, good[0]))] : [0, null];
    return { title, value, on, empty: !value && (!on || (!on.saves && [on.fullest, on.part, on.ms].every((x) => Math.abs(x.by) < 0.5))) };
  });
  const seeds = range(8);
  const pay = (w: number) => (checkpointsOf(id).includes(w) ? 10 : 0);
  const gift = (title: string) => (cards.find((c) => c.title === title)?.empty ? 20 : 0);
  const players = (o: Parameters<typeof levelPlayer>[3]) => ({ none: [levelPlayer(id, "none", 1, o)], first: seeds.map((s) => levelPlayer(id, "first", s, o)), smart: seeds.map((s) => levelPlayer(id, "smart", s, o)) });
  return {
    id, goal: d.latencyGoalMs, spent: exact.spent, available: exact.available, tightest: exact.tightest, load: Math.max(...exact.rows.map((x) => x.util)), late: Math.max(...exact.rows.map((x) => x.latency / d.latencyGoalMs)),
    loadHigh: Math.max(...high.rows.map((x) => x.util)), lateHigh: Math.max(...high.rows.map((x) => x.latency / d.latencyGoalMs)), lost: lost(exact), lostHigh: lost(high), limit: starLimit(id), ref, repaired: id in REPAIR, repairOk: fixed.every((x) => x.ok), cheap: cheap.spent, cheapPlan: partsText(cheap.plan),
    sold: [withSales(id, good), withSales(id, cheap.plan)],
    loses: PROOF[id].loses.map((l) => ({ name: l.name, wave: l.wave, survives: [-0.02, 0, 0.02].filter((v) => levelPasses(id, levelWave(id, l.build, l.wave - 1, { variation: v }))) })),
    traps: (d.traps ?? []).map((k) => { const has = cheapestPlan(id, { must: k, upTo: ref + 60 }); return { kind: k, has: has?.spent ?? null, plan: has ? partsText(has.plan) : "", not: cheapestPlan(id, { ban: k, upTo: ref })!.spent }; }),
    fixes: (LEVEL_FIXES[id] ?? []).map(([name, twist]) => {
      const runs = [-0.02, 0, 0.02].map((variation) => levelRun(id, good, { variation, twist, from: 0 }));
      const [top, late] = [Math.max(...runs[1].rows.map((x) => x.util)), Math.max(...runs[2].rows.map((x) => x.latency))];
      return { name, ok: runs.every((x) => x.ok), rows: runs[1].rows.map((x) => pct(x.util)).join(" "), top, late, cheap: cheapestPlan(id, { twist, from: 0 })?.spent ?? null, traps: (d.traps ?? []).map((k) => `${k}: ${cheapestPlan(id, { twist, from: 0, must: k })?.spent ?? "kazanamaz"}`).join(", ") };
    }),
    lessons: (LESSONS[id] ?? []).map((must) => ({ must, cheap: cheapestPlan(id, { must })?.spent ?? null })),
    cards, servers, general: Object.entries(GENERAL_TWIST).map(([c, tw]) => ({ title: c, value: best(tw!) })),
    dials: (LEVEL_DIALS[id] ?? []).flatMap(([option, twist]) => { if (!twist) return []; const r = levelRun(id, good, { twist, from: 0 }); return [{ option, lost: lost(r), won: r.ok, cheap: cheapestPlan(id, { twist, from: 0 })?.spent ?? null }]; }),
    tight: players({}), roomy: players({ margin: 0.75 }), paid: players({ extra: pay }), tight30: players({ funding: 30 }), roomy30: players({ margin: 0.75, funding: 30 }), tight3020: players({ funding: 30, gift }), roomy3020: players({ margin: 0.75, funding: 30, gift }), tight20: players({ gift }), roomy20: players({ margin: 0.75, gift }),
  };
}

type Job = `engine:${string}` | "model" | `ideas:${string}` | `cards:${string}` | `prices:${string}` | `levels:${string}`;
const work = async (job: string): Promise<unknown> => {
  const [name, id] = job.split(":");
  const sc = CLASSIC.find((s) => s.id === id)!;
  return name === "engine" ? engineJob(Number(id)) : name === "model" ? modelJob() : name === "ideas" ? ideasJob(sc) : name === "cards" ? cardsJob(sc) : name === "prices" ? pricesJob(sc) : levelsJob(id);
};
/** En uzun süren bölümler önce başlar; yoksa sonda tek bir iş ötekileri bekletir. */
const SLOW = ["video", "global-launch", "ticketing", "leaderboard", "flash-sale", "url-shortener", "ledger", "notification", "photo-meta", "autocomplete", "news-feed", "pastebin", "chat"];
const rank = (job: Job) => (SLOW.indexOf(job.split(":")[1]) + SLOW.length + 1) % (SLOW.length + 1);
/** İşleri en çok dört sürece dağıtır; sonuç sırası iş sırasıdır. */
function spread(jobs: Job[]): Promise<unknown[]> {
  const order = jobs.map((_, at) => at).sort((a, b) => rank(jobs[a]) - rank(jobs[b]) || a - b);
  return new Promise((done, fail) => {
    const out: unknown[] = jobs.map(() => null);
    let next = 0;
    let open = 0;
    for (let i = 0; i < Math.min(4, jobs.length); i++) {
      const child = fork(process.argv[1], ["--worker"], { execArgv: process.execArgv });
      open++;
      const give = () => (next < jobs.length ? child.send({ at: order[next], job: jobs[order[next++]] }) : child.disconnect());
      child.on("message", (m: { at: number; result: unknown }) => { out[m.at] = m.result; give(); });
      child.on("exit", (code) => { if (code) fail(new Error(`iş süreci ${code} ile bitti`)); else if (!--open) done(out); });
      give();
    }
  });
}
const line = (...cells: (string | number)[]) => console.log(`| ${cells.join(" | ")} |`);
const table = (head: string[], rows: (string | number)[][]) => { line(...head); line(...head.map(() => "---")); rows.forEach((r) => line(...r)); console.log(); };
const signed = (x: number, unit = "") => `${x > 0 ? "+" : ""}${Math.round(x)}${unit}`;

const share = (a: number, b: number) => (b ? pct(a / b) : "-");
const pairText = (rows: { pairs: Pairs }[], c: CardId) => { const n = (k: keyof Pairs[string]) => rows.reduce((a, r) => a + r.pairs[c][k], 0); return c === "funding" ? "-" : `${n("card")} / ${n("funding")} (${n("both") + n("neither")} eşit)`; };
function printCards(rows: ReturnType<typeof cardsJob>[]) {
  const runs = rows.length * 30;
  const sum = (f: (r: (typeof rows)[number]) => number) => rows.reduce((a, r) => a + f(r), 0);
  const all = (f: (r: (typeof rows)[number]) => number[]) => rows.flatMap(f);
  console.log("## Kartlar (klasik bölümler)\n");
  console.log(`Sıradan oyuncu, ${runs} koşu: akıllı seçim ${sum((r) => r.smart)}, yalnız önizleme ${sum((r) => r.preview)}, ilk kart ${sum((r) => r.first)}, kartsız ${sum((r) => r.none)}. Akıllı seçimle yeşil tahmine rağmen kaybedilen koşu: ${sum((r) => r.smartGreen)}.`);
  for (const s of STYLES) console.log(`${s}, ${rows.length * 24} koşu: kartla ${sum((r) => r.styles[s].won)}, kartsız ${sum((r) => r.styles[s].none)}; yeşil başlayıp kaybedilen dalga ${sum((r) => r.styles[s].lostGreen)} / ${sum((r) => r.styles[s].greens)}`);
  for (const s of STYLES.slice(0, 3)) {
    const [n, others] = [sum((r) => r.styles[s].withFunding), all((r) => r.styles[s].others).sort((x, y) => x - y)];
    console.log(`${s}: yatırım $50/40/30/25/20 iken sunulan kartların en iyisi ya da ona eşit: ${[0, 1, 2, 3, 4].map((i) => share(sum((r) => r.styles[s].best[i]), n)).join(" / ")} (${n} seçim). Yanındaki en iyi kart: ortanca $${others[others.length >> 1]}, %90'lık $${others[Math.floor(others.length * 0.9)]}`);
  }
  console.log();
  table(["kart", "hemen: kapasite / en dolu / gecikme", "son dalga: kapasite / en dolu / gecikme", "son dalga onsuz kaybedilir"], CARD_ORDER.filter((c) => c !== "funding").map((c) => {
    const show = (e: Effect[]) => `${signed(100 * mean(e.flatMap((x) => x.size)), "%")} / ${signed(100 * mean(e.flatMap((x) => x.full)))} puan / ${signed(mean(e.flatMap((x) => x.ms)), " ms")}`;
    return [c, show(rows.map((r) => r.now[c])), show(rows.map((r) => r.last[c])), share(sum((r) => r.lastLost[c]), all((r) => r.last[c].full).length)];
  }));
  const v = (s: Style, c: CardId) => all((r) => r.styles[s].value[c]);
  const zero = (xs: number[]) => pct(mean(xs.map((x) => (x < 1 ? 1 : 0))));
  table(["kart", "değer planner", "saver", "careful", "işe yaramaz planner", "careful", "seçilme planner", "saver", "careful"], CARD_ORDER.map((c) => [c, ...STYLES.slice(0, 3).map((s) => `$${mean(v(s, c)).toFixed(0)}`), zero(v("planner", c)), zero(v("careful", c)), ...STYLES.slice(0, 3).map((s) => share(sum((r) => r.styles[s].taken[c]), sum((r) => r.styles[s].offered[c])))]));
  console.log("Sıradan oyuncu: yalnız bu kart / yalnız yatırım kazandırdı (aynı seçimden sürdürülerek)\n");
  table(["kart", "yalnız kart / yalnız yatırım", "seçilme", `hiç alınmazsa (${sum((r) => r.smart)} yerine)`, "her sunulduğunda alınırsa"], CARD_ORDER.map((c) => [c, pairText(rows, c), share(sum((r) => r.taken[c]), sum((r) => r.offered[c])), sum((r) => r.never[c]), sum((r) => r.always[c])]));
  console.log("Bölüm bölüm, planner: değer · son dalgada en dolu parça (puan) · işe yaramadığı pay\n");
  table(["bölüm", ...CARD_ORDER.slice(1)], rows.map((r) => [r.id, ...CARD_ORDER.slice(1).map((c) => { const x = r.styles.planner.value[c]; return x.length ? `$${mean(x).toFixed(0)} · ${r.last[c].full.length ? signed(100 * mean(r.last[c].full)) : "-"} · ${zero(x)}` : "-"; })]));
  table(["bölüm", "bütçe", "kartsız en az para", "akıllı /30", "önizleme", "ilk kart", "kartsız", "careful kartsız /24", "trusting /24", "en çok eksilten yasak"], rows.map((r) => {
    const worst = [...CARD_ORDER].sort((a, b) => r.never[a] - r.never[b])[0];
    return [r.id, r.budget, r.start, r.smart, r.preview, r.first, r.none, r.styles.careful.none, r.styles.trusting.won, r.never[worst] < r.smart ? `${worst} ${r.never[worst]}` : "-"];
  }));
}
function printIdeas(rows: ReturnType<typeof ideasJob>[]) {
  const sum = (f: (r: (typeof rows)[number]) => number) => rows.reduce((a, r) => a + f(r), 0);
  console.log(`## Öneriler (klasik bölümler, sıradan oyuncu, ${rows.length * 30} koşu)\n`);
  table(["kural", "akıllı seçim", "ilk kart"], IDEAS.map(([name], i) => [name, sum((r) => r.wins[i][0]), sum((r) => r.wins[i][1])]));
  table(["kural", `planner kazandı /${rows.length * 24}`, "kazanınca elinde kalan"], PLANNER_IDEAS.map(([name], i) => { const x = rows.flatMap((r) => r.planner[i]); return [name, wins(x), `$${mean(x.filter((y) => y.won).map((y) => y.left)).toFixed(0)}`]; }));
  console.log(`Yatırım $30 iken her sunulduğunda alınırsa: funding ${sum((r) => r.always[0])}, freeServer ${sum((r) => r.always[1])}. Yalnız kart / yalnız yatırım kazandırdı:`);
  for (const c of CARD_ORDER.slice(1)) console.log(`- ${c}: ${pairText(rows, c)}`);
  console.log(`\nplanner: yatırım $50/40/30 iken en iyisi ya da ona eşit: ${[0, 1, 2].map((i) => share(sum((r) => r.best[i]), sum((r) => r.offers))).join(" / ")}\n`);
}
function printPrices(rows: ReturnType<typeof pricesJob>[]) {
  console.log("## Fiyatlar (klasik bölümler)\n\nAraç satılmasaydı en ucuz galibiyet kaç dolar pahalı olurdu? (X: kazanılamaz)\n");
  const kinds = [...new Set(rows.flatMap((r) => Object.keys(r.worth)))] as ComponentKind[];
  const unit = (k: ComponentKind) => { const x = SPECS[k]; return x.capacity ? `${(x.capacity / x.cost).toFixed(1)}/$` : x.readCapacity ? `${(x.readCapacity / x.cost).toFixed(1)} okuma, ${(x.writeCapacity! / x.cost).toFixed(1)} yazma/$` : "-"; };
  table(["araç", "fiyat", "kapasite/$", "gerekli olduğu bölüm", "en çok", "toplam"], kinds.map((k) => { const v = rows.map((r) => r.worth[k] ?? 0); return [k, SPECS[k].cost, unit(k), v.filter((x) => x > 0).length, Math.max(...v) > 1e6 ? "X" : Math.max(...v), v.filter((x) => x < 1e6).reduce((a, b) => a + b, 0)]; }));
  table(["bölüm", "toplam para", "en ucuz galibiyet"], rows.map((r) => [r.id, r.money, r.total]));
}
function printLevels(rows: ReturnType<typeof levelsJob>[]) {
  console.log("## Yeni 26 bölüm\n");
  table(["bölüm", "örnek / eldeki", "kalan", "en dar an", "doluluk 0 → +%2", "gecikme/hedef 0 → +%2", "kaybettiği", "+%2 ile", "★★ sınırı", "en ucuz", "kısa görüşlü oyuncu: kartsız, ilk kart /8, akıllı /8"], rows.map((r) => [r.id, `${r.spent}/${r.available}`, pct(1 - r.spent / r.available), `$${r.tightest}`, `${pct(r.load)} → ${pct(r.loadHigh)}`, `${pct(r.late)} → ${pct(r.lateHigh)}`, r.lost.join(", ") || "-", r.lostHigh.join(", ") || "-", r.limit, r.cheap, `${r.tight.none[0].won ? "kazanır" : "kaybeder"}, ${wins(r.tight.first)}, ${wins(r.tight.smart)}`]));
  for (const r of rows) if (r.repaired) console.log(`Düzeltilmiş örnek koşu ${r.id}: $${r.ref}, −%2/0/+%2 ile ${r.repairOk ? "kazanır" : "KAYBEDER"}`);
  for (const r of rows) for (const l of r.loses) if (l.survives.length) console.log(`Kaybetmesi gereken "${l.name}" (${r.id}, dalga ${l.wave}) şu sapmalarla geçer: ${l.survives.join(", ")}`);
  console.log();
  const most = (x: { by: number; at: string }, unit: string) => (Math.abs(x.by) < 0.5 ? "0" : `${signed(x.by, unit)} (${x.at})`);
  console.log("Bölüm kartları. Etki: düzeltilmiş örnek koşuda, 1. dalgadan sonra alınırsa en büyük düşüş. Örnek koşuda kazanç: o koşudan çıkarılabilen parçalar ve fatura. En ucuz planda kazanç: kartın geleceği bilinirse en ucuz plan kaç dolar ucuzlar.\n");
  table(["bölüm", "kart", "en dolu parça (puan)", "tek parça (puan)", "gecikme", "örnek koşuda kazanç", "en ucuz planda kazanç"], rows.flatMap((r) => r.cards.map((c) => [r.id, c.title, ...(c.on ? [most(c.on.fullest, ""), most(c.on.part, ""), most(c.on.ms, " ms"), `$${c.on.saves}`] : ["etkisi yok", "-", "-", "$0"]), `$${c.value}`])));
  const own = rows.flatMap((r) => r.cards);
  const pays = own.filter((c) => c.value || c.on?.saves);
  const idle = own.filter((c) => c.empty);
  const names = (xs: typeof own) => xs.map((c) => c.title).join(", ");
  console.log(`${own.length} kart: ${own.filter((c) => c.value).length} tanesi en ucuz planda, ${own.filter((c) => c.on?.saves).length} tanesi örnek koşuda, ${pays.length} tanesi en az birinde para kazandırır.`);
  console.log(`Yalnız yükü ya da gecikmeyi düşüren ${own.length - pays.length - idle.length}: ${names(own.filter((c) => !pays.includes(c) && !idle.includes(c)))}`);
  console.log(`Hiçbir şey değiştirmeyen ${idle.length}: ${names(idle)}\n`);
  table(["bölüm", ...rows[0].general.map((c) => c.title), "hibe sunucunun türüne göre"], rows.map((r) => [r.id, ...r.general.map((c) => `$${c.value}`), r.servers.map((x) => `${x.kind} $${x.value}`).join(", ") || "sunulmaz"]));
  table(["bölüm", "tuzak", "tuzaklı en ucuz", "tuzaksız en ucuz", "tuzaklı plan"], rows.flatMap((r) => r.traps.map((x) => [r.id, x.kind, x.has ?? `${r.ref + 60} üstü`, x.not, x.has !== null && x.has <= r.ref ? x.plan : ""])));
  table(["bölüm", "yanlış ayar", "örnek kurulum", "en ucuz: doğru → yanlış ayar"], rows.flatMap((r) => r.dials.map((x) => [r.id, x.option, x.lost[0] ?? (x.won ? "yine kazanır" : "parası yetmez"), `${r.cheap} → ${x.cheap ?? "kazanamaz"}`])));
  table(["bölüm", "düzeltme", "örnek koşu ±%2", "doluluk", "en geç dalga, +%2", "en ucuz: bugün → sonra", "tuzakla en ucuz"], rows.flatMap((r) => r.fixes.map((x) => [r.id, x.name, x.ok ? "kazanır" : "KAYBEDER", x.rows, `${x.late} ms`, `${r.cheap} → ${x.cheap ?? "-"}`, x.traps])));
  for (const r of rows) for (const x of r.lessons) console.log(`P6, ${r.id}: son dalga ${x.must.join(" + ")} isteseydi en ucuz plan $${r.cheap} yerine $${x.cheap} (örnek koşu $${r.ref})`);
  console.log();
  table(["bölüm", "örnek koşu → işi biten parçalar satılırsa", "en ucuz plan → satılırsa"], rows.map((r) => [r.id, `${r.ref} → ${r.sold[0]}`, `${r.cheap} → ${r.sold[1]}`]));
  const every = rows.flatMap((r) => (["tight", "roomy", "paid", "tight30", "roomy30", "tight20", "roomy20", "tight3020", "roomy3020"] as const).flatMap((m) => (["none", "first", "smart"] as const).flatMap((c) => r[m][c].map((x) => ({ key: `${m} ${c}`, ...x, r })))));
  const rules: [string, (r: (typeof rows)[number]) => number][] = [["bugün", (r) => r.limit], ["örnek", (r) => Math.ceil(r.ref / 5) * 5], ["en ucuz", (r) => r.cheap], ["örnek − 20", (r) => r.ref - 20], ["en ucuz − 20", (r) => r.cheap - 20]];
  console.log("Kısa görüşlü oyuncu. tight: en ucuz alım; roomy: %25 pay bırakır; paid: soru ödülleriyle; …30: yatırım $30; …20: hiçbir şey değiştirmeyen bölüm kartları +$20 verir. Sağdaki sütunlar: kazananların kaçı ★★ alırdı?\n");
  table(["oyuncu", "kazandı", ...rules.map(([n]) => n)], [...new Set(every.map((x) => x.key))].map((key) => { const mine = every.filter((x) => x.key === key); const won = mine.filter((x) => x.won); return [key, `${won.length}/${mine.length}`, ...rules.map(([, f]) => pct(won.filter((x) => x.spent <= f(x.r)).length / won.length))]; }));
  const equal = rows.filter((r) => r.cheap > Math.ceil(r.ref / 5) * 5 - 5);
  console.log(`Önerilen ★★ sınırı ${equal.length} bölümde en ucuz planın ta kendisi: ${equal.map((r) => r.id).join(", ")}`);
  for (const [name, f] of rules) console.log(`${name}: hiçbir koşunun ulaşamadığı bölümler: ${rows.filter((r) => !every.some((x) => x.r === r && x.won && x.spent <= f(r))).map((r) => r.id).join(", ") || "yok"}`);
  console.log("\nKartsız kaybeden kısa görüşlü oyuncu:", rows.filter((r) => !r.tight.none[0].won).map((r) => `${r.id} (${r.tight.none[0].waves + 1}. dalga)`).join(", "));
  console.log("\nEn ucuz planlar:");
  for (const r of rows) console.log(`- ${r.id}: ${r.cheapPlan}`);
}

async function main(sections: string[]) {
  const on = (s: string) => !sections.length || sections.includes(s);
  const levels = Object.keys(LEVEL_DATA);
  const each = <N extends string>(name: N, ids: readonly string[]) => (on(name) ? ids.map((id) => `${name}:${id}` as const) : []);
  const classic = CLASSIC.map((s) => s.id);
  const jobs: Job[] = [...each("engine", range(8).map(String)), ...(on("engine") ? ["model" as const] : []), ...each("cards", classic), ...(sections.includes("ideas") ? each("ideas", classic) : []), ...each("prices", classic), ...each("levels", levels)];
  const out = await spread(jobs);
  const of = <X,>(name: string) => out.filter((_, i) => jobs[i].split(":")[0] === name) as X[];
  if (on("engine")) {
    const e = of<ReturnType<typeof engineJob>>("engine");
    const n = (k: keyof (typeof e)[number]) => e.reduce((a, x) => a + x[k], 0);
    console.log(`## Motor\n\n${n("cases")} rastgele tahta: elle hesaptan farklı ${n("differ")}, sonucu değişen ${n("flipped")} (oyuncunun aleyhine ${n("stricter")}), en büyük doluluk farkı ${(Math.max(...e.map((x) => x.farthest)) * 100).toFixed(2)}%. Yük %10 artınca gecikmesi ya da doluluğu düşen: ${n("down")}.`);
    console.log(`Yük dengeleyicili ${n("farms")} tahtaya bir Node.js eklenince ${n("slower")} tahta yavaşladı ya da daha çok istek düşürdü, ${n("fuller")} tahtada en dolu parça daha da doldu, ${n("lost")} tahta kazanırken kaybetti.\n`);
    const [m] = of<Awaited<ReturnType<typeof modelJob>>>("model");
    console.log(`Yeni bölümler: ${m.boards} rastgele tahtada motor ile levelWave farkı: ${m.differ}. Motorda 8 tohumla oynanan planlar:`);
    for (const p of m.plans) if (p.lost.length) console.log(`- ${p.id}, ${p.name} plan: 8 tohumun ${p.lost.length} tanesinde kaybeder (${p.lost.join("; ")})`);
    console.log(`- kalan ${m.plans.filter((p) => !p.lost.length).length} plan hep kazanır\n- kaybetmesi gerekirken kazanan kurulumlar: ${m.survivors.join("; ") || "yok"}\n`);
  }
  if (on("cards")) printCards(of("cards"));
  if (sections.includes("ideas")) printIdeas(of("ideas"));
  if (on("prices")) printPrices(of("prices"));
  if (on("levels")) printLevels(of("levels"));
}
if (process.argv[1]?.endsWith("balance.ts")) {
  if (process.argv[2] === "--worker") process.on("message", async (m: { at: number; job: string }) => process.send!({ at: m.at, result: await work(m.job) }));
  else void main(process.argv.slice(2));
}
