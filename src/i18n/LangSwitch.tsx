"use client";

import { usePathname } from "next/navigation";
import { useI18n } from "./context";
import { barePath, hrefFor, LANGS } from "./core";
import { saveHandoffs } from "./handoff";

const NAME = { tr: "Türkçe", en: "English" } as const;

/** Aynı sayfanın diğer dildeki adresine gider. */
export function LangSwitch() {
  return <LangButtons path={barePath(usePathname())} />;
}

/** `path` bilinmiyorken (sayfa iskeleti) de çalışır: hedef, tıklama anında tarayıcı adresinden okunur. */
export function LangButtons({ path = "/" }: { path?: string }) {
  const { lang, t } = useI18n();
  return (
    <div role="group" aria-label={t("Dil")} className="flex shrink-0 rounded-cut border border-ink-muted font-condensed text-sm font-medium">
      {LANGS.map((l) => (
        <a
          key={l}
          href={hrefFor(l, path)}
          hrefLang={l}
          lang={l}
          aria-label={NAME[l]}
          aria-current={l === lang ? "true" : undefined}
          onClick={(e) => {
            e.currentTarget.href = hrefFor(l, barePath(window.location.pathname));
            if (l === lang) e.preventDefault();
            else if (!e.metaKey && !e.ctrlKey && !e.shiftKey) saveHandoffs();
          }}
          className={`px-2 py-0.5 ${l === lang ? "bg-petrol text-foam" : "text-ink-muted hover:bg-foam-2 hover:text-ink"}`}
        >
          {l.toUpperCase()}
        </a>
      ))}
    </div>
  );
}
