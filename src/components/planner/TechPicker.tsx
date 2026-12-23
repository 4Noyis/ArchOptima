"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { RefChip } from "@/components/results/RefChip";
import { ToolLogo } from "@/components/ToolLogo";
import { fold } from "@/components/ui/fold";
import { GlassGroup, GlassOption } from "@/components/ui/GlassOption";
import { useCatalog, useT } from "@/i18n/context";
import type { T } from "@/i18n/core";
import { resolveRef } from "@/lib/engine/recommend";
import type { SuggestionResult, TechSuggestion } from "@/lib/engine/suggest";
import type { OptionVerdict } from "@/lib/engine/compat";
import { OptionMark, optionUi, type OptionUi } from "./Compat";
import { categoryLabels } from "@/lib/labels";
import { techCategories, type TechCategory, type Technology } from "@/lib/schema";

const groupByCategory = (technologies: Technology[]) => {
  const groups = new Map<TechCategory, Technology[]>();
  for (const tech of technologies) groups.set(tech.category, [...(groups.get(tech.category) ?? []), tech]);
  return groups;
};

const searchText = (tech: Technology, t: T) =>
  fold([tech.name, tech.id, t(categoryLabels[tech.category]), tech.description ?? "", ...tech.benefits].join(" "));

type Props = {
  selected: Set<string>;
  onToggle: (id: string) => void;
  suggestions: SuggestionResult;
  /** Uyumluluk kararları (`tech:<id>`). */
  verdicts: Map<string, OptionVerdict>;
};

