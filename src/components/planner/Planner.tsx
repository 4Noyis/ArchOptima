"use client";

import { useCallback, useMemo, useState } from "react";
import { ArchitectureDiagram } from "@/components/diagram/ArchitectureDiagram";
import { RecommendationDetail } from "@/components/results/RecommendationDetail";
import { ToolLogo } from "@/components/ToolLogo";
import { LegendPanel } from "@/components/workspace/LegendPanel";
import { PipelineOutline } from "@/components/workspace/PipelineOutline";
import { Rail, SECTION_LABEL, type SectionId } from "@/components/workspace/Rail";
import { SelectionDetail } from "@/components/workspace/SelectionDetail";
import { useCatalog, useT } from "@/i18n/context";
import { m, mAll } from "@/i18n/core";
import { useHandoff } from "@/i18n/handoff";
import { recommend } from "@/lib/engine/recommend";
import { buildScene, findItem } from "@/lib/engine/scene";
import type { RecommendationResult } from "@/lib/engine/types";
import { examples, localizeExample } from "@/lib/examples";
import { archetypeMeta, complianceLabels, hostingLabels, runtimeLabels } from "@/lib/labels";
import { ProfileSchema, type ProfileInput } from "@/lib/schema";
import { checkCompat } from "@/lib/engine/compat";
import { IssueList } from "./Compat";
import { ProfileForm } from "./ProfileForm";
import { DesignPanel, Schematic } from "@/components/design/DesignPanel";
import { recommendDesign } from "@/lib/engine/design";
import { looseProfile } from "@/lib/engine/suggest";
import { SetupWizard, useFirstVisit } from "./SetupWizard";

const FIELD_LABEL: Record<string, string> = mAll({
  "target.hosting": "En az bir hedef barındırma seçin.",
  environments: "En az bir ortam ekleyin.",
});

const MODE_LABEL = mAll({ alternatives: "alternatifler", hybrid: "hibrit", unknown: "anlamı belirtilmedi" });
const CLUSTER_LABEL = { yes: m("var"), no: m("yok"), unknown: m("bilinmiyor") } as const;

/**
 * Çalışma alanı: solda dikey araç şeridi, yanında seçilen bölümün paneli,
 * sağda hat tuvali (2D harita / 3D sahne). Altında ayrıntılı rapor.
 * Öneri motoru ve form aynı kalır; tuval ve paneller aynı hat sahnesini okur.
 */
