---
id: ad-clicks
number: 24
title: "Ad Click Counter"
titleTr: "Reklam Tıklama Sayacı"
tier: expert
stars: 4
track: data
status: new
difficulty: {concepts: 2, paths: 2, correctness: 3, failure: 3, latency: 2, budget: 2, score: 14}
budget: 120
latencyGoalMs: 320
cacheHit: 0
edgeShare: 0.5
drainSeconds: 0
catalog:
  new: [aggregator, clickhouse, recompute]
  known: [collector, kafka, minio, idem-store, cassandra, redis, postgres]
  decoys: [redis, postgres]
waves:
  - {requests: 400, seconds: 10, readShare: 0.04, spike: 1, reward: 45, event: calm, label: "First campaigns"}
  - {requests: 700, seconds: 10, readShare: 0.04, spike: 1.05, reward: 50, event: duplicateEvents, label: "Nervous fingers"}
  - {requests: 1000, seconds: 10, readShare: 0.04, spike: 1.1, reward: 55, event: lateEvents, label: "A train leaves the tunnel"}
  - {requests: 1300, seconds: 10, readShare: 0.04, spike: 1.1, reward: 55, event: badFormula, label: "The formula was wrong"}
  - {requests: 1600, seconds: 10, readShare: 0.04, spike: 1.15, reward: 0, event: aggregatorCrash, label: "The big game", down_aggregator: 1}
referenceRun:
  - {clickhouse: 1, collector: 1}
  - {aggregator: 1, idem-store: 1, kafka: 1}
  - {collector: 1}
  - {aggregator: 1, minio: 1, recompute: 1}
  - {aggregator: 1}
mechanics: [M1, M3, M5, M6, M9, M11]
sources: [kafka-intro, influxdb-v2-docs, azure-pattern-sharding, designing-data-intensive-applications, bytebytego-sdi-course]
---

# 24. Ad Click Counter

> Each click is money. Count it once, count it on time, and be able to count again.

**Expert · ★★★★** · Data & search · new level · difficulty 14/18

| Budget | Waves | Latency goal | Money in total | Reference run spends |
|---|---|---|---|---|
| $120 | 5 | 320 ms for the live chart | $325 | $300 |

## Story

Advertisers pay per click and look at live numbers. Clicks arrive late, twice, or in the wrong minute.

## Goals

**What the player learns**

- There are two times: when the click happened, and when you saw it. Count by the first.
- A watermark says how long you wait for late events. It trades speed for accuracy.
- Keep the raw events. When the formula was wrong, you count again.

**Objectives**

- ★ Pass all 5 waves: no lost request, latency under the goal, all pass rules met.
- ★★ Do it for $300 or less.
- ★★★ No part is above 80% in any wave.

## Target architecture

```mermaid
flowchart LR
  B[Browsers] --> C[Collectors] --> K>Kafka: raw clicks]
  K --> AG[Aggregators: windows of 1 minute] --> CH[(ClickHouse)]
  AG --> I[(Seen click IDs)]
  K --> O[(Object storage: raw)] --> RC[Recompute] --> CH
  U[Advertisers] --> CH
```

