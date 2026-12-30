---
id: ledger
number: 22
title: "Payment System"
titleTr: "Ödeme Sistemi"
tier: expert
stars: 2
track: money
status: existing
difficulty: {concepts: 2, paths: 2, correctness: 3, failure: 3, latency: 2, budget: 2, score: 14}
budget: 150
latencyGoalMs: 300
cacheHit: 0.4
edgeShare: 0.5
drainSeconds: 10
catalog:
  new: [psp-adapter, breaker, recon]
  known: [haproxy, go, rabbitmq, idem-store, dlq, postgres, standby, cassandra, redis, java]
  decoys: [cassandra, redis, java]
waves:
  - {requests: 120, seconds: 10, readShare: 0.75, spike: 1, reward: 50, event: campaign, label: "First shops"}
  - {requests: 200, seconds: 10, readShare: 0.75, spike: 1.1, reward: 55, event: pspTimeout, label: "The provider does not answer"}
  - {requests: 290, seconds: 10, readShare: 0.75, spike: 1.15, reward: 60, event: lostWebhook, label: "A message is missing"}
  - {requests: 380, seconds: 10, readShare: 0.75, spike: 1.2, reward: 65, event: pspOutage, label: "Provider A is down"}
  - {requests: 440, seconds: 10, readShare: 0.75, spike: 1.2, reward: 0, event: dbFailover, label: "Payday, and a disk fails"}
referenceRun:
  - {go: 1, postgres: 1, psp-adapter: 1}
  - {idem-store: 1, rabbitmq: 1}
  - {recon: 1}
  - {breaker: 1, dlq: 1, go: 1, haproxy: 1, psp-adapter: 1}
  - {standby: 1}
mechanics: [M1, M3, M4, M5, M6, M9, M11]
sources: [azure-pattern-circuit-breaker, azure-pattern-queue-load-leveling, azure-pattern-competing-consumers, release-it-2e, bytebytego-sdi-course]
---

# 22. Payment System

> Money must not disappear, and it must not appear twice.

**Expert · ★★** · Money & orders · existing level, redesigned · difficulty 14/18

| Budget | Waves | Latency goal | Money in total | Reference run spends |
|---|---|---|---|---|
| $150 | 5 | 300 ms | $380 | $350 |

## Story

You take payments for a marketplace. The payment provider is good, but not always awake. The books must be right to the cent every evening.

## Goals

**What the player learns**

- A timeout does not mean "failed". It means "I do not know". Retry with the same key.
- A circuit breaker stops you from calling a provider that is down.
- Two books that should be equal are only equal if somebody compares them.

**Objectives**

- ★ Pass all 5 waves: no lost request, latency under the goal, all pass rules met.
- ★★ Do it for $350 or less.
- ★★★ Compare the books before a message goes missing, too: the reconciliation job works from wave 2 on.

## Target architecture

```mermaid
flowchart LR
  C[Buyers] --> LB[HAProxy] --> A[Payment API]
  A --> I[(Idempotency store)]
  A --> D[(PostgreSQL: double entry)] -.-> SB[(Standby)]
  A --> Q>RabbitMQ] --> P1[PSP adapter A] --> X1{{Provider A}}
  Q --> P2[PSP adapter B] --> X2{{Provider B}}
  CB((Breaker)) -.-> P1 & P2
  RC[Reconciliation] -.->|every night| D & X1
```

- **Breaker per provider.** Closed, open, half-open: after enough failures calls stop, and later a few test calls decide. Each provider needs its own. ([Circuit Breaker pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker))
- **Idempotent consumers.** At-least-once delivery means that a payment message can arrive twice. ([Queue-Based Load Leveling pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/queue-based-load-leveling))
- **Dead letters for payments.** What fails too often is set aside and never thrown away. ([Competing Consumers pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/competing-consumers))

## Catalog

| Tool | Cost | Numbers | Role | |
|---|---|---|---|---|
| Payment executor | $30 | 60 payments/s | The only part that talks to the payment provider. | **new** |
| Circuit breaker | $10 | closed / open / half-open | Stops calling a dependency that keeps failing and tests it again later. | **new** |
| Reconciliation job | $20 | compares both books | Compares the provider report with the ledger and repairs differences. | **new** |
| HAProxy | $15 | 250 req/s · +6 ms · bots −70% | Spreads requests over servers and stops sending to the ones that fail health checks. |  |
| Go | $45 | 45 req/s · 35 ms | Low base time, no GC penalty in this game. |  |
| RabbitMQ | $25 | 200 msg/s | Work queue: a message goes to one worker and is removed after the acknowledgement. |  |
| Idempotency store | $15 | 500 keys/s | Remembers the ID of each finished operation, so a repeat does nothing. |  |
| Dead-letter queue | $10 | holds failed messages | A message that keeps failing is moved here instead of blocking the workers. |  |
| PostgreSQL | $60 | 65 reads/s · 40 writes/s | Strong relational database with transactions and constraints. |  |
| Standby database | $45 | takes over on failure | Follows the primary and is promoted when it fails. Serves no reads until then. |  |

**Traps.** They are in the shop, they look useful, and they do not solve this level:

