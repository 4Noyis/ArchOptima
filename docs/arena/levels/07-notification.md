---
id: notification
number: 7
title: "Notification Hub"
titleTr: "Bildirim Merkezi"
tier: medium
stars: 1
track: messaging
status: new
difficulty: {concepts: 3, paths: 1, correctness: 1, failure: 2, latency: 1, budget: 1, score: 9}
budget: 150
latencyGoalMs: 400
cacheHit: 0.8
edgeShare: 0.5
drainSeconds: 10
catalog:
  new: [rabbitmq, worker-push, worker-mail, dlq, idem-store]
  known: [nginx, node, go, redis, mysql, kafka, java]
  decoys: [kafka, java]
waves:
  - {requests: 150, seconds: 10, readShare: 0.4, spike: 1, reward: 60, event: calm, label: "Order updates"}
  - {requests: 300, seconds: 10, readShare: 0.4, spike: 1, reward: 65, event: providerSlow, label: "Mail provider has a bad day"}
  - {requests: 450, seconds: 10, readShare: 0.4, spike: 1.05, reward: 70, event: poison, label: "Broken template"}
  - {requests: 600, seconds: 10, readShare: 0.4, spike: 1.1, reward: 75, event: workerCrash, label: "Deploy in the middle of a send"}
  - {requests: 760, seconds: 10, readShare: 0.4, spike: 1.15, reward: 0, event: bigNewsletter, label: "The big newsletter"}
referenceRun:
  - {mysql: 1, node: 1, rabbitmq: 1, worker-mail: 1, worker-push: 1}
  - {nginx: 1, node: 1, rabbitmq: 1}
  - {dlq: 1, redis: 1}
  - {idem-store: 1, node: 1, worker-push: 1}
  - {node: 1, worker-mail: 1}
mechanics: [M1, M2, M3, M4, M6, M11]
sources: [azure-pattern-competing-consumers, azure-pattern-queue-load-leveling, rabbitmq-tutorials, uber-push-platform-2020, bytebytego-sdi-course]
---

# 7. Notification Hub

> Say "accepted" now, deliver later, and never deliver twice.

**Medium · ★** · Messaging · new level · difficulty 9/18

| Budget | Waves | Latency goal | Money in total | Reference run spends |
|---|---|---|---|---|
| $150 | 5 | 400 ms | $420 | $350 |

## Story

Six teams send push messages and e-mails through you. The mail provider is slow on bad days, and marketing has no patience on any day.

## Goals

**What the player learns**

- A queue lets the API answer at once while workers do the slow part.
- One queue per channel: a slow mail provider must not block push messages.
- Queues deliver at least once. Workers must recognise a job they already did.

**Objectives**

- ★ Pass all 5 waves: no lost request, latency under the goal, all pass rules met.
- ★★ Do it for $380 or less.
- ★★★ Let no push message wait longer than 5 seconds: push workers at 75% load or less in every wave.

## Target architecture

```mermaid
flowchart LR
  S[Services] --> LB[Nginx] --> A[Notification API]
  A --> P[(MySQL + Redis: preferences)]
  A --> Q1>Push queue] --> W1[Push workers] --> X1{{APNs / FCM}}
  A --> Q2>Mail queue] --> W2[Mail workers] --> X2{{SMTP}}
  W1 & W2 --> I[(Idempotency store)]
  Q1 & Q2 -.->|keeps failing| DL>Dead letters]
```

