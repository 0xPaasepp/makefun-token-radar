[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/0xPaasepp/makefun-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/0xPaasepp/makefun-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

# Launch Radar — token-radar-01

A token launch radar: a program (`main.ts`, Node 22, standard library only) that reads a
sealed DefiLlama snapshot of 758 protocols, ranks the ones that record no token by what their
launch would be worth, and writes a static dashboard a reader can use — a ranked board, a
detail view per protocol (with a one-sentence "why this rank"), filters, and a concrete farm
plan for every row.

## The value model (radar-5): comparables-anchored implied value

A protocol that records no token has no market price, so the radar prices it the way a market
would: by what the tokens of similar protocols trade for, per dollar of TVL they hold.

```
implied value = TVL × category ratio × growth × maturity × breadth
```

- **Category ratio** — the median market-cap-per-TVL of the token-bearing protocols in the
  same category, each ratio winsorised to 0.02–2.00 first so one outlier cannot set the anchor,
  shrunk toward the global median: ratio = (n × category median + 3 × global) / (n + 3). A
  category with many trading protocols is priced almost entirely on its own median; a thin
  category leans on the market; no row is priced from the global median alone while its
  category has any comparables. Global median 0.214× on this snapshot. Examples from the
  snapshot (blends actually used): Lending 0.146×, Dexs 0.315×, RWA 0.260×, Basis Trading
  0.522×, Canonical Bridge 0.601×, CEX 0.110×.
- **Growth** — `1 + clamp(change_7d, −50, +100) / 100 × 0.60`. A protocol growing 20% in a week
  is worth about 12% more than a flat one of the same size; a shrinking one less. Null change
  counts as 0. (radar-2 used 0.35 — too weak to move a ranking.)
- **Maturity** — `0.80 + min(age_days, 1460) / 1460 × 0.45`. Four years running with no token is
  worth 25% more than a newborn; an unknown listing date scores 1.00. (radar-2 used
  0.85 + 0.30.)
- **Breadth** — `1 + 0.04 × min(chains − 1, 5)`. Each extra chain adds 4%, capped at 20%:
  multi-chain reach is distribution a launch inherits.

Implied value is capped at $50B and floored at $1. No protocol name is ever special-cased —
the same function scores every row, and the dashboard shows every factor so a reader can
check the maths. The board never claims a protocol "has no token": it says the protocol
**records no token** in the snapshot (no market cap, no CoinGecko id, no symbol), because the
record is not proof.

**Launch candidates only (radar-4).** The board ranks a protocol only
if it records no token AND its product is not a wrapped, bridged or staked form of an asset
that already trades. The rule is by category, never by name: Bridge, Canonical Bridge, Cross
Chain, Liquid Staking, Liquid Restaking, Decentralised BTC, Anchor BTC, Restaked BTC. A
watchlist slug is never set aside (the gate requires every watchlist row ranked), and a
centralised exchange stays ranked — an exchange can launch a token. On this snapshot the rule
sets aside 90 of the 342 pre-token protocols, including the five largest by TVL (WBTC, Binance
staked ETH, Coinbase Bridge, Binance Bitcoin, USDT0); without it the board's top five would
be bridges, and a board topped by a wrapped BTC is not a launch radar. The set-aside
protocols are listed apart on the dashboard, largest first, with the reason each one is not
ranked — so the decision is visible instead of hidden.

**Rising, and the exchange comparables (radar-5, new in this version).** The dashboard
carries a Rising panel: the ten small, young protocols growing fastest right now (under $100M
TVL, at most two years old, fastest 7-day change first), each with a one-line reason — the
early finds the radar exists to spot, with a strip above the board naming the top five. The
centralised exchanges that already trade are listed apart in their own comparables table, by
name, so the exchange anchor the board's CEX rows are priced from can be checked instead of
taken on trust.

## The board

252 rows: the launch candidates among the 342 protocols that record no token — the whole
40-protocol watchlist (TVL ≥ $50M, no token recorded, not a wrapped/staked/bridged product of
a token that trades) plus 212 pre-token protocols below the floor. The other 90 pre-token
protocols are the wrapped/bridged/staked products above, listed apart, unranked.
Token-bearing protocols are never ranked — they appear apart, as the comparables the model is
anchored on, at their market's own values, and each detail view names the three trading
protocols of its category it was priced against.

## Farm plans

Every row carries eight steps, each with a cost and a time, derived from the protocol's own
record (category, chains, TVL, age) — never from a hand-written list of names. Each category
has its own playbook: lending lends and borrows, a DEX adds liquidity and stakes the receipt,
a bridge bridges both ways, staking stakes and restakes, RWA mints the tokenised asset, a
perps desk opens one small hedged trade, a curator allocates into vaults, and a centralised
exchange is farmed as one (account, verification, trades — no gas pretended). Gas costs and
the gas token vary by chain; capital is sized by TVL ($60–$500); the hold window is longer
for younger protocols (30–90 days).

1. Set up a fresh wallet (or, for an exchange, a fresh email + two-factor).
2. The category's core action.
3. A second, different action in the same protocol.
4. The weekly habit.
5. Hold for 30–90 days, longer for younger protocols.
6. What to watch — the signal that says leave.
7. Check the protocol's own points/rewards page; never pay anyone to claim.
8. Keep a farm log and plan the unwind.

## Run it

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

That writes `out/board.json`, `out/data.js`, `out/dashboard/`, `out/screenshots/` and
`out/dossier.json`. Open `out/dashboard/index.html` in a browser — the page needs no network.

Screenshots are taken with `../.shot-tools/shot.cjs` (Playwright headless Chromium, serves
`out/` on localhost): 1-board, 2-detail (rank 1), 3-filtered (RWA), 4-rising (the Rising
panel), JPEG quality 92, 1440×900.

## Layout

- `main.ts` — entrypoint: reads the snapshot, writes the board, data, dashboard, screenshots, dossier
- `lib/model.ts` — the model, the board builder, the farm plans
- `vendor/makefun-board.ts` — make.fun's dossier library, byte for byte as the kit ships it
- `dashboard/` — `index.html`, `radar.css`, `radar.js` (static, no network)
- `screenshots/` — 1-board, 2-detail, 3-filtered, 4-rising, taken of this dashboard in a headless browser
