/**
 * resources/ ve catalog/ altındaki YAML dosyalarını doğrular ve uygulamanın
 * kullandığı src/generated/catalog.json dosyasını üretir.
 *
 *   npm run catalog:build   → doğrula + üret
 *   npm run catalog:check   → yalnızca doğrula
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { CatalogError, loadCatalog } from "../src/lib/catalog/load";
import { loadCatalogDict, localize } from "../src/lib/catalog/localize";
import { SOURCES } from "../src/lib/game/levels/sources";

const checkOnly = process.argv.includes("--check");

try {
  const catalog = loadCatalog();
  const unknown = Object.entries(SOURCES).flatMap(([level, s]) =>
    [...s.read, ...(s.abstract ?? []), ...s.further].filter((id) => !catalog.resources[id]).map((id) => `arena bölümü ${level}: bilinmeyen kaynak "${id}"`),
  );
  if (unknown.length) throw new CatalogError(unknown);
  const counts = {
    kaynak: Object.keys(catalog.resources).length,
    şablon: catalog.sdDesigns.length,
    araç: Object.keys(catalog.sdTools).length,
  };
  if (!checkOnly) {
    const out = path.join(process.cwd(), "src", "generated", "catalog.json");
    fs.mkdirSync(path.dirname(out), { recursive: true });
    // İçerik özeti: aynı girdinin sonucu katalog değiştiği için mi değişti, görülebilsin.
    catalog.version = crypto.createHash("sha256").update(JSON.stringify(catalog)).digest("hex").slice(0, 10);
    fs.writeFileSync(out, JSON.stringify(catalog));
    const en = localize(catalog, loadCatalogDict("en"));
    fs.writeFileSync(out.replace(/\.json$/, ".en.json"), JSON.stringify(en.catalog));
    // Üretimi durdurmaz (metin Türkçe görünür); npm test eksik çeviride başarısız olur.
    if (en.missing.length) console.warn(`⚠ ${en.missing.length} katalog metninin İngilizcesi eksik (catalog/i18n/en/)`);
  }
  console.log(
    `✓ Katalog geçerli — ${Object.entries(counts)
      .map(([k, v]) => `${v} ${k}`)
      .join(", ")}`,
  );
} catch (e) {
  if (e instanceof CatalogError) {
    console.error(e.message);
    process.exit(1);
  }
  throw e;
}
