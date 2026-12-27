---
id: ticketing
number: 10
title: "Concert Tickets"
titleTr: "Konser Bileti Satışı"
tier: medium
stars: 4
track: money
status: existing
difficulty: {concepts: 1, paths: 1, correctness: 3, failure: 1, latency: 1, budget: 1, score: 8}
budget: 95
latencyGoalMs: 450
cacheHit: 0.6
edgeShare: 0.5
drainSeconds: 0
catalog:
  new: [waiting-room, seat-hold]
  known: [haproxy, node, go, redis, idem-store, mysql, postgres, cassandra, cdn]
  decoys: [cassandra, cdn]
waves:
  - {requests: 120, seconds: 10, readShare: 0.78, spike: 1.1, reward: 45, event: campaign, label: "Pre-registration"}
  - {requests: 240, seconds: 10, readShare: 0.78, spike: 1.25, reward: 55, event: bots, label: "Scalper bots"}
  - {requests: 360, seconds: 10, readShare: 0.78, spike: 1.3, reward: 70, event: doubleClick, label: "Impatient fingers"}
  - {requests: 480, seconds: 10, readShare: 0.78, spike: 1.35, reward: 80, event: serverCrash, label: "A server faints"}
  - {requests: 560, seconds: 10, readShare: 0.5, spike: 1.6, reward: 0, event: onSale, label: "Doors open"}
referenceRun:
  - {node: 1, postgres: 1}
  - {haproxy: 1, node: 1}
  - {idem-store: 1, seat-hold: 1}
  - {node: 2, redis: 1}
  - {waiting-room: 1}
mechanics: [M1, M2, M6, M9, M11]
sources: [bytebytego-sdi-course, azure-pattern-queue-load-leveling, designing-data-intensive-applications]
---

# 10. Concert Tickets

> Two people, one seat, the same second.

**Medium · ★★★★** · Money & orders · existing level, redesigned · difficulty 8/18

| Budget | Waves | Latency goal | Money in total | Reference run spends |
|---|---|---|---|---|
| $95 | 5 | 450 ms | $345 | $285 |

## Story

The sale opens at ten. Every fan and quite a few bots arrive at 9:59. Each seat may be sold once.

## Goals

**What the player learns**

- Looking at seats may be a little stale. Buying a seat may not.
- A short hold with a timer keeps a seat free while the buyer pays.
- A waiting room turns a stampede into a line. The database sees a steady rate.

**Objectives**

- ★ Pass all 5 waves: no lost request, latency under the goal, all pass rules met.
- ★★ Do it for $285 or less.
- ★★★ Keep the latency at 250 ms or less in every wave.

## Target architecture

```mermaid
flowchart LR
  C[Fans] --> LB[HAProxy: bot filter] --> WR[Waiting room] --> A[Servers]
  A -->|browse| R[(Redis)]
  A -->|hold 5 min| H[(Seat hold)]
  A -->|buy: unique seat| D[(PostgreSQL)]
  A --> I[(Idempotency store)]
```

- **Pick the lock by the amount of conflict.** Optimistic locking is cheap when conflicts are rare. Under heavy demand a database constraint or a pessimistic lock is safer. (Our own reasoning, no source.)
- **Same request, same result.** A reservation ID turns a double click into one reservation. (Our own reasoning, no source.)
- **Smooth the peak.** Queue-based load leveling lets the service work at its own pace. ([Queue-Based Load Leveling pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/queue-based-load-leveling))

## Catalog

| Tool | Cost | Numbers | Role | |
|---|---|---|---|---|
| Waiting room | $30 | admits a fixed rate | Holds extra buyers on a light page and lets them in at the speed checkout can handle. | **new** |
| Seat hold (TTL lock) | $20 | 300 holds/s | Reserves a seat for a few minutes; the hold ends by itself if nobody pays. | **new** |
| HAProxy | $15 | 250 req/s · +6 ms · bots −70% | Spreads requests over servers and stops sending to the ones that fail health checks. |  |
| Node.js | $30 | 30 req/s · 55 ms · GC | Common and cheap; garbage collection can slow it. |  |
| Go | $45 | 45 req/s · 35 ms | Low base time, no GC penalty in this game. |  |
| Redis | $25 | 600 ops/s | Shared in-memory store: cache, sessions, counters. |  |
| Idempotency store | $15 | 500 keys/s | Remembers the ID of each finished operation, so a repeat does nothing. |  |
| MySQL | $40 | 50 reads/s · 30 writes/s | Mid-price relational database. |  |
| PostgreSQL | $60 | 65 reads/s · 40 writes/s | Strong relational database with transactions and constraints. |  |

