# Tools, events and mechanics

Everything the [levels](README.md) use: 92 tools, 80 events, 11 mechanics. All numbers are game values.

## Tools

*Shape* is one of the eight drawings the board already has. *Logo* is a slug of `simple-icons`; without one the tool gets a monogram.

### Entry

| Tool | id | Cost | Numbers | What it does | First level | Also in | Shape | Logo |
|---|---|---|---|---|---|---|---|---|
| Cloudflare CDN ◦ | `cdn` | $50 | 5000 req/s · +2 ms · bots −80% | Answers public, cacheable reads close to the user. Does nothing for writes or personal pages. | [2. Weather API](levels/02-weather-api.md) | [4](levels/04-office-portal.md), [6](levels/06-public-api.md), [8](levels/08-photo-meta.md), [9](levels/09-news-feed.md), [10](levels/10-ticketing.md), [15](levels/15-autocomplete.md), [16](levels/16-video.md), [17](levels/17-file-sync.md), [19](levels/19-flash-sale.md), [27](levels/27-global-launch.md) | globe | cloudflare |
| HAProxy ◦ | `haproxy` | $15 | 250 req/s · +6 ms · bots −70% | Spreads requests over servers and stops sending to the ones that fail health checks. | [4. Office Portal](levels/04-office-portal.md) | [5](levels/05-url-shortener.md), [8](levels/08-photo-meta.md), [9](levels/09-news-feed.md), [10](levels/10-ticketing.md), [11](levels/11-chat.md), [14](levels/14-leaderboard.md), [15](levels/15-autocomplete.md), [16](levels/16-video.md), [17](levels/17-file-sync.md), [20](levels/20-release-day.md), [22](levels/22-ledger.md), [27](levels/27-global-launch.md) | router | haproxy |
| Nginx ◦ | `nginx` | $10 | 170 req/s · +4 ms · bots −40% | Cheap reverse proxy and balancer with a weaker bot filter. | [Tutorial](levels/00-tutorial.md) | [1](levels/01-blog.md), [2](levels/02-weather-api.md), [3](levels/03-pastebin.md), [5](levels/05-url-shortener.md), [6](levels/06-public-api.md), [7](levels/07-notification.md), [18](levels/18-web-crawler.md) | router | nginx |
| Varnish | `varnish` | $20 | 400 req/s · +3 ms · 50% of reads | HTTP cache in your own network: whole responses are answered before they reach a server. | [1. Personal Blog](levels/01-blog.md) | [2](levels/02-weather-api.md) | router | monogram |
| keepalived (virtual IP) | `keepalived` | $10 | moves the IP in 1 s | Two load balancers share one address; if the active one dies, the other takes it. | [4. Office Portal](levels/04-office-portal.md) | [26](levels/26-monolith-split.md) | router | monogram |
| Kong API gateway | `kong` | $35 | 220 req/s · +8 ms | One door for the API: identity, routing and rate limits per client. | [6. Public API](levels/06-public-api.md) | – | router | kong |
| Waiting room | `waiting-room` | $30 | admits a fixed rate | Holds extra buyers on a light page and lets them in at the speed checkout can handle. | [10. Concert Tickets](levels/10-ticketing.md) | – | router | monogram |
| Envoy | `envoy` | $25 | 300 req/s · +4 ms · bots −50% | Layer-7 proxy that keeps long connections and can split traffic by weight. | [11. Chat App](levels/11-chat.md) | [12](levels/12-nearby.md), [23](levels/23-order-events.md), [25](levels/25-message-archive.md) | router | envoyproxy |
| Pod router | `pod-router` | $30 | 250 req/s · +3 ms | Looks at the shop and sends the request to that shop's own pod. | [19. Flash Sale](levels/19-flash-sale.md) | – | router | monogram |
| Strangler facade | `facade` | $25 | 250 req/s · +5 ms | Sits in front of old and new system and decides, per feature, who answers. | [26. The Strangler](levels/26-monolith-split.md) | – | router | nginx |
| Geo DNS | `geo-dns` | $20 | sends users to the nearest healthy region | Answers with the closest region and skips a region that fails its health check. | [27. Global Launch](levels/27-global-launch.md) | – | globe | monogram |

### Servers

| Tool | id | Cost | Numbers | What it does | First level | Also in | Shape | Logo |
|---|---|---|---|---|---|---|---|---|
| Python (FastAPI) ◦ | `python` | $20 | 20 req/s · 60 ms | Cheapest server, slowest base time. | [Tutorial](levels/00-tutorial.md) | [1](levels/01-blog.md), [3](levels/03-pastebin.md) | rack | python |
| Node.js ◦ | `node` | $30 | 30 req/s · 55 ms · GC | Common and cheap; garbage collection can slow it. | [Tutorial](levels/00-tutorial.md) | [1](levels/01-blog.md), [2](levels/02-weather-api.md), [3](levels/03-pastebin.md), [4](levels/04-office-portal.md), [5](levels/05-url-shortener.md), [6](levels/06-public-api.md), [7](levels/07-notification.md), [8](levels/08-photo-meta.md), [9](levels/09-news-feed.md), [10](levels/10-ticketing.md), [11](levels/11-chat.md), [12](levels/12-nearby.md), [14](levels/14-leaderboard.md), [15](levels/15-autocomplete.md), [16](levels/16-video.md), [17](levels/17-file-sync.md), [19](levels/19-flash-sale.md), [20](levels/20-release-day.md), [23](levels/23-order-events.md), [25](levels/25-message-archive.md), [27](levels/27-global-launch.md) | rack | nodejs |
| Go ◦ | `go` | $45 | 45 req/s · 35 ms | Low base time, no GC penalty in this game. | [2. Weather API](levels/02-weather-api.md) | [5](levels/05-url-shortener.md), [6](levels/06-public-api.md), [7](levels/07-notification.md), [8](levels/08-photo-meta.md), [9](levels/09-news-feed.md), [10](levels/10-ticketing.md), [11](levels/11-chat.md), [12](levels/12-nearby.md), [14](levels/14-leaderboard.md), [15](levels/15-autocomplete.md), [16](levels/16-video.md), [17](levels/17-file-sync.md), [19](levels/19-flash-sale.md), [20](levels/20-release-day.md), [22](levels/22-ledger.md), [23](levels/23-order-events.md), [25](levels/25-message-archive.md), [27](levels/27-global-launch.md) | rack | go |
| Java (Spring Boot) ◦ | `java` | $60 | 65 req/s · 45 ms · GC | Most capacity per box; garbage collection can slow it. | [4. Office Portal](levels/04-office-portal.md) | [5](levels/05-url-shortener.md), [6](levels/06-public-api.md), [7](levels/07-notification.md), [8](levels/08-photo-meta.md), [14](levels/14-leaderboard.md), [16](levels/16-video.md), [19](levels/19-flash-sale.md), [20](levels/20-release-day.md), [22](levels/22-ledger.md), [26](levels/26-monolith-split.md), [27](levels/27-global-launch.md) | rack | springboot |
| Extracted service | `module-svc` | $35 | 45 req/s · 35 ms | One business feature, moved out of the monolith. | [26. The Strangler](levels/26-monolith-split.md) | – | rack | monogram |

### Cache

