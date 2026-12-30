"use client";

import { createContext, useContext, useMemo } from "react";
import { makeT, type Dict, type Lang, type T } from "./core";

type I18n = { lang: Lang; t: T };
const Ctx = createContext<I18n | null>(null);

export function I18nProvider({ lang, dict, children }: { lang: Lang; dict?: Dict; children: React.ReactNode }) {
  const value = useMemo(() => ({ lang, t: makeT(dict) }), [lang, dict]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18n {
  const v = useContext(Ctx);
  if (!v) throw new Error("I18nProvider eksik");
  return v;
}
export const useT = () => useI18n().t;
