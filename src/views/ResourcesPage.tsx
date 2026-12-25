import type { Metadata } from "next";
import { ResourceBrowser } from "@/components/resources/ResourceBrowser";
import type { Lang } from "@/i18n/core";
import { getI18n } from "@/i18n/server";
import type { Logo } from "@/lib/logos";
import { resourceLogo } from "@/lib/resourceLogos";

export const resourcesMetadata = (lang: Lang): Metadata => {
  const { t } = getI18n(lang);
  return { title: t("Kaynak kütüphanesi — ArchOptima") };
};

export function ResourcesPage({ lang }: { lang: Lang }) {
  const { t, catalog } = getI18n(lang);
  const resources = Object.values(catalog.resources);
  // Her kaynağın kaç desende / aşamada kullanıldığı.
  const usage: Record<string, number> = {};
  const bump = (id: string) => (usage[id] = (usage[id] ?? 0) + 1);
  catalog.patterns.forEach((p) => {
    p.references.forEach((r) => bump(r.resource));
    p.fit.signals.forEach((s) => s.refs.forEach(bump));
  });
  Object.values(catalog.stages).forEach((s) => s.references.forEach((r) => bump(r.resource)));

  // Logolar sunucuda seçilir; tarayıcıya yalnızca kullanılanlar gider.
  const logos: Record<string, Logo> = {};
  for (const r of resources) {
    const logo = resourceLogo(r);
    if (logo) logos[r.id] = logo;
  }

  return (
    <div className="mx-auto w-full max-w-[1200px] px-5 py-8">
      <h1 className="font-display text-3xl font-semibold tracking-tight">{t("Kaynak kütüphanesi")}</h1>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
        {t("ArchOptima'nın her önerisi bu kaynaklardan en az birine dayanır. Kitapların içeriği kopyalanmaz; künye, bölüm referansı ve kendi cümlelerimizle yazılmış özetler tutulur.")}{" "}
        {t("Kaynaklar repoda")} <code className="rounded bg-panel-2 px-1 font-mono text-xs">{"resources/*.yaml"}</code> {t("altında; katkılar PR ile.")}
      </p>
      <ResourceBrowser resources={resources} usage={usage} logos={logos} />
    </div>
  );
}
