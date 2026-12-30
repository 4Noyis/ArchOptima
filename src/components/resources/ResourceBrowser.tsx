"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import { ToolLogo } from "@/components/ToolLogo";
import { fold } from "@/components/ui/fold";
import { useT } from "@/i18n/context";
import { accessLabels, resourceCategoryLabels, resourceTypeLabels } from "@/lib/labels";
import type { Logo } from "@/lib/logos";
import type { Catalog } from "@/lib/schema";

type R = Catalog["resources"][string];

const sectionId = (cat: string) => `kategori-${cat}`;
/** Site başlığının ve telefondaki kategori şeridinin altında kalan okuma çizgisi (px). */
const READ_LINE = 140;
/** Bir kaynağın altında adı yazan bölüm sayısı; fazlası "+n" olur. */
const SHOWN_LEVELS = 3;

const shortUrl = (url: string) => {
  const u = new URL(url);
  return u.hostname.replace(/^www\./, "") + u.pathname.replace(/\/$/, "");
};

/** Yayıncı logosu; logosu olmayan kaynakta türünü gösteren sade bir çizim. */
function Thumb({ r, logo }: { r: R; logo?: Logo }) {
  const book = r.type === "book" || r.type === "ebook";
  return (
    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-line bg-white sm:h-14 sm:w-14">
      {logo ? (
        <ToolLogo logo={logo} size={28} />
      ) : (
        <svg aria-hidden viewBox="0 0 24 24" width={24} height={24} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="text-muted">
          <path d={book ? "M5 19V5a2 2 0 0 1 2-2h12v18H7a2 2 0 0 1 0-4h12M9 7h6" : "M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"} />
        </svg>
      )}
    </span>
  );
}

