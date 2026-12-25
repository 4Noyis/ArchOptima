/* Sayılar tasarım belgesinden üretildi; metinler ../message-archive.ts içinde. Belge: docs/arena/levels/25-message-archive.md */
import type { LevelData } from "../types";

export const data: LevelData = {
  number: 25, tier: "uzman", stars: 5, track: "data",
  budget: 190, latencyGoalMs: 190, cacheHit: 0.2, drainSeconds: 10, edgeShare: 0.5,
  dbRing: true,
  catalog: ["node", "go", "redis", "cassandra", "envoy", "mongodb", "scylla", "data-service"],
  traps: ["mongodb", "redis", "cassandra"],
  dbKinds: ["scylla", "cassandra", "mongodb"],
  waves: [
    { requests: 140, readShare: 0.5, spike: 1, reward: 60, event: "campaign" },
    { requests: 250, readShare: 0.55, spike: 1.05, reward: 75, event: "hotPartition" },
    { requests: 360, readShare: 0.5, spike: 1.1, reward: 90, event: "nodeDown", dbDown: 1 },
    { requests: 470, readShare: 0.55, spike: 1.15, reward: 100, event: "tombstones" },
    { requests: 600, readShare: 0.5, spike: 1.2, reward: 0, event: "netSplit", dbDown: 1 },
  ],
  model: (s) => {
    const hp = s.n("data-service") ? 1 : s.event === "hotPartition" ? 3 : 1.5;
    const ts = s.event === "tombstones" ? 1.5 : 1;
    return {
      app: s.P,
      db: { reads: s.P * s.r * 2 * hp * ts, writes: s.P * s.w * 3 },
      parts: {
        envoy: s.RAW,
        "data-service": s.P,
      },
      path: [["envoy", 1], ["app", 1], ["data-service", 1], ["db", 1]],
    };
  },
  rules: [
    { wave: 0, ok: (s) => s.n("scylla") >= 3 }, // at least three nodes, one for each copy
    { wave: 2, ok: (s) => s.n("data-service") > 0 }, // a data service that merges equal requests
  ],
};
