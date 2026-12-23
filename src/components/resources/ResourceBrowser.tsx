"use client";

import { useMemo, useState } from "react";
import { fold } from "@/components/ui/fold";
import { useT } from "@/i18n/context";
import { mAll } from "@/i18n/core";
import { accessLabels, resourceTypeLabels } from "@/lib/labels";
import type { Catalog } from "@/lib/schema";

type R = Catalog["resources"][string];

const CATEGORY_LABEL: Record<string, string> = mAll({
  books: "Kitaplar",
  frameworks: "Çerçeveler & rehberler",
  security: "Güvenlik & tedarik zinciri",
  delivery: "Teslimat & araç dokümanları",
  "vendor-docs": "Ticari araç dokümanları",
  "engineering-blogs": "Mühendislik blogları",
  "system-design": "Sistem tasarımı",
});

export function ResourceBrowser({ resources, usage }: { resources: R[]; usage: Record<string, number> }) {
  const t = useT();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("all");
  const [access, setAccess] = useState<string>("all");

  const cats = useMemo(() => [...new Set(resources.map((r) => r.category))], [resources]);
  const filtered = resources.filter((r) => {
    if (cat !== "all" && r.category !== cat) return false;
    if (access !== "all" && r.access !== access) return false;
    if (!q) return true;
    const hay = fold([r.title, r.summary, r.publisher, ...(r.authors ?? []), ...r.topics].join(" "));
    return hay.includes(fold(q));
  });

  return (
    <div className="mt-6">
      <div className="flex flex-wrap gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("Ara: gitops, fortify, canary…")}
          className="min-w-64 flex-1 rounded-lg bg-panel px-3 py-2 text-sm ring-1 ring-line focus:outline-none focus:ring-accent"
        />
        <select value={cat} onChange={(e) => setCat(e.target.value)} className="rounded-lg bg-panel px-3 py-2 text-sm ring-1 ring-line">
          <option value="all">{t("Tüm kategoriler")}</option>
          {cats.map((c) => (
            <option key={c} value={c}>
              {t(CATEGORY_LABEL[c] ?? c)}
            </option>
          ))}
        </select>
        <select value={access} onChange={(e) => setAccess(e.target.value)} className="rounded-lg bg-panel px-3 py-2 text-sm ring-1 ring-line">
          <option value="all">{t("Tüm erişim türleri")}</option>
          {Object.entries(accessLabels).map(([k, v]) => (
            <option key={k} value={k}>
              {t(v)}
            </option>
          ))}
        </select>
      </div>
      <p className="mt-3 text-xs text-muted">{t("{n} kaynak", { n: filtered.length })}</p>

      <div className="mt-3 grid gap-3 md:grid-cols-2">
        {filtered.map((r) => (
          <article key={r.id} className="rounded-xl border border-line bg-panel p-4 shadow-paper">
            <div className="flex items-center gap-2 text-[10px] uppercase tracking-wider text-muted">
              <span>{t(resourceTypeLabels[r.type])}</span>
              <span>·</span>
              <span className={r.access === "proprietary" ? "text-gate" : "text-env"}>{t(accessLabels[r.access])}</span>
              {usage[r.id] ? <span className="ml-auto text-accent">{t("{n} öneride atıf", { n: usage[r.id] })}</span> : null}
            </div>
            <a href={r.url} target="_blank" rel="noreferrer" className="mt-1.5 block font-medium leading-snug hover:text-accent">
              {r.title} ↗
            </a>
            <div className="mt-0.5 text-xs text-muted">
              {[r.authors?.join(", "), r.publisher, r.year].filter(Boolean).join(" · ")}
              {r.license && <span> · {r.license}</span>}
            </div>
            <p className="mt-2 text-sm leading-relaxed text-muted">{r.summary}</p>
            {r.keyPoints && (
              <ul className="mt-2 space-y-1 text-xs">
                {r.keyPoints.map((k) => (
                  <li key={k.section}>
                    <span className="text-gate">§ {k.section}</span> <span className="text-muted">— {k.note}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-2 flex flex-wrap gap-1">
              {r.topics.map((topic) => (
                <span key={topic} className="rounded bg-panel-2 px-1.5 py-0.5 font-mono text-[10px] text-muted">
                  {topic}
                </span>
              ))}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
