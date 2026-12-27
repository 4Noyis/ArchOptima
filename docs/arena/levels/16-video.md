---
id: video
number: 16
title: "Video Platform"
titleTr: "Video Platformu"
tier: hard
stars: 3
track: media
status: new
difficulty: {concepts: 1, paths: 3, correctness: 1, failure: 2, latency: 1, budget: 2, score: 10}
budget: 210
latencyGoalMs: 380
cacheHit: 0.75
edgeShare: 0
drainSeconds: 10
catalog:
  new: [encoder, stream-origin]
  known: [cdn, haproxy, node, go, redis, minio, presigner, rabbitmq, mysql, java, kafka]
  decoys: [java, kafka]
waves:
  - {requests: 200, seconds: 10, readShare: 0.96, spike: 1, reward: 60, event: campaign, label: "First semester", up: 0.04, hot: 0.3}
  - {requests: 400, seconds: 10, readShare: 0.95, spike: 1.1, reward: 60, event: bigUploads, label: "Exam week", up: 0.08, hot: 0.4}
  - {requests: 620, seconds: 10, readShare: 0.96, spike: 1.15, reward: 60, event: encoderCrash, label: "Guest lecture", up: 0.03, hot: 0.5, down_encoder: 1}
  - {requests: 860, seconds: 10, readShare: 0.97, spike: 1.2, reward: 60, event: longTail, label: "Everybody studies something else", up: 0.03, hot: 0.35}
  - {requests: 1300, seconds: 10, readShare: 0.97, spike: 1.25, reward: 0, event: hotKey, label: "A lecture goes viral", up: 0.02, hot: 0.75}
referenceRun:
  - {encoder: 1, minio: 1, mysql: 1, node: 1, presigner: 1, rabbitmq: 1, stream-origin: 1}
  - {encoder: 1}
  - {cdn: 1, haproxy: 1, node: 1}
  - {redis: 1}
  - {node: 2}
mechanics: [M1, M2, M3, M5, M7, M9, M11]
sources: [netflix-open-connect, azure-pattern-valet-key, azure-pattern-competing-consumers, cloudflare-what-is-cdn, system-design-interview-v1]
---

# 16. Video Platform

> One upload becomes ten files, and each view costs money.

**Hard · ★★★** · Media & files · new level · difficulty 10/18

| Budget | Waves | Latency goal | Money in total | Reference run spends |
|---|---|---|---|---|
| $210 | 5 | 380 ms | $450 | $417 |

## Story

A film school publishes its lectures. A few go viral, a thousand are watched twice a year, and the delivery bill arrives after each wave.

## Goals

**What the player learns**

- Uploading and watching are two different systems that share a storage.
- Encoding is slow and splits well: cut the video, encode the pieces in parallel.
- A CDN is great for popular videos and a waste of money for the rest.

**Objectives**

- ★ Pass all 5 waves: no lost request, latency under the goal, all pass rules met.
- ★★ Do it for $420 or less.
- ★★★ Keep the delivery bill at $20 or less in total.

## Target architecture

```mermaid
flowchart LR
  U[Teachers] -->|1. link| A[API] --> P[Upload tokens]
  U ==>|2. direct| O[(Object storage)]
  O -.-> Q>Queue] --> X[Encoders] --> O
  V[Viewers] ==>|popular| E[CDN] --> S
  V ==>|long tail| S[Streaming origin] --> O
  V -->|metadata| A --> R[(Redis)] -.-> D[(MySQL)]
```

