/** Motor çıktısı İngilizcede: örnek profillerin hiçbir sonucunda Türkçe metin kalmamalı. */
import { describe, expect, it } from "vitest";
import { makeT } from "@/i18n/core";
import { en } from "@/i18n/en";
import { loadCatalog } from "@/lib/catalog/load";
import { loadCatalogDict, localize } from "@/lib/catalog/localize";
import { checkCompat } from "@/lib/engine/compat";
import { recommendDesign } from "@/lib/engine/design";
import { toMermaid } from "@/lib/engine/mermaid";
import { recommend } from "@/lib/engine/recommend";
import { buildScene, checksFor, zoneRationale } from "@/lib/engine/scene";
import { looseProfile, suggestTechnologies } from "@/lib/engine/suggest";
import { examples, localizeExample } from "@/lib/examples";

const t = makeT(en);
const catalog = { ...localize(loadCatalog(), loadCatalogDict("en")).catalog, t };

const TURKISH = /[çğışÇĞİŞ]/;
/** Kimlik alanları ve özgün adlar (eser, yazar, yayıncı) çevrilmez. */
const SKIP = new Set(["id", "url", "resource", "title:ref", "authors", "publisher"]);

function turkish(value: unknown, path: string, out: Set<string>) {
  if (typeof value === "string") {
    if (TURKISH.test(value)) out.add(`${path}: ${value}`);
  } else if (value instanceof Map) {
    for (const [k, v] of value) turkish(v, `${path}.${k}`, out);
  } else if (value && typeof value === "object") {
    // Kaynak bağlantısında `title` eserin özgün adıdır.
    const isRef = "url" in value && "access" in value;
    for (const [k, v] of Object.entries(value))
      if (!SKIP.has(k) && !(isRef && SKIP.has(`${k}:ref`))) turkish(v, `${path}.${k}`, out);
  }
}

describe("motor çıktısı İngilizce", () => {
  it.each(examples.map((e) => [e.id, e] as const))("%s", (_, raw) => {
    const example = localizeExample(raw, t);
    const profile = looseProfile(example.profile);
    const result = recommend(profile, catalog);
    const views = result.recommendations.map((rec) => {
      const scene = buildScene(rec, t);
      return {
        scene,
        zones: scene.zones.map((z) => ({ why: zoneRationale(rec, z, t), checks: checksFor(rec, scene, z.id, t) })),
        mermaid: toMermaid(rec.graph, rec.pattern.name, t),
      };
    });
    const out = new Set<string>();
    turkish(
      {
        example,
        result,
        views,
        design: recommendDesign(profile, catalog),
        compat: checkCompat(profile, catalog),
        suggestions: suggestTechnologies(profile, catalog),
      },
      "",
      out,
    );
    expect([...out]).toEqual([]);
  });
});
