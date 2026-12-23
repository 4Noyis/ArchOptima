"use client";

import type { Check, Reason, Recommendation } from "@/lib/engine/types";
import { accessLabels, archetypeMeta, hostingLabels, migrationStrategyLabels, resourceTypeLabels } from "@/lib/labels";
import { ToolLogo } from "@/components/ToolLogo";
import { useT } from "@/i18n/context";
import { m, mAll } from "@/i18n/core";
import { RefChip } from "./RefChip";

const MODEL_LABEL = { "pull-gitops": "GitOps (pull)", push: m("Push (CI/CD dağıtır)") } as const;
const STRATEGY_LABEL = { rolling: "Rolling", "blue-green": "Blue-Green", canary: "Canary", recreate: "Recreate" } as const;

const CHECK_META: Record<Check["status"], { label: string; cls: string; icon: string }> = mAll({
  met: { label: "sağlandı", cls: "bg-env/15 text-env", icon: "✓" },
  unmet: { label: "sağlanmıyor", cls: "bg-gate/20 text-gate", icon: "✕" },
  unknown: { label: "doğrulama gerekli", cls: "bg-accent/15 text-accent-deep", icon: "?" },
  info: { label: "not", cls: "bg-panel-2 text-muted ring-1 ring-line", icon: "i" },
});

