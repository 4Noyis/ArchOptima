---
id: news-feed
number: 9
title: "News Feed"
titleTr: "Haber Akışı"
tier: medium
stars: 3
track: messaging
status: existing
difficulty: {concepts: 1, paths: 2, correctness: 1, failure: 2, latency: 1, budget: 1, score: 8}
budget: 220
latencyGoalMs: 400
cacheHit: 0.65
edgeShare: 0
drainSeconds: 10
catalog:
  new: [fanout, neo4j]
  known: [haproxy, node, go, redis, rabbitmq, postgres, cassandra, cdn, replica]
  decoys: [cdn, replica]
waves:
  - {requests: 120, seconds: 10, readShare: 0.85, spike: 1, reward: 45, event: campaign, label: "Morning news"}
  - {requests: 280, seconds: 10, readShare: 0.85, spike: 1.1, reward: 40, event: bots, label: "Aggregator bots"}
  - {requests: 410, seconds: 10, readShare: 0.85, spike: 1.15, reward: 40, event: coldCache, label: "New feed algorithm"}
  - {requests: 540, seconds: 10, readShare: 0.86, spike: 1.2, reward: 35, event: celebrity, label: "A star joins"}
  - {requests: 640, seconds: 10, readShare: 0.88, spike: 1.25, reward: 0, event: dbBackup, label: "Breaking news"}
referenceRun:
  - {node: 1, postgres: 1}
  - {fanout: 1, haproxy: 1, neo4j: 1, node: 1, rabbitmq: 1, redis: 1}
  - {}
  - {node: 1}
  - {node: 1}
mechanics: [M1, M2, M3, M9, M11]
sources: [primer-twitter, linkedin-feed-2026, bytebytego-sdi-course]
---

# 9. News Feed

> Prepare each feed in advance, except for celebrities.

**Medium · ★★★** · Messaging · existing level, redesigned · difficulty 8/18

| Budget | Waves | Latency goal | Money in total | Reference run spends |
|---|---|---|---|---|
| $220 | 5 | 400 ms | $380 | $310 |

## Story

Every user sees a different front page. A star with millions of followers just joined, and she posts a lot.

## Goals

**What the player learns**

- Fan-out on write: copy a new post ID into each follower's feed, so opening the feed is one read.
- Fan-out on read: collect the posts when the feed is opened. Cheap to write, slow to read.
- The hybrid wins: push for normal users, pull for the few with a huge audience.

**Objectives**

- ★ Pass all 5 waves: no lost request, latency under the goal, all pass rules met.
- ★★ Do it for $310 or less.
- ★★★ In the wave the star joins, get every post into the feeds before the wave ends: fan-out workers at 50% load or less.

## Target architecture

```mermaid
flowchart LR
  C[Users] --> LB[HAProxy] --> A[Servers]
  A -->|new post| D[(PostgreSQL)]
  A -->|new post| Q>RabbitMQ] --> F[Fan-out workers]
  F -->|who follows?| G[(Neo4j)]
  F -->|post ID| R[(Redis: feeds)]
  A -->|open feed| R
```