**Traps.** They are in the shop, they look useful, and they do not solve this level:

- **Apache Cassandra** ($75, 40 reads/s · 110 writes/s): Takes all the writes you like, but it has no transaction over several tables: the seat, the order and the payment are written one by one.
- **Cloudflare CDN** ($50, 5000 req/s · +2 ms · bots −80%): It helps with the poster on the page. The fight is about the seat map.

## Waves

| # | Name | Requests | Peak/s | Reads | Reward | Event | Effect | Answer |
|---|---|---|---|---|---|---|---|---|
| 1 | Pre-registration | 120 | 13 | 78% | $45 | `campaign` Campaign links | write share +10 points | a database that takes writes; a cache does not help |
| 2 | Scalper bots | 240 | 30 | 78% | $55 | `bots` Bot scan | +35% traffic from bots | a filter at the entrance: CDN 80%, HAProxy 70%, Envoy 50%, Nginx 40% |
| 3 | Impatient fingers | 360 | 47 | 78% | $70 | `doubleClick` Double click | one buyer in five sends the same purchase twice | an idempotency store |
| 4 | A server faints | 480 | 65 | 78% | $80 | `serverCrash` Server crash | the first application server is down | one more server than the load needs |
| 5 | Doors open | 560 | 90 | 50% | – | `onSale` Doors open | half of all requests want to buy | a waiting room |

## Load model

