---
id: monolith-split
number: 26
title: "The Strangler"
titleTr: "Monoliti Bölmek"
tier: expert
stars: 6
track: infrastructure
status: new
difficulty: {concepts: 3, paths: 3, correctness: 3, failure: 3, latency: 1, budget: 1, score: 14}
budget: 115
latencyGoalMs: 460
cacheHit: 0.55
edgeShare: 0.5
drainSeconds: 0
prebuilt: {java: 1, mysql: 1}
catalog:
  new: [facade, module-svc, cdc-sync, acl]
  known: [redis, keepalived, postgres, java, rollouts]
  decoys: [java, rollouts]
waves:
  - {requests: 300, seconds: 10, readShare: 0.78, spike: 1, reward: 35, event: campaign, label: "Day one"}
  - {requests: 410, seconds: 10, readShare: 0.78, spike: 1.05, reward: 35, event: legacyPatch, label: "The old code changes a field"}
  - {requests: 490, seconds: 10, readShare: 0.78, spike: 1.1, reward: 35, event: dataDrift, label: "Two prices for one book"}
  - {requests: 570, seconds: 10, readShare: 0.78, spike: 1.1, reward: 35, event: facadeCrash, label: "The front door jams", down_facade: 1}
  - {requests: 650, seconds: 10, readShare: 0.78, spike: 1.1, reward: 35, event: coldCache, label: "Holiday season"}
  - {requests: 710, seconds: 10, readShare: 0.78, spike: 1.1, reward: 0, event: legacyOff, label: "The switch"}
referenceRun:
  - {facade: 1}
  - {acl: 1, module-svc: 1, redis: 1}
  - {cdc-sync: 1, postgres: 1}
  - {facade: 1, keepalived: 1}
  - {}
  - {module-svc: 1}
mechanics: [M1, M2, M5, M6, M9, M11]
sources: [azure-strangler-fig, fowler-strangler-fig, monolith-to-microservices, building-microservices-2e]
---

# 26. The Strangler

> Replace every part of the plane without landing it.

**Expert · ★★★★★★** · Infrastructure & delivery · new level · difficulty 14/18

| Budget | Waves | Latency goal | Money in total | Reference run spends |
|---|---|---|---|---|
| $115 | 6 | 460 ms | $290 | $245 |

## Story

A fifteen-year-old shop runs on one large Java application. It earns all the money, so it cannot stop. It also cannot stay.

## Goals

**What the player learns**

- A facade in front lets you move one route at a time from old to new.
- While both worlds live, their data must stay equal. Copy the changes and compare.
- A translation layer keeps the old model out of the new code.

**Objectives**

- ★ Pass all 6 waves: no lost request, latency under the goal, all pass rules met.
- ★★ Do it for $245 or less.
- ★★★ Switch the old system off one wave early, in wave 5.

## Target architecture

```mermaid
flowchart LR
  C[Customers] --> V((Virtual IP)) --> F[Facade ×2]
  F -->|old routes| M[Java monolith] --> D1[(MySQL, old)]
  F -->|moved routes| S[New services] --> D2[(PostgreSQL, new)]
  D1 -.->|CDC sync| D2
  S <-->|translation layer| M
```

