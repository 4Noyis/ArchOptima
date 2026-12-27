---
id: telemetry
number: 13
title: "Device Telemetry"
titleTr: "Cihaz Telemetrisi"
tier: medium
stars: 7
track: data
status: existing
difficulty: {concepts: 3, paths: 1, correctness: 2, failure: 2, latency: 0, budget: 1, score: 9}
budget: 100
latencyGoalMs: 500
cacheHit: 0.3
edgeShare: 0.5
drainSeconds: 0
catalog:
  new: [collector, influxdb, downsampler, alerting]
  known: [kafka, cassandra, redis, postgres]
  decoys: [redis, postgres]
waves:
  - {requests: 400, seconds: 10, readShare: 0.05, spike: 1, reward: 30, event: calm, label: "New sensors"}
  - {requests: 650, seconds: 10, readShare: 0.05, spike: 1.05, reward: 30, event: silentTarget, label: "Factory 12 goes quiet"}
  - {requests: 800, seconds: 10, readShare: 0.05, spike: 1.1, reward: 20, event: cardinality, label: "Somebody adds the serial number as a label"}
  - {requests: 1150, seconds: 10, readShare: 0.05, spike: 1.15, reward: 20, event: storeSlow, label: "Compaction in the store"}
  - {requests: 1450, seconds: 10, readShare: 0.05, spike: 1.2, reward: 0, event: alertStorm, label: "Heat wave"}
referenceRun:
  - {collector: 1, influxdb: 1}
  - {alerting: 1}
  - {downsampler: 1, kafka: 1}
  - {collector: 1}
  - {}
mechanics: [M1, M2, M5, M6, M11]
sources: [influxdb-v2-docs, influxdb-line-protocol, kafka-intro, bytebytego-sdi-course]
---

# 13. Device Telemetry

> Machines send small numbers all the time. One of them is important.

**Medium · ★★★★★★★** · Data & search · existing level, redesigned · difficulty 9/18

| Budget | Waves | Latency goal | Money in total | Reference run spends |
|---|---|---|---|---|
| $100 | 5 | 500 ms for dashboard and alert queries | $200 | $155 |

## Story

Machines in forty factories report temperature, speed and errors. Almost nobody looks at the numbers, until something burns.

## Goals

**What the player learns**

- Metrics are written in time order and almost never changed. A time-series database is built for this.
- Old data does not need every second. Downsample it.
- A monitoring system must notice silence too, not only bad numbers.

**Objectives**

- ★ Pass all 5 waves: no lost request, latency under the goal, all pass rules met.
- ★★ Do it for $175 or less.
- ★★★ No query takes more than 120 ms in any wave.

## Target architecture

```mermaid
flowchart LR
  M[Machines] --> C[Collectors] --> K>Kafka] --> T[(InfluxDB)]
  T --> DS[Downsampling] --> T
  AL[Alert engine] --> T
  AL --> P{{On-call person}}
  U[Dashboards] --> T
```

