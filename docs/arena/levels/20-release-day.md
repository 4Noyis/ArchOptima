---
id: release-day
number: 20
title: "Release Day"
titleTr: "Sürüm Günü"
tier: hard
stars: 7
track: infrastructure
status: new
difficulty: {concepts: 3, paths: 1, correctness: 2, failure: 3, latency: 1, budget: 1, score: 11}
budget: 65
latencyGoalMs: 420
cacheHit: 0.6
edgeShare: 0.5
drainSeconds: 0
prebuilt: {haproxy: 1, node: 2, redis: 1, postgres: 1}
catalog:
  new: [rollouts, canary-analysis, feature-flags, readiness, green-env]
  known: [haproxy, node, go, redis, java]
  decoys: [java, green-env]
waves:
  - {requests: 250, seconds: 10, readShare: 0.8, spike: 1, reward: 15, event: badBuild, label: "Release 1: new checkout"}
  - {requests: 360, seconds: 10, readShare: 0.8, spike: 1.05, reward: 20, event: slowStart, label: "Release 2: new framework"}
  - {requests: 480, seconds: 10, readShare: 0.8, spike: 1.1, reward: 25, event: schemaChange, label: "Release 3: split the name column"}
  - {requests: 590, seconds: 10, readShare: 0.8, spike: 1.15, reward: 30, event: memoryLeak, label: "Release 4: image preview"}
  - {requests: 690, seconds: 10, readShare: 0.8, spike: 1.2, reward: 0, event: mondayNoise, label: "Release 5: harmless, on a loud Monday"}
referenceRun:
  - {node: 1, rollouts: 1}
  - {readiness: 1}
  - {feature-flags: 1}
  - {canary-analysis: 1}
  - {node: 1}
mechanics: [M1, M5, M9, M11]
sources: [google-sre-workbook, fowler-canary, fowler-blue-green, fowler-feature-toggles, k8s-probes, argo-rollouts-docs, github-kubernetes-2017, netflix-kayenta]
---

# 20. Release Day

> The system works. Now change it, five times, while people use it.

**Hard · ★★★★★★★** · Infrastructure & delivery · new level · difficulty 11/18

| Budget | Waves | Latency goal | Money in total | Reference run spends |
|---|---|---|---|---|
| $65 | 5 | 420 ms | $155 | $130 |

## Story

You inherit a healthy system and a list of five releases. At least two of them are broken. Nobody knows which.

## Goals

**What the player learns**

- Canary: show the new version to a few users, compare, then go on or go back.
- Compare the canary with the old version at the same moment, not with yesterday.
- Change the database in two steps: add first, remove later. Then going back is always possible.

**Objectives**

- ★ Pass all 5 waves: no lost request, latency under the goal, all pass rules met.
- ★★ Do it for $130 or less.
- ★★★ Compare all five versions with the old one: canary analysis works from the first wave on.

## Target architecture

```mermaid
flowchart LR
  C[Users] --> LB[HAProxy]
  LB -->|95%| S[Stable v1]
  LB -->|5%| N[Canary v2]
  S & N --> R[(Redis)]
  S & N --> D[(PostgreSQL)]
  CA[Canary analysis] -.->|compare| S & N
  CA -.->|go / go back| RO[Rollout control] -.-> LB
```

