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
    const uploads = s.P * s.x("up");
    const thr = s.n("presigner") ? 0.3 : 8; // izinle istek yalnız imza ister; izinsiz dosyanın tamamı sunucudan geçer
    const img = s.n("cdn") ? 0 : 1.2;
    const files = uploads * (s.n("presigner") && s.dial !== "minutes" ? 3 : 1); // sızan linkle gelen spam da depoya ve kuyruğa girer
    return {
      app: s.P - uploads + uploads * thr + s.P * s.r * img,
      db: { reads: s.P * s.r * (1 - s.hit), writes: s.P * s.w * (s.card("batch") ? 0.7 : 1) },
      parts: {
        redis: s.P * s.r,
        haproxy: s.RAW,
        minio: files * 2,
        presigner: uploads,
        rabbitmq: files,
        thumbnailer: s.job(files) * (s.card("lazy") ? 0.5 : 1),
      },
      path: [["haproxy", 1], ["app", 1], ["db", s.r * (1 - s.hit) + s.w], ["presigner", s.x("up")]],
    };
  },
  rules: [
    { wave: 0, ok: (s) => s.n("minio") > 0 }, // object storage for the pictures
    { wave: 2, ok: (s) => s.n("thumbnailer") > 0 && s.n("rabbitmq") > 0 }, // a queue and a worker for thumbnails
    { wave: 0, ok: (s) => !s.n("presigner") || s.dial !== "forever" }, // an upload link with an end
  ],
};
