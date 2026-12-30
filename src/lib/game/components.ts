/**
 * Oyunda yerleştirilebilen bileşenler.
 * Tüm sayılar oyun dengesi için seçilmiş SİMÜLASYON varsayımlarıdır; ölçülmüş benchmark değildir.
 */
import { mAll, tTr, type T } from "@/i18n/core";
import { palette } from "@/lib/theme";
import { TOOL_NUMBERS, type ToolKind } from "./tools/numbers";
import { TOOL_TEXTS } from "./tools/texts";

export type Role = "client" | "edge" | "lb" | "app" | "cache" | "queue" | "db" | "replica" | "store" | "worker" | "service" | "control" | "gate";
/** İlk günden beri olan araçlar; sonradan gelenler tools/numbers.ts içinde. */
export type CoreKind =
  | "client"
  | "cdn"
  | "haproxy"
  | "nginx"
  | "varnish"
  | "python"
  | "node"
  | "go"
  | "java"
  | "redis"
  | "memcached"
  | "kafka"
  | "sqlite"
  | "mysql"
  | "postgres"
  | "cassandra"
  | "replica";
export type ComponentKind = CoreKind | ToolKind;
export type Shape = "client" | "globe" | "router" | "rack" | "disks" | "pipe" | "cylinder" | "replica";

export type ComponentSpec = {
  kind: ComponentKind;
  role: Role;
  name: string;
  /** Tahtadaki kısa ad. */
  short: string;
  roleLabel: string;
  /** Tek seferlik kurulum maliyeti (kurgu bütçe birimi). */
  cost: number;
  color: string;
  shape: Shape;
  /** Simple Icons kimliği (logo), yoksa monogram. */
  logo: string;
  /** Uygulama: istek/sn; HAProxy: istek/sn; Redis: işlem/sn. */
  capacity?: number;
  readCapacity?: number;
  writeCapacity?: number;
  /** Bileşenden geçerken eklenen sabit gecikme (ms). */
  baseMs?: number;
  /** Yük altında kuyruk gecikmesinin ölçeği (ms). */
  serviceMs?: number;
  /** Giriş katmanı: kesilen bot payı (0–1). */
  botFilter?: number;
  /** Öndeki önbellek: hazır sayfayla yanıtlanan sabit okuma payı (0–1). Yoksa pay senaryonun isabetinden gelir (EDGE_SHARE). */
  pageHit?: number;
  /** Önbellek: senaryonun isabet oranına eklenen fark. */
  hitDelta?: number;
  /** Çöp toplayıcılı çalışma zamanı: GC duraklaması olayından etkilenir. */
  gc?: boolean;
  /** Veritabanı: okuma replikası eklenebilir mi? */
  replicable?: boolean;
  summary: string;
  stats: string;
  /** Otomatik yerleştirmede tercih edilen hücre. */
  home: [number, number];
};

export const BOARD = { cols: 7, rows: 4 } as const;