export function Planner() {
  const t = useT();
  const catalog = useCatalog();
  const [profile, setProfile] = useState<ProfileInput>(() => structuredClone(localizeExample(examples[0], t).profile));
  const [recIndex, setRecIndex] = useState(0);
  /** Son değişiklikten önceki puanlar: "son değişikliğin etkisi" için. */
  const [prev, setPrev] = useState<Map<string, number> | null>(null);
  const [section, setSection] = useState<SectionId>("profile");
  const [panelOpen, setPanelOpen] = useState(true);
  const [selection, setSelection] = useState<string | null>(null);
  // Dil değişince profil ve görünüm korunur; adı değiştirilmemiş örnek, yeni dildeki adını alır.
  const exampleId = examples.find((e) => localizeExample(e, t).profile.name === profile.name)?.id;
  useHandoff("planner", { profile, recIndex, section, exampleId }, (v) => {
    const example = examples.find((e) => e.id === v.exampleId);
    setProfile(example ? { ...v.profile, name: localizeExample(example, t).profile.name } : v.profile);
    setRecIndex(v.recIndex);
    setSection(v.section);
  });

  const parsed = useMemo(() => ProfileSchema.safeParse(profile), [profile]);
  const result = useMemo(() => (parsed.success ? recommend(parsed.data, catalog) : null), [parsed, catalog]);
  const errors = parsed.success
    ? []
    : parsed.error.issues.map((i) => {
        const path = i.path.join(".");
        return FIELD_LABEL[path] ? t(FIELD_LABEL[path]) : `${path}: ${t(i.message)}`;
      });

  // Sistem tasarımı, teslimat hattından bağımsız: profil eksik olsa da (gevşek) çalışır.
  const design = useMemo(() => recommendDesign(looseProfile(profile), catalog), [profile, catalog]);
  const firstVisit = useFirstVisit();
  const [wizardOpen, setWizardOpen] = useState(false);
  const showWizard = wizardOpen || firstVisit.pending;

  const recs = result?.recommendations ?? [];
  const active = recs[Math.min(recIndex, recs.length - 1)];
  const scene = useMemo(() => (active ? buildScene(active, t) : null), [active, t]);
  // Öneri değişince seçim yeni hatta da varsa korunur, yoksa düşer (türetilmiş; ek durum yok).
  const selected = scene && findItem(scene, selection) ? selection : null;

  const select = useCallback((id: string | null) => {
    setSelection(id);
    if (id) {
      setSection("selection");
      setPanelOpen(true);
    }
  }, []);
  const openSection = (id: SectionId) => {
    if (id === section) setPanelOpen((o) => !o);
    else {
      setSection(id);
      setPanelOpen(true);
    }
  };

  return (
    <>
      <div className="flex flex-col lg:h-[calc(100dvh-3.5rem)] lg:flex-row">
        <Rail
          active={section}
          open={panelOpen}
          onChange={openSection}
          badges={{ recs: recs.length || undefined, design: design.picks.length || undefined, pipeline: scene?.zones.length }}
          disabled={{
            selection: selected ? undefined : t("Önce haritadan ya da Hat bölümünden bir öğe seçin"),
            pipeline: scene ? undefined : t("Önce profili tamamlayın"),
          }}
        />

        <aside
          id="ws-panel"
          role="tabpanel"
          aria-labelledby={`ws-tab-${section}`}
          hidden={!panelOpen}
          className="shrink-0 lg:h-full lg:w-[430px] 2xl:w-[470px]"
        >
          <div className="m-2 flex max-h-[70vh] flex-col overflow-hidden rounded-xl border border-line bg-panel shadow-paper lg:h-[calc(100%-1rem)] lg:max-h-none">
            <div className="flex items-center gap-2 border-b border-line px-4 py-2.5">
              <h2 className="font-display text-base font-semibold">{t(SECTION_LABEL[section])}</h2>
              {section === "selection" && (
                <button onClick={() => setSection("pipeline")} className="text-xs text-accent-deep hover:underline">
                  {t("← Hat")}
                </button>
              )}
              <button
                onClick={() => setPanelOpen(false)}
                aria-label={t("Paneli kapat")}
                className="ml-auto rounded p-1 text-muted hover:bg-panel-2 hover:text-text focus-visible:outline-2 focus-visible:outline-accent"
              >
                ✕
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {/* Paneller açık kalır (gizlenir): form durumu ve kaydırma konumu bölüm değişince kaybolmaz. */}
              <div hidden={section !== "profile"}>
                <p className="mb-4 text-xs leading-relaxed text-muted">
                  {t("Seçimleriniz değiştikçe öneriler ve hat anında güncellenir. Her öneri kaynak kütüphanesine bağlıdır.")}
                </p>
                <ProfileForm
                  onStartWizard={() => setWizardOpen(true)}
                  value={profile}
                  onChange={(p) => {
                    setPrev(new Map(recs.map((r) => [r.pattern.id, r.score])));
                    setProfile(p);
                    setRecIndex(0);
                  }}
                  errors={errors}
                />
              </div>
              <div hidden={section !== "recs"}>
                <RecsPanel
                  result={result}
                  activeIndex={recIndex}
                  onPick={setRecIndex}
                  prev={prev}
                  profile={parsed.success ? parsed.data : null}
                  name={profile.name}
                />
              </div>
              <div hidden={section !== "design"}>
                <DesignPanel result={design} onEditNeeds={() => setSection("profile")} />
              </div>
              <div hidden={section !== "pipeline"}>
                {scene ? <PipelineOutline scene={scene} selected={selected} onSelect={select} /> : <NoRec />}
              </div>
              <div hidden={section !== "selection"}>
                {active && scene && selected ? (
                  <SelectionDetail rec={active} scene={scene} selected={selected} onSelect={select} />
                ) : (
                  <p className="text-sm text-muted">{t("Haritada bir aşamaya, araca ya da bağlantıya tıklayın.")}</p>
                )}
              </div>
              <div hidden={section !== "legend"}>
                <LegendPanel />
              </div>
            </div>
          </div>
        </aside>

        <main className="relative h-[68vh] min-h-[460px] min-w-0 flex-none scroll-mt-32 lg:h-full lg:flex-1" aria-label={t("Hat tuvali")}>
          {active && scene ? (
            <ArchitectureDiagram rec={active} scene={scene} selected={selected} onSelect={select} />
          ) : (
            <div className="notebook grid h-full place-items-center p-6 text-center text-sm text-muted">
              {t("Öneri üretmek için Profil bölümündeki zorunlu alanları doldurun.")}
            </div>
          )}
        </main>
      </div>

      {showWizard && (
        <SetupWizard
          onClose={() => {
            firstVisit.done();
            setWizardOpen(false);
          }}
          onFinish={(p) => {
            setPrev(new Map(recs.map((r) => [r.pattern.id, r.score])));
            setProfile(p);
            setRecIndex(0);
            setSection("recs");
            setPanelOpen(true);
            firstVisit.done();
            setWizardOpen(false);
          }}
        />
      )}

      <section id="rapor" aria-label={t("Ayrıntılı rapor")} className="mx-auto w-full max-w-[1600px] space-y-5 px-5 py-8">
        {active && (
          <>
            <h2 className="font-display text-xl font-semibold">{t("Ayrıntılı rapor")}</h2>
            <RecommendationDetail rec={active} runnerUp={recs.find((r) => r !== active)} catalogVersion={result?.catalogVersion} />
          </>
        )}
        {design.picks.length > 0 && (
          <div className="rounded-xl border border-line bg-panel p-5 shadow-paper">
            <h2 className="font-display text-xl font-semibold">{t("Sistem tasarımı (backend)")}</h2>
            <p className="mb-3 mt-1 text-sm text-muted">
              {t("Uygulama ihtiyaçlarınıza göre önerilen yapı taşları. Ayrıntı, neden ve kaynaklar için soldaki")} <b>{t("Tasarım")}</b>{" "}
              {t("bölümünü açın.")}
            </p>
            <Schematic picks={design.picks} wide />
          </div>
        )}
      </section>
    </>
  );
}

