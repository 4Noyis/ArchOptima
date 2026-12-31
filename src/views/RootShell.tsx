import type { Metadata } from "next";
import { Barlow, Barlow_Semi_Condensed } from "next/font/google";
import { Suspense } from "react";
import type { Lang } from "@/i18n/core";
import { LangButtons, LangSwitch } from "@/i18n/LangSwitch";
import { LocaleLink } from "@/i18n/LocaleLink";
import { getI18n } from "@/i18n/server";
import { NavLinks, SiteNav } from "./SiteNav";
import "@/app/globals.css";

const barlow = Barlow({ variable: "--font-barlow", subsets: ["latin", "latin-ext"], weight: ["400", "500"] });
const barlowCondensed = Barlow_Semi_Condensed({ variable: "--font-barlow-condensed", subsets: ["latin", "latin-ext"], weight: ["500", "600"] });

export function rootMetadata(lang: Lang): Metadata {
  const { t } = getI18n(lang);
  return {
    title: t("ArchOptima — Sistem mimarisini oynayarak öğren"),
    description: t("Mimari Arenası, gerçek sistem mimarilerini öğreten bir oyun. Sunucuyu, önbelleği, kuyruğu tahtaya koy, bağla, gelen trafiği karşıla. Bölüm bitince mimarinin kaynaklarını da görürsün."),
  };
}

/** İki dilin kök düzenlerinin ortak gövdesi: app/(tr)/layout.tsx ve app/en/layout.tsx. */
export function RootShell({ lang, Provider, children }: { lang: Lang; Provider: React.ComponentType<{ children: React.ReactNode }>; children: React.ReactNode }) {
  return (
    <html lang={lang} className={`${barlow.variable} ${barlowCondensed.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">
        <Provider>
          <header className="foam sticky top-0 z-30">
            <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-3 px-4 sm:gap-7 sm:px-5">
              <LocaleLink href="/" className="flex items-center gap-2.5 font-condensed text-xl font-semibold">
                <span className="grid h-7 w-8 place-items-center rounded-cut bg-petrol text-base text-foam">AO</span>
                <span className="hidden sm:inline">ArchOptima</span>
              </LocaleLink>
              <Suspense fallback={<NavLinks />}>
                <SiteNav />
              </Suspense>
              <div className="ml-auto flex shrink-0 items-center gap-5">
                <a href="https://github.com/4Noyis/ArchOptima" className="hidden font-condensed text-base font-medium text-ink-muted hover:text-ink hover:underline sm:inline" target="_blank" rel="noreferrer">
                  GitHub
                </a>
                <Suspense fallback={<LangButtons />}>
                  <LangSwitch />
                </Suspense>
              </div>
            </div>
          </header>
          {children}
        </Provider>
      </body>
    </html>
  );
}