| Tool | id | Cost | Numbers | What it does | First level | Also in | Shape | Logo |
|---|---|---|---|---|---|---|---|---|
| Redis ◦ | `redis` | $25 | 600 ops/s | Shared in-memory store: cache, sessions, counters. | [Tutorial](levels/00-tutorial.md) | [1](levels/01-blog.md), [2](levels/02-weather-api.md), [3](levels/03-pastebin.md), [4](levels/04-office-portal.md), [5](levels/05-url-shortener.md), [6](levels/06-public-api.md), [7](levels/07-notification.md), [8](levels/08-photo-meta.md), [9](levels/09-news-feed.md), [10](levels/10-ticketing.md), [11](levels/11-chat.md), [12](levels/12-nearby.md), [13](levels/13-telemetry.md), [14](levels/14-leaderboard.md), [15](levels/15-autocomplete.md), [16](levels/16-video.md), [17](levels/17-file-sync.md), [18](levels/18-web-crawler.md), [19](levels/19-flash-sale.md), [20](levels/20-release-day.md), [21](levels/21-supply-chain.md), [22](levels/22-ledger.md), [23](levels/23-order-events.md), [24](levels/24-ad-clicks.md), [25](levels/25-message-archive.md), [26](levels/26-monolith-split.md), [27](levels/27-global-launch.md) | disks | redis |
| Memcached ◦ | `memcached` | $15 | 900 ops/s · hit −10 pts | Cheap plain key-value cache. | [Tutorial](levels/00-tutorial.md) | [1](levels/01-blog.md), [5](levels/05-url-shortener.md) | disks | memcached |

### Messaging

| Tool | id | Cost | Numbers | What it does | First level | Also in | Shape | Logo |
|---|---|---|---|---|---|---|---|---|
| Apache Kafka ◦ | `kafka` | $35 | 400 msg/s · halves DB writes | Durable, partitioned log. Events stay after they are read, so many consumers can use them. | [1. Personal Blog](levels/01-blog.md) | [7](levels/07-notification.md), [12](levels/12-nearby.md), [13](levels/13-telemetry.md), [14](levels/14-leaderboard.md), [15](levels/15-autocomplete.md), [16](levels/16-video.md), [18](levels/18-web-crawler.md), [23](levels/23-order-events.md), [24](levels/24-ad-clicks.md), [27](levels/27-global-launch.md) | pipe | kafka |
| RabbitMQ | `rabbitmq` | $25 | 200 msg/s | Work queue: a message goes to one worker and is removed after the acknowledgement. | [7. Notification Hub](levels/07-notification.md) | [8](levels/08-photo-meta.md), [9](levels/09-news-feed.md), [11](levels/11-chat.md), [16](levels/16-video.md), [17](levels/17-file-sync.md), [19](levels/19-flash-sale.md), [22](levels/22-ledger.md), [23](levels/23-order-events.md) | pipe | rabbitmq |
| Dead-letter queue | `dlq` | $10 | holds failed messages | A message that keeps failing is moved here instead of blocking the workers. | [7. Notification Hub](levels/07-notification.md) | [22](levels/22-ledger.md) | pipe | monogram |
| NATS pub/sub | `nats` | $20 | 500 msg/s | Copies a message to every subscribed gateway. | [11. Chat App](levels/11-chat.md) | – | pipe | natsdotio |
| URL frontier | `frontier` | $30 | 250 URLs/s | Priority queues in front, one polite queue per host behind. | [18. Web Crawler](levels/18-web-crawler.md) | – | pipe | monogram |

### Databases

| Tool | id | Cost | Numbers | What it does | First level | Also in | Shape | Logo |
|---|---|---|---|---|---|---|---|---|
| SQLite ◦ | `sqlite` | $10 | 36 reads/s · 24 writes/s | One file. Great start, no copies. | [Tutorial](levels/00-tutorial.md) | [1](levels/01-blog.md), [2](levels/02-weather-api.md), [3](levels/03-pastebin.md) | cylinder | sqlite |
| MySQL ◦ | `mysql` | $40 | 50 reads/s · 30 writes/s | Mid-price relational database. | [Tutorial](levels/00-tutorial.md) | [1](levels/01-blog.md), [2](levels/02-weather-api.md), [3](levels/03-pastebin.md), [5](levels/05-url-shortener.md), [7](levels/07-notification.md), [10](levels/10-ticketing.md), [12](levels/12-nearby.md), [16](levels/16-video.md), [17](levels/17-file-sync.md), [19](levels/19-flash-sale.md) | cylinder | mysql |
| PostgreSQL ◦ | `postgres` | $60 | 65 reads/s · 40 writes/s | Strong relational database with transactions and constraints. | [3. Pastebin](levels/03-pastebin.md) | [4](levels/04-office-portal.md), [6](levels/06-public-api.md), [8](levels/08-photo-meta.md), [9](levels/09-news-feed.md), [10](levels/10-ticketing.md), [11](levels/11-chat.md), [12](levels/12-nearby.md), [13](levels/13-telemetry.md), [14](levels/14-leaderboard.md), [15](levels/15-autocomplete.md), [17](levels/17-file-sync.md), [20](levels/20-release-day.md), [22](levels/22-ledger.md), [23](levels/23-order-events.md), [24](levels/24-ad-clicks.md), [26](levels/26-monolith-split.md), [27](levels/27-global-launch.md) | cylinder | postgresql |
| Apache Cassandra ◦ | `cassandra` | $75 | 40 reads/s · 110 writes/s | Wide-column store built for heavy writes. No multi-row transactions. | [5. URL Shortener](levels/05-url-shortener.md) | [8](levels/08-photo-meta.md), [9](levels/09-news-feed.md), [10](levels/10-ticketing.md), [11](levels/11-chat.md), [13](levels/13-telemetry.md), [14](levels/14-leaderboard.md), [17](levels/17-file-sync.md), [18](levels/18-web-crawler.md), [19](levels/19-flash-sale.md), [22](levels/22-ledger.md), [23](levels/23-order-events.md), [24](levels/24-ad-clicks.md), [25](levels/25-message-archive.md), [27](levels/27-global-launch.md) | cylinder | cassandra |
| Read replica ◦ | `replica` | $45 | +90% reads · 0 writes | Copy of MySQL or PostgreSQL that serves reads. Lags a little behind the primary. | [2. Weather API](levels/02-weather-api.md) | [3](levels/03-pastebin.md), [4](levels/04-office-portal.md), [5](levels/05-url-shortener.md), [8](levels/08-photo-meta.md), [9](levels/09-news-feed.md), [12](levels/12-nearby.md), [14](levels/14-leaderboard.md), [19](levels/19-flash-sale.md), [27](levels/27-global-launch.md) | replica | monogram |
| Standby database | `standby` | $45 | takes over on failure | Follows the primary and is promoted when it fails. Serves no reads until then. | [4. Office Portal](levels/04-office-portal.md) | [22](levels/22-ledger.md), [27](levels/27-global-launch.md) | replica | monogram |
| Neo4j | `neo4j` | $40 | 80 lookups/s | Graph database: who follows whom. | [9. News Feed](levels/09-news-feed.md) | – | cylinder | neo4j |
| InfluxDB | `influxdb` | $50 | 30 queries/s · 150 points/s | Time-series database: fast ordered writes, weak at updates and deletes. | [13. Device Telemetry](levels/13-telemetry.md) | – | cylinder | influxdb |
| MongoDB | `mongodb` | $35 | 45 reads/s · 35 writes/s | Document store; here it keeps the serialized trie. | [15. Search Suggestions](levels/15-autocomplete.md) | [25](levels/25-message-archive.md) | cylinder | mongodb |
| Elasticsearch | `elasticsearch` | $50 | 60 queries/s · 90 docs/s | Search engine with an inverted index; fed from another store. | [12. Nearby Rides](levels/12-nearby.md) | [15](levels/15-autocomplete.md), [18](levels/18-web-crawler.md) | cylinder | elasticsearch |
| ClickHouse | `clickhouse` | $50 | 50 queries/s · 200 rows/s | Column store for large sums and filters. | [24. Ad Click Counter](levels/24-ad-clicks.md) | – | cylinder | clickhouse |
| ScyllaDB node | `scylla` | $45 | 35 reads/s · 70 writes/s per node | One node of a ring. Data is spread and copied over the ring. | [25. Message Archive](levels/25-message-archive.md) | – | cylinder | scylladb |
| Cross-region replication | `x-repl` | $30 | copies writes to the other region | Copies data between regions, a moment behind. | [27. Global Launch](levels/27-global-launch.md) | – | pipe | monogram |

