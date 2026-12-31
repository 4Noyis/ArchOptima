import type { Metadata } from "next";
import { LocaleLink } from "@/i18n/LocaleLink";
import { SdWorkspace, type ResourceLite } from "@/components/sd/SdWorkspace";
import type { Lang } from "@/i18n/core";
import type { Catalog } from "@/lib/schema";
import { getI18n } from "@/i18n/server";

export const newDesignMetadata = (lang: Lang): Metadata => {
  const { t } = getI18n(lang);
  return { title: t("Yeni sistem tasarımı — ArchOptima") };
};

/** Araçların belgeleri: istemciye kataloğun yalnız bu parçası gider. */
export function toolDocs({ sdTools, resources: all }: Catalog): Record<string, ResourceLite> {
  const resources: Record<string, ResourceLite> = {};
  Object.values(sdTools)
    .flatMap((t) => t.docs)
    .forEach((rid) => {
      const r = all[rid];
      if (r) resources[rid] = { id: rid, title: r.title, url: r.url, publisher: r.publisher, year: r.year };
    });
  return resources;
}

export function NewDesignPage({ lang }: { lang: Lang }) {
  const { t, catalog } = getI18n(lang);
  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 pt-5 pb-14 sm:px-5">
      <nav aria-label={t("Konum")} className="font-condensed text-base font-medium text-on-mat-muted">
        <LocaleLink href="/system-design" className="link-on-mat">
          {t("Tasarım masası")}
        </LocaleLink>{" "}
        / {t("Yeni")}
      </nav>
      <h1 className="mt-2 text-3xl sm:text-4xl">{t("Yeni sistem tasarımı")}</h1>
      <p className="mt-1.5 max-w-[95ch] text-on-mat-muted">{t("Bileşen ekleyin, araç atayın (HAProxy, RabbitMQ, Kafka, Ansible…), bağlantıları çizin. Tasarım yalnız bu tarayıcıda saklanır.")}</p>
      <div className="mt-5">
        <SdWorkspace template={null} tools={catalog.sdTools} resources={toolDocs(catalog)} storageKey="archoptima.sd.v1.custom" startEditing />
      </div>
    </div>
  );
}
