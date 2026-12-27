---
id: autocomplete
number: 15
title: "Search Suggestions"
titleTr: "Arama Önerileri"
tier: hard
stars: 2
track: data
status: existing
difficulty: {concepts: 2, paths: 2, correctness: 2, failure: 1, latency: 3, budget: 2, score: 12}
budget: 185
latencyGoalMs: 150
cacheHit: 0.85
edgeShare: 0.6
drainSeconds: 0
catalog:
  new: [trie-cache, trie-builder, mongodb]
  known: [cdn, haproxy, node, go, redis, kafka, postgres, elasticsearch]
  decoys: [postgres, elasticsearch]
waves:
  - {requests: 250, seconds: 10, readShare: 0.95, spike: 1, reward: 55, event: campaign, label: "Search box goes live"}
  - {requests: 450, seconds: 10, readShare: 0.95, spike: 1.1, reward: 55, event: coldCache, label: "New product names"}
  - {requests: 700, seconds: 10, readShare: 0.95, spike: 1.15, reward: 55, event: trending, label: "A film trailer"}
  - {requests: 950, seconds: 10, readShare: 0.95, spike: 1.2, reward: 55, event: serverCrash, label: "Sale preview"}
  - {requests: 1200, seconds: 10, readShare: 0.96, spike: 1.25, reward: 0, event: regionLag, label: "Black Friday"}
referenceRun:
  - {go: 1, mongodb: 1, trie-cache: 1}
  - {cdn: 1}
  - {haproxy: 1, kafka: 1, node: 1, redis: 1, trie-builder: 1}
  - {go: 1}
  - {node: 1}
mechanics: [M1, M2, M3, M11]
sources: [azure-pattern-cache-aside, primer-twitter, kafka-intro, bytebytego-sdi-course]
---

# 15. Search Suggestions

> An answer after every letter, before the next letter.

**Hard · ★★** · Data & search · existing level, redesigned · difficulty 12/18

| Budget | Waves | Latency goal | Money in total | Reference run spends |
|---|---|---|---|---|
| $185 | 5 | 150 ms | $405 | $360 |

## Story

A shop wants suggestions while people type. Each letter is a request, and a person types faster than your database thinks.

## Goals

**What the player learns**

- Prepare the answer for each prefix in advance. The request only picks it up.
- The write path is separate: collect the searches, count them later, build a new tree, then swap it.
- A sample of the searches is enough to rank them.

**Objectives**

- ★ Pass all 5 waves: no lost request, latency under the goal, all pass rules met.
- ★★ Do it for $380 or less.
- ★★★ Stay under 85 ms in the last wave.

## Target architecture

```mermaid
flowchart LR
  C[Typing] --> E[CDN] --> LB[HAProxy] --> A[Servers]
  A --> T[(Trie cache: prefix → top 5)]
  T -.->|miss| D[(MongoDB: prefixes)]
  A -.->|1 of 10 searches| K>Kafka: query log] --> B[Trie builder] --> D
  B -->|swap| T
```

