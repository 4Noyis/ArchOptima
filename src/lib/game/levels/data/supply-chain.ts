/* Sayılar tasarım belgesinden üretildi; metinler ../supply-chain.ts içinde. Belge: docs/arena/levels/21-supply-chain.md */
import type { LevelData } from "../types";

export const data: LevelData = {
  number: 21, tier: "uzman", stars: 1, track: "infra",
  budget: 60, latencyGoalMs: 490, cacheHit: 0, drainSeconds: 0, edgeShare: 0.5,
  noCacheModel: true,
  catalog: ["secret-scan", "sast", "sca", "isolated-runner", "image-scan", "signer", "admission", "redis", "feature-flags", "green-env"],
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
    const c = s.n("redis") ? 0.55 : 1; // değişmeyen kod ve katman yeniden taranmaz
    const P = s.P * (s.dial === "all" ? 1.25 : 1); // yanlış alarma takılan değişiklik hattan bir daha geçer
    const asks = (["sast", "sca", "image-scan"] as const).filter((k) => s.n(k) > 0).length; // her tarayıcı önce eski sonuca bakar
    const calm = s.dial !== "all"; // "her bulgu" düzen uyarılarını da kapsar; geliştirici ön kontrolü kapatır, hazır makineler tükenir
    return {
      parts: {
        redis: P * asks,
        "secret-scan": P * (calm && s.card("early-check") ? 0.7 : 1),
        sast: P * c * (calm && s.card("security-rules") ? 0.85 : 1),
        sca: P * c * (s.card("pinned-versions") ? 0.7 : 1),
        "image-scan": P * c * (s.card("trusted-base") ? 0.5 : 1),
        "isolated-runner": P,
        signer: P,
        admission: P,
      },
      path: [["secret-scan", 1], ["sast", 1], ["sca", 1], ["isolated-runner", calm && s.card("warm-machines") ? 0.5 : 1], ["image-scan", 1], ["signer", 1], ["admission", 1]],
    };
  },
  rules: [
    { wave: 0, ok: (s) => s.n("secret-scan") > 0 }, // a secret scan before the code is merged
    { wave: 0, ok: (s) => s.n("secret-scan") === 0 || s.dial !== "report" }, // a report stops nothing
    { wave: 2, ok: (s) => s.n("sca") > 0 }, // a check of the libraries
    { wave: 2, ok: (s) => s.n("image-scan") > 0 }, // a check of the image
    { wave: 3, ok: (s) => s.n("sca") > 0 && s.n("image-scan") > 0 }, // the earlier gates stay
    { wave: 3, ok: (s) => s.n("sast") > 0 }, // a code analysis
    { wave: 4, ok: (s) => s.n("sast") > 0 && s.n("sca") > 0 && s.n("image-scan") > 0 }, // the earlier gates stay
    { wave: 4, ok: (s) => s.n("isolated-runner") > 0 }, // an isolated runner without secrets for unknown code
    { wave: 5, ok: (s) => s.n("sast") > 0 && s.n("sca") > 0 && s.n("image-scan") > 0 && s.n("isolated-runner") > 0 }, // the earlier gates stay
    { wave: 5, ok: (s) => s.n("admission") > 0 }, // a door that checks the signature; it only works behind a signer (worksWith)
    { wave: 6, ok: (s) => s.n("sast") > 0 && s.n("sca") > 0 && s.n("image-scan") > 0 && s.n("isolated-runner") > 0 && s.n("signer") > 0 && s.n("admission") > 0 }, // nobody skips a gate on the busy day
  ],
};