- **Competing consumers.** Several workers read one queue; each message goes to one of them. Add workers when the backlog grows. ([Competing Consumers pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/competing-consumers))
- **Acknowledge after the work.** An unacknowledged message goes back to the queue when its worker dies, so the job is not lost but may run twice. ([RabbitMQ Tutorials](https://www.rabbitmq.com/tutorials))
- **Poison messages.** After a number of failed attempts, move the message to a dead-letter queue and watch that queue. ([Competing Consumers pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/competing-consumers))
- **Priorities and TTL in production.** Uber's push platform uses three priority buckets, a lifetime per message, at-least-once delivery and removal of duplicates. ([Uber's Real-Time Push Platform](https://www.uber.com/blog/real-time-push-platform/))

## Catalog

| Tool | Cost | Numbers | Role | |
|---|---|---|---|---|
| RabbitMQ | $25 | 200 msg/s | Work queue: a message goes to one worker and is removed after the acknowledgement. | **new** |
| Push worker | $20 | 20 jobs/s | Sends mobile notifications through APNs / FCM. | **new** |
| Mail worker | $20 | 20 jobs/s | Sends e-mail through an SMTP provider. | **new** |
| Dead-letter queue | $10 | holds failed messages | A message that keeps failing is moved here instead of blocking the workers. | **new** |
| Idempotency store | $15 | 500 keys/s | Remembers the ID of each finished operation, so a repeat does nothing. | **new** |
| Nginx | $10 | 170 req/s · +4 ms · bots −40% | Cheap reverse proxy and balancer with a weaker bot filter. |  |
| Node.js | $30 | 30 req/s · 55 ms · GC | Common and cheap; garbage collection can slow it. |  |
| Go | $45 | 45 req/s · 35 ms | Low base time, no GC penalty in this game. |  |
| Redis | $25 | 600 ops/s | Shared in-memory store: cache, sessions, counters. |  |
| MySQL | $40 | 50 reads/s · 30 writes/s | Mid-price relational database. |  |

**Traps.** They are in the shop, they look useful, and they do not solve this level:

- **Apache Kafka** ($35, 400 msg/s · halves DB writes): A log keeps every event for many readers. Here each job has one reader, and one bad message would hold up its whole partition.
- **Java (Spring Boot)** ($60, 65 req/s · 45 ms · GC): A bigger API server still waits for the mail provider if it sends mail itself.

## Waves

| # | Name | Requests | Peak/s | Reads | Reward | Event | Effect | Answer |
|---|---|---|---|---|---|---|---|---|
| 1 | Order updates | 150 | 15 | 40% | $60 | `calm` Quiet start | no special effect | time to learn the new parts |
| 2 | Mail provider has a bad day | 300 | 30 | 40% | $65 | `providerSlow` Slow mail provider | each mail job takes twice as long | a queue of its own for e-mails |
| 3 | Broken template | 450 | 47 | 40% | $70 | `poison` Poison message | one broken job fails again and again: +80% jobs | a dead-letter queue |
| 4 | Deploy in the middle of a send | 600 | 66 | 40% | $75 | `workerCrash` Worker crash | a worker dies after the work, before the acknowledgement | an idempotency store |
| 5 | The big newsletter | 760 | 87 | 40% | – | `bigNewsletter` Big newsletter | 60% of the jobs are e-mails | more mail workers; the queue covers the rest |

## Load model

What each part has to carry, per second. Symbols are explained in the [README](../README.md#how-the-numbers-work).

| Symbol | Value |
|---|---|
| `mail` | `.6 if event="bigNewsletter" else .35` |
| `now` | `.35 if card(priority) else mail` |
| `slow` | `(2 if event="providerSlow" else 1)·(.8 if card(prefetch) else 1)` |
| `pz` | `1.8 if (event="poison" and not n(dlq)) else 1` |

| Part | Load |
|---|---|
| Application servers | `P` |
| Database | reads `P·(1-hit)`, writes `0` |
| Redis | `P` |
| Nginx | `RAW` |
| RabbitMQ | `P` |
| Push worker | `job(P·(1-mail)·pz)` |
| Mail worker | `job(P·now·slow·pz)` |
| Idempotency store | `P` |

Jobs may finish after the wave: workers get 10 extra seconds to empty the queue. That is why they can be sized for half of the peak. A third of the jobs are e-mails, in the last wave 60%. During `providerSlow` a mail job takes twice as long.

**Pass rules.** Besides capacity and latency the wave needs:

- Always: a queue and workers for both channels. (`n(rabbitmq) and n(worker-push) and n(worker-mail)`)
- Wave 2: one queue per channel, so slow mail does not block push. (`n(rabbitmq)>=2`)
- Wave 3: a dead-letter queue for the broken template. (`n(dlq)`)
- Wave 4: an idempotency store, so a repeated job sends nothing. (`n(idem-store)`)

A worker counts only with a link from RabbitMQ, the dead-letter queue as well. The idempotency store needs a link from a worker. A RabbitMQ without a link to a worker stops the wave.

## Reference run

One way to win, bought wave by wave. No cards and no question rewards are counted.

| Wave | Buy | Spent / available | Fullest part | Latency | Why |
|---|---|---|---|---|---|
| 1 | MySQL + Node.js + RabbitMQ + Mail worker + Push worker | $135 / $150 | Servers 50% | 110 ms | The API stores the job and answers. Two workers do the slow part. |
| 2 | Nginx + Node.js + RabbitMQ | $200 / $210 | MySQL 60% | 144 ms | A second queue. Mail is late today, push is not. |
| 3 | Dead-letter queue + Redis | $235 / $275 | Servers 79% | 214 ms | The broken template fails five times and is put aside. Redis holds the user preferences. |
| 4 | Idempotency store + Node.js + Push worker | $300 / $345 | Servers 73% | 178 ms | A worker dies after sending, before the acknowledgement. The store knows that the job is done. |
| 5 | Node.js + Mail worker | $350 / $420 | Servers 73% | 178 ms | Six of ten jobs are e-mails today. A second mail worker empties the queue in time. |

**Builds that lose**

- **Servers send directly** (Nginx + Node.js + MySQL + Push worker + Mail worker): fails in wave 1. The workers get no jobs, because there is no queue between them and the servers.
- **One shared queue** (Nginx + 2× Node.js + Redis + MySQL + RabbitMQ + Push worker + Mail worker): fails in wave 2. Slow mail jobs fill the line, and push messages wait behind them.

## Questions

### Entry question

> The notification service gets 87 requests per second at the peak. More than half are e-mails.  
> You have $150, 5 waves, and a 400 ms limit.  
> The mail provider needs two seconds per message. What does your API do?

| Answer | Good | Reply |
|---|---|---|
| It waits for the provider |  | Two seconds per request. You have less than half of one. |
| It sends mails only at night |  | The password reset mail will arrive tomorrow, then. |
| It queues the job and answers at once | ✔ | Good. A worker talks to the provider, the caller moves on. |

### Checkpoint after wave 2

> A broken message crashes each worker that takes it. What now?

| Answer | Good | Reply |
|---|---|---|
| Empty the queue |  | It solves the problem, and deletes everybody else's messages. |
| Try again until it works |  | It will never work. It only takes one worker after another with it. |
| Move it aside after a few attempts | ✔ | Yes. The dead-letter queue keeps it for a human. |

### Checkpoint after wave 3

> A worker sent a push message and crashed before it could say so. What happens next?

| Answer | Good | Reply |
|---|---|---|
| The queue delivers the job again | ✔ | Right. So the next worker must check whether it was already done. |
| Nothing, the job is finished |  | The queue does not know that. Nobody told it. |
| The message is lost |  | The opposite: it comes back. |

## Cards

Level cards, offered next to the general ones:

- **Priority lane**: password resets overtake newsletters. The big newsletter goes out after the wave: the mail workers get 35% of the jobs in wave 5 and not 60%.
- **Prefetch = 1**: a worker takes one job at a time; slow jobs no longer pile up at one worker. Load of the mail workers −20%.

## Ending

- **Won:** Everybody got their message, exactly once. Marketing asks if twice is possible.
- **Lost:** Messages got stuck, or went out twice. Look at the fullest part first. Then check: does each job have a part, and each part the right link?

## Build notes

First level with an asynchronous path: jobs, workers, backlog, drain window. Numbers in `src/lib/game/levels/data/notification.ts`, texts in `src/lib/game/levels/notification.ts`, English in `src/i18n/en/levels/notification.json`, tests in `tests/arena/notification.test.ts`.

- **Links that count.** Without `worksWith` the level could be won with both workers linked to MySQL and the dead-letter queue linked to a server. Now the workers and the dead-letter queue work only with a link from RabbitMQ, and the idempotency store only with a link from a worker. An idle part does not meet a pass rule. With `feeds` a RabbitMQ works only when it passes its jobs on to a worker: before, a second queue that wrote to MySQL and fed no worker met the rule of wave 2.
- **Not checked.** The rule of wave 2 counts queues. It does not see whether each channel has its own: two queues that both feed both workers pass as well, and so do two queues that feed only push workers while a third one feeds the mail workers. The engine has no rule for that. The hint says what is meant: one RabbitMQ per channel, linked to its own worker.
- **Third star.** A wave lasts 10 seconds and the queue drains for 10 more. A worker at load `u` finishes its last job 10·(2u − 1) seconds after the wave, so 75% means 5 seconds. One push worker reaches 77% in wave 3. The star asks for the second push worker one wave earlier than the reference run buys it; the total stays at $350.
- **Cards.** The design had no numbers for the two cards. *Priority lane* saves the second mail worker of wave 5 (131% → 76% with one). *Prefetch = 1* takes 20% off the mail workers in all waves; the number is ours.
- **Servers send directly** already loses wave 1: the first rule holds in every wave. The design said wave 2.
- **Java.** It does the work of two Node.js servers, so it is a real server here and not a useless one. What it cannot do is replace the queue.
- **Lost text.** It names both kinds of damage and starts with the fullest part, because a wave can be lost through a rule or through a server that is too full.
- **Providers.** They are not on the board. The two channels are the push and the mail worker.

Mechanics: M1 Per-level catalog, M2 Traffic classes, M3 Asynchronous path, M4 External nodes, M6 Integrity counter, M11 Checkpoint questions. See the [catalog](../catalog.md#mechanics).

Related in this repo: [`designs/notification-system`](../../../catalog/system-design/designs/notification-system.yaml), [`designs/distributed-message-queue`](../../../catalog/system-design/designs/distributed-message-queue.yaml).

## Sources

| Source | Part | Used for | Status |
|---|---|---|---|
| [Competing Consumers pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/competing-consumers) (`azure-pattern-competing-consumers`) | Issues and considerations | idempotent handlers, poison messages, dead-letter queue | read |
| [Queue-Based Load Leveling pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/queue-based-load-leveling) (`azure-pattern-queue-load-leveling`) | Solution | size the workers for the average, not for the peak | read |
| [RabbitMQ Tutorials](https://www.rabbitmq.com/tutorials) (`rabbitmq-tutorials`) | Tutorial 2: Work queues | acknowledgements, durable queues, prefetch | read |
| [Uber's Real-Time Push Platform](https://www.uber.com/blog/real-time-push-platform/) (`uber-push-platform-2020`) | Delivery | priorities, TTL, at-least-once and deduplication | read |
| [System Design Interview (ByteByteGo online course)](https://bytebytego.com/courses/system-design-interview) (`bytebytego-sdi-course`) | Design A Notification System | chapter reference only | chapter title only |

Costs, capacities and event effects are game assumptions. They do not come from the sources.

[← Public API](06-public-api.md) · [All levels](../README.md) · [Photo Sharing →](08-photo-meta.md)
