# Balance report: the maths of the game and the cards

Question of the owner: *how much do the cards influence the game, and are the numbers right?*

Numbers come from `npx tsx scripts/balance.ts` (deterministic, 4 processes, one to two minutes depending on the load of the machine). Statements that must stay true are in `tests/balance.test.ts`. A test marked `it.fails` belongs to a bug below (B1, B3 to B7). When the bug is fixed, that test reports it; then remove `.fails`. Three words show how sure a statement is:

- **Measured**: played or simulated with the code of the game.
- **Model**: calculated with my own second implementation of the 26 new levels. It agrees with the new engine (`arena/engine`, commit `61d0fe2`) on 3,558 of 3,558 random boards.
- **Read**: found by reading the code; not simulated.

## The answer

1. **The arithmetic is right.** I calculated 200,000 random boards a second way and compared them with the game. The winner differs in 8 of them, always in favour of the player and always within 3 ms of the limit or at exactly 100% load. The reason is that the game rounds capacities to one decimal.
2. **Cards decide the current levels for an ordinary player.** Over 420 games (14 levels, 30 seeds) this player wins 93% with sensible picks, 60% when always taking the first card, and 21% without cards.
3. **Cards do not decide for a player who plans ahead.** This player wins 12 of the 14 levels without any card. Only `flash-sale` and `global-launch` need one.
4. **The six cards are not equal.** "Melek yatırım" (+$50) is the best or equal best pick in every offer for a planner. "Açık tutulan bağlantılar" is worth $0 in 99% of the cases.
5. **Some numbers around the engine are wrong.** The most important: a green forecast can still lose, every game uses the same seed, four of the 26 new reference runs can lose, and 32 of the 51 new level cards change nothing near the reference run.

## Who played

No people took part. These are programs with fixed rules, so read the win rates as comparisons and not as predictions for real players.

| Player | What it does |
| --- | --- |
| Planner | Knows all waves and finds the cheapest build for the whole level. Keeps 2% reserve. |
| Careful | Sees only the next wave. Buys the cheapest build that still wins with 2% more load. |
| Trusting | Like careful, but believes the forecast exactly as it is shown. |
| Ordinary | Follows simple repair rules, the same as `tests/autoplay.ts`. Never buys CDN, Java, Kafka, Cassandra, Memcached or a replica, so it needs the database card more than a person would. |
| Short-sighted | For the new levels: like careful, never sells, buys at most 7 parts per wave. |

## Bugs

### B1. A green forecast can lose

- **Wrong:** the forecast uses the exact load. The real wave is up to 2% higher (`src/lib/game/simulation.ts:54`). The text says so (`WaveBar.tsx:111`), but the colour is still green.
- **Evidence (measured):** the trusting player loses 87 of 336 games, and in all 87 the forecast of the lost wave was green. Example: `blog`, wave 4, forecast 463 ms, result 609 ms, limit 600 ms.
- **Effect:** the player does everything right and loses.
- **Proposal:** green only if the build also wins with +2% load. Otherwise a third state, "close". Win rate of a player who waits for green: 74% → 100%.
- **Where:** `forecast()` in `simulation.ts` (engine), colour and text in `WaveBar.tsx` (ui).

### B2. Every game is the same game

- **Wrong:** `Game.tsx:64` starts with `newRun(1)`, and a restart keeps the seed (`run.ts:118`).
- **Evidence (read):** no call in the interface passes another seed.
- **Effect:** card offers and load variation are the same in each attempt. After a loss the player sees the same three cards again. A build that meets B1 fails again in each attempt.
- **Proposal:** a new seed for each start and restart. Keep the seed in the saved run, so that a reload does not change it. Do B1 first: with more seeds more players will meet B1.
- **Where:** ui (`Game.tsx`), engine (`run.ts`).

### B3. Four reference runs of the new levels lose

This confirms the finding of the engine package with a second implementation. Measured with the new engine, seeds 1 to 8, real money.

