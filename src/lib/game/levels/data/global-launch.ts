/* Sayılar tasarım belgesinden üretildi; metinler ../global-launch.ts içinde. Belge: docs/arena/levels/27-global-launch.md */
import type { LevelData } from "../types";

export const data: LevelData = {
  number: 27, tier: "uzman", stars: 7, track: "foundations",
  budget: 250, latencyGoalMs: 260, cacheHit: 0.7, drainSeconds: 0, edgeShare: 0.5,
  catalog: ["cdn", "haproxy", "node", "go", "java", "redis", "kafka", "postgres", "cassandra", "replica", "standby", "geo-dns", "region-b", "x-repl"],
  traps: ["java", "standby"],
  dbKinds: ["postgres", "cassandra"],
  waves: [
    { requests: 200, readShare: 0.88, spike: 1, reward: 40, event: "campaign" },
    { requests: 400, readShare: 0.88, spike: 1.05, reward: 40, event: "bots" },
    { requests: 650, readShare: 0.88, spike: 1.1, reward: 40, event: "oceanLag" },
    { requests: 900, readShare: 0.89, spike: 1.1, reward: 40, event: "dbBackup" },
    { requests: 1150, readShare: 0.89, spike: 1.15, reward: 40, event: "coldCache" },
    { requests: 1400, readShare: 0.9, spike: 1.2, reward: 40, event: "regionDown", struck: { postgres: "x-repl", cassandra: "x-repl" } },
    { requests: 1700, readShare: 0.9, spike: 1.25, reward: 0, event: "hotKey" },
  ],
  model: (s) => {
    // CDN yalnız okumaları yanıtlar: yazmaların hepsi sunucuya ve veritabanına iner.
    const R = (s.U * (1 - s.edge) + s.B) * s.r;
    const W = (s.U + s.B) * s.w;
    const rb = s.n("region-b") && s.n("geo-dns") ? 1 : 0;
    const sp = !rb || s.event === "regionDown" ? 1 : 0.5;
    const far = rb ? 0 : s.event === "oceanLag" ? 90 : 35;
    // Kapanan bölgenin kullanıcıları ötekine geçene kadar bekler; "Bölge tatbikatı" kartı geçişi hazırlar.
    const move = s.event === "regionDown" && !s.card("drill") ? 30 : 0;
    // "Güneşi takip et" kartı: yedeğin aldığı dörtte bir geri gelir, iş aynı dolulukta kalır.
    const night = s.event === "dbBackup" && s.card("sun") ? 0.75 : 1;
    return {
      app: (R + W) * sp,
      db: { reads: R * (1 - s.hit) * (s.n("x-repl") && rb && s.event !== "regionDown" ? 0.55 : 1) * night, writes: W * (s.n("kafka") ? 0.5 : 1) * night },
      parts: {
        redis: R * sp,
        cdn: s.RAW,
        haproxy: (s.U * (1 - s.r * s.edge) + (s.RAW - s.U) * (s.n("cdn") ? 0.2 : 1)) * sp,
        kafka: W,
      },
      path: [["cdn", 1], ["haproxy", 1 - s.r * s.edge], ["app", 1 - s.r * s.edge], ["db", s.r * (1 - s.edge) * (1 - s.hit) + s.w]],
      extraMs: far + move,
    };
  },
  rules: [
    { wave: 3, ok: (s) => s.n("region-b") > 0 && s.n("geo-dns") > 0 }, // a second region, and a DNS that sends users to the closest one
    { wave: 6, ok: (s) => s.n("region-b") > 0 && s.n("geo-dns") > 0 && s.n("x-repl") > 0 }, // a second region that still stands, with a copy of the data
  ],
};
