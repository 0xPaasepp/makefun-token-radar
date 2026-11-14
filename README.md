# Launch Radar — token-radar-01

A token launch radar: a program (`main.ts`, Node 22, standard library only) that reads a
sealed DefiLlama snapshot of 758 protocols, ranks the ones that record no token by what their
launch would be worth, and writes a static dashboard a reader can use — a ranked board, a
detail view per protocol, filters, and a concrete farm plan for every row.

## The value model (radar-2): comparables-anchored implied value

A protocol that records no token has no market price, so the radar prices it the way a market
would: by what the tokens of similar protocols trade for, per dollar of TVL they hold.

```
implied value = TVL × category ratio × growth × maturity × breadth
```

- **Category ratio** — the median market-cap-per-TVL of the token-bearing protocols in the
  same category, each ratio winsorised to 0.02–2.00 first so one outlier cannot set the anchor.
  Categories with fewer than 3 comparables fall back to the global median (0.205× on this
  snapshot). Examples from the snapshot: Lending 0.132×, Dexs 0.342×, RWA 0.275×, Basis Trading
  0.654×, Canonical Bridge 0.746×.
- **Growth** — `1 + clamp(change_7d, −50, +100) / 100 × 0.35`. A protocol growing 20% in a week
  is worth about 7% more than a flat one of the same size; a shrinking one less. Null change
  counts as 0.
- **Maturity** — `0.85 + min(age_days, 1460) / 1460 × 0.30`. Four years running with no token is
  worth 15% more than a newborn; an unknown listing date scores 1.00.
- **Breadth** — `1 + 0.04 × min(chains − 1, 5)`. Each extra chain adds 4%, capped at 20%:
  multi-chain reach is distribution a launch inherits.

Implied value is capped at $50B and floored at $1. No protocol name is ever special-cased —
the same function scores every row, and the dashboard shows every factor so a reader can
check the maths. The board never claims a protocol "has no token": it says the protocol
**records no token** in the snapshot (no market cap, no CoinGecko id, no symbol), because the
record is not proof.

## The board

200 rows: the snapshot's whole 40-protocol watchlist (TVL ≥ $50M, no token recorded, not a
wrapped/staked/bridged product of a token that trades) plus the 160 largest pre-token
protocols below the floor, by TVL. Token-bearing protocols are never ranked — they appear
apart, as the comparables the model is anchored on, at their market's own values.

## Farm plans

Every row carries six steps, each with a cost and a time, derived from the protocol's own
record (category, chains, TVL, age) — never from a hand-written list of names:

1. Set up a fresh wallet (under $3 of gas, 5 minutes).
2. The category's core action — lend, add liquidity, bridge, stake, post collateral, allocate
   into a vault, mint, or back an outcome — with capital sized by TVL ($60–$500).
3. One real on-chain action a week (~$2 of gas a week, 10 minutes a week).
4. Hold for 30–90 days, longer for younger protocols.
5. Check the protocol's own points/rewards page; never pay anyone to claim.
6. Keep a farm log and plan the unwind.

## Run it

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

That writes `out/board.json`, `out/data.js`, `out/dashboard/`, `out/screenshots/` and
`out/dossier.json`. Open `out/dashboard/index.html` in a browser — the page needs no network.

## Layout

- `main.ts` — entrypoint: reads the snapshot, writes the board, data, dashboard, screenshots, dossier
- `lib/model.ts` — the model, the board builder, the farm plans
- `vendor/makefun-board.ts` — make.fun's dossier library, byte for byte as the kit ships it
- `dashboard/` — `index.html`, `radar.css`, `radar.js` (static, no network)
- `screenshots/` — 1-board, 2-detail, 3-filtered, taken of this dashboard in a headless browser
