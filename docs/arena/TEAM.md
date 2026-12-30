# Building the arena: who writes what

The designs in [`levels/`](levels/) are turned into playable levels by several agents at the same time. This page keeps them out of each other's way. A manager splits the work, a tester scores it, the manager merges it.

## Branches

- **Integration branch:** `claude/mimari-arena-level-design-de641f`. Only the manager writes to it. Nobody touches `main`.
- **Work branches:** `arena/<package>`, one per package, started from the integration branch.
- Commit small steps and push after each one: `git push -u origin arena/<package>`. Commit messages are in Turkish, like the rest of the history.
- Never rewrite pushed commits. If the integration branch moved, merge it into your branch: `git fetch origin && git merge origin/claude/mimari-arena-level-design-de641f`.

## Who owns which file

Change only files you own. If you need something in another file, do not edit it: write it in your report under **Requests**.

| Package | Files |
|---|---|
| `engine` | `src/lib/game/{simulation,board,run,cards,hex}.ts`, `src/lib/game/live/**`, `src/lib/game/levels/{types,index,stars}.ts` and new engine files next to them, `src/lib/game/tools/numbers.ts`, `src/i18n/en/arena-engine.json`, the shared tests in `tests/*.ts`, `tests/arena/{kit,design}.ts`, `tests/arena/proof.test.ts` |
| `tools` | `src/lib/game/components.ts`, `src/lib/game/events.ts`, `src/lib/game/tools/{texts,events}.ts`, `src/i18n/en/arena-tools.json`, `src/components/game/{shared.ts,isoModels.ts,IsoIcon.tsx,HoverCard.tsx,Catalog.tsx}`, `tests/arena/tools.test.ts` |
| `ui` | the other files in `src/components/game/`, `src/i18n/en/{arena-ui,narrator}.json`, and the pilot level `weather-api` |
| `math` | `docs/arena/balance-report.md`, `scripts/balance.ts`, `tests/balance.test.ts` |
| `fixes` | after the review of `engine` and `ui`: their files, for the bugs B1, B2, B6 and B7 of the balance report |
| level packages | for each level `<id>`: `src/lib/game/levels/<id>.ts`, `src/lib/game/levels/data/<id>.ts`, `src/i18n/en/levels/<id>.json`, `tests/arena/<id>.test.ts`, the level's file in `docs/arena/levels/` |

`src/i18n/en/game.json` and `story.json` belong to the levels that already exist. The same Turkish text must have the same English text in every file. If a short text needs another translation, add a context: `Akış##panel`.

## The contract

[`src/lib/game/levels/types.ts`](../../src/lib/game/levels/types.ts) describes a level. The numbers, formulas and rules in `levels/data/` were generated from the designs, so they already match. `level` stays `null` until a level is ready; then it appears in the game by itself.

| Where | What it gives |
|---|---|
| `scenario.level` | the `LevelDef` of the running level, `undefined` in the old levels |
| `run.dial`, action `{ type: "dial", option }` | the chosen setting |
| `result.broken` | indexes of the pass rules that failed, also in the forecast |
| `cardOf(id, level)` | the text of a general card or a level card |
| `starsOf(run)` | the three stars, `null` in the old levels |

## Working rules

- Dependencies: `cp -Rc <main worktree>/node_modules .` makes a copy that takes no disk space. Do not run `npm install`.
- The disk is nearly full and the machine has 8 cores. While you work, run only the tests of your files. Run the whole suite once before you ask for a review. Only the tester runs `next build`.
- Start your own dev server on your own port and stop it when you are done. Port 3000 belongs to the user.
- Turkish is the source language. Write it the way a person speaks: short sentences, no word-for-word translation of the English design.
- Costs and capacities are game values. Do not call them benchmarks.

## Round 2: the level packages

Starts when `engine`, `tools` and `ui` are merged. `weather-api` is the example to follow.

| Package | Levels |
|---|---|
| `levels-basics` | pastebin, office-portal, url-shortener, public-api, global-launch |
| `levels-messages` | notification, news-feed, chat, nearby, order-events |
| `levels-media` | photo-meta, video, file-sync, web-crawler, autocomplete |
| `levels-money` | ticketing, flash-sale, ledger, release-day, supply-chain |
| `levels-data` | telemetry, leaderboard, ad-clicks, message-archive, monolith-split |

- One commit and one push per level, so that finished levels can be reviewed while the next one is written.
- The test of a level is `checkLevel(level)` from `tests/arena/kit.ts` plus the cases that only this level has.
- Correct the design file and the data before you write the level: the two must say the same. All 26 levels are written, and every fault that the balance report found in the first designs (B1 to B8) is closed.
- The diagram of a level must be playable. The general connection rules refuse some of its links; open them with `wires` in the level file: Kong to Redis (public-api), Envoy to Kafka (nearby), client and CDN to MinIO and MinIO to RabbitMQ (photo-meta), client and CDN to stream-origin (video), client to block-server (file-sync), HAProxy to waiting room (ticketing), seen-set to frontier (web-crawler), stock-counter to RabbitMQ (flash-sale).
- Say with `worksWith` in the level file which parts work only next to a certain other part, for example the workers and the dead-letter queue on RabbitMQ, keepalived on HAProxy, and the order of the release gates. Without it a level can be won with parts that do nothing.
- Say with `feeds` in the level file which parts work only when they pass their work on to a certain part, for example `{ rabbitmq: ["worker-push", "worker-mail"] }` or a collector that must write to Kafka or to the database. A queue that feeds nothing stops the wave; any other part stands idle. Both messages name the missing link.
- Parts that share one job (servers, load balancers, workers, services, gates) need the same links: if one of three gateways writes to NATS, the other two must, too. A missing link stops the wave, and the message names it. Two queues may still have different workers, because each may have its own job. The rule does not cover links from servers to a cache; there the hit rate already follows the share of linked servers.
- When an event breaks a part and a stand-in takes over, mark it with `struck` in the wave, so that the board shows it.
- After changing a number in a level, run `npx tsx scripts/balance.ts levels` (about 90 seconds) and update the row of the level in `balance-report.md`.

