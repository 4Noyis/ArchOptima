---
id: leaderboard
number: 14
title: "Leaderboard"
titleTr: "Skor Tablosu"
tier: hard
stars: 1
track: data
status: existing
difficulty: {concepts: 1, paths: 1, correctness: 3, failure: 2, latency: 2, budget: 2, score: 11}
budget: 155
latencyGoalMs: 220
cacheHit: 0.6
edgeShare: 0.5
drainSeconds: 0
catalog:
  new: [zset, zset-replica]
  known: [haproxy, node, go, java, redis, kafka, postgres, cassandra, replica]
  decoys: [cassandra, replica]
waves:
  - {requests: 150, seconds: 10, readShare: 0.55, spike: 1, reward: 65, event: campaign, label: "First matches"}
  - {requests: 300, seconds: 10, readShare: 0.55, spike: 1.1, reward: 65, event: gcPause, label: "Quarter final"}
  - {requests: 460, seconds: 10, readShare: 0.6, spike: 1.15, reward: 65, event: tieBreak, label: "Two leaders"}
  - {requests: 620, seconds: 10, readShare: 0.6, spike: 1.2, reward: 65, event: storeCrash, label: "Semi final"}
  - {requests: 800, seconds: 10, readShare: 0.6, spike: 1.25, reward: 0, event: hotKey, label: "Season final"}
referenceRun:
  - {go: 1, postgres: 1}
  - {zset: 1}
  - {go: 1, haproxy: 1, kafka: 1}
  - {go: 1, redis: 1, zset-replica: 1}
  - {zset: 1}
mechanics: [M1, M2, M5, M6, M9, M11]
sources: [system-design-primer, azure-pattern-sharding, kafka-intro, bytebytego-sdi-course]
---

# 14. Leaderboard

> A hundred thousand players, and each wants to know their rank right now.

**Hard · ★** · Data & search · existing level, redesigned · difficulty 11/18

| Budget | Waves | Latency goal | Money in total | Reference run spends |
|---|---|---|---|---|
| $155 | 5 | 220 ms | $415 | $370 |

## Story

The season final is live. Every goal changes a score, and every player refreshes the table until their own name appears.

## Goals

**What the player learns**

- A rank query in SQL counts all better players, each time. A sorted set keeps the order all the time.
- Split by score range, not by user, if you must know the exact rank.
- Memory is fast but forgets. Keep a log of all score events, so the table can be rebuilt.

**Objectives**

- ★ Pass all 5 waves: no lost request, latency under the goal, all pass rules met.
- ★★ Do it for $390 or less.
- ★★★ No player ever sees a score go down.

## Target architecture

```mermaid
flowchart LR
  C[Players] --> LB[HAProxy] --> A[Servers]
  A -->|score event| K>Kafka: score log] --> Z
  A -->|rank, top 10| Z[(Sorted set, by score range)]
  Z -.-> ZR[(Follower)]
  A --> R[(Redis: names)] -.-> D[(PostgreSQL)]
  K -->|rebuild| Z
```

