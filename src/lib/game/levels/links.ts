/**
 * Yük modeli olan bölümlerde tahta kuralları: hangi rol hangisine bağlanır, hangi parça trafiğe bağlı sayılır, kurulumda ne eksik?
 * Kurallar rol bazındadır ve her bölümde aynıdır; bölüm yalnız `wires` ile ek bağlantı açabilir.
 * Klasik bölümlerin kuralları board.ts içindedir.
 */
import type { T } from "@/i18n/core";
import { byId, CLIENT_ID, fail, label, out, type Board, type Check, type GNode, type Issue, type Topology } from "../board";
import { roleOf, SPECS, type ComponentKind, type Role } from "../components";
import type { LevelDef, Sym } from "./types";

/** Rollerin arasında akabilen iş. */
const FLOW: Record<Role, readonly Role[]> = {
  client: ["edge", "lb", "app"],
  edge: ["edge", "lb", "app"],
  lb: ["app", "service"],
  app: ["cache", "db", "queue", "store", "service"],
  queue: ["worker", "db", "store", "service", "cache", "queue"],
  worker: ["db", "store", "cache", "queue", "worker", "service"],
  service: ["db", "store", "cache", "queue", "service"],
  db: ["replica", "worker"],
  store: ["replica", "worker"],
  gate: ["gate", "cache"],
  control: ["edge", "lb", "app", "cache", "db", "queue", "store", "worker", "service", "gate", "replica"],
  cache: [],
  replica: [],
};
/** Uygulama sunucusu olmayan bölümde istekler bunlardan birine varır (toplayıcı, denetim kapısı, sıra). */
const DOORS: readonly Role[] = ["service", "gate", "queue"];
/** İki farklı veritabanını birbirine eşitleyen parça: ikisi birlikte yalnız bununla durabilir. */
const SYNC: ComponentKind = "cdc-sync";

/** Yük taşımayan yardımcı (denetim parçası, kapasitesiz işçi ya da servis): bağlantısının yönü önemli değildir. */
export const isHelper = (kind: ComponentKind) => {
  const { role, capacity } = SPECS[kind];
  return role === "control" || ((role === "worker" || role === "service") && capacity === undefined);
};

type Uses = { app: boolean; db: boolean; hit: boolean };
const uses = new WeakMap<LevelDef["data"], Uses>();
/** Bölümün modeli neleri okuyor? Uygulaması, veritabanı ya da önbelleği olmayan bölümler vardır. */
export function usesOf({ data, dial }: LevelDef): Uses {
  const known = uses.get(data);
  if (known) return known;
  const found: Uses = { app: false, db: false, hit: false };
  data.waves.forEach(({ event }, i) => {
    for (const count of [0, 1]) {
      const probe: Sym = {
        wave: i + 1, event, U: 1, B: 0, P: 1, RAW: 1, r: 0.5, w: 0.5, edge: 0, dial: dial?.initial ?? "",
        get hit() {
          found.hit = !data.noCacheModel;
          return 0;
        },
        n: () => count, x: () => 0, job: (x) => x, card: () => false,
      };
      const m = data.model(probe);
      found.app ||= m.app !== undefined;
      found.db ||= m.db !== undefined;
    }
  });
  uses.set(data, found);
  return found;
}

const isMain = (level: LevelDef, n: GNode) => level.data.dbKinds.includes(n.kind);
const names = (kinds: readonly ComponentKind[], t: T) => kinds.map((k) => t(SPECS[k].name)).join(", ");
/** Kopyanın çoğaltabildiği parça mı? */
const copies = (copy: ComponentKind, from: ComponentKind) =>
  copy === "zset-replica" ? from === "zset" : copy === "x-repl" ? roleOf(from) === "db" && from !== "sqlite" : !!SPECS[from].replicable;

