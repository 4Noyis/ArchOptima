/* Sayılar tasarım belgesinden üretildi; metinler ../nearby.ts içinde. Belge: docs/arena/levels/12-nearby.md */
import type { LevelData } from "../types";

export const data: LevelData = {
  number: 12, tier: "orta", stars: 6, track: "location",
  budget: 160, latencyGoalMs: 320, cacheHit: 0.6, drainSeconds: 0, edgeShare: 0.5,
  catalog: ["node", "go", "redis", "kafka", "mysql", "postgres", "replica", "envoy", "geo-index", "elasticsearch"],
  traps: ["replica", "elasticsearch"],
  dbKinds: ["mysql", "postgres"],
  waves: [
    { requests: 150, readShare: 0.6, spike: 1, reward: 30, event: "regionLag", x: { up: 0.4 } },
    { requests: 340, readShare: 0.6, spike: 1.1, reward: 40, event: "driverSwarm", x: { up: 0.75 } },
    { requests: 440, readShare: 0.6, spike: 1.15, reward: 45, event: "noisyNeighbor", x: { up: 0.4 } },
    { requests: 560, readShare: 0.6, spike: 1.2, reward: 55, event: "dbBackup", x: { up: 0.45 } },
    { requests: 700, readShare: 0.65, spike: 1.25, reward: 0, event: "hotCell", x: { up: 0.35 } },
  ],
  model: (s) => {
    const geo = s.n("geo-index") ? 1 : 0;
    const search = s.P * (1 - s.x("up"));
    const moving = s.P * s.x("up");
    const hot = s.event === "hotCell" ? 2 : 1;
    return {
      app: search,
      db: { reads: search * (1 - s.hit) + (geo ? 0 : search * 4), writes: search * 0.12 + (geo && s.n("kafka") ? 0 : moving) },
      parts: {
        redis: search,
        envoy: s.RAW,
        kafka: moving,
        "geo-index": (moving + search * 1.3) * hot,
      },
      path: [["envoy", 1], ["app", 1], ["geo-index", 1], ["db", 1 - s.hit]],
    };
  },
  rules: [
  ],
};
