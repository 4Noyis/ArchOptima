import { m, mAll, tTr, type T } from "@/i18n/core";
import {
  siAnsible,
  siApachecassandra,
  siApachekafka,
  siArgo,
  siClickhouse,
  siCloudflare,
  siElasticsearch,
  siEnvoyproxy,
  siEtcd,
  siGo,
  siGrafana,
  siHaproxy,
  siInfluxdb,
  siKong,
  siKubernetes,
  siMinio,
  siMongodb,
  siMysql,
  siNatsdotio,
  siNeo4j,
  siNginx,
  siNodedotjs,
  siOwasp,
  siPostgresql,
  siPrometheus,
  siPython,
  siRabbitmq,
  siRedis,
  siRust,
  siScylladb,
  siSonarqubeserver,
  siSpringboot,
  siSqlite,
  siStripe,
  siTrivy,
  type SimpleIcon,
} from "simple-icons";
import type { Logo } from "@/lib/logos";
import { byId, type Board, type Cell, type Link, type Topology } from "@/lib/game/board";
import { roleOf, SPECS, type ComponentKind, type Role } from "@/lib/game/components";
import type { ToolKind } from "@/lib/game/tools/numbers";
import type { WaveResult } from "@/lib/game/simulation";

const icon = (i: SimpleIcon): Logo => ({ kind: "icon", title: i.title, hex: `#${i.hex}`, path: i.path });
/** Markası olmayan araçların kısaltması. Dile bağlı değildir; adın kendisi yanında yazar. */
const MONOGRAM: Partial<Record<ToolKind, string>> = {
  cleaner: "CL", keepalived: "KA", standby: "SB", kgs: "KG", "worker-push": "PU", "worker-mail": "@", dlq: "DL", "idem-store": "ID", presigner: "UP", thumbnailer: "TH",
  fanout: "FO", "waiting-room": "WR", "ws-gateway": "WS", snowflake: "SF", downsampler: "DS", "trie-builder": "TB", encoder: "EN", "stream-origin": "SO",
  "block-server": "BL", "sync-notifier": "CN", frontier: "UF", fetcher: "FE", parser: "PA", "dns-cache": "DN", "pod-router": "PR", "order-worker": "OW",
  "feature-flags": "FF", "green-env": "GE", "secret-scan": "SS", "isolated-runner": "IR", signer: "SG", admission: "AD", breaker: "CB", recon: "RC",
  "outbox-relay": "OB", saga: "SA", aggregator: "AG", recompute: "RE", "module-svc": "MS", "cdc-sync": "DC", acl: "AC", "geo-dns": "GD", "region-b": "B", "x-repl": "XR",
};
/** Kısaltmanın zemini: rol renginin, üstünde beyaz yazı okunacak kadar koyusu. */
const MONO_HEX: Record<Role, string> = {
  client: "#475569", edge: "#1a6d9e", lb: "#1552b8", app: "#3f5f93", cache: "#0e7489", queue: "#5049b5", db: "#2c539f",
  replica: "#4a6db0", store: "#843e6c", worker: "#82489e", service: "#1f7696", control: "#56617a", gate: "#6257ad",
};
const monograms = Object.fromEntries(
  (Object.entries(MONOGRAM) as [ToolKind, string][]).map(([kind, text]) => [kind, { kind: "mono", title: SPECS[kind].name, hex: MONO_HEX[roleOf(kind)], text } satisfies Logo]),
) as Partial<Record<ToolKind, Logo>>;

