---
id: photo-meta
number: 8
title: "Photo Sharing"
titleTr: "Fotoğraf Paylaşımı"
tier: medium
stars: 2
track: media
status: existing
difficulty: {concepts: 1, paths: 2, correctness: 1, failure: 1, latency: 1, budget: 1, score: 7}
budget: 195
latencyGoalMs: 400
cacheHit: 0.65
edgeShare: 0.5
drainSeconds: 10
catalog:
  new: [presigner, thumbnailer]
  known: [cdn, haproxy, node, go, redis, minio, rabbitmq, postgres, cassandra, java, replica]
  decoys: [java, replica]
waves:
  - {requests: 150, seconds: 10, readShare: 0.75, spike: 1, reward: 70, event: gcPause, label: "Upload hour", up: 0.12}
  - {requests: 260, seconds: 10, readShare: 0.75, spike: 1.1, reward: 70, event: bigUploads, label: "Holiday albums", up: 0.24}
  - {requests: 400, seconds: 10, readShare: 0.77, spike: 1.15, reward: 70, event: noisyNeighbor, label: "Filter trend", up: 0.12}
  - {requests: 560, seconds: 10, readShare: 0.77, spike: 1.2, reward: 70, event: serverCrash, label: "Bad release", up: 0.12}
  - {requests: 720, seconds: 10, readShare: 0.8, spike: 1.25, reward: 0, event: hotKey, label: "Celebrity photo", up: 0.1}
referenceRun:
  - {cassandra: 1, go: 1, minio: 1, presigner: 1}
  - {cdn: 1, rabbitmq: 1, thumbnailer: 1}
  - {haproxy: 1, node: 1, redis: 1}
  - {go: 1, node: 1}
  - {}
mechanics: [M1, M2, M3, M7, M9, M11]
sources: [azure-pattern-valet-key, primer-scaling-aws, cloudflare-what-is-cdn, system-design-interview-v1]
---

# 8. Photo Sharing

> Pictures are heavy. Keep them away from your servers.

**Medium · ★★** · Media & files · existing level, redesigned · difficulty 7/18

| Budget | Waves | Latency goal | Money in total | Reference run spends |
|---|---|---|---|---|
| $195 | 5 | 400 ms | $475 | $400 |

## Story

A photo club grew into a social network. Every upload squeezes through the same servers that count the likes.

## Goals

**What the player learns**

- Valet key: the server hands out a short-lived upload link, the client talks to storage directly.
- Slow work such as thumbnails runs in the background.
- Pictures are public and never change, so a CDN is the right place to serve them.

**Objectives**

- ★ Pass all 5 waves: no lost request, latency under the goal, all pass rules met.
- ★★ Do it for $400 or less.
- ★★★ No picture byte passes through an application server in any wave.

## Target architecture

```mermaid
flowchart LR
  C[App] -->|1. ask for a link| A[Servers]
  A --> K[Upload tokens]
  C ==>|2. upload directly| O[(Object storage)]
  O -.->|3. uploaded| Q>Queue] --> T[Thumbnail workers] --> O
  C ==>|view| E[CDN] --> O
  A --> R[(Redis)]
  A --> D[(Cassandra: likes, tags)]
```

