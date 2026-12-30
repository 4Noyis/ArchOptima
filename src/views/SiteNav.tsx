"use client";

import { usePathname } from "next/navigation";
import { useT } from "@/i18n/context";
import { barePath, m } from "@/i18n/core";
import { LocaleLink } from "@/i18n/LocaleLink";

const LINKS = [
  { href: "/", label: m("Arena") },
  { href: "/system-design", label: m("Tasarım masası") },
  { href: "/resources", label: m("Kaynaklar") },
];

export function SiteNav() {
  return <NavLinks path={barePath(usePathname())} />;
}

/** `path` bilinmiyorken (sayfa iskeleti) hiçbir bağlantı işaretlenmez. */
export function NavLinks({ path }: { path?: string }) {
  const t = useT();
  return (
    <nav aria-label={t("Site")} className="flex min-w-0 gap-3 self-stretch overflow-x-auto whitespace-nowrap text-xs sm:gap-5 sm:text-sm">
      {LINKS.map(({ href, label }) => {
        // Alt sayfada (tek tasarım) bölümün bağlantısı işaretli kalır, ama "bu sayfa" sayılmaz.
        const current = path === href ? "page" : href !== "/" && path?.startsWith(`${href}/`) ? "true" : undefined;
        return (
          <LocaleLink
            key={href}
            href={href}
            aria-current={current}
            className={`flex items-center border-y-2 border-t-transparent px-0.5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent ${current ? "border-b-accent font-semibold text-text" : "border-b-transparent text-muted hover:text-text"}`}
          >
            {t(label)}
          </LocaleLink>
        );
      })}
    </nav>
  );
}