- **Do the work before the read.** The timeline solution prepares each feed when a post is written, because reads are far more common. A list per prefix is the same idea. ([System Design Primer — Design the Twitter timeline and search](https://github.com/donnemartin/system-design-primer/blob/master/solutions/system_design/twitter/README.md))
- **Load the cache ahead.** If the whole answer set fits into memory, fill it at start and let nothing expire. ([Cache-Aside pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside))
- **Log first, count later.** Events stay in the log; the builder reads them at its own pace. ([Apache Kafka — Introduction](https://kafka.apache.org/intro))

## Catalog

| Tool | Cost | Numbers | Role | |
|---|---|---|---|---|
| Suggestion cache (trie) | $30 | 300 lookups/s | Each prefix already stores its top suggestions, so one lookup answers a key press. | **new** |
| Suggestion builder | $20 | rebuilds the trie | Counts sampled queries offline and publishes a new set of suggestions. | **new** |
| MongoDB | $35 | 45 reads/s · 35 writes/s | Document store; here it keeps the serialized trie. | **new** |
| Cloudflare CDN | $50 | 5000 req/s · +2 ms · bots −80% | Answers public, cacheable reads close to the user. Does nothing for writes or personal pages. |  |
| HAProxy | $15 | 250 req/s · +6 ms · bots −70% | Spreads requests over servers and stops sending to the ones that fail health checks. |  |
| Node.js | $30 | 30 req/s · 55 ms · GC | Common and cheap; garbage collection can slow it. |  |
| Go | $45 | 45 req/s · 35 ms | Low base time, no GC penalty in this game. |  |
| Redis | $25 | 600 ops/s | Shared in-memory store: cache, sessions, counters. |  |
| Apache Kafka | $35 | 400 msg/s · halves DB writes | Durable, partitioned log. Events stay after they are read, so many consumers can use them. |  |

**Traps.** They are in the shop, they look useful, and they do not solve this level:

- **PostgreSQL** ($60, 65 reads/s · 40 writes/s): `LIKE 'ab%'` works in the demo. With 90 prefixes per second it scans too much.
- **Elasticsearch** ($50, 60 queries/s · 90 docs/s): A fine search engine, but five times slower than a lookup for a list you already know.

## Waves

| # | Name | Requests | Peak/s | Reads | Reward | Event | Effect | Answer |
|---|---|---|---|---|---|---|---|---|
| 1 | Search box goes live | 250 | 25 | 95% | $55 | `campaign` Campaign links | write share +10 points | a database that takes writes; a cache does not help |
| 2 | New product names | 450 | 50 | 95% | $55 | `coldCache` Cold cache | cache hit rate −25 points | spare database capacity, or the warm-up card |
| 3 | A film trailer | 700 | 80 | 95% | $55 | `trending` New trend | a new word becomes the most wanted one | a query log and a tree that is rebuilt |
| 4 | Sale preview | 950 | 114 | 95% | $55 | `serverCrash` Server crash | the first application server is down | one more server than the load needs |
| 5 | Black Friday | 1200 | 150 | 96% | – | `regionLag` Far away users | +60 ms for every request that a CDN does not answer | short queues; a CDN in front |

## Load model

What each part has to carry, per second. Symbols are explained in the [README](../README.md#how-the-numbers-work).

| Symbol | Value |
|---|---|
| `O` | `(U·(1-r·edge)+B)` |
| `tr` | `1 if n(trie-cache) else 0` |
| `lg` | `.1 if n(trie-builder) else 1` |

| Part | Load |
|---|---|
| Application servers | `O` |
| Database | reads `O·r·(1-hit)·(1 if tr else 6)`, writes `O·.3·lg` |
| Cloudflare CDN | `RAW` |
| HAProxy | `RAW·(1-r·edge)` |
| Suggestion cache (trie) | `O·r` |
| Redis | `O·r` |
| Apache Kafka | `O·.1` |

Every third request ends in a real search that is worth counting. Counting them one by one is a write each; with the builder only one in ten is logged. A prefix that is not prepared costs 6 reads.

**Pass rules.** Besides capacity and latency the wave needs:

- Wave 3: a query log and a builder, so new trends show up. (`n(trie-builder) and n(kafka)`)

## Reference run

One way to win, bought wave by wave. No cards and no question rewards are counted.

| Wave | Buy | Spent / available | Fullest part | Latency | Why |
|---|---|---|---|---|---|
| 1 | Go + MongoDB + Suggestion cache (trie) | $110 / $185 | MongoDB 69% | 132 ms | Each prefix has a prepared list. The database only sees what is missing. |
| 2 | Cloudflare CDN | $160 / $240 | MongoDB 76% | 84 ms | Short prefixes are the same for everyone, so the edge answers half of them. |
| 3 | HAProxy + Apache Kafka + Node.js + Redis + Suggestion builder | $285 / $295 | Servers 69% | 78 ms | The log and the builder bring the film into the list within minutes. A second server needs the balancer. |
| 4 | Go | $330 / $350 | Servers 65% | 56 ms | Three servers, so two remain when one crashes. |
| 5 | Node.js | $360 / $405 | Servers 64% | 99 ms | Friends abroad add 60 ms to each request that the CDN does not answer. A fourth server keeps the queue short. |

**Builds that lose**

- **Search in the table** (HAProxy + 2× Go + Redis + PostgreSQL): fails in wave 2. Each letter starts a scan.
- **Never rebuild the tree** (Cloudflare CDN + HAProxy + 2× Go + MongoDB + Suggestion cache (trie)): fails in wave 3. Everyone types the name of the film. The box suggests a vacuum cleaner.

## Questions

### Entry question

> Black Friday: 150 requests per second, one for each letter somebody types.  
> You have $185, 5 waves, and a 150 ms limit.  
> The user has typed "te". Where do the five suggestions come from?

| Answer | Good | Reply |
|---|---|---|
| A search over all product names |  | By then they have typed "television" themselves. |
| A list that was prepared for "te" | ✔ | Yes. The work was done before they sat down. |
| The last thing they bought |  | They bought a television. They do not need another one. |

### Checkpoint after wave 2

> Each finished search tells you what people want. How do you count it?

| Answer | Good | Reply |
|---|---|---|
| Do not count |  | Then the box still suggests the hits of 2019. |
| Log a sample, count it later | ✔ | Right. The order of the top five is the same with one in ten. |
| Update the counter in the database at once |  | One write per search, while you try to answer in 150 ms. |

### Checkpoint after wave 3

> The new tree is ready. How does it go live?

| Answer | Good | Reply |
|---|---|---|
| Build a second one and switch | ✔ | Good. One moment old, next moment new. |
| Change the old one, entry by entry |  | For some minutes half the letters belong to another year. |
| Restart everything at noon |  | At noon people are shopping. |

## Cards

Level cards, offered next to the general ones:

- **Wait 50 ms between letters**: fast typers send fewer requests: −30%.
- **Longer TTL on the edge**: suggestions may be an hour old: `edgeShare` 0.6 → 0.8.

## Ending

- **Won:** The box knows what people want before they do. Slightly scary. Very fast.
- **Lost:** The suggestions came after the search. Count the milliseconds from door to answer.

## Build notes

`edgeShare` 0.6: short prefixes are the same for everyone, long ones are not. The builder is an offline path that never slows a request.

**Third star.** The CDN answers about half of the requests, and those do not wait for the distance: wave 5 has 99 ms, not 128. The limit is therefore 85 ms. The reference run does not reach it, and neither does its corrected order (87 ms). Two ways do, with every seed and without a card: only Go servers (three of them, and the CDN not before wave 4: 78 ms, $345 in total) or more servers than the load needs (six Node.js: 83 ms, $390, which costs the second star).

Mechanics: M1 Per-level catalog, M2 Traffic classes, M3 Asynchronous path, M11 Checkpoint questions. See the [catalog](../catalog.md#mechanics).

Related in this repo: [`designs/search-autocomplete`](../../../catalog/system-design/designs/search-autocomplete.yaml).

## Sources

| Source | Part | Used for | Status |
|---|---|---|---|
| [Cache-Aside pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside) (`azure-pattern-cache-aside`) | When to use: static data sets | load the whole set into the cache at start | read |
| [System Design Primer — Design the Twitter timeline and search](https://github.com/donnemartin/system-design-primer/blob/master/solutions/system_design/twitter/README.md) (`primer-twitter`) | Step 3: write path | work at write time, cheap reads | read |
| [Apache Kafka — Introduction](https://kafka.apache.org/intro) (`kafka-intro`) | Main concepts | log between fast writers and a slow reader | read |
| [System Design Interview (ByteByteGo online course)](https://bytebytego.com/courses/system-design-interview) (`bytebytego-sdi-course`) | Design A Search Autocomplete System | chapter reference only | chapter title only |

Costs, capacities and event effects are game assumptions. They do not come from the sources.

[← Leaderboard](14-leaderboard.md) · [All levels](../README.md) · [Video Platform →](16-video.md)