| Level | Wave | Result | Smallest repair | Cost |
| --- | --- | --- | --- | --- |
| `photo-meta` | 4 | loses 8 of 8 (101 to 104% load) | buy the Node.js server of wave 5 in wave 4 | $400 → $400 |
| `autocomplete` | 4 | loses 8 of 8 (571 to 699 ms, limit 150) | wave 4: 2 × Node.js instead of Go; wave 5: nothing | $360 → $345 |
| `pastebin` | 2 | loses 3 of 8 (504 ms, limit 500) | buy Redis in wave 1 instead of wave 3 | $215 → $215 |
| `release-day` | 3 | loses 3 of 8 (422 ms, limit 420), also with seed 1 | buy the first extra Node.js server in wave 1 instead of wave 4 | $130 → $130 |

- **Why `photo-meta` loses, by hand:** the first server crashes in this wave, so two are left. 61.6 requests per second on two servers is 30.8 each. Node.js carries 30.
- All four repairs win with 8 of 8 seeds. The repaired `pastebin` still reaches 97% of the latency limit; the other three stay at 91% or less.
- **Where:** the four design files, `tests/arena/proof.json`, then the level packages.

### B4. One build that should lose can win

- **Evidence (measured):** `video`, "No CDN at all", survives with seeds 1, 4 and 7. The load is 102% and the variation takes 2% away. The other 51 losing builds lose with every seed.
- **Proposal:** a pass rule for the wave that needs the CDN (see P6), or another losing build. Raising the load also works from about 105% for this build (calculated), but then the reference run needs a new check.
- **Where:** level package `video`.

### B5. A free server can make the farm slower

- **Wrong:** the balancer gives each server the same share (`simulation.ts:119`), so the weakest server decides. Three Go servers carry 135 requests per second. With a free Node.js server they carry 120. The card says "Sunucuyu bağlayınca kapasite eklenir." (`Game.tsx:663`).
- **Evidence (measured):** in 25,547 random boards with a balancer, one more Node.js server made 8,234 worse.
- **Proposal:** the card gives a server of the same type as the strongest server the player has paid for. Win rate of the ordinary player: 391 → 397 of 420 with sensible picks, 252 → 284 with the first card.
- **Smaller alternative:** keep the card and change the text to "Yük eşit bölünür; en zayıf sunucu sınırı belirler."
- **Where:** engine (`cards.ts`, `run.ts`), text in ui.

### B6. The CDN reduces writes in two level models

- **Wrong:** `levels/data/weather-api.ts:22` and `levels/data/global-launch.ts:26` and `:31` calculate writes as `O * s.w`. `O` is the load behind the CDN. A CDN answers reads only, and the rest of the game follows that rule.
- **Evidence (model):** with `(s.U + s.B) * s.w` both reference runs still win. Fullest part in `global-launch`: wave 3 82% → 88%, wave 6 77% → 90%. Cheapest plans stay at $130 and $435.
- **Effect:** small for the result, but the game teaches something false.
- **Where:** the two data files and the load tables in the two design files.

### B7. Texts and numbers that do not match

All read in the code. The region event is also measured (`tests/balance.test.ts`).

| Text | Shows | The code does | Fix |
| --- | --- | --- | --- |
| Reads, `WaveBar.tsx:93` | 96 to 98% in `weather-api` and `autocomplete` | limits reads to 95% (`simulation.ts:64`) | show at most 95%, as the code does. The new engine has no such limit, so the difference ends when both levels are converted |
| Database writes, `WaveBar.tsx:96` | writes before Kafka | Kafka halves them for the database | show `dbWrites` |
| Region event, `events.ts:66` | "her isteğe sabit +60 ms" | only requests that pass the edge get it (`simulation.ts:124`) | "kökene inen her isteğe +60 ms" |
| Redis in the inspector, `Game.tsx:802` | always 65% | 40 to 85%, by level | use `shopSummary` as the shop does |
| Hover card, `Game.tsx:530` | hit rate of the level | hit rate after the cache card | pass the hit rate from `run.mods` |
| "tepe" in the wave result, `Game.tsx:693` | load behind the CDN | the peak of the users is higher | show the user peak or say "kökene inen tepe" |
| Cache card, `cards.ts:20` | +15 points | +10 in `autocomplete` (limit 95%); also raises the CDN share | add "en çok %95; CDN payı da artar" |
| Free server, `Game.tsx:663` | capacity is added | not always, see B5 | see B5 |

