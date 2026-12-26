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
    const z = s.n("zset") ? 1 : 0;
    return {
      app: s.P,
      db: { reads: s.P * s.r * (1 - s.hit) + (z ? 0 : s.P * s.r * 5), writes: s.P * s.w * (s.n("kafka") ? 0.5 : 1) },
      parts: {
        redis: s.P * s.r,
        haproxy: s.RAW,
        kafka: s.P * s.w,
        zset: (s.P * s.w + s.P * s.r) * (s.event === "hotKey" ? 1.5 : 1),
      },
      path: [["haproxy", 1], ["app", 1], ["zset", 1], ["db", s.r * (1 - s.hit) + s.w * 0.3]],
    };
  },
  rules: [
    { wave: 3, ok: (s) => s.n("kafka") > 0 }, // a score log, so equal scores are ordered by time
    { wave: 4, ok: (s) => s.n("zset-replica") > 0 && s.n("kafka") > 0 }, // a follower for the sorted set, and the log to repair it
  ],
};
