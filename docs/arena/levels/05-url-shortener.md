---
id: url-shortener
number: 5
title: "URL Shortener"
titleTr: "URL Kısaltıcı"
tier: easy
stars: 5
track: foundations
status: existing
difficulty: {concepts: 1, paths: 1, correctness: 2, failure: 1, latency: 0, budget: 1, score: 6}
budget: 140
latencyGoalMs: 500
cacheHit: 0.65
edgeShare: 0.5
drainSeconds: 0
catalog:
  new: [kgs]
  known: [haproxy, nginx, node, go, redis, memcached, mysql, cassandra, java, replica]
  decoys: [java, replica]
waves:
  - {requests: 100, seconds: 10, readShare: 0.8, spike: 1, reward: 30, event: campaign, label: "First visitors"}
  - {requests: 220, seconds: 10, readShare: 0.7, spike: 1.05, reward: 40, event: bots, label: "Link sharing"}
  - {requests: 400, seconds: 10, readShare: 0.8, spike: 1.1, reward: 50, event: coldCache, label: "Social media wave"}
  - {requests: 650, seconds: 10, readShare: 0.7, spike: 1.2, reward: 60, event: serverCrash, label: "Bulk creation"}
  - {requests: 900, seconds: 10, readShare: 0.85, spike: 1.25, reward: 0, event: hotKey, label: "Viral peak"}
referenceRun:
  - {node: 1, cassandra: 1}
  - {haproxy: 1, redis: 1}
  - {node: 1}
  - {node: 2, kgs: 1}
  - {node: 1}
mechanics: [M1, M2, M11]
sources: [primer-pastebin, bytebytego-sdi-course, system-design-primer]
---

# 5. URL Shortener

> Short codes must never collide, and the redirect must be quick even when a server dies.

**Easy · ★★★★★** · Foundations · existing level, redesigned · difficulty 6/18

| Budget | Waves | Latency goal | Money in total | Reference run spends |
|---|---|---|---|---|
| $140 | 5 | 500 ms | $320 | $280 |

## Story

A marketing team found your link shortener. They create links in bulk, and then one link goes viral.

## Goals

**What the player learns**

- Split the read path (redirect) from the write path (shorten); each grows on its own.
- Keys made in advance need no collision check during the write.
- Two or more servers behind a balancer survive the loss of one.

**Objectives**

- ★ Pass all 5 waves: no lost request, latency under the goal, all pass rules met.
- ★★ Do it for $280 or less.
- ★★★ Use the key generation service from wave 2 on.

## Target architecture

```mermaid
flowchart LR
  C[Users] --> LB[HAProxy] --> A[Servers]
  A -->|redirect| R[(Redis: code → URL)]
  R -.->|miss| D[(Cassandra)]
  A -->|shorten| K[Key generator]
  A --> D
```