### B8. Small mistakes in the new level files

- `photo-meta`: the losing build "Uploads through the servers" contains Nginx, which this level does not sell. Use HAProxy: the build still loses wave 3 (109 to 113% load, measured).
- `news-feed`: the text of the dial says +20% reads, the model uses 1.1 (`levels/data/news-feed.ts:19`). Proposal: 1.1 → 1.2. The reference run still wins; wave 5 goes from 88% to 93% load, and from 233 to 319 ms with +2% load (limit 400, model).

## Balance proposals

In order of importance.

### P1. Level cards must do something

- 12 of the 51 level cards have no number or rule behind them in the design, so nothing can happen: Reserved key block, Dark launch, Feed length 200, Rehearsal, Smaller releases, Error budget, Second pair of eyes, Schema registry, Split the hot ad, Hinted handoff, Repair at night, Shadow reads.
- "Contact page" (`web-crawler`) removes an event of wave 1. The first card comes after wave 1, so it is always too late.
- 19 more save $0 near the reference run. They are listed in the level table.
- **Proposal:** every card that saves $0 also gives +$20 (`grant: { budget: 20 }`, which the engine already supports). "Contact page": move the slow sites from wave 1 to wave 3, or replace the card.
- **Measured effect** (short-sighted player, 208 games, together with P2; +$20 on *all* level cards): sensible picks 199 → 201, first card 183 → 184. With 25% reserve: 191 → 198 and 180 → 185. The gain in wins is small. The point is that a pick is never empty.
- **Where:** level packages.

### P2. Funding: $50 → $30

- The planner takes it in 877 of 879 offers. The best other card in the same offer is worth $20 at the median and $30 at the 90th percentile.
- At $30 funding is the best or equal best pick in 92% of the offers, at $25 in 82%, at $20 in 76%.
- **Cost for the ordinary player:** 391 → 385 of 420 with sensible picks, 252 → 238 with the first card. With B5 done as well: 396 and 272, so both together are not harder than today.
- **New levels:** no change in the number of wins at $40 or $30.
- **Where:** `cards.ts:25` and the text of the card (engine).

### P3. "Açık tutulan bağlantılar" needs a real effect

- Worth less than $1 in 99% of the offers in the current levels and $0 in all 26 new ones. The balancer is almost never the fullest part.
- A larger latency cut does not help. 30 ms instead of 4 ms is worth $0.70 on average.
- **Proposal:** take it out of the offer. In the measurements the ordinary player wins 389 of 420 without it and 391 with it, so nothing is lost.
- **Where:** engine.

### P4. Second star: the limit should be the cost of the reference run

- Today the limit is $10 to $65 above the reference run in all 26 levels. `weather-api` is the extreme case: the limit is $195 and the reference run costs $130.
- Measured on the games the short-sighted player wins:

| Limit for ★★ | No card | First card | Sensible picks | First card, 25% reserve | Levels where no game reaches it |
| --- | --- | --- | --- | --- | --- |
| Today | 100% | 100% | 99% | 91% | none |
| **Reference run** | 90% | 97% | 99% | 76% | none |
| Cheapest plan found | 70% | 93% | 98% | 69% | none |
| Reference run − $20 | 15% | 77% | 76% | 47% | `telemetry`, `ledger` |

- **Proposal, one rule for all levels:** `stars.spent` = cost of the (repaired) reference run, rounded up to $5. The new values are in the level table.
- The programs buy more precisely than people do, so the real shares will be lower. That is why I do not propose a stricter rule.
- **Where:** `stars.spent` in the level files and "Objectives" in the design files.

