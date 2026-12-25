---
id: chat
number: 11
title: "Chat App"
titleTr: "Sohbet Uygulaması"
tier: medium
stars: 5
track: messaging
status: existing
difficulty: {concepts: 3, paths: 1, correctness: 1, failure: 1, latency: 2, budget: 1, score: 9}
budget: 180
latencyGoalMs: 280
cacheHit: 0.55
edgeShare: 0.5
drainSeconds: 0
catalog:
  new: [envoy, ws-gateway, nats, snowflake]
  known: [node, go, redis, postgres, cassandra, haproxy, rabbitmq]
  decoys: [haproxy, rabbitmq]
waves:
  - {requests: 100, seconds: 10, readShare: 0.4, spike: 1, reward: 40, event: regionLag, label: "Friends abroad", conn: 500}
  - {requests: 200, seconds: 10, readShare: 0.4, spike: 1.1, reward: 50, event: gcPause, label: "Link previews", conn: 900}
  - {requests: 300, seconds: 10, readShare: 0.42, spike: 1.15, reward: 60, event: splitRoom, label: "Group chats", conn: 1300}
  - {requests: 400, seconds: 10, readShare: 0.4, spike: 1.2, reward: 70, event: noisyNeighbor, label: "Read receipts", conn: 1700}
  - {requests: 500, seconds: 10, readShare: 0.4, spike: 1.25, reward: 0, event: reconnectStorm, label: "Holiday greetings", conn: 2000, down_ws_gateway: 1}
referenceRun:
  - {cassandra: 1, envoy: 1, node: 1, ws-gateway: 1}
  - {ws-gateway: 1}
  - {nats: 1}
  - {snowflake: 1, ws-gateway: 1}
  - {redis: 1, ws-gateway: 1}
mechanics: [M1, M2, M5, M8, M11]
sources: [slack-realtime-messaging-2023, discord-billions-messages-2017, uber-push-platform-2020, mdn-websockets, bytebytego-sdi-course]
---

# 11. Chat App

> Stop asking "anything new?" Keep the line open.

**Medium · ★★★★★** · Messaging · existing level, redesigned · difficulty 9/18

| Budget | Waves | Latency goal | Money in total | Reference run spends |
|---|---|---|---|---|
| $180 | 5 | 280 ms | $400 | $345 |

## Story

Phones ask the server for new messages every second. Most of the time the answer is no. The holiday greetings are coming.

## Goals

**What the player learns**

- Polling wastes requests. An open WebSocket lets the server speak first.
- People in one room are connected to different gateways. Pub/sub carries the message to all of them.
- Chat history is written a lot and read by time: a wide-column store fits.

**Objectives**

- ★ Pass all 5 waves: no lost request, latency under the goal, all pass rules met.
- ★★ Do it for $365 or less.
- ★★★ No message arrives out of order.

## Target architecture

```mermaid
flowchart LR
  C[Phones] <==>|WebSocket| E[Envoy] <==> G[Gateways]
  G --> N{{NATS pub/sub}} --> G
  G --> S[ID generator]
  G --> D[(Cassandra: messages)]
  E -->|login, history| A[API server] --> D
  A --> R[(Redis: who is online)]
```

