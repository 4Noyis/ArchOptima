---
id: weather-api
number: 2
title: "Weather API"
titleTr: "Hava Durumu API'si"
tier: easy
stars: 2
track: foundations
status: existing
difficulty: {concepts: 0, paths: 0, correctness: 1, failure: 0, latency: 1, budget: 0, score: 2}
budget: 110
latencyGoalMs: 400
cacheHit: 0.8
edgeShare: 0.9
drainSeconds: 0
catalog:
  new: []
  known: [cdn, varnish, nginx, node, go, redis, sqlite, mysql, replica]
  decoys: [replica]
waves:
  - {requests: 150, seconds: 10, readShare: 0.95, spike: 1, reward: 30, event: regionLag, label: "Morning commute"}
  - {requests: 300, seconds: 10, readShare: 0.95, spike: 1.1, reward: 40, event: coldCache, label: "Model update"}
  - {requests: 500, seconds: 10, readShare: 0.96, spike: 1.15, reward: 50, event: noisyNeighbor, label: "Storm warning"}
  - {requests: 700, seconds: 10, readShare: 0.96, spike: 1.25, reward: 60, event: bots, label: "Scraper apps"}
  - {requests: 820, seconds: 10, readShare: 0.97, spike: 1.25, reward: 0, event: hotKey, label: "Hurricane tracker"}
referenceRun:
  - {go: 1, sqlite: 1}
  - {cdn: 1}
  - {redis: 1}
  - {}
  - {}
mechanics: [M1, M9, M11]
sources: [system-design-primer, cloudflare-what-is-cdn, azure-pattern-cache-aside, fielding-rest, primer-scaling-aws]
---

# 2. Weather API

> Everybody asks the same question. Answer it before it reaches you.

**Easy · ★★** · Foundations · existing level, redesigned · difficulty 2/18

| Budget | Waves | Latency goal | Money in total | Reference run spends |
|---|---|---|---|---|
| $110 | 5 | 400 ms | $290 | $130 |

## Story

A storm is coming. Thousands of phones ask for the same ten cities. The forecast itself changes once a minute.

## Goals

**What the player learns**

- A public answer that is the same for everyone can be cached outside your servers.
- Time to live (TTL) is a trade: longer means fewer requests, shorter means fresher data.
- The cheapest request is the one your servers never see.

**Objectives**

- ★ Pass all 5 waves: no lost request, latency under the goal, all pass rules met.
- ★★ Do it for $130 or less.
- ★★★ Finish with only one application server. A server without a connection does not count.

## Target architecture

```mermaid
flowchart LR
  C[Phones] --> E[CDN edge]
  E -->|28% not cached| A[Go server]
  A --> R[(Redis)]
  A --> D[(SQLite)]
```

