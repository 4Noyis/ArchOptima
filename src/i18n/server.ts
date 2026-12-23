import { catalog as trCatalog } from "@/lib/catalog/client";
import { catalog as enCatalog } from "@/lib/catalog/client.en";
import { hrefFor, makeT, tTr, type Lang } from "./core";
import { en } from "./en";

/** Sunucu bileşenleri için: dilin çevirisi, kataloğu ve adres üreticisi. */
export function getI18n(lang: Lang) {
  const t = lang === "en" ? makeT(en) : tTr;
  return { lang, t, catalog: { ...(lang === "en" ? enCatalog : trCatalog), t }, href: (path: string) => hrefFor(lang, path) };
}
