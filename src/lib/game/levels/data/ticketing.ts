/* Sayılar tasarım belgesinden üretildi; metinler ../ticketing.ts içinde. Belge: docs/arena/levels/10-ticketing.md */
import type { LevelData } from "../types";

export const data: LevelData = {
  number: 10, tier: "orta", stars: 4, track: "money",
  budget: 95, latencyGoalMs: 450, cacheHit: 0.6, drainSeconds: 0, edgeShare: 0.5,
  catalog: ["cdn", "haproxy", "node", "go", "redis", "mysql", "postgres", "cassandra", "idem-store", "waiting-room", "seat-hold"],
  traps: ["cassandra", "cdn"],
  dbKinds: ["mysql", "postgres", "cassandra"],
  waves: [
    { requests: 120, readShare: 0.78, spike: 1.1, reward: 45, event: "campaign" },
    { requests: 240, readShare: 0.78, spike: 1.25, reward: 55, event: "bots" },
    { requests: 360, readShare: 0.78, spike: 1.3, reward: 70, event: "doubleClick" },
    { requests: 480, readShare: 0.78, spike: 1.35, reward: 80, event: "serverCrash" },
    { requests: 560, readShare: 0.5, spike: 1.6, reward: 0, event: "onSale" },
  ],
  model: (s) => {
    const bots = s.card("fan-list") ? 0.5 : 1; // botların yarısı kapıya varmadan elenir
    const P = s.U + s.B * bots;
    const hit = s.hit && s.card("seat-map") ? Math.min(0.95, s.hit + 0.15) : s.hit;
    // İyimser kilit çakışınca baştan dener; satış günü üç denemeden ikisi boşa gider.
    const lock = s.dial === "unique" ? 1.1 : s.dial === "optimistic" && s.event === "onSale" ? 3 : 1;
    const buy = s.n("waiting-room") ? Math.min(P * s.w, 26) : P * s.w;
    return {
      app: P * (s.n("waiting-room") ? 0.75 : 1),
      db: { reads: P * s.r * (1 - hit), writes: buy * (s.n("seat-hold") ? 0.8 : 1.3) * lock },
      parts: {
        redis: P * s.r,
        haproxy: s.U + (s.RAW - s.U) * bots,
        "seat-hold": buy,
        "idem-store": buy,
      },
      path: [["haproxy", 1], ["app", 1], ["db", s.r * (1 - hit) + s.w], ["seat-hold", s.w]],
    };
  },
  rules: [
    { wave: 0, ok: (s) => s.n("cassandra") === 0 }, // koltuk, sipariş ve ödeme tek işlemde yazılsın
    { wave: 3, ok: (s) => s.n("idem-store") > 0 }, // çift tıklamayı tanıyan depo
    { wave: 3, ok: (s) => s.dial !== "none" }, // aynı koltuğu iki alıcıya yazmayan koruma
    { wave: 5, ok: (s) => s.n("waiting-room") > 0 }, // kapı açılınca alıcıları sıraya alan oda
    { wave: 5, ok: (s) => s.dial !== "none" }, // aynı koruma satış gününde de
  ],
};