/** Simple Icons (CC0-1.0); logolar yalnız aracı tanımlamak için. */
export const GAME_LOGOS: Partial<Record<ComponentKind, Logo>> = {
  haproxy: icon(siHaproxy),
  node: icon(siNodedotjs),
  go: icon(siGo),
  redis: icon(siRedis),
  sqlite: icon(siSqlite),
  postgres: icon(siPostgresql),
  nginx: icon(siNginx),
  python: icon(siPython),
  java: icon(siSpringboot),
  kafka: icon(siApachekafka),
  mysql: icon(siMysql),
  cassandra: icon(siApachecassandra),
  cdn: icon(siCloudflare),
  memcached: { kind: "mono", title: "Memcached", hex: "#0e7f96", text: "MC" },
  varnish: { kind: "mono", title: "Varnish", hex: "#2f7f9f", text: "V" },
  replica: { kind: "mono", title: m("Okuma replikası"), hex: "#4a6db0", text: "R" },
  minio: icon(siMinio),
  ansible: icon(siAnsible),
  kong: icon(siKong),
  etcd: icon(siEtcd),
  rabbitmq: icon(siRabbitmq),
  neo4j: icon(siNeo4j),
  "seat-hold": icon(siRedis),
  envoy: icon(siEnvoyproxy),
  nats: icon(siNatsdotio),
  "geo-index": icon(siRedis),
  collector: icon(siPrometheus),
  influxdb: icon(siInfluxdb),
  alerting: icon(siGrafana),
  zset: icon(siRedis),
  "zset-replica": icon(siRedis),
  "trie-cache": icon(siRedis),
  mongodb: icon(siMongodb),
  "seen-set": icon(siRedis),
  elasticsearch: icon(siElasticsearch),
  autoscaler: icon(siKubernetes),
  "stock-counter": icon(siRedis),
  rollouts: icon(siArgo),
  "canary-analysis": icon(siPrometheus),
  readiness: icon(siKubernetes),
  sast: icon(siSonarqubeserver),
  sca: icon(siOwasp),
  "image-scan": icon(siTrivy),
  "psp-adapter": icon(siStripe),
  clickhouse: icon(siClickhouse),
  scylla: icon(siScylladb),
  "data-service": icon(siRust),
  facade: icon(siNginx),
  ...monograms,
};

/** Logo, başlığı etkin dile çevrilmiş olarak. */
export const gameLogo = (kind: ComponentKind, t: T): Logo | undefined => {
  const logo = GAME_LOGOS[kind];
  return logo && { ...logo, title: t(logo.title) };
};

/** Durum dili bütün oyunda aynı: yeşil sağlıklı, sarı uyarı, kırmızı hata, gri trafik yok. Yanında hep biçimli işaret (StatusIcon) ve yazı bulunur. */
export type StatusTone = "ok" | "warn" | "bad" | "off";
export const TONE_COLOR: Record<StatusTone, string> = { ok: "#15915a", warn: "#eab308", bad: "#d12f2f", off: "#a7b5c8" };
/** Doluluk → durum (simülasyon tahmini). */
export const toneOf = (util: number | undefined): StatusTone => (util === undefined || Number.isNaN(util) ? "off" : util < 0.6 ? "ok" : util < 1 ? "warn" : "bad");
export const heat = (util: number | undefined): string => TONE_COLOR[toneOf(util)];
export const heatLabel = (util: number | undefined, t: T = tTr) => (util === undefined ? t("yük yok") : util < 0.6 ? t("rahat") : util < 0.85 ? t("yoğun") : util < 1 ? t("sınırda") : t("taşıyor"));

/** Trafik türü: çizginin rengi ve üstünde ilerleyen paketin biçimi. */
export type PacketShape = "circle" | "diamond" | "square" | "bar" | "triangle" | "plus";
export const LINK_KIND = mAll({
  http: { color: "#1f6feb", shape: "circle", label: "HTTP isteği" },
  cache: { color: "#0e8aa3", shape: "diamond", label: "Önbellek sorgusu" },
  db: { color: "#2b4a86", shape: "square", label: "Veritabanı sorgusu" },
  queue: { color: "#6c5fd3", shape: "bar", label: "Kuyruk mesajı" },
  store: { color: "#a14d84", shape: "triangle", label: "Depo erişimi" },
  job: { color: "#b86ad6", shape: "plus", label: "Arka plan işi" },
} as const satisfies Record<string, { color: string; shape: PacketShape; label: string }>);
export type LinkKind = keyof typeof LINK_KIND;
/** Paketin SVG yolu, merkezi (0,0). */
export const PACKET_PATH: Record<PacketShape, string> = {
  circle: "M-5.5 0a5.5 5.5 0 1 0 11 0a5.5 5.5 0 1 0-11 0z",
  diamond: "M0-7.2L7.2 0L0 7.2L-7.2 0z",
  square: "M-5-5H5V5H-5z",
  bar: "M-7.5-4H7.5V4H-7.5z",
  triangle: "M0-7L7 5.5H-7z",
  plus: "M-2.5-7H2.5V-2.5H7V2.5H2.5V7H-2.5V2.5H-7V-2.5H-2.5z",
};

