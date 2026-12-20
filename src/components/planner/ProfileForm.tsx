"use client";

import { useMemo, useState, type ReactNode } from "react";
import { ToolLogo } from "@/components/ToolLogo";
import { catalog } from "@/lib/catalog/client";
import { examples } from "@/lib/examples";
import { suggestTechnologies, looseProfile } from "@/lib/engine/suggest";
import { complianceLabels, hostingLabels, runtimeLabels } from "@/lib/labels";
import { GlassGroup, GlassOption } from "@/components/ui/GlassOption";
import { TechPicker } from "./TechPicker";
import {
  complianceOptions,
  hostingOptions,
  runtimeOptions,
  type Hosting,
  type ProfileInput,
} from "@/lib/schema";

type Props = { value: ProfileInput; onChange: (p: ProfileInput) => void; errors: string[] };

const ENV_PRESETS = [
  ["dev", "test", "uat", "prod"],
  ["dev", "prod"],
  ["dev", "qa", "staging", "prod"],
  ["dev", "test", "preprod", "prod"],
];

export function ProfileForm({ value, onChange, errors }: Props) {
  /** Son yüklenen örnek; bundan farklıysa kullanıcı elle değişiklik yapmıştır. */
  const [baseline, setBaseline] = useState(() => JSON.stringify(value));
  const [pending, setPending] = useState<string>("");
  const dirty = JSON.stringify(value) !== baseline;
  const set = (patch: Partial<ProfileInput>) => onChange({ ...value, ...patch });
  const constraints = value.constraints ?? {};
  const setC = (patch: Partial<NonNullable<ProfileInput["constraints"]>>) =>
    set({ constraints: { ...constraints, ...patch } });
  const techs = new Set(value.technologies ?? []);
  const suggestions = useMemo(() => suggestTechnologies(looseProfile(value), catalog), [value]);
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

  return (
    <div className="space-y-6">
      <div>
        <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-muted">Örnekten başla</label>
        <select
          className="w-full rounded-lg bg-ink px-3 py-2 text-sm ring-1 ring-line focus:outline-none focus:ring-accent"
          value={pending}
          onChange={(e) => setPending(e.target.value)}
        >
          <option value="">Bir örnek profil seç…</option>
          {examples.map((e) => (
            <option key={e.id} value={e.id}>
              {e.title}
            </option>
          ))}
        </select>
        {pending && (
          <ExamplePreview
            id={pending}
            dirty={dirty}
            onApply={() => {
              const ex = examples.find((x) => x.id === pending)!;
              const next = structuredClone(ex.profile);
              setBaseline(JSON.stringify(next));
              setPending("");
              onChange(next);
            }}
            onCancel={() => setPending("")}
          />
        )}
      </div>

      <Section n={1} title="Sistem">
        <input
          className="w-full rounded-lg bg-ink px-3 py-2 text-sm ring-1 ring-line placeholder:text-muted/60 focus:outline-none focus:ring-accent"
          placeholder="Uygulama / sistem adı"
          value={value.name ?? ""}
          onChange={(e) => set({ name: e.target.value })}
        />
      </Section>

      <Section n={2} title="Kullanılan teknolojiler" hint="Kategoriyi açın veya arayın; araçların üzerine gelince faydaları görünür. Dil ve kaynak kontrol seçince ★ öneriler açılır.">
        <TechPicker selected={techs} onToggle={toggleTech} suggestions={suggestions} />
      </Section>

      <Section n={3} title="Nerede çalışıyor, nereye gidecek?">
        <FieldLabel multi>Mevcut barındırma (taşıma yoksa boş bırakın)</FieldLabel>
        <Chips
          options={hostingOptions.map((h) => [h, hostingLabels[h]])}
          selected={new Set(value.current?.hosting ?? [])}
          label="Mevcut barındırma"
          onToggle={(h) => toggleHosting("current", h as Hosting)}
        />
        <FieldLabel multi className="mt-3">Hedef barındırma</FieldLabel>
        <Chips
          options={hostingOptions.map((h) => [h, hostingLabels[h]])}
          selected={new Set(value.target?.hosting ?? [])}
          label="Hedef barındırma"
          onToggle={(h) => toggleHosting("target", h as Hosting)}
        />
        {(value.target?.hosting?.length ?? 0) > 1 && (
          <Segment
            label="Birden fazla hedef ne anlama geliyor?"
            value={value.target?.mode ?? "unknown"}
            options={[
              ["alternatives", "Alternatifler (biri seçilecek)"],
              ["hybrid", "Birlikte (hibrit)"],
              ["unknown", "Bilmiyorum"],
            ]}
            onChange={(m) => set({ target: { ...value.target!, mode: m as "unknown" } })}
          />
        )}
        <FieldLabel className="mt-3">Hedef çalışma ortamı</FieldLabel>
        <Chips
          options={runtimeOptions.map((r) => [r, runtimeLabels[r]])}
          selected={new Set([value.target?.runtime ?? "undecided"])}
          type="radio"
          name="target-runtime"
          label="Hedef çalışma ortamı"
          onToggle={(r) =>
            set({ target: { ...value.target, hosting: value.target?.hosting ?? [], runtime: r as ProfileInput["target"]["runtime"] } })
          }
        />
        <Segment
          label="Kullanabileceğiniz bir Kubernetes/OpenShift kümesi var mı?"
          value={value.existing?.cluster ?? "unknown"}
          options={[
            ["yes", "Var"],
            ["no", "Yok"],
            ["unknown", "Bilmiyorum"],
          ]}
          onChange={(c) => set({ existing: { cluster: c as "unknown" } })}
        />
        <p className="mt-1 text-[11px] text-muted">&ldquo;Bilmiyorum&rdquo; hiçbir zaman &ldquo;yok&rdquo; sayılmaz; öneride doğrulama sorusu olarak çıkar.</p>
        <Conflicts value={value} />
      </Section>

      <Section
        n={4}
        title="Ortamlar (stage)"
        hint="Sıra, terfi sırasıdır; son ortam prod kabul edilir. UAT/preprod/prod geçişleri onaylı kabul edilir. Test/staging ortamı yoksa DAST gibi aşamalar başka ortama kayar ve öneride not edilir."
      >
        <EnvEditor envs={value.environments ?? []} onChange={(environments) => set({ environments })} />
      </Section>

      <Section n={5} title="Kısıtlar">
        <FieldLabel multi>Uyumluluk (yoksa boş bırakın)</FieldLabel>
        <Chips
          options={complianceOptions.map((c) => [c, complianceLabels[c]])}
          selected={new Set(constraints.compliance ?? [])}
          label="Uyumluluk"
          onToggle={(c) => {
            const cur = constraints.compliance ?? [];
            const k = c as (typeof complianceOptions)[number];
            setC({ compliance: cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k] });
          }}
        />
        <Segment
          label="Ekip büyüklüğü"
          value={constraints.teamSize ?? "medium"}
          options={[["small", "Küçük (≤8)"], ["medium", "Orta"], ["large", "Büyük (çok ekip)"]]}
          onChange={(v) => setC({ teamSize: v as "small" })}
        />
        <Segment
          label="Erişilebilirlik"
          value={constraints.availability ?? "standard"}
          options={[["standard", "Standart"], ["high", "Yüksek"], ["mission-critical", "Kritik"]]}
          onChange={(v) => setC({ availability: v as "standard" })}
        />
        <Segment
          label="Bütçe"
          value={constraints.budget ?? "medium"}
          options={[["low", "Düşük"], ["medium", "Orta"], ["high", "Yüksek"]]}
          onChange={(v) => setC({ budget: v as "low" })}
        />
        <Segment
          label="Sürüm sıklığı"
          value={constraints.releaseFrequency ?? "weekly"}
          options={[["monthly", "Aylık"], ["weekly", "Haftalık"], ["daily", "Günlük"], ["on-demand", "İsteğe bağlı"]]}
          onChange={(v) => setC({ releaseFrequency: v as "weekly" })}
        />
      </Section>

      {errors.length > 0 && (
        <ul className="rounded-lg bg-gate/10 p-3 text-xs text-gate ring-1 ring-gate/30">
          {errors.map((e) => (
            <li key={e}>• {e}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Section({ n, title, hint, children }: { n: number; title: string; hint?: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold">
        <span className="grid h-5 w-5 place-items-center rounded bg-accent/15 font-mono text-[10px] text-accent">{n}</span>
        {title}
      </h3>
      {hint && <p className="mb-2 text-xs text-muted">{hint}</p>}
      <div className="mt-2">{children}</div>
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
}: {
  options: (readonly [string, string])[] | [string, string][];
  selected: Set<string>;
  onToggle: (id: string) => void;
  type?: "radio" | "checkbox";
  name?: string;
  label?: string;
}) {
  return (
    <GlassGroup row label={label} kind={type}>
      {options.map(([id, text], i) => {
        const on = selected.has(id);
        return (
          <GlassOption key={id} type={type} name={name} checked={on} tone={i} onChange={() => onToggle(id)}>
            <ToolLogo id={id} size={14} className={on ? "" : "opacity-75 grayscale-[35%]"} />
            {text}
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
              <button type="button" aria-label={`${e} sola taşı`} onClick={() => move(i, -1)} className="text-env/60 hover:text-env">
                ‹
              </button>
              {e}
              <button type="button" aria-label={`${e} sağa taşı`} onClick={() => move(i, 1)} className="text-env/60 hover:text-env">
                ›
              </button>
              <button
                type="button"
                aria-label={`${e} sil`}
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
          placeholder="ortam ekle (ör. sit)"
          className="min-w-0 flex-1 rounded-lg bg-ink px-2.5 py-1.5 text-xs ring-1 ring-line focus:outline-none focus:ring-accent"
        />
        <button type="button" onClick={add} className="rounded-lg px-2.5 text-xs text-muted ring-1 ring-line hover:text-text">
          Ekle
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
  return (
    <div className={`mb-1.5 flex items-baseline justify-between gap-2 text-xs text-muted ${className}`}>
      <span>{children}</span>
      <span className="shrink-0 text-[10px] italic text-muted/80">
        {multi ? "▢ birden fazla seçebilirsiniz" : "◯ birini seçin"}
      </span>
    </div>
  );
}

/** Örnek profilin hangi alanları dolduracağını gösterir; onay olmadan seçimlerin üzerine yazmaz. */
function ExamplePreview({ id, dirty, onApply, onCancel }: { id: string; dirty: boolean; onApply: () => void; onCancel: () => void }) {
  const ex = examples.find((x) => x.id === id);
  if (!ex) return null;
  const p = ex.profile;
  const names = (p.technologies ?? []).map((t) => catalog.technologies[t]?.name ?? t);
  const rows: [string, string][] = [
    ["Teknolojiler", `${names.length}: ${names.slice(0, 6).join(", ")}${names.length > 6 ? "…" : ""}`],
    ["Mevcut", (p.current?.hosting ?? []).map((h) => hostingLabels[h]).join(", ") || "—"],
    ["Hedef", `${(p.target?.hosting ?? []).map((h) => hostingLabels[h]).join(", ")} · ${runtimeLabels[p.target?.runtime ?? "undecided"]}`],
    ["Ortamlar", (p.environments ?? []).join(" → ")],
    ["Uyumluluk", (p.constraints?.compliance ?? []).map((c) => complianceLabels[c]).join(", ") || "—"],
  ];
  return (
    <div className="mt-2 rounded-lg bg-panel-2 p-3 text-xs ring-1 ring-line">
      <div className="mb-1.5 font-semibold">{ex.title} şunları dolduracak:</div>
      <dl className="grid grid-cols-[80px_minmax(0,1fr)] gap-x-2 gap-y-0.5">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {dirty && <p className="mt-2 text-gate">Elle yaptığınız seçimler bu örnekle değiştirilecek.</p>}
      <div className="mt-2 flex gap-2">
        <button type="button" onClick={onApply} className="rounded-md bg-accent px-2.5 py-1 font-medium text-white hover:bg-accent-deep">
          {dirty ? "Üzerine yaz ve uygula" : "Uygula"}
        </button>
        <button type="button" onClick={onCancel} className="rounded-md px-2.5 py-1 text-muted ring-1 ring-line hover:text-text">
          Vazgeç
        </button>
      </div>
    </div>
  );
}

/** Birbiriyle çelişen seçimler için alanın yanında düzeltme önerisi. */
function Conflicts({ value }: { value: ProfileInput }) {
  const out: string[] = [];
  const hosting = value.target?.hosting ?? [];
  const runtime = value.target?.runtime ?? "undecided";
  const techs = new Set(value.technologies ?? []);
  const cloud = hosting.some((h) => ["aws", "azure", "gcp"].includes(h));
  const onprem = hosting.some((h) => h.startsWith("onprem"));
  if (runtime === "managed-containers" && !cloud)
    out.push("Yönetilen konteyner servisi bulut gerektirir; hedefe AWS/Azure/GCP ekleyin veya çalışma ortamını değiştirin.");
  if (runtime === "serverless" && !cloud) out.push("Sunucusuz çalışma ortamı bulut gerektirir.");
  if (runtime === "windows-iis" && hosting.length && hosting.every((h) => h === "onprem-linux" || h === "onprem-rhel"))
    out.push("Windows/IIS hedefi seçildi ama hedef barındırma yalnız Linux; Windows sunucu ekleyin.");
  if (runtime === "serverless" && techs.has("dotnet-framework")) out.push(".NET Framework sunucusuz platformlarda çalışmaz.");
  if (cloud && onprem && (value.target?.mode ?? "unknown") === "unknown")
    out.push("Hem bulut hem şirket içi hedef seçildi; yukarıda bunların alternatif mi, hibrit mi olduğunu belirtin.");
  if (!out.length) return null;
  return (
    <ul className="mt-2 space-y-1 rounded-lg bg-gate/10 p-2.5 text-[11px] text-gate ring-1 ring-gate/30">
      {out.map((x) => (
        <li key={x}>⚠ {x}</li>
      ))}
    </ul>
  );
}