/** Kaydırırken etkin kategori değişince satırlar yeniden çizilmesin diye memo. */
const Row = memo(function Row({ r, logo, levels }: { r: R; logo?: Logo; levels?: string[] }) {
  const t = useT();
  return (
    <li className="flex gap-3 py-4 sm:gap-4">
      <Thumb r={r} logo={logo} />
      <div className="min-w-0 flex-1">
        <a href={r.url} target="_blank" rel="noreferrer" className="group block">
          <span className="font-medium leading-snug group-hover:text-accent-deep">{r.title}</span>
          <span className="mt-0.5 block truncate text-xs text-accent-deep underline decoration-line underline-offset-2 group-hover:decoration-accent">{shortUrl(r.url)}</span>
        </a>
        <p className="mt-1.5 max-w-[75ch] text-sm leading-relaxed">{r.summary}</p>
        <p className="mt-1.5 text-xs text-muted">
          {[
            t(resourceTypeLabels[r.type]),
            t(accessLabels[r.access]),
            r.authors?.join(", "),
            r.publisher,
            r.year,
            r.license,
          ].filter(Boolean).join(" · ")}
        </p>
        {levels && (
          <p className="mt-1 text-xs text-muted">
            {t("Arenada: {levels}", { levels: levels.slice(0, SHOWN_LEVELS).join(", ") })}
            {levels.length > SHOWN_LEVELS && `, +${levels.length - SHOWN_LEVELS}`}
          </p>
        )}
        {r.keyPoints && (
          <details className="mt-1.5 text-xs">
            <summary className="w-fit cursor-pointer text-muted hover:text-text">{t("Öne çıkan bölümler ({n})", { n: r.keyPoints.length })}</summary>
            <ul className="mt-1.5 max-w-[80ch] space-y-1 leading-relaxed">
              {r.keyPoints.map((k) => (
                <li key={k.section}>
                  <span className="font-medium">{k.section}</span> <span className="text-muted">— {k.note}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </li>
  );
});

export function ResourceBrowser({ resources, usage, logos }: { resources: R[]; /** Kaynak → onu kullanan bölümlerin adları. */ usage: Record<string, string[]>; logos: Record<string, Logo> }) {
  const t = useT();
  const [q, setQ] = useState("");
  const [access, setAccess] = useState<string>("all");
  const [active, setActive] = useState<string>();
  /** Son tıklanan kategori: sayfa sonundaki kısa bölümler okuma çizgisine çıkamaz. */
  const clicked = useRef<string>(undefined);
  const nav = useRef<HTMLElement>(null);

  const cats = useMemo(() => [...new Set(resources.map((r) => r.category))], [resources]);
  const groups = useMemo(() => {
    const needle = fold(q.trim());
    const hit = resources.filter((r) =>
      (access === "all" || r.access === access) &&
      (!needle || fold([r.title, r.summary, r.url, r.publisher, ...(r.authors ?? []), ...r.topics].join(" ")).includes(needle)));
    return cats.map((cat) => ({ cat, items: hit.filter((r) => r.category === cat) }));
  }, [resources, cats, q, access]);
  const total = groups.reduce((n, g) => n + g.items.length, 0);

  useEffect(() => {
    const shown = groups.filter((g) => g.items.length).map((g) => g.cat);
    const update = () => {
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      const passed = shown.filter((c) => (document.getElementById(sectionId(c))?.getBoundingClientRect().top ?? Infinity) <= READ_LINE);
      const last = clicked.current && shown.includes(clicked.current) ? clicked.current : shown.at(-1);
      setActive(atEnd && window.scrollY > 0 ? last : (passed.at(-1) ?? shown[0]));
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [groups]);

  // Telefonda kategoriler yatay bir şerittir: etkin olanı görünür tut.
  useEffect(() => {
    const box = nav.current;
    const link = active ? box?.querySelector<HTMLElement>(`[href="#${sectionId(active)}"]`) : null;
    if (box && link && box.scrollWidth > box.clientWidth) box.scrollTo({ left: link.offsetLeft - box.offsetLeft - 16 });
  }, [active]);

  return (
    <div className="mt-6">
      <div role="search" className="flex flex-wrap gap-2 rounded-xl border border-line bg-panel p-3 shadow-paper">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label={t("Kaynak ara")}
          placeholder={t("Ara: önbellek, kafka, canary…")}
          className="min-w-0 flex-1 basis-56 rounded-lg bg-white px-3 py-2 text-sm ring-1 ring-line focus:outline-none focus:ring-2 focus:ring-accent"
        />
        <select
          value={access}
          onChange={(e) => setAccess(e.target.value)}
          aria-label={t("Erişim türü")}
          className="rounded-lg bg-white px-3 py-2 text-sm ring-1 ring-line focus:outline-none focus:ring-2 focus:ring-accent"
        >
          <option value="all">{t("Tüm erişim türleri")}</option>
          {Object.entries(accessLabels).map(([k, v]) => (
            <option key={k} value={k}>
              {t(v)}
            </option>
          ))}
        </select>
        <p role="status" className="self-center px-1 text-xs tabular-nums text-muted">{t("{n} kaynak listeleniyor", { n: total })}</p>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_260px] lg:items-start lg:gap-6">
        <nav
          ref={nav}
          aria-label={t("Kategoriler")}
          className="sticky top-14 z-20 -mx-5 flex gap-1 overflow-x-auto border-y border-line bg-panel px-5 py-2 lg:order-2 lg:top-20 lg:mx-0 lg:max-h-[calc(100vh-6rem)] lg:flex-col lg:overflow-y-auto lg:rounded-xl lg:border lg:p-3 lg:shadow-paper"
        >
          {groups.map(({ cat, items }) => {
            const label = t(resourceCategoryLabels[cat] ?? cat);
            const base = "flex shrink-0 items-center justify-between gap-3 whitespace-nowrap rounded-lg px-3 py-2 text-sm lg:whitespace-normal lg:py-2.5";
            const count = <span className="text-xs tabular-nums text-muted">{items.length}</span>;
            return items.length ? (
              <a
                key={cat}
                href={`#${sectionId(cat)}`}
                onClick={() => {
                  clicked.current = cat;
                  setActive(cat);
                }}
                aria-current={active === cat ? "location" : undefined}
                className={`${base} focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent ${active === cat ? "bg-accent-soft font-medium text-accent-deep" : "hover:bg-panel-2"}`}
              >
                {label}
                {count}
              </a>
            ) : (
              <span key={cat} className={`${base} text-muted opacity-60`}>
                {label}
                {count}
              </span>
            );
          })}
        </nav>

        <div className="min-w-0 rounded-xl border border-line bg-panel px-4 pb-2 shadow-paper sm:px-6 lg:order-1">
          {total === 0 && <p className="py-10 text-center text-sm text-muted">{t("Bu aramaya uyan kaynak çıkmadı. Aramayı kısaltın ya da erişim türünü değiştirin.")}</p>}
          {groups.map(({ cat, items }) =>
            items.length ? (
              <section key={cat} id={sectionId(cat)} aria-labelledby={`${sectionId(cat)}-baslik`} className="scroll-mt-28 pt-6 lg:scroll-mt-16">
                <h2 id={`${sectionId(cat)}-baslik`} className="border-b border-line pb-2 font-display text-xl font-semibold">
                  {t(resourceCategoryLabels[cat] ?? cat)}
                </h2>
                <ul className="divide-y divide-line">
                  {items.map((r) => (
                    <Row key={r.id} r={r} logo={logos[r.id]} levels={usage[r.id]} />
                  ))}
                </ul>
              </section>
            ) : null,
          )}
        </div>
      </div>
    </div>
  );
}