const CORE: Record<CoreKind, ComponentSpec> = mAll<Record<CoreKind, ComponentSpec>>({
  client: {
    kind: "client", role: "client", name: "İstemciler", short: "İstemci", roleLabel: "Trafik kaynağı", cost: 0, color: palette.umber, shape: "client", logo: "",
    summary: "Bölümün bütün istekleri buradan gelir. Yeri sabittir; taşınmaz, satılmaz.", stats: "Dalga trafiğini üretir", home: [0, 2],
  },
  haproxy: {
    kind: "haproxy", role: "lb", name: "HAProxy", short: "HAProxy", roleLabel: "Yük dengeleyici", cost: 15, color: palette.clay, shape: "router", logo: "haproxy",
    capacity: 250, baseMs: 6, serviceMs: 4, botFilter: 0.7,
    summary: "Gelen istekleri arkasındaki sunuculara sırayla (round-robin) dağıtır; istek sınırlama bot yükünün %70'ini keser.",
    stats: "250 istek/sn · +6 ms · bot −%70", home: [2, 2],
  },
  nginx: {
    kind: "nginx", role: "lb", name: "Nginx", short: "Nginx", roleLabel: "Yük dengeleyici", cost: 10, color: "#b0573a", shape: "router", logo: "nginx",
    capacity: 170, baseMs: 4, serviceMs: 5, botFilter: 0.4,
    summary: "Ucuz ve hafif ters vekil. HAProxy'den az kapasite ve daha zayıf bot süzgeci; küçük kurulumlar için yeterli.",
    stats: "170 istek/sn · +4 ms · bot −%40", home: [2, 2],
  },
  node: {
    kind: "node", role: "app", name: "Node.js sunucu", short: "Node.js", roleLabel: "Uygulama sunucusu", cost: 30, color: "#b5714f", shape: "rack", logo: "nodejs",
    capacity: 30, baseMs: 55, serviceMs: 40,
    gc: true,
    summary: "Ucuz ve yaygın; sunucu başına kapasitesi düşük. Çöp toplama duraklamalarından etkilenir.",
    stats: "30 istek/sn · 55 ms taban", home: [3, 2],
  },
  go: {
    kind: "go", role: "app", name: "Go sunucu", short: "Go", roleLabel: "Uygulama sunucusu", cost: 45, color: palette.clayDeep, shape: "rack", logo: "go",
    capacity: 45, baseMs: 35, serviceMs: 30,
    summary: "Daha pahalı, sunucu başına daha fazla istek ve daha düşük taban gecikme. GC duraklamalarından etkilenmez (oyun varsayımı).",
    stats: "45 istek/sn · 35 ms taban", home: [3, 2],
  },
  python: {
    kind: "python", role: "app", name: "Python (FastAPI)", short: "Python", roleLabel: "Uygulama sunucusu", cost: 20, color: "#a8835a", shape: "rack", logo: "python",
    capacity: 20, baseMs: 60, serviceMs: 45,
    summary: "En ucuz sunucu; hızlı kurulur ama sunucu başına az istek taşır ve taban gecikmesi yüksektir.",
    stats: "20 istek/sn · 60 ms taban", home: [3, 2],
  },
  java: {
    kind: "java", role: "app", name: "Java (Spring Boot)", short: "Java", roleLabel: "Uygulama sunucusu", cost: 60, color: "#7d4a35", shape: "rack", logo: "springboot",
    capacity: 65, baseMs: 45, serviceMs: 28, gc: true,
    summary: "Sunucu başına en yüksek kapasite; pahalı ve JVM çöp toplama duraklamalarından etkilenir.",
    stats: "65 istek/sn · 45 ms taban", home: [3, 2],
  },
  redis: {
    kind: "redis", role: "cache", name: "Redis", short: "Redis", roleLabel: "Okuma önbelleği", cost: 25, color: palette.ochre, shape: "disks", logo: "redis",
    capacity: 600, baseMs: 0, serviceMs: 3,
    summary: "Cache-aside: bağlı sunucu önce Redis'e bakar. Okuma isabeti %65; orada bulunan cevap için veritabanına gidilmez. Yazmalara faydası yok.",
    stats: "%65 okuma isabeti · 600 işlem/sn", home: [5, 1],
  },
  memcached: {
    kind: "memcached", role: "cache", name: "Memcached", short: "Memcached", roleLabel: "Okuma önbelleği", cost: 15, color: "#a9915a", shape: "disks", logo: "",
    capacity: 900, baseMs: 0, serviceMs: 2, hitDelta: -0.1,
    summary: "Ucuz ve hızlı anahtar-değer önbelleği; veri yapısı ve kalıcılık yok, bu yüzden isabeti Redis'ten 10 puan düşüktür.",
    stats: "%55 okuma isabeti · 900 işlem/sn", home: [5, 1],
  },
  kafka: {
    kind: "kafka", role: "queue", name: "Apache Kafka", short: "Kafka", roleLabel: "Yazma kuyruğu", cost: 35, color: palette.lilac, shape: "pipe", logo: "kafka",
    capacity: 400, baseMs: 3, serviceMs: 3,
    summary: "Sunucuların yazmalarını kuyruğa alır; veritabanına toplu (batch) yazar. Yazma yükü yarıya iner, yazma gecikmesi kullanıcıya yansımaz. Okumalara etkisi yok.",
    stats: "400 mesaj/sn · yazma yükü −%50", home: [4, 3],
  },
  sqlite: {
    kind: "sqlite", role: "db", name: "SQLite", short: "SQLite", roleLabel: "Veritabanı", cost: 10, color: palette.sage, shape: "cylinder", logo: "sqlite",
    readCapacity: 36, writeCapacity: 24, serviceMs: 30,
    summary: "Ucuz ve basit; tek dosya, eşzamanlı yazmalarda hızla tıkanır. Okuma replikası desteklemez.",
    stats: "36 okuma · 24 yazma /sn", home: [5, 3],
  },
  mysql: {
    kind: "mysql", role: "db", name: "MySQL", short: "MySQL", roleLabel: "Veritabanı", cost: 40, color: "#5a7a6a", shape: "cylinder", logo: "mysql",
    readCapacity: 50, writeCapacity: 30, serviceMs: 27, replicable: true,
    summary: "Orta fiyatlı ilişkisel veritabanı; SQLite'tan güçlü, PostgreSQL'den ucuz. Okuma replikası eklenebilir.",
    stats: "50 okuma · 30 yazma /sn", home: [5, 3],
  },
  postgres: {
    kind: "postgres", role: "db", name: "PostgreSQL", short: "Postgres", roleLabel: "Veritabanı", cost: 60, color: "#4f6f45", shape: "cylinder", logo: "postgresql",
    readCapacity: 65, writeCapacity: 40, serviceMs: 25, replicable: true,
    summary: "Pahalı ama eşzamanlı okuma ve yazmada çok daha dayanıklı. Okuma replikası eklenebilir.",
    stats: "65 okuma · 40 yazma /sn", home: [5, 3],
  },
  cassandra: {
    kind: "cassandra", role: "db", name: "Apache Cassandra", short: "Cassandra", roleLabel: "Geniş sütunlu veritabanı", cost: 75, color: "#3f6a7a", shape: "cylinder", logo: "cassandra",
    readCapacity: 40, writeCapacity: 110, serviceMs: 20,
    summary: "Yazmada çok güçlü, okumada sınırlı dağıtık veritabanı. Kendi içinde çoğaltır; ayrı okuma replikası almaz.",
    stats: "40 okuma · 110 yazma /sn", home: [5, 3],
  },
  replica: {
    kind: "replica", role: "replica", name: "Okuma replikası", short: "Replika", roleLabel: "Veritabanı kopyası", cost: 45, color: "#7f9a72", shape: "replica", logo: "",
    serviceMs: 25,
    summary: "Birincil PostgreSQL ya da MySQL'den kopyalanır ve okumaların bir kısmını üstlenir (birincilin okuma kapasitesinin %90'ı kadar). Yazmalar yine birincile gider.",
    stats: "+%90 okuma kapasitesi · yazma yok", home: [6, 3],
  },
  cdn: {
    kind: "cdn", role: "edge", name: "Cloudflare CDN", short: "CDN", roleLabel: "Kenar önbelleği", cost: 50, color: palette.slate, shape: "globe", logo: "cloudflare",
    capacity: 5000, baseMs: 2, serviceMs: 1, botFilter: 0.8,
    summary: "İstemcinin önünde durur: önbelleğe uygun okumaların bir kısmını kullanıcıya en yakın noktadan yanıtlar ve bot yükünün %80'ini keser. Yazmalara etkisi yok.",
    stats: "okumalar kenarda · bot −%80", home: [1, 2],
  },
  varnish: {
    kind: "varnish", role: "edge", name: "Varnish", short: "Varnish", roleLabel: "Sayfa önbelleği", cost: 20, color: "#3f86a8", shape: "router", logo: "",
    capacity: 400, baseMs: 3, serviceMs: 1, pageHit: 0.5,
    summary: "Sunucuların önünde durur ve hazır sayfaları saklar: okumaların yarısında sunucu hiç çalışmaz. Yazmalar içeri geçer; botları süzmez ve yeni sürümde boşalır.",
    stats: "400 istek/sn · +3 ms · okumaların %50'si", home: [1, 2],
  },
});