### Storage

| Tool | id | Cost | Numbers | What it does | First level | Also in | Shape | Logo |
|---|---|---|---|---|---|---|---|---|
| Object storage (MinIO / S3) | `minio` | $20 | 300 objects/s · 15 ms | Keeps large bodies out of the database. The database only stores the path. | [3. Pastebin](levels/03-pastebin.md) | [8](levels/08-photo-meta.md), [16](levels/16-video.md), [17](levels/17-file-sync.md), [18](levels/18-web-crawler.md), [24](levels/24-ad-clicks.md) | cylinder | minio |
| Idempotency store | `idem-store` | $15 | 500 keys/s | Remembers the ID of each finished operation, so a repeat does nothing. | [7. Notification Hub](levels/07-notification.md) | [10](levels/10-ticketing.md), [22](levels/22-ledger.md), [23](levels/23-order-events.md), [24](levels/24-ad-clicks.md) | disks | monogram |
| Seat hold (TTL lock) | `seat-hold` | $20 | 300 holds/s | Reserves a seat for a few minutes; the hold ends by itself if nobody pays. | [10. Concert Tickets](levels/10-ticketing.md) | – | disks | redis |
| Geo index (geohash / H3) | `geo-index` | $30 | 250 ops/s | Groups locations into cells, so "near me" reads a few cells instead of the whole table. | [12. Nearby Rides](levels/12-nearby.md) | – | disks | redis |
| Redis sorted set | `zset` | $35 | 150 ops/s per shard | Keeps scores sorted in memory: rank and top 10 without a table scan. | [14. Leaderboard](levels/14-leaderboard.md) | – | disks | redis |
| Sorted set replica | `zset-replica` | $30 | takes over on failure | Hot copy of a sorted set shard; promoted when the shard dies. | [14. Leaderboard](levels/14-leaderboard.md) | – | replica | redis |
| Suggestion cache (trie) | `trie-cache` | $30 | 300 lookups/s | Each prefix already stores its top suggestions, so one lookup answers a key press. | [15. Search Suggestions](levels/15-autocomplete.md) | – | disks | redis |
| Seen set (Bloom filter) | `seen-set` | $20 | 500 checks/s | Answers "did we already see this URL or content?" with very little memory. | [18. Web Crawler](levels/18-web-crawler.md) | – | disks | redis |
| Stock counter | `stock-counter` | $20 | 400 decrements/s | One atomic decrement per order; it can never go below zero. | [19. Flash Sale](levels/19-flash-sale.md) | – | disks | redis |

### Workers

| Tool | id | Cost | Numbers | What it does | First level | Also in | Shape | Logo |
|---|---|---|---|---|---|---|---|---|
| Expiry job | `cleaner` | $10 | removes expired rows | Scans for expired records on a schedule and deletes them. | [3. Pastebin](levels/03-pastebin.md) | – | rack | monogram |
| Push worker | `worker-push` | $20 | 20 jobs/s | Sends mobile notifications through APNs / FCM. | [7. Notification Hub](levels/07-notification.md) | – | rack | monogram |
| Mail worker | `worker-mail` | $20 | 20 jobs/s | Sends e-mail through an SMTP provider. | [7. Notification Hub](levels/07-notification.md) | – | rack | monogram |
| Thumbnail worker | `thumbnailer` | $25 | 12 images/s | Makes small versions of an uploaded picture in the background. | [8. Photo Sharing](levels/08-photo-meta.md) | – | rack | monogram |
| Fan-out worker | `fanout` | $25 | 60 deliveries/s | Copies the ID of a new post into the feed of each follower. | [9. News Feed](levels/09-news-feed.md) | – | rack | monogram |
| Downsampling task | `downsampler` | $15 | keeps queries small | Rolls old points up into hourly means in a second bucket. | [13. Device Telemetry](levels/13-telemetry.md) | – | rack | monogram |
| Suggestion builder | `trie-builder` | $20 | rebuilds the trie | Counts sampled queries offline and publishes a new set of suggestions. | [15. Search Suggestions](levels/15-autocomplete.md) | – | rack | monogram |
| Video encoder | `encoder` | $30 | 3 videos/s | Cuts a raw video into chunks and makes several resolutions. | [16. Video Platform](levels/16-video.md) | – | rack | monogram |
| Fetcher | `fetcher` | $20 | 15 pages/s | Downloads pages, respects robots.txt. | [18. Web Crawler](levels/18-web-crawler.md) | – | rack | monogram |
| Parser | `parser` | $20 | 35 pages/s | Reads a page and extracts text and links. | [18. Web Crawler](levels/18-web-crawler.md) | – | rack | monogram |
| Order worker | `order-worker` | $20 | 20 orders/s | Writes accepted orders to the database at a steady pace. | [19. Flash Sale](levels/19-flash-sale.md) | [23](levels/23-order-events.md) | rack | monogram |
| Reconciliation job | `recon` | $20 | compares both books | Compares the provider report with the ledger and repairs differences. | [22. Payment System](levels/22-ledger.md) | – | rack | monogram |
| Outbox relay (CDC) | `outbox-relay` | $20 | 80 events/s | Reads new rows from the outbox table and publishes them. | [23. Order Events](levels/23-order-events.md) | – | rack | monogram |
| Stream aggregator | `aggregator` | $40 | 120 events/s | Counts events in one-minute windows by event time. | [24. Ad Click Counter](levels/24-ad-clicks.md) | – | rack | monogram |
| Recalculation job | `recompute` | $20 | rebuilds from raw data | Replays raw events with fixed logic and overwrites wrong totals. | [24. Ad Click Counter](levels/24-ad-clicks.md) | – | rack | monogram |
| Data sync (CDC) | `cdc-sync` | $20 | keeps both databases equal | Copies every change from the old database to the new one until the cut-over. | [26. The Strangler](levels/26-monolith-split.md) | – | rack | monogram |

### Control

| Tool | id | Cost | Numbers | What it does | First level | Also in | Shape | Logo |
|---|---|---|---|---|---|---|---|---|
| Ansible | `ansible` | $10 | no config drift | Every server is built from the same playbook, so a rebuilt server equals the old ones. | [4. Office Portal](levels/04-office-portal.md) | – | router | ansible |
| etcd | `etcd` | $15 | rules change live | Small consistent store for rules and settings; watchers see a change at once. | [6. Public API](levels/06-public-api.md) | – | disks | etcd |
| DNS cache | `dns-cache` | $10 | removes the DNS wait | Keeps answers for known hosts, refreshed on a timer. | [18. Web Crawler](levels/18-web-crawler.md) | – | globe | monogram |
| Autoscaler | `autoscaler` | $25 | +1 server per type after 3 s | Adds servers when load rises. New ones need a moment before they can help. | [19. Flash Sale](levels/19-flash-sale.md) | – | router | kubernetes |
| Canary controller (Argo Rollouts) | `rollouts` | $25 | splits traffic by % | Sends a small share of traffic to the new version and moves on step by step. | [20. Release Day](levels/20-release-day.md) | [26](levels/26-monolith-split.md) | router | argo |
| Canary analysis | `canary-analysis` | $20 | canary vs control | Compares canary and control on a few metrics at the same time, then promotes or rolls back. | [20. Release Day](levels/20-release-day.md) | – | rack | prometheus |
| Feature flags | `feature-flags` | $15 | turn off without deploy | Ship code dark, switch it on later, switch it off in a second. | [20. Release Day](levels/20-release-day.md) | [21](levels/21-supply-chain.md) | router | monogram |
| Readiness probe | `readiness` | $10 | no traffic before ready | A new instance gets traffic only after it says it is ready. | [20. Release Day](levels/20-release-day.md) | – | router | kubernetes |
| Green environment | `green-env` | $60 | second full environment | A full copy of production; the router flips between blue and green. | [20. Release Day](levels/20-release-day.md) | [21](levels/21-supply-chain.md) | rack | monogram |
| Circuit breaker | `breaker` | $10 | closed / open / half-open | Stops calling a dependency that keeps failing and tests it again later. | [22. Payment System](levels/22-ledger.md) | – | router | monogram |
| Second region | `region-b` | $70 | a second board zone | Opens a second zone. Servers bought there are close to other users. | [27. Global Launch](levels/27-global-launch.md) | – | globe | monogram |

