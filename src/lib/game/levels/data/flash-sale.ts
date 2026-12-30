/* Sayılar tasarım belgesinden üretildi; metinler ../flash-sale.ts içinde. Belge: docs/arena/levels/19-flash-sale.md */
import type { LevelData } from "../types";

export const data: LevelData = {
  number: 19, tier: "zor", stars: 6, track: "money",
  budget: 75, latencyGoalMs: 400, cacheHit: 0.6, drainSeconds: 10, edgeShare: 0.5,
  catalog: ["cdn", "node", "go", "java", "redis", "mysql", "cassandra", "replica", "rabbitmq", "pod-router", "autoscaler", "stock-counter", "order-worker"],
  traps: ["replica", "java"],
  dbKinds: ["mysql", "cassandra"],
  waves: [
    { requests: 150, readShare: 0.8, spike: 1, reward: 70, event: "campaign" },
    { requests: 300, readShare: 0.8, spike: 1.1, reward: 70, event: "noisyShop", x: { noise: 0.6 } },
    { requests: 460, readShare: 0.75, spike: 1.2, reward: 70, event: "bots" },
    { requests: 640, readShare: 0.7, spike: 1.25, reward: 70, event: "oversell" },
    { requests: 800, readShare: 0.7, spike: 1.4, reward: 0, event: "serverCrash" },
  ],
  model: (s) => {
    const peak = s.card("virtual-queue") ? 0.8 : 1; // sıra numarası alan alıcılar tepeyi düşürür
    const U = s.U * peak;
    const O = U * (1 - s.r * s.edge) + s.B * peak;
    const iso = s.n("pod-router") ? 1 : 0;
    const nz = iso ? 0 : s.event === "noisyShop" ? s.x("noise") : 0.25;
    // Ölçekleyici sunucu yükünün %30'unu karşılar; provadan sonra kaç sunucu gerektiği bilinir ve %40'a çıkar.
    const scaled = s.n("autoscaler") && s.dial !== "off" ? (s.card("rehearsal") ? 0.6 : 0.7) : 1;
    const q = s.n("rabbitmq") && s.n("order-worker") ? 1 : 0;
    return {
      app: O * (1 + nz) * scaled,
      db: { reads: O * s.r * (1 - s.hit) * (1 + nz) * (iso ? 0.5 : 1), writes: U * s.w * (q ? 0.35 : 1) * (1 + nz) * (iso ? 0.5 : 1) },
      parts: {
        redis: O * s.r,
        cdn: s.RAW * peak,
        "pod-router": s.RAW * peak,
        "stock-counter": U * s.w,
        rabbitmq: U * s.w,
        "order-worker": s.job(U * s.w),
      },
      path: [["cdn", 1], ["pod-router", 1 - s.r * s.edge], ["app", 1 - s.r * s.edge], ["stock-counter", s.w], ["db", (1 - s.r * s.edge) * (1 - s.hit)]],
    };
  },
  rules: [
    { wave: 2, ok: (s) => s.n("pod-router") > 0 }, // coşan mağaza kendi podunda kalsın
    { wave: 4, ok: (s) => s.n("stock-counter") > 0 }, // stoğu tek adımda azaltan sayaç
    { wave: 5, ok: (s) => s.n("rabbitmq") > 0 && s.n("order-worker") > 0 }, // çöken sunucu kabul edilmiş siparişi götürmesin
    { wave: 5, ok: (s) => s.n("pod-router") > 0 }, // öteki mağazalar açık kalsın
    { wave: 5, ok: (s) => s.n("autoscaler") === 0 || s.dial !== "cpu" }, // sunucular indirimden önce hazır olsun
  ],
};