/** Uçları geçerli, tahtada henüz olmayan a → z bağlantısı bu bölümde kurulabilir mi? */
export function canConnectLevel(level: LevelDef, b: Board, a: GNode, z: GNode, t: T): Check {
  const ra = roleOf(a.kind);
  const rz = roleOf(z.kind);
  const A = label(b, a.id, t);
  const Z = label(b, z.id, t);
  if (rz === "client") return fail(t("İstemciye bağlantı çizilmez: istemci isteği başlatır, yanıt aynı bağlantıdan döner."));
  const wired = (to: ComponentKind) => !!level.wires?.some((w) => w[0] === a.kind && w[1] === to);
  if (wired(z.kind)) return { ok: true };
  if (rz === "control") return fail(t("{z} istek almaz, öteki parçaları yönetir. Bağlantıyı ondan başlatın.", { z: Z }));
  if (ra === "cache" || ra === "replica") return fail(t("{a} istek başlatmaz; yalnız kendisine gelen sorguları yanıtlar.", { a: A }));

  const { app } = usesOf(level);
  const front = ra === "client" || ra === "edge" || ra === "lb";
  const ring = !!level.data.dbRing && isMain(level, a) && a.kind === z.kind;
  const flows = isHelper(a.kind) ? FLOW.control : !app && front ? [...FLOW[ra], ...DOORS] : FLOW[ra];
  if (!ring && !flows.includes(rz)) return fail(refusal(level, a, z, A, Z, t));

  const same = a.kind === z.kind && !ring;
  if (same) return fail(t("Aynı türden parçalar yükü paylaşır, birbirine iş vermez. {z} parçasını da öncekilere bağlayın.", { z: Z }));
  const next = out(b, a.id).filter((n) => !wired(n.kind)); // bölümün açtığı ek bağlantı tek hedef sınırına girmez
  if (ra === "client" || ra === "edge") {
    if (ra === "edge" && rz === "edge" && SPECS[a.kind].capacity && SPECS[z.kind].capacity) return fail(t("Önde tek bir önbellek yeter; {a} parçasını doğrudan yük dengeleyiciye ya da sunucuya bağlayın.", { a: A }));
    if (!next.length || (rz !== "app" && next.every((n) => n.kind === z.kind))) return { ok: true };
    if (rz !== "app" || next.some((n) => roleOf(n.kind) !== "app")) return fail(t("{a} trafiği zaten {next} parçasına gidiyor; yanına yalnız aynı türden bir parça eklenebilir. {z} parçasını onun arkasına bağlayın.", { a: A, next: label(b, next[0].id, t), z: Z }));
    return fail(ra === "client" ? t("İstemcinin tek giriş noktası olur (tek DNS kaydı). Birden fazla sunucuya dağıtmak için önce bir yük dengeleyiciye bağlayın.") : t("{a} trafiği tek bir hedefe iletir; birden fazla sunucu için arkasına yük dengeleyici koyun.", { a: A }));
  }
  if (rz === "replica") {
    if (ra !== "control" && !copies(z.kind, a.kind)) {
      const from = level.data.catalog.filter((k) => copies(z.kind, k));
      return fail(from.length ? t("{z}, {a} parçasını kopyalayamaz. Kopyalayabildikleri: {names}.", { z: Z, a: A, names: names(from, t) }) : t("{z}, {a} parçasını kopyalayamaz.", { z: Z, a: A }));
    }
    if (ra !== "control" && b.links.some((l) => l.to === z.id && roleOf(byId(b, l.from)!.kind) !== "control")) return fail(t("{z} zaten başka bir parçayı kopyalıyor.", { z: Z }));
    if (z.kind === "replica" && next.filter((n) => n.kind === "replica").length >= 2) return fail(t("{a} en çok iki okuma replikası besler (bu prototipte).", { a: A }));
    return { ok: true };
  }
  if (ra === "app" && rz === "cache" && next.some((n) => roleOf(n.kind) === "cache")) return fail(t("{a} zaten bir önbelleğe bağlı.", { a: A }));
  if ((ra === "app" || ra === "queue" || ra === "service") && !isHelper(a.kind) && isMain(level, z)) {
    const main = next.find((n) => isMain(level, n));
    if (main && level.data.dbRing) return main.kind === z.kind ? { ok: true } : fail(t("Halkadaki düğümlerin hepsi aynı türden olur; {z} ile {main} veriyi paylaşamaz.", { z: Z, main: label(b, main.id, t) }));
    if (main) return fail(ra === "app" ? t("{a} zaten bir veritabanına bağlı. Her sunucu tek birincil veritabanı kullanır; iki ayrı veritabanı veriyi böler.", { a: A }) : t("{a} zaten bir veritabanına yazıyor.", { a: A }));
  }
  return { ok: true };
}

