import type { T } from "@/i18n/core";
import type { Board } from "@/lib/game/board";
import { roleOf, SPECS, unitOf, type ComponentKind } from "@/lib/game/components";
import { cacheHitOf, edgeHitOf, type Mods, type NodeLoad, type WaveResult } from "@/lib/game/simulation";
import { hasLimit, shopStats } from "./HoverCard";
import { heatLabel, toneOf, type StatusTone } from "./shared";

export { hasLimit };

/* Parça panelinin metinleri. Değerler SPECS'ten okunur: yeni bir araç eklenince burası değişmez. */

/**
 * Kapasite satırı, kartların eklediği kapasiteyle. Kapasitesi olmayan parçada (zamanlanmış iş, ayar, yedek) ne yaptığını söyler.
 * `share`: önbelleğin ve CDN'in yanıtladığı pay da yazılsın mı? Yalnız klasik bölümde ve dalganın sonucu yokken: sonuç varsa payı motorun notu söyler,
 * kendi yük modeli olan bölümde ise ayar, kart ve dalga belirler (bak: passedText).
 */
export function capacityText(kind: ComponentKind, mods: Mods, t: T, share = true): string {
  const s = SPECS[kind];
  if (s.readCapacity !== undefined && s.writeCapacity !== undefined) return `${t("Kapasite")}: ${t("{read} okuma + {write} yazma /sn", { read: s.readCapacity + mods.dbRead, write: s.writeCapacity + mods.dbWrite })}`;
  if (s.capacity === undefined) return `${t("Kısaca")}: ${shopStats(kind, mods.cacheHit, t).join(" · ")}`;
  const n = s.capacity + (s.role === "app" ? mods.appBonus : s.role === "lb" ? mods.lbBonus : 0);
  const pct = share ? Math.round((s.role === "cache" ? cacheHitOf(kind, mods) : s.role === "edge" ? edgeHitOf(kind, mods) : 0) * 100) : 0;
  return `${t("Kapasite")}: ${n} ${unitOf(kind, t) || t(s.role === "cache" ? "işlem/sn" : "istek/sn")}${pct ? ` · ${t(s.role === "edge" ? "%{pct} okuma isabeti" : "%{pct} isabet", { pct })}` : ""}`;
}

/** CDN'in ya da Varnish'in arkasına geçen: sonuçtaki sunucu yüklerinin toplamı. Ayarın ve kartların etkisi bu sayıda görünür. */
export function passedText(kind: ComponentKind, board: Board, result: WaveResult | null, t: T): string | null {
  if (roleOf(kind) !== "edge" || !result) return null;
  const servers = board.nodes.filter((n) => roleOf(n.kind) === "app").flatMap((n) => result.loads[n.id] ?? []).filter((l) => !l.down);
  if (!servers.length) return null;
  return t("Sunuculara inen: {n} istek/sn", { n: Math.round(servers.reduce((sum, l) => sum + l.load, 0) * 10) / 10 });
}

/** Tahtadaki parçanın durumu: yük, doluluk ve rengi. `full` yoksa parçanın dolacak bir sınırı da yok (istemci, zamanlanmış iş). */
export function loadState(kind: ComponentKind, load: NodeLoad, t: T): { load?: string; state?: string; tone?: StatusTone; full?: number } {
  const text = `${load.load} ${unitOf(kind, t) || load.unit}`;
  if (kind === "client") return { load: text };
  if (load.down) return { state: t("ARIZA · trafik yok"), tone: "bad" };
  if (!hasLimit(load)) return { state: t("çalışıyor"), tone: "ok" };
  return { load: text, state: `${t("%{n}", { n: Math.round(load.util * 100) })} (${heatLabel(load.util, t)})`, tone: toneOf(load.util), full: load.util };
}
