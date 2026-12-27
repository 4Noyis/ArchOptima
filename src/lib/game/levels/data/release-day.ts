/* Sayılar tasarım belgesinden üretildi; metinler ../release-day.ts içinde. Belge: docs/arena/levels/20-release-day.md */
import type { LevelData } from "../types";

export const data: LevelData = {
  number: 20, tier: "zor", stars: 7, track: "infra",
  budget: 65, latencyGoalMs: 420, cacheHit: 0.6, drainSeconds: 0, edgeShare: 0.5,
  prebuilt: { haproxy: 1, node: 2, redis: 1, postgres: 1 },
  catalog: ["haproxy", "node", "go", "java", "redis", "rollouts", "canary-analysis", "feature-flags", "readiness", "green-env"],
  traps: ["java", "green-env"],
  dbKinds: ["postgres"],
  waves: [
    { requests: 250, readShare: 0.8, spike: 1, reward: 15, event: "badBuild" },
    { requests: 360, readShare: 0.8, spike: 1.05, reward: 20, event: "slowStart" },
    { requests: 480, readShare: 0.8, spike: 1.1, reward: 25, event: "schemaChange" },
    { requests: 590, readShare: 0.8, spike: 1.15, reward: 30, event: "memoryLeak" },
    { requests: 690, readShare: 0.8, spike: 1.2, reward: 0, event: "mondayNoise" },
  ],
  model: (s) => {
    return {
      app: s.P * (s.event !== "slowStart" || s.n("readiness") ? 1.0 : 1.5),
      db: { reads: s.P * s.r * (1 - s.hit), writes: s.P * s.w },
      parts: {
        redis: s.P * s.r,
        haproxy: s.RAW,
      },
      path: [["haproxy", 1], ["app", 1], ["db", s.r * (1 - s.hit) + s.w]],
    };
  },
  rules: [
    { wave: 1, ok: (s) => s.n("rollouts") > 0 || s.n("green-env") > 0 }, // a way to release to a few users, or to switch back at once
    { wave: 1, ok: (s) => s.n("rollouts") === 0 || s.dial !== "50" }, // half of the users is too many: 20% of 50% is every tenth user
    { wave: 2, ok: (s) => s.n("readiness") > 0 }, // a readiness check, so a cold server gets no traffic
    { wave: 3, ok: (s) => s.n("feature-flags") > 0 }, // a flag that turns the new column on after both versions can read it
    { wave: 4, ok: (s) => s.n("canary-analysis") > 0 }, // a comparison that sees a slow leak
    { wave: 4, ok: (s) => s.n("rollouts") === 0 || s.dial === "5" }, // one minute does not show a slow leak
    { wave: 5, ok: (s) => s.n("canary-analysis") > 0 }, // a comparison with the control group, so that a loud Monday is not blamed on the release
  ],
};
