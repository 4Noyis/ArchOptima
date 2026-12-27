---
id: global-launch
number: 27
title: "Global Launch"
titleTr: "Küresel Lansman"
tier: expert
stars: 7
track: foundations
status: existing
difficulty: {concepts: 2, paths: 3, correctness: 2, failure: 3, latency: 2, budget: 2, score: 14}
budget: 250
latencyGoalMs: 260
cacheHit: 0.7
edgeShare: 0.5
drainSeconds: 0
catalog:
  new: [geo-dns, region-b, x-repl]
  known: [cdn, haproxy, node, go, redis, kafka, postgres, cassandra, replica, java, standby]
  decoys: [java, standby]
waves:
  - {requests: 200, seconds: 10, readShare: 0.88, spike: 1, reward: 40, event: campaign, label: "Beta"}
  - {requests: 400, seconds: 10, readShare: 0.88, spike: 1.05, reward: 40, event: bots, label: "Press day"}
  - {requests: 650, seconds: 10, readShare: 0.88, spike: 1.1, reward: 40, event: oceanLag, label: "America wakes up"}
  - {requests: 900, seconds: 10, readShare: 0.89, spike: 1.1, reward: 40, event: dbBackup, label: "First night"}
  - {requests: 1150, seconds: 10, readShare: 0.89, spike: 1.15, reward: 40, event: coldCache, label: "New front page"}
  - {requests: 1400, seconds: 10, readShare: 0.9, spike: 1.2, reward: 40, event: regionDown, label: "A region goes dark"}
  - {requests: 1700, seconds: 10, readShare: 0.9, spike: 1.25, reward: 0, event: hotKey, label: "Launch day"}
referenceRun:
  - {go: 1, postgres: 1}
  - {cdn: 1}
  - {geo-dns: 1, region-b: 1}
  - {redis: 1}
  - {haproxy: 1, node: 1, x-repl: 1}
  - {node: 3}
  - {}
mechanics: [M1, M5, M10, M11]
sources: [primer-scaling-aws, slack-realtime-messaging-2023, stackoverflow-architecture-2016, netflix-open-connect, aws-well-architected, bytebytego-sdi-course]
---

# 27. Global Launch

> All you have learned, on two continents.

**Expert · ★★★★★★★** · Foundations · existing level, redesigned · difficulty 14/18

| Budget | Waves | Latency goal | Money in total | Reference run spends |
|---|---|---|---|---|
| $250 | 7 | 260 ms | $490 | $435 |

## Story

The product goes live everywhere on the same day. Half of the users live on the other side of an ocean, and light is not getting any faster.

## Goals

**What the player learns**

- Distance costs time that no server can win back. Bring the answer closer.
- Two regions double your safety only if one alone can carry everybody.
- Reads can be local. Writes need a home, and the copy arrives a little later.

**Objectives**

- ★ Pass all 7 waves: no lost request, latency under the goal, all pass rules met.
- ★★ Do it for $455 or less.
- ★★★ Lose a region in wave 6 and stay under 200 ms.

## Target architecture

```mermaid
flowchart LR
  U1[Users, Europe] --> DNS((Geo DNS)) --> E[CDN]
  U2[Users, America] --> DNS
  E --> RA[Region A: LB → servers → cache]
  E --> RB[Region B: the same]
  RA --> P[(PostgreSQL primary)]
  P -.->|cross-region copy| PB[(Copy in B)]
  RB -->|reads| PB
  RB -->|writes| P
```

