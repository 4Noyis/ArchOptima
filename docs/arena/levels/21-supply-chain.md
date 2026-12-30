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
- ★★ Do it for $265 or less.
- ★★★ No change waits longer than 420 ms (7 minutes in real life) in any wave.

## Target architecture

```mermaid
flowchart LR
  G[Git] --> S1{Secret scan} --> S2{SAST} --> S3{SCA} --> R[Isolated runner: build]
  R --> S4{Image scan} --> SG[Signer] --> REG[(Registry)]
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

With *Block everything* `P` is 25% higher at every gate.

| Part | Load |
|---|---|
| Secret scanner | `P` |
| SAST scan | `P·c` |
| Dependency scan (SCA) | `P·c` |
| Image scan | `P·c` |
| Isolated build runner | `P` |
| Signer (cosign) | `P` |
| Admission policy | `P` |
| Redis | `P` for each kind of scanner on the board |

Each change passes every gate. The scan cache skips code and layers that did not change (45% less work for the three scanners).

**Pass rules.** Besides capacity and latency the wave needs:

- Always: a secret scan before the code is merged. (`n(secret-scan)`)
- Always: a finding stops the change. (`not n(secret-scan) or dial != "report"`)
- Wave 2: a check of the libraries. (`n(sca)`)
- Wave 2: a check of the image. (`n(image-scan)`)
- Wave 3: the earlier gates are still there. (`n(sca) and n(image-scan)`)
- Wave 3: a code analysis. (`n(sast)`)
- Wave 4: the earlier gates are still there. (`n(sast) and n(sca) and n(image-scan)`)
- Wave 4: an isolated runner without secrets for unknown code. (`n(isolated-runner)`)
- Wave 5: the earlier gates are still there. (`n(sast) and n(sca) and n(image-scan) and n(isolated-runner)`)
- Wave 5: a door that checks the signature. (`n(admission)`)
- Wave 6: nobody skips a gate on the busy day. (`n(sast) and n(sca) and n(image-scan) and n(isolated-runner) and n(signer) and n(admission)`)

## Dial

**What happens with a finding.** One setting, three choices. It costs nothing.

- **Report only**: nobody waits, and nothing is stopped. The problem goes live with its report: every wave is lost, the first one already.
- ✔ **Block serious findings**: the dangerous ones stop, the small ones become a ticket.
- **Block everything**: false alarms block, too. Some changes go through the pipeline again, and every gate carries 25% more: wave 4 is lost.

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
- **Sign, but do not check** (Secret scanner + 2× SAST scan + Dependency scan (SCA) + Image scan + Redis + 2× Isolated build runner + Signer (cosign)): fails in wave 5. A signature nobody reads is decoration.

## Questions

### Entry question

> The last wave brings 50 requests per second. Each request is a code change from one of forty teams.  
> You have $60, 6 waves, and a 490 ms limit. One millisecond here is one second in a real pipeline.  
> Which check comes first?

| Answer | Good | Reply |
|---|---|---|
| The one that takes the longest |  | Then each typo waits for it. |
| The fast one that finds leaked keys | ✔ | Yes. Quick, and a leaked key is the most urgent of all findings. |
| The one after the deployment |  | That one is called “incident”. |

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

- **Pinned versions**: libraries only change after a review: SCA load −30%. Needs nothing.
- **Trusted base image**: all teams use the same small base image: the image scan has half as much to do. Needs nothing.
- **Scan before you send**: a forgotten key is caught on the developer's machine, before the code is sent: secret scanner load −30%. No effect with *Block everything*: developers switch the check off because of the false alarms. Needs nothing.
- **Security rules only**: the analysis ignores code style and only looks for holes: SAST load −15%. No effect with *Block everything*: a style warning is a finding, too. Needs a SAST scan.
- **Machines on standby**: clean machines are started in advance: a change waits half as long at the isolated build runner, which cannot carry more work. No effect with *Block everything*: the machines run out. Needs an isolated build runner.

## Ending

- **Won:** Everything that arrived in production was meant to. The stranger got a polite “no, thank you”.
- **Lost:** The pipeline did not do its job. Either a problem got through a gate, or good changes got stuck at one.

## Build notes

Built: numbers in `src/lib/game/levels/data/supply-chain.ts`, texts in `src/lib/game/levels/supply-chain.ts`, English in `src/i18n/en/levels/supply-chain.json`, tests in `tests/arena/supply-chain.test.ts`. The tokens are code changes, not requests. All damage is `unsafe`: a bad change that reaches the cluster.

- **The gates stay.** In the design each gate was only asked for in its own wave, and wave 6 had no rule. Unlinking the slow gates would have won the rush for nothing. Now the earlier gates must keep running, and wave 6 asks for all of them. This rule comes first in its wave: without the image scan the build runner has nobody to hand its image to, and the player should read about the missing scan.
- **Order.** Secrets first, then code and libraries (in any order), then the build, the image, the signature and the door. Each gate only works behind one that may stand before it (`worksWith`). The design had the library scan after the build. It now comes before, so a library with a known hole never enters the build. The runner must hand its image on (`feeds`), otherwise the scanned image was built somewhere else.
- **Signer and door.** The admission policy only works behind a signer. Without one, or in front of it, it has no signature to look at: it stands idle, and the wave is lost. The rule for the door covers both cases, so the level needs no rule of its own for the signer in wave 5.
- **Dial.** It stands on the secret scanner, the only gate that is there in every wave, and holds for all scanners. The level starts with *Report only*, so wave 1 asks for a decision.
- **Scan cache.** The model counts Redis for all three scanners. So as soon as one scanner is linked to it, every scanner on the board needs its own link; otherwise the wave does not start.
- **Third star.** The engine does not count false alarms per change. The star asks for 420 ms or less in every wave. Without cards this costs $285 (two runners and a second image scan already in wave 4, the second SAST scan in wave 5, a second dependency scan in wave 6). With *Pinned versions* and *Trusted base image*, both picked after waves 1 to 3, the reference run for $265 is enough.
- **Second star.** $265 is the reference run and also the cheapest way to win without cards. With cards the cheapest win costs $230, and it takes at least two level cards instead of the general card with money. The three cards added later did not make it cheaper.
- **Cards.** Only one general card fits this level (money), so the level brings five of its own. Every draw offers at least two cards, the first four offer three, for every order of picks. *Pinned versions* and *Trusted base image* need no part any more: wave 2 asks for both scanners, so the cards already help when the first draw offers them. The last two cards keep their condition, because wave 3 is the first to ask for the code analysis and wave 4 the first to ask for the build runner.
- **Cards and Block everything.** The reference run loses wave 4 with this setting, whatever the cards are. A player who has two build runners by then can get through. The three cards added later do nothing with this setting, so such a win never brings the second star.
- **Losing build.** *Sign, but do not check* now has two SAST scans, the cache and two runners. With one of each it was already too slow in wave 4 for five of eight seeds.
- **Dead ends.** A secret scanner ($15) wins wave 1 and leaves $45. Whoever spends the whole budget on parts that are not needed yet still wins with one right answer or the general card with money.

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