### Services

| Tool | id | Cost | Numbers | What it does | First level | Also in | Shape | Logo |
|---|---|---|---|---|---|---|---|---|
| Key generation service | `kgs` | $15 | 200 keys/s | Makes short codes ahead of time, so a write no longer checks for collisions. | [5. URL Shortener](levels/05-url-shortener.md) | – | rack | monogram |
| Upload token service | `presigner` | $15 | 150 tokens/s | Hands out a short-lived, write-only link so the client uploads straight to storage. | [8. Photo Sharing](levels/08-photo-meta.md) | [16](levels/16-video.md) | rack | monogram |
| WebSocket gateway | `ws-gateway` | $40 | 800 open connections | Keeps one open connection per client and pushes messages down it. | [11. Chat App](levels/11-chat.md) | – | router | monogram |
| ID generator | `snowflake` | $10 | 1000 IDs/s | Time-sortable IDs without a central counter: timestamp + machine + sequence. | [11. Chat App](levels/11-chat.md) | – | rack | monogram |
| Metrics collector | `collector` | $20 | 100 points/s | Pulls metrics from known targets and batches them. It keeps nothing and tells nobody when the data stops. | [13. Device Telemetry](levels/13-telemetry.md) | [24](levels/24-ad-clicks.md) | rack | prometheus |
| Alert engine | `alerting` | $15 | checks rules each minute | Runs rules on the stored metrics and calls the on-call person. | [13. Device Telemetry](levels/13-telemetry.md) | – | rack | grafana |
| Streaming origin | `stream-origin` | $35 | 80 streams/s | Serves rarely watched videos straight from storage, without CDN fees. | [16. Video Platform](levels/16-video.md) | – | rack | monogram |
| Block server | `block-server` | $35 | 40 block ops/s | Splits files into blocks, skips the blocks it already has, stores the rest. | [17. File Sync](levels/17-file-sync.md) | – | rack | monogram |
| Change notifier | `sync-notifier` | $25 | 1500 waiting clients | Tells other devices that something changed, over a long poll. | [17. File Sync](levels/17-file-sync.md) | – | rack | monogram |
| Payment executor | `psp-adapter` | $30 | 60 payments/s | The only part that talks to the payment provider. | [22. Payment System](levels/22-ledger.md) | – | rack | stripe |
| Saga orchestrator | `saga` | $25 | 100 flows/s | Tracks a multi-service order and runs the undo steps when one fails. | [23. Order Events](levels/23-order-events.md) | – | rack | monogram |
| Data service (coalescing) | `data-service` | $30 | 200 req/s | Turns many identical reads at the same moment into one database query. | [25. Message Archive](levels/25-message-archive.md) | – | rack | rust |
| Anti-corruption layer | `acl` | $10 | translates old ↔ new | Translates between the old data model and the new one. | [26. The Strangler](levels/26-monolith-split.md) | – | router | monogram |

### Gates

| Tool | id | Cost | Numbers | What it does | First level | Also in | Shape | Logo |
|---|---|---|---|---|---|---|---|---|
| Secret scanner | `secret-scan` | $15 | 60 changes/s · 20 ms | Stops commits that contain passwords or tokens. | [21. The Trusted Pipeline](levels/21-supply-chain.md) | – | router | monogram |
| SAST scan | `sast` | $30 | 25 changes/s · 90 ms | Reads your own code for unsafe patterns. | [21. The Trusted Pipeline](levels/21-supply-chain.md) | – | router | sonarqubeserver |
| Dependency scan (SCA) | `sca` | $20 | 40 changes/s · 40 ms | Compares third-party packages with known vulnerabilities. | [21. The Trusted Pipeline](levels/21-supply-chain.md) | – | router | owasp |
| Image scan | `image-scan` | $20 | 35 images/s · 50 ms | Checks OS packages and settings in the container image. | [21. The Trusted Pipeline](levels/21-supply-chain.md) | – | router | trivy |
| Isolated build runner | `isolated-runner` | $30 | 40 builds/s · 60 ms | Builds unreviewed code in a throwaway machine without secrets. | [21. The Trusted Pipeline](levels/21-supply-chain.md) | – | rack | monogram |
| Signer (cosign) | `signer` | $15 | 100 artifacts/s · 10 ms | Signs the artifact and records where it was built. | [21. The Trusted Pipeline](levels/21-supply-chain.md) | – | router | monogram |
| Admission policy | `admission` | $15 | 100 deploys/s · 5 ms | The cluster refuses anything without a valid signature. | [21. The Trusted Pipeline](levels/21-supply-chain.md) | – | router | monogram |

◦ is in the game today.

## Shop per level

