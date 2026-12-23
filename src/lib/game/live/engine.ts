/**
 * Canlı akış motoru: oyuncunun çizdiği bağlantılar isteklerin yürüdüğü yoldur, parçalar istekleri sırayla işler.
 * Her şey saf fonksiyondur (`reduce`); ekran yalnız durumu çizer. Metinler Türkçe anahtardır, ekranda çevrilir.
 */
import { m } from "@/i18n/core";
import { MAX_HEARTS, MAX_LEVEL, PARTS, SPEED, START_MONEY, upgradeCost, WAVES, type Kind, type ReqKind } from "./level";

export type PartKind = Exclude<Kind, "client">;
export type Pos = { x: number; y: number };
export type Req = { id: number; kind: ReqKind; /** Sunucudan geçti mi? */ served: boolean; age: number };
export type Node = Pos & {
  id: string;
  kind: Kind;
  level: number;
  paid: number;
  queue: Req[];
  /** Kuyruğun başındaki isteğin işlenme süresi. */
  busy: number;
  /** Dalga sırasında yolu değişen parça bu kadar saniye kapalı kalır. */
  off: number;
  /** Önbelleğin gördüğü okuma ya da dengeleyicinin sıradaki kolu. */
  count: number;
  /** Bu parçada düşen istek sayısı (bu dalgada). */
  lost: number;
  /** Ekrandaki kısa parlama: cevapladı/durdurdu ya da düşürdü. */
  flash: { good: boolean; left: number } | null;
};
export type Link = { from: string; to: string };
/** Yolda yürüyen istek; `p` 0–1 arası ilerleme. */
export type Moving = { req: Req; from: string; to: string; p: number };
export type Phase = "build" | "wave" | "won" | "lost";
export type Loss = "full" | "bot" | "slow" | "cut";
type Board = { nodes: Node[]; links: Link[]; money: number; spent: number; hearts: number; answered: number; waited: number };
export type Live = Board & {
  phase: Phase;
  wave: number;
  clock: number;
  sent: number;
  moving: Moving[];
  /** Acil güç: kalan süre ve bu dalgada kullanıldı mı. */
  boost: number;
  boostUsed: boolean;
  /** Oyuncu parçaları elle dizdiyse yerleşim kendiliğinden düzeltilmez. */
  manual: boolean;
  nextId: number;
  notice: { text: string; vars?: Record<string, string | number>; n: number } | null;
  lastLoss: { why: Loss; kind: Kind } | null;
  /** Dalganın başındaki tahta: kaybedince buradan yeniden denenir. */
  before: Board | null;
};

export const CLIENT = "client";
export const COLS = 9;
export const ROWS = 4;
const TRAVEL = 0.22; // bir hücreyi yürüme süresi (sn)
const PATIENCE = 9;
const OFF = 1.6;
const BOOST = 5;
const NEAR = 0.85;
/** Yolun ana satırı. */
const ROW = 1;

const node = (id: string, kind: Kind, x: number, y: number, paid = 0): Node => ({ id, kind, x, y, level: 1, paid, queue: [], busy: 0, off: 0, count: 0, lost: 0, flash: null });
export const newLive = (): Live => ({
  nodes: [node(CLIENT, "client", 0, ROW)], links: [], money: START_MONEY, spent: 0, hearts: MAX_HEARTS, answered: 0, waited: 0,
  phase: "build", wave: 0, clock: 0, sent: 0, moving: [], boost: 0, boostUsed: false, manual: false, nextId: 1, notice: null, lastLoss: null, before: null,
});

export type Target = { on: "auto" } | { on: "link"; from: string; to: string } | { on: "cell"; at: Pos };
export type Action =
  | { type: "buy"; kind: PartKind; target: Target }
  | { type: "drop"; id: string; target: Exclude<Target, { on: "auto" }> }
  | { type: "shift"; id: string; dir: -1 | 1 }
  | { type: "connect"; from: string; to: string }
  | { type: "cut"; from: string; to: string }
  | { type: "sell"; id: string }
  | { type: "upgrade"; id: string }
  | { type: "tidy" }
  | { type: "start" }
  | { type: "boost" }
  | { type: "tick"; dt: number }
  | { type: "retry" }
  | { type: "restart" }
  /** Dil değişiminde taşınan durum. */
  | { type: "load"; state: Live };

