"use client";

import { useId } from "react";
import { useT } from "@/i18n/context";
import { SPECS } from "@/lib/game/components";
import { dialParts } from "@/lib/game/levels/dial";
import type { Dial } from "@/lib/game/levels/types";
import type { WaveResult } from "@/lib/game/simulation";
import { StatusIcon } from "./StatusIcon";
import { toneOf } from "./shared";
import styles from "./game.module.css";

/** Ayarın kendisi: seçili parçanın panelinde üç seçenekli radyo grubu. Yalnız kurulumda değişir. */
export function DialSetting({ dial, value, editable, forecast, onChange }: { dial: Dial; value: string; editable: boolean; forecast: WaveResult | null; onChange: (option: string) => void }) {
  const t = useT();
  const id = useId();
  const broken = !!forecast?.broken?.length;
  return (
    <fieldset data-dial role="radiogroup" className={styles.dial} aria-labelledby={`${id}-title`} disabled={!editable}>
      <legend id={`${id}-title`}>{t(dial.title)}</legend>
      {dial.options.map((o) => (
        <label key={o.id}>
          {/* Tarayıcı yalnız küçük düğmeyi görünür tutar; dar ekranda seçeneğin metni panelin altında kalırdı. */}
          <input type="radio" name={id} value={o.id} checked={o.id === value} onChange={() => onChange(o.id)} onFocus={(e) => e.currentTarget.closest("label")?.scrollIntoView({ block: "nearest" })} aria-describedby={`${id}-${o.id}`} />
          <span>
            <b>{t(o.label)}</b>
            <small id={`${id}-${o.id}`}>{t(o.effect)}</small>
          </span>
        </label>
      ))}
      {editable && forecast && (
        <p className={styles.statusLine} role="status">
          <StatusIcon tone={!forecast.survived ? "bad" : forecast.close ? "close" : toneOf(forecast.bottleneck.util)} />
          {broken ? t("Tahmin: bir kural tutmuyor") : t(forecast.close ? "Tahmin kıl payı: {ms} ms, en yoğun %{pct}" : "Tahmin: {ms} ms, en yoğun %{pct}", { ms: forecast.latencyMs, pct: Math.round(forecast.bottleneck.util * 100) })}
        </p>
      )}
    </fieldset>
  );
}

/** Dalga çubuğundaki kısa hali: ayarı ve seçili değeri gösterir, parçaya götürür. Parça yoksa hangisinin gerektiğini söyler. */
export function DialHint({ dial, value, placed, editable, onOpen }: { dial: Dial; value: string; placed: boolean; editable: boolean; onOpen: () => void }) {
  const t = useT();
  return (
    <p className={styles.dialHint}>
      <svg viewBox="0 0 16 16" width={16} height={16} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden focusable="false">
        <path d="M1.5 5h6M12.5 5h2M1.5 11h2M8.5 11h6" />
        <circle cx={10} cy={5} r={2.3} />
        <circle cx={6} cy={11} r={2.3} />
      </svg>
      <span>
        {t(dial.title)}: {placed ? <b>{t(dial.options.find((o) => o.id === value)!.label)}</b> : t("önce {name} gerekir", { name: dialParts(dial).map((k) => t(SPECS[k].name)).join(t(" ya da ")) })}{" "}
        {placed && editable && (
          <button type="button" className={styles.backLink} onClick={onOpen}>
            {t("değiştir")}
          </button>
        )}
      </span>
    </p>
  );
}
