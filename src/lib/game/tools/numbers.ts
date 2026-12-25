/* Yeni araçların sayıları (tasarım: docs/arena/catalog.md). Metinleri texts.ts içinde; maliyet ve kapasiteler oyun varsayımıdır. */
import type { ComponentSpec } from "../components";

export type ToolNumbers = Omit<ComponentSpec, "name" | "short" | "roleLabel" | "summary" | "stats">;

export type ToolKind =
  | "minio"
  | "cleaner"
  | "keepalived"
  | "standby"
  | "ansible"
  | "kgs"
  | "kong"
  | "etcd"
  | "rabbitmq"
  | "worker-push"
  | "worker-mail"
  | "dlq"
  | "idem-store"
  | "presigner"
  | "thumbnailer"
  | "fanout"
  | "neo4j"
  | "waiting-room"
  | "seat-hold"
  | "envoy"
  | "ws-gateway"
  | "nats"
  | "snowflake"
  | "geo-index"
  | "collector"
  | "influxdb"
  | "downsampler"
  | "alerting"
  | "zset"
  | "zset-replica"
  | "trie-cache"
  | "trie-builder"
  | "mongodb"
  | "encoder"
  | "stream-origin"
  | "block-server"
  | "sync-notifier"
  | "frontier"
  | "fetcher"
  | "parser"
  | "dns-cache"
  | "seen-set"
  | "elasticsearch"
  | "pod-router"
  | "autoscaler"
  | "stock-counter"
  | "order-worker"
  | "rollouts"
  | "canary-analysis"
  | "feature-flags"
  | "readiness"
  | "green-env"
  | "secret-scan"
  | "sast"
  | "sca"
  | "image-scan"
  | "isolated-runner"
  | "signer"
  | "admission"
  | "psp-adapter"
  | "breaker"
  | "recon"
  | "outbox-relay"
  | "saga"
  | "aggregator"
  | "clickhouse"
  | "recompute"
  | "scylla"
  | "data-service"
  | "facade"
  | "module-svc"
  | "cdc-sync"
  | "acl"
  | "geo-dns"
  | "region-b"
  | "x-repl";