- **Read and write paths.** The reference solution uses separate read and write APIs. ([System Design Primer — Design Pastebin.com (or Bit.ly)](https://github.com/donnemartin/system-design-primer/blob/master/solutions/system_design/pastebin/README.md))
- **Keys: hash or pool?** The primer hashes and checks the database for duplicates. A pool of ready keys removes that check, but the pool must not be a single point of failure. (Our own reasoning, no source.)
- **301 or 302.** A permanent redirect is cached by browsers and saves load. A temporary one lets you count each click. (Our own reasoning, no source.)

## Catalog

| Tool | Cost | Numbers | Role | |
|---|---|---|---|---|
| Key generation service | $15 | 200 keys/s | Makes short codes ahead of time, so a write no longer checks for collisions. | **new** |
| HAProxy | $15 | 250 req/s · +6 ms · bots −70% | Spreads requests over servers and stops sending to the ones that fail health checks. |  |
| Nginx | $10 | 170 req/s · +4 ms · bots −40% | Cheap reverse proxy and balancer with a weaker bot filter. |  |
| Node.js | $30 | 30 req/s · 55 ms · GC | Common and cheap; garbage collection can slow it. |  |
| Go | $45 | 45 req/s · 35 ms | Low base time, no GC penalty in this game. |  |
| Redis | $25 | 600 ops/s | Shared in-memory store: cache, sessions, counters. |  |
| Memcached | $15 | 900 ops/s · hit −10 pts | Cheap plain key-value cache. |  |
| MySQL | $40 | 50 reads/s · 30 writes/s | Mid-price relational database. |  |
| Apache Cassandra | $75 | 40 reads/s · 110 writes/s | Wide-column store built for heavy writes. No multi-row transactions. | first time |

**Traps.** They are in the shop, they look useful, and they do not solve this level:

- **Java (Spring Boot)** ($60, 65 req/s · 45 ms · GC): One big server carries 65 per second. When it crashes, nothing is left.
- **Read replica** ($45, +90% reads · 0 writes): Redirects already come from the cache. Bulk creation is a write problem.

## Waves

| # | Name | Requests | Peak/s | Reads | Reward | Event | Effect | Answer |
|---|---|---|---|---|---|---|---|---|
| 1 | First visitors | 100 | 10 | 80% | $30 | `campaign` Campaign links | write share +10 points | a database that takes writes; a cache does not help |
| 2 | Link sharing | 220 | 23 | 70% | $40 | `bots` Bot scan | +35% traffic from bots | a filter at the entrance: CDN 80%, HAProxy 70%, Envoy 50%, Nginx 40% |
| 3 | Social media wave | 400 | 44 | 80% | $50 | `coldCache` Cold cache | cache hit rate −25 points | spare database capacity, or the warm-up card |
| 4 | Bulk creation | 650 | 78 | 70% | $60 | `serverCrash` Server crash | the first application server is down | one more server than the load needs |
| 5 | Viral peak | 900 | 113 | 85% | – | `hotKey` Hot key | hit rate +15 points with a cache; without one the database loses 15% of its reads | connect all servers to the cache |

## Load model

What each part has to carry, per second. Symbols are explained in the [README](../README.md#how-the-numbers-work).

| Symbol | Value |
|---|---|
| `chk` | `0 if n(kgs) else 1` |

| Part | Load |
|---|---|
| Application servers | `P` |
| Database | reads `P·r·(1-hit)+P·w·chk`, writes `P·w` |
| Redis | `P·r` |
| Memcached | `P·r` |
| HAProxy | `RAW` |
| Nginx | `RAW` |
| Key generation service | `P·w` |

Without the key generator each new link costs one extra read to check for a collision (`chk`).

## Reference run

One way to win, bought wave by wave. No cards and no question rewards are counted.

| Wave | Buy | Spent / available | Fullest part | Latency | Why |
|---|---|---|---|---|---|
| 1 | Node.js + Apache Cassandra | $105 / $140 | Servers 33% | 83 ms | Pick the database that can take writes. Replacing it later costs half its price. |
| 2 | HAProxy + Redis | $145 / $170 | Servers 85% | 298 ms | HAProxy cuts 70% of the bots, Redis answers the redirects. |
| 3 | Node.js | $175 / $210 | Apache Cassandra 83% | 237 ms | Cold cache: two servers and a patient database. |
| 4 | 2× Node.js + Key generation service | $250 / $260 | Servers 87% | 348 ms | Four servers, so three remain after the crash. Ready-made keys save 23 reads per second. |
| 5 | Node.js | $280 / $320 | Servers 75% | 196 ms | The viral link is one key in Redis. |

**Builds that lose**

- **One big Java server** (HAProxy + Java (Spring Boot) + Redis + Apache Cassandra): fails in wave 4. The only server crashes. All requests are lost.
- **MySQL keeps up?** (HAProxy + 4× Node.js + Redis + MySQL): fails in wave 4. Bulk creation needs 23 writes and 23 collision checks per second.

## Questions

### Entry question

> The link service went viral: 113 requests per second. One server will crash on the way.  
> You have $140, 5 waves, and a 500 ms limit.  
> A Node.js server carries 30. How do you grow?

| Answer | Good | Reply |
|---|---|---|
| I buy the biggest single server |  | Even Java carries 65. And when it crashes, nothing is left. |
| Several servers behind a load balancer | ✔ | Yes. One falls, the others continue. Need more? Add one. |
| I double the database |  | Requests get stuck at the server before they reach it. |

### Checkpoint after wave 3

> Marketing creates links in bulk. How do you avoid two links with the same code?

| Answer | Good | Reply |
|---|---|---|
| Take a ready key from a pool | ✔ | Good. The key generation service sets the code aside in advance, so nobody asks the database whether it is free. |
| Let only one server create links |  | It works until that server is the one that crashes. |
| Pick a random code and hope |  | Hope is not a constraint. You need at least a check. |

### Debrief

> The client wants to count every click. Which redirect do you send?

| Answer | Good | Reply |
|---|---|---|
| 301, permanent |  | The browser remembers it and stops asking you. The counter stops too. |
| No redirect, show the long URL |  | That is a very honest link shortener. Nobody will use it. |
| 302, temporary | ✔ | Right. Each click comes back to you. The price is more traffic. |

## Cards

Level cards, offered next to the general ones:

- **Reserved key block**: servers keep 100 keys in memory. A new link does not wait for the key generator, and the generator gets one percent of its load. Offered once the key generator is on the board. Nobody notices the 1 ms, so the card also gives $20.

## Ending

- **Won:** The link went viral and the system did not blink. Marketing will take the credit.
- **Lost:** The service could not carry this wave. Look again at what its topic was.

## Build notes

Numbers in `src/lib/game/levels/data/url-shortener.ts`, texts in `src/lib/game/levels/url-shortener.ts`, English in `src/i18n/en/levels/url-shortener.json`, tests in `tests/arena/url-shortener.test.ts`.

The current engine covers it except for `kgs`, a small service that only the write class passes through. It decides wave 4: without it Cassandra is at 128%, with it at 69%.

Changed when the level was built:

- **Peak of wave 5.** 900 / 10 × 1.25 = 112.5. The game shows 113, so the design says 113 too.
- **Cards.** *HAProxy keep-alive* had the numbers of the general card *Keep-alive connections*. That card saved nobody a dollar and left the game, so this one is gone too. *Reserved key block* promised that the key generator may be down for one wave, but nothing in this level takes it down. Now it saves the wait for a key: about 1 ms and most of the load on the generator. That changes nothing a player can feel, so it gives $20 as well.
- **Third star.** The key generator must be connected in waves 2 to 5. Bought in wave 2 instead of wave 4 it fits the budget ($160 of $170) and the total stays $280.
- **Connections.** The key generator works only when a server is connected to it, and the servers must link to the database themselves, because they read the links (`worksWith`).
- **Ending.** *Links led nowhere* was not true when a wave is lost because of its latency.

Mechanics: M1 Per-level catalog, M2 Traffic classes, M11 Checkpoint questions. See the [catalog](../catalog.md#mechanics).

Related in this repo: [`designs/url-shortener`](../../../catalog/system-design/designs/url-shortener.yaml), [`designs/unique-id-generator`](../../../catalog/system-design/designs/unique-id-generator.yaml).

## Sources

| Source | Part | Used for | Status |
|---|---|---|---|
| [System Design Primer — Design Pastebin.com (or Bit.ly)](https://github.com/donnemartin/system-design-primer/blob/master/solutions/system_design/pastebin/README.md) (`primer-pastebin`) | Design Pastebin.com (or Bit.ly) | read / write API, 7-character base-62 code, duplicate check | read |
| [System Design Interview (ByteByteGo online course)](https://bytebytego.com/courses/system-design-interview) (`bytebytego-sdi-course`) | Design A URL Shortener | chapter reference only: redirects and key generation | chapter title only |
| [The System Design Primer](https://github.com/donnemartin/system-design-primer) (`system-design-primer`) | Load balancer | horizontal scaling and failover | read |

Costs, capacities and event effects are game assumptions. They do not come from the sources.

[← Office Portal](04-office-portal.md) · [All levels](../README.md) · [Public API →](06-public-api.md)
