/* Sayılar tasarım belgesinden üretildi; metinler ../autocomplete.ts içinde. Belge: docs/arena/levels/15-autocomplete.md */
import type { LevelData } from "../types";

export const data: LevelData = {
  number: 15, tier: "zor", stars: 2, track: "data",
  budget: 185, latencyGoalMs: 150, cacheHit: 0.85, drainSeconds: 10, edgeShare: 0.6,
  catalog: ["cdn", "haproxy", "node", "go", "redis", "kafka", "postgres", "trie-cache", "trie-builder", "mongodb", "elasticsearch"],
  traps: ["postgres", "elasticsearch"],
  dbKinds: ["mongodb", "postgres"],
  waves: [
    { requests: 250, readShare: 0.95, spike: 1, reward: 55, event: "campaign" },
    { requests: 450, readShare: 0.95, spike: 1.1, reward: 55, event: "coldCache" },
    { requests: 700, readShare: 0.95, spike: 1.15, reward: 55, event: "trending" },
    { requests: 950, readShare: 0.95, spike: 1.2, reward: 55, event: "serverCrash" },
    { requests: 1200, readShare: 0.96, spike: 1.25, reward: 0, event: "regionLag" },
  ],
  model: (s) => {
    const O = s.U * (1 - s.r * s.edge) + s.B;
    const tr = s.n("trie-cache") ? 1 : 0;
    const lg = s.n("trie-builder") ? 0.1 : 1;
    return {
      app: O,
      db: { reads: O * s.r * (1 - s.hit) * (tr ? 1 : 6), writes: O * 0.3 * lg },
      parts: {
        cdn: s.RAW,
        haproxy: s.RAW * (1 - s.r * s.edge),
        "trie-cache": O * s.r,
        redis: O * s.r,
        kafka: O * 0.1,
      },
      path: [["cdn", 1], ["haproxy", 1 - s.r * s.edge], ["app", 1 - s.r * s.edge], ["trie-cache", 1], ["db", (1 - s.hit) * (1 - s.r * s.edge)]],
    };
  },
  rules: [
    { wave: 3, ok: (s) => s.n("trie-builder") > 0 && s.n("kafka") > 0 }, // a query log and a builder, so new trends show up
  ],
};