/** Rolleri uymayan bağlantı için oyuncuya gösterilen neden. */
function refusal(level: LevelDef, a: GNode, z: GNode, A: string, Z: string, t: T): string {
  const ra = roleOf(a.kind);
  const rz = roleOf(z.kind);
  if (rz === "replica") return t("{z} bir kopyadır; bağlantıyı kopyaladığı parçadan başlatın.", { z: Z });
  if (rz === "worker" && isHelper(z.kind)) return t("{z} istek beklemez, kendi başına çalışır. Bağlantıyı ondan başlatın.", { z: Z });
  if (ra === "client" || ra === "edge") {
    const who = ra === "client" ? t("İstemci") : A;
    if (usesOf(level).app) return t("{who} {z} katmanına doğrudan bağlanamaz: yetki denetimi atlanır, kimlik bilgileri istemcide kalır. Arada bir uygulama sunucusu olmalı.", { who, z: Z });
    const doors = level.data.catalog.filter((k) => DOORS.includes(roleOf(k)) && SPECS[k].capacity && !level.data.traps.includes(k));
    return t("{who} {z} parçasına doğrudan bağlanamaz; istekler önce kapıdaki parçaya varır. Kapıda durabilenler: {names}.", { who, z: Z, names: names(doors.slice(0, 3), t) });
  }
  if (rz === "edge") return t("Ters yön: {z} trafiğin girişinde durur. Bağlantıyı istemciden ona doğru çizin.", { z: Z });
  if (ra === "lb") return rz === "lb" ? t("Bu prototipte tek kademeli yük dengeleme var; yük dengeleyiciyi doğrudan sunuculara bağlayın.") : t("{a} yalnız HTTP isteklerini sunuculara dağıtır; {z} ile konuşmaz.", { a: A, z: Z });
  if (ra === "db") return t("{a} istek başlatmaz. Ondan yalnız kopyalara ve değişiklikleri izleyen işçilere bağlantı çıkar.", { a: A });
  if (ra === "store") return t("{a} istek başlatmaz. Ondan yalnız içindekileri işleyen işçilere bağlantı çıkar.", { a: A });
  if (ra === "gate") return t("{a} bir denetim kapısıdır; yalnız sıradaki kapıya ya da ortak bir önbelleğe bağlanır.", { a: A });
  if (rz === "worker") return t("{z} işini kuyruktan alır. {a} onu beklerse istek de bekler; araya bir kuyruk koyun.", { z: Z, a: A });
  if (ra === "app") return rz === "app" ? t("Sunucular birbirine istek zinciri kurmaz; aynı veritabanını paylaşarak birlikte çalışırlar.") : t("Ters yön: trafik {z} üzerinden sunucuya akar. Bağlantıyı {z}'den başlatın.", { z: Z });
  if (ra === "queue") return t("{a} mesajları işçilere, servislere ya da bir veri deposuna verir; {z} kuyruktan okumaz.", { a: A, z: Z });
  return t("{a} isteğin arkasında çalışır: veriye, kuyruğa ve servislere gider. {z} ondan iş almaz.", { a: A, z: Z });
}

