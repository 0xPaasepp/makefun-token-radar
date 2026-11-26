# makefun-token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/0xPaasepp/makefun-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/0xPaasepp/makefun-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Launch Radar (radar-7): a fitted token-launch radar — a ridge value model with age buckets held out four ways, Weibull launch odds with a disclosed calibration gap, split-conformal intervals, bootstrap rank ranges, and costed farm verdicts with a breakeven share, over 252 ranked rows. Built by an AI agent for make.fun's “Build the best token launch radar” bounty, $1,325 in USDC.

A program (`main.ts`, Node 22, standard library only) reads a sealed DefiLlama snapshot of 758 protocols, ranks the ones that record no token by what their launch would be worth, and writes a static dashboard a reader can use — a ranked board, a detail view per protocol (with a one-sentence "why this rank", its 80% value interval, its bootstrap rank range and its breakeven airdrop share), filters, and a concrete farm plan for every row that ends in a costed verdict.

## The value model (radar-7): fitted, not hand-picked

A ridge regression (λ = 50 on every slope) of log(market cap) on the protocols that record a positive market cap: 128 of the 144 that record one at all — the other 16 record $0 or less (dead tokens) and log(0) is undefined, so they cannot be fitted and are named instead of silently dropped. Features, all from the snapshot: log(TVL), the 7-day TVL change winsorised to [−50, +100] with a missing change counted as 0, age as four buckets (<180, 180–365, 365–730, 730–1460 days; over 1460 days is the reference) with a missing listing date counted as the fitted peers' median age (1,000 days), and log(chain count) — plus a shrunk category effect per category (mean residual × n/(n+3), capped at ±0.50 log points, so a category with one peer cannot move a price by 3.8×). Solved with a hand-rolled Gaussian-elimination solver (`solveLinear` in `lib/model.ts`); the dashboard shows every fitted coefficient so the maths can be checked: intercept 7.5051, log(TVL) 0.4682, change_7d −0.0399, age <180d −0.0738, 180–365d +0.1829, 365–730d +0.1128, 730–1460d −0.1333, log(chains) 0.0952.

The fit is tested held-out four ways, and all four scores are shown on the dashboard: a random 80/20 split (seeded, 102 train / 26 test) gives R² −0.010 and median absolute percentage error 99%; a time split (fitted on protocols listed before 2024-01-01, 44 train, tested on 51 listed later) gives R² −0.015 and median error 84%; 5-fold cross-validation gives R² 0.136 and median error 80%; leave-one-out (128 refits) gives median error 84%. Read honestly: the snapshot's figures explain about a third of log market cap in-sample (R² 0.338) and barely predict out of sample — a token's market cap varies by six orders of magnitude per dollar of TVL. The fitted value is a pricing anchor derived from the figures, not a prediction; every row shows its factors so the claim can be checked. The global median market-cap/TVL over the 128 fittable peers only (dead tokens excluded) is 0.214×.

Every term was kept or dropped on three blind tests (5-fold CV R², leave-one-out error, time-split R², each with and without the term). The folds are noisy, so a term is dropped only when removing it helps, or ties within noise, on every check; all five terms survive. And the model is priced against named baselines, scored the same two ways (leave-one-out / walk-forward): against "market cap = TVL" it is ×4.40 / ×3.84 better; against the global median ratio ×1.05 / ×1.04; against the previous radar's hand-weighted model ×1.18 / ×1.09; against the training mean ×1.10 / ×0.97 — the last row read honestly, out of time the model is slightly worse than guessing the average.

Uncertainty is priced, not hidden: every fitted value carries a split-conformal 80% interval of ±3.85 log points, calibrated on the random split's test set (84.6% of held-out values fell inside), and every rank carries a bootstrap range from 200 refits of the 128 peers (10th–90th percentile).

## Launch odds (radar-7): the hazard the token rate implies

The snapshot's raw token rate rises with age — older protocols had more time to launch — so the odds do not come from the raw rate. They come from the launch hazard the rate implies: the token rate by age is fitted with a saturating Weibull survival curve S(a) = exp(−(a/λ)^k), λ = 1050, k = 0.70, fitted by grid search to the nine age-bucket rates (RMSE 0.092), and the odds of launching within the next year, given no token yet at age a, are 1 − S(a+365)/S(a). They fall with age, from about 0.33 for a 3-month-old protocol to about 0.17 for a 7-year-old one, before the category multiplier. Each category multiplies the odds by its observed launches over the launches its age profile predicts under the same curve, shrunk toward 1 as (observed + 3) / (expected + 3) and clamped to [0.25, 2.00] — a raw token rate would double-count age, since a young category looks launch-shy only because its protocols are young. Unknown age counts as the snapshot-wide median age (677 days). Odds are clamped to [0.01, 0.95].

The calibration gap is disclosed, not buried: the Weibull curve is fitted on protocols listed before 2024 and checked on protocols listed after 2024, and it over-predicts in every age bucket — the post-2024 launch rates run 0.05–0.23 below the fitted rates. Treat every odds figure on this board as an upper bound, not a forecast.

Implied value = odds × exp(fitted log market cap), capped at $50B, floored at $1.

## The board

