/**
 * Mimari Arenası denge ölçümleri: docs/arena/balance-report.md içindeki sayıların kaynağı.
 *
 *   npx tsx scripts/balance.ts            tüm bölümler (yaklaşık bir dakika, en çok 4 süreç)
 *   npx tsx scripts/balance.ts engine     yalnız bir bölüm: engine | seeds | cards | prices | levels
 *
 * Rastgelelik yok: aynı kod her zaman aynı çıktıyı verir. Oyunu değiştirmez, yalnız ölçer.
 */
import { SPECS, type ComponentKind } from "../src/lib/game/components";
import { CLIENT_ID, type Board, type GNode } from "../src/lib/game/board";
import { applyMods, CARD_ORDER, eligibleCards, FUNDING, type CardId } from "../src/lib/game/cards";
import { eventEffect } from "../src/lib/game/events";
import { newRun, reduceRun, refundFor, scenarioOf, type Action, type Run } from "../src/lib/game/run";
import { catalogOf, SCENARIOS, type Scenario, type Wave } from "../src/lib/game/scenario";
import { baseMods, forecast, simulate, type Mods } from "../src/lib/game/simulation";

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
  ms += (inside / all) * (base + Math.max(...apps.map(({ s }, i) => wait(appUtil[i], s.serviceMs!))) + e.extraMs);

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
  const sc = pick(SCENARIOS.filter((s) => !s.level));
  const sold = catalogOf(sc);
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

const NEVER = 1e9;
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

/* ------------------------------------------------------------------ */
/* 3. Oyuncular: gerçek motorda, gerçek kurallarla oynar                */
/* ------------------------------------------------------------------ */

const go = (r: Run, ...a: Action[]) => a.reduce((x, y) => reduceRun(x, y), r);
type Owned = { at: number[]; counts: Map<ComponentKind, number>; /** Türün satılınca getireceği paralar, büyükten küçüğe. */ back: Map<ComponentKind, number[]>; extra: number };
/** Tahtadaki parçalar, çözücünün kurulum uzayında. Uzaya sığmayanlar (üçüncü tür sunucu) `extra` olarak sayılır ve bağlanmaz. */
function owned(run: Run): Owned {
  const counts = new Map<ComponentKind, number>();
  const back = new Map<ComponentKind, number[]>();
  for (const n of run.board.nodes.slice(1)) {
    counts.set(n.kind, (counts.get(n.kind) ?? 0) + 1);
    back.set(n.kind, [...(back.get(n.kind) ?? []), n.boughtWave === run.waveIndex ? n.paid : Math.floor(n.paid / 2)].sort((a, b) => b - a));
  }
  return { at: [], counts, back, extra: 0 };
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
function needed(run: Run, waveIndex: number, mods: Mods, freeNode: boolean, style: Style): number {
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

export type Seat = { run: Run; offer: CardId[]; /** Oyuncunun gözüyle değer. */ values: Partial<Record<CardId, number>>; /** Bütün dalgalar bilinseydi değer. */ dollars: Partial<Record<CardId, number>>; cash: number; need: number; picked?: CardId };
export type Played = { won: boolean; run: Run; seats: Seat[] };
export type Options = { style: Style; seed: number; /** Hiç kart alınmaz. */ noCards?: boolean; ban?: CardId; force?: CardId; budget?: number; answers?: number };
/** Bir koşuyu baştan sona oynar. Kart önünde bütün uygun kartların değerini de not eder. */
export function play(sc: Scenario, o: Options): Played {
  const s = spaceOf(sc);
  let r = go(newRun(o.seed), { type: "start", scenario: sc.id });
  if (o.budget !== undefined) r = { ...r, budget: o.budget };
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
      const eligible = eligibleCards(r.board, r.picked);
      const values = Object.fromEntries(eligible.map((c) => [c, worth(r, c, o.style)])) as Seat["values"];
      const dollars = o.style === "planner" ? values : (Object.fromEntries(eligible.map((c) => [c, worth(r, c)])) as Seat["values"]);
      const seat: Seat = { run: r, offer: r.offer, values, dollars, cash: r.budget, need: needed(r, r.waveIndex + 1, r.mods, false, o.style) };
      seats.push(seat);
      if (o.noCards) { r = { ...r, phase: "build", waveIndex: r.waveIndex + 1, offer: [] }; continue; }
      const offer = r.offer.filter((c) => c !== o.ban);
      const list = o.force && offer.includes(o.force) ? [o.force] : offer;
      const best = [...list].sort((a, b) => values[b]! - values[a]! || CARD_ORDER.indexOf(a) - CARD_ORDER.indexOf(b))[0];
      seat.picked = best;
      r = go(r, { type: "pick", card: best });
    }
  }
  return { won: r.phase === "won", run: r, seats };
}
