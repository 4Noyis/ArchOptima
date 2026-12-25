/* Sayılar tasarım belgesinden üretildi; metinler ../monolith-split.ts içinde. Belge: docs/arena/levels/26-monolith-split.md */
import type { LevelData } from "../types";

export const data: LevelData = {
  number: 26, tier: "uzman", stars: 6, track: "infra",
  budget: 115, latencyGoalMs: 460, cacheHit: 0.55, drainSeconds: 10, edgeShare: 0.5,
  prebuilt: { java: 1, mysql: 1 },
  catalog: ["java", "redis", "postgres", "keepalived", "rollouts", "facade", "module-svc", "cdc-sync", "acl"],
  traps: ["java", "rollouts"],
  dbKinds: ["mysql", "postgres"],
  waves: [
    { requests: 300, readShare: 0.78, spike: 1, reward: 35, event: "campaign" },
    { requests: 400, readShare: 0.78, spike: 1.05, reward: 35, event: "legacyPatch" },
    { requests: 490, readShare: 0.78, spike: 1.1, reward: 35, event: "dataDrift" },
    { requests: 570, readShare: 0.78, spike: 1.1, reward: 35, event: "facadeCrash", down: { "facade": 1 } },
    { requests: 650, readShare: 0.78, spike: 1.1, reward: 35, event: "coldCache" },
    { requests: 710, readShare: 0.78, spike: 1.1, reward: 0, event: "legacyOff" },
  ],
  model: (s) => {
    const sh = s.event === "legacyOff" ? 1 : s.n("postgres") ? 0.5 : 1;
    return {
      app: s.P,
      db: { reads: s.P * s.r * (1 - s.hit) * sh, writes: s.P * s.w * sh },
      parts: {
        facade: s.RAW,
        redis: s.P * s.r,
      },
      path: [["facade", 1], ["app", 1], ["db", s.r * (1 - s.hit) + s.w]],
    };
  },
  rules: [
    { wave: 1, ok: (s) => s.n("facade") > 0 }, // a facade in front of the old system
    { wave: 2, ok: (s) => s.n("module-svc") > 0 && s.n("acl") > 0 }, // a first service, and a layer that translates between old and new
    { wave: 3, ok: (s) => s.n("postgres") > 0 && s.n("cdc-sync") > 0 }, // a new database that follows the old one
    { wave: 4, ok: (s) => s.n("facade") >= 2 && s.n("keepalived") > 0 }, // a second facade that takes over
    { wave: 6, ok: (s) => s.n("module-svc") >= 2 && s.n("postgres") > 0 }, // new services that carry everything without the old system
  ],
};
