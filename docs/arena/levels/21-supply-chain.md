---
id: supply-chain
number: 21
title: "The Trusted Pipeline"
titleTr: "Güvenilir Boru Hattı"
tier: expert
stars: 1
track: infrastructure
status: new
difficulty: {concepts: 3, paths: 1, correctness: 3, failure: 3, latency: 1, budget: 2, score: 13}
budget: 60
latencyGoalMs: 490
cacheHit: 0
edgeShare: 0.5
drainSeconds: 0
catalog:
  new: [secret-scan, sast, sca, image-scan, isolated-runner, signer, admission]
  known: [redis, green-env, feature-flags]
  decoys: [green-env, feature-flags]
waves:
  - {requests: 100, seconds: 10, readShare: 0, spike: 1, reward: 45, event: leakedSecret, label: "A key in the code"}
  - {requests: 160, seconds: 10, readShare: 0, spike: 1.05, reward: 45, event: vulnDependency, label: "An old library"}
  - {requests: 220, seconds: 10, readShare: 0, spike: 1.1, reward: 50, event: sqlInjection, label: "A string in a query"}
  - {requests: 290, seconds: 10, readShare: 0, spike: 1.1, reward: 50, event: evilPR, label: "A helpful stranger"}
  - {requests: 350, seconds: 10, readShare: 0, spike: 1.15, reward: 50, event: tamperedArtifact, label: "The image has changed"}
  - {requests: 420, seconds: 10, readShare: 0, spike: 1.2, reward: 0, event: releaseRush, label: "Everybody ships before the holidays"}
referenceRun:
  - {secret-scan: 1}
  - {image-scan: 1, sca: 1}
  - {redis: 1, sast: 1}
  - {isolated-runner: 1, sast: 1}
  - {admission: 1, isolated-runner: 1, signer: 1}
  - {image-scan: 1, secret-scan: 1}
mechanics: [M1, M6, M9, M11]
sources: [owasp-cicd-top10, slsa, sigstore, owasp-devsecops-guideline, trivy-docs, nist-ssdf]
---

# 21. The Trusted Pipeline

> Attackers no longer break in at the front. They wait in your build.

**Expert · ★** · Infrastructure & delivery · new level · difficulty 13/18

| Budget | Waves | Latency goal | Money in total | Reference run spends |
|---|---|---|---|---|
| $60 | 6 | 490 ms per change (1 ms on the board = 1 s of pipeline, so about 8 minutes) | $300 | $265 |

## Story

Forty teams push code all day. Every change must reach production, except for the ones that should not. One millisecond on this board stands for one second of pipeline.

## Goals

**What the player learns**

- Each gate stops one kind of attack. A second copy of the same gate stops nothing new.
- Build unknown code in a runner that has no secrets and is thrown away afterwards.
- A signature is only useful if somebody checks it at the door.

**Objectives**

- ★ Pass all 6 waves: no lost request, latency under the goal, all pass rules met.
- ★★ Do it for $280 or less.
- ★★★ No false alarm blocks a good change for longer than one wave.

## Target architecture

```mermaid
flowchart LR
  G[Git] --> S1{Secret scan} --> S2{SAST} --> R[Isolated runner: build]
  R --> S3{SCA} --> S4{Image scan} --> SG[Signer] --> REG[(Registry)]
  REG --> AD{Admission check} --> K[Cluster]
  SC[(Scan result cache)] -.-> S2 & S3 & S4
```