- **Push instead of poll.** At Uber about 80% of the requests to the API gateway were polling calls before they built a push platform. ([Uber's Real-Time Push Platform](https://www.uber.com/blog/real-time-push-platform/))
- **Gateways and channel servers.** Slack keeps sockets on gateway servers in many regions and maps each channel to a channel server by consistent hashing. ([Real-time Messaging](https://slack.engineering/real-time-messaging/))
- **Partition by channel and time.** Discord stored messages under (channel, time bucket) with time-sortable IDs, so one busy channel does not become one giant partition. ([How Discord Stores Billions of Messages](https://discord.com/blog/how-discord-stores-billions-of-messages))
- **Watch slow clients.** The WebSocket API has no backpressure: if messages come faster than the client reads, memory fills. ([The WebSocket API (WebSockets)](https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API))

## Catalog

| Tool | Cost | Numbers | Role | |
|---|---|---|---|---|
| Envoy | $25 | 300 req/s · +4 ms · bots −50% | Layer-7 proxy that keeps long connections and can split traffic by weight. | **new** |
| WebSocket gateway | $40 | 800 open connections | Keeps one open connection per client and pushes messages down it. | **new** |
| NATS pub/sub | $20 | 500 msg/s | Copies a message to every subscribed gateway. | **new** |
| ID generator | $10 | 1000 IDs/s | Time-sortable IDs without a central counter: timestamp + machine + sequence. | **new** |
| Node.js | $30 | 30 req/s · 55 ms · GC | Common and cheap; garbage collection can slow it. |  |
| Go | $45 | 45 req/s · 35 ms | Low base time, no GC penalty in this game. |  |
| Redis | $25 | 600 ops/s | Shared in-memory store: cache, sessions, counters. |  |
| PostgreSQL | $60 | 65 reads/s · 40 writes/s | Strong relational database with transactions and constraints. |  |
| Apache Cassandra | $75 | 40 reads/s · 110 writes/s | Wide-column store built for heavy writes. No multi-row transactions. |  |

**Traps.** They are in the shop, they look useful, and they do not solve this level:

- **HAProxy** ($15, 250 req/s · +6 ms · bots −70%): Spreads short requests well, but the phones would still have to ask again and again.
- **RabbitMQ** ($25, 200 msg/s): A work queue gives each message to one reader. Here every gateway must hear it.

## Waves

| # | Name | Requests | Peak/s | Reads | Reward | Event | Effect | Answer |
|---|---|---|---|---|---|---|---|---|
| 1 | Friends abroad | 100 | 10 | 40% | $40 | `regionLag` Far away users | +60 ms for every request; 500 open connections | short queues; an edge in front |
| 2 | Link previews | 200 | 22 | 40% | $50 | `gcPause` Garbage collection | Node.js and Java lose 25% capacity and add 40 ms; 900 open connections | Go or Python, or spare capacity |
| 3 | Group chats | 300 | 34 | 42% | $60 | `splitRoom` Split room | people in one room are on different gateways; 1300 open connections | pub/sub between the gateways |
| 4 | Read receipts | 400 | 48 | 40% | $70 | `noisyNeighbor` Noisy neighbour | application servers lose 15% capacity; 1700 open connections | one more server |
| 5 | Holiday greetings | 500 | 62 | 40% | – | `reconnectStorm` Reconnect storm | one gateway dies and its clients move to the others; 2000 open connections | free places on the other gateways |

## Load model

What each part has to carry, per second. Symbols are explained in the [README](../README.md#how-the-numbers-work).

| Symbol | Value |
|---|---|
| `poll` | `0 if n(ws-gateway) else 1` |

| Part | Load |
|---|---|
| Application servers | `P·r·(1+8·poll)+(P·w if poll else 0)` |
| Database | reads `P·r·(1-hit)`, writes `P·w` |
| Redis | `P·r` |
| Envoy | `RAW` |
| WebSocket gateway | `conn` |
| NATS pub/sub | `P·w·(n(ws-gateway) or 1)` |
| ID generator | `P·w` |

Gateways are limited by open connections (`conn`), not by requests per second. In the last wave one gateway dies and its clients reconnect to the others.

**Pass rules.** Besides capacity and latency the wave needs:

- Wave 3: pub/sub between the gateways. (`n(nats)`)
- Wave 4: an ID generator, so messages sort by time. (`n(snowflake)`)

## Reference run

One way to win, bought wave by wave. No cards and no question rewards are counted.

| Wave | Buy | Spent / available | Fullest part | Latency | Why |
|---|---|---|---|---|---|
| 1 | Apache Cassandra + Envoy + Node.js + WebSocket gateway | $170 / $180 | WebSocket gateway 62% | 97 ms | One gateway holds 500 open lines. The API server only does logins and history. |
| 2 | WebSocket gateway | $210 / $220 | WebSocket gateway 56% | 91 ms | 900 people are more than one gateway can hold. |
| 3 | NATS pub/sub | $230 / $270 | WebSocket gateway 81% | 75 ms | NATS carries a message from one gateway to the other. |
| 4 | ID generator + WebSocket gateway | $280 / $330 | Servers 75% | 139 ms | IDs that contain the time keep the order, whichever gateway wrote first. |
| 5 | Redis + WebSocket gateway | $345 / $400 | Servers 83% | 142 ms | One gateway dies. The other three have room for its people. Redis knows who is online. |

**Builds that lose**

- **Polling with more servers** (Envoy + 3× Go + Redis + Apache Cassandra): fails in wave 3. Four of five requests ask "anything new?" and hear "no".
- **Gateways without pub/sub** (Envoy + 2× WebSocket gateway + Go + Redis + Apache Cassandra): fails in wave 3. Half the room is on the other gateway and hears nothing.

## Questions

### Entry question

> A chat app expects 62 requests per second, and six of ten are new messages.  
> You have $180, 5 waves, and a 280 ms limit.  
> How does a phone learn about a new message?

| Answer | Good | Reply |
|---|---|---|
| It asks once per second |  | A thousand phones, a thousand questions per second, mostly for nothing. |
| The server sends it over an open connection | ✔ | Yes. No question, no delay. |
| By e-mail |  | A classic. People will reply next Tuesday. |

### Checkpoint after wave 2

> Anna is on gateway 1, Ben on gateway 2. Anna writes. How does Ben get it?

| Answer | Good | Reply |
|---|---|---|
| Gateway 1 publishes, all gateways listen | ✔ | Right. Pub/sub finds Ben, wherever he is. |
| Ben reloads the page |  | Then we are back to polling, but by hand. |
| Put all users on one gateway |  | There is a limit of 800, and a crash takes everybody. |

### Checkpoint after wave 4

> A gateway with 700 users will crash. What do you prepare?

| Answer | Good | Reply |
|---|---|---|
| Nothing, they will reconnect |  | They will, all at once, to the ones that are left. Is there room? |
| A faster database |  | The database will not notice. The doors will. |
| Free places on the other gateways | ✔ | Good. The storm finds an open door. |

## Cards

Level cards, offered next to the general ones:

- **Reconnect with jitter**: reconnect storms are spread over 5 seconds: one gateway fewer is needed.
- **Typing indicators off**: −15% messages.

## Ending

- **Won:** All greetings arrived. For the pictures with roses, nobody can blame you.
- **Lost:** Messages got stuck. Too late or not at all? Decide that first.

## Build notes

New capacity type: open connections. New event: a gateway fails and its connections move.

Mechanics: M1 Per-level catalog, M2 Traffic classes, M5 Failure of any role, M8 Connection capacity, M11 Checkpoint questions. See the [catalog](../catalog.md#mechanics).

Related in this repo: [`designs/chat-system`](../../../catalog/system-design/designs/chat-system.yaml), [`designs/unique-id-generator`](../../../catalog/system-design/designs/unique-id-generator.yaml).

## Sources

| Source | Part | Used for | Status |
|---|---|---|---|
| [Real-time Messaging](https://slack.engineering/real-time-messaging/) (`slack-realtime-messaging-2023`) | Architecture | gateway, channel and presence servers; worldwide delivery in 500 ms | read |
| [How Discord Stores Billions of Messages](https://discord.com/blog/how-discord-stores-billions-of-messages) (`discord-billions-messages-2017`) | Data modeling | (channel_id, bucket) partitions of about 10 days | read |
| [Uber's Real-Time Push Platform](https://www.uber.com/blog/real-time-push-platform/) (`uber-push-platform-2020`) | Problem / RAMEN | polling share, persistent connections | read |
| [The WebSocket API (WebSockets)](https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API) (`mdn-websockets`) | WebSocket | no backpressure | read |
| [System Design Interview (ByteByteGo online course)](https://bytebytego.com/courses/system-design-interview) (`bytebytego-sdi-course`) | Design A Chat System / Design A Unique ID Generator | chapter reference only | chapter title only |

Costs, capacities and event effects are game assumptions. They do not come from the sources.

[← Concert Tickets](10-ticketing.md) · [All levels](../README.md) · [Nearby Rides →](12-nearby.md)