const TOOLS = Object.fromEntries((Object.keys(TOOL_NUMBERS) as ToolKind[]).map((k) => [k, { ...TOOL_NUMBERS[k], ...TOOL_TEXTS[k] }])) as Record<ToolKind, ComponentSpec>;
export const SPECS: Record<ComponentKind, ComponentSpec> = { ...CORE, ...TOOLS };

/** Kendi kataloğu olmayan senaryoların ortak kataloğu (istemci hariç); bkz. scenario.ts → catalogOf. */
export const SHOP: ComponentKind[] = ["cdn", "haproxy", "nginx", "python", "node", "go", "java", "redis", "memcached", "kafka", "sqlite", "mysql", "postgres", "cassandra", "replica"];

/** Katalog grupları; sıra isteğin yolunu izler. Her araç tek bir gruptadır (tests/arena/tools.test.ts). */
export const SHOP_GROUPS: { title: string; kinds: ComponentKind[] }[] = mAll<{ title: string; kinds: ComponentKind[] }[]>([
  { title: "Giriş ve dağıtım", kinds: ["geo-dns", "waiting-room", "cdn", "varnish", "haproxy", "nginx", "envoy", "kong", "pod-router", "facade", "keepalived"] },
  { title: "Güvenlik kapıları", kinds: ["secret-scan", "sast", "isolated-runner", "sca", "image-scan", "signer", "admission"] },
  { title: "Uygulama sunucuları", kinds: ["python", "node", "go", "java", "module-svc"] },
  {
    title: "Yardımcı servisler",
    kinds: ["ws-gateway", "sync-notifier", "presigner", "kgs", "snowflake", "block-server", "stream-origin", "psp-adapter", "saga", "acl", "data-service", "collector", "alerting"],
  },
  {
    title: "Önbellek ve kuyruk",
    kinds: ["redis", "memcached", "trie-cache", "geo-index", "zset", "zset-replica", "seat-hold", "stock-counter", "idem-store", "seen-set", "dns-cache", "kafka", "rabbitmq", "nats", "frontier", "dlq"],
  },
  {
    title: "Arka plan işçileri",
    kinds: ["worker-push", "worker-mail", "thumbnailer", "encoder", "fanout", "fetcher", "parser", "order-worker", "outbox-relay", "aggregator", "trie-builder", "downsampler", "recompute", "recon", "cdc-sync", "cleaner"],
  },
  {
    title: "Veri katmanı",
    kinds: ["sqlite", "mysql", "postgres", "cassandra", "mongodb", "scylla", "neo4j", "influxdb", "clickhouse", "elasticsearch", "minio", "replica", "standby", "x-repl"],
  },
  { title: "İşletme ve sürüm", kinds: ["ansible", "etcd", "autoscaler", "breaker", "readiness", "rollouts", "canary-analysis", "feature-flags", "green-env", "region-b"] },
]);

/** Kenar önbelleğinin karşılayabildiği okuma payı = senaryonun önbellek isabeti × bu oran. */
export const EDGE_SHARE = 0.5;
/** Kafka ile toplu yazmanın veritabanı yazma yüküne çarpanı. */
export const QUEUE_BATCH = 0.5;
/** Replikanın birincil okuma kapasitesine oranı. */
export const REPLICA_SHARE = 0.9;

export const roleOf = (k: ComponentKind): Role => SPECS[k].role;
/** Kendi başına dolabilen parça mı? Ayar, zamanlanmış iş ve yedek gibi parçaların kapasitesi yoktur. */
export const hasCapacity = (k: ComponentKind): boolean => SPECS[k].capacity !== undefined || SPECS[k].readCapacity !== undefined;
/** Kapasitenin birimi, katalogdaki değerden: "20 iş/sn" → "iş/sn". Tek kapasitesi olmayan (okuma ve yazma ayrı) ya da değeri sayıyla başlamayan parçada boş. */
export const unitOf = (k: ComponentKind, t: T = tTr): string => (SPECS[k].capacity === undefined ? "" : (t(SPECS[k].stats).match(/^\d+ ([^·]+?)(?: ·|$)/)?.[1] ?? ""));
