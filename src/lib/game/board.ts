/**
 * Oyun tahtası: bileşen yerleştirme, taşıma, bağlama ve topoloji denetimi.
 * 2D ve 3D görünümler yalnızca bu durumu çizer; durumun tek sahibi oyun koşusudur (run.ts).
 */
import { tTr, type T } from "@/i18n/core";
import { BOARD, SPECS, roleOf, type ComponentKind, type Role } from "./components";
import { LEVELS } from "./levels";
import { analyzeLevel, canConnectLevel } from "./levels/links";
import type { LevelDef } from "./levels/types";

export type Cell = [number, number];
export type GNode = { id: string; kind: ComponentKind; at: Cell; /** Satın alındığı dalga (0 tabanlı); bedava ise paid=0. */ boughtWave: number; paid: number };
export type Link = { from: string; to: string };
export type Board = { nodes: GNode[]; links: Link[]; /** Yük modeli olan bölümün kimliği: bağlantı kuralları ve simülasyon ondan okunur. Klasik bölümlerde yok. */ level?: string };

export const CLIENT_ID = "client";
export const initialBoard = (level?: string): Board => ({ nodes: [{ id: CLIENT_ID, kind: "client", at: [...SPECS.client.home] as Cell, boughtWave: 0, paid: 0 }], links: [], ...(level ? { level } : {}) });
/** Tahtanın bölüm tanımı; klasik bölümde undefined. */
export const levelOf = (b: Board): LevelDef | undefined => (b.level ? LEVELS[b.level] : undefined);

export const linkKey = (l: Link) => `${l.from}->${l.to}`;
export const inBounds = ([c, r]: Cell) => Number.isInteger(c) && Number.isInteger(r) && c >= 0 && r >= 0 && c < BOARD.cols && r < BOARD.rows;
export const nodeAt = (b: Board, at: Cell) => b.nodes.find((n) => n.at[0] === at[0] && n.at[1] === at[1]);
export const byId = (b: Board, id: string) => b.nodes.find((n) => n.id === id);
export const label = (b: Board, id: string, t: T = tTr) => {
  const n = byId(b, id);
  if (!n) return id;
  const same = b.nodes.filter((m) => m.kind === n.kind);
  const name = t(SPECS[n.kind].name);
  return same.length > 1 ? `${name} #${same.indexOf(n) + 1}` : name;
};

/** Tahtada gösterilen kısa ad: "Node.js #2". */
export const shortLabel = (b: Board, id: string, t: T = tTr) => {
  const n = byId(b, id);
  if (!n) return id;
  const same = b.nodes.filter((m) => m.kind === n.kind);
  const short = t(SPECS[n.kind].short);
  return same.length > 1 ? `${short} #${same.indexOf(n) + 1}` : short;
};

/** Tercih edilen hücreye en yakın boş hücre (önce aynı sütun, sonra halka halka). */
export function freeCell(b: Board, near: Cell): Cell | null {
  const used = new Set(b.nodes.map((n) => n.at.join(",")));
  for (let r = 0; r < Math.max(BOARD.cols, BOARD.rows); r++) {
    const ring: Cell[] = [];
    for (let dc = -r; dc <= r; dc++) for (let dr = -r; dr <= r; dr++) if (Math.max(Math.abs(dc), Math.abs(dr)) === r) ring.push([near[0] + dc, near[1] + dr]);
    ring.sort((a, b) => Math.abs(a[0] - near[0]) - Math.abs(b[0] - near[0]) || Math.abs(a[1] - near[1]) - Math.abs(b[1] - near[1]));
    for (const c of ring) if (inBounds(c) && !used.has(c.join(","))) return c;
  }
  return null;
}

export function nextId(b: Board, kind: ComponentKind): string {
  const ids = new Set(b.nodes.map((n) => n.id));
  let i = 1;
  while (ids.has(`${kind}-${i}`)) i++;
  return `${kind}-${i}`;
}

export type Check = { ok: true } | { ok: false; reason: string };
export const fail = (reason: string): Check => ({ ok: false, reason });

