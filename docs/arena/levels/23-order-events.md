---
id: order-events
number: 23
title: "Order Events"
titleTr: "Sipariş Olayları"
tier: expert
stars: 3
track: messaging
status: new
difficulty: {concepts: 1, paths: 3, correctness: 3, failure: 3, latency: 2, budget: 2, score: 14}
budget: 195
latencyGoalMs: 240
cacheHit: 0.7
edgeShare: 0.5
drainSeconds: 10
catalog:
  new: [outbox-relay, saga]
  known: [envoy, node, go, redis, kafka, order-worker, idem-store, postgres, rabbitmq, cassandra]
  decoys: [rabbitmq, cassandra]
waves:
  - {requests: 140, seconds: 10, readShare: 0.7, spike: 1, reward: 50, event: campaign, label: "Four services"}
  - {requests: 240, seconds: 10, readShare: 0.7, spike: 1.1, reward: 50, event: brokerDown, label: "The event bus restarts"}
  - {requests: 340, seconds: 10, readShare: 0.7, spike: 1.15, reward: 50, event: serviceDown, label: "Shipping is asleep"}
  - {requests: 440, seconds: 10, readShare: 0.7, spike: 1.2, reward: 50, event: paymentRefused, label: "The card says no"}
  - {requests: 510, seconds: 10, readShare: 0.7, spike: 1.2, reward: 0, event: replay, label: "Read everything again"}
referenceRun:
  - {envoy: 1, go: 1, node: 1, postgres: 1}
  - {kafka: 1, order-worker: 1, outbox-relay: 1}
  - {redis: 1}
  - {node: 1, saga: 1}
  - {idem-store: 1, order-worker: 1}
mechanics: [M1, M2, M3, M5, M6, M11]
sources: [azure-pattern-publisher-subscriber, kafka-intro, slack-job-queue-2017, designing-data-intensive-applications, software-architecture-hard-parts]
---

# 23. Order Events

> Four services, one order, and no transaction that covers all of them.

**Expert · ★★★** · Messaging · new level · difficulty 14/18

| Budget | Waves | Latency goal | Money in total | Reference run spends |
|---|---|---|---|---|
| $195 | 5 | 240 ms | $395 | $350 |

## Story

Order, stock, payment and shipping are separate services now. When one of them sneezes, all of them stay in bed.

## Goals

**What the player learns**

- Writing to the database and sending an event are two steps. A crash in between loses one of them.
- Outbox: write the event into the same transaction, and let a relay send it.
- A saga undoes finished steps with opposite steps when a later one fails.

**Objectives**

- ★ Pass all 5 waves: no lost request, latency under the goal, all pass rules met.
- ★★ Do it for $350 or less.
- ★★★ Every order ends as "shipped" or "refunded" before the wave ends: order workers at 50% load or less in every wave.

## Target architecture

```mermaid
flowchart LR
  C[Buyers] --> E[Envoy] --> A[Order service]
  A -->|one transaction| D[(PostgreSQL: orders + outbox)]
  D --> OR[Outbox relay] --> K>Kafka]
  K --> S1[Stock] & S2[Payment] & S3[Shipping]
  SG[Saga] <--> K
  S1 & S2 & S3 --> I[(Idempotency store)]
  K --> R[(Redis: order status view)] --> A
```

