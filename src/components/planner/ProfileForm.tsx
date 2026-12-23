"use client";

import { useMemo, useState, type ReactNode } from "react";
import { ToolLogo } from "@/components/ToolLogo";
import { useCatalog, useT } from "@/i18n/context";
import { m } from "@/i18n/core";
import { examples, localizeExample } from "@/lib/examples";
import { suggestTechnologies, looseProfile } from "@/lib/engine/suggest";
import { complianceLabels, designScaleLabels, designTraitLabels, hostingLabels, runtimeLabels } from "@/lib/labels";
import { GlassGroup, GlassOption } from "@/components/ui/GlassOption";
import { TechPicker } from "./TechPicker";
import { RefChip } from "@/components/results/RefChip";
import { resolveRef } from "@/lib/engine/recommend";
import { IssueList, OptionMark, optionUi } from "./Compat";
import { checkCompat, previewOptions, type OptionVerdict } from "@/lib/engine/compat";
import {
  complianceOptions,
  designScales,
  designTraits,
  type DesignTrait,
  hostingOptions,
  runtimeOptions,
  type Hosting,
  type ProfileInput,
} from "@/lib/schema";

type Props = { value: ProfileInput; onChange: (p: ProfileInput) => void; errors: string[]; onStartWizard?: () => void };

const ENV_PRESETS = [
  ["dev", "test", "uat", "prod"],
  ["dev", "prod"],
  ["dev", "qa", "staging", "prod"],
  ["dev", "test", "preprod", "prod"],
];

const TEAM_LABEL = { small: m("ekip küçük"), medium: m("ekip orta"), large: m("ekip büyük") } as const;

