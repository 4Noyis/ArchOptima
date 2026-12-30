import Game from "@/components/game/Game";
import type { Lang } from "@/i18n/core";
import { getI18n } from "@/i18n/server";
import { linkSources } from "@/lib/game/levels/sources";

/** Ana sayfa: Mimari Arenası. Başlık ve açıklama sitenin kendisininkidir (RootShell). */
export function ArenaPage({ lang }: { lang: Lang }) {
  const { t, catalog } = getI18n(lang);
  return <Game sources={linkSources(catalog.resources, t)} />;
}
