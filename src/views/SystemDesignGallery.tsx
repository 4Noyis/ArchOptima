import type { Metadata } from "next";
import { LocaleLink } from "@/i18n/LocaleLink";
import { ToolLogo } from "@/components/ToolLogo";
import { SdMiniMap } from "@/components/sd/MiniMap";
import type { Lang } from "@/i18n/core";
import { getI18n } from "@/i18n/server";
import { sdCategories, type SdKind } from "@/lib/schema";
import { KIND_ORDER, categoryLabels, kindMeta } from "@/lib/sd/model";
import { sdLogo, sdLogos } from "@/lib/sd/logos";

export const galleryMetadata = (lang: Lang): Metadata => {
  const { t } = getI18n(lang);
  return { title: t("Sistem tasarımı — ArchOptima") };
};

export function SystemDesignGallery({ lang }: { lang: Lang }) {
  const { t, catalog } = getI18n(lang);
  const designs = catalog.sdDesigns;
  const res = catalog.resources;
  const tools = Object.values(catalog.sdTools);
  const usedBy = new Map<string, string[]>();
  designs.forEach((d) => d.nodes.forEach((n) => n.tools.forEach((id) => usedBy.set(id, [...new Set([...(usedBy.get(id) ?? []), d.id])]))));
  const industry = designs.flatMap((d) => d.seenAt.map((s) => ({ ...s, design: d }))).sort((a, b) => a.company.localeCompare(b.company, lang) || b.year - a.year);
  const link = (id: string) => res[id];

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 py-8 sm:px-5">
      <header className="max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-wider text-accent-deep">{t("Çalışma zamanı mimarisi")}</p>
        <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight">{t("Sistem tasarımı")}</h1>
        <p className="mt-2 text-muted">
          {t("Yük dengeleyici, önbellek, veritabanı, kuyruk, işçi… Bir uygulamanın çalışırken hangi bileşenlerden oluştuğunu ve verinin nasıl aktığını tasarlayın. Sektörde yaygın {n} şablondan başlayın ya da boş tuvalde kendi tasarımınızı kurun; 2D harita ve 3D fabrika görünümü aynı modeli gösterir.", { n: designs.length })}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <LocaleLink href="/system-design/new" className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white shadow-paper hover:bg-accent-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
            {t("Boş tuvalle başla")}
          </LocaleLink>
          <a href="#sablonlar" className="rounded-lg bg-panel px-4 py-2 text-sm font-semibold ring-1 ring-line hover:bg-panel-2">
            {t("Şablonlar")}
          </a>
          <a href="#sektorde" className="rounded-lg bg-panel px-4 py-2 text-sm font-semibold ring-1 ring-line hover:bg-panel-2">
            {t("Sektörde nasıl kullanılıyor?")}
          </a>
          <a href="#araclar" className="rounded-lg bg-panel px-4 py-2 text-sm font-semibold ring-1 ring-line hover:bg-panel-2">
            {t("Araç kataloğu")}
          </a>
        </div>
      </header>

      {/* İsimlendirme */}
      <section aria-labelledby="naming" className="mt-8 grid gap-4 rounded-2xl bg-panel p-5 shadow-paper ring-1 ring-line md:grid-cols-2">
        <h2 id="naming" className="font-display text-lg font-semibold md:col-span-2">
          {t("Planlayıcı ile Sistem tasarımı arasındaki fark")}
        </h2>
        <div>
          <p className="text-sm font-semibold">{t("Planlayıcı → Teslimat hattı mimarisi (CI/CD)")}</p>
          <p className="mt-1 text-sm text-muted">
            {t("Kodun kaynaktan derleme, test, tarama ve onaylardan geçip ortamlara nasıl taşındığı. Literatürde")} <i>{"deployment pipeline"}</i> {t("ve")} <i>{"release engineering"}</i>{" "}
            {t('diye geçer; "system design" olarak adlandırılmaz.')}
          </p>
          <ul className="mt-2 space-y-0.5 text-xs">
            {["fowler-deployment-pipeline", "google-sre-release-engineering", "c4-deployment-diagram"].map((id) => link(id) && (
              <li key={id}>
                <a href={link(id)!.url} target="_blank" rel="noreferrer" className="text-accent-deep underline decoration-dotted">
                  {link(id)!.title}
                </a>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="text-sm font-semibold">{t("Sistem tasarımı → Çalışma zamanı mimarisi")}</p>
          <p className="mt-1 text-sm text-muted">
            {t('Uygulama çalışırken istekleri karşılayan bileşenler ve aralarındaki veri akışı: DNS, CDN, yük dengeleyici, servisler, önbellek, veritabanı, kuyruk. "System design" (mülakat kitapları, System Design Primer) bu anlamda kullanılır; C4\'te')} <i>{"container diagram"}</i>
            {t("'a karşılık gelir.")}
          </p>
          <ul className="mt-2 space-y-0.5 text-xs">
            {["system-design-primer", "c4-container-diagram", "bytebytego-sdi-course"].map((id) => link(id) && (
              <li key={id}>
                <a href={link(id)!.url} target="_blank" rel="noreferrer" className="text-accent-deep underline decoration-dotted">
                  {link(id)!.title}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Şablonlar */}
      <section id="sablonlar" aria-labelledby="templates" className="mt-10 scroll-mt-20">
        <h2 id="templates" className="font-display text-2xl font-semibold">
          {t("Şablonlar")}
        </h2>
        <p className="mt-1 text-sm text-muted">{t("Hepsi ArchOptima'nın kendi genel modelleridir; kitap ve yazılardaki diyagramlar kopyalanmadı, yalnız bölüm adlarıyla atıf yapılır. Kurallar taslaktır.")}</p>
        {sdCategories.map((cat) => {
          const list = designs.filter((d) => d.category === cat);
          if (!list.length) return null;
          return (
            <div key={cat} className="mt-6">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">{t(categoryLabels[cat])}</h3>
              <ul className="mt-2 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {list.map((d) => {
                  const logos = [...new Set(d.nodes.flatMap((n) => n.tools))].filter((id) => sdLogos[id]).slice(0, 7);
                  return (
                    <li key={d.id}>
                      <LocaleLink href={`/system-design/${d.id}`} className="group flex h-full flex-col rounded-xl bg-panel p-3 shadow-paper ring-1 ring-line transition hover:ring-accent focus-visible:outline-2 focus-visible:outline-accent">
                        <div className="notebook rounded-lg p-2 ring-1 ring-line">
                          <SdMiniMap design={d} t={t} className="h-28 w-full" />
                        </div>
                        <p className="mt-2 font-semibold leading-snug group-hover:text-accent-deep">{d.title}</p>
                        <p className="mt-1 line-clamp-3 text-xs text-muted">{d.summary}</p>
                        <div className="mt-auto flex flex-wrap items-center gap-1 pt-2">
                          {logos.map((id) => (
                            <ToolLogo key={id} logo={sdLogo(id, t)} size={14} />
                          ))}
                          <span className="ml-auto text-[11px] text-muted">
                            {t("{n} bileşen", { n: d.nodes.length })}
                            {d.seenAt.length > 0 && <> · {d.seenAt.map((s) => s.company).join(", ")}</>}
                          </span>
                        </div>
                      </LocaleLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </section>

      {/* Sektörde */}
      <section id="sektorde" aria-labelledby="industry" className="mt-12 scroll-mt-20">
        <h2 id="industry" className="font-display text-2xl font-semibold">
          {t("Sektörde nasıl kullanılıyor?")}
        </h2>
        <p className="mt-1 text-sm text-muted">
          {t("Şirketlerin kendi mühendislik bloglarında ve makalelerinde anlattıkları; yalnız kaynağını açıp okuduğumuz yazılar. Notlar yazının yılına aittir, bugünkü mimari farklı olabilir.")}
        </p>
        <ul className="mt-4 grid gap-3 md:grid-cols-2">
          {industry.map((s) => {
            const r = res[s.resource];
            return (
              <li key={s.company + s.resource + s.design.id} className="rounded-xl bg-panel p-3 shadow-paper ring-1 ring-line">
                <p className="text-sm font-semibold">
                  {s.company} <span className="font-normal text-muted">({s.year})</span>
                </p>
                <p className="mt-0.5 text-sm">{s.note}</p>
                <p className="mt-1 text-xs">
                  {t("Şablon:")}{" "}
                  <LocaleLink href={`/system-design/${s.design.id}`} className="text-accent-deep underline decoration-dotted">
                    {s.design.title}
                  </LocaleLink>
                  {r && (
                    <>
                      {" · "}{t("Kaynak:")}{" "}
                      <a href={r.url} target="_blank" rel="noreferrer" className="text-accent-deep underline decoration-dotted">
                        {r.title}
                      </a>
                    </>
                  )}
                </p>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Araçlar */}
      <section id="araclar" aria-labelledby="tools" className="mt-12 scroll-mt-20">
        <h2 id="tools" className="font-display text-2xl font-semibold">
          {t("Araç kataloğu")}
        </h2>
        <p className="mt-1 text-sm text-muted">{t("Tasarıma yerleştirilebilen araçlar ve hangi bileşen rolünde kullanılabildikleri. Düzenleyicide bir bileşene yalnız uygun araçlar atanabilir.")}</p>
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {KIND_ORDER.map((k: SdKind) => {
            const list = tools.filter((tool) => tool.kinds[0] === k);
            if (!list.length) return null;
            return (
              <div key={k} className="rounded-xl bg-panel p-3 shadow-paper ring-1 ring-line">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide" style={{ color: kindMeta[k].color }}>
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ background: kindMeta[k].color }} aria-hidden />
                  {t(kindMeta[k].label)}
                </p>
                <ul className="mt-2 space-y-2">
                  {list.map((tool) => (
                    <li key={tool.id} className="text-sm">
                      <span className="flex items-center gap-1.5 font-semibold">
                        <ToolLogo logo={sdLogo(tool.id, t)} size={15} />
                        {tool.name}
                        {tool.openSource && <span className="rounded bg-sand px-1 text-[10px] font-normal text-muted">{t("açık kaynak")}</span>}
                      </span>
                      <span className="block text-xs text-muted">{tool.summary}</span>
                      {tool.kinds.length > 1 && <span className="block text-[11px] text-muted">{t("Roller: {roles}", { roles: tool.kinds.map((x) => t(kindMeta[x].label)).join(", ") })}</span>}
                      {(usedBy.get(tool.id) ?? []).length > 0 && (
                        <span className="block text-[11px]">
                          {t("Şablonlarda:")}{" "}
                          {(usedBy.get(tool.id) ?? []).map((id, i) => (
                            <span key={id}>
                              {i > 0 && ", "}
                              <LocaleLink href={`/system-design/${id}`} className="text-accent-deep underline decoration-dotted">
                                {designs.find((d) => d.id === id)?.title}
                              </LocaleLink>
                            </span>
                          ))}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
