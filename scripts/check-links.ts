/**
 * Kaynak kütüphanesindeki URL'lerin erişilebilirliğini kontrol eder.
 * 401/403/429/444 cevapları çoğunlukla bot korumasıdır; uyarı olarak raporlanır.
 *
 *   npm run links:check
 */
import { loadCatalog } from "../src/lib/catalog/load";

const BOT_BLOCK = new Set([401, 403, 429, 444, 999]);

async function check(url: string): Promise<number> {
  try {
    const res = await fetch(url, {
      redirect: "follow",
      headers: { "user-agent": "Mozilla/5.0 (compatible; ArchOptimaLinkCheck/1.0)" },
      signal: AbortSignal.timeout(15000),
    });
    return res.status;
  } catch {
    return 0;
  }
}

async function main() {
  const catalog = loadCatalog();
  const items = Object.values(catalog.resources);
  let broken = 0;
  let warned = 0;
  
  const results = await Promise.all(items.map(async (r) => ({ r, status: await check(r.url) })));
  for (const { r, status } of results) {
    if (status >= 200 && status < 400) continue;
    if (BOT_BLOCK.has(status)) {
      warned++;
      console.warn(`⚠ ${status} ${r.id} → ${r.url} (muhtemelen bot koruması)`);
    } else {
      broken++;
      console.error(`✗ ${status || "ağ hatası"} ${r.id} → ${r.url}`);
    }
  }
  console.log(`\n${items.length} bağlantı: ${items.length - broken - warned} tamam, ${warned} uyarı, ${broken} kırık`);
  process.exit(broken ? 1 : 0);
}

void main();
