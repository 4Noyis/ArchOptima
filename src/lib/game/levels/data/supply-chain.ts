/* Sayılar tasarım belgesinden üretildi; metinler ../supply-chain.ts içinde. Belge: docs/arena/levels/21-supply-chain.md */
import type { LevelData } from "../types";

export const data: LevelData = {
  number: 21, tier: "uzman", stars: 1, track: "infra",
  budget: 60, latencyGoalMs: 490, cacheHit: 0, drainSeconds: 0, edgeShare: 0.5,
  noCacheModel: true,
  catalog: ["redis", "feature-flags", "green-env", "secret-scan", "sast", "sca", "image-scan", "isolated-runner", "signer", "admission"],
  traps: ["green-env", "feature-flags"],
  dbKinds: [],
  waves: [
    { requests: 100, readShare: 0, spike: 1, reward: 45, event: "leakedSecret" },
    { requests: 160, readShare: 0, spike: 1.05, reward: 45, event: "vulnDependency" },
    { requests: 220, readShare: 0, spike: 1.1, reward: 50, event: "sqlInjection" },
    { requests: 290, readShare: 0, spike: 1.1, reward: 50, event: "evilPR" },
    { requests: 350, readShare: 0, spike: 1.15, reward: 50, event: "tamperedArtifact" },
    { requests: 420, readShare: 0, spike: 1.2, reward: 0, event: "releaseRush" },
  ],
  model: (s) => {
    const c = s.n("redis") ? 0.55 : 1;
    return {
      parts: {
        "secret-scan": s.P,
        sast: s.P * c,
        sca: s.P * c,
        "image-scan": s.P * c,
        "isolated-runner": s.P,
        signer: s.P,
        admission: s.P,
      },
      path: [["secret-scan", 1], ["sast", 1], ["isolated-runner", 1], ["sca", 1], ["image-scan", 1], ["signer", 1], ["admission", 1]],
    };
  },
  rules: [
    { wave: 1, ok: (s) => s.n("secret-scan") > 0 }, // a secret scan before the code is merged
    { wave: 2, ok: (s) => s.n("sca") > 0 && s.n("image-scan") > 0 }, // a check of libraries and of the image
    { wave: 3, ok: (s) => s.n("sast") > 0 }, // a code analysis
    { wave: 4, ok: (s) => s.n("isolated-runner") > 0 }, // an isolated runner without secrets for unknown code
    { wave: 5, ok: (s) => s.n("signer") > 0 && s.n("admission") > 0 }, // a signature, and a door that checks it
  ],
};