/* ------------------------------ sorgular ------------------------------ */

export const byId = (s: Pick<Live, "nodes">, id: string) => s.nodes.find((n) => n.id === id);
const outs = (links: Link[], id: string) => links.filter((l) => l.from === id);
const ins = (links: Link[], id: string) => links.filter((l) => l.to === id);
/** Bu dalgaya kadar açılmış parçalar. */
export const unlocked = (wave: number): PartKind[] => WAVES.slice(0, wave + 1).flatMap((w) => w.unlocks);
export const refund = (s: Live, id: string) => Math.floor((byId(s, id)?.paid ?? 0) * (s.phase === "build" ? 1 : 0.5));
export const averageSeconds = (s: Board) => (s.answered ? s.waited / s.answered : 0);

function reaches(links: Link[], from: string, to: string): boolean {
  return from === to || outs(links, from).some((l) => reaches(links, l.to, to));
}
/** Kullanıcıdan ulaşılan parçalar. */
export function onPath(s: Pick<Live, "links">): Set<string> {
  const seen = new Set<string>();
  const go = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    outs(s.links, id).forEach((l) => go(l.to));
  };
  go(CLIENT);
  return seen;
}

/** Yol çalışır mı? Değilse ilk sorun ve hangi parçada olduğu. */
export function problem(s: Pick<Live, "nodes" | "links">): { text: string; id: string } | null {
  const walk = (id: string, served: boolean): { text: string; id: string } | null => {
    const n = byId(s, id)!;
    if (n.kind === "db") return served ? null : { text: m("Veritabanına sunucudan geçmeden ulaşılmaz."), id };
    const next = outs(s.links, id);
    if (!next.length) {
      if (id === CLIENT) return { text: s.nodes.length > 1 ? m("Kullanıcının ● noktasını bir parçaya sürükle.") : m("Yol boş: bir parça seç."), id };
      return { text: m("Yol burada bitiyor: veritabanına kadar uzat."), id };
    }
    for (const l of next) {
      const p = walk(l.to, served || n.kind === "server");
      if (p) return p;
    }
    return null;
  };
  return walk(CLIENT, false);
}

/* ------------------------------ yol düzenleme ------------------------------ */

/** Bağlantı kurulabilir mi? Tek çıkışlı parçada eski çıkışın yerini alır. */
export function linked(s: Pick<Live, "nodes" | "links">, from: string, to: string): { links: Link[] } | { why: string } {
  const a = byId(s, from);
  const b = byId(s, to);
  if (!a || !b || from === to) return { why: m("Buraya bağlanamaz.") };
  if (a.kind === "db") return { why: m("Veritabanı yolun sonudur.") };
  if (b.kind === "client") return { why: m("Kullanıcı yolun başıdır.") };
  const rest = s.links.filter((l) => !(l.from === from && (a.kind !== "balancer" || l.to === to)));
  if (reaches(rest, to, from)) return { why: m("Bu bağlantı yolu daireye çevirir.") };
  return { links: [...rest, { from, to }] };
}

/** Parçayı yoldan çıkarır, öncekileri sonrakine bağlar. */
function bridged(links: Link[], id: string): Link[] {
  const next = outs(links, id)[0]?.to;
  const rest = links.filter((l) => l.from !== id && l.to !== id);
  if (!next) return rest;
  for (const l of ins(links, id)) if (!rest.some((r) => r.from === l.from && r.to === next)) rest.push({ from: l.from, to: next });
  return rest;
}
const insertOn = (links: Link[], l: Link, id: string): Link[] => [...links.filter((x) => !(x.from === l.from && x.to === l.to)), { from: l.from, to: id }, { from: id, to: l.to }];
/** Parçayı bir diğerinin önüne koyar: ona gelen bütün yollar önce buradan geçer. */
const insertBefore = (links: Link[], before: string, id: string): Link[] => [...links.map((l) => (l.to === before ? { ...l, to: id } : l)), { from: id, to: before }];

