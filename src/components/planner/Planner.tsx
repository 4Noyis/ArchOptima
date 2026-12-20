"use client";

import { useMemo, useState } from "react";
import { RecommendationDetail } from "@/components/results/RecommendationDetail";
import { catalog } from "@/lib/catalog/client";
import { recommend } from "@/lib/engine/recommend";
import { examples } from "@/lib/examples";
import { archetypeMeta } from "@/lib/labels";
import { ProfileSchema, type ProfileInput } from "@/lib/schema";
import { ToolLogo } from "@/components/ToolLogo";
import { ProfileForm } from "./ProfileForm";

const FIELD_LABEL: Record<string, string> = {
  "target.hosting": "En az bir hedef barındırma seçin.",
  environments: "En az bir ortam ekleyin.",
};

export function Planner() {
  const [profile, setProfile] = useState<ProfileInput>(() => structuredClone(examples[0].profile));
  const [selected, setSelected] = useState(0);

  const parsed = useMemo(() => ProfileSchema.safeParse(profile), [profile]);
  const result = useMemo(() => (parsed.success ? recommend(parsed.data, catalog) : null), [parsed]);
  const errors = parsed.success
    ? []
    : parsed.error.issues.map((i) => FIELD_LABEL[i.path.join(".")] ?? `${i.path.join(".")}: ${i.message}`);

  const recs = result?.recommendations ?? [];
  const active = recs[Math.min(selected, recs.length - 1)];

  return (
    <div className="mx-auto grid w-full max-w-[1600px] gap-6 px-5 py-6 lg:grid-cols-[380px_minmax(0,1fr)]">
      <aside className="lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto lg:pr-2">
        <div className="rounded-2xl border border-line bg-panel p-5 shadow-paper">
          <h1 className="font-display text-xl font-semibold tracking-tight">Sisteminizi tanımlayın</h1>
          <p className="mb-5 mt-1 text-xs leading-relaxed text-muted">
            Seçimleriniz değiştikçe öneriler anında güncellenir. Her öneri, kaynak kütüphanesindeki kitap, standart ve
            dokümanlara bağlıdır.
          </p>
          <ProfileForm
            value={profile}
            onChange={(p) => {
              setProfile(p);
              setSelected(0);
            }}
            errors={errors}
          />
        </div>
      </aside>

      <main className="min-w-0 space-y-5">
        {recs.length > 0 && (
          <div>
            <div className="mb-2 flex items-baseline justify-between">
              <h2 className="text-sm font-semibold">
                {recs.length} öneri <span className="font-normal text-muted">· {profile.name || "isimsiz sistem"}</span>
              </h2>
              <span className="text-[11px] text-muted">
                {result!.excluded.length} desen uygun olmadığı için elendi
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              {recs.map((r, i) => {
                const meta = archetypeMeta[r.pattern.archetype];
                const on = r === active;
                return (
                  <button
                    key={r.pattern.id}
                    onClick={() => setSelected(i)}
                    className={`group rounded-xl border p-3 text-left transition ${
                      on ? "border-accent/70 bg-accent/[0.06] shadow-paper" : "border-line bg-panel hover:border-accent/40"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: meta.color }}>
                        {meta.label}
                      </span>
                      <ScoreRing score={r.score} color={meta.color} />
                    </div>
                    <div className="mt-1.5 text-sm font-medium leading-snug">{r.pattern.name}</div>
                    <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-muted">
                      <ToolLogo id={r.delivery.runtime} size={12} />
                      {r.delivery.runtimeLabel}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {r.tools.kept.slice(0, 7).map((t) => (
                        <ToolLogo key={t.id} id={t.id} size={13} />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {active ? (
          <RecommendationDetail rec={active} />
        ) : (
          <div className="grid h-80 place-items-center rounded-2xl border border-dashed border-line text-sm text-muted">
            Öneri üretmek için soldaki zorunlu alanları doldurun.
          </div>
        )}

        {result && result.excluded.length > 0 && (
          <details className="rounded-2xl border border-line bg-panel p-5 text-sm">
            <summary className="cursor-pointer font-semibold">Neden bazı desenler önerilmedi?</summary>
            <ul className="mt-3 space-y-2">
              {result.excluded.map((e) => (
                <li key={e.id}>
                  <span className="font-medium">{e.name}</span>
                  <span className="text-muted"> — {e.reasons.join(" ")}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </main>
    </div>
  );
}

function ScoreRing({ score, color }: { score: number; color: string }) {
  const r = 14;
  const c = 2 * Math.PI * r;
  return (
    <svg width="36" height="36" viewBox="0 0 36 36" aria-label={`Uyum ${score}/100`}>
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
