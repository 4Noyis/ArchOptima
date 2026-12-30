/**
 * Sistem tasarımı (çalışma zamanı mimarisi) ortak modeli.
 * 2D harita, 3D fabrika sahnesi, düzenleyici ve kurallar hep bu dosyadaki tanımları kullanır.
 */
import { lower, m, mAll, tTr, type T } from "@/i18n/core";
import type { SdDesign, SdEdge, SdEdgeKind, SdKind, SdNode, SdTool } from "@/lib/schema";
import { cardstock, thread } from "@/lib/theme";

export type Shape = "client" | "globe" | "router" | "rack" | "disks" | "cylinder" | "bin" | "tank" | "pillar" | "screen" | "cloud";

/** Renk bileşenin ailesidir (src/lib/theme.ts → cardstock); türün kendi işareti KindMark içinde. */
export const kindMeta: Record<SdKind, { label: string; short: string; color: string; shape: Shape; hint: string }> = mAll({
  client: { label: "İstemci", short: "İstemci", color: cardstock.plain, shape: "client", hint: "Tarayıcı, mobil uygulama ya da sistemi çağıran başka bir servis." },
  dns: { label: "DNS", short: "DNS", color: cardstock.edge, shape: "globe", hint: "Alan adını IP adresine çözer; sağlık kontrollü veya coğrafi yönlendirme yapabilir." },
  cdn: { label: "CDN", short: "CDN", color: cardstock.edge, shape: "globe", hint: "Statik içeriği kullanıcıya yakın uç sunuculardan dağıtır." },
  lb: { label: "Yük dengeleyici", short: "YD", color: cardstock.entry, shape: "router", hint: "Trafiği birden çok sunucuya dağıtır; sağlıksız sunucuyu devreden çıkarır." },
  gateway: { label: "API ağ geçidi", short: "Geçit", color: cardstock.entry, shape: "router", hint: "Kimlik doğrulama, istek sınırlama ve yönlendirme için tek giriş noktası." },
  web: { label: "Web sunucusu", short: "Web", color: cardstock.app, shape: "rack", hint: "HTTP isteklerini karşılar, statik içerik sunar veya uygulamaya iletir." },
  service: { label: "Uygulama servisi", short: "Servis", color: cardstock.app, shape: "rack", hint: "İş mantığını çalıştıran (tercihen durumsuz) servis." },
  worker: { label: "İşçi", short: "İşçi", color: cardstock.worker, shape: "rack", hint: "Kuyruktan iş alıp arka planda işleyen süreç." },
  cache: { label: "Önbellek", short: "Önbellek", color: cardstock.cache, shape: "disks", hint: "Sık okunan veriyi bellekte tutarak veritabanı yükünü ve gecikmeyi azaltır." },
  sql: { label: "İlişkisel veritabanı", short: "SQL", color: cardstock.db, shape: "cylinder", hint: "İşlemsel, güçlü tutarlılıklı veri." },
  nosql: { label: "NoSQL / özel veritabanı", short: "NoSQL", color: cardstock.db, shape: "cylinder", hint: "Anahtar-değer, belge, geniş sütun, zaman serisi veya graf deposu." },
  object: { label: "Nesne deposu", short: "Nesne", color: cardstock.store, shape: "bin", hint: "Dosya, görsel, video gibi büyük ikili veriler." },
  queue: { label: "Mesaj kuyruğu", short: "Kuyruk", color: cardstock.queue, shape: "tank", hint: "İşleri üreticiden tüketiciye asenkron taşır; yükü dengeler." },
  stream: { label: "Olay akışı / log", short: "Akış##bileşen", color: cardstock.queue, shape: "tank", hint: "Saklanan, yeniden oynatılabilen, bölümlenmiş olay log'u." },
  search: { label: "Arama indeksi", short: "Arama", color: cardstock.db, shape: "cylinder", hint: "Tam metin arama ve sıralama için ters indeks." },
  coord: { label: "Koordinasyon", short: "Koord.", color: cardstock.plain, shape: "pillar", hint: "Lider seçimi, servis keşfi, dağıtık yapılandırma." },
  monitor: { label: "İzleme", short: "İzleme", color: cardstock.plain, shape: "screen", hint: "Metrik, log, iz toplama ve uyarı." },
  ops: { label: "Yapılandırma / altyapı kodu", short: "IaC", color: cardstock.plain, shape: "pillar", hint: "Sunucu ve servislerin kurulumu ve yapılandırması (Ansible, Terraform…)." },
  external: { label: "Dış servis", short: "Dış", color: cardstock.plain, shape: "cloud", hint: "Üçüncü taraf sağlayıcı (ödeme, bildirim, e-posta…)." },
});

