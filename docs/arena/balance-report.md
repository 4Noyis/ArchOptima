# Balance report: the maths of the game and the cards

Question of the owner: *how much do the cards influence the game, and are the numbers right?*

The proposals, the recommendation and what the owner decided are in one table [at the end](#decisions-of-the-owner).

**State of the numbers: 27 December 2026, with `arena/fixes` merged, before the owner's decisions were built in (commit `f02c8b3`).** The script always measures the game as it is, so on `arena/balance` it prints newer numbers. They are in [After B5 and P3](#after-b5-and-p3) and [After P1, P4 and P7](#after-p1-p4-and-p7).

- **New levels:** the numbers are those of the design before round 2. The authors of the levels have changed some loads since. Run `scripts/balance.ts levels` again when all levels are merged.
- **Current levels:** 13 levels, 390 games. `weather-api` is a new level now and left this part. Earlier versions of this report counted 14 levels and 420 games. These levels are being replaced one by one. B5, P2, P3 and P5 are measured on them. On the 26 new levels their effect is about 0 to 1 point **[own run]**.

**Where the numbers come from.** Each part names its source:

| Mark | Meaning |
| --- | --- |
| **[engine]**, **[cards]**, **[ideas]**, **[prices]**, **[levels]** | Measured. Printed by `npx tsx scripts/balance.ts <section>`. Without a section the script prints all of them except `ideas`. It gives the same output each time. Each section takes less than a minute on a free machine. |
| **[test]** | Checked by `tests/balance.test.ts`. A test marked `it.fails` belongs to a finding below. When the finding is fixed, that test reports it; then remove `.fails`. |
| **[own run]** | Measured or calculated once with a temporary program. No file in the repository prints it. |
| **[read]** | Found by reading the code; not simulated. |

The 26 new levels are calculated with my own second implementation of their load models. It agrees with the engine of the game on 3,446 of 3,446 random boards **[engine]**.

## The answer

1. **The arithmetic is right.** I calculated 200,000 random boards a second way and compared them with the game. The winner differs in 13 of them, always in favour of the player **[engine]**. The reason is that the game rounds capacities to one decimal **[own run]**.
2. **Cards decide the current levels for an ordinary player.** Over 390 games (13 levels, 30 seeds) this player wins 93% with sensible picks, 58% when always taking the first card, and 15% without cards **[cards]**.
3. **Cards do not decide for a player who plans ahead.** This player wins 11 of the 13 levels without any card. Only `flash-sale` and `global-launch` need one **[cards]**.
4. **Which card is best depends on the player.** For a planner "Melek yatırım" (+$50) is the best or equal best pick in 99% of the offers. An ordinary player who always takes it wins only 258 of 390 games; one who always takes "Uygulama profili" or "Önbellek ısıtma" wins 357. "Açık tutulan bağlantılar" is weak for both **[cards]**.
5. **Some numbers around the engine were wrong.** Closed: a green forecast could still lose, every game used the same seed, and the CDN reduced writes. In the first design four of the 26 reference runs could lose and 14 of the 51 level cards changed nothing. No level that is merged has these two problems any more; the rest is under [What is still open](#what-is-still-open).

## After B5 and P3

Both are built in on `arena/balance` **[cards]**, **[ideas]**. Current levels, 390 games of the ordinary player:

| | Before | Now |
| --- | --- | --- |
| Wins, sensible picks | 361 (93%) | 382 (98%) |
| Wins, always the first card | 228 (58%) | 281 (72%) |
| Wins without cards | 60 | 60 |
| In the same offer: only the free server wins / only funding wins | 11 / 68 | 11 / 5 |
| Always taking the free server | 211 | 270 |
| Planner, saver, careful | win every game | win every game |

- **The rule of the free server:** it has the type of the strongest server the player has bought. Strongest means the highest capacity. Free and prebuilt servers do not count. If the player has bought none, it is Node.js. The card is offered in the levels that sell Node.js, with one exception: `office-portal` has its own card *Spare parts* with the same server, so the general card is not offered there. Before, both were in 258 of 1,000 first offers **[own run]**. The level still offers three cards after every wave **[test]**.
- **It can no longer hurt.** I connected the free server to 19,888 random winning boards. An extra Node.js made 87 of them lose, a server of the strongest type made none lose **[own run]**.
- **Java as a trap needs no exception.** With the free server after wave 1, the cheapest Java plan is never cheaper than the cheapest Go plan: `video` $315 / $315, `global-launch` $365 / $360, `url-shortener` $220 / $205, `public-api` $195 / $180, `photo-meta` $340 / $325 (Java / Go) **[levels]**. In `notification`, `flash-sale` and `release-day` every Java plan with the free server costs more than $20 above the cheapest plan without cards.
- **"Açık tutulan bağlantılar"** is no longer offered. A saved run that has it still opens and keeps the effect **[test]**.

## After P1, P4 and P7

Built in on `arena/balance` for the 16 levels that are merged so far. The other ten follow when they are merged. Everything here is measured on the written levels.

| Level | Reference run = new limit for ★★ | Old limit | Cheapest plan with ★★★, no card (with selling) | All three stars in one run |
| --- | --- | --- | --- | --- |
| `weather-api` | $130 | $195 | $130 | the reference run itself **[test]** |
| `pastebin` | $215 | $250 | $230 ($208) | card *Index + query tuning* or *Cache warm-up* **[test]**, or selling |
| `office-portal` | $270 | $285 | $305 ($281) | card *Index + query tuning* or *Cache warm-up* **[test]** |
| `url-shortener` | $280 | $295 | $250 | without a card |
| `public-api` | $270 | $285 | $255 ($233) | without a card |
| `global-launch` | $435 | $455 | $450 ($410) | card *Region drill* **[test]**, or selling |
| `notification` | $350 | $380 | $350 ($316) | without a card **[test]** |
| `news-feed` | $310 | $340 | $335 ($323) | card *Active users only* **[test]** |
| `chat` | $345 | $365 | $320 | without a card **[test]** |
| `nearby` | $265 | $290 | $275 ($260) | card *Split the hot cell* **[test]**, or selling |
| `order-events` | $350 | $370 | $355 ($323) | card *Donated server* **[test]**, or selling |
| `telemetry` | $155 | $175 | none | card *Batch size 500* or *Index + query tuning* **[test]** |
| `leaderboard` | $370 | $390 | none | card *Top 10 in memory* **[test]** |
| `ad-clicks` | $300 | $310 | none | card *Checkpoints every second* and $5 from another card or a right answer: $280 **[test]** |
| `message-archive` | $445 | $475 | $445 | without a card, or $430 with *Application profiling* or *Donated server* **[test]** |
| `monolith-split` | $245 | $265 | not searched, the old system must be sold | card *Index + query tuning* **[test]** |

The prices of the plans with ★★★ come from the search in `scripts/balance.ts` (option `also` of `cheapestPlan`), started once by hand **[own run]**. "None": the search found no plan that the money of the level pays for without a card or a right answer.

- **P4:** the reference run wins and reaches the new limit with all eight seeds, in each of the 16 levels **[test]**.
- **P1:** of the level cards in these 16 levels eight did nothing a player could notice.
  - *Dark launch* (`public-api`) has a real effect now: 5% of the flood gets in instead of 10%. The storm in wave 5 goes from 139 to 126 ms.
  - *Feed length 200* (`news-feed`) has a real effect now: cache hit rate +5 points, on the screen as well. Wave 5 needs 14% fewer database reads.
  - *Reserved key block* (`url-shortener`, about 1 ms) and *Schema registry* (`order-events`) give $20, and their texts say so.
  - *Split the hot ad* (`ad-clicks`), *Hinted handoff* and *Repair at night* (`message-archive`) and *Shadow reads* (`monolith-split`) give $20 as well. Their texts also say that the load stays the same.
- **The shared level test catches both problems:** a card without any effect, and a limit that is not the price of the reference run. A card counts as useful if it gives money or a part, moves the fullest part by 1 point or the latency by 3 ms, or changes a rule or the bill.
- **P7:** "Local counters" lets half of the flood in during every wave and loses wave 5. "1 hour" now loses waves 3, 4 and 5 while a CDN is on the board.

## What is still open

State of 27 December 2026: 16 of the 26 levels are merged. "Corrected" means that the correction is on the branch of the authors and not merged yet **[read]**.

| Finding | Closed | Corrected, not merged | Open |
| --- | --- | --- | --- |
| B3: four reference runs lose | `pastebin` **[test]** | `photo-meta`, `autocomplete`, `release-day` | – |
| B4: a losing build wins | – | `video` | – |
| B8: small mistakes | `news-feed` | `photo-meta` | – |
| P1: 14 cards change nothing | *Reserved key block*, *Dark launch*, *Feed length 200*, *Schema registry*, *Split the hot ad*, *Hinted handoff*, *Repair at night*, *Shadow reads* **[test]**; *Compression* helps while the text is in the database, and says so | *Rehearsal*, *Second pair of eyes*, *Contact page*, *Smaller releases*, *Error budget* | – |
| P4: limit of the second star | the 16 merged levels **[test]** | nine of the other ten | `supply-chain`: limit $280, reference run $265; the level is not written yet |
| P6: levels without their lesson | – | `video`, `flash-sale` | – |
| P7: dial settings without a price | `public-api`, `weather-api` **[test]** | `release-day` | – |

The shared level test checks B3, B4, P1 and P4 in each level as soon as the level is written.

## Who played

No people took part. These are programs with fixed rules, so read the win rates as comparisons and not as predictions for real players.

| Player | What it does |
| --- | --- |
| Planner | Knows all waves and finds the cheapest build for the whole level. Keeps 2% reserve. Buys so that the most money stays free. |
| Saver | Like the planner, but buys so that the level costs least in total. |
| Careful | Looks only at the next wave: buys the cheapest build that wins it with 2% more load. |
| Trusting | Like careful, but believes the forecast exactly as it is shown. |
| Ordinary | Follows simple repair rules, the same as `tests/autoplay.ts`. Never buys CDN, Java, Kafka, Cassandra, Memcached or a replica, so it needs the database card more than a person would. |
| Short-sighted | For the new levels: like careful, never sells, buys at most 7 parts per wave. |

## Bugs

B1, B2, B6 and B7 are closed: `arena/fixes` is merged, and the tests that waited for them pass **[test]**. Their text describes the state before. B5 is accepted by the owner and done on `arena/balance`. B3, B4 and B8 are corrected by the authors of the levels, see [What is still open](#what-is-still-open).

### B1. A green forecast can lose (closed)

- **Wrong:** the forecast uses the exact load. The real wave is up to 2% higher (`src/lib/game/simulation.ts:54`). The text says so (`WaveBar.tsx:111`), but the colour is still green.
- **Evidence:** the trusting player buys exactly up to the edge of the forecast. This player loses 83 of 312 games, and in all 83 the forecast of the lost wave was green **[cards]**.
- **An ordinary player** keeps more reserve and loses only 6 of 390 games this way, about 1.5% **[cards]**.
- Example: `blog`, wave 4, forecast 463 ms, result 609 ms, limit 600 ms **[own run]**.
- **Effect:** the player does everything right and loses.
- **Proposal:** green only if the build also wins with +2% load. Otherwise a third state, "close". Win rate of the trusting player: 73% → 100% **[cards]**.
- **Where:** `forecast()` in `simulation.ts` (engine), colour and text in `WaveBar.tsx` (ui).

### B2. Every game is the same game (closed)

- **Wrong:** `Game.tsx:64` starts with `newRun(1)`, and a restart keeps the seed (`run.ts:118`).
- **Evidence [read]:** no call in the interface passes another seed.
- **Effect:** card offers and load variation are the same in each attempt. After a loss the player sees the same three cards again. A build that meets B1 fails again in each attempt.
- **Proposal:** a new seed for each start and restart. Keep the seed in the saved run, so that a reload does not change it. Do B1 first: with more seeds more players will meet B1.
- **Where:** ui (`Game.tsx`), engine (`run.ts`).

### B3. Four reference runs of the new levels lose

This confirms the finding of the engine package with a second implementation. Played on the engine of the game with seeds 1 to 8 **[engine]**; costs **[levels]**.

| Level | Wave | Result | Smallest repair | Cost |
| --- | --- | --- | --- | --- |
| `photo-meta` | 4 | loses 8 of 8 (101 to 104% load) | buy the Node.js server of wave 5 in wave 4 | $400 → $400 |
| `autocomplete` | 4 | loses 8 of 8 (571 to 699 ms, limit 150) | wave 4: 2 × Node.js instead of Go; wave 5: nothing | $360 → $345 |
| `pastebin` | 2 | loses 3 of 8 (504 ms, limit 500) | buy Redis in wave 1 instead of wave 3 | $215 → $215 |
| `release-day` | 3 | loses 3 of 8 (422 ms, limit 420), also with seed 1 | buy the first extra Node.js server in wave 1 instead of wave 4 | $130 → $130 |

- **Why `photo-meta` loses, by hand [own run]:** the first server crashes in this wave, so two are left. 61.6 requests per second on two servers is 30.8 each. Node.js carries 30.
- All four repairs win with 8 of 8 seeds **[engine]**. The repaired `pastebin` still reaches 97% of the latency limit; the other three stay at 91% or less **[own run]**.
- **Where:** the four design files, `tests/arena/proof.json`, then the level packages.

### B4. One build that should lose can win

- **Evidence:** `video`, "No CDN at all", survives with seeds 1, 4 and 7. All other losing builds lose with every seed **[engine]**. The load is 102% and the variation takes 2% away **[own run]**.
- **Proposal:** a pass rule for the wave that needs the CDN (see P6), or another losing build. Raising the load also works from about 105% for this build **[own run]**, but then the reference run needs a new check.
- **Where:** level package `video`.

### B5. A free server can make the farm slower (accepted, done on `arena/balance`)

- **Wrong:** the balancer gives each server the same share (`simulation.ts:119`), so the weakest server decides. Three Go servers carry 135 requests per second. With a free Node.js server they carry 120. The card says "Sunucuyu bağlayınca kapasite eklenir." (`Game.tsx:663`).
- **Evidence [engine]:** I added one connected Node.js server to 167,415 random boards with a balancer. 39,436 became slower or lost more requests. In 4,993 the fullest part became fuller, and 503 changed from a win to a loss.
- **Effect on the ordinary player [cards]:** in offers with both cards, only the free server wins 11 times and only funding wins 68 times. Always taking the free server wins 211 of 390 games, the worst of all six cards.
- **Proposal:** the card gives a server of the same type as the strongest server the player has paid for. Wins of the ordinary player: 361 → 367 of 390 with sensible picks, 228 → 254 with the first card. The planner wins every game before and after **[ideas]**.
- **Side effect:** a player whose strongest server is Java gets a free Java server, worth $60 instead of $30.
- **Smaller alternative:** keep the card and change the text to "Yük eşit bölünür; en zayıf sunucu sınırı belirler."
- **Where:** engine (`cards.ts`, `run.ts`), text in ui.

### B6. The CDN reduces writes in two level models (closed)

- **Wrong:** `levels/data/weather-api.ts:22` and `levels/data/global-launch.ts:26` and `:31` calculate writes as `O * s.w`. `O` is the load behind the CDN. A CDN answers reads only, and the rest of the game follows that rule.
- **After the correction [levels]:** both reference runs still win. The fullest part of `global-launch` goes from 82% to 87%. The cheapest plan stays at $130 in `weather-api` and goes from $390 to $405 in `global-launch`, because the $390 plan no longer wins with +2% load (see P8).
- **Effect:** small for the result, but the game teaches something false.
- **Where:** the two data files and the load tables in the two design files.

### B7. Texts and numbers that do not match (closed)

All **[read]**. The region event is also measured **[test]**.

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

- `photo-meta`: the losing build "Uploads through the servers" contains Nginx, which this level does not sell. Use HAProxy: the build still loses wave 3 (109 to 113% load) **[own run]**.
- `news-feed`: the text of the dial says +20% reads, the model uses 1.1 (`levels/data/news-feed.ts:19`). Proposal: 1.1 → 1.2. The reference run still wins; wave 5 goes from 88% to 93% load, and reaches 319 ms with +2% load (limit 400) **[levels]**.

## Balance proposals

In order of importance.

### P1. 14 level cards change nothing (accepted)

What each of the 51 cards does is in the [table of level cards](#level-cards) **[levels]**:

- **22 save money**, in the reference run or in the cheapest plan.
- **15 only lower load or latency.** They save no money, because parts are bought whole: 12% less load does not make a server unnecessary. They still give reserve, so they are not empty. The weakest is "HAProxy keep-alive" in `url-shortener`: 4 ms and $0, the same weak effect as the common card in P3.
- **14 change nothing**: neither load, latency nor money.
  - 12 have no number or rule behind them in the design: Reserved key block, Dark launch, Feed length 200, Rehearsal, Smaller releases, Error budget, Second pair of eyes, Schema registry, Split the hot ad, Hinted handoff, Repair at night, Shadow reads.
  - "Contact page" (`web-crawler`) removes an event of wave 1. The first card comes after wave 1, so it is always too late.
  - "Compression" (`pastebin`) helps only without MinIO. The level teaches MinIO, and both the reference run and the cheapest plan buy it.
- **Proposal:** give each of the 14 a real effect in its level. The smallest version is +$20 (`grant: { budget: 20 }`, which the engine already supports). "Contact page": move the slow sites from wave 1 to wave 3.
- **Effect of +$20 on these 14 cards** (short-sighted player, 208 games): sensible picks 199 → 198, first card 183 → 184. With 25% reserve 191 → 192 and 180 → 182. So the number of wins stays practically the same. The point is that a pick is never empty.
- **Where:** level packages.
- **Done for the 16 merged levels**, see [After P1, P4 and P7](#after-p1-p4-and-p7).

### P2. Funding: $50 → $30, only together with B5 (declined, funding stays $50)

The two players see this card differently.

| | Planner | Ordinary player |
| --- | --- | --- |
| Takes funding when it is offered | 99% | 56% |
| Funding is the best or equal best card at $50 / $40 / $30 | 99 / 97 / 74% of the offers | not the best: see the next rows |
| Always takes funding | – | wins 258 of 390 |
| Never takes funding | – | wins 330 of 390 (sensible picks: 361) |
| Wins today | 312 of 312 | 361 sensible, 228 first card |
| Wins with $40 | 312 | 360, 221 |
| Wins with $30 | 312 | 355, 214 |
| Wins with $30 and B5 | 312 | 366, 242 |
| Money left after a win, today → $30 | $261 → $209 | – |

Sources: **[cards]** and **[ideas]**.

- **For a planner** the choice is too easy: funding is nearly always right. At $30 another card is better in one of four offers. The exact share depends on how the player buys, about 75 to 95%: 74% (planner), 85% (saver), 87% (careful); programs of the tester reach up to 95% **[own run]**. $40 changes almost nothing.
- **For an ordinary player** funding does not dominate. In the same offer only "Önbellek ısıtma" wins 23 times where funding loses and loses once where funding wins; "İndeks + sorgu" 43 / 28; "Uygulama profili" 27 / 21. A cut alone only makes the game harder for this player.
- **New levels:** $30 changes no number of wins **[levels]**.
- **Proposal:** optional. Do not cut funding alone. With B5 and $30 the ordinary player wins more than today (366 / 242 against 361 / 228), but less than with B5 alone (367 / 254). In return the planner gets a real choice.
- **Where:** `cards.ts:25` and the text of the card (engine).

### P3. "Açık tutulan bağlantılar" leaves the offer (accepted)

- **Planner:** worth less than $1 in 94% of the offers and $1 on average; never taken **[cards]**. The balancer is almost never the fullest part. In all 26 new levels it saves $0 **[levels]**.
- **Ordinary player:** in the same offer only this card wins 6 times and only funding wins 22 times. Always taking it wins 315 of 390 **[cards]**.
- A larger latency cut does not help. 30 ms instead of 4 ms is worth $0.78 on average **[ideas]**.
- **Proposal:** take it out of the pool, so that another card takes its place in the draw. Wins of the ordinary player: sensible picks 361 → 377 of 390, first card 228 → 253 **[ideas]**.
- On the 14 levels before the merge the numbers were 391 → 407 and 252 → 277 of 420. In 4,200 more games the tester measured 93.0% → 96.3% and 58.6% → 60.8% **[own run]**. An earlier version of this report said 389 / 260. That was wrong: it removed the card after the draw, so some offers had only two cards.
- **Where:** engine.

### P4. Second star: the limit should be the cost of the reference run (accepted)

- Today the limit is $10 to $65 above the reference run in all 26 levels. `weather-api` is the extreme case: the limit is $195 and the reference run costs $130.
- Measured on the games the short-sighted player wins **[levels]**:

| Limit for ★★ | No card | First card | Sensible picks | No card, 25% reserve | First card, 25% reserve | Levels where no game reaches it |
| --- | --- | --- | --- | --- | --- | --- |
| Today | 100% | 100% | 99% | 80% | 91% | none |
| **Reference run** | 90% | 97% | 99% | 65% | 76% | none |
| Cheapest plan | 55% | 93% | 97% | 40% | 59% | none |
| Reference run − $20 | 15% | 77% | 76% | 10% | 48% | `telemetry`, `ledger` |

- **Proposal, one rule for all levels:** `stars.spent` = cost of the (repaired) reference run, rounded up to $5. The new values are in the level table.
- The reference run is $0 to $70 dearer than the cheapest plan. In 11 of the 26 levels the new limit is the cheapest plan itself, so there the star needs the best possible purchase: `weather-api`, `notification`, `news-feed`, `telemetry`, `file-sync`, `web-crawler`, `release-day`, `supply-chain`, `ledger`, `ad-clicks` and `monolith-split`.
- Selling parts that are no longer needed lowers the cost, by up to $54 in the reference runs (`ledger`) **[levels]**.
- The programs buy more precisely than people do, so the real shares will be lower. That is why I do not propose a stricter rule.
- **Where:** `stars.spent` in the level files and "Objectives" in the design files.
- **Done for the 16 merged levels**, see [After P1, P4 and P7](#after-p1-p4-and-p7).

### P5. Question reward: keep $10, or go to $20 if it should be felt ($10 stays)

- The measurement assumes two questions with a right answer in each level. Of the current levels only `blog` has one, so today is about the row without a reward: 361 / 228 wins of 390 (sensible picks / first card) **[ideas]**:
  - +$10: 359 / 239. I read the step from 361 to 359 as noise: with other money the simple rules buy other things.
  - +$20: 372 / 266. +$30: 373 / 266.
- In the new levels +$10 wins one more level without cards (20 → 21 of 26) and changes nothing with cards **[levels]**.
- So $10 is a thank-you and not a lever. That is fine if it is intended.

### P6. Two new levels can be won without their lesson (done by the authors)

| Level | Cheapest plan today | It does not contain | Cheapest plan if the last wave needs that part | Reference run |
| --- | --- | --- | --- | --- |
| `flash-sale` | $260 | CDN, RabbitMQ, order worker | $310 / $285 / $280 | $330 |
| `video` | $360 | CDN | $375 | $417 |

- Prices **[levels]**; both plans win with 8 of 8 seeds **[engine]**.
- **Proposal:** a pass rule in the wave that teaches the part, as other levels have. In `flash-sale` require one or two of the three parts: RabbitMQ and order worker together make the cheapest plan $305. All three together make it $330, exactly the limit of the second star **[levels]**.
- For `video` the losing build of B4 belongs to the same problem, and without a CDN the dial of this level has no meaning.
- **Where:** level packages `flash-sale` and `video`.
- **Done** as a correction of the design, not merged yet **[read]**: in `video` the popular lectures must come from the CDN in waves 3 and 5, in `flash-sale` wave 5 needs RabbitMQ and the order worker.

### P7. A wrong dial setting without a price (accepted)

- `public-api`, "Local counters": as good as the marked answer if half of the flood passes only during the outage. If half passes always, wave 5 fails at 137%. The text allows both. Say "always" and model it that way.
- `release-day`, "50% for 1 minute": the text says that half of the users get the bug, but no rule or number does anything. Add a pass rule for the wave with the bug.

- `weather-api`, "1 hour" (small, found after the decision): the rule about old answers applies only in wave 3. From wave 4 on this setting costs nothing, and a plan that uses it is $5 cheaper than the cheapest plan with the right setting ($125 against $130).
- **Done** for `public-api` and `weather-api`. `release-day` is corrected by its authors and not merged yet: "50% for 1 minute" loses waves 1 and 4 **[read]**.

Source: **[levels]**, texts **[read]**.

### P8. `global-launch`: a penalty for the trap tool Java (declined)

- **Found:** the level lists Java as a trap: "Strong, but its garbage collector takes a break in the middle of the launch." No wave of this level has such a break. Before B6 was corrected, the cheapest plan used two Java servers ($390, and $405 without Java).
- **B6 already solves the main problem.** Now the cheapest plan costs $405 and has no Java. The cheapest plan with Java costs $420 **[levels]**.
- **The penalty (+250 ms for Java in wave 7) would change little:** the cheapest plan stays at $405, the reference run stays the same, and only the $420 plan with Java disappears **[levels]**.
- **Recommendation:** optional. The owner declined it. If it is done one day, the text should blame a badly tuned collector and not Java itself.

## The cards

Current 13 levels **[cards]**. The effect on the load:

| Card | Wave after the pick: capacity / load / latency | Last wave of won games: capacity / load / latency | Last wave lost without it |
| --- | --- | --- | --- |
| Melek yatırım | +$50 | +$50 | – |
| Hibe sunucu | +2% / −2 / +48 ms | +10% / −7 / −288 ms | 33% |
| Uygulama profili | +11% / −10 / −234 ms | +11% / −8 / −172 ms | 29% |
| İndeks + sorgu | +5% / −4 / −122 ms | +12% / −9 / −111 ms | 28% |
| Önbellek ısıtma | +5% / −4 / −111 ms | +16% / −12 / −142 ms | 27% |
| Açık bağlantılar | +1% / −1 / −8 ms | +8% / −6 / −23 ms | 0% |

Capacity is how much more load the build carries. Load is the change of the fullest part in percentage points.

### Both views side by side

| Card | Planner: value | Worth < $1 | Taken when offered | Ordinary: only this card wins / only funding wins | Taken when offered | Wins if always taken | Wins if never taken (361) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Melek yatırım | $50 | 0% | 99% | – | 56% | 258 | 330 |
| Hibe sunucu | $19 | 2% | 26% | 11 / 68 | 8% | 211 | 358 |
| Uygulama profili | $25 | 6% | 20% | 27 / 21 | 22% | 357 | 340 |
| İndeks + sorgu | $18 | 14% | 12% | 43 / 28 | 54% | 321 | 233 |
| Önbellek ısıtma | $25 | 7% | 30% | 23 / 1 | 52% | 357 | 315 |
| Açık bağlantılar | $1 | 94% | 0% | 6 / 22 | 18% | 315 | 359 |

- **Value** is all the money the card saves until the end of the level, at the moment it is offered. Later rewards are not subtracted. An earlier version of this report did that, and its values were up to $8 too low.
- **Only this card wins / only funding wins:** the ordinary player stands in front of an offer with both cards, takes one, and plays on. The other offers end the same way with both cards.
- **The value depends on how the player buys**, because after a different purchase a different card is offered. Saver: 18 / 19 / 11 / 18 / 0 for the five cards. Careful, who counts the next wave only: 17 / 17 / 15 / 25 / 0.

How to read it:

- A planner turns every card into money, so +$50 beats the others. The best other card in the same offer is worth $20 at the median and $40 at the 90th percentile.
- An ordinary player does not always find the right purchase. A card that works by itself is worth more to this player than money.
- The database card is so important for the ordinary player because this player never buys a replica, Kafka or Cassandra.
- The free server is a fair card for the planner and the worst one for the ordinary player. B5 explains it. With B5 corrected and funding at $30 the comparison 11 / 68 becomes 34 / 9 **[ideas]**.
- Only "Açık bağlantılar" is weak in both views.

Value for the planner, share of cases worth less than $1 in brackets:

| Level | Hibe sunucu | Uygulama profili | İndeks + sorgu | Önbellek ısıtma | Açık bağlantılar |
| --- | --- | --- | --- | --- | --- |
| blog | $22 (0%) | $18 (0%) | $14 (0%) | – | – |
| pastebin | $20 (0%) | $18 (10%) | $17 (3%) | $17 (6%) | $0 (100%) |
| url-shortener | $18 (0%) | $31 (0%) | $20 (0%) | $20 (0%) | $0 (100%) |
| photo-meta | $16 (0%) | $17 (0%) | $11 (0%) | $12 (0%) | $0 (100%) |
| news-feed | $20 (0%) | $31 (0%) | $22 (13%) | $39 (0%) | $0 (100%) |
| ticketing | $18 (0%) | $30 (0%) | $25 (7%) | $27 (9%) | $0 (100%) |
| chat | $19 (0%) | $24 (0%) | $29 (0%) | $31 (0%) | $1 (96%) |
| leaderboard | $12 (28%) | $10 (66%) | $22 (4%) | $14 (6%) | $0 (100%) |
| autocomplete | $19 (0%) | $26 (0%) | $4 (58%) | $6 (36%) | $0 (99%) |
| flash-sale | $19 (0%) | $30 (0%) | $15 (20%) | $44 (0%) | $0 (100%) |
| telemetry | $21 (0%) | $21 (0%) | $20 (37%) | – | $0 (100%) |
| ledger | $19 (0%) | $31 (0%) | $11 (10%) | $20 (0%) | $0 (100%) |
| global-launch | $26 (0%) | $31 (0%) | $21 (8%) | $55 (0%) | $6 (55%) |

"Melek yatırım" is $50 everywhere.

## The current levels

Source: **[cards]**. Wins of the ordinary player out of 30 games, wins of the other two out of 24. "Needed" is the smallest start money for a planner without cards.

| Level | Start money / needed | Sensible | First card | No card | Careful, no card | Trusting |
| --- | --- | --- | --- | --- | --- | --- |
| blog | $100 / 30 | 30 | 30 | 30 | 24 | 17 |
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

Source: **[levels]**. Reference run as designed, with the current numbers. "+2%" is the worst load variation. The last two columns are the short-sighted player.

| Level | Reference / money | Left | Tightest moment | Fullest part, +2% | Latency / limit, +2% | ★★ today → proposal | Cheapest plan | Wins without cards | First card / sensible, of 8 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| weather-api | $130 of $290 | 55% | $35 | 75% | 34% | $195 → $130 | $130 | yes | 8 / 8 |
| pastebin | $215 of $300 | 28% | $5 | 90% | **101%** | $250 → $215 | $205 | no | 4 / 6 |
| office-portal | $270 of $310 | 13% | $0 | 90% | 92% | $285 → $270 | $260 | yes | 8 / 8 |
| url-shortener | $280 of $320 | 13% | $10 | 88% | 77% | $295 → $280 | $250 | no | 4 / 8 |
| public-api | $255 of $335 | 24% | $0 | 86% | 76% | $285 → $255 | $225 | yes | 8 / 8 |
| notification | $350 of $420 | 17% | $10 | 80% | 57% | $380 → $350 | $350 | yes | 8 / 8 |
| photo-meta | $400 of $475 | 16% | $10 | **104%** | **341%** | $430 → $400 | $355 | yes | 8 / 8 |
| news-feed | $310 of $380 | 18% | $10 | 89% | 62% | $340 → $310 | $310 | yes | 8 / 8 |
| ticketing | $285 of $345 | 17% | $5 | 85% | 70% | $310 → $285 | $255 | no | 2 / 3 |
| chat | $345 of $400 | 14% | $10 | 85% | 54% | $365 → $345 | $320 | no | 3 / 7 |
| nearby | $265 of $330 | 20% | $10 | 85% | 51% | $290 → $265 | $245 | yes | 8 / 8 |
| telemetry | $155 of $200 | 22% | $5 | 85% | 32% | $175 → $155 | $155 | yes | 8 / 8 |
| leaderboard | $370 of $415 | 11% | $15 | 85% | 72% | $390 → $370 | $355 | yes | 8 / 8 |
| autocomplete | $360 of $405 | 11% | $10 | **100%** | **466%** | $380 → $345 | $330 | yes | 8 / 8 |
| video | $417 of $450 | 7% | $10 | 87% | 48% | $430 → $420 | $360 | yes | 8 / 8 |
| file-sync | $330 of $365 | 10% | $10 | 89% | 94% | $345 → $330 | $330 | no | 2 / 7 |
| web-crawler | $290 of $315 | 8% | $10 | 90% | 61% | $300 → $290 | $290 | yes | 8 / 8 |
| flash-sale | $330 of $355 | 7% | $5 | 85% | 56% | $340 → $330 | $260 | yes | 8 / 8 |
| release-day | $130 of $155 | 16% | $25 | 90% | **100%** | $140 → $130 | $130 | yes | 8 / 8 |
| supply-chain | $265 of $300 | 12% | $20 | 81% | 91% | $280 → $265 | $265 | yes | 8 / 8 |
| ledger | $350 of $380 | 8% | $10 | 85% | 77% | $360 → $350 | $350 | yes | 8 / 8 |
| order-events | $350 of $395 | 11% | $10 | 85% | 90% | $370 → $350 | $335 | yes | 8 / 8 |
| ad-clicks | $300 of $325 | 8% | $5 | 90% | 27% | $310 → $300 | $300 | yes | 8 / 8 |
| message-archive | $445 of $515 | 14% | $10 | 92% | 96% | $475 → $445 | $415 | yes | 8 / 8 |
| monolith-split | $245 of $290 | 16% | $10 | 88% | 75% | $265 → $245 | $245 | yes | 8 / 8 |
| global-launch | $435 of $490 | 11% | $15 | 89% | 75% | $455 → $435 | $405 | no | 8 / 8 |

How to read it: bold means that the reference run loses (B3). `message-archive`, `file-sync`, `office-portal`, `supply-chain` and `order-events` use 90% or more of the latency limit. They win with every seed, but a small later change of the numbers could break them. The cheapest plan comes from a complete search over all purchases, with one limit: no further copy of a part that would stay below 35% load. Selling is not part of the search. Selling the parts that are no longer needed makes the cheapest plans another $0 to $54 cheaper. All cheapest plans win with 8 of 8 seeds on the engine of the game **[engine]**; the script prints them.

The spare money is reasonable. `weather-api` is the exception with 55%. In 21 of 26 levels there is a moment with $10 or less left, so the order of purchases matters. For a player who looks only at the next wave the hard levels are `ticketing`, `file-sync`, `chat`, `pastebin` and `url-shortener`.

### Level cards

All 51 cards **[levels]**. The effect is the largest drop on the repaired reference run when the card comes after wave 1. Where the design gives no exact formula, I chose the plain meaning of the text.

- **Fullest part, one part:** load in percentage points, with the wave.
- **Saves, reference run:** parts and bills of that run which the card makes unnecessary, plus money the card gives.
- **Saves, cheapest plan:** how much cheaper the cheapest plan becomes for a player who knows that the card will come.

| Level | Card | Fullest part | One part | Latency | Saves, reference run | Saves, cheapest plan |
| --- | --- | --- | --- | --- | --- | --- |
| weather-api | Stale while refresh | −9 (w5) | −9 (servers w5) | −12 ms (w4) | $25 | $30 |
| pastebin | Compression | 0 | 0 | 0 | $0 | $0 |
| pastebin | Index + query tuning | −14 (w4) | −14 (postgres w4) | −34 ms (w4) | $10 | $20 |
| office-portal | Fire drill | −44 (w2) | −44 (servers w2) | −262 ms (w2) | $0 | $30 |
| office-portal | Spare parts | −44 (w2) | −44 (servers w2) | −262 ms (w2) | $40 | $30 |
| url-shortener | HAProxy keep-alive | 0 | 0 | −4 ms (w2) | $0 | $0 |
| url-shortener | Reserved key block | no number in the design | – | – | $0 | $0 |
| public-api | Dark launch | no number in the design | – | – | $0 | $0 |
| public-api | Retry-After header | −9 (w5) | −28 (kong w5) | −85 ms (w5) | $0 | $20 |
| notification | Priority lane | 0 | −27 (worker-mail w5) | 0 | $20 | $20 |
| notification | Prefetch = 1 | 0 | −26 (worker-mail w2) | 0 | $0 | $0 |
| photo-meta | Lazy thumbnails | 0 | −19 (thumbnailer w5) | 0 | $0 | $0 |
| photo-meta | Batch likes | −2 (w2) | −5 (cassandra w5) | −3 ms (w4) | $0 | $0 |
| news-feed | Active users only | −4 (w4) | −32 (fanout w5) | 0 | $0 | $0 |
| news-feed | Feed length 200 | no number in the design | – | – | $0 | $0 |
| ticketing | Verified fan list | −3 (w2) | −3 (postgres w2) | −11 ms (w2) | $0 | $0 |
| ticketing | Seat map snapshot | −10 (w5) | −12 (postgres w4) | −52 ms (w5) | $0 | $0 |
| chat | Reconnect with jitter | 0 | −21 (ws-gateway w5) | −4 ms (w5) | $40 | $40 |
| chat | Typing indicators off | 0 | −5 (cassandra w5) | −10 ms (w4) | $0 | $0 |
| nearby | Split the hot cell | −20 (w5) | −42 (geo-index w5) | −13 ms (w5) | $0 | $0 |
| nearby | Update only when moving | −7 (w5) | −7 (geo-index w5) | −6 ms (w5) | $0 | $0 |
| telemetry | Drop unused labels | 0 | −18 (influxdb w3) | −18 ms (w3) | $0 | $0 |
| telemetry | Batch size 500 | −12 (w4) | −12 (influxdb w4) | −48 ms (w5) | $0 | $0 |
| leaderboard | Top 10 in memory | 0 | −12 (zset w5) | −1 ms (w4) | $35 | $35 |
| leaderboard | Season archive | −9 (w3) | −9 (postgres w3) | −19 ms (w3) | $0 | $0 |
| autocomplete | Wait 50 ms between letters | −23 (w2) | −23 (mongodb w2) | −37 ms (w2) | $30 | $35 |
| autocomplete | Longer TTL on the edge | −24 (w2) | −24 (mongodb w2) | −51 ms (w2) | $30 | $50 |
| video | Encode on demand | 0 | −21 (encoder w3) | 0 | $0 | $0 |
| video | Off-peak fill | 0 | 0 | 0 | $4 | $0 |
| file-sync | Deduplicate across users | 0 | −20 (block-server w4) | −10 ms (w4) | $35 | $35 |
| file-sync | Cold storage for old versions | 0 | 0 | 0 | $20 | $20 |
| web-crawler | Crawl by importance | −18 (w3) | −18 (parser w3) | −150 ms (w2) | $20 | $20 |
| web-crawler | Contact page | 0 | 0 | 0 | $0 | $0 |
| flash-sale | Virtual queue for the sale | −17 (w5) | −17 (order-worker w5) | −86 ms (w5) | $50 | $0 |
| flash-sale | Rehearsal | no number in the design | – | – | $0 | $0 |
| release-day | Smaller releases | no number in the design | – | – | $0 | $0 |
| release-day | Error budget | no number in the design | – | – | $0 | $0 |
| supply-chain | Pinned versions | −6 (w6) | −21 (sca w6) | −26 ms (w6) | $20 | $20 |
| supply-chain | Trusted base image | −6 (w2) | −32 (image-scan w5) | −25 ms (w5) | $20 | $20 |
| ledger | Second pair of eyes | no number in the design | – | – | $0 | $0 |
| ledger | Provider discount | 0 | 0 | 0 | $10 | $10 |
| order-events | Schema registry | no number in the design | – | – | $0 | $0 |
| order-events | Compacted topic | 0 | −37 (order-worker w5) | 0 | $20 | $20 |
| ad-clicks | Checkpoints every second | 0 | −25 (aggregator w5) | 0 | $40 | $40 |
| ad-clicks | Split the hot ad | no number in the design | – | – | $0 | $0 |
| message-archive | Hinted handoff | no number in the design | – | – | $0 | $0 |
| message-archive | Repair at night | no number in the design | – | – | $0 | $0 |
| monolith-split | Shadow reads | no number in the design | – | – | $0 | $0 |
| monolith-split | Two teams, two backlogs | −23 (w4) | −29 (servers w6) | −145 ms (w6) | $35 | $35 |
| global-launch | Region drill | −20 (w6) | −38 (servers w6) | −108 ms (w6) | $60 | $45 |
| global-launch | Follow the sun | 0 | −18 (postgres w4) | −9 ms (w4) | $0 | $0 |

No level card is so strong that it decides a level. Only Region drill beats funding at $50, and only in the reference run ($60).

General cards in the new levels, after wave 1, cheapest plan **[levels]**: Hibe sunucu saves money in 17 of 26 levels, Uygulama profili in 14, İndeks + sorgu in 11, Önbellek ısıtma in 5 and Açık bağlantılar in none.

### Dials

Source: **[levels]**. A dial that costs the wave when it is wrong is a good dial.

- **Good:** in `news-feed`, `file-sync`, `ticketing`, `leaderboard` and `supply-chain` ("Block everything") no plan wins with a wrong setting.
- **Good:** a wrong setting makes the cheapest plan dearer in `weather-api` (10 seconds, +$25), `photo-meta` (1 day, +$25), `flash-sale` (Off, +$20) and `nearby` (+$60).
- **`video`:** "Nothing" loses wave 5 of the reference run and "Everything" wins with a higher bill, which is fair. But the cheapest plan has no CDN, and then the dial does nothing (P6).
- **Problems:** `public-api` and `release-day`, see P7.

## Prices

How much dearer the cheapest win becomes when a tool is not sold, over the 13 current levels **[prices]**:

| Tool | Price | Capacity per $ | Levels where it helps | Most it saves |
| --- | --- | --- | --- | --- |
| Nginx | $10 | 17 | 11 | needed in `blog` |
| CDN | $50 | 100 | 6 | $103 |
| Redis | $25 | 24 | 7 | $25 |
| Python | $20 | 1.0 | 6 | $20 |
| Kafka | $35 | 11 | 6 | $30 |
| SQLite | $10 | 3.6 reads, 2.4 writes | 4 | $30 |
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

**Traps in the new levels [levels].** For each of the 53 traps I compared the cheapest plan that contains it with the cheapest plan that does not.

- All 53 traps make the level at least $10 dearer, or cost too much to win at all. Before B6 was corrected, Java in `global-launch` was an exception (P8).
- The mildest traps cost $10 to $15 more than the cheapest plan: Nginx in `web-crawler`, HAProxy in `chat`, the replica in `news-feed`, feature flags in `supply-chain`, and Java in `public-api`, `video`, `flash-sale`, `ledger` and `global-launch`. A player can win with them and still loses money, which is right for a trap.

## Checked and fine

- More load never lowers latency or load: 200,000 boards **[engine]** and the reference runs of the new levels **[test]**.
- Exactly 100% load does not lose a request. Rounding decides a win in 13 of 200,000 random boards, always in favour of the player **[engine]**. The game shows the rounded capacity, so I propose no change.
- Selling and buying again never earns money: full price in the same wave, half price later, nothing for free parts **[test]**.
- A card never turns a win into a loss on a fixed board, if the free server stays unconnected: 60,000 boards **[own run]**, fewer in **[test]**.
- The card offers are evenly distributed **[own run]**.
- In the new levels a second kind of database makes things worse when it is connected, because each one carries the full load. This is written in the contract (`levels/types.ts`) **[read]**, and it is realistic for double writes. The player cannot read it anywhere, so one sentence in the hover card would help.

## Not checked

- Real players. All win rates come from programs.
- The interface in a browser. Statements about texts come from the code. Line numbers are those before `arena/fixes` was merged.
- The `live` mode (Docker).
- How much the written level cards save. The [table of level cards](#level-cards) shows the cards of the design; run `scripts/balance.ts levels` again when all levels are merged.
- The effect of the proposals in combination, except where a combination is named.

## Decisions of the owner

Decided on 27 December 2026 (`TEAM.md`, "Balance decisions of the owner"). "Ordinary" is the ordinary player of the current levels, 390 games, sensible picks / first card; today 361 / 228. "Planner" is the player who knows all waves. For the new levels both are programs too.

| Proposal | What it changes for an ordinary player | What it changes for a planner | My recommendation | Owner |
| --- | --- | --- | --- | --- |
| B1, B2, B7: green forecast, seeds, texts | 6 of 390 games were lost with a green forecast (83 of 312 for a player who buys exactly up to the edge); a new game after each start | nothing; keeps 2% reserve anyway | Do it | Done, merged |
| B6: the CDN does not reduce writes | almost nothing | cheapest plan of `global-launch` $390 → $405 | Do it | Done, merged |
| B3: repair four reference runs | the shown solution wins | the same | Do it | `pastebin` done; `photo-meta`, `autocomplete` and `release-day` corrected, not merged |
| B4, B8: losing builds and a factor in three levels | text and numbers agree | none | Do it | `news-feed` done; `video` and `photo-meta` corrected, not merged |
| B5: free server of the type of the strongest paid server | 367 / 254 wins | no change in wins | Do it | **Accepted**, done on `arena/balance` |
| P1: +$20 on the empty level cards | a pick is never empty; wins change by 2 of 208 or less | up to $20 per card | Do it | **Accepted**, done on `arena/balance` for the 16 merged levels |
| P2: funding $50 → $30 | alone 355 / 214 wins; with B5 366 / 242, B5 without the cut 367 / 254 | still wins all; $52 less left; at $30 funding is the best pick in about 75 to 95% of the offers instead of 99% | Optional, only with B5 | **Declined**, stays $50 |
| P3: take "Açık tutulan bağlantılar" out of the pool | 377 / 253 wins | never takes it | Do it | **Accepted**, done on `arena/balance` |
| P4: second star at the cost of the reference run | with 25% reserve and without cards 65% of the wins get it (80% today) | still gets it; in 11 levels only with the cheapest plan | Do it | **Accepted**, done on `arena/balance` for the 16 merged levels |
| P5: question reward $10 → $20 | 359 / 239 → 372 / 266 wins, if each level has two questions | nothing needed | Optional | **Declined**, stays $10 |
| P6: pass rule for the CDN in `video` and for one or two parts in `flash-sale` | must use the part the level teaches | cheapest plan $360 → $375 and $260 → $280 to $310 | Do it | Done by the level authors |
| P7: two dial settings without a price | a wrong answer has a result | the same | Do it | **Accepted**; `public-api` and `weather-api` done, `release-day` corrected, not merged |
| P8: Java pauses on launch day in `global-launch` | almost nothing | cheapest plan stays $405; the $420 plan with Java disappears | Optional | **Declined** |
| Price changes for single tools | – | – | Do not do it | – |
