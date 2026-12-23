import type { Metadata } from "next";
import { LocaleLink } from "@/i18n/LocaleLink";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SdWorkspace, type ResourceLite } from "@/components/sd/SdWorkspace";
import type { Lang } from "@/i18n/core";
import { getI18n } from "@/i18n/server";
import { categoryLabels } from "@/lib/sd/model";

export function designParams() {
  return getI18n("tr").catalog.sdDesigns.map((d) => ({ id: d.id }));
}

export async function designMetadata(lang: Lang, params: Promise<{ id: string }>): Promise<Metadata> {
  const { t, catalog } = getI18n(lang);
  const { id } = await params;
  const d = catalog.sdDesigns.find((x) => x.id === id);
  return { title: d ? t("{title} — Sistem tasarımı — ArchOptima", { title: d.title }) : t("Sistem tasarımı — ArchOptima") };
}

export function DesignPage({ lang, params }: { lang: Lang; params: Promise<{ id: string }> }) {
  const { t } = getI18n(lang);
  // params yalnız Suspense içinde okunur: sayfa çerçevesi tüm tasarım bağlantılarında ortak önceden yüklenir.
  return (
    <div className="mx-auto w-full max-w-[1600px] px-3 py-5 sm:px-5">
      <Suspense fallback={<p className="py-10 text-sm text-muted">{t("Tasarım yükleniyor…")}</p>}>
        <Design lang={lang} params={params} />
      </Suspense>
    </div>
  );
}

async function Design({ lang, params }: { lang: Lang; params: Promise<{ id: string }> }) {
  const { t, catalog } = getI18n(lang);
  const { id } = await params;
  const design = catalog.sdDesigns.find((d) => d.id === id);
  if (!design) notFound();

  // İstemciye yalnız bu tasarımın ve araçlarının andığı kaynaklar gönderilir.
  const ids = new Set([...design.refs.map((r) => r.resource), ...design.seenAt.map((s) => s.resource), ...Object.values(catalog.sdTools).flatMap((t) => t.docs)]);
  const resources: Record<string, ResourceLite> = {};
  ids.forEach((rid) => {
    const r = catalog.resources[rid];
    if (r) resources[rid] = { id: rid, title: r.title, url: r.url, publisher: r.publisher, year: r.year, license: r.license };
  });

  return (
    <>
      <nav aria-label={t("Konum")} className="text-xs text-muted">
        <LocaleLink href="/system-design" className="underline decoration-dotted hover:text-text">
          {t("Sistem tasarımı")}
        </LocaleLink>{" "}
        / {t(categoryLabels[design.category])}
      </nav>
      <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight sm:text-3xl">{design.title}</h1>
      <p className="mt-1 max-w-3xl text-sm text-muted">{design.summary}</p>
      <div className="mt-4">
        <SdWorkspace template={design} tools={catalog.sdTools} resources={resources} storageKey={`archoptima.sd.v1.${design.id}`} />
      </div>
    </>
  );
}