/** Tıklayarak alınan parçanın yoldaki yeri: veritabanı sona, diğerleri veritabanının hemen önüne. */
function autoLinks(s: Live, n: Node): Link[] {
  const path = onPath(s);
  const on = s.nodes.filter((x) => x.id !== n.id && path.has(x.id));
  const db = on.find((x) => x.kind === "db");
  const ends = on.filter((x) => x.kind !== "db" && !outs(s.links, x.id).length);
  if (n.kind === "db") return db ? s.links : [...s.links, ...ends.map((x) => ({ from: x.id, to: n.id }))];
  const server = on.find((x) => x.kind === "server");
  if (n.kind === "server" && server) {
    const balancer = on.find((x) => x.kind === "balancer");
    // Dengeleyici yoksa ikinci sunucu boşta bekler: arka arkaya iki sunucu yalnız yavaşlatır.
    if (!balancer) return s.links;
    const after = outs(s.links, server.id)[0];
    return [...s.links, { from: balancer.id, to: n.id }, ...(after ? [{ from: n.id, to: after.to }] : [])];
  }
  if (n.kind === "balancer" && server) {
    const links = insertBefore(s.links, server.id, n.id);
    const after = outs(links, server.id)[0];
    const idle = s.nodes.filter((x) => x.kind === "server" && !path.has(x.id));
    return [...links.filter((l) => !idle.some((x) => x.id === l.from)), ...idle.flatMap((x) => [{ from: n.id, to: x.id }, ...(after ? [{ from: x.id, to: after.to }] : [])])];
  }
  if (db) return insertBefore(s.links, db.id, n.id);
  return [...s.links, ...ends.map((x) => ({ from: x.id, to: n.id }))];
}

/** Yolu soldan sağa, kolları alt alta dizer; boşta kalanlar en alta iner. */
function tidied(nodes: Node[], links: Link[]): Node[] {
  const depth = new Map<string, number>([[CLIENT, 0]]);
  const go = (id: string, d: number) =>
    outs(links, id).forEach((l) => {
      if ((depth.get(l.to) ?? -1) < d + 1) {
        depth.set(l.to, d + 1);
        go(l.to, d + 1);
      }
    });
  go(CLIENT, 0);
  const deepest = Math.max(1, ...depth.values());
  const step = Math.min(1.7, (COLS - 1) / deepest);
  let idle = 0;
  return nodes.map((n) => {
    const d = depth.get(n.id);
    if (d === undefined) return { ...n, x: 1 + idle++ * 1.2, y: ROWS - 1 };
    const row = nodes.filter((o) => depth.get(o.id) === d);
    return { ...n, x: d * step, y: ROW + (row.findIndex((o) => o.id === n.id) - (row.length - 1) / 2) * Math.min(1, 2 / Math.max(1, row.length - 1)) };
  });
}

const clampPos = (p: Pos): Pos => ({ x: Math.max(0, Math.min(COLS - 1, Math.round(p.x * 2) / 2)), y: Math.max(0, Math.min(ROWS - 1, Math.round(p.y * 2) / 2)) });
const taken = (s: Live, at: Pos, id?: string) => s.nodes.some((n) => n.id !== id && Math.abs(n.x - at.x) < NEAR && Math.abs(n.y - at.y) < NEAR);
/** İstenen yere en yakın boş yer. */
function freeNear(s: Live, at: Pos, id: string): Pos {
  let best = clampPos(at);
  let score = Infinity;
  for (let x = 0; x <= COLS - 1; x += 0.5)
    for (let y = 0; y <= ROWS - 1; y += 0.5) {
      const d = Math.hypot(x - at.x, y - at.y);
      if (d < score && !taken(s, { x, y }, id)) [best, score] = [{ x, y }, d];
    }
  return best;
}

const say = (s: Live, text: string, vars?: Record<string, string | number>): Live => ({ ...s, notice: { text, vars, n: (s.notice?.n ?? 0) + 1 } });
const editable = (s: Live) => s.phase === "build" || s.phase === "wave";