- **Apache Cassandra** ($75, 40 reads/s · 110 writes/s): Very fast, but “take from A” and “give to B” are two lines, and it has no transaction around both.
- **Redis** ($25, 600 ops/s): It would show a balance from a minute ago. Buyers pay with the current one.
- **Java (Spring Boot)** ($60, 65 req/s · 45 ms · GC): Fewer boxes for the same load. A pause for garbage collection in the middle of a payment is not worth it.

## Waves

| # | Name | Requests | Peak/s | Reads | Reward | Event | Effect | Answer |
|---|---|---|---|---|---|---|---|---|
| 1 | First shops | 120 | 12 | 75% | $50 | `campaign` Campaign links | write share +10 points | a database that takes writes; a cache does not help |
| 2 | The provider does not answer | 200 | 22 | 75% | $55 | `pspTimeout` Provider timeout | no answer: 40% of the payments are sent again | the same idempotency key on every retry |
| 3 | A message is missing | 290 | 33 | 75% | $60 | `lostWebhook` Lost confirmation | one payment is known to only one side | a reconciliation job |
| 4 | Provider A is down | 380 | 46 | 75% | $65 | `pspOutage` Provider outage | provider A fails on every call | a circuit breaker and a second provider |
| 5 | Payday, and a disk fails | 440 | 53 | 75% | – | `dbFailover` Primary database fails | the primary is lost for the whole wave | a standby that is promoted |

## Load model

