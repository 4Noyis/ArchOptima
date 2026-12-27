# Balance report: the maths of the game and the cards

Question of the owner: *how much do the cards influence the game, and are the numbers right?*

**State of the numbers: 28 December 2026, all 26 levels written, branch `arena/pipeline-cards` (`bec3fa8`).** `supply-chain` got three new cards there and is measured again. The other 25 levels did not change, so their numbers are those of `c169b4f`. The owner's decisions are built in. They are in one table [at the end](#decisions-of-the-owner).

**Where the numbers come from.** Each part names its source:

| Mark | Meaning |
| --- | --- |
| **[levels]**, **[engine]** | Measured. Printed by `npx tsx scripts/balance.ts levels engine`. The output is the same each time. The whole script takes about 90 seconds with four processes. |
| **[test]** | Checked by `tests/balance.test.ts`, or by the test of the level in `tests/arena/`. |
| **[own run]** | Measured or calculated once with a temporary program. No file in the repository prints it. |
| **[read]** | Found by reading the code; not simulated. |
| **[old]** | Measured on the 13 levels of the first version of the game, at commit `f02c8b3`. Those levels are replaced, so the script no longer prints these numbers. |

The script reads prices, loads, cards, dials and rules from the levels themselves. It has no copy that could get out of date.

## The answer

