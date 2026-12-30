"use client";

import { I18nProvider } from "./context";
import { en } from "./en";

/** Ayrı modül: İngilizce sözlük yalnız /en sayfalarına yüklenir. */
export function EnProvider({ children }: { children: React.ReactNode }) {
  return <I18nProvider lang="en" dict={en}>{children}</I18nProvider>;
}
