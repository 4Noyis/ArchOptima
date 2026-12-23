"use client";

import { RefChip } from "@/components/results/RefChip";
import { useT } from "@/i18n/context";
import { tTr, type T } from "@/i18n/core";
import type { CompatIssue, OptionVerdict } from "@/lib/engine/compat";

export type OptionUi = {
  blocked: boolean;
  flag?: "error" | "warning";
  /** Kısa etiket (seçeneğin yanında). */
  short?: string;
  /** Tam açıklama (ekran okuyucu ve ipucu). */
  long?: string;
  issues: CompatIssue[];
};

/** Bir form seçeneğinin uyumluluk durumu. Seçili seçenek asla kapatılmaz (kaldırılabilmeli). */
export function optionUi(v: OptionVerdict | undefined, checked: boolean, t: T = tTr): OptionUi {
  if (!v) return { blocked: false, issues: [] };
  const describe = (list: CompatIssue[]) => list.map((i) => `${i.title}. ${i.why}`).join(" ");
  if (!checked && v.blocks.length)
    return { blocked: true, flag: "error", short: t("seçilemez"), long: t("Seçilemez: {details}", { details: describe(v.blocks) }), issues: v.blocks };
  const errs = v.involved.filter((i) => i.severity === "error");
  if (checked && errs.length) return { blocked: false, flag: "error", short: t("uyumsuz"), long: t("Uyumsuz: {details}", { details: describe(errs) }), issues: errs };
  const warns = checked ? v.involved.filter((i) => i.severity === "warning") : v.warns;
  if (warns.length) return { blocked: false, flag: "warning", short: t("doğrula"), long: t("Doğrulama gerekli: {details}", { details: describe(warns) }), issues: warns };
  return { blocked: false, issues: [] };
}

/** Seçeneğin yanında küçük işaret + ekran okuyucu için gizli açıklama (aria-describedby hedefi). */
export function OptionMark({ id, ui }: { id: string; ui: OptionUi }) {
  if (!ui.flag) return null;
  const err = ui.flag === "error";
  return (
    <>
      <span
        aria-hidden
        title={ui.long}
        className={`rounded px-1 text-[9.5px] font-semibold uppercase leading-4 ${
          err ? "bg-[#b23a2a]/12 text-[#8f2c20]" : "bg-gate/15 text-gate"
        }`}
      >
        {err ? "✕" : "⚠"} {ui.short}
      </span>
      <span id={id} className="sr-only">
        {ui.long}
      </span>
    </>
  );
}

/** Mevcut uyumsuzluklar: başlık, neden, düzeltme ve kaynaklar. */
export function IssueList({ issues, compact }: { issues: CompatIssue[]; compact?: boolean }) {
  const t = useT();
  if (!issues.length) return null;
  const errors = issues.filter((i) => i.severity === "error").length;
  return (
    <section
      aria-live="polite"
      aria-label={t("Uyumluluk denetimi")}
      className={`rounded-lg p-2.5 text-[11.5px] ring-1 ${errors ? "bg-[#b23a2a]/6 ring-[#b23a2a]/30" : "bg-gate/8 ring-gate/30"}`}
    >
      <h4 className={`mb-1.5 text-[11px] font-semibold ${errors ? "text-[#8f2c20]" : "text-gate"}`}>
        {errors ? `✕ ${t("{n} uyumsuz seçim", { n: errors })}` : ""}
        {errors && issues.length > errors ? " · " : ""}
        {issues.length > errors ? `⚠ ${t("{n} doğrulama gerekli", { n: issues.length - errors })}` : ""}
      </h4>
      <ul className="space-y-2.5">
        {issues.map((i) => (
          <li key={i.id} className="leading-snug">
            <p className={`font-semibold ${i.severity === "error" ? "text-[#8f2c20]" : "text-gate"}`}>
              {i.severity === "error" ? "✕" : "⚠"} {i.title}
            </p>
            <p className="mt-0.5 text-text/90">{i.why}</p>
            {!compact && i.fix && (
              <p className="mt-0.5 text-muted">
                <b className="font-semibold text-text">{t("Ne yapılabilir:")}</b> {i.fix}
              </p>
            )}
            {!compact && (
              <div className="mt-1 flex flex-wrap items-center gap-1">
                {i.refs.map((r) => (
                  <RefChip key={r.resource} r={r} />
                ))}
                {!i.refs.length && i.source !== "question" && <span className="text-[10px] text-muted">{t("kaynak eklenmedi")}</span>}
                <details className="text-[10px] text-muted">
                  <summary className="cursor-pointer">{t("kural")}</summary>
                  <code className="font-mono">{i.rule}</code>
                </details>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