| Level | New | Known | Traps |
|---|---|---|---|
| [Tutorial](levels/00-tutorial.md) | – | Nginx, Python (FastAPI), Node.js, Memcached, Redis, SQLite, MySQL | – |
| [1. Personal Blog](levels/01-blog.md) | Varnish | Nginx, Python (FastAPI), Node.js, Memcached, Redis, SQLite, MySQL | Apache Kafka |
| [2. Weather API](levels/02-weather-api.md) | – | Cloudflare CDN, Varnish, Nginx, Node.js, Go, Redis, SQLite, MySQL | Read replica |
| [3. Pastebin](levels/03-pastebin.md) | Object storage (MinIO / S3), Expiry job | Nginx, Python (FastAPI), Node.js, Redis, SQLite, MySQL, PostgreSQL | Read replica |
| [4. Office Portal](levels/04-office-portal.md) | keepalived (virtual IP), Standby database, Ansible | HAProxy, Node.js, Java (Spring Boot), Redis, PostgreSQL | Read replica, Cloudflare CDN |
| [5. URL Shortener](levels/05-url-shortener.md) | Key generation service | HAProxy, Nginx, Node.js, Go, Redis, Memcached, MySQL, Apache Cassandra | Java (Spring Boot), Read replica |
| [6. Public API](levels/06-public-api.md) | Kong API gateway, etcd | Nginx, Node.js, Go, Redis, PostgreSQL | Cloudflare CDN, Java (Spring Boot) |
| [7. Notification Hub](levels/07-notification.md) | RabbitMQ, Push worker, Mail worker, Dead-letter queue, Idempotency store | Nginx, Node.js, Go, Redis, MySQL | Apache Kafka, Java (Spring Boot) |
| [8. Photo Sharing](levels/08-photo-meta.md) | Upload token service, Thumbnail worker | Cloudflare CDN, HAProxy, Node.js, Go, Redis, Object storage (MinIO / S3), RabbitMQ, PostgreSQL, Apache Cassandra | Java (Spring Boot), Read replica |
| [9. News Feed](levels/09-news-feed.md) | Fan-out worker, Neo4j | HAProxy, Node.js, Go, Redis, RabbitMQ, PostgreSQL, Apache Cassandra | Cloudflare CDN, Read replica |
| [10. Concert Tickets](levels/10-ticketing.md) | Waiting room, Seat hold (TTL lock) | HAProxy, Node.js, Go, Redis, Idempotency store, MySQL, PostgreSQL | Apache Cassandra, Cloudflare CDN |
| [11. Chat App](levels/11-chat.md) | Envoy, WebSocket gateway, NATS pub/sub, ID generator | Node.js, Go, Redis, PostgreSQL, Apache Cassandra | HAProxy, RabbitMQ |
| [12. Nearby Rides](levels/12-nearby.md) | Geo index (geohash / H3) | Envoy, Node.js, Go, Redis, Apache Kafka, MySQL, PostgreSQL | Read replica, Elasticsearch |
| [13. Device Telemetry](levels/13-telemetry.md) | Metrics collector, InfluxDB, Downsampling task, Alert engine | Apache Kafka, Apache Cassandra | Redis, PostgreSQL |
| [14. Leaderboard](levels/14-leaderboard.md) | Redis sorted set, Sorted set replica | HAProxy, Node.js, Go, Java (Spring Boot), Redis, Apache Kafka, PostgreSQL | Apache Cassandra, Read replica |
| [15. Search Suggestions](levels/15-autocomplete.md) | Suggestion cache (trie), Suggestion builder, MongoDB | Cloudflare CDN, HAProxy, Node.js, Go, Redis, Apache Kafka | PostgreSQL, Elasticsearch |
| [16. Video Platform](levels/16-video.md) | Video encoder, Streaming origin | Cloudflare CDN, HAProxy, Node.js, Go, Redis, Object storage (MinIO / S3), Upload token service, RabbitMQ, MySQL | Java (Spring Boot), Apache Kafka |
| [17. File Sync](levels/17-file-sync.md) | Block server, Change notifier | HAProxy, Node.js, Go, Redis, RabbitMQ, Object storage (MinIO / S3), MySQL, PostgreSQL | Apache Cassandra, Cloudflare CDN |
| [18. Web Crawler](levels/18-web-crawler.md) | URL frontier, Fetcher, Parser, DNS cache, Seen set (Bloom filter), Elasticsearch | Apache Kafka, Object storage (MinIO / S3) | Redis, Nginx, Apache Cassandra |
| [19. Flash Sale](levels/19-flash-sale.md) | Pod router, Autoscaler, Stock counter, Order worker | Cloudflare CDN, Node.js, Go, Redis, RabbitMQ, MySQL, Apache Cassandra | Read replica, Java (Spring Boot) |
| [20. Release Day](levels/20-release-day.md) | Canary controller (Argo Rollouts), Canary analysis, Feature flags, Readiness probe, Green environment | HAProxy, Node.js, Go, Redis, PostgreSQL | Java (Spring Boot), Green environment |
| [21. The Trusted Pipeline](levels/21-supply-chain.md) | Secret scanner, SAST scan, Dependency scan (SCA), Image scan, Isolated build runner, Signer (cosign), Admission policy | Redis | Green environment, Feature flags |
| [22. Payment System](levels/22-ledger.md) | Payment executor, Circuit breaker, Reconciliation job | HAProxy, Go, RabbitMQ, Idempotency store, Dead-letter queue, PostgreSQL, Standby database | Apache Cassandra, Redis, Java (Spring Boot) |
| [23. Order Events](levels/23-order-events.md) | Outbox relay (CDC), Saga orchestrator | Envoy, Node.js, Go, Redis, Apache Kafka, Order worker, Idempotency store, PostgreSQL | RabbitMQ, Apache Cassandra |
| [24. Ad Click Counter](levels/24-ad-clicks.md) | Stream aggregator, ClickHouse, Recalculation job | Metrics collector, Apache Kafka, Object storage (MinIO / S3), Idempotency store, Apache Cassandra | Redis, PostgreSQL |
| [25. Message Archive](levels/25-message-archive.md) | ScyllaDB node, Data service (coalescing) | Envoy, Node.js, Go | MongoDB, Redis, Apache Cassandra |
| [26. The Strangler](levels/26-monolith-split.md) | Strangler facade, Extracted service, Data sync (CDC), Anti-corruption layer | Redis, keepalived (virtual IP), PostgreSQL | Java (Spring Boot), Canary controller (Argo Rollouts) |
| [27. Global Launch](levels/27-global-launch.md) | Geo DNS, Second region, Cross-region replication | Cloudflare CDN, HAProxy, Node.js, Go, Redis, Apache Kafka, PostgreSQL, Apache Cassandra, Read replica | Java (Spring Boot), Standby database |

## Events