- **Valet key.** The token allows one action on one object for a short time. Microsoft's sample is create-only and valid for about three minutes. ([Valet Key pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/valet-key))
- **Check after the upload.** A token cannot limit the size, so the file must be validated and scanned before use. ([Valet Key pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/valet-key))
- **Static files leave the web tier.** Moving static content to object storage and a CDN is one of the first scaling steps. ([System Design Primer — Design a system that scales to millions of users on AWS](https://github.com/donnemartin/system-design-primer/blob/master/solutions/system_design/scaling_aws/README.md))

## Catalog

| Tool | Cost | Numbers | Role | |
|---|---|---|---|---|
| Upload token service | $15 | 150 tokens/s | Hands out a short-lived, write-only link so the client uploads straight to storage. | **new** |
| Thumbnail worker | $25 | 12 images/s | Makes small versions of an uploaded picture in the background. | **new** |
| Cloudflare CDN | $50 | 5000 req/s · +2 ms · bots −80% | Answers public, cacheable reads close to the user. Does nothing for writes or personal pages. |  |
| HAProxy | $15 | 250 req/s · +6 ms · bots −70% | Spreads requests over servers and stops sending to the ones that fail health checks. |  |
| Node.js | $30 | 30 req/s · 55 ms · GC | Common and cheap; garbage collection can slow it. |  |
| Go | $45 | 45 req/s · 35 ms | Low base time, no GC penalty in this game. |  |
| Redis | $25 | 600 ops/s | Shared in-memory store: cache, sessions, counters. |  |
| Object storage (MinIO / S3) | $20 | 300 objects/s · 15 ms | Keeps large bodies out of the database. The database only stores the path. |  |
| RabbitMQ | $25 | 200 msg/s | Work queue: a message goes to one worker and is removed after the acknowledgement. |  |
| PostgreSQL | $60 | 65 reads/s · 40 writes/s | Strong relational database with transactions and constraints. |  |
| Apache Cassandra | $75 | 40 reads/s · 110 writes/s | Wide-column store built for heavy writes. No multi-row transactions. |  |

**Traps.** They are in the shop, they look useful, and they do not solve this level:

- **Java (Spring Boot)** ($60, 65 req/s · 45 ms · GC): Large bodies fill its memory, and garbage collection does the rest.
- **Read replica** ($45, +90% reads · 0 writes): Likes are writes. A replica does not take any.

## Waves

| # | Name | Requests | Peak/s | Reads | Reward | Event | Effect | Answer |
|---|---|---|---|---|---|---|---|---|
| 1 | Upload hour | 150 | 15 | 75% | $70 | `gcPause` Garbage collection | Node.js and Java lose 25% capacity and add 40 ms; share `up` = 12% | Go or Python, or spare capacity |
| 2 | Holiday albums | 260 | 29 | 75% | $70 | `bigUploads` Big uploads | the upload share doubles; share `up` = 24% | direct upload with a token; more workers |
| 3 | Filter trend | 400 | 46 | 77% | $70 | `noisyNeighbor` Noisy neighbour | application servers lose 15% capacity; share `up` = 12% | one more server |
| 4 | Bad release | 560 | 67 | 77% | $70 | `serverCrash` Server crash | the first application server is down; share `up` = 12% | one more server than the load needs |
| 5 | Celebrity photo | 720 | 90 | 80% | – | `hotKey` Hot key | hit rate +15 points with a cache; without one the database loses 15% of its reads; share `up` = 10% | connect all servers to the cache |

## Load model

What each part has to carry, per second. Symbols are explained in the [README](../README.md#how-the-numbers-work).

| Symbol | Value |
|---|---|
| `thr` | `(.3 if n(presigner) else 8)` |
| `img` | `0 if n(cdn) else 1.2` |
| `files` | `P·up·(3 if n(presigner) and dial != "minutes" else 1)` |

| Part | Load |
|---|---|
| Application servers | `P·(1-up)+P·up·thr+P·r·img` |
| Database | reads `P·r·(1-hit)`, writes `P·w` |
| Redis | `P·r` |
| HAProxy | `RAW` |
| Object storage (MinIO / S3) | `files·2` |
| Upload token service | `P·up` |
| RabbitMQ | `files` |
| Thumbnail worker | `job(files)` |

`up` is the share of uploads. An upload through a server costs as much as 8 requests, with a token 0.3. Without a CDN each page view loads 1.2 pictures from the servers.

**Pass rules.** Besides capacity and latency the wave needs:

- Always: object storage for the pictures. (`n(minio)`)
- Wave 2: a queue and a worker for thumbnails. (`n(thumbnailer) and n(rabbitmq)`)
- Always: an upload link with an end. (`not n(presigner) or dial != "forever"`)

## Dial

**Lifetime of the upload link.** One setting, three choices. It costs nothing.

- ✔ **3 minutes, one file**: a leaked link is useless soon.
- **1 day**: works, but a leaked link is used for spam: storage, queue and thumbnail worker get three times as many pictures.
- **No limit**: strangers fill your storage: every wave is lost while the token service is on the board.

## Reference run

One way to win, bought wave by wave. No cards and no question rewards are counted.

| Wave | Buy | Spent / available | Fullest part | Latency | Why |
|---|---|---|---|---|---|
| 1 | Apache Cassandra + Go + Object storage (MinIO / S3) + Upload token service | $155 / $195 | Servers 61% | 91 ms | Go signs the link; the picture never touches the server. No garbage collection to worry about. |
| 2 | Cloudflare CDN + RabbitMQ + Thumbnail worker | $255 / $265 | Apache Cassandra 60% | 100 ms | The CDN comes before the albums do. Thumbnails run in the background. |
| 3 | HAProxy + Node.js + Redis | $325 / $335 | Servers 83% | 249 ms | A second server for the filter trend, and Redis for the like counts. |
| 4 | Go + Node.js | $400 / $405 | Servers 68% | 158 ms | The first server crashes. The three others carry the load. |
| 5 | – | $400 / $475 | Servers 70% | 154 ms | Nothing to buy. The celebrity picture is served by the edge, the servers only count hearts. |

**Builds that lose**

- **Uploads through the servers** (Cloudflare CDN + HAProxy + 2× Go + Redis + Apache Cassandra + Object storage (MinIO / S3) + RabbitMQ + Thumbnail worker): fails in wave 3. Each upload blocks a server like eight normal requests.
- **No CDN** (HAProxy + 3× Go + Redis + Apache Cassandra + Object storage (MinIO / S3) + Upload token service + RabbitMQ + Thumbnail worker): fails in wave 4. The servers are busy delivering the same pictures.

## Questions

### Entry question

> The photo app expects 90 requests per second. One in ten is an upload of several megabytes.  
> You have $195, 5 waves, and a 400 ms limit.  
> How does the picture get into storage?

| Answer | Good | Reply |
|---|---|---|
| Into the database, as a blob |  | The database will remember that, for each query, forever. |
| Directly, with a short-lived link | ✔ | Yes. The server signs, storage does the lifting. |
| Through the application server |  | Then your server is a very expensive cable. |

### Checkpoint after wave 1

> Somebody posts an upload link in a public forum. What limits the damage?

| Answer | Good | Reply |
|---|---|---|
| It allows one new file and expires soon | ✔ | Good. By the time they read it, it is worth nothing. |
| The link is long and hard to guess |  | Nobody has to guess. It is in the forum. |
| We ask them to delete the post |  | They will. In a week. |

### Checkpoint after wave 3

> A bad release will take one server down. How many do you need?

| Answer | Good | Reply |
|---|---|---|
| One very strong server |  | And that is the one with the bad release. |
| Enough for the load |  | On paper it is right. Then one is missing. |
| Enough for the load, plus one | ✔ | Correct. The others carry on without a pause. |

## Cards

Level cards, offered next to the general ones:

- **Lazy thumbnails**: thumbnails are made on the first view; the thumbnail load halves.
- **Batch likes**: likes are written in groups: database writes −30%.

## Ending

- **Won:** The albums are safe, the hearts are counted. The club president liked my work. I did not like it back.
- **Lost:** The likes hang in the air. Read the reason first. Then ask yourself: are your servers still carrying pictures?

## Build notes

New: a second path that does not touch the servers (client → storage, client → CDN). Numbers in `src/lib/game/levels/data/photo-meta.ts`, texts in `src/lib/game/levels/photo-meta.ts`, English in `src/i18n/en/levels/photo-meta.json`, tests in `tests/arena/photo-meta.test.ts`.

- **Reference run.** The crash of wave 4 takes the server that was bought first, the Go server. Three servers then leave 103% on the weakest one and every seed loses. The Node.js server of wave 5 is now bought in wave 4; the total stays $400.
- **Links that count.** `wires` opens three arrows of the diagram: client → MinIO, CDN → MinIO, MinIO → RabbitMQ. MinIO works only with a link from the client, the token service only with one from a server, RabbitMQ only with one from MinIO or a server, and the thumbnail worker only behind RabbitMQ and with a link back to MinIO, where it puts the thumbnails.
- **The dial.** *1 day* is comfortable until wave 3 and breaks in wave 4 at the thumbnail worker (101%). A second worker carries it, for $25. *No limit* loses every wave, not only wave 2: with one wave it would have been harmless in the others. Without the token service there are no links, so the setting does nothing.
- **Third star.** The reference run buys the CDN in wave 2, so pictures pass through the server in wave 1. Buying CDN and token service at once needs Node.js in place of Go ($190 of $195) and ends at $385 with all three stars.
- **★★.** The limit is the cost of the reference run (it was $430).
- **Losing build.** *Uploads through the servers* used Nginx, which this shop does not sell. Now it is HAProxy; the wave is the same.
- **Java.** Not a dead end: the boards of the reference run also win with Java in place of Go, for $30 more, which is over the limit of ★★. With the token service no large body reaches a server, so the reason in the trap list holds only without it.
- **Not checked.** The game does not check that the CDN reads from MinIO. A server that reaches the database only through the token service counts as connected.
- **Lost text.** It fits every way to lose: first the reason, then the question about the servers.

Mechanics: M1 Per-level catalog, M2 Traffic classes, M3 Asynchronous path, M7 Direct path, M9 Dial, M11 Checkpoint questions. See the [catalog](../catalog.md#mechanics).

Related in this repo: [`designs/file-storage`](../../../catalog/system-design/designs/file-storage.yaml).

## Sources

| Source | Part | Used for | Status |
|---|---|---|---|
| [Valet Key pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/valet-key) (`azure-pattern-valet-key`) | Solution / Issues | token scope, lifetime, validation after upload | read |
| [System Design Primer — Design a system that scales to millions of users on AWS](https://github.com/donnemartin/system-design-primer/blob/master/solutions/system_design/scaling_aws/README.md) (`primer-scaling-aws`) | Users+ | static content to object storage | read |
| [What is a CDN?](https://www.cloudflare.com/learning/cdn/what-is-a-cdn/) (`cloudflare-what-is-cdn`) | Overview | further reading on CDNs | not readable for us (HTTP 403), further reading |
| [System Design Interview – An Insider's Guide (Volume 1)](https://bytebytego.com/) (`system-design-interview-v1`) | Design YouTube / Design Google Drive | chapter reference only | chapter title only |

Costs, capacities and event effects are game assumptions. They do not come from the sources.

[← Notification Hub](07-notification.md) · [All levels](../README.md) · [News Feed →](09-news-feed.md)
