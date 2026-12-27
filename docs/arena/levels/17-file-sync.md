---
id: file-sync
number: 17
title: "File Sync"
titleTr: "Dosya Eşitleme"
tier: hard
stars: 4
track: media
status: new
difficulty: {concepts: 1, paths: 3, correctness: 2, failure: 1, latency: 2, budget: 2, score: 11}
budget: 180
latencyGoalMs: 340
cacheHit: 0.6
edgeShare: 0
drainSeconds: 0
catalog:
  new: [block-server, sync-notifier]
  known: [haproxy, node, go, redis, rabbitmq, minio, mysql, postgres, cassandra, cdn]
  decoys: [cassandra, cdn]
waves:
  - {requests: 150, seconds: 10, readShare: 0.65, spike: 1, reward: 35, event: campaign, label: "Monday drawings", up: 0.2, dv: 400}
  - {requests: 280, seconds: 10, readShare: 0.65, spike: 1.1, reward: 40, event: bigFile, label: "A 400 MB model", up: 0.25, dv: 700}
  - {requests: 420, seconds: 10, readShare: 0.65, spike: 1.15, reward: 50, event: offlineDevice, label: "Back from the building site", up: 0.3, dv: 1000}
  - {requests: 540, seconds: 10, readShare: 0.65, spike: 1.2, reward: 60, event: conflictEdit, label: "Two people, one plan", up: 0.25, dv: 1200}
  - {requests: 580, seconds: 10, readShare: 0.7, spike: 1.2, reward: 0, event: serverCrash, label: "Deadline night", up: 0.3, dv: 1300}
referenceRun:
  - {block-server: 1, minio: 1, node: 1, postgres: 1, sync-notifier: 1}
  - {}
  - {haproxy: 1, node: 1, rabbitmq: 1}
  - {redis: 1}
  - {block-server: 1, node: 1}
mechanics: [M1, M2, M3, M6, M7, M8, M9, M11]
sources: [dropbox-magic-pocket-2016, system-design-interview-v1, bytebytego-sdi-course]
---

# 17. File Sync

> One word changed in a 400 MB file. Please do not send 400 MB.

**Hard · ★★★★** · Media & files · new level · difficulty 11/18

| Budget | Waves | Latency goal | Money in total | Reference run spends |
|---|---|---|---|---|
| $180 | 5 | 340 ms | $365 | $330 |

## Story

An architecture office works on shared drawings. Everybody saves all the time, on three devices each.

## Goals

**What the player learns**

- Cut files into blocks. Only a changed block travels.
- Name a block after its hash and you store the same block once.
- File metadata needs transactions: a file must never point to blocks that are not there.

**Objectives**

- ★ Pass all 5 waves: no lost request, latency under the goal, all pass rules met.
- ★★ Do it for $330 or less.
- ★★★ The queue keeps the missed week: RabbitMQ runs before the laptop comes back (from wave 2 on).

## Target architecture

```mermaid
flowchart LR
  C[Devices] -->|metadata| LB[HAProxy] --> A[Servers] --> D[(PostgreSQL: files, versions)]
  A --> R[(Redis)]
  C ==>|changed blocks| B[Block servers] --> O[(Object storage)]
  A --> Q>Queue] --> N[Notifier] -.->|long poll| C
```

