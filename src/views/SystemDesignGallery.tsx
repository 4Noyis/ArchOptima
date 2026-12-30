import type { Metadata } from "next";
import { LocaleLink } from "@/i18n/LocaleLink";
import { ToolLogo } from "@/components/ToolLogo";
import { KindMark } from "@/components/sd/KindMark";
import { SdMiniMap } from "@/components/sd/MiniMap";
import type { Lang, T } from "@/i18n/core";
import { getI18n } from "@/i18n/server";
import { sdCategories, type SdDesign, type SdKind } from "@/lib/schema";
import { KIND_ORDER, categoryLabels, kindMeta } from "@/lib/sd/model";
import { sdLogo, sdLogos } from "@/lib/sd/logos";

/** Cetveldeki sayılar; geniş ekranda sağ kenarı da geçer, fazlası kırpılır. */
const RULER_MARKS = 16;

export const galleryMetadata = (lang: Lang): Metadata => {
  const { t } = getI18n(lang);
  return { title: t("Tasarım masası — ArchOptima") };
};

export function SystemDesignGallery({ lang }: { lang: Lang }) {
  const { t, catalog } = getI18n(lang);
  const designs = catalog.sdDesigns;
  const res = catalog.resources;
  const tools = Object.values(catalog.sdTools);
  const usedBy = new Map<string, string[]>();
  designs.forEach((d) => d.nodes.forEach((n) => n.tools.forEach((id) => usedBy.set(id, [...new Set([...(usedBy.get(id) ?? []), d.id])]))));
  const industry = designs.flatMap((d) => d.seenAt.map((s) => ({ ...s, design: d }))).sort((a, b) => a.company.localeCompare(b.company, lang) || b.year - a.year);

  return (
    <div className="table-area overflow-x-clip pb-16">
      <div className="mx-auto w-full max-w-[1600px] px-4 sm:px-5">
        <header className="max-w-[80ch] pt-8 pb-10">
          <h1 className="text-4xl sm:text-5xl">{t("Tasarım masası")}</h1>
          <p className="mt-3 text-[17px] text-on-mat-muted">
            {t("Yük dengeleyici, önbellek, veritabanı, kuyruk, işçi… Bir uygulamanın çalışırken hangi bileşenlerden oluştuğunu ve verinin nasıl aktığını tasarlayın. Sektörde yaygın {n} şablondan başlayın ya da boş tuvalde kendi tasarımınızı kurun; 2D harita ve 3D fabrika görünümü aynı modeli gösterir.", { n: designs.length })}
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-5 font-condensed text-lg font-medium">
            <LocaleLink href="/system-design/new" className="cutter-button px-5 py-2">
              {t("Boş tuvalle başla")}
            </LocaleLink>
            <a href="#sablonlar" className="link-on-mat">
              {t("Şablonlar")}
            </a>
            <a href="#sektorde" className="link-on-mat">
              {t("Sektörde nasıl kullanılıyor?")}
            </a>
            <a href="#araclar" className="link-on-mat">
              {t("Araç kataloğu")}
            </a>
          </div>
        </header>

        {/* Şablonlar: ızgaralı masada, hepsi aynı ölçekte duran modeller */}
        <section id="sablonlar" aria-labelledby="templates" className="scroll-mt-20">
          <h2 id="templates" className="text-3xl">
            {t("Şablonlar")}
          </h2>
          <p className="mt-1 max-w-[90ch] pb-6 text-on-mat-muted">{t("Hepsi ArchOptima'nın kendi genel modelleridir; kitap ve yazılardaki diyagramlar kopyalanmadı, yalnız bölüm adlarıyla atıf yapılır. Kurallar taslaktır.")}</p>
          <div className="table-grid">
            <div className="table-ruler" aria-hidden>
              {Array.from({ length: RULER_MARKS }, (_, i) => (
                <span key={i} style={{ "--at": i * 5 } as React.CSSProperties}>{i * 5}</span>
              ))}
            </div>
            <div className="table-trays">
              {sdCategories.map((cat) => {
                const list = designs.filter((d) => d.category === cat);
                if (!list.length) return null;
                return (
                  <section key={cat} aria-labelledby={`cat-${cat}`} className="table-tray" data-row={list.length < 3 || undefined} style={{ "--n": list.length } as React.CSSProperties}>
                    <h3 id={`cat-${cat}`} className="text-2xl">
                      <span>{t(categoryLabels[cat])}</span>
                    </h3>
                    <ul>
                      {list.map((d) => (
                        <Model key={d.id} design={d} t={t} />
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
          </div>
        </section>

        {/* Sektörde */}
        <section id="sektorde" aria-labelledby="industry" className="foam mt-12 scroll-mt-20 rounded-sheet px-4 pt-6 pb-3 sm:px-8 sm:pt-8">
          <h2 id="industry" className="text-3xl">
            {t("Sektörde nasıl kullanılıyor?")}
          </h2>
          <p className="mt-1 max-w-[80ch] text-ink-muted">
            {t("Şirketlerin kendi mühendislik bloglarında ve makalelerinde anlattıkları; yalnız kaynağını açıp okuduğumuz yazılar. Notlar yazının yılına aittir, bugünkü mimari farklı olabilir.")}
          </p>
          <ul className="mt-5 divide-y divide-foam-edge border-t border-foam-edge">
            {industry.map((s) => {
              const r = res[s.resource];
              return (
                <li key={s.company + s.resource + s.design.id} className="grid gap-x-8 gap-y-1 py-4 md:grid-cols-[11rem_minmax(0,1fr)] lg:grid-cols-[11rem_minmax(0,1fr)_22rem]">
                  <p className="font-condensed text-lg leading-snug font-semibold">
                    {s.company} <span className="font-medium text-ink-muted">{s.year}</span>
                  </p>
                  <p className="max-w-[70ch]">{s.note}</p>
                  <dl className="grid content-start gap-y-1 text-sm md:col-start-2 lg:col-start-3">
                    <div>
                      <dt className="inline text-ink-muted">{t("Şablon:")}</dt>{" "}
                      <dd className="inline">
                        <LocaleLink href={`/system-design/${s.design.id}`} className="link">
                          {s.design.title}
                        </LocaleLink>
                      </dd>
                    </div>
                    {r && (
                      <div>
                        <dt className="inline text-ink-muted">{t("Kaynak:")}</dt>{" "}
                        <dd className="inline">
                          <a href={r.url} target="_blank" rel="noreferrer" className="link">
                            {r.title}
                          </a>
                        </dd>
                      </div>
                    )}
                  </dl>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Araçlar */}
        <section id="araclar" aria-labelledby="tools" className="foam mt-12 scroll-mt-20 rounded-sheet px-4 pt-6 pb-4 sm:px-8 sm:pt-8">
          <h2 id="tools" className="text-3xl">
            {t("Araç kataloğu")}
          </h2>
          <p className="mt-1 max-w-[80ch] text-ink-muted">{t("Tasarıma yerleştirilebilen araçlar ve hangi bileşen rolünde kullanılabildikleri. Düzenleyicide bir bileşene yalnız uygun araçlar atanabilir.")}</p>
          <div className="mt-6 gap-x-10 md:columns-2 xl:columns-3">
            {KIND_ORDER.map((k: SdKind) => {
              const list = tools.filter((tool) => tool.kinds[0] === k);
              if (!list.length) return null;
              return (
                <section key={k} aria-labelledby={`tools-${k}`} className="mb-9">
                  <h3 id={`tools-${k}`} className="flex break-after-avoid items-center gap-2.5 border-b border-foam-edge pb-2 text-xl leading-tight">
                    <KindMark kind={k} size={24} />
                    {t(kindMeta[k].label)}
                  </h3>
                  <ul>
                    {list.map((tool) => {
                      const templates = usedBy.get(tool.id) ?? [];
                      return (
                        <li key={tool.id} className="mt-4 break-inside-avoid">
                          <p className="flex items-center gap-2 font-condensed text-lg leading-tight font-semibold">
                            <ToolLogo logo={sdLogo(tool.id, t)} size={18} />
                            {tool.name}
                            {tool.openSource && <span className="text-sm font-medium text-ink-muted">{t("açık kaynak")}</span>}
                          </p>
                          <p className="mt-0.5 text-sm">{tool.summary}</p>
                          {tool.kinds.length > 1 && <p className="mt-0.5 text-xs text-ink-muted">{t("Roller: {roles}", { roles: tool.kinds.map((x) => t(kindMeta[x].label)).join(", ") })}</p>}
                          {templates.length > 0 && (
                            <p className="mt-0.5 text-xs text-ink-muted">
                              {t("Şablonlarda:")}{" "}
                              {templates.map((id, i) => (
                                <span key={id}>
                                  {i > 0 && ", "}
                                  <LocaleLink href={`/system-design/${id}`} className="link-quiet">
                                    {designs.find((d) => d.id === id)?.title}
                                  </LocaleLink>
                                </span>
                              ))}
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}

/** Masadaki bir model: çizimin kendisi matın üstünde durur, altında karton künyesi vardır. */
function Model({ design: d, t }: { design: SdDesign; t: T }) {
  const logos = [...new Set(d.nodes.flatMap((n) => n.tools))].filter((id) => sdLogos[id]).slice(0, 7);
  return (
    <li>
      <LocaleLink href={`/system-design/${d.id}`} className="table-model group">
        <SdMiniMap design={d} t={t} />
        <span className="foam flex flex-col rounded-cut px-4 pt-2.5 pb-2.5 group-active:translate-y-1 group-active:shadow-none">
          <span className="font-condensed text-xl leading-6 font-semibold text-balance decoration-2 underline-offset-4 group-hover:underline">{d.title}</span>
          <span className="mt-1 line-clamp-3 text-sm leading-5 text-ink-muted">{d.summary}</span>
          <span className="mt-auto flex items-center gap-x-3 pt-2 text-xs text-ink-muted">
            <span className="shrink-0 font-condensed text-sm font-medium text-ink">{t("{n} bileşen", { n: d.nodes.length })}</span>
            {d.seenAt.length > 0 && <span className="truncate">{d.seenAt.map((s) => s.company).join(", ")}</span>}
            <span className="ml-auto flex shrink-0 items-center gap-1.5">
              {logos.map((id) => (
                <ToolLogo key={id} logo={sdLogo(id, t)} size={15} />
              ))}
            </span>
          </span>
        </span>
      </LocaleLink>
    </li>
  );
}