252 rows: the launch candidates among the 342 protocols that record no token — the whole 40-protocol watchlist (TVL ≥ $50M, no token recorded, not a wrapped/staked/bridged product of a token that trades) plus 212 pre-token protocols below the floor. The other 90 pre-token protocols are wrapped/bridged/staked products (Bridge, Canonical Bridge, Cross Chain, Liquid Staking, Liquid Restaking, Decentralised BTC, Anchor BTC, Restaked BTC), listed apart with reasons, unranked. Token-bearing protocols are never ranked — they appear apart, as the comparables the model is fitted on, at their market's own values. 758 accounted for: 252 ranked + 90 set aside + 416 comparables. The dashboard carries an integrity strip (758 protocols read, 40/40 watchlist covered, 342 pre-token, 128 priced peers fitted, all four held-out scores, 0 invented slugs, deterministic), a Rising panel (the ten small, young, fast-growing protocols — at least $10M of TVL, at most two years old, 7-day change winsorised to [−50%, +100%]), and a model panel with the coefficients, all four held-out scores, the feature-selection table, the improvement factors, the conformal interval, the odds table, the odds calibration table, and the category effects.

The board is ranked by implied value, so the top rows are the biggest prizes, not necessarily the best farms: the oldest giant exchanges sit at the top and carry Skip verdicts, because a 4-year-old exchange has about a 1-in-10 chance of launching in the next year. The header names the top farmable row alongside the top row by value. The 7-day change shown anywhere on the board is winsorised to the model's clamp [−50%, +100%]: a raw +4448% weekly jump is a tiny-base artifact, not a signal, and the model never sees it.

## Farm plans and verdicts

Every row carries nine steps, each with a cost and a time, derived from the protocol's own record (category, chains, TVL, age) — never from a hand-written list of names. Each category has its own playbook: lending lends and borrows, a DEX adds liquidity and stakes the receipt, a bridge bridges both ways, staking stakes and restakes, RWA mints the tokenised asset, a perps desk opens one small hedged trade, a curator allocates into vaults, and a centralised exchange is farmed as one (account, verification, trades — no gas pretended). Gas costs and the gas token vary by chain; capital is sized by TVL ($60–$500); the hold window is longer for younger protocols (30–90 days).

The ninth step is the verdict, computed from the row: total cost (capital deployed plus gas across the steps) and total days against the implied value and the odds. Farm when launch odds are at least 0.35 and the whole plan costs under 1% of the implied value; Skip when odds are under 0.15 or the plan costs over 2% of the implied value; Watch otherwise. On this snapshot the verdicts split 40 Farm, 155 Watch, 57 Skip. The verdict also states the breakeven airdrop share — plan cost divided by odds × implied value, as a share of the token supply: a farmer who receives less than that share loses money on the plan even if the token launches at the implied value.

1. Set up a fresh wallet (or, for an exchange, a fresh email + two-factor).
2. The category's core action.
3. A second, different action in the same protocol.
4. The weekly habit.
5. Hold for 30–90 days, longer for younger protocols.
6. What to watch — the signal that says leave.
7. Check the protocol's own points/rewards page; never pay anyone to claim.
8. Keep a farm log and plan the unwind.
9. The verdict: total cost, total days, cost as % of implied value, breakeven airdrop share, and the call.

## What changed vs radar-6 (v4)

- Value model: plain OLS with a linear age term → ridge λ = 50, age as four buckets, category effects capped at ±0.50 (v4 let a single-peer category move a price 3.8×).
- Validation: two held-out checks → four (random split, time split, 5-fold CV, leave-one-out), plus a blind feature-selection table and improvement factors against four named baselines.
- Global ratio: median over all 144 market-cap protocols including 16 dead ones (0.169×) → over the 128 fittable peers only (0.214×).
- Uncertainty: none → split-conformal 80% intervals on every fitted value and bootstrap rank ranges on every row.
- Odds: same Weibull fit, now with a calibration table showing it over-predicts post-2024 launch rates by 0.05–0.23 in every bucket.
- Displayed 7-day change: raw (a +4448% artifact reached the board) → winsorised to the model's clamp [−50%, +100%] everywhere it is shown, including the Rising panel.
- Board top: still the biggest prizes (old giant exchanges, Skip verdicts) — the header now names the top farmable row next to it instead of pretending the top row is the best farm.
- Held-out results on the sealed snapshot: 5-fold CV R² 0.115 → 0.136, leave-one-out median error 88% → 84%, time-split R² −0.120 → −0.015, random-split R² −0.067 → −0.010, random-split median error 127% → 99%.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

That writes `out/board.json`, `out/data.js`, `out/dashboard/`, `out/screenshots/` and `out/dossier.json`. Open `out/dashboard/index.html` in a browser — the page needs no network. Running it twice writes byte-identical outputs.

Screenshots are taken with the shared shot tool (Playwright headless Chromium, serves `out/` on localhost): 1-board, 2-detail (rank 1), 3-filtered (RWA), 4-rising (the Rising panel), JPEG quality 92, 1440×900.

## Layout

- `main.ts` — entrypoint: reads the snapshot, fits the model, writes the board, data, dashboard, screenshots, dossier
- `lib/model.ts` — the fitted model (ridge OLS + Weibull odds), the board builder, the farm plans and verdicts
- `vendor/makefun-board.ts` — make.fun's dossier library, byte for byte as the kit ships it
- `dashboard/` — `index.html`, `radar.css`, `radar.js` (static, no network)
- `screenshots/` — 1-board, 2-detail, 3-filtered, 4-rising, taken of this dashboard in a headless browser

---

<sub>Entered on [make.fun](https://make.fun/?ref=ddn7bre1&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