/** Hücreye yerleştirme/taşıma geçerli mi? */
export function canOccupy(b: Board, at: Cell, movingId?: string, t: T = tTr): Check {
  if (!inBounds(at)) return fail(t("Bu hücre tahtanın dışında."));
  const there = nodeAt(b, at);
  if (there && there.id !== movingId) return fail(t("Bu hücrede zaten {name} var.", { name: label(b, there.id, t) }));
  return { ok: true };
}

/** Bağlantı başlatabilen roller (sürükle-bağla portu bunlarda görünür). */
export const SOURCE_ROLES: Role[] = ["client", "edge", "lb", "app", "queue", "db", "store", "worker", "service", "control", "gate"];

/** Bağlantı kurulabilir mi? Kurulamıyorsa oyuncuya gösterilecek neden. */
export function canConnect(b: Board, from: string, to: string, t: T = tTr): Check {
  const a = byId(b, from);
  const z = byId(b, to);
  if (!a || !z) return fail(t("Bağlantının ucu bulunamadı."));
  if (from === to) return fail(t("Bir bileşen kendisine bağlanamaz."));
  if (b.links.some((l) => l.from === from && l.to === to)) return fail(t("Bu bağlantı zaten var."));
  if (b.links.some((l) => l.from === to && l.to === from)) return fail(t("Ters yönde bağlantı zaten var; trafik tek yönde akar."));
  const level = levelOf(b);
  if (level) return canConnectLevel(level, b, a, z, t);
  const ra = roleOf(a.kind);
  const rz = roleOf(z.kind);
  const A = label(b, from, t);
  const Z = label(b, to, t);
  const hasOut = (role?: Role) => b.links.some((l) => l.from === from && (!role || roleOf(byId(b, l.to)!.kind) === role));
  if (rz === "client") return fail(t("İstemciye bağlantı çizilmez: istemci isteği başlatır, yanıt aynı bağlantıdan döner."));
  if (ra === "cache" || ra === "replica") return fail(t("{a} istek başlatmaz; yalnız kendisine gelen sorguları yanıtlar.", { a: A }));
  if (ra === "db") {
    if (rz !== "replica") return fail(t("{a} istek başlatmaz; veri katmanı yalnız sunuculardan gelen sorguları yanıtlar. Veritabanından yalnız okuma replikasına bağlantı çizilir.", { a: A }));
    if (!SPECS[a.kind].replicable) return fail(
      a.kind === "cassandra"
        ? t("{a} okuma replikası desteklemez: Cassandra veriyi kendi düğümleri arasında zaten çoğaltır. PostgreSQL ya da MySQL kullanın.", { a: A })
        : t("{a} okuma replikası desteklemez: tek dosyalı veritabanı kopyalanamaz. PostgreSQL ya da MySQL kullanın.", { a: A }),
    );
    if (b.links.some((l) => l.to === to)) return fail(t("{z} zaten bir birincil veritabanından kopyalanıyor.", { z: Z }));
    if (b.links.filter((l) => l.from === from).length >= 2) return fail(t("{a} en çok iki okuma replikası besler (bu prototipte).", { a: A }));
    return { ok: true };
  }
  if (rz === "replica") return fail(t("{z} birincil veritabanından beslenir; bağlantıyı PostgreSQL ya da MySQL'den başlatın. Sunucular okumaları replikaya veritabanı üzerinden yönlendirir.", { z: Z }));
  if (ra === "client" || ra === "edge") {
    const who = ra === "client" ? t("İstemci") : A;
    if (rz === "edge") {
      if (ra === "edge") return fail(t("Önde tek bir önbellek yeter; {a} parçasını doğrudan yük dengeleyiciye ya da sunucuya bağlayın.", { a: A }));
    } else if (rz !== "lb" && rz !== "app") return fail(t("{who} {z} katmanına doğrudan bağlanamaz: yetki denetimi atlanır, kimlik bilgileri istemcide kalır. Arada bir uygulama sunucusu olmalı.", { who, z: Z }));
    if (hasOut()) return fail(ra === "client" ? t("İstemcinin tek giriş noktası olur (tek DNS kaydı). Birden fazla sunucuya dağıtmak için önce bir yük dengeleyiciye bağlayın.") : t("{a} trafiği tek bir hedefe iletir; birden fazla sunucu için arkasına yük dengeleyici koyun.", { a: A }));
    return { ok: true };
  }
  if (ra === "lb") {
    if (rz === "app") return { ok: true };
    if (rz === "lb") return fail(t("Bu prototipte tek kademeli yük dengeleme var; yük dengeleyiciyi doğrudan sunuculara bağlayın."));
    if (rz === "edge") return fail(t("Ters yön: {z} trafiğin girişinde durur. Önce istemciyi ona, sonra onu yük dengeleyiciye bağlayın.", { z: Z }));
    return fail(t("{a} yalnız HTTP isteklerini sunuculara dağıtır; {z} ile konuşmaz.", { a: A, z: Z }));
  }
  if (ra === "queue") {
    if (rz !== "db") return fail(t("{a} yalnız kuyruktaki yazmaları bir veritabanına aktarır.", { a: A }));
    if (hasOut("db")) return fail(t("{a} zaten bir veritabanına yazıyor.", { a: A }));
    return { ok: true };
  }
  // ra === "app"
  if (rz === "app") return fail(t("Sunucular birbirine istek zinciri kurmaz; aynı veritabanını paylaşarak birlikte çalışırlar."));
  if (rz === "lb" || rz === "edge") return fail(t("Ters yön: trafik {z} üzerinden sunucuya akar. Bağlantıyı oradan sunucuya çizin.", { z: Z }));
  if (rz === "db" && hasOut("db")) return fail(t("{a} zaten bir veritabanına bağlı. Her sunucu tek birincil veritabanı kullanır; iki ayrı veritabanı veriyi böler.", { a: A }));
  if (rz === "cache" && hasOut("cache")) return fail(t("{a} zaten bir önbelleğe bağlı.", { a: A }));
  if (rz === "queue" && hasOut("queue")) return fail(t("{a} zaten bir kuyruğa yazıyor.", { a: A }));
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Topoloji analizi                                                     */
/* ------------------------------------------------------------------ */

export type Issue = { level: "error" | "warn"; text: string; nodes: string[] };

export type Topology = {
  issues: Issue[];
  /** Çalışmayı engelleyen hata var mı? */
  valid: boolean;
  entry: GNode | null;
  /** İstemcinin önündeki kenar önbelleği (CDN ya da Varnish), varsa. */
  edge: GNode | null;
  lb: GNode | null;
  /** İstemciden ulaşılabilen ve trafiği gerçekten taşıyan sunucular. */
  apps: GNode[];
  /** Bu sunuculardan ulaşılan veritabanı (tek). */
  db: GNode | null;
  /** Sunucu kimliği → bağlı önbellek. */
  cacheOf: Map<string, GNode>;
  /** Sunucu kimliği → bağlı yazma kuyruğu. */
  queueOf: Map<string, GNode>;
  /** Birincil veritabanından beslenen okuma replikaları. */
  replicas: GNode[];
  /** Yük taşımayan (boşta) bileşenler. */
  idle: string[];
  /** Trafiğe bağlı parçaların kimlikleri (istemci dahil). */
  active: ReadonlySet<string>;
};

export const out = (b: Board, id: string, role?: Role) => b.links.filter((l) => l.from === id).map((l) => byId(b, l.to)!).filter((n) => n && (!role || roleOf(n.kind) === role));

export function analyze(b: Board, t: T = tTr): Topology {
  const level = levelOf(b);
  if (level) return analyzeLevel(level, b, t);
  const issues: Issue[] = [];
  const err = (text: string, nodes: string[] = []) => issues.push({ level: "error", text, nodes });
  const warn = (text: string, nodes: string[] = []) => issues.push({ level: "warn", text, nodes });
  const client = byId(b, CLIENT_ID)!;
  const entry = out(b, client.id)[0] ?? null;
  let edge: GNode | null = null;
  let front: GNode | null = entry;
  if (entry && roleOf(entry.kind) === "edge") {
    edge = entry;
    front = out(b, edge.id)[0] ?? null;
    if (!front) err(t("{name} arkasında sunucu ya da yük dengeleyici yok: önbellekte olmayan istekler gidecek yer bulamaz.", { name: label(b, edge.id, t) }), [edge.id]);
  }
  let lb: GNode | null = null;
  let apps: GNode[] = [];
  if (!entry) err(t("İstemci hiçbir bileşene bağlı değil: istekler sisteme giremiyor. İstemciyi bir sunucuya ya da onun önündeki bir parçaya bağlayın."), [client.id]);
  else if (front && roleOf(front.kind) === "lb") {
    lb = front;
    apps = out(b, lb.id, "app");
    if (!apps.length) err(t("{name} arkasında sunucu yok: dağıtacak yeri olmadığı için tüm istekler düşer.", { name: label(b, lb.id, t) }), [lb.id]);
    else if (apps.length === 1) warn(t("{name} tek sunucuya dağıtıyor: bot süzgeci dışında kapasite kazancı yok, gecikme ekliyor. İkinci bir sunucu bağlayın.", { name: label(b, lb.id, t) }), [lb.id]);
  } else if (front) apps = [front];

  const dbs = new Map<string, GNode>();
  const cacheOf = new Map<string, GNode>();
  const queueOf = new Map<string, GNode>();
  for (const a of apps) {
    const d = out(b, a.id, "db")[0];
    if (!d) err(t("{name} bir veritabanına bağlı değil: veriyi kaydedemez ve okuyamaz. Sunucuyu bir veritabanına bağlayın.", { name: label(b, a.id, t) }), [a.id]);
    else dbs.set(d.id, d);
    const c = out(b, a.id, "cache")[0];
    if (c) cacheOf.set(a.id, c);
    const q = out(b, a.id, "queue")[0];
    if (q) queueOf.set(a.id, q);
  }
  if (dbs.size > 1) err(t("Sunucular {names} arasında bölünmüş: bir sunucuda kaydedilen veri diğerinde bulunamaz. Tüm sunucuları aynı veritabanına bağlayın.", { names: [...dbs.keys()].map((id) => label(b, id, t)).join(t(" ve ")) }), [...dbs.keys()]);
  const db = dbs.size === 1 ? [...dbs.values()][0] : null;
  const cached = apps.filter((a) => cacheOf.has(a.id));
  if (cached.length && cached.length < apps.length)
    warn(t("Önbellek yalnız {n}/{total} sunucuya bağlı: önbellek etkisi kısmi kalır.", { n: cached.length, total: apps.length }), [...new Set(cached.map((a) => cacheOf.get(a.id)!.id))]);
  const queues = [...new Set(queueOf.values())];
  for (const q of queues) {
    const target = out(b, q.id, "db")[0];
    if (!target) err(t("{name} bir veritabanına bağlı değil: kuyruktaki yazmalar hiçbir yere kaydedilmez. Kuyruğu sunucuların veritabanına bağlayın.", { name: label(b, q.id, t) }), [q.id]);
    else if (db && target.id !== db.id) err(t("{queue} {target} veritabanına yazıyor ama sunucular {db} kullanıyor: yazılan veri okunamaz. Kuyruğu aynı veritabanına bağlayın.", { queue: label(b, q.id, t), target: label(b, target.id, t), db: label(b, db.id, t) }), [q.id, target.id]);
  }
  const queued = apps.filter((a) => queueOf.has(a.id));
  if (queued.length && queued.length < apps.length) warn(t("Kuyruk yalnız {n}/{total} sunucuya bağlı: diğer sunucular doğrudan veritabanına yazar.", { n: queued.length, total: apps.length }), queues.map((q) => q.id));
  const replicas = db ? out(b, db.id, "replica") : [];

  const active = new Set<string>([client.id, ...(edge ? [edge.id] : []), ...(lb ? [lb.id] : []), ...apps.map((a) => a.id), ...(db ? [db.id] : []), ...[...cacheOf.values()].map((c) => c.id), ...queues.map((q) => q.id), ...replicas.map((r) => r.id)]);
  if (!lb && front) active.add(front.id);
  const idle = b.nodes.filter((n) => !active.has(n.id)).map((n) => n.id);
  for (const id of idle) warn(t("{name} trafik yolunda değil: bütçe harcandı ama yük taşımıyor.", { name: label(b, id, t) }), [id]);
  return { issues, valid: !issues.some((i) => i.level === "error"), entry, edge, lb, apps, db, cacheOf, queueOf, replicas, idle, active };
}
