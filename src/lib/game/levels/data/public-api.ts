/* Sayılar tasarım belgesinden üretildi; metinler ../public-api.ts içinde. Belge: docs/arena/levels/06-public-api.md */
import type { LevelData } from "../types";

export const data: LevelData = {
  number: 6, tier: "kolay", stars: 6, track: "infra",
  budget: 155, latencyGoalMs: 420, cacheHit: 0.5, drainSeconds: 0, edgeShare: 0.5,
  noCacheModel: true,
  dbFactor: 0.45,
  catalog: ["cdn", "nginx", "node", "go", "java", "redis", "postgres", "kong", "etcd"],
  traps: ["cdn", "java"],
  dbKinds: ["postgres"],
  waves: [
    { requests: 150, readShare: 0.7, spike: 1, reward: 30, event: "regionLag", x: { ab: 0.3 } },
    { requests: 260, readShare: 0.7, spike: 1.05, reward: 40, event: "runawayScript", x: { ab: 1.0 } },
    { requests: 380, readShare: 0.7, spike: 1.05, reward: 50, event: "ruleChange", x: { ab: 1.0 } },
    { requests: 480, readShare: 0.7, spike: 1.1, reward: 60, event: "counterOutage", x: { ab: 0.3 }, struck: { redis: null } },
    { requests: 560, readShare: 0.7, spike: 1.1, reward: 0, event: "retryStorm", x: { ab: 2.0 } },
  ],
  model: (s) => {
    // İstek selinin sunuculara geçen payı. Kendi başına sayan ağ geçidi (ortak depo yok ya da ayar "yerel") yarısını geçirir.
    const shared = s.n("redis") > 0 && s.dial !== "local";
    // "Sessiz deneme" kartı: sınır önceden denendiği için ortak sayaçlar selin yarısı kadarını kaçırır.
    const pas = s.n("kong") ? (!shared ? 0.5 : s.event === "counterOutage" ? 1 : s.card("dark") ? 0.05 : 0.1) : s.n("nginx") ? 0.6 : 1;
    const ab = s.x("ab") * (s.event === "retryStorm" && s.n("kong") && s.card("retry") ? 0.5 : 1);
    const L = s.U * (1 + ab * pas);
    return {
      app: L,
      db: { reads: L * s.r, writes: L * s.w },
      parts: {
        kong: s.U * (1 + ab),
        redis: s.U * (1 + ab),
        nginx: s.U * (1 + ab),
      },
      path: [["kong", 1], ["nginx", 1], ["app", 1], ["db", 1]],
    };
  },
  rules: [
    { wave: 3, ok: (s) => s.n("etcd") > 0 }, // rules must change while the system runs (etcd)
    { wave: 4, ok: (s) => s.dial !== "closed" || !s.n("kong") || !s.n("redis") }, // the gateway must not reject everybody while the counters are gone
  ],
};
