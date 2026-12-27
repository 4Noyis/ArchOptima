---
id: office-portal
number: 4
title: "Office Portal"
titleTr: "Şirket Portalı"
tier: easy
stars: 4
track: infrastructure
status: new
difficulty: {concepts: 2, paths: 0, correctness: 0, failure: 2, latency: 1, budget: 1, score: 6}
budget: 130
latencyGoalMs: 450
cacheHit: 0.55
edgeShare: 0.5
drainSeconds: 0
catalog:
  new: [keepalived, standby, ansible]
  known: [haproxy, node, java, redis, postgres, replica, cdn]
  decoys: [replica, cdn]
waves:
  - {requests: 150, seconds: 10, readShare: 0.75, spike: 1, reward: 30, event: campaign, label: "Monday logins"}
  - {requests: 240, seconds: 10, readShare: 0.75, spike: 1.05, reward: 40, event: serverCrash, label: "Somebody trips on a cable"}
  - {requests: 320, seconds: 10, readShare: 0.75, spike: 1.15, reward: 50, event: configDrift, label: "The \"quick fix\" on server 1"}
  - {requests: 400, seconds: 10, readShare: 0.75, spike: 1.15, reward: 60, event: lbCrash, label: "Switch room drill"}
  - {requests: 480, seconds: 10, readShare: 0.75, spike: 1.2, reward: 0, event: dbFailover, label: "Payday, disk failure"}
referenceRun:
  - {node: 1, postgres: 1}
  - {haproxy: 1, node: 1, redis: 1}
  - {ansible: 1}
  - {haproxy: 1, keepalived: 1}
  - {standby: 1, node: 1}
mechanics: [M1, M5, M11]
sources: [haproxy-docs, twelve-factor, stackoverflow-architecture-2016, ansible-docs, c4-deployment-diagram]
---

# 4. Office Portal

> Things will break this week. Nobody in the office should notice.

**Easy · ★★★★** · Infrastructure & delivery · new level · difficulty 6/18

| Budget | Waves | Latency goal | Money in total | Reference run spends |
|---|---|---|---|---|
| $130 | 5 | 450 ms | $310 | $270 |

## Story

A company runs its own HR portal in the basement. The auditors will pull one plug per day, and they will not say which one.

## Goals

**What the player learns**

- Every single box is a single point of failure, including the load balancer.
- A standby is not a replica: one is there to take over, the other to share reads.
- Sessions must live outside the servers, or a crash logs everybody out.

**Objectives**

- ★ Pass all 5 waves: no lost request, latency under the goal, all pass rules met.
- ★★ Do it for $270 or less.
- ★★★ Survive wave 5 with the database below 60% load.

## Target architecture

```mermaid
flowchart LR
  C[Staff] --> V((Virtual IP))
  V --> L1[HAProxy active]
  V -.-> L2[HAProxy passive]
  L1 --> A[Servers]
  L2 -.-> A
  A --> R[(Redis: sessions)]
  A --> P1[(PostgreSQL)]
  P1 -.->|replication| P2[(Standby)]
  AN[Ansible] -.-> A
```