### P5. Question reward: keep $10, or go to $20 if it should be felt

- +$10 for two questions changes 391 → 389 wins with sensible picks and 252 → 263 with the first card (420 games). I read the step from 391 to 389 as noise: with other money the simple rules buy other things.
- +$20: 402 and 290. +$30: 403 and 290.
- In the new levels +$10 changes at most 2 of 208 games, and +$30 no more than 2.
- So $10 is a thank-you and not a lever. That is fine if it is intended.

### P6. Two new levels can be won without their lesson

- `flash-sale`: $290 without CDN, RabbitMQ and order worker (reference $330).
- `video`: $360 without CDN (reference $417).
- Measured with the new engine: both win with 8 of 8 seeds.
- **Proposal:** a pass rule in the wave that teaches the part, as other levels have. For `video` the losing build of B4 belongs to the same problem.
- **Where:** level packages `flash-sale` and `video`.

### P7. A wrong dial setting without a price

- `public-api`, "Local counters": as good as the marked answer if half of the flood passes only during the outage. If half passes always, wave 5 fails at 137%. The text allows both. Say "always" and model it that way.
- `release-day`, "50% for 1 minute": the text says that half of the users get the bug, but no rule or number does anything. Add a pass rule for the wave with the bug.

## The cards

Current 14 levels. "Now" is the wave right after the pick; "last" is the last wave of won games. Capacity is how much more load the build carries. Load is the change of the fullest part in percentage points. The value is the money the card saves until the end of the level.

| Card | Now: capacity / load / latency | Last: capacity / load / latency | Last wave lost without it | Value: planner / careful | Worth < $1 (planner) | Taken when offered: planner / careful / ordinary | Wins without this card (391) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Melek yatırım | +$50 | +$50 | – | $50 / $50 | 0% | 100 / 99 / 57% | 358 |
| Hibe sunucu | +2% / −2 / +48 ms | +8% / −6 / −264 ms | 31% | $18 / $17 | 5% | 36 / 30 / 8% | 388 |
| Uygulama profili | +11% / −10 / −220 ms | +11% / −8 / −168 ms | 28% | $16 / $17 | 12% | 14 / 13 / 21% | 370 |
| İndeks + sorgu | +5% / −4 / −117 ms | +11% / −8 / −102 ms | 26% | $12 / $14 | 28% | 10 / 15 / 56% | 261 |
| Önbellek ısıtma | +5% / −3 / −104 ms | +16% / −12 / −137 ms | 26% | $20 / $23 | 19% | 25 / 26 / 50% | 345 |
| Açık bağlantılar | +1% / −1 / −8 ms | +7% / −5 / −20 ms | 0% | $0 / $0 | 99% | 0 / 0 / 19% | 389 |

How to read it: a card with a high value and a low "worth < $1" is a good card in most games. The database card is the most important one for the ordinary player only because this player never buys a replica, Kafka or Cassandra. No card is always wrong, but "Açık bağlantılar" is close to it.

Value for the planner, share of cases worth less than $1 in brackets:

| Level | Hibe sunucu | Uygulama profili | İndeks + sorgu | Önbellek ısıtma | Açık bağlantılar |
| --- | --- | --- | --- | --- | --- |
| blog | $14 (6%) | $5 (61%) | $4 (67%) | – | – |
| weather-api | $16 (0%) | $12 (25%) | $0 (97%) | $4 (65%) | $0 (100%) |
| pastebin | $20 (0%) | $19 (5%) | $16 (2%) | $17 (13%) | $0 (100%) |
| url-shortener | $21 (0%) | $19 (3%) | $12 (0%) | $19 (0%) | $0 (100%) |
| photo-meta | $15 (0%) | $17 (0%) | $11 (0%) | $13 (0%) | $0 (100%) |
| news-feed | $18 (0%) | $21 (0%) | $15 (24%) | $22 (0%) | $0 (99%) |
| ticketing | $18 (0%) | $20 (0%) | $14 (23%) | $27 (0%) | $1 (94%) |
| chat | $19 (0%) | $14 (0%) | $14 (0%) | $34 (0%) | $0 (99%) |
| leaderboard | $8 (54%) | $9 (36%) | $17 (15%) | $13 (16%) | $0 (100%) |
| autocomplete | $20 (0%) | $14 (41%) | $3 (82%) | $8 (64%) | $0 (99%) |
| flash-sale | $19 (0%) | $21 (0%) | $14 (25%) | $26 (18%) | $0 (99%) |
| telemetry | $23 (0%) | $15 (3%) | $18 (24%) | – | $0 (100%) |
| ledger | $20 (0%) | $16 (3%) | $13 (7%) | $22 (0%) | $0 (100%) |
| global-launch | $22 (0%) | $23 (2%) | $15 (29%) | $48 (0%) | $1 (95%) |