/** Paletteki sıra: trafik yolundan veri katmanına. */
export const KIND_ORDER: SdKind[] = ["client", "dns", "cdn", "lb", "gateway", "web", "service", "worker", "cache", "sql", "nosql", "object", "queue", "stream", "search", "coord", "monitor", "ops", "external"];

/** Türler renksiz de ayrılır: her birinin çizgi deseni (`dash`) ya da kalınlığı (`width`) başkadır. */
export const edgeMeta: Record<SdEdgeKind, { label: string; color: string; dashed: boolean; dash?: string; width: number; hint: string }> = mAll({
  sync: { label: "İstek / yanıt", color: thread.sync, dashed: false, width: 2, hint: "Çağıran yanıtı bekler (HTTP, gRPC, veritabanı sorgusu)." },
  async: { label: "Asenkron mesaj", color: thread.async, dashed: true, dash: "6 4", width: 2, hint: "Mesaj bırakılır, beklenmez (kuyruk, pub/sub, olay)." },
  data: { label: "Veri aktarımı", color: thread.data, dashed: false, width: 4.5, hint: "Dosya, toplu veri veya akış verisi taşınır." },
  replication: { label: "Replikasyon", color: thread.replication, dashed: true, dash: "12 3 2 3", width: 2.5, hint: "Verinin kopyası başka bir düğümde tutulur." },
  manage: { label: "Yönetim / kurulum", color: thread.manage, dashed: true, dash: "2 3", width: 2, hint: "Yapılandırma, keşif, izleme veya kurulum ilişkisi; kullanıcı trafiği değil." },
});

export const categoryLabels: Record<SdDesign["category"], string> = mAll({
  temel: "Temel yapı taşları",
  veri: "Veri ve depolama",
  iletisim: "İletişim ve akış",
  medya: "Medya ve dosya",
  konum: "Konum",
  altyapi: "Altyapı ve mesajlaşma",
  finans: "İşlem ve rezervasyon",
});

/* ------------------------------------------------------------------ */
/* Kimlikler ve seçim                                                   */
/* ------------------------------------------------------------------ */

export const edgeKey = (e: Pick<SdEdge, "from" | "to">) => `${e.from}->${e.to}`;
export const nodeSel = (id: string) => `node:${id}`;
export const edgeSel = (e: Pick<SdEdge, "from" | "to">) => `edge:${edgeKey(e)}`;

export type SdSelection = { type: "node"; node: SdNode } | { type: "edge"; edge: SdEdge } | null;

export function resolveSelection(d: Pick<SdDesign, "nodes" | "edges">, sel: string | null): SdSelection {
  if (!sel) return null;
  if (sel.startsWith("node:")) {
    const node = d.nodes.find((n) => n.id === sel.slice(5));
    return node ? { type: "node", node } : null;
  }
  if (sel.startsWith("edge:")) {
    const edge = d.edges.find((e) => edgeKey(e) === sel.slice(5));
    return edge ? { type: "edge", edge } : null;
  }
  return null;
}

