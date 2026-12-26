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
    // Hat kurulana kadar her akış, açılınca toplanır; ayar da bunu seçebilir.
    const pull = !s.n("fanout") || !s.n("rabbitmq") || !s.n("neo4j") || !s.n("redis") || s.dial === "pull";
    const rd = s.P * s.r * (pull ? 5 : (1 - s.hit) * (s.dial === "hybrid" ? 1.2 : 1));
    // Ünlü 4. dalgada gelir ve kalır: gönderileri herkese kopyalanırsa iş 8 katına çıkar.
    const star = s.dial === "push" && s.wave >= 4 ? 8 : 1;
    const copies = pull ? 0 : s.P * s.w * 10 * star * (s.card("active") ? 0.6 : 1);
    return {
      app: s.P,
      db: { reads: rd, writes: s.P * s.w },
      parts: {
        redis: s.P * s.r + copies,
        haproxy: s.RAW,
        rabbitmq: s.P * s.w,
        fanout: s.job(copies),
        neo4j: s.P * s.w,
      },
      path: [["haproxy", 1], ["app", 1], ["db", s.r * (1 - s.hit) + s.w]],
    };
  },
  rules: [
    { wave: 2, ok: (s) => s.n("rabbitmq") > 0 && s.n("fanout") > 0 && s.n("neo4j") > 0 && s.n("redis") > 0 }, // a queue, fan-out workers, the follower graph and Redis for the feeds
  ],
};
