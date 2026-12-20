"use client";

import { ArchitectureDiagram } from "@/components/diagram/ArchitectureDiagram";
import type { Recommendation } from "@/lib/engine/types";
import { accessLabels, archetypeMeta, hostingLabels, migrationStrategyLabels, resourceTypeLabels } from "@/lib/labels";
import { ToolLogo } from "@/components/ToolLogo";
import { RefChip } from "./RefChip";

const MODEL_LABEL = { "pull-gitops": "GitOps (pull)", push: "Push (CI/CD dağıtır)" } as const;
const STRATEGY_LABEL = { rolling: "Rolling", "blue-green": "Blue-Green", canary: "Canary", recreate: "Recreate" } as const;

export function RecommendationDetail({ rec }: { rec: Recommendation }) {
  const meta = archetypeMeta[rec.pattern.archetype];

  return (
    <div className="space-y-5">
      {/* Başlık */}
      <div className="rounded-2xl border border-line bg-panel p-5 shadow-paper">
        <div className="flex flex-wrap items-start gap-4">
          <div className="min-w-0 flex-1">
            <span
              className="rounded px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
              style={{ color: meta.color, background: `${meta.color}1a` }}
            >
              {meta.label}
            </span>
            <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight">{rec.pattern.name}</h2>
            <p className="mt-1 text-sm italic text-accent-deep">{rec.pattern.tagline}</p>
            <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted">{rec.pattern.summary}</p>
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs">
            <Fact k="Uyum" v={`${rec.score}/100`} />
            <Fact k="Model" v={MODEL_LABEL[rec.delivery.model]} />
            <Fact k="Çalışma ortamı" v={rec.delivery.runtimeLabel} logo={rec.delivery.runtime} />
            <Fact k="Prod stratejisi" v={STRATEGY_LABEL[rec.delivery.strategy]} />
          </dl>
        </div>
      </div>

      <ArchitectureDiagram graph={rec.graph} title={rec.pattern.name} runtime={rec.delivery.runtime} />

      <div className="grid gap-5 xl:grid-cols-2">
        {/* Neden */}
        <Card title="Neden bu öneri?">
          <ul className="space-y-2.5">
            {rec.reasons.map((r) => (
              <li key={r.text} className="flex gap-2 text-sm">
                <span className="mt-0.5 font-mono text-[11px] text-env">+{r.weight}</span>
                <span className="leading-relaxed">
                  {r.text}{" "}
                  {r.refs.map((ref) => (
                    <RefChip key={ref.resource} r={ref} />
                  ))}
                </span>
              </li>
            ))}
            {rec.reasons.length === 0 && <li className="text-sm text-muted">Belirgin bir pozitif sinyal yok; çeşitlilik için eklendi.</li>}
          </ul>
          {rec.cautions.length > 0 && (
            <>
              <h4 className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wider text-gate">Dikkat</h4>
              <ul className="space-y-2.5">
                {rec.cautions.map((r) => (
                  <li key={r.text} className="flex gap-2 text-sm">
                    <span className="mt-0.5 font-mono text-[11px] text-gate">{r.weight}</span>
                    <span className="leading-relaxed text-muted">
                      {r.text}{" "}
                      {r.refs.map((ref) => (
                        <RefChip key={ref.resource} r={ref} />
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>

        {/* Araçlar */}
        <Card title="Araç envanteri">
          <ToolRow label="Korunan (mevcut)" tools={rec.tools.kept} tone="kept" />
          <ToolRow label="Önerilen (eklenecek)" tools={rec.tools.suggested} tone="suggested" />
          {rec.tools.unused.length > 0 && (
            <ToolRow label="Bu desende kullanılmayan" tools={rec.tools.unused} tone="unused" />
          )}
          <h4 className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wider text-muted">Ortam terfisi</h4>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {rec.environments.map((e, i) => (
              <span key={e.name} className="flex items-center gap-1.5">
                {i > 0 && <span className={e.approval ? "text-gate" : "text-muted"}>{e.approval ? "⟶ onay ⟶" : "⟶"}</span>}
                <span className={`rounded-md px-2 py-0.5 ring-1 ${e.isProd ? "bg-env/15 text-env ring-env/40" : "ring-line"}`}>{e.name}</span>
              </span>
            ))}
          </div>
        </Card>
      </div>

      {/* Hat aşamaları */}
      <Card title="Hat aşamaları">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-[11px] uppercase tracking-wider text-muted">
              <tr>
                <th className="py-2 pr-4 font-medium">#</th>
                <th className="py-2 pr-4 font-medium">Aşama</th>
                <th className="py-2 pr-4 font-medium">Araç</th>
                <th className="py-2 pr-4 font-medium">Açıklama</th>
                <th className="py-2 font-medium">Kaynak</th>
              </tr>
            </thead>
            <tbody>
              {rec.steps.map((s, i) => (
                <tr key={s.stageId} className="border-t border-line align-top">
                  <td className="py-2.5 pr-4 font-mono text-xs text-muted">{i + 1}</td>
                  <td className="py-2.5 pr-4 whitespace-nowrap">
                    {s.name}
                    {s.gate && <span className="ml-2 rounded bg-gate/15 px-1 text-[9px] font-semibold uppercase text-gate">kapı</span>}
                  </td>
                  <td className="py-2.5 pr-4">
                    <div className="flex flex-wrap gap-1">
                      {s.tools.map((t) => (
                        <span
                          key={t.id}
                          className={`inline-flex items-center gap-1 whitespace-nowrap rounded px-1.5 py-0.5 text-xs ${
                            t.owned ? "bg-panel-2 ring-1 ring-line" : "border border-dashed border-accent/50 text-muted"
                          }`}
                        >
                          <ToolLogo id={t.id} size={12} />
                          {t.name}
                        </span>
                      ))}
                      {s.tools.length === 0 && <span className="text-xs text-muted">—</span>}
                    </div>
                  </td>
                  <td className="py-2.5 pr-4 text-xs leading-relaxed text-muted">{s.description}</td>
                  <td className="py-2.5">
                    <div className="flex flex-wrap gap-1">
                      {s.references.map((r) => (
                        <RefChip key={r.resource} r={r} />
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Artılar / eksiler">
          <ul className="space-y-1.5 text-sm">
            {rec.pros.map((p) => (
              <li key={p} className="flex gap-2">
                <span className="text-env">＋</span>
                {p}
              </li>
            ))}
            {rec.cons.map((p) => (
              <li key={p} className="flex gap-2 text-muted">
                <span className="text-gate">－</span>
                {p}
              </li>
            ))}
          </ul>
        </Card>

        {rec.migration ? (
          <Card title={`Taşıma planı · ${migrationStrategyLabels[rec.migration.strategy] ?? rec.migration.strategy}`}>
            <p className="mb-3 text-xs text-muted">
              {rec.migration.from.map((h) => hostingLabels[h]).join(", ") || "—"}{" "}
              <span className="text-accent">⟶</span> {rec.migration.to.map((h) => hostingLabels[h]).join(", ")} ({rec.delivery.runtimeLabel})
              {rec.migration.tools.length > 0 && ` · araç: ${rec.migration.tools.map((t) => t.name).join(", ")}`}
            </p>
            <ol className="space-y-1.5 text-sm">
              {rec.migration.steps.map((s, i) => (
                <li key={s} className="flex gap-2">
                  <span className="font-mono text-xs text-accent">{i + 1}.</span>
                  <span className="leading-relaxed">{s}</span>
                </li>
              ))}
            </ol>
          </Card>
        ) : (
          <Card title="Taşıma planı">
            <p className="text-sm text-muted">Mevcut ve hedef barındırma aynı; taşıma adımı gerekmiyor.</p>
          </Card>
        )}
      </div>

      <Card title="Kaynakça">
        <ol className="space-y-3">
          {rec.references.map((r, i) => (
            <li key={r.resource} className="flex gap-3 text-sm">
              <span className="font-mono text-xs text-muted">[{i + 1}]</span>
              <div>
                <a href={r.url} target="_blank" rel="noreferrer" className="font-medium hover:text-accent">
                  {r.title} ↗
                </a>
                <div className="text-[11px] text-muted">
                  {resourceTypeLabels[r.type]} {r.publisher && `· ${r.publisher}`} {r.authors?.length ? `· ${r.authors.join(", ")}` : ""} ·{" "}
                  {accessLabels[r.access]}
                  {r.section && <span className="text-gate"> · § {r.section}</span>}
                </div>
                <div className="mt-0.5 text-xs leading-relaxed text-muted">{r.why}</div>
              </div>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-panel p-5 shadow-paper">
      <h3 className="mb-3 font-display text-base font-semibold">{title}</h3>
      {children}
    </section>
  );
}

function Fact({ k, v, logo }: { k: string; v: string; logo?: string }) {
  return (
    <div>
      <dt className="text-[10px] uppercase tracking-wider text-muted">{k}</dt>
      <dd className="flex items-center gap-1.5 font-medium">
        {logo && <ToolLogo id={logo} size={14} />}
        {v}
      </dd>
    </div>
  );
}

function ToolRow({ label, tools, tone }: { label: string; tools: Recommendation["tools"]["kept"]; tone: "kept" | "suggested" | "unused" }) {
  const cls = {
    kept: "bg-panel-2 ring-1 ring-line",
    suggested: "border border-dashed border-accent/50 text-accent",
    unused: "text-muted line-through decoration-muted/50 ring-1 ring-line",
  }[tone];
  return (
    <div className="mb-3">
      <div className="mb-1.5 text-xs text-muted">{label}</div>
      <div className="flex flex-wrap gap-1.5">
        {tools.length ? (
          tools.map((t) => (
            <span key={t.id} className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs ${cls}`}>
              <ToolLogo id={t.id} size={13} />
              {t.name}
            </span>
          ))
        ) : (
          <span className="text-xs text-muted">—</span>
        )}
      </div>
    </div>
  );
}
