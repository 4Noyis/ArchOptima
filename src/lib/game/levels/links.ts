/**
 * Yük modeli olan bölümlerde tahta kuralları: hangi rol hangisine bağlanır, hangi parça trafiğe bağlı sayılır, kurulumda ne eksik?
 * Kurallar rol bazındadır ve her bölümde aynıdır; bölüm yalnız `wires` ile ek bağlantı açabilir.
 * Klasik bölümlerin kuralları board.ts içindedir.
 */
import type { T } from "@/i18n/core";
import { byId, canConnect, CLIENT_ID, fail, label, out, type Board, type Check, type GNode, type Issue, type Topology } from "../board";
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

/** Bölümde bulunabilen parçalar: satılanlar ve hazır duranlar. */
const kindsOf = ({ data }: LevelDef) => [...new Set([...data.catalog, ...(Object.keys(data.prebuilt ?? {}) as ComponentKind[])])];
const isMain = (level: LevelDef, n: GNode) => level.data.dbKinds.includes(n.kind);
const names = (kinds: readonly ComponentKind[], t: T) => kinds.map((k) => t(SPECS[k].name)).join(", ");
/** Kopyanın çoğaltabildiği parça mı? */
const copies = (copy: ComponentKind, from: ComponentKind) =>
  copy === "zset-replica" ? from === "zset" : copy === "x-repl" ? roleOf(from) === "db" && from !== "sqlite" : !!SPECS[from].replicable;

/** Bu parçadan iş akabilen roller. */
function flowsOf(level: LevelDef, kind: ComponentKind): readonly Role[] {
  const role = roleOf(kind);
  if (isHelper(kind)) return FLOW.control;
  return !usesOf(level).app && ["client", "edge", "lb"].includes(role) ? [...FLOW[role], ...DOORS] : FLOW[role];
}
const isWired = (level: LevelDef, from: ComponentKind, to: ComponentKind) => !!level.wires?.some((w) => w[0] === from && w[1] === to);
/** Oyuncuya "ondan şuna bağlayın" diye önerilecek türler: bölümde satılan, tuzak olmayan ve a parçasının işini gerçekten devralanlar. */
function takersOf(level: LevelDef, a: ComponentKind): ComponentKind[] {
  const role = roleOf(a);
  const sold = kindsOf(level).filter((k) => k !== a && !level.data.traps.includes(k) && (level.worksWith?.[k]?.includes(a) ?? true));
  const of = (...roles: Role[]) => sold.filter((k) => roles.includes(roleOf(k)) && flowsOf(level, a).includes(roleOf(k)));
  if (role === "queue") {
    const fed = level.feeds?.[a]?.filter((k) => !level.data.traps.includes(k));
    if (fed?.length) return fed;
    const workers = of("worker");
    return workers.length ? workers : [...of("service"), ...of("db")].filter((k) => !isHelper(k));
  }
  // Veri katmanından yalnız kopyalar ve kendi başına çalışan işler beslenir; dosyaları ise her işçi işler.
  if (role === "db" || role === "store") return [...of("replica").filter((k) => copies(k, a)), ...of("worker").filter((k) => a === "minio" || isHelper(k))];
  return of("db", "store", "queue", "cache");
}

