/* Sayılar tasarım belgesinden üretildi; metinler ../video.ts içinde. Belge: docs/arena/levels/16-video.md */
import type { LevelData } from "../types";

export const data: LevelData = {
  number: 16, tier: "zor", stars: 3, track: "media",
  budget: 210, latencyGoalMs: 380, cacheHit: 0.75, drainSeconds: 10, edgeShare: 0,
  bill: { kind: "cdn", perWave: 6 },
  catalog: ["cdn", "haproxy", "node", "go", "java", "redis", "kafka", "mysql", "minio", "rabbitmq", "presigner", "encoder", "stream-origin"],
  traps: ["java", "kafka"],
  dbKinds: ["mysql"],
  waves: [
    { requests: 200, readShare: 0.96, spike: 1, reward: 60, event: "campaign", x: { up: 0.04, hot: 0.3 } },
    { requests: 400, readShare: 0.95, spike: 1.1, reward: 60, event: "bigUploads", x: { up: 0.08, hot: 0.4 } },
    { requests: 620, readShare: 0.96, spike: 1.15, reward: 60, event: "encoderCrash", x: { up: 0.03, hot: 0.5 }, down: { "encoder": 1 } },
    { requests: 860, readShare: 0.97, spike: 1.2, reward: 60, event: "longTail", x: { up: 0.03, hot: 0.35 } },
    { requests: 1300, readShare: 0.97, spike: 1.25, reward: 0, event: "hotKey", x: { up: 0.02, hot: 0.75 } },
  ],
  model: (s) => {
    const st = s.P * 0.5 * (1 - (s.n("cdn") ? s.x("hot") : 0));
    return {
      app: s.P * 0.5 * (1 + (!s.n("presigner") ? s.x("up") * 10 : 0)),
      db: { reads: s.P * 0.5 * s.r * (1 - s.hit), writes: s.P * 0.5 * (1 - s.r) + s.P * s.x("up") },
      parts: {
        redis: s.P * 0.5,
        haproxy: s.RAW,
        minio: st + s.P * s.x("up") * 4,
        "stream-origin": st,
        cdn: s.P * 0.5 * s.x("hot"),
        encoder: s.job(s.P * s.x("up") * 2),
        presigner: s.P * s.x("up"),
        rabbitmq: s.P * s.x("up"),
      },
      path: [["haproxy", 0.5], ["app", 0.5], ["db", 0.5 * (1 - s.hit)], ["stream-origin", 0.5]],
    };
  },
  rules: [
    { wave: 0, ok: (s) => s.n("minio") > 0 && s.n("stream-origin") > 0 }, // object storage and a streaming origin
    { wave: 1, ok: (s) => s.n("encoder") > 0 && s.n("rabbitmq") > 0 }, // a queue and an encoder
    { wave: 3, ok: (s) => s.n("encoder") >= 2 }, // two encoders, so a crash does not stop the pipeline
  ],
};
