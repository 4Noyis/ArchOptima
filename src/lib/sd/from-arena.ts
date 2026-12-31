/**
 * Arena tahtasını tasarım masasının diline çevirir: aynı parçalar, aynı bağlantılar, aynı yerleşim.
 * Aynı türden olup aynı parçalara bağlı duranlar tek kartta toplanır ve sayısı yazılır (×3); masanın şablonları da böyle çizilir.
 */
import { tTr, type T } from "@/i18n/core";
import { byId, type Board, type GNode } from "@/lib/game/board";
import { roleOf, SPECS, type ComponentKind } from "@/lib/game/components";
import { dialParts } from "@/lib/game/levels/dial";
import type { Scenario } from "@/lib/game/scenario";
import type { SdEdgeKind, SdKind, SdNode } from "@/lib/schema";
import type { SdDraft } from "./model";

/** `explain`: masadaki tür ve araç parçanın ne iş yaptığını söylemez; arenadaki açıklaması kartın notu olur. */
type Part = { kind: SdKind; tool?: string; explain?: true };
/** Parça, aracın ya da türün kendisidir: HAProxy, PostgreSQL, Node.js sunucu. */
const is = (kind: SdKind, tool?: string): Part => ({ kind, tool });
/** Parça, o türün özel bir işidir: koltuk kilidi (Redis ile), mutabakat işi. */
const does = (kind: SdKind, tool?: string): Part => ({ kind, tool, explain: true });

/** Kopyalar (`replica`, `standby`, `x-repl`) burada yazandan önce kopyaladıkları parçanın türünü alır. Araçlar: catalog/system-design/tools.yaml */
export const PARTS: Readonly<Record<ComponentKind, Part>> = {
  client: is("client"),
  // Giriş
  "geo-dns": does("dns"), cdn: is("cdn", "cloudflare"), varnish: is("web", "varnish"), "waiting-room": does("gateway"),
  haproxy: is("lb", "haproxy"), nginx: is("lb", "nginx"), envoy: is("lb", "envoy"), "pod-router": does("lb"), kong: is("gateway", "kong"), facade: does("gateway", "nginx"),
  // Sunucular ve servisler
  python: is("service"), node: is("service"), go: is("service"), java: is("service"), "module-svc": does("service"),
  "ws-gateway": does("service"), "sync-notifier": does("service"), presigner: does("service"), kgs: does("service"), snowflake: does("service"), "block-server": does("service"),
  "stream-origin": does("service"), "psp-adapter": does("service"), saga: does("service"), acl: does("service"), "data-service": does("service"),
  "green-env": does("service"), "region-b": does("service"),
  collector: does("monitor", "prometheus"), alerting: does("monitor", "grafana"), "canary-analysis": does("monitor", "prometheus"),
  // Bellekte duranlar
  redis: is("cache", "redis"), memcached: is("cache", "memcached"), "trie-cache": does("cache", "redis"), "geo-index": does("cache", "redis"), zset: does("cache", "redis"), "zset-replica": does("cache", "redis"),
  "seat-hold": does("cache", "redis"), "stock-counter": does("cache", "redis"), "seen-set": does("cache", "redis"), "idem-store": does("cache"), "dns-cache": does("dns"),
  // Kuyruklar
  kafka: is("stream", "kafka"), rabbitmq: is("queue", "rabbitmq"), nats: is("queue", "nats"), frontier: does("queue"), dlq: does("queue"),
  // İşçiler; tedarik zincirinin kapıları da arka arkaya çalışan işlerdir
  "worker-push": does("worker"), "worker-mail": does("worker"), thumbnailer: does("worker"), encoder: does("worker"), fanout: does("worker"), fetcher: does("worker"), parser: does("worker"),
  "order-worker": does("worker"), "outbox-relay": does("worker"), aggregator: does("worker"), "trie-builder": does("worker"), downsampler: does("worker"), recompute: does("worker"),
  recon: does("worker"), "cdc-sync": does("worker"), cleaner: does("worker"),
  "secret-scan": does("worker"), sast: does("worker"), sca: does("worker"), "image-scan": does("worker"), "isolated-runner": does("worker"), signer: does("worker"), admission: does("worker"),
  // Veri
  sqlite: is("sql"), mysql: is("sql", "mysql"), postgres: is("sql", "postgresql"), cassandra: is("nosql", "cassandra"), scylla: is("nosql", "scylladb"), mongodb: is("nosql", "mongodb"),
  neo4j: is("nosql", "neo4j"), influxdb: is("nosql", "influxdb"), clickhouse: is("nosql", "clickhouse"), elasticsearch: is("search", "elasticsearch"), minio: is("object", "minio"),
  replica: is("sql"), standby: does("sql"), "x-repl": does("sql"),
  // İşletme
  ansible: is("ops", "ansible"), etcd: is("coord", "etcd"), keepalived: does("coord"), "feature-flags": does("coord"),
  autoscaler: does("ops"), rollouts: does("ops"), readiness: does("ops"), breaker: does("ops"),
};