/** Yeni bağlantıları uygular: yoldaki istekleri geri alır, dalga sırasında çıkışı değişen parçaları kısa süre kapatır. */
function relink(s: Live, links: Link[]): Live {
  const key = (ls: Link[], id: string) => outs(ls, id).map((l) => l.to).sort().join();
  const back = s.moving.filter((v) => !links.some((l) => l.from === v.from && l.to === v.to));
  let nodes = s.nodes.map((n) => {
    const returned = back.filter((v) => v.from === n.id).map((v) => v.req);
    const changed = s.phase === "wave" && n.id !== CLIENT && key(s.links, n.id) !== key(links, n.id);
    return returned.length || changed ? { ...n, queue: [...returned, ...n.queue], off: changed ? OFF : n.off } : n;
  });
  if (!s.manual) nodes = tidied(nodes, links);
  return { ...s, links, nodes, moving: s.moving.filter((v) => !back.includes(v)), notice: null };
}

/* ------------------------------ zaman ------------------------------ */

function tick(prev: Live, dt: number): Live {
  const wave = WAVES[prev.wave];
  const s: Live = { ...prev, clock: prev.clock + dt, boost: Math.max(0, prev.boost - dt) };
  const nodes = new Map(prev.nodes.map((n) => [n.id, { ...n, queue: [...n.queue], off: Math.max(0, n.off - dt), flash: n.flash && n.flash.left > dt ? { ...n.flash, left: n.flash.left - dt } : null }]));
  const moving: Moving[] = [];

  const lose = (n: Node, why: Loss) => {
    s.hearts = Math.max(0, s.hearts - 1);
    n.lost++;
    n.flash = { good: false, left: 0.5 };
    s.lastLoss = { why, kind: n.kind };
  };
  const answer = (n: Node, r: Req) => {
    s.answered++;
    s.waited += r.age;
    if (s.answered % 2 === 0) s.money++; // her iki cevap bir para
    n.flash = { good: true, left: 0.18 };
  };
  const send = (n: Node, r: Req) => {
    const to = outs(s.links, n.id);
    if (!to.length) return lose(n, "cut");
    // Dengeleyici en kısa sıraya, eşitse sırayla gönderir.
    const load = (id: string) => nodes.get(id)!.queue.length + moving.filter((v) => v.to === id).length;
    const order = to.map((_, i) => to[(i + n.count) % to.length]);
    const pick = order.reduce((a, b) => (load(b.to) < load(a.to) ? b : a));
    if (n.kind === "balancer") n.count++;
    moving.push({ req: r, from: n.id, to: pick.to, p: 0 });
  };

  for (const v of prev.moving) {
    const a = nodes.get(v.from)!;
    const b = nodes.get(v.to)!;
    const p = v.p + dt / Math.max(0.12, Math.hypot(a.x - b.x, a.y - b.y) * TRAVEL);
    const req = { ...v.req, age: v.req.age + dt };
    if (p < 1) moving.push({ ...v, req, p });
    else if (b.queue.length >= PARTS[b.kind as PartKind].room) lose(b, "full");
    else b.queue.push(req);
  }

  while (s.sent < wave.requests.length && s.clock >= s.sent * wave.gap) {
    send(nodes.get(CLIENT)!, { id: s.sent, kind: wave.requests[s.sent] as ReqKind, served: false, age: 0 });
    s.sent++;
  }

  for (const n of nodes.values()) {
    if (n.kind === "client") {
      // Yolu değişince kullanıcıya dönen istekler yeniden yola çıkar.
      n.queue.splice(0).forEach((r) => send(n, r));
      continue;
    }
    n.queue = n.queue.map((r) => ({ ...r, age: r.age + dt })).filter((r) => {
      if (r.age <= PATIENCE) return true;
      if (r.kind !== "b") lose(n, "slow");
      return false;
    });
    if (n.off || !n.queue.length) {
      if (!n.queue.length) n.busy = 0;
      continue;
    }
    n.busy += dt * SPEED[n.level - 1] * (s.boost ? 2 : 1);
    if (n.busy < PARTS[n.kind].service) continue;
    n.busy = 0;
    const r = n.queue.shift()!;
    if (n.kind === "filter" && r.kind === "b") {
      n.flash = { good: true, left: 0.18 };
      continue;
    }
    if (n.kind === "db") {
      if (r.kind === "b") lose(n, "bot");
      else answer(n, r);
      continue;
    }
    if (n.kind === "cache" && r.kind === "r") {
      const seen = ++n.count;
      // Sunucudan önce yalnız herkese aynı olan sayfalar (yarısı), sonra veri de (dörtte üçü) hazır cevaplanır.
      if (seen > (wave.cold ?? 0) && (r.served ? seen % 4 !== 0 : seen % 2 === 0)) {
        answer(n, r);
        continue;
      }
    }
    send(n, n.kind === "server" ? { ...r, served: true } : r);
  }

  s.nodes = [...nodes.values()];
  s.moving = moving;
  if (s.hearts <= 0) return { ...s, phase: "lost", moving: [] };
  const done = s.sent >= wave.requests.length && !moving.length && s.nodes.every((n) => !n.queue.length);
  if (!done) return s;
  const last = s.wave === WAVES.length - 1;
  return { ...s, phase: last ? "won" : "build", wave: last ? s.wave : s.wave + 1, money: s.money + wave.reward, boost: 0, moving: [], nodes: s.nodes.map((n) => ({ ...n, off: 0, busy: 0, flash: null })) };
}

