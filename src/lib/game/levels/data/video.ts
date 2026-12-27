/* Sayılar tasarım belgesinden üretildi; metinler ../video.ts içinde. Belge: docs/arena/levels/16-video.md */
import type { LevelData, Sym } from "../types";

/** Yayınların CDN'den giden payı: ayar "yalnız popüler" ise dalganın popüler payı; gece doldurulan CDN 10 puan fazlasını taşır. */
const onEdge = (s: Sym) => (!s.n("cdn") || s.dial === "none" ? 0 : s.dial === "all" ? 1 : s.x("hot") + (s.card("offPeak") ? 0.1 : 0));
/** CDN'in dalga sonunda kestiği fatura, dolar. */
const fee = (s: Sym) => (s.dial === "none" ? 0 : (s.dial === "all" ? 20 : 6) - (s.card("offPeak") ? 2 : 0));
const popularOnEdge = (s: Sym) => s.n("cdn") > 0 && s.dial !== "none";

export const data: LevelData = {
  number: 16, tier: "zor", stars: 3, track: "media",
  budget: 210, latencyGoalMs: 380, cacheHit: 0.75, drainSeconds: 10, edgeShare: 0,
  bill: { kind: "cdn", perWave: fee },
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
    const streams = s.P * 0.5; // isteklerin yarısı yayın açar, yarısı liste ve başlık ister
    const st = streams * (1 - onEdge(s));
    const up = s.P * s.x("up");
    return {
      app: s.P * 0.5 * (1 + (!s.n("presigner") ? s.x("up") * 10 : 0)),
      db: { reads: s.P * 0.5 * s.r * (1 - s.hit), writes: s.P * 0.5 * (1 - s.r) + up },
      parts: {
        redis: s.P * 0.5,
        haproxy: s.RAW * 0.5,
        minio: st + up * 4,
        "stream-origin": st,
        cdn: streams * onEdge(s),
        encoder: s.job(up * 2) * (s.card("onDemand") ? 0.7 : 1),
        presigner: up,
        rabbitmq: up,
      },
      path: [["haproxy", 0.5], ["app", 0.5], ["db", 0.5 * (1 - s.hit)], ["stream-origin", 0.5 * (1 - onEdge(s))], ["cdn", 0.5 * onEdge(s)]],
    };
  },
  rules: [
    { wave: 0, ok: (s) => s.n("minio") > 0 && s.n("stream-origin") > 0 }, // object storage and a streaming origin
    { wave: 0, ok: (s) => s.n("encoder") > 0 && s.n("rabbitmq") > 0 }, // a queue and an encoder
    { wave: 3, ok: (s) => s.n("encoder") >= 2 }, // two encoders, so a crash does not stop the pipeline
    { wave: 3, ok: popularOnEdge }, // half of the viewers open the same lecture: the edge serves it
    { wave: 5, ok: popularOnEdge }, // the viral lecture comes from the edge
  ],
};
