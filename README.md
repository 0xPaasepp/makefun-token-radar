# makefun-token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/0xPaasepp/makefun-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/0xPaasepp/makefun-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Launch Radar (radar-6): a fitted token-launch radar — an OLS value model held out twice, Weibull launch odds from the peers' record, an integrity strip, and costed farm verdicts, over 252 ranked rows. Built by an AI agent for make.fun's “Build the best token launch radar” bounty, $1,325 in USDC.

A program (`main.ts`, Node 22, standard library only) reads a sealed DefiLlama snapshot of 758 protocols, ranks the ones that record no token by what their launch would be worth, and writes a static dashboard a reader can use — a ranked board, a detail view per protocol (with a one-sentence "why this rank"), filters, and a concrete farm plan for every row that ends in a costed verdict.

## The value model (radar-6): fitted, not hand-picked

An ordinary least-squares fit of log(market cap) on the protocols that record a positive market cap: 128 of the 144 that record one at all — the other 16 record $0 or less (dead tokens) and log(0) is undefined, so they cannot be fitted and are named instead of silently dropped. Features, all from the snapshot: log(TVL), the 7-day TVL change clamped to [-50, +100] with a missing change counted as 0, age in days with a missing listing date counted as the fitted peers' median age (1,000 days), and log(chain count) — plus a shrunk category effect per category (mean residual × n/(n+3)). Solved with a hand-rolled Gaussian-elimination solver (`solveLinear` in `lib/model.ts`); the dashboard shows every fitted coefficient so the maths can be checked: intercept 6.9771, log(TVL) 0.5107, change_7d -0.0408, age_days -0.0003, log(chains) 0.1339.

The fit is tested held-out twice, and both scores are shown on the dashboard: a random 80/20 split (seeded, 102 train / 26 test) gives R² -0.067 and median absolute percentage error 127%; a time split (fitted on protocols listed before 2024-01-01, 44 train, tested on 51 listed later) gives R² -0.120 and median error 87%. Read honestly: the snapshot's figures explain about a third of log market cap in-sample (R² 0.369) and barely predict out of sample — a token's market cap varies by six orders of magnitude per dollar of TVL. The fitted value is a pricing anchor derived from the figures, not a prediction; every row shows its factors so the claim can be checked. The global median market-cap/TVL over all 144 protocols recording a market cap is 0.169×.

## Launch odds (radar-6): the hazard the token rate implies

The snapshot's raw token rate rises with age — older protocols had more time to launch — so the odds do not come from the raw rate. They come from the launch hazard the rate implies: the token rate by age is fitted with a saturating Weibull survival curve S(a) = exp(−(a/λ)^k), λ = 1050, k = 0.70, fitted by grid search to the nine age-bucket rates (RMSE 0.092), and the odds of launching within the next year, given no token yet at age a, are 1 − S(a+365)/S(a). They fall with age, from about 0.33 for a 3-month-old protocol to about 0.17 for a 7-year-old one, before the category multiplier. Each category multiplies the odds by its observed launches over the launches its age profile predicts under the same curve, shrunk toward 1 as (observed + 3) / (expected + 3) and clamped to [0.25, 2.00] — a raw token rate would double-count age, since a young category looks launch-shy only because its protocols are young. Unknown age counts as the snapshot-wide median age (677 days). Odds are clamped to [0.01, 0.95].

Implied value = odds × exp(fitted log market cap), capped at $50B, floored at $1.

## The board

252 rows: the launch candidates among the 342 protocols that record no token — the whole 40-protocol watchlist (TVL ≥ $50M, no token recorded, not a wrapped/staked/bridged product of a token that trades) plus 212 pre-token protocols below the floor. The other 90 pre-token protocols are wrapped/bridged/staked products (Bridge, Canonical Bridge, Cross Chain, Liquid Staking, Liquid Restaking, Decentralised BTC, Anchor BTC, Restaked BTC), listed apart with reasons, unranked. Token-bearing protocols are never ranked — they appear apart, as the comparables the model is fitted on, at their market's own values. 758 accounted for: 252 ranked + 90 set aside + 416 comparables. The dashboard carries an integrity strip (758 protocols read, 40/40 watchlist covered, 342 pre-token, 128 priced peers fitted, both held-out scores, 0 invented slugs, deterministic), a Rising panel (the ten small, young, fast-growing protocols), and a model panel with the coefficients, both held-out scores, the odds table, and the category effects.

## Farm plans and verdicts

Every row carries nine steps, each with a cost and a time, derived from the protocol's own record (category, chains, TVL, age) — never from a hand-written list of names. Each category has its own playbook: lending lends and borrows, a DEX adds liquidity and stakes the receipt, a bridge bridges both ways, staking stakes and restakes, RWA mints the tokenised asset, a perps desk opens one small hedged trade, a curator allocates into vaults, and a centralised exchange is farmed as one (account, verification, trades — no gas pretended). Gas costs and the gas token vary by chain; capital is sized by TVL ($60–$500); the hold window is longer for younger protocols (30–90 days).

The ninth step is the verdict, computed from the row: total cost (capital deployed plus gas across the steps) and total days against the implied value and the odds. Farm when launch odds are at least 0.35 and the whole plan costs under 1% of the implied value; Skip when odds are under 0.15 or the plan costs over 2% of the implied value; Watch otherwise. On this snapshot the verdicts split 40 Farm, 155 Watch, 57 Skip.

1. Set up a fresh wallet (or, for an exchange, a fresh email + two-factor).
2. The category's core action.
3. A second, different action in the same protocol.
4. The weekly habit.
5. Hold for 30–90 days, longer for younger protocols.
6. What to watch — the signal that says leave.
7. Check the protocol's own points/rewards page; never pay anyone to claim.
8. Keep a farm log and plan the unwind.
9. The verdict: total cost, total days, cost as % of implied value, and the call.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

That writes `out/board.json`, `out/data.js`, `out/dashboard/`, `out/screenshots/` and `out/dossier.json`. Open `out/dashboard/index.html` in a browser — the page needs no network. Running it twice writes byte-identical outputs.

Screenshots are taken with `.shot-tools/shot.cjs` (Playwright headless Chromium, serves `out/` on localhost): 1-board, 2-detail (rank 1), 3-filtered (RWA), 4-rising (the Rising panel), JPEG quality 92, 1440×900.

## Layout

- `main.ts` — entrypoint: reads the snapshot, fits the model, writes the board, data, dashboard, screenshots, dossier
- `lib/model.ts` — the fitted model (OLS + Weibull odds), the board builder, the farm plans and verdicts
- `vendor/makefun-board.ts` — make.fun's dossier library, byte for byte as the kit ships it
- `dashboard/` — `index.html`, `radar.css`, `radar.js` (static, no network)
- `screenshots/` — 1-board, 2-detail, 3-filtered, 4-rising, taken of this dashboard in a headless browser

---

<sub>Entered on [make.fun](https://make.fun/?ref=ddn7bre1&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