- **The fan-out service is the bottleneck.** For a user with millions of followers it can take minutes. The reference solution skips such users and merges their posts when the feed is read. ([System Design Primer — Design the Twitter timeline and search](https://github.com/donnemartin/system-design-primer/blob/master/solutions/system_design/twitter/README.md))
- **Only IDs in the feed.** The feed in memory holds a few hundred post IDs per active user; the texts come from another store. ([System Design Primer — Design the Twitter timeline and search](https://github.com/donnemartin/system-design-primer/blob/master/solutions/system_design/twitter/README.md))
- **Feeds today.** In 2026 LinkedIn described one retrieval system with nearline pipelines that keep its index fresh within minutes. ([Engineering the next generation of LinkedIn's Feed](https://www.linkedin.com/blog/engineering/feed/engineering-the-next-generation-of-linkedins-feed))

## Catalog

| Tool | Cost | Numbers | Role | |
|---|---|---|---|---|
| Fan-out worker | $25 | 60 deliveries/s | Copies the ID of a new post into the feed of each follower. | **new** |
| Neo4j | $40 | 80 lookups/s | Graph database: who follows whom. | **new** |
| HAProxy | $15 | 250 req/s · +6 ms · bots −70% | Spreads requests over servers and stops sending to the ones that fail health checks. |  |
| Node.js | $30 | 30 req/s · 55 ms · GC | Common and cheap; garbage collection can slow it. |  |
| Go | $45 | 45 req/s · 35 ms | Low base time, no GC penalty in this game. |  |
| Redis | $25 | 600 ops/s | Shared in-memory store: cache, sessions, counters. |  |
| RabbitMQ | $25 | 200 msg/s | Work queue: a message goes to one worker and is removed after the acknowledgement. |  |
| PostgreSQL | $60 | 65 reads/s · 40 writes/s | Strong relational database with transactions and constraints. |  |
| Apache Cassandra | $75 | 40 reads/s · 110 writes/s | Wide-column store built for heavy writes. No multi-row transactions. |  |

**Traps.** They are in the shop, they look useful, and they do not solve this level:

- **Cloudflare CDN** ($50, 5000 req/s · +2 ms · bots −80%): Every page is personal, so the edge has nothing to reuse here.
- **Read replica** ($45, +90% reads · 0 writes): It makes the slow query available twice. It is still slow.

## Waves

| # | Name | Requests | Peak/s | Reads | Reward | Event | Effect | Answer |
|---|---|---|---|---|---|---|---|---|
| 1 | Morning news | 120 | 12 | 85% | $45 | `campaign` Campaign links | write share +10 points | a database that takes writes; a cache does not help |
| 2 | Aggregator bots | 280 | 31 | 85% | $40 | `bots` Bot scan | +35% traffic from bots | a filter at the entrance: CDN 80%, HAProxy 70%, Envoy 50%, Nginx 40% |
| 3 | New feed algorithm | 410 | 47 | 85% | $40 | `coldCache` Cold cache | cache hit rate −25 points | spare database capacity, or the warm-up card |
| 4 | A star joins | 540 | 65 | 86% | $35 | `celebrity` A star joins | one post has a huge number of receivers | leave stars out of the fan-out and merge on read |
| 5 | Breaking news | 640 | 80 | 88% | – | `dbBackup` Database backup | database capacity −25% | fewer reads through a cache, fewer writes through a queue |

## Load model

What each part has to carry, per second. Symbols are explained in the [README](../README.md#how-the-numbers-work).

| Symbol | Value |
|---|---|
| `pull` | `0 if (n(fanout) and n(rabbitmq) and n(neo4j) and n(redis) and dial!="pull") else 1` |
| `rd` | `P·r·(5·pull+(1-pull)·(1-hit)·(1.2 if dial="hybrid" else 1))` |
| `star` | `8 if (dial="push" and wave>=4) else 1` |
| `copies` | `0 if pull else P·w·10·star·(.6 if card(active) else 1)` |

| Part | Load |
|---|---|
| Application servers | `P` |
| Database | reads `rd`, writes `P·w` |
| Redis | `P·r+copies` |
| HAProxy | `RAW` |
| RabbitMQ | `P·w` |
| Fan-out worker | `job(copies)` |
| Neo4j | `P·w` |

A post is delivered to 10 followers on average, the same assumption the reference solution uses. The star joins in wave 4 and stays. Until the pipeline is complete, the feeds are pulled, whatever the dial says.

**Pass rules.** Besides capacity and latency the wave needs:

- Wave 2: a queue, fan-out workers, the follower graph and Redis for the feeds. (`n(rabbitmq) and n(fanout) and n(neo4j) and n(redis)`)

A fan-out worker counts only with a link from RabbitMQ. Neo4j and Redis count only with a link from a fan-out worker: it asks the one and writes the feeds into the other. A RabbitMQ without a link to a fan-out worker stops the wave.

## Dial

**How a new post reaches the feeds.** One setting, three choices. It costs nothing.

- **Push to everyone**: reads cost 1 lookup, but a star multiplies deliveries by 8. The game starts with this one.
- **Pull when opened**: no deliveries, but each feed view costs 5 database reads.
- ✔ **Hybrid**: push for normal users; star posts are merged on read (+20% reads).

## Reference run

One way to win, bought wave by wave. No cards and no question rewards are counted.

| Wave | Buy | Spent / available | Fullest part | Latency | Why |
|---|---|---|---|---|---|
| 1 | Node.js + PostgreSQL | $90 / $220 | PostgreSQL 77% | 164 ms | With a dozen readers per second it is fine to collect the posts on demand. |
| 2 | Fan-out worker + HAProxy + Neo4j + Node.js + RabbitMQ + Redis | $250 / $265 | Servers 57% | 119 ms | Now it is not. The real pipeline: queue, follower graph, workers. HAProxy keeps the aggregators out. |
| 3 | nothing | $250 / $305 | Servers 79% | 236 ms | The feeds are cold for a moment. The database covers for them, because each view needs one read and not five. |
| 4 | Node.js | $280 / $345 | Fan-out worker 76% | 181 ms | The star is not copied into every feed. Her posts are merged when a fan looks. |
| 5 | Node.js | $310 / $380 | PostgreSQL 93% | 278 ms | The backup slows the database. Feeds were written before anyone asked. |

**Builds that lose**

- **Collect posts when the feed opens** (HAProxy + 2× Go + Redis + PostgreSQL): fails in wave 2. Five reads per page view. The database gives up first.
- **CDN in front** (Cloudflare CDN + Go + Redis + PostgreSQL): fails in wave 2. Personal pages pass right through the edge, and each one still costs five reads.

## Questions

### Entry question

> Breaking news: 80 requests per second. Nearly nine of ten open a personal feed.  
> You have $220, 5 waves, and a 400 ms limit.  
> Each feed is different. How do you make it open fast?

| Answer | Good | Reply |
|---|---|---|
| Build it when the user opens it |  | You would search the posts of 300 friends while they wait. |
| Build it ahead, when somebody posts | ✔ | Right. Opening the feed is then a single read. |
| Cache one front page for all |  | Quick, cheap, and wrong for everyone. |

### Checkpoint after wave 3

> A star with five million followers joins. What happens to her posts?

| Answer | Good | Reply |
|---|---|---|
| Limit her to one post per day |  | Her lawyer will call you before the queue is empty. |
| Leave them out and merge them on read | ✔ | Yes. One extra read for the fans, no flood for the system. |
| Copy each into five million feeds |  | It takes minutes, and all other posts wait behind it. |

### Debrief

> What do you store in the feed cache?

| Answer | Good | Reply |
|---|---|---|
| Only the post IDs | ✔ | Correct. Small, and always up to date. |
| The full posts |  | Then an edited post must be fixed in thousands of feeds. |
| The finished HTML |  | Then every design change empties the cache. |

## Cards

Level cards, offered next to the general ones:

- **Active users only**: fan-out skips people who were away for 30 days: deliveries −40%, for the workers and for Redis.
- **Feed length 200**: a feed keeps at most 200 post IDs, so the feeds of more users fit into Redis: cache hit rate +5 points.

## Ending

- **Won:** The headline exploded, the page did not. The editor hides the exclamation marks now.
- **Lost:** The news was old before anyone saw it. Look at the fullest part, then count: the reads one feed view costs, and the copies one post needs.

## Build notes

Needs a multiplier on the async path (deliveries per post) and `edgeShare = 0`, so the CDN is a real trap. Numbers in `src/lib/game/levels/data/news-feed.ts`, texts in `src/lib/game/levels/news-feed.ts`, English in `src/i18n/en/levels/news-feed.json`, tests in `tests/arena/news-feed.test.ts`.

- **+20% reads.** The model used a factor of 1.1 while the dial said +20%. Now both say 1.2. The reference run still wins: PostgreSQL 93% in wave 5 (before: 88%), 278 ms (before: 218 ms), at most 319 ms with the spike of the worst seed.
- **The dial.** *Push* is free until wave 4 and even saves reads; then the same worker would need 605%. *Pull* loses in wave 2 at the latest. So the dial is a decision about the star, and the question after wave 3 prepares it.
- **Links that count.** The queue, the worker, the graph and Redis make one pipeline. Without `worksWith` and `feeds` they could stand on the board side by side, and a worker that wrote its copies nowhere won the level. Redis is now part of the rule of wave 2, so the cold cache of wave 3 always hits a part that is there.
- **Third star.** A wave lasts 10 seconds, so a worker at 50% finishes its last copy when the wave ends. The reference run has 76% in wave 4. A second fan-out worker ($335 in total, too much for ★★) or the card *Active users only* (45%) wins the star. All three stars in one run take the card. Star posts are not copied in the hybrid mode, so the old wording could not be measured.
- **CDN in front** already loses wave 2: PostgreSQL needs 228%, and the pipeline is missing. The design said wave 3.
- **Cassandra first** is tight but no dead end: its 40 reads per second need the whole pipeline in wave 1 ($220 of $220). Wave 1 pays $45 and wave 4 $35 (not $40 each), so exactly HAProxy and a second Node.js are affordable in wave 2. With $40 the run was lost there without a word.
- **Read replica.** It does help PostgreSQL in the last wave (93% to 80% for the fullest part). It does not save the pull build: 235% becomes 130% in wave 2, and the pipeline is still missing.
- **Lost text.** It starts with the fullest part, which can also be a server, and names the two numbers behind it: reads (pull) and copies (push).
- **Feed length 200** had no effect in the design. The memory of Redis is limited, so shorter feeds mean more feeds in it: hit rate 65% → 70%. The number on the screen rises too (`cacheHit` of the card).

Mechanics: M1 Per-level catalog, M2 Traffic classes, M3 Asynchronous path, M9 Dial, M11 Checkpoint questions. See the [catalog](../catalog.md#mechanics).

Related in this repo: [`designs/news-feed`](../../../catalog/system-design/designs/news-feed.yaml).

## Sources

| Source | Part | Used for | Status |
|---|---|---|---|
| [System Design Primer — Design the Twitter timeline and search](https://github.com/donnemartin/system-design-primer/blob/master/solutions/system_design/twitter/README.md) (`primer-twitter`) | Steps 1-4 | average fan-out of 10, fan-out bottleneck, merge posts of highly-followed users at serve time, inactive users | read |
| [Engineering the next generation of LinkedIn's Feed](https://www.linkedin.com/blog/engineering/feed/engineering-the-next-generation-of-linkedins-feed) (`linkedin-feed-2026`) | Retrieval and pipelines | one unified retrieval system, updates within minutes | read |
| [System Design Interview (ByteByteGo online course)](https://bytebytego.com/courses/system-design-interview) (`bytebytego-sdi-course`) | Design A News Feed System | chapter reference only | chapter title only |

Costs, capacities and event effects are game assumptions. They do not come from the sources.

[← Photo Sharing](08-photo-meta.md) · [All levels](../README.md) · [Concert Tickets →](10-ticketing.md)