- **Order of the gates.** Fast checks on the source first, then dependencies, then the image, then checks on the running system. ([OWASP DevSecOps Guideline](https://owasp.org/www-project-devsecops-guideline/))
- **Poisoned pipeline execution.** Whoever can change the build script, or a file it calls, can run commands in your pipeline. ([OWASP Top 10 CI/CD Security Risks](https://owasp.org/www-project-top-10-ci-cd-security-risks/))
- **Provenance.** SLSA build levels describe how hard it is to fake where an artifact came from. ([SLSA – Supply-chain Levels for Software Artifacts](https://slsa.dev/))
- **Sign without long-lived keys.** Sigstore ties a signature to an identity for a short time and writes it into a public log. ([Sigstore (cosign, Rekor, Fulcio)](https://www.sigstore.dev/))

## Catalog

| Tool | Cost | Numbers | Role | |
|---|---|---|---|---|
| Secret scanner | $15 | 60 changes/s · 20 ms | Stops commits that contain passwords or tokens. | **new** |
| SAST scan | $30 | 25 changes/s · 90 ms | Reads your own code for unsafe patterns. | **new** |
| Dependency scan (SCA) | $20 | 40 changes/s · 40 ms | Compares third-party packages with known vulnerabilities. | **new** |
| Image scan | $20 | 35 images/s · 50 ms | Checks OS packages and settings in the container image. | **new** |
| Isolated build runner | $30 | 40 builds/s · 60 ms | Builds unreviewed code in a throwaway machine without secrets. | **new** |
| Signer (cosign) | $15 | 100 artifacts/s · 10 ms | Signs the artifact and records where it was built. | **new** |
| Admission policy | $15 | 100 deploys/s · 5 ms | The cluster refuses anything without a valid signature. | **new** |
| Redis | $25 | 600 ops/s | Shared in-memory store: cache, sessions, counters. |  |

**Traps.** They are in the shop, they look useful, and they do not solve this level:

- **Green environment** ($60, second full environment): You can switch back quickly. The stolen key is still stolen.
- **Feature flags** ($15, turn off without deploy): It hides a feature, not a backdoor.

## Waves

| # | Name | Requests | Peak/s | Reads | Reward | Event | Effect | Answer |
|---|---|---|---|---|---|---|---|---|
| 1 | A key in the code | 100 | 10 | 0% | $45 | `leakedSecret` Leaked key | a key is in the code | a secret scan before the merge |
| 2 | An old library | 160 | 17 | 0% | $45 | `vulnDependency` Vulnerable library | a dependency has a known hole | SCA and an image scan |
| 3 | A string in a query | 220 | 24 | 0% | $50 | `sqlInjection` SQL injection | user input ends up in a query | static analysis (SAST) |
| 4 | A helpful stranger | 290 | 32 | 0% | $50 | `evilPR` Poisoned pull request | a stranger changes the build script | an isolated runner without secrets |
| 5 | The image has changed | 350 | 40 | 0% | $50 | `tamperedArtifact` Changed image | the image in the registry was replaced | a signature and an admission check |
| 6 | Everybody ships before the holidays | 420 | 50 | 0% | – | `releaseRush` Release rush | the highest number of changes | a scan cache and more scanners |

## Load model

What each part has to carry, per second. Symbols are explained in the [README](../README.md#how-the-numbers-work).

| Symbol | Value |
|---|---|
| `c` | `.55 if n(redis) else 1` |

| Part | Load |
|---|---|
| Secret scanner | `P` |
| SAST scan | `P·c` |
| Dependency scan (SCA) | `P·c` |
| Image scan | `P·c` |
| Isolated build runner | `P` |
| Signer (cosign) | `P` |
| Admission policy | `P` |

Each change passes every gate. The scan cache skips code and layers that did not change (45% less work for the three scanners).

**Pass rules.** Besides capacity and latency the wave needs:

- Wave 1: a secret scan before the code is merged. (`n(secret-scan)`)
- Wave 2: a check of libraries and of the image. (`n(sca) and n(image-scan)`)
- Wave 3: a code analysis. (`n(sast)`)
- Wave 4: an isolated runner without secrets for unknown code. (`n(isolated-runner)`)
- Wave 5: a signature, and a door that checks it. (`n(signer) and n(admission)`)

## Dial

**What happens with a finding.** One setting, three choices. It costs nothing.

- **Report only**: fast, and nothing is stopped: wave 1 is lost.
- ✔ **Block serious findings**: the serious ones stop, the small ones become a ticket.
- **Block everything**: false alarms stop one change in five: throughput −20%.

## Reference run

One way to win, bought wave by wave. No cards and no question rewards are counted.

| Wave | Buy | Spent / available | Fullest part | Latency | Why |
|---|---|---|---|---|---|
| 1 | Secret scanner | $15 / $60 | Secret scanner 17% | 22 ms | The key is found before the merge, so nobody has to rotate it. |
| 2 | Image scan + Dependency scan (SCA) | $55 / $105 | Image scan 48% | 147 ms | The library has a known hole. SCA sees it in the list of dependencies, the image scan in the system packages. |
| 3 | Redis + SAST scan | $110 / $150 | SAST scan 53% | 275 ms | The analysis follows the input into the query and stops the change. |
| 4 | Isolated build runner + SAST scan | $170 / $200 | Isolated build runner 80% | 427 ms | The stranger changed the build script. It ran in a box without secrets, and the box is gone. |
| 5 | Admission policy + Isolated build runner + Signer (cosign) | $230 / $250 | Secret scanner 67% | 417 ms | The image was replaced in the registry. Its signature does not fit, and the door stays closed. |
| 6 | Image scan + Secret scanner | $265 / $300 | Dependency scan (SCA) 69% | 441 ms | Four times as many changes as on the first day. The cache skips what has not changed, a second scanner takes the rest. |

**Builds that lose**

- **Three code scanners** (Secret scanner + 2× SAST scan + Dependency scan (SCA) + Image scan): fails in wave 4. The code is clean. The build script is not, and it runs next to your keys.
- **Sign, but do not check** (Secret scanner + SAST scan + Dependency scan (SCA) + Image scan + Isolated build runner + Signer (cosign)): fails in wave 5. A signature nobody reads is decoration.

## Questions

### Entry question

> The last rush brings 50 requests per second. Each request is a code change from one of forty teams.  
> You have $60, 6 waves, and a 490 ms limit per change.  
> Which check comes first?

| Answer | Good | Reply |
|---|---|---|
| The one that takes the longest |  | Then each typo waits for it. |
| The fast one that finds leaked keys | ✔ | Yes. Quick, and a leaked key is the most urgent of all findings. |
| The one after the deployment |  | That one is called "incident". |

### Checkpoint after wave 3

> A stranger opens a pull request that changes the build script. Where may it run?

| Answer | Good | Reply |
|---|---|---|
| Nowhere, we do not accept strangers |  | Safe. You also lose every fix that outsiders would send you. |
| In a throwaway runner without any secrets | ✔ | Right. It can do what it wants. There is nothing there. |
| On the normal runner, tests must be green |  | It will be very green, and your deployment key will travel. |

### Checkpoint after wave 4

> You decide to sign every image. What is still missing?

| Answer | Good | Reply |
|---|---|---|
| Somebody at the door who checks it | ✔ | Yes. The cluster refuses what has no valid signature. |
| A second signature |  | From the same hand? It proves the same thing twice. |
| A nicer logo on the image |  | It would be the best-looking malware in the registry. |

## Cards

Level cards, offered next to the general ones:

- **Pinned versions**: dependencies only change by review: SCA load −30%.
- **Trusted base image**: the image scan has half as much to do.

## Ending

- **Won:** Everything that arrived in production was meant to. The stranger got a polite "no, thank you".
- **Lost:** Something passed that should not have. Which gate would have seen it?

## Build notes

The tokens are code changes, not requests. Damage counter: bad changes that reach the cluster. Capacity and lead time work as before.

Mechanics: M1 Per-level catalog, M6 Integrity counter, M9 Dial, M11 Checkpoint questions. See the [catalog](../catalog.md#mechanics).

Related in this repo: [`patterns/devsecops-supply-chain`](../../../catalog/patterns/devsecops-supply-chain.yaml).

## Sources

| Source | Part | Used for | Status |
|---|---|---|---|
| [OWASP Top 10 CI/CD Security Risks](https://owasp.org/www-project-top-10-ci-cd-security-risks/) (`owasp-cicd-top10`) | CICD-SEC-1, 3, 4, 6, 9 | flow control, dependencies, poisoned pipeline execution, credentials, artifact integrity | read |
| [SLSA – Supply-chain Levels for Software Artifacts](https://slsa.dev/) (`slsa`) | Build track levels | what each level protects against | read |
| [Sigstore (cosign, Rekor, Fulcio)](https://www.sigstore.dev/) (`sigstore`) | Overview | signing with short-lived certificates and a public log | read |
| [OWASP DevSecOps Guideline](https://owasp.org/www-project-devsecops-guideline/) (`owasp-devsecops-guideline`) | Pipeline steps | which scan belongs where | read |
| [Trivy](https://trivy.dev/) (`trivy-docs`) | Targets and scanners | image scan | library entry, not read for this design |
| [NIST SP 800-218 – Secure Software Development Framework (SSDF)](https://csrc.nist.gov/pubs/sp/800/218/final) (`nist-ssdf`) | Practices | protect the software, respond to findings | library entry, not read for this design |

Costs, capacities and event effects are game assumptions. They do not come from the sources.

[← Release Day](20-release-day.md) · [All levels](../README.md) · [Payment System →](22-ledger.md)
