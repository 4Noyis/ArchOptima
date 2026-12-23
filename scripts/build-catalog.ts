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

const checkOnly = process.argv.includes("--check");

try {
  const catalog = loadCatalog();
  const counts = {
    kaynak: Object.keys(catalog.resources).length,
    teknoloji: Object.keys(catalog.technologies).length,
    aşama: Object.keys(catalog.stages).length,
    desen: catalog.patterns.length,
    "öneri kuralı": catalog.techRules.length,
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
