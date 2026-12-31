"use client";

import { useT } from "@/i18n/context";
import { mAll } from "@/i18n/core";
import type { Damage, LevelDef } from "@/lib/game/levels/types";
import { mat } from "@/lib/theme";
import { TONE_COLOR } from "./shared";
import styles from "./game.module.css";

/** Tutmayan kuralın verdiği zarar: her türün kendi biçimi ve kelimesi var, renk tek başına kalmaz. */
export const DAMAGE_WORD: Record<Damage, string> = mAll<Record<Damage, string>>({
  lost: "kayıp##hasar",
  duplicate: "çift##hasar",
  wrong: "yanlış##hasar",
  late: "geç kalan##hasar",
  unsafe: "güvensiz##hasar",
  down: "kesinti##hasar",
});

/** kayıp: kesik çerçeve · çift: iki kare · yanlış: baklavada ≠ · geç: saat · güvensiz: açık kilit · kesinti: kopuk çizgi */
export function DamageIcon({ kind, size = 14 }: { kind: Damage; size?: number }) {
  const c = TONE_COLOR.bad;
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} style={{ flex: "none" }} fill="none" stroke={c} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false">
      {kind === "lost" && <path d="M1.5 5V1.5H5M11 1.5h3.5V5M14.5 11v3.5H11M5 14.5H1.5V11M5.5 5.5l5 5M10.5 5.5l-5 5" />}
      {kind === "duplicate" && (
        <>
          <path d="M1.2 1.2h9v9h-9z" />
          <path d="M5.8 5.8h9v9h-9z" fill={c} stroke={mat.foam} strokeWidth={1.2} />
        </>
      )}
      {kind === "wrong" && (
        <>
          <path d="M8 .8L15.2 8 8 15.2.8 8z" fill={c} strokeWidth={1.2} />
          <path d="M5.4 6.7h5.2M5.4 9.5h5.2M9.4 4.8L6.6 11.4" stroke={mat.foam} strokeWidth={1.4} />
        </>
      )}
      {kind === "late" && (
        <>
          <circle cx={8} cy={8} r={7} />
          <path d="M8 4v4.2l3 1.8" />
        </>
      )}
      {kind === "unsafe" && (
        <>
          <path d="M2.5 7.5h11v7h-11z" fill={c} />
          <path d="M5 7.5V4.4a3 3 0 0 1 5.8-1" />
        </>
      )}
      {kind === "down" && <path d="M1 8h4M11 8h4M6 3.5L5 1.5M10 3.5l1-2M6 12.5l-1 2M10 12.5l1 2" strokeWidth={2.2} />}
    </svg>
  );
}

/** Tutmayan kurallar, düz cümlelerle: kurarken `hint`, dalga kaybedilince `why`. */
export function BrokenRules({ level, broken, text, label }: { level: LevelDef; broken: readonly number[]; text: "hint" | "why"; label: string }) {
  const t = useT();
  if (!broken.length) return null;
  return (
    <ul className={styles.rules} aria-label={label}>
      {broken.map((i) => (
        <li key={i}>
          <DamageIcon kind={level.rules[i].damage} size={16} />
          <span>
            <b>{t(DAMAGE_WORD[level.rules[i].damage])}</b> {t(level.rules[i][text])}
          </span>
        </li>
      ))}
    </ul>
  );
}
