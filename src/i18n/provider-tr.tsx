"use client";

import { catalog } from "@/lib/catalog/client";
import { I18nProvider } from "./context";

export function TrProvider({ children }: { children: React.ReactNode }) {
  return <I18nProvider lang="tr" catalog={catalog}>{children}</I18nProvider>;
}
