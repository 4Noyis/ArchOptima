"use client";

import { ToolLogo } from "@/components/ToolLogo";
import { useT } from "@/i18n/context";
import type { T } from "@/i18n/core";
import { hasCapacity, SPECS, unitOf, type ComponentKind } from "@/lib/game/components";
import type { NodeLoad } from "@/lib/game/simulation";
import { IsoIcon } from "./IsoIcon";
import { wholeRate } from "./levelInfo";
import { StatusIcon, type Tone } from "./StatusIcon";
import { gameLogo, heatLabel, toneOf, type StatusTone } from "./shared";
import styles from "./game.module.css";

export type Rect = { left: number; top: number; width: number; height: number };

/** Bir kopya olan parçalar: sınırları, kopyası oldukları parçalarınkidir. */
const isCopy = (kind: ComponentKind) => SPECS[kind].role === "replica" || kind === "green-env" || kind === "region-b";

/** Katalog değerleri; önbelleğin isabeti bölüme göre değişir. Önbellek modeli olmayan bölümde (isabet 0) isabet yazılmaz. */
export function shopStats(kind: ComponentKind, hit: number, t: T): string[] {
  const s = SPECS[kind];
  if (s.role === "cache") return [...(hit > 0 ? [t("%{pct} okuma isabeti", { pct: Math.round(Math.max(0, hit + (s.hitDelta ?? 0)) * 100) })] : []), t("{n} işlem/sn", { n: s.capacity! })];
  return [...t(s.stats).split(" · "), ...(kind === "client" || hasCapacity(kind) || isCopy(kind) ? [] : [t("kapasite sınırı yok")])].filter(Boolean);
}
/** Redis özetindeki varsayılan isabet, bölümünkiyle değiştirilir (yüzde yazımı dile göre değişir). */
export const shopSummary = (kind: ComponentKind, hit: number, t: T) =>
  kind !== "redis"
    ? t(SPECS[kind].summary)
    : hit > 0
      ? t(SPECS.redis.summary).replace(t("%65"), t("%{n}", { n: Math.round(hit * 100) }))
      : t("Sunucuların ortak belleği: sayaçları, oturumları ve hazır sonuçları tutar. Kalıcı kayıtlar için uygun değildir.");

/** Parçanın dolacak bir sınırı var mı? Katalogdan değil yükten okunur: okuma replikasının sınırı, kopyası olduğu veritabanından gelir. */
export const hasLimit = (load: NodeLoad) => !load.off && [load.load, load.util, load.capacity].every(Number.isFinite);

/** Doluluğu yazılmayan parçanın durumu: ayarı kapalıysa çalıştığı söylenmez. */
export const idleState = (load: NodeLoad, t: T): { state: string; tone: StatusTone } => (load.off ? { state: t("kapalı"), tone: "off" } : { state: t("çalışıyor"), tone: "ok" });

/** Parçanın yükü ve birimi. İstemcinin hızı, dalga çubuğundaki gibi tam sayıdır. */
export const rateText = (kind: ComponentKind, load: NodeLoad, t: T) => t("{n} {unit}", { n: kind === "client" ? wholeRate(load.load) : load.load, unit: unitOf(kind, t) || load.unit });

/** Tahtadaki parçanın durumu: yük ve doluluk; dolacak sınırı olmayan parçada yalnız çalıştığı. */
export function loadText(kind: ComponentKind, load: NodeLoad, t: T): string {
  if (load.down) return t("ARIZA · trafik yok");
  if (!hasLimit(load)) return idleState(load, t).state;
  return `${rateText(kind, load, t)} · ${t("%{n}", { n: Math.round(load.util * 100) })} (${heatLabel(load.util, t)})`;
}

const WIDTH = 270;

/** Üzerine gelinen parçanın ayrıntısı: katalogda ve tahtada aynı kart. Fareyi engellemez. */
export function HoverCard({ kind, rect, hit, load, near, missing }: { kind: ComponentKind; rect: Rect; hit: number; load?: NodeLoad; /** Tahmin kıl payıysa parçaya ne olacağı (closeParts). */ near?: string; /** Almak için eksik para. */ missing?: number }) {
  const t = useT();
  const s = SPECS[kind];
  const above = rect.top > 250;
  const tone: Tone = load?.down ? "bad" : near ? "close" : load && !hasLimit(load) ? idleState(load, t).tone : toneOf(load?.util);
  const x = Math.max(10 + WIDTH / 2, Math.min(document.documentElement.clientWidth - 10 - WIDTH / 2, rect.left + rect.width / 2));
  return (
    <div role="tooltip" className={styles.tip} style={{ left: x, width: WIDTH, ...(above ? { bottom: window.innerHeight - rect.top + 10 } : { top: rect.top + rect.height + 10 }) }}>
      <p className={styles.tipHead}>
        <IsoIcon kind={kind} className={styles.tipArt} />
        <span>
          <b>{t(s.name)}</b>
          <small>
            {kind !== "client" && <ToolLogo logo={gameLogo(kind, t)} size={12} />} {t(s.roleLabel)}
          </small>
        </span>
        {s.cost > 0 && <span className={styles.price}>${s.cost}</span>}
      </p>
      {kind !== "client" && (
        <p className={styles.itemStats}>
          {shopStats(kind, hit, t).map((x) => (
            <span key={x}>{x}</span>
          ))}
        </p>
      )}
      <p>{shopSummary(kind, hit, t)}</p>
      {load && kind !== "client" && (
        <p className={`${styles.statusLine} ${styles[`is_${tone}`]}`}>
          <StatusIcon tone={tone} />
          {loadText(kind, load, t)}
          {near && ` · ${near}`}
        </p>
      )}
      {!!missing && missing > 0 && (
        <p className={`${styles.statusLine} ${styles.bad}`}>
          <StatusIcon tone="bad" />
          {t("{amount} eksik", { amount: `$${missing}` })}
        </p>
      )}
    </div>
  );
}