What each part has to carry, per second. Symbols are explained in the [README](../README.md#how-the-numbers-work).

| Symbol | Value |
|---|---|
| `rt` | `1.4 if event in ("pspTimeout","pspOutage") else 1` |
| `r` | ·`.8` with the card *Second pair of eyes* and a reconciliation job: `P` and `RAW` lose the same reads |

| Part | Load |
|---|---|
| Application servers | `P` |
| Database | reads `P·r·.4`, writes `P·w·2·.9` |
| HAProxy | `RAW` |
| RabbitMQ | `P·w` |
| Idempotency store | `P·w·rt` |
| Payment executor | `job(P·w·rt·3)·(2 if event="pspOutage" else 1)` |

Each payment is two entries in the ledger, one for each side. A balance check costs 0.4 database reads on average. A provider call takes as long as three normal jobs. During an outage the second adapter carries everything.

**Pass rules.** Besides capacity and latency the wave needs:

- Always: a connection to a payment provider. (`n(psp-adapter)`)
- Always: a database with transactions. (`not n(cassandra)`)
- Wave 2: one key per payment, kept before the first try. (`n(idem-store)`)
- Wave 2: a queue for retries. (`n(rabbitmq)`)
- Wave 2: ask again with the same key. (`dial == "same-key"`)
- Wave 3: a job that compares both books. (`n(recon)`)
- Wave 4: a breaker for the provider that is down. (`n(breaker)`)
- Wave 4: a second provider. (`n(psp-adapter)>=2`)
- Wave 4: a place for payments that cannot be sent. (`n(dlq)`)
- Wave 5: a standby database. (`n(standby)`)

## Dial

**After a timeout.** One setting, three choices. It costs nothing.

- **Do nothing**: the buyer does not know what happened and pays again, with another key: wave 2 is lost.
- **Retry with a new key**: the provider sees two different payments and charges both: wave 2 is lost.
- ✔ **Retry with the same key**: the provider knows the key, does not start a second payment and returns the result of the first.

## Reference run

One way to win, bought wave by wave. No cards and no question rewards are counted.

| Wave | Buy | Spent / available | Fullest part | Latency | Why |
|---|---|---|---|---|---|
| 1 | Go + PostgreSQL + Payment executor | $135 / $150 | Servers 27% | 54 ms | One API, one ledger, one provider. Two entries per payment from the first day. |
| 2 | Idempotency store + RabbitMQ | $175 / $200 | Servers 49% | 78 ms | No answer from the provider. The queue tries again with the same key, and the provider returns the first result. |
| 3 | Reconciliation job | $195 / $255 | Servers 74% | 150 ms | A confirmation never arrived. The comparison finds one payment that only one side knows. |
| 4 | Circuit breaker + Dead-letter queue + Go + HAProxy + Payment executor | $305 / $315 | PostgreSQL 72% | 139 ms | The breaker opens after a few failures. Provider B takes over, and what cannot be sent waits in the dead letters. |
| 5 | Standby database | $350 / $380 | PostgreSQL 84% | 215 ms | The disk fails and the standby takes over, with every entry. |

**Builds that lose**

- **Retry without a key** (HAProxy + Go + PostgreSQL + Payment executor + RabbitMQ): fails in wave 2. The provider got both calls. The buyer got both bills.
- **One provider, no breaker** (HAProxy + 2× Go + PostgreSQL + Payment executor + RabbitMQ + Idempotency store + Reconciliation job + Dead-letter queue): fails in wave 4. Every payment waits for a timeout, and all of them wait together.

## Questions

### Entry question

> The payment system expects 53 requests per second on payday. A quarter of them are payments.  
> You have $150, 5 waves, and a 300 ms limit.  
> The provider does not answer. Did the buyer pay?

| Answer | Good | Reply |
|---|---|---|
| Yes, let us hope |  | Hope is not a column in the ledger. |
| No, so we try again |  | Maybe yes. Then they paid twice, and they will write to you. |
| We do not know, so we ask again with the same key | ✔ | Right. Same key, same payment, no matter how often you ask. |

### Checkpoint after wave 2

> In the evening our book says 1,204 payments. The provider says 1,205. What now?

| Answer | Good | Reply |
|---|---|---|
| Round it |  | You are not allowed near the ledger any more. |
| Wait, it will even out |  | It will grow. Quietly. |
| Compare line by line and correct with a new entry | ✔ | Yes. Never change an old line. Add one that explains it. |

### Checkpoint after wave 3

> Provider A fails on every call. What should your system do?

| Answer | Good | Reply |
|---|---|---|
| Stop calling, use B, and test A from time to time | ✔ | Good. That is a circuit breaker: open, half-open, closed. |
| Stop all payments |  | That is what your competitors hope for. |
| Call it more often |  | It is down. Now it is down and busy. |

## Cards

Level cards, offered next to the general ones:

- **Second pair of eyes**: reconciliation runs every hour, so buyers ask “where is my money” less often: 20% fewer read requests. Needs a reconciliation job.
- **Provider discount**: the second provider takes $20 off its connection. The money is added at once. Needs a payment executor.

## Ending

- **Won:** The books match to the cent. The accountant smiled. I have a recording.
- **Lost:** A cent is missing. It starts with one. Follow one payment from the click to the ledger.

## Build notes

Built: numbers in `src/lib/game/levels/data/ledger.ts`, texts in `src/lib/game/levels/ledger.ts`, English in `src/i18n/en/levels/ledger.json`, tests in `tests/arena/ledger.test.ts`.

- **One rule, one part.** The rules of wave 2 and wave 4 named two and three parts at once. They are split, so that each missing part has its own hint and its own reason for the loss. Together they ask for the same as before.
- **Dial.** It stands on the payment executor, the part that calls the provider. The level starts with *Do nothing*. A new rule in wave 2 asks for the same key; from wave 3 on the setting changes nothing, because only wave 2 has calls without an answer. In wave 4 provider A answers with an error, and an error is not a "maybe".
- **Key in two places.** The provider recognizes the key, but the key must survive on our side, too: a payment that is tried again later, by another server, needs the key of the first try. This is why the idempotency store and the dial are both needed.
- **Links.** The reconciliation job works only when it is connected to the payment executor *and* to PostgreSQL, because it compares two books. RabbitMQ must give the payments to a payment executor. The dead-letter queue takes them from RabbitMQ or from an executor. A server gets its requests from the buyers or from HAProxy.
- **One breaker.** In a real system each provider has its own breaker. On the board one breaker part stands for all of them; one link to an executor is enough.
- **Providers.** They are not drawn. Each payment executor is the connection to one provider: the first to A, the second to B.
- **Third star.** Without matching books the wave is lost anyway. The star asks for foresight: the reconciliation job already in wave 2 ($195 of $200). The reference run buys it in wave 3; the price at the end is the same.
- **Card "Second pair of eyes".** The design had no number. Hourly reconciliation does not replace the rule of wave 3. It saves questions about payments, so it lowers the reads.
- **Card "Provider discount".** $20 instead of $10: even a card without any effect gives $20 now, and a discount should not be the worst card of the game.
- **Kinds of damage.** Paid twice: `duplicate`. Books that do not match: `wrong`. Forgotten payments and a lost ledger: `lost`. No way to pay: `down`.

Mechanics: M1 Per-level catalog, M3 Asynchronous path, M4 External nodes, M5 Failure of any role, M6 Integrity counter, M9 Dial, M11 Checkpoint questions. See the [catalog](../catalog.md#mechanics).

Related in this repo: [`designs/payment-system`](../../../catalog/system-design/designs/payment-system.yaml).

## Sources

| Source | Part | Used for | Status |
|---|---|---|---|
| [Circuit Breaker pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker) (`azure-pattern-circuit-breaker`) | Solution / Issues | three states, one breaker per provider, not a replacement for retries | read |
| [Queue-Based Load Leveling pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/queue-based-load-leveling) (`azure-pattern-queue-load-leveling`) | Issues | at-least-once and idempotent handlers | read |
| [Competing Consumers pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/competing-consumers) (`azure-pattern-competing-consumers`) | Issues | poison messages | read |
| [Release It! Design and Deploy Production-Ready Software (2nd Edition)](https://pragprog.com/titles/mnee2/release-it-second-edition/) (`release-it-2e`) | Book reference | stability patterns | library entry, not read for this design |
| [System Design Interview (ByteByteGo online course)](https://bytebytego.com/courses/system-design-interview) (`bytebytego-sdi-course`) | Payment System / Digital Wallet | chapter reference only | chapter title only |

Costs, capacities and event effects are game assumptions. They do not come from the sources.

[← The Trusted Pipeline](21-supply-chain.md) · [All levels](../README.md) · [Order Events →](23-order-events.md)
