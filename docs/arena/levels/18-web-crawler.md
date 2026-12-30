---
id: web-crawler
number: 18
title: "Web Crawler"
titleTr: "Web Tarayıcı"
tier: hard
stars: 5
track: data
status: new
difficulty: {concepts: 3, paths: 2, correctness: 3, failure: 2, latency: 0, budget: 2, score: 12}
budget: 170
latencyGoalMs: 900
cacheHit: 0.5
edgeShare: 0.5
drainSeconds: 0
catalog:
  new: [frontier, fetcher, parser, dns-cache, seen-set, elasticsearch]
  known: [kafka, minio, redis, nginx, cassandra]
  decoys: [redis, nginx, cassandra]
waves:
  - {requests: 100, seconds: 10, readShare: 0.1, spike: 1, reward: 25, event: slowSite, label: "Seed list"}
  - {requests: 180, seconds: 10, readShare: 0.1, spike: 1.05, reward: 35, event: duplicatePages, label: "Mirror sites"}
  - {requests: 280, seconds: 10, readShare: 0.1, spike: 1.1, reward: 40, event: dnsSlow, label: "A resolver in trouble"}
  - {requests: 380, seconds: 10, readShare: 0.1, spike: 1.15, reward: 45, event: crawlTrap, label: "The endless calendar"}
  - {requests: 480, seconds: 10, readShare: 0.1, spike: 1.2, reward: 0, event: fetcherCrash, label: "Full recrawl", down_fetcher: 1}
referenceRun:
  - {elasticsearch: 1, fetcher: 2, frontier: 1, minio: 1, parser: 1}
  - {seen-set: 1}
  - {dns-cache: 1, fetcher: 1}
  - {fetcher: 1, parser: 1}
  - {fetcher: 2}
mechanics: [M1, M2, M3, M5, M6, M11]
sources: [primer-web-crawler, bytebytego-sdi-course, elasticsearch-intro]
---

# 18. Web Crawler

> Read the whole web, politely, and never the same page twice.

**Hard · ★★★★★** · Data & search · new level · difficulty 12/18

| Budget | Waves | Latency goal | Money in total | Reference run spends |
|---|---|---|---|---|
| $170 | 5 | 900 ms per page | $315 | $290 |

## Story

A small search engine wants its own index. The web is large, full of copies, and some sites are built like a maze.

## Goals

**What the player learns**

- The frontier decides what to fetch next: by importance, and with one line per site.
- Being polite is part of the design: one connection per site, with a pause.
- Ask "have I seen this?" twice: once for the address, once for the content.

**Objectives**

- ★ Pass all 5 waves: no lost request, latency under the goal, all pass rules met.
- ★★ Do it for $290 or less.
- ★★★ No page is read twice: the seen set runs from the first wave on.

## Target architecture

```mermaid
flowchart LR
  S[Seed URLs] --> F>URL frontier: priority + politeness]
  F --> W[Fetchers] --> DN((DNS cache))
  W ==> I{{The web}}
  W --> P[Parsers]
  P --> SE[(Seen set)]
  SE -->|new links| F
  P --> O[(Object storage: pages)]
  P --> ES[(Elasticsearch: index)]
```

