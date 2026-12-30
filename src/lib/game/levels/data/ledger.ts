/* Sayılar tasarım belgesinden üretildi; metinler ../ledger.ts içinde. Belge: docs/arena/levels/22-ledger.md */
import type { LevelData } from "../types";

export const data: LevelData = {
  number: 22, tier: "uzman", stars: 2, track: "money",
  budget: 150, latencyGoalMs: 300, cacheHit: 0.4, drainSeconds: 10, edgeShare: 0.5,
  catalog: ["haproxy", "go", "java", "redis", "postgres", "cassandra", "standby", "rabbitmq", "dlq", "idem-store", "psp-adapter", "breaker", "recon"],
  traps: ["cassandra", "redis", "java"],
  dbKinds: ["postgres", "cassandra"],
  waves: [
    { requests: 120, readShare: 0.75, spike: 1, reward: 50, event: "campaign" },
    { requests: 200, readShare: 0.75, spike: 1.1, reward: 55, event: "pspTimeout" },
    { requests: 290, readShare: 0.75, spike: 1.15, reward: 60, event: "lostWebhook" },
    { requests: 380, readShare: 0.75, spike: 1.2, reward: 65, event: "pspOutage" },
    { requests: 440, readShare: 0.75, spike: 1.2, reward: 0, event: "dbFailover", struck: { postgres: "standby" } },
  ],
  model: (s) => {
    const rt = s.event === "pspTimeout" || s.event === "pspOutage" ? 1.4 : 1;
    // Mutabakat saatte bir çalışınca "param nerede" soruları azalır: yalnız okumalar düşer.
    const asked = s.card("second-eyes") && s.n("recon") ? 0.8 : 1;
    const all = s.r * asked + s.w;
    return {
      app: s.P * all,
      db: { reads: s.P * s.r * asked * 0.4, writes: s.P * s.w * 2 * 0.9 },
      parts: {
        haproxy: s.RAW * all,
        rabbitmq: s.P * s.w,
        "idem-store": s.P * s.w * rt,
        "psp-adapter": s.job(s.P * s.w * rt * 3) * (s.event === "pspOutage" ? 2 : 1),
      },
      path: [["haproxy", 1], ["app", 1], ["idem-store", s.w], ["rabbitmq", s.w], ["db", 1]],
    };
  },
  rules: [
    { wave: 0, ok: (s) => s.n("psp-adapter") > 0 }, // a connection to a payment provider
    { wave: 0, ok: (s) => s.n("cassandra") === 0 }, // a database with transactions
    { wave: 2, ok: (s) => s.n("idem-store") > 0 }, // one key per payment, kept before the first try
    { wave: 2, ok: (s) => s.n("rabbitmq") > 0 }, // a queue for retries
    { wave: 2, ok: (s) => s.dial === "same-key" }, // ask again with the same key
    { wave: 3, ok: (s) => s.n("recon") > 0 }, // a job that compares both books
    { wave: 4, ok: (s) => s.n("breaker") > 0 }, // stop calling the provider that is down
    { wave: 4, ok: (s) => s.n("psp-adapter") >= 2 }, // a second provider
    { wave: 4, ok: (s) => s.n("dlq") > 0 }, // a place for payments that cannot be sent
    { wave: 5, ok: (s) => s.n("standby") > 0 }, // a standby database
  ],
};
