/* Sayılar tasarım belgesinden üretildi; metinler ../telemetry.ts içinde. Belge: docs/arena/levels/13-telemetry.md */
import type { LevelData } from "../types";

export const data: LevelData = {
  number: 13, tier: "orta", stars: 7, track: "data",
  budget: 80, latencyGoalMs: 500, cacheHit: 0.3, drainSeconds: 0, edgeShare: 0.5,
  noCacheModel: true,
  catalog: ["redis", "kafka", "postgres", "cassandra", "collector", "influxdb", "downsampler", "alerting"],
  traps: ["redis", "postgres"],
  dbKinds: ["influxdb", "postgres", "cassandra"],
  waves: [
    { requests: 400, readShare: 0.05, spike: 1, reward: 30, event: "calm" },
    { requests: 650, readShare: 0.05, spike: 1.05, reward: 30, event: "silentTarget" },
    { requests: 800, readShare: 0.05, spike: 1.1, reward: 30, event: "cardinality" },
    { requests: 1150, readShare: 0.05, spike: 1.15, reward: 30, event: "storeSlow" },
    { requests: 1450, readShare: 0.05, spike: 1.2, reward: 0, event: "alertStorm" },
  ],
  model: (s) => {
    const old = s.n("downsampler") ? 1 : 1 + 0.9 * (s.wave - 1);
    const card = s.event === "cardinality" ? 1.6 : 1;
    const slo = s.event === "storeSlow" ? 0.75 : 1;
    const ask = (1.5 + (s.event === "alertStorm" ? 2 : 1)) * 2;
    return {
      db: { reads: ask * old / slo, writes: s.P * 0.95 * card / slo * (s.n("kafka") ? 0.55 : 1) },
      parts: {
        collector: s.P * (1 - 0.05),
        kafka: s.P * 0.95,
      },
      path: [["db", 1], ["collector", 0]],
      extraMs: 60,
    };
  },
  rules: [
    { wave: 0, ok: (s) => s.n("collector") > 0 }, // collectors between machines and store
    { wave: 2, ok: (s) => s.n("alerting") > 0 && s.n("collector") > 0 }, // an alert engine that notices missing targets
    { wave: 4, ok: (s) => s.n("kafka") > 0 }, // a buffer, so no point is lost while the store is slow
  ],
};
