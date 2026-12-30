# Mimari Arenası: level design

27 levels and a tutorial for the game on the home page. Each level teaches one architecture from the [resource library](../../resources/README.md), and each one has its own shop. **All of them are in the game.** The designs were written before the code, and tests compare the two: if a number in a level changes, its file has to change as well.

- **Levels:** one file each in [`levels/`](levels/)
- **Tools, events, mechanics:** [catalog.md](catalog.md). There, ◦ marks what the first version of the game already had.
- **Balance:** measurements and decisions in [balance-report.md](balance-report.md)
- **Adding a level:** [the steps](TEAM.md#how-to-write-a-level) and [the files](#from-a-design-to-a-level)

## What the design changed

| | First version | Now |
|---|---|---|
| Levels | 14 levels that differed only in their numbers | 27 levels and a tutorial, one architecture per level |
| Shop | one shop with 15 tools for all levels | a shop per level, with traps that look right |
| Winning | one buying strategy won every level | each level has its own load model and its own pass rules |
| Failure | nine shared events, and only an application server could crash | 80 events, and other parts can fail too |
| Questions | one at the start, without effect | at the start, between waves (a right first answer gives $10) and sometimes after the win |

The tutorial and Personal Blog still use the shared load model of the first version. The other 26 levels bring their own.

## Level map

### Easy

One request path. The player finds the bottleneck and removes it.

| Level | Teaches | New tools | Track | Goal | Budget | Score |
|---|---|---|---|---|---|---|
| [Tutorial](levels/00-tutorial.md)  | Place, connect, start. The first two waves teach the controls and the first bottleneck. | – | Foundations | 600 ms | $100 | 0 |
| [1. Personal Blog](levels/01-blog.md) ★ | Many readers, few posts. Learn why reading the same thing twice should be free. | Varnish | Foundations | 600 ms | $100 | 2 |
| [2. Weather API](levels/02-weather-api.md) ★★ | Everybody asks the same question. Answer it before it reaches you. | – | Foundations | 400 ms | $110 | 2 |
| [3. Pastebin](levels/03-pastebin.md) ★★★ | Big text in the database makes every query heavy. Put the body somewhere else. | Object storage (MinIO / S3), Expiry job | Foundations | 500 ms | $120 | 3 |
| [4. Office Portal](levels/04-office-portal.md) ★★★★ | Things will break this week. Nobody in the office should notice. | keepalived (virtual IP), Standby database, Ansible | Infrastructure & delivery | 450 ms | $150 | 6 |
| [5. URL Shortener](levels/05-url-shortener.md) ★★★★★ | Short codes must never collide, and the redirect must be quick even when a server dies. | Key generation service | Foundations | 500 ms | $140 | 6 |
| [6. Public API](levels/06-public-api.md) ★★★★★★ | One customer's broken script must not take everybody else down. | Kong API gateway, etcd | Infrastructure & delivery | 420 ms | $155 | 6 |

### Medium

A second path appears: queues, direct uploads, open connections. Work can wait.

| Level | Teaches | New tools | Track | Goal | Budget | Score |
|---|---|---|---|---|---|---|
| [7. Notification Hub](levels/07-notification.md) ★ | Say "accepted" now, deliver later, and never deliver twice. | RabbitMQ, Push worker, Mail worker, Dead-letter queue, Idempotency store | Messaging | 400 ms | $150 | 9 |
| [8. Photo Sharing](levels/08-photo-meta.md) ★★ | Pictures are heavy. Keep them away from your servers. | Upload token service, Thumbnail worker | Media & files | 400 ms | $195 | 7 |
| [9. News Feed](levels/09-news-feed.md) ★★★ | Prepare each feed in advance, except for celebrities. | Fan-out worker, Neo4j | Messaging | 400 ms | $220 | 8 |
| [10. Concert Tickets](levels/10-ticketing.md) ★★★★ | Two people, one seat, the same second. | Waiting room, Seat hold (TTL lock) | Money & orders | 450 ms | $95 | 8 |
| [11. Chat App](levels/11-chat.md) ★★★★★ | Stop asking "anything new?" Keep the line open. | Envoy, WebSocket gateway, NATS pub/sub, ID generator | Messaging | 280 ms | $200 | 9 |
| [12. Nearby Rides](levels/12-nearby.md) ★★★★★★ | Where is the closest car, when all the cars are moving? | Geo index (geohash / H3) | Location | 320 ms | $160 | 8 |
| [13. Device Telemetry](levels/13-telemetry.md) ★★★★★★★ | Thousands of small numbers per second, and one of them is important. | Metrics collector, InfluxDB, Downsampling task, Alert engine | Data & search | 500 ms | $80 | 9 |

### Hard

Several paths, and one of them must be exactly right. The budget leaves little room.

| Level | Teaches | New tools | Track | Goal | Budget | Score |
|---|---|---|---|---|---|---|
| [14. Leaderboard](levels/14-leaderboard.md) ★ | A hundred thousand players, and each wants to know their rank right now. | Redis sorted set, Sorted set replica | Data & search | 220 ms | $155 | 11 |
| [15. Search Suggestions](levels/15-autocomplete.md) ★★ | An answer after every letter, before the next letter. | Suggestion cache (trie), Suggestion builder, MongoDB | Data & search | 150 ms | $185 | 12 |
| [16. Video Platform](levels/16-video.md) ★★★ | One upload becomes ten files, and each view costs money. | Video encoder, Streaming origin | Media & files | 380 ms | $210 | 10 |
| [17. File Sync](levels/17-file-sync.md) ★★★★ | One word changed in a 400 MB file. Please do not send 400 MB. | Block server, Change notifier | Media & files | 340 ms | $180 | 11 |
| [18. Web Crawler](levels/18-web-crawler.md) ★★★★★ | Read the whole web, politely, and never the same page twice. | URL frontier, Fetcher, Parser, DNS cache, Seen set (Bloom filter), Elasticsearch | Data & search | 900 ms | $170 | 12 |
| [19. Flash Sale](levels/19-flash-sale.md) ★★★★★★ | A thousand shops, one of them has a sale, and nobody else should feel it. | Pod router, Autoscaler, Stock counter, Order worker | Money & orders | 400 ms | $75 | 12 |
| [20. Release Day](levels/20-release-day.md) ★★★★★★★ | The system works. Now change it, five times, while people use it. | Canary controller (Argo Rollouts), Canary analysis, Feature flags, Readiness probe, Green environment | Infrastructure & delivery | 420 ms | $65 | 11 |

### Expert

Being correct while parts are failing. Speed alone never wins here.

| Level | Teaches | New tools | Track | Goal | Budget | Score |
|---|---|---|---|---|---|---|
| [21. The Trusted Pipeline](levels/21-supply-chain.md) ★ | Attackers no longer break in at the front. They wait in your build. | Secret scanner, SAST scan, Dependency scan (SCA), Image scan, Isolated build runner, Signer (cosign), Admission policy | Infrastructure & delivery | 490 ms | $60 | 13 |
| [22. Payment System](levels/22-ledger.md) ★★ | Money must not disappear, and it must not appear twice. | Payment executor, Circuit breaker, Reconciliation job | Money & orders | 300 ms | $150 | 14 |
| [23. Order Events](levels/23-order-events.md) ★★★ | Four services, one order, and no transaction that covers all of them. | Outbox relay (CDC), Saga orchestrator | Messaging | 240 ms | $195 | 14 |
| [24. Ad Click Counter](levels/24-ad-clicks.md) ★★★★ | Each click is money. Count it once, count it on time, and be able to count again. | Stream aggregator, ClickHouse, Recalculation job | Data & search | 320 ms | $120 | 14 |
| [25. Message Archive](levels/25-message-archive.md) ★★★★★ | Trillions of small rows on a ring of machines, and one of them is always broken. | ScyllaDB node, Data service (coalescing) | Data & search | 190 ms | $190 | 14 |
| [26. The Strangler](levels/26-monolith-split.md) ★★★★★★ | Replace every part of the plane without landing it. | Strangler facade, Extracted service, Data sync (CDC), Anti-corruption layer | Infrastructure & delivery | 460 ms | $115 | 14 |
| [27. Global Launch](levels/27-global-launch.md) ★★★★★★★ | All you have learned, on two continents. | Geo DNS, Second region, Cross-region replication | Foundations | 260 ms | $250 | 14 |

14 levels keep the id they had in the first version and 13 are new. `telemetry` moved from expert to medium, because its board is simple once the right store is chosen.

## Difficulty

Each level gets 0–3 points on six axes. The sum decides the tier.

| Axis | 0 | 1 | 2 | 3 |
|---|---|---|---|---|
| Concepts: new tools | none | 1–2 | 3 | 4 or more |
| Paths | one line | one side path | two side paths | several paths with different clients or regions |
| Correctness | dropped requests only | one simple rule | wrong results are possible | money, order or copies must be exact |
| Failure | nothing breaks | one part breaks | parts on different layers break | a failure in almost every wave |
| Latency goal | 500 ms or more | 350–499 ms | 220–349 ms | under 220 ms |
| Budget left after the reference run | 25% or more | 12–25% | 5–12% | under 5% |

| Tier | Points |
|---|---|
| Easy | 0–6 |
| Medium | 7–9 |
| Hard | 10–12 |
| Expert | 13–18 |

Concepts, latency and budget are computed from the level data. Paths, correctness and failure were set by hand.

| Level | Concepts | Paths | Correctness | Failure | Latency | Budget | Sum | Tier |
|---|---|---|---|---|---|---|---|---|
| [Tutorial](levels/00-tutorial.md) | 0 | 0 | 0 | 0 | 0 | 0 | **0** | easy |
| [1. Personal Blog](levels/01-blog.md) | 1 | 0 | 1 | 0 | 0 | 0 | **2** | easy |
| [2. Weather API](levels/02-weather-api.md) | 0 | 0 | 1 | 0 | 1 | 0 | **2** | easy |
| [3. Pastebin](levels/03-pastebin.md) | 1 | 1 | 1 | 0 | 0 | 0 | **3** | easy |
| [4. Office Portal](levels/04-office-portal.md) | 2 | 0 | 0 | 2 | 1 | 1 | **6** | easy |
| [5. URL Shortener](levels/05-url-shortener.md) | 1 | 1 | 2 | 1 | 0 | 1 | **6** | easy |
| [6. Public API](levels/06-public-api.md) | 1 | 1 | 1 | 1 | 1 | 1 | **6** | easy |
| [7. Notification Hub](levels/07-notification.md) | 3 | 1 | 1 | 2 | 1 | 1 | **9** | medium |
| [8. Photo Sharing](levels/08-photo-meta.md) | 1 | 2 | 1 | 1 | 1 | 1 | **7** | medium |
| [9. News Feed](levels/09-news-feed.md) | 1 | 2 | 1 | 2 | 1 | 1 | **8** | medium |
| [10. Concert Tickets](levels/10-ticketing.md) | 1 | 1 | 3 | 1 | 1 | 1 | **8** | medium |
| [11. Chat App](levels/11-chat.md) | 3 | 1 | 1 | 1 | 2 | 1 | **9** | medium |
| [12. Nearby Rides](levels/12-nearby.md) | 1 | 2 | 1 | 1 | 2 | 1 | **8** | medium |
| [13. Device Telemetry](levels/13-telemetry.md) | 3 | 1 | 2 | 2 | 0 | 1 | **9** | medium |
| [14. Leaderboard](levels/14-leaderboard.md) | 1 | 1 | 3 | 2 | 2 | 2 | **11** | hard |
| [15. Search Suggestions](levels/15-autocomplete.md) | 2 | 2 | 2 | 1 | 3 | 2 | **12** | hard |
| [16. Video Platform](levels/16-video.md) | 1 | 3 | 1 | 2 | 1 | 2 | **10** | hard |
| [17. File Sync](levels/17-file-sync.md) | 1 | 3 | 2 | 1 | 2 | 2 | **11** | hard |
| [18. Web Crawler](levels/18-web-crawler.md) | 3 | 2 | 3 | 2 | 0 | 2 | **12** | hard |
| [19. Flash Sale](levels/19-flash-sale.md) | 3 | 2 | 2 | 2 | 1 | 2 | **12** | hard |
| [20. Release Day](levels/20-release-day.md) | 3 | 1 | 2 | 3 | 1 | 1 | **11** | hard |
| [21. The Trusted Pipeline](levels/21-supply-chain.md) | 3 | 1 | 3 | 3 | 1 | 2 | **13** | expert |
| [22. Payment System](levels/22-ledger.md) | 2 | 2 | 3 | 3 | 2 | 2 | **14** | expert |
| [23. Order Events](levels/23-order-events.md) | 1 | 3 | 3 | 3 | 2 | 2 | **14** | expert |
| [24. Ad Click Counter](levels/24-ad-clicks.md) | 2 | 2 | 3 | 3 | 2 | 2 | **14** | expert |
| [25. Message Archive](levels/25-message-archive.md) | 1 | 3 | 3 | 3 | 3 | 1 | **14** | expert |
| [26. The Strangler](levels/26-monolith-split.md) | 3 | 3 | 3 | 3 | 1 | 1 | **14** | expert |
| [27. Global Launch](levels/27-global-launch.md) | 2 | 3 | 2 | 3 | 2 | 2 | **14** | expert |

The second category is the **track**, the topic of a level. The level screen has a filter for it:

- **Foundations:** [Tutorial](levels/00-tutorial.md), [1. Personal Blog](levels/01-blog.md), [2. Weather API](levels/02-weather-api.md), [3. Pastebin](levels/03-pastebin.md), [5. URL Shortener](levels/05-url-shortener.md), [27. Global Launch](levels/27-global-launch.md)
- **Messaging:** [7. Notification Hub](levels/07-notification.md), [9. News Feed](levels/09-news-feed.md), [11. Chat App](levels/11-chat.md), [23. Order Events](levels/23-order-events.md)
- **Media & files:** [8. Photo Sharing](levels/08-photo-meta.md), [16. Video Platform](levels/16-video.md), [17. File Sync](levels/17-file-sync.md)
- **Data & search:** [13. Device Telemetry](levels/13-telemetry.md), [14. Leaderboard](levels/14-leaderboard.md), [15. Search Suggestions](levels/15-autocomplete.md), [18. Web Crawler](levels/18-web-crawler.md), [24. Ad Click Counter](levels/24-ad-clicks.md), [25. Message Archive](levels/25-message-archive.md)
- **Money & orders:** [10. Concert Tickets](levels/10-ticketing.md), [19. Flash Sale](levels/19-flash-sale.md), [22. Payment System](levels/22-ledger.md)
- **Infrastructure & delivery:** [4. Office Portal](levels/04-office-portal.md), [6. Public API](levels/06-public-api.md), [20. Release Day](levels/20-release-day.md), [21. The Trusted Pipeline](levels/21-supply-chain.md), [26. The Strangler](levels/26-monolith-split.md)
- **Location:** [12. Nearby Rides](levels/12-nearby.md)

## The shop

- A shop has 7–14 tools. No two levels have the same shop.
- There are 92 tools: 15 from the first version and 77 that came with the levels. A new tool appears in exactly one level for the first time and can return later.
- **Traps** are tools that look right. Each level file says why they are tempting and why they fail. The check showed that buying a trap never leads to a cheaper win.
- 16 levels have a **dial**: one setting with three choices, for example how long to wait for late events.

## How to read a level file

- **Data block:** id, tier, budget, goal, shop, waves, one winning run. The game keeps the same numbers in `src/lib/game/levels/data/<id>.ts`.
- **Story and goals:** what happens, what the player learns, and the three star objectives
- **Target architecture:** diagram, and the reasons with their sources
- **Catalog:** the shop, with traps
- **Waves and load model:** events, and what each part has to carry
- **Reference run:** one build that wins, and builds that must lose. Good test data.
- **Questions:** entry question, checkpoints between waves, sometimes a debrief. Three answers each, one is right.
- **Build notes:** which mechanics the level needs
- **Sources:** which part of which source was used, and whether it was really read

The questions follow the rules in `tests/story.test.ts`: at most 190 characters per line, the entry question names the peak, the budget, the waves and the goal once, and the endings contain no numbers of that kind. Turkish is the source language of the app: the game shows the Turkish text of `src/lib/game/levels/<id>.ts` and its English version in `src/i18n/en/levels/<id>.json`.

## How the numbers work

The formulas are in `src/lib/game/levels/engine.ts`. The tutorial and Personal Blog use the ones in `src/lib/game/simulation.ts`, which have fewer parts.

| Symbol | Meaning |
|---|---|
| `U` | users at the peak: requests ÷ 10 × spike |
| `B` | bots that pass the filters |
| `P` | U + B, what reaches the servers |
| `RAW` | users and all bots, what hits the first part |
| `r, w` | share of reads and of writes, w = 1 − r |
| `hit` | cache hit rate after events, 0 without a cache |
| `edge` | edgeShare × cacheHit if a CDN is on the board, else 0 |
| `n(x)` | how many of tool x are on the board |
| `i, event` | number and event of the wave |
| `job(x)` | x × 10 ÷ (10 + drainSeconds): work that may finish after the wave |

- **Load** of a part = what it carries ÷ (capacity × number of copies). Over 100% means lost requests.
- **Servers share the load equally**, also when their types differ. The weakest server decides: Go next to Node.js carries no more than Node.js.
- **Database load** = reads ÷ read capacity + writes ÷ write capacity.
- **Waiting time** = service time × load ÷ (1 − load), with the load capped at 97%.
- **Latency** = the sum of base time and waiting time along the path of a request.
- **A wave is won** if no part is over 100%, the latency is under the goal and all pass rules are met.

**What was checked.** A small script with these formulas ran every level. The reference run stays at or below 92% load and 92% of the latency goal in each wave and never spends more than it has. Every losing build is affordable at that point, and it does fail. The script is not the game engine. The game has its own proof: `tests/arena/proof.test.ts` plays all of these designs in the real engine. Each of the 26 levels with its own load model also has its own test, which calls `checkLevel` from `tests/arena/kit.ts`. The tutorial and Personal Blog are checked in `tests/arena-levels.test.ts`.

Costs, capacities and event effects are game values, chosen for balance. They are not benchmarks.

## From a design to a level

| File | What it holds |
|---|---|
| `docs/arena/levels/NN-<id>.md` | the design with its sources, in English |
| `src/lib/game/levels/data/<id>.ts` | the numbers: budget, shop, waves, load model, pass rules |
| `src/lib/game/levels/<id>.ts` | the Turkish texts, the questions, the level cards and the dial |
| `src/i18n/en/levels/<id>.json` | the English texts |
| `tests/arena/<id>.test.ts` | the comparison with the design, and loads computed by hand |

[TEAM.md](TEAM.md#how-to-write-a-level) has the steps. Every level keeps the rules of the first version: more requests in every wave, a different event in each wave, and no reward after the last one.

The levels needed new mechanics, and all of them are built ([what each one does](catalog.md#mechanics)). The table shows which mechanic each level was waiting for:

| Mechanics | Levels |
|---|---|
| M1 Per-level catalog, M11 Checkpoint questions | [Tutorial](levels/00-tutorial.md), [1. Personal Blog](levels/01-blog.md) |
| M9 Dial | [2. Weather API](levels/02-weather-api.md) |
| M2 Traffic classes | [3. Pastebin](levels/03-pastebin.md), [5. URL Shortener](levels/05-url-shortener.md), [6. Public API](levels/06-public-api.md), [12. Nearby Rides](levels/12-nearby.md) |
| M5 Failure of any role | [4. Office Portal](levels/04-office-portal.md), [20. Release Day](levels/20-release-day.md) |
| M6 Integrity counter | [10. Concert Tickets](levels/10-ticketing.md), [13. Device Telemetry](levels/13-telemetry.md), [14. Leaderboard](levels/14-leaderboard.md), [21. The Trusted Pipeline](levels/21-supply-chain.md), [26. The Strangler](levels/26-monolith-split.md) |
| M3 Asynchronous path, M4 External nodes | [7. Notification Hub](levels/07-notification.md), [9. News Feed](levels/09-news-feed.md), [15. Search Suggestions](levels/15-autocomplete.md), [18. Web Crawler](levels/18-web-crawler.md), [22. Payment System](levels/22-ledger.md), [23. Order Events](levels/23-order-events.md), [24. Ad Click Counter](levels/24-ad-clicks.md) |
| M7 Direct path | [8. Photo Sharing](levels/08-photo-meta.md), [16. Video Platform](levels/16-video.md) |
| M8 Connection capacity | [11. Chat App](levels/11-chat.md), [17. File Sync](levels/17-file-sync.md) |
| M10 Zones | [19. Flash Sale](levels/19-flash-sale.md), [25. Message Archive](levels/25-message-archive.md), [27. Global Launch](levels/27-global-launch.md) |

## Sources

The levels use 64 of the 171 entries in the library. All texts are in our own words. Not every source could be read, and each level file says which. *Read* means the part named in the level file, not the whole site:

- **Read:** 48
- **Abstract only:** 1
- **Library entry, not read for this design:** 11
- **Chapter title only:** 2
- **Not readable for us (HTTP 403), further reading:** 2

The reasons in "Target architecture" only cite sources that were read. Where a reason is our own, the file says so. The other entries are pointers for the reader.

| Source | Levels | Status |
|---|---|---|
| [Dynamo: Amazon's Highly Available Key-value Store (SOSP 2007)](https://www.allthingsdistributed.com/2007/10/amazons_dynamo.html) | [25](levels/25-message-archive.md) | read |
| [Ansible Documentation](https://docs.ansible.com/) | [4](levels/04-office-portal.md) | read |
| [Argo Rollouts Documentation](https://argoproj.github.io/argo-rollouts/) | [20](levels/20-release-day.md) | read |
| [Cache-Aside pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside) | [1](levels/01-blog.md), [2](levels/02-weather-api.md), [15](levels/15-autocomplete.md) | read |
| [Circuit Breaker pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker) | [22](levels/22-ledger.md) | read |
| [Competing Consumers pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/competing-consumers) | [7](levels/07-notification.md), [16](levels/16-video.md), [22](levels/22-ledger.md) | read |
| [Publisher-Subscriber pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/publisher-subscriber) | [23](levels/23-order-events.md) | read |
| [Queue-Based Load Leveling pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/queue-based-load-leveling) | [7](levels/07-notification.md), [10](levels/10-ticketing.md), [19](levels/19-flash-sale.md), [22](levels/22-ledger.md) | read |
| [Rate Limiting pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/rate-limiting-pattern) | [6](levels/06-public-api.md) | read |
| [Sharding pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/sharding) | [14](levels/14-leaderboard.md), [24](levels/24-ad-clicks.md) | read |
| [Valet Key pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/valet-key) | [8](levels/08-photo-meta.md), [16](levels/16-video.md) | read |
| [Strangler Fig pattern (Azure Architecture Center)](https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig) | [26](levels/26-monolith-split.md) | read |
| [How Discord Stores Billions of Messages](https://discord.com/blog/how-discord-stores-billions-of-messages) | [11](levels/11-chat.md), [25](levels/25-message-archive.md) | read |
| [How Discord Stores Trillions of Messages](https://discord.com/blog/how-discord-stores-trillions-of-messages) | [25](levels/25-message-archive.md) | read |
| [Inside the Magic Pocket](https://dropbox.tech/infrastructure/inside-the-magic-pocket) | [17](levels/17-file-sync.md) | read |
| [Architectural Styles and the Design of Network-based Software Architectures – Chapter 5: REST](https://ics.uci.edu/~fielding/pubs/dissertation/rest_arch_style.htm) | [2](levels/02-weather-api.md) | read |
| [BlueGreenDeployment](https://martinfowler.com/bliki/BlueGreenDeployment.html) | [20](levels/20-release-day.md) | read |
| [CanaryRelease](https://martinfowler.com/bliki/CanaryRelease.html) | [20](levels/20-release-day.md) | read |
| [Feature Toggles (aka Feature Flags)](https://martinfowler.com/articles/feature-toggles.html) | [20](levels/20-release-day.md) | read |
| [StranglerFigApplication](https://martinfowler.com/bliki/StranglerFigApplication.html) | [26](levels/26-monolith-split.md) | read |
| [Kubernetes at GitHub](https://github.blog/engineering/infrastructure/kubernetes-at-github/) | [20](levels/20-release-day.md) | read |
| [The Site Reliability Workbook](https://sre.google/workbook/table-of-contents/) | [20](levels/20-release-day.md) | read |
| [HAProxy documentation](https://docs.haproxy.org/) | [4](levels/04-office-portal.md) | read |
| [InfluxDB OSS v2 Documentation](https://docs.influxdata.com/influxdb/v2/) | [13](levels/13-telemetry.md), [24](levels/24-ad-clicks.md) | read |
| [Configure Liveness, Readiness and Startup Probes](https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/) | [20](levels/20-release-day.md) | read |
| [Apache Kafka — Introduction](https://kafka.apache.org/intro) | [12](levels/12-nearby.md), [13](levels/13-telemetry.md), [14](levels/14-leaderboard.md), [15](levels/15-autocomplete.md), [23](levels/23-order-events.md), [24](levels/24-ad-clicks.md) | read |
| [Kubernetes Documentation](https://kubernetes.io/docs/home/) | [19](levels/19-flash-sale.md) | read |
| [Engineering the next generation of LinkedIn's Feed](https://www.linkedin.com/blog/engineering/feed/engineering-the-next-generation-of-linkedins-feed) | [9](levels/09-news-feed.md) | read |
| [The WebSocket API (WebSockets)](https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API) | [11](levels/11-chat.md) | read |
| [Netflix Open Connect](https://openconnect.netflix.com/en/) | [16](levels/16-video.md), [27](levels/27-global-launch.md) | read |
| [OWASP Top 10 CI/CD Security Risks](https://owasp.org/www-project-top-10-ci-cd-security-risks/) | [21](levels/21-supply-chain.md) | read |
| [OWASP DevSecOps Guideline](https://owasp.org/www-project-devsecops-guideline/) | [21](levels/21-supply-chain.md) | read |
| [System Design Primer — Design Pastebin.com (or Bit.ly)](https://github.com/donnemartin/system-design-primer/blob/master/solutions/system_design/pastebin/README.md) | [3](levels/03-pastebin.md), [5](levels/05-url-shortener.md) | read |
| [System Design Primer — Design a system that scales to millions of users on AWS](https://github.com/donnemartin/system-design-primer/blob/master/solutions/system_design/scaling_aws/README.md) | [0](levels/00-tutorial.md), [2](levels/02-weather-api.md), [3](levels/03-pastebin.md), [8](levels/08-photo-meta.md), [27](levels/27-global-launch.md) | read |
| [System Design Primer — Design the Twitter timeline and search](https://github.com/donnemartin/system-design-primer/blob/master/solutions/system_design/twitter/README.md) | [9](levels/09-news-feed.md), [15](levels/15-autocomplete.md) | read |
| [System Design Primer — Design a web crawler](https://github.com/donnemartin/system-design-primer/blob/master/solutions/system_design/web_crawler/README.md) | [18](levels/18-web-crawler.md) | read |
| [RabbitMQ Tutorials](https://www.rabbitmq.com/tutorials) | [7](levels/07-notification.md) | read |
| [A Pods Architecture To Allow Shopify To Scale](https://shopify.engineering/a-pods-architecture-to-allow-shopify-to-scale) | [19](levels/19-flash-sale.md) | read |
| [Sigstore (cosign, Rekor, Fulcio)](https://www.sigstore.dev/) | [21](levels/21-supply-chain.md) | read |
| [Scaling Slack's Job Queue](https://slack.engineering/scaling-slacks-job-queue/) | [23](levels/23-order-events.md) | read |
| [Real-time Messaging](https://slack.engineering/real-time-messaging/) | [11](levels/11-chat.md), [27](levels/27-global-launch.md) | read |
| [SLSA – Supply-chain Levels for Software Artifacts](https://slsa.dev/) | [21](levels/21-supply-chain.md) | read |
| [Stack Overflow: The Architecture - 2016 Edition](https://nickcraver.com/blog/2016/02/17/stack-overflow-the-architecture-2016-edition/) | [4](levels/04-office-portal.md), [27](levels/27-global-launch.md) | read |
| [Scaling your API with rate limiters](https://stripe.com/blog/rate-limiters) | [6](levels/06-public-api.md) | read |
| [The System Design Primer](https://github.com/donnemartin/system-design-primer) | [1](levels/01-blog.md), [2](levels/02-weather-api.md), [5](levels/05-url-shortener.md), [14](levels/14-leaderboard.md) | read |
| [The Twelve-Factor App](https://12factor.net/) | [0](levels/00-tutorial.md), [4](levels/04-office-portal.md) | read |
| [H3: Uber's Hexagonal Hierarchical Spatial Index](https://www.uber.com/blog/h3/) | [12](levels/12-nearby.md) | read |
| [Uber's Real-Time Push Platform](https://www.uber.com/blog/real-time-push-platform/) | [7](levels/07-notification.md), [11](levels/11-chat.md) | read |
| [AWS Well-Architected Framework](https://docs.aws.amazon.com/wellarchitected/latest/framework/welcome.html) | [27](levels/27-global-launch.md) | library entry, not read for this design |
| [Building Microservices (2nd Edition)](https://samnewman.io/books/building_microservices_2nd_edition/) | [26](levels/26-monolith-split.md) | library entry, not read for this design |
| [System Design Interview (ByteByteGo online course)](https://bytebytego.com/courses/system-design-interview) | [5](levels/05-url-shortener.md), [6](levels/06-public-api.md), [7](levels/07-notification.md), [9](levels/09-news-feed.md), [10](levels/10-ticketing.md), [11](levels/11-chat.md), [12](levels/12-nearby.md), [13](levels/13-telemetry.md), [14](levels/14-leaderboard.md), [15](levels/15-autocomplete.md), [17](levels/17-file-sync.md), [18](levels/18-web-crawler.md), [19](levels/19-flash-sale.md), [22](levels/22-ledger.md), [24](levels/24-ad-clicks.md), [25](levels/25-message-archive.md), [27](levels/27-global-launch.md) | chapter title only |
| [C4 model — Deployment diagram](https://c4model.com/diagrams/deployment) | [4](levels/04-office-portal.md) | library entry, not read for this design |
| [What is a CDN?](https://www.cloudflare.com/learning/cdn/what-is-a-cdn/) | [2](levels/02-weather-api.md), [8](levels/08-photo-meta.md), [16](levels/16-video.md) | not readable for us (HTTP 403), further reading |
| [Designing Data-Intensive Applications](https://dataintensive.net/) | [10](levels/10-ticketing.md), [23](levels/23-order-events.md), [24](levels/24-ad-clicks.md) | library entry, not read for this design |
| [What is Elasticsearch?](https://www.elastic.co/docs/get-started) | [18](levels/18-web-crawler.md) | library entry, not read for this design |
| [Scaling Memcache at Facebook (NSDI '13)](https://www.usenix.org/conference/nsdi13/technical-sessions/presentation/nishtala) | [1](levels/01-blog.md) | abstract only |
| [Line protocol (InfluxDB)](https://docs.influxdata.com/influxdb/cloud/reference/syntax/line-protocol/) | [13](levels/13-telemetry.md) | library entry, not read for this design |
| [Monolith to Microservices](https://samnewman.io/books/monolith-to-microservices/) | [26](levels/26-monolith-split.md) | library entry, not read for this design |
| [Automated Canary Analysis at Netflix with Kayenta](https://netflixtechblog.com/automated-canary-analysis-at-netflix-with-kayenta-3260bc7acc69) | [20](levels/20-release-day.md) | not readable for us (HTTP 403), further reading |
| [NIST SP 800-218 – Secure Software Development Framework (SSDF)](https://csrc.nist.gov/pubs/sp/800/218/final) | [21](levels/21-supply-chain.md) | library entry, not read for this design |
| [Release It! Design and Deploy Production-Ready Software (2nd Edition)](https://pragprog.com/titles/mnee2/release-it-second-edition/) | [22](levels/22-ledger.md) | library entry, not read for this design |
| [Software Architecture: The Hard Parts](https://www.oreilly.com/library/view/software-architecture-the/9781492086888/) | [23](levels/23-order-events.md) | library entry, not read for this design |
| [System Design Interview – An Insider's Guide (Volume 1)](https://bytebytego.com/) | [0](levels/00-tutorial.md), [1](levels/01-blog.md), [8](levels/08-photo-meta.md), [16](levels/16-video.md), [17](levels/17-file-sync.md) | chapter title only |
| [Trivy](https://trivy.dev/) | [21](levels/21-supply-chain.md) | library entry, not read for this design |