- **Blocks by hash.** Dropbox stores immutable blocks of up to 4 MB under the SHA-256 of their content. ([Inside the Magic Pocket](https://dropbox.tech/infrastructure/inside-the-magic-pocket))
- **Block first, index second.** A block counts as stored only after it is safe on disk; then the index entry is written. ([Inside the Magic Pocket](https://dropbox.tech/infrastructure/inside-the-magic-pocket))
- **Index in sharded SQL.** The map from hash to place is a sharded MySQL database, not a special product. ([Inside the Magic Pocket](https://dropbox.tech/infrastructure/inside-the-magic-pocket))

## Catalog

| Tool | Cost | Numbers | Role | |
|---|---|---|---|---|
| Block server | $35 | 40 block ops/s | Splits files into blocks, skips the blocks it already has, stores the rest. | **new** |
| Change notifier | $25 | 1500 waiting clients | Tells other devices that something changed, over a long poll. | **new** |
| HAProxy | $15 | 250 req/s · +6 ms · bots −70% | Spreads requests over servers and stops sending to the ones that fail health checks. |  |
| Node.js | $30 | 30 req/s · 55 ms · GC | Common and cheap; garbage collection can slow it. |  |
| Go | $45 | 45 req/s · 35 ms | Low base time, no GC penalty in this game. |  |
| Redis | $25 | 600 ops/s | Shared in-memory store: cache, sessions, counters. |  |
| RabbitMQ | $25 | 200 msg/s | Work queue: a message goes to one worker and is removed after the acknowledgement. |  |
| Object storage (MinIO / S3) | $20 | 300 objects/s · 15 ms | Keeps large bodies out of the database. The database only stores the path. |  |
| MySQL | $40 | 50 reads/s · 30 writes/s | Mid-price relational database. |  |
| PostgreSQL | $60 | 65 reads/s · 40 writes/s | Strong relational database with transactions and constraints. |  |

**Traps.** They are in the shop, they look useful, and they do not solve this level:

- **Apache Cassandra** ($75, 40 reads/s · 110 writes/s): Metadata must change in one step: new version, new block list. Without a transaction a half-saved file is possible.
- **Cloudflare CDN** ($50, 5000 req/s · +2 ms · bots −80%): Private files, a different one for each person. The edge would cache things nobody asks for twice.

## Waves

| # | Name | Requests | Peak/s | Reads | Reward | Event | Effect | Answer |
|---|---|---|---|---|---|---|---|---|
| 1 | Monday drawings | 150 | 15 | 65% | $35 | `campaign` Campaign links | write share +10 points; share `up` = 20%, 400 waiting devices | a database that takes writes; a cache does not help |
| 2 | A 400 MB model | 280 | 31 | 65% | $40 | `bigFile` A very large file | 25% of the requests are saves, one of them huge; share `up` = 25%, 700 waiting devices | blocks instead of whole files |
| 3 | Back from the building site | 420 | 48 | 65% | $50 | `offlineDevice` Offline device | a device comes back after a week; share `up` = 30%, 1000 waiting devices | a queue that keeps its changes |
| 4 | Two people, one plan | 540 | 65 | 65% | $60 | `conflictEdit` Two edits at once | two people save the same file; share `up` = 25%, 1200 waiting devices | keep both versions |
| 5 | Deadline night | 580 | 70 | 70% | – | `serverCrash` Server crash | the first application server is down; share `up` = 30%, 1300 waiting devices | one more server than the load needs |

## Load model

What each part has to carry, per second. Symbols are explained in the [README](../README.md#how-the-numbers-work).

| Symbol | Value |
|---|---|
| `pol` | `0 if n(sync-notifier) else 1` |
| `blk` | `6 if dial == "whole" else (1 if dial == "small" else 2)` |
| `rows` | `8 if dial == "small" else 1` |

| Part | Load |
|---|---|
| Application servers | `P·(1-up)·(1+3·pol)` |
| Database | reads `P·(1-up)·r·(1-hit)·(1+3·pol)`, writes `P·up·rows+P·(1-up)·w·.3` |
| Redis | `P·(1-up)·r·(1+3·pol)` |
| HAProxy | `P·(1-up)·(1+3·pol)` |
| Object storage (MinIO / S3) | `P·up·blk` |
| Block server | `P·up·blk` |
| Change notifier | `dv` |
| RabbitMQ | `P·up` |

`up` is the share of saves, `dv` the number of devices that wait for changes. Without the notifier each device asks for news: metadata requests ×4. Saves go straight from the client to the block server, so the balancer and the servers never see them; `rows` are the index entries of a save.

**Pass rules.** Besides capacity and latency the wave needs:

- Always: block servers and object storage. (`n(minio) and n(block-server)`)
- Wave 3: a queue and a notifier, so a device that was offline catches up. (`n(sync-notifier) and n(rabbitmq)`)
- Wave 4: a database with transactions, so that two edits become two versions. (`n(postgres) or n(mysql)`)

## Dial

**What travels when a file changes.** One setting, three choices. It costs nothing.

- **The whole file**: simple; each save costs 6 block operations. One block server is 116% full in wave 2, two are 109% full in wave 3.
- ✔ **Changed blocks (4 MB)**: each save costs 2 block operations.
- **Changed blocks (64 KB)**: each save costs 1 block operation, but it writes 8 rows. PostgreSQL is full in wave 2.

## Reference run

One way to win, bought wave by wave. No cards and no question rewards are counted.

| Wave | Buy | Spent / available | Fullest part | Latency | Why |
|---|---|---|---|---|---|
| 1 | Block server + Object storage (MinIO / S3) + Node.js + PostgreSQL + Change notifier | $170 / $180 | Servers 40% | 77 ms | Only blocks travel, and the notifier replaces constant polling. |
| 2 | nothing | $170 / $215 | Servers 77% | 170 ms | A large model is a list of blocks. Only the new ones are sent. |
| 3 | HAProxy + Node.js + RabbitMQ | $240 / $255 | PostgreSQL 79% | 174 ms | The laptop was offline for a week. The queue kept its messages. |
| 4 | Redis | $265 / $305 | Servers 81% | 233 ms | Both edits are saved as versions. The database makes sure that neither disappears. |
| 5 | Block server + Node.js | $330 / $365 | Change notifier 87% | 243 ms | A second block server for all the last-minute drawings, and a spare server for the crash. |

**Builds that lose**

- **Devices ask for changes** (HAProxy + 2× Node.js + PostgreSQL + Object storage (MinIO / S3) + Block server): fails in wave 2. Three of four requests ask "anything new?".
- **One block server on deadline night** (HAProxy + 3× Go + Redis + PostgreSQL + Object storage (MinIO / S3) + Block server + Change notifier + RabbitMQ): fails in wave 5. The drawings are cut and hashed on a single machine.

## Questions

### Entry question

> Deadline night: 70 requests per second, and almost one in three saves a drawing.  
> You have $180, 5 waves, and a 340 ms limit.  
> Someone moved one door in a 400 MB file. What do you send?

| Answer | Good | Reply |
|---|---|---|
| The whole file |  | The door arrives tomorrow, together with the rest of the house. |
| Only the changed blocks | ✔ | Yes. A few megabytes, and the rest is already there. |
| A photo of the door |  | Creative. The contractor builds from it. |

### Checkpoint after wave 2

> A laptop was offline for a week. How does it catch up?

| Answer | Good | Reply |
|---|---|---|
| A queue kept the changes for it | ✔ | Right. It reads what it missed, in order. |
| It uploads its old state |  | And the week is gone, for everybody. |
| It downloads everything again |  | It will catch up next week, then. |

### Checkpoint after wave 3

> Two people edit the same plan at the same time. What do you do with the second save?

| Answer | Good | Reply |
|---|---|---|
| The last one wins |  | And the first one finds out on the building site. |
| Refuse all edits for an hour |  | One hour before the deadline. Brave. |
| Keep both and show the conflict | ✔ | Good. Losing work quietly is the only wrong answer. |

## Cards

Level cards, offered next to the general ones:

- **Deduplicate across users**: the same block is stored once: storage and block load −25%.
- **Cold storage for old versions**: +$20 at once, old versions open slowly. It changes neither load nor latency.

## Ending

- **Won:** All plans are in sync. Even the one called “final_final_v7”.
- **Lost:** Somebody is still waiting for a drawing. Read the reason: is it the path of the metadata or the path of the blocks?

## Build notes

Two paths from one client: metadata and blocks. The notifier is limited by waiting devices, like the chat gateways. Numbers in `src/lib/game/levels/data/file-sync.ts`, texts in `src/lib/game/levels/file-sync.ts`, English in `src/i18n/en/levels/file-sync.json`, tests in `tests/arena/file-sync.test.ts`.

- **Links that count.** `wires` opens client → block server; the block server works only from there and only with MinIO behind it. Until the queue is there, the servers tell the notifier; RabbitMQ must have the notifier behind it.
- **Latency reserve.** Wave 5 has 580 requests, not 600. The reference run used 94% of the latency limit; now no wave goes above 262 ms of 340 ms with any of the eight seeds.
- **The dial works.** The load model had no dial. Now each option changes the jobs of the block server and the rows of the database. The dial starts at *The whole file*, which passes only wave 1 without cards.
- **The CDN is a trap again.** `edgeShare` was 0.5, so the CDN took a part of the reads, although the files are private. It is 0 now.
- **HAProxy and Redis** see only the metadata, because the blocks pass them by.
- **★★★.** "Nobody loses an edit" came with every win, because wave 4 asks for a database with transactions. A queue can keep the missed week only when it runs before the laptop comes back, so the star asks for RabbitMQ in wave 2. That costs the same $330 and works without cards: all three stars in one run.
- **MySQL** has transactions and passes the rule, but it is 96% full in wave 4 and 111% in wave 5. It wins only with the general card for indexes. The hint names PostgreSQL for this reason. It is no dead end: MySQL in wave 1, Redis already in wave 3, then in wave 4 MySQL sold for $20 and PostgreSQL bought. From there on the boards are those of the reference run, with $15 left at the end.
- **Losing builds.** *Devices ask for changes* named wave 3, but its two Go servers were already 3% too full in wave 2. Now it has two Node.js servers, which are 154% full in wave 2, and the money of wave 2 is enough for it.
- **Lost text.** It fits every way to lose: each part and each rule belongs to the metadata or to the blocks.

Mechanics: M1 Per-level catalog, M2 Traffic classes, M3 Asynchronous path, M6 Integrity counter, M7 Direct path, M8 Connection capacity, M9 Dial, M11 Checkpoint questions. See the [catalog](../catalog.md#mechanics).

Related in this repo: [`designs/file-storage`](../../../catalog/system-design/designs/file-storage.yaml).

## Sources

| Source | Part | Used for | Status |
|---|---|---|---|
| [Inside the Magic Pocket](https://dropbox.tech/infrastructure/inside-the-magic-pocket) (`dropbox-magic-pocket-2016`) | Design / Data model / Protocol | 4 MB immutable blocks, SHA-256 names, sharded MySQL index, write order | read |
| [System Design Interview – An Insider's Guide (Volume 1)](https://bytebytego.com/) (`system-design-interview-v1`) | Design Google Drive | chapter reference only | chapter title only |
| [System Design Interview (ByteByteGo online course)](https://bytebytego.com/courses/system-design-interview) (`bytebytego-sdi-course`) | S3-like Object Storage | chapter reference only | chapter title only |

Costs, capacities and event effects are game assumptions. They do not come from the sources.

[← Video Platform](16-video.md) · [All levels](../README.md) · [Web Crawler →](18-web-crawler.md)
