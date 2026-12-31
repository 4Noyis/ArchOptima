import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArenaDesign } from "@/components/sd/ArenaDesign";
import { LocaleLink } from "@/i18n/LocaleLink";
import type { Lang } from "@/i18n/core";
import { getI18n } from "@/i18n/server";
import { linkSources } from "@/lib/game/levels/sources";
import { isScenario, scenarioById, SCENARIOS, TUTORIAL } from "@/lib/game/scenario";
import { toolDocs } from "./NewDesignPage";

type Params = Promise<{ level: string }>;

export const arenaDesignParams = () => [TUTORIAL, ...SCENARIOS].map((s) => ({ level: s.id }));

export async function arenaDesignMetadata(lang: Lang, params: Params): Promise<Metadata> {
  const { t } = getI18n(lang);
  const { level } = await params;
  return { title: isScenario(level) ? t("{title} — Tasarım masası — ArchOptima", { title: t(scenarioById(level).title) }) : t("Tasarım masası — ArchOptima") };
}

export function ArenaDesignPage({ lang, params }: { lang: Lang; params: Params }) {
  const { t } = getI18n(lang);
  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 pt-5 pb-14 sm:px-5">
      <Suspense fallback={<p className="py-10 text-on-mat-muted">{t("Tasarım yükleniyor…")}</p>}>
        <Design lang={lang} params={params} />
      </Suspense>
    </div>
  );
}

async function Design({ lang, params }: { lang: Lang; params: Params }) {
  const { t, catalog } = getI18n(lang);
  const { level } = await params;
  if (!isScenario(level)) notFound();
  return (
    <>
      <nav aria-label={t("Konum")} className="font-condensed text-base font-medium text-on-mat-muted">
        <LocaleLink href="/system-design" className="link-on-mat">
          {t("Tasarım masası")}
        </LocaleLink>{" "}
        / {t("Arenadan")}
      </nav>
      <h1 className="mt-2 text-3xl sm:text-4xl">{t(scenarioById(level).title)}</h1>
      <p className="mt-1.5 max-w-[95ch] text-on-mat-muted">{t("Arenada kurduğunuz mimari. “Düzenle” ile değiştirebilirsiniz; oyundaki tahtanız değişmez.")}</p>
      <div className="mt-5">
        <ArenaDesign id={level} tools={catalog.sdTools} resources={toolDocs(catalog)} sources={linkSources(catalog.resources, t)[level].read} />
      </div>
    </>
  );
}
