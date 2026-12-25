/* Sayılar tasarım belgesinden üretildi; metinler ../news-feed.ts içinde. Belge: docs/arena/levels/09-news-feed.md */
import type { LevelData } from "../types";

export const data: LevelData = {
  number: 9, tier: "orta", stars: 3, track: "messaging",
  budget: 220, latencyGoalMs: 400, cacheHit: 0.65, drainSeconds: 10, edgeShare: 0,
  catalog: ["cdn", "haproxy", "node", "go", "redis", "postgres", "cassandra", "replica", "rabbitmq", "fanout", "neo4j"],
  traps: ["cdn", "replica"],
  dbKinds: ["postgres", "cassandra"],
  waves: [
    { requests: 120, readShare: 0.85, spike: 1, reward: 40, event: "campaign" },
    { requests: 280, readShare: 0.85, spike: 1.1, reward: 40, event: "bots" },
    { requests: 410, readShare: 0.85, spike: 1.15, reward: 40, event: "coldCache" },
    { requests: 540, readShare: 0.86, spike: 1.2, reward: 40, event: "celebrity" },
    { requests: 640, readShare: 0.88, spike: 1.25, reward: 0, event: "dbBackup" },
  ],
  model: (s) => {
    const pull = s.n("fanout") && s.n("rabbitmq") && s.n("neo4j") ? 0 : 1;
    const rd = s.P * s.r * (5 * pull + (1 - pull) * (1 - s.hit) * 1.1);
    return {
      app: s.P,
      db: { reads: rd, writes: s.P * s.w },
      parts: {
        redis: s.P * s.r + (pull ? 0 : s.P * s.w * 10),
        haproxy: s.RAW,
        rabbitmq: s.P * s.w,
        fanout: s.job(s.P * s.w * 10),
        neo4j: s.P * s.w,
      },
      path: [["haproxy", 1], ["app", 1], ["db", s.r * (1 - s.hit) + s.w]],
    };
  },
  rules: [
    { wave: 2, ok: (s) => s.n("rabbitmq") > 0 && s.n("fanout") > 0 && s.n("neo4j") > 0 }, // a queue, fan-out workers and the follower graph
  ],
};