- **Sorted set.** Redis has sorted sets built in: members stay ordered by score, so a rank is a lookup and not a count. ([The System Design Primer](https://github.com/donnemartin/system-design-primer))
- **Shard by range.** Range partitions keep neighbours together: the top 10 is in one shard. A hash spreads the load but breaks the order. ([Sharding pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/sharding))
- **Rebuild from the log.** Kafka keeps events after they are read, so a new consumer can replay them. ([Apache Kafka — Introduction](https://kafka.apache.org/intro))

## Catalog

| Tool | Cost | Numbers | Role | |
|---|---|---|---|---|
| Redis sorted set | $35 | 150 ops/s per shard | Keeps scores sorted in memory: rank and top 10 without a table scan. | **new** |
| Sorted set replica | $30 | takes over on failure | Hot copy of a sorted set shard; promoted when the shard dies. | **new** |
| HAProxy | $15 | 250 req/s · +6 ms · bots −70% | Spreads requests over servers and stops sending to the ones that fail health checks. |  |
| Node.js | $30 | 30 req/s · 55 ms · GC | Common and cheap; garbage collection can slow it. |  |
| Go | $45 | 45 req/s · 35 ms | Low base time, no GC penalty in this game. |  |
| Java (Spring Boot) | $60 | 65 req/s · 45 ms · GC | Most capacity per box; garbage collection can slow it. |  |
| Redis | $25 | 600 ops/s | Shared in-memory store: cache, sessions, counters. |  |
| Apache Kafka | $35 | 400 msg/s · halves DB writes | Durable, partitioned log. Events stay after they are read, so many consumers can use them. |  |
| PostgreSQL | $60 | 65 reads/s · 40 writes/s | Strong relational database with transactions and constraints. |  |

**Traps.** They are in the shop, they look useful, and they do not solve this level:

- **Apache Cassandra** ($75, 40 reads/s · 110 writes/s): It swallows every score. Then somebody asks for rank 4,217, and it has to read all of them.
- **Read replica** ($45, +90% reads · 0 writes): Ten slow rank queries on two databases are still ten slow rank queries.

## Waves

| # | Name | Requests | Peak/s | Reads | Reward | Event | Effect | Answer |
|---|---|---|---|---|---|---|---|---|
| 1 | First matches | 150 | 15 | 55% | $65 | `campaign` Campaign links | write share +10 points | a database that takes writes; a cache does not help |
| 2 | Quarter final | 300 | 33 | 55% | $65 | `gcPause` Garbage collection | Node.js and Java lose 25% capacity and add 40 ms | Go or Python, or spare capacity |
| 3 | Two leaders | 460 | 53 | 60% | $65 | `tieBreak` Two leaders | equal scores need an order | a score log with times |
| 4 | Semi final | 620 | 74 | 60% | $65 | `storeCrash` Sorted set crash | the main sorted set is lost | a follower, and a log to rebuild from |
| 5 | Season final | 800 | 100 | 60% | – | `hotKey` Hot key | hit rate +15 points with a cache; without one the database loses 15% of its reads | connect all servers to the cache |

## Load model

What each part has to carry, per second. Symbols are explained in the [README](../README.md#how-the-numbers-work).

| Symbol | Value |
|---|---|
| `z` | `1 if n(zset) else 0` |

| Part | Load |
|---|---|
| Application servers | `P` |
| Database | reads `P·r·(1-hit)+(0 if z else P·r·5)`, writes `P·w·(.5 if n(kafka) else 1)` |
| Redis | `P·r` |
| HAProxy | `RAW` |
| Apache Kafka | `P·w` |
| Redis sorted set | `(P·w+P·r)·(1.5 if event="hotKey" else 1)` |

Without a sorted set each rank query costs 5 extra database reads. In the final everybody looks at the top 10, so the sorted set does 50% more work.

**Pass rules.** Besides capacity and latency the wave needs:

- Wave 3: a score log, so equal scores are ordered by time. (`n(kafka)`)
- Wave 4: a follower for the sorted set, and the log to repair it. (`n(zset-replica) and n(kafka)`)

## Dial

**How to split the sorted set.** One setting, three choices. It costs nothing.

- **One set, no split**: easy, but a single set carries 150 operations per second.
- **By user hash**: the load is even, but the top 10 must ask every shard: reads ×3.
- ✔ **By score range**: the top 10 lives in one shard; ranks are the position plus the size of the higher shards.

## Reference run

One way to win, bought wave by wave. No cards and no question rewards are counted.

| Wave | Buy | Spent / available | Fullest part | Latency | Why |
|---|---|---|---|---|---|
| 1 | Go + PostgreSQL | $105 / $155 | PostgreSQL 83% | 125 ms | A fast server without garbage collection, and a database for names and accounts. |
| 2 | Redis sorted set | $140 / $220 | Servers 73% | 151 ms | The sorted set replaces the rank query. The database can breathe. |
| 3 | Go + HAProxy + Apache Kafka | $235 / $285 | PostgreSQL 75% | 142 ms | Two players have the same score. The log knows who was first. |
| 4 | Go + Redis + Sorted set replica | $335 / $350 | PostgreSQL 65% | 100 ms | The sorted set crashes and the follower takes its place. Names come from Redis. |
| 5 | Redis sorted set | $370 / $415 | Servers 74% | 152 ms | Everybody looks at the top 10. A second shard takes the other half of the work. |

**Builds that lose**

- **Rank with SQL** (HAProxy + 2× Go + Redis + PostgreSQL + Read replica): fails in wave 3. Each rank query counts all better players again.
- **Sorted set without a follower** (HAProxy + 3× Go + Redis + PostgreSQL + Redis sorted set + Apache Kafka): fails in wave 4. The set is gone in the semi final, and with it the table.

## Questions

### Entry question

> Season final: 100 requests per second. Four of ten are new scores, the rest want their rank.  
> You have $155, 5 waves, and a 220 ms limit.  
> How do you find the rank of one player among a hundred thousand?

| Answer | Good | Reply |
|---|---|---|
| Sort the table once per hour |  | Everybody will love being number seven since lunch. |
| Keep the players sorted all the time | ✔ | Yes. Then the rank is a lookup, not a count. |
| Count all better players in SQL |  | For each player, for each refresh. The final will be over. |

### Checkpoint after wave 2

> One sorted set is not enough for the final. How do you split it?

| Answer | Good | Reply |
|---|---|---|
| By score range | ✔ | Right. The best players share one shard, and that is the one people read. |
| By user ID |  | Even load, but the top 10 is now in every shard. |
| By country |  | Then you have many small tables and no champion. |

### Checkpoint after wave 3

> The sorted set lives in memory. The machine will restart. Where does the table come back from?

| Answer | Good | Reply |
|---|---|---|
| From zero |  | A very fair way to restart a season. Not a popular one. |
| From a screenshot |  | We had one. It was from the quarter final. |
| From the follower, and if needed from the score log | ✔ | Good. One is fast, the other one is complete. |

## Cards

Level cards, offered next to the general ones:

- **Top 10 in memory**: servers keep the top 10 for one second: sorted set reads −40%.
- **Season archive**: old seasons move out: database +15 reads per second.

## Ending

- **Won:** The final is over and the table is right. The runner-up asks for a recount. The log says no.
- **Lost:** The table stood still while the ball rolled. Find out how much work one rank costs you.

## Build notes

`storeCrash` removes one sorted set for the whole wave. Needs a counter for wrong ranks.

Mechanics: M1 Per-level catalog, M2 Traffic classes, M5 Failure of any role, M6 Integrity counter, M9 Dial, M11 Checkpoint questions. See the [catalog](../catalog.md#mechanics).

## Sources

| Source | Part | Used for | Status |
|---|---|---|---|
| [The System Design Primer](https://github.com/donnemartin/system-design-primer) (`system-design-primer`) | Cache: Redis | sorted sets as a built-in data structure | read |
| [Sharding pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/sharding) (`azure-pattern-sharding`) | Range strategy / Hash strategy | what each split is good and bad at | read |
| [Apache Kafka — Introduction](https://kafka.apache.org/intro) (`kafka-intro`) | Main concepts | events are kept and can be read again | read |
| [System Design Interview (ByteByteGo online course)](https://bytebytego.com/courses/system-design-interview) (`bytebytego-sdi-course`) | Real-time Gaming Leaderboard | chapter reference only | chapter title only |

Costs, capacities and event effects are game assumptions. They do not come from the sources.

[← Device Telemetry](13-telemetry.md) · [All levels](../README.md) · [Search Suggestions →](15-autocomplete.md)
