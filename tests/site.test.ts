/** Site iskeleti: üst menünün adresleri iki dilde de var, eski /game adresi ana sayfaya geçici yönlenir. */
import fs from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { I18nProvider } from "@/i18n/context";
import { en } from "@/i18n/en";
import { loadCatalog } from "@/lib/catalog/load";
import { NavLinks } from "@/views/SiteNav";
import nextConfig from "../next.config";

const nav = (lang: "tr" | "en", path?: string) => {
  const html = renderToStaticMarkup(createElement(I18nProvider, { lang, dict: lang === "en" ? en : undefined, catalog: loadCatalog() } as unknown as Parameters<typeof I18nProvider>[0], createElement(NavLinks, { path })));
  return [...html.matchAll(/<a ([^>]*)>([^<]*)<\/a>/g)].map(([, attrs, text]) => ({ text, href: attrs.match(/href="([^"]+)"/)![1], current: attrs.match(/aria-current="([^"]+)"/)?.[1] }));
};

describe("üst menü", () => {
  it("üç bağlantı, iki dilde de var olan sayfalara gider", () => {
    expect(nav("tr").map((l) => [l.text, l.href])).toEqual([["Arena", "/"], ["Tasarım masası", "/system-design"], ["Kaynaklar", "/resources"]]);
    expect(nav("en").map((l) => [l.text, l.href])).toEqual([["Arena", "/en"], ["Drafting table", "/en/system-design"], ["Sources", "/en/resources"]]);
    for (const { href } of nav("tr")) for (const root of ["src/app/(tr)", "src/app/en"]) expect(fs.existsSync(`${root}${href === "/" ? "" : href}/page.tsx`), root + href).toBe(true);
  });
  it("bulunulan sayfayı işaretler; alt sayfada bölümü, adres bilinmiyorken hiçbirini", () => {
    const marks = (path?: string) => nav("tr", path).map((l) => l.current);
    expect(marks("/")).toEqual(["page", undefined, undefined]);
    expect(marks("/resources")).toEqual([undefined, undefined, "page"]);
    expect(marks("/system-design/new")).toEqual([undefined, "true", undefined]);
    expect(marks()).toEqual([undefined, undefined, undefined]);
  });
});

it("/game geçici olarak ana sayfaya yönlenir", async () => {
  expect(await nextConfig.redirects!()).toEqual([
    { source: "/game", destination: "/", permanent: false },
    { source: "/en/game", destination: "/en", permanent: false },
  ]);
});