/** Uçları geçerli, tahtada henüz olmayan a → z bağlantısı bu bölümde kurulabilir mi? */
export function canConnectLevel(level: LevelDef, b: Board, a: GNode, z: GNode, t: T): Check {
  const ra = roleOf(a.kind);
  const rz = roleOf(z.kind);
  const A = label(b, a.id, t);
  const Z = label(b, z.id, t);
  if (rz === "client") return fail(t("İstemciye bağlantı çizilmez: istemci isteği başlatır, yanıt aynı bağlantıdan döner."));
  const wired = (to: ComponentKind) => isWired(level, a.kind, to);
  if (wired(z.kind)) return { ok: true };
  if (rz === "control") return fail(t("{z} istek almaz, öteki parçaları yönetir. Bağlantıyı ondan başlatın.", { z: Z }));
  if (ra === "cache" || a.kind === "replica") return fail(t("{a} istek başlatmaz; yalnız kendisine gelen sorguları yanıtlar.", { a: A }));
  if (ra === "replica") return fail(t("{a} bir kopyadır: kopyaladığı parçayı izler. Ondan bağlantı çıkmaz.", { a: A }));

  const ring = !!level.data.dbRing && isMain(level, a) && a.kind === z.kind;
  if (!ring && !flowsOf(level, a.kind).includes(rz)) return fail(refusal(level, a, z, A, Z, t));

  const same = a.kind === z.kind && !ring;
  if (same) return fail(t("Aynı türden parçalar yükü paylaşır, birbirine iş vermez. {z} parçasını da öncekilere bağlayın.", { z: Z }));
  const next = out(b, a.id).filter((n) => !wired(n.kind)); // bölümün açtığı ek bağlantı tek hedef sınırına girmez
  if (ra === "client" || ra === "edge") {
    if (ra === "edge" && rz === "edge" && SPECS[a.kind].capacity && SPECS[z.kind].capacity) return fail(t("Önde tek bir önbellek yeter; {a} parçasını doğrudan yük dengeleyiciye ya da sunucuya bağlayın.", { a: A }));
    if (!next.length || (rz !== "app" && next.every((n) => n.kind === z.kind))) return { ok: true };
    if (rz !== "app" || next.some((n) => roleOf(n.kind) !== "app")) return fail(taken(level, b, a, z, next, t));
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

/** İstekler parçalardan bu sırayla geçer: adres seçen, önde yanıtlayan, dağıtan, işi yapan (sunucudan kuyruğa), en sonda yardımcılar. */
const depth = (kind: ComponentKind) => (roleOf(kind) === "edge" ? (SPECS[kind].capacity ? 1 : 0) : roleOf(kind) === "lb" ? 2 : isHelper(kind) ? 9 : 3 + DOORS.indexOf(roleOf(kind)));
/** z, next parçasının önünde mi durur? Bölüm sırayı `worksWith` ile söylediyse o geçerli. */
const before = ({ worksWith }: LevelDef, z: ComponentKind, next: ComponentKind) => worksWith?.[next]?.includes(z) || depth(z) < depth(next);

/** a parçasının tek çıkışı doluyken z için gerçekten kurulabilen yol: araya girer ya da arkaya bağlanır. */
function taken(level: LevelDef, b: Board, a: GNode, z: GNode, next: GNode[], t: T): string {
  const words = { a: label(b, a.id, t), z: label(b, z.id, t), next: next.map((n) => label(b, n.id, t)).join(t(" ve ")) };
  let after: Board | null = { ...b, links: b.links.filter((l) => l.from !== a.id || !next.some((n) => n.id === l.to)) };
  for (const [from, to] of [[a, z], ...next.map((n) => [z, n])]) after = after && canConnect(after, from.id, to.id, t).ok ? { ...after, links: [...after.links, { from: from.id, to: to.id }] } : null;
  const between = after && t("Önce {a} → {next} bağlantısını kaldırın, sonra araya {z} koyun: {a} → {z} → {next}.", words);
  if (between && before(level, z.kind, next[0].kind)) return between;
  if (b.links.some((l) => l.from === next[0].id && l.to === z.id)) return t("{a} trafiği zaten {next} parçasına gidiyor; {z} onun arkasında, ayrı bir bağlantı gerekmez.", words);
  const behind = canConnect(b, next[0].id, z.id, t);
  if (behind.ok) return t("{a} trafiği zaten {next} parçasına gidiyor; yanına yalnız aynı türden bir parça eklenebilir. {z} parçasını onun arkasına bağlayın.", words);
  return between || behind.reason; // arkası da doluysa oradaki yolu söyler
}

/** Dosyaların sunuculara uğramadan gidip geldiği parçalar. */
const FILES: readonly ComponentKind[] = ["minio", "block-server", "stream-origin"];

/** Bu türe bağlantı nereden çizilir? Bölüm `worksWith` ile söylediyse oradan (istemci varsa ondan), yoksa sunucudan. */
function sourceOf(level: LevelDef, kind: ComponentKind, t: T): string {
  const from = level.worksWith?.[kind] ?? [];
  if (from.includes("client")) return t("İstemci");
  return from.filter((k) => level.data.catalog.includes(k) && !level.data.traps.includes(k)).map((k) => t(SPECS[k].name)).join(t(" ya da ")) || t("Sunucu");
}

/** Rolleri uymayan bağlantı için oyuncuya gösterilen neden. */
function refusal(level: LevelDef, a: GNode, z: GNode, A: string, Z: string, t: T): string {
  const ra = roleOf(a.kind);
  const rz = roleOf(z.kind);
  if (rz === "replica") return t("{z} bir kopyadır; bağlantıyı kopyaladığı parçadan başlatın.", { z: Z });
  if (rz === "worker" && isHelper(z.kind)) return t("{z} istek beklemez, kendi başına çalışır. Bağlantıyı ondan başlatın.", { z: Z });
  if (ra === "client" || ra === "edge") {
    const who = ra === "client" ? t("İstemci") : A;
    const sold = kindsOf(level);
    const direct = () => t("Dosyalar {who} ile {z} arasında doğrudan gidip gelir, sunuculara uğramaz. Tahtadaki bu çizgi yalnız istekleri gösterir: {from} → {z} bağlantısını çizin.", { who, z: Z, from: sourceOf(level, z.kind, t) });
    if (FILES.includes(z.kind) && sold.includes("block-server") && ra === "client")
      return z.kind === "minio" ? t("Dosyalar {z} parçasına {via} üzerinden yazılır. {from} → {via} → {z} bağlantılarını çizin.", { z: Z, via: t(SPECS["block-server"].name), from: sourceOf(level, "block-server", t) }) : direct();
    if (FILES.includes(z.kind) && sold.includes("presigner"))
      return z.kind === "minio" && ra === "client"
        ? t("Dosya {z} parçasına doğrudan gidebilir, ama izni sunucudan alınır. Tahtadaki bu çizgi yalnız istekleri gösterir: {z} ve {permit} parçalarını sunucuya bağlayın.", { z: Z, permit: t(SPECS.presigner.name) })
        : direct();
    if (usesOf(level).app) return t("{who} {z} katmanına doğrudan bağlanamaz: yetki denetimi atlanır, kimlik bilgileri istemcide kalır. Arada bir uygulama sunucusu olmalı.", { who, z: Z });
    const doors = level.data.catalog.filter((k) => DOORS.includes(roleOf(k)) && SPECS[k].capacity && !level.data.traps.includes(k)).sort((x, y) => DOORS.indexOf(roleOf(x)) - DOORS.indexOf(roleOf(y)));
    return t("{who} {z} parçasına doğrudan bağlanamaz; istekler önce kapıdaki parçaya varır. Kapıda durabilenler: {names}.", { who, z: Z, names: names(doors.slice(0, 3), t) });
  }
  if (rz === "edge") return t("Ters yön: {z} trafiğin girişinde durur. Bağlantıyı istemciden ona doğru çizin.", { z: Z });
  if (ra === "lb") return rz === "lb" ? t("Bu prototipte tek kademeli yük dengeleme var; yük dengeleyiciyi doğrudan sunuculara bağlayın.") : t("{a} yalnız HTTP isteklerini sunuculara dağıtır; {z} ile konuşmaz.", { a: A, z: Z });
  const takers = names(takersOf(level, a.kind), t);
  if (ra === "db" || ra === "store") return takers ? t("{a} istek başlatmaz. Ondan şunlara bağlantı çıkabilir: {names}.", { a: A, names: takers }) : t("{a} istek başlatmaz; yalnız kendisine gelen sorguları yanıtlar.", { a: A });
  if (ra === "gate") return t("{a} bir denetim kapısıdır; yalnız sıradaki kapıya ya da ortak bir önbelleğe bağlanır.", { a: A });
  if (rz === "worker") return t("{z} işini kuyruktan alır. {a} onu beklerse istek de bekler; araya bir kuyruk koyun.", { z: Z, a: A });
  if (ra === "app") return rz === "app" ? t("Sunucular birbirine istek zinciri kurmaz; aynı veritabanını paylaşarak birlikte çalışırlar.") : t("Ters yön: trafik {z} üzerinden sunucuya akar. Bağlantıyı oradan sunucuya çizin.", { z: Z });
  if (ra === "queue") return t("{z}, {a} içindeki mesajları okumaz. Mesajları şunlar alabilir: {names}.", { a: A, z: Z, names: takers });
  return t("{a} isteğin arkasında çalışır; {z} ondan iş almaz. Ondan şunlara bağlantı çıkabilir: {names}.", { a: A, z: Z, names: takers });
}

/**
 * n parçasının işini verdiği parçalar: okların gösterdikleri. Yardımcıda yön önemsizdir.
 * Kuyruğa yazan servis onu dinler de (yayın/abonelik); ama yalnız kendi yazdığını duyacak tek yazar dinleyici sayılmaz.
 */
function receivers(b: Board, n: GNode): GNode[] {
  const from = b.links.filter((l) => l.to === n.id).map((l) => byId(b, l.from)!);
  const back = isHelper(n.kind) ? from : roleOf(n.kind) === "queue" && from.length > 1 ? from.filter((a) => roleOf(a.kind) === "service") : [];
  return [...out(b, n.id), ...back];
}

/** Parça işini bölümün istediği türden (`feeds`) bir parçaya verebiliyor mu? Alan parça da kendi işini verebilmelidir. */
function gives(level: LevelDef, b: Board, n: GNode, seen: readonly string[] = []): boolean {
  const wanted = level.feeds?.[n.kind];
  return !wanted || receivers(b, n).some((z) => wanted.includes(z.kind) && !seen.includes(z.id) && gives(level, b, z, [...seen, n.id]));
}

/** Yardımcının yazabileceği yerler. Yardımcı istek taşımaz: sunucuya, dengeleyiciye ya da kapıya çizilen oku onları trafiğe bağlamaz. */
const KEEPS: readonly Role[] = ["db", "replica", "cache", "store", "queue"];

/**
 * İstemciden okların yönünde ulaşılan parçalar; yardımcılar bağlı oldukları parça trafikteyse sayılır.
 * Bölümün `worksWith` ve `feeds` koşulları burada uygulanır. İşini veremeyen kuyruk ya da trafiğin önündeki parça ise boşta sayılmaz, analyzeLevel onu
 * hata olarak bildirir: yoksa arkasındaki sunucular da boşta görünür ve hata olmayan bir eksiği söyler.
 */
function reach(level: LevelDef, b: Board): Set<string> {
  const active = new Set([CLIENT_ID]);
  const fits = (n: GNode, other: string) => (level.worksWith?.[n.kind]?.includes(byId(b, other)!.kind) ?? true) && (["queue", "edge"].includes(roleOf(n.kind)) || gives(level, b, n));
  const follow = (id: string, helper = false) => {
    for (const n of out(b, id)) if (!active.has(n.id) && fits(n, id) && (!helper || KEEPS.includes(roleOf(n.kind)))) enter(n);
  };
  const enter = (n: GNode) => {
    active.add(n.id);
    if (roleOf(n.kind) !== "control") follow(n.id, isHelper(n.kind)); // denetim parçası hiçbir yere yazmaz
  };
  follow(CLIENT_ID);
  for (let found = true; found; ) {
    found = false;
    for (const n of b.nodes) {
      if (active.has(n.id) || !isHelper(n.kind)) continue;
      if (!b.links.some((l) => (l.from === n.id && active.has(l.to) && fits(n, l.to)) || (l.to === n.id && active.has(l.from) && fits(n, l.from)))) continue;
      enter(n);
      found = true;
    }
  }
  return active;
}

/** İşi bölüşen roller. Kuyruk ve depo sayılmaz: yan yana iki kuyruk ayrı işler için olabilir (e-postaların kendi kuyruğu). */
const SHARING: readonly Role[] = ["lb", "app", "worker", "service", "gate"];
/** Aynı yükü eşit bölüşen parçalar; engine.ts ile aynı ayrım: sunucuların hepsi birlikte, ötekiler kendi türüyle. */
const mates = (a: GNode, z: GNode) => (roleOf(a.kind) === "app" ? roleOf(z.kind) === "app" : a.kind === z.kind);
/** Türü ayrı iki kapı aynı ortak belleğe bakar: motor belleği hepsine sayar, öyleyse birinin bağlı olması ötekine yetmez. */
const looksUp = (a: GNode, z: GNode, to: GNode) => [a, z].every((n) => roleOf(n.kind) === "gate") && roleOf(to.kind) === "cache";
/** Yük dengeleyicinin istekleri dağıttığı takım: üyelerinin hepsine ulaşmalıdır, birine değil. */
const spreads = (a: GNode, z: GNode) => roleOf(a.kind) === "lb" && ["app", "service"].includes(roleOf(z.kind));
/**
 * from türündeki her parça to türüne ayrı ayrı bağlanmalı mı? Bölüm `worksWith` ile to parçasının kiminle çalıştığını söylediyse yalnız onlar bağlanır.
 * Önbelleğin etkisi zaten ona bağlı sunucuların payı kadardır; bölüm onu sayaç ya da akış deposu olarak kullanıyorsa bunu `worksWith` ile söyler.
 * Ana veritabanının kendi hatası ve `feeds` alanı var; yük taşımayan yardımcı kimseyle iş bölüşmez; tuzak parçaya bağlantı önerilmez.
 */
function owed(level: LevelDef, from: GNode, to: GNode): boolean {
  if (spreads(from, to)) return true;
  const meant = level.worksWith?.[to.kind];
  if (isHelper(to.kind) || isMain(level, to) || roleOf(to.kind) === "replica" || level.data.traps.includes(to.kind)) return false;
  return roleOf(to.kind) === "cache" ? roleOf(from.kind) !== "app" && !!meant?.includes(from.kind) : !meant || meant.includes(from.kind);
}

type Gap = { from: GNode; to: GNode; mate: GNode; /** Çizilecek bağlantı: dinleyenin eksiği kuyruktan ona gelir. */ link: readonly [GNode, GNode] };
/**
 * Motor, yan yana duran parçalara işi eşit böler ve arkalarındaki parçayı bir kez sayar. Öyleyse birinin bağlı olduğu türe ötekiler de bağlı olmalıdır;
 * yoksa üç sunucudan yalnız birine bağlı bir MinIO hepsi için çalışmış sayılır. Çizilemeyen bağlantı istenmez.
 */
function gapsOf(level: LevelDef, b: Board, live: readonly GNode[], t: T): Gap[] {
  const gaps: Gap[] = [];
  /** Bağlantının yönü önemsizdir: kuyruğa yazmak yerine onu dinleyen de bağlıdır. */
  const touches = (n: GNode) => b.links.flatMap((l) => (l.from === n.id ? [byId(b, l.to)!] : l.to === n.id ? [byId(b, l.from)!] : []));
  for (const from of live.filter((n) => SHARING.includes(roleOf(n.kind)) && !isHelper(n.kind))) {
    /** Türe doğrudan ya da bir servisin veya kapının arkasından varılıyor mu? Kapı ortak belleğe yalnız kendi işi için bakar: arkasındakine açmaz. */
    const reaches = (n: GNode, kind: ComponentKind, seen: readonly GNode[]): boolean =>
      touches(n).some((z) => z.kind === kind || ((roleOf(z.kind) === "service" || (roleOf(z.kind) === "gate" && roleOf(kind) !== "cache")) && !mates(from, z) && !seen.includes(z) && reaches(z, kind, [...seen, z])));
    /** Kuyruktan yalnız ötekinin aldığı iş: dört geçitten yalnız biri NATS'ı dinliyorsa ötekilerin kullanıcıları bir şey duymaz. Kuyruğun işi (`feeds`) bu türe gitmiyorsa sorulmaz. */
    const heard = (mate: GNode) => live.filter((q) => roleOf(q.kind) === "queue" && mates(from, mate) && (level.feeds?.[q.kind]?.includes(from.kind) ?? true) && b.links.some((l) => l.from === q.id && l.to === mate.id));
    for (const mate of live) {
      for (const q of heard(mate)) if (owed(level, from, q) && !reaches(from, q.kind, []) && !gaps.some((g) => g.from === from && g.to.kind === q.kind) && canConnectLevel(level, b, q, from, t).ok) gaps.push({ from, to: q, mate, link: [q, from] });
      for (const to of out(b, mate.id).filter((z) => (mates(from, mate) || (looksUp(from, mate, z) && owed(level, mate, z))) && live.includes(z) && owed(level, from, z))) {
        const lacking = spreads(from, to) ? live.filter((z) => mates(to, z) && !touches(from).includes(z)) : reaches(from, to.kind, []) ? [] : [to];
        for (const z of lacking) if (!gaps.some((g) => g.from === from && (g.to === z || !spreads(from, z) && g.to.kind === z.kind)) && canConnectLevel(level, b, from, z, t).ok) gaps.push({ from, to: z, mate, link: [from, z] });
      }
    }
  }
  return gaps;
}

export function analyzeLevel(level: LevelDef, b: Board, t: T): Topology {
  const issues: Issue[] = [];
  const err = (text: string, nodes: string[] = []) => issues.push({ level: "error", text, nodes });
  const warn = (text: string, nodes: string[] = []) => issues.push({ level: "warn", text, nodes });
  // Zincirdeki parçaların hepsi aynı kopuk bağlantı yüzünden durur: bir kez söylenir, hepsinin üstünde görünür.
  const said = new Map<string, string[]>();
  const say = (report: typeof err, text: string, id: string) => {
    if (said.has(text)) return void said.get(text)!.push(id);
    const at = [id];
    said.set(text, at);
    report(text, at);
  };
  const needs = usesOf(level);
  const active = reach(level, b);
  const live = b.nodes.filter((n) => active.has(n.id) && n.id !== CLIENT_ID);
  const ofRole = (role: Role) => live.filter((n) => roleOf(n.kind) === role);
  const entry = out(b, CLIENT_ID)[0] ?? null;
  const edges = ofRole("edge");
  const lbs = ofRole("lb");
  const apps = ofRole("app");

  if (!entry) err(needs.app ? t("İstemci hiçbir bileşene bağlı değil: istekler sisteme giremiyor. İstemciyi bir sunucuya ya da onun önündeki bir parçaya bağlayın.") : t("İstemci hiçbir bileşene bağlı değil: istekler sisteme giremiyor. İstemciyi kapıdaki parçaya bağlayın."), [CLIENT_ID]);
  for (const n of edges) {
    if (!out(b, n.id).some((z) => roleOf(z.kind) !== "control")) err(t("{name} arkasında parça yok: istekler gidecek yer bulamaz.", { name: label(b, n.id, t) }), [n.id]);
    else if (!gives(level, b, n)) say(err, missingLink(level, b, n, t)!, n.id);
  }
  for (const n of lbs) {
    if (out(b, n.id).some((z) => roleOf(z.kind) !== "cache")) continue;
    err(needs.app ? t("{name} arkasında sunucu yok: dağıtacak yeri olmadığı için tüm istekler düşer.", { name: label(b, n.id, t) }) : t("{name} arkasında parça yok: istekler gidecek yer bulamaz.", { name: label(b, n.id, t) }), [n.id]);
  }
  if (needs.app && entry && !apps.length && !issues.length) err(t("Trafik yolunda uygulama sunucusu yok: isteklere cevap verecek kimse yok."), [entry.id]);
  if (needs.app && apps.length > 1 && !lbs.length) err(t("{n} sunucu var ama önlerinde yük dengeleyici yok: istekler aralarında paylaştırılamaz.", { n: apps.length }), apps.map((a) => a.id));

  const mains = live.filter((n) => isMain(level, n)).sort((x, y) => level.data.dbKinds.indexOf(x.kind) - level.data.dbKinds.indexOf(y.kind));
  if (needs.db) {
    // Boşta kalan veritabanı (`worksWith`) sayılmaz.
    const stores = (n: GNode) => out(b, n.id).some((z) => isMain(level, z) && active.has(z.id));
    // Servis veriyi ancak işi buysa (`feeds`) sunucunun yerine okur: izin ya da blok servisi kendi kaydını yazar. Kuyruk ise yalnız yazar, okutmaz.
    const opens = (n: GNode) => roleOf(n.kind) === "service" && !!level.feeds?.[n.kind]?.some((k) => level.data.dbKinds.includes(k)) && stores(n);
    for (const a of apps) if (!stores(a) && !out(b, a.id).some(opens)) err(t("{name} bir veritabanına bağlı değil: veriyi kaydedemez ve okuyamaz. Sunucuyu bir veritabanına bağlayın.", { name: label(b, a.id, t) }), [a.id]);
    if (!needs.app && entry && !mains.length) err(t("Gelen veri hiçbir veritabanına ulaşmıyor: hiçbir şey kaydedilmez. Yolun sonuna bir veritabanı bağlayın."));
  }
  if (mains.length > 1) {
    const mixed = level.data.dbRing ? mains.some((n) => n.kind !== mains[0].kind) : !synced(b, mains);
    const all = { names: mains.map((n) => label(b, n.id, t)).join(t(" ve ")) };
    if (mixed) err(level.data.catalog.includes(SYNC) && !level.data.dbRing ? t("Veri {names} arasında bölünmüş: birine yazılan kayıt ötekinde yok. İkisini birlikte tutmak için aralarına {sync} bağlayın.", { ...all, sync: t(SPECS[SYNC].name) }) : t("Veri {names} arasında bölünmüş: birine yazılan kayıt ötekinde yok. Trafiği tek bir veritabanına bağlayın.", all), mains.map((n) => n.id));
  }
  for (const { from, to, mate, link } of gapsOf(level, b, live, t)) {
    const words = { name: label(b, from.id, t), to: label(b, to.id, t), mate: label(b, mate.id, t), start: label(b, link[0].id, t), end: label(b, link[1].id, t) };
    if (!mates(from, mate)) err(t("{name}, {to} parçasına bağlı değil: {mate} eski sonuçlara bakar, {name} her şeyi baştan yapar. {name} → {to} bağlantısını da çizin.", words), [from.id]);
    else err(spreads(from, to) ? t("{name}, {to} parçasına bağlı değil: istekleri arkasındaki bütün parçalara dağıtamaz. {name} → {to} bağlantısını da çizin.", words) : t("{name}, işini {mate} ile bölüşüyor ama {to} parçasına bağlı değil: ona düşen iş yarım kalır. {start} → {end} bağlantısını da çizin.", words), [from.id]);
  }

  const cacheOf = new Map<string, GNode>();
  const queueOf = new Map<string, GNode>();
  for (const a of apps) {
    const cache = out(b, a.id, "cache").find((n) => active.has(n.id));
    const queue = out(b, a.id, "queue").find((n) => active.has(n.id));
    if (cache) cacheOf.set(a.id, cache);
    if (queue) queueOf.set(a.id, queue);
  }
  if (needs.hit && cacheOf.size && cacheOf.size < apps.length) warn(t("Önbellek yalnız {n}/{total} sunucuya bağlı: önbellek etkisi kısmi kalır.", { n: cacheOf.size, total: apps.length }), [...new Set([...cacheOf.values()].map((c) => c.id))]);
  for (const q of ofRole("queue")) {
    const lost = !gives(level, b, q);
    if (lost && out(b, q.id).length) {
      say(err, missingLink(level, b, q, t)!, q.id);
      continue;
    }
    // Servisler aynı kuyruğa hem yazar hem ondan dinler (yayın/abonelik); ölü mektup kuyruğu ise bekleyen yerdir.
    const drained = !lost && (out(b, q.id).some((n) => active.has(n.id) && (SPECS[n.kind].capacity || SPECS[n.kind].writeCapacity || isHelper(n.kind))) || b.links.some((l) => l.to === q.id && roleOf(byId(b, l.from)!.kind) === "service"));
    if (SPECS[q.kind].capacity && !drained) err(t("{name} kuyruğunu boşaltan parça yok: mesajlar birikir, kimse işlemez. Arkasına şunlardan birini bağlayın: {names}.", { name: label(b, q.id, t), names: names(takersOf(level, q.kind), t) }), [q.id]);
  }

  const idle = b.nodes.filter((n) => !active.has(n.id));
  for (const n of idle) {
    const lacks = missingLink(level, b, n, t);
    if (lacks) say(warn, lacks, n.id);
    else warn(isHelper(n.kind) ? t("{name} çalışan bir parçaya bağlı değil: para harcandı ama işe yaramıyor.", { name: label(b, n.id, t) }) : t("{name} trafik yolunda değil: bütçe harcandı ama yük taşımıyor.", { name: label(b, n.id, t) }), [n.id]);
  }
  return {
    issues, valid: !issues.some((i) => i.level === "error"), entry, edge: edges[0] ?? null, lb: lbs[0] ?? null, apps, db: mains[0] ?? null,
    cacheOf, queueOf, replicas: live.filter((n) => n.kind === "replica"), idle: idle.map((n) => n.id), active,
  };
}

/** Parça, bölümün istediği türden hiçbir parçadan iş almıyor (`worksWith`) ya da işini hiçbirine veremiyorsa (`feeds`) ne bağlanacağını söyler. İşini verdiği parça kendi işini veremiyorsa eksik olan onun bağlantısıdır. */
function missingLink(level: LevelDef, b: Board, n: GNode, t: T, seen: readonly string[] = []): string | null {
  const helper = isHelper(n.kind);
  const kindAt = (id: string) => byId(b, id)!.kind;
  const sources = level.worksWith?.[n.kind];
  const lost = !!sources && !b.links.some((l) => (l.to === n.id && sources.includes(kindAt(l.from))) || (helper && l.from === n.id && sources.includes(kindAt(l.to))));
  const wanted = lost ? sources : gives(level, b, n) ? null : level.feeds![n.kind]!;
  if (!wanted) return null;
  const next = lost ? undefined : receivers(b, n).find((z) => wanted.includes(z.kind) && !seen.includes(z.id) && !gives(level, b, z));
  if (next) return missingLink(level, b, next, t, [...seen, n.id]);
  const present = wanted.filter((k) => b.nodes.some((x) => x.kind === k));
  const parts = present.filter((k) => k !== "client"); // istemcinin tek çıkışı çoğunlukla doludur: önce tahtadaki parçalar
  const here = parts.length ? parts : present;
  const sold = wanted.filter((k) => level.data.catalog.includes(k)); // baştan duran ama satılmış parça geri gelmez
  const fair = sold.filter((k) => !level.data.traps.includes(k)); // tahtada yoksa tuzak parça önerilmez
  const found = here.length ? here : fair.length ? fair : sold;
  if (!found.length) return t("{name} işe yaramıyor: onunla çalışan parça artık bu bölümde yok.", { name: label(b, n.id, t) });
  const words = { name: label(b, n.id, t), names: found.slice(-3).map((k) => t(SPECS[k].name)).join(t(" ya da ")) };
  if (helper) return t("{name} işe yaramıyor: onu {names} parçasına bağlayın.", words);
  return lost ? t("{name} işe yaramıyor: ona {names} parçasından bağlantı çizin.", words) : t("{name} işe yaramıyor: ondan {names} parçasına bağlantı çizin.", words);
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
