import type { Metadata } from "next";
import { Barlow, Barlow_Semi_Condensed, Fraunces, Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import type { Lang } from "@/i18n/core";
import { LangButtons, LangSwitch } from "@/i18n/LangSwitch";
import { LocaleLink } from "@/i18n/LocaleLink";
import { getI18n } from "@/i18n/server";
import "@/app/globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin", "latin-ext"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin", "latin-ext"] });
const fraunces = Fraunces({ variable: "--font-fraunces", subsets: ["latin", "latin-ext"], axes: ["opsz", "SOFT"] });
/** Kesim matı (docs/tema.md): metin Barlow; başlık, düğme, etiket ve sayılar Barlow Semi Condensed. */
const barlow = Barlow({ variable: "--font-barlow", weight: ["400", "500"], subsets: ["latin", "latin-ext"] });
const barlowCondensed = Barlow_Semi_Condensed({ variable: "--font-barlow-condensed", weight: ["500", "600"], subsets: ["latin", "latin-ext"] });

export function rootMetadata(lang: Lang): Metadata {
  const { t } = getI18n(lang);
  return {
    title: t("ArchOptima — Kaynaklı mimari ve teslimat önerileri"),
    description: t("Dillerinizi, CI/CD araçlarınızı, ortamlarınızı ve hedef altyapınızı girin; sektör kaynaklarına dayanan 3–5 mimari öneri alın."),
  };
}

/** İki dilin kök düzenlerinin ortak gövdesi: app/(tr)/layout.tsx ve app/en/layout.tsx. */
export function RootShell({ lang, Provider, children }: { lang: Lang; Provider: React.ComponentType<{ children: React.ReactNode }>; children: React.ReactNode }) {
  const { t } = getI18n(lang);
  return (
    <html lang={lang} className={`${geistSans.variable} ${geistMono.variable} ${fraunces.variable} ${barlow.variable} ${barlowCondensed.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">
        <Provider>
          <header className="sticky top-0 z-30 border-b border-line bg-ink/85 backdrop-blur">
            <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-3 px-3 sm:gap-6 sm:px-5">
              <LocaleLink href="/" className="flex items-center gap-2 font-display text-lg font-semibold tracking-tight">
                <span className="grid h-7 w-7 place-items-center rounded-md bg-accent font-mono text-xs font-bold text-ink shadow-paper">AO</span>
                <span className="hidden sm:inline">ArchOptima</span>
              </LocaleLink>
              <nav className="flex min-w-0 gap-3 overflow-x-auto whitespace-nowrap text-xs text-muted sm:gap-4 sm:text-sm">
                <LocaleLink href="/" className="hover:text-text">{t("Planlayıcı")}</LocaleLink>
                <LocaleLink href="/system-design" className="hover:text-text">{t("Sistem tasarımı")}</LocaleLink>
                <LocaleLink href="/resources" className="hover:text-text">{t("Kaynak kütüphanesi")}</LocaleLink>
                <LocaleLink href="/game" className="hover:text-text">{t("Mimari arenası")}</LocaleLink>
              </nav>
              <div className="ml-auto flex shrink-0 items-center gap-4">
                <a href="https://github.com/4Noyis/ArchOptima" className="hidden text-sm text-muted hover:text-text sm:inline" target="_blank" rel="noreferrer">
                  GitHub ↗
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
