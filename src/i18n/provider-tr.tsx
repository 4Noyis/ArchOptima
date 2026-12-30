"use client";

import { I18nProvider } from "./context";

export function TrProvider({ children }: { children: React.ReactNode }) {
  return <I18nProvider lang="tr">{children}</I18nProvider>;
}
