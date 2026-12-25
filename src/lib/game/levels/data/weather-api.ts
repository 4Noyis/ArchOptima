/* Sayılar tasarım belgesinden üretildi; metinler ../weather-api.ts içinde. Belge: docs/arena/levels/02-weather-api.md */
import type { LevelData } from "../types";

export const data: LevelData = {
  number: 2, tier: "kolay", stars: 2, track: "foundations",
  budget: 110, latencyGoalMs: 400, cacheHit: 0.8, drainSeconds: 10, edgeShare: 0.9,
  catalog: ["cdn", "nginx", "node", "go", "redis", "sqlite", "mysql", "replica", "varnish"],
  traps: ["replica"],
  dbKinds: ["sqlite", "mysql"],
  waves: [
    { requests: 150, readShare: 0.95, spike: 1, reward: 30, event: "regionLag" },
    { requests: 300, readShare: 0.95, spike: 1.1, reward: 40, event: "coldCache" },
    { requests: 500, readShare: 0.96, spike: 1.15, reward: 50, event: "noisyNeighbor" },
    { requests: 700, readShare: 0.96, spike: 1.25, reward: 60, event: "bots" },
    { requests: 820, readShare: 0.97, spike: 1.25, reward: 0, event: "hotKey" },
  ],
  model: (s) => {
    const fr = s.n("cdn") ? s.edge : s.n("varnish") ? 0.5 : 0;
    const O = s.U * (1 - s.r * fr) + s.B;
    return {
      app: O,
      db: { reads: O * s.r * (1 - s.hit), writes: O * s.w },
      parts: {
        redis: O * s.r,
        cdn: s.RAW,
        nginx: s.RAW,
        varnish: s.RAW,
      },
      path: [["cdn", 1], ["varnish", 1], ["nginx", 1 - s.r * fr], ["app", 1 - s.r * fr], ["db", (1 - s.r * fr) * (1 - s.hit)]],
    };
  },
  rules: [
  ],
};
