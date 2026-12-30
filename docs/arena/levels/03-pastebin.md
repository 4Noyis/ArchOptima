---
id: pastebin
number: 3
title: "Pastebin"
titleTr: "Pastebin"
tier: easy
stars: 3
track: foundations
status: existing
difficulty: {concepts: 1, paths: 1, correctness: 1, failure: 0, latency: 0, budget: 0, score: 3}
budget: 120
latencyGoalMs: 500
cacheHit: 0.6
edgeShare: 0.5
drainSeconds: 0
catalog:
  new: [minio, cleaner]
  known: [nginx, python, node, redis, sqlite, mysql, postgres, replica]
  decoys: [replica]
waves:
  - {requests: 100, seconds: 10, readShare: 0.65, spike: 1, reward: 30, event: campaign, label: "First users"}
  - {requests: 190, seconds: 10, readShare: 0.65, spike: 1.05, reward: 40, event: gcPause, label: "Large pastes"}
  - {requests: 320, seconds: 10, readShare: 0.7, spike: 1.1, reward: 50, event: bots, label: "Spam bots"}
  - {requests: 450, seconds: 10, readShare: 0.7, spike: 1.15, reward: 60, event: dbBackup, label: "Nightly backup"}
  - {requests: 560, seconds: 10, readShare: 0.72, spike: 1.2, reward: 0, event: hotKey, label: "Leaked log file"}
referenceRun:
  - {node: 1, postgres: 1}
  - {minio: 1, nginx: 1, node: 1}
  - {redis: 1}
  - {node: 1, cleaner: 1}
  - {}
mechanics: [M1, M2, M11]
sources: [primer-pastebin, primer-scaling-aws]
---

# 3. Pastebin

> Big text in the database makes every query heavy. Put the body somewhere else.

**Easy · ★★★** · Foundations · existing level, redesigned · difficulty 3/18

| Budget | Waves | Latency goal | Money in total | Reference run spends |
|---|---|---|---|---|
| $120 | 5 | 500 ms | $300 | $215 |

## Story

People paste logs and share the link. One in three requests is a new paste, and old pastes are supposed to disappear.

## Goals

**What the player learns**

- Split metadata from content: the row stays small, the body goes to object storage.
- Read replicas do not help writes.
- Data that expires needs somebody to delete it.

**Objectives**

- ★ Pass all 5 waves: no lost request, latency under the goal, all pass rules met.
- ★★ Do it for $215 or less.
- ★★★ Finish with MySQL instead of PostgreSQL.

## Target architecture

```mermaid
flowchart LR
  C[Users] --> LB[Nginx] --> A[Servers]
  A -->|row: code, expiry, path| D[(PostgreSQL)]
  A -->|text body| O[(Object storage)]
  A --> R[(Redis)]
  X[Expiry job] -.->|delete old rows| D
```