"Melek yatırım" is $50 everywhere.

## The current levels

Wins of the ordinary player out of 30 games, wins of the other two out of 24. "Needed" is the smallest start money for a planner without cards.

| Level | Start money / needed | Sensible | First card | No card | Careful, no card | Trusting |
| --- | --- | --- | --- | --- | --- | --- |
| blog | $100 / 30 | 30 | 30 | 30 | 24 | 17 |
| weather-api | $150 / 45 | 30 | 24 | 30 | 24 | 20 |
| pastebin | $110 / 40 | 30 | 29 | 30 | 24 | 19 |
| url-shortener | $100 / 95 | 30 | 23 | 0 | 24 | 24 |
| photo-meta | $120 / 105 | 30 | 21 | 0 | 0 | 22 |
| news-feed | $110 / 100 | 29 | 18 | 0 | 0 | 20 |
| ticketing | $120 / 115 | 28 | 17 | 0 | 0 | 12 |
| chat | $130 / 80 | 28 | 20 | 0 | 24 | 19 |
| leaderboard | $130 / 60 | 28 | 20 | 0 | 24 | 17 |
| autocomplete | $130 / 80 | 25 | 12 | 0 | 24 | 7 |
| flash-sale | $120 / **130** | 24 | 8 | 0 | 0 | 19 |
| telemetry | $120 / 30 | 27 | 12 | 0 | 24 | 24 |
| ledger | $110 / 88 | 27 | 12 | 0 | 0 | 14 |
| global-launch | $150 / **160** | 25 | 6 | 0 | 0 | 15 |

How to read it: a large gap between "sensible" and "first card" means that the choice of the card matters. A bold value means that the level cannot be won without a card.

## The 26 new levels

Reference run as designed, with the current numbers. "+2%" is the worst load variation. The last two columns are the short-sighted player.

