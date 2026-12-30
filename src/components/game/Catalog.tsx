"use client";

import { ToolLogo } from "@/components/ToolLogo";
import { useT } from "@/i18n/context";
import { SHOP_GROUPS, SPECS, type ComponentKind } from "@/lib/game/components";
import { affordable, scenarioOf, type Run } from "@/lib/game/run";
import { catalogOf } from "@/lib/game/scenario";
import { shopStats, shopSummary, type Rect } from "./HoverCard";
import { IsoIcon } from "./IsoIcon";
import { gameLogo } from "./shared";
import styles from "./game.module.css";

/** Tahtanın altındaki açılır kapanır katalog; yalnız bu bölümde satılanlar: logo, ad ve fiyat. Ayrıntı üzerine gelince ya da odaklanınca görünür. */
export default function Catalog({ run, hit, open, onToggle, onGrab, onPick, onHover }: { run: Run; hit: number; open: boolean; onToggle: () => void; onGrab: (kind: ComponentKind, e: PointerEvent) => void; onPick: (kind: ComponentKind) => void; onHover: (h: { kind: ComponentKind; rect: Rect } | null) => void }) {
  const t = useT();
  const sold = catalogOf(scenarioOf(run));
  const groups = SHOP_GROUPS.map((g) => ({ ...g, kinds: g.kinds.filter((k) => sold.includes(k)) })).filter((g) => g.kinds.length);
  return (
    <section className={styles.catalog} data-tour="catalog" aria-labelledby="catalog-title">
      <h2 id="catalog-title" className={styles.drawerTab}>
        <button type="button" aria-expanded={open} aria-controls="catalog-shop" onClick={onToggle}>
          {t("Katalog")} <span aria-hidden>{open ? "▾" : "▴"}</span>
        </button>
      </h2>
      <div id="catalog-shop" className={styles.shop} hidden={!open}>
        {groups.map((g) => (
          <ul key={g.title} aria-label={t(g.title)}>
            {g.kinds.map((kind) => {
              const s = SPECS[kind];
              const ok = affordable(run, kind, t);
              const disabled = !ok.ok || run.phase !== "build";
              return (
                <li key={kind}>
                  <button
                    type="button"
                    className={`${styles.item} ${disabled ? styles.itemOff : ""}`}
                    aria-disabled={disabled}
                    aria-label={`${t(s.name)}, $${s.cost}`}
                    aria-describedby={`why-${kind}`}
                    onPointerDown={(e) => e.button === 0 && onGrab(kind, e.nativeEvent)}
                    onClick={() => onPick(kind)}
                    onPointerEnter={(e) => onHover({ kind, rect: e.currentTarget.getBoundingClientRect() })}
                    onPointerLeave={() => onHover(null)}
                    onFocus={(e) => e.currentTarget.matches(":focus-visible") && onHover({ kind, rect: e.currentTarget.getBoundingClientRect() })}
                    onBlur={() => onHover(null)}
                  >
                    <span className={styles.nodeArt}>
                      <IsoIcon kind={kind} />
                      <span className={styles.logoChip}>
                        <ToolLogo logo={gameLogo(kind, t)} size={13} />
                      </span>
                    </span>
                    <b>{t(s.short)}</b>
                    <span className={styles.itemPrice}>${s.cost}</span>
                  </button>
                  <span id={`why-${kind}`} className={styles.srOnly}>
                    {shopStats(kind, hit, t).join(", ")}. {shopSummary(kind, hit, t)} {ok.ok ? t("Satın alınabilir") : t("{amount} eksik", { amount: `$${s.cost - run.budget}` })}
                  </span>
                </li>
              );
            })}
          </ul>
        ))}
      </div>
    </section>
  );
}