/** Seçimin bağlamı: düğümün kendisi ve komşuları; bağlantının iki ucu. */
export function focusIds(d: Pick<SdDesign, "nodes" | "edges">, sel: string | null): Set<string> {
  const s = resolveSelection(d, sel);
  const out = new Set<string>();
  if (s?.type === "node") {
    out.add(s.node.id);
    d.edges.forEach((e) => {
      if (e.from === s.node.id) out.add(e.to);
      if (e.to === s.node.id) out.add(e.from);
    });
  } else if (s?.type === "edge") {
    out.add(s.edge.from);
    out.add(s.edge.to);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Düzenleme yardımcıları                                               */
/* ------------------------------------------------------------------ */

export type SdDraft = Pick<SdDesign, "title" | "nodes" | "edges">;

export const toolsForKind = (kind: SdKind, tools: Record<string, SdTool>) => Object.values(tools).filter((t) => t.kinds.includes(kind));

export function freeCell(nodes: SdNode[], near: [number, number] = [0, 0]): [number, number] {
  const used = new Set(nodes.map((n) => n.at.join(",")));
  for (let r = 0; r < 40; r++) {
    for (let dc = -r; dc <= r; dc++) {
      for (let dr = -r; dr <= r; dr++) {
        if (Math.max(Math.abs(dc), Math.abs(dr)) !== r) continue;
        const c: [number, number] = [near[0] + dc, near[1] + dr];
        if (c[0] < 0 || c[1] < 0) continue;
        if (!used.has(c.join(","))) return c;
      }
    }
  }
  return [nodes.length, 0];
}

export function newNodeId(nodes: SdNode[], kind: SdKind): string {
  const ids = new Set(nodes.map((n) => n.id));
  let i = 1;
  while (ids.has(`${kind}-${i}`)) i++;
  return `${kind}-${i}`;
}

export type ConnectCheck = { ok: true } | { ok: false; reason: string };

/** Bağlantı kurulabilir mi? Kurulamıyorsa nedeni (arayüz bu nedeni gösterir). */
export function canConnect(d: SdDraft, from: string, to: string, t: T = tTr): ConnectCheck {
  if (from === to) return { ok: false, reason: t("Bir bileşen kendisine bağlanamaz.") };
  if (d.edges.some((e) => e.from === from && e.to === to)) return { ok: false, reason: t("Bu iki bileşen arasında aynı yönde bir bağlantı zaten var; türünü ayrıntı panelinden değiştirebilirsiniz.") };
  const a = d.nodes.find((n) => n.id === from);
  const b = d.nodes.find((n) => n.id === to);
  if (!a || !b) return { ok: false, reason: t("Bağlantının ucu bulunamadı.") };
  if (b.kind === "client") return { ok: false, reason: t("İstemciye bağlantı çizilmez: istemci isteği başlatır, yanıt aynı bağlantıdan döner. Sunucu itmesi için önce bir gerçek zamanlı ağ geçidi / bildirim servisi ekleyin.") };
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Tasarım denetimi: "bunu yapmayın" uyarıları ve nedenleri             */
/* ------------------------------------------------------------------ */

export type Lint = { level: "error" | "warn" | "info"; message: string; nodes: string[] };

const DATA_KINDS: SdKind[] = ["sql", "nosql", "cache", "search", "object"];

export function lintDesign(d: SdDraft, tools: Record<string, SdTool>, t: T = tTr): Lint[] {
  const kindName = (k: SdKind) => t(kindMeta[k].label);
  // Tür adı yalnız Türkçe cümlenin ortasında küçültülür; İngilizce karşılık kısaltmaları (API, CDN) korur.
  const probe = m("Yük dengeleyici");
  const inSentence = (k: SdKind) => (t(probe) === probe ? lower(kindMeta[k].label, "tr") : kindName(k));
  const out: Lint[] = [];
  const byId = new Map(d.nodes.map((n) => [n.id, n]));

  for (const n of d.nodes) {
    for (const id of n.tools) {
      const tool = tools[id];
      if (!tool) out.push({ level: "error", message: t('{label}: "{tool}" katalogda yok.', { label: n.label, tool: id }), nodes: [n.id] });
      else if (!tool.kinds.includes(n.kind))
        out.push({ level: "error", message: t("{label}: {tool} bir {kind} olarak kullanılamaz (yalnız {kinds}).", { label: n.label, tool: tool.name, kind: inSentence(n.kind), kinds: tool.kinds.map(kindName).join(", ") }), nodes: [n.id] });
    }
  }

  for (const e of d.edges) {
    const a = byId.get(e.from);
    const b = byId.get(e.to);
    if (!a || !b) {
      out.push({ level: "error", message: t("Bağlantı bilinmeyen bileşene gidiyor ({from} → {to}).", { from: e.from, to: e.to }), nodes: [] });
      continue;
    }
    if (a.kind === "client" && DATA_KINDS.includes(b.kind) && b.kind !== "object")
      out.push({ level: "error", message: t("{from} → {to}: İstemci veri katmanına doğrudan bağlanmamalı. Kimlik bilgileri istemcide kalır ve yetki denetimi atlanır; arada bir uygulama servisi olmalı.", { from: a.label, to: b.label }), nodes: [a.id, b.id] });
    if (a.kind === "client" && b.kind === "object" && e.kind !== "data")
      out.push({ level: "warn", message: t("{from} → {to}: İstemcinin nesne deposuna erişimi yalnız imzalı, süreli URL ile (valet key) ve veri aktarımı olarak yapılmalı.", { from: a.label, to: b.label }), nodes: [a.id, b.id] });
    if (e.kind === "replication" && a.kind !== b.kind && !(["sql", "nosql"].includes(a.kind) && ["sql", "nosql"].includes(b.kind)) && !(["queue", "stream"].includes(a.kind) && ["queue", "stream"].includes(b.kind)))
      out.push({ level: "warn", message: t('{from} → {to}: Replikasyon aynı türden depolar arasında olur ({fromKind} ≠ {toKind}). Veri taşınıyorsa "Veri aktarımı" seçin.', { from: a.label, to: b.label, fromKind: kindName(a.kind), toKind: kindName(b.kind) }), nodes: [a.id, b.id] });
    if (e.kind === "async" && !["queue", "stream"].includes(a.kind) && !["queue", "stream"].includes(b.kind))
      out.push({ level: "info", message: t("{from} → {to}: Asenkron mesaj arada bir kuyruk/akış olmadan çizilmiş. Mesajlar nerede bekleyecek? Aracı yoksa servis düşünce mesaj kaybolur.", { from: a.label, to: b.label }), nodes: [a.id, b.id] });
  }

  for (const n of d.nodes) {
    const outE = d.edges.filter((e) => e.from === n.id);
    const inE = d.edges.filter((e) => e.to === n.id);
    if (!outE.length && !inE.length) out.push({ level: "info", message: t("{label} hiçbir bileşene bağlı değil.", { label: n.label }), nodes: [n.id] });
    const flowsIn = inE.filter((e) => e.kind !== "manage" && e.kind !== "replication");
    const flowsOut = outE.filter((e) => e.kind !== "manage" && e.kind !== "replication");
    if ((n.kind === "queue" || n.kind === "stream") && flowsIn.length && !flowsOut.length)
      out.push({ level: "warn", message: t("{label}: Mesaj bırakan var ama tüketen yok. Kuyruk sınırsız büyür; bir işçi ya da tüketici bağlayın.", { label: n.label }), nodes: [n.id] });
    if (n.kind === "lb" && (n.replicas ?? 1) < 2 && !d.nodes.some((x) => x.id !== n.id && x.kind === "lb"))
      out.push({ level: "info", message: t("{label}: Tek yük dengeleyici tek arıza noktasıdır. Yönetilen bir servis (ör. AWS ALB) değilse ikinci bir örnek ve paylaşılan sanal IP düşünün.", { label: n.label }), nodes: [n.id] });
    if ((n.kind === "sql" || n.kind === "nosql") && (n.replicas ?? 1) < 2 && !d.edges.some((e) => e.kind === "replication" && (e.from === n.id || e.to === n.id)) && !n.tools.some((id) => id === "dynamodb"))
      out.push({ level: "info", message: t("{label}: Tek kopya. Bu sunucu düşerse veri erişilemez; replikasyon veya yedek düşünün.", { label: n.label }), nodes: [n.id] });
    // İmzalı URL ile doğrudan yükleme (valet key) bilinçli bir desendir; nesne deposuna veri aktarımı uyarı vermez.
    const valetKey = n.kind === "object" && inE.every((e) => e.kind === "data");
    if (DATA_KINDS.includes(n.kind) && inE.length && !valetKey && inE.every((e) => byId.get(e.from)?.kind === "client"))
      out.push({ level: "warn", message: t("{label}: Yalnız istemciden erişiliyor; arada uygulama katmanı yok.", { label: n.label }), nodes: [n.id] });
  }
  const order = { error: 0, warn: 1, info: 2 };
  return out.sort((x, y) => order[x.level] - order[y.level]);
}

/* ------------------------------------------------------------------ */
/* Dışa aktarma                                                         */
/* ------------------------------------------------------------------ */

export function toMermaid(d: SdDraft, tools: Record<string, SdTool>, t: T = tTr): string {
  const safe = (s: string) => s.replace(/"/g, "'");
  const lines = ["flowchart LR", `  ${t("%% {title} — ArchOptima sistem tasarımı", { title: safe(d.title) })}`];
  for (const n of d.nodes) {
    const names = n.tools.map((id) => tools[id]?.name ?? id).join(", ");
    const text = safe(n.label) + (names ? `<br/><small>${safe(names)}</small>` : "");
    const shape = ["sql", "nosql", "search"].includes(n.kind) ? [`[(`, `)]`] : ["queue", "stream"].includes(n.kind) ? [`[/`, `/]`] : n.kind === "client" ? [`([`, `])`] : [`[`, `]`];
    lines.push(`  ${n.id.replace(/-/g, "_")}${shape[0]}"${text}"${shape[1]}`);
  }
  for (const e of d.edges) {
    const arrow = edgeMeta[e.kind].dashed ? "-.->" : "-->";
    const l = e.label ? `|${safe(e.label)}|` : "";
    lines.push(`  ${e.from.replace(/-/g, "_")} ${arrow}${l} ${e.to.replace(/-/g, "_")}`);
  }
  return lines.join("\n");
}