1. **The arithmetic is right.** I calculate the load models a second way and compare them with the game: 3,096 random boards of the 26 levels, 2,479 of them with cards and 571 with a random dial setting. There is no difference **[engine]**. On 200,000 boards of the first model the winner differs in 2, both in favour of the player **[engine]**. The reason is rounding.
2. **Every level can be won without a card.** The reference run and the cheapest plan of each level win with all eight seeds **[engine]**.
3. **A player who buys carefully rarely needs a card.** A program that looks only at the next wave and always buys the cheapest build that wins it finishes 23 of the 26 levels without cards. If it always takes the first card, it wins 99% of its games: one level gets harder with some cards, see `chat` below **[levels]**. In the game a card comes after every wave and the player has to take one **[read]**. So "without cards" is a way to measure the cards, not a way to play.
4. **A player who buys loosely needs them.** The same program with purchases up to $20 too dear wins 62% without cards, 89% with the first card it sees and 99% with a card that helps **[levels]**.
5. **No level is broken.** Two are hard for their tier even with cards, `office-portal` and `chat`. Three are easy for their tier. See [Too easy or too hard](#too-easy-or-too-hard-for-the-tier).

## Win rates

Source: **[levels]**. Each cell is 40 games with different seeds, played in the real game. 6,240 games in all. In none of them did the game lose a wave that its own forecast had called safe.

- **Careful:** always buys the cheapest build that wins the next wave.
- **Wasteful:** buys any build that wins the next wave and costs at most $20 more than the cheapest one.
- **First card / useful card:** always takes the first card of the offer, or the card that makes the next purchase cheapest.
- With 40 games a rate near 50% can be off by about 15 points. Do not read small differences.

| Level | Tier | Careful: no card | First card | Useful card | Wasteful: no card | First card | Useful card | Without a card, most games are lost in |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `weather-api` | easy | 100% | 100% | 100% | 100% | 100% | 100% | – |
| `pastebin` | easy | 100% | 100% | 100% | 93% | 100% | 100% | wave 4, $5 short |
| `office-portal` | easy | 100% | 100% | 100% | 33% | 63% | 90% | wave 2, $20 short |
| `url-shortener` | easy | 0% | 100% | 100% | 0% | 90% | 100% | wave 4, $30 short |
| `public-api` | easy | 100% | 100% | 100% | 83% | 98% | 100% | wave 3, $5 short |
| `notification` | medium | 100% | 100% | 100% | 80% | 80% | 100% | wave 2, $5 short |
| `photo-meta` | medium | 100% | 100% | 100% | 60% | 88% | 100% | wave 4, $15 short |
| `news-feed` | medium | 100% | 100% | 100% | 100% | 100% | 100% | – |
| `ticketing` | medium | 100% | 100% | 100% | 48% | 98% | 100% | wave 3, $10 short |
| `chat` | medium | 100% | 73% | 100% | 25% | 63% | 95% | wave 5, $35 short |
| `nearby` | medium | 100% | 100% | 100% | 100% | 100% | 100% | – |
| `telemetry` | medium | 100% | 100% | 100% | 98% | 93% | 100% | wave 4, $5 short |
| `leaderboard` | hard | 100% | 100% | 100% | 75% | 100% | 100% | wave 4, $15 short |
| `autocomplete` | hard | 100% | 100% | 100% | 88% | 100% | 100% | wave 3, $10 short |
| `video` | hard | 100% | 100% | 100% | 48% | 80% | 100% | wave 3, $10 short |
| `file-sync` | hard | 0% | 100% | 100% | 18% | 83% | 100% | wave 4, $15 short |
| `web-crawler` | hard | 100% | 100% | 100% | 100% | 100% | 100% | – |
| `flash-sale` | hard | 100% | 100% | 100% | 98% | 100% | 100% | wave 5, $15 short |
| `release-day` | hard | 100% | 100% | 100% | 65% | 100% | 100% | wave 3, $10 short |
| `supply-chain` | expert | 100% | 100% | 100% | 43% | 57% | 100% | wave 5, $35 short |
| `ledger` | expert | 100% | 100% | 100% | 53% | 100% | 100% | wave 4, $10 short |
| `order-events` | expert | 100% | 100% | 100% | 38% | 75% | 98% | wave 2, $10 short |
| `ad-clicks` | expert | 100% | 100% | 100% | 15% | 68% | 100% | wave 2, $15 short |
| `message-archive` | expert | 100% | 100% | 100% | 100% | 100% | 100% | – |
| `monolith-split` | expert | 100% | 100% | 100% | 38% | 100% | 100% | wave 3, $20 short |
| `global-launch` | expert | 0% | 100% | 100% | 20% | 90% | 100% | wave 6, $5 short |

| Tier | Levels | Careful: no card | First card | Useful card | Wasteful: no card | First card | Useful card |
| --- | --- | --- | --- | --- | --- | --- | --- |
| easy | 5 | 80% | 100% | 100% | 62% | 90% | 98% |
| medium | 7 | 100% | 96% | 100% | 73% | 89% | 99% |
| hard | 7 | 86% | 100% | 100% | 70% | 95% | 100% |
| expert | 7 | 86% | 100% | 100% | 44% | 84% | 100% |
| **all** | 26 | 88% | 99% | 100% | 62% | 89% | 99% |

How to read it:

- **Easy is not the easiest tier.** `url-shortener` and `office-portal` pull it down. The other three easy levels are at 92% for the wasteful player without cards.
- **Medium and hard are about equal** for these players (73% and 70% without cards). Only expert is clearly harder: 44% without cards, 84% with the first card.
- **A card can also lead to a loss.** In `chat` the careful player wins every game without cards and 73% with the first card. After a card for servers (*Donated server*, *Application profiling*) more servers become the cheapest answer to wave 2. Wave 3 needs the WebSocket gateways anyway, and then $10 are missing in wave 4 **[own run]**. The card does not make the board worse. It makes a bad plan look cheap.

### Too easy or too hard for the tier

| Level | Tier | Why | What would help |
| --- | --- | --- | --- |
| `office-portal` | easy, plays **harder**, also with cards | Wave 2 needs a balancer, a second server and Redis at once. After a first purchase that is $10 to $20 too dear, that money is missing. The first card gives only 63%, the lowest value of the easy tier. | $20 more start money: 33% → 100% without a card, 63% → 100% with the first card |
| `chat` | medium, plays **harder**, also with cards | 25% without a card, 63% with the first card: the lowest values of the medium tier. | $20 more: 25% → 48% and 63% → 80%. The loss after a server card disappears (73% → 100%). |
| `url-shortener` | easy, hard **only without cards** | Without a card both programs lose every game: MySQL is the cheapest database for wave 1, fails in wave 4, and then $30 are missing for Cassandra. With the first card the careful player wins 100% and the wasteful one 90%, the average of the tier. | Nothing. Every player gets a card after each wave. |
| `file-sync` | hard, hard **only without cards** | Without a card the careful player always loses wave 4, $15 short. With the first card this player wins 100%, the wasteful one 83%. | Nothing |
| `supply-chain` | expert, plays **harder** with the first card | The wasteful player wins 57% with the first card, the lowest value of all levels. The first place of an offer always goes to a level card. Here there are five, so this player never takes *Angel investment* and mostly misses $5 in wave 5 **[own run]**. | It may stay: it is an expert level, *Angel investment* is in every offer, and with a useful card the rate is 100%. |
| `ad-clicks` | expert, plays **harder** | 15% without a card and 68% with the first card. Most games end in wave 2, $15 short. | It may stay: it is an expert level. $20 more: 15% → 98% |
| `web-crawler` | hard, plays **easier** | 100% in every column, also with purchases up to $30 too dear. | $10 less changes nothing. Call it medium, or raise the load. |
| `message-archive` | expert, plays **easier** | 100% in every column. With purchases up to $30 too dear still 58%. | $10 less changes nothing. Call it hard, or raise the load. |
| `flash-sale` | hard, plays **easier** | 98% without a card, 70% with purchases up to $30 too dear. | Small difference, it may stay. |

- The rates and the missing money are **[levels]**. The values for more or less start money and for $30 are **[own run]**, 40 games each. With each of these start amounts the reference run still wins with eight of eight seeds.
- `global-launch` loses the last wave without a card, but only by $5 for the careful player. For the last level of the game that fits.
- `news-feed`, `nearby` and `weather-api` are won in every game, too. In the easy and medium tier that is fine.
- **These are proposals.** I changed no level. The owner has been asked about the $20 for `office-portal` and `chat` and has not answered yet. The limit of ★★ would stay as it is, because it counts the money spent and not the money left.

## The 26 levels in numbers

Source: **[levels]**. "+2%" is the worst load variation. "Left" and "tightest moment" belong to the reference run. The cheapest plan comes from a complete search over all purchases, with one limit: no further copy of a part that would stay below 35% load.

| Level | Tier | Reference run / money | Left | Tightest moment | Fullest part, 0 → +2% | Latency / limit, 0 → +2% | Limit for ★★ | Cheapest plan | With selling: reference / cheapest |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `weather-api` | easy | $130 of $290 | 55% | $35 | 74% → 75% | 33% → 34% | $130 | $130 | $130 / $130 |
| `pastebin` | easy | $215 of $300 | 28% | $0 | 81% → 83% | 42% → 44% | $215 | $205 | $215 / $205 |
| `office-portal` | easy | $270 of $310 | 13% | $0 | 84% → 86% | 68% → 74% | $270 | $260 | $253 / $248 |
| `url-shortener` | easy | $280 of $320 | 13% | $10 | 87% → 88% | 70% → 77% | $280 | $250 | $280 / $250 |
| `public-api` | easy | $270 of $335 | 19% | $0 | 84% → 86% | 41% → 44% | $270 | $225 | $263 / $218 |
| `notification` | medium | $350 of $420 | 17% | $10 | 79% → 80% | 54% → 57% | $350 | $350 | $316 / $316 |
| `photo-meta` | medium | $400 of $475 | 16% | $5 | 83% → 84% | 62% → 68% | $400 | $355 | $376 / $331 |
| `news-feed` | medium | $310 of $380 | 18% | $15 | 93% → 94% | 70% → 80% | $310 | $310 | $310 / $310 |
| `ticketing` | medium | $285 of $345 | 17% | $5 | 85% → 85% | 66% → 70% | $285 | $255 | $263 / $248 |
| `chat` | medium | $345 of $400 | 14% | $10 | 83% → 85% | 51% → 54% | $345 | $320 | $318 / $305 |
| `nearby` | medium | $265 of $330 | 20% | $10 | 84% → 85% | 49% → 51% | $265 | $245 | $265 / $245 |
| `telemetry` | medium | $155 of $200 | 22% | $25 | 84% → 85% | 25% → 26% | $155 | $155 | $155 / $155 |
| `leaderboard` | hard | $370 of $415 | 11% | $15 | 83% → 85% | 80% → 84% | $370 | $355 | $355 / $340 |
| `autocomplete` | hard | $345 of $405 | 15% | $5 | 76% → 77% | 85% → 89% | $345 | $330 | $318 / $303 |
| `video` | hard | $417 of $450 | 7% | $10 | 86% → 87% | 43% → 47% | $420 | $387 | $410 / $387 |
| `file-sync` | hard | $330 of $365 | 10% | $10 | 87% → 87% | 71% → 77% | $330 | $330 | $318 / $318 |
| `web-crawler` | hard | $290 of $315 | 8% | $10 | 88% → 90% | 58% → 61% | $290 | $290 | $290 / $290 |
| `flash-sale` | hard | $330 of $355 | 7% | $5 | 84% → 85% | 54% → 56% | $330 | $305 | $320 / $295 |
| `release-day` | hard | $130 of $155 | 16% | $10 | 82% → 84% | 50% → 53% | $130 | $130 | $118 / $118 |
| `supply-chain` | expert | $265 of $300 | 12% | $20 | 80% → 81% | 90% → 91% | $265 | $265 | $265 / $265 |
| `ledger` | expert | $350 of $380 | 8% | $10 | 84% → 85% | 72% → 77% | $350 | $350 | $296 / $296 |
| `order-events` | expert | $350 of $395 | 11% | $10 | 84% → 85% | 85% → 90% | $350 | $335 | $338 / $323 |
| `ad-clicks` | expert | $300 of $325 | 8% | $5 | 88% → 90% | 27% → 27% | $300 | $300 | $273 / $273 |
| `message-archive` | expert | $445 of $515 | 14% | $10 | 90% → 92% | 88% → 96% | $445 | $415 | $445 / $415 |
| `monolith-split` | expert | $245 of $290 | 16% | $10 | 87% → 88% | 67% → 75% | $245 | $245 | $213 / $213 |
| `global-launch` | expert | $435 of $490 | 11% | $15 | 87% → 89% | 81% → 87% | $435 | $405 | $410 / $380 |

- **No reference run is close to losing.** `message-archive` (96%), `supply-chain` (91%) and `order-events` (90%) use most of the latency limit. They win with every seed, but a small later change of the numbers could break them.
- **The order of purchases matters.** In 20 of 26 levels there is a moment with $10 or less left.
- **`video` costs $387 at least.** An earlier version of this report said $360. That plan had no CDN, which the level now requires, and the CDN sends a bill. The tester's own search finds $387 as well.
- **The limit for ★★ is the price of the reference run.** In 11 levels this is also the cheapest plan. There the star needs the best possible purchase, or a card.
- Of the games they win without a card, the careful player gets ★★ in 74% and the wasteful player in 15% **[levels]**.

## All three stars in one run

It works in all 26 levels. Source: **[levels]**; each plan was played in the real game with eight seeds. "Over" means that the search stopped $60 above the limit.

| Level | Limit for ★★ | Reference run gets ★★★ | Cheapest ★★★ without a card (with selling) | If that is over the limit: one card and the price |
| --- | --- | --- | --- | --- |
| `weather-api` | $130 | yes | $130 ($130) | – |
| `pastebin` | $215 | no | $230 ($208) | Donated server $210, Application profiling $210, Index + query optimization $185, Cache warming $185 |
| `office-portal` | $270 | no | $305 ($293) | Index + query optimization $260, Cache warming $260 |
| `url-shortener` | $280 | no | $250 ($250) | – |
| `public-api` | $270 | yes | $255 ($248) | – |
| `notification` | $350 | no | $350 ($326) | – |
| `photo-meta` | $400 | no | $355 ($331) | – |
| `news-feed` | $310 | no | $335 ($323) | Donated server $305, Application profiling $305, Index + query optimization $305, Cache warming $305, Active users only $310, Feed length 200 $305 |
| `ticketing` | $285 | no | $285 ($278) | – |
| `chat` | $345 | no | $320 ($310) | – |
| `nearby` | $265 | no | $275 ($275) | Donated server $230, Application profiling $245, Split the hot cell $245 |
| `telemetry` | $155 | no | over $215 | Index + query optimization $155, Batch size 500 $155 |
| `leaderboard` | $370 | no | over $430 | Donated server $330, Top 10 in memory $355 |
| `autocomplete` | $345 | no | $345 ($345) | – |
| `video` | $420 | yes | $387 ($387) | – |
| `file-sync` | $330 | no | $330 ($330) | – |
| `web-crawler` | $290 | no | $290 ($290) | – |
| `flash-sale` | $330 | no | $330 ($320) | – |
| `release-day` | $130 | no | $130 ($118) | – |
| `supply-chain` | $265 | no | $285 ($285) | Pinned versions $265, Trusted base image $265, Machines on standby $265 |
| `ledger` | $350 | no | $350 ($306) | – |
| `order-events` | $350 | no | $355 ($343) | Donated server $310 |
| `ad-clicks` | $300 | no | over $360 | two helps: *Checkpoints every second* and $5 from another card or a right answer, $280 **[test]** |
| `message-archive` | $445 | no | $445 ($445) | – |
| `monolith-split` | $245 | no | over $305 | *Index + query optimization* and selling the old system before wave 5, $245 **[test]** |
| `global-launch` | $435 | no | $450 ($410) | Donated server $390, Application profiling $405, Index + query optimization $420, Cache warming $390, Region drill $420 |

- **Without a card: 15 levels.** In `weather-api`, `public-api` and `video` the reference run itself gets all three stars.
- **With one card: nine levels.** In `pastebin`, `order-events` and `global-launch` selling parts that are no longer needed works as well.
- **`supply-chain` with several cards:** a win costs at least $230, and all three stars cost $230, too. I searched all purchases and card picks with the real offers of 40 seeds, and played each result in the real game **[own run]**.
- **With two helps: `ad-clicks` and `monolith-split`.** They are expert levels, so I would leave it.
- **The last ten levels** (`photo-meta`, `ticketing`, `autocomplete`, `video`, `file-sync`, `web-crawler`, `flash-sale`, `release-day`, `supply-chain`, `ledger`): nine need no card. Only `supply-chain` does: $285 without a card, the limit is $265, and one of *Pinned versions*, *Trusted base image* and *Machines on standby* closes the gap.

## Level cards

All 52 cards **[levels]**. The effect is the largest drop on the reference run when the card comes at the first possible moment.

- **Fullest part, one part:** load in percentage points, with the wave.
- **Saves, reference run:** parts and bills of that run which the card makes unnecessary, plus money the card gives.
- **Saves, cheapest plan:** how much cheaper the cheapest plan becomes for a player who knows that the card will come.
- **Taken:** how often the player who looks for a useful card takes it when it is offered.

| Level | Card | Fullest part | One part | Latency | Saves, reference run | Saves, cheapest plan | Taken |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `weather-api` | Stale while refresh | −9 (w5) | −9 (servers w5) | −12 ms (w4) | $25 | $30 | 100% |
| `pastebin` | Compression | 0 | 0 | 0 | $0 | $0 | 10% |
| `office-portal` | Fire drill | 0 | 0 | −30 ms (w2) | $0 | $0 | 41% |
| `office-portal` | Spare parts | −42 (w2) | −42 (servers w2) | −181 ms (w2) | $40 | $30 | 82% |
| `url-shortener` | Reserved key block | 0 | −8 (kgs w5) | −1 ms (w5) | $20 | $20 | 28% |
| `public-api` | Dark launch | −2 (w3) | −5 (postgres w5) | −13 ms (w5) | $0 | $0 | 38% |
| `public-api` | Retry-After header | −28 (w5) | −28 (kong w5) | −29 ms (w5) | $0 | $0 | 56% |
| `notification` | Priority lane | 0 | −27 (worker-mail w5) | 0 | $20 | $20 | 17% |
| `notification` | Prefetch = 1 | 0 | −13 (worker-mail w5) | 0 | $0 | $0 | 21% |
| `photo-meta` | Lazy thumbnails | 0 | −19 (thumbnailer w5) | 0 | $0 | $0 | 24% |
| `photo-meta` | Batch likes | −2 (w2) | −5 (cassandra w5) | −3 ms (w4) | $0 | $0 | 33% |
| `news-feed` | Active users only | −4 (w4) | −32 (fanout w5) | 0 | $0 | $0 | 32% |
| `news-feed` | Feed length 200 | −9 (w5) | −9 (postgres w5) | −85 ms (w5) | $0 | $30 | 34% |
| `ticketing` | Verified fan list | −3 (w2) | −3 (postgres w2) | −11 ms (w2) | $0 | $0 | 10% |
| `ticketing` | Seat map snapshot | −10 (w5) | −10 (postgres w5) | −52 ms (w5) | $0 | $0 | 27% |
| `chat` | Reconnect with jitter | 0 | −21 (ws-gateway w5) | −4 ms (w5) | $40 | $40 | 46% |
| `chat` | Typing indicators off | 0 | −5 (cassandra w5) | −10 ms (w4) | $0 | $0 | 45% |
| `nearby` | Split the hot cell | −20 (w5) | −42 (geo-index w5) | −13 ms (w5) | $0 | $0 | 25% |
| `nearby` | Update only when moving | −7 (w5) | −7 (geo-index w5) | −6 ms (w5) | $0 | $0 | 41% |
| `telemetry` | Drop unused labels | 0 | −17 (influxdb w3) | −14 ms (w3) | $0 | $0 | 5% |
| `telemetry` | Batch size 500 | −11 (w4) | −11 (influxdb w4) | −28 ms (w4) | $0 | $0 | 6% |
| `leaderboard` | Top 10 in memory | 0 | −13 (zset w5) | −2 ms (w4) | $35 | $20 | 34% |
| `leaderboard` | Season archive | −10 (w3) | −10 (postgres w3) | −27 ms (w3) | $0 | $0 | 25% |
| `autocomplete` | Wait 50 ms between letters | −23 (w2) | −23 (mongodb w2) | −37 ms (w2) | $30 | $30 | 45% |
| `autocomplete` | Longer TTL on the edge | −22 (w3) | −22 (servers w3) | −46 ms (w5) | $30 | $45 | 64% |
| `video` | Encode on demand | 0 | −21 (encoder w3) | 0 | $0 | $0 | 100% |
| `video` | Off-peak fill | 0 | −10 (stream-origin w5) | −2 ms (w4) | $2 | $2 | 24% |
| `file-sync` | Deduplicate across users | 0 | −20 (block-server w4) | −10 ms (w4) | $35 | $35 | 38% |
| `file-sync` | Cold storage for old versions | 0 | 0 | 0 | $20 | $20 | 27% |
| `web-crawler` | Crawl by importance | −18 (w3) | −18 (parser w3) | −150 ms (w2) | $20 | $20 | 0% |
| `web-crawler` | Contact page | −12 (w2) | −12 (fetcher w2) | −174 ms (w2) | $20 | $20 | 0% |
| `flash-sale` | Virtual queue for the sale | −17 (w5) | −17 (order-worker w5) | −86 ms (w5) | $50 | $25 | 35% |
| `flash-sale` | Rehearsal | −11 (w4) | −11 (servers w4) | −35 ms (w4) | $0 | $5 | 47% |
| `release-day` | Smaller releases | 0 | 0 | 0 | $20 | $20 | 20% |
| `release-day` | Error budget | 0 | 0 | 0 | $20 | $20 | 34% |
| `supply-chain` | Pinned versions | −6 (w6) | −21 (sca w6) | −26 ms (w6) | $20 | $20 | 0% |
| `supply-chain` | Trusted base image | −6 (w2) | −32 (image-scan w5) | −25 ms (w5) | $20 | $20 | 0% |
| `supply-chain` | Scan before you send | −4 (w5) | −20 (secret-scan w5) | −11 ms (w5) | $15 | $15 | 0% |
| `supply-chain` | Security rules only | 0 | −8 (sast w6) | −14 ms (w6) | $15 | $15 | 43% |
| `supply-chain` | Machines on standby | 0 | 0 | −51 ms (w6) | $20 | $20 | 22% |
| `ledger` | Second pair of eyes | −5 (w5) | −9 (servers w5) | −49 ms (w5) | $0 | $45 | 35% |
| `ledger` | Provider discount | 0 | 0 | 0 | $20 | $20 | 27% |
| `order-events` | Schema registry | 0 | 0 | 0 | $20 | $20 | 29% |
| `order-events` | Compacted topic | 0 | −14 (order-worker w5) | 0 | $0 | $0 | 28% |
| `ad-clicks` | Checkpoints every second | 0 | −25 (aggregator w5) | 0 | $40 | $40 | 31% |
| `ad-clicks` | Split the hot ad | 0 | 0 | 0 | $20 | $20 | 0% |
| `message-archive` | Hinted handoff | 0 | 0 | 0 | $20 | $20 | 10% |
| `message-archive` | Repair at night | 0 | 0 | 0 | $20 | $20 | 11% |
| `monolith-split` | Shadow reads | 0 | 0 | 0 | $20 | $20 | 52% |
| `monolith-split` | Two teams, two backlogs | −23 (w4) | −29 (servers w6) | −145 ms (w6) | $35 | $35 | 100% |
| `global-launch` | Region drill | 0 | 0 | −30 ms (w6) | $0 | $0 | 27% |
| `global-launch` | Follow the sun | 0 | −18 (postgres w4) | −9 ms (w4) | $0 | $0 | 23% |

32 cards save money. 20 only lower load or latency. None is stronger than *Angel investment* ($50), and only *Virtual queue for the sale* reaches it.

**Weak cards.** They save no money, take less than 5 points off the fullest part and less than 10 ms off the latency:

| Card | Level | What it still does |
| --- | --- | --- |
| Compression | `pastebin` | Helps only while the text is in the database. The level teaches MinIO, and then nothing is left. The text says so. |
| Prefetch = 1 | `notification` | −13 points on the mail workers |
| Lazy thumbnails | `photo-meta` | −19 points on the thumbnail worker |
| Batch likes | `photo-meta` | −5 points on Cassandra. The weakest card after *Compression*. |
| Active users only | `news-feed` | −32 points on the fan-out worker, and it brings ★★★ within the limit |
| Encode on demand | `video` | −21 points on the encoders |
| Compacted topic | `order-events` | −14 points on the order workers |
| Follow the sun | `global-launch` | −18 points on PostgreSQL in wave 4 |

- Three of them are in the last ten levels: *Lazy thumbnails*, *Batch likes* and *Encode on demand*. *Off-peak fill* (`video`) saves only $2, so it is nearly as weak.
- None is empty. Each still gives reserve in one part, except *Compression* once MinIO is there.
- **Proposal, optional:** give *Compression* and *Batch likes* +$20, as the owner decided for cards without any effect.
- In `web-crawler` the useful card is always *Angel investment*, and the two level cards are never taken: their $20 cannot beat $50. In `supply-chain` it is taken in 88% of the offers. *Security rules only* and *Machines on standby* are taken now and then, the other three level cards never. None of the five is weak: each saves $15 or $20.

### General cards

What the card saves in the cheapest plan when it comes after wave 1, and how often it is taken when offered **[levels]**. "Not offered" means that the card has no effect in this level, or that the level has its own version.

| Level | Angel investment | Donated server | Application profiling | Index + query optimization | Cache warming |
| --- | --- | --- | --- | --- | --- |
| `weather-api` | $50 · 63% | $20 · 44% | $15 · 13% | $25 · 7% | $15 · 37% |
| `pastebin` | $50 · 91% | $20 · 42% | $20 · 43% | $20 · 16% | $20 · 25% |
| `office-portal` | $50 · 73% | not offered | $30 · 18% | $0 · 1% | $0 · 8% |
| `url-shortener` | $50 · 63% | $45 · 47% | $15 · 8% | $25 · 23% | $0 · 22% |
| `public-api` | $50 · 47% | $45 · 54% | $0 · 24% | $0 · 0% | not offered |
| `notification` | $50 · 53% | $30 · 60% | $30 · 43% | $0 · 19% | $0 · 0% |
| `photo-meta` | $50 · 77% | $30 · 54% | $30 · 23% | $0 · 3% | $0 · 4% |
| `news-feed` | $50 · 59% | $30 · 64% | $30 · 28% | $30 · 0% | $30 · 1% |
| `ticketing` | $50 · 67% | $30 · 48% | $0 · 34% | $20 · 30% | $0 · 31% |
| `chat` | $50 · 79% | $0 · 9% | $0 · 5% | $25 · 27% | $0 · 35% |
| `nearby` | $50 · 85% | $45 · 31% | $30 · 12% | $5 · 18% | $0 · 0% |
| `telemetry` | $50 · 94% | not offered | not offered | $0 · 0% | not offered |
| `leaderboard` | $50 · 58% | $60 · 55% | $0 · 35% | $0 · 2% | $0 · 0% |
| `autocomplete` | $50 · 55% | $30 · 49% | $30 · 11% | $0 · 1% | $0 · 29% |
| `video` | $50 · 42% | $45 · 54% | $15 · 1% | $0 · 19% | $0 · 17% |
| `file-sync` | $50 · 61% | $30 · 43% | $0 · 0% | $20 · 34% | $0 · 49% |
| `web-crawler` | $50 · 100% | not offered | not offered | $0 · 0% | not offered |
| `flash-sale` | $50 · 37% | $30 · 63% | $5 · 28% | $25 · 3% | not offered |
| `release-day` | $50 · 56% | $30 · 57% | $30 · 42% | $0 · 18% | $0 · 11% |
| `supply-chain` | $50 · 88% | not offered | not offered | not offered | not offered |
| `ledger` | $50 · 99% | not offered | $45 · 1% | $45 · 0% | not offered |
| `order-events` | $50 · 76% | $45 · 38% | $0 · 32% | $0 · 4% | $0 · 0% |
| `ad-clicks` | $50 · 89% | not offered | not offered | $0 · 0% | not offered |
| `message-archive` | $50 · 55% | $45 · 47% | $15 · 48% | $15 · 29% | not offered |
| `monolith-split` | $50 · 78% | not offered | $0 · 4% | $0 · 4% | $0 · 9% |
| `global-launch` | $50 · 58% | $45 · 50% | $15 · 24% | $0 · 12% | $15 · 27% |

- *Angel investment* saves $50 everywhere and is taken most often. The owner decided that it stays at $50.
- *Donated server* saves money in 18 of the 19 levels that offer it, *Application profiling* in 15 of 22, *Index + query optimization* in 11 of 25, *Cache warming* in 4 of 18.

## Dials

Source: **[levels]**. A dial is good when a wrong setting costs something. "Rule" means that a rule of the wave fails.

| Level | Wrong setting | Reference run with it | Cheapest plan: right → wrong setting |
| --- | --- | --- | --- |
| `weather-api` | 10 seconds | w3 104% 701 ms, w4 148% 704 ms, w5 157% 696 ms | $130 → $155 |
| `weather-api` | 1 hour | w3 rule, w4 rule, w5 rule | $130 → $155 |
| `public-api` | Fail closed | w4 rule | $225 → $225 |
| `public-api` | Local counters | w5 101% 1186 ms | $225 → no plan wins |
| `photo-meta` | 1 day | w4 101% 158 ms, w5 113% 154 ms | $355 → $380 |
| `photo-meta` | No limit | w1 rule, w2 rule, w3 rule, w4 rule, w5 rule | $355 → $400 |
| `news-feed` | Push to everyone | w4 605% 178 ms, w5 640% 193 ms | $310 → no plan wins |
| `news-feed` | Pull when opened | w2 235% 476 ms, w3 326% 742 ms, w4 451% 522 ms, w5 754% 489 ms | $310 → no plan wins |
| `ticketing` | None: check, then write | w3 rule, w5 rule | $255 → no plan wins |
| `ticketing` | Optimistic lock (version number) | w5 184% 681 ms | $255 → no plan wins |
| `nearby` | City district | w3 149% 930 ms, w4 106% 450 ms, w5 122% 461 ms | $245 → $310 |
| `nearby` | One building | w5 261% 239 ms | $245 → $305 |
| `leaderboard` | One set, no split | w5 105% 269 ms | $355 → no plan wins |
| `leaderboard` | By user hash | w5 116% 269 ms | $355 → $390 |
| `video` | Everything | still wins | $387 → $415 |
| `video` | Nothing | w3 rule, w5 rule | $387 → no plan wins |
| `file-sync` | The whole file | w2 116% 289 ms, w3 217% 308 ms, w4 243% 338 ms, w5 157% 383 ms | $330 → no plan wins |
| `file-sync` | Changed blocks (64 KB) | w2 183% 826 ms, w3 332% 740 ms, w4 356% 624 ms, w5 450% 574 ms | $330 → no plan wins |
| `flash-sale` | Off | w2 110% 1368 ms, w4 105% 1101 ms, w5 98% 1166 ms | $305 → $325 |
| `flash-sale` | By CPU load | w5 rule | $305 → $325 |
| `release-day` | 1% for 1 minute | w4 rule | $130 → no plan wins |
| `release-day` | 50% for 1 minute | w1 rule, w4 rule | $130 → no plan wins |
| `supply-chain` | Report only | w1 rule, w2 rule, w3 rule, w4 rule, w5 rule, w6 rule | $265 → no plan wins |
| `supply-chain` | Block everything | w4 100% 1177 ms, w5 84% 547 ms, w6 87% 632 ms | $265 → no plan wins |
| `ledger` | Do nothing | w2 rule | $350 → no plan wins |
| `ledger` | Retry with a new key | w2 rule | $350 → no plan wins |
| `ad-clicks` | 0 seconds | w3 rule | $300 → no plan wins |
| `ad-clicks` | 5 minutes | w2 rule, w3 rule, w4 rule, w5 rule | $300 → no plan wins |
| `message-archive` | Write 1, read 1 | w5 rule | $415 → no plan wins |
| `message-archive` | Write 3, read 1 | w3 rule, w5 rule | $415 → no plan wins |
| `monolith-split` | The checkout | w2 rule | $245 → no plan wins |
| `monolith-split` | Everything at once | w2 rule, w3 rule, w4 rule, w5 rule, w6 rule | $245 → no plan wins |

- **All 32 wrong settings cost something.** With 21 of them no plan wins without a card.
- **`supply-chain`, "Block everything":** with cards it can be won, but not within the limit of the second star: the three cards added later do nothing with this setting **[test]**.
- **`video`, "Everything"** still wins, but the bill grows and the third star is lost. That is the lesson.
- **`public-api`, "Fail closed"** loses wave 4 of the reference run. The cheapest plan stays at $225: it buys Redis only after the outage, so there are no counters to lose **[own run]**.

## Traps

Source: **[levels]**. The cheapest plan that contains the trap, next to the cheapest plan of the level. "Over" means that the search stopped $60 above the limit for ★★.

| Level | Trap | Cheapest plan with it | Without it |
| --- | --- | --- | --- |
| `weather-api` | replica | $150 | $130 |
| `pastebin` | replica | $230 | $205 |
| `office-portal` | replica | $305 | $260 |
| `office-portal` | cdn | $310 | $260 |
| `url-shortener` | java | $295 | $250 |
| `url-shortener` | replica | $295 | $250 |
| `public-api` | cdn | $275 | $225 |
| `public-api` | java | $240 | $225 |
| `notification` | kafka | $385 | $350 |
| `notification` | java | $380 | $350 |
| `photo-meta` | java | $385 | $355 |
| `photo-meta` | replica | $400 | $355 |
| `news-feed` | cdn | $360 | $310 |
| `news-feed` | replica | $325 | $310 |
| `ticketing` | cassandra | over $345 | $255 |
| `ticketing` | cdn | $305 | $255 |
| `chat` | haproxy | $335 | $320 |
| `chat` | rabbitmq | $345 | $320 |
| `nearby` | replica | $265 | $245 |
| `nearby` | elasticsearch | $295 | $245 |
| `telemetry` | redis | $180 | $155 |
| `telemetry` | postgres | over $215 | $155 |
| `leaderboard` | cassandra | $385 | $355 |
| `leaderboard` | replica | $400 | $355 |
| `autocomplete` | postgres | $390 | $330 |
| `autocomplete` | elasticsearch | $380 | $330 |
| `video` | java | $402 | $387 |
| `video` | kafka | $422 | $387 |
| `file-sync` | cassandra | over $390 | $330 |
| `file-sync` | cdn | over $390 | $330 |
| `web-crawler` | redis | $315 | $290 |
| `web-crawler` | nginx | $300 | $290 |
| `web-crawler` | cassandra | over $350 | $290 |
| `flash-sale` | replica | $325 | $305 |
| `flash-sale` | java | $320 | $305 |
| `release-day` | java | over $190 | $130 |
| `release-day` | green-env | over $190 | $130 |
| `supply-chain` | green-env | over $325 | $265 |
| `supply-chain` | feature-flags | $280 | $265 |
| `ledger` | cassandra | over $410 | $350 |
| `ledger` | redis | $375 | $350 |
| `ledger` | java | $365 | $350 |
| `order-events` | rabbitmq | $360 | $335 |
| `order-events` | cassandra | over $410 | $335 |
| `ad-clicks` | redis | $325 | $300 |
| `ad-clicks` | postgres | over $360 | $300 |
| `message-archive` | mongodb | over $505 | $415 |
| `message-archive` | redis | $440 | $415 |
| `message-archive` | cassandra | over $505 | $415 |
| `monolith-split` | java | over $305 | $245 |
| `monolith-split` | rollouts | $270 | $245 |
| `global-launch` | java | $420 | $405 |
| `global-launch` | standby | $450 | $405 |

- **All 53 traps make the level at least $10 dearer.** For 14 of them no plan was found within the search.
- The mildest cost $10 to $15 more: Nginx in `web-crawler`, HAProxy in `chat`, the replica in `news-feed`, feature flags in `supply-chain`, and Java in `public-api`, `video`, `flash-sale`, `ledger` and `global-launch`. A player can win with them and still loses money, which is right for a trap.

## What is still open

Nothing that breaks a level. No test is marked `it.fails` any more.

| Finding | State |
| --- | --- |
| B1, B2, B5, B6, B7 | Closed **[test]** |
| B3: four reference runs lose | Closed. All 26 win with −2%, 0 and +2% load **[test]** |
| B4: a losing build wins | Closed. No losing build of any level wins **[test]** |
| B8: small mistakes in level files | Closed **[read]** |
| P1: cards that change nothing | Closed for all levels: each of the 52 cards changes something **[test]**. Eight are [weak](#level-cards) |
| P4: limit of the second star | Closed for all levels **[test]** |
| P6: levels without their lesson | Closed: `video` needs the CDN, `flash-sale` needs RabbitMQ and the order worker **[read]** |
| P7: dial settings without a price | Closed **[levels]** |
| **New:** levels that do not fit their tier | Open. The owner has been asked about $20 more for `office-portal` and `chat`: [the list](#too-easy-or-too-hard-for-the-tier) |

The stand-in levels and their file of numbers are gone. All tests run on the real levels.

## Bugs

All eight are closed. The text describes the state before.

### B1. A green forecast can lose (closed)

The forecast used the exact load, and the real wave is up to 2% higher. A player who bought exactly up to the edge lost 83 of 312 games with a green forecast **[old]**. Now it is green only if the build wins with every variation. Otherwise the game shows a third state, "close".

### B2. Every game is the same game (closed)

Each game started with seed 1, so the cards and the variation never changed. Now each start has a new seed.

### B3. Four reference runs of the new levels lose (closed)

| Level | Wave | Result in the first design | Repair |
| --- | --- | --- | --- |
| `photo-meta` | 4 | lost with 8 of 8 seeds | buy the Node.js server of wave 5 in wave 4 |
| `autocomplete` | 4 | lost with 8 of 8 | 2 × Node.js instead of Go |
| `pastebin` | 2 | lost with 3 of 8 | buy Redis in wave 1 |
| `release-day` | 3 | lost with 3 of 8 | buy the extra server earlier |

The levels are written with repaired runs. The test now covers all 26 levels, not only these four.

### B4. One build that should lose can win (closed)

`video`, "No CDN at all", survived with three of eight seeds. Now the popular lectures must come from the CDN in waves 3 and 5.

### B5. A free server can make the farm slower (closed)

The balancer gives each server the same share, so the weakest server decides. The free server now has the type of the strongest server the player has bought. It no longer makes a wave worse **[test]**.

### B6. The CDN reduces writes in two level models (closed)

`weather-api` and `global-launch` calculated writes behind the CDN. A CDN answers reads only. A test covers all levels.

### B7. Texts and numbers that do not match (closed)

Eight texts showed another number than the engine used, for example the share of reads, the writes behind Kafka and the delay of the region event. All are corrected.

### B8. Small mistakes in the new level files (closed)

- `photo-meta`: a losing build contained Nginx, which the level does not sell. Now it is HAProxy.
- `news-feed`: the text of the dial said +20% reads, the model used 1.1. Now it uses 1.2.

## Balance proposals

- **P1. 14 level cards change nothing (accepted, done).** Each has an effect now, or gives $20 and says so.
- **P2. Funding $50 → $30 (declined).** It stays at $50. For a player who plans ahead it was the best or equal best card in 99% of the offers, at $30 in about 75 to 95% **[old]**.
- **P3. "Açık tutulan bağlantılar" leaves the offer (accepted, done).** It was worth less than $1 in 94% of the offers **[old]**.
- **P4. Second star at the cost of the reference run (accepted, done).** Rounded up to the next $5.
- **P5. Question reward $10 → $20 (declined).** It stays at $10.
- **P6. Two levels can be won without their lesson (done).** `video` and `flash-sale` have pass rules now.
- **P7. A wrong dial setting without a price (accepted, done).** `public-api`, `weather-api` and `release-day`.
- **P8. `global-launch`: a penalty for Java (declined).** Not needed: a plan with Java costs at least $420, the cheapest plan $405 **[levels]**.

## Checked and fine

- More load never lowers latency or load, on 200,000 boards **[engine]** and in the 26 levels **[test]**.
- Selling and buying again never earns money: full price in the same wave, half price later, nothing for free parts **[test]**.
- A card never turns a win into a loss on a fixed board **[test]**. It can still lead to a worse plan, see `chat` above.
- Each offer has three different cards that the player can use **[test]**.
- A player who takes useful cards and looks only at the next wave finishes every level **[test]**.
- In the new levels a second kind of database makes things worse when it is connected, because each one carries the full load. This is written in `levels/types.ts` **[read]**, and it is realistic for double writes.

## Not checked

- **Real players.** All win rates come from programs. They buy more precisely than people do, so read the rates as a comparison between levels and not as a prediction.
- The interface in a browser, and the `live` mode (Docker).
- The proposals for start money in combination with each other, and what more money does to the star rates.

## Decisions of the owner

Decided on 27 December 2026 (`TEAM.md`, "Balance decisions of the owner").

| Proposal | My recommendation | Owner | State |
| --- | --- | --- | --- |
| B1 to B8: bugs | Do it | – | Done in all levels |
| P1: +$20 on the empty level cards | Do it | **Accepted** | Done in all levels |
| P2: funding $50 → $30 | Optional | **Declined** | Stays $50 |
| P3: take "Açık tutulan bağlantılar" out of the offer | Do it | **Accepted** | Done |
| P4: second star at the cost of the reference run | Do it | **Accepted** | Done in all levels |
| P5: question reward $10 → $20 | Optional | **Declined** | Stays $10 |
| P6: pass rules in `video` and `flash-sale` | Do it | – | Done by the level authors |
| P7: dial settings without a price | Do it | **Accepted** | Done |
| P8: penalty for Java in `global-launch` | Optional | **Declined** | – |
| **New:** $20 more start money in `office-portal` and `chat` | Do it | open: asked, no answer yet | – |
| **New:** `web-crawler` to medium, `message-archive` to hard | Optional | open | – |
| **New:** +$20 on *Compression* and *Batch likes* | Optional | open | – |

## History: the 13 levels of the first version

Everything below is **[old]**, also where another mark stands. These levels are replaced; only `blog` still uses the first model. The numbers explain why the owner's decisions were made. To print them again, check out `f02c8b3`.

Four programs played these levels. The **planner** knows all waves. The **saver** is like the planner, but buys so that the level costs least in total. **Careful** looks only at the next wave and keeps 2% reserve; **trusting** believes the forecast exactly. The **ordinary** player follows the simple repair rules of `tests/autoplay.ts`. This player won 93% of 390 games with sensible picks, 58% with the first card and 15% without cards.

### The cards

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

#### Both views side by side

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

### The levels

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

### Prices of the tools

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

### After B5 and P3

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