- **Own DNS cache.** A crawler looks up names all the time, so it keeps its own copy. ([System Design Primer — Design a web crawler](https://github.com/donnemartin/system-design-primer/blob/master/solutions/system_design/web_crawler/README.md))
- **Page signatures.** Similar pages get a lower priority; this also keeps the crawler out of loops. ([System Design Primer — Design a web crawler](https://github.com/donnemartin/system-design-primer/blob/master/solutions/system_design/web_crawler/README.md))
- **Order by freshness.** Sites that change often are visited more often, and robots.txt sets the limits. ([System Design Primer — Design a web crawler](https://github.com/donnemartin/system-design-primer/blob/master/solutions/system_design/web_crawler/README.md))

## Catalog

| Tool | Cost | Numbers | Role | |
|---|---|---|---|---|
| URL frontier | $30 | 250 URLs/s | Priority queues in front, one polite queue per host behind. | **new** |
| Fetcher | $20 | 15 pages/s | Downloads pages, respects robots.txt. | **new** |
| Parser | $20 | 35 pages/s | Reads a page and extracts text and links. | **new** |
| DNS cache | $10 | removes the DNS wait | Keeps answers for known hosts, refreshed on a timer. | **new** |
| Seen set (Bloom filter) | $20 | 500 checks/s | Answers "did we already see this URL or content?" with very little memory. | **new** |
| Elasticsearch | $50 | 60 queries/s · 90 docs/s | Search engine with an inverted index; fed from another store. | **new** |
| Apache Kafka | $35 | 400 msg/s · halves DB writes | Durable, partitioned log. Events stay after they are read, so many consumers can use them. |  |
| Object storage (MinIO / S3) | $20 | 300 objects/s · 15 ms | Keeps large bodies out of the database. The database only stores the path. |  |

**Traps.** They are in the shop, they look useful, and they do not solve this level:

- **Redis** ($25, 600 ops/s): Nobody reads the same page twice here. That is the point.
- **Nginx** ($10, 170 req/s · +4 ms · bots −40%): It balances requests that come in. This system sends them out.
- **Apache Cassandra** ($75, 40 reads/s · 110 writes/s): Good at storing pages by address. It cannot search in them.

## Waves

| # | Name | Requests | Peak/s | Reads | Reward | Event | Effect | Answer |
|---|---|---|---|---|---|---|---|---|
| 1 | Seed list | 100 | 10 | 10% | $25 | `slowSite` Slow site | fetches take 20% longer | more sites in parallel, one line per site |
| 2 | Mirror sites | 180 | 19 | 10% | $35 | `duplicatePages` Mirror pages | 60% extra pages with known content | a seen set with content signatures |
| 3 | A resolver in trouble | 280 | 31 | 10% | $40 | `dnsSlow` Slow resolver | name lookups make fetches 120% slower | a DNS cache of your own |
| 4 | The endless calendar | 380 | 44 | 10% | $45 | `crawlTrap` Crawler trap | an endless calendar: four times the pages | a seen set and a depth limit |
| 5 | Full recrawl | 480 | 58 | 10% | – | `fetcherCrash` Fetcher crash | one fetcher is down | one more fetcher; its site goes back to the frontier |

## Load model

What each part has to carry, per second. Symbols are explained in the [README](../README.md#how-the-numbers-work).

| Symbol | Value |
|---|---|
| `dup` | `(1 if n(seen-set) else (1.6 if event="duplicatePages" else 4 if event="crawlTrap" else 1.3))` |
| `dn` | `(1 if n(dns-cache) else (2.2 if event="dnsSlow" else 1.3))` |
| `sl` | `(1.2 if event="slowSite" else 1)` |
| `X` | `U·dup` |

| Part | Load |
|---|---|
| URL frontier | `X·2` |
| Fetcher | `X·dn·sl` |
| Parser | `X` |
| Apache Kafka | `X·.9` |
| Seen set (Bloom filter) | `X·6` |
| Object storage (MinIO / S3) | `X` |
| Database | reads `U·.05`, writes `X·.9·(.5 if n(kafka) else 1)` |

There are no users here: the wave is a list of pages to read. A name lookup without a cache makes a fetch 30% slower, and 120% slower when the resolver has trouble. Without the seen set, copies and mazes multiply the work. Kafka between the parsers and the index writes the documents in batches.

**Pass rules.** Besides capacity and latency the wave needs:

- Always: a frontier, a fetcher, a parser and page storage. (`n(frontier) and n(fetcher) and n(parser) and n(minio)`)
- Always: an index you can search. (`n(elasticsearch)`)
- Wave 4: a memory of pages that were already read. (`n(seen-set)`)

## Reference run

One way to win, bought wave by wave. No cards and no question rewards are counted.

| Wave | Buy | Spent / available | Fullest part | Latency | Why |
|---|---|---|---|---|---|
| 1 | Elasticsearch + 2× Fetcher + URL frontier + Object storage (MinIO / S3) + Parser | $160 / $170 | Fetcher 68% | 447 ms | The whole loop, once: frontier, fetchers, parser, storage, index. |
| 2 | Seen set (Bloom filter) | $180 / $195 | Fetcher 82% | 524 ms | Forty mirror sites with the same article. The seen set recognises the content. |
| 3 | DNS cache + Fetcher | $210 / $230 | Parser 88% | 396 ms | The resolver is slow. With a cache of its own the crawler hardly notices. |
| 4 | Fetcher + Parser | $250 / $270 | Fetcher 73% | 358 ms | The calendar has no end. The seen set and the depth limit do. |
| 5 | 2× Fetcher | $290 / $315 | Parser 82% | 435 ms | One fetcher crashes and its site goes back to the frontier. The others take over. |

**Builds that lose**

- **More fetchers, no memory** (URL frontier + 5× Fetcher + 2× Parser + Object storage (MinIO / S3) + Elasticsearch + DNS cache): fails in wave 4. The calendar has a page for each day until the year 9999. You read them all.
- **No DNS cache** (URL frontier + 3× Fetcher + Parser + Object storage (MinIO / S3) + Elasticsearch + Seen set (Bloom filter)): fails in wave 3. The fetchers wait for names, not for pages.

## Questions

### Entry question

> The last wave holds 58 requests per second. Each request is a page that you must read.  
> You have $170, 5 waves, and a 900 ms limit per page.  
> A big news site has 200 pages on your list. How do you fetch them?

| Answer | Good | Reply |
|---|---|---|
| Skip big sites |  | A search engine without the news. Peaceful. |
| One at a time, with a short pause, while others work on other sites | ✔ | Yes. One line per site. Polite and still fast. |
| All 200 at the same moment |  | They call that an attack. So does their lawyer. |

### Checkpoint after wave 1

> The same article is on forty mirror sites. How do you notice?

| Answer | Good | Reply |
|---|---|---|
| Compare the addresses |  | They are all different. That is the trick. |
| Compare a signature of the content | ✔ | Right. Same signature, same article, less work. |
| Read them all, storage is cheap |  | Your fetchers are not. |

### Checkpoint after wave 3

> A calendar page links to “next day”. And that one, too. When do you stop?

| Answer | Good | Reply |
|---|---|---|
| After a depth limit per site and a check of what I have seen | ✔ | Good. A maze is only a problem if you keep walking. |
| Never, somebody may search for it |  | Nobody has ever searched for 3 March 8412. |
| When the calendar ends |  | It does not end. |

## Cards

Level cards, offered next to the general ones:

- **Crawl by importance**: unimportant pages are skipped: 20% fewer pages for every part.
- **Contact page**: sites know who you are and do not block you, so no page is tried again: fetcher load −15%, and the wait for a page falls with it.

## Ending

- **Won:** The index is full, and nobody sent a letter. That is the best result a crawler can have.
- **Lost:** The crawler is stuck. Read the reason: is a link missing, is it waiting somewhere, or is it reading the same page again?

## Build notes

No incoming traffic: the client node becomes the seed list, and the wave is a batch of pages. The goal counts milliseconds per page. "Path" of a token is a loop: new links go back to the frontier. Numbers in `src/lib/game/levels/data/web-crawler.ts`, texts in `src/lib/game/levels/web-crawler.ts`, English in `src/i18n/en/levels/web-crawler.json`, tests in `tests/arena/web-crawler.test.ts`.

- **The loop on the board.** `wires` opens seen set → frontier. The chain counts only in its order: the fetcher works for the frontier, the parser for the fetcher, and the seen set only when it sends the new links back to the frontier. Pages may go to MinIO from the fetcher or from the parser.
- **Contact page.** It removed the slow site of wave 1, but the first card comes after wave 1. Now it saves repeated fetches in every wave.
- **★★★.** "One request per site" came with every win, because each wave asks for a frontier. The motto of the level is a better star: the seen set must run from wave 1. That needs one fetcher with a DNS cache instead of two fetchers, exactly the $170 of wave 1, and ends at the same $290: all three stars in one run, without cards.
- **Kafka** had no load and no effect in the model, although the shop promises half of the writes. Now it carries the documents and halves the writes of the index. The level does not need it.
- **★★** is the cost of the reference run.
- **Lost text.** It fits every way to lose: a missing part, a full part or a high latency, and the calendar.

Mechanics: M1 Per-level catalog, M2 Traffic classes, M3 Asynchronous path, M5 Failure of any role, M6 Integrity counter, M11 Checkpoint questions. See the [catalog](../catalog.md#mechanics).

Related in this repo: [`designs/web-crawler`](../../../catalog/system-design/designs/web-crawler.yaml).

## Sources

| Source | Part | Used for | Status |
|---|---|---|---|
| [System Design Primer — Design a web crawler](https://github.com/donnemartin/system-design-primer/blob/master/solutions/system_design/web_crawler/README.md) (`primer-web-crawler`) | Steps 1-4 | frontier with priorities, page signatures, DNS cache, robots.txt, reverse index | read |
| [System Design Interview (ByteByteGo online course)](https://bytebytego.com/courses/system-design-interview) (`bytebytego-sdi-course`) | Design A Web Crawler | chapter reference only: politeness and traps | chapter title only |
| [What is Elasticsearch?](https://www.elastic.co/docs/get-started) (`elasticsearch-intro`) | Introduction | full-text search | library entry, not read for this design |

Costs, capacities and event effects are game assumptions. They do not come from the sources.

[← File Sync](17-file-sync.md) · [All levels](../README.md) · [Flash Sale →](19-flash-sale.md)
