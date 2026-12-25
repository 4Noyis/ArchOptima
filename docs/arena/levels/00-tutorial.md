---
id: tutorial
number: 0
title: "Tutorial: First System"
titleTr: "Öğretici"
tier: easy
stars: 0
track: foundations
status: existing
difficulty: {concepts: 0, paths: 0, correctness: 0, failure: 0, latency: 0, budget: 0, score: 0}
budget: 100
latencyGoalMs: 600
cacheHit: 0.75
edgeShare: 0.5
drainSeconds: 0
catalog:
  new: []
  known: [nginx, python, node, memcached, redis, sqlite, mysql]
  decoys: []
waves:
  - {requests: 150, seconds: 10, readShare: 0.9, spike: 1, reward: 50, event: campaign, label: "First try"}
  - {requests: 340, seconds: 10, readShare: 0.9, spike: 1, reward: 0, event: coldCache, label: "A small crowd"}
referenceRun:
  - {python: 1, sqlite: 1}
  - {nginx: 1, python: 1, memcached: 1}
mechanics: [M1, M11]
sources: [primer-scaling-aws, twelve-factor, system-design-interview-v1]
---

# Tutorial: First System

> Place, connect, start. The first two waves teach the controls and the first bottleneck.

**Easy** · Foundations · existing · difficulty 0/18

| Budget | Waves | Latency goal | Money in total | Reference run spends |
|---|---|---|---|---|
| $100 | 2 | 600 ms | $150 | $75 |

## Story

A small site needs its first real server. The Architect stays next to you and explains one move at a time.

## Goals

**What the player learns**

- A request walks from the client to a server to a database. If one link is missing, nothing works.
- When one server is full, a load balancer with a second server doubles the capacity.
- When the database is full, more servers do not help. A cache does.

**Objectives**

- ★ Pass all 2 waves: no lost request, latency under the goal, all pass rules met.
- ★★ Do it for $105 or less.
- ★★★ Finish without selling a component.

## Target architecture

```mermaid
flowchart LR
  C[Clients] --> LB[Nginx] --> A[Python ×2]
  A --> M[(Memcached)]
  A --> D[(SQLite)]
```

- **Find the bottleneck first.** Each step of growth removes one bottleneck and reveals the next: single box, then separate database, then load balancer, then cache. ([System Design Primer — Design a system that scales to millions of users on AWS](https://github.com/donnemartin/system-design-primer/blob/master/solutions/system_design/scaling_aws/README.md))
- **Keep servers stateless.** Any server can answer any request only if nothing important lives inside one of them. ([The Twelve-Factor App](https://12factor.net/))

## Catalog

| Tool | Cost | Numbers | Role | |
|---|---|---|---|---|
| Nginx | $10 | 170 req/s · +4 ms · bots −40% | Cheap reverse proxy and balancer with a weaker bot filter. |  |
| Python (FastAPI) | $20 | 20 req/s · 60 ms | Cheapest server, slowest base time. |  |
| Node.js | $30 | 30 req/s · 55 ms · GC | Common and cheap; garbage collection can slow it. |  |
| Memcached | $15 | 900 ops/s · hit −10 pts | Cheap plain key-value cache. |  |
| Redis | $25 | 600 ops/s | Shared in-memory store: cache, sessions, counters. |  |
| SQLite | $10 | 36 reads/s · 24 writes/s | One file. Great start, no copies. |  |
| MySQL | $40 | 50 reads/s · 30 writes/s | Mid-price relational database. |  |

## Waves

| # | Name | Requests | Peak/s | Reads | Reward | Event | Effect | Answer |
|---|---|---|---|---|---|---|---|---|
| 1 | First try | 150 | 15 | 90% | $50 | `campaign` Campaign links | write share +10 points | a database that takes writes; a cache does not help |
| 2 | A small crowd | 340 | 34 | 90% | – | `coldCache` Cold cache | cache hit rate −25 points | spare database capacity, or the warm-up card |

## Load model

What each part has to carry, per second. Symbols are explained in the [README](../README.md#how-the-numbers-work).

| Part | Load |
|---|---|
| Application servers | `P` |
| Database | reads `P·r·(1-hit)`, writes `P·w` |
| Memcached | `P·r` |
| Redis | `P·r` |
| Nginx | `RAW` |

## Reference run

One way to win, bought wave by wave. No cards and no question rewards are counted.

| Wave | Buy | Spent / available | Fullest part | Latency | Why |
|---|---|---|---|---|---|
| 1 | Python (FastAPI) + SQLite | $30 / $100 | Servers 75% | 220 ms | One server and one small database carry 15 req/s. |
| 2 | Nginx + Python (FastAPI) + Memcached | $75 / $150 | Servers 85% | 356 ms | 34 req/s needs two servers. The cache is cold, so it helps less than usual, but still enough. |

**Builds that lose**

- **Servers only** (Nginx + 3× Python (FastAPI) + SQLite): fails in wave 2. Every read still reaches SQLite, and it runs at its limit.

## Questions

### Entry question

> An easy one to warm up: a small site gets 34 requests per second.  
> You have $100, 2 waves, and a 600 ms limit.  
> One Python server carries 20 per second. What do you do?

| Answer | Good | Reply |
|---|---|---|
| One Python server is enough |  | It is not: 34 arrive, 20 are handled, the rest are dropped. |
| Two servers behind a load balancer | ✔ | Right. Each takes half, and together they carry 40. Let us build it. |
| A bigger database |  | The database grows, but requests still wait at the single server in front of it. |

### Checkpoint after wave 1

> Say the forecast for the next wave is red. Where do you look first?

| Answer | Good | Reply |
|---|---|---|
| At the part with the highest load | ✔ | Yes. The fullest part decides how many requests get through. |
| At the part I bought last |  | It may be fine. Trust the numbers, not your memory. |
| At the cheapest part |  | Price says nothing about pressure. Look at the load bars. |

## Ending

- **Won:** Your first system stands. I sent the note back to the client with a small tick on it.
- **Lost:** Falling over is allowed here. Read the red text and follow the path from end to end.

## Build notes

Playable: the shop is limited to the seven tools above, so a new player does not see 15 choices on the first screen. The steps in `tutorial.ts` stay the same. Still open: the star objectives.

Mechanics: M1 Per-level catalog, M11 Checkpoint questions. See the [catalog](../catalog.md#mechanics).

## Sources

| Source | Part | Used for | Status |
|---|---|---|---|
| [System Design Primer — Design a system that scales to millions of users on AWS](https://github.com/donnemartin/system-design-primer/blob/master/solutions/system_design/scaling_aws/README.md) (`primer-scaling-aws`) | Step 4: Scale the design | the order in which parts are added as users grow | read |
| [The Twelve-Factor App](https://12factor.net/) (`twelve-factor`) | VI. Processes | stateless servers | read |
| [System Design Interview – An Insider's Guide (Volume 1)](https://bytebytego.com/) (`system-design-interview-v1`) | Scale From Zero To Millions Of Users | chapter reference only | chapter title only |

Costs, capacities and event effects are game assumptions. They do not come from the sources.

[All levels](../README.md) · [Personal Blog →](01-blog.md)