/** Hedefin rolü → trafik türü. Yazılmayan roller (sunucu, servis, giriş, denetim) HTTP isteği alır. */
const KIND_OF_ROLE: Partial<Record<Role, LinkKind>> = { cache: "cache", db: "db", replica: "db", queue: "queue", store: "store", worker: "job", gate: "job" };
/** Bağlantının trafik türü: hedefin rolünden. */
export function linkKind(b: Board, l: Link): LinkKind {
  const to = byId(b, l.to);
  return (to && KIND_OF_ROLE[roleOf(to.kind)]) ?? "http";
}

export type Tool = { type: "none" } | { type: "connect"; from: string };

export type ViewProps = {
  board: Board;
  topo: Topology;
  forecast: WaveResult | null;
  selection: string | null;
  tool: Tool;
  editable: boolean;
  /** Sürükleme sırasında üzerinde durulan hücre ve geçerliliği. */
  hover: { cell: Cell; ok: boolean } | null;
  /** Sürüklenen bileşenin kimliği (taşıma sırasında soluk gösterilir). */
  dragging: string | null;
  playing: boolean;
  reducedMotion: boolean;
  onNodeActivate: (id: string) => void;
  onNodePointerDown: (id: string, e: PointerEvent) => void;
  onPortPointerDown: (id: string, e: PointerEvent) => void;
  onNodeKey: (id: string, e: React.KeyboardEvent) => void;
  onBackground: () => void;
  onDisconnect: (from: string, to: string) => void;
  /** Fare ya da odak bir parçanın üstünde: ayrıntı kartı burada açılır. */
  onHover: (h: { id: string; rect: { left: number; top: number; width: number; height: number } } | null) => void;
  /** Görünüm, ekran koordinatını tahta hücresine çeviren fonksiyonu kaydeder (sürükle-bırak için). */
  resolverRef: { current: ((x: number, y: number) => Cell | null) | null };
  /** Görünümün yakınlaştırma arayüzü. */
  apiRef: { current: { zoomIn: () => void; zoomOut: () => void; fit: () => void } | null };
};

/** Bir bağlantının taşıdığı yaklaşık trafik (istek ya da sorgu/sn): paket animasyonunun yoğunluğu buna göre. */
export function linkTraffic(b: Board, loads: WaveResult["loads"] | undefined, l: Link): number {
  if (!loads) return 0;
  const to = byId(b, l.to);
  if (!to || !loads[l.from] || loads[l.to]?.down || loads[l.from]?.down) return 0;
  const role = roleOf(to.kind);
  // Kapasitesi olmayan parçaların (yedek, zamanlanmış iş, ayar) ölçülen yükü yoktur: bağlantı boş kalır.
  const load = loads[l.to]?.load;
  if (!load || !Number.isFinite(load)) return 0;
  if (role === "lb" || role === "app" || role === "edge") return load;
  // Diğer parçalara (veri katmanı, depo, kuyruk, işçi, servis) giden yük, onlara bağlı etkin göndericiler arasında paylaşılır.
  const senders = b.links.filter((x) => x.to === l.to && loads[x.from] && !loads[x.from].down).length || 1;
  return load / senders;
}

/** Trafik → bağlantı üzerinde aynı anda ilerleyen paket sayısı. */
export const packetCount = (traffic: number, playing: boolean) => (traffic <= 0 ? 0 : Math.min(playing ? 26 : 18, Math.max(1, Math.round((traffic / 5) * (playing ? 1.5 : 1)))));

/** Kart kategorisinin rengi. */
export const CATEGORY_COLOR: Record<string, string> = mAll<Record<string, string>>({ Ekonomi: "#56677f", Kapasite: "#1f6feb", Veri: "#2b4a86", "Önbellek": "#0e8aa3", "Ağ": "#6c5fd3" });
