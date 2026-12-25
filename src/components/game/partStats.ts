import type { T } from "@/i18n/core";
import { SPECS, type ComponentKind } from "@/lib/game/components";
import { cacheHitOf, edgeHitOf, type Mods, type NodeLoad } from "@/lib/game/simulation";
import { shopStats } from "./HoverCard";
import { heatLabel, toneOf, type StatusTone } from "./shared";

/* Parça panelinin metinleri. Değerler SPECS'ten okunur: yeni bir araç eklenince burası değişmez. */

/** Tek kapasiteli parçanın birimi, katalogdaki değerden: "220 istek/sn · +8 ms" → "istek/sn". Değerlerinde kapasitesi yazmayan parçada boş. */
const unitOf = (kind: ComponentKind, t: T) => (SPECS[kind].capacity === undefined ? undefined : t(SPECS[kind].stats).match(/(?:^| · )\d+ ([^·]+?)(?= ·|$)/)?.[1]);

/** Kapasite satırı, kartların eklediği kapasite ve isabetle. Kapasitesi olmayan parçada (zamanlanmış iş, ayar, yedek) ne yaptığını söyler. */
export function capacityText(kind: ComponentKind, mods: Mods, t: T): string {
  const s = SPECS[kind];
  if (s.readCapacity !== undefined && s.writeCapacity !== undefined) return `${t("Kapasite")}: ${t("{read} okuma + {write} yazma /sn", { read: s.readCapacity + mods.dbRead, write: s.writeCapacity + mods.dbWrite })}`;
  if (s.capacity === undefined) return `${t("Kısaca")}: ${shopStats(kind, mods.cacheHit, t).join(" · ")}`;
  const n = s.capacity + (s.role === "app" ? mods.appBonus : s.role === "lb" ? mods.lbBonus : 0);
  const pct = Math.round((s.role === "cache" ? cacheHitOf(kind, mods) : s.role === "edge" ? edgeHitOf(kind, mods) : 0) * 100);
  return `${t("Kapasite")}: ${n} ${unitOf(kind, t) ?? t("istek/sn")}${pct ? ` · ${t(s.role === "edge" ? "%{pct} okuma isabeti" : "%{pct} isabet", { pct })}` : ""}`;
}

/** Parçanın dolacak bir sınırı var mı? Zamanlanmış iş, ayar ve yedek gibi parçalarda yok; onlarda yüzde değil "çalışıyor" yazar. */
export const hasLimit = (load: NodeLoad) => [load.load, load.util, load.capacity].every(Number.isFinite);

/** Tahtadaki parçanın durumu: yük, doluluk ve rengi. `full` yoksa parçanın dolacak bir sınırı da yok (istemci, zamanlanmış iş). */
export function loadState(kind: ComponentKind, load: NodeLoad, t: T): { load?: string; state?: string; tone?: StatusTone; full?: number } {
  const text = `${load.load} ${unitOf(kind, t) ?? load.unit}`;
  if (kind === "client") return { load: text };
  if (load.down) return { state: t("ARIZA · trafik yok"), tone: "bad" };
  if (!hasLimit(load)) return { state: t("çalışıyor"), tone: "ok" };
  return { load: text, state: `${t("%{n}", { n: Math.round(load.util * 100) })} (${heatLabel(load.util, t)})`, tone: toneOf(load.util), full: load.util };
}
