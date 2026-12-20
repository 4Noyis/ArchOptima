"use client";

import { useState, type ReactNode } from "react";
import { ToolLogo } from "@/components/ToolLogo";
import { catalog } from "@/lib/catalog/client";
import { examples } from "@/lib/examples";
import { categoryLabels, complianceLabels, hostingLabels, runtimeLabels } from "@/lib/labels";
import {
  complianceOptions,
  hostingOptions,
  runtimeOptions,
  techCategories,
  type Hosting,
  type ProfileInput,
  type TechCategory,
} from "@/lib/schema";

type Props = { value: ProfileInput; onChange: (p: ProfileInput) => void; errors: string[] };

const techByCategory = (() => {
  const m = new Map<TechCategory, { id: string; name: string }[]>();
  for (const t of Object.values(catalog.technologies)) {
    m.set(t.category, [...(m.get(t.category) ?? []), { id: t.id, name: t.name }]);
  }
  return m;
})();

const ENV_PRESETS = [
  ["dev", "test", "uat", "prod"],
  ["dev", "prod"],
  ["dev", "qa", "staging", "prod"],
  ["dev", "test", "preprod", "prod"],
];

export function ProfileForm({ value, onChange, errors }: Props) {
  const set = (patch: Partial<ProfileInput>) => onChange({ ...value, ...patch });
  const constraints = value.constraints ?? {};
  const setC = (patch: Partial<NonNullable<ProfileInput["constraints"]>>) =>
    set({ constraints: { ...constraints, ...patch } });
  const techs = new Set(value.technologies ?? []);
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
          value=""
          onChange={(e) => {
            const ex = examples.find((x) => x.id === e.target.value);
            if (ex) onChange(structuredClone(ex.profile));
          }}
        >
          <option value="">Bir örnek profil seç…</option>
          {examples.map((e) => (
            <option key={e.id} value={e.id}>
              {e.title}
            </option>
          ))}
        </select>
      </div>

      <Section n={1} title="Sistem">
        <input
          className="w-full rounded-lg bg-ink px-3 py-2 text-sm ring-1 ring-line placeholder:text-muted/60 focus:outline-none focus:ring-accent"
          placeholder="Uygulama / sistem adı"
          value={value.name ?? ""}
          onChange={(e) => set({ name: e.target.value })}
        />
      </Section>

      <Section n={2} title="Kullanılan teknolojiler" hint="Mevcut araçlarınızı seçin; eksik aşamalar için ArchOptima öneri yapar.">
        {techCategories.map((cat) => (
          <div key={cat} className="mb-3">
            <div className="mb-1.5 text-xs text-muted">{categoryLabels[cat]}</div>
            <Chips
              options={(techByCategory.get(cat) ?? []).map((t) => [t.id, t.name])}
              selected={techs}
              onToggle={toggleTech}
            />
          </div>
        ))}
      </Section>

      <Section n={3} title="Nerede çalışıyor, nereye gidecek?">
        <div className="mb-1.5 text-xs text-muted">Mevcut barındırma (taşıma yoksa boş bırakın)</div>
        <Chips
          options={hostingOptions.map((h) => [h, hostingLabels[h]])}
          selected={new Set(value.current?.hosting ?? [])}
          onToggle={(h) => toggleHosting("current", h as Hosting)}
        />
        <div className="mb-1.5 mt-3 text-xs text-muted">Hedef barındırma</div>
        <Chips
          options={hostingOptions.map((h) => [h, hostingLabels[h]])}
          selected={new Set(value.target?.hosting ?? [])}
          onToggle={(h) => toggleHosting("target", h as Hosting)}
        />
        <div className="mb-1.5 mt-3 text-xs text-muted">Hedef çalışma ortamı</div>
        <Chips
          options={runtimeOptions.map((r) => [r, runtimeLabels[r]])}
          selected={new Set([value.target?.runtime ?? "undecided"])}
          onToggle={(r) => set({ target: { hosting: value.target?.hosting ?? [], runtime: r as ProfileInput["target"]["runtime"] } })}
        />
      </Section>

      <Section n={4} title="Ortamlar (stage)" hint="Sıra, terfi sırasıdır. UAT/preprod/prod geçişleri onaylı kabul edilir.">
        <EnvEditor envs={value.environments ?? []} onChange={(environments) => set({ environments })} />
      </Section>

      <Section n={5} title="Kısıtlar">
        <div className="mb-1.5 text-xs text-muted">Uyumluluk</div>
        <Chips
          options={complianceOptions.map((c) => [c, complianceLabels[c]])}
          selected={new Set(constraints.compliance ?? [])}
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
}: {
  options: (readonly [string, string])[] | [string, string][];
  selected: Set<string>;
  onToggle: (id: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map(([id, label]) => {
        const on = selected.has(id);
        return (
          <button
            key={id}
            type="button"
            aria-pressed={on}
            onClick={() => onToggle(id)}
            className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs transition ${
              on ? "bg-accent/10 text-accent-deep ring-1 ring-accent/50" : "bg-panel text-muted ring-1 ring-line hover:text-text"
            }`}
          >
            <ToolLogo id={id} size={13} className={on ? "" : "opacity-80 grayscale-[35%]"} />
            {label}
          </button>
        );
      })}
    </div>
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
  return (
    <div className="mt-3">
      <div className="mb-1.5 text-xs text-muted">{label}</div>
      <div className="flex rounded-lg bg-ink p-0.5 ring-1 ring-line">
        {options.map(([v, l]) => (
          <button
            key={v}
            type="button"
            onClick={() => onChange(v)}
            className={`flex-1 rounded-md px-2 py-1 text-xs transition ${
              value === v ? "bg-panel text-text shadow-paper ring-1 ring-line" : "text-muted hover:text-text"
            }`}
          >
            {l}
          </button>
        ))}
      </div>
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