| Level | Reference / money | Left | Tightest moment | Fullest part, +2% | Latency / limit, +2% | ★★ today → proposal | Cheapest plan found | Wins without cards | First card / sensible, of 8 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| weather-api | $130 of $290 | 55% | $35 | 75% | 34% | $195 → $130 | $130 | yes | 8 / 8 |
| pastebin | $215 of $300 | 28% | $5 | 90% | **101%** | $250 → $215 | $215 | no | 4 / 6 |
| office-portal | $270 of $310 | 13% | $0 | 90% | 92% | $285 → $270 | $260 | yes | 8 / 8 |
| url-shortener | $280 of $320 | 13% | $10 | 88% | 77% | $295 → $280 | $270 | no | 4 / 8 |
| public-api | $255 of $335 | 24% | $0 | 86% | 76% | $285 → $255 | $225 | yes | 8 / 8 |
| notification | $350 of $420 | 17% | $10 | 80% | 57% | $380 → $350 | $350 | yes | 8 / 8 |
| photo-meta | $400 of $475 | 16% | $10 | **104%** | **341%** | $430 → $400 | $370 | yes | 8 / 8 |
| news-feed | $310 of $380 | 18% | $10 | 89% | 62% | $340 → $310 | $310 | yes | 8 / 8 |
| ticketing | $285 of $345 | 17% | $5 | 85% | 70% | $310 → $285 | $255 | no | 2 / 3 |
| chat | $345 of $400 | 14% | $10 | 85% | 54% | $365 → $345 | $320 | no | 3 / 7 |
| nearby | $265 of $330 | 20% | $10 | 85% | 51% | $290 → $265 | $245 | yes | 8 / 8 |
| telemetry | $155 of $200 | 22% | $5 | 85% | 32% | $175 → $155 | $155 | yes | 8 / 8 |
| leaderboard | $370 of $415 | 11% | $15 | 85% | 72% | $390 → $370 | $370 | yes | 8 / 8 |
| autocomplete | $360 of $405 | 11% | $10 | **100%** | **466%** | $380 → $345 | $345 | yes | 8 / 8 |
| video | $417 of $450 | 7% | $10 | 87% | 48% | $430 → $420 | $360 | yes | 8 / 8 |
| file-sync | $330 of $365 | 10% | $10 | 89% | 94% | $345 → $330 | $330 | no | 2 / 7 |
| web-crawler | $290 of $315 | 8% | $10 | 90% | 61% | $300 → $290 | $290 | yes | 8 / 8 |
| flash-sale | $330 of $355 | 7% | $5 | 85% | 56% | $340 → $330 | $290 | yes | 8 / 8 |
| release-day | $130 of $155 | 16% | $25 | 90% | **100%** | $140 → $130 | $130 | yes | 8 / 8 |
| supply-chain | $265 of $300 | 12% | $20 | 81% | 91% | $280 → $265 | $265 | yes | 8 / 8 |
| ledger | $350 of $380 | 8% | $10 | 85% | 77% | $360 → $350 | $350 | yes | 8 / 8 |
| order-events | $350 of $395 | 11% | $10 | 85% | 90% | $370 → $350 | $335 | yes | 8 / 8 |
| ad-clicks | $300 of $325 | 8% | $5 | 90% | 27% | $310 → $300 | $300 | yes | 8 / 8 |
| message-archive | $445 of $515 | 14% | $10 | 92% | 96% | $475 → $445 | $445 | yes | 8 / 8 |
| monolith-split | $245 of $290 | 16% | $10 | 88% | 75% | $265 → $245 | $245 | yes | 8 / 8 |
| global-launch | $435 of $490 | 11% | $15 | 83% | 63% | $455 → $435 | $435 | no | 8 / 8 |

How to read it: bold means that the reference run loses (B3). `message-archive`, `file-sync`, `office-portal`, `supply-chain` and `order-events` use 90% or more of the latency limit. They win with every seed, but a small later change of the numbers could break them. All plans in "cheapest plan found" were played with the new engine and win with 8 of 8 seeds. They come from a local search, so a cheaper plan may exist.

The spare money is reasonable. `weather-api` is the exception with 55%. In 21 of 26 levels there is a moment with $10 or less left, so the order of purchases matters. For a player who looks only at the next wave the hard levels are `ticketing`, `file-sync`, `chat`, `pastebin` and `url-shortener`.

### Level cards

Value is the money saved near the reference run when the card comes after wave 1. Where the design gives no exact formula, I chose the plain meaning of the text (model).

| Value | Cards |
| --- | --- |
| $75 | Region drill |
| $30 to $45 | Longer TTL on the edge 45, Reconnect with jitter 40, Checkpoints every second 40, Top 10 in memory 35, Deduplicate across users 35, Two teams two backlogs 35, Spare parts 30, Wait 50 ms between letters 30, Virtual queue 30 |
| $10 to $25 | Stale while refresh 25, Priority lane 20, Cold storage 20, Crawl by importance 20, Pinned versions 20, Trusted base image 20, Compacted topic 20, Index + query tuning 10, Provider discount 10 |
| $0, with an effect | Compression, Fire drill, HAProxy keep-alive, Retry-After header, Prefetch = 1, Lazy thumbnails, Batch likes, Active users only, Verified fan list, Seat map snapshot, Typing indicators off, Split the hot cell, Update only when moving, Drop unused labels, Batch size 500, Season archive, Encode on demand, Off-peak fill, Follow the sun |
| $0, no effect | the 13 cards named in P1 |

