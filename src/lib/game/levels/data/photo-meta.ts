/* Sayılar tasarım belgesinden üretildi; metinler ../photo-meta.ts içinde. Belge: docs/arena/levels/08-photo-meta.md */
import type { LevelData } from "../types";

export const data: LevelData = {
  number: 8, tier: "orta", stars: 2, track: "media",
  budget: 195, latencyGoalMs: 400, cacheHit: 0.65, drainSeconds: 10, edgeShare: 0.5,
  catalog: ["cdn", "haproxy", "node", "go", "java", "redis", "postgres", "cassandra", "replica", "minio", "rabbitmq", "presigner", "thumbnailer"],
  traps: ["java", "replica"],
  dbKinds: ["postgres", "cassandra"],
  waves: [
    { requests: 150, readShare: 0.75, spike: 1, reward: 70, event: "gcPause", x: { up: 0.12 } },
    { requests: 260, readShare: 0.75, spike: 1.1, reward: 70, event: "bigUploads", x: { up: 0.24 } },
    { requests: 400, readShare: 0.77, spike: 1.15, reward: 70, event: "noisyNeighbor", x: { up: 0.12 } },
    { requests: 560, readShare: 0.77, spike: 1.2, reward: 70, event: "serverCrash", x: { up: 0.12 } },
    { requests: 720, readShare: 0.8, spike: 1.25, reward: 0, event: "hotKey", x: { up: 0.1 } },
  ],
  model: (s) => {
    const thr = s.n("presigner") ? 0.3 : 8;
    const img = s.n("cdn") ? 0 : 1.2;
    return {
      app: s.P * (1 - s.x("up")) + s.P * s.x("up") * thr + s.P * s.r * img,
      db: { reads: s.P * s.r * (1 - s.hit), writes: s.P * s.w },
      parts: {
        redis: s.P * s.r,
        haproxy: s.RAW,
        minio: s.P * s.x("up") * 2,
        presigner: s.P * s.x("up"),
        rabbitmq: s.P * s.x("up"),
        thumbnailer: s.job(s.P * s.x("up")),
      },
      path: [["haproxy", 1], ["app", 1], ["db", s.r * (1 - s.hit) + s.w], ["presigner", s.x("up")]],
    };
  },
  rules: [
    { wave: 0, ok: (s) => s.n("minio") > 0 }, // object storage for the pictures
    { wave: 2, ok: (s) => s.n("thumbnailer") > 0 && s.n("rabbitmq") > 0 }, // a queue and a worker for thumbnails
  ],
};