- **Body in an object store.** The reference solution writes a row with the path to SQL and the paste itself to an object store. ([System Design Primer — Design Pastebin.com (or Bit.ly)](https://github.com/donnemartin/system-design-primer/blob/master/solutions/system_design/pastebin/README.md))
- **Expiry by a periodic scan.** A job looks for rows past their expiration time and deletes or marks them. ([System Design Primer — Design Pastebin.com (or Bit.ly)](https://github.com/donnemartin/system-design-primer/blob/master/solutions/system_design/pastebin/README.md))
- **One write primary goes far.** The reference numbers are only about 4 writes/s on average, so shard late. ([System Design Primer — Design Pastebin.com (or Bit.ly)](https://github.com/donnemartin/system-design-primer/blob/master/solutions/system_design/pastebin/README.md))

## Catalog

| Tool | Cost | Numbers | Role | |
|---|---|---|---|---|
| Object storage (MinIO / S3) | $20 | 300 objects/s · 15 ms | Keeps large bodies out of the database. The database only stores the path. | **new** |
| Expiry job | $10 | removes expired rows | Scans for expired records on a schedule and deletes them. | **new** |
| Nginx | $10 | 170 req/s · +4 ms · bots −40% | Cheap reverse proxy and balancer with a weaker bot filter. |  |
| Python (FastAPI) | $20 | 20 req/s · 60 ms | Cheapest server, slowest base time. |  |
| Node.js | $30 | 30 req/s · 55 ms · GC | Common and cheap; garbage collection can slow it. |  |
| Redis | $25 | 600 ops/s | Shared in-memory store: cache, sessions, counters. |  |
| SQLite | $10 | 36 reads/s · 24 writes/s | One file. Great start, no copies. |  |
| MySQL | $40 | 50 reads/s · 30 writes/s | Mid-price relational database. |  |
| PostgreSQL | $60 | 65 reads/s · 40 writes/s | Strong relational database with transactions and constraints. | first time |

**Traps.** They are in the shop, they look useful, and they do not solve this level:

- **Read replica** ($45, +90% reads · 0 writes): Adds read capacity only. The pain here is heavy writes.

## Waves

| # | Name | Requests | Peak/s | Reads | Reward | Event | Effect | Answer |
|---|---|---|---|---|---|---|---|---|
| 1 | First users | 100 | 10 | 65% | $30 | `campaign` Campaign links | write share +10 points | a database that takes writes; a cache does not help |
| 2 | Large pastes | 190 | 20 | 65% | $40 | `gcPause` Garbage collection | Node.js and Java lose 25% capacity and add 40 ms | Go or Python, or spare capacity |
| 3 | Spam bots | 320 | 35 | 70% | $50 | `bots` Bot scan | +35% traffic from bots | a filter at the entrance: CDN 80%, HAProxy 70%, Envoy 50%, Nginx 40% |
| 4 | Nightly backup | 450 | 52 | 70% | $60 | `dbBackup` Database backup | database capacity −25% | fewer reads through a cache, fewer writes through a queue |
| 5 | Leaked log file | 560 | 67 | 72% | – | `hotKey` Hot key | hit rate +15 points with a cache; without one the database loses 15% of its reads | connect all servers to the cache |

## Load model

What each part has to carry, per second. Symbols are explained in the [README](../README.md#how-the-numbers-work).

| Symbol | Value |
|---|---|
| `body` | `1 if n(minio) else 2` |
| `old` | `1 if n(cleaner) else 1+.12·(i-1)` |

| Part | Load |
|---|---|
| Application servers | `P` |
| Database | reads `P·r·(1-hit)·body·old`, writes `P·w·body·old` |
| Redis | `P·r` |
| Nginx | `RAW` |
| Object storage (MinIO / S3) | `P·(w+r·(1-hit))` |

`body` is 2 while the text lives in the database (1.5 with the card *Compression*) and 1 with object storage. `old` grows 12% per wave until the expiry job runs.

## Reference run

One way to win, bought wave by wave. No cards and no question rewards are counted.

| Wave | Buy | Spent / available | Fullest part | Latency | Why |
|---|---|---|---|---|---|
| 1 | Node.js + PostgreSQL | $90 / $120 | PostgreSQL 39% | 91 ms | Works, but every row still carries the whole text. |
| 2 | Object storage (MinIO / S3) + Nginx + Node.js | $150 / $150 | Servers 44% | 165 ms | Moves the bodies out: the database load halves at once. A second server covers the garbage collection. |
| 3 | Redis | $175 / $190 | Servers 71% | 192 ms | Nginx stops 40% of the bots. The cache answers the reads that are asked again and again. |
| 4 | Node.js + Expiry job | $215 / $240 | PostgreSQL 81% | 188 ms | The backup takes a quarter of the database. Without somebody who takes out the trash it would be at 111%. |
| 5 | nothing | $215 / $300 | Servers 75% | 209 ms | The leaked file is read from the cache. |

**Builds that lose**

- **Text stays in the database** (Nginx + 3× Node.js + Redis + PostgreSQL): fails in wave 3. Bots and full texts together: even PostgreSQL is at 125%.
- **Replica instead of object storage** (Nginx + 2× Node.js + MySQL + Read replica): fails in wave 3. A replica takes reads. The heavy writes still go to one primary.

## Questions

### Entry question

> A text sharing site gets 67 requests per second. Almost a third are new pastes.  
> You have $120, 5 waves, and a 500 ms limit.  
> Some pastes are long log files. Where do you keep the text?

| Answer | Good | Reply |
|---|---|---|
| In the database row |  | Then each query drags the whole text along. |
| In object storage, with the path in the row | ✔ | Good. The database stays small and quick. |
| Only in Redis |  | Memory is expensive, and a restart would delete the pastes. |

### Checkpoint after wave 3

> Pastes should disappear after a day. Who deletes them?

| Answer | Good | Reply |
|---|---|---|
| The user |  | They already forgot about it. That is why it has a timer. |
| A job that runs on a schedule | ✔ | Right. It scans for expired rows when traffic is low. |
| Nobody, disks are cheap |  | The table grows, and each query gets a little slower. |

### Debrief

> Writes hurt more than reads. Which tool makes no room for them?

| Answer | Good | Reply |
|---|---|---|
| A read replica | ✔ | Correct. It only shares the reads. Every write still goes to the one primary. |
| Object storage |  | That was the biggest win. |
| A stronger primary |  | It helps, at a price. |

## Cards

Level cards, offered next to the general ones:

- **Compression**: bodies in the database weigh 1.5 instead of 2. No effect once the bodies are in object storage.

The general card *Index + query tuning* (database +15 reads, +8 writes per second) is offered here as well.

## Ending

- **Won:** Every paste is in its place. I will not ask who shared that log file.
- **Lost:** A queue grew somewhere. Compare the read and write load on the database.

## Build notes

Numbers in `src/lib/game/levels/data/pastebin.ts`, texts in `src/lib/game/levels/pastebin.ts`, English in `src/i18n/en/levels/pastebin.json`, tests in `tests/arena/pastebin.test.ts`.

Changed when the level was built:

- **Reference run.** The first version bought only object storage in wave 2 and lost it with three of eight seeds (504 ms, limit 500): one Node.js server was at 90% during the garbage collection. Now the second server comes in wave 2, and the wave stays at 167 ms or less. The total is still $215.
- **Expiry job.** It moved from wave 3 to wave 4, so that the player needs it right after the question about it. Without it wave 4 is lost: 81% × 1.36 = 111%.
- **Losing build.** *Text stays in the database* loses in wave 3 already and not only in wave 4, so wave 3 is written here.
- **Third star.** MySQL alone loses the backup (108%). It holds with *Index + query tuning* (84%), with *Cache warm-up* (88%) or with a read replica (89%, $25 more than the reference run, so ★★ is lost). With one of the two cards all three stars are possible.
- **Cards.** *Index + query tuning* was a level card with the name and the numbers of the general card. The general card is enough.
- **Connections.** The expiry job works only when it is connected to the database, and MinIO only when a server is connected to it (`worksWith`).
- **Debrief.** The question was *Which tool would not have helped?*, but a read replica does help MySQL through the backup (89% instead of 108%). Now it asks about writes only: the replica takes reads, never writes.
- **Name.** *Night backup* is now *Nightly backup*, because the game already translates it like that.

Mechanics: M1 Per-level catalog, M2 Traffic classes, M11 Checkpoint questions. See the [catalog](../catalog.md#mechanics).

## Sources

| Source | Part | Used for | Status |
|---|---|---|---|
| [System Design Primer — Design Pastebin.com (or Bit.ly)](https://github.com/donnemartin/system-design-primer/blob/master/solutions/system_design/pastebin/README.md) (`primer-pastebin`) | Steps 1-4 | 10:1 reads, 1.27 KB per paste, SQL row + object store, 7-character code, expiry scan | read |
| [System Design Primer — Design a system that scales to millions of users on AWS](https://github.com/donnemartin/system-design-primer/blob/master/solutions/system_design/scaling_aws/README.md) (`primer-scaling-aws`) | Users+ | large objects move to an object store | read |

Costs, capacities and event effects are game assumptions. They do not come from the sources.

[← Weather API](02-weather-api.md) · [All levels](../README.md) · [Office Portal →](04-office-portal.md)
