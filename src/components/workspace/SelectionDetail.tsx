"use client";

import { RefChip } from "@/components/results/RefChip";
import { ToolLogo } from "@/components/ToolLogo";
import { useI18n, useT } from "@/i18n/context";
import { m, mAll } from "@/i18n/core";
import { resolveRef } from "@/lib/engine/recommend";
import { checksFor, findItem, zoneRationale, type PipelineScene, type SceneFlow, type SceneZone } from "@/lib/engine/scene";
import type { Check, Recommendation } from "@/lib/engine/types";
import { categoryLabels } from "@/lib/labels";
import { edgeKindColor } from "@/lib/theme";
import { nodeInfo } from "../diagram/nodeInfo";
import { kindStyle, primaryLogoId } from "../diagram/parts";

const FLOW_KIND: Record<SceneFlow["kind"], string> = mAll({
  flow: m("Hat içi akış: önceki adımın çıktısı sonraki adıma geçer."),
  commit: m("Git commit: CI, ortam deposuna yeni sürüm etiketini yazar."),
  sync: m("Dağıtım / senkronizasyon: sürüm ortama kurulur."),
  promote: m("Ortam terfisi: aynı sürüm bir sonraki ortama ya da kapıya geçer."),
  monitor: m("Telemetri: çalışan sistemden izleme verisi akar."),
});

const CHECK_META: Record<Check["status"], { label: string; cls: string }> = mAll({
  met: { label: m("sağlandı"), cls: "bg-env/15 text-env" },
  unmet: { label: m("sağlanmıyor"), cls: "bg-gate/20 text-[#7a5418]" },
  unknown: { label: m("doğrulama gerekli"), cls: "bg-accent/15 text-accent-deep" },
  info: { label: m("not"), cls: "bg-panel-2 text-muted ring-1 ring-line" },
});

type Props = {
  rec: Recommendation;
  scene: PipelineScene;
  selected: string;
  onSelect: (id: string | null) => void;
};

/** Seçili bölge / araç / akış için ayrıntı. Yalnızca motorun ve kataloğun verisi gösterilir. */
export function SelectionDetail({ rec, scene, selected, onSelect }: Props) {
  const { t, catalog } = useI18n();
  const it = findItem(scene, selected);
  if (!it)
    return <p className="text-sm text-muted">{t("Seçili öğe bu öneride yok. Haritadan ya da “Hat” bölümünden bir öğe seçin.")}</p>;
  const checks = checksFor(rec, scene, selected, t);
  const zoneOf = (id: string) => scene.zones.find((z) => z.id === id)!;

  if (it.type === "zone") return <ZoneDetail rec={rec} scene={scene} z={it.item} checks={checks} onSelect={onSelect} />;

  if (it.type === "tool") {
    const tool = it.item;
    const z = zoneOf(tool.zoneId);
    const tech = catalog.technologies[tool.toolId];
    const elsewhere = scene.tools.filter((x) => x.toolId === tool.toolId && x.id !== tool.id);
    return (
      <article className="space-y-4 text-sm">
        <Header
          logo={<ToolLogo id={tool.toolId} size={22} />}
          kicker={t("Araç · {category}", { category: tech ? t(categoryLabels[tech.category]) : t("katalogda yok") })}
          title={tool.name}
          sub={
            <button className="text-accent-deep underline-offset-2 hover:underline" onClick={() => onSelect(z.id)}>
              ↳ {z.label}
            </button>
          }
        />
        <section aria-label={t("Durum")} className="space-y-1.5">
          <StatusRow
            on={tool.status === "declared"}
            label={t("Beyan edilen")}
            text={tool.status === "declared" ? t("Formda seçtiniz; bu aşamanın yuvasını dolduruyor.") : t("Formda seçilmedi.")}
          />
          <StatusRow
            on={tool.status === "recommended"}
            label={t("Önerilen")}
            text={
              tool.status === "recommended"
                ? t("Formda bu aşama için araç yok; katalogdaki aşama varsayılanı öneriliyor.")
                : t("Öneri değil, sizin aracınız.")
            }
          />
          <StatusRow on={false} label={t("Doğrulanmış")} text={t("Hayır. ArchOptima aracın kurulu ve yapılandırılmış olduğunu doğrulamaz.")} />
          {tool.assumed && (
            <p className="rounded-md bg-accent/10 px-2 py-1.5 text-xs text-accent-deep">
              {t("? Bu aşama aracın asıl görevi değil; yan yeteneğinin yapılandırıldığı varsayıldı.")}
            </p>
          )}
        </section>
        {z.input || z.output ? <IO input={z.input} output={z.output} /> : null}
        {tech?.benefits?.length ? (
          <Section title={t("Faydaları (katalog)")}>
            <ul className="list-disc space-y-1 pl-4 text-muted">
              {tech.benefits.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          </Section>
        ) : null}
        <Checks checks={checks} />
        {elsewhere.length > 0 && (
          <Section title={t("Başka aşamalarda da")}>
            <ul className="space-y-1">
              {elsewhere.map((x) => (
                <li key={x.id}>
                  <button className="text-accent-deep hover:underline" onClick={() => onSelect(x.id)}>
                    {zoneOf(x.zoneId).label}
                  </button>
                </li>
              ))}
            </ul>
          </Section>
        )}
        <Section title={t("Kaynaklar")}>
          {tech?.docs?.length ? (
            <div className="flex flex-wrap gap-1">
              {tech.docs.map((d) => (
                <RefChip key={d} r={resolveRef(catalog, { resource: d, why: t("{name} dokümanı / ilgili kaynak.", { name: tool.name }) })} />
              ))}
            </div>
          ) : (
            <Empty>{t("Bu araç için katalogda kaynak yok.")}</Empty>
          )}
        </Section>
      </article>
    );
  }

  const f = it.item;
  const a = zoneOf(f.from);
  const b = zoneOf(f.to);
  return (
    <article className="space-y-4 text-sm">
      <Header
        logo={<span className="h-1 w-6 rounded" style={{ background: edgeKindColor[f.kind] }} />}
        kicker={t("Bağlantı · veri / iş akışı")}
        title={`${a.label} → ${b.label}`}
        sub={f.label ? <span className="font-mono">{f.label}</span> : undefined}
      />
      <p className="text-muted">{t(FLOW_KIND[f.kind])}</p>
      <Section title={t("Veri")}>
        {f.sourceOutput || f.targetInput ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
            <dt className="text-muted">{t("{zone} çıktısı", { zone: a.label })}</dt>
            <dd className="font-mono">{f.sourceOutput ?? t("— (tanımlı değil)")}</dd>
            <dt className="text-muted">{t("{zone} girdisi", { zone: b.label })}</dt>
            <dd className="font-mono">{f.targetInput ?? t("— (tanımlı değil)")}</dd>
          </dl>
        ) : (
          <Empty>{t("Bu bağlantının uçları için motorda tanımlı girdi/çıktı yok.")}</Empty>
        )}
      </Section>
      <Section title={t("Uçlar")}>
        <div className="flex flex-wrap items-center gap-1.5">
          <ZoneLink z={a} onSelect={onSelect} />
          <span className="text-muted">→</span>
          <ZoneLink z={b} onSelect={onSelect} />
        </div>
      </Section>
    </article>
  );
}

