/** Bölümlerin kaynakları: oyundaki liste tasarım dosyalarıyla aynı mı, her kaynak kütüphanede var mı, ekranda dürüst yazıyor mu? */
import fs from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { LevelSources } from "@/components/game/LevelSources";
import { I18nProvider } from "@/i18n/context";
import { tTr } from "@/i18n/core";
import { loadCatalog } from "@/lib/catalog/load";
import { linkSources, SOURCES } from "@/lib/game/levels/sources";
import { SCENARIOS, TUTORIAL } from "@/lib/game/scenario";
import { ResourcesPage } from "@/views/ResourcesPage";

const DIR = "docs/arena/levels";
const catalog = loadCatalog();
const linked = linkSources(catalog.resources, tTr);
const LEVELS = [TUTORIAL, ...SCENARIOS];

/** Tasarım dosyası: ön bölümdeki sıra, "Sources" tablosunun son sütunundaki okuma durumu. */
const designs = fs.readdirSync(DIR).filter((f) => f.endsWith(".md")).map((f) => {
  const text = fs.readFileSync(`${DIR}/${f}`, "utf8");
  const { id, sources } = parse(text.split("---")[1]) as { id: string; sources: string[] };
  const table = text.split("\n## Sources\n")[1].split("\n## ")[0];
  const status = new Map([...table.matchAll(/^\|.*\(`([^`]+)`\).*\|([^|]+)\|\s*$/gm)].map((x) => [x[1], x[2].trim()] as const));
  const having = (ok: (s: string) => boolean) => sources.filter((s) => ok(status.get(s)!));
  return { id, sources, status, read: having((s) => s === "read"), abstract: having((s) => s === "abstract only"), further: having((s) => s !== "read" && s !== "abstract only") };
});

describe("bölümlerin kaynakları", () => {
  it("tasarım dosyasında ön bölüm ile tablo aynı kaynakları sayar", () => {
    for (const d of designs) expect([...d.status.keys()].sort(), d.id).toEqual([...d.sources].sort());
  });
  it("okunan ve okunmayan kaynaklar tasarım dosyasındakiyle aynı", () => {
    const written = Object.fromEntries(Object.entries(SOURCES).map(([id, s]) => [id, { abstract: [], ...s }]));
    expect(written).toEqual(Object.fromEntries(designs.map(({ id, read, abstract, further }) => [id, { read, abstract, further }])));
  });
  it("öğretici dahil her bölümün okunmuş en az bir kaynağı var, fazladan bölüm yok", () => {
    expect(Object.keys(SOURCES).sort()).toEqual(LEVELS.map((s) => s.id).sort());
    expect(LEVELS.filter((s) => !SOURCES[s.id].read.length).map((s) => s.id)).toEqual([]);
  });
  it("her kaynak kütüphanede var", () => {
    const ids = Object.values(SOURCES).flatMap((s) => [...s.read, ...(s.abstract ?? []), ...s.further]);
    expect(ids.filter((id) => !catalog.resources[id])).toEqual([]);
  });
});

describe("bölüm sonundaki kaynak listesi", () => {
  const html = (id: string) => renderToStaticMarkup(createElement(I18nProvider, { lang: "tr" } as unknown as Parameters<typeof I18nProvider>[0], createElement(LevelSources, linked[id])));
  const links = (s: string) => [...s.matchAll(/<a href="([^"]+)" target="_blank"/g)].map((x) => x[1].replaceAll("&amp;", "&"));
  it("ilk bakışta en çok üç kaynak görünür ve hepsi okunmuştur; kalanı açılır listededir", () => {
    for (const { id } of LEVELS) {
      const { read, abstract = [], further } = SOURCES[id];
      const [open, folded = ""] = html(id).split("<details");
      const url = (r: string) => catalog.resources[r].url;
      expect(links(open), id).toEqual(read.slice(0, 3).map(url));
      expect(links(folded), id).toEqual([...read.slice(3), ...abstract, ...further].map(url));
    }
  });
  it("okunmayan kaynak okunmuş gibi yazılmaz", () => {
    const [read, notRead] = html("telemetry").split("bu bölüm için okumadık");
    expect(read).toContain("InfluxDB OSS v2 Documentation");
    expect(read).not.toContain("Line protocol");
    expect(notRead).toContain("Line protocol");
    expect(html("blog")).toMatch(/Scaling Memcache at Facebook.*yalnız özetini okuduk/);
    expect(html("pastebin")).not.toContain("okumadık");
  });
});

describe("kaynaklar sayfası", () => {
  const page = renderToStaticMarkup(createElement(I18nProvider, { lang: "tr" } as unknown as Parameters<typeof I18nProvider>[0], createElement(ResourcesPage, { lang: "tr" })));
  const row = (id: string) => page.split("<li ").find((x) => x.includes(`href="${catalog.resources[id].url}"`))!;
  it("kaynağın altında onu okuyarak yazdığımız bölümler yazar: en çok üç ad, sonra sayı", () => {
    for (const id of Object.keys(catalog.resources)) {
      const names = LEVELS.filter((s) => SOURCES[s.id].read.includes(id)).map((s) => tTr(s.title).replaceAll("'", "&#x27;"));
      const line = row(id).match(/Arenada: ([^<]*)/)?.[1];
      expect(line, id).toBe(names.length ? names.slice(0, 3).join(", ") + (names.length > 3 ? `, +${names.length - 3}` : "") : undefined);
    }
  });
});
