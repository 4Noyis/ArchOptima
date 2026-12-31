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
    <span className="grid w-7 shrink-0 justify-center pt-0.5 sm:w-9">
      {logo ? (
        <ToolLogo logo={logo} size={26} />
      ) : (
        <svg aria-hidden viewBox="0 0 24 24" width={26} height={26} fill="none" stroke="currentColor" strokeWidth={1.5} className="text-ink-muted">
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
    <li className="flex gap-3 py-5 sm:gap-5">
      <Thumb r={r} logo={logo} />
      <div className="min-w-0 flex-1">
        <a href={r.url} target="_blank" rel="noreferrer" className="group block w-fit max-w-full">
          <span className="block font-condensed text-xl leading-6 font-semibold text-pretty">{r.title}</span>
          <span className="block truncate text-sm text-petrol underline decoration-foam-edge underline-offset-3 group-hover:decoration-petrol">{shortUrl(r.url)}</span>
        </a>
        <p className="mt-1.5 max-w-[72ch] text-base">{r.summary}</p>
        <ul className="mt-2 flex flex-wrap gap-x-5 text-sm text-ink-muted">
          {[
            t(resourceTypeLabels[r.type]),
            t(accessLabels[r.access]),
            r.authors?.join(", "),
            r.publisher,
            r.year,
            r.license,
          ].filter(Boolean).map((x, i) => <li key={i}>{x}</li>)}
        </ul>
        {levels && (
          <p className="text-sm text-ink-muted">
            {t("Arenada: {levels}", { levels: levels.slice(0, SHOWN_LEVELS).join(", ") })}
            {levels.length > SHOWN_LEVELS && `, +${levels.length - SHOWN_LEVELS}`}
          </p>
        )}
        {r.keyPoints && (
          <details className="mt-1.5 text-sm">
            <summary className="w-fit font-condensed font-medium text-petrol hover:underline">{t("Öne çıkan bölümler ({n})", { n: r.keyPoints.length })}</summary>
            <dl className="mt-2 max-w-[72ch] space-y-2">
              {r.keyPoints.map((k) => (
                <div key={k.section}>
                  <dt className="font-medium">{k.section}</dt>
                  <dd className="text-ink-muted">{k.note}</dd>
                </div>
              ))}
            </dl>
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
    <div className="foam mt-7 rounded-sheet">
      <div role="search" className="flex flex-wrap items-center gap-3 border-b border-foam-edge px-4 py-4 sm:px-8">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label={t("Kaynak ara")}
          placeholder={t("Ara: önbellek, kafka, canary…")}
          className="field min-w-0 flex-1 basis-56 px-3 py-2 placeholder:text-ink-muted"
        />
        <select value={access} onChange={(e) => setAccess(e.target.value)} aria-label={t("Erişim türü")} className="field px-2.5 py-2 font-medium">
          <option value="all">{t("Tüm erişim türleri")}</option>
          {Object.entries(accessLabels).map(([k, v]) => (
            <option key={k} value={k}>
              {t(v)}
            </option>
          ))}
        </select>
        <p role="status" className="font-condensed text-sm font-medium text-ink-muted tabular-nums">{t("{n} kaynak listeleniyor", { n: total })}</p>
      </div>

      <div className="lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)] lg:items-start">
        <nav
          ref={nav}
          aria-label={t("Kategoriler")}
          className="sticky top-14 z-20 flex gap-1 overflow-x-auto max-lg:[scrollbar-width:none] border-b border-foam-edge bg-foam px-2 py-1.5 max-lg:pt-2.5 lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:flex-col lg:gap-0 lg:overflow-y-auto lg:border-0 lg:py-8 lg:pr-0 lg:pl-5"
        >
          {groups.map(({ cat, items }) => {
            const label = t(resourceCategoryLabels[cat] ?? cat);
            const base = "flex shrink-0 items-baseline justify-between gap-3 border-b-3 px-3 py-1.5 font-condensed text-base font-medium whitespace-nowrap lg:border-b-0 lg:border-l-3 lg:whitespace-normal";
            const count = <span className="text-sm text-ink-muted tabular-nums">{items.length}</span>;
            return items.length ? (
              <a
                key={cat}
                href={`#${sectionId(cat)}`}
                onClick={() => {
                  clicked.current = cat;
                  setActive(cat);
                }}
                aria-current={active === cat ? "location" : undefined}
                className={`${base} focus-visible:-outline-offset-2 ${active === cat ? "border-petrol bg-foam-2 text-ink" : "border-transparent text-ink-muted hover:text-ink hover:underline"}`}
              >
                {label}
                {count}
              </a>
            ) : (
              <span key={cat} className={`${base} border-transparent text-ink-muted opacity-60`}>
                {label}
                {count}
              </span>
            );
          })}
        </nav>

        <div className="min-w-0 px-4 pb-4 sm:px-8 lg:pl-10">
          {total === 0 && <p className="py-14 text-ink-muted">{t("Bu aramaya uyan kaynak çıkmadı. Aramayı kısaltın ya da erişim türünü değiştirin.")}</p>}
          {groups.map(({ cat, items }) =>
            items.length ? (
              <section key={cat} id={sectionId(cat)} aria-labelledby={`${sectionId(cat)}-baslik`} className="scroll-mt-28 pt-8 lg:scroll-mt-14">
                <h2 id={`${sectionId(cat)}-baslik`} className="text-3xl">
                  {t(resourceCategoryLabels[cat] ?? cat)}
                </h2>
                <ul className="divide-y divide-foam-edge">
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