- **The usual way up.** Single box, separate database, balancer and zones, cache, read copies, autoscaling: the order follows the bottlenecks. ([System Design Primer — Design a system that scales to millions of users on AWS](https://github.com/donnemartin/system-design-primer/blob/master/solutions/system_design/scaling_aws/README.md))
- **Drain a region.** Slack can take traffic out of a region step by step, and users are connected again somewhere else. ([Real-time Messaging](https://slack.engineering/real-time-messaging/))
- **Two data centers in use.** Stack Overflow kept a second data center ready and practiced the switch. ([Stack Overflow: The Architecture - 2016 Edition](https://nickcraver.com/blog/2016/02/17/stack-overflow-the-architecture-2016-edition/))
- **Content close to the viewer.** Netflix places its servers inside the networks of the providers. ([Netflix Open Connect](https://openconnect.netflix.com/en/))

## Catalog

| Tool | Cost | Numbers | Role | |
|---|---|---|---|---|
| Geo DNS | $20 | sends users to the nearest healthy region | Answers with the closest region and skips a region that fails its health check. | **new** |
| Second region | $70 | a second board zone | Opens a second zone. Servers bought there are close to other users. | **new** |
| Cross-region replication | $30 | copies writes to the other region | Copies data between regions, a moment behind. | **new** |
| Cloudflare CDN | $50 | 5000 req/s · +2 ms · bots −80% | Answers public, cacheable reads close to the user. Does nothing for writes or personal pages. |  |
| HAProxy | $15 | 250 req/s · +6 ms · bots −70% | Spreads requests over servers and stops sending to the ones that fail health checks. |  |
| Node.js | $30 | 30 req/s · 55 ms · GC | Common and cheap; garbage collection can slow it. |  |
| Go | $45 | 45 req/s · 35 ms | Low base time, no GC penalty in this game. |  |
| Redis | $25 | 600 ops/s | Shared in-memory store: cache, sessions, counters. |  |
| Apache Kafka | $35 | 400 msg/s · halves DB writes | Durable, partitioned log. Events stay after they are read, so many consumers can use them. |  |
| PostgreSQL | $60 | 65 reads/s · 40 writes/s | Strong relational database with transactions and constraints. |  |
| Apache Cassandra | $75 | 40 reads/s · 110 writes/s | Wide-column store built for heavy writes. No multi-row transactions. |  |
| Read replica | $45 | +90% reads · 0 writes | Copy of MySQL or PostgreSQL that serves reads. Lags a little behind the primary. |  |

**Traps.** They are in the shop, they look useful, and they do not solve this level:

- **Java (Spring Boot)** ($60, 65 req/s · 45 ms · GC): Strong, but its garbage collector takes a break in the middle of the launch.
- **Standby database** ($45, takes over on failure): It protects against a broken disk. It is in the same building as the disk.

## Waves

| # | Name | Requests | Peak/s | Reads | Reward | Event | Effect | Answer |
|---|---|---|---|---|---|---|---|---|
| 1 | Beta | 200 | 20 | 88% | $40 | `campaign` Campaign links | write share +10 points | a database that takes writes; a cache does not help |
| 2 | Press day | 400 | 42 | 88% | $40 | `bots` Bot scan | +35% traffic from bots | a filter at the entrance: CDN 80%, HAProxy 70%, Envoy 50%, Nginx 40% |
| 3 | America wakes up | 650 | 72 | 88% | $40 | `oceanLag` Another continent wakes up | +90 ms for far away users | a second region and a geo DNS |
| 4 | First night | 900 | 99 | 89% | $40 | `dbBackup` Database backup | database capacity −25% | fewer reads through a cache, fewer writes through a queue |
| 5 | New front page | 1150 | 132 | 89% | $40 | `coldCache` Cold cache | cache hit rate −25 points | spare database capacity, or the warm-up card |
| 6 | A region goes dark | 1400 | 168 | 90% | $40 | `regionDown` Region down | one region is dark for the whole wave | each region can carry everybody |
| 7 | Launch day | 1700 | 213 | 90% | – | `hotKey` Hot key | hit rate +15 points with a cache; without one the database loses 15% of its reads | connect all servers to the cache |

## Load model

What each part has to carry, per second. Symbols are explained in the [README](../README.md#how-the-numbers-work).

| Symbol | Value |
|---|---|
| `R` | `(U·(1-edge)+B)·r` |
| `W` | `(U+B)·w` |
| `rb` | `1 if (n(region-b) and n(geo-dns)) else 0` |
| `sp` | `(1 if (not rb or event="regionDown") else .5)` |
| `far` | `(0 if rb else (90 if event="oceanLag" else 35))` |
| `move` | `30 if event="regionDown" else 0` |

| Part | Load |
|---|---|
| Application servers | `(R+W)·sp` |
| Database | reads `R·(1-hit)·(.55 if n(x-repl) and rb and event!="regionDown" else 1)`, writes `W·(.5 if n(kafka) else 1)` |
| Redis | `R·sp` |
| Cloudflare CDN | `RAW` |
| HAProxy | `(U·(1-r·edge)+(RAW-U)·(.2 if n(cdn) else 1))·sp` |
| Apache Kafka | `W` |

The CDN answers reads only, so every write reaches the database. Region B mirrors the servers and the cache of region A, so each region carries half (`sp`). When one is dark, the other carries everything. Without a second region, users who are far away wait 35 ms longer (`far`), during `oceanLag` 90 ms. When a region goes dark, its users wait 30 ms until they have moved to the other one (`move`); the card *Region drill* takes that away. With the card *Follow the sun* the backup of wave 4 costs nothing.

**Pass rules.** Besides capacity and latency the wave needs:

- Wave 3: a second region, and a DNS that sends users to the closest one. (`n(region-b) and n(geo-dns)`)
- Wave 6: a second region that is still standing, and a copy of the data in it. (`n(region-b) and n(geo-dns) and n(x-repl)`)

## Reference run

One way to win, bought wave by wave. No cards and no question rewards are counted.

| Wave | Buy | Spent / available | Fullest part | Latency | Why |
|---|---|---|---|---|---|
| 1 | Go + PostgreSQL | $105 / $250 | Servers 44% | 107 ms | One region, one server, one database. Every big launch starts small. |
| 2 | Cloudflare CDN | $155 / $290 | Servers 71% | 133 ms | The CDN stops the press bots and serves half of the front page. |
| 3 | Geo DNS + Second region | $245 / $330 | PostgreSQL 84% | 145 ms | America wakes up. The second region is closer than any faster server could be. |
| 4 | Redis | $270 / $370 | Servers 76% | 108 ms | The backup slows the database, so Redis answers the repeated reads. |
| 5 | HAProxy + Node.js + Cross-region replication | $345 / $410 | Servers 76% | 152 ms | The new front page is not cached yet. The copy in region B takes half of the reads. |
| 6 | 3× Node.js | $435 / $450 | PostgreSQL 87% | 211 ms | Region A is dark, and region B carries both continents: the spare servers hold, and the copy does all the database work. |
| 7 | nothing | $435 / $490 | PostgreSQL 69% | 78 ms | Nothing to buy. The capacity for the bad day is also enough for the big day. |

**Builds that lose**

- **One strong region** (Cloudflare CDN + HAProxy + 3× Go + Redis + PostgreSQL + Read replica): fails in wave 3. Every American crosses the ocean for every click.
- **Two regions, no copy in the second one** (Cloudflare CDN + HAProxy + 3× Go + Redis + PostgreSQL + Read replica + Second region + Geo DNS): fails in wave 6. The servers in region B are fine. The database and its read replica were both in region A.

## Questions

### Entry question

> Global launch: 213 requests per second, half of them from another continent.  
> You have $250, 7 waves, and a 260 ms limit.  
> One whole region will fail. How large must the other one be?

| Answer | Good | Reply |
|---|---|---|
| Half of the load, we have two |  | Until you have one. Then half of your users are gone. |
| Large enough for everybody | ✔ | Right. Spare room looks like waste until the day it is not. |
| It does not matter, the CDN helps |  | It helps with pictures. It cannot take an order. |

### Checkpoint after wave 2

> Users in America wait longer than users in Europe. Your servers have room left. What helps?

| Answer | Good | Reply |
|---|---|---|
| A faster database |  | It saves a few milliseconds. The trip takes 90. |
| Servers in America | ✔ | Yes. You cannot make light faster. You can make the way shorter. |
| More servers in Europe |  | They would be fast. And still across an ocean. |

### Checkpoint after wave 4

> Region B gets its own copy of the data. A user writes there. Where does the write go?

| Answer | Good | Reply |
|---|---|---|
| To the primary, and the copy follows | ✔ | Good. One home for writes. The copy is a moment behind. |
| Into the copy, it is closer |  | Then two copies have two truths, and you get to choose. |
| To both at the same time |  | Then each write waits for the ocean, twice. |

## Cards

Level cards, offered next to the general ones:

- **Region drill**: the switch was practiced: region failure costs no latency. Needs a second region.
- **Follow the sun**: backups run when the region sleeps: backup has no effect. Needs a second region.

## Ending

- **Won:** Live on two continents. One of them was dark for an hour. Nobody noticed. I noticed.
- **Lost:** The launch got stuck on the way. Distance, capacity or a missing copy? Look at the wave.

## Build notes

Numbers in `src/lib/game/levels/data/global-launch.ts`, texts in `src/lib/game/levels/global-launch.ts`, English in `src/i18n/en/levels/global-launch.json`, tests in `tests/arena/global-launch.test.ts`.

The capstone. All three questions repeat earlier lessons in a new place. The second region is one part on the board that mirrors the servers and the cache.

Changed when the level was built:

- **Wave 6.** The rule asked only for the replication, so a player could sell the second region before the blackout and still win: with one region, and that one dark. Now it asks for the second region, the geo DNS and the copy.
- **Moving over.** When a region goes dark, its users wait 30 ms until they have moved, as in *Office Portal*. Before, a dark region had no latency of its own and the card *Region drill* could do nothing. The reference run goes from 181 to 211 ms.
- **Third star.** The reference run does not reach 200 ms in the forecast. It takes the card *Region drill* (181 ms), a fourth Go server instead of the small ones (146 ms) or Kafka next to three Go servers (195 ms).
- **Losing build.** *One database copy missing* already lost wave 5, because PostgreSQL alone is at 101%. With a read replica it reaches wave 6 and shows the point: the replica stands in the same region.
- **HAProxy.** Without a CDN it sees all the bots of wave 2, not a fifth of them.
- **Peak of wave 7.** 1700 / 10 × 1.25 = 212.5. The game shows 213, so the design says 213 too.
- **Texts.** *Your servers are at 40%* did not match the board (71% in the reference run), and *it answers in 3 ms* did not match the game.
- **Connections.** The second region works only on a balancer or a server, the replication only on the main database (`worksWith`), and Kafka must write to the database (`feeds`).
- **Open: Java.** Its text says that the garbage collector pauses in the middle of the launch, but no wave of this level has such a pause. The owner has not decided about the proposal of the balance report (P8: 250 ms more on launch day). So nothing is built in. With the 30 ms of wave 6 Java is at least no longer the cheap way: the cheapest build that wins costs $420 with Java and $405 without.

Mechanics: M1 Per-level catalog, M5 Failure of any role, M10 Zones, M11 Checkpoint questions. See the [catalog](../catalog.md#mechanics).

Related in this repo: [`designs/web-scale-out`](../../../catalog/system-design/designs/web-scale-out.yaml).

## Sources

| Source | Part | Used for | Status |
|---|---|---|---|
| [System Design Primer — Design a system that scales to millions of users on AWS](https://github.com/donnemartin/system-design-primer/blob/master/solutions/system_design/scaling_aws/README.md) (`primer-scaling-aws`) | All steps | order of the scaling steps | read |
| [Real-time Messaging](https://slack.engineering/real-time-messaging/) (`slack-realtime-messaging-2023`) | Regions | edge regions and draining | read |
| [Stack Overflow: The Architecture - 2016 Edition](https://nickcraver.com/blog/2016/02/17/stack-overflow-the-architecture-2016-edition/) (`stackoverflow-architecture-2016`) | Redundancy | second data center | read |
| [Netflix Open Connect](https://openconnect.netflix.com/en/) (`netflix-open-connect`) | Overview | content close to the viewer | read |
| [AWS Well-Architected Framework](https://docs.aws.amazon.com/wellarchitected/latest/framework/welcome.html) (`aws-well-architected`) | Reliability pillar | library entry | library entry, not read for this design |
| [System Design Interview (ByteByteGo online course)](https://bytebytego.com/courses/system-design-interview) (`bytebytego-sdi-course`) | Scale From Zero To Millions Of Users | chapter reference only | chapter title only |

Costs, capacities and event effects are game assumptions. They do not come from the sources.

[← The Strangler](26-monolith-split.md) · [All levels](../README.md)