- **Pair the load balancer.** Two HAProxy boxes share a virtual IP through VRRP; the passive one takes it when the active one dies. ([HAProxy documentation](https://docs.haproxy.org/))
- **Sessions in a shared store.** Sticky sessions break the rule that processes are stateless; keep session data in Redis or Memcached. ([The Twelve-Factor App](https://12factor.net/))
- **Same setup every time.** Playbooks make a rebuilt server equal to the old one. ([Ansible Documentation](https://docs.ansible.com/))
- **Real example.** Stack Overflow ran paired HAProxy boxes, SQL Server clusters with replicas and a second data center in 2016. ([Stack Overflow: The Architecture - 2016 Edition](https://nickcraver.com/blog/2016/02/17/stack-overflow-the-architecture-2016-edition/))

## Catalog

| Tool | Cost | Numbers | Role | |
|---|---|---|---|---|
| keepalived (virtual IP) | $10 | moves the IP in 1 s | Two load balancers share one address; if the active one dies, the other takes it. | **new** |
| Standby database | $45 | takes over on failure | Follows the primary and is promoted when it fails. Serves no reads until then. | **new** |
| Ansible | $10 | no config drift | Every server is built from the same playbook, so a rebuilt server equals the old ones. | **new** |
| HAProxy | $15 | 250 req/s · +6 ms · bots −70% | Spreads requests over servers and stops sending to the ones that fail health checks. | first time |
| Node.js | $30 | 30 req/s · 55 ms · GC | Common and cheap; garbage collection can slow it. |  |
| Java (Spring Boot) | $60 | 65 req/s · 45 ms · GC | Most capacity per box; garbage collection can slow it. | first time |
| Redis | $25 | 600 ops/s | Shared in-memory store: cache, sessions, counters. |  |
| PostgreSQL | $60 | 65 reads/s · 40 writes/s | Strong relational database with transactions and constraints. |  |

**Traps.** They are in the shop, they look useful, and they do not solve this level:

- **Read replica** ($45, +90% reads · 0 writes): It holds a copy of the data, but in this game it only serves reads and is not promoted.
- **Cloudflare CDN** ($50, 5000 req/s · +2 ms · bots −80%): Great for public pages. This portal is private and the traffic is local.

## Waves

| # | Name | Requests | Peak/s | Reads | Reward | Event | Effect | Answer |
|---|---|---|---|---|---|---|---|---|
| 1 | Monday logins | 150 | 15 | 75% | $30 | `campaign` Campaign links | write share +10 points | a database that takes writes; a cache does not help |
| 2 | Somebody trips on a cable | 240 | 25 | 75% | $40 | `serverCrash` Server crash | the first application server is down; +30 ms to switch over | one more server than the load needs |
| 3 | The "quick fix" on server 1 | 320 | 37 | 75% | $50 | `configDrift` Config drift | a hand-made change slows the servers: +60% work per request | Ansible sets every server back to the same state |
| 4 | Switch room drill | 400 | 46 | 75% | $60 | `lbCrash` Load balancer crash | the active balancer is down; +30 ms to switch over | a second balancer and keepalived |
| 5 | Payday, disk failure | 480 | 58 | 75% | – | `dbFailover` Primary database fails | the primary is lost for the whole wave; +30 ms to switch over | a standby that is promoted |

## Load model

What each part has to carry, per second. Symbols are explained in the [README](../README.md#how-the-numbers-work).

| Part | Load |
|---|---|
| Application servers | `P·(1.6 if ("configDrift"=event and not n(ansible)) else 1)` |
| Database | reads `P·r·(1-hit)`, writes `P·w` |
| Redis | `P·r+P` |
| HAProxy | `RAW` |
| Latency | +30 ms in waves 2, 4 and 5: the switch to the part that is left |

**Pass rules.** Besides capacity and latency the wave needs:

- Wave 2: sessions must be stored outside the servers (Redis). (`n(redis)`)
- Wave 4: two HAProxy boxes and keepalived. (`n(haproxy)>=2 and n(keepalived)`)
- Wave 5: a standby database. (`n(standby)`)

## Reference run

One way to win, bought wave by wave. No cards and no question rewards are counted.

| Wave | Buy | Spent / available | Fullest part | Latency | Why |
|---|---|---|---|---|---|
| 1 | Node.js + PostgreSQL | $90 / $130 | Servers 50% | 105 ms | One server, one database. Everything is a single point of failure. |
| 2 | HAProxy + Node.js + Redis | $160 / $160 | Servers 84% | 307 ms | One server dies, the other carries on, and nobody is logged out. |
| 3 | Ansible | $170 / $200 | Servers 61% | 136 ms | The hand-made change on server 1 is overwritten by the playbook. |
| 4 | HAProxy + keepalived (virtual IP) | $195 / $250 | Servers 77% | 239 ms | The address moves to the second balancer. |
| 5 | Standby database + Node.js | $270 / $310 | PostgreSQL 66% | 191 ms | The standby is promoted. The third server covers payday. |

**Builds that lose**

- **One load balancer** (HAProxy + 3× Node.js + Redis + PostgreSQL + Ansible): fails in wave 4. Three healthy servers, and no way to reach them.
- **Replica instead of standby** (2× HAProxy + keepalived (virtual IP) + 3× Node.js + Redis + PostgreSQL + Read replica + Ansible): fails in wave 5. Reads have a copy. Writes have nowhere to go.

## Questions

### Entry question

> The HR portal gets 58 requests per second on payday. Something will break almost every day.  
> You have $130, 5 waves, and a 450 ms limit.  
> Say you own three healthy servers and one load balancer. What is your weakest point?

| Answer | Good | Reply |
|---|---|---|
| The users |  | True in spirit. But the one box in front fails first. |
| The servers |  | You have three of them. Losing one is a bad morning, not a bad week. |
| The load balancer | ✔ | Yes. All three servers hide behind one box. |

### Checkpoint after wave 1

> A server will crash tomorrow. Users should not be logged out. Where do sessions live?

| Answer | Good | Reply |
|---|---|---|
| In the memory of each server |  | Then everybody on that server logs in again at 9:05. |
| Each user sticks to one server |  | And when that server dies, so does their session. |
| In Redis, shared by all servers | ✔ | Good. Any server can pick up any user. |

### Checkpoint after wave 4

> The database disk will fail. Which one saves the writes?

| Answer | Good | Reply |
|---|---|---|
| A standby that follows the primary | ✔ | Right. It is promoted and becomes the new primary. |
| A bigger primary |  | A bigger single point of failure is still single. |
| A read replica |  | In this setup it only answers reads. Nobody promotes it. |

## Cards

Level cards, offered next to the general ones:

- **Fire drill**: the switch to the healthy part costs no latency (0 instead of 30 ms in waves 2, 4 and 5).
- **Spare parts**: one free server with a clean setup, of the type of the strongest server you bought (Node.js if you bought none). The hand-made change of wave 3 does not slow it, even without Ansible. The general card *Donated server* gives the same, so it is not offered in this level.

## Ending

- **Won:** The auditors pulled their plugs and nobody called. They look a little disappointed.
- **Lost:** The portal gave in. Ask of each box: what happens when this one dies or gets slower?

## Build notes

Numbers in `src/lib/game/levels/data/office-portal.ts`, texts in `src/lib/game/levels/office-portal.ts`, English in `src/i18n/en/levels/office-portal.json`, tests in `tests/arena/office-portal.test.ts`.

New crash events for the load balancer and the database. Rule check: which role may fail and what replaces it. `configDrift` makes every request 60% more work on servers that Ansible does not manage.

Changed when the level was built:

- **Switching over.** A crash now costs 30 ms until the traffic has moved to the part that is left. The card *Fire drill* takes these 30 ms away; before, a crash had no latency of its own and the card could do nothing.
- **Wave 2.** The spike is 1.05 instead of 1.1 (25 requests per second instead of 26). With the 30 ms the reference run would have reached 443 of 450 ms with some seeds; now it stays at 335 ms or less.
- **Third star.** Every build that wins has 66% database load in wave 5, so *below 75%* came for free. *Below 60%* takes *Index + query tuning* (54%), *Cache warm-up* (49%) or a read replica next to the standby (52%). The replica costs $35 more than the reference run and breaks ★★, so all three stars take a card.
- **Spare parts.** Without Ansible, only the other servers do the extra work of wave 3: with three servers that is +40% instead of +60%.
- **Connections.** keepalived works only on HAProxy, Ansible only on a server, the standby only on PostgreSQL (`worksWith`).
- **Texts.** *One part will fail every day* was not true for waves 1 and 3. The reply about sessions said *one third of the office*, but the player has two servers there.

Mechanics: M1 Per-level catalog, M5 Failure of any role, M11 Checkpoint questions. See the [catalog](../catalog.md#mechanics).

Related in this repo: [`designs/ha-onprem-stack`](../../../catalog/system-design/designs/ha-onprem-stack.yaml).

## Sources

| Source | Part | Used for | Status |
|---|---|---|---|
| [HAProxy documentation](https://docs.haproxy.org/) (`haproxy-docs`) | Starter Guide 3.0: health checks, high availability | checks must match the failure; VRRP instead of cluster stacks | read |
| [The Twelve-Factor App](https://12factor.net/) (`twelve-factor`) | VI. Processes / IX. Disposability | no sticky sessions, sudden death is normal | read |
| [Stack Overflow: The Architecture - 2016 Edition](https://nickcraver.com/blog/2016/02/17/stack-overflow-the-architecture-2016-edition/) (`stackoverflow-architecture-2016`) | Load balancers, SQL, redundancy | paired boxes, replicas and two data centers | read |
| [Ansible Documentation](https://docs.ansible.com/) (`ansible-docs`) | Playbooks | repeatable setup | read |
| [C4 model — Deployment diagram](https://c4model.com/diagrams/deployment) (`c4-deployment-diagram`) | Deployment diagram | this level is a deployment view | library entry, not read for this design |

Costs, capacities and event effects are game assumptions. They do not come from the sources.

[← Pastebin](03-pastebin.md) · [All levels](../README.md) · [URL Shortener →](05-url-shortener.md)