/** İstemciden okların yönünde ulaşılan parçalar; yardımcılar bağlı oldukları parça trafikteyse sayılır. */
function reach(b: Board): Set<string> {
  const active = new Set([CLIENT_ID]);
  const follow = (id: string) => {
    for (const n of out(b, id)) if (!active.has(n.id)) enter(n);
  };
  const enter = (n: GNode) => {
    active.add(n.id);
    if (roleOf(n.kind) !== "control") follow(n.id); // denetim parçası trafik iletmez
  };
  follow(CLIENT_ID);
  for (let found = true; found; ) {
    found = false;
    for (const n of b.nodes) {
      if (active.has(n.id) || !isHelper(n.kind)) continue;
      if (!b.links.some((l) => (l.from === n.id && active.has(l.to)) || (l.to === n.id && active.has(l.from)))) continue;
      enter(n);
      found = true;
    }
  }
  return active;
}

export function analyzeLevel(level: LevelDef, b: Board, t: T): Topology {
  const issues: Issue[] = [];
  const err = (text: string, nodes: string[] = []) => issues.push({ level: "error", text, nodes });
  const warn = (text: string, nodes: string[] = []) => issues.push({ level: "warn", text, nodes });
  const needs = usesOf(level);
  const active = reach(b);
  const live = b.nodes.filter((n) => active.has(n.id) && n.id !== CLIENT_ID);
  const ofRole = (role: Role) => live.filter((n) => roleOf(n.kind) === role);
  const entry = out(b, CLIENT_ID)[0] ?? null;
  const edges = ofRole("edge");
  const lbs = ofRole("lb");
  const apps = ofRole("app");

  if (!entry) err(needs.app ? t("İstemci hiçbir bileşene bağlı değil: istekler sisteme giremiyor. İstemciyi bir sunucuya ya da onun önündeki bir parçaya bağlayın.") : t("İstemci hiçbir bileşene bağlı değil: istekler sisteme giremiyor. İstemciyi kapıdaki parçaya bağlayın."), [CLIENT_ID]);
  for (const n of edges) if (!out(b, n.id).some((z) => roleOf(z.kind) !== "control")) err(t("{name} arkasında parça yok: istekler gidecek yer bulamaz.", { name: label(b, n.id, t) }), [n.id]);
  for (const n of lbs) {
    if (out(b, n.id).some((z) => roleOf(z.kind) !== "cache")) continue;
    err(needs.app ? t("{name} arkasında sunucu yok: dağıtacak yeri olmadığı için tüm istekler düşer.", { name: label(b, n.id, t) }) : t("{name} arkasında parça yok: istekler gidecek yer bulamaz.", { name: label(b, n.id, t) }), [n.id]);
  }
  if (needs.app && entry && !apps.length && !issues.length) err(t("Trafik yolunda uygulama sunucusu yok: isteklere cevap verecek kimse yok."), [entry.id]);
  if (needs.app && apps.length > 1 && !lbs.length) err(t("{n} sunucu var ama önlerinde yük dengeleyici yok: istekler aralarında paylaştırılamaz.", { n: apps.length }), apps.map((a) => a.id));

  const mains = live.filter((n) => isMain(level, n)).sort((x, y) => level.data.dbKinds.indexOf(x.kind) - level.data.dbKinds.indexOf(y.kind));
  if (needs.db) {
    // Sunucu veriye doğrudan ya da bir servisin arkasından ulaşır; kuyruk yalnız yazar, okutmaz.
    const reads = (id: string, seen: string[] = []): boolean => out(b, id).some((n) => isMain(level, n) || (roleOf(n.kind) === "service" && !seen.includes(n.id) && reads(n.id, [...seen, n.id])));
    for (const a of apps) if (!reads(a.id)) err(t("{name} bir veritabanına bağlı değil: veriyi kaydedemez ve okuyamaz. Sunucuyu bir veritabanına bağlayın.", { name: label(b, a.id, t) }), [a.id]);
    if (!needs.app && entry && !mains.length) err(t("Gelen veri hiçbir veritabanına ulaşmıyor: hiçbir şey kaydedilmez. Yolun sonuna bir veritabanı bağlayın."));
  }
  if (mains.length > 1) {
    const mixed = level.data.dbRing ? mains.some((n) => n.kind !== mains[0].kind) : !synced(b, mains);
    const all = { names: mains.map((n) => label(b, n.id, t)).join(t(" ve ")) };
    if (mixed) err(level.data.catalog.includes(SYNC) && !level.data.dbRing ? t("Veri {names} arasında bölünmüş: birine yazılan kayıt ötekinde yok. İkisini birlikte tutmak için aralarına {sync} bağlayın.", { ...all, sync: t(SPECS[SYNC].name) }) : t("Veri {names} arasında bölünmüş: birine yazılan kayıt ötekinde yok. Trafiği tek bir veritabanına bağlayın.", all), mains.map((n) => n.id));
  }

  const cacheOf = new Map<string, GNode>();
  const queueOf = new Map<string, GNode>();
  for (const a of apps) {
    const cache = out(b, a.id, "cache")[0];
    const queue = out(b, a.id, "queue")[0];
    if (cache) cacheOf.set(a.id, cache);
    if (queue) queueOf.set(a.id, queue);
  }
  if (needs.hit && cacheOf.size && cacheOf.size < apps.length) warn(t("Önbellek yalnız {n}/{total} sunucuya bağlı: önbellek etkisi kısmi kalır.", { n: cacheOf.size, total: apps.length }), [...new Set([...cacheOf.values()].map((c) => c.id))]);
  for (const q of ofRole("queue")) {
    // Servisler aynı kuyruğa hem yazar hem ondan dinler (yayın/abonelik); ölü mektup kuyruğu ise bekleyen yerdir.
    const drained = out(b, q.id).some((n) => SPECS[n.kind].capacity || SPECS[n.kind].writeCapacity || isHelper(n.kind)) || b.links.some((l) => l.to === q.id && roleOf(byId(b, l.from)!.kind) === "service");
    if (SPECS[q.kind].capacity && !drained) err(t("{name} kuyruğunu boşaltan parça yok: mesajlar birikir, kimse işlemez. Arkasına bir işçi, servis ya da veritabanı bağlayın.", { name: label(b, q.id, t) }), [q.id]);
  }

  const idle = b.nodes.filter((n) => !active.has(n.id));
  for (const n of idle) warn(isHelper(n.kind) ? t("{name} çalışan bir parçaya bağlı değil: para harcandı ama işe yaramıyor.", { name: label(b, n.id, t) }) : t("{name} trafik yolunda değil: bütçe harcandı ama yük taşımıyor.", { name: label(b, n.id, t) }), [n.id]);
  return {
    issues, valid: !issues.some((i) => i.level === "error"), entry, edge: edges[0] ?? null, lb: lbs[0] ?? null, apps, db: mains[0] ?? null,
    cacheOf, queueOf, replicas: live.filter((n) => n.kind === "replica"), idle: idle.map((n) => n.id), active,
  };
}

/** Birincil veritabanlarının hepsi eşitleyicilerle birbirine bağlı mı? */
function synced(b: Board, mains: GNode[]): boolean {
  const seen = new Set([mains[0].id]);
  for (let grown = true; grown; ) {
    grown = false;
    for (const s of b.nodes.filter((n) => n.kind === SYNC)) {
      const ends = b.links.flatMap((l) => (l.from === s.id ? [l.to] : l.to === s.id ? [l.from] : []));
      if (!ends.some((id) => seen.has(id))) continue;
      for (const id of ends) if (!seen.has(id)) grown = !!seen.add(id);
    }
  }
  return mains.every((n) => seen.has(n.id));
}
