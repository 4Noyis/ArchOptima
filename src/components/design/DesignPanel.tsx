"use client";

import { useState } from "react";
import { RefChip } from "@/components/results/RefChip";
import { useT } from "@/i18n/context";
import { TIER_ORDER, tierLabels, type DesignPick, type DesignResult } from "@/lib/engine/design";

/**
 * Sistem tasarımı (backend) önerileri: hangi yapı taşı, neden (hangi cevaptan),
 * faydaları, ödünleşimleri, kaynakları ve kamuya açık yazılarda kimin kullandığı.
 */
export function DesignPanel({ result, onEditNeeds }: { result: DesignResult; onEditNeeds: () => void }) {
  const t = useT();
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="space-y-4 text-sm">
      <p className="text-[13px] leading-relaxed text-muted">
        {t("Uygulamanın backend tarafı için yapı taşları. Her öneri, Profil'deki “Uygulama ihtiyaçları” ve kısıt cevaplarınızdan gelir; seçenekler örnektir, ürün önerisi değildir.")}
      </p>
      {result.needsTraits && (
        <div className="rounded-lg bg-gate/8 p-3 text-[13px] ring-1 ring-gate/25">
          <p>{t("Uygulama ihtiyaçları henüz seçilmedi; öneriler yalnız ölçek ve erişilebilirlik kısıtlarından geliyor.")}</p>
          <button type="button" onClick={onEditNeeds} className="mt-1.5 font-medium text-accent-deep hover:underline">
            {t("İhtiyaçları seç →")}
          </button>
        </div>
      )}
      {result.picks.length > 0 && <Schematic picks={result.picks} />}
      {result.picks.length === 0 && !result.needsTraits && <p className="text-muted">{t("Bu cevaplarla ek bir yapı taşı gerekmiyor.")}</p>}
      <ul className="space-y-2">
        {result.picks.map((p) => (
          <li key={p.block.id}>
            <BlockCard pick={p} open={open === p.block.id} onToggle={() => setOpen(open === p.block.id ? null : p.block.id)} />
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted">{t("Kurallar taslaktır; alan uzmanı incelemesi bekliyor. Kitap bölümleri künye düzeyinde verilmiştir.")}</p>
    </div>
  );
}

/** İstek yolunu soldan sağa katmanlarla gösteren sade şema. */
export function Schematic({ picks, wide }: { picks: DesignPick[]; wide?: boolean }) {
  const t = useT();
  const tiers = TIER_ORDER.map((tier) => ({ tier, items: picks.filter((p) => p.block.tier === tier) }));
  const col = (label: string, items: string[], accent?: boolean) => (
    <div className={`min-w-0 rounded-lg p-2 ring-1 ${accent ? "bg-accent/8 ring-accent/30" : "bg-panel-2 ring-line"}`}>
      <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-wider text-muted">{label}</div>
      <ul className="space-y-1">
        {items.map((n) => (
          <li key={n} className="rounded bg-panel px-1.5 py-1 text-xs leading-snug ring-1 ring-line">
            {n}
          </li>
        ))}
      </ul>
    </div>
  );
  return (
    <figure aria-label={t("Sistem tasarımı şeması")} className={`grid gap-1.5 ${wide ? "md:grid-cols-6" : "grid-cols-2"}`}>
      {col(t("İstemci"), [t("Web / mobil")])}
      {tiers.slice(0, 2).map(({ tier, items }) => items.length > 0 && <div key={tier}>{col(t(tierLabels[tier]), items.map((p) => p.block.name), true)}</div>)}
      {col(t("Uygulama"), [t("Uygulama servisleri"), ...tiers[2].items.map((p) => p.block.name)], tiers[2].items.length > 0)}
      {col(t("Veri"), [t("Birincil veritabanı"), ...tiers[3].items.map((p) => p.block.name)], tiers[3].items.length > 0)}
      {tiers[4].items.length > 0 && col(t("Asenkron"), [...tiers[4].items.map((p) => p.block.name), t("İşçiler / tüketiciler")], true)}
      <figcaption className="col-span-full text-[11px] text-muted">{t("Vurgulu kutular bu profil için önerilen yapı taşları; diğerleri her sistemde bulunan temel parçalar.")}</figcaption>
    </figure>
  );
}

function BlockCard({ pick, open, onToggle }: { pick: DesignPick; open: boolean; onToggle: () => void }) {
  const t = useT();
  const b = pick.block;
  return (
    <div className="rounded-lg bg-panel ring-1 ring-line">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-start gap-2 p-3 text-left hover:bg-panel-2/60 focus-visible:outline-2 focus-visible:outline-accent"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{b.name}</span>
          <span className="mt-0.5 block text-[13px] leading-snug text-muted">{pick.reasons[0].why}</span>
        </span>
        <span className="shrink-0 rounded bg-panel-2 px-1.5 py-0.5 text-[10.5px] text-muted ring-1 ring-line">{t(tierLabels[b.tier])}</span>
      </button>
      {open && (
        <div className="space-y-3 border-t border-line p-3 text-[13px]">
          <p className="leading-relaxed">{b.summary}</p>
          <Part title={t("Neden önerildi")}>
            <ul className="space-y-1">
              {pick.reasons.map((r) => (
                <li key={r.when}>
                  {r.why} <code className="font-mono text-[10.5px] text-muted">({r.when})</code>
                </li>
              ))}
            </ul>
          </Part>
          <div className="grid gap-3 sm:grid-cols-2">
            <Part title={t("Faydalar")}>
              <ul className="list-disc space-y-0.5 pl-4">
                {b.benefits.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </Part>
            <Part title={t("Ödünleşimler")}>
              <ul className="list-disc space-y-0.5 pl-4">
                {b.tradeoffs.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </Part>
          </div>
          {b.options.length > 0 && (
            <Part title={t("Yaygın seçenekler")}>
              <p className="text-muted">{b.options.join(" · ")}</p>
            </Part>
          )}
          {pick.seenAt.length > 0 && (
            <Part title={t("Kim kullanıyor (kamuya açık yazılara göre)")}>
              <ul className="space-y-1.5">
                {pick.seenAt.map((s) => (
                  <li key={s.company + s.resource}>
                    <b>
                      {s.company} ({s.year})
                    </b>
                    : {s.note} <RefChip r={s.ref} />
                  </li>
                ))}
              </ul>
            </Part>
          )}
          <Part title={t("Kaynaklar")}>
            <div className="flex flex-wrap gap-1">
              {pick.refs.map((r) => (
                <RefChip key={r.resource + (r.section ?? "")} r={r} />
              ))}
            </div>
          </Part>
        </div>
      )}
    </div>
  );
}

function Part({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-wider text-muted">{title}</div>
      {children}
    </div>
  );
}
