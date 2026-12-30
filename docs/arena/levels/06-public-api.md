---
id: public-api
number: 6
title: "Public API"
titleTr: "Açık API"
tier: easy
stars: 6
track: infrastructure
status: new
difficulty: {concepts: 1, paths: 1, correctness: 1, failure: 1, latency: 1, budget: 1, score: 6}
budget: 155
latencyGoalMs: 420
cacheHit: 0.5
edgeShare: 0.5
drainSeconds: 0
catalog:
  new: [kong, etcd]
  known: [nginx, node, go, redis, postgres, cdn, java]
  decoys: [cdn, java]
waves:
  - {requests: 150, seconds: 10, readShare: 0.7, spike: 1, reward: 30, event: regionLag, label: "Partners join", ab: 0.3}
  - {requests: 260, seconds: 10, readShare: 0.7, spike: 1.05, reward: 40, event: runawayScript, label: "A loop without an exit", ab: 1.0}
  - {requests: 380, seconds: 10, readShare: 0.7, spike: 1.05, reward: 50, event: ruleChange, label: "A partner buys a bigger plan", ab: 1.0}
  - {requests: 480, seconds: 10, readShare: 0.7, spike: 1.1, reward: 60, event: counterOutage, label: "Redis restarts", ab: 0.3}
  - {requests: 560, seconds: 10, readShare: 0.7, spike: 1.1, reward: 0, event: retryStorm, label: "Everybody retries at once", ab: 2.0}
referenceRun:
  - {go: 1, postgres: 1}
  - {kong: 1, redis: 1}
  - {go: 1, etcd: 1}
  - {}
  - {go: 1}
mechanics: [M1, M2, M9, M11]
sources: [stripe-rate-limiters-2017, azure-pattern-rate-limiting, bytebytego-sdi-course]
---

# 6. Public API

> One customer's broken script must not take everybody else down.

**Easy · ★★★★★★** · Infrastructure & delivery · new level · difficulty 6/18

| Budget | Waves | Latency goal | Money in total | Reference run spends |
|---|---|---|---|---|
| $155 | 5 | 420 ms | $335 | $270 |

## Story

You opened your API to the public. Most clients are polite. One of them wrote a loop without an exit.

## Goals

**What the player learns**

- A rate limiter protects good clients from bad ones. It belongs in front of the servers.
- Counters must be shared. If each server counts alone, the real limit is several times higher.
- A limiter that breaks must let traffic through, not stop the business.

**Objectives**

- ★ Pass all 5 waves: no lost request, latency under the goal, all pass rules met.
- ★★ Do it for $270 or less.
- ★★★ Ride out the storm of wave 5 in under 200 ms.

## Target architecture

```mermaid
flowchart LR
  C[Clients] --> G[Kong gateway]
  G <-->|token buckets| R[(Redis)]
  E[etcd: rules] -.-> G
  G -->|allowed| A[Servers] --> D[(PostgreSQL)]
  G -->|429 + Retry-After| C
```