### How to write a level

1. Read the design file, `levels/weather-api.ts` with its English file and its test (the example), `types.ts` and the head of `tests/arena/kit.ts`.
2. Correct the design first where the list above names a fault. If the design changes, change `data/<id>.ts` in the same way: `checkLevel` compares the two.
3. Write `levels/<id>.ts` in Turkish. Translate the meaning, not the words. The Architect speaks in short, dry sentences with a little humour, as in `weather-api`. One idea per line, at most 190 characters, no dashes as punctuation, no text that recommends a tool the level does not sell.
4. Every wrong answer gets a reply that says why it is wrong, without mocking the player.
5. The peak rate in a text is rounded like the wave bar does it (`wholeRate`, .5 goes up). The designs of autocomplete, chat, global-launch, url-shortener and video round .5 down: correct them.
6. Add the sources of the design file to `src/lib/game/levels/sources.ts`, split by the status in its table (read, abstract only, not read). The game lists them when the level ends; `tests/arena/sources.test.ts` compares the two.
7. Write `src/i18n/en/levels/<id>.json`. The English must say the same as the Turkish, in the plain style of the design file.
8. Write `tests/arena/<id>.test.ts`: `checkLevel(level)`, two or three loads computed by hand, and every rule, card and dial option that only this level has. Break a number and see the test fail.
9. Play the level in the browser from the first wave to a win, and once to a loss through a pass rule. Look at the English page, and at 375 px once per package.
10. Commit and push the level. Then start the next one.

### What the first reviews found

Check every level against this list before handing it over.

- Try to win with each required part linked to the wrong place. A rule that counts parts does not prove that they work.
- Buy only what the wave panel recommends and test seeds 1 to 3. If that loses, change the wave or the text.
- Ask a question before the wave that needs its answer.
- Check each "this would not help" in the game: add the part, remove it, compare.
- A rule hint names the part and its link ("X'e bağlı bir Y gerekir"), because the part may stand on the board without one.
- The loss text fits every way to lose, also through a rule.
- If an event is about a part, that part matters in that wave.
- The design names the first wave in which a losing build loses. `expectLoses` checks only the named wave.
- Each factor in the model is the number in the shop (Kafka: −50%).
- The load of every part has a test, also of parts that are never full.
- Turkish texts use “ ”.

### Balance decisions of the owner (27 December 2026)

Do these in all levels:

1. The common card "Açık tutulan bağlantılar" leaves the offer. Another card takes its place in the draw.
2. "Hibe sunucu" gives a server of the type of the strongest paid server on the board, not always Node.js.
3. A level card that changes nothing (no load, no latency, no money in any wave) also gives +$20. The text says so.
4. The limit of the second star (`stars.spent`) is the cost of the reference run that wins, rounded up to the next $5.
5. The two dial settings without a consequence get one: "local counters" in `public-api` (done by the author) and "50% for 1 minute" in `release-day`.

These stay as they are: "Melek yatırım" gives $50, a question gives $10, and Java has no extra penalty in `global-launch`.

Added on 28 December 2026: `office-portal` starts with $150 and `chat` with $200, $20 more than before.

Authors of new levels apply 3 to 5 themselves. The package `balance` applies 1 to 4 to everything that is already written.

## Review: ten criteria

One point each. The tester writes one line of evidence for every point.

1. **Scope.** Only owned files changed, the branch is pushed and merges without conflicts.
2. **Checks.** All tests, lint, type check and the production build are clean.
3. **Design.** Numbers, waves, shop, rules and questions are the ones in the design file. Every difference is explained in the build notes.
4. **Balance.** The reference run wins with seeds 1–8 and the losing builds lose in the wave the design names.
5. **Real play.** Played in the browser from the first wave to a win, and once to a loss. The console has no errors.
6. **Maths.** Three values were computed by hand from the formulas and match the screen.
7. **Turkish.** Correct, natural and at most 190 characters per line. No text recommends a tool the level does not sell.
8. **English.** Complete, and it says the same as the Turkish text.
9. **Edges.** Switching the language in the middle of a run, playing again, selling a connected part, an unconnected part, a 375 px screen and the keyboard.
10. **Code.** Fits the style of the repo, has no leftovers, and its tests fail when a number is broken on purpose.

If a criterion does not apply to a package, the point is given only when nothing in the package could break it.

**A package passes with 8 points or more and no blocker.** A blocker is a crash, a level that cannot be won, a wrong number, a failing check or a file of somebody else. With a blocker the package goes back, whatever the score is. A passed package goes to the manager, who checks it again and merges it.
