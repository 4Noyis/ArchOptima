/* Sayılar tasarım belgesinden üretildi; metinler ../ad-clicks.ts içinde. Belge: docs/arena/levels/24-ad-clicks.md */
import type { LevelData } from "../types";

/** Ayara göre canlı grafiğin beklediği süre. Beş dakika, 320 ms sınırını her kurulumda aşar. */
const WAIT = { "0s": 0, "15s": 60, "5m": 400 } as Record<string, number>;

/** Pencereler yokken grafik ham tıklamaları tek tek sayar. ClickHouse'u yormaz; Cassandra ilk dalgada kalır, oyuncu paketi geç olmadan değiştirir. */
const RAW = 18;

export const data: LevelData = {
  number: 24, tier: "uzman", stars: 4, track: "data",
  budget: 120, latencyGoalMs: 320, cacheHit: 0, drainSeconds: 0, edgeShare: 0.5,
  noCacheModel: true,
  catalog: ["redis", "kafka", "postgres", "cassandra", "minio", "idem-store", "collector", "aggregator", "clickhouse", "recompute"],
  traps: ["redis", "postgres"],
  dbKinds: ["clickhouse", "postgres", "cassandra"],
  waves: [
    { requests: 400, readShare: 0.04, spike: 1, reward: 45, event: "calm" },
    { requests: 700, readShare: 0.04, spike: 1.05, reward: 50, event: "duplicateEvents" },
    { requests: 1000, readShare: 0.04, spike: 1.1, reward: 55, event: "lateEvents" },
    { requests: 1300, readShare: 0.04, spike: 1.1, reward: 55, event: "badFormula" },
    { requests: 1600, readShare: 0.04, spike: 1.15, reward: 0, event: "aggregatorCrash", down: { "aggregator": 1 } },
  ],
  model: (s) => {
    const ag = s.n("aggregator") && s.n("kafka") ? 1 : 0;
    const again = s.event === "badFormula"; // geçmiş yeniden hesaplanırken canlı sayım da sürer
    const n = s.n("aggregator");
    // Kayıt noktası kartı: çöken sayacın payı ötekilere binmez. Tek sayaçta devralacak kimse yoktur.
    const spared = s.event === "aggregatorCrash" && s.card("checkpoints") && n > 1 ? (n - 1) / n : 1;
    return {
      db: { reads: s.P * 0.04 * (ag ? 2.2 : RAW) * (again ? 1.5 : 1), writes: s.P * 0.96 * (ag ? 0.12 : 1) * (again ? 3 : 1) },
      parts: {
        collector: s.P * 0.96,
        kafka: s.P * 0.96,
        aggregator: s.P * 0.96 * spared,
        minio: s.P * 0.2,
        "idem-store": s.P * 0.96,
      },
      path: [["db", 1]],
      extraMs: ag ? WAIT[s.dial] : 0,
    };
  },
  rules: [
    { wave: 0, ok: (s) => s.n("collector") > 0 }, // girişte toplayıcı
    { wave: 2, ok: (s) => s.n("idem-store") > 0 }, // iki kez gelen tıklamayı tanıyan depo
    { wave: 3, ok: (s) => s.n("aggregator") > 0 && s.n("kafka") > 0 }, // tıklamayı yapıldığı dakikaya yazan pencereler
    { wave: 3, ok: (s) => s.n("aggregator") === 0 || s.dial !== "0s" }, // pencere geç kalanı beklesin
    { wave: 4, ok: (s) => s.n("minio") > 0 && s.n("recompute") > 0 }, // ham tıklamalar ve onları yeniden sayan iş
    { wave: 0, ok: (s) => s.n("aggregator") === 0 || s.dial !== "5m" }, // canlı grafik beş dakika geriden gelmesin
  ],
};
