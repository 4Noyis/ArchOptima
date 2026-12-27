/* Sayılar tasarım belgesinden üretildi; metinler ../pastebin.ts içinde. Belge: docs/arena/levels/03-pastebin.md */
import type { LevelData } from "../types";

export const data: LevelData = {
  number: 3, tier: "kolay", stars: 3, track: "foundations",
  budget: 120, latencyGoalMs: 500, cacheHit: 0.6, drainSeconds: 0, edgeShare: 0.5,
  catalog: ["nginx", "python", "node", "redis", "sqlite", "mysql", "postgres", "replica", "minio", "cleaner"],
  traps: ["replica"],
  dbKinds: ["sqlite", "mysql", "postgres"],
  waves: [
    { requests: 100, readShare: 0.65, spike: 1, reward: 30, event: "campaign" },
    { requests: 190, readShare: 0.65, spike: 1.05, reward: 40, event: "gcPause" },
    { requests: 320, readShare: 0.7, spike: 1.1, reward: 50, event: "bots" },
    { requests: 450, readShare: 0.7, spike: 1.15, reward: 60, event: "dbBackup" },
    { requests: 560, readShare: 0.72, spike: 1.2, reward: 0, event: "hotKey" },
  ],
  model: (s) => {
    // Metin veritabanındaysa her sorgu iki kat ağırdır; MinIO onu dışarı alır, "compress" kartı küçültür.
    const body = s.n("minio") ? 1 : s.card("compress") ? 1.5 : 2;
    // Süresi dolan kayıtlar her dalgada %12 daha birikir; temizlik işi onları siler.
    const old = s.n("cleaner") ? 1 : 1 + 0.12 * (s.wave - 1);
    return {
      app: s.P,
      db: { reads: s.P * s.r * (1 - s.hit) * body * old, writes: s.P * s.w * body * old },
      parts: {
        redis: s.P * s.r,
        nginx: s.RAW,
        minio: s.P * (s.w + s.r * (1 - s.hit)),
      },
      path: [["nginx", 1], ["app", 1], ["db", s.r * (1 - s.hit) + s.w], ["minio", s.r * (1 - s.hit) + s.w]],
    };
  },
  rules: [],
};