| Event | id | Effect | Answer | Levels |
|---|---|---|---|---|
| Quiet start | `calm` | no special effect | time to learn the new parts | [7](levels/07-notification.md), [13](levels/13-telemetry.md), [24](levels/24-ad-clicks.md) |
| Campaign links ◦ | `campaign` | write share +10 points | a database that takes writes; a cache does not help | [0](levels/00-tutorial.md), [1](levels/01-blog.md), [3](levels/03-pastebin.md), [4](levels/04-office-portal.md), [5](levels/05-url-shortener.md), [9](levels/09-news-feed.md), [10](levels/10-ticketing.md), [14](levels/14-leaderboard.md), [15](levels/15-autocomplete.md), [16](levels/16-video.md), [17](levels/17-file-sync.md), [19](levels/19-flash-sale.md), [22](levels/22-ledger.md), [23](levels/23-order-events.md), [25](levels/25-message-archive.md), [26](levels/26-monolith-split.md), [27](levels/27-global-launch.md) |
| Bot scan ◦ | `bots` | +35% traffic from bots | a filter at the entrance: CDN 80%, HAProxy 70%, Envoy 50%, Nginx 40% | [1](levels/01-blog.md), [2](levels/02-weather-api.md), [3](levels/03-pastebin.md), [5](levels/05-url-shortener.md), [9](levels/09-news-feed.md), [10](levels/10-ticketing.md), [19](levels/19-flash-sale.md), [27](levels/27-global-launch.md) |
| Cold cache ◦ | `coldCache` | cache hit rate −25 points | spare database capacity, or the warm-up card | [0](levels/00-tutorial.md), [1](levels/01-blog.md), [2](levels/02-weather-api.md), [5](levels/05-url-shortener.md), [9](levels/09-news-feed.md), [15](levels/15-autocomplete.md), [26](levels/26-monolith-split.md), [27](levels/27-global-launch.md) |
| Server crash ◦ | `serverCrash` | the first application server is down | one more server than the load needs | [4](levels/04-office-portal.md), [5](levels/05-url-shortener.md), [8](levels/08-photo-meta.md), [10](levels/10-ticketing.md), [15](levels/15-autocomplete.md), [17](levels/17-file-sync.md), [19](levels/19-flash-sale.md) |
| Hot key ◦ | `hotKey` | hit rate +15 points with a cache; without one the database loses 15% of its reads | connect all servers to the cache | [1](levels/01-blog.md), [2](levels/02-weather-api.md), [3](levels/03-pastebin.md), [5](levels/05-url-shortener.md), [8](levels/08-photo-meta.md), [14](levels/14-leaderboard.md), [16](levels/16-video.md), [27](levels/27-global-launch.md) |
| Garbage collection ◦ | `gcPause` | Node.js and Java lose 25% capacity and add 40 ms | Go or Python, or spare capacity | [3](levels/03-pastebin.md), [8](levels/08-photo-meta.md), [11](levels/11-chat.md), [14](levels/14-leaderboard.md) |
| Database backup ◦ | `dbBackup` | database capacity −25% | fewer reads through a cache, fewer writes through a queue | [3](levels/03-pastebin.md), [9](levels/09-news-feed.md), [12](levels/12-nearby.md), [27](levels/27-global-launch.md) |
| Noisy neighbour ◦ | `noisyNeighbor` | application servers lose 15% capacity | one more server | [2](levels/02-weather-api.md), [8](levels/08-photo-meta.md), [11](levels/11-chat.md), [12](levels/12-nearby.md) |
| Far away users ◦ | `regionLag` | +60 ms for every request that a CDN does not answer | short queues; a CDN in front | [2](levels/02-weather-api.md), [6](levels/06-public-api.md), [11](levels/11-chat.md), [12](levels/12-nearby.md), [15](levels/15-autocomplete.md) |
| Config drift | `configDrift` | a hand-made change slows the servers: +60% work per request | Ansible sets every server back to the same state | [4](levels/04-office-portal.md) |
| Load balancer crash | `lbCrash` | the active balancer is down | a second balancer and keepalived | [4](levels/04-office-portal.md) |
| Primary database fails | `dbFailover` | the primary is lost for the whole wave | a standby that is promoted | [4](levels/04-office-portal.md), [22](levels/22-ledger.md) |
| Runaway script | `runawayScript` | one client sends as much as all others together | a rate limit per client | [6](levels/06-public-api.md) |
| New limit, right now | `ruleChange` | a partner needs a higher limit during the wave | rules in etcd, not in a file | [6](levels/06-public-api.md) |
| Counter store restarts | `counterOutage` | the gateway cannot count for one wave | fail open and keep some spare capacity | [6](levels/06-public-api.md) |
| Retry storm | `retryStorm` | rejected clients try again: twice the normal traffic | 429 with Retry-After at the gateway | [6](levels/06-public-api.md) |
| Slow mail provider | `providerSlow` | each mail job takes twice as long | a queue of its own for e-mails | [7](levels/07-notification.md) |
| Poison message | `poison` | one broken job fails again and again: +80% jobs | a dead-letter queue | [7](levels/07-notification.md) |
| Worker crash | `workerCrash` | a worker dies after the work, before the acknowledgement | an idempotency store | [7](levels/07-notification.md) |
| Big newsletter | `bigNewsletter` | 60% of the jobs are e-mails | more mail workers; the queue covers the rest | [7](levels/07-notification.md) |
| Big uploads | `bigUploads` | the upload share doubles | direct upload with a token; more workers | [8](levels/08-photo-meta.md), [16](levels/16-video.md) |
| A star joins | `celebrity` | one post has a huge number of receivers | leave stars out of the fan-out and merge on read | [9](levels/09-news-feed.md) |
| Double click | `doubleClick` | one buyer in five sends the same purchase twice | an idempotency store | [10](levels/10-ticketing.md) |
| Doors open | `onSale` | half of all requests want to buy | a waiting room | [10](levels/10-ticketing.md) |
| Split room | `splitRoom` | people in one room are on different gateways | pub/sub between the gateways | [11](levels/11-chat.md) |
| Reconnect storm | `reconnectStorm` | one gateway dies and its clients move to the others | free places on the other gateways | [11](levels/11-chat.md) |
| Driver swarm | `driverSwarm` | 75% of the requests are position updates | a stream and a geo index | [12](levels/12-nearby.md) |
| Hot cell | `hotCell` | everybody is in the same cell: the geo index does twice the work | spare index capacity, or the split card | [12](levels/12-nearby.md) |
| Silent target | `silentTarget` | one factory stops sending | an alert for missing data | [13](levels/13-telemetry.md) |
| Label explosion | `cardinality` | every point costs 60% more to write | batches through Kafka; drop the label | [13](levels/13-telemetry.md) |
| Slow store | `storeSlow` | the time-series store loses 25% capacity | a log in front of the store | [13](levels/13-telemetry.md) |
| Alert storm | `alertStorm` | twice as many rule queries, 40% more database queries | downsampled data | [13](levels/13-telemetry.md) |
| Two leaders | `tieBreak` | equal scores need an order | a score log with times | [14](levels/14-leaderboard.md) |
| Sorted set crash | `storeCrash` | the main sorted set is lost | a follower, and a log to rebuild from | [14](levels/14-leaderboard.md) |
| New trend | `trending` | a new word becomes the most wanted one | a query log and a tree that is rebuilt | [15](levels/15-autocomplete.md) |
| Encoder crash | `encoderCrash` | one encoder is down | two encoders and a queue | [16](levels/16-video.md) |
| Long tail | `longTail` | only 35% of the views are for popular videos | capacity at the streaming origin | [16](levels/16-video.md) |
| A very large file | `bigFile` | 25% of the requests are saves, one of them huge | blocks instead of whole files | [17](levels/17-file-sync.md) |
| Offline device | `offlineDevice` | a device comes back after a week | a queue that keeps its changes | [17](levels/17-file-sync.md) |
| Two edits at once | `conflictEdit` | two people save the same file | keep both versions | [17](levels/17-file-sync.md) |
| Slow site | `slowSite` | fetches take 20% longer | more sites in parallel, one line per site | [18](levels/18-web-crawler.md) |
| Mirror pages | `duplicatePages` | 60% extra pages with known content | a seen set with content signatures | [18](levels/18-web-crawler.md) |
| Slow resolver | `dnsSlow` | name lookups make fetches 120% slower | a DNS cache of your own | [18](levels/18-web-crawler.md) |
| Crawler trap | `crawlTrap` | an endless calendar: four times the pages | a seen set and a depth limit | [18](levels/18-web-crawler.md) |
| Fetcher crash | `fetcherCrash` | one fetcher is down | one more fetcher; its site goes back to the frontier | [18](levels/18-web-crawler.md) |
| Loud shop | `noisyShop` | one tenant adds 60% load | a pod router that isolates tenants | [19](levels/19-flash-sale.md) |
| Last pairs | `oversell` | two buyers want the last item | one atomic stock counter | [19](levels/19-flash-sale.md) |
| Broken release | `badBuild` | the new version fails for 20% of its users | a canary, or a quick way back | [20](levels/20-release-day.md) |
| Slow start | `slowStart` | new servers need 3 seconds: +50% load on the rest | a readiness check | [20](levels/20-release-day.md) |
| Schema change | `schemaChange` | old and new version need different columns | add first, switch with a flag, remove later | [20](levels/20-release-day.md) |
| Memory leak | `memoryLeak` | the new version gets slower with time | canary analysis with a control group | [20](levels/20-release-day.md) |
| Loud Monday | `mondayNoise` | errors rise in both versions | compare canary and control at the same time | [20](levels/20-release-day.md) |
| Leaked key | `leakedSecret` | a key is in the code | a secret scan before the merge | [21](levels/21-supply-chain.md) |
| Vulnerable library | `vulnDependency` | a dependency has a known hole | SCA and an image scan | [21](levels/21-supply-chain.md) |
| SQL injection | `sqlInjection` | user input ends up in a query | static analysis (SAST) | [21](levels/21-supply-chain.md) |
| Poisoned pull request | `evilPR` | a stranger changes the build script | an isolated runner without secrets | [21](levels/21-supply-chain.md) |
| Changed image | `tamperedArtifact` | the image in the registry was replaced | a signature and an admission check | [21](levels/21-supply-chain.md) |
| Release rush | `releaseRush` | the highest number of changes | a scan cache and more scanners | [21](levels/21-supply-chain.md) |
| Provider timeout | `pspTimeout` | no answer: 40% of the payments are sent again | the same idempotency key on every retry | [22](levels/22-ledger.md) |
| Lost confirmation | `lostWebhook` | one payment is known to only one side | a reconciliation job | [22](levels/22-ledger.md) |
| Provider outage | `pspOutage` | provider A fails on every call | a circuit breaker and a second provider | [22](levels/22-ledger.md) |
| Broker restart | `brokerDown` | events cannot be sent for a moment | an outbox in the database | [23](levels/23-order-events.md) |
| Service down | `serviceDown` | shipping does not answer for a wave | events that wait in a log | [23](levels/23-order-events.md) |
| Payment refused | `paymentRefused` | the third of four steps fails | a saga that undoes the first two | [23](levels/23-order-events.md) |
| Replay | `replay` | all events are read again: +60% jobs | an idempotency store | [23](levels/23-order-events.md) |
| Duplicate events | `duplicateEvents` | one click in twenty arrives twice | a memory of click IDs | [24](levels/24-ad-clicks.md) |
| Late events | `lateEvents` | 4% of the clicks arrive late | windows by event time with a watermark | [24](levels/24-ad-clicks.md) |
| Wrong formula | `badFormula` | a week of sums must be computed again | raw events and a recompute job | [24](levels/24-ad-clicks.md) |
| Aggregator crash | `aggregatorCrash` | one aggregator is down | a second one that continues from the log | [24](levels/24-ad-clicks.md) |
| Hot partition | `hotPartition` | thousands read the same partition: reads ×3 | a data service that merges equal requests | [25](levels/25-message-archive.md) |
| Node down | `nodeDown` | one database node is gone | three copies and quorum reads | [25](levels/25-message-archive.md) |
| Tombstones | `tombstones` | scans over deleted rows: reads +50% | short time buckets | [25](levels/25-message-archive.md) |
| Network split | `netSplit` | one node cannot reach the others | write 2, read 2 of 3 | [25](levels/25-message-archive.md) |
| Legacy patch | `legacyPatch` | the old system renames a field | a translation layer | [26](levels/26-monolith-split.md) |
| Data drift | `dataDrift` | old and new database disagree | change data capture and a constant comparison | [26](levels/26-monolith-split.md) |
| Facade crash | `facadeCrash` | one facade is down | a second facade and keepalived | [26](levels/26-monolith-split.md) |
| Old system off | `legacyOff` | the monolith and its database are switched off | new services with enough room | [26](levels/26-monolith-split.md) |
| Another continent wakes up | `oceanLag` | +90 ms for far away users | a second region and a geo DNS | [27](levels/27-global-launch.md) |
| Region down | `regionDown` | one region is dark for the whole wave | each region can carry everybody | [27](levels/27-global-launch.md) |