- **Publish and subscribe.** Each subscriber gets its own copy and works when it can. The publisher does not know who listens. ([Publisher-Subscriber pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/publisher-subscriber))
- **Kafka keeps events.** Events stay after they are read, so a service that was down can catch up and a new one can start from the beginning. ([Apache Kafka — Introduction](https://kafka.apache.org/intro))
- **Same key, same order.** Events of one order go to one partition and stay in order. ([Apache Kafka — Introduction](https://kafka.apache.org/intro))
- **Queue in front of a fragile part.** Slack put Kafka in front of its job queue after a full Redis stopped everything. ([Scaling Slack's Job Queue](https://slack.engineering/scaling-slacks-job-queue/))

## Catalog

| Tool | Cost | Numbers | Role | |
|---|---|---|---|---|
| Outbox relay (CDC) | $20 | 80 events/s | Reads new rows from the outbox table and publishes them. | **new** |
| Saga orchestrator | $25 | 100 flows/s | Tracks a multi-service order and runs the undo steps when one fails. | **new** |
| Envoy | $25 | 300 req/s · +4 ms · bots −50% | Layer-7 proxy that keeps long connections and can split traffic by weight. |  |
| Node.js | $30 | 30 req/s · 55 ms · GC | Common and cheap; garbage collection can slow it. |  |
| Go | $45 | 45 req/s · 35 ms | Low base time, no GC penalty in this game. |  |
| Redis | $25 | 600 ops/s | Shared in-memory store: cache, sessions, counters. |  |
| Apache Kafka | $35 | 400 msg/s · halves DB writes | Durable, partitioned log. Events stay after they are read, so many consumers can use them. |  |
| Order worker | $20 | 20 orders/s | Writes accepted orders to the database at a steady pace. |  |
| Idempotency store | $15 | 500 keys/s | Remembers the ID of each finished operation, so a repeat does nothing. |  |
| PostgreSQL | $60 | 65 reads/s · 40 writes/s | Strong relational database with transactions and constraints. |  |

**Traps.** They are in the shop, they look useful, and they do not solve this level:

- **RabbitMQ** ($25, 200 msg/s): A message is gone once it is read. Four services and a replay need a log.
- **Apache Cassandra** ($75, 40 reads/s · 110 writes/s): The outbox trick needs one transaction over two tables.

## Waves

| # | Name | Requests | Peak/s | Reads | Reward | Event | Effect | Answer |
|---|---|---|---|---|---|---|---|---|
| 1 | Four services | 140 | 14 | 70% | $50 | `campaign` Campaign links | write share +10 points | a database that takes writes; a cache does not help |
| 2 | The event bus restarts | 240 | 26 | 70% | $50 | `brokerDown` Broker restart | events cannot be sent for a moment | an outbox in the database |
| 3 | Shipping is asleep | 340 | 39 | 70% | $50 | `serviceDown` Service down | shipping does not answer for a wave | events that wait in a log |
| 4 | The card says no | 440 | 53 | 70% | $50 | `paymentRefused` Payment refused | the third of four steps fails | a saga that undoes the first two |
| 5 | Read everything again | 510 | 61 | 70% | – | `replay` Replay | all events are read again: +60% jobs | an idempotency store |

## Load model

What each part has to carry, per second. Symbols are explained in the [README](../README.md#how-the-numbers-work).

| Symbol | Value |
|---|---|
| `sy` | `0 if (n(kafka) and n(order-worker)) else 1` |
| `again` | `(1.3 if card(compact) else 1.6) if event="replay" else 1` |

| Part | Load |
|---|---|
| Application servers | `P·(1+3·w·sy)` |
| Database | reads `P·r·(1-hit)`, writes `P·w·(1.4 if n(outbox-relay) else 1)` |
| Envoy | `RAW` |
| Redis | `P·r` |
| Apache Kafka | `P·w·4` |
| Outbox relay (CDC) | `P·w` |
| Saga orchestrator | `P·w` |
| Order worker | `job(P·w·2·again)` |
| Idempotency store | `P·w·3` |

In a synchronous chain the order service waits for three others: more load, and their waiting times add up. With events it only writes one row and one outbox line (40% more write work).

**Pass rules.** Besides capacity and latency the wave needs:

- Wave 2: an outbox, a relay and an event log, so no event is lost. (`n(outbox-relay) and n(kafka) and n(order-worker) and not n(cassandra)`)
- Wave 3: a status view that works while a service is down. (`n(kafka) and n(redis)`)
- Wave 4: a saga that gives the stock back when the card is refused. (`n(saga)`)
- Wave 5: a memory of processed events, so a replay changes nothing. (`n(idem-store)`)

A part counts only when its work reaches it: the outbox relay from PostgreSQL, Kafka from the outbox relay, the order worker from Kafka, the idempotency store from the order worker, the saga from a server, Kafka or the order worker, Redis from a server. A Kafka without a link to an order worker stops the wave.

## Reference run

One way to win, bought wave by wave. No cards and no question rewards are counted.

| Wave | Buy | Spent / available | Fullest part | Latency | Why |
|---|---|---|---|---|---|
| 1 | Envoy + Go + Node.js + PostgreSQL | $160 / $195 | Servers 51% | 205 ms | A small start. The order service still calls the others one by one. |
| 2 | Apache Kafka + Order worker + Outbox relay (CDC) | $235 / $245 | PostgreSQL 56% | 113 ms | The bus restarts. The events are safe in the outbox and leave a little later. |
| 3 | Redis | $260 / $295 | Servers 65% | 139 ms | Shipping sleeps for a wave. Its events wait in Kafka, and buyers see the status in the view. |
| 4 | Node.js + Saga orchestrator | $315 / $345 | Order worker 79% | 143 ms | The card is refused. The saga returns the stock and closes the order. |
| 5 | Idempotency store + Order worker | $350 / $395 | PostgreSQL 84% | 205 ms | The whole log is read again for a new report. The store knows every event, so nothing is shipped twice. |

**Builds that lose**

- **Call everybody in a row** (Envoy + 2× Go + PostgreSQL + Redis + Saga orchestrator): fails in wave 2. Nothing keeps the events while the bus restarts. One wave later shipping sleeps, so the order waits. So do all the others.
- **Send the event after the commit** (Envoy + Go + Node.js + PostgreSQL + Apache Kafka + Order worker): fails in wave 2. The bus was gone for a second. 40 orders exist that nobody else has heard of.

## Questions

### Entry question

> The shop takes 61 requests per second. Three of ten are orders that need four services.  
> You have $195, 5 waves, and a 240 ms limit.  
> The order is saved. How do the other three services learn about it?

| Answer | Good | Reply |
|---|---|---|
| The order service calls them one after the other |  | Then the slowest one decides, and the sleeping one decides for all. |
| It publishes an event, and they listen | ✔ | Yes. It does not even need to know who they are. |
| They read our database |  | Then a renamed column is an incident in four teams. |

### Checkpoint after wave 1

> The order is in the database. Then the server crashes, before it sends the event. How do you prevent this?

| Answer | Good | Reply |
|---|---|---|
| Write the event into the same transaction, send it from there | ✔ | Right. Both or none. The relay does the rest. |
| Crash less |  | I will note that in the runbook. |
| Send the event first |  | Then you announce orders that may not exist. |

### Checkpoint after wave 3

> Stock is reserved, then the payment is refused. What happens to the stock?

| Answer | Good | Reply |
|---|---|---|
| Roll back the transaction |  | Which one? There were four, in four databases. |
| It stays reserved, just in case |  | A warehouse full of things that nobody may buy. |
| A second step gives it back | ✔ | Good. A saga undoes with opposite steps. |

## Cards

Level cards, offered next to the general ones:

- **Schema registry**: a changed event cannot break its readers. No wave of this level has such an event: the card says so and gives $20 instead.
- **Compacted topic**: a replay reads only the last state of each order: replay load −50%. The replay adds 30% more jobs and not 60%.

## Ending

- **Won:** Every order has an end, and it is the same one in all four services. That is rarer than you think.
- **Lost:** Somewhere an order is paid and not shipped. Or it was shipped twice. Follow the steps one by one: which part was too slow, and which one was missing?

## Build notes

Events are tokens with a colour per order. The integrity counter shows orders whose state differs between two services. Numbers in `src/lib/game/levels/data/order-events.ts`, texts in `src/lib/game/levels/order-events.ts`, English in `src/i18n/en/levels/order-events.json`, tests in `tests/arena/order-events.test.ts`.

- **Links that count.** The path database → relay → Kafka → order worker is the lesson, so every part on it needs the link from the part before. Kafka fed by the servers alone stays idle: that is the event after the commit, which gets lost in wave 2. With RabbitMQ or Cassandra the path is broken too.
- **Call everybody in a row** already loses wave 2 through the outbox rule, and $225 is less than the $245 of that wave. The design said wave 3.
- **Third star.** A wave lasts 10 seconds, so order workers at 50% finish the last order when the wave ends. The reference run reaches 79% in wave 4. A second worker in wave 3 and a third one in wave 5 keep it at 49%, for $370 in total. That breaks ★★ ($350). With the free server of the card *Donated server* in place of the Node.js of wave 4 it is $340, and all three stars are possible. The state of a single order is not on the board, so the old wording could not be measured.
- **Compacted topic.** Only the extra jobs of the replay are halved. New orders still have to be processed.
- **Kafka and the database.** The shop says that Kafka halves the writes. That holds for writes that go through Kafka. Here the order and its event are in PostgreSQL before Kafka sees them, so nothing is saved, and the outbox row adds 40%.
- **Not checked.** Who writes the status view: Redis counts when a server reads it, also without a link from the order worker.
- **Lost text.** It fits the lost event, the missing undo step, the repeated one and a part that was too full.

Mechanics: M1 Per-level catalog, M2 Traffic classes, M3 Asynchronous path, M5 Failure of any role, M6 Integrity counter, M11 Checkpoint questions. See the [catalog](../catalog.md#mechanics).

Related in this repo: [`designs/event-driven-microservices`](../../../catalog/system-design/designs/event-driven-microservices.yaml).

## Sources

| Source | Part | Used for | Status |
|---|---|---|---|
| [Publisher-Subscriber pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/publisher-subscriber) (`azure-pattern-publisher-subscriber`) | Solution / Issues | copies per subscriber, order, idempotent handlers | read |
| [Apache Kafka — Introduction](https://kafka.apache.org/intro) (`kafka-intro`) | Main concepts | retention, partitions, keys | read |
| [Scaling Slack's Job Queue](https://slack.engineering/scaling-slacks-job-queue/) (`slack-job-queue-2017`) | Architecture | Kafka as a durable buffer in front of Redis | read |
| [Designing Data-Intensive Applications](https://dataintensive.net/) (`designing-data-intensive-applications`) | Book reference | transactions and event logs | library entry, not read for this design |
| [Software Architecture: The Hard Parts](https://www.oreilly.com/library/view/software-architecture-the/9781492086888/) (`software-architecture-hard-parts`) | Book reference | sagas and data ownership | library entry, not read for this design |

Costs, capacities and event effects are game assumptions. They do not come from the sources.

[← Payment System](22-ledger.md) · [All levels](../README.md) · [Ad Click Counter →](24-ad-clicks.md)
