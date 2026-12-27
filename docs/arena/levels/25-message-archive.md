---
id: message-archive
number: 25
title: "Message Archive"
titleTr: "Mesaj Arşivi"
tier: expert
stars: 5
track: data
status: new
difficulty: {concepts: 1, paths: 3, correctness: 3, failure: 3, latency: 3, budget: 1, score: 14}
budget: 190
latencyGoalMs: 190
cacheHit: 0.2
edgeShare: 0.5
drainSeconds: 0
catalog:
  new: [scylla, data-service]
  known: [envoy, node, go, mongodb, redis, cassandra]
  decoys: [mongodb, redis, cassandra]
waves:
  - {requests: 140, seconds: 10, readShare: 0.5, spike: 1, reward: 60, event: campaign, label: "A new community"}
  - {requests: 250, seconds: 10, readShare: 0.55, spike: 1.05, reward: 75, event: hotPartition, label: "An @everyone in a big channel"}
  - {requests: 360, seconds: 10, readShare: 0.5, spike: 1.1, reward: 90, event: nodeDown, label: "A node goes dark", nodedown: 1}
  - {requests: 460, seconds: 10, readShare: 0.55, spike: 1.15, reward: 100, event: tombstones, label: "A channel with deleted messages"}
  - {requests: 600, seconds: 10, readShare: 0.5, spike: 1.2, reward: 0, event: netSplit, label: "The network splits", nodedown: 1}
referenceRun:
  - {go: 1, scylla: 3}
  - {data-service: 1}
  - {envoy: 1, node: 1, scylla: 1}
  - {node: 2}
  - {node: 1, scylla: 1}
mechanics: [M1, M5, M6, M9, M10, M11]
sources: [amazon-dynamo-2007, discord-billions-messages-2017, discord-trillions-messages-2023, bytebytego-sdi-course]
---

# 25. Message Archive

> Trillions of small rows on a ring of machines, and one of them is always broken.

**Expert · ★★★★★** · Data & search · new level · difficulty 14/18

| Budget | Waves | Latency goal | Money in total | Reference run spends |
|---|---|---|---|---|
| $190 | 5 | 190 ms | $515 | $445 |

## Story

Every message ever sent must open in a blink. A single machine cannot hold them, and the machines you have fail in turns.

## Goals

**What the player learns**

- Consistent hashing: when a node joins or leaves, only its neighbours move data.
- With three copies, write to two and read from two: one of them always has the newest value.
- Choose the partition key so that no partition grows forever.

**Objectives**

- ★ Pass all 5 waves: no lost request, latency under the goal, all pass rules met.
- ★★ Do it for $445 or less.
- ★★★ No node of the ring is ever above 80%.

## Target architecture

```mermaid
flowchart LR
  C[Apps] --> E[Envoy] --> A[API servers] --> DS[Data services: same channel, same instance]
  DS --> N1((Node 1)) & N2((Node 2)) & N3((Node 3))
  N1 -.- N2 -.- N3 -.- N1
```