export function RecommendationDetail({
  rec,
  runnerUp,
  catalogVersion,
}: {
  rec: Recommendation;
  runnerUp?: Recommendation;
  catalogVersion?: string;
}) {
  const t = useT();
  const meta = archetypeMeta[rec.pattern.archetype];
  const prereqs = rec.checks.filter((c) => c.kind === "prerequisite");
  const assumptions = rec.checks.filter((c) => c.kind === "assumption");
  const open = rec.checks.filter((c) => c.question);

  return (
    <div className="space-y-5">
      {/* Başlık */}
      <div className="rounded-2xl border border-line bg-panel p-5 shadow-paper">
        <div className="flex flex-col items-start gap-4 md:flex-row">
          <div className="w-full min-w-0 flex-1">
            <span
              className="rounded px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
              style={{ color: meta.color, background: `${meta.color}1a` }}
            >
              {t(meta.label)}
            </span>
            <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight">{rec.pattern.name}</h2>
            <p className="mt-1 text-sm italic text-accent-deep">{rec.pattern.tagline}</p>
            <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted">{rec.pattern.summary}</p>
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs">
            <Fact k={t("Göreli uygunluk")} v={`${rec.score}/100`} />
            <Fact k={t("Model")} v={t(MODEL_LABEL[rec.delivery.model])} />
            <Fact k={t("Çalışma ortamı")} v={rec.delivery.runtimeLabel} logo={rec.delivery.runtime} />
            <Fact k={t("Prod stratejisi")} v={STRATEGY_LABEL[rec.delivery.strategy]} />
            <Fact k={t("Artefakt")} v={rec.delivery.artifact.label} />
          </dl>
        </div>
        <p className="mt-4 border-t border-line pt-3 text-[11px] leading-relaxed text-muted">
          <b className="font-semibold text-text">{rec.score}/100</b>{" "}
          {t("bir olasılık ya da sertifika değildir: bu girdiler ve katalogdaki kural ağırlıklarıyla, diğer desenlere göre")}{" "}
          <i>{t("göreli uygunluktur")}</i>. {t("Maliyet, kapasite ve performans tahmini yapılmadı. Desen kuralları:")}{" "}
          {rec.pattern.review.status === "expert-reviewed" ? (
            <b className="font-medium text-env">
              {t("uzman incelemeli ({reviewer}, {date})", { reviewer: rec.pattern.review.reviewer ?? "", date: rec.pattern.review.date ?? "" })}
            </b>
          ) : (
            <b className="font-medium text-gate">{t("taslak, alan uzmanı incelemesi bekliyor")}</b>
          )}
          {" "}· {t("sorumlu: {owner}", { owner: rec.pattern.review.owner })}
          {catalogVersion && <> · {t("katalog sürümü")} <code className="font-mono">{catalogVersion}</code></>}.
          {runnerUp && (
            <>
              {" "}
              {t("Sonraki aday")} <b className="font-medium text-text">{runnerUp.pattern.name}</b> ({runnerUp.score}/100)
              {rec.score - runnerUp.score <= 5
                ? ` ${t("çok yakın; seçim aşağıdaki varsayımlara ve açık sorulara göre değişebilir.")}`
                : "."}
            </>
          )}
        </p>
      </div>

      {/* Karar özeti: önkoşullar, varsayımlar, açık sorular */}
      {rec.checks.length > 0 && (
        <Card title={t("Önkoşullar ve varsayımlar")}>
          <div className="grid gap-5 lg:grid-cols-2">
            <CheckList title={t("Önkoşullar")} items={prereqs} empty={t("Bu öneri için girdilerden çıkan ek önkoşul yok.")} />
            <CheckList title={t("Varsayımlar ve sınırlar")} items={assumptions} empty={t("Etiketli varsayım yok.")} />
          </div>
          {open.length > 0 && (
            <div className="mt-4 rounded-xl border border-dashed border-accent/50 bg-accent/[0.04] p-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-accent-deep">
                {t("Kararı değiştirebilecek açık sorular")}
              </div>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm">
                {open.map((c) => (
                  <li key={c.id}>{c.question}</li>
                ))}
              </ul>
              <p className="mt-1.5 text-[11px] text-muted">{t("Bazılarını soldaki formdan yanıtlayabilirsiniz; yanıt öneriyi günceller.")}</p>
            </div>
          )}
        </Card>
      )}


      <div className="grid gap-5 xl:grid-cols-2">
        {/* Neden: puan bileşenleri (girdi → etki → kaynak) */}
        <Card title={t("Neden bu öneri? · puan bileşenleri")}>
          <ScoreBreakdown rec={rec} />
        </Card>

        {/* Araçlar */}
        <Card title={t("Araç envanteri")}>
          <ToolRow label={t("Beyan edilen (formda seçtiğiniz, korunur)")} tools={rec.tools.kept} tone="kept" />
          <ToolRow label={t("Önerilen kontrol / araç (eklenecek)")} tools={rec.tools.suggested} tone="suggested" />
          <p className="mb-3 text-[11px] text-muted">
            {t("Doğrulanmış kanıt:")} <b className="font-medium">{t("yok")}</b>.{" "}
            {t("ArchOptima araçların kurulu veya yapılandırılmış olduğunu doğrulamaz; “?” işaretli araçlar bir aşamayı yan yeteneğiyle dolduruyor ve ayrıca doğrulanmalı.")}
          </p>
          {rec.tools.unused.length > 0 && (
            <ToolRow label={t("Bu desende kullanılmayan")} tools={rec.tools.unused} tone="unused" />
          )}
          <h4 className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wider text-muted">{t("Ortam terfisi")}</h4>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {rec.environments.map((e, i) => (
              <span key={e.name} className="flex items-center gap-1.5">
                {i > 0 && <span className={e.approval ? "text-gate" : "text-muted"}>{e.approval ? t("⟶ onay ⟶") : "⟶"}</span>}
                <span className={`rounded-md px-2 py-0.5 ring-1 ${e.isProd ? "bg-env/15 text-env ring-env/40" : "ring-line"}`}>{e.name}</span>
              </span>
            ))}
          </div>
        </Card>
      </div>

      {/* Hat aşamaları */}
      <Card title={t("Hat aşamaları · {n} adım · artefakt: {artifact}", { n: rec.steps.length, artifact: rec.delivery.artifact.label })}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-[11px] uppercase tracking-wider text-muted">
              <tr>
                <th className="py-2 pr-4 font-medium">#</th>
                <th className="py-2 pr-4 font-medium">{t("Aşama")}</th>
                <th className="py-2 pr-4 font-medium">{t("Araç")}</th>
                <th className="py-2 pr-4 font-medium">{t("Açıklama")}</th>
                <th className="py-2 font-medium">{t("Kaynak")}</th>
              </tr>
            </thead>
            <tbody>
              {rec.steps.map((s, i) => (
                <tr key={s.stageId} className="border-t border-line align-top">
                  <td className="py-2.5 pr-4 font-mono text-xs text-muted">{i + 1}</td>
                  <td className="py-2.5 pr-4 whitespace-nowrap">
                    {s.name}
                    {s.gate && <span className="ml-2 rounded bg-gate/15 px-1 text-[9px] font-semibold uppercase text-gate">{t("kapı")}</span>}
                    {s.env && <div className="text-[10px] text-env">{t("ortam: {env}", { env: s.env })}</div>}
                  </td>
                  <td className="py-2.5 pr-4">
                    <div className="flex flex-wrap gap-1">
                      {s.tools.map((tool) => (
                        <span
                          key={tool.id}
                          className={`inline-flex items-center gap-1 whitespace-nowrap rounded px-1.5 py-0.5 text-xs ${
                            tool.owned ? "bg-panel-2 ring-1 ring-line" : "border border-dashed border-accent/50 text-muted"
                          }`}
                        >
                          <ToolLogo id={tool.id} size={12} />
                          {tool.name}
                          {tool.assumed && (
                            <span title={t("Bu yetenek aracın asıl görevi değil; yapılandırıldığı varsayıldı.")} className="text-accent-deep">
                              ?
                            </span>
                          )}
                        </span>
                      ))}
                      {s.tools.length === 0 && <span className="text-xs text-muted">—</span>}
                    </div>
                  </td>
                  <td className="py-2.5 pr-4 text-xs leading-relaxed text-muted">
                    {s.description}
                    {(s.input || s.output) && (
                      <div className="mt-1 font-mono text-[10px] text-text/70">
                        {s.input} <span className="text-accent">→</span> {s.output}
                      </div>
                    )}
                  </td>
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
        <Card title={t("Artılar / eksiler")}>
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
          <Card title={t("Taşıma planı · {strategy}", { strategy: t(migrationStrategyLabels[rec.migration.strategy] ?? rec.migration.strategy) })}>
            <p className="mb-3 text-xs text-muted">
              {rec.migration.from.map((h) => t(hostingLabels[h])).join(", ") || "—"}{" "}
              <span className="text-accent">⟶</span> {rec.migration.to.map((h) => t(hostingLabels[h])).join(", ")} ({rec.delivery.runtimeLabel})
              {rec.migration.tools.length > 0 && ` · ${t("araç: {tools}", { tools: rec.migration.tools.map((tool) => tool.name).join(", ") })}`}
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
          <Card title={t("Taşıma planı")}>
            <p className="text-sm text-muted">{t("Mevcut ve hedef barındırma aynı; taşıma adımı gerekmiyor.")}</p>
          </Card>
        )}
      </div>

      <Card title={t("Kaynakça")}>
        <ol className="space-y-3">
          {rec.references.map((r, i) => (
            <li key={r.resource} className="flex gap-3 text-sm">
              <span className="font-mono text-xs text-muted">[{i + 1}]</span>
              <div>
                <a href={r.url} target="_blank" rel="noreferrer" className="font-medium hover:text-accent">
                  {r.title} ↗
                </a>
                <div className="text-[11px] text-muted">
                  {t(resourceTypeLabels[r.type])} {r.publisher && `· ${r.publisher}`} {r.authors?.length ? `· ${r.authors.join(", ")}` : ""} ·{" "}
                  {t(accessLabels[r.access])}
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
          tools.map((tool) => (
            <span key={tool.id} className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs ${cls}`}>
              <ToolLogo id={tool.id} size={13} />
              {tool.name}
            </span>
          ))
        ) : (
          <span className="text-xs text-muted">—</span>
        )}
      </div>
    </div>
  );
}

function CheckList({ title, items, empty }: { title: string; items: Check[]; empty: string }) {
  const t = useT();
  return (
    <div>
      <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">{title}</h4>
      {items.length === 0 ? (
        <p className="text-sm text-muted">{empty}</p>
      ) : (
        <ul className="space-y-2">
          {items.map((c) => {
            const status = CHECK_META[c.status];
            return (
              <li key={c.id} className="flex gap-2 text-sm">
                <span
                  className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full text-[10px] font-bold ${status.cls}`}
                  title={t(status.label)}
                  aria-hidden
                >
                  {status.icon}
                </span>
                <span className="leading-relaxed">
                  <span className={`mr-1.5 rounded px-1 py-px text-[9px] font-semibold uppercase tracking-wide ${status.cls}`}>{t(status.label)}</span>
                  {c.text}{" "}
                  {c.refs.map((r) => (
                    <RefChip key={r.resource} r={r} />
                  ))}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function ScoreBreakdown({ rec }: { rec: Recommendation }) {
  const t = useT();
  const all = [...rec.reasons, ...rec.cautions];
  const max = Math.max(1, ...all.map((r) => Math.abs(r.weight)));
  const row = (r: Reason, i: number) => (
    <li key={`${r.rule}-${i}`} className="grid grid-cols-[44px_minmax(0,1fr)] gap-2 text-sm">
      <div className="pt-1">
        <div className={`font-mono text-[11px] ${r.weight >= 0 ? "text-env" : "text-gate"}`}>
          {r.weight > 0 ? "+" : ""}
          {r.weight}
        </div>
        <div className="mt-0.5 h-1 rounded bg-line">
          <div
            className={`h-1 rounded ${r.weight >= 0 ? "bg-env" : "bg-gate"}`}
            style={{ width: `${(Math.abs(r.weight) / max) * 100}%` }}
          />
        </div>
      </div>
      <div className="leading-relaxed">
        <span className={r.weight < 0 ? "text-muted" : undefined}>{r.text}</span>{" "}
        {r.refs.map((ref) => (
          <RefChip key={ref.resource} r={ref} />
        ))}
        <div className="mt-0.5 flex flex-wrap gap-1">
          {r.inputs.map((x) => (
            <span key={x} className="rounded bg-panel-2 px-1.5 py-px text-[10px] text-muted ring-1 ring-line">
              {x}
            </span>
          ))}
        </div>
      </div>
    </li>
  );
  return (
    <>
      <ul className="space-y-3">
        {rec.reasons.map(row)}
        {rec.reasons.length === 0 && <li className="text-sm text-muted">{t("Belirgin bir pozitif sinyal yok; çeşitlilik için eklendi.")}</li>}
      </ul>
      {rec.cautions.length > 0 && (
        <>
          <h4 className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wider text-gate">{t("Puanı düşürenler")}</h4>
          <ul className="space-y-3">{rec.cautions.map(row)}</ul>
        </>
      )}
      <div className="mt-4 flex items-center justify-between border-t border-line pt-2 text-xs text-muted">
        <span>
          {t("Toplam ham puan")} <b className="font-mono text-text">{rec.rawScore > 0 ? "+" : ""}{rec.rawScore}</b> → {rec.score}/100
        </span>
        <span title={t("puan = 100 / (1 + e^(−ham/5)); 0 → 50")}>{t("ölçek: lojistik, 0 = 50")}</span>
      </div>
      <details className="mt-2 text-[11px] text-muted">
        <summary className="cursor-pointer">{t("Ayrıntı: ham kural ifadeleri")}</summary>
        <ul className="mt-1 space-y-0.5 font-mono">
          {all.map((r, i) => (
            <li key={i}>
              {r.weight > 0 ? "+" : ""}
              {r.weight} · {r.rule}
            </li>
          ))}
        </ul>
      </details>
    </>
  );
}