function NoRec() {
  const t = useT();
  return <p className="text-sm text-muted">{t("Öneri yok; önce profili tamamlayın.")}</p>;
}

function RecsPanel({
  result,
  activeIndex,
  onPick,
  prev,
  profile,
  name,
}: {
  result: RecommendationResult | null;
  activeIndex: number;
  onPick: (i: number) => void;
  prev: Map<string, number> | null;
  profile: import("@/lib/schema").Profile | null;
  name?: string;
}) {
  const t = useT();
  const recs = result?.recommendations ?? [];
  if (!result || !recs.length) return <NoRec />;
  const active = recs[Math.min(activeIndex, recs.length - 1)];
  return (
    <div className="space-y-4">
      {profile && <InputSummary profile={profile} />}
      {profile && <CompatBanner profile={profile} />}
      {prev && <ChangeEffect prev={prev} recs={recs} />}
      <div>
        <h3 className="text-sm font-semibold">
          {t("{n} öneri", { n: recs.length })} <span className="font-normal text-muted">· {name || t("isimsiz sistem")}</span>
        </h3>
        <p className="mb-2 text-[11px] text-muted">{t("Puan: bu girdilerle göreli uygunluk (olasılık değildir).")}</p>
        <ul className="space-y-2">
          {recs.map((r, i) => {
            const meta = archetypeMeta[r.pattern.archetype];
            const on = r === active;
            return (
              <li key={r.pattern.id}>
                <button
                  onClick={() => onPick(i)}
                  aria-pressed={on}
                  className={`w-full rounded-xl border p-3 text-left transition focus-visible:outline-2 focus-visible:outline-accent ${
                    on ? "border-accent/70 bg-accent/[0.06] shadow-paper" : "border-line bg-panel hover:border-accent/40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: meta.color }}>
                      {t(meta.label)}
                    </span>
                    <ScoreRing score={r.score} color={meta.color} />
                  </div>
                  <div className="text-sm font-medium leading-snug">{r.pattern.name}</div>
                  <div className="mt-1 flex items-center gap-1.5 text-[11px] text-muted">
                    <ToolLogo id={r.delivery.runtime} size={12} />
                    {r.delivery.runtimeLabel} · {t("{n} adım", { n: r.steps.length })}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
        <a href="#rapor" className="mt-3 inline-block text-xs text-accent-deep hover:underline">
          {t("Seçili önerinin ayrıntılı raporu ↓")}
        </a>
      </div>
      {result.excluded.length > 0 && (
        <details className="rounded-lg border border-line p-3 text-sm">
          <summary className="cursor-pointer font-semibold">{t("Neden bazı desenler önerilmedi? ({n})", { n: result.excluded.length })}</summary>
          <ul className="mt-3 space-y-2">
            {result.excluded.map((e) => (
              <li key={e.id}>
                <span className="font-medium">{e.name}</span>
                <ul className="ml-4 list-disc text-xs text-muted">
                  {e.reasons.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
                <details className="ml-4 text-[11px] text-muted/80">
                  <summary className="cursor-pointer">{t("ayrıntı")}</summary>
                  <code className="block whitespace-pre-wrap">{e.rules.join("\n")}</code>
                </details>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function ScoreRing({ score, color }: { score: number; color: string }) {
  const t = useT();
  const r = 14;
  const c = 2 * Math.PI * r;
  return (
    <svg width="36" height="36" viewBox="0 0 36 36" aria-label={t("Göreli uygunluk {score}/100", { score })}>
      <circle cx="18" cy="18" r={r} fill="none" stroke="#e6dccb" strokeWidth="3" />
      <circle
        cx="18"
        cy="18"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="3"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - score / 100)}
        strokeLinecap="round"
        transform="rotate(-90 18 18)"
        style={{ transition: "stroke-dashoffset .6s" }}
      />
      <text x="18" y="22" textAnchor="middle" fontSize="10" fontWeight="600" fill="#2e2823">
        {score}
      </text>
    </svg>
  );
}

function InputSummary({ profile }: { profile: import("@/lib/schema").Profile }) {
  const t = useT();
  const catalog = useCatalog();
  const techs = profile.technologies.map((id) => catalog.technologies[id]?.name ?? id);
  const rows: [string, string][] = [
    [t("Teknolojiler"), techs.join(", ") || "—"],
    [
      t("Barındırma"),
      `${profile.current.hosting.map((h) => t(hostingLabels[h])).join(", ") || "—"} → ${profile.target.hosting.map((h) => t(hostingLabels[h])).join(", ")}${
        profile.target.hosting.length > 1 ? ` (${t(MODE_LABEL[profile.target.mode])})` : ""
      }`,
    ],
    [t("Çalışma ortamı"), t(runtimeLabels[profile.target.runtime])],
    [t("Mevcut küme"), t(CLUSTER_LABEL[profile.existing.cluster])],
    [t("Ortamlar"), profile.environments.join(" → ")],
    [t("Uyumluluk"), profile.constraints.compliance.map((c) => t(complianceLabels[c])).join(", ") || "—"],
  ];
  return (
    <details className="rounded-2xl border border-line bg-panel px-5 py-3 text-xs">
      <summary className="cursor-pointer text-sm font-semibold">
        {t("Girdi özeti")} <span className="font-normal text-muted">{t("· öneriler yalnızca bu bilgilere dayanır")}</span>
      </summary>
      <dl className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-[120px_minmax(0,1fr)]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

function ChangeEffect({ prev, recs }: { prev: Map<string, number>; recs: import("@/lib/engine/types").Recommendation[] }) {
  const t = useT();
  const changes = recs
    .map((r) => ({ name: r.pattern.name, now: r.score, before: prev.get(r.pattern.id) }))
    .filter((c) => c.before !== c.now);
  const dropped = [...prev.keys()].filter((id) => !recs.some((r) => r.pattern.id === id)).length;
  if (!changes.length && !dropped) return <p className="text-[11px] text-muted">{t("Son değişiklik önerileri ve puanları değiştirmedi.")}</p>;
  return (
    <p className="text-[11px] text-muted">
      <span className="font-semibold text-text">{t("Son değişikliğin etkisi:")}</span>{" "}
      {changes
        .map((c) => (c.before === undefined ? t("{name} listeye girdi ({score})", { name: c.name, score: c.now }) : `${c.name} ${c.before} → ${c.now}`))
        .join(" · ")}
      {dropped > 0 && ` · ${t("{n} öneri listeden çıktı", { n: dropped })}`}
    </p>
  );
}

/** Sonuç ekranında: uyumsuz seçimler varsa öneriler bu varsayımla okunmalı. */
function CompatBanner({ profile }: { profile: import("@/lib/schema").Profile }) {
  const t = useT();
  const catalog = useCatalog();
  const issues = checkCompat(profile, catalog);
  if (!issues.length) return null;
  const errors = issues.some((i) => i.severity === "error");
  return (
    <div>
      {errors && (
        <p className="mb-1.5 text-[11px] leading-snug text-muted">
          {t("Uyumsuz seçimler varken öneriler yine üretilir, ancak uyumsuz araçlar hatta kullanılmaz. Önce seçimleri düzeltin.")}
        </p>
      )}
      <IssueList issues={issues} compact />
    </div>
  );
}