- **Strangler fig.** Put a facade in front, move features step by step, and retire the old system at the end. ([Strangler Fig pattern (Azure Architecture Center)](https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig))
- **The facade must not be the weak spot.** All traffic goes through it, so it needs a second instance and enough room. ([Strangler Fig pattern (Azure Architecture Center)](https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig))
- **More than code.** Fowler describes seams, temporary architecture and changes in the organization as part of the work. ([StranglerFigApplication](https://martinfowler.com/bliki/StranglerFigApplication.html))
- **Sync, compare, switch.** Copy changes to the new store, compare both, then make the new one the source of truth. ([Strangler Fig pattern (Azure Architecture Center)](https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig))

## Catalog

Already on the board: Java (Spring Boot) + MySQL. The player did not pay for it.

| Tool | Cost | Numbers | Role | |
|---|---|---|---|---|
| Strangler facade | $25 | 250 req/s · +5 ms | Sits in front of old and new system and decides, per feature, who answers. | **new** |
| Extracted service | $35 | 45 req/s · 35 ms | One business feature, moved out of the monolith. | **new** |
| Data sync (CDC) | $20 | keeps both databases equal | Copies every change from the old database to the new one until the cut-over. | **new** |
| Anti-corruption layer | $10 | translates old ↔ new | Translates between the old data model and the new one. | **new** |
| Redis | $25 | 600 ops/s | Shared in-memory store: cache, sessions, counters. |  |
| keepalived (virtual IP) | $10 | moves the IP in 1 s | Two load balancers share one address; if the active one dies, the other takes it. |  |
| PostgreSQL | $60 | 65 reads/s · 40 writes/s | Strong relational database with transactions and constraints. |  |

**Traps.** They are in the shop, they look useful, and they do not solve this level:

- **Java (Spring Boot)** ($60, 65 req/s · 45 ms · GC): A second monolith handles more load. It also doubles what you want to get rid of.
- **Canary controller (Argo Rollouts)** ($25, splits traffic by %): Splits traffic by percent. Here you split by route.

## Waves

| # | Name | Requests | Peak/s | Reads | Reward | Event | Effect | Answer |
|---|---|---|---|---|---|---|---|---|
| 1 | Day one | 300 | 30 | 78% | $35 | `campaign` Campaign links | write share +10 points | a database that takes writes; a cache does not help |
| 2 | The old code changes a field | 410 | 43 | 78% | $35 | `legacyPatch` Legacy patch | the old system renames a field | a translation layer |
| 3 | Two prices for one book | 490 | 54 | 78% | $35 | `dataDrift` Data drift | old and new database disagree | change data capture and a constant comparison |
| 4 | The front door jams | 570 | 63 | 78% | $35 | `facadeCrash` Facade crash | one facade is down | a second facade and keepalived |
| 5 | Holiday season | 650 | 72 | 78% | $35 | `coldCache` Cold cache | cache hit rate −25 points | spare database capacity, or the warm-up card |
| 6 | The switch | 710 | 78 | 78% | – | `legacyOff` Old system off | the monolith and its database are switched off | new services with enough room |

## Load model

What each part has to carry, per second. Symbols are explained in the [README](../README.md#how-the-numbers-work).

| Symbol | Value |
|---|---|
| `sh` | `(1 if event="legacyOff" else (.5 if n(postgres) and n(mysql) else 1))` |

| Part | Load |
|---|---|
| Application servers | `P` |
| Database | reads `P·r·(1-hit)·sh`, writes `P·w·sh` |
| Strangler facade | `RAW` |
| Redis | `P·r` |

At the start the old application (65 req/s) and its MySQL carry everything. While both databases run, each carries half. In the last wave they are switched off, and only the new services and PostgreSQL count.

**Pass rules.** Besides capacity and latency the wave needs:

- Wave 1: a facade in front of the old system. (`n(facade)`)
- Wave 2: a first service, and a layer that translates between old and new. (`n(module-svc) and n(acl)`)
- Wave 2: the checkout does not move first. (`not n(facade) or dial != "checkout"`)
- Always: the new system is not written all at once. (`not n(module-svc) or dial != "all"`)
- Wave 3: a new database that follows the old one. (`n(postgres) and n(cdc-sync)`)
- Wave 4: a second facade that takes over. (`n(facade)>=2 and n(keepalived)`)
- Wave 6: new services that carry everything without the old system. (`n(module-svc)>=2 and n(postgres)`)

## Dial

**What moves first.** One setting, three choices. It costs nothing.

- **The checkout**: it earns the most money, but it also has the most links to the rest: wave 2 is lost.
- ✔ **The product catalog**: many reads, few links, easy to compare.
- **Everything at once**: that is a rewrite: the new service is not ready in any wave.

## Reference run

One way to win, bought wave by wave. No cards and no question rewards are counted.

| Wave | Buy | Spent / available | Fullest part | Latency | Why |
|---|---|---|---|---|---|
| 1 | Strangler facade | $25 / $115 | MySQL 73% | 147 ms | The facade changes nothing yet. That is its job today. |
| 2 | Anti-corruption layer + Extracted service + Redis | $95 / $150 | MySQL 62% | 96 ms | The first route moves. When the old code renames a field, only the translation layer notices. |
| 3 | Data sync (CDC) + PostgreSQL | $175 / $185 | Servers 60% | 97 ms | Both databases show the same price again, because every change is copied and compared. |
| 4 | Strangler facade + keepalived (virtual IP) | $210 / $220 | Servers 70% | 123 ms | The facade crashes, and the second one takes its address. |
| 5 | nothing | $210 / $255 | Servers 79% | 193 ms | Cold cache, high season. The new side carries more routes every week. |
| 6 | Extracted service | $245 / $290 | Servers 87% | 306 ms | The old system is switched off. Nobody writes about it, and that is the best review. |

**Builds that lose**

- **Second monolith** (Java (Spring Boot) + Strangler facade + Redis): fails in wave 2. More of the same. The old model is now in two places.
- **One facade** (Strangler facade + Extracted service + Anti-corruption layer + PostgreSQL + Data sync (CDC)): fails in wave 4. Old and new are healthy, and nobody can reach them.

## Questions

### Entry question

> The old shop handles 78 requests per second in high season. It is one Java server with its MySQL, and both already stand on your board.  
> You have $115, 6 waves, and a 460 ms limit. The old system goes off in the last wave.  
> How do you replace a system that must not stop?

| Answer | Good | Reply |
|---|---|---|
| Leave it, it works |  | It works until the last person who knows it retires. |
| Put a facade in front and move one route after the other | ✔ | Yes. Each step is small, and each step can go back. |
| Write a new one and switch on a Sunday |  | It will be ready in two years. On a Sunday. In theory. |

### Checkpoint after wave 1

> Which part do you move first?

| Answer | Good | Reply |
|---|---|---|
| The product catalog | ✔ | Good. Mostly reads, few connections, easy to compare. |
| The checkout, it matters most |  | It is also connected to everything. Start with something that can fail. |
| The part nobody understands |  | That one goes last. With flowers. |

### Checkpoint after wave 2

> For some months both databases are alive. How do you know the new one is right?

| Answer | Good | Reply |
|---|---|---|
| Ask the customers |  | They notice it at the checkout, and only once. |
| The sync job shows no errors |  | It copied something. Was it the right thing? |
| Copy every change and compare both sides all the time | ✔ | Right. Trust begins with zero differences, for weeks. |

## Cards

Level cards, offered next to the general ones:

- **Shadow reads**: the new service answers in silence and is compared with the old one. The load stays the same, so the card gives $20.
- **Two teams, two backlogs**: one free extracted service.

## Ending

- **Won:** The old system is off. Someone baked a cake for it. I said a few words.
- **Lost:** Old and new got in each other's way. Ask for each request: who is responsible for the answer?

## Build notes

Built: numbers in `src/lib/game/levels/data/monolith-split.ts`, texts in `src/lib/game/levels/monolith-split.ts`, English in `src/i18n/en/levels/monolith-split.json`, tests in `tests/arena/monolith-split.test.ts`.

- **Start.** The Java server and its MySQL stand on the board, connected to the clients. The first question says so. Selling them brings no money, and MySQL is not in the shop: without it the data sync has nothing to copy, and wave 3 is lost.
- **Dial.** The level starts with *The checkout*. The sentences of the design are now pass rules: *The checkout* loses wave 2, *Everything at once* loses every wave that has an extracted service. The slider per route (0% to 100% new) is not built: servers share the requests by their size.
- **Two databases.** The load is halved only while both run. The first design also halved it when the old one was already sold, so the new database looked half empty.
- **Links** (`wires`, `worksWith`, `feeds`). The extracted service may use both databases, first MySQL and then its own PostgreSQL. PostgreSQL counts only when the extracted service uses it, and the data sync only between MySQL and PostgreSQL. The translation layer belongs to the extracted service and keepalived to the facades. A facade counts only between the clients and a server, and a server only behind the clients or a facade.
- **Wave 2 has 410 requests** instead of 400. With 400 a board that had cut off the Java server looked ready (456 of 460 ms) and lost one of the three traffic variations. Now the forecast shows it in red.
- **Kinds of damage.** No facade, or a system that is still being written: `late`. A renamed field or two prices: `wrong`. A checkout that stops the shop, a facade without a stand-in, or a new side that is too small: `down`.
- **Cards.** *Two teams, two backlogs* puts a free extracted service on the board. *Shadow reads* has no effect on the numbers, so it gives $20; its text no longer promises that drift is found one wave earlier.
- **Third star.** Neither a Java server nor MySQL may be connected in wave 5. PostgreSQL alone is then 99% full, so it needs the card for a warm cache (161 ms) or for query tuning (233 ms), and the second extracted service one wave early. The data sync is idle from then on and can be sold. The parts are those of the reference run, so all three stars are possible at $245.

Mechanics: M1 Per-level catalog, M2 Traffic classes, M5 Failure of any role, M6 Integrity counter, M9 Dial, M11 Checkpoint questions. See the [catalog](../catalog.md#mechanics).

Related in this repo: [`patterns/strangler-fig-modernization`](../../../catalog/patterns/strangler-fig-modernization.yaml).

## Sources

| Source | Part | Used for | Status |
|---|---|---|---|
| [Strangler Fig pattern (Azure Architecture Center)](https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig) (`azure-strangler-fig`) | Solution / Issues | facade, sync and cutover, when not to use it | read |
| [StranglerFigApplication](https://martinfowler.com/bliki/StranglerFigApplication.html) (`fowler-strangler-fig`) | Whole post | small steps, transitional architecture | read |
| [Monolith to Microservices](https://samnewman.io/books/monolith-to-microservices/) (`monolith-to-microservices`) | Book reference | migration patterns | library entry, not read for this design |
| [Building Microservices (2nd Edition)](https://samnewman.io/books/building_microservices_2nd_edition/) (`building-microservices-2e`) | Book reference | service boundaries | library entry, not read for this design |

Costs, capacities and event effects are game assumptions. They do not come from the sources.

[← Message Archive](25-message-archive.md) · [All levels](../README.md) · [Global Launch →](27-global-launch.md)
