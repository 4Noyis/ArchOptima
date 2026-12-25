/* Sayılar tasarım belgesinden üretildi; metinler ../office-portal.ts içinde. Belge: docs/arena/levels/04-office-portal.md */
import type { LevelData } from "../types";

export const data: LevelData = {
  number: 4, tier: "kolay", stars: 4, track: "infra",
  budget: 130, latencyGoalMs: 450, cacheHit: 0.55, drainSeconds: 0, edgeShare: 0.5,
  catalog: ["cdn", "haproxy", "node", "java", "redis", "postgres", "replica", "keepalived", "standby", "ansible"],
  traps: ["replica", "cdn"],
  dbKinds: ["postgres"],
  waves: [
    { requests: 150, readShare: 0.75, spike: 1, reward: 30, event: "campaign" },
    { requests: 240, readShare: 0.75, spike: 1.1, reward: 40, event: "serverCrash" },
    { requests: 320, readShare: 0.75, spike: 1.15, reward: 50, event: "configDrift" },
    { requests: 400, readShare: 0.75, spike: 1.15, reward: 60, event: "lbCrash", struck: { haproxy: "haproxy" } },
    { requests: 480, readShare: 0.75, spike: 1.2, reward: 0, event: "dbFailover", struck: { postgres: "standby" } },
  ],
  model: (s) => {
    return {
      app: s.P * ("configDrift" === s.event && !s.n("ansible") ? 1.6 : 1),
      db: { reads: s.P * s.r * (1 - s.hit), writes: s.P * s.w },
      parts: {
        redis: s.P * s.r + s.P,
        haproxy: s.RAW,
      },
      path: [["haproxy", 1], ["app", 1], ["db", s.r * (1 - s.hit) + s.w]],
    };
  },
  rules: [
    { wave: 2, ok: (s) => s.n("redis") > 0 }, // sessions must be stored outside the servers (Redis)
    { wave: 4, ok: (s) => s.n("haproxy") >= 2 && s.n("keepalived") > 0 }, // two HAProxy boxes and keepalived
    { wave: 5, ok: (s) => s.n("standby") > 0 }, // a standby database
  ],
};
