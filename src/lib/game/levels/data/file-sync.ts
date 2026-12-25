/* Sayılar tasarım belgesinden üretildi; metinler ../file-sync.ts içinde. Belge: docs/arena/levels/17-file-sync.md */
import type { LevelData } from "../types";

export const data: LevelData = {
  number: 17, tier: "zor", stars: 4, track: "media",
  budget: 180, latencyGoalMs: 340, cacheHit: 0.6, drainSeconds: 10, edgeShare: 0.5,
  catalog: ["cdn", "haproxy", "node", "go", "redis", "mysql", "postgres", "cassandra", "minio", "rabbitmq", "block-server", "sync-notifier"],
  traps: ["cassandra", "cdn"],
  dbKinds: ["postgres", "mysql", "cassandra"],
  waves: [
    { requests: 150, readShare: 0.65, spike: 1, reward: 35, event: "campaign", x: { up: 0.2, dv: 400 } },
    { requests: 280, readShare: 0.65, spike: 1.1, reward: 40, event: "bigFile", x: { up: 0.25, dv: 700 } },
    { requests: 420, readShare: 0.65, spike: 1.15, reward: 50, event: "offlineDevice", x: { up: 0.3, dv: 1000 } },
    { requests: 540, readShare: 0.65, spike: 1.2, reward: 60, event: "conflictEdit", x: { up: 0.25, dv: 1200 } },
    { requests: 600, readShare: 0.7, spike: 1.2, reward: 0, event: "serverCrash", x: { up: 0.3, dv: 1300 } },
  ],
  model: (s) => {
    const pol = s.n("sync-notifier") ? 0 : 1;
    return {
      app: s.P * (1 - s.x("up")) * (1 + 3 * pol),
      db: { reads: s.P * (1 - s.x("up")) * s.r * (1 - s.hit) * (1 + 3 * pol), writes: s.P * s.x("up") + s.P * (1 - s.x("up")) * s.w * 0.3 },
      parts: {
        redis: s.P * s.r,
        haproxy: s.RAW,
        minio: s.P * s.x("up") * 2,
        "block-server": s.P * s.x("up") * 2,
        "sync-notifier": s.x("dv"),
        rabbitmq: s.P * s.x("up"),
      },
      path: [["haproxy", 1], ["app", 1 - s.x("up")], ["block-server", s.x("up")], ["db", (1 - s.x("up")) * s.r * (1 - s.hit) + s.w]],
    };
  },
  rules: [
    { wave: 0, ok: (s) => s.n("minio") > 0 && s.n("block-server") > 0 }, // block servers and object storage
    { wave: 3, ok: (s) => s.n("sync-notifier") > 0 && s.n("rabbitmq") > 0 }, // a queue and a notifier, so a device that was offline catches up
    { wave: 4, ok: (s) => s.n("postgres") > 0 || s.n("mysql") > 0 }, // a database with transactions, so that two edits become two versions
  ],
};