export const TOOL_NUMBERS: Record<ToolKind, ToolNumbers> = {
  minio: { kind: "minio", role: "store", cost: 20, color: "#4f8791", shape: "cylinder", logo: "minio", capacity: 300, baseMs: 15, serviceMs: 6, home: [5, 0] },
  cleaner: { kind: "cleaner", role: "worker", cost: 10, color: "#5d7fb3", shape: "rack", logo: "", baseMs: 0, serviceMs: 0, home: [5, 2] },
  keepalived: { kind: "keepalived", role: "control", cost: 10, color: "#7a86a0", shape: "router", logo: "", baseMs: 0, serviceMs: 0, home: [2, 0] },
  standby: { kind: "standby", role: "replica", cost: 45, color: "#6a94a0", shape: "replica", logo: "", baseMs: 0, serviceMs: 0, home: [6, 3] },
  ansible: { kind: "ansible", role: "control", cost: 10, color: "#7a86a0", shape: "router", logo: "ansible", baseMs: 0, serviceMs: 0, home: [2, 0] },
  kgs: { kind: "kgs", role: "service", cost: 15, color: "#5b8fb8", shape: "rack", logo: "", capacity: 200, baseMs: 2, serviceMs: 2, home: [4, 1] },
  kong: { kind: "kong", role: "lb", cost: 35, color: "#5a6f96", shape: "router", logo: "kong", capacity: 220, baseMs: 8, serviceMs: 4, botFilter: 0.7, home: [2, 2] },
  etcd: { kind: "etcd", role: "control", cost: 15, color: "#7a86a0", shape: "disks", logo: "etcd", baseMs: 0, serviceMs: 0, home: [2, 0] },
  rabbitmq: { kind: "rabbitmq", role: "queue", cost: 25, color: "#7468c4", shape: "pipe", logo: "rabbitmq", capacity: 200, baseMs: 3, serviceMs: 3, home: [4, 3] },
  "worker-push": { kind: "worker-push", role: "worker", cost: 20, color: "#5d7fb3", shape: "rack", logo: "", capacity: 20, baseMs: 0, serviceMs: 0, home: [5, 2] },
  "worker-mail": { kind: "worker-mail", role: "worker", cost: 20, color: "#5d7fb3", shape: "rack", logo: "", capacity: 20, baseMs: 0, serviceMs: 0, home: [5, 2] },
  dlq: { kind: "dlq", role: "queue", cost: 10, color: "#7468c4", shape: "pipe", logo: "", baseMs: 0, serviceMs: 0, home: [4, 3] },
  "idem-store": { kind: "idem-store", role: "store", cost: 15, color: "#4f8791", shape: "disks", logo: "", capacity: 500, baseMs: 1, serviceMs: 2, home: [5, 0] },
  presigner: { kind: "presigner", role: "service", cost: 15, color: "#5b8fb8", shape: "rack", logo: "", capacity: 150, baseMs: 5, serviceMs: 3, home: [4, 1] },
  thumbnailer: { kind: "thumbnailer", role: "worker", cost: 25, color: "#5d7fb3", shape: "rack", logo: "", capacity: 12, baseMs: 0, serviceMs: 0, home: [5, 2] },
  fanout: { kind: "fanout", role: "worker", cost: 25, color: "#5d7fb3", shape: "rack", logo: "", capacity: 60, baseMs: 0, serviceMs: 0, home: [5, 2] },
  neo4j: { kind: "neo4j", role: "db", cost: 40, color: "#466f8c", shape: "cylinder", logo: "neo4j", capacity: 80, baseMs: 4, serviceMs: 5, home: [5, 3] },
  "waiting-room": { kind: "waiting-room", role: "edge", cost: 30, color: "#4a7f9a", shape: "router", logo: "", baseMs: 0, serviceMs: 0, home: [1, 2] },
  "seat-hold": { kind: "seat-hold", role: "store", cost: 20, color: "#4f8791", shape: "disks", logo: "redis", capacity: 300, baseMs: 2, serviceMs: 2, home: [5, 0] },
  envoy: { kind: "envoy", role: "lb", cost: 25, color: "#5a6f96", shape: "router", logo: "envoyproxy", capacity: 300, baseMs: 4, serviceMs: 3, botFilter: 0.5, home: [2, 2] },
  "ws-gateway": { kind: "ws-gateway", role: "service", cost: 40, color: "#5b8fb8", shape: "router", logo: "", capacity: 800, baseMs: 4, serviceMs: 2, home: [4, 1] },
  nats: { kind: "nats", role: "queue", cost: 20, color: "#7468c4", shape: "pipe", logo: "natsdotio", capacity: 500, baseMs: 1, serviceMs: 1, home: [4, 3] },
  snowflake: { kind: "snowflake", role: "service", cost: 10, color: "#5b8fb8", shape: "rack", logo: "", capacity: 1000, baseMs: 1, serviceMs: 1, home: [4, 1] },
  "geo-index": { kind: "geo-index", role: "store", cost: 30, color: "#4f8791", shape: "disks", logo: "redis", capacity: 250, baseMs: 2, serviceMs: 3, home: [5, 0] },
  collector: { kind: "collector", role: "service", cost: 20, color: "#5b8fb8", shape: "rack", logo: "prometheus", capacity: 100, baseMs: 3, serviceMs: 2, home: [4, 1] },
  influxdb: { kind: "influxdb", role: "db", cost: 50, color: "#466f8c", shape: "cylinder", logo: "influxdb", readCapacity: 30, writeCapacity: 150, baseMs: 0, serviceMs: 18, home: [5, 3] },
  downsampler: { kind: "downsampler", role: "worker", cost: 15, color: "#5d7fb3", shape: "rack", logo: "", baseMs: 0, serviceMs: 0, home: [5, 2] },
  alerting: { kind: "alerting", role: "service", cost: 15, color: "#5b8fb8", shape: "rack", logo: "grafana", baseMs: 0, serviceMs: 0, home: [4, 1] },
  zset: { kind: "zset", role: "store", cost: 35, color: "#4f8791", shape: "disks", logo: "redis", capacity: 150, baseMs: 1, serviceMs: 3, home: [5, 0] },
  "zset-replica": { kind: "zset-replica", role: "replica", cost: 30, color: "#6a94a0", shape: "replica", logo: "redis", baseMs: 0, serviceMs: 0, home: [6, 3] },
  "trie-cache": { kind: "trie-cache", role: "store", cost: 30, color: "#4f8791", shape: "disks", logo: "redis", capacity: 300, baseMs: 2, serviceMs: 2, home: [5, 0] },
  "trie-builder": { kind: "trie-builder", role: "worker", cost: 20, color: "#5d7fb3", shape: "rack", logo: "", baseMs: 0, serviceMs: 0, home: [5, 2] },
  mongodb: { kind: "mongodb", role: "db", cost: 35, color: "#466f8c", shape: "cylinder", logo: "mongodb", readCapacity: 45, writeCapacity: 35, baseMs: 0, serviceMs: 26, home: [5, 3] },
  encoder: { kind: "encoder", role: "worker", cost: 30, color: "#5d7fb3", shape: "rack", logo: "", capacity: 3, baseMs: 0, serviceMs: 0, home: [5, 2] },
  "stream-origin": { kind: "stream-origin", role: "service", cost: 35, color: "#5b8fb8", shape: "rack", logo: "", capacity: 80, baseMs: 12, serviceMs: 10, home: [4, 1] },
  "block-server": { kind: "block-server", role: "service", cost: 35, color: "#5b8fb8", shape: "rack", logo: "", capacity: 40, baseMs: 25, serviceMs: 15, home: [4, 1] },
  "sync-notifier": { kind: "sync-notifier", role: "service", cost: 25, color: "#5b8fb8", shape: "rack", logo: "", capacity: 1500, baseMs: 3, serviceMs: 2, home: [4, 1] },
  frontier: { kind: "frontier", role: "queue", cost: 30, color: "#7468c4", shape: "pipe", logo: "", capacity: 250, baseMs: 3, serviceMs: 3, home: [4, 3] },
  fetcher: { kind: "fetcher", role: "worker", cost: 20, color: "#5d7fb3", shape: "rack", logo: "", capacity: 15, baseMs: 120, serviceMs: 30, home: [5, 2] },
  parser: { kind: "parser", role: "worker", cost: 20, color: "#5d7fb3", shape: "rack", logo: "", capacity: 35, baseMs: 20, serviceMs: 12, home: [5, 2] },
  "dns-cache": { kind: "dns-cache", role: "control", cost: 10, color: "#7a86a0", shape: "globe", logo: "", baseMs: 0, serviceMs: 0, home: [2, 0] },
  "seen-set": { kind: "seen-set", role: "store", cost: 20, color: "#4f8791", shape: "disks", logo: "redis", capacity: 500, baseMs: 1, serviceMs: 1, home: [5, 0] },
  elasticsearch: { kind: "elasticsearch", role: "db", cost: 50, color: "#466f8c", shape: "cylinder", logo: "elasticsearch", readCapacity: 60, writeCapacity: 90, baseMs: 0, serviceMs: 16, home: [5, 3] },
  "pod-router": { kind: "pod-router", role: "lb", cost: 30, color: "#5a6f96", shape: "router", logo: "", capacity: 250, baseMs: 3, serviceMs: 3, home: [2, 2] },
  autoscaler: { kind: "autoscaler", role: "control", cost: 25, color: "#7a86a0", shape: "router", logo: "kubernetes", baseMs: 0, serviceMs: 0, home: [2, 0] },
  "stock-counter": { kind: "stock-counter", role: "store", cost: 20, color: "#4f8791", shape: "disks", logo: "redis", capacity: 400, baseMs: 1, serviceMs: 2, home: [5, 0] },
  "order-worker": { kind: "order-worker", role: "worker", cost: 20, color: "#5d7fb3", shape: "rack", logo: "", capacity: 20, baseMs: 0, serviceMs: 0, home: [5, 2] },
  rollouts: { kind: "rollouts", role: "control", cost: 25, color: "#7a86a0", shape: "router", logo: "argo", baseMs: 0, serviceMs: 0, home: [2, 0] },
  "canary-analysis": { kind: "canary-analysis", role: "control", cost: 20, color: "#7a86a0", shape: "rack", logo: "prometheus", baseMs: 0, serviceMs: 0, home: [2, 0] },
  "feature-flags": { kind: "feature-flags", role: "control", cost: 15, color: "#7a86a0", shape: "router", logo: "", baseMs: 0, serviceMs: 0, home: [2, 0] },
  readiness: { kind: "readiness", role: "control", cost: 10, color: "#7a86a0", shape: "router", logo: "kubernetes", baseMs: 0, serviceMs: 0, home: [2, 0] },
  "green-env": { kind: "green-env", role: "control", cost: 60, color: "#7a86a0", shape: "rack", logo: "", baseMs: 0, serviceMs: 0, home: [2, 0] },
  "secret-scan": { kind: "secret-scan", role: "gate", cost: 15, color: "#6b78b8", shape: "router", logo: "", capacity: 60, baseMs: 20, serviceMs: 10, home: [2, 1] },
  sast: { kind: "sast", role: "gate", cost: 30, color: "#6b78b8", shape: "router", logo: "sonarqubeserver", capacity: 25, baseMs: 90, serviceMs: 40, home: [2, 1] },
  sca: { kind: "sca", role: "gate", cost: 20, color: "#6b78b8", shape: "router", logo: "owasp", capacity: 40, baseMs: 40, serviceMs: 20, home: [2, 1] },
  "image-scan": { kind: "image-scan", role: "gate", cost: 20, color: "#6b78b8", shape: "router", logo: "trivy", capacity: 35, baseMs: 50, serviceMs: 20, home: [2, 1] },
  "isolated-runner": { kind: "isolated-runner", role: "gate", cost: 30, color: "#6b78b8", shape: "rack", logo: "", capacity: 40, baseMs: 60, serviceMs: 25, home: [2, 1] },
  signer: { kind: "signer", role: "gate", cost: 15, color: "#6b78b8", shape: "router", logo: "", capacity: 100, baseMs: 10, serviceMs: 5, home: [2, 1] },
  admission: { kind: "admission", role: "gate", cost: 15, color: "#6b78b8", shape: "router", logo: "", capacity: 100, baseMs: 5, serviceMs: 3, home: [2, 1] },
  "psp-adapter": { kind: "psp-adapter", role: "service", cost: 30, color: "#5b8fb8", shape: "rack", logo: "stripe", capacity: 60, baseMs: 40, serviceMs: 15, home: [4, 1] },
  breaker: { kind: "breaker", role: "control", cost: 10, color: "#7a86a0", shape: "router", logo: "", baseMs: 0, serviceMs: 0, home: [2, 0] },
  recon: { kind: "recon", role: "worker", cost: 20, color: "#5d7fb3", shape: "rack", logo: "", baseMs: 0, serviceMs: 0, home: [5, 2] },
  "outbox-relay": { kind: "outbox-relay", role: "worker", cost: 20, color: "#5d7fb3", shape: "rack", logo: "", capacity: 80, baseMs: 0, serviceMs: 0, home: [5, 2] },
  saga: { kind: "saga", role: "service", cost: 25, color: "#5b8fb8", shape: "rack", logo: "", capacity: 100, baseMs: 2, serviceMs: 3, home: [4, 1] },
  aggregator: { kind: "aggregator", role: "worker", cost: 40, color: "#5d7fb3", shape: "rack", logo: "", capacity: 120, baseMs: 0, serviceMs: 0, home: [5, 2] },
  clickhouse: { kind: "clickhouse", role: "db", cost: 50, color: "#466f8c", shape: "cylinder", logo: "clickhouse", readCapacity: 50, writeCapacity: 200, baseMs: 0, serviceMs: 15, home: [5, 3] },
  recompute: { kind: "recompute", role: "worker", cost: 20, color: "#5d7fb3", shape: "rack", logo: "", baseMs: 0, serviceMs: 0, home: [5, 2] },
  scylla: { kind: "scylla", role: "db", cost: 45, color: "#466f8c", shape: "cylinder", logo: "scylladb", readCapacity: 35, writeCapacity: 70, baseMs: 0, serviceMs: 8, home: [5, 3] },
  "data-service": { kind: "data-service", role: "service", cost: 30, color: "#5b8fb8", shape: "rack", logo: "rust", capacity: 200, baseMs: 2, serviceMs: 2, home: [4, 1] },
  facade: { kind: "facade", role: "lb", cost: 25, color: "#5a6f96", shape: "router", logo: "nginx", capacity: 250, baseMs: 5, serviceMs: 3, home: [2, 2] },
  "module-svc": { kind: "module-svc", role: "app", cost: 35, color: "#4b74a8", shape: "rack", logo: "", capacity: 45, baseMs: 35, serviceMs: 28, home: [3, 2] },
  "cdc-sync": { kind: "cdc-sync", role: "worker", cost: 20, color: "#5d7fb3", shape: "rack", logo: "", baseMs: 0, serviceMs: 0, home: [5, 2] },
  acl: { kind: "acl", role: "service", cost: 10, color: "#5b8fb8", shape: "router", logo: "", baseMs: 0, serviceMs: 0, home: [4, 1] },
  "geo-dns": { kind: "geo-dns", role: "edge", cost: 20, color: "#4a7f9a", shape: "globe", logo: "", baseMs: 0, serviceMs: 0, home: [1, 2] },
  "region-b": { kind: "region-b", role: "control", cost: 70, color: "#7a86a0", shape: "globe", logo: "", baseMs: 0, serviceMs: 0, home: [2, 0] },
  "x-repl": { kind: "x-repl", role: "replica", cost: 30, color: "#6a94a0", shape: "pipe", logo: "", baseMs: 0, serviceMs: 0, home: [6, 3] },
};
