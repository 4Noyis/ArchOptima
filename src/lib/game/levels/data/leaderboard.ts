/* Sayılar tasarım belgesinden üretildi; metinler ../leaderboard.ts içinde. Belge: docs/arena/levels/14-leaderboard.md */
import type { LevelData } from "../types";

export const data: LevelData = {
  number: 14, tier: "zor", stars: 1, track: "data",
  budget: 155, latencyGoalMs: 220, cacheHit: 0.6, drainSeconds: 0, edgeShare: 0.5,
  catalog: ["haproxy", "node", "go", "java", "redis", "kafka", "postgres", "cassandra", "replica", "zset", "zset-replica"],
  traps: ["cassandra", "replica"],
  dbKinds: ["postgres", "cassandra"],
  waves: [
    { requests: 150, readShare: 0.55, spike: 1, reward: 65, event: "campaign" },
    { requests: 300, readShare: 0.55, spike: 1.1, reward: 65, event: "gcPause" },
    { requests: 460, readShare: 0.6, spike: 1.15, reward: 65, event: "tieBreak" },
    { requests: 620, readShare: 0.6, spike: 1.2, reward: 65, event: "storeCrash", struck: { zset: "zset-replica" } },
    { requests: 800, readShare: 0.6, spike: 1.25, reward: 0, event: "hotKey" },
  ],
  model: (s) => {
    const sets = s.n("zset");
    const askAll = s.dial === "hash" && sets > 1 ? 3 : 1; // karma ile bölünen tabloda ilk 10 bütün kümelerden toplanır
    const top10 = s.card("top10") ? 0.6 : 1;
    const ops = (s.P * s.w + s.P * s.r * askAll * top10) * (s.event === "hotKey" ? 1.5 : 1); // finalde herkes ilk 10'a bakar
    const archive = s.card("archive") ? 0.8 : 1;
    return {
      app: s.P,
      db: { reads: (s.P * s.r * (1 - s.hit) + (sets ? 0 : s.P * s.r * 5)) * archive, writes: s.P * s.w * (s.n("kafka") ? 0.5 : 1) },
      parts: {
        redis: s.P * s.r,
        haproxy: s.RAW,
        kafka: s.P * s.w,
        zset: s.dial === "one" ? ops * sets : ops, // bölünmeyen tabloda her küme yükün tamamını görür
      },
      path: [["haproxy", 1], ["app", 1], ["zset", 1], ["db", s.r * (1 - s.hit) + s.w * 0.3]],
    };
  },
  rules: [
    { wave: 3, ok: (s) => s.n("kafka") > 0 }, // eşit puanlarda önce ulaşanı gösteren puan kaydı
    { wave: 4, ok: (s) => s.n("zset-replica") > 0 && s.n("kafka") > 0 }, // sıralı kümenin yedeği ve tabloyu tamamlayan kayıt
  ],
};