◦ is in the game today. Within a level each event appears once.

## Mechanics

| | Mechanic | What to build | Levels |
|---|---|---|---|
| M1 | Per-level catalog | The shop shows only the tools of this level. Add `catalog: ComponentKind[]` to `Scenario`. | all |
| M2 | Traffic classes | A wave has several kinds of requests (read, write, upload, search, position). Each kind has its own route on the board and its own colour. | [3](levels/03-pastebin.md), [5](levels/05-url-shortener.md), [6](levels/06-public-api.md), [7](levels/07-notification.md), [8](levels/08-photo-meta.md), [9](levels/09-news-feed.md), [10](levels/10-ticketing.md), [11](levels/11-chat.md), [12](levels/12-nearby.md), [13](levels/13-telemetry.md), [14](levels/14-leaderboard.md), [15](levels/15-autocomplete.md), [16](levels/16-video.md), [17](levels/17-file-sync.md), [18](levels/18-web-crawler.md), [19](levels/19-flash-sale.md), [23](levels/23-order-events.md), [26](levels/26-monolith-split.md) |
| M3 | Asynchronous path | Queue + workers. Jobs do not count toward the latency goal. After the wave the workers get `drainSeconds` to empty the queue. A worker group is large enough if capacity ≥ jobs per second × 10 / (10 + drainSeconds). | [7](levels/07-notification.md), [8](levels/08-photo-meta.md), [9](levels/09-news-feed.md), [15](levels/15-autocomplete.md), [16](levels/16-video.md), [17](levels/17-file-sync.md), [18](levels/18-web-crawler.md), [19](levels/19-flash-sale.md), [22](levels/22-ledger.md), [23](levels/23-order-events.md), [24](levels/24-ad-clicks.md) |
| M4 | External nodes | Fixed nodes that the player does not own: push and mail providers, payment providers. They have their own state (healthy, slow, down). | [7](levels/07-notification.md), [22](levels/22-ledger.md) |
| M5 | Failure of any role | Today only an application server can crash. Extend it to balancers, databases, workers, gateways, nodes and regions, with a rule for what takes over. | [4](levels/04-office-portal.md), [11](levels/11-chat.md), [13](levels/13-telemetry.md), [14](levels/14-leaderboard.md), [16](levels/16-video.md), [18](levels/18-web-crawler.md), [20](levels/20-release-day.md), [22](levels/22-ledger.md), [23](levels/23-order-events.md), [24](levels/24-ad-clicks.md), [25](levels/25-message-archive.md), [26](levels/26-monolith-split.md), [27](levels/27-global-launch.md) |
| M6 | Integrity counter | A second counter next to "dropped": lost, duplicate, oversold, wrong or late items. One item is enough to lose the wave. | [7](levels/07-notification.md), [10](levels/10-ticketing.md), [13](levels/13-telemetry.md), [14](levels/14-leaderboard.md), [17](levels/17-file-sync.md), [18](levels/18-web-crawler.md), [19](levels/19-flash-sale.md), [21](levels/21-supply-chain.md), [22](levels/22-ledger.md), [23](levels/23-order-events.md), [24](levels/24-ad-clicks.md), [25](levels/25-message-archive.md), [26](levels/26-monolith-split.md) |
| M7 | Direct path | Client → storage or client → CDN without an application server. | [8](levels/08-photo-meta.md), [16](levels/16-video.md), [17](levels/17-file-sync.md) |
| M8 | Connection capacity | A component limited by open connections and not by requests per second. | [11](levels/11-chat.md), [17](levels/17-file-sync.md) |
| M9 | Dial | One setting with three choices on a component. It costs nothing, and one choice fits best. | [2](levels/02-weather-api.md), [6](levels/06-public-api.md), [8](levels/08-photo-meta.md), [9](levels/09-news-feed.md), [10](levels/10-ticketing.md), [12](levels/12-nearby.md), [14](levels/14-leaderboard.md), [16](levels/16-video.md), [17](levels/17-file-sync.md), [19](levels/19-flash-sale.md), [20](levels/20-release-day.md), [21](levels/21-supply-chain.md), [22](levels/22-ledger.md), [24](levels/24-ad-clicks.md), [25](levels/25-message-archive.md), [26](levels/26-monolith-split.md) |
| M10 | Zones | A second copy of a zone: pods or regions. The router decides which one gets the request. | [19](levels/19-flash-sale.md), [25](levels/25-message-archive.md), [27](levels/27-global-launch.md) |
| M11 | Checkpoint questions | A question between two waves. The right answer gives +$10. A wrong answer explains why and never blocks the player. | all |

## Cards

Five general cards: funding (+$50), a free server of the type of the strongest server the player bought (Node.js if there is none), application tuning, query tuning, cache warm-up. A level only offers the ones that fit its board. A card that changes no number gives $20. In addition:

