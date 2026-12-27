/* Sayılar tasarım belgesinden üretildi; metinler ../notification.ts içinde. Belge: docs/arena/levels/07-notification.md */
import type { LevelData } from "../types";

export const data: LevelData = {
  number: 7, tier: "orta", stars: 1, track: "messaging",
  budget: 150, latencyGoalMs: 400, cacheHit: 0.8, drainSeconds: 10, edgeShare: 0.5,
  catalog: ["nginx", "node", "go", "java", "redis", "kafka", "mysql", "rabbitmq", "worker-push", "worker-mail", "dlq", "idem-store"],
  traps: ["kafka", "java"],
  dbKinds: ["mysql"],
  waves: [
    { requests: 150, readShare: 0.4, spike: 1, reward: 60, event: "calm" },
    { requests: 300, readShare: 0.4, spike: 1, reward: 65, event: "providerSlow" },
    { requests: 450, readShare: 0.4, spike: 1.05, reward: 70, event: "poison" },
    { requests: 600, readShare: 0.4, spike: 1.1, reward: 75, event: "workerCrash" },
    { requests: 760, readShare: 0.4, spike: 1.15, reward: 0, event: "bigNewsletter" },
  ],
  model: (s) => {
    const mail = s.event === "bigNewsletter" ? 0.6 : 0.35;
    // "priority" kartıyla bülten dalgadan sonra gider: e-posta işçilerine her zamanki pay kalır.
    const now = s.card("priority") ? 0.35 : mail;
    const slow = (s.event === "providerSlow" ? 2 : 1) * (s.card("prefetch") ? 0.8 : 1);
    const pz = s.event === "poison" && !s.n("dlq") ? 1.8 : 1;
    return {
      app: s.P,
      db: { reads: s.P * (1 - s.hit), writes: 0 },
      parts: {
        redis: s.P,
        nginx: s.RAW,
        rabbitmq: s.P,
        "worker-push": s.job(s.P * (1 - mail) * pz),
        "worker-mail": s.job(s.P * now * slow * pz),
        "idem-store": s.P,
      },
      path: [["nginx", 1], ["app", 1], ["rabbitmq", 1], ["db", 1 - s.hit]],
    };
  },
  rules: [
    { wave: 0, ok: (s) => s.n("rabbitmq") > 0 && s.n("worker-push") > 0 && s.n("worker-mail") > 0 }, // a queue and workers for both channels
    { wave: 2, ok: (s) => s.n("rabbitmq") >= 2 }, // one queue per channel, so slow mail does not block push
    { wave: 3, ok: (s) => s.n("dlq") > 0 }, // a dead-letter queue for the broken template
    { wave: 4, ok: (s) => s.n("idem-store") > 0 }, // an idempotency store, so a repeated job sends nothing
  ],
};