- **Token bucket per client.** Each client has a bucket that refills steadily. Short bursts pass, long floods do not. Stripe keeps the buckets in Redis. ([Scaling your API with rate limiters](https://stripe.com/blog/rate-limiters))
- **Fail open.** Stripe catches errors at every level, so a broken limiter or a Redis outage does not break requests. ([Scaling your API with rate limiters](https://stripe.com/blog/rate-limiters))
- **Retry with care.** Clients should respect 429 and Retry-After, limit their retries and add jitter; otherwise retries become a second flood. ([Rate Limiting pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/rate-limiting-pattern))

## Catalog

| Tool | Cost | Numbers | Role | |
|---|---|---|---|---|
| Kong API gateway | $35 | 220 req/s · +8 ms | One door for the API: identity, routing and rate limits per client. | **new** |
| etcd | $15 | rules change live | Small consistent store for rules and settings; watchers see a change at once. | **new** |
| Nginx | $10 | 170 req/s · +4 ms · bots −40% | Cheap reverse proxy and balancer with a weaker bot filter. |  |
| Node.js | $30 | 30 req/s · 55 ms · GC | Common and cheap; garbage collection can slow it. |  |
| Go | $45 | 45 req/s · 35 ms | Low base time, no GC penalty in this game. |  |
| Redis | $25 | 600 ops/s | Shared in-memory store: cache, sessions, counters. |  |
| PostgreSQL | $60 | 65 reads/s · 40 writes/s | Strong relational database with transactions and constraints. |  |

**Traps.** They are in the shop, they look useful, and they do not solve this level:

- **Cloudflare CDN** ($50, 5000 req/s · +2 ms · bots −80%): It cuts bots and caches public pages. These are personal API calls with valid keys.
- **Java (Spring Boot)** ($60, 65 req/s · 45 ms · GC): More capacity feeds the loop. It will use all of it.

## Waves

| # | Name | Requests | Peak/s | Reads | Reward | Event | Effect | Answer |
|---|---|---|---|---|---|---|---|---|
| 1 | Partners join | 150 | 15 | 70% | $30 | `regionLag` Far away users | +60 ms for every request that a CDN does not answer: in this level all of them; abusive traffic 0.3× the polite traffic | short queues; Go servers |
| 2 | A loop without an exit | 260 | 27 | 70% | $40 | `runawayScript` Runaway script | one client sends as much as all others together; abusive traffic 1× the polite traffic | a rate limit per client |
| 3 | A partner buys a bigger plan | 380 | 40 | 70% | $50 | `ruleChange` New limit, right now | a partner needs a higher limit during the wave; abusive traffic 1× the polite traffic | rules in etcd, not in a file |
| 4 | Redis restarts | 480 | 53 | 70% | $60 | `counterOutage` Counter store restarts | the gateway cannot count for one wave; abusive traffic 0.3× the polite traffic | fail open and keep some spare capacity |
| 5 | Everybody retries at once | 560 | 62 | 70% | – | `retryStorm` Retry storm | rejected clients try again: twice the normal traffic; abusive traffic 2× the polite traffic | 429 with Retry-After at the gateway |

## Load model

What each part has to carry, per second. Symbols are explained in the [README](../README.md#how-the-numbers-work).

| Symbol | Value |
|---|---|
| `pas` | `(.5 if not n(redis) or dial="local" else 1 if event="counterOutage" else .05 if card(dark) else .1) if n(kong) else (.6 if n(nginx) else 1)` |
| `L` | `U·(1+ab·pas)` |

| Part | Load |
|---|---|
| Application servers | `L` |
| Database | reads `L·r`, writes `L·w` (both × 0.45) |
| Kong API gateway | `U·(1+ab)` |
| Redis | `U·(1+ab)` |
| Nginx | `U·(1+ab)` |

`ab` is abusive traffic relative to polite traffic. With shared counters 10% of it gets through, with the card *Dark launch* 5%. A gateway that counts alone lets half of it through, a single Nginx filter 60%. Without a limiter all of it arrives. With the card *Retry-After header* `ab` is half as large in wave 5, as long as there is a gateway to send the header. Requests are light: each one costs 0.45 database operations.

**Pass rules.** Besides capacity and latency the wave needs:

- Wave 3: rules must change while the system runs (etcd). (`n(etcd)`)
- Wave 4: a gateway whose counters are gone must not reject everybody. (`dial != "closed" or not n(kong) or not n(redis)`)

## Dial

**When the counter store is down.** One setting, three choices. It costs nothing.

- **Fail closed**: what cannot be counted is rejected. If the store goes down, nobody gets in: wave 4 is lost.
- ✔ **Fail open**: requests pass without a limit; the servers need some spare room.
- **Local counters**: each gateway counts alone and never asks the store. Half of the flood gets through, in every wave: wave 5 is lost.

## Reference run

One way to win, bought wave by wave. No cards and no question rewards are counted.

| Wave | Buy | Spent / available | Fullest part | Latency | Why |
|---|---|---|---|---|---|
| 1 | Go + PostgreSQL | $105 / $155 | Servers 43% | 123 ms | Quiet start. |
| 2 | Kong API gateway + Redis | $165 / $185 | Servers 67% | 113 ms | The loop hits its own limit. The others do not notice. |
| 3 | Go + etcd | $225 / $225 | Servers 49% | 88 ms | The new plan is live within a second, without a restart. |
| 4 | nothing | $225 / $275 | Servers 76% | 174 ms | The counters are gone for a moment. The spare server capacity carries the rest. |
| 5 | Go | $270 / $335 | Kong API gateway 84% | 139 ms | Retries pile up at the gateway, not at the servers. The third server is for the polite clients: they wait less. |

**Builds that lose**

- **More servers instead of a limiter** (Nginx + 2× Go + Node.js + PostgreSQL): fails in wave 3. No gateway, so nobody can raise the limit of the partner. In wave 5 the flood would fill the database too (111%).
- **Every gateway counts alone** (Kong API gateway + 3× Go + PostgreSQL + etcd): fails in wave 5. Half of the flood gets through, and the database is at 101%.
- **Rules in a config file** (Kong API gateway + Redis + 2× Go + PostgreSQL): fails in wave 3. The partner paid for a bigger plan and still gets 429.

## Questions

### Entry question

> Your public API serves 62 requests per second from polite clients. A broken script sends twice as many.  
> You have $155, 5 waves, and a 420 ms limit.  
> How do you keep the polite ones happy?

| Answer | Good | Reply |
|---|---|---|
| I block all scripts |  | Every client of an API is a script. |
| I limit each client at the door | ✔ | Right. The loop meets its own limit, everybody else passes. |
| I add servers until it fits |  | The script has no exit. It will fill whatever you buy. |

### Checkpoint after wave 1

> You run three gateways. The limit is 100 per minute. Where is the counter?

| Answer | Good | Reply |
|---|---|---|
| In each gateway |  | Then the real limit is 300. Clients will find out quickly. |
| In one shared, fast store | ✔ | Yes. All gateways look at the same bucket. |
| In the PostgreSQL table |  | Correct, but you just added a write to every request. |

### Checkpoint after wave 3

> Redis, which holds the counters, will restart. What should the gateway do?

| Answer | Good | Reply |
|---|---|---|
| Let requests through for a moment | ✔ | Good. A short time without limits beats a short time without customers. |
| Wait for Redis |  | Each request would hang. That is rejecting, but slower. |
| Reject everything until it is back |  | Now your protection is the outage. |

## Cards

Level cards, offered next to the general ones:

- **Dark launch**: the limiter first watches without blocking anybody, so its limit is right from the start. 5% of the flood gets through instead of 10%. No effect when the counters are not shared, or gone as in wave 4.
- **Retry-After header**: retry storms are half as strong. Needs a gateway.

## Ending

- **Won:** The loop is still running, somewhere. It is turned away every time. It seems content.
- **Lost:** The polite clients paid for it. Look at who got in, and who was turned away.

## Build notes

Numbers in `src/lib/game/levels/data/public-api.ts`, texts in `src/lib/game/levels/public-api.ts`, English in `src/i18n/en/levels/public-api.json`, tests in `tests/arena/public-api.test.ts`.

New class `abuse` with its own share per wave. The gateway decides how much of it passes, depending on whether it has shared counters.

Changed when the level was built:

- **Dial.** *Fail closed* loses wave 4 through a pass rule. *Local counters* was as good as the marked answer when half of the flood passed only during the outage. Now half passes in every wave, and wave 5 fails (with the reference build the servers are at 91% and the database at 101%). A gateway without Redis counts alone too, so both cases use the same number.
- **Third star.** *No polite client gets a 429* could not fail: a build that turns polite clients away already loses waves 3 or 4. Wave 5 in under 200 ms asks for one more decision: a third Go server, two Java servers, or a card.
- **Reference run.** A Node.js server in wave 5 made the answer slower (293 ms, 241 ms without it), because equal shares fill the smallest server first. A third Go server brings it to 139 ms.
- **Dark launch** used to change nothing. A limit that was tried out first can be tighter, so now half as much of the flood gets through.
- **Losing builds.** *More servers* already fails in wave 3. *Every gateway counts alone* is new.
- **Connections.** Kong may connect to Redis, as in the diagram (`wires`). The counters are shared only when Kong asks them, so a Redis that is linked to the servers alone stays idle, and etcd works only on Kong (`worksWith`).

Mechanics: M1 Per-level catalog, M2 Traffic classes, M9 Dial, M11 Checkpoint questions. See the [catalog](../catalog.md#mechanics).

Related in this repo: [`designs/rate-limiter`](../../../catalog/system-design/designs/rate-limiter.yaml).

## Sources

| Source | Part | Used for | Status |
|---|---|---|---|
| [Scaling your API with rate limiters](https://stripe.com/blog/rate-limiters) (`stripe-rate-limiters-2017`) | Rate limiters / Building limiters | request limiter, load shedders, token bucket in Redis, fail open, dark launch, 429 vs 503 | read |
| [Rate Limiting pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/rate-limiting-pattern) (`azure-pattern-rate-limiting`) | Issues and considerations | Retry-After, capped retries, one limiter for all workstreams | read |
| [System Design Interview (ByteByteGo online course)](https://bytebytego.com/courses/system-design-interview) (`bytebytego-sdi-course`) | Design A Rate Limiter | chapter reference only | chapter title only |

Costs, capacities and event effects are game assumptions. They do not come from the sources.

[← URL Shortener](05-url-shortener.md) · [All levels](../README.md) · [Notification Hub →](07-notification.md)
