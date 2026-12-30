/* Sayılar tasarım belgesinden üretildi; metinler ../order-events.ts içinde. Belge: docs/arena/levels/23-order-events.md */
import type { LevelData } from "../types";

export const data: LevelData = {
  number: 23, tier: "uzman", stars: 3, track: "messaging",
  budget: 195, latencyGoalMs: 240, cacheHit: 0.7, drainSeconds: 10, edgeShare: 0.5,
  catalog: ["node", "go", "redis", "kafka", "postgres", "cassandra", "rabbitmq", "idem-store", "envoy", "order-worker", "outbox-relay", "saga"],
  traps: ["rabbitmq", "cassandra"],
  dbKinds: ["postgres", "cassandra"],
  waves: [
    { requests: 140, readShare: 0.7, spike: 1, reward: 50, event: "campaign" },
    { requests: 240, readShare: 0.7, spike: 1.1, reward: 50, event: "brokerDown", struck: { kafka: null } },
    { requests: 340, readShare: 0.7, spike: 1.15, reward: 50, event: "serviceDown" },
    { requests: 440, readShare: 0.7, spike: 1.2, reward: 50, event: "paymentRefused" },
    { requests: 510, readShare: 0.7, spike: 1.2, reward: 0, event: "replay" },
  ],
  model: (s) => {
    const sy = s.n("kafka") && s.n("order-worker") ? 0 : 1;
    // Baştan okunan olaylar yeni işlerin üstüne eklenir; "compact" kartı yalnız bu eki yarıya indirir.
    const again = s.event === "replay" ? (s.card("compact") ? 1.3 : 1.6) : 1;
    return {
      app: s.P * (1 + 3 * s.w * sy),
      db: { reads: s.P * s.r * (1 - s.hit), writes: s.P * s.w * (s.n("outbox-relay") ? 1.4 : 1) },
      parts: {
        envoy: s.RAW,
        redis: s.P * s.r,
        kafka: s.P * s.w * 4,
        "outbox-relay": s.P * s.w,
        saga: s.P * s.w,
        "order-worker": s.job(s.P * s.w * 2 * again),
        "idem-store": s.P * s.w * 3,
      },
      path: [["envoy", 1], ["app", 1 + s.w * 3 * sy], ["db", s.r * (1 - s.hit) + s.w]],
    };
  },
  rules: [
    { wave: 2, ok: (s) => s.n("outbox-relay") > 0 && s.n("kafka") > 0 && s.n("order-worker") > 0 && s.n("cassandra") === 0 }, // an outbox, a relay and an event log, so no event is lost
    { wave: 3, ok: (s) => s.n("kafka") > 0 && s.n("redis") > 0 }, // a status view that works while a service is down
    { wave: 4, ok: (s) => s.n("saga") > 0 }, // a saga that gives the stock back when the card is refused
    { wave: 5, ok: (s) => s.n("idem-store") > 0 }, // a memory of processed events, so a replay changes nothing
  ],
};