/* ------------------------------ eylemler ------------------------------ */

export function reduce(s: Live, a: Action): Live {
  switch (a.type) {
    case "restart":
      return newLive();
    case "load":
      return a.state;
    case "retry":
      return s.before ? { ...s, ...s.before, phase: "build", clock: 0, sent: 0, moving: [], boost: 0, boostUsed: false, lastLoss: null, notice: null } : newLive();
    case "tick":
      return s.phase === "wave" ? tick(s, a.dt) : s;
    case "start": {
      if (s.phase !== "build") return s;
      const p = problem(s);
      if (p) return say(s, p.text);
      const nodes = s.nodes.map((n) => ({ ...n, queue: [], busy: 0, off: 0, count: 0, lost: 0, flash: null }));
      const { links, money, spent, hearts, answered, waited } = s;
      return { ...s, nodes, phase: "wave", clock: 0, sent: 0, moving: [], boost: 0, boostUsed: false, lastLoss: null, notice: null, before: { nodes, links, money, spent, hearts, answered, waited } };
    }
    case "boost":
      return s.phase === "wave" && !s.boostUsed ? { ...s, boost: BOOST, boostUsed: true } : s;
    case "tidy":
      return { ...s, manual: false, nodes: tidied(s.nodes, s.links) };
    case "buy": {
      const spec = PARTS[a.kind];
      if (!editable(s) || !unlocked(s.wave).includes(a.kind)) return s;
      if (s.money < spec.cost) return say(s, m("{n} para eksik."), { n: spec.cost - s.money });
      if (a.kind === "db" && s.nodes.some((n) => n.kind === "db")) return say(s, m("Tek veritabanı yeter; onu yükselt."));
      const id = `${a.kind}-${s.nextId}`;
      const fresh = node(id, a.kind, 4, 3, spec.cost);
      const base: Live = { ...s, nextId: s.nextId + 1, money: s.money - spec.cost, spent: s.spent + spec.cost, nodes: [...s.nodes, fresh] };
      const put = (at: Pos, manual: boolean): Live => ({ ...base, manual, nodes: base.nodes.map((n) => (n.id === id ? { ...n, ...freeNear(base, at, id) } : n)) });
      if (a.target.on === "cell") return put(a.target.at, true);
      if (a.target.on === "link") {
        const { from, to } = a.target;
        const l = s.links.find((x) => x.from === from && x.to === to);
        if (!l || a.kind === "db") return say(s, m("Veritabanı yolun sonudur."));
        const [p, q] = [byId(s, from)!, byId(s, to)!];
        return relink(put({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, s.manual), insertOn(s.links, l, id));
      }
      const links = autoLinks(base, fresh);
      const prev = links.find((l) => l.to === id);
      const p = prev ? byId(s, prev.from) : undefined;
      const placed = relink(put(p ? { x: p.x + 1.5, y: p.y } : { x: 4, y: 3 }, s.manual), links);
      return prev || a.kind !== "server" ? placed : say(placed, m("İkinci sunucuya yol yok: araya dengeleyici koy."));
    }
    case "drop": {
      const n = byId(s, a.id);
      if (!n || !editable(s) || n.kind === "client") return s;
      if (a.target.on === "cell") {
        const at = clampPos(a.target.at);
        return taken(s, at, n.id) ? s : { ...s, manual: true, nodes: s.nodes.map((x) => (x.id === n.id ? { ...x, ...at } : x)) };
      }
      const { from, to } = a.target;
      if (from === n.id || to === n.id) return s;
      if (n.kind === "db") return say(s, m("Veritabanı yolun sonudur."));
      const rest = bridged(s.links, n.id);
      if (!rest.some((l) => l.from === from && l.to === to)) return s;
      const links = insertOn(rest, { from, to }, n.id);
      const [p, q] = [byId(s, from)!, byId(s, to)!];
      const at = freeNear(s, { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, n.id);
      return relink({ ...s, nodes: s.nodes.map((x) => (x.id === n.id ? { ...x, ...at } : x)) }, links);
    }
    case "shift": {
      const n = byId(s, a.id);
      if (!n || !editable(s) || n.kind === "client" || n.kind === "db") return s;
      const branching = (id: string) => outs(s.links, id).length > 1;
      if (branching(n.id)) return say(s, m("Kolları olan parçayı taşımak için önce kolları çöz."));
      const near = a.dir < 0 ? ins(s.links, n.id)[0]?.from : outs(s.links, n.id)[0]?.to;
      const other = near && byId(s, near);
      if (!other || other.kind === "client" || other.kind === "db") return s;
      const rest = bridged(s.links, n.id);
      let links: Link[];
      if (a.dir < 0) links = insertBefore(rest, other.id, n.id);
      else {
        if (branching(other.id)) return say(s, m("Bir kolun içine koymak için parçayı o çizgiye sürükle."));
        const next = outs(rest, other.id)[0];
        links = next ? insertOn(rest, next, n.id) : [...rest, { from: other.id, to: n.id }];
      }
      const swapped = s.nodes.map((x) => (x.id === n.id ? { ...x, x: other.x, y: other.y } : x.id === other.id ? { ...x, x: n.x, y: n.y } : x));
      return relink({ ...s, nodes: swapped }, links);
    }
    case "connect": {
      if (!editable(s)) return s;
      const r = linked(s, a.from, a.to);
      return "why" in r ? say(s, r.why) : relink(s, r.links);
    }
    case "cut":
      return editable(s) ? relink(s, s.links.filter((l) => !(l.from === a.from && l.to === a.to))) : s;
    case "sell": {
      const n = byId(s, a.id);
      if (!n || !editable(s) || n.kind === "client") return s;
      const back = refund(s, n.id);
      const from = ins(s.links, n.id)[0]?.from;
      // Üzerindeki ve ona yürüyen istekler bir önceki parçaya döner.
      const orphans = [...n.queue, ...s.moving.filter((v) => v.from === n.id).map((v) => v.req)];
      const links = bridged(s.links, n.id);
      const next = relink(s, links);
      return { ...next, money: s.money + back, spent: s.spent - back, moving: next.moving.filter((v) => v.from !== n.id && v.to !== n.id), nodes: next.nodes.filter((x) => x.id !== n.id).map((x) => (x.id === (from ?? CLIENT) ? { ...x, queue: [...x.queue, ...orphans] } : x)) };
    }
    case "upgrade": {
      const n = byId(s, a.id);
      if (!n || !editable(s) || n.kind === "client" || n.level >= MAX_LEVEL) return s;
      const cost = upgradeCost(n.kind, n.level);
      if (s.money < cost) return say(s, m("{n} para eksik."), { n: cost - s.money });
      return { ...s, notice: null, money: s.money - cost, spent: s.spent + cost, nodes: s.nodes.map((x) => (x.id === n.id ? { ...x, level: x.level + 1, paid: x.paid + cost } : x)) };
    }
  }
}
