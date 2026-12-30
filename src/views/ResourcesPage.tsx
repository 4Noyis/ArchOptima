import type { Metadata } from "next";
import { ResourceBrowser } from "@/components/resources/ResourceBrowser";
import type { Lang } from "@/i18n/core";
import { getI18n } from "@/i18n/server";
import { SOURCES } from "@/lib/game/levels/sources";
import { SCENARIOS, TUTORIAL } from "@/lib/game/scenario";
import type { Logo } from "@/lib/logos";
import { resourceLogo } from "@/lib/resourceLogos";

export const resourcesMetadata = (lang: Lang): Metadata => {
  const { t } = getI18n(lang);
  return { title: t("Kaynaklar — ArchOptima") };
};

export function ResourcesPage({ lang }: { lang: Lang }) {
  const { t, catalog } = getI18n(lang);
  const resources = Object.values(catalog.resources);
  // Her kaynağı hangi bölümler kullanıyor; yalnız bölümü yazarken okuduklarımız sayılır.
  const usage: Record<string, string[]> = {};
  for (const s of [TUTORIAL, ...SCENARIOS]) for (const id of SOURCES[s.id].read) (usage[id] ??= []).push(t(s.title));

  // Logolar sunucuda seçilir; tarayıcıya yalnızca kullanılanlar gider.
  const logos: Record<string, Logo> = {};
  for (const r of resources) {
    const logo = resourceLogo(r);
    if (logo) logos[r.id] = logo;
  }

  return (
    <div className="mx-auto w-full max-w-[1200px] px-5 py-8">
      <h1 className="font-display text-3xl font-semibold tracking-tight">{t("Kaynaklar")}</h1>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
        {t("Arenadaki bölümler ve tasarım masasındaki şablonlar bu listedeki kaynaklara dayanır; kalanlar ek okuma içindir. Kitaplardan metin kopyalamıyoruz; künyeyi, ilgili bölümün adını ve kendi cümlelerimizle yazdığımız kısa özeti tutuyoruz.")}{" "}
        {t("Listenin tamamı repoda:")} <code className="rounded bg-panel-2 px-1 font-mono text-xs">{"resources/*.yaml"}</code>. {t("Eksik gördüğünüz kaynağı PR ile ekleyebilirsiniz.")}
      </p>
      <ResourceBrowser resources={resources} usage={usage} logos={logos} />
    </div>
  );
}
