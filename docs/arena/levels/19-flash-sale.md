---
id: flash-sale
number: 19
title: "Flash Sale"
titleTr: "Flaş İndirim"
tier: hard
stars: 6
track: money
status: existing
difficulty: {concepts: 3, paths: 2, correctness: 2, failure: 2, latency: 1, budget: 2, score: 12}
budget: 75
latencyGoalMs: 400
cacheHit: 0.6
edgeShare: 0.5
drainSeconds: 10
catalog:
  new: [pod-router, autoscaler, stock-counter, order-worker]
  known: [cdn, node, go, redis, rabbitmq, mysql, cassandra, replica, java]
  decoys: [replica, java]
waves:
  - {requests: 150, seconds: 10, readShare: 0.8, spike: 1, reward: 70, event: campaign, label: "A normal Tuesday"}
  - {requests: 300, seconds: 10, readShare: 0.8, spike: 1.1, reward: 70, event: noisyShop, label: "One shop gets loud", noise: 0.6}
  - {requests: 460, seconds: 10, readShare: 0.75, spike: 1.2, reward: 70, event: bots, label: "Sneaker bots"}
  - {requests: 640, seconds: 10, readShare: 0.7, spike: 1.25, reward: 70, event: oversell, label: "Five hundred pairs"}
  - {requests: 800, seconds: 10, readShare: 0.7, spike: 1.4, reward: 0, event: serverCrash, label: "Noon"}
referenceRun:
  - {mysql: 1, node: 1}
  - {autoscaler: 1, pod-router: 1}
  - {cdn: 1, node: 1}
  - {order-worker: 1, rabbitmq: 1, stock-counter: 1}
  - {node: 2}
mechanics: [M1, M2, M3, M6, M9, M10, M11]
sources: [shopify-pods-2018, azure-pattern-queue-load-leveling, kubernetes-docs, bytebytego-sdi-course]
---

# 19. Flash Sale

> A thousand shops, one of them has a sale, and nobody else should feel it.

**Hard · ★★★★★★** · Money & orders · existing level, redesigned · difficulty 12/18

| Budget | Waves | Latency goal | Money in total | Reference run spends |
|---|---|---|---|---|
| $75 | 5 | 400 ms | $355 | $330 |

## Story

A shoe shop on your platform starts its sale at noon. Five hundred pairs, ten thousand buyers. The other shops just want a normal day.

## Goals

**What the player learns**

- Pods: give groups of shops their own data stores, so one failure stays small.
- Check the stock in one atomic step in memory. Write the order afterwards.
- Autoscaling reacts after the load arrives. For a sale with a date, scale before.

**Objectives**

- ★ Pass all 5 waves: no lost request, latency under the goal, all pass rules met.
- ★★ Do it for $330 or less.
- ★★★ No shop waits longer than 200 ms in any wave.

## Target architecture

```mermaid
flowchart LR
  C[Buyers] --> E[CDN] --> PR[Pod router]
  PR --> A1[Servers, pod 1] --> D[(MySQL)]
  PR --> A2[Servers, pod 2] --> D
  A1 & A2 --> SC[(Stock counter)]
  SC -->|got one| Q>RabbitMQ] --> OW[Order workers] --> D
```

