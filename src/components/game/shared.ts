import { m, mAll, tTr, type T } from "@/i18n/core";
import { siApachecassandra, siApachekafka, siCloudflare, siGo, siHaproxy, siMysql, siNginx, siNodedotjs, siPostgresql, siPython, siRedis, siSpringboot, siSqlite, type SimpleIcon } from "simple-icons";
import type { Logo } from "@/lib/logos";
import { byId, type Board, type Cell, type Link, type Topology } from "@/lib/game/board";
import { roleOf } from "@/lib/game/components";
import type { ComponentKind } from "@/lib/game/components";
import type { WaveResult } from "@/lib/game/simulation";

const icon = (i: SimpleIcon): Logo => ({ kind: "icon", title: i.title, hex: `#${i.hex}`, path: i.path });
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
export const toneOf = (util: number | undefined): StatusTone => (util === undefined ? "off" : util < 0.6 ? "ok" : util < 1 ? "warn" : "bad");
export const heat = (util: number | undefined): string => TONE_COLOR[toneOf(util)];
export const heatLabel = (util: number | undefined, t: T = tTr) => (util === undefined ? t("yük yok") : util < 0.6 ? t("rahat") : util < 0.85 ? t("yoğun") : util < 1 ? t("sınırda") : t("taşıyor"));

/** Trafik türü: çizginin rengi ve üstünde ilerleyen paketin biçimi. */
export type PacketShape = "circle" | "diamond" | "square" | "bar";
export const LINK_KIND = mAll({
  http: { color: "#1f6feb", shape: "circle", label: "HTTP isteği" },
  cache: { color: "#0e8aa3", shape: "diamond", label: "Önbellek sorgusu" },
  db: { color: "#2b4a86", shape: "square", label: "Veritabanı sorgusu" },
  queue: { color: "#6c5fd3", shape: "bar", label: "Kuyruk mesajı" },
} as const satisfies Record<string, { color: string; shape: PacketShape; label: string }>);
export type LinkKind = keyof typeof LINK_KIND;
/** Paketin SVG yolu, merkezi (0,0). */
export const PACKET_PATH: Record<PacketShape, string> = { circle: "M-5.5 0a5.5 5.5 0 1 0 11 0a5.5 5.5 0 1 0-11 0z", diamond: "M0-7.2L7.2 0L0 7.2L-7.2 0z", square: "M-5-5H5V5H-5z", bar: "M-7.5-4H7.5V4H-7.5z" };

/** Bağlantının trafik türü: hedefin rolünden. */
export function linkKind(b: Board, l: Link): LinkKind {
  const to = byId(b, l.to);
  const role = to ? roleOf(to.kind) : "app";
  return role === "cache" ? "cache" : role === "db" || role === "replica" ? "db" : role === "queue" ? "queue" : "http";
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
  if (role === "lb" || role === "app" || role === "edge") return loads[l.to]?.load ?? 0;
  // Veri katmanına giden yük, ona bağlı etkin sunucular arasında paylaşılır.
  const senders = b.links.filter((x) => x.to === l.to && loads[x.from] && !loads[x.from].down).length || 1;
  return (loads[l.to]?.load ?? 0) / senders;
}

/** Trafik → bağlantı üzerinde aynı anda ilerleyen paket sayısı. */
export const packetCount = (traffic: number, playing: boolean) => (traffic <= 0 ? 0 : Math.min(playing ? 26 : 18, Math.max(1, Math.round((traffic / 5) * (playing ? 1.5 : 1)))));

/** Kart kategorisinin rengi. */
export const CATEGORY_COLOR: Record<string, string> = mAll<Record<string, string>>({ Ekonomi: "#56677f", Kapasite: "#1f6feb", Veri: "#2b4a86", "Önbellek": "#0e8aa3", "Ağ": "#6c5fd3" });