/** Bir kartta en çok bu kadar örnek yazılır (src/lib/schema.ts → SdNodeSchema). */
const MOST = 9;

function edgeKind(from: GNode, to: GNode, a: SdKind, z: SdKind): SdEdgeKind {
  const roles = [roleOf(from.kind), roleOf(to.kind)];
  const is = (k: SdKind, ...any: SdKind[]) => any.includes(k);
  if (roles.includes("control")) return "manage";
  if (roles[1] === "replica" || (roles[0] === "db" && roles[1] === "db")) return "replication";
  // Kuyruktan depoya toplu kayıt akar; işçiye ya da servise mesaj gider.
  if (is(z, "queue", "stream")) return "async";
  if (is(a, "queue", "stream")) return is(z, "sql", "nosql", "search", "object", "cache") ? "data" : "async";
  if (is(a, "object", "sql", "nosql") || is(z, "object") || from.kind === "cdc-sync") return "data";
  return "sync";
}

/** Aynı türden, aynı parçalardan bağlantı alıp aynı parçalara bağlananlar bir öbektir. */
function groupsOf(b: Board): GNode[][] {
  const groups = new Map<string, GNode[]>();
  for (const n of b.nodes) {
    const ends = [b.links.filter((l) => l.to === n.id).map((l) => l.from), b.links.filter((l) => l.from === n.id).map((l) => l.to)];
    const key = JSON.stringify([n.kind, ...ends.map((ids) => ids.sort())]);
    groups.set(key, [...(groups.get(key) ?? []), n]);
  }
  return [...groups.values()].flatMap((g) => Array.from({ length: Math.ceil(g.length / MOST) }, (_, i) => g.slice(i * MOST, (i + 1) * MOST)));
}

/** Öbeğin ortasına en yakın parça: kart onun yerinde durur, bağlantılar da onun üzerinden çizilir. */
function middle(group: GNode[]): GNode {
  const mean = [0, 1].map((i) => group.reduce((sum, n) => sum + n.at[i], 0) / group.length);
  const far = (n: GNode) => Math.hypot(n.at[0] - mean[0], n.at[1] - mean[1]);
  return group.reduce((best, n) => (far(n) < far(best) ? n : best));
}

export function designFromBoard(sc: Scenario, board: Board, dial: string, t: T = tTr): SdDraft {
  const groups = groupsOf(board).map((parts) => ({ parts, at: middle(parts) }));
  const cardOf = new Map(groups.flatMap((g) => g.parts.map((n) => [n.id, g.at])));
  const partOf = (n: GNode): Part => {
    const own = PARTS[n.kind];
    if (roleOf(n.kind) !== "replica") return own;
    const source = board.links.filter((l) => l.to === n.id).map((l) => byId(board, l.from)!).find((s) => roleOf(s.kind) !== "control");
    return source ? { ...own, kind: PARTS[source.kind].kind, tool: PARTS[source.kind].tool } : own;
  };
  // Boş kalan sütun ve satırlar atılır: kartlar aynı sırada, ama daha yakın durur.
  const lines = [0, 1].map((i) => [...new Set(groups.map((g) => g.at.at[i]))].sort((x, y) => x - y));
  const setting = sc.level?.dial;
  const option = setting?.options.find((o) => o.id === dial);

  const nodes = groups.map(({ parts, at }): SdNode => {
    const { kind, tool, explain } = partOf(at);
    const same = groups.filter((g) => g.at.kind === at.kind);
    const name = t(SPECS[at.kind].name);
    const note = [
      explain && t(SPECS[at.kind].summary),
      setting && option && dialParts(setting).includes(at.kind) && t("Arenada seçtiğiniz ayar: {title} → {option}.", { title: t(setting.title), option: t(option.label) }),
    ].filter(Boolean).join(" ");
    return {
      id: at.id, kind, tools: tool ? [tool] : [],
      label: same.length > 1 ? `${name} #${same.findIndex((g) => g.at === at) + 1}` : name,
      at: [lines[0].indexOf(at.at[0]), lines[1].indexOf(at.at[1])],
      ...(parts.length > 1 ? { replicas: parts.length } : {}),
      ...(note ? { note } : {}),
    };
  });

  const seen = new Set<string>();
  const edges = board.links.flatMap((l) => {
    const [from, to] = [cardOf.get(l.from)!, cardOf.get(l.to)!];
    const key = `${from.id}->${to.id}`;
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ from: from.id, to: to.id, kind: edgeKind(from, to, partOf(from).kind, partOf(to).kind) }];
  });
  return { title: t(sc.title), nodes, edges };
}
