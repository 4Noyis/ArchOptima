import { useT } from "@/i18n/context";
import { accessLabels, resourceTypeLabels } from "@/lib/labels";
import type { ResolvedRef } from "@/lib/engine/types";

/** Bir kaynağa atıf; üzerine gelindiğinde neden verildiği ve künyesi görünür. */
export function RefChip({ r, index }: { r: ResolvedRef; index?: number }) {
  const t = useT();
  const authors = r.authors?.slice(0, 2).join(", ") ?? "";
  return (
    <span className="group relative inline-block align-baseline">
      <a
        href={r.url}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1 rounded bg-accent/10 px-1.5 py-0.5 font-mono text-[10px] text-accent ring-1 ring-accent/25 hover:bg-accent/20"
      >
        {index !== undefined ? `[${index}]` : "↗"} {short(r.title)}
      </a>
      <span className="pointer-events-none absolute bottom-full left-0 z-40 mb-2 hidden w-80 rounded-lg bg-panel-2 p-3 text-left text-xs leading-relaxed shadow-2xl ring-1 ring-line group-hover:block">
        <span className="block font-semibold text-text">{r.title}</span>
        <span className="mt-0.5 block text-[10px] text-muted">
          {t(resourceTypeLabels[r.type] ?? r.type)}
          {r.publisher ? ` · ${r.publisher}` : ""}
          {r.authors?.length ? ` · ${r.authors.length > 2 ? t("{authors} vd.", { authors }) : authors}` : ""}
          {` · ${t(accessLabels[r.access])}`}
        </span>
        {r.section && <span className="mt-1.5 block text-[11px] text-gate">§ {r.section}</span>}
        <span className="mt-1.5 block text-muted">
          <span className="text-text">{t("Neden:")} </span>
          {r.why}
        </span>
      </span>
    </span>
  );
}

const short = (t: string) => {
  const s = t.split(/[:–—(]/)[0].trim();
  return s.length > 34 ? `${s.slice(0, 32)}…` : s;
};