export function TechPicker({ selected, onToggle, suggestions, verdicts }: Props) {
  const t = useT();
  const catalog = useCatalog();
  const byCategory = useMemo(() => groupByCategory(Object.values(catalog.technologies)), [catalog]);
  const [query, setQuery] = useState("");
  const [onlyStarred, setOnlyStarred] = useState(false);
  const [open, setOpen] = useState<Set<TechCategory>>(() => new Set(["language", "scm"]));
  const [hover, setHover] = useState<{ tech: Technology; rect: DOMRect } | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const q = fold(query.trim());
  const words = useMemo(() => q.split(/\s+/).filter(Boolean), [q]);
  const uiOf = (id: string) => optionUi(verdicts.get(`tech:${id}`), selected.has(id), t);
  // Seçilemeyecek bir araç ★ ile önerilmez.
  const starred = useMemo(
    () => new Map([...suggestions.byTech].filter(([id]) => !verdicts.get(`tech:${id}`)?.blocks.length)),
    [suggestions, verdicts],
  );

  const visible = useMemo(() => {
    const m = new Map<TechCategory, Technology[]>();
    for (const cat of techCategories) {
      const list = (byCategory.get(cat) ?? []).filter(
        (tech) => words.every((w) => searchText(tech, t).includes(w)) && (!onlyStarred || starred.has(tech.id)),
      );
      // Önerilenler kategorinin başına.
      list.sort((a, b) => Number(starred.has(b.id)) - Number(starred.has(a.id)));
      m.set(cat, list);
    }
    return m;
  }, [words, onlyStarred, starred, byCategory, t]);

  const filtering = q.length > 0 || onlyStarred;
  const totalMatches = [...visible.values()].reduce((n, l) => n + l.length, 0);

  const toggleOpen = (cat: TechCategory) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat);
      else next.add(cat);
      return next;
    });

  const showHover = (tech: Technology, el: HTMLElement) => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setHover({ tech, rect: el.getBoundingClientRect() });
  };
  const hideHover = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setHover(null), 160);
  };
  const keepHover = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
  };

  return (
    <div className="space-y-2">
      <div className="relative">
        <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted">⌕</span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("Araç ara… (ör. sonar, argo, imaj tarama)")}
          aria-label={t("Teknoloji ara")}
          className="w-full rounded-lg bg-ink py-2 pl-7 pr-3 text-sm ring-1 ring-line placeholder:text-muted/60 focus:outline-none focus:ring-accent"
        />
      </div>

      <SuggestionBanner suggestions={suggestions} onlyStarred={onlyStarred} setOnlyStarred={setOnlyStarred} />

      {filtering && totalMatches === 0 && <p className="py-2 text-center text-xs text-muted">{t("Eşleşen araç yok.")}</p>}

      <div className="divide-y divide-line overflow-hidden rounded-lg ring-1 ring-line">
        {techCategories.map((cat) => {
          const list = visible.get(cat) ?? [];
          if (filtering && list.length === 0) return null;
          const all = byCategory.get(cat) ?? [];
          const chosen = all.filter((tech) => selected.has(tech.id));
          const stars = all.filter((tech) => starred.has(tech.id) && !selected.has(tech.id)).length;
          const isOpen = filtering || open.has(cat);
          return (
            <div key={cat} className="bg-panel">
              <button
                type="button"
                onClick={() => toggleOpen(cat)}
                aria-expanded={isOpen}
                className="flex w-full items-center gap-2 px-3 py-2.5 text-left hover:bg-panel-2/60"
              >
                <span className={`text-[9px] text-muted transition-transform ${isOpen ? "rotate-90" : ""}`}>▶</span>
                <span className="text-sm font-semibold">{t(categoryLabels[cat])}</span>
                {chosen.length > 0 && (
                  <span className="rounded bg-accent/10 px-1.5 text-[10px] font-semibold text-accent-deep">{chosen.length}</span>
                )}
                <span className="ml-auto flex items-center gap-1.5">
                  {!isOpen &&
                    chosen.slice(0, 4).map((tech) => <ToolLogo key={tech.id} id={tech.id} size={12} />)}
                  {!isOpen && chosen.length > 4 && <span className="text-[10px] text-muted">+{chosen.length - 4}</span>}
                  {stars > 0 && (
                    <span className="rounded bg-gate/12 px-1.5 text-[10px] font-semibold text-gate" title={t("{n} önerilen araç", { n: stars })}>
                      ★ {stars}
                    </span>
                  )}
                </span>
              </button>
              {isOpen && (
                <div className="px-2 pb-2">
                  <GlassGroup label={t(categoryLabels[cat])}>
                  {list.map((tech, i) => (
                    <TechChip
                      key={tech.id}
                      tone={i}
                      tech={tech}
                      on={selected.has(tech.id)}
                      suggestion={starred.get(tech.id)}
                      ui={uiOf(tech.id)}
                      onToggle={onToggle}
                      onHover={showHover}
                      onLeave={hideHover}
                    />
                  ))}
                  </GlassGroup>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {hover && (
        <HoverCard
          tech={hover.tech}
          rect={hover.rect}
          suggestion={starred.get(hover.tech.id)}
          selected={selected.has(hover.tech.id)}
          ui={uiOf(hover.tech.id)}
          onEnter={keepHover}
          onLeave={hideHover}
        />
      )}
    </div>
  );
}

function SuggestionBanner({
  suggestions,
  onlyStarred,
  setOnlyStarred,
}: {
  suggestions: SuggestionResult;
  onlyStarred: boolean;
  setOnlyStarred: (v: boolean) => void;
}) {
  const t = useT();
  if (!suggestions.ready) {
    const need =
      suggestions.missing.length > 1
        ? t("En iyi uygulamalara göre araç önerisi için bir dil ve bir kaynak kontrol sistemi seçin.")
        : suggestions.missing[0] === "language"
          ? t("En iyi uygulamalara göre araç önerisi için bir dil seçin.")
          : t("En iyi uygulamalara göre araç önerisi için bir kaynak kontrol sistemi seçin.");
    return (
      <p className="rounded-lg bg-gate/8 px-3 py-2 text-[12.5px] leading-snug text-muted ring-1 ring-gate/20">
        <span className="font-semibold text-gate">★</span> {need}
      </p>
    );
  }
  const n = suggestions.byTech.size;
  return (
    <div className="rounded-lg bg-gate/8 px-3 py-2 text-[12.5px] ring-1 ring-gate/20">
      <div className="flex items-center gap-2">
        <span className="font-semibold text-gate">★ {t("{n} önerilen araç", { n })}</span>
        <label className="ml-auto flex cursor-pointer items-center gap-1 whitespace-nowrap text-muted hover:text-text">
          <input type="checkbox" checked={onlyStarred} onChange={(e) => setOnlyStarred(e.target.checked)} className="accent-[var(--color-accent)]" />
          {t("yalnızca ★")}
        </label>
      </div>
      <div className="mt-0.5 text-muted">{t("En iyi uygulamalara göre; nedenini görmek için üzerine gelin.")}</div>
    </div>
  );
}

function TechChip({
  tech,
  on,
  tone,
  suggestion,
  ui,
  onToggle,
  onHover,
  onLeave,
}: {
  tech: Technology;
  on: boolean;
  tone: number;
  suggestion?: TechSuggestion;
  ui: OptionUi;
  onToggle: (id: string) => void;
  onHover: (t: Technology, el: HTMLElement) => void;
  onLeave: () => void;
}) {
  const t = useT();
  return (
    <GlassOption
      type="checkbox"
      checked={on}
      tone={tone}
      onChange={() => onToggle(tech.id)}
      blocked={ui.blocked}
      flag={ui.flag}
      describedBy={ui.flag ? `ao-why-tech-${tech.id}` : undefined}
      onMouseEnter={(e) => onHover(tech, e.currentTarget)}
      onMouseLeave={onLeave}
      onFocus={(e) => onHover(tech, e.currentTarget)}
      onBlur={onLeave}
    >
      <ToolLogo id={tech.id} size={14} className={on || suggestion ? "" : "opacity-75 grayscale-[35%]"} />
      {tech.name}
      {suggestion && (
        <span className="text-[12px] leading-none text-gate" title={t("Önerilen")} aria-label={t("önerilen")}>
          ★
        </span>
      )}
      <OptionMark id={`ao-why-tech-${tech.id}`} ui={ui} />
    </GlassOption>
  );
}

/** Üzerine gelince açılan kart: faydalar ve (varsa) neden önerildiği. Kenar çubuğunun dışına taşabilsin diye portal ile çizilir. */
function HoverCard({
  tech,
  rect,
  suggestion,
  selected,
  ui,
  onEnter,
  onLeave,
}: {
  tech: Technology;
  rect: DOMRect;
  suggestion?: TechSuggestion;
  selected: boolean;
  ui: OptionUi;
  onEnter: () => void;
  onLeave: () => void;
}) {
  const t = useT();
  const catalog = useCatalog();
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    // Tercihen çipin sağında; yer yoksa altında.
    let left = rect.right + 10;
    let top = rect.top - 8;
    if (left + w > vw - 8) {
      left = Math.max(8, Math.min(rect.left, vw - w - 8));
      top = rect.bottom + 8;
    }
    top = Math.max(8, Math.min(top, vh - h - 8));
    setPos({ left, top });
  }, [rect, tech]);

  return createPortal(
    <div
      ref={ref}
      role="tooltip"
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
      className="fixed z-50 w-[300px] rounded-xl border border-line bg-panel p-3.5 text-xs shadow-paper"
      style={{ left: pos?.left ?? -9999, top: pos?.top ?? -9999, boxShadow: "0 12px 32px -12px rgba(46,40,35,.35)" }}
    >
      <div className="flex items-center gap-2">
        <ToolLogo id={tech.id} size={18} />
        <div className="min-w-0">
          <div className="font-display text-sm font-semibold leading-tight">{tech.name}</div>
          <div className="text-[10px] uppercase tracking-wider text-muted">
            {t(categoryLabels[tech.category])}
            {tech.openSource && ` · ${t("açık kaynak")}`}
          </div>
        </div>
        {selected && <span className="ml-auto rounded bg-env/15 px-1.5 py-0.5 text-[10px] text-env">{t("seçili")}</span>}
      </div>

      {ui.flag && (
        <Block
          title={
            <span className={ui.flag === "error" ? "text-[#8f2c20]" : "text-gate"}>
              {ui.blocked ? t("✕ Neden seçilemez?") : ui.flag === "error" ? t("✕ Uyumsuz") : t("⚠ Doğrulama gerekli")}
            </span>
          }
        >
          <ul className="space-y-2">
            {ui.issues.map((i) => (
              <li key={i.id}>
                <p className="font-semibold leading-snug">{i.title}</p>
                <p className="leading-snug text-muted">{i.why}</p>
                {i.fix && <p className="mt-0.5 leading-snug">{i.fix}</p>}
                {i.refs.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {i.refs.map((x) => (
                      <RefChip key={x.resource} r={x} />
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Block>
      )}

      <Block title={t("Faydaları")}>
        <ul className="space-y-1">
          {tech.benefits.map((b) => (
            <li key={b} className="flex gap-1.5 leading-snug">
              <span className="text-accent">•</span>
              <span>{b}</span>
            </li>
          ))}
        </ul>
      </Block>

      {suggestion && (
        <Block title={<span className="text-gate">{t("★ Neden önerildi?")}</span>}>
          <ul className="space-y-2.5">
            {suggestion.reasons.map((r) => (
              <li key={r.ruleId}>
                <p className="leading-snug">{r.text}</p>
                {r.refs.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {r.refs.map((x) => (
                      <RefChip key={x.resource + (x.section ?? "")} r={x} />
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Block>
      )}

      {tech.docs.length > 0 && !suggestion && (
        <Block title={t("Doküman")}>
          <div className="flex flex-wrap gap-1">
            {tech.docs.map((d) => (
              <RefChip key={d} r={resolveRef(catalog, { resource: d, why: t("{name} resmi dokümanı / ilgili kaynak.", { name: tech.name }) })} />
            ))}
          </div>
        </Block>
      )}
    </div>,
    document.body,
  );
}

function Block({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <div className="mt-3 border-t border-line pt-2.5">
      <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted">{title}</div>
      {children}
    </div>
  );
}
