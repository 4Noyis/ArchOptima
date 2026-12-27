/* Sayılar tasarım belgesinden üretildi; metinler ../weather-api.ts içinde. Belge: docs/arena/levels/02-weather-api.md */
import type { LevelData } from "../types";

/** Ayara göre CDN'in yanıtladığı, saklanabilen okuma payı. Belgedeki örnek koşu 60 saniyeyle oynanır. */
const EDGE = { "10s": 0.4, "60s": 0.9, "1h": 1 } as Record<string, number>;

export const data: LevelData = {
  number: 2, tier: "kolay", stars: 2, track: "foundations",
  budget: 110, latencyGoalMs: 400, cacheHit: 0.8, drainSeconds: 0, edgeShare: EDGE["60s"],
  catalog: ["cdn", "nginx", "node", "go", "redis", "sqlite", "mysql", "replica", "varnish"],
  traps: ["replica"],
  dbKinds: ["sqlite", "mysql"],
  waves: [
    { requests: 150, readShare: 0.95, spike: 1, reward: 30, event: "regionLag" },
    { requests: 300, readShare: 0.95, spike: 1.1, reward: 40, event: "coldCache" },
    { requests: 500, readShare: 0.96, spike: 1.15, reward: 50, event: "noisyNeighbor" },
    { requests: 700, readShare: 0.96, spike: 1.25, reward: 60, event: "bots" },
    { requests: 820, readShare: 0.97, spike: 1.25, reward: 0, event: "hotKey" },
  ],
  model: (s) => {
    const stale = s.card("stale");
    // s.edge 60 saniyelik paya göre gelir; seçilen süre onu ölçekler. "stale" kartı CDN'in kaçırdığını yarıya indirir.
    const share = stale ? (1 + EDGE[s.dial]) / 2 : EDGE[s.dial];
    const fr = s.n("cdn") ? (s.edge / EDGE["60s"]) * share : s.n("varnish") ? 0.5 : 0;
    // Soğuk önbellek isabeti 25 puan düşürür; kart bunun yarısını geri verir.
    const hit = stale && s.event === "coldCache" && s.hit ? s.hit + 0.125 : s.hit;
    // CDN ve Varnish yalnız okumaları yanıtlar: yazmaların hepsi sunucuya ve veritabanına iner.
    const R = (s.U * (1 - fr) + s.B) * s.r;
    const W = (s.U + s.B) * s.w;
    return {
      app: R + W,
      db: { reads: R * (1 - hit), writes: W },
      parts: {
        redis: R,
        cdn: s.RAW,
        nginx: s.RAW,
        varnish: s.RAW,
      },
      path: [["cdn", 1], ["varnish", 1], ["nginx", 1 - s.r * fr], ["app", 1 - s.r * fr], ["db", s.r * (1 - fr) * (1 - hit) + s.w]],
    };
  },
  rules: [
    // Fırtına uyarısından sonra hiçbir dalgada bilgi bir saat eski kalmasın.
    { wave: 3, ok: (s) => s.n("cdn") === 0 || s.dial !== "1h" },
    { wave: 4, ok: (s) => s.n("cdn") === 0 || s.dial !== "1h" },
    { wave: 5, ok: (s) => s.n("cdn") === 0 || s.dial !== "1h" },
  ],
};
