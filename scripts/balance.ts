/**
 * Mimari Arenası denge ölçümleri: docs/arena/balance-report.md içindeki sayıların kaynağı.
 *
 *   npx tsx scripts/balance.ts                  bütün bölümler (yaklaşık bir dakika, 4 süreç)
 *   npx tsx scripts/balance.ts cards prices     yalnız istenenler: engine | cards | prices | levels
 *
 * Rastgelelik yok: aynı kod her zaman aynı çıktıyı verir. Oyunu değiştirmez, yalnız ölçer.
 * 1–4. kısımlar kendi yük modeli olmayan (klasik) bölümleri, 5–6. kısımlar 26 yeni bölümü ölçer. Klasik bir bölüm
 * dönüştürülünce ilk kısımlardan kendiliğinden çıkar.
 */
import { fork } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { SHOP, SPECS, type ComponentKind } from "../src/lib/game/components";
import { CLIENT_ID, type Board, type GNode } from "../src/lib/game/board";
import { applyMods, CARD_ORDER, eligibleCards, FUNDING, type CardId } from "../src/lib/game/cards";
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
import type { LevelData, Model, Sym } from "../src/lib/game/levels/types";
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
/** after[i][b]: i. dalgaya b kurulumuyla girince elde kalması gereken en az para (kart ve soru ödülü olmadan). ±%2 sapmanın kötüsüne göre. */
export function moneyAfter(sc: Scenario, mods: Mods): Float32Array[] {
  const key = [sc.id, mods.appBonus, mods.dbRead, mods.cacheHit, mods.warm, mods.lbMsCut].join();
  const hit = memo.get(key);
  if (hit) return hit;
  const s = spaceOf(sc);
  const after: Float32Array[] = [];
  let next: Float32Array | null = null;
  for (let i = sc.waves.length - 1; i >= 0; i--) {
    const ok = passes(s, sc.waves[i], mods, 0.02);
    const need: Float32Array | null = next && reach(s, next);
    const f = new Float32Array(s.size);
    for (let b = 0; b < s.size; b++) f[b] = !ok[b] ? NEVER : need ? Math.max(0, need[b] - sc.waves[i].reward) : 0;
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
/** Bütün hedefler içinde (geçiş parası + sonrası) en küçük olan; eşitlikte şimdi az harcayan. `cap`: şimdi harcanabilecek en çok para. */
export function cheapest(s: Space, o: Owned, after: Float32Array, cap = Infinity): Move {
  const c = costsFrom(s, o);
  const key = `${cap}|${c.join("|")}`;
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
      if (now <= cap && (total < best.total - 1e-6 || (total < best.total + 1e-6 && now < best.now))) best = { total, now, index: at };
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
 * planner: bütün dalgaları bilir, kalan bölümü en ucuza bitirir (üst sınır).
 * careful: yalnız sıradaki dalgaya bakar, en ucuz kurulumu alır, tahminin %2 üstüne pay bırakır.
 * trusting: careful gibi, ama tahmin yeşil olur olmaz başlatır.
 */
export type Style = "planner" | "careful" | "trusting";
const tableOf = (sc: Scenario, mods: Mods, i: number, style: Style) => (style === "planner" ? moneyAfter(sc, mods)[i] : stepTable(sc, mods, i, style === "careful" ? 0.02 : 0));
/** Kart olmadan ya da `card` alınınca, sıradaki dalgadan sona kadar gereken para (bugünkü tahtadan). */
export function needed(run: Run, waveIndex: number, mods: Mods, freeNode: boolean, style: Style): number {
  const sc = scenarioOf(run);
  const s = spaceOf(sc);
  const o = owned({ ...run, waveIndex });
  const f = tableOf(sc, mods, waveIndex, style);
  const plain = cheapest(s, o, f).total;
  if (!freeNode) return plain;
  o.counts.set("node", (o.counts.get("node") ?? 0) + 1);
  o.back.set("node", [...(o.back.get("node") ?? []), 0]);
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

/** Kartın para değeri: aynı bölümü bitirmek için kaç dolar az gerekiyor? */
export function worth(run: Run, card: CardId, style: Style = "planner"): number {
  if (card === "funding") return FUNDING;
  const w = run.waveIndex + 1;
  const plain = needed(run, w, run.mods, false, style);
  return plain - needed(run, w, applyMods(run.mods, card), card === "freeServer", style);
}

export type Seat = { run: Run; offer: CardId[]; /** Uygun her kartın oyuncunun gözüyle değeri ($). */ values: Partial<Record<CardId, number>>; picked: CardId };
export type Played = { won: boolean; run: Run; seats: Seat[] };
export type Options = { style: Style; seed: number; /** Hiç kart alınmaz. */ noCards?: boolean };
/** Bir koşuyu baştan sona oynar. Kart önünde bütün uygun kartların değerini de not eder. */
export function play(sc: Scenario, o: Options): Played {
  const s = spaceOf(sc);
  let r = go(newRun(o.seed), { type: "start", scenario: sc.id });
  const seats: Seat[] = [];
  while (r.phase !== "won" && r.phase !== "lost") {
    if (r.phase === "build") {
      const f = tableOf(sc, r.mods, r.waveIndex, o.style);
      const mine = owned(r);
      let t = cheapest(s, mine, f, r.budget);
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
      const values = Object.fromEntries(eligibleCards(r.board, r.picked).map((c) => [c, worth(r, c, o.style)])) as Seat["values"];
      const order: readonly string[] = CARD_ORDER;
      const best = [...r.offer].sort((x, y) => values[y]! - values[x]! || order.indexOf(x) - order.indexOf(y))[0];
      seats.push({ run: r, offer: r.offer, values, picked: best });
      r = go(r, { type: "pick", card: best });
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
export function ordinary(sc: Scenario, seed: number, policy: Policy, o: { ban?: CardId; force?: CardId; budget?: number; /** Dalga i geçilince eklenen para (soru ödülü). */ bonus?: (wave: number) => number; /** Kartın etkisini değiştirerek denemek için: kart alındıktan sonraki koşu. */ after?: (r: Run, card: CardId) => Run } = {}): Ordinary {
  let r = go(newRun(seed), { type: "start", scenario: sc.id });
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
  free?: Parts; cash?: number; billCut?: number;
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
    job: (a) => (a * 10) / (10 + d.drainSeconds), dial: bestDial(id), card: () => false,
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
      spent += SPECS[k].cost * (c > 0 ? c : c / 2);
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

/** Yerel arama: plana yakın, en ucuz kazanan plan (±%2 sapmanın iki yönünde de). Alt sınır değil, bulunan en iyisi. `from` öncesi dalgalar sabittir. */
export function cheapestNear(id: string, start: readonly Parts[], o: { twist?: Twist; from?: number; only?: readonly ComponentKind[] } = {}): { plan: Parts[]; spent: number; ok: boolean } {
  const d = LEVEL_DATA[id];
  const shop = o.only ?? d.catalog;
  const lock = o.from ?? 0;
  const seen = new Map<string, [number, number]>();
  // [kaybedilen dalga ve eksik para, harcama]
  const score = (p: Parts[]): [number, number] => {
    const key = JSON.stringify(p.map((x) => Object.entries(x).filter(([, n]) => n).sort()));
    const known = seen.get(key);
    if (known) return known;
    const r = levelRun(id, p, { ...o, variation: 0.02 });
    const goal = d.latencyGoalMs;
    const miss = r.rows.reduce((a, x) => a + Math.max(0, x.util - 1) + Math.max(0, (x.latency + 1 - goal) / goal) + x.broken.length + Math.max(0, x.spent - x.available) / 10, 0);
    const v: [number, number] = [miss < 1e-9 ? 0 : miss, r.spent];
    seen.set(key, v);
    return v;
  };
  const better = (a: [number, number], b: [number, number]) => a[0] < b[0] - 1e-9 || (a[0] <= b[0] + 1e-9 && a[1] < b[1]);
  const change = (p: Parts[], i: number, k: ComponentKind, by: number) => p.map((x, j) => (j === i ? { ...x, [k]: (x[k] ?? 0) + by } : x));
  let plan = d.waves.map((_, i) => ({ ...(start[i] ?? {}) }));
  let now = score(plan);
  for (let round = 0; round < 60; round++) {
    let best = plan;
    let bestV = now;
    const look = (p: Parts[]) => { const v = score(p); if (better(v, bestV)) { best = p; bestV = v; } };
    const have = plan.flatMap((x, i) => (i < lock ? [] : (Object.keys(x) as ComponentKind[]).filter((k) => x[k]! > 0).map((k) => [i, k] as const)));
    const adds = plan.flatMap((_, i) => (i < lock ? [] : shop.map((k) => [i, k] as const)));
    if (now[0]) for (const [i, k] of adds) look(change(plan, i, k, 1));
    for (const [i, k] of have) {
      const less1 = change(plan, i, k, -1);
      look(less1);
      for (const [j, a] of adds) look(change(less1, j, a, 1));
      for (const [i2, k2] of have) {
        if (less1[i2][k2]! <= 0) continue;
        const less2 = change(less1, i2, k2, -1);
        look(less2);
        for (const [j, a] of adds) if (SPECS[a].cost < SPECS[k].cost + SPECS[k2].cost || now[0]) look(change(less2, j, a, 1));
      }
    }
    if (best === plan) break;
    plan = best;
    now = bestV;
  }
  return { plan, spent: now[1], ok: now[0] === 0 };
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
  "weather-api": [["Stale while refresh", { edge: 0.95 }, "misses of the CDN halved (as in arena/ui)"]],
  pastebin: [["Compression", { model: (m, s) => (s.n("minio") ? m : db(0.75, 0.75)(m)) }], ["Index + query tuning", { dbRead: 15, dbWrite: 8 }]],
  "office-portal": [["Fire drill", { calm: ["serverCrash"] }, "the server crash has no effect"], ["Spare parts", { free: { node: 1 } }]],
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
export const GENERAL_TWIST: Partial<Record<CardId, Twist>> = {
  freeServer: { free: { node: 1 } }, appTune: { appBonus: 8 }, dbTune: { dbRead: 15, dbWrite: 8 }, cacheWarm: { hit: 0.15, warm: true }, lbTune: { lbCut: 4 },
};

/** Seçilmemesi gereken ayarların sayıya çevrilmiş hali; `null`: belge bir dalganın kaybedildiğini söyler (kural). */
export const LEVEL_DIALS: Record<string, [option: string, twist: Twist | null][]> = {
  "weather-api": [["10 seconds", { edge: 0.4 }], ["1 hour", null]],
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
  warm: a.warm || b.warm, lbCut: Math.max(a.lbCut ?? 0, b.lbCut ?? 0), billCut: (a.billCut ?? 0) + (b.billCut ?? 0),
});
const steps6 = new Map<string, Parts | null>();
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
  const key = `${margin}|${id}|${i}|${names}|${money}|${JSON.stringify(have)}`;
  const known = steps6.get(key);
  if (known !== undefined) return known;
  const found = purchases(id).find(([cost, add]) => {
    if (cost > money) return false;
    const all: Parts = { ...have };
    for (const [k, c] of add) all[k] = (all[k] ?? 0) + c;
    return levelPasses(id, levelWave(id, all, i, { variation: 0.02, twist }), margin);
  });
  const buy = found ? (Object.fromEntries(found[1]) as Parts) : null;
  steps6.set(key, buy);
  return buy;
}
const costOf = (p: Parts) => (Object.entries(p) as [ComponentKind, number][]).reduce((a, [k, c]) => a + SPECS[k].cost * c, 0);
export type LevelPlay = { won: boolean; spent: number; waves: number; picks: string[] };
/** Kartlar motorun kuralıyla sunulur: üç kart, uygun bölüm kartı varsa en az biri odur. `extra(wave)`: soru ödülü. `margin`: 0.75 ise en çok %75 doluluk ve gecikme hedefinin %75'i. */
export function levelPlayer(id: string, cards: "none" | "first" | "smart", seed = 1, extra: (wave: number) => number = () => 0, margin = 1): LevelPlay {
  const d = LEVEL_DATA[id];
  const have: Parts = { ...(d.prebuilt as Parts) };
  const rand = dice(seed * 1000 + d.number);
  const picks: string[] = [];
  let money = d.budget;
  let spent = 0;
  let twist: Twist = {};
  for (let i = 0; i < d.waves.length; i++) {
    // Pay bırakmak isteyen oyuncu, parası yetmeyince yalnız geçmeye bakar
    const add = nextBuy(id, have, i, twist, picks.join(), money, margin) ?? nextBuy(id, have, i, twist, picks.join(), money, 1);
    if (!add) return { won: false, spent, waves: i, picks };
    for (const [k, c] of Object.entries(add) as [ComponentKind, number][]) have[k] = (have[k] ?? 0) + c;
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
    const general = CARD_ORDER.filter((c) => c === "funding" || (c === "freeServer" ? m.app !== undefined && d.catalog.includes("node") : c === "appTune" ? m.app !== undefined && max(c, 2) : c === "dbTune" ? !!m.db && max(c, 2) : c === "cacheWarm" ? !!have.redis && !d.noCacheModel && max(c, 1) : (Object.keys(have) as ComponentKind[]).some((k) => SPECS[k].role === "lb") && max(c, 1)));
    const own = LEVEL_CARDS[id].filter(([title]) => !picks.includes(title));
    const mix = <X,>(xs: X[]) => xs.map((x) => [rand(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
    const offer: [string, Twist][] = [...mix(own).slice(0, Math.max(own.length ? 1 : 0, 3 - general.length)).map(([t, w]) => [t, w ?? {}] as [string, Twist]), ...mix(general).map((c) => [c, c === "funding" ? { cash: FUNDING } : GENERAL_TWIST[c]!] as [string, Twist])].slice(0, 3);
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
const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const pct = (x: number) => `${Math.round(x * 100)}%`;
const wins = (xs: { won: boolean }[]) => xs.filter((x) => x.won).length;

function engineJob() {
  const rand = dice(1);
  let differ = 0;
  let flipped = 0;
  let farthest = 0;
  let down = 0;
  const cases = 20000;
  for (let i = 0; i < cases; i++) {
    const { build: b, wave, mods, sc } = randomCase(rand);
    const seed = 1 + Math.floor(rand() * 3);
    const variation = (((seed * 17 + wave.requests) % 3) - 1) * 0.02;
    const real = simulate(boardOf(b), wave, seed, mods, { latencyGoalMs: sc.latencyGoalMs });
    const mine = byHand(b, wave, mods, variation);
    if (mine.fullest === Infinity) { if (real.survived) differ++; continue; }
    if (real.survived !== (mine.fullest <= 1 && Math.round(mine.latency) < sc.latencyGoalMs)) flipped++;
    farthest = Math.max(farthest, Math.abs(real.bottleneck.util - mine.fullest) / mine.fullest);
    if (Math.abs(real.bottleneck.util - mine.fullest) > 0.002 * mine.fullest || Math.abs(real.latencyMs - mine.latency) > 1 + 0.02 * mine.latency) differ++;
    const more = simulate(boardOf(b), { ...wave, requests: Math.round(wave.requests * 1.1) }, 1, mods, { exact: true });
    const less1 = simulate(boardOf(b), wave, 1, mods, { exact: true });
    if (more.latencyMs < less1.latencyMs || more.bottleneck.util < less1.bottleneck.util - 1e-9) down++;
  }
  return { cases, differ, flipped, farthest, down };
}

type Effect = { size: number[]; full: number[]; ms: number[] };
const effect = (): Effect => ({ size: [], full: [], ms: [] });
function cardsJob(sc: Scenario) {
  const without = (m: Mods, c: CardId): Mods => (c === "appTune" ? { ...m, appBonus: m.appBonus - 8 } : c === "dbTune" ? { ...m, dbRead: m.dbRead - 15, dbWrite: m.dbWrite - 8 } : c === "cacheWarm" ? { ...m, cacheHit: sc.cacheHit, warm: false } : c === "lbTune" ? { ...m, lbMsCut: 0, lbBonus: 0 } : m);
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
      const gift = c === "freeServer" ? u.run.board.nodes.find((n) => n.kind === "node" && n.paid === 0) : undefined;
      if (c === "freeServer" && !gift) continue;
      const bare = gift ? rewire({ ...u.run, phase: "build", board: { ...u.run.board, nodes: u.run.board.nodes.filter((n) => n !== gift) } }).board : u.run.board;
      const before = forecast(bare, wave, without(u.run.mods, c), sc.latencyGoalMs);
      const after = forecast(u.run.board, wave, u.run.mods, sc.latencyGoalMs);
      record(last[c], before, after);
      if (before && !before.survived) lastLost[c]++;
    }
  }
  const few = range(24);
  const styles = Object.fromEntries((["planner", "careful", "trusting"] as const).map((style) => {
    const runs = few.map((seed) => play(sc, { seed, style }));
    const seats = runs.flatMap((r) => r.seats);
    const greens = runs.reduce((a, r) => a + r.run.history.length, 0);
    return [style, {
      won: wins(runs), none: wins(few.map((seed) => play(sc, { seed, style, noCards: true }))), greens, lostGreen: runs.filter((r) => r.run.phase === "lost").length,
      value: each((c) => seats.flatMap((x) => (c in x.values ? [x.values[c]!] : []))), offered: each((c) => seats.filter((x) => x.offer.includes(c)).length), taken: each((c) => seats.filter((x) => x.picked === c).length),
    }];
  })) as Record<Style, { won: number; none: number; greens: number; lostGreen: number; value: Record<CardId, number[]>; offered: Record<CardId, number>; taken: Record<CardId, number> }>;
  return {
    id: sc.id, budget: sc.budget, start: cheapestGame(sc, "start"), now, last, lastLost, styles,
    smart: wins(usual), taken: each((c) => usual.reduce((a, u) => a + u.picks.filter((p) => p === c).length, 0)), offered: each((c) => usual.reduce((a, u) => a + u.seats.filter((x) => x.offer.includes(c)).length, 0)),
    preview: wins(seeds.map((s) => ordinary(sc, s, "preview"))), first: wins(seeds.map((s) => ordinary(sc, s, "first"))), none: wins(seeds.map((s) => ordinary(sc, s, "none"))),
    never: each((c) => wins(seeds.map((s) => ordinary(sc, s, "smart", { ban: c })))), always: each((c) => wins(seeds.map((s) => ordinary(sc, s, "smart", { force: c })))),
    ten: wins(seeds.map((s) => ordinary(sc, s, "smart", { bonus: (w) => (w === 0 || w === 2 ? 10 : 0) }))), tenFirst: wins(seeds.map((s) => ordinary(sc, s, "first", { bonus: (w) => (w === 0 || w === 2 ? 10 : 0) }))),
  };
}

function pricesJob(sc: Scenario) {
  const total = cheapestGame(sc, "total");
  return { id: sc.id, total, money: sc.budget + sc.waves.reduce((a, w) => a + w.reward, 0), worth: Object.fromEntries(catalogOf(sc).map((k) => [k, cheapestGame(sc, "total", k) - total])) };
}

function levelsJob(id: string) {
  const run = PROOF[id].run;
  const d = LEVEL_DATA[id];
  const at = (v: number) => levelRun(id, run, { variation: v });
  const exact = at(0);
  const high = at(0.02);
  const lost = (r: LevelRun) => r.rows.flatMap((x, i) => (levelPasses(id, x) ? [] : [`w${i + 1} ${pct(x.util)} ${x.latency} ms`]));
  const good = REPAIR[id] ?? run;
  const fixed = [-0.02, 0, 0.02].map((v) => levelRun(id, good, { variation: v }));
  const cheap = cheapestNear(id, good);
  const from = range(d.waves.length - 1);
  const bases = from.map((k) => cheapestNear(id, cheap.plan, { from: k }));
  const value = (tw: Twist, times = from.length) => from.slice(0, times).map((k, i) => Math.max(0, bases[i].spent - cheapestNear(id, bases[i].plan, { from: k, twist: tw }).spent + (tw.cash ?? 0)));
  const seeds = range(8);
  const pay = (w: number) => (checkpointsOf(id).includes(w) ? 10 : 0);
  const players = (margin: number, extra?: (w: number) => number) => ({ none: [levelPlayer(id, "none", 1, extra, margin)], first: seeds.map((s) => levelPlayer(id, "first", s, extra, margin)), smart: seeds.map((s) => levelPlayer(id, "smart", s, extra, margin)) });
  return {
    id, goal: d.latencyGoalMs, spent: exact.spent, available: exact.available, tightest: exact.tightest, load: Math.max(...exact.rows.map((x) => x.util)), late: Math.max(...exact.rows.map((x) => x.latency / d.latencyGoalMs)),
    loadHigh: Math.max(...high.rows.map((x) => x.util)), lateHigh: Math.max(...high.rows.map((x) => x.latency / d.latencyGoalMs)), lost: lost(exact), lostHigh: lost(high), limit: starLimit(id), ref: Math.max(...fixed.map((x) => x.spent)), repaired: id in REPAIR, repairOk: fixed.every((x) => x.ok), cheap: cheap.ok ? cheap.spent : null,
    cheapPlan: cheap.plan.map((x) => Object.entries(x).filter(([, n]) => n).map(([k, n]) => (n > 1 ? `${n}×${k}` : k)).join("+") || "-").join(" | "),
    loses: PROOF[id].loses.map((l) => ({ name: l.name, wave: l.wave, survives: [-0.02, 0, 0.02].filter((v) => levelPasses(id, levelWave(id, l.build, l.wave - 1, { variation: v }))) })),
    cards: LEVEL_CARDS[id].map(([title, tw]) => ({ title, value: tw && value(tw) })), general: Object.entries(GENERAL_TWIST).map(([c, tw]) => ({ title: c, value: value(tw!, 1) })),
    dials: (LEVEL_DIALS[id] ?? []).flatMap(([option, tw]) => (tw ? [{ option, lost: lost(levelRun(id, run, { twist: tw })), over: levelRun(id, run, { twist: tw }).ok, cheap: cheapestNear(id, good, { twist: tw }) }] : [])).map((x) => ({ option: x.option, lost: x.lost, money: x.over || x.lost.length > 0, cheap: x.cheap.ok ? x.cheap.spent : null })),
    tight: players(1), roomy: players(0.75), paid: players(1, pay),
  };
}

type Job = "engine" | `cards:${string}` | `prices:${string}` | `levels:${string}`;
const work = (job: string): unknown => {
  const [name, id] = job.split(":");
  const sc = CLASSIC.find((s) => s.id === id)!;
  return name === "engine" ? engineJob() : name === "cards" ? cardsJob(sc) : name === "prices" ? pricesJob(sc) : levelsJob(id);
};
/** İşleri en çok dört sürece dağıtır; sonuç sırası iş sırasıdır. */
function spread(jobs: Job[]): Promise<unknown[]> {
  return new Promise((done, fail) => {
    const out: unknown[] = jobs.map(() => null);
    let next = 0;
    let open = 0;
    for (let i = 0; i < Math.min(4, jobs.length); i++) {
      const child = fork(process.argv[1], ["--worker"], { execArgv: process.execArgv });
      open++;
      const give = () => (next < jobs.length ? child.send({ at: next, job: jobs[next++] }) : child.disconnect());
      child.on("message", (m: { at: number; result: unknown }) => { out[m.at] = m.result; give(); });
      child.on("exit", (code) => { if (code) fail(new Error(`iş süreci ${code} ile bitti`)); else if (!--open) done(out); });
      give();
    }
  });
}
const line = (...cells: (string | number)[]) => console.log(`| ${cells.join(" | ")} |`);
const table = (head: string[], rows: (string | number)[][]) => { line(...head); line(...head.map(() => "---")); rows.forEach((r) => line(...r)); console.log(); };
const signed = (x: number, unit = "") => `${x > 0 ? "+" : ""}${Math.round(x)}${unit}`;

function printCards(rows: ReturnType<typeof cardsJob>[]) {
  const runs = rows.length * 30;
  const sum = (f: (r: (typeof rows)[number]) => number) => rows.reduce((a, r) => a + f(r), 0);
  const all = (f: (r: (typeof rows)[number]) => number[]) => rows.flatMap(f);
  console.log("## Kartlar (klasik bölümler)\n");
  console.log(`Sıradan oyuncu, ${runs} koşu: akıllı seçim ${sum((r) => r.smart)}, yalnız önizleme ${sum((r) => r.preview)}, ilk kart ${sum((r) => r.first)}, kartsız ${sum((r) => r.none)}. İki soruya +$10: akıllı ${sum((r) => r.ten)}, ilk kart ${sum((r) => r.tenFirst)}.`);
  for (const s of ["planner", "careful", "trusting"] as const) console.log(`${s}, ${rows.length * 24} koşu: kartla ${sum((r) => r.styles[s].won)}, kartsız ${sum((r) => r.styles[s].none)}; yeşil başlayıp kaybedilen dalga ${sum((r) => r.styles[s].lostGreen)} / ${sum((r) => r.styles[s].greens)}`);
  console.log();
  table(["kart", "hemen: kapasite / en dolu / gecikme", "son dalga: kapasite / en dolu / gecikme", "son dalga onsuz kaybedilir", "değer planner", "değer careful", "işe yaramaz (planner)", "seçilme planner", "careful", "sıradan", "hiç", "hep"], CARD_ORDER.map((c) => {
    const show = (e: Effect[]) => (c === "funding" ? "+$50" : `${signed(100 * mean(e.flatMap((x) => x.size)), "%")} / ${signed(100 * mean(e.flatMap((x) => x.full)))} puan / ${signed(mean(e.flatMap((x) => x.ms)), " ms")}`);
    const v = (s: Style) => all((r) => r.styles[s].value[c]);
    const share = (a: number, b: number) => (b ? pct(a / b) : "-");
    const lastRuns = all((r) => r.last[c].full).length;
    return [c, show(rows.map((r) => r.now[c])), show(rows.map((r) => r.last[c])), c === "funding" ? "-" : share(sum((r) => r.lastLost[c]), lastRuns), `$${mean(v("planner")).toFixed(0)}`, `$${mean(v("careful")).toFixed(0)}`, pct(mean(v("planner").map((x) => (x < 1 ? 1 : 0)))),
      share(sum((r) => r.styles.planner.taken[c]), sum((r) => r.styles.planner.offered[c])), share(sum((r) => r.styles.careful.taken[c]), sum((r) => r.styles.careful.offered[c])), share(sum((r) => r.taken[c]), sum((r) => r.offered[c])), sum((r) => r.never[c]), sum((r) => r.always[c])];
  }));
  console.log("Bölüm bölüm: değer planner $ · son dalgada en dolu parça (puan) · işe yaramadığı pay\n");
  table(["bölüm", ...CARD_ORDER], rows.map((r) => [r.id, ...CARD_ORDER.map((c) => { const v = r.styles.planner.value[c]; return v.length ? (c === "funding" ? "$50" : `$${mean(v).toFixed(0)} · ${r.last[c].full.length ? signed(100 * mean(r.last[c].full)) : "-"} · ${pct(mean(v.map((x) => (x < 1 ? 1 : 0))))}`) : "-"; })]));
  table(["bölüm", "bütçe", "kartsız en az para", "akıllı /30", "önizleme", "ilk kart", "kartsız", "careful kartsız /24", "trusting /24", "en çok eksilten yasak"], rows.map((r) => {
    const worst = [...CARD_ORDER].sort((a, b) => r.never[a] - r.never[b])[0];
    return [r.id, r.budget, r.start, r.smart, r.preview, r.first, r.none, r.styles.careful.none, r.styles.trusting.won, r.never[worst] < r.smart ? `${worst} ${r.never[worst]}` : "-"];
  }));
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
  table(["bölüm", "örnek / eldeki", "kalan", "en dar an", "doluluk 0 → +%2", "gecikme/hedef 0 → +%2", "kaybettiği", "+%2 ile", "★★ sınırı", "bulunan en ucuz", "kısa görüşlü oyuncu: kartsız, ilk kart /8, akıllı /8"], rows.map((r) => [r.id, `${r.spent}/${r.available}`, pct(1 - r.spent / r.available), `$${r.tightest}`, `${pct(r.load)} → ${pct(r.loadHigh)}`, `${pct(r.late)} → ${pct(r.lateHigh)}`, r.lost.join(", ") || "-", r.lostHigh.join(", ") || "-", r.limit, r.cheap ?? "bulunamadı", `${r.tight.none[0].won ? "kazanır" : "kaybeder"}, ${wins(r.tight.first)}, ${wins(r.tight.smart)}`]));
  for (const r of rows) if (r.repaired) console.log(`Düzeltilmiş örnek koşu ${r.id}: $${r.ref}, −%2/0/+%2 ile ${r.repairOk ? "kazanır" : "KAYBEDER"}`);
  for (const r of rows) for (const l of r.loses) if (l.survives.length) console.log(`Kaybetmesi gereken "${l.name}" (${r.id}, dalga ${l.wave}) şu sapmalarla geçer: ${l.survives.join(", ")}`);
  console.log();
  table(["bölüm", "bölüm kartları: 1., 2.… dalgadan sonra alınırsa $", "genel kartlar, 1. dalgadan sonra $"], rows.map((r) => [r.id, r.cards.map((c) => `${c.title}: ${c.value ? c.value.join(" ") : "etkisi yok"}`).join("; "), r.general.filter((c) => c.value.some((v) => v)).map((c) => `${c.title} ${c.value.join(" ")}`).join("; ")]));
  table(["bölüm", "yanlış ayar", "örnek kurulum", "en ucuz: doğru → yanlış ayar"], rows.flatMap((r) => r.dials.map((x) => [r.id, x.option, x.lost[0] ?? (x.money ? "yine kazanır" : "parası yetmez"), `${r.cheap ?? "?"} → ${x.cheap ?? "bulunamadı"}`])));
  const every = rows.flatMap((r) => (["tight", "roomy", "paid"] as const).flatMap((m) => (["none", "first", "smart"] as const).flatMap((c) => r[m][c].map((x) => ({ key: `${m} ${c}`, ...x, r })))));
  const rules: [string, (r: (typeof rows)[number]) => number][] = [["bugün", (r) => r.limit], ["örnek", (r) => Math.ceil(r.ref / 5) * 5], ["en ucuz", (r) => r.cheap ?? r.ref], ["örnek − 20", (r) => r.ref - 20], ["en ucuz − 20", (r) => (r.cheap ?? r.ref) - 20]];
  console.log("Kısa görüşlü oyuncu. tight: en ucuz alım; roomy: %25 pay bırakır; paid: tight + soru ödülleri. Sağdaki sütunlar: kazananların kaçı ★★ alırdı?\n");
  table(["oyuncu", "kazandı", ...rules.map(([n]) => n)], [...new Set(every.map((x) => x.key))].map((key) => { const mine = every.filter((x) => x.key === key); const won = mine.filter((x) => x.won); return [key, `${won.length}/${mine.length}`, ...rules.map(([, f]) => pct(won.filter((x) => x.spent <= f(x.r)).length / won.length))]; }));
  for (const [name, f] of rules) console.log(`${name}: hiçbir koşunun ulaşamadığı bölümler: ${rows.filter((r) => !every.some((x) => x.r === r && x.won && x.spent <= f(r))).map((r) => r.id).join(", ") || "yok"}`);
  console.log("\nKartsız kaybeden kısa görüşlü oyuncu:", rows.filter((r) => !r.tight.none[0].won).map((r) => `${r.id} (${r.tight.none[0].waves + 1}. dalga)`).join(", "));
  console.log("\nBulunan en ucuz planlar:");
  for (const r of rows) console.log(`- ${r.id}: ${r.cheapPlan}`);
}

async function main(sections: string[]) {
  const on = (s: string) => !sections.length || sections.includes(s);
  const levels = Object.keys(LEVEL_DATA);
  const jobs: Job[] = [...(on("engine") ? ["engine" as const] : []), ...(on("cards") ? CLASSIC.map((s) => `cards:${s.id}` as const) : []), ...(on("prices") ? CLASSIC.map((s) => `prices:${s.id}` as const) : []), ...(on("levels") ? levels.map((id) => `levels:${id}` as const) : [])];
  const out = await spread(jobs);
  const of = <X,>(name: string) => out.filter((_, i) => jobs[i].split(":")[0] === name) as X[];
  for (const e of of<ReturnType<typeof engineJob>>("engine")) console.log(`## Motor\n\n${e.cases} rastgele tahta: elle hesaptan farklı ${e.differ} (sonucu değişen ${e.flipped}), en büyük doluluk farkı ${(e.farthest * 100).toFixed(2)}%. Yük %10 artınca gecikmesi ya da doluluğu düşen: ${e.down}.\n`);
  if (on("cards")) printCards(of("cards"));
  if (on("prices")) printPrices(of("prices"));
  if (on("levels")) printLevels(of("levels"));
}
if (process.argv[1]?.endsWith("balance.ts")) {
  if (process.argv[2] === "--worker") process.on("message", (m: { at: number; job: string }) => process.send!({ at: m.at, result: work(m.job) }));
  else void main(process.argv.slice(2));
}