- **A store with opinions.** InfluxDB expects points in time order and restricts updates and deletes to keep writes and queries fast. ([InfluxDB OSS v2 Documentation](https://docs.influxdata.com/influxdb/v2/))
- **Downsampling as a task.** A scheduled task reads old points, takes the mean per hour and writes it to another bucket. ([InfluxDB OSS v2 Documentation](https://docs.influxdata.com/influxdb/v2/))
- **Pull or push.** A collector that pulls knows its targets, so it notices when one stops answering. (Our own reasoning, no source.)
- **Buffer in front of the store.** A log between collector and store prevents gaps when the store is slow. ([Apache Kafka — Introduction](https://kafka.apache.org/intro))

## Catalog

| Tool | Cost | Numbers | Role | |
|---|---|---|---|---|
| Metrics collector | $20 | 100 points/s | Pulls metrics from known targets and batches them. A target that stops answering is noticed. | **new** |
| InfluxDB | $50 | 30 queries/s · 150 points/s | Time-series database: fast ordered writes, weak at updates and deletes. | **new** |
| Downsampling task | $15 | keeps queries small | Rolls old points up into hourly means in a second bucket. | **new** |
| Alert engine | $15 | checks rules each minute | Runs rules on the stored metrics and calls the on-call person. | **new** |
| Apache Kafka | $35 | 400 msg/s · halves DB writes | Durable, partitioned log. Events stay after they are read, so many consumers can use them. |  |
| Apache Cassandra | $75 | 40 reads/s · 110 writes/s | Wide-column store built for heavy writes. No multi-row transactions. |  |

**Traps.** They are in the shop, they look useful, and they do not solve this level:

- **Redis** ($25, 600 ops/s): Reads are rare here. A cache has nothing to save.
- **PostgreSQL** ($60, 65 reads/s · 40 writes/s): It can store numbers with timestamps, but not at this speed.

## Waves

| # | Name | Requests | Peak/s | Reads | Reward | Event | Effect | Answer |
|---|---|---|---|---|---|---|---|---|
| 1 | New sensors | 400 | 40 | 5% | $30 | `calm` Quiet start | no special effect | time to learn the new parts |
| 2 | Factory 12 goes quiet | 650 | 68 | 5% | $30 | `silentTarget` Silent target | one factory stops sending | an alert for missing data |
| 3 | Somebody adds the serial number as a label | 800 | 88 | 5% | $20 | `cardinality` Label explosion | every point costs 60% more to write | batches through Kafka; drop the label |
| 4 | Compaction in the store | 1150 | 132 | 5% | $20 | `storeSlow` Slow store | the time-series store loses 25% capacity | a log in front of the store |
| 5 | Heat wave | 1450 | 174 | 5% | – | `alertStorm` Alert storm | twice as many rule queries, 40% more database queries | downsampled data |

## Load model

What each part has to carry, per second. Symbols are explained in the [README](../README.md#how-the-numbers-work).

| Symbol | Value |
|---|---|
| `old` | `1 if n(downsampler) else 1+.9·(i-1)` |
| `card` | `1.6 if event="cardinality" else 1` |
| `slo` | `.75 if event="storeSlow" else 1` |
| `ask` | `(1.5+ (2 if event="alertStorm" else 1))·2` |

| Part | Load |
|---|---|
| Metrics collector | `P·(1-.05)` |
| Database | reads `ask·old/slo`, writes `P·.95·card/slo·(.5 if n(kafka) else 1)` |
| Apache Kafka | `P·.95` |

The latency goal applies to dashboard and alert queries. Without downsampling each query gets 90% more expensive per wave, because it reads all old points. Kafka lets the store write in batches and halves the writes, as the shop says.

**Pass rules.** Besides capacity and latency the wave needs:

- Always: collectors between machines and store. (`n(collector)`)
- Wave 2: an alert engine that notices missing targets. (`n(alerting) and n(collector)`)
- Wave 4: a buffer, so no point is lost while the store is slow. (`n(kafka)`)
- Wave 5: an alert engine that runs the rules during the heat wave. (`n(alerting)`)

## Reference run

One way to win, bought wave by wave. No cards and no question rewards are counted.

| Wave | Buy | Spent / available | Fullest part | Latency | Why |
|---|---|---|---|---|---|
| 1 | Metrics collector + InfluxDB | $70 / $100 | InfluxDB 42% | 73 ms | One collector and a time-series database. No server, no cache. |
| 2 | Alert engine | $85 / $130 | InfluxDB 75% | 114 ms | The alert engine looks in the database for a factory that stopped writing. Factory 12 is back within minutes. |
| 3 | Downsampling task + Apache Kafka | $135 / $160 | Metrics collector 84% | 88 ms | The new label multiplies the number of series. Kafka turns single writes into batches, downsampling keeps the queries small. |
| 4 | Metrics collector | $155 / $180 | InfluxDB 78% | 124 ms | More machines, so a second collector. While the store is slow, Kafka keeps the points. |
| 5 | nothing | $155 / $200 | Metrics collector 83% | 125 ms | Many rules fire together. The averages are small, so the queries stay quick. |

**Builds that lose**

- **PostgreSQL for everything** (Metrics collector + PostgreSQL + Alert engine): fails in wave 1. 38 rows per second, and an index to update for each.
- **Keep every point forever** (2× Metrics collector + InfluxDB + Apache Kafka + Alert engine): fails in wave 4. Each chart reads weeks of raw seconds.

## Questions

### Entry question

> Machines in forty factories send 174 requests per second, and 95 of 100 are writes. Dashboards read a few.  
> You have $100, 5 waves, and a 500 ms limit for queries.  
> Which store do you choose?

| Answer | Good | Reply |
|---|---|---|
| Redis, it is the fastest |  | Fast at reading what was asked before. Here almost everything is a write. |
| PostgreSQL with an index on time |  | A good start for one factory. You have forty. |
| A time-series database | ✔ | Right. Ordered writes, queries by time range. That is all it wants. |

### Checkpoint after wave 1

> Factory 12 sends nothing any more, and no alarm goes off. Why?

| Answer | Good | Reply |
|---|---|---|
| The threshold is too high |  | There is no value to compare it with. |
| No data means no problem |  | Or no factory. |
| The rule only checks values that arrive | ✔ | Exactly. Silence needs its own alarm. |

### Checkpoint after wave 3

> The charts for "last year" are slow. What do you do with old data?

| Answer | Good | Reply |
|---|---|---|
| Keep hourly averages instead of seconds | ✔ | Good. The curve looks the same, at a small part of the cost. |
| Delete it |  | Then the question "was it like this last summer?" has no answer. |
| Buy a faster store |  | The faster one also reads the whole year again for each chart. |

## Cards

Level cards, offered next to the general ones:

- **Drop unused labels**: cardinality has no effect.
- **Batch size 500**: writes to the store −20%.

## Ending

- **Won:** Every number is stored. Nobody will look, but we know they are green.
- **Lost:** Points are missing, or an alarm came late. Follow the data from the machine to the on-call person, and find where it stops or piles up.

## Build notes

Built: numbers in `src/lib/game/levels/data/telemetry.ts`, texts in `src/lib/game/levels/telemetry.ts`, English in `src/i18n/en/levels/telemetry.json`, tests in `tests/arena/telemetry.test.ts`.

- **No classic servers.** Collectors take their place at the entrance; latency is measured for queries, not for writes.
- **Alert storm.** Of the 5 queries per second 3 come from dashboards and 2 from alert rules. The storm doubles the 2, so the store gets 7: 40% more in total. The texts name both numbers the same way.
- **Alert engine twice.** It is asked for in wave 2 and again in wave 5. Before, it could be sold after wave 2 and the alert storm was won without it.
- **Kafka halves the writes.** The first design said 55%, the shop says 50%. With 50%, Kafka alone wins wave 3 (91%, 248 ms, at most 269 ms with seeds 1 to 8), which is what the event recommends. The downsampling task is needed from wave 4 on, after the question about old data.
- **Two stores can win.** The budget is $100 and the last two rewards are $20, instead of $80 and $30. The money in total stays $200. InfluxDB runs as before, and Cassandra ($75) can now be bought in wave 1: it wins all waves without a card for $180, at 93% and 318 ms in wave 4. It misses the second star.
- **Kinds of damage.** No collector and no buffer: `lost`. No alert engine: `late`.
- **Parts that need a partner.** The alert engine and the downsampling task read stored points. They only count when they are connected to a database, not to Kafka or a collector (`worksWith`). A collector gets its data from the machines and must write to Kafka or to a database; Kafka gets it from a collector (or from the machines, and then the first rule fails) and must write to a database (`worksWith`, `feeds`).
- **Cards.** *Drop unused labels* takes the 60% of the label explosion away. *Batch size 500* multiplies the writes to the store by 0.8, on top of Kafka.
- **Third star.** The old text ("no alert is late") had no number. The reference run reaches 124 and 125 ms in waves 4 and 5, so the star asks for 120 ms and needs one good card: *Batch size 500* or the general card for query tuning.
- **Losing builds.** Both now name the first wave they lose. PostgreSQL is already 3% too small in wave 1, and Kafka does not save it: with it, it loses wave 3 at 189%.
- **Changed texts.** The first question now says "forty factories", because one reply counts on it. The Turkish title is new: the old one ("Analitik Toplama") described another job. "Buy a faster store" no longer says that it works: Cassandra without downsampling loses wave 4 too.

Mechanics: M1 Per-level catalog, M2 Traffic classes, M5 Failure of any role, M6 Integrity counter, M11 Checkpoint questions. See the [catalog](../catalog.md#mechanics).

Related in this repo: [`designs/metrics-monitoring`](../../../catalog/system-design/designs/metrics-monitoring.yaml).

## Sources

| Source | Part | Used for | Status |
|---|---|---|---|
| [InfluxDB OSS v2 Documentation](https://docs.influxdata.com/influxdb/v2/) (`influxdb-v2-docs`) | Design principles / Downsample data | ordered writes, restricted updates, tasks into a second bucket | read |
| [Line protocol (InfluxDB)](https://docs.influxdata.com/influxdb/cloud/reference/syntax/line-protocol/) (`influxdb-line-protocol`) | Tags and fields | what a label is, and why too many are expensive | library entry, not read for this design |
| [Apache Kafka — Introduction](https://kafka.apache.org/intro) (`kafka-intro`) | Main concepts | a durable log between fast writers and a slow store | read |
| [System Design Interview (ByteByteGo online course)](https://bytebytego.com/courses/system-design-interview) (`bytebytego-sdi-course`) | Metrics Monitoring and Alerting System | chapter reference only | chapter title only |

Costs, capacities and event effects are game assumptions. They do not come from the sources.

[← Nearby Rides](12-nearby.md) · [All levels](../README.md) · [Leaderboard →](14-leaderboard.md)
