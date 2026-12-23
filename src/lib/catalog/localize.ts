/** Kataloğun metin alanlarını sözlükle çevirir. Kimlikler, kurallar ve özgün eser adları değişmez. */
import fs from "node:fs";
import path from "node:path";
import type { Dict } from "../../i18n/core";
import type { Catalog } from "../schema";

/** Her zaman cümle olan alanlar: çevirisi yoksa eksiktir. */
const PROSE = new Set([
  "summary", "reason", "why", "note", "benefits", "description", "input", "output", "functional", "nonFunctional",
  "tagline", "pros", "cons", "text", "fix", "tradeoffs", "steps", "hint",
]);
/** Özel ad da olabilen alanlar: sözlükte yoksa olduğu gibi kalır; Türkçe harf içeriyorsa eksik sayılır. */
const NAMES = new Set(["name", "title", "label", "section", "license", "options", "publisher", "layer"]);
const TURKISH = /[çğıöşüÇĞİÖŞÜ]/;
/** Eserin özgün adı ve yayıncısı çevrilmez; yalnız ada eklenen Türkçe açıklama (sözlükte varsa) çevrilir. */
const keepOriginal = (top: string, field: string) => top === "resources" && (field === "title" || field === "publisher");

export function localize(catalog: Catalog, dict: Dict): { catalog: Catalog; missing: string[]; names: string[]; used: Set<string> } {
  const missing = new Set<string>();
  const names = new Set<string>();
  const used = new Set<string>();
  const walk = (v: unknown, field: string, top: string): unknown => {
    if (Array.isArray(v)) return v.map((x) => walk(x, field, top));
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, k, top)]));
    if (typeof v !== "string" || !(PROSE.has(field) || NAMES.has(field))) return v;
    if (dict[v] !== undefined) {
      used.add(v);
      return dict[v];
    }
    if (keepOriginal(top, field) && !TURKISH.test(v)) return v;
    if (PROSE.has(field) || TURKISH.test(v)) missing.add(v);
    else names.add(v);
    return v;
  };
  const out = Object.fromEntries(Object.entries(catalog).map(([top, v]) => [top, walk(v, "", top)])) as unknown as Catalog;
  return { catalog: out, missing: [...missing], names: [...names], used };
}

export function loadCatalogDict(lang: string, root = process.cwd()): Dict {
  const dir = path.join(root, "catalog", "i18n", lang);
  return Object.assign({}, ...fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort().map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"))));
}