No level card is so strong that it decides a level. Only Region drill beats funding at $50. With funding at $30 ten cards are equal or better.

General cards in the new levels, after wave 1: Hibe sunucu saves money in 17 of 26 levels and Uygulama profili in 12, mostly $30. İndeks + sorgu does in 5, Önbellek ısıtma in 3 and Açık bağlantılar in none.

### Dials

A dial that costs the wave when it is wrong is a good dial. This is true for `news-feed`, `file-sync`, `ticketing` (wave 5) and `leaderboard`; `weather-api` (10 seconds), `photo-meta` (1 day) and `nearby` make the level $25 to $60 dearer. `supply-chain` "Block everything" loses wave 4. `video` "Everything" still wins, but the bill of $20 per wave costs the second and the third star, which is a fair price. `flash-sale` "Off" costs only $5 with the cheapest plan. The two problems are in P7.

## Prices

How much dearer the cheapest win becomes when a tool is not sold, over the 14 current levels:

| Tool | Price | Capacity per $ | Levels where it helps | Most it saves |
| --- | --- | --- | --- | --- |
| Nginx | $10 | 17 | 12 | needed in `blog` |
| CDN | $50 | 100 | 6 | $103 |
| Redis | $25 | 24 | 7 | $25 |
| Python | $20 | 1.0 | 6 | $20 |
| Kafka | $35 | 11 | 6 | $30 |
| SQLite | $10 | 3.6 reads, 2.4 writes | 5 | $30 |
| Memcached | $15 | 60 | 5 | $10 |
| Java | $60 | 1.1 | 3 | $15 |
| PostgreSQL | $60 | 1.1 reads, 0.7 writes | 3 | $15 |
| Cassandra | $75 | 0.5 reads, 1.5 writes | 2 | $15 |
| HAProxy | $15 | 17 | 2 | $10 |
| MySQL | $40 | 1.3 reads, 0.8 writes | 2 | $5 |
| Go | $45 | 1.0 | 1 | $5 |
| Node.js | $30 | 1.0 | 1 | $5 |
| Varnish | $20 | 20 | 0 | $0 |
| Read replica | $45 | – | 0 | $0 |

- Servers cost about the same per request, so the choice between them is about events and latency. That is a good design.
- A low value for Node.js or Go does not mean that they are bad. They replace each other.
- The read replica and Varnish are never part of the only cheapest plan. They work, but another tool does the same for less money. I propose no price change: the new levels sell each tool in the place where it fits, and the current levels will be replaced.
- In the new levels no trap tool appears in any of the cheapest plans, so the traps work.

## Checked and fine

- More load never lowers latency or load (measured: 20,000 boards here, 30,000 in an earlier run, and 2,814 steps with the new levels).
- Exactly 100% load does not lose a request. Rounding decides a win in 8 of 200,000 random boards, always in favour of the player. The game shows the rounded capacity, so I propose no change.
- Selling and buying again never earns money: full price in the same wave, half price later, nothing for free parts.
- A card never turns a win into a loss on a fixed board, if the free server stays unconnected (measured: 60,000 boards).
- The card offers are evenly distributed.
- In the new levels a second kind of database makes things worse when it is connected, because each one carries the full load. This is written in the contract (`levels/types.ts`), and it is realistic for double writes. The player cannot read it anywhere, so one sentence in the hover card would help.

## Not checked

- Real players. All win rates come from programs.
- The interface in a browser. Statements about texts come from the code. B1, B2, B6 and the text rows I looked up again in `arena/ui`, `arena/tools` and `arena/engine` were still open there on 26 December 2026; line numbers are those of this branch.
- The `live` mode (Docker).
- Level cards after they are written. Their numbers will come from the level packages; run `scripts/balance.ts levels` again then.
- The effect of the proposals in combination, except where a combination is named.
