"use client";

import { catalog } from "@/lib/catalog/client.en";
import { I18nProvider } from "./context";
import { en } from "./en";

/** Ayrı modül: İngilizce sözlük ve katalog yalnız /en sayfalarına yüklenir. */
export function EnProvider({ children }: { children: React.ReactNode }) {
  return <I18nProvider lang="en" dict={en} catalog={catalog}>{children}</I18nProvider>;
}
