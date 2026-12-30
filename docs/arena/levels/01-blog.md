---
id: blog
number: 1
title: "Personal Blog"
titleTr: "Kişisel Blog"
tier: easy
stars: 1
track: foundations
status: existing
difficulty: {concepts: 1, paths: 0, correctness: 1, failure: 0, latency: 0, budget: 0, score: 2}
budget: 100
latencyGoalMs: 600
cacheHit: 0.75
edgeShare: 0.5
drainSeconds: 0
catalog:
  new: [varnish]
  known: [nginx, python, node, memcached, redis, sqlite, mysql, kafka]
  decoys: [kafka]
waves:
  - {requests: 80, seconds: 10, readShare: 0.92, spike: 1, reward: 30, event: campaign, label: "Opening post"}
  - {requests: 160, seconds: 10, readShare: 0.92, spike: 1.05, reward: 40, event: coldCache, label: "New theme"}
  - {requests: 260, seconds: 10, readShare: 0.9, spike: 1.1, reward: 50, event: hotKey, label: "Popular post"}
  - {requests: 360, seconds: 10, readShare: 0.9, spike: 1.15, reward: 0, event: bots, label: "Search crawlers"}
referenceRun:
  - {python: 1, sqlite: 1}
  - {memcached: 1}
  - {varnish: 1}
  - {nginx: 1, python: 1}
mechanics: [M1, M11]
sources: [azure-pattern-cache-aside, system-design-primer, facebook-memcache-2013, system-design-interview-v1]
---

# 1. Personal Blog

> Many readers, few posts. Learn why reading the same thing twice should be free.

**Easy · ★** · Foundations · existing level, redesigned · difficulty 2/18

| Budget | Waves | Latency goal | Money in total | Reference run spends |
|---|---|---|---|---|
| $100 | 4 | 600 ms | $220 | $95 |

## Story

A writer got discovered. Nine of ten visits open the same few posts, and each visit asks the database again.

## Goals

**What the player learns**

- Cache-aside: look in the cache, on a miss read the database, then fill the cache.
- A page cache in front answers whole pages. The server does not even wake up.
- A cache only helps reads. Writes always reach the database.

**Objectives**

- ★ Pass all 4 waves: no lost request, latency under the goal, all pass rules met.
- ★★ Do it for $145 or less.
- ★★★ Never let the database go above 70% load.

## Target architecture

```mermaid
flowchart LR
  C[Readers] --> V[Varnish: finished pages] --> LB[Nginx] --> A[Python servers]
  A -->|1. look here first| M[(Memcached)]
  A -->|2. only on a miss| D[(SQLite)]
```