function ZoneDetail({
  rec,
  scene,
  z,
  checks,
  onSelect,
}: {
  rec: Recommendation;
  scene: PipelineScene;
  z: SceneZone;
  checks: Check[];
  onSelect: (id: string | null) => void;
}) {
  const { t, catalog } = useI18n();
  const info = nodeInfo(rec, z.nodeId, catalog);
  const color = kindStyle[z.kind].color;
  const logo = info ? primaryLogoId(info.node, rec.delivery.runtime) : undefined;
  const incoming = scene.flows.filter((f) => f.to === z.id);
  const outgoing = scene.flows.filter((f) => f.from === z.id);
  const why = zoneRationale(rec, z, t);
  const lane = scene.lanes.find((l) => l.id === z.lane);
  return (
    <article className="space-y-4 text-sm">
      <Header
        logo={logo ? <ToolLogo id={logo} size={22} /> : <span className="font-mono text-sm font-bold" style={{ color }}>{kindStyle[z.kind].icon}</span>}
        kicker={[info?.kindLabel ?? t("Bölge"), lane ? t(lane.short) : "", z.gate ? t("kapı") : ""].filter(Boolean).join(" · ")}
        title={z.label}
        sub={z.sublabel}
      />
      {info?.description && <p className="leading-relaxed text-muted">{info.description}</p>}
      {why.length > 0 && (
        <Section title={t("Neden hatta?")}>
          <ul className="list-disc space-y-1 pl-4">
            {why.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </Section>
      )}
      <IO input={z.input} output={z.output} />
      {info && info.facts.length > 0 && (
        <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
          {info.facts.map(([k, v]) => (
            <div key={k}>
              <dt className="text-[10px] uppercase tracking-wider text-muted">{k}</dt>
              <dd className="font-medium">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      <Section title={t("Araçlar ({n})", { n: z.tools.length })}>
        {z.tools.length ? (
          <ul className="space-y-1">
            {z.tools.map((tool) => (
              <li key={tool.id}>
                <button
                  onClick={() => onSelect(tool.id)}
                  className="flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left hover:bg-panel-2 focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <ToolLogo id={tool.toolId} size={14} />
                  <span className="flex-1">{tool.name}</span>
                  <StatusBadge status={tool.status} />
                  {tool.assumed && <span className="text-accent-deep" title={t("yan yetenek; doğrulanmalı")}>?</span>}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>{t("Bu bölgede araç yok.")}</Empty>
        )}
      </Section>
      <Checks checks={checks} />
      <Section title={t("Akış##bağlantı")}>
        <FlowList title={t("Gelen")} flows={incoming} scene={scene} side="from" onSelect={onSelect} />
        <FlowList title={t("Giden")} flows={outgoing} scene={scene} side="to" onSelect={onSelect} />
      </Section>
      <Section title={t("Kaynaklar")}>
        {info?.refs.length ? (
          <ul className="space-y-1.5">
            {info.refs.map((r) => (
              <li key={r.resource} className="text-xs">
                <RefChip r={r} /> <span className="text-muted">{r.why}</span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>{t("Bu bölge için katalogda kaynak yok.")}</Empty>
        )}
      </Section>
    </article>
  );
}

/* ------------------------------------------------------------------ */

function Header({ logo, kicker, title, sub }: { logo: React.ReactNode; kicker: string; title: string; sub?: React.ReactNode }) {
  return (
    <header className="flex items-start gap-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-panel shadow-paper ring-1 ring-line">{logo}</span>
      <div className="min-w-0">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">{kicker}</div>
        <h3 className="font-display text-lg font-semibold leading-tight">{title}</h3>
        {sub && <div className="mt-0.5 text-xs text-muted">{sub}</div>}
      </div>
    </header>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h4 className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted">{title}</h4>
      {children}
    </section>
  );
}

const Empty = ({ children }: { children: React.ReactNode }) => <p className="text-xs italic text-muted">{children}</p>;

function IO({ input, output }: { input?: string; output?: string }) {
  const t = useT();
  return (
    <Section title={t("Girdi → çıktı")}>
      {input || output ? (
        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
          <span className="rounded bg-panel-2 px-1.5 py-0.5 ring-1 ring-line">{input ?? "—"}</span>
          <span className="text-accent">→</span>
          <span className="rounded bg-panel-2 px-1.5 py-0.5 ring-1 ring-line">{output ?? "—"}</span>
        </div>
      ) : (
        <Empty>{t("Bu bölge için motorda tanımlı girdi/çıktı yok.")}</Empty>
      )}
    </Section>
  );
}

function Checks({ checks }: { checks: Check[] }) {
  const t = useT();
  return (
    <Section title={t("Önkoşul ve varsayımlar")}>
      {checks.length ? (
        <ul className="space-y-1.5">
          {checks.map((c) => (
            <li key={c.id} className="text-xs leading-relaxed">
              <span className={`mr-1 rounded px-1 py-px text-[9px] font-semibold uppercase ${CHECK_META[c.status].cls}`}>
                {t(CHECK_META[c.status].label)}
              </span>
              {c.text}
              {c.question && <div className="mt-0.5 text-accent-deep">{t("Soru: {question}", { question: c.question })}</div>}
            </li>
          ))}
        </ul>
      ) : (
        <Empty>{t("Bu öğeye bağlı önkoşul veya varsayım yok.")}</Empty>
      )}
    </Section>
  );
}

export function StatusBadge({ status }: { status: "declared" | "recommended" }) {
  const t = useT();
  return status === "declared" ? (
    <span className="rounded bg-panel-2 px-1 text-[9px] font-semibold uppercase text-text ring-1 ring-line">{t("beyan")}</span>
  ) : (
    <span className="rounded border border-dashed border-accent px-1 text-[9px] font-semibold uppercase text-accent-deep">{t("öneri")}</span>
  );
}

function StatusRow({ on, label, text }: { on: boolean; label: string; text: string }) {
  return (
    <div className={`flex gap-2 rounded-md px-2 py-1 text-xs ${on ? "bg-panel-2 ring-1 ring-line" : "text-muted"}`}>
      <span aria-hidden className={on ? "text-env" : "text-muted"}>
        {on ? "●" : "○"}
      </span>
      <span>
        <b className="font-semibold">{label}:</b> {text}
      </span>
    </div>
  );
}

function ZoneLink({ z, onSelect }: { z: SceneZone; onSelect: (id: string) => void }) {
  return (
    <button
      onClick={() => onSelect(z.id)}
      className="rounded-md bg-panel-2 px-2 py-0.5 text-xs ring-1 ring-line hover:ring-accent focus-visible:outline-2 focus-visible:outline-accent"
    >
      {z.label}
    </button>
  );
}

function FlowList({
  title,
  flows,
  scene,
  side,
  onSelect,
}: {
  title: string;
  flows: SceneFlow[];
  scene: PipelineScene;
  side: "from" | "to";
  onSelect: (id: string) => void;
}) {
  if (!flows.length) return null;
  return (
    <div className="mb-1.5">
      <div className="text-[11px] text-muted">{title}</div>
      <ul className="space-y-0.5">
        {flows.map((f) => {
          const other = scene.zones.find((z) => z.id === f[side])!;
          return (
            <li key={f.id}>
              <button
                onClick={() => onSelect(f.id)}
                className="flex w-full items-center gap-2 rounded px-1.5 py-0.5 text-left text-xs hover:bg-panel-2 focus-visible:outline-2 focus-visible:outline-accent"
              >
                <span className="h-0.5 w-4 shrink-0 rounded" style={{ background: edgeKindColor[f.kind] }} />
                <span className="flex-1">{side === "from" ? `${other.label} →` : `→ ${other.label}`}</span>
                {f.label && <span className="truncate font-mono text-[10px] text-muted">{f.label}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