- **Small dose, small damage.** If 5% of the users see a version that fails 20% of the time, only 1% of all requests fail. ([The Site Reliability Workbook](https://sre.google/workbook/table-of-contents/))
- **Canary against control.** Compare both groups at the same time; before-and-after comparisons mix in everything else that changed. ([The Site Reliability Workbook](https://sre.google/workbook/table-of-contents/))
- **Ready is not alive.** A readiness check removes a server from traffic, a liveness check restarts it. ([Configure Liveness, Readiness and Startup Probes](https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/))
- **Expand and contract.** Make the schema work with both versions first, then switch. ([BlueGreenDeployment](https://martinfowler.com/bliki/BlueGreenDeployment.html))

## Catalog

Already on the board: HAProxy + 2× Node.js + Redis + PostgreSQL. The player did not pay for it, so selling it brings no money. PostgreSQL is not in the shop: the part panel says that it cannot be bought back.

| Tool | Cost | Numbers | Role | |
|---|---|---|---|---|
| Canary controller (Argo Rollouts) | $25 | splits traffic by % | Sends a small share of traffic to the new version and moves on step by step. | **new** |
| Canary analysis | $20 | canary vs control | Compares canary and control on a few metrics at the same time, then promotes or rolls back. | **new** |
| Feature flags | $15 | turn off without deploy | Ship code dark, switch it on later, switch it off in a second. | **new** |
| Readiness probe | $10 | no traffic before ready | A new instance gets traffic only after it says it is ready. | **new** |
| HAProxy | $15 | 250 req/s · +6 ms · bots −70% | Spreads requests over servers and stops sending to the ones that fail health checks. |  |
| Node.js | $30 | 30 req/s · 55 ms · GC | Common and cheap; garbage collection can slow it. |  |
| Go | $45 | 45 req/s · 35 ms | Low base time, no GC penalty in this game. |  |
| Redis | $25 | 600 ops/s | Shared in-memory store: cache, sessions, counters. |  |

**Traps.** They are in the shop, they look useful, and they do not solve this level:

- **Java (Spring Boot)** ($60, 65 req/s · 45 ms · GC): A bigger server runs the bug faster.
- **Green environment** ($60, second full environment) *new*: A second full environment is safe and quick to switch, but it costs as much as two canary setups. On this budget it is too much.

## Waves

| # | Name | Requests | Peak/s | Reads | Reward | Event | Effect | Answer |
|---|---|---|---|---|---|---|---|---|
| 1 | Release 1: new checkout | 250 | 25 | 80% | $15 | `badBuild` Broken release | the new version fails for 20% of its users | a canary, or a quick way back |
| 2 | Release 2: new framework | 360 | 38 | 80% | $20 | `slowStart` Slow start | new servers need 3 seconds: +50% load on the rest | a readiness check |
| 3 | Release 3: split the name column | 480 | 53 | 80% | $25 | `schemaChange` Schema change | old and new version need different columns | add first, switch with a flag, remove later |
| 4 | Release 4: image preview | 590 | 68 | 80% | $30 | `memoryLeak` Memory leak | the new version gets slower with time | canary analysis with a control group |
| 5 | Release 5: harmless, on a loud Monday | 690 | 83 | 80% | – | `mondayNoise` Loud Monday | errors rise in both versions | compare canary and control at the same time |

## Load model

What each part has to carry, per second. Symbols are explained in the [README](../README.md#how-the-numbers-work).

| Symbol | Value |
|---|---|
| `can` | `1 if n(rollouts) else 0` |

| Part | Load |
|---|---|
| Application servers | `P·(1.0 if event!="slowStart" or n(readiness) else 1.5)` |
| Database | reads `P·r·(1-hit)`, writes `P·w` |
| Redis | `P·r` |
| HAProxy | `RAW` |

The load grows slowly. What changes is the version. During `slowStart` new servers answer 3 seconds late unless a readiness check holds the traffic back.

**Pass rules.** Besides capacity and latency the wave needs:

- Wave 1: a way to release to a few users, or to switch back at once. (`n(rollouts) or n(green-env)`)
- Wave 1: not half of the users at once. (`not n(rollouts) or dial != "50"`)
- Wave 2: a readiness check, so a cold server gets no traffic. (`n(readiness)`)
- Wave 3: a flag that turns the new column on after both versions can read it. (`n(feature-flags)`)
- Wave 4: a comparison that sees a slow leak. (`n(canary-analysis)`)
- Wave 4: a canary that is long enough to show the leak. (`not n(rollouts) or dial == "5"`)
- Wave 5: a comparison with the control group, so that a loud Monday is not blamed on the release. (`n(canary-analysis)`)

## Dial

**First step of the canary.** One setting, three choices. It costs nothing.

- **1% for 1 minute**: if the version is broken, almost nobody sees it. But the few requests of one minute do not show a slow leak: wave 4 is lost.
- ✔ **5% for 10 minutes**: enough requests to compare. If the version is broken, 95% of the users do not see it.
- **50% for 1 minute**: a quick answer. But if the version is broken, half of the users see it: wave 1 is lost. One minute is too short for a leak, too: wave 4 is lost.

## Reference run

One way to win, bought wave by wave. No cards and no question rewards are counted.

| Wave | Buy | Spent / available | Fullest part | Latency | Why |
|---|---|---|---|---|---|
| 1 | Node.js + Canary controller (Argo Rollouts) | $55 / $65 | Servers 28% | 81 ms | The new checkout reaches 5% of the users, fails, and is rolled back. The third server is for the waves to come. |
| 2 | Readiness probe | $65 / $80 | Servers 42% | 98 ms | The new framework needs three seconds to start. The readiness check holds the traffic back until then. |
| 3 | Feature flags | $80 / $100 | Servers 59% | 133 ms | Both versions can read both columns. The flag turns the new one on. |
| 4 | Canary analysis | $100 / $125 | Servers 75% | 212 ms | The canary uses more memory than the control group after ten minutes. Rolled back, nobody noticed. |
| 5 | Node.js | $130 / $155 | PostgreSQL 82% | 212 ms | Errors go up everywhere, in both groups. So it is not the release. It goes live. |

**Builds that lose**

- **Release to everybody** (Node.js): fails in wave 1. The new checkout fails for one in five. All customers get to try it.
- **Canary without analysis** (Node.js + Canary controller (Argo Rollouts) + Readiness probe + Feature flags): fails in wave 4. The leak grows slowly. Nobody was looking.

## Questions

### Entry question

> The system carries 83 requests per second and is healthy. Today you release five new versions.  
> You have $65, 5 waves, and a 420 ms limit. At least two versions are broken.  
> How do you release the first one?

| Answer | Good | Reply |
|---|---|---|
| Never change a running system |  | It also never gets better. |
| To a few users first, then compare | ✔ | Yes. If it breaks, it breaks small. |
| To everyone, on Friday afternoon |  | I admire the courage. I do not share it. |

### Checkpoint after wave 1

> How do you know whether the canary is bad?

| Answer | Good | Reply |
|---|---|---|
| I compare it with the old version, right now | ✔ | Right. Same moment, same crowd, one difference. |
| I compare it with last week |  | Last week had other users, other weather, and no sale. |
| Somebody will call |  | They will. But not you. |

### Checkpoint after wave 2

> The next release splits the name column in two. The old version still runs. What first?

| Answer | Good | Reply |
|---|---|---|
| Stop everything for an hour |  | It works. It also is an outage. |
| Split it, quickly |  | For the old version the column is gone. So are its users. |
| Add the new columns, let both versions work, remove the old one last | ✔ | Good. Three boring steps, and you can always go back. |

## Cards

Level cards, offered next to the general ones:

- **Smaller releases**: each version contains half as many changes, so a bug is found sooner: +$20.
- **Error budget**: one failed canary per day is normal, and nobody is called in at night for it: +$20. Needs a canary controller.

## Ending

- **Won:** Five releases, two rolled back, zero headlines. Boring is the highest praise for a release day.
- **Lost:** The release day went wrong. How many people saw it before you did?

## Build notes

Built: numbers in `src/lib/game/levels/data/release-day.ts`, texts in `src/lib/game/levels/release-day.ts`, English in `src/i18n/en/levels/release-day.json`, tests in `tests/arena/release-day.test.ts`. The board starts prebuilt.

- **Reference run.** The first extra server comes in wave 1, not in wave 4. With two servers wave 3 had 370 ms on average, and three of eight seeds lost it. The price stays $130.
- **Dial.** The level starts with *50% for 1 minute*, which loses wave 1: the new version fails for 20% of its users, half of the users have it, so every tenth person cannot pay. A canary of one minute, large or small, does not show the leak of wave 4. *1%* wins waves 1 to 3, so the safest first step is not the best one. The dial counts only while the canary controller works.
- **Links.** The canary controller splits the traffic at HAProxy, so it must be connected to it. Canary analysis must be connected to the controller (`wires`): without a canary there is nothing to compare. Readiness probe and feature flags belong to the servers.
- **Green environment.** It satisfies wave 1. It has no canary, so canary analysis finds nothing to compare and wave 4 is lost.
- **Leak.** The texts said "after ten minutes" and "an hour" for the same leak. It now grows slowly and shows within ten minutes.
- **Column.** Wave 3 splits the name column, so the question after wave 2 talks about the same change and no longer about a new name.
- **Dead ends.** Every first purchase that wins wave 1 leaves a way to win without cards, the green environment too (sell it in wave 3 for half the price). HAProxy ($15) and Redis ($25) can be bought back after a sale. PostgreSQL ($60) could not be paid again, so it is not in the shop and the panel warns before the sale.
- **Third star.** The engine does not count broken pages per user. The star asks for the comparison in all five releases, which is what keeps that number low. The reference run buys the analysis in wave 4; with the third server in wave 3 instead of wave 1 it is possible in wave 1 for the same $130.
- **Cards.** Both level cards change no load and no latency in this model, so they give $20 (owner's rule for all levels).
- **Kinds of damage.** A broken or unreachable shop: `down`. Damaged names and a good release that is rolled back: `wrong`.

Mechanics: M1 Per-level catalog, M5 Failure of any role, M9 Dial, M11 Checkpoint questions. See the [catalog](../catalog.md#mechanics).

Related in this repo: [`patterns/progressive-delivery-canary`](../../../catalog/patterns/progressive-delivery-canary.yaml).

## Sources

| Source | Part | Used for | Status |
|---|---|---|---|
| [The Site Reliability Workbook](https://sre.google/workbook/table-of-contents/) (`google-sre-workbook`) | Ch. 16 Canarying Releases | dose calculation, one canary at a time, canary vs. control, few metrics | read |
| [CanaryRelease](https://martinfowler.com/bliki/CanaryRelease.html) (`fowler-canary`) | Whole post | gradual rollout | read |
| [BlueGreenDeployment](https://martinfowler.com/bliki/BlueGreenDeployment.html) (`fowler-blue-green`) | Whole post | two environments, database changes in two steps | read |
| [Feature Toggles (aka Feature Flags)](https://martinfowler.com/articles/feature-toggles.html) (`fowler-feature-toggles`) | Release toggles | flags live one or two weeks | read |
| [Configure Liveness, Readiness and Startup Probes](https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/) (`k8s-probes`) | Readiness, liveness, startup | which check does what | read |
| [Argo Rollouts Documentation](https://argoproj.github.io/argo-rollouts/) (`argo-rollouts-docs`) | Canary steps | weights and pauses | read |
| [Kubernetes at GitHub](https://github.blog/engineering/infrastructure/kubernetes-at-github/) (`github-kubernetes-2017`) | Rollout | staff first, then a small share, then more | read |
| [Automated Canary Analysis at Netflix with Kayenta](https://netflixtechblog.com/automated-canary-analysis-at-netflix-with-kayenta-3260bc7acc69) (`netflix-kayenta`) | Overview | further reading on automated canary analysis | not readable for us (HTTP 403), further reading |

Costs, capacities and event effects are game assumptions. They do not come from the sources.

[← Flash Sale](19-flash-sale.md) · [All levels](../README.md) · [The Trusted Pipeline →](21-supply-chain.md)
