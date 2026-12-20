"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { RefChip } from "@/components/results/RefChip";
import { ToolLogo } from "@/components/ToolLogo";
import { catalog } from "@/lib/catalog/client";
import { resolveRef } from "@/lib/engine/recommend";
import type { SuggestionResult, TechSuggestion } from "@/lib/engine/suggest";
import { categoryLabels } from "@/lib/labels";
import { techCategories, type TechCategory, type Technology } from "@/lib/schema";

const byCategory = (() => {
  const m = new Map<TechCategory, Technology[]>();
  for (const t of Object.values(catalog.technologies)) m.set(t.category, [...(m.get(t.category) ?? []), t]);
  return m;
})();

/** Türkçe karakterlerden bağımsız arama. */
const norm = (s: string) =>
  s
    .toLocaleLowerCase("tr")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i");

const searchText = (t: Technology) => norm([t.name, t.id, categoryLabels[t.category], t.description ?? "", ...t.benefits].join(" "));

type Props = {
  selected: Set<string>;
  onToggle: (id: string) => void;
  suggestions: SuggestionResult;
};

export function TechPicker({ selected, onToggle, suggestions }: Props) {
  const [query, setQuery] = useState("");
  const [onlyStarred, setOnlyStarred] = useState(false);
  const [open, setOpen] = useState<Set<TechCategory>>(() => new Set(["language", "scm"]));
  const [hover, setHover] = useState<{ tech: Technology; rect: DOMRect } | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const q = norm(query.trim());
  const words = useMemo(() => q.split(/\s+/).filter(Boolean), [q]);
  const starred = suggestions.byTech;

  const visible = useMemo(() => {
    const m = new Map<TechCategory, Technology[]>();
    for (const cat of techCategories) {
      const list = (byCategory.get(cat) ?? []).filter(
        (t) => words.every((w) => searchText(t).includes(w)) && (!onlyStarred || starred.has(t.id)),
      );
      // Önerilenler kategorinin başına.
      list.sort((a, b) => Number(starred.has(b.id)) - Number(starred.has(a.id)));
      m.set(cat, list);
    }
    return m;
  }, [words, onlyStarred, starred]);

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
          placeholder="Araç ara… (ör. sonar, argo, imaj tarama)"
          aria-label="Teknoloji ara"
          className="w-full rounded-lg bg-ink py-2 pl-7 pr-3 text-sm ring-1 ring-line placeholder:text-muted/60 focus:outline-none focus:ring-accent"
        />
      </div>

      <SuggestionBanner suggestions={suggestions} onlyStarred={onlyStarred} setOnlyStarred={setOnlyStarred} />

      {filtering && totalMatches === 0 && <p className="py-2 text-center text-xs text-muted">Eşleşen araç yok.</p>}

      <div className="divide-y divide-line overflow-hidden rounded-lg ring-1 ring-line">
        {techCategories.map((cat) => {
          const list = visible.get(cat) ?? [];
          if (filtering && list.length === 0) return null;
          const all = byCategory.get(cat) ?? [];
          const chosen = all.filter((t) => selected.has(t.id));
          const stars = all.filter((t) => starred.has(t.id) && !selected.has(t.id)).length;
          const isOpen = filtering || open.has(cat);
          return (
            <div key={cat} className="bg-panel">
              <button
                type="button"
                onClick={() => toggleOpen(cat)}
                aria-expanded={isOpen}
                className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-panel-2/60"
              >
                <span className={`text-[9px] text-muted transition-transform ${isOpen ? "rotate-90" : ""}`}>▶</span>
                <span className="text-xs font-semibold">{categoryLabels[cat]}</span>
                {chosen.length > 0 && (
                  <span className="rounded bg-accent/10 px-1.5 text-[10px] font-semibold text-accent-deep">{chosen.length}</span>
                )}
                <span className="ml-auto flex items-center gap-1.5">
                  {!isOpen &&
                    chosen.slice(0, 4).map((t) => <ToolLogo key={t.id} id={t.id} size={12} />)}
                  {!isOpen && chosen.length > 4 && <span className="text-[10px] text-muted">+{chosen.length - 4}</span>}
                  {stars > 0 && (
                    <span className="rounded bg-gate/12 px-1.5 text-[10px] font-semibold text-gate" title={`${stars} önerilen araç`}>
                      ★ {stars}
                    </span>
                  )}
                </span>
              </button>
              {isOpen && (
                <div className="flex flex-wrap gap-1.5 px-3 pb-3 pt-0.5">
                  {list.map((t) => (
                    <TechChip
                      key={t.id}
                      tech={t}
                      on={selected.has(t.id)}
                      suggestion={starred.get(t.id)}
                      onToggle={onToggle}
                      onHover={showHover}
                      onLeave={hideHover}
                    />
                  ))}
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
  if (!suggestions.ready) {
    const need = suggestions.missing.map((m) => (m === "language" ? "bir dil" : "bir kaynak kontrol sistemi")).join(" ve ");
    return (
      <p className="rounded-lg bg-gate/8 px-3 py-2 text-[11px] leading-snug text-muted ring-1 ring-gate/20">
        <span className="font-semibold text-gate">★</span> En iyi uygulamalara göre araç önerisi için {need} seçin.
      </p>
    );
  }
  const n = suggestions.byTech.size;
  return (
    <div className="rounded-lg bg-gate/8 px-3 py-2 text-[11px] ring-1 ring-gate/20">
      <div className="flex items-center gap-2">
        <span className="font-semibold text-gate">★ {n} önerilen araç</span>
        <label className="ml-auto flex cursor-pointer items-center gap-1 whitespace-nowrap text-muted hover:text-text">
          <input type="checkbox" checked={onlyStarred} onChange={(e) => setOnlyStarred(e.target.checked)} className="accent-[var(--color-accent)]" />
          yalnızca ★
        </label>
      </div>
      <div className="mt-0.5 text-muted">En iyi uygulamalara göre; nedenini görmek için üzerine gelin.</div>
    </div>
  );
}

function TechChip({
  tech,
  on,
  suggestion,
  onToggle,
  onHover,
  onLeave,
}: {
  tech: Technology;
  on: boolean;
  suggestion?: TechSuggestion;
  onToggle: (id: string) => void;
  onHover: (t: Technology, el: HTMLElement) => void;
  onLeave: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => onToggle(tech.id)}
      onMouseEnter={(e) => onHover(tech, e.currentTarget)}
      onMouseLeave={onLeave}
      onFocus={(e) => onHover(tech, e.currentTarget)}
      onBlur={onLeave}
      className={`relative inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs transition ${
        on
          ? "bg-accent/10 text-accent-deep ring-1 ring-accent/50"
          : suggestion
            ? "bg-gate/6 text-text ring-1 ring-gate/45 hover:ring-gate"
            : "bg-panel text-muted ring-1 ring-line hover:text-text"
      }`}
    >
      <ToolLogo id={tech.id} size={13} className={on || suggestion ? "" : "opacity-80 grayscale-[35%]"} />
      {tech.name}
      {suggestion && (
        <span className="text-[11px] leading-none text-gate" aria-label="önerilen">
          ★
        </span>
      )}
    </button>
  );
}

/** Üzerine gelince açılan kart: faydalar ve (varsa) neden önerildiği. Kenar çubuğunun dışına taşabilsin diye portal ile çizilir. */
function HoverCard({
  tech,
  rect,
  suggestion,
  selected,
  onEnter,
  onLeave,
}: {
  tech: Technology;
  rect: DOMRect;
  suggestion?: TechSuggestion;
  selected: boolean;
  onEnter: () => void;
  onLeave: () => void;
}) {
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
            {categoryLabels[tech.category]}
            {tech.openSource && " · açık kaynak"}
          </div>
        </div>
        {selected && <span className="ml-auto rounded bg-env/15 px-1.5 py-0.5 text-[10px] text-env">seçili</span>}
      </div>

      <Block title="Faydaları">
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
        <Block title={<span className="text-gate">★ Neden önerildi?</span>}>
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
        <Block title="Doküman">
          <div className="flex flex-wrap gap-1">
            {tech.docs.map((d) => (
              <RefChip key={d} r={resolveRef(catalog, { resource: d, why: `${tech.name} resmi dokümanı / ilgili kaynak.` })} />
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