export function ProfileForm({ value, onChange, errors, onStartWizard }: Props) {
  const t = useT();
  const catalog = useCatalog();
  /** Akordeon: aynı anda tek bölüm açık (0: hepsi kapalı). */
  const [openSection, setOpenSection] = useState(1);
  /** Son yüklenen örnek; bundan farklıysa kullanıcı elle değişiklik yapmıştır. */
  const [baseline, setBaseline] = useState(() => JSON.stringify(value));
  const [pending, setPending] = useState<string>("");
  const dirty = JSON.stringify(value) !== baseline;
  const set = (patch: Partial<ProfileInput>) => onChange({ ...value, ...patch });
  const constraints = value.constraints ?? {};
  const setC = (patch: Partial<NonNullable<ProfileInput["constraints"]>>) =>
    set({ constraints: { ...constraints, ...patch } });
  const techs = new Set(value.technologies ?? []);
  const loose = useMemo(() => looseProfile(value), [value]);
  const suggestions = useMemo(() => suggestTechnologies(loose, catalog), [loose, catalog]);
  // Uyumluluk: mevcut sorunlar ve her seçeneği açınca doğacak yeni sorunlar.
  const issues = useMemo(() => checkCompat(loose, catalog), [loose, catalog]);
  const verdicts = useMemo(
    () =>
      previewOptions(loose, catalog, [
        ...Object.keys(catalog.technologies).map((id) => `tech:${id}`),
        ...hostingOptions.map((h) => `target:${h}`),
        ...runtimeOptions.map((r) => `runtime:${r}`),
      ]),
    [loose, catalog],
  );
  const toggleTech = (id: string) => {
    const next = new Set(techs);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    set({ technologies: [...next] });
  };
  const toggleHosting = (key: "current" | "target", h: Hosting) => {
    const list = value[key]?.hosting ?? [];
    const next = list.includes(h) ? list.filter((x) => x !== h) : [...list, h];
    set({ [key]: { ...value[key], hosting: next } } as Partial<ProfileInput>);
  };

  const errorCount = issues.filter((i) => i.severity === "error").length;
  const target = value.target?.hosting ?? [];
  const traits = value.design?.traits ?? [];
  const summaries: Record<number, string> = {
    1: techs.size ? [...techs].map((id) => catalog.technologies[id]?.name ?? id).join(", ") : t("Henüz seçilmedi"),
    2: `${(value.current?.hosting ?? []).map((h) => t(hostingLabels[h])).join(", ") || "—"} → ${target.map((h) => t(hostingLabels[h])).join(", ") || t("hedef yok")} · ${t(runtimeLabels[value.target?.runtime ?? "undecided"])}`,
    3: traits.length ? traits.map((id) => t(designTraitLabels[id].label)).join(", ") : t("Seçilmedi (sistem tasarımı önerisi için)"),
    4: (value.environments ?? []).join(" → ") || t("Ortam yok"),
    5: [
      (constraints.compliance ?? []).map((c) => t(complianceLabels[c])).join(", ") || t("Uyumluluk yok"),
      t(TEAM_LABEL[constraints.teamSize ?? "medium"]),
    ].join(" · "),
  };
  const sectionProps = (n: number) => ({ n, open: openSection === n, summary: summaries[n], onToggle: () => setOpenSection(openSection === n ? 0 : n) });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {onStartWizard && (
          <button
            type="button"
            onClick={onStartWizard}
            className="rounded-lg bg-accent px-3 py-2 text-sm font-medium text-white hover:bg-accent-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {t("Adım adım kurulum")}
          </button>
        )}
        <select
          aria-label={t("Örnekten başla")}
          className="min-w-0 flex-1 rounded-lg bg-ink px-3 py-2 text-sm ring-1 ring-line focus:outline-none focus:ring-accent"
          value={pending}
          onChange={(e) => setPending(e.target.value)}
        >
          <option value="">{t("Örnekten başla…")}</option>
          <optgroup label={t("Örnek senaryolar")}>
            {examples
              .filter((e) => !e.company)
              .map((e) => (
                <option key={e.id} value={e.id}>
                  {t(e.title)}
                </option>
              ))}
          </optgroup>
          <optgroup label={t("Şirket mimarileri (kamuya açık yazılara göre, yaklaşık)")}>
            {examples
              .filter((e) => e.company)
              .map((e) => (
                <option key={e.id} value={e.id}>
                  {t(e.title)}
                </option>
              ))}
          </optgroup>
        </select>
      </div>
      {pending && (
        <ExamplePreview
          id={pending}
          dirty={dirty}
          onApply={() => {
            const ex = examples.find((x) => x.id === pending)!;
            const next = structuredClone(localizeExample(ex, t).profile);
            setBaseline(JSON.stringify(next));
            setPending("");
            onChange(next);
          }}
          onCancel={() => setPending("")}
        />
      )}

      <input
        aria-label={t("Uygulama / sistem adı")}
        className="w-full rounded-lg bg-ink px-3 py-2 text-[15px] font-medium ring-1 ring-line placeholder:font-normal placeholder:text-muted/60 focus:outline-none focus:ring-accent"
        placeholder={t("Uygulama / sistem adı")}
        value={value.name ?? ""}
        onChange={(e) => set({ name: e.target.value })}
      />

      {errorCount > 0 && (
        <button
          type="button"
          onClick={() => {
            setOpenSection(2);
            requestAnimationFrame(() => document.getElementById("ao-compat")?.scrollIntoView({ block: "start", behavior: "smooth" }));
          }}
          className="block w-full rounded-lg bg-[#b23a2a]/8 px-3 py-2 text-left text-[13px] text-[#8f2c20] ring-1 ring-[#b23a2a]/30 hover:underline"
        >
          ✕ {t("{n} uyumsuz seçim var; ayrıntı ve düzeltme için tıklayın.", { n: errorCount })}
        </button>
      )}

      <div className="divide-y divide-line overflow-hidden rounded-xl ring-1 ring-line">
        <Section {...sectionProps(1)} title={t("Teknolojiler")} hint={t("Kategoriyi açın veya arayın; araçların üzerine gelince faydaları görünür. Dil ve kaynak kontrol seçince ★ öneriler açılır.")}>
          <TechPicker selected={techs} onToggle={toggleTech} suggestions={suggestions} verdicts={verdicts} />
        </Section>

        <Section {...sectionProps(2)} title={t("Barındırma ve çalışma ortamı")} badge={errorCount || undefined}>
          <FieldLabel multi>{t("Şu an nerede çalışıyor? (taşıma yoksa boş bırakın)")}</FieldLabel>
          <Chips
            options={hostingOptions.map((h) => [h, t(hostingLabels[h])])}
            selected={new Set(value.current?.hosting ?? [])}
            label={t("Mevcut barındırma")}
            onToggle={(h) => toggleHosting("current", h as Hosting)}
          />
          <FieldLabel multi className="mt-4">{t("Nereye gidecek?")}</FieldLabel>
          <Chips
            options={hostingOptions.map((h) => [h, t(hostingLabels[h])])}
            selected={new Set(target)}
            label={t("Hedef barındırma")}
            verdicts={verdicts}
            keyPrefix="target"
            onToggle={(h) => toggleHosting("target", h as Hosting)}
          />
          {target.length > 1 && (
            <Segment
              label={t("Birden fazla hedef ne anlama geliyor?")}
              value={value.target?.mode ?? "unknown"}
              options={[
                ["alternatives", t("Alternatifler (biri seçilecek)")],
                ["hybrid", t("Birlikte (hibrit)")],
                ["unknown", t("Bilmiyorum")],
              ]}
              onChange={(mode) => set({ target: { ...value.target!, mode: mode as "unknown" } })}
            />
          )}
          <FieldLabel className="mt-4">{t("Hedef çalışma ortamı")}</FieldLabel>
          <Chips
            options={runtimeOptions.map((r) => [r, t(runtimeLabels[r])])}
            selected={new Set([value.target?.runtime ?? "undecided"])}
            type="radio"
            name="target-runtime"
            label={t("Hedef çalışma ortamı")}
            verdicts={verdicts}
            keyPrefix="runtime"
            onToggle={(r) =>
              set({ target: { ...value.target, hosting: target, runtime: r as ProfileInput["target"]["runtime"] } })
            }
          />
          <Segment
            label={t("Kullanabileceğiniz bir Kubernetes/OpenShift kümesi var mı?")}
            value={value.existing?.cluster ?? "unknown"}
            options={[
              ["yes", t("Var")],
              ["no", t("Yok")],
              ["unknown", t("Bilmiyorum")],
            ]}
            onChange={(c) => set({ existing: { cluster: c as "unknown" } })}
          />
          <p className="mt-1 text-xs text-muted">{t("“Bilmiyorum” hiçbir zaman “yok” sayılmaz; öneride doğrulama sorusu olarak çıkar.")}</p>
          <div className="mt-3 scroll-mt-24" id="ao-compat">
            <IssueList issues={issues} />
          </div>
        </Section>

        <Section
          {...sectionProps(3)}
          title={t("Uygulama ihtiyaçları")}
          hint={t("Sistem tasarımı önerileri (kuyruk, önbellek, CDN, bölümleme…) bu cevaplardan çıkar. Emin olmadıklarınızı boş bırakın.")}
        >
          <FieldLabel multi>{t("Uygulamanız için hangileri geçerli?")}</FieldLabel>
          <TraitPicker value={traits} onChange={(next) => set({ design: { traits: next, scale: value.design?.scale ?? "unknown" } })} />
          <Segment
            label={t("Beklenen ölçek")}
            value={value.design?.scale ?? "unknown"}
            options={designScales.map((sc) => [sc, t(designScaleLabels[sc])])}
            onChange={(v) => set({ design: { traits, scale: v as "unknown" } })}
          />
        </Section>

        <Section
          {...sectionProps(4)}
          title={t("Ortamlar (stage)")}
          hint={t("Sıra, terfi sırasıdır; son ortam prod kabul edilir. UAT/preprod/prod geçişleri onaylı kabul edilir.")}
        >
          <EnvEditor envs={value.environments ?? []} onChange={(environments) => set({ environments })} />
        </Section>

        <Section {...sectionProps(5)} title={t("Kısıtlar")}>
          <FieldLabel multi>{t("Uyumluluk (yoksa boş bırakın)")}</FieldLabel>
          <Chips
            options={complianceOptions.map((c) => [c, t(complianceLabels[c])])}
            selected={new Set(constraints.compliance ?? [])}
            label={t("Uyumluluk")}
            onToggle={(c) => {
              const cur = constraints.compliance ?? [];
              const k = c as (typeof complianceOptions)[number];
              setC({ compliance: cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k] });
            }}
          />
          <Segment
            label={t("Ekip büyüklüğü")}
            value={constraints.teamSize ?? "medium"}
            options={[["small", t("Küçük (≤8)")], ["medium", t("Orta")], ["large", t("Büyük (çok ekip)")]]}
            onChange={(v) => setC({ teamSize: v as "small" })}
          />
          <Segment
            label={t("Erişilebilirlik")}
            value={constraints.availability ?? "standard"}
            options={[["standard", t("Standart")], ["high", t("Yüksek")], ["mission-critical", t("Kritik")]]}
            onChange={(v) => setC({ availability: v as "standard" })}
          />
          <Segment
            label={t("Bütçe")}
            value={constraints.budget ?? "medium"}
            options={[["low", t("Düşük")], ["medium", t("Orta")], ["high", t("Yüksek")]]}
            onChange={(v) => setC({ budget: v as "low" })}
          />
          <Segment
            label={t("Sürüm sıklığı")}
            value={constraints.releaseFrequency ?? "weekly"}
            options={[["monthly", t("Aylık")], ["weekly", t("Haftalık")], ["daily", t("Günlük")], ["on-demand", t("İsteğe bağlı")]]}
            onChange={(v) => setC({ releaseFrequency: v as "weekly" })}
          />
        </Section>
      </div>

      {errors.length > 0 && (
        <ul className="rounded-lg bg-gate/10 p-3 text-sm text-gate ring-1 ring-gate/30">
          {errors.map((e) => (
            <li key={e}>• {e}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Uygulama ihtiyaçları: her seçeneğin altında kısa açıklama. */
export function TraitPicker({ value, onChange }: { value: DesignTrait[]; onChange: (next: DesignTrait[]) => void }) {
  const t = useT();
  return (
    <GlassGroup label={t("Uygulama ihtiyaçları")} kind="checkbox">
      {designTraits.map((trait, i) => (
        <GlassOption
          key={trait}
          type="checkbox"
          checked={value.includes(trait)}
          tone={i}
          onChange={() => onChange(value.includes(trait) ? value.filter((x) => x !== trait) : [...value, trait])}
        >
          <span className="flex flex-col items-start">
            <span>{t(designTraitLabels[trait].label)}</span>
            <span className="text-xs font-normal text-muted">{t(designTraitLabels[trait].hint)}</span>
          </span>
        </GlassOption>
      ))}
    </GlassGroup>
  );
}

/** Akordeon bölüm: kapalıyken seçimlerin tek satırlık özeti görünür. */
function Section({
  n,
  title,
  hint,
  open,
  summary,
  badge,
  onToggle,
  children,
}: {
  n: number;
  title: string;
  hint?: string;
  open: boolean;
  summary: string;
  badge?: number;
  onToggle: () => void;
  children: ReactNode;
}) {
  const id = `ao-sec-${n}`;
  return (
    <section className="bg-panel">
      <h3>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={id}
          className="flex w-full items-start gap-3 px-3.5 py-3 text-left hover:bg-panel-2/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
        >
          <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md bg-accent/15 font-mono text-xs text-accent">{n}</span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2 text-[15px] font-semibold">
              {title}
              {!!badge && <span className="rounded bg-[#b23a2a]/12 px-1.5 text-[11px] font-semibold text-[#8f2c20]">✕ {badge}</span>}
            </span>
            {!open && <span className="mt-0.5 block truncate text-[13px] text-muted">{summary}</span>}
          </span>
          <span aria-hidden className={`mt-1 text-xs text-muted transition-transform ${open ? "rotate-90" : ""}`}>
            ▶
          </span>
        </button>
      </h3>
      <div id={id} hidden={!open} className="px-3.5 pb-4">
        {hint && <p className="mb-3 text-[13px] leading-relaxed text-muted">{hint}</p>}
        {children}
      </div>
    </section>
  );
}

function Chips({
  options,
  selected,
  onToggle,
  type = "checkbox",
  name,
  label,
  verdicts,
  keyPrefix,
}: {
  options: (readonly [string, string])[] | [string, string][];
  selected: Set<string>;
  onToggle: (id: string) => void;
  type?: "radio" | "checkbox";
  name?: string;
  label?: string;
  /** Uyumluluk: `${keyPrefix}:${id}` anahtarıyla seçenek kararları. */
  verdicts?: Map<string, OptionVerdict>;
  keyPrefix?: string;
}) {
  const t = useT();
  return (
    <GlassGroup row label={label} kind={type}>
      {options.map(([id, text], i) => {
        const on = selected.has(id);
        const key = `${keyPrefix}:${id}`;
        const ui = optionUi(keyPrefix ? verdicts?.get(key) : undefined, on, t);
        const descId = `ao-why-${key.replace(/[^a-z0-9]+/gi, "-")}`;
        return (
          <GlassOption
            key={id}
            type={type}
            name={name}
            checked={on}
            tone={i}
            onChange={() => onToggle(id)}
            blocked={ui.blocked}
            flag={ui.flag}
            describedBy={ui.flag ? descId : undefined}
            title={ui.long}
          >
            <ToolLogo id={id} size={14} className={on ? "" : "opacity-75 grayscale-[35%]"} />
            {text}
            <OptionMark id={descId} ui={ui} />
          </GlassOption>
        );
      })}
    </GlassGroup>
  );
}

function Segment({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: [string, string][];
  onChange: (v: string) => void;
}) {
  const name = `segment-${label}`;
  return (
    <div className="mt-3">
      <FieldLabel>{label}</FieldLabel>
      <GlassGroup row label={label} kind="radio">
        {options.map(([v, l], i) => (
          <GlassOption key={v} name={name} checked={value === v} tone={i} onChange={() => onChange(v)}>
            {l}
          </GlassOption>
        ))}
      </GlassGroup>
    </div>
  );
}

function EnvEditor({ envs, onChange }: { envs: string[]; onChange: (e: string[]) => void }) {
  const t = useT();
  const [draft, setDraft] = useState("");
  const move = (i: number, d: -1 | 1) => {
    const next = [...envs];
    const j = i + d;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const add = () => {
    const v = draft.trim().toLowerCase();
    if (v && !envs.includes(v)) onChange([...envs, v]);
    setDraft("");
  };
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-1">
        {envs.map((e, i) => (
          <span key={e} className="flex items-center gap-1">
            <span className="flex items-center gap-1 rounded-md bg-env/10 py-1 pl-2 pr-1 text-xs text-env ring-1 ring-env/30">
              <button type="button" aria-label={t("{env} sola taşı", { env: e })} onClick={() => move(i, -1)} className="text-env/60 hover:text-env">
                ‹
              </button>
              {e}
              <button type="button" aria-label={t("{env} sağa taşı", { env: e })} onClick={() => move(i, 1)} className="text-env/60 hover:text-env">
                ›
              </button>
              <button
                type="button"
                aria-label={t("{env} sil", { env: e })}
                onClick={() => onChange(envs.filter((x) => x !== e))}
                className="ml-0.5 text-env/60 hover:text-gate"
              >
                ×
              </button>
            </span>
            {i < envs.length - 1 && <span className="text-muted">→</span>}
          </span>
        ))}
      </div>
      <div className="flex gap-1.5">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), add())}
          placeholder={t("ortam ekle (ör. sit)")}
          className="min-w-0 flex-1 rounded-lg bg-ink px-2.5 py-1.5 text-xs ring-1 ring-line focus:outline-none focus:ring-accent"
        />
        <button type="button" onClick={add} className="rounded-lg px-2.5 text-xs text-muted ring-1 ring-line hover:text-text">
          {t("Ekle")}
        </button>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {ENV_PRESETS.map((p) => (
          <button
            key={p.join()}
            type="button"
            onClick={() => onChange(p)}
            className="rounded px-1.5 py-0.5 font-mono text-[10px] text-muted ring-1 ring-line hover:text-text"
          >
            {p.join(" → ")}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Alan başlığı + tekli/çoklu seçim ipucu. */
function FieldLabel({ children, multi, className = "" }: { children: ReactNode; multi?: boolean; className?: string }) {
  const t = useT();
  return (
    <div className={`mb-2 flex items-baseline justify-between gap-2 text-[13px] font-medium text-text/80 ${className}`}>
      <span>{children}</span>
      <span className="shrink-0 text-[11px] font-normal italic text-muted/80">
        {multi ? t("▢ birden fazla seçebilirsiniz") : t("◯ birini seçin")}
      </span>
    </div>
  );
}

/** Örnek profilin hangi alanları dolduracağını gösterir; onay olmadan seçimlerin üzerine yazmaz. */
function ExamplePreview({ id, dirty, onApply, onCancel }: { id: string; dirty: boolean; onApply: () => void; onCancel: () => void }) {
  const t = useT();
  const catalog = useCatalog();
  const ex = examples.find((x) => x.id === id);
  if (!ex) return null;
  const p = ex.profile;
  const names = (p.technologies ?? []).map((tech) => catalog.technologies[tech]?.name ?? tech);
  const rows: [string, string][] = [
    [t("Teknolojiler"), `${names.length}: ${names.slice(0, 6).join(", ")}${names.length > 6 ? "…" : ""}`],
    [t("Mevcut"), (p.current?.hosting ?? []).map((h) => t(hostingLabels[h])).join(", ") || "—"],
    [t("Hedef"), `${(p.target?.hosting ?? []).map((h) => t(hostingLabels[h])).join(", ")} · ${t(runtimeLabels[p.target?.runtime ?? "undecided"])}`],
    [t("Ortamlar"), (p.environments ?? []).join(" → ")],
    [t("Uyumluluk"), (p.constraints?.compliance ?? []).map((c) => t(complianceLabels[c])).join(", ") || "—"],
    [t("İhtiyaçlar"), (p.design?.traits ?? []).map((trait) => t(designTraitLabels[trait].label)).join(", ") || "—"],
  ];
  return (
    <div className="rounded-lg bg-panel-2 p-3 text-[13px] ring-1 ring-line">
      <div className="mb-1.5 font-semibold">{t("{title} şunları dolduracak:", { title: t(ex.title) })}</div>
      {ex.company && (
        <div className="mb-2.5 space-y-2 rounded-md bg-panel p-2.5 ring-1 ring-line">
          <p className="text-xs text-muted">
            {t("{name}'ın {year} tarihli kamuya açık yazılarından çıkarılmış", { name: ex.company.name, year: ex.company.year })}{" "}
            <b className="text-text">{t("yaklaşık")}</b> {t("profil.")} {t("Şirketin onayladığı ya da bugünkü mimarisi değildir.")}
          </p>
          <div>
            <div className="mb-0.5 text-[11px] font-semibold uppercase tracking-wider text-muted">{t("Yazılarda geçen")}</div>
            <ul className="list-disc space-y-0.5 pl-4">
              {ex.company.facts.map((f) => (
                <li key={f}>{t(f)}</li>
              ))}
            </ul>
          </div>
          <div>
            <div className="mb-0.5 text-[11px] font-semibold uppercase tracking-wider text-gate">{t("Varsayımlar")}</div>
            <ul className="list-disc space-y-0.5 pl-4 text-muted">
              {ex.company.assumptions.map((f) => (
                <li key={f}>{t(f)}</li>
              ))}
            </ul>
          </div>
          <div className="flex flex-wrap gap-1">
            {ex.company.refs.map((r) => (
              <RefChip key={r} r={resolveRef(catalog, { resource: r, why: t("{name} profilinin dayandığı yazı.", { name: ex.company!.name }) })} />
            ))}
          </div>
        </div>
      )}
      <dl className="grid grid-cols-[88px_minmax(0,1fr)] gap-x-2 gap-y-0.5">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {dirty && <p className="mt-2 text-gate">{t("Elle yaptığınız seçimler bu örnekle değiştirilecek.")}</p>}
      <div className="mt-2 flex gap-2">
        <button type="button" onClick={onApply} className="rounded-md bg-accent px-2.5 py-1 font-medium text-white hover:bg-accent-deep">
          {dirty ? t("Üzerine yaz ve uygula") : t("Uygula")}
        </button>
        <button type="button" onClick={onCancel} className="rounded-md px-2.5 py-1 text-muted ring-1 ring-line hover:text-text">
          {t("Vazgeç")}
        </button>
      </div>
    </div>
  );
}