- **The ring.** Each node owns several places on a ring; a key goes to the next N nodes clockwise. New nodes take a little from everybody. ([Dynamo: Amazon's Highly Available Key-value Store (SOSP 2007)](https://www.allthingsdistributed.com/2007/10/amazons_dynamo.html))
- **R + W > N.** Dynamo often ran with three copies, two for a read and two for a write. ([Dynamo: Amazon's Highly Available Key-value Store (SOSP 2007)](https://www.allthingsdistributed.com/2007/10/amazons_dynamo.html))
- **Bucket by time.** Discord used (channel, about ten days) as the key to keep partitions under 100 MB. ([How Discord Stores Billions of Messages](https://discord.com/blog/how-discord-stores-billions-of-messages))
- **Ask once for many.** Discord's data services merge equal requests for the same row and send a channel always to the same instance. ([How Discord Stores Trillions of Messages](https://discord.com/blog/how-discord-stores-trillions-of-messages))

## Catalog

| Tool | Cost | Numbers | Role | |
|---|---|---|---|---|
| ScyllaDB node | $45 | 35 reads/s · 70 writes/s per node | One node of a ring. Data is spread and copied over the ring. | **new** |
| Data service (coalescing) | $30 | 200 req/s | Turns many identical reads at the same moment into one database query. | **new** |
| Envoy | $25 | 300 req/s · +4 ms · bots −50% | Layer-7 proxy that keeps long connections and can split traffic by weight. |  |
| Node.js | $30 | 30 req/s · 55 ms · GC | Common and cheap; garbage collection can slow it. |  |
| Go | $45 | 45 req/s · 35 ms | Low base time, no GC penalty in this game. |  |

**Traps.** They are in the shop, they look useful, and they do not solve this level:

- **MongoDB** ($35, 45 reads/s · 35 writes/s): Fine while the index fits into memory. Discord left it at about 100 million messages.
- **Redis** ($25, 600 ops/s): Everybody scrolls to another place in the history, so there is little to reuse. When thousands open one channel, the data service already merges the equal reads.
- **Apache Cassandra** ($75, 40 reads/s · 110 writes/s): One big box in this shop: no ring, and its garbage collector stops the world at the worst moment.

## Waves

| # | Name | Requests | Peak/s | Reads | Reward | Event | Effect | Answer |
|---|---|---|---|---|---|---|---|---|
| 1 | A new community | 140 | 14 | 50% | $60 | `campaign` Campaign links | write share +10 points | a database that takes writes; a cache does not help |
| 2 | An @everyone in a big channel | 250 | 26 | 55% | $75 | `hotPartition` Hot partition | thousands read the same partition: reads ×3 | a data service that merges equal requests |
| 3 | A node goes dark | 360 | 40 | 50% | $90 | `nodeDown` Node down | one database node is gone | three copies and quorum reads |
| 4 | A channel with deleted messages | 460 | 53 | 55% | $100 | `tombstones` Tombstones | scans over deleted rows: reads +50% | short time buckets |
| 5 | The network splits | 600 | 72 | 50% | – | `netSplit` Network split | one node cannot reach the others | write 2, read 2 of 3 |

## Load model

What each part has to carry, per second. Symbols are explained in the [README](../README.md#how-the-numbers-work).

| Symbol | Value |
|---|---|
| `hp` | `(1 if n(data-service) else (3 if event="hotPartition" else 1.5))` |
| `ts` | `(1.5 if event="tombstones" else 1)` |
| `ask` | `(2 if dial="w2r2" else 1)` |

| Part | Load |
|---|---|
| Application servers | `P` |
| Database ring | reads `P·r·ask·hp·ts`, writes `P·w·3` |
| Envoy | `RAW` |
| Data service (coalescing) | `P` |

Each write goes to three nodes, whatever the dial says. With *Write 2, read 2* each read asks two. So the ring works 2-3 times harder than one machine would, and in return a node may fail.

**Pass rules.** Besides capacity and latency the wave needs:

- Always: at least three nodes, one for each copy. (`n(scylla)>=3`)
- Wave 2: a data service that merges equal requests. (`n(data-service)`)
- Wave 3: no write waits for the node that is down. (`not n(scylla) or dial != "w3r1"`)
- Wave 5: no read is satisfied with one old copy. (`not n(scylla) or dial != "w1r1"`)
- Wave 5: no write waits for the node that is cut off. (`not n(scylla) or dial != "w3r1"`)

## Dial

**Copies to wait for (three copies in total).** One setting, three choices. It costs nothing.

- **Write 1, read 1**: fastest, but when the network splits a read may bring back an old message: wave 5 is lost.
- ✔ **Write 2, read 2**: always the newest value, and one node may fail. The ring gets twice the reads.
- **Write 3, read 1**: fast reads, but one broken node stops all writes: waves 3 and 5 are lost.

## Reference run

One way to win, bought wave by wave. No cards and no question rewards are counted.

| Wave | Buy | Spent / available | Fullest part | Latency | Why |
|---|---|---|---|---|---|
| 1 | Go + 3× ScyllaDB node | $180 / $190 | Servers 31% | 52 ms | Three nodes, three copies. The smallest ring that can lose one. |
| 2 | Data service (coalescing) | $210 / $250 | Servers 58% | 86 ms | Thousands open the same channel. The data service asks the ring once and answers everybody. |
| 3 | Envoy + Node.js + ScyllaDB node | $310 / $325 | Servers 66% | 145 ms | One node is gone. Two copies are still enough to read and to write. |
| 4 | 2× Node.js | $370 / $415 | ScyllaDB node 88% | 147 ms | Reading over deleted rows is slow. The bucket keeps the scan short. |
| 5 | Node.js + ScyllaDB node | $445 / $515 | ScyllaDB node 90% | 168 ms | The network splits. The larger side continues, the smaller one waits and catches up. |

**Builds that lose**

- **Two nodes** (Envoy + Go + 2× ScyllaDB node + Data service (coalescing)): fails in wave 1. Two machines cannot hold three copies.
- **No data service** (Envoy + Go + 4× ScyllaDB node): fails in wave 2. The same question, a thousand times, to the same three machines.

## Questions

### Entry question

> The message archive gets 72 requests per second, half of them are new messages.  
> You have $190, 5 waves, and a 190 ms limit. One machine will fail.  
> How do you spread the messages over the machines?

| Answer | Good | Reply |
|---|---|---|
| Message number modulo number of machines |  | Add one machine, and nearly every message has to move. |
| By date, one machine per year |  | This year's machine will work a lot. The others will sleep. |
| A ring, where each machine owns some parts | ✔ | Yes. A new machine takes a little from each, the rest stays. |

### Checkpoint after wave 1

> Three copies. How many must answer before a write counts?

| Answer | Good | Reply |
|---|---|---|
| All three |  | Then one broken machine stops everything. |
| One, that is fast |  | And if exactly that one burns, the message never existed. |
| Two, and reads ask two as well | ✔ | Right. The two groups always share one machine. |

### Checkpoint after wave 3

> All messages of a channel are in one partition. The channel is five years old. Problem?

| Answer | Good | Reply |
|---|---|---|
| Yes, so add a time bucket to the key | ✔ | Good. Each partition stops growing after some days. |
| No, order is good |  | It is a very orderly 40 GB. |
| Yes, so delete old messages |  | They will find the one that mattered. |

## Cards

Level cards, offered next to the general ones:

- **Hinted handoff**: a neighbour keeps the writes for a node that is down and hands them over when it returns. A write still waits for the same number of copies. The load stays the same, so the card gives $20.
- **Repair at night**: copies are compared in quiet hours, and old ones are renewed. It is too late for a node that is cut off during the day. The load stays the same, so the card gives $20.

## Ending

- **Won:** One node burned, one was cut off, and nobody lost a "good morning".
- **Lost:** The archive went silent, or it remembered wrong. Follow one message from the server to the ring, then count the copies you wait for.

## Build notes

Built: numbers in `src/lib/game/levels/data/message-archive.ts`, texts in `src/lib/game/levels/message-archive.ts`, English in `src/i18n/en/levels/message-archive.json`, tests in `tests/arena/message-archive.test.ts`.

- **The ring.** Equal nodes add up their capacity (`dbRing`). The number of nodes, not the type, is the purchase. In waves 3 and 5 one node is out for the whole wave. It is the one that was bought first, so wave 3 is no longer called "Node 2 goes dark".
- **Dial.** The level starts with *Write 3, read 1*. The sentences of the design are now pass rules. New is that *Write 3, read 1* also loses wave 5: a node is cut off there, so a write that waits for all copies cannot finish. A read that asks one copy costs the ring half as much. So *Write 1, read 1* is a cheap choice until wave 4; it only loses when the network splits.
- **Kinds of damage.** Fewer than three nodes: `lost`. No data service in wave 2, or writes that wait for a missing node: `down`. An old copy: `wrong`.
- **Balance.** The numbers for *Write 2, read 2* are those of the design. In wave 5 the reference run needs 168 ms; with seeds 1 to 8 at most 183 ms of 190. Wave 4 has 460 requests instead of 470: with 470 a build with one Node.js server less looked ready (186 ms) and lost one of the three traffic variations. Now it wins them all (171 ms, at most 183).
- **Parts that need a partner** (`worksWith`, `feeds`). The data service gets its reads from the servers and must ask the ring. Connected only to Envoy it has nothing to merge.
- **Cards.** Both have no effect on the numbers, so each gives $20. Their texts no longer promise one ("no repair time", "stale reads are impossible"), because the pass rules would break the promise.
- **Third star.** Nobody can add a node while a wave is running. The star now asks for a sixth node: the reference run is 88% full in wave 4 and 90% in wave 5. With one node more in each of them the ring stays at 70 and 72%, also when a node is missing, and without the last Node.js server this costs $460. That is too much for ★★ ($445). With *Application profiling* or *Donated server* one more Node.js is unnecessary: $430, all three stars. Without a card it works for exactly $445: only Node.js servers, and nodes five and six both in wave 4.

Mechanics: M1 Per-level catalog, M5 Failure of any role, M6 Integrity counter, M9 Dial, M10 Zones, M11 Checkpoint questions. See the [catalog](../catalog.md#mechanics).

Related in this repo: [`designs/key-value-store`](../../../catalog/system-design/designs/key-value-store.yaml).

## Sources

| Source | Part | Used for | Status |
|---|---|---|---|
| [Dynamo: Amazon's Highly Available Key-value Store (SOSP 2007)](https://www.allthingsdistributed.com/2007/10/amazons_dynamo.html) (`amazon-dynamo-2007`) | 4.2 Partitioning / 4.3 Replication / 4.5 Quorum | ring, virtual nodes, (N, R, W) | read |
| [How Discord Stores Billions of Messages](https://discord.com/blog/how-discord-stores-billions-of-messages) (`discord-billions-messages-2017`) | Data modeling / tombstones | bucketed keys, scans over deleted rows | read |
| [How Discord Stores Trillions of Messages](https://discord.com/blog/how-discord-stores-trillions-of-messages) (`discord-trillions-messages-2023`) | Data services / migration | request coalescing, hot partitions, p99 before and after | read |
| [System Design Interview (ByteByteGo online course)](https://bytebytego.com/courses/system-design-interview) (`bytebytego-sdi-course`) | Design Consistent Hashing / Design A Key-value Store | chapter reference only | chapter title only |

Costs, capacities and event effects are game assumptions. They do not come from the sources.

[← Ad Click Counter](24-ad-clicks.md) · [All levels](../README.md) · [The Strangler →](26-monolith-split.md)
