/**
 * Bir bölümün parçalarını tahtaya dizer ve bağlar: oyunun başında hazır duran parçalar (`prebuilt`) ve sınamalar için.
 * Yalnız oyuncunun da kurabileceği bağlantıları kurar (canConnect); amaç geçerli ve okunur bir kurulumdur, tek doğru değil.
 */
import { canConnect, CLIENT_ID, freeCell, initialBoard, nextId, type Board, type GNode } from "../board";
import { roleOf, SPECS, type ComponentKind, type Role } from "../components";
import { isHelper, usesOf } from "./links";
import type { Build, LevelDef } from "./types";

/** Kuyruktan değil, başka bir parçadan beslenen işçiler. */
const FED_BY: Partial<Record<ComponentKind, ComponentKind | "db">> = { parser: "fetcher", "outbox-relay": "db" };
/** Denetim parçasının yönettiği ilk uygun rol; listede olmayan önce yük dengeleyiciye, sonra sunucuya bakar. */
const MANAGES: Partial<Record<ComponentKind, Role | ComponentKind>> = { ansible: "app", readiness: "app", "feature-flags": "app", "dns-cache": "fetcher", breaker: "psp-adapter" };

export function autoWire(level: LevelDef, board: Board): Board {
  let b: Board = { ...board, links: [] };
  const parts = b.nodes.filter((n) => n.id !== CLIENT_ID);
  const link = (from: GNode | undefined, to: GNode | undefined) => {
    if (from && to && canConnect(b, from.id, to.id).ok) b = { ...b, links: [...b.links, { from: from.id, to: to.id }] };
  };
  const all = (from: readonly GNode[], to: readonly GNode[]) => from.forEach((a) => to.forEach((z) => link(a, z)));
  const of = (...what: (Role | ComponentKind)[]) => parts.filter((n) => what.includes(n.kind) || what.includes(roleOf(n.kind)));
  const working = (nodes: GNode[]) => nodes.filter((n) => !isHelper(n.kind));
  const client = b.nodes.find((n) => n.id === CLIENT_ID)!;
  const isMain = (n: GNode) => level.data.dbKinds.includes(n.kind);
  const mains = of("db").filter(isMain).sort((x, y) => level.data.dbKinds.indexOf(x.kind) - level.data.dbKinds.indexOf(y.kind));
  const aux = of("db").filter((n) => !isMain(n));
  const [apps, lbs, caches, stores] = [of("app"), of("lb"), of("cache"), of("store")];
  const queues = of("queue").filter((n) => SPECS[n.kind].capacity);
  const services = working(of("service"));
  const workers = working(of("worker"));
  // Halkada her düğüm, eşitleyicili çiftte yalnız ilki, yolun sonunda durur.
  const target = level.data.dbRing ? mains : mains.slice(0, 1);

  // Giriş: istemci → (kapasitesiz kenarlar) → (önbellekli kenar) → yük dengeleyiciler → sunucular
  let front = client;
  for (const edge of of("edge").sort((x, y) => Number(!!SPECS[x.kind].capacity) - Number(!!SPECS[y.kind].capacity))) {
    link(front, edge);
    front = edge;
  }
  const { app } = usesOf(level);
  all([front], lbs);
  if (app) all(lbs.length ? lbs : [front], lbs.length ? apps : apps.slice(0, 1));

  // Uygulaması olmayan bölüm: istekler toplayıcıya, sıraya ya da kapılara varır; kapılar arka arkaya dizilir.
  /**
   * Kapının zincirdeki yeri: önünde arka arkaya durabilen en uzun kapı dizisi (`worksWith`). Birbirinin önünde durabilen iki kapıda (SAST ile SCA)
   * ve sırası söylenmeyen kapılarda mağazadaki sıra geçerli.
   */
  const place = (k: ComponentKind, behind: readonly ComponentKind[] = []): number =>
    Math.max(0, ...(level.worksWith?.[k] ?? []).filter((x) => roleOf(x) === "gate" && !behind.includes(x)).map((x) => 1 + place(x, [...behind, k])));
  const gates = [...new Set(level.data.catalog)].sort((x, y) => place(x) - place(y)).map((k) => of(k).filter((n) => roleOf(n.kind) === "gate")).filter((g) => g.length);
  const doors = app ? [] : gates[0] ?? (services.length ? services : queues.slice(0, 1));
  if (!app) all(lbs.length ? lbs : [front], doors);
  gates.forEach((group, i) => all(group, [...(gates[i + 1] ?? []), ...caches]));

  // Sunucuların arkası. Veriye giden bir servis varsa sunucular onun üzerinden okur.
  const gateway = services.filter((n) => n.kind === "data-service");
  all(apps, services);
  all(gateway.length ? gateway : apps, target);
  all([...apps, ...(app ? [] : services)], [...queues, ...stores, ...caches]);
  if (!app && !queues.length) all(services, target);

  // Kuyruğun arkası: işçiler, yoksa servisler, yoksa veritabanı.
  for (const w of workers) {
    const feed = FED_BY[w.kind];
    all(feed === "db" ? target : feed ? of(feed) : queues, [w]);
  }
  for (const q of queues) if (!workers.some((w) => b.links.some((l) => l.from === q.id && l.to === w.id))) all([q], services.length && app ? [...services, ...target] : target);
  all(workers, [...stores, ...caches, ...aux, ...target, ...queues]);
  if (!workers.length) all(apps, aux);
  all(services, [...stores, ...target]);
  all(queues, of("dlq"));

  // Kopyalar, yardımcılar, denetim parçaları
  for (const copy of of("replica")) for (const from of [...mains, ...stores]) link(from, copy);
  for (const h of [...of("worker"), ...of("service")].filter((n) => isHelper(n.kind))) {
    if (h.kind === "cdc-sync") all([h], mains);
    else if (h.kind === "acl") all([h], apps);
    else {
      all(h.kind === "trie-builder" ? queues : of("minio"), [h]);
      all([h], h.kind === "trie-builder" ? of("trie-cache") : mains.slice(0, 1));
    }
  }
  for (const c of of("control")) {
    const wish = of(MANAGES[c.kind] ?? "lb");
    all([c], wish.length ? wish : lbs.length ? lbs : apps.length ? apps : parts.filter((n) => roleOf(n.kind) !== "control").slice(0, 1));
  }
  // Bölümün açtığı ek bağlantılar
  for (const [from, to] of level.wires ?? []) all(from === "client" ? [client] : of(from), of(to));
  return b;
}

/** Bölümün parçalarını yerleştirip bağlar. Bedavadır: satılınca para getirmez. */
export function buildBoard(level: LevelDef, build: Build, from: Board = initialBoard(level.id)): Board {
  let board = from;
  for (const [kind, count] of Object.entries(build) as [ComponentKind, number][])
    for (let i = 0; i < count; i++) {
      const at = freeCell(board, SPECS[kind].home);
      if (!at) throw new RangeError(`${level.id}: ${kind}`);
      board = { ...board, nodes: [...board.nodes, { id: nextId(board, kind), kind, at, boughtWave: 0, paid: 0 }] };
    }
  return autoWire(level, board);
}

export const startBoard = (level?: LevelDef): Board => (level ? buildBoard(level, level.data.prebuilt ?? {}) : initialBoard());
