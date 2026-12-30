/**
 * Denge sınaması için basit, açgözlü otomatik oyuncu. Yalnız oyuncunun da gördüğü bilgiyi kullanır:
 * duyurulan dalga ve olay, tahmin (forecast), bütçe ve kart teklifi. Mükemmel değildir;
 * "düşünen bir oyuncu kazanabilir mi?" sorusunun alt sınırıdır.
 */
import type { Board } from "../src/lib/game/board";
import type { CardId } from "../src/lib/game/cards";
import type { ComponentKind } from "../src/lib/game/components";
import { newRun, reduceRun, scenarioOf, type Action, type Run } from "../src/lib/game/run";
import { catalogOf } from "../src/lib/game/scenario";
import { forecast } from "../src/lib/game/simulation";

const go = (r: Run, ...a: Action[]) => a.reduce(reduceRun, r);
const kinds = (b: Board, ...k: string[]) => b.nodes.filter((n) => k.includes(n.kind)).map((n) => n.id);

/** Oyuncunun kullandığı araçlar: bölümde satılanlardan. Ortak katalogda HAProxy, Node.js/Go, SQLite → PostgreSQL ve Redis ile oynar. */
function kit(r: Run) {
  const sold = catalogOf(scenarioOf(r));
  const has = (...ks: ComponentKind[]) => ks.filter((k) => sold.includes(k));
  return {
    edge: has("varnish")[0],
    lb: has("haproxy", "nginx")[0],
    apps: sold.includes("go") ? has("node", "go") : has("python", "node"),
    dbs: sold.includes("postgres") ? has("sqlite", "postgres") : has("sqlite", "mysql"),
  };
}

/** Tüm bağlantıları sıfırdan kurar: istemci → (Varnish →) (yük dengeleyici →) sunucular → veritabanı + Redis. */
export function rewire(r: Run): Run {
  r = { ...r, board: { ...r.board, links: [] } };
  const edge = kinds(r.board, "varnish")[0];
  const lb = kinds(r.board, "haproxy", "nginx")[0];
  const apps = kinds(r.board, "python", "node", "go");
  const db = kinds(r.board, "postgres", "mysql", "sqlite")[0];
  const cache = kinds(r.board, "redis", "memcached")[0];
  if (!apps.length) return r;
  if (edge) r = go(r, { type: "connect", from: "client", to: edge });
  const front = edge ?? "client";
  if (lb) r = go(r, { type: "connect", from: front, to: lb }, ...apps.map((a): Action => ({ type: "connect", from: lb, to: a })));
  else r = go(r, { type: "connect", from: front, to: apps[0] });
  for (const a of apps) {
    if (db) r = go(r, { type: "connect", from: a, to: db });
    if (cache) r = go(r, { type: "connect", from: a, to: cache });
  }
  return { ...r, notice: null };
}

/** Düşük = iyi. Güvenli pay: tohum sapması ±%2 ve kuyruk eğrisi doyuma yakın dik olduğu için %92 doluluk ve %90 gecikme sınırı. */
export function badness(r: Run): number {
  const sc = scenarioOf(r);
  const f = forecast(r.board, sc.waves[r.waveIndex], r.mods, sc.latencyGoalMs);
  if (!f) return 1e9;
  const ok = f.errors === 0 && f.bottleneck.util <= 0.92 && f.latencyMs < sc.latencyGoalMs * 0.9;
  return (ok ? 0 : 1000) + f.errors + f.bottleneck.util * 100 + (f.latencyMs / sc.latencyGoalMs) * 100;
}

const place = (r: Run, ...ks: ComponentKind[]) => rewire(go(r, ...ks.map((kind): Action => ({ type: "place", kind }))));

function candidates(r: Run): Run[] {
  const b = r.board;
  const out: Run[] = [];
  const use = kit(r);
  const hasLb = kinds(b, use.lb).length > 0;
  const apps = kinds(b, ...use.apps).length;
  const db = kinds(b, ...use.dbs)[0];
  if (!apps || !db) {
    for (const app of use.apps) for (const d of use.dbs) out.push(place(r, ...(apps ? [] : [app]), ...(db ? [] : [d])));
    return out;
  }
  for (const app of use.apps) {
    out.push(hasLb ? place(r, app) : place(r, use.lb, app));
    out.push(hasLb ? place(r, app, app) : place(r, use.lb, app, app));
  }
  if (use.edge && !kinds(b, use.edge).length) out.push(place(r, use.edge));
  if (!kinds(b, "redis").length) out.push(place(r, "redis"));
  if (!hasLb) out.push(place(r, use.lb));
  if (kinds(b, "sqlite").length) out.push(rewire(go(r, { type: "remove", id: db }, { type: "place", kind: use.dbs[1] })));
  // Node.js → Go değişimi (sıkı gecikme hedefleri için)
  const node = kinds(b, "node")[0];
  if (node && hasLb && use.apps.includes("go")) out.push(rewire(go(r, { type: "remove", id: node }, { type: "place", kind: "go" })));
  return out.filter((c) => c.notice?.tone !== "error" && c.budget >= 0);
}

/** Bütçe yettikçe tahmini en çok iyileştiren adımı uygular. */
export function improve(r: Run): Run {
  for (let i = 0; i < 40; i++) {
    const now = badness(r);
    if (now < 1000) return r;
    let best: Run | null = null;
    let bestScore = now;
    for (const c of candidates(r)) {
      const s = badness(c);
      if (s < bestScore - 0.01 || (best && Math.abs(s - bestScore) < 0.01 && c.budget > best.budget)) {
        best = c;
        bestScore = s;
      }
    }
    if (!best) return r;
    r = best;
  }
  return r;
}

/** Kart seçimi: her teklifi sıradaki dalgaya karşı açgözlü kurulumla dener. `naive` ise ilk kartı alır. */
function pickCard(r: Run, naive: boolean): Run {
  if (naive) return rewire(go(r, { type: "pick", card: r.offer[0] }));
  let best: Run | null = null;
  let bestKey = [Infinity, Infinity, Infinity];
  for (const card of r.offer as CardId[]) {
    const after = improve(rewire(go(r, { type: "pick", card })));
    const key = [badness(after) >= 1000 ? 1 : 0, Math.round(dataPressure(after) * 20), -after.budget];
    if (key[0] < bestKey[0] || (key[0] === bestKey[0] && (key[1] < bestKey[1] || (key[1] === bestKey[1] && key[2] < bestKey[2])))) {
      best = go(r, { type: "pick", card });
      bestKey = key;
    }
  }
  return rewire(best!);
}

/** Kalan dalgalarda veri katmanının (yalnız kartla büyüyebilen kısım) en yüksek doluluğu; %85 altı 0 sayılır. */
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

export type AutoResult = { won: boolean; wavesPassed: number; leftover: number; spent: number; run: Run };

export function autoplay(scenario: string, seed: number, naive = false): AutoResult {
  let r = go(newRun(seed, "2d", scenario), { type: "start" });
  for (let guard = 0; guard < 20 && r.phase !== "won" && r.phase !== "lost"; guard++) {
    if (r.phase === "build") r = go(improve(r), { type: "test" });
    else if (r.phase === "question") r = go(r, { type: "continue" }); // sorunun ödülü hesaba katılmaz
    else if (r.phase === "cards") r = pickCard(r, naive);
  }
  return { won: r.phase === "won", wavesPassed: r.history.filter((h) => h.survived).length, leftover: r.budget, spent: r.spent, run: r };
}