- **Move popular content close, ahead of time.** Netflix puts its own appliances inside provider networks and fills them at quiet hours with what people will watch. ([Netflix Open Connect](https://openconnect.netflix.com/en/))
- **Encode through a queue.** Workers compete for jobs, and more of them can be added when the queue grows. ([Competing Consumers pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/competing-consumers))
- **Direct upload.** A short-lived token lets the client write one object to storage. ([Valet Key pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/valet-key))

## Catalog

| Tool | Cost | Numbers | Role | |
|---|---|---|---|---|
| Video encoder | $30 | 3 videos/s | Cuts a raw video into chunks and makes several resolutions. | **new** |
| Streaming origin | $35 | 80 streams/s | Serves rarely watched videos straight from storage, without CDN fees. | **new** |
| Cloudflare CDN | $50 | 5000 req/s · +2 ms · bots −80% | Answers public, cacheable reads close to the user. Does nothing for writes or personal pages. |  |
| HAProxy | $15 | 250 req/s · +6 ms · bots −70% | Spreads requests over servers and stops sending to the ones that fail health checks. |  |
| Node.js | $30 | 30 req/s · 55 ms · GC | Common and cheap; garbage collection can slow it. |  |
| Go | $45 | 45 req/s · 35 ms | Low base time, no GC penalty in this game. |  |
| Redis | $25 | 600 ops/s | Shared in-memory store: cache, sessions, counters. |  |
| Object storage (MinIO / S3) | $20 | 300 objects/s · 15 ms | Keeps large bodies out of the database. The database only stores the path. |  |
| Upload token service | $15 | 150 tokens/s | Hands out a short-lived, write-only link so the client uploads straight to storage. |  |
| RabbitMQ | $25 | 200 msg/s | Work queue: a message goes to one worker and is removed after the acknowledgement. |  |
| MySQL | $40 | 50 reads/s · 30 writes/s | Mid-price relational database. |  |

**Traps.** They are in the shop, they look useful, and they do not solve this level:

- **Java (Spring Boot)** ($60, 65 req/s · 45 ms · GC): It could push video through its threads. For eighty people.
- **Apache Kafka** ($35, 400 msg/s · halves DB writes): Encoding jobs need one worker each and a retry, not a log for many readers.

## Waves

| # | Name | Requests | Peak/s | Reads | Reward | Event | Effect | Answer |
|---|---|---|---|---|---|---|---|---|
| 1 | First semester | 200 | 20 | 96% | $60 | `campaign` Campaign links | write share +10 points; share `up` = 4%, `hot` = 30% | a database that takes writes; a cache does not help |
| 2 | Exam week | 400 | 44 | 95% | $60 | `bigUploads` Big uploads | the upload share doubles; share `up` = 8%, `hot` = 40% | direct upload with a token; more workers |
| 3 | Guest lecture | 620 | 71 | 96% | $60 | `encoderCrash` Encoder crash | one encoder is down; share `up` = 3%, `hot` = 50% | two encoders and a queue |
| 4 | Everybody studies something else | 860 | 103 | 97% | $60 | `longTail` Long tail | only 35% of the views are for popular videos; share `up` = 3%, `hot` = 35% | capacity at the streaming origin |
| 5 | A lecture goes viral | 1300 | 163 | 97% | – | `hotKey` Hot key | hit rate +15 points with a cache; without one the database loses 15% of its reads; share `up` = 2%, `hot` = 75% | connect all servers to the cache |

## Load model

What each part has to carry, per second. Symbols are explained in the [README](../README.md#how-the-numbers-work).

| Symbol | Value |
|---|---|
| `edge` | `0 if not n(cdn) or dial == "none" else (1 if dial == "all" else hot)` |
| `st` | `P·.5·(1-edge)` |

| Part | Load |
|---|---|
| Application servers | `P·.5·(1+(up·10 if not n(presigner) else 0))` |
| Database | reads `P·.5·r·(1-hit)`, writes `P·.5·(1-r)+P·up` |
| Redis | `P·.5` |
| HAProxy | `RAW·.5` |
| Object storage (MinIO / S3) | `st+P·up·4` |
| Streaming origin | `st` |
| Cloudflare CDN | `P·.5·edge` |
| Video encoder | `job(P·up·2)` |
| Upload token service | `P·up` |
| RabbitMQ | `P·up` |

Half of the requests are metadata, the other half open a stream. Streams go straight to the edge or to the origin, so the balancer and the servers never see them. `hot` is the share of streams for popular videos. One upload means two encoder jobs of average length. The delivery bill is paid from your budget after each wave.

The CDN also sends a bill after each wave in which it is on the board, except the last one: $6 for the popular videos, $20 for everything, nothing for nothing. The reference run below includes this bill.

**Pass rules.** Besides capacity and latency the wave needs:

- Always: object storage and a streaming origin. (`n(minio) and n(stream-origin)`)
- Always: a queue and an encoder. (`n(encoder) and n(rabbitmq)`)
- Wave 3: two encoders, so a crash does not stop the pipeline. (`n(encoder)>=2`)
- Wave 3: the popular lecture comes from the edge. (`n(cdn) and dial != "none"`)
- Wave 5: the viral lecture comes from the edge. (`n(cdn) and dial != "none"`)

## Dial

**What goes to the CDN.** One setting, three choices. It costs nothing.

- **Everything**: no stream reaches the origin, but the bill is $20 per wave.
- ✔ **Popular videos only**: the CDN takes the hot share; the bill is $6 per wave.
- **Nothing**: no bill, and the origin must carry each stream. Waves 3 and 5 are lost: half of the viewers or more open the same video.

## Reference run

One way to win, bought wave by wave. No cards and no question rewards are counted.

| Wave | Buy | Spent / available | Fullest part | Latency | Why |
|---|---|---|---|---|---|
| 1 | Video encoder + Object storage (MinIO / S3) + MySQL + Node.js + Upload token service + RabbitMQ + Streaming origin | $195 / $210 | Servers 33% | 49 ms | Upload path and viewing path, both small. They only share the storage. |
| 2 | Video encoder | $225 / $270 | Servers 73% | 108 ms | Long recordings for exam week. A second encoder keeps the queue short. |
| 3 | Cloudflare CDN + HAProxy + Node.js | $320 / $330 | MySQL 80% | 119 ms | One encoder crashes and the other continues. Half of the viewers open the guest lecture, so the CDN is needed from here on. |
| 4 | Redis | $351 / $390 | Servers 86% | 163 ms | The edge has none of the old lectures. The origin streams them. |
| 5 | 2× Node.js | $417 / $450 | Servers 68% | 77 ms | Three of four viewers want the same file, and the edge has it. |

**Builds that lose**

- **No CDN at all** (HAProxy + 3× Node.js + Redis + Object storage (MinIO / S3) + Upload token service + RabbitMQ + 2× Video encoder + MySQL + Streaming origin): fails in wave 3. Half of the viewers open the same lecture, and it comes to all of them from the far origin: the picture keeps stalling.
- **One encoder** (HAProxy + 2× Node.js + Object storage (MinIO / S3) + Upload token service + RabbitMQ + Video encoder + MySQL + Streaming origin): fails in wave 2. Exam week brings twice as many uploads, and one encoder is 117% full. In wave 3 it would crash as well.

## Questions

### Entry question

> A video platform expects 163 requests per second, half of them open a stream.  
> You have $210, 5 waves, and a 380 ms limit. The CDN sends a bill after each wave.  
> A few videos are watched by everybody, thousands by almost nobody. What goes to the edge?

| Answer | Good | Reply |
|---|---|---|
| Nothing, it is too expensive |  | Then one viral lecture is enough to fill your origin. |
| Everything, to be safe |  | Safe for the viewer. Your wallet watches along. |
| The popular ones | ✔ | Right. The edge pays off only when many people ask for the same file. |

### Checkpoint after wave 1

> An encoder needs a long time for one lecture. How do you make it faster?

| Answer | Good | Reply |
|---|---|---|
| A stronger server for the API |  | The API does not encode. It is waiting, like you. |
| Ask for shorter lectures |  | You are not the first who tried. |
| Cut it into pieces and encode them side by side | ✔ | Yes. Ten workers, ten pieces, one short wait. |

### Checkpoint after wave 3

> Exams again. Everybody watches a different old lecture. What happens at the edge?

| Answer | Good | Reply |
|---|---|---|
| It has few of them, so the origin works | ✔ | Correct. The long tail always comes home. |
| The videos get shorter |  | I hoped so too. |
| Nothing, the edge has everything |  | Only if you pay for that, after every wave. For lectures that two people watch. |

## Cards

Level cards, offered next to the general ones:

- **Encode on demand**: rare videos get only one quality: encoder load −30%.
- **Off-peak fill**: the popular list is copied at night: the CDN carries 10 points more of the streams (`hot` + .1), and its bill falls by $2 per wave. No effect when nothing goes to the CDN.

## Ending

- **Won:** The lecture went viral. The professor now signs autographs. The bill is fine.
- **Lost:** The picture froze. Read the reason: was it the upload path or the viewing path?

## Build notes

New: a running cost per wave, taken from the reward. Two traffic classes with different destinations: metadata and streams. Numbers in `src/lib/game/levels/data/video.ts`, texts in `src/lib/game/levels/video.ts`, English in `src/i18n/en/levels/video.json`, tests in `tests/arena/video.test.ts`.

- **The CDN is needed.** *No CDN at all* survived wave 5 with three of eight seeds, and the cheapest plan had no CDN, so the dial meant nothing. Now the popular lecture of wave 3 and the viral lecture of wave 5 must come from the edge. Wave 3 is the first of them on purpose: a CDN bought in wave 5 never gets a bill, because the last wave sends none. The reason in the text is distance, not a full origin: in wave 3 one origin is only 45% full, and a second one does not help.
- **The dial and its bill.** *Everything* costs $40 in waves 3 and 4, *Popular videos only* $12. Both win all waves; only the second one leaves room for ★★ and ★★★. *Nothing* loses waves 3 and 5; in wave 4, when everybody watches something else, it is allowed and saves the bill.
- **Links that count.** `wires` opens the arrows of the diagram that pass the servers by: client → origin, CDN → origin, client → MinIO, MinIO → RabbitMQ. The origin needs a link from the client or the CDN and one to MinIO, an encoder one from RabbitMQ and one to MinIO.
- **Streams and the balancer.** Streams go straight to the edge or the origin, so HAProxy carries half of the requests, not all of them. A stream from the edge waits for the CDN and not for the origin. Both changes lower the latency by up to 8 ms.
- **Queue and encoder** are asked for in every wave, not only in wave 1. Otherwise the encoder could be sold in wave 2, the wave with the most uploads.
- **Losing builds.** The table names the first wave each one loses: *One encoder* already in wave 2 (it said wave 3).
- **Off-peak fill.** It only took $2 off the bill, which is one payment at most after wave 3 and nothing after wave 4. Now it also moves 10 points of the streams to the edge.
- **★★ and ★★★.** The limit of ★★ is the cost of the reference run, bills included. The reference run gets all three stars; the dial starts at *Everything*, and with that setting the bills are $40.
- **Peak rate.** 162.5 requests per second are 163, as in the wave bar.
- **Java and Kafka.** Java is not a dead end: one Java instead of two Node.js in wave 5 costs the same $417 and wins with all eight seeds, but with 219 ms instead of 77. In wave 1 it uses up the whole budget: with it the parts that wave needs cost exactly $210, and the upload token service has to wait. Kafka does not feed an encoder: in place of RabbitMQ it stops the wave from starting, and next to RabbitMQ it changes nothing.
- **Lost text.** It fits every way to lose: each part and each rule belongs to the upload path or to the viewing path.

Mechanics: M1 Per-level catalog, M2 Traffic classes, M3 Asynchronous path, M5 Failure of any role, M7 Direct path, M9 Dial, M11 Checkpoint questions. See the [catalog](../catalog.md#mechanics).

Related in this repo: [`designs/video-streaming`](../../../catalog/system-design/designs/video-streaming.yaml).

## Sources

| Source | Part | Used for | Status |
|---|---|---|---|
| [Netflix Open Connect](https://openconnect.netflix.com/en/) (`netflix-open-connect`) | Overview | appliances in provider networks, proactive nightly fill | read |
| [Valet Key pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/valet-key) (`azure-pattern-valet-key`) | Solution | direct upload | read |
| [Competing Consumers pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/competing-consumers) (`azure-pattern-competing-consumers`) | Solution | parallel encoding jobs | read |
| [What is a CDN?](https://www.cloudflare.com/learning/cdn/what-is-a-cdn/) (`cloudflare-what-is-cdn`) | Overview | further reading on CDNs | not readable for us (HTTP 403), further reading |
| [System Design Interview – An Insider's Guide (Volume 1)](https://bytebytego.com/) (`system-design-interview-v1`) | Design YouTube | chapter reference only | chapter title only |

Costs, capacities and event effects are game assumptions. They do not come from the sources.

[← Search Suggestions](15-autocomplete.md) · [All levels](../README.md) · [File Sync →](17-file-sync.md)
