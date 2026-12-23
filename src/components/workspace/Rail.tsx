"use client";

import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { useT } from "@/i18n/context";
import { m, mAll } from "@/i18n/core";

export type SectionId = "profile" | "recs" | "design" | "pipeline" | "selection" | "legend";

const ICON: Record<SectionId, ReactNode> = {
  // Profil: ayar sürgüleri
  profile: (
    <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4" />
  ),
  // Öneriler: üst üste kartlar
  recs: (
    <>
      <rect x="4" y="9" width="16" height="11" rx="2" />
      <path d="M7 6h10M9 3h6" />
    </>
  ),
  // Tasarım: katmanlı sunucu yığını
  design: (
    <>
      <rect x="4" y="4" width="16" height="5" rx="1.5" />
      <rect x="4" y="11" width="16" height="5" rx="1.5" />
      <path d="M7 6.5h.01M7 13.5h.01M12 16v4M8 20h8" />
    </>
  ),
  // Hat: bağlı düğümler
  pipeline: (
    <>
      <circle cx="5" cy="6" r="2" />
      <circle cx="12" cy="12" r="2" />
      <circle cx="19" cy="18" r="2" />
      <path d="M7 6h3a2 2 0 0 1 2 2v2M14 12h3a2 2 0 0 1 2 2v2" />
    </>
  ),
  // Seçim: imleç + çerçeve
  selection: (
    <>
      <path d="M4 4h4M4 4v4M20 4h-4M20 4v4M4 20h4M4 20v-4" />
      <path d="M11 11l8 3-3.5 1.5L14 19z" />
    </>
  ),
  // Gösterim: lejant
  legend: (
    <>
      <path d="M4 7h3M4 12h3M4 17h3" />
      <path d="M10 7h10M10 12h10M10 17h6" />
    </>
  ),
};

export const SECTION_LABEL: Record<SectionId, string> = mAll({
  profile: m("Profil"),
  recs: m("Öneriler"),
  design: m("Tasarım"),
  pipeline: m("Hat"),
  selection: m("Seçim"),
  legend: m("Gösterim"),
});

const ORDER: SectionId[] = ["profile", "recs", "design", "pipeline", "selection", "legend"];

/**
 * Dikey araç şeridi (dar ekranda yatay). Etkin bölüm dolu kil zeminle belirgindir;
 * etkin bölüme yeniden basmak paneli kapatır / açar. Ok tuşlarıyla gezilir.
 */
export function Rail({
  active,
  open,
  onChange,
  badges,
  disabled,
}: {
  active: SectionId;
  open: boolean;
  onChange: (id: SectionId) => void;
  badges?: Partial<Record<SectionId, string | number>>;
  disabled?: Partial<Record<SectionId, string>>;
}) {
  const t = useT();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent, i: number) => {
    const next =
      e.key === "ArrowDown" || e.key === "ArrowRight"
        ? (i + 1) % ORDER.length
        : e.key === "ArrowUp" || e.key === "ArrowLeft"
          ? (i - 1 + ORDER.length) % ORDER.length
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? ORDER.length - 1
              : -1;
    if (next < 0) return;
    e.preventDefault();
    refs.current[next]?.focus();
  };
  return (
    <nav
      aria-label={t("Çalışma alanı bölümleri")}
      className="sticky top-14 z-20 shrink-0 border-b border-line bg-panel/95 backdrop-blur lg:static lg:h-full lg:w-[76px] lg:border-b-0 lg:border-r"
    >
      <div role="tablist" aria-orientation="vertical" className="flex gap-1 overflow-x-auto p-1.5 lg:flex-col lg:overflow-visible">
        {ORDER.map((id, i) => {
          const on = active === id && open;
          const why = disabled?.[id];
          return (
            <button
              key={id}
              ref={(el) => void (refs.current[i] = el)}
              role="tab"
              id={`ws-tab-${id}`}
              aria-selected={active === id}
              aria-controls="ws-panel"
              aria-expanded={active === id ? open : undefined}
              aria-disabled={!!why || undefined}
              title={why ?? (on ? t("{label} panelini kapat", { label: t(SECTION_LABEL[id]) }) : t(SECTION_LABEL[id]))}
              tabIndex={active === id ? 0 : -1}
              onKeyDown={(e) => onKey(e, i)}
              onClick={() => !why && onChange(id)}
              className={`relative flex min-w-[64px] flex-col items-center gap-1 rounded-lg px-1.5 py-2 text-[10.5px] font-medium transition focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent ${
                on
                  ? "bg-accent-deep text-white shadow-paper"
                  : active === id
                    ? "bg-accent/15 text-accent-deep ring-1 ring-accent/40"
                    : why
                      ? "cursor-not-allowed text-muted/60"
                      : "text-muted hover:bg-panel-2 hover:text-text"
              }`}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                {ICON[id]}
              </svg>
              {/* Şerit dar: uzun İngilizce karşılığın kısası kullanılır, ipucunda tam adı var. */}
              {id === "recs" ? t("Öneriler##şerit") : t(SECTION_LABEL[id])}
              {badges?.[id] !== undefined && (
                <span
                  className={`absolute right-1 top-1 rounded-full px-1 font-mono text-[9px] leading-tight ${
                    on ? "bg-white/25 text-white" : "bg-accent/15 text-accent-deep"
                  }`}
                >
                  {badges[id]}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
