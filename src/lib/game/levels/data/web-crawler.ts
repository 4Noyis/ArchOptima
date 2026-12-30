/* Sayılar tasarım belgesinden üretildi; metinler ../web-crawler.ts içinde. Belge: docs/arena/levels/18-web-crawler.md */
import type { LevelData } from "../types";

export const data: LevelData = {
  number: 18, tier: "zor", stars: 5, track: "data",
  budget: 170, latencyGoalMs: 900, cacheHit: 0.5, drainSeconds: 0, edgeShare: 0.5,
  catalog: ["nginx", "redis", "kafka", "cassandra", "minio", "frontier", "fetcher", "parser", "dns-cache", "seen-set", "elasticsearch"],
  traps: ["redis", "nginx", "cassandra"],
  dbKinds: ["elasticsearch", "cassandra"],
  waves: [
    { requests: 100, readShare: 0.1, spike: 1, reward: 25, event: "slowSite" },
    { requests: 180, readShare: 0.1, spike: 1.05, reward: 35, event: "duplicatePages" },
    { requests: 280, readShare: 0.1, spike: 1.1, reward: 40, event: "dnsSlow" },
    { requests: 380, readShare: 0.1, spike: 1.15, reward: 45, event: "crawlTrap" },
    { requests: 480, readShare: 0.1, spike: 1.2, reward: 0, event: "fetcherCrash", down: { "fetcher": 1 } },
  ],
  model: (s) => {
    const dup = s.n("seen-set") ? 1 : s.event === "duplicatePages" ? 1.6 : s.event === "crawlTrap" ? 4 : 1.3;
    const dn = s.n("dns-cache") ? 1 : s.event === "dnsSlow" ? 2.2 : 1.3;
    const sl = s.event === "slowSite" ? 1.2 : 1;
    const again = s.card("contact") ? 0.85 : 1; // kim olduğunu söyleyen tarayıcı engellenmez, aynı sayfayı yeniden denemez
    const X = s.U * dup * (s.card("importance") ? 0.8 : 1);
    const docs = X * 0.9;
    return {
      db: { reads: s.U * 0.05, writes: docs * (s.n("kafka") ? 0.5 : 1) }, // Kafka belgeleri dizine toplu yazdırır
      parts: {
        frontier: X * 2,
        fetcher: X * dn * sl * again,
        parser: X,
        "seen-set": X * 6,
        minio: X,
        kafka: docs,
      },
      path: [["frontier", 1], ["fetcher", 1.4 * dn * sl * again], ["parser", 1], ["seen-set", 1], ["minio", 1], ["db", 1]],
    };
  },
  rules: [
    { wave: 0, ok: (s) => s.n("frontier") > 0 && s.n("fetcher") > 0 && s.n("parser") > 0 && s.n("minio") > 0 }, // a frontier, a fetcher, a parser and page storage
    { wave: 0, ok: (s) => s.n("elasticsearch") > 0 }, // an index you can search
    { wave: 4, ok: (s) => s.n("seen-set") > 0 }, // a memory of pages that were already read
  ],
};
