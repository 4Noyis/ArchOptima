/* Sayılar tasarım belgesinden üretildi; metinler ../monolith-split.ts içinde. Belge: docs/arena/levels/26-monolith-split.md */
import type { LevelData } from "../types";

export const data: LevelData = {
  number: 26, tier: "uzman", stars: 6, track: "infra",
  budget: 115, latencyGoalMs: 460, cacheHit: 0.55, drainSeconds: 0, edgeShare: 0.5,
  prebuilt: { java: 1, mysql: 1 },
  catalog: ["java", "redis", "postgres", "keepalived", "rollouts", "facade", "module-svc", "cdc-sync", "acl"],
  traps: ["java", "rollouts"],
  dbKinds: ["mysql", "postgres"],
  waves: [
    { requests: 300, readShare: 0.78, spike: 1, reward: 35, event: "campaign" },
    { requests: 410, readShare: 0.78, spike: 1.05, reward: 35, event: "legacyPatch" },
    { requests: 490, readShare: 0.78, spike: 1.1, reward: 35, event: "dataDrift" },
    { requests: 570, readShare: 0.78, spike: 1.1, reward: 35, event: "facadeCrash", down: { "facade": 1 } },
    { requests: 650, readShare: 0.78, spike: 1.1, reward: 35, event: "coldCache" },
    { requests: 710, readShare: 0.78, spike: 1.1, reward: 0, event: "legacyOff" },
  ],
  model: (s) => {
    // Yük iki veritabanına ancak ikisi de çalışırken bölünür; eski sistem kapanınca kalan hepsini taşır.
    const sh = s.event !== "legacyOff" && s.n("postgres") && s.n("mysql") ? 0.5 : 1;
    return {
      app: s.P,
      db: { reads: s.P * s.r * (1 - s.hit) * sh, writes: s.P * s.w * sh },
      parts: {
        facade: s.RAW,
        redis: s.P * s.r,
      },
      path: [["facade", 1], ["app", 1], ["db", s.r * (1 - s.hit) + s.w]],
    };
  },
  rules: [
    { wave: 1, ok: (s) => s.n("facade") > 0 }, // eski sistemin önünde cephe
    { wave: 2, ok: (s) => s.n("module-svc") > 0 && s.n("acl") > 0 }, // ilk ayrılmış servis ve eski modelin çevirisi
    { wave: 2, ok: (s) => s.n("facade") === 0 || s.dial !== "checkout" }, // her şeye bağlı parça ilk taşınmasın
    { wave: 0, ok: (s) => s.n("module-svc") === 0 || s.dial !== "all" }, // baştan yazılan sistem adım adım açılamaz
    { wave: 3, ok: (s) => s.n("postgres") > 0 && s.n("cdc-sync") > 0 }, // eskisini izleyen yeni veritabanı
    { wave: 4, ok: (s) => s.n("facade") >= 2 && s.n("keepalived") > 0 }, // adresi devralan ikinci cephe
    { wave: 6, ok: (s) => s.n("module-svc") >= 2 && s.n("postgres") > 0 }, // eski sistem olmadan bütün yükü taşıyan yeni taraf
  ],
};