| Level | Card | Effect |
|---|---|---|
| [1. Personal Blog](levels/01-blog.md) | Cache warm-up | fills the cache before the next wave; a cold start has no effect |
| [1. Personal Blog](levels/01-blog.md) | Longer cache life | +10 points hit rate, but edits show up later |
| [2. Weather API](levels/02-weather-api.md) | Stale while refresh | the edge may serve an old answer while it loads a new one; cold cache has half the effect |
| [3. Pastebin](levels/03-pastebin.md) | Compression | bodies in the database weigh 1.5 instead of 2 |
| [4. Office Portal](levels/04-office-portal.md) | Fire drill | the switch to the healthy part costs no latency |
| [4. Office Portal](levels/04-office-portal.md) | Spare parts | one free server with a clean setup, of the type of the strongest server the player bought; replaces the general free server |
| [5. URL Shortener](levels/05-url-shortener.md) | Reserved key block | servers keep 100 keys in memory: the key generator gets 1% of its load; +$20 |
| [6. Public API](levels/06-public-api.md) | Dark launch | the limit was tried out first: 5% of the flood gets through, not 10% |
| [6. Public API](levels/06-public-api.md) | Retry-After header | retry storms are half as strong |
| [7. Notification Hub](levels/07-notification.md) | Priority lane | password resets overtake newsletters |
| [7. Notification Hub](levels/07-notification.md) | Prefetch = 1 | a worker takes one job at a time; slow jobs no longer pile up at one worker |
| [8. Photo Sharing](levels/08-photo-meta.md) | Lazy thumbnails | thumbnails are made on the first view; the thumbnail load halves |
| [8. Photo Sharing](levels/08-photo-meta.md) | Batch likes | likes are written in groups: database writes −30% |
| [9. News Feed](levels/09-news-feed.md) | Active users only | fan-out skips people who were away for 30 days: deliveries −40% |
| [9. News Feed](levels/09-news-feed.md) | Feed length 200 | the feeds of more users fit into Redis: +5 points hit rate |
| [10. Concert Tickets](levels/10-ticketing.md) | Verified fan list | bots −50% before they reach the balancer |
| [10. Concert Tickets](levels/10-ticketing.md) | Seat map snapshot | the seat map may be 2 seconds old: +15 points hit rate |
| [11. Chat App](levels/11-chat.md) | Reconnect with jitter | reconnect storms are spread over 5 seconds: one gateway fewer is needed |
| [11. Chat App](levels/11-chat.md) | Typing indicators off | −15% messages |
| [12. Nearby Rides](levels/12-nearby.md) | Split the hot cell | a crowded cell is divided into seven smaller ones: hot cell has no effect |
| [12. Nearby Rides](levels/12-nearby.md) | Update only when moving | cars that stand still are silent: position updates −30% |
| [13. Device Telemetry](levels/13-telemetry.md) | Drop unused labels | cardinality has no effect |
| [13. Device Telemetry](levels/13-telemetry.md) | Batch size 500 | writes to the store −20% |
| [14. Leaderboard](levels/14-leaderboard.md) | Top 10 in memory | servers keep the top 10 for one second: sorted set reads −40% |
| [14. Leaderboard](levels/14-leaderboard.md) | Season archive | old seasons move out: database reads −20% |
| [15. Search Suggestions](levels/15-autocomplete.md) | Wait 50 ms between letters | fast typers send fewer requests: −30% |
| [15. Search Suggestions](levels/15-autocomplete.md) | Longer TTL on the edge | suggestions may be an hour old: `edgeShare` 0.6 → 0.8 |
| [16. Video Platform](levels/16-video.md) | Encode on demand | rare videos get only one quality: encoder load −30% |
| [16. Video Platform](levels/16-video.md) | Off-peak fill | the popular list is copied at night: delivery bill −$2 per wave |
| [17. File Sync](levels/17-file-sync.md) | Deduplicate across users | the same block is stored once: storage and block load −25% |
| [17. File Sync](levels/17-file-sync.md) | Cold storage for old versions | frees $20 at once, old versions open slowly |
| [18. Web Crawler](levels/18-web-crawler.md) | Crawl by importance | the same index quality with 20% fewer pages |
| [18. Web Crawler](levels/18-web-crawler.md) | Contact page | sites that would block you allow you: slow sites have no effect |
| [19. Flash Sale](levels/19-flash-sale.md) | Virtual queue for the sale | buyers get a number: peak −20% |
| [19. Flash Sale](levels/19-flash-sale.md) | Rehearsal | replay last year's sale the night before: autoscaling reacts at once |
| [20. Release Day](levels/20-release-day.md) | Smaller releases | each version contains half as many changes: damage per bug −50% |
| [20. Release Day](levels/20-release-day.md) | Error budget | one failed canary per day costs nothing |
| [21. The Trusted Pipeline](levels/21-supply-chain.md) | Pinned versions | dependencies only change by review: SCA load −30% |
| [21. The Trusted Pipeline](levels/21-supply-chain.md) | Trusted base image | the image scan has half as much to do |
| [21. The Trusted Pipeline](levels/21-supply-chain.md) | Scan before you send | keys are caught before the code is sent: secret scanner load −30%, not with *Block everything* |
| [21. The Trusted Pipeline](levels/21-supply-chain.md) | Security rules only | the analysis ignores code style: SAST load −15%, not with *Block everything* |
| [21. The Trusted Pipeline](levels/21-supply-chain.md) | Machines on standby | a change waits half as long at the isolated build runner, not with *Block everything* |
| [22. Payment System](levels/22-ledger.md) | Second pair of eyes | reconciliation runs every hour: lost confirmations are found in the same wave |
| [22. Payment System](levels/22-ledger.md) | Provider discount | the second adapter is $10 cheaper |
| [23. Order Events](levels/23-order-events.md) | Schema registry | a changed event cannot break its readers; +$20 |
| [23. Order Events](levels/23-order-events.md) | Compacted topic | a replay reads only the last state of each order: replay load −50% |
| [24. Ad Click Counter](levels/24-ad-clicks.md) | Checkpoints every second | the work of a crashed aggregator continues where it stopped; the others get no extra load |
| [24. Ad Click Counter](levels/24-ad-clicks.md) | Split the hot ad | one very popular ad is counted by several workers; +$20 |
| [25. Message Archive](levels/25-message-archive.md) | Hinted handoff | a neighbour keeps the writes for a node that is down; +$20 |
| [25. Message Archive](levels/25-message-archive.md) | Repair at night | copies are compared in quiet hours, and old ones are renewed; +$20 |
| [26. The Strangler](levels/26-monolith-split.md) | Shadow reads | the new service answers in silence and is compared with the old one; +$20 |
| [26. The Strangler](levels/26-monolith-split.md) | Two teams, two backlogs | one free new service |
| [27. Global Launch](levels/27-global-launch.md) | Region drill | the switch was practiced: region failure costs no latency |
| [27. Global Launch](levels/27-global-launch.md) | Follow the sun | backups run when the region sleeps: backup has no effect |

## Dials

| Level | Setting | Choices (✔ fits best) |
|---|---|---|
| [2. Weather API](levels/02-weather-api.md) | Time to live on the CDN | 10 seconds · ✔ 60 seconds · 1 hour |
| [6. Public API](levels/06-public-api.md) | When the counter store is down | Fail closed · ✔ Fail open · Local counters |
| [8. Photo Sharing](levels/08-photo-meta.md) | Lifetime of the upload link | ✔ 3 minutes, one file · 1 day · No limit |
| [9. News Feed](levels/09-news-feed.md) | How a new post reaches the feeds | Push to everyone · Pull when opened · ✔ Hybrid |
| [10. Concert Tickets](levels/10-ticketing.md) | Protection against double sales | None: check, then write · Optimistic lock (version number) · ✔ Unique constraint in the database |
| [12. Nearby Rides](levels/12-nearby.md) | Cell size | City district · ✔ A few blocks · One building |
| [14. Leaderboard](levels/14-leaderboard.md) | How to split the sorted set | One set, no split · By user hash · ✔ By score range |
| [16. Video Platform](levels/16-video.md) | What goes to the CDN | Everything · ✔ Popular videos only · Nothing |
| [17. File Sync](levels/17-file-sync.md) | What travels when a file changes | The whole file · ✔ Changed blocks (4 MB) · Changed blocks, 64 KB |
| [19. Flash Sale](levels/19-flash-sale.md) | Autoscaling | Off · By CPU load · ✔ By schedule |
| [20. Release Day](levels/20-release-day.md) | First step of the canary | 1% for 1 minute · ✔ 5% for 10 minutes · 50% for 1 minute |
| [21. The Trusted Pipeline](levels/21-supply-chain.md) | What happens with a finding | Report only · ✔ Block serious findings · Block everything |
| [22. Payment System](levels/22-ledger.md) | After a timeout | Do nothing · Retry with a new key · ✔ Retry with the same key |
| [24. Ad Click Counter](levels/24-ad-clicks.md) | How long to wait for late clicks (watermark) | 0 seconds · ✔ 15 seconds · 5 minutes |
| [25. Message Archive](levels/25-message-archive.md) | Copies to wait for (three copies in total) | Write 1, read 1 · ✔ Write 2, read 2 · Write 3, read 1 |
| [26. The Strangler](levels/26-monolith-split.md) | What moves first | The checkout · ✔ The product catalog · Everything at once |
