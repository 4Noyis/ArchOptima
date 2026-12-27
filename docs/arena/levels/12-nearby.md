---
id: nearby
number: 12
title: "Nearby Rides"
titleTr: "Yakındaki Araçlar"
tier: medium
stars: 6
track: location
status: new
difficulty: {concepts: 1, paths: 2, correctness: 1, failure: 1, latency: 2, budget: 1, score: 8}
budget: 160
latencyGoalMs: 320
cacheHit: 0.6
edgeShare: 0.5
drainSeconds: 0
catalog:
  new: [geo-index]
  known: [envoy, node, go, redis, kafka, mysql, postgres, replica, elasticsearch]
  decoys: [replica, elasticsearch]
waves:
  - {requests: 140, seconds: 10, readShare: 0.6, spike: 1, reward: 30, event: regionLag, label: "Airport morning", up: 0.4}
  - {requests: 340, seconds: 10, readShare: 0.6, spike: 1.1, reward: 40, event: driverSwarm, label: "Rush hour", up: 0.75}
  - {requests: 440, seconds: 10, readShare: 0.6, spike: 1.15, reward: 45, event: noisyNeighbor, label: "Rain", up: 0.4}
  - {requests: 560, seconds: 10, readShare: 0.6, spike: 1.2, reward: 55, event: dbBackup, label: "Friday night", up: 0.45}
  - {requests: 700, seconds: 10, readShare: 0.65, spike: 1.25, reward: 0, event: hotCell, label: "The concert ends", up: 0.35}
referenceRun:
  - {envoy: 1, geo-index: 1, node: 1, postgres: 1}
  - {kafka: 1}
  - {node: 1}
  - {redis: 1}
  - {node: 1}
mechanics: [M1, M2, M9, M11]
sources: [uber-h3-2018, kafka-intro, bytebytego-sdi-course]
---

# 12. Nearby Rides

> Where is the closest car, when all the cars are moving?

**Medium · ★★★★★★** · Location · new level · difficulty 8/18

| Budget | Waves | Latency goal | Money in total | Reference run spends |
|---|---|---|---|---|
| $160 | 5 | 320 ms | $330 | $265 |

## Story

Drivers report their position every few seconds. Riders ask for the closest car. The concert ends at eleven.

## Goals

**What the player learns**

- A normal index cannot answer "near me" well. Group positions into cells and read the cell and its neighbours.
- Position updates are many and short-lived. Send them through a stream, not into the main database.
- Cell size is a trade: large cells hold too many cars, tiny cells mean many lookups.

**Objectives**

- ★ Pass all 5 waves: no lost request, latency under the goal, all pass rules met.
- ★★ Do it for $290 or less.
- ★★★ Keep half of the geo index free in the last wave: 50% load or less.

## Target architecture

```mermaid
flowchart LR
  D[Drivers] -->|position| E[Envoy] --> K>Kafka] --> G[(Geo index)]
  R[Riders] -->|near me| E --> A[Search servers]
  A --> G
  A -->|car details| C[(Redis)] -.-> P[(PostgreSQL)]
```

