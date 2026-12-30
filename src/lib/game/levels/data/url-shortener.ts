/* Sayılar tasarım belgesinden üretildi; metinler ../url-shortener.ts içinde. Belge: docs/arena/levels/05-url-shortener.md */
import type { LevelData } from "../types";

export const data: LevelData = {
  number: 5, tier: "kolay", stars: 5, track: "foundations",
  budget: 140, latencyGoalMs: 500, cacheHit: 0.65, drainSeconds: 0, edgeShare: 0.5,
  catalog: ["haproxy", "nginx", "node", "go", "java", "redis", "memcached", "mysql", "cassandra", "replica", "kgs"],
  traps: ["java", "replica"],
  dbKinds: ["mysql", "cassandra"],
  waves: [
    { requests: 100, readShare: 0.8, spike: 1, reward: 30, event: "campaign" },
    { requests: 220, readShare: 0.7, spike: 1.05, reward: 40, event: "bots" },
    { requests: 400, readShare: 0.8, spike: 1.1, reward: 50, event: "coldCache" },
    { requests: 650, readShare: 0.7, spike: 1.2, reward: 60, event: "serverCrash" },
    { requests: 900, readShare: 0.85, spike: 1.25, reward: 0, event: "hotKey" },
  ],
  model: (s) => {
    const chk = s.n("kgs") ? 0 : 1;
    // "Ayrılmış anahtarlar" kartı: servise yüz linkte bir uğranır, kullanıcı onu beklemez.
    const block = s.card("block");
    return {
      app: s.P,
      db: { reads: s.P * s.r * (1 - s.hit) + s.P * s.w * chk, writes: s.P * s.w },
      parts: {
        redis: s.P * s.r,
        memcached: s.P * s.r,
        haproxy: s.RAW,
        nginx: s.RAW,
        kgs: (s.P * s.w) / (block ? 100 : 1),
      },
      path: [["haproxy", 1], ["nginx", 1], ["app", 1], ["db", s.r * (1 - s.hit) + s.w], ["kgs", block ? 0 : s.w]],
    };
  },
  rules: [],
};
