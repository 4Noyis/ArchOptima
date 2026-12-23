/**
 * Sistem tasarımı (backend) yapı taşları ve şirket örnekleri.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { loadCatalog } from "@/lib/catalog/load";
import { recommendDesign } from "@/lib/engine/design";
import { recommend } from "@/lib/engine/recommend";
import { looseProfile } from "@/lib/engine/suggest";
import { examples } from "@/lib/examples";
import { ProfileSchema, type Catalog, type ProfileInput } from "@/lib/schema";

let catalog: Catalog;
beforeAll(() => {
  catalog = loadCatalog();
});

const ids = (input: Partial<ProfileInput>) => recommendDesign(looseProfile(input as ProfileInput), catalog).picks.map((p) => p.block.id);

describe("sistem tasarımı yapı taşları", () => {
  it("ihtiyaç seçilmezse ve kısıtlar varsayılansa öneri yok, soru sorulur", () => {
    const r = recommendDesign(looseProfile({} as ProfileInput), catalog);
    expect(r.picks).toEqual([]);
    expect(r.needsTraits).toBe(true);
  });

  it("arka plan işleri → mesaj kuyruğu; olay akışı → log tabanlı akış", () => {
    expect(ids({ design: { traits: ["async-jobs"] } })).toEqual(["message-queue"]);
    expect(ids({ design: { traits: ["event-stream"] } })).toEqual(["event-stream"]);
  });

  it("okuma ağırlıklı → önbellek + replikasyon; arama → arama indeksi; büyük dosya → nesne depolama + CDN", () => {
    expect(ids({ design: { traits: ["read-heavy"] } })).toEqual(expect.arrayContaining(["cache", "db-replication"]));
    expect(ids({ design: { traits: ["search"] } })).toEqual(["search-index"]);
    expect(ids({ design: { traits: ["large-files"] } })).toEqual(expect.arrayContaining(["object-storage", "cdn"]));
  });

  it("yüksek erişilebilirlik ihtiyaç seçilmeden de yük dengeleyici ve replikasyon önerir", () => {
    const r = ids({ constraints: { availability: "high" } });
    expect(r).toEqual(expect.arrayContaining(["load-balancer", "db-replication"]));
  });

  it("öneriler katmana göre sıralı ve her biri neden + kaynak taşır", () => {
    const r = recommendDesign(
      looseProfile({ design: { traits: ["async-jobs", "global", "read-heavy", "public-api"], scale: "large" } } as ProfileInput),
      catalog,
    );
    const tiers = r.picks.map((p) => p.block.tier);
    const order = ["edge", "entry", "app", "data", "async"];
    expect([...tiers].sort((a, b) => order.indexOf(a) - order.indexOf(b))).toEqual(tiers);
    for (const p of r.picks) {
      expect(p.reasons.length).toBeGreaterThan(0);
      expect(p.refs.length).toBeGreaterThan(0);
    }
  });
});

describe("şirket örnekleri", () => {
  const companies = examples.filter((e) => e.company);

  it("en az dört şirket örneği; başlıkta şirket adı parantez içinde", () => {
    expect(companies.length).toBeGreaterThanOrEqual(4);
    for (const e of companies) expect(e.title).toContain(`(${e.company!.name}`);
  });

  it("her şirket örneği kaynağa bağlı, yazıda geçenler ve varsayımlar ayrı", () => {
    for (const e of companies) {
      expect(e.company!.refs.length).toBeGreaterThan(0);
      for (const r of e.company!.refs) expect(catalog.resources[r], `${e.id} → ${r}`).toBeDefined();
      expect(e.company!.facts.length).toBeGreaterThan(0);
      expect(e.company!.assumptions.length).toBeGreaterThan(0);
    }
  });

  it("her şirket örneği geçerli profil ve öneri üretir", () => {
    for (const e of companies) {
      const p = ProfileSchema.parse(e.profile);
      expect(recommend(p, catalog).recommendations.length, e.id).toBeGreaterThan(0);
    }
  });

  it("Stack Overflow örneği IIS/Windows'ta kalır; GitHub ve Shopify Kubernetes'tedir", () => {
    const top = (id: string) => recommend(ProfileSchema.parse(examples.find((e) => e.id === id)!.profile), catalog).recommendations[0];
    expect(top("company-stackoverflow-2016").delivery.runtime).toBe("windows-iis");
    expect(top("company-github-2017").delivery.runtime).toBe("kubernetes");
    expect(top("company-shopify-2018").delivery.runtime).toBe("kubernetes");
  });
});
