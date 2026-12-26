/* Sayılar tasarım belgesinden üretildi; metinler ../chat.ts içinde. Belge: docs/arena/levels/11-chat.md */
import type { LevelData } from "../types";

export const data: LevelData = {
  number: 11, tier: "orta", stars: 5, track: "messaging",
  budget: 180, latencyGoalMs: 280, cacheHit: 0.55, drainSeconds: 0, edgeShare: 0.5,
  catalog: ["haproxy", "node", "go", "redis", "postgres", "cassandra", "rabbitmq", "envoy", "ws-gateway", "nats", "snowflake"],
  traps: ["haproxy", "rabbitmq"],
  dbKinds: ["postgres", "cassandra"],
  waves: [
    { requests: 100, readShare: 0.4, spike: 1, reward: 40, event: "regionLag", x: { conn: 500 } },
    { requests: 200, readShare: 0.4, spike: 1.1, reward: 50, event: "gcPause", x: { conn: 900 } },
    { requests: 300, readShare: 0.42, spike: 1.15, reward: 60, event: "splitRoom", x: { conn: 1300 } },
    { requests: 400, readShare: 0.4, spike: 1.2, reward: 70, event: "noisyNeighbor", x: { conn: 1700 } },
    { requests: 500, readShare: 0.4, spike: 1.25, reward: 0, event: "reconnectStorm", x: { conn: 2000 }, down: { "ws-gateway": 1 } },
  ],
  model: (s) => {
    const gates = s.n("ws-gateway");
    const poll = gates ? 0 : 1;
    const msg = s.P * s.w * (s.card("typing") ? 0.85 : 1);
    // "jitter" kartıyla fırtınada çöken geçidin kullanıcıları tepe geçtikten sonra döner. Tek geçit çökerse gidecek yer yoktur.
    const later = s.event === "reconnectStorm" && s.card("jitter") && gates > 1 ? 1 / gates : 0;
    return {
      app: s.P * s.r * (1 + 8 * poll) + (poll ? msg : 0),
      db: { reads: s.P * s.r * (1 - s.hit), writes: msg },
      parts: {
        redis: s.P * s.r,
        envoy: s.RAW,
        "ws-gateway": s.x("conn") * (1 - later),
        nats: msg * (gates || 1),
        snowflake: msg,
      },
      path: [["envoy", 1], ["app", s.r], ["ws-gateway", s.w], ["nats", s.w], ["db", s.r * (1 - s.hit) + s.w]],
    };
  },
  rules: [
    { wave: 3, ok: (s) => s.n("nats") > 0 }, // pub/sub between the gateways
    { wave: 4, ok: (s) => s.n("snowflake") > 0 }, // an ID generator, so messages sort by time
  ],
};