- **Pods, not only shards.** After sharding, one broken shard still hurt every shop at Shopify. Pods isolate all data stores of a group of shops. ([A Pods Architecture To Allow Shopify To Scale](https://shopify.engineering/a-pods-architecture-to-allow-shopify-to-scale))
- **A router in front.** A component in the load balancer finds the pod of a shop and marks the request with it. ([A Pods Architecture To Allow Shopify To Scale](https://shopify.engineering/a-pods-architecture-to-allow-shopify-to-scale))
- **Queue the orders.** Take the order fast, write it at the speed of the database. ([Queue-Based Load Leveling pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/queue-based-load-leveling))

## Catalog

| Tool | Cost | Numbers | Role | |
|---|---|---|---|---|
| Pod router | $30 | 250 req/s · +3 ms | Looks at the shop and sends the request to that shop's own pod. | **new** |
| Autoscaler | $25 | +1 server per type after 3 s | Adds servers when load rises. New ones need a moment before they can help. | **new** |
| Stock counter | $20 | 400 decrements/s | One atomic decrement per order; it can never go below zero. | **new** |
| Order worker | $20 | 20 orders/s | Writes accepted orders to the database at a steady pace. | **new** |
| Cloudflare CDN | $50 | 5000 req/s · +2 ms · bots −80% | Answers public, cacheable reads close to the user. Does nothing for writes or personal pages. |  |
| Node.js | $30 | 30 req/s · 55 ms · GC | Common and cheap; garbage collection can slow it. |  |
| Go | $45 | 45 req/s · 35 ms | Low base time, no GC penalty in this game. |  |
| Redis | $25 | 600 ops/s | Shared in-memory store: cache, sessions, counters. |  |
| RabbitMQ | $25 | 200 msg/s | Work queue: a message goes to one worker and is removed after the acknowledgement. |  |
| MySQL | $40 | 50 reads/s · 30 writes/s | Mid-price relational database. |  |
| Apache Cassandra | $75 | 40 reads/s · 110 writes/s | Wide-column store built for heavy writes. No multi-row transactions. |  |

**Traps.** They are in the shop, they look useful, and they do not solve this level:

- **Read replica** ($45, +90% reads · 0 writes): More copies to read from. The sale is a fight about writes.
- **Java (Spring Boot)** ($60, 65 req/s · 45 ms · GC): One strong server for all shops, and one noisy shop is enough to fill it.

## Waves

| # | Name | Requests | Peak/s | Reads | Reward | Event | Effect | Answer |
|---|---|---|---|---|---|---|---|---|
| 1 | A normal Tuesday | 150 | 15 | 80% | $70 | `campaign` Campaign links | write share +10 points | a database that takes writes; a cache does not help |
| 2 | One shop gets loud | 300 | 33 | 80% | $70 | `noisyShop` Loud shop | one tenant adds 60% load | a pod router that isolates tenants |
| 3 | Sneaker bots | 460 | 55 | 75% | $70 | `bots` Bot scan | +35% traffic from bots | a filter at the entrance: CDN 80%, HAProxy 70%, Envoy 50%, Nginx 40% |
| 4 | Five hundred pairs | 640 | 80 | 70% | $70 | `oversell` Last pairs | two buyers want the last item | one atomic stock counter |
| 5 | Noon | 800 | 112 | 70% | – | `serverCrash` Server crash | the first application server is down | one more server than the load needs |

## Load model

What each part has to carry, per second. Symbols are explained in the [README](../README.md#how-the-numbers-work).

| Symbol | Value |
|---|---|
| `U`, `B` | ·`.8` with the card *Virtual queue for the sale*, also in `RAW` |
| `O` | `(U·(1-r·edge)+B)` |
| `iso` | `1 if n(pod-router) else 0` |
| `nz` | `(0 if iso else (noise if event="noisyShop" else .25))` |
| `scaled` | `.7` with an autoscaler that is not switched off (`.6` with the card *Rehearsal*), else `1` |
| `q` | `1 if (n(rabbitmq) and n(order-worker)) else 0` |

| Part | Load |
|---|---|
| Application servers | `O·(1+nz)·scaled` |
| Database | reads `O·r·(1-hit)·(1+nz)·(.5 if iso else 1)`, writes `(U·w·(.35 if q else 1)·(1+nz)·(.5 if iso else 1))` |
| Redis | `O·r` |
| Cloudflare CDN | `RAW` |
| Pod router | `RAW` |
| Stock counter | `U·w` |
| RabbitMQ | `U·w` |
| Order worker | `job(U·w)` |

The pod router splits the shops between two pods; each database sees half of the work. Without pods a loud shop slows everybody (`nz`). The autoscaler covers 30% of the server load, unless the dial says *Off*.

**Pass rules.** Besides capacity and latency the wave needs:

- Wave 2: the loud shop stays in its own pod. (`n(pod-router)`)
- Wave 4: one atomic counter for the stock. (`n(stock-counter)`)
- Wave 5: accepted orders survive the crash in a queue, and a worker writes them. (`n(rabbitmq) and n(order-worker)`)
- Wave 5: separate pods, so other shops stay online. (`n(pod-router)`)
- Wave 5: the servers are ready before the sale starts. (`not n(autoscaler) or dial != "cpu"`)

## Dial

**Autoscaling.** One setting, three choices. It costs nothing.

- **Off**: only the servers you buy are running. When the load rises, nobody comes to help.
- **By CPU load**: covers 30% of the server load. But a new server needs 3 seconds to start: the first seconds of the sale are lost, and with them wave 5.
- ✔ **By schedule**: covers 30% of the server load. The new servers are ready before the sale starts.

## Reference run

One way to win, bought wave by wave. No cards and no question rewards are counted.

| Wave | Buy | Spent / available | Fullest part | Latency | Why |
|---|---|---|---|---|---|
| 1 | MySQL + Node.js | $70 / $75 | Servers 62% | 144 ms | One server and one database for a quiet Tuesday. |
| 2 | Autoscaler + Pod router | $125 / $145 | Servers 77% | 209 ms | The loud shop gets its own pod. The autoscaler adds a server when it is needed. |
| 3 | Cloudflare CDN + Node.js | $205 / $215 | MySQL 58% | 114 ms | The CDN stops most sneaker bots at the edge and serves the product pages. |
| 4 | Order worker + RabbitMQ + Stock counter | $270 / $285 | Servers 74% | 168 ms | The counter says yes 500 times. Workers write the orders at the speed of the database. |
| 5 | 2× Node.js | $330 / $355 | Order worker 84% | 214 ms | A server crashes at noon. The spare ones were started at 11:55. |

**Builds that lose**

- **One big pool** (Java (Spring Boot) + Redis + MySQL + Stock counter): fails in wave 2. All shops share one server and one database. The shoe shop takes both.
- **Stock check in the database** (Pod router + 4× Node.js + Redis + MySQL): fails in wave 4. Read “1 left”, sell, read “1 left”, sell. You sold 540 pairs.

## Questions

### Entry question

> A flash sale at noon: 112 requests per second, a third of them want to buy.  
> You have $75, 5 waves, and a 400 ms limit.  
> There are 500 pairs left. How do you make sure you sell 500?

| Answer | Good | Reply |
|---|---|---|
| Read the stock, then subtract one |  | Two buyers read “1 left” at the same time. Both are happy, for now. |
| Sell and apologize later |  | The apology costs more than the shoes. |
| Subtract in one atomic step and sell only if it was not zero | ✔ | Right. The counter says no, and it says it fast. |

### Checkpoint after wave 1

> One of a thousand shops becomes very loud. What about the other 999?

| Answer | Good | Reply |
|---|---|---|
| We block the loud shop |  | It is your best customer. |
| They wait, it is only an hour |  | It is their hour, too. |
| They live in other pods and notice nothing | ✔ | Yes. A wall costs less than an apology to 999 shops. |

### Checkpoint after wave 3

> You know that the sale starts at noon. When do you add servers?

| Answer | Good | Reply |
|---|---|---|
| Before noon | ✔ | Good. The date is on the poster. You may read it. |
| When the load gets high |  | It gets high at 12:00:01. The servers are ready at 12:00:04. |
| After the first complaints |  | A classic. And there will be many. |

## Cards

Level cards, offered next to the general ones:

- **Virtual queue for the sale**: buyers get a number and wait: peak −20% in every wave.
- **Rehearsal**: replay last year's sale the night before, so you know how many servers it needs: the autoscaler covers 40% of the server load instead of 30%. Needs an autoscaler.

## Ending

- **Won:** 500 pairs, 500 orders. The other shops ask whether something happened today.
- **Lost:** The sale is over, the damage is not. Look at who suffered besides the shoe shop.

## Build notes

Built: numbers in `src/lib/game/levels/data/flash-sale.ts`, texts in `src/lib/game/levels/flash-sale.ts`, English in `src/i18n/en/levels/flash-sale.json`, tests in `tests/arena/flash-sale.test.ts`.

- **The queue is part of the lesson.** RabbitMQ and an order worker are now a pass rule in wave 5, the wave with the crash: a server that dies takes the orders in its memory with it. The cheapest plan found costs $305 (it was $260 without queue, worker and CDN). The CDN stays a free choice: Redis and one more server do the job of wave 3, too.
- **First rule.** More than one server is only possible behind the pod router, so "a router in front of two or more servers" could never be broken. It is now a rule of wave 2: one loud shop, one pod.
- **Dial.** The level starts with *Off*. Only then the setting is a decision: with *Off* the reference run loses waves 2, 4 and 5, with *By CPU load* it loses wave 5 through a rule. Without an autoscaler the dial does nothing.
- **Links** (`wires`). Stock counter to RabbitMQ, as in the diagram. RabbitMQ takes orders from the servers, too.
- **Losing build.** *One big pool* already loses wave 2, the first wave in which it can be paid.
- **Card "Rehearsal".** The design had no number. The answer is not a faster autoscaler, because then *By CPU load* would be right. The rehearsal tells how many servers the sale needs, so the autoscaler covers more.
- **Third star.** The engine measures one latency for all shops, so the star asks for 200 ms or less in every wave. The reference run has 209 ms in wave 2 and 214 ms in wave 5. With Go for the second and the third server it is possible for $330, the limit of the second star.
- **Pods on the board.** The two pods are not drawn as two zones: the router halves the load of the database.
- **Kinds of damage.** No pods: `down`. Oversold stock: `duplicate`. Lost orders and lost first seconds: `lost`.

Mechanics: M1 Per-level catalog, M2 Traffic classes, M3 Asynchronous path, M6 Integrity counter, M9 Dial, M10 Zones, M11 Checkpoint questions. See the [catalog](../catalog.md#mechanics).

Related in this repo: [`designs/hotel-reservation`](../../../catalog/system-design/designs/hotel-reservation.yaml).

## Sources

| Source | Part | Used for | Status |
|---|---|---|---|
| [A Pods Architecture To Allow Shopify To Scale](https://shopify.engineering/a-pods-architecture-to-allow-shopify-to-scale) (`shopify-pods-2018`) | Whole post | why shards were not enough, pods, request routing, moving a pod | read |
| [Queue-Based Load Leveling pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/queue-based-load-leveling) (`azure-pattern-queue-load-leveling`) | Solution | orders at the speed of the database | read |
| [Kubernetes Documentation](https://kubernetes.io/docs/home/) (`kubernetes-docs`) | Horizontal Pod Autoscaling | autoscaling is a control loop that runs every 15 seconds by default, so it always reacts late | read |
| [System Design Interview (ByteByteGo online course)](https://bytebytego.com/courses/system-design-interview) (`bytebytego-sdi-course`) | Hotel Reservation System | chapter reference only | chapter title only |

Costs, capacities and event effects are game assumptions. They do not come from the sources.

[← Web Crawler](18-web-crawler.md) · [All levels](../README.md) · [Release Day →](20-release-day.md)