What each part has to carry, per second. Symbols are explained in the [README](../README.md#how-the-numbers-work).

| Symbol | Value |
|---|---|
| `buy` | `(min(P·w,26) if n(waiting-room) else P·w)` |
| `lock` | `1.1` with the unique constraint, `1` with the optimistic lock (`3` if event="onSale"), `1` without protection |
| `res` | `buy·(.8 if n(seat-hold) else 1.3)·lock` |

| Part | Load |
|---|---|
| Application servers | `P·(.75 if n(waiting-room) else 1)` |
| Database | reads `P·r·(1-hit)`, writes `res` |
| Redis | `P·r` |
| HAProxy | `RAW` |
| Seat hold (TTL lock) | `buy` |
| Idempotency store | `buy` |

The waiting room lets 26 buyers per second through; everybody else keeps a place in line and is not counted as an error. It also answers a quarter of all requests with a light page. Without a seat hold, abandoned carts cost 30% extra writes.

**Pass rules.** Besides capacity and latency the wave needs:

- Always: a database with transactions and unique constraints. (`not n(cassandra)`)
- Wave 3: an idempotency store against double clicks. (`n(idem-store)`)
- Wave 3: a protection against double sales. (`dial != "none"`)
- Wave 5: a waiting room for the opening minute. (`n(waiting-room)`)
- Wave 5: the same protection on sale day. (`dial != "none"`)

## Dial

**Protection against double sales.** One setting, three choices. It costs nothing.

- **None: check, then write**: two buyers pass the check together: waves 3 and 5 are lost.
- **Optimistic lock (version number)**: cheap while conflicts are rare, but on sale day two of three attempts fail and start again: writes ×3, wave 5 is lost.
- ✔ **Unique constraint in the database**: the second buyer gets a clean “sold”: writes +10%.

## Reference run

One way to win, bought wave by wave. No cards and no question rewards are counted.

| Wave | Buy | Spent / available | Fullest part | Latency | Why |
|---|---|---|---|---|---|
| 1 | Node.js + PostgreSQL | $90 / $95 | Servers 44% | 96 ms | One server and a database with real transactions. |
| 2 | HAProxy + Node.js | $135 / $140 | PostgreSQL 63% | 155 ms | HAProxy stops most of the scalpers. Two servers handle the rest. |
| 3 | Idempotency store + Seat hold (TTL lock) | $170 / $195 | PostgreSQL 79% | 297 ms | The hold keeps a seat for five minutes. The second click finds its own reservation. |
| 4 | 2× Node.js + Redis | $255 / $265 | Servers 72% | 188 ms | Four servers, so three remain after the crash. Redis serves the seat map. |
| 5 | Waiting room | $285 / $345 | PostgreSQL 85% | 213 ms | The waiting room lets 26 buyers per second in. The database never notices the crowd. |

**Builds that lose**

- **Buy for the average** (HAProxy + 4× Node.js + Redis + Idempotency store + Seat hold (TTL lock) + PostgreSQL): fails in wave 5. 45 buyers per second want to write at once. Without a line, everybody loses.
- **Cassandra for the writes** (HAProxy + 2× Node.js + Redis + Apache Cassandra): fails in wave 3. Fast enough, and seat 14B is sold twice.

## Questions

### Entry question

> Ticket sale at ten: 90 requests per second in the first minute, half of them want to buy.  
> You have $95, 5 waves, and a 450 ms limit.  
> The database can confirm about 30 purchases per second. What about the rest?

| Answer | Good | Reply |
|---|---|---|
| Sell first, check later |  | Then you sell row 14 three times and refund it twice. |
| Let all of them try |  | They all fail together. That is fair, in a way. |
| Put them in a line and show their place | ✔ | Right. People accept a line. They do not accept an error page. |

### Checkpoint after wave 1

> Two fans press “buy” for the same seat in the same millisecond. Who decides?

| Answer | Good | Reply |
|---|---|---|
| The server that answers first |  | Two servers, two winners, one seat. |
| The cache |  | It may still believe that the seat is free. |
| A unique rule in the database | ✔ | Yes. One insert succeeds, the other is told “sold”. |

### Checkpoint after wave 3

> A buyer chooses a seat and then looks for the credit card. For how long is the seat theirs?

| Answer | Good | Reply |
|---|---|---|
| A few minutes, then the hold ends by itself | ✔ | Good. No cleanup needed, the timer does it. |
| Not at all |  | Then it is gone when they type the last digit. |
| Until they come back |  | Some never do. The seat stays empty on concert night. |

## Cards

Level cards, offered next to the general ones:

- **Verified fan list**: bots −50% before they reach the balancer. Only the bot wave feels it.
- **Seat map snapshot**: the seat map may be 2 seconds old: +15 points hit rate. Needs Redis.

## Ending

- **Won:** The tickets are gone, the site is not. The organizer sounds calm for the first time.
- **Lost:** The line broke at the door, or a seat was sold twice. Check which one; the cure is different.

## Build notes

Built: numbers in `src/lib/game/levels/data/ticketing.ts`, texts in `src/lib/game/levels/ticketing.ts`, English in `src/i18n/en/levels/ticketing.json`, tests in `tests/arena/ticketing.test.ts`.

- **Dial.** It stands on the idempotency store, not on the database: the engine puts a dial on one kind of part, and this level sells two databases that can win. The store is needed in wave 3 anyway, which is the first wave in which the dial matters. The level starts with *None*, so the 10% extra writes begin in wave 3; in the table waves 1 and 2 are without them. The sentences of the design are now pass rules and numbers.
- **Optimistic lock: writes ×3** on sale day instead of ×2. The text says that most attempts fail, and ×2 would be exactly half. With ×2 two cards for the database were enough to win with the wrong setting.
- **Links** (`wires`). HAProxy to the waiting room and the waiting room to the servers, so the diagram can be built as it is drawn. The waiting room in front of HAProxy works, too. The waiting room is needed on the way only once: a server that HAProxy also reaches directly is not punished.
- **Cassandra** loses every wave. The build in the list costs $175, and wave 3 is the first wave in which that much money is there. The text no longer says that Cassandra cannot write "only if the seat is free": for a single row it can. What it lacks is a transaction over the seat, the order and the payment.
- **Second star.** The limit is the price of the reference run (owner's rule for all levels), not $310 as in the first design.
- **Third star.** The engine does not measure how long a buyer stands in the line, and double sales already lose the wave. The star asks for 250 ms or less in every wave. The reference run has 297 ms in wave 3; Redis one wave earlier gives 215 ms for the same money.
- **MySQL** wins only with the card for index and query tuning: without it the last wave needs 112%.
- **Kinds of damage.** Everything that is sold or paid twice: `duplicate`. No waiting room: `down`.

Mechanics: M1 Per-level catalog, M2 Traffic classes, M6 Integrity counter, M9 Dial, M11 Checkpoint questions. See the [catalog](../catalog.md#mechanics).

Related in this repo: [`designs/hotel-reservation`](../../../catalog/system-design/designs/hotel-reservation.yaml).

## Sources

| Source | Part | Used for | Status |
|---|---|---|---|
| [System Design Interview (ByteByteGo online course)](https://bytebytego.com/courses/system-design-interview) (`bytebytego-sdi-course`) | Hotel Reservation System | chapter reference only: inventory and concurrency | chapter title only |
| [Queue-Based Load Leveling pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/queue-based-load-leveling) (`azure-pattern-queue-load-leveling`) | Solution | a buffer between demand and a slower service | read |
| [Designing Data-Intensive Applications](https://dataintensive.net/) (`designing-data-intensive-applications`) | Ch. 7 topic: transactions | book reference only; not listed in the library key points | library entry, not read for this design |

Costs, capacities and event effects are game assumptions. They do not come from the sources.

[← News Feed](09-news-feed.md) · [All levels](../README.md) · [Chat App →](11-chat.md)