- **Cache at the edge.** A CDN answers from a place close to the user, and your own servers never see those requests. ([The System Design Primer](https://github.com/donnemartin/system-design-primer))
- **Match TTL to how often data changes.** A TTL that is too short reloads for nothing; one that is too long serves stale data. ([Cache-Aside pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside))
- **Cacheable GET.** Caching is one of the REST constraints: a response must say whether it may be reused. ([Architectural Styles and the Design of Network-based Software Architectures – Chapter 5: REST](https://ics.uci.edu/~fielding/pubs/dissertation/rest_arch_style.htm))

## Catalog

| Tool | Cost | Numbers | Role | |
|---|---|---|---|---|
| Cloudflare CDN | $50 | 5000 req/s · +2 ms · bots −80% | Answers public, cacheable reads close to the user. Does nothing for writes or personal pages. | first time |
| Varnish | $20 | 400 req/s · +3 ms · 50% of reads | HTTP cache in your own network: whole responses are answered before they reach a server. |  |
| Nginx | $10 | 170 req/s · +4 ms · bots −40% | Cheap reverse proxy and balancer with a weaker bot filter. |  |
| Node.js | $30 | 30 req/s · 55 ms · GC | Common and cheap; garbage collection can slow it. |  |
| Go | $45 | 45 req/s · 35 ms | Low base time, no GC penalty in this game. | first time |
| Redis | $25 | 600 ops/s | Shared in-memory store: cache, sessions, counters. |  |
| SQLite | $10 | 36 reads/s · 24 writes/s | One file. Great start, no copies. |  |
| MySQL | $40 | 50 reads/s · 30 writes/s | Mid-price relational database. |  |

**Traps.** They are in the shop, they look useful, and they do not solve this level:

- **Read replica** ($45, +90% reads · 0 writes): More read capacity sounds right, but the same answer would still be computed again and again.

## Waves

| # | Name | Requests | Peak/s | Reads | Reward | Event | Effect | Answer |
|---|---|---|---|---|---|---|---|---|
| 1 | Morning commute | 150 | 15 | 95% | $30 | `regionLag` Far away users | +60 ms for every request that a CDN does not answer | short queues; a CDN in front |
| 2 | Model update | 300 | 33 | 95% | $40 | `coldCache` Cold cache | cache hit rate −25 points | spare database capacity, or the warm-up card |
| 3 | Storm warning | 500 | 58 | 96% | $50 | `noisyNeighbor` Noisy neighbour | application servers lose 15% capacity | one more server |
| 4 | Scraper apps | 700 | 88 | 96% | $60 | `bots` Bot scan | +35% traffic from bots | a filter at the entrance: CDN 80%, HAProxy 70%, Envoy 50%, Nginx 40% |
| 5 | Hurricane tracker | 820 | 103 | 97% | – | `hotKey` Hot key | hit rate +15 points with a cache; without one the database loses 15% of its reads | connect all servers to the cache |

## Load model

What each part has to carry, per second. Symbols are explained in the [README](../README.md#how-the-numbers-work).

| Symbol | Value |
|---|---|
| `fr` | `edge if n(cdn) else (.5 if n(varnish) else 0)` |
| `R` | `(U·(1-fr)+B)·r` |
| `W` | `(U+B)·w` |

| Part | Load |
|---|---|
| Application servers | `R+W` |
| Database | reads `R·(1-hit)`, writes `W` |
| Redis | `R` |
| Cloudflare CDN | `RAW` |
| Nginx | `RAW` |
| Varnish | `RAW` |

The CDN answers `edgeShare × cacheHit` of the reads (72%) and stops 80% of the bots. It answers no writes: they all reach the database. Varnish is cheaper and answers half of the reads, but it stands in your own data center: no bot filter, and no shorter way for the user.

**Pass rules.** Besides capacity and latency the wave needs:

- Wave 3: the storm warning must not be an hour old. (`not n(cdn) or dial != "1h"`)
- Wave 4: the path of the storm must not be an hour old. (`not n(cdn) or dial != "1h"`)
- Wave 5: the hurricane must be where the map shows it. (`not n(cdn) or dial != "1h"`)

## Dial

**Time to live on the CDN.** One setting, three choices. It costs nothing.

- **10 seconds**: fresh, but the edge answers only 40% of cacheable reads.
- ✔ **60 seconds**: edge answers 90% of cacheable reads; data is at most one update old.
- **1 hour**: almost no origin traffic, but the news arrives an hour late: waves 3, 4 and 5 are lost.

## Reference run

One way to win, bought wave by wave. No cards and no question rewards are counted.

| Wave | Buy | Spent / available | Fullest part | Latency | Why |
|---|---|---|---|---|---|
| 1 | Go + SQLite | $55 / $110 | SQLite 43% | 132 ms | 15 req/s and an extra 60 ms of distance. One fast server is enough. |
| 2 | Cloudflare CDN | $105 / $140 | SQLite 31% | 20 ms | Buy the CDN now. From here on 7 of 10 requests stop at the edge. |
| 3 | Redis | $130 / $180 | Servers 46% | 21 ms | Protects SQLite from what the edge misses. |
| 4 | nothing | $130 / $230 | Servers 74% | 40 ms | The CDN also cuts 80% of the scrapers. Keep the money. |
| 5 | nothing | $130 / $290 | Servers 69% | 33 ms | 103 req/s outside, about 31 inside. One server is still enough. |

**Builds that lose**

- **Two Go servers, no edge** (Nginx + 2× Go + SQLite + Redis): fails in wave 4. 88 users plus scrapers per second reach two servers.
- **Bigger database** (Go + MySQL + Read replica): fails in wave 3. The database is bored. The server in front of it is full.

## Questions

### Entry question

> Storm day: the weather service gets 103 requests per second, almost all of them reads.  
> You have $110, 5 waves, and a 400 ms limit.  
> Thousands of people ask about the same city. Where does the answer come from?

| Answer | Good | Reply |
|---|---|---|
| From four servers |  | They would work hard to say the same sentence again and again. |
| From the edge, close to the user | ✔ | Right. The CDN answers most reads at the door. |
| From the database, every time |  | You compute the same answer a thousand times. |

### Checkpoint after wave 2

> The forecast changes every 60 seconds. Which TTL do you set?

| Answer | Good | Reply |
|---|---|---|
| About one minute | ✔ | Good. Never older than one update, and still very few origin requests. |
| One hour |  | Then the storm warning reaches people after the storm. |
| No caching, to be safe |  | Safe data, dead server. Wave 3 has 58 requests per second. |

### Debrief

> Which of these must NOT be cached on a shared edge?

| Answer | Good | Reply |
|---|---|---|
| The city list |  | It almost never changes. Cache it. |
| The forecast for Izmir |  | That is the perfect case: public and the same for everyone. |
| The saved home address of a user | ✔ | Right. Private answers do not belong in a shared cache. |

## Cards

Level cards, offered next to the general ones:

- **Stale while refresh**: the edge may serve an old answer while it loads a new one; cold cache has half the effect.

## Ending

- **Won:** The hurricane passed and the service stayed up. I am still not taking an umbrella.
- **Lost:** The service got caught in the storm. Did your server prepare the same answer again and again, or did the stored answer get old? The cure depends on it.

## Build notes

Built as the pilot of the level contract: numbers in `src/lib/game/levels/data/weather-api.ts`, texts in `src/lib/game/levels/weather-api.ts`, English in `src/i18n/en/levels/weather-api.json`, tests in `tests/arena/weather-api.test.ts`.

- **Edge share.** `edgeShare` is 0.9 because the answer is public. It is the share of cacheable reads that the edge answers at 60 seconds; the dial scales it.
- **Dial.** 10 seconds = 40%, 60 seconds = 90%, 1 hour = 100% of the cacheable reads. The level starts at 10 seconds, and that is not enough: in wave 3 one Go server gets 57.5 × (1 − 0.96 × 0.8 × 0.4) = 39.8 requests per second and can carry 38.3 (noisy neighbour). At 60 seconds it gets 17.8. The reference run is played at 60 seconds.
- **Pass rules.** Waves 3, 4 and 5 are lost with the 1 hour setting while a CDN is on the board. The kind of damage is `late`. The rule of wave 3 alone was not enough: a CDN bought in wave 4 could keep the wrong setting, and that plan was $5 cheaper than the right one ($125 and $130).
- **Second star.** The limit is the price of the reference run, as in every level. The reference run has one server, so it wins all three stars.
- **Peaks.** 57.5 and 102.5 requests per second are written as 58 and 103, in the texts and on the screen (`wholeRate`).
- **Card.** *Stale while refresh* halves what the edge misses (40% becomes 70%, 90% becomes 95%) and gives back half of the 25 points that a cold cache takes from Redis. It needs a CDN on the board.

Mechanics: M1 Per-level catalog, M9 Dial, M11 Checkpoint questions. See the [catalog](../catalog.md#mechanics).

## Sources

| Source | Part | Used for | Status |
|---|---|---|---|
| [The System Design Primer](https://github.com/donnemartin/system-design-primer) (`system-design-primer`) | Content delivery network | why the edge lowers latency and origin load | read |
| [What is a CDN?](https://www.cloudflare.com/learning/cdn/what-is-a-cdn/) (`cloudflare-what-is-cdn`) | Overview | further reading on CDNs | not readable for us (HTTP 403), further reading |
| [Cache-Aside pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside) (`azure-pattern-cache-aside`) | Issues and considerations: lifetime of cached data | choosing a TTL | read |
| [Architectural Styles and the Design of Network-based Software Architectures – Chapter 5: REST](https://ics.uci.edu/~fielding/pubs/dissertation/rest_arch_style.htm) (`fielding-rest`) | 5.1.4 Cache | cacheable responses | read |
| [System Design Primer — Design a system that scales to millions of users on AWS](https://github.com/donnemartin/system-design-primer/blob/master/solutions/system_design/scaling_aws/README.md) (`primer-scaling-aws`) | Users++ | static and some dynamic content moves to a CDN | read |

Costs, capacities and event effects are game assumptions. They do not come from the sources.

[← Personal Blog](01-blog.md) · [All levels](../README.md) · [Pastebin →](03-pastebin.md)
