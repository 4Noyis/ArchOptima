"use client";

import { useT } from "@/i18n/context";
import type { T } from "@/i18n/core";
import type { LevelDef } from "@/lib/game/levels/types";
import { starCount, type StarRow } from "./progress";
import styles from "./game.module.css";

/** Bölümün üç hedefi, yıldız sırasıyla. */
export const goalsOf = (level: LevelDef, t: T) => [t("Bütün dalgaları geç"), t("En çok ${n} harca", { n: level.stars.spent }), t(level.stars.third.text)];

export function Star({ on, size = 16 }: { on: boolean; size?: number }) {
  return (
    <svg className={on ? styles.starOn : styles.star} viewBox="0 0 20 20" width={size} height={size} aria-hidden focusable="false">
      <path d="M10 1.8l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z" />
    </svg>
  );
}

/** Yan yana üç yıldız: bölüm sonunda başlığın yanında. */
export function StarRating({ row }: { row: StarRow }) {
  const t = useT();
  return (
    <span className={styles.starRow} role="img" aria-label={t("{n}/3 yıldız", { n: starCount(row) })}>
      {row.map((on, i) => (
        <Star key={i} on={on} size={24} />
      ))}
    </span>
  );
}

/** Hedef listesi. `earned` verilirse kazanılan yıldızlar dolu görünür, `spent` verilirse harcama hedefin yanında yazar. */
export function Goals({ level, earned, spent, className = "" }: { level: LevelDef; earned?: StarRow; spent?: number; className?: string }) {
  const t = useT();
  const over = spent !== undefined && spent > level.stars.spent;
  return (
    <ol className={`${styles.goals} ${className}`} aria-label={earned ? t("Hedefler, {n}/3 yıldız", { n: starCount(earned) }) : t("Hedefler")}>
      {goalsOf(level, t).map((goal, i) => (
        <li key={i} className={earned?.[i] ? styles.goalDone : ""}>
          <Star on={!!earned?.[i]} />
          <span>
            {goal}
            {i === 1 && spent !== undefined && <b className={over ? styles.bad : ""}> {over ? t("(${n}, aşıldı)", { n: spent }) : t("(şu an ${n})", { n: spent })}</b>}
            {earned && <span className={styles.srOnly}> {earned[i] ? t("kazanıldı") : t("kazanılmadı")}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}
