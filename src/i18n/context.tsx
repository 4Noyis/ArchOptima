"use client";

import { createContext, useContext, useMemo } from "react";
import type { Catalog } from "@/lib/schema";
import { makeT, type Dict, type Lang, type T } from "./core";

type I18n = { lang: Lang; t: T; catalog: Catalog };
const Ctx = createContext<I18n | null>(null);

export function I18nProvider({ lang, dict, catalog, children }: { lang: Lang; dict?: Dict; catalog: Catalog; children: React.ReactNode }) {
  const value = useMemo(() => {
    const t = makeT(dict);
    return { lang, t, catalog: { ...catalog, t } };
  }, [lang, dict, catalog]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18n {
  const v = useContext(Ctx);
  if (!v) throw new Error("I18nProvider eksik");
  return v;
}
export const useT = () => useI18n().t;
/** Etkin dildeki katalog; motor fonksiyonlarına bu verilir (`catalog.t` metinleri çevirir). */
export const useCatalog = () => useI18n().catalog;
