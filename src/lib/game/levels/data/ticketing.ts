/* Sayılar tasarım belgesinden üretildi; metinler ../ticketing.ts içinde. Belge: docs/arena/levels/10-ticketing.md */
import type { LevelData } from "../types";

export const data: LevelData = {
  number: 10, tier: "orta", stars: 4, track: "money",
  budget: 95, latencyGoalMs: 450, cacheHit: 0.6, drainSeconds: 10, edgeShare: 0.5,
  catalog: ["cdn", "haproxy", "node", "go", "redis", "mysql", "postgres", "cassandra", "idem-store", "waiting-room", "seat-hold"],
  traps: ["cassandra", "cdn"],
  dbKinds: ["mysql", "postgres", "cassandra"],
  waves: [
    { requests: 120, readShare: 0.78, spike: 1.1, reward: 45, event: "campaign" },
    { requests: 240, readShare: 0.78, spike: 1.25, reward: 55, event: "bots" },
    { requests: 360, readShare: 0.78, spike: 1.3, reward: 70, event: "doubleClick" },
    { requests: 480, readShare: 0.78, spike: 1.35, reward: 80, event: "serverCrash" },
    { requests: 560, readShare: 0.5, spike: 1.6, reward: 0, event: "onSale" },
  ],
  model: (s) => {
    const buy = s.n("waiting-room") ? Math.min(s.P * s.w, 26) : s.P * s.w;
    const res = buy * (s.n("seat-hold") ? 0.8 : 1.3) * 1.1;
    return {
      app: s.P * (s.n("waiting-room") ? 0.75 : 1),
      db: { reads: s.P * s.r * (1 - s.hit), writes: res },
      parts: {
        redis: s.P * s.r,
        haproxy: s.RAW,
        "seat-hold": buy,
        "idem-store": buy,
      },
      path: [["haproxy", 1], ["app", 1], ["db", s.r * (1 - s.hit) + s.w], ["seat-hold", s.w]],
    };
  },
  rules: [
    { wave: 0, ok: (s) => s.n("cassandra") === 0 }, // a database with transactions and unique constraints
    { wave: 3, ok: (s) => s.n("idem-store") > 0 }, // an idempotency store against double clicks
    { wave: 5, ok: (s) => s.n("waiting-room") > 0 }, // a waiting room for the opening minute
  ],
};