- **Hexagons.** In a hexagon grid all neighbours are at the same distance. One call returns all cells within k steps, which is close to a circle. ([H3: Uber's Hexagonal Hierarchical Spatial Index](https://www.uber.com/blog/h3/))
- **Levels of detail.** H3 cells are hierarchical; each finer level has one seventh of the area. ([H3: Uber's Hexagonal Hierarchical Spatial Index](https://www.uber.com/blog/h3/))
- **Keep the index in memory.** Positions are small and change often, so they live in memory; the truth about cars and drivers stays in the database. (Our own reasoning, no source.)

## Catalog

| Tool | Cost | Numbers | Role | |
|---|---|---|---|---|
| Geo index (geohash / H3) | $30 | 250 ops/s | Groups locations into cells, so "near me" reads a few cells instead of the whole table. | **new** |
| Envoy | $25 | 300 req/s · +4 ms · bots −50% | Layer-7 proxy that keeps long connections and can split traffic by weight. |  |
| Node.js | $30 | 30 req/s · 55 ms · GC | Common and cheap; garbage collection can slow it. |  |
| Go | $45 | 45 req/s · 35 ms | Low base time, no GC penalty in this game. |  |
| Redis | $25 | 600 ops/s | Shared in-memory store: cache, sessions, counters. |  |
| Apache Kafka | $35 | 400 msg/s · halves DB writes | Durable, partitioned log. Events stay after they are read, so many consumers can use them. |  |
| MySQL | $40 | 50 reads/s · 30 writes/s | Mid-price relational database. |  |
| PostgreSQL | $60 | 65 reads/s · 40 writes/s | Strong relational database with transactions and constraints. |  |

**Traps.** They are in the shop, they look useful, and they do not solve this level:

- **Read replica** ($45, +90% reads · 0 writes): Position updates are writes. A copy only helps the reads.
- **Elasticsearch** ($50, 60 queries/s · 90 docs/s): It can search by distance, but it is made for texts that change seldom. Here every car changes its place all the time.

## Waves

| # | Name | Requests | Peak/s | Reads | Reward | Event | Effect | Answer |
|---|---|---|---|---|---|---|---|---|
| 1 | Airport morning | 140 | 14 | 60% | $30 | `regionLag` Far away users | +60 ms for every request that a CDN does not answer: in this level all of them; share `up` = 40% | short queues; Go servers |
| 2 | Rush hour | 340 | 37 | 60% | $40 | `driverSwarm` Driver swarm | 75% of the requests are position updates; share `up` = 75% | a stream and a geo index |
| 3 | Rain | 440 | 51 | 60% | $45 | `noisyNeighbor` Noisy neighbour | application servers lose 15% capacity; share `up` = 40% | one more server |
| 4 | Friday night | 560 | 67 | 60% | $55 | `dbBackup` Database backup | database capacity −25%; share `up` = 45% | fewer reads through a cache, fewer writes through a queue |
| 5 | The concert ends | 700 | 88 | 65% | – | `hotCell` Hot cell | everybody is in the same cell: the geo index does twice the work; share `up` = 35% | spare index capacity, or the split card |

## Load model

What each part has to carry, per second. Symbols are explained in the [README](../README.md#how-the-numbers-work).

| Symbol | Value |
|---|---|
| `geo` | `1 if n(geo-index) else 0` |
| `s` | `P·(1-up)` |
| `u` | `P·up·(.7 if card(moving) else 1)` |
| `hot` | `2 if (event="hotCell" and not card(split)) else 1` |
| `cells` | `1 if dial="district" else 5.2 if dial="building" else 1.3` |
| `cars` | `3 if (geo and dial="district") else 1` |

| Part | Load |
|---|---|
| Application servers | `s` |
| Database | reads `s·cars·(1-hit)+(0 if geo else s·4)`, writes `s·.12+(0 if geo and n(kafka) else u)` |
| Redis | `s·cars` |
| Envoy | `RAW-P·up+u` |
| Apache Kafka | `u` |
| Geo index (geohash / H3) | `(u+s·cells)·hot` |

`up` is the share of position updates. They pass Envoy and Kafka and never reach a search server. In the last wave everybody is in the same cell, so the geo index does twice the work. The geo index counts only with a link from a server, because the search reads it. A Kafka without a link to the geo index stops the wave.

## Dial

**Cell size.** One setting, three choices. It costs nothing.

- **City district**: few lookups, but 3× too many cars per answer. The details of each car are read too, from Redis or the database.
- ✔ **A few blocks**: one cell and its neighbours are enough.
- **One building**: cars are precise, but a search needs 4× as many lookups. The game starts with this one.

## Reference run

One way to win, bought wave by wave. No cards and no question rewards are counted.

| Wave | Buy | Spent / available | Fullest part | Latency | Why |
|---|---|---|---|---|---|
| 1 | Envoy + Geo index (geohash / H3) + Node.js + PostgreSQL | $145 / $160 | PostgreSQL 29% | 147 ms | Positions go into cells from day one. A search reads one cell and its neighbours. |
| 2 | Apache Kafka | $180 / $190 | Servers 31% | 85 ms | Three of four requests are positions. Kafka takes them out of the database. |
| 3 | Node.js | $210 / $230 | Servers 60% | 153 ms | Rain slows the servers down and everybody wants a car. A second server helps. |
| 4 | Redis | $235 / $275 | Servers 62% | 136 ms | The backup hurts the database. Redis answers the questions about plates and drivers. |
| 5 | Node.js | $265 / $330 | Geo index (geohash / H3) 84% | 157 ms | Everyone stands in one cell. The index works twice as hard and still holds. |

**Builds that lose**

- **Positions in the database** (Envoy + Node.js + Redis + PostgreSQL + Read replica): fails in wave 2. 28 position updates per second, and a distance calculation for each car.
- **Index without a stream** (Envoy + Go + Redis + PostgreSQL + Geo index (geohash / H3)): fails in wave 4. Each position is still written to the database first.

## Questions

### Entry question

> The concert ends: 88 requests per second. A third are cars that report their position.  
> You have $160, 5 waves, and a 320 ms limit.  
> How do you find the closest car?

| Answer | Good | Reply |
|---|---|---|
| Send the car that is free the longest |  | Fair to the driver. He is on the other side of the river. |
| Look into the cell of the rider and its neighbours | ✔ | Yes. A few small lists instead of the whole city. |
| Compute the distance to every car |  | For each rider, for each car. The rider will walk. |

### Checkpoint after wave 1

> A car sends its position every four seconds. Where does it go?

| Answer | Good | Reply |
|---|---|---|
| Into the main database, forever |  | You collect a museum of old positions. |
| Through a stream into an index in memory | ✔ | Right. The new position replaces the old one. |
| Nowhere, the rider can call |  | The last taxi company that did this is a museum too. |

### Checkpoint after wave 4

> Fifty thousand people leave one stadium. What breaks first?

| Answer | Good | Reply |
|---|---|---|
| The cell that contains the stadium | ✔ | Correct. Load is not spread evenly, people are not either. |
| Everything, equally |  | That would be easy to plan for. It never happens. |
| The database |  | It holds names and plates. It is having a quiet evening. |

## Cards

Level cards, offered next to the general ones:

- **Split the hot cell**: a crowded cell is divided into seven smaller ones: hot cell has no effect. The index stays at 42% in wave 5.
- **Update only when moving**: cars that stand still are silent: position updates −30%, for Envoy, Kafka and the index.

## Ending

- **Won:** Everyone got home. One rider rated the algorithm five stars. I feel seen.
- **Lost:** The rider is still waiting in the rain. Look at the fullest part: did searches fill it, or positions?

## Build notes

Two different clients on the left side: drivers and riders. The position path ends in the index, not in a server. Numbers in `src/lib/game/levels/data/nearby.ts`, texts in `src/lib/game/levels/nearby.ts`, English in `src/i18n/en/levels/nearby.json`, tests in `tests/arena/nearby.test.ts`.

- **Envoy → Kafka.** The usual rules let a load balancer send requests to servers only. `wires` opens the arrow of the diagram for this level. On the board one client stands for drivers and riders.
- **The dial.** *One building* is comfortable until wave 4 (index 89%) and breaks in the hot cell of wave 5 (261%). *City district* breaks in wave 4 at the database (106% with Redis), without Redis in wave 3 (149%). Three indexes can also carry *One building* (87%), for $60 more.
- **Third star.** The design asked for less than 90%. The reference run has 84%, so nearly every win would have earned it. Now half of the index must be free: a second index (42%) or the card *Split the hot cell*. With PostgreSQL the second index costs $295 in total and breaks ★★; with MySQL it is $275, so all three stars are possible without a card.
- **Positions in the database** already loses wave 2: PostgreSQL needs 106% for 28 position updates per second (37.4 × 75%). The design said wave 3.
- **First wave.** It had 150 requests. The cheapest build that the game calls ready, Node.js and PostgreSQL without an index, then stood at 87% and 298 ms and lost with three of eight seeds, the first one included. With 140 requests it wins with all of them.
- **Kafka and the database.** The shop says that Kafka halves the writes. That holds for writes that end in the database. Here the positions end in the index, so the database sees none of them.
- **The question about the stadium** now comes directly before the wave that needs its answer.
- **Links that count.** Before, a Kafka that wrote into PostgreSQL only won the level, and the game even proposed that link. With `feeds` it works only when it passes the positions on to the index. So Kafka can no longer be bought without an index.
- **Not checked.** The positions may also enter Kafka from a server and not from Envoy. The load of the servers does not change then.
- **Lost text.** The level has no pass rule, so every loss is a full part. The text points at that part and asks which of the two streams filled it.

Mechanics: M1 Per-level catalog, M2 Traffic classes, M9 Dial, M11 Checkpoint questions. See the [catalog](../catalog.md#mechanics).

Related in this repo: [`designs/proximity-service`](../../../catalog/system-design/designs/proximity-service.yaml).

## Sources

| Source | Part | Used for | Status |
|---|---|---|---|
| [H3: Uber's Hexagonal Hierarchical Spatial Index](https://www.uber.com/blog/h3/) (`uber-h3-2018`) | Why hexagons / indexing | neighbour distance, kRing, resolutions, supply and demand per cell | read |
| [Apache Kafka — Introduction](https://kafka.apache.org/intro) (`kafka-intro`) | Main concepts | same key, same partition: updates of one car stay in order | read |
| [System Design Interview (ByteByteGo online course)](https://bytebytego.com/courses/system-design-interview) (`bytebytego-sdi-course`) | Proximity Service / Nearby Friends | chapter reference only | chapter title only |

Costs, capacities and event effects are game assumptions. They do not come from the sources.

[← Chat App](11-chat.md) · [All levels](../README.md) · [Device Telemetry →](13-telemetry.md)