- **Log between fast and slow.** Kafka keeps the clicks, so a crashed counter can continue where it stopped. ([Apache Kafka — Introduction](https://kafka.apache.org/intro))
- **Late data.** InfluxDB tasks use an offset to wait for late points before they summarize a window. The idea is the same. ([InfluxDB OSS v2 Documentation](https://docs.influxdata.com/influxdb/v2/))
- **Partition by ad.** A hash spreads the ads evenly, but one very popular ad still lands on one worker. ([Sharding pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/sharding))

## Catalog

| Tool | Cost | Numbers | Role | |
|---|---|---|---|---|
| Stream aggregator | $40 | 120 events/s | Counts events in one-minute windows by event time. | **new** |
| ClickHouse | $50 | 50 queries/s · 200 rows/s | Column store for large sums and filters. | **new** |
| Recalculation job | $20 | rebuilds from raw data | Replays raw events with fixed logic and overwrites wrong totals. | **new** |
| Metrics collector | $20 | 100 points/s | Pulls metrics from known targets and batches them. A target that stops answering is noticed. |  |
| Apache Kafka | $35 | 400 msg/s · halves DB writes | Durable, partitioned log. Events stay after they are read, so many consumers can use them. |  |
| Object storage (MinIO / S3) | $20 | 300 objects/s · 15 ms | Keeps large bodies out of the database. The database only stores the path. |  |
| Idempotency store | $15 | 500 keys/s | Remembers the ID of each finished operation, so a repeat does nothing. |  |
| Apache Cassandra | $75 | 40 reads/s · 110 writes/s | Wide-column store built for heavy writes. No multi-row transactions. |  |

**Traps.** They are in the shop, they look useful, and they do not solve this level:

- **Redis** ($25, 600 ops/s): A counter in memory is quick. After a restart it starts from zero, and so does your invoice.
- **PostgreSQL** ($60, 65 reads/s · 40 writes/s): One row per click, and a sum over a million rows for each chart.

## Waves

| # | Name | Requests | Peak/s | Reads | Reward | Event | Effect | Answer |
|---|---|---|---|---|---|---|---|---|
| 1 | First campaigns | 400 | 40 | 4% | $45 | `calm` Quiet start | no special effect | time to learn the new parts |
| 2 | Nervous fingers | 700 | 74 | 4% | $50 | `duplicateEvents` Duplicate events | one click in twenty arrives twice | a memory of click IDs |
| 3 | A train leaves the tunnel | 1000 | 110 | 4% | $55 | `lateEvents` Late events | 4% of the clicks arrive late | windows by event time with a watermark |
| 4 | The formula was wrong | 1300 | 143 | 4% | $55 | `badFormula` Wrong formula | a week of sums must be computed again | raw events and a recompute job |
| 5 | The big game | 1600 | 184 | 4% | – | `aggregatorCrash` Aggregator crash | one aggregator is down | a second one that continues from the log |

## Load model

What each part has to carry, per second. Symbols are explained in the [README](../README.md#how-the-numbers-work).

| Symbol | Value |
|---|---|
| `ag` | `1 if (n(aggregator) and n(kafka)) else 0` |

| Part | Load |
|---|---|
| Metrics collector | `P·.96` |
| Apache Kafka | `P·.96` |
| Stream aggregator | `P·.96·((n(aggregator)-1)/n(aggregator) if card="checkpoints" and event="aggregatorCrash" and n(aggregator)>1 else 1)` |
| Object storage (MinIO / S3) | `P·.2` |
| Idempotency store | `P·.96` |
| Database | reads `P·.04·(2.2 if ag else 18)·(1.5 if event="badFormula" else 1)`, writes `P·.96·(.12 if ag else 1)·(3 if event="badFormula" else 1)` |

With windows the live chart is as old as the dial says: +0, +60 or +400 ms. Only the sums are written (12% of the rows). During `badFormula` the recompute job writes the past again, next to the live numbers.

**Pass rules.** Besides capacity and latency the wave needs:

- Always: collectors at the entrance. (`n(collector)`)
- Wave 2: a memory of click IDs, so a double click counts once. (`n(idem-store)`)
- Wave 3: windows by event time, with some patience for late clicks. (`n(aggregator) and n(kafka)`)
- Wave 3: a window that stays open for late clicks. (`not n(aggregator) or dial != "0s"`)
- Wave 4: raw clicks and a job that counts them again. (`n(minio) and n(recompute)`)
- Always: a live chart that is not five minutes old. (`not n(aggregator) or dial != "5m"`)

## Dial

**How long to wait for late clicks (watermark).** One setting, three choices. It costs nothing.

- **0 seconds**: instant numbers, but clicks that arrive late are never counted: wave 3 is lost.
- ✔ **15 seconds**: nearly all clicks, numbers are a moment old.
- **5 minutes**: complete, but advertisers see the past: the live chart misses the latency limit.

## Reference run

One way to win, bought wave by wave. No cards and no question rewards are counted.

| Wave | Buy | Spent / available | Fullest part | Latency | Why |
|---|---|---|---|---|---|
| 1 | ClickHouse + Metrics collector | $70 / $120 | ClickHouse 77% | 50 ms | Raw clicks go straight into the column store. That works for one afternoon. |
| 2 | Stream aggregator + Idempotency store + Apache Kafka | $160 / $165 | Metrics collector 71% | 63 ms | The same click arrives twice. Its ID was seen before, so it is dropped. With a log and one-minute windows there is far less to write. |
| 3 | Metrics collector | $180 / $215 | Stream aggregator 88% | 65 ms | A thousand phones are back online. The window waits 15 seconds, and the clicks land in the right minute. |
| 4 | Stream aggregator + Object storage (MinIO / S3) + Recalculation job | $260 / $270 | Metrics collector 69% | 85 ms | The formula counted bots as customers. The raw clicks are read again, and the old numbers are replaced. |
| 5 | Stream aggregator | $300 / $325 | Metrics collector 88% | 71 ms | One aggregator crashes. The next one reads the log from the last checkpoint. |

**Builds that lose**

- **Count in Redis** (Metrics collector + Redis + Idempotency store + ClickHouse): fails in wave 2. The chart still counts raw clicks in ClickHouse, and the counter takes no work from it.
- **Keep only the sums** (2× Metrics collector + Apache Kafka + 2× Stream aggregator + Idempotency store + ClickHouse): fails in wave 4. The formula was wrong for a week. The clicks are gone, only the wrong sums are left.

## Questions

### Entry question

> During the big game 184 requests per second arrive, nearly all of them are clicks. Clicks are money.  
> You have $120, 5 waves, and a 320 ms limit for the live chart.  
> A click from 14:59 arrives at 15:01. In which hour does it count?

| Answer | Good | Reply |
|---|---|---|
| Neither, it is late |  | The advertiser is happy. Your boss is not. |
| 14:00, that is when it happened | ✔ | Right. Count by event time, and wait a little for the slow ones. |
| 15:00, that is when it arrived |  | Then a slow phone moves money from one invoice to the next. |

### Checkpoint after wave 2

> How long do you wait before you close a one-minute window?

| Answer | Good | Reply |
|---|---|---|
| Not at all |  | Fast and wrong. One phone in 25 is a little late. |
| Some seconds, and correct the rest later | ✔ | Good. You are quick for the chart and exact for the invoice. |
| Until every phone has answered |  | One of them is at the bottom of a lake. |

### Checkpoint after wave 3

> The formula was wrong for a week. What do you need now?

| Answer | Good | Reply |
|---|---|---|
| The raw clicks | ✔ | Yes. Sums cannot be un-summed. |
| A backup of the sums |  | You would have the wrong numbers twice. |
| An apology |  | Also yes. But first the raw clicks. |

## Cards

Level cards, offered next to the general ones:

- **Checkpoints every second**: the work of a crashed aggregator continues where it stopped; the others get no extra load.
- **Split the hot ad**: one very popular ad is counted by several workers. No wave has such an ad, so the load stays the same and the card gives $20.

## Ending

- **Won:** Live number and invoice agree. The advertisers complain about the price now. That is a good sign.
- **Lost:** The total is wrong, or it is late. Follow one click from the phone to the invoice, and you see where it gets lost or where it waits.

## Build notes

Built: numbers in `src/lib/game/levels/data/ad-clicks.ts`, texts in `src/lib/game/levels/ad-clicks.ts`, English in `src/i18n/en/levels/ad-clicks.json`, tests in `tests/arena/ad-clicks.test.ts`.

- **Dial.** The level starts at 0 seconds. That is fast and passes every wave but the third: there the clicks from the tunnel are missing (`lost`). The design had this sentence in the dial only; it is now a pass rule of its own. 15 seconds add 60 ms, which is the number of the reference run. 5 minutes add 400 ms, above the 320 ms goal with any build. A second new rule (`late`) gives the reason, because the general message would blame the fullest part.
- **Kinds of damage.** No collector: `lost`. A click counted twice: `duplicate`. A click in the wrong minute, or wrong sums that cannot be counted again: `wrong`.
- **Parts that need a partner** (`worksWith`, `feeds`). The collector gets the clicks from the clients. The aggregator reads from Kafka. Object storage only holds raw clicks when they come from Kafka or a collector, not from the aggregator, which only sends sums. The recalculation job needs the object storage. The idempotency store is asked by the collector or the aggregator. Collector, Kafka, aggregator and recalculation job must pass their data on, in the end to a database; before, an aggregator that wrote nowhere won the level.
- **Cards.** *Checkpoints every second*: with three aggregators the two that are left carry 59 clicks per second each instead of 88. With the card two aggregators are enough for the last wave (74% instead of 147%). A single aggregator still takes the level down when it crashes. *Split the hot ad* has no effect on the numbers, so it gives $20.
- **Third star.** The old text ("never more than 1% away from the final number") had no number in the game. The reference run is 88% full in waves 3 and 5. For the star, buy the second aggregator in wave 3 (one right answer pays for it) and a third collector in wave 5. Together with ★★ this needs *Checkpoints every second*: $280.
- **One final build.** Without cards only ClickHouse wins. Cassandra ($75) would need a higher budget (wave 2 costs $175 of $165) and loses one of the three traffic variations in wave 4 (92%). A second way would take two numbers, one of them in the shared text of the event, so it stays like this. A start with Cassandra must not be a dead end, though: without windows every chart query reads the raw clicks one by one (18 reads, not 12), so Cassandra already fails in wave 1 (107%), where it can still be sold at the full price.
- **Losing builds.** *Count in Redis* already loses wave 2 (141%).
- **Not built.** Tokens with a small clock, and a counter for the difference between the live sum and the true sum.

Mechanics: M1 Per-level catalog, M3 Asynchronous path, M5 Failure of any role, M6 Integrity counter, M9 Dial, M11 Checkpoint questions. See the [catalog](../catalog.md#mechanics).

Related in this repo: [`designs/ad-click-aggregation`](../../../catalog/system-design/designs/ad-click-aggregation.yaml), [`designs/distributed-message-queue`](../../../catalog/system-design/designs/distributed-message-queue.yaml).

## Sources

| Source | Part | Used for | Status |
|---|---|---|---|
| [Apache Kafka — Introduction](https://kafka.apache.org/intro) (`kafka-intro`) | Main concepts | retention, partitions | read |
| [InfluxDB OSS v2 Documentation](https://docs.influxdata.com/influxdb/v2/) (`influxdb-v2-docs`) | Tasks: offset | waiting for late data | read |
| [Sharding pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/sharding) (`azure-pattern-sharding`) | Hash strategy / hot spots | one hot key | read |
| [Designing Data-Intensive Applications](https://dataintensive.net/) (`designing-data-intensive-applications`) | Book reference | stream processing and event time | library entry, not read for this design |
| [System Design Interview (ByteByteGo online course)](https://bytebytego.com/courses/system-design-interview) (`bytebytego-sdi-course`) | Ad Click Event Aggregation | chapter reference only | chapter title only |

Costs, capacities and event effects are game assumptions. They do not come from the sources.

[← Order Events](23-order-events.md) · [All levels](../README.md) · [Message Archive →](25-message-archive.md)