- **Cache-aside.** The app checks the cache, reads the store on a miss and writes the result back to the cache. ([Cache-Aside pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside))
- **Two places to cache.** A reverse proxy such as Varnish can answer whole pages, and an application cache keeps the result of a query. ([The System Design Primer](https://github.com/donnemartin/system-design-primer))
- **Write first, then invalidate.** Update the database before deleting the cached copy. The other order lets a reader put the old post back. ([Cache-Aside pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside))

## Catalog

| Tool | Cost | Numbers | Role | |
|---|---|---|---|---|
| Varnish | $20 | 400 req/s · +3 ms · 50% of reads | HTTP cache in your own network: whole responses are answered before they reach a server. | **new** |
| Nginx | $10 | 170 req/s · +4 ms · bots −40% | Cheap reverse proxy and balancer with a weaker bot filter. |  |
| Python (FastAPI) | $20 | 20 req/s · 60 ms | Cheapest server, slowest base time. |  |
| Node.js | $30 | 30 req/s · 55 ms · GC | Common and cheap; garbage collection can slow it. |  |
| Memcached | $15 | 900 ops/s · hit −10 pts | Cheap plain key-value cache. |  |
| Redis | $25 | 600 ops/s | Shared in-memory store: cache, sessions, counters. |  |
| SQLite | $10 | 36 reads/s · 24 writes/s | One file. Great start, no copies. |  |
| MySQL | $40 | 50 reads/s · 30 writes/s | Mid-price relational database. |  |

**Traps.** They are in the shop, they look useful, and they do not solve this level:

- **Apache Kafka** ($35, 400 msg/s · halves DB writes): It sounds like it makes any system faster. It only queues writes, and a blog has almost none.

## Waves

| # | Name | Requests | Peak/s | Reads | Reward | Event | Effect | Answer |
|---|---|---|---|---|---|---|---|---|
| 1 | Opening post | 80 | 8 | 92% | $30 | `campaign` Campaign links | write share +10 points | a database that takes writes; a cache does not help |
| 2 | New theme | 160 | 17 | 92% | $40 | `coldCache` Cold cache | cache hit rate −25 points | spare database capacity, or the warm-up card |
| 3 | Popular post | 260 | 29 | 90% | $50 | `hotKey` Hot key | hit rate +15 points with a cache; without one the database loses 15% of its reads | connect all servers to the cache |
| 4 | Search crawlers | 360 | 41 | 90% | – | `bots` Bot scan | +35% traffic from bots | a filter at the entrance: CDN 80%, HAProxy 70%, Envoy 50%, Nginx 40% |

## Load model

What each part has to carry, per second. Symbols are explained in the [README](../README.md#how-the-numbers-work).

| Symbol | Value |
|---|---|
| `pv` | `(.25 if event="coldCache" else .5) if n(varnish) else 0` |

| Part | Load |
|---|---|
| Application servers | `U·(1-r·pv)+B` |
| Database | reads `r·(U·(1-pv)+B)·(1-hit)`, writes `P·w` |
| Memcached | `r·(U·(1-pv)+B)` |
| Redis | `r·(U·(1-pv)+B)` |
| Nginx | `RAW` |
| Varnish | `RAW` |

Varnish keeps finished pages for visitors who are not logged in: half of the reads (`pv`), a quarter while the cache is cold. Bots get nothing from it and go on to the next part.

## Reference run

One way to win, bought wave by wave. No cards and no question rewards are counted.

| Wave | Buy | Spent / available | Fullest part | Latency | Why |
|---|---|---|---|---|---|
| 1 | Python (FastAPI) + SQLite | $30 / $100 | Servers 40% | 100 ms | Smallest system that works. |
| 2 | Memcached | $45 / $130 | Servers 84% | 305 ms | Buy the cache before the crowd. Even cold, it removes part of the reads. |
| 3 | Varnish | $65 / $170 | Servers 79% | 129 ms | Half of the readers get a finished page. One server is still enough. |
| 4 | Nginx + Python (FastAPI) | $95 / $220 | Servers 79% | 156 ms | Now the single server is full. Nginx splits the work and stops some of the crawlers. |

**Builds that lose**

- **Servers only, no cache** (Nginx + 3× Python (FastAPI) + SQLite): fails in wave 3. All reads for the popular post hit one SQLite file.
- **Kafka instead of a cache** (Nginx + 2× Python (FastAPI) + SQLite + Apache Kafka): fails in wave 4. Kafka helps with writes. This load is reads.

## Questions

### Entry question

> A blog went viral: 41 requests per second at the peak, nine of ten are reads.  
> You have $100, 4 waves, and a 600 ms limit.  
> Everyone opens the same few posts. How do you protect the database?

| Answer | Good | Reply |
|---|---|---|
| I only add servers |  | More servers, same database. The queue just moves one step back. |
| I put Kafka in between |  | Kafka lines up writes. The load here is reads, so it changes nothing. |
| I cache what is read often | ✔ | Yes. Most reads never reach the database. Little money, a lot of air. |

### Checkpoint after wave 2

> The writer fixed a typo, but readers still see the old post. What went wrong in the save step?

| Answer | Good | Reply |
|---|---|---|
| There were too few servers |  | Ten servers would show the same old copy. |
| The database was too slow |  | It was fast. The old text came from the cache. |
| The cached copy was not deleted | ✔ | Right. Save to the database first, then delete the cached copy. |

### Debrief

> If the cache is so good, why keep posts in the database at all?

| Answer | Good | Reply |
|---|---|---|
| Because the cache may lose data at any time | ✔ | Exactly. A cache is a copy. The database is the truth. |
| Because the cache is slower |  | It is much faster. Speed is not the reason. |
| Because caches cannot store text |  | They can store almost anything. They just do not promise to keep it. |

## Cards

Level cards, offered next to the general ones:

- **Cache warm-up**: fills the cache before the next wave; a cold start has no effect.
- **Longer cache life**: +10 points hit rate, but edits show up later.

## Ending

- **Won:** The writer is happy and the comments are open. I advised against reading them.
- **Lost:** The blog went quiet, but the posts are safe. Look at which part was full and try again.

## Build notes

Playable: shop, Varnish and the checkpoint question are in the game (`src/lib/game/scenario.ts`, `story.ts`). Still open: the debrief, the card "Longer cache life" and the star objectives. Varnish is the first part behind the clients, like the CDN.

Mechanics: M1 Per-level catalog, M11 Checkpoint questions. See the [catalog](../catalog.md#mechanics).

Related in this repo: [`designs/web-scale-out`](../../../catalog/system-design/designs/web-scale-out.yaml).

## Sources

| Source | Part | Used for | Status |
|---|---|---|---|
| [Cache-Aside pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside) (`azure-pattern-cache-aside`) | Solution / Issues and considerations | the read path, and the order "store first, then invalidate" | read |
| [The System Design Primer](https://github.com/donnemartin/system-design-primer) (`system-design-primer`) | Cache | cache-aside among other cache strategies | read |
| [Scaling Memcache at Facebook (NSDI '13)](https://www.usenix.org/conference/nsdi13/technical-sessions/presentation/nishtala) (`facebook-memcache-2013`) | Abstract | memcached as a building block; it may drop data without notice | abstract only |
| [System Design Interview – An Insider's Guide (Volume 1)](https://bytebytego.com/) (`system-design-interview-v1`) | Scale From Zero To Millions Of Users | chapter reference only | chapter title only |

Costs, capacities and event effects are game assumptions. They do not come from the sources.

[← Tutorial: First System](00-tutorial.md) · [All levels](../README.md) · [Weather API →](02-weather-api.md)
