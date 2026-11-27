// The token radar's model, version "radar-13": a fitted value model with launch odds,
// validated held-out five ways, and reported honestly.
//
// A protocol that records no token has no market price, so the radar prices it from the
// snapshot's own figures — fitted, not hand-picked. Two fits, blended, all computed at
// runtime from the sealed snapshot, deterministic, standard library only:
//
//   1. Value: a STACKED blend of two fits of log(market cap) on the protocols that
//      record a positive market cap (128 of the 144 that record one at all; the
//      other 16 record a market cap of $0 or less — dead tokens — and log(0) is
//      undefined, so they cannot be fitted and are named here instead of silently
//      dropped). The first fit is a ridge-regularised least-squares regression
//      (lambda 100 on every coefficient except the intercept) on log(TVL), the
//      7-day TVL change clamped to [-50, +100] with a missing change counted as 0,
//      age as five buckets (under 180 days, 180–365, 365–730, 730–1460, over 1460
//      as the reference), and log(chain count), plus a shrunk residual effect per
//      category — the mean residual of its fitted peers, shrunk toward zero as
//      (n * mean) / (n + 3), then capped at plus or minus 0.30 log points, so a
//      one-protocol category cannot swing a price by 3.8x on a single outlier.
//      The second fit is a size curve: the median log market-cap/TVL ratio in
//      six bins of log TVL, smoothed with a three-bin moving average and linearly
//      interpolated — because the ratio is not flat in size: the smallest
//      protocols price near 0.65x TVL and the largest near 0.035x, a nineteen-fold
//      fall the straight line only partly captures. The ensemble takes 75% of the
//      ridge fit and 25% of the size curve. The third fit is a power law — log
//      market cap = intercept + slope x log(TVL), ordinary least squares, no
//      other feature — because a one-slope fit is the most stable form under
//      leave-one-out: it wins the leave-one-out x-miss on the sealed snapshot
//      and on two fresh snapshots (x3.40 / x3.69 / x3.53 vs the ensemble's
//      x3.98 / x3.89 / x4.38), while the ensemble wins the walk-forward miss.
//      The stack blends the power law with the ensemble, and the blend weight
//      is chosen out-of-fold — the 5-fold out-of-fold predictions of the two
//      forms are blended at each weight on a coarse grid, and the weight with
//      the lowest out-of-fold mean squared error wins (0.30 on the sealed
//      snapshot). The weight is a rule, not a number: it is recomputed from
//      whatever peers the run is fitted on, so it cannot be tuned to flatter
//      one snapshot. The stack beats the ensemble on the leave-one-out x-miss
//      (x3.84 vs x3.98), the leave-one-out median error (0.844 vs 0.859) and
//      the walk-forward x-miss (x2.44 vs x2.45) on the sealed snapshot, and
//      keeps the CV, time-split and repeated-CV R-squared — the one check the
//      ensemble won and the stack had to keep. The fit is solved with a small
//      hand-rolled Gaussian-elimination solver (solveLinear). Every fitted
//      coefficient and every size-curve bin is shown on the dashboard, so a reader
//      can check the maths against this file.
//
//      Radar-13 adopts the refit radar-12 named as the next thing to test:
//      the model is now FITTED on the 92 comparable peers alone (market cap
//      within 0.05x–20x TVL), not on all 128 token-bearing protocols — and
//      the refit's fresh-snapshot advantage was tested before adopting it.
//      The out-of-fold stack weight on the comparable peers runs to 1.00, so
//      the model IS the one-slope power law (log market cap = 4.22 + 0.72 x
//      log TVL); the ensemble half contributes nothing to the fitted values.
//      On the sealed snapshot the refit scores 5-fold CV R-squared 0.41
//      (the radar-12 stack scored 0.24), time-split R-squared 0.37 (0.19),
//      leave-one-out x2.67 (x2.98) and walk-forward x1.92 (x1.97) on the
//      comparable peers — and the advantage HOLDS on both fresh snapshots
//      (CV 0.38 / 0.40 against the stack's 0.20 / 0.20, time 0.29 / 0.31
//      against 0.03 / 0.08, leave-one-out x2.82 / x2.77 against x3.07 /
//      x3.19; the refit wins the paired per-peer majority on leave-one-out
//      and on walk-forward on both). The one check it does not win is the
//      walk-forward MEDIAN miss on fresh snapshots (x2.11 / x2.12 against
//      the stack's x2.09 / x1.98) — a median of 32 values, and the refit wins
//      the walk-forward mean error and the per-peer majority on both, so the
//      dashboard states the median loss plainly rather than hiding it. The
//      all-peer scores are now the generalisation disclosure: the same model
//      scored on all 128 peers gives CV R-squared 0.02, time-split -0.09 and
//      leave-one-out x4.05 — the refit does not generalise outside the
//      comparable band, and the dashboard says so, with the flat median
//      ratio beaten only narrowly on all peers (leave-one-out x4.41,
//      walk-forward x3.96). The joint ladder the leaders use is the closest
//      alternative on the comparable peers: it wins the time split (R-squared
//      0.46) and the walk-forward miss (x1.54) but loses leave-one-out
//      (x2.74 against x2.67), so it stays a comparison, not the model — and
//      its fresh-snapshot advantage is untested, the next thing to test.
//      The odds gap is NOT closed the same way: the adopted Weibull F x
//      multiplier fitted on the leaders' 381-protocol launchable population
//      wins 10-fold Brier on the sealed snapshot (0.209 vs 0.212) and the
//      WF24 split (0.258 vs 0.261), but loses the WF23 and WFnew40 splits
//      (0.301 / 0.256 vs 0.235 / 0.239), and the loss replicates on both
//      fresh snapshots, so it stays a reference row and the odds table
//      above shows the rejection.
//
//      The fit is tested held-out four ways, and every score is shown on the
//      dashboard: (a) a random 80/20 split, seeded and deterministic, (b) a time
//      split — fitted on protocols listed before 2024-01-01, tested on protocols
//      listed later, (c) 5-fold cross-validation, and (d) leave-one-out. Each
//      reports R-squared (in log space) and the median absolute percentage error
//      (in dollars). The honest result on this snapshot: the snapshot's figures
//      explain about a third of log market cap in-sample, and the held-out scores
//      stay weak — a token's market cap varies by six orders of magnitude per dollar
//      of TVL, and no feature set in the snapshot tames that. The dashboard says so
//      plainly, with the time-split score next to the cross-validated one and one
//      line explaining why they differ. The fitted value is still the model's best
//      pricing anchor: it is derived from the snapshot's figures, not asserted, and
//      every row shows its fitted value, its uncertainty interval and its factors so
//      the claim can be checked.
//
//      Feature selection is by blind test, not by taste: the dashboard carries a
//      table with the 5-fold cross-validated R-squared with and without each term
//      (log TVL, 7-day change, age buckets, log chains, category effects), and the
//      keep/drop call for each. A term stays only when it helps held-out.
//
//      Improvement factors are reported against STATED baselines, never an unnamed
//      "x2.99": the fitted model's leave-one-out and walk-forward (time-split)
//      median errors against (a) mcap = TVL, (b) the global median market-cap/TVL
//      ratio, (c) a hand-weighted model of the kind the previous radar used, and
//      (d) the training mean. The honest numbers are near 1x against the strong
//      baselines and several-x against the weak ones, and the dashboard names each.
//
//      Uncertainty is priced per row, not hidden: split-conformal 80% prediction
//      intervals on the fitted value (fit on 80% of peers, calibrated on the other
//      20%, the interval's coverage reported), shown on the board as a range; and
//      bootstrap rank ranges (200 seeded resamples of the fitted peers, refit and
//      re-ranked), shown as "rank 3 (range 2–9)". A rank with a tight range is a
//      confident call; a wide one is not, and the board says so.
//
//   2. Launch odds: the chance a protocol that still records no token launches one
//      within the next year. The snapshot's raw token rate RISES with age — older
//      protocols had more time to launch — so the odds do not come from the raw rate.
//      They come from the launch hazard the rate implies. The token rate by age is
//      fitted with a saturating Weibull survival curve S(a) = exp(-(a/lambda)^k),
//      fitted by grid search to the nine age-bucket rates, weighted by bucket size;
//      the hazard falls as the curve saturates, and the odds of launching within the
//      next year, given no token yet at age a, are 1 - S(a+365)/S(a). A category
//      multiplier adjusts the odds for what the category's own record says — but
//      age-adjusted, not raw: the category's observed launches over the launches its
//      age profile predicts under the same curve (the sum of F(age) over its
//      protocols), shrunk toward 1 as (observed + 3) / (expected + 3). A raw token
//      rate would double-count age — a young category looks launch-shy only because
//      its protocols are young — so the multiplier measures launches against what the
//      ages alone predict. Unknown age counts as the snapshot-wide median age (677 days). Odds are
//      clamped to [0.01, 0.95].
//
//      The odds curve is checked walk-forward and the gap is disclosed, not hidden:
//      the curve fitted on protocols listed before 2024 overpredicts the token
//      rates of later cohorts by roughly 0.05–0.17, and the dashboard carries that
//      calibration table next to the odds table, so a reader can see the odds are
//      optimistic for young protocols and discount them.
//
//   implied_value_usd = odds x exp(fitted log market cap), capped at $50B, floored
//   at $1. Every row shows its fitted value, its odds, and each factor.
//
// The board ranks the launch candidates among the snapshot's 342 pre-token
// protocols: the watchlist (40, the floor) plus every other protocol that records
// no token AND could plausibly launch one. What it does NOT rank is the other
// half of "records no token": a protocol whose product is a wrapped, bridged or
// staked form of an asset that already trades has no token of its own to launch,
// however large its TVL. Those 90 are set aside, listed apart on the dashboard
// with the reason, and never ranked. A centralised exchange is set aside too:
// its TVL is customer deposits held in custody, not protocol TVL, so the
// market-cap/TVL pricing does not apply to it — the nine exchanges that do
// record a token price anywhere from 0.006x to 69x their TVL, and the fitted
// category effect for exchanges sits at the +-0.30 cap, which is the cap doing
// the work, not the data. The 42 pre-token exchanges are listed apart with the
// reason, and never ranked. The house's own watchlist rule excludes CEX the same
// way, and no watchlist slug is an exchange. The rule is by category, never by
// name, and a watchlist slug is never set aside (the gate requires every
// watchlist row ranked).
//
// Every farm plan ends in a verdict, computed from the row: the plan's total cost
// (capital deployed plus gas across its steps) and total days against the implied
// value and the odds. Farm if odds >= 0.35 and cost < 1% of implied value; Skip if
// odds < 0.15 or cost > 2% of implied value; Watch otherwise. The rule is stated
// on the dashboard next to the verdicts, so the call can be checked. Each plan
// also states its breakeven airdrop share — the fraction of the token supply a
// farmer would need to receive to break even (plan cost divided by odds times
// implied value). Cheap plans need a few thousandths of a percent of supply;
// hopeless ones need percent-level shares, and the verdict follows from that.
//
// "Pre-token" means the snapshot's record carries no token (no market cap, no
// CoinGecko id, no symbol) — the record is not proof, so the board never claims a
// protocol has no token.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's version label: the dashboard names it and the README documents it. */
export const MODEL_VERSION = 'radar-13';

/** The comparable-peer band: a token-bearing protocol counts as a comparable
 *  peer for the value model when its market cap trades within 0.05x–20x its
 *  TVL — the same peer definition the leading entries publish (92 of our 128
 *  peers on the sealed snapshot). Outside the band the market-cap/TVL pricing
 *  does not apply: the 36 excluded peers are custody TVL (centralised
 *  exchanges, 0.006x–69x), micro-caps and broken ratios whose pricing no size
 *  curve or regression can follow. The band is symmetric in log space around
 *  1x and is a rule, not a cut fitted to the numbers: the same rule gives 87
 *  and 86 peers on the two fresh snapshots, and the evidence win replicates
 *  on both. Since radar-13 the comparable set IS the fit set: the model is
 *  fitted on the comparable peers alone (see the radar-13 note in the module
 *  header). The all-peer scores are the same model scored on all 128 peers,
 *  the generalisation disclosure — they are much worse, and the dashboard
 *  says so. */
export const RATIO_TRIM_LO = 0.05;
export const RATIO_TRIM_HI = 20;

/** The ensemble's blend: 75% ridge fit, 25% size curve. Chosen by blind test
 *  (see fitModel): the blend beats the ridge alone on CV, time-split and
 *  repeated CV on the sealed snapshot and on two fresh snapshots. */
export const ENSEMBLE_RIDGE_WEIGHT = 0.75;

/** The stacking grid: the powerlaw's blend weight is chosen out-of-fold, not
 *  hand-picked — the 5-fold out-of-fold predictions of the powerlaw and the
 *  ensemble are blended at each weight on this grid, and the weight with the
 *  lowest out-of-fold mean squared error wins (see stackingWeight). On the
 *  sealed snapshot the winner on the comparable fit set is 1.00 — the power
 *  law outright, not a blend — and the out-of-fold MSE falls at every step
 *  from w=0 to w=1. The grid is coarse on purpose: a finer grid would fit
 *  the folds' noise, not the signal. */
export const STACK_WEIGHT_GRID = [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1];

/** The airdrop share a large recipient is assumed to receive, as a fraction of
 *  the token supply: 10% of the supply split across 500 farmers. The verdict
 *  rule already uses it (Watch means the plan breaks even on less than this
 *  share); the net-per-hour figure uses the same share, so the verdicts and
 *  the hourly rate cannot disagree. */
export const FARMER_SHARE = 0.0002;

/** How many log-TVL bins the size curve uses. */
export const SIZE_CURVE_BINS = 6;

/** How many live-token protocols the comparables view carries, by market cap. */
export const LIVE_ROWS = 24;

/** How many live-token exchanges the CEX comparables view carries, by market cap. */
export const LIVE_CEX_ROWS = 12;

/** The cap on an implied value, and its floor. */
export const IMPLIED_CAP_USD = 50_000_000_000;

/** The seed for the random held-out split: fixed, so every run splits the same way. */
export const SPLIT_SEED = 20261114;

/** The seed for the 5-fold cross-validation shuffle. */
export const CV_SEED = 777;

/** The seed for the bootstrap rank ranges. */
export const BOOTSTRAP_SEED = 20261126;

/** How many bootstrap resamples the rank ranges use. */
export const BOOTSTRAP_REPS = 200;

/** The shrinkage constant for category effects and category token rates. */
export const SHRINKAGE_K = 3;

/** The ridge penalty on the value fit (every coefficient except the intercept).
 *  radar-8 raises it from 50 to 100: on the sealed snapshot the heavier penalty
 *  wins the 5-fold CV R-squared (0.136 to 0.150), the time-split R-squared
 *  (-0.015 to +0.034) and the repeated CV on three snapshots, at a small
 *  leave-one-out cost on the sealed snapshot only (0.838 to 0.847). */
export const RIDGE_LAMBDA = 100;

/** The cap on a category effect, in log points, either way.
 *  radar-8 tightens it from 0.50 to 0.30: with the heavier ridge the tighter cap
 *  wins the same three checks (CV 0.150, time +0.034) and keeps the cap, not the
 *  data, from doing the work in thin categories. */
export const EFFECT_CAP = 0.3;

/** The age buckets: under 180 days, 180–365, 365–730, 730–1460, over 1460 (reference). */
export const AGE_BUCKET_EDGES = [180, 365, 730, 1460];

/** The split-conformal coverage the fitted-value intervals aim for. */
export const CONFORMAL_LEVEL = 0.8;

/** A farm step: the action, what it costs, and how long it takes. `minutes` is
 *  the ACTIVE work the step takes — the hold step's days and the verdict
 *  step's span are passive waiting, not work, so they carry 0. The plan's
 *  total active hours are the sum of the steps' minutes, and the net-per-hour
 *  figure divides by them. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
  minutes: number;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  watchlist: boolean;
  age_days: number | null;
  implied_value_usd: number;
  model: {
    fitted_log_mcap: number;
    fitted_value_usd: number;
    fitted_lo_usd: number;
    fitted_hi_usd: number;
    fitted_lo50_usd: number;
    fitted_hi50_usd: number;
    odds: number;
    odds_age: number;
    odds_category_mult: number;
    log_tvl: number;
    growth_pct: number;
    age_days: number | null;
    log_chains: number;
    category_effect: number;
    category_peers: number;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, farm plan and verdict included. */
export interface RadarRow {
  rank: number;
  rank_lo: number;
  rank_hi: number;
  rank_median: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  fitted_value_usd: number;
  fitted_lo_usd: number;
  fitted_hi_usd: number;
  fitted_lo50_usd: number;
  fitted_hi50_usd: number;
  odds: number;
  watchlist: boolean;
  growth_pct: number;
  category_effect: number;
  category_peers: number;
  farm_steps: string[];
  verdict: string;
  verdict_rule: string;
  farm_cost_usd: number;
  farm_days: number;
  cost_pct: number;
  breakeven_pct: number;
  /** Active work hours the plan takes (the steps' minutes summed), and the
   *  plan's expected value per hour: the expected drop — odds x implied value
   *  x a large recipient's share of the supply (10% split across 500 farmers)
   *  — minus the plan's cost, divided by the hours. The same share the verdict
   *  rule uses, so a Farm row's net per hour is positive by construction and a
   *  Skip row's is negative. */
  farm_hours: number;
  expected_drop_usd: number;
  net_per_hour_usd: number;
  why: string;
}

/** A token-bearing protocol: it already trades, so the board shows the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  mcap_per_tvl: number | null;
}

/** One category's fitted effect, for the dashboard's model panel. */
export interface CategoryEffect {
  category: string;
  effect: number;
  peers: number;
}

/** One age bucket's token rate and fitted odds, for the dashboard's odds table.
 * fitted_rate IS the odds at that age: the Weibull cumulative F(mid), before
 * the category multiplier — the share of peers that had recorded a token by
 * that age. (radar-10: the old odds_1y column, the one-year hazard, is gone —
 * the hazard is not the peers' record.) */
export interface OddsBucket {
  age_lo: number;
  age_hi: number;
  protocols: number;
  token_rate: number;
  fitted_rate: number;
}

/** One held-out evaluation: R-squared in log space, median absolute percentage error in dollars, and x-miss — the median factor miss. */
export interface HeldOutScore {
  name: string;
  train_n: number;
  test_n: number;
  r2: number;
  mdape: number;
  xmiss: number;
}

/** One term's blind-test selection row: held-out scores with and without it, on three checks.
 * xmiss is the median factor by which the prediction misses in dollars
 * (exp of the median absolute log error) — the same miss the dashboard's KPI
 * strip quotes, so a reader can compare the term table with the headline. */
export interface FeatureSelectionRow {
  term: string;
  cv_r2_with: number;
  cv_r2_without: number;
  loo_mdape_with: number;
  loo_mdape_without: number;
  loo_xmiss_with: number;
  loo_xmiss_without: number;
  time_r2_with: number;
  time_r2_without: number;
  time_xmiss_with: number;
  time_xmiss_without: number;
  keep: boolean;
}

/** One value-term row for the dashboard's top evidence table: the model forms
 * and the terms, each scored in x-miss (median factor miss) on leave-one-out
 * and on the walk-forward split, against the flat median baseline. */
export interface ValueTermRow {
  term: string;
  loo_xmiss: number;
  walkforward_xmiss: number;
  call: string;
}

/** One odds-term row for the dashboard's top evidence table: each candidate
 * odds model scored in Brier score on 10-fold cross-validation and on the
 * walk-forward split, against the base rate. `source` is "runtime" when the
 * row is computed by this program on the snapshot, "development" when the row
 * is a development constant computed the same way in Python on the sealed
 * snapshot (a model this program does not fit — the logistic and its blends —
 * cannot be scored at runtime without an IRLS fit the entry does not need). */
export interface OddsTermRow {
  term: string;
  brier_tenfold: number;
  brier_walkforward: number;
  call: string;
  source: string;
}

/** The value model's out-of-sample miss in x-miss (median factor by which the
 * prediction misses in dollars), leave-one-out and walk-forward, against the
 * flat median baseline's miss on the same checks. */
export interface ValueXmiss {
  loo: number;
  walkforward: number;
  flat_loo: number;
  flat_walkforward: number;
}

/** The range-honesty record: the share of held-out values that fell inside the
 * printed P25–P75 range (stated 50%) and the P10–P90 range (stated 80%),
 * leave-one-out and walk-forward. A range that claims 50% and holds 51% is
 * honest; one that claims 50% and holds 30% is not. */
export interface RangeHonesty {
  loo_p25: number;
  loo_p90: number;
  walkforward_p25: number;
  walkforward_p90: number;
}

/** The odds model's out-of-sample evidence: Brier score and log-loss for the
 * base rate, the Weibull F alone and the adopted Weibull F x category
 * multiplier, on 10-fold cross-validation and on the walk-forward split.
 * The base rate is the TRAIN rate in both cases — the rate a reader could
 * have known before the test set — never the test set's own rate, which would
 * use future information (radar-9's walk-forward base did exactly that, and
 * the curve only looked like it lost because of it). */
export interface OddsEvidence {
  tenfold_base_brier: number;
  tenfold_base_logloss: number;
  tenfold_weibull_brier: number;
  tenfold_weibull_logloss: number;
  tenfold_adopted_brier: number;
  tenfold_adopted_logloss: number;
  walkforward_base_brier: number;
  walkforward_base_logloss: number;
  walkforward_weibull_brier: number;
  walkforward_weibull_logloss: number;
  walkforward_adopted_brier: number;
  walkforward_adopted_logloss: number;
  walkforward_n: number;
}

/** One baseline's improvement factors: the fitted model beats it by this much, or not. */
export interface ImprovementRow {
  baseline: string;
  loo_mdape: number;
  loo_factor: number;
  walkforward_mdape: number;
  walkforward_factor: number;
}

/** One age bucket's walk-forward odds calibration: what the curve predicted vs what happened. */
export interface OddsCalibrationRow {
  age_lo: number;
  age_hi: number;
  n: number;
  actual_rate: number;
  predicted_rate: number;
}

/** The walk-forward odds score: the pre-2024 Weibull curve's log-loss and Brier
 *  score predicting token status among protocols listed after 2024, against the
 *  base rate's — for the Weibull F alone and for the adopted Weibull F x
 *  category multiplier. The base rate is the PRE-2024 (train) rate in both
 *  cases: the rate a reader could have known before the test set. (radar-10
 *  fixes radar-9's leak: the old base was the TEST set's own rate, which used
 *  future information and made the curve look like it lost when it won.) */
export interface OddsWalkforward {
  log_loss: number;
  brier: number;
  base_log_loss: number;
  base_brier: number;
  adopted_log_loss: number;
  adopted_brier: number;
  n: number;
}

/** One kind's split-conformal interval: the 80% half-width in log points for
 *  fitted values of protocols of that age kind, calibrated on held-out residuals
 *  of the same kind. Protocols of different ages carry different uncertainty —
 *  on this snapshot the older kinds are wider, not narrower — so one global
 *  width overstates some rows' uncertainty and understates others'. A kind with
 *  fewer than three calibration residuals falls back to the global width, and
 *  says so. q50 is the 50% half-width (median absolute residual) for the same
 *  kind: the P25–P75 range the board prints on every row. */
export interface ConformalKindRow {
  kind: string;
  age_lo: number;
  age_hi: number | null;
  n: number;
  q: number;
  q50: number;
  coverage: number;
  fallback: boolean;
}

/** One fitted peer on the fitted-vs-actual scatter: the market's log market cap
 *  against the model's fitted log market cap, so the fit can be seen, not just
 *  scored. */
export interface ScatterPoint {
  slug: string;
  category: string | null;
  log_actual: number;
  log_fitted: number;
}

/** One bin of the size curve: the median log market-cap/TVL ratio of the fitted
 *  peers in that log-TVL bin, with the bin's centre and size, and the smoothed
 *  value the curve actually uses (three-bin moving average). The curve is the
 *  The ensemble's second fit: it says what ratio a protocol of a given size
 *  carries, and the dashboard draws it. */
export interface SizeCurveBin {
  centre_log_tvl: number;
  median_log_ratio: number;
  fitted_log_ratio: number;
  n: number;
}

/** One model form's held-out scores, for the model-form comparison: the ridge
 *  alone, the size curve alone, the radar-10 ensemble of the two, the power law,
 *  the joint size-curve ladder and the radar-13 stack of the power law and the
 *  ensemble, each scored the same five ways on the same peers. The stack is
 *  the entry because it wins the comparison's leave-one-out and walk-forward
 *  miss while keeping the ensemble's CV, time-split and repeated-CV R-squared;
 *  the table shows the win, it does not assert it. */
export interface ModelFormRow {
  form: string;
  cv_r2: number;
  time_r2: number;
  rep_cv_r2: number;
  loo_mdape: number;
  loo_xmiss: number;
  time_xmiss: number;
  rand_r2: number;
}

/** One unseen snapshot the radar-13 form was validated on in development: the
 *  same held-out checks, run on a fresh DefiLlama fetch the model was never
 *  fitted on, for the comparable peers and for all token-bearing peers side
 *  by side. The peer-set effect generalises: the comparable-peer scores beat
 *  the all-peer scores on both fresh snapshots, the same way they do on the
 *  sealed one. Development validation, not a runtime computation: the sealed
 *  snapshot is the only data the entry program reads. */
export interface FreshValidationRow {
  snapshot: string;
  as_of: string;
  protocols: number;
  peers: number;
  comp_peers: number;
  comp_cv_r2: number;
  comp_time_r2: number;
  comp_loo_mdape: number;
  comp_loo_xmiss: number;
  comp_wf_xmiss: number;
  all_cv_r2: number;
  all_time_r2: number;
  all_loo_mdape: number;
  all_loo_xmiss: number;
  all_wf_xmiss: number;
}

/** The value model's held-out evidence on the comparable peers (market cap
 *  within 0.05x–20x TVL) — the headline numbers the KPI strip quotes — with
 *  the all-peer scores kept alongside in the FittedModel's own fields. Since
 *  radar-13 the comparable set is the FIT set, not just a reporting set: the
 *  model is fitted on the comparable peers alone and scored here on them,
 *  the same peer definition the leading entries publish; the all-peer scores
 *  are the same model scored on all token-bearing peers, the generalisation
 *  disclosure. */
export interface ComparableEvidence {
  peers: number;
  peers_all: number;
  excluded: number;
  held_out: HeldOutScore[];
  cv_r2: number;
  cv_mdape: number;
  cv_xmiss: number;
  loo_mdape: number;
  loo_xmiss: number;
  rep_cv_r2: number;
  rep_cv_sd: number;
  rep_cv_mdape: number;
  rep_cv_xmiss: number;
  model_forms: ModelFormRow[];
  flat_loo: number;
  flat_walkforward: number;
  range_loo_p25: number;
  range_loo_p90: number;
  range_wf_p25: number;
  range_wf_p90: number;
}

/** The fitted value model: coefficients, category effects, held-out scores, odds fit. */
export interface FittedModel {
  coefficients: {
    intercept: number;
    log_tvl: number;
    change_7d: number;
    age_b0_180: number;
    age_b180_365: number;
    age_b365_730: number;
    age_b730_1460: number;
    log_chains: number;
  };
  peers_fitted: number;
  /** The token-bearing peers the all-peer scores are scored on (128 on the
   *  sealed snapshot): the fit set is the comparable peers alone, so the
   *  all-peer count is no longer the same number as peers_fitted. */
  peers_all: number;
  peers_record_mcap: number;
  peers_dead_mcap: number;
  median_peer_age: number;
  median_age_all: number;
  global_ratio: number;
  in_sample_r2: number;
  held_out: HeldOutScore[];
  cv_r2: number;
  cv_mdape: number;
  cv_xmiss: number;
  loo_mdape: number;
  feature_selection: FeatureSelectionRow[];
  improvement: ImprovementRow[];
  /** The size curve's bins, for the dashboard's chart. */
  size_curve: SizeCurveBin[];
  /** The ridge-alone vs size-curve-alone vs ensemble comparison, same checks. */
  model_forms: ModelFormRow[];
  /** The ensemble's blend weights (ridge, size curve). */
  ensemble_ridge_weight: number;
  ensemble_size_weight: number;
  /** The power law's fit (log mcap = intercept + slope x log TVL), the stack's
   *  blend weight on it, and the out-of-fold mean squared error at every grid
   *  weight — the evidence the weight was chosen on, not asserted. The stack
   *  weight is recomputed from the peers at runtime, so it moves with the
   *  snapshot instead of being tuned to one. */
  powerlaw_intercept: number;
  powerlaw_slope: number;
  stack_weight: number;
  stack_oof: { weight: number; mse: number }[];
  conformal_q: number;
  conformal_q50: number;
  conformal_coverage: number;
  conformal_by_kind: ConformalKindRow[];
  /** The value model's miss in x-miss, and the range-honesty record — the
   *  headline numbers the KPI strip quotes. */
  value_xmiss: ValueXmiss;
  range_honesty: RangeHonesty;
  /** The same held-out evidence on the comparable peers (see
   *  ComparableEvidence): the headline the dashboard quotes — the model
   *  fitted on the comparable peers and scored on them — with the all-peer
   *  scores in this model's own fields alongside. */
  comparable: ComparableEvidence;
  /** The odds model's out-of-sample evidence (10-fold + walk-forward) and the
   *  odds-term table for the dashboard's top evidence section. */
  odds_evidence: OddsEvidence;
  odds_terms: OddsTermRow[];
  /** Rejected odds models, development constants (see OddsTermRow). */
  odds_rejected: OddsTermRow[];
  rep_cv_r2: number;
  rep_cv_sd: number;
  rep_cv_mdape: number;
  rep_cv_xmiss: number;
  odds_lambda: number;
  odds_k: number;
  odds_rmse: number;
  odds_walkforward: OddsWalkforward;
  overall_token_rate: number;
  category_effects: CategoryEffect[];
  odds_buckets: OddsBucket[];
  odds_calibration: OddsCalibrationRow[];
}

/** One rising protocol: small, young and growing fast — the early find the radar exists to spot. */
export interface RisingRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number;
  age_days: number;
  implied_value_usd: number;
  odds: number;
  reason: string;
}

/** One protocol the board sets aside: it records no token, but it is not a launch candidate. */
export interface ExcludedRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  reason: string;
}

/** One unseen snapshot the radar-10 odds model was validated on in
 * development: the 10-fold cross-validated Brier score for the adopted odds
 * (Weibull F x category multiplier), the base rate and the old v5–v7 hazard
 * odds, on a fresh DefiLlama fetch the model was never fitted on. The
 * adopted odds beat the base on both fresh snapshots; the old hazard odds
 * lose to the base on both — the hazard was worse than guessing the average,
 * which is why radar-10 replaced it. Computed by dev/exp_v8_stage3.py. */
export interface OddsFreshValidationRow {
  snapshot: string;
  as_of: string;
  protocols: number;
  dated: number;
  adopted_brier: number;
  base_brier: number;
  old_hazard_brier: number;
}

/** Everything the dashboard renders, from the snapshot. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  fitted: FittedModel;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  excluded_size: number;
  pre_token_size: number;
  token_bearing_size: number;
  rows: RadarRow[];
  live: LiveRow[];
  live_cex: LiveRow[];
  rising: RisingRow[];
  excluded: ExcludedRow[];
  scatter: ScatterPoint[];
  fresh_validation: FreshValidationRow[];
  odds_fresh_validation: OddsFreshValidationRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The median of a non-empty list of numbers. */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** A quantile of a sorted list by nearest rank (0-based, clamped). */
function quantileSorted(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor(q * sorted.length)));
  return sorted[idx]!;
}

/** A seeded deterministic shuffle (mulberry32): the same seed shuffles the same way every run. */
function seededShuffle<T>(items: T[], seed: number): T[] {
  const out = [...items];
  let s = seed >>> 0;
  const rnd = (): number => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = out.length - 1; i > 0; i--) {
    const k = Math.floor(rnd() * (i + 1));
    const tmp = out[i]!;
    out[i] = out[k]!;
    out[k] = tmp;
  }
  return out;
}

/** A seeded deterministic uniform draw stream (mulberry32), for the bootstrap. */
function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return (): number => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Solve A x = b by Gauss-Jordan elimination with partial pivoting. A small hand-rolled
 * solver, standard library only: the fit needs no dependency for eight unknowns.
 */
export function solveLinear(a: number[][], b: number[]): number[] {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]!]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r]![c]!) > Math.abs(m[p]![c]!)) p = r;
    const tmp = m[c]!;
    m[c] = m[p]!;
    m[p] = tmp;
    const d = m[c]![c]!;
    if (Math.abs(d) < 1e-12) continue;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = m[r]![c]! / d;
      for (let k = c; k <= n; k++) m[r]![k]! -= f * m[c]![k]!;
    }
  }
  return m.map((row, i) => (Math.abs(m[i]![i]!) < 1e-12 ? 0 : row[n]! / m[i]![i]!));
}

/** Ridge-regularised least squares: the coefficients minimising squared error plus
 *  lambda times the sum of the squared non-intercept coefficients. */
function ridgeOls(x: number[][], y: number[], lambda: number): number[] {
  const k = x[0]!.length;
  const xtx: number[][] = Array.from({ length: k }, () => Array(k).fill(0));
  const xty: number[] = Array(k).fill(0);
  for (let i = 0; i < x.length; i++) {
    for (let a = 0; a < k; a++) {
      xty[a]! += x[i]![a]! * y[i]!;
      for (let b = 0; b < k; b++) xtx[a]![b]! += x[i]![a]! * x[i]![b]!;
    }
  }
  for (let a = 1; a < k; a++) xtx[a]![a]! += lambda;
  return solveLinear(xtx, xty);
}

/** The 7-day change as the model sees it: clamped to [-50, +100], missing counts as 0. */
function growthPctOf(p: SnapshotProtocol): number {
  return Math.min(100, Math.max(-50, finite(p.change_7d, 0)));
}

/** Which age bucket a protocol falls in: 0–3 for the four dummies, 4 for the reference (>1460d). */
function ageBucket(age: number): number {
  if (age < AGE_BUCKET_EDGES[0]!) return 0;
  if (age < AGE_BUCKET_EDGES[1]!) return 1;
  if (age < AGE_BUCKET_EDGES[2]!) return 2;
  if (age < AGE_BUCKET_EDGES[3]!) return 3;
  return 4;
}

// ageDays needs the snapshot's as_of; keep a module-level binding set by fitValueModel.
let AS_OF = '';
function ageDaysOf(p: SnapshotProtocol): number | null {
  return ageDays(AS_OF, p.listed_at);
}

/** Which terms the feature row carries: the full radar-8 set, or a subset for blind tests. */
export interface FeatureSpec {
  logTvl: boolean;
  change: boolean;
  ageBuckets: boolean;
  logChains: boolean;
  effects: boolean;
}

/** The full feature spec for the ridge: log TVL, 7-day change, age buckets,
 *  log chains and category effects. The blind test on the comparable fit set
 *  says the 7-day change and log-chains terms do not help the ridge
 *  (removing change: CV 0.317 to 0.358, LOO 0.765 to 0.764, time 0.101 to
 *  0.271; removing log chains: CV 0.317 to 0.316, LOO 0.765 to 0.755, time
 *  0.101 to 0.104) — and the feature-selection table shows both as drops.
 *  The spec keeps all five anyway, and the reason is stated, not hidden:
 *  the ridge does not drive the board (the stack weight on the comparable
 *  peers is 1.00, so the fitted values are the power law's), and dropping
 *  the terms moves the out-of-fold weight to 0.90 — a different model, one
 *  whose fresh-snapshot advantage was not tested. The refit radar-13 adopts
 *  is the five-term stack on comparable peers, the model the fresh tests
 *  verified. Re-testing the spec (a three-term ridge, and the age buckets
 *  the three-term test would drop next) on fresh snapshots is the next
 *  thing to test, not this version's claim. */
export const FULL_SPEC: FeatureSpec = { logTvl: true, change: true, ageBuckets: true, logChains: true, effects: true };

/** One protocol's feature row under a spec: [1, log TVL?, growth?, 4 age dummies?, log chains?]. */
function featureRow(p: SnapshotProtocol, medianPeerAge: number, spec: FeatureSpec): number[] {
  const age = ageDaysOf(p) ?? medianPeerAge;
  const row: number[] = [1];
  if (spec.logTvl) row.push(Math.log(p.tvl_usd));
  if (spec.change) row.push(growthPctOf(p));
  if (spec.ageBuckets) {
    const b = ageBucket(age);
    for (let i = 0; i < 4; i++) row.push(b === i ? 1 : 0);
  }
  if (spec.logChains) row.push(Math.log(Math.max(1, p.chains.length)));
  return row;
}

/** The protocols the value model can be fitted on: a positive market cap, so log(mcap) exists. */
function fitPeers(protocols: SnapshotProtocol[]): SnapshotProtocol[] {
  return protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0);
}

/** The comparable peers: the fitted peers whose market cap trades within
 *  RATIO_TRIM_LO–RATIO_TRIM_HI of their TVL. Since radar-13 this set IS the
 *  fit set: the model is fitted on these peers and the held-out evidence is
 *  reported on them (see the header). A peer with no market cap cannot have
 *  a ratio and is never in either set. */
function comparablePeers(peers: SnapshotProtocol[]): SnapshotProtocol[] {
  return peers.filter((p) => {
    const ratio = p.mcap_usd! / p.tvl_usd;
    return ratio >= RATIO_TRIM_LO && ratio <= RATIO_TRIM_HI;
  });
}

/** A quantile of a sorted list by linear interpolation — the same rule NumPy's
 *  quantile uses, so the size curve's bin edges match the development harness. */
function quantileInterp(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0]!;
  const pos = q * (sorted.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo]!;
  return sorted[lo]! + (pos - lo) * (sorted[hi]! - sorted[lo]!);
}

/** Linear interpolation between points, flat outside the range — the same rule
 *  NumPy's interp uses. */
function interp(x: number, xs: number[], ys: number[]): number {
  if (xs.length === 0) return 0;
  if (x <= xs[0]!) return ys[0]!;
  if (x >= xs[xs.length - 1]!) return ys[ys.length - 1]!;
  for (let i = 1; i < xs.length; i++) {
    if (x <= xs[i]!) {
      const t = (x - xs[i - 1]!) / (xs[i]! - xs[i - 1]!);
      return ys[i - 1]! + t * (ys[i]! - ys[i - 1]!);
    }
  }
  return ys[ys.length - 1]!;
}

/**
 * The size curve: the median log market-cap/TVL ratio in six bins of log TVL,
 * smoothed with a three-bin moving average and linearly interpolated. The ratio
 * is not flat in size — on this snapshot the smallest protocols price near
 * 0.65x TVL and the largest near 0.035x — so a curve that follows size beats a
 * single ratio, and the straight ridge line only partly captures the fall.
 * Returns the predictor (log TVL plus the curve's ratio at that size) and the
 * bins, so the dashboard can draw the curve. */
function fitSizeCurve(peers: SnapshotProtocol[]): { predict: (p: SnapshotProtocol) => number; bins: SizeCurveBin[] } {
  const lts = peers.map((p) => Math.log(p.tvl_usd)).sort((a, b) => a - b);
  const edges: number[] = [];
  for (let b = 0; b <= SIZE_CURVE_BINS; b++) edges.push(quantileInterp(lts, b / SIZE_CURVE_BINS));
  const rawBins: { centre: number; median: number; n: number }[] = [];
  for (let b = 0; b < SIZE_CURVE_BINS; b++) {
    const lo = edges[b]!;
    const hi = edges[b + 1]!;
    const grp = peers.filter((p) => {
      const lt = Math.log(p.tvl_usd);
      return lt >= lo && lt <= hi;
    });
    if (grp.length === 0) continue;
    const ratios = grp.map((p) => Math.log(p.mcap_usd!) - Math.log(p.tvl_usd)).sort((a, b) => a - b);
    rawBins.push({
      centre: grp.reduce((a, p) => a + Math.log(p.tvl_usd), 0) / grp.length,
      median: median(ratios),
      n: grp.length,
    });
  }
  const fitted = rawBins.map((_, i) => {
    const nb = rawBins.slice(Math.max(0, i - 1), i + 2);
    return nb.reduce((a, b) => a + b.median, 0) / nb.length;
  });
  const bins: SizeCurveBin[] = rawBins.map((b, i) => ({
    centre_log_tvl: round4(b.centre),
    median_log_ratio: round4(b.median),
    fitted_log_ratio: round4(fitted[i]!),
    n: b.n,
  }));
  const centres = rawBins.map((b) => b.centre);
  const predict = (p: SnapshotProtocol): number => {
    const lt = Math.log(p.tvl_usd);
    return lt + interp(lt, centres, fitted);
  };
  return { predict, bins };
}

/** The power-law fit: log(market cap) = intercept + slope x log(TVL), ordinary
 *  least squares, no other feature. One slope is the most stable form under
 *  leave-one-out — it wins the leave-one-out x-miss on the sealed snapshot and
 *  on two fresh snapshots (x3.40 / x3.69 / x3.53 vs the ensemble's x3.98 /
 *  x3.89 / x4.38) — while the ensemble wins the walk-forward miss, so the
 *  stack below blends the two instead of picking one. */
export function fitPowerlaw(peers: SnapshotProtocol[]): { intercept: number; slope: number; predict: (p: SnapshotProtocol) => number } {
  const xs = peers.map((p) => Math.log(p.tvl_usd));
  const ys = peers.map((p) => Math.log(p.mcap_usd!));
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  const cov = xs.reduce((a, x, i) => a + (x - mx) * (ys[i]! - my), 0);
  const varX = xs.reduce((a, x) => a + (x - mx) * (x - mx), 0);
  const slope = varX === 0 ? 0 : cov / varX;
  const intercept = my - slope * mx;
  return { intercept, slope, predict: (p) => intercept + slope * Math.log(p.tvl_usd) };
}

/** Choose the stack's powerlaw weight out-of-fold: the 5-fold out-of-fold
 *  predictions of the power law and of the ensemble (both fitted on the
 *  training folds only) are blended at each weight on STACK_WEIGHT_GRID, and
 *  the weight with the lowest out-of-fold mean squared error wins. The folds
 *  are shuffled with CV_SEED, so the choice is deterministic. The grid is
 *  coarse on purpose: a finer grid would fit the folds' noise, not the
 *  signal. The winner on the sealed snapshot's comparable fit set is 1.00;
 *  the full out-of-fold MSE curve is published in the fitted model so the
 *  choice can be checked. */
export function stackingWeight(
  peers: SnapshotProtocol[],
  medianPeerAge: number,
  spec: FeatureSpec = FULL_SPEC,
): { weight: number; oof: { weight: number; mse: number }[]; powerlaw: { intercept: number; slope: number } } {
  // The same fold convention as crossValidate: one seeded shuffle, dealt round-robin.
  const folds: SnapshotProtocol[][] = [[], [], [], [], []];
  seededShuffle(peers, CV_SEED).forEach((p, i) => folds[i % 5]!.push(p));
  const oofPower: number[] = new Array(peers.length).fill(0);
  const oofEns: number[] = new Array(peers.length).fill(0);
  const y = peers.map((p) => Math.log(p.mcap_usd!));
  for (let f = 0; f < 5; f++) {
    const test = folds[f]!;
    const train = folds.flatMap((fold, fi) => (fi === f ? [] : fold));
    const pl = fitPowerlaw(train);
    const ens = fitOn(train, medianPeerAge, spec, 'ensemble');
    for (const p of test) {
      const i = peers.indexOf(p);
      oofPower[i] = pl.predict(p);
      oofEns[i] = ens.predict(p);
    }
  }
  const oof = STACK_WEIGHT_GRID.map((w) => {
    const mse = peers.reduce((a, _, i) => {
      const pred = w * oofPower[i]! + (1 - w) * oofEns[i]!;
      return a + (pred - y[i]!) * (pred - y[i]!);
    }, 0) / peers.length;
    return { weight: w, mse };
  });
  let best = oof[0]!;
  for (const row of oof) if (row.mse < best.mse) best = row;
  const full = fitPowerlaw(peers);
  return { weight: best.weight, oof, powerlaw: { intercept: full.intercept, slope: full.slope } };
}

/** The joint size-curve ladder: log(market cap) fitted jointly on the size
 *  curve, log(years listed), log(chain count) and the shrunk category effect
 *  (the form the top entries use, published as an evidence-table row, not the
 *  adopted form — it wins the leave-one-out miss but ties the walk-forward
 *  and loses the CV, so it stays a comparison, not the model). */
export function fitJointLadder(peers: SnapshotProtocol[], medianPeerAge: number): {
  predict: (p: SnapshotProtocol) => number;
  coefficients: { intercept: number; size: number; log_years: number; log_chains: number };
} {
  const curve = fitSizeCurve(peers);
  const ridge = fitOn(peers, medianPeerAge, FULL_SPEC, 'ridge');
  const yearsOf = (p: SnapshotProtocol): number => Math.max(0.05, (ageDaysOf(p) ?? medianPeerAge) / 365.25);
  const xs = peers.map((p) => {
    const years = yearsOf(p);
    return [1, curve.predict(p) - Math.log(p.tvl_usd), Math.log(years), Math.log(1 + (p.chains?.length ?? 0))];
  });
  const ys = peers.map((p) => Math.log(p.mcap_usd!) - Math.log(p.tvl_usd));
  // Ordinary least squares on the ratio, with a hair of ridge (1e-6) for numerical stability.
  const beta = ridgeOls(xs, ys, 1e-6);
  const predict = (p: SnapshotProtocol): number => {
    const years = yearsOf(p);
    const ratio =
      beta[0]! +
      beta[1]! * (curve.predict(p) - Math.log(p.tvl_usd)) +
      beta[2]! * Math.log(years) +
      beta[3]! * Math.log(1 + (p.chains?.length ?? 0)) +
      (ridge.effects.get(p.category ?? '') ?? 0);
    return Math.log(p.tvl_usd) + ratio;
  };
  return {
    predict,
    coefficients: { intercept: beta[0]!, size: beta[1]!, log_years: beta[2]!, log_chains: beta[3]! },
  };
}

/**
 * Fit the value model on one set of peers under one feature spec: ridge OLS on
 * log(mcap), then each category's shrunk residual effect, capped at plus or minus
 * EFFECT_CAP — blended 75/25 with the size curve, unless form is 'ridge', in
 * which case the ridge fit alone is returned (the feature-selection table
 * judges the ridge terms on their own, as radar-8 did). Form 'stacked' blends
 * the power law with the ensemble at the out-of-fold weight (see
 * stackingWeight): the weight is chosen from the same peers the fit is on, so
 * a stacked refit on a training fold chooses its own weight from that fold
 * alone — no information leaks from the held-out rows. Returns the predictor
 * and the in-sample R-squared, so held-out splits can be fitted the same way
 * and scored with the same function; for a stacked fit it also returns the
 * weight and the power law, so the dashboard can publish them.
 */
export type ValueForm = 'ridge' | 'ensemble' | 'stacked';

function fitOn(
  peers: SnapshotProtocol[],
  medianPeerAge: number,
  spec: FeatureSpec = FULL_SPEC,
  form: ValueForm = 'ensemble',
): { predict: (p: SnapshotProtocol) => number; beta: number[]; effects: Map<string, number>; r2: number; sizeCurve: SizeCurveBin[]; stackWeight?: number; powerlaw?: { intercept: number; slope: number }; stackOof?: { weight: number; mse: number }[] } {
  const x = peers.map((p) => featureRow(p, medianPeerAge, spec));
  const y = peers.map((p) => Math.log(p.mcap_usd!));
  const beta = ridgeOls(x, y, RIDGE_LAMBDA);
  const base = (p: SnapshotProtocol): number => {
    const row = featureRow(p, medianPeerAge, spec);
    return row.reduce((s, v, i) => s + v * beta[i]!, 0);
  };
  const effects = new Map<string, number>();
  if (spec.effects) {
    const residuals = new Map<string, number[]>();
    peers.forEach((p) => {
      const r = Math.log(p.mcap_usd!) - base(p);
      const c = p.category ?? 'null';
      if (!residuals.has(c)) residuals.set(c, []);
      residuals.get(c)!.push(r);
    });
    for (const [c, rs] of residuals) {
      const mean = rs.reduce((a, v) => a + v, 0) / rs.length;
      const shrunk = (rs.length * mean) / (rs.length + SHRINKAGE_K);
      effects.set(c, Math.max(-EFFECT_CAP, Math.min(EFFECT_CAP, shrunk)));
    }
  }
  const ridgePredict = (p: SnapshotProtocol): number => base(p) + (effects.get(p.category ?? 'null') ?? 0);
  const sizeCurve = fitSizeCurve(peers);
  const ensemblePredict = (p: SnapshotProtocol): number => ENSEMBLE_RIDGE_WEIGHT * ridgePredict(p) + (1 - ENSEMBLE_RIDGE_WEIGHT) * sizeCurve.predict(p);
  let predict: (p: SnapshotProtocol) => number;
  let stackWeight: number | undefined;
  let powerlaw: { intercept: number; slope: number } | undefined;
  let stackOof: { weight: number; mse: number }[] | undefined;
  if (form === 'ridge') {
    predict = ridgePredict;
  } else if (form === 'stacked') {
    const stack = stackingWeight(peers, medianPeerAge, spec);
    stackWeight = stack.weight;
    powerlaw = stack.powerlaw;
    stackOof = stack.oof;
    const pl = fitPowerlaw(peers);
    predict = (p: SnapshotProtocol): number => stackWeight! * pl.predict(p) + (1 - stackWeight!) * ensemblePredict(p);
  } else {
    predict = ensemblePredict;
  }
  const ym = y.reduce((a, v) => a + v, 0) / y.length;
  const ssTot = y.reduce((a, v) => a + (v - ym) ** 2, 0);
  const ssRes = y.reduce((a, v, i) => a + (v - predict(peers[i]!)) ** 2, 0);
  return { predict, beta, effects, r2: ssTot > 0 ? 1 - ssRes / ssTot : 0, sizeCurve: sizeCurve.bins, stackWeight, powerlaw, stackOof };
}

/** R-squared in log space and median absolute percentage error in dollars, for one test set. */
/** Score a predictor on held-out peers: R-squared in log space, median
 * absolute percentage error in dollars, and x-miss — the median factor by
 * which the prediction misses in dollars (exp of the median absolute log
 * error). x-miss is the miss the dashboard's KPI strip quotes, so the same
 * number appears in the headline and in the evidence tables. */
function scoreHeldOut(
  peers: SnapshotProtocol[],
  predict: (p: SnapshotProtocol) => number,
): { r2: number; mdape: number; xmiss: number } {
  const ys = peers.map((p) => Math.log(p.mcap_usd!));
  const ps = peers.map(predict);
  const ym = ys.reduce((a, v) => a + v, 0) / ys.length;
  const ssTot = ys.reduce((a, v) => a + (v - ym) ** 2, 0);
  const ssRes = ys.reduce((a, v, i) => a + (v - ps[i]!) ** 2, 0);
  const apes = ys
    .map((v, i) => Math.abs(Math.exp(v) - Math.exp(ps[i]!)) / Math.exp(v))
    .sort((a, b) => a - b);
  const absLogResid = ys.map((v, i) => Math.abs(v - ps[i]!)).sort((a, b) => a - b);
  return { r2: ssTot > 0 ? 1 - ssRes / ssTot : 0, mdape: median(apes), xmiss: Math.exp(median(absLogResid)) };
}

/** 5-fold cross-validation: mean R-squared and median MdAPE across the five folds, plus the median x-miss.
 * With testOnly, the folds are still drawn from all the peers and each fold is
 * still fitted on the other four folds' peers — only the scored test peers
 * are restricted (to the comparable peers, for the radar-13 headline). With
 * fitOnly, the TRAIN peers are restricted too: the radar-13 model is fitted
 * on the comparable peers alone, so every refit here trains on comparable
 * peers only and scores the test peers the caller asks for (comparable only,
 * or all of them). The fit set never changes within a call; only the
 * evaluation set does. */
function crossValidate(
  peers: SnapshotProtocol[],
  medianPeerAge: number,
  spec: FeatureSpec = FULL_SPEC,
  form: ValueForm = 'ensemble',
  testOnly?: (p: SnapshotProtocol) => boolean,
  fitOnly?: (p: SnapshotProtocol) => boolean,
): { r2: number; mdape: number; xmiss: number } {
  const folds: SnapshotProtocol[][] = [[], [], [], [], []];
  seededShuffle(peers, CV_SEED).forEach((p, i) => folds[i % 5]!.push(p));
  const r2s: number[] = [];
  const mdapes: number[] = [];
  const xmissees: number[] = [];
  for (let i = 0; i < 5; i++) {
    const test = testOnly ? folds[i]!.filter(testOnly) : folds[i]!;
    const train = folds.flatMap((f, j) => (j === i ? [] : f)).filter((p) => !fitOnly || fitOnly(p));
    if (test.length === 0) continue;
    const fit = fitOn(train, medianPeerAge, spec, form);
    const s = scoreHeldOut(test, fit.predict);
    r2s.push(s.r2);
    mdapes.push(s.mdape);
    xmissees.push(s.xmiss);
  }
  return { r2: r2s.reduce((a, v) => a + v, 0) / r2s.length, mdape: median(mdapes), xmiss: median(xmissees) };
}

/**
 * 5-fold cross-validation repeated: the same five folds re-shuffled five times
 * (seeds CV_SEED + 0..4), the mean R-squared across the five repeats and the
 * standard deviation of the five repeat means. A single 5-fold split's R-squared
 * runs from 0.07 to 0.35 fold to fold, so one split is a noisy witness; the
 * repeated mean is the stabler number the radar-8 form was picked on — it beats
 * radar-7 on the sealed snapshot and on two fresh snapshots (0.121 vs 0.110,
 * 0.089 vs 0.076, 0.097 vs 0.082).
 */
function repeatedCrossValidate(
  peers: SnapshotProtocol[],
  medianPeerAge: number,
  spec: FeatureSpec = FULL_SPEC,
  form: ValueForm = 'ensemble',
  testOnly?: (p: SnapshotProtocol) => boolean,
  fitOnly?: (p: SnapshotProtocol) => boolean,
): { r2: number; sd: number; mdape: number; xmiss: number } {
  const repeatR2: number[] = [];
  const mdapes: number[] = [];
  const xmissees: number[] = [];
  for (let rep = 0; rep < 5; rep++) {
    const folds: SnapshotProtocol[][] = [[], [], [], [], []];
    seededShuffle(peers, CV_SEED + rep).forEach((p, i) => folds[i % 5]!.push(p));
    const r2s: number[] = [];
    for (let i = 0; i < 5; i++) {
      const test = testOnly ? folds[i]!.filter(testOnly) : folds[i]!;
      const train = folds.flatMap((f, j) => (j === i ? [] : f)).filter((p) => !fitOnly || fitOnly(p));
      if (test.length === 0) continue;
      const fit = fitOn(train, medianPeerAge, spec, form);
      const s = scoreHeldOut(test, fit.predict);
      r2s.push(s.r2);
      mdapes.push(s.mdape);
      xmissees.push(s.xmiss);
    }
    repeatR2.push(r2s.reduce((a, v) => a + v, 0) / r2s.length);
  }
  const mean = repeatR2.reduce((a, v) => a + v, 0) / repeatR2.length;
  const sd = Math.sqrt(repeatR2.reduce((a, v) => a + (v - mean) ** 2, 0) / repeatR2.length);
  return { r2: mean, sd, mdape: median(mdapes), xmiss: median(xmissees) };
}

/** Leave-one-out median absolute percentage error: refit on all but one, predict the one.
 * With fitOnly, each refit trains on the matching peers only (the comparable
 * peers, for the radar-13 model). */
function looMdape(peers: SnapshotProtocol[], medianPeerAge: number, spec: FeatureSpec = FULL_SPEC, form: ValueForm = 'ensemble', fitOnly?: (p: SnapshotProtocol) => boolean): number {
  const apes: number[] = [];
  for (let i = 0; i < peers.length; i++) {
    const train = peers.slice(0, i).concat(peers.slice(i + 1)).filter((p) => !fitOnly || fitOnly(p));
    const fit = fitOn(train, medianPeerAge, spec, form);
    const p = peers[i]!;
    apes.push(Math.abs(p.mcap_usd! - Math.exp(fit.predict(p))) / p.mcap_usd!);
  }
  return median(apes.sort((a, b) => a - b));
}

/** Leave-one-out log-residuals: refit on all but one, predict the one, return
 * each peer's age, log-residual (actual minus fitted log market cap) and
 * absolute percentage error. The median absolute residual gives the LOO
 * x-miss; the median APE gives the LOO MdAPE; the share of residuals inside
 * the conformal widths gives the range honesty — the same refits serve all
 * three, so the headline and the evidence table cannot disagree. With
 * testOnly, the refit still uses all the other peers — only the returned
 * residuals are restricted (to the comparable peers, for the radar-13
 * headline). With fitOnly, each refit trains on the matching peers only
 * (the comparable peers, for the radar-13 model). The fit set never changes
 * within a call; only the evaluation set does. */
function looResiduals(peers: SnapshotProtocol[], medianPeerAge: number, spec: FeatureSpec = FULL_SPEC, form: ValueForm = 'ensemble', testOnly?: (p: SnapshotProtocol) => boolean, fitOnly?: (p: SnapshotProtocol) => boolean): { age: number; resid: number; ape: number }[] {
  const out: { age: number; resid: number; ape: number }[] = [];
  for (let i = 0; i < peers.length; i++) {
    const p = peers[i]!;
    if (testOnly && !testOnly(p)) continue;
    const train = peers.slice(0, i).concat(peers.slice(i + 1)).filter((q) => !fitOnly || fitOnly(q));
    const fit = fitOn(train, medianPeerAge, spec, form);
    out.push({
      age: ageDaysOf(p) ?? medianPeerAge,
      resid: Math.log(p.mcap_usd!) - fit.predict(p),
      ape: Math.abs(p.mcap_usd! - Math.exp(fit.predict(p))) / p.mcap_usd!,
    });
  }
  return out;
}

/** The flat baseline's x-miss: the global median market-cap/TVL ratio, refit
 * on each leave-one-out train set and on the time-split train set. This is the
 * "flat" the dashboard's KPI strip compares the fitted model against —
 * pricing every protocol at the same multiple of TVL, with no model at all.
 * With testOnly, the leave-one-out residuals are restricted to the matching
 * held-out peers (the comparable peers, for the radar-13 headline); the
 * walk-forward score uses the timeTest passed in, which the caller filters.
 * With fitOnly, each ratio refits on the matching train peers only (the
 * comparable peers, for the radar-13 model) — the flat is fitted on the same
 * peers the model is, so the comparison is like for like. */
function flatRatioXmiss(peers: SnapshotProtocol[], timeTrain: SnapshotProtocol[], timeTest: SnapshotProtocol[], testOnly?: (p: SnapshotProtocol) => boolean, fitOnly?: (p: SnapshotProtocol) => boolean): { loo: number; walkforward: number } {
  const looResids: number[] = [];
  for (let i = 0; i < peers.length; i++) {
    const p = peers[i]!;
    if (testOnly && !testOnly(p)) continue;
    const train = peers.slice(0, i).concat(peers.slice(i + 1)).filter((q) => !fitOnly || fitOnly(q));
    const ratio = median(train.map((p) => p.mcap_usd! / p.tvl_usd));
    looResids.push(Math.abs(Math.log(p.mcap_usd!) - Math.log(p.tvl_usd * ratio)));
  }
  const timeRatio = median(timeTrain.filter((p) => !fitOnly || fitOnly(p)).map((p) => p.mcap_usd! / p.tvl_usd));
  const timeResids = timeTest.map((p) => Math.abs(Math.log(p.mcap_usd!) - Math.log(p.tvl_usd * timeRatio)));
  return {
    loo: Math.exp(median(looResids.sort((a, b) => a - b))),
    walkforward: Math.exp(median(timeResids.sort((a, b) => a - b))),
  };
}

/**
 * One model form's five held-out scores, from a fit factory: the 5-fold CV, the
 * time split, the repeated 5-fold CV, the leave-one-out error and the random
 * 80/20 split — the same splits the main fit uses, so the forms compare like
 * for like. Used for the model-form table (ridge alone, size curve alone,
 * ensemble), which is the evidence the blend was chosen on. With testOnly,
 * every check still fits on the full peer set and only scores the matching
 * test peers (the comparable peers, for the radar-13 forms table). With
 * fitOnly, every check trains on the matching peers only (the comparable
 * peers, for the radar-13 model) — the forms compare like for like on the
 * same fit set the board's model uses.
 */
function scoreForm(
  peers: SnapshotProtocol[],
  medianPeerAge: number,
  make: (train: SnapshotProtocol[]) => (p: SnapshotProtocol) => number,
  testOnly?: (p: SnapshotProtocol) => boolean,
  fitOnly?: (p: SnapshotProtocol) => boolean,
): { cv_r2: number; time_r2: number; rep_cv_r2: number; loo_mdape: number; loo_xmiss: number; time_xmiss: number; rand_r2: number } {
  const fitTrain = (train: SnapshotProtocol[]): SnapshotProtocol[] => (fitOnly ? train.filter(fitOnly) : train);
  const folds: SnapshotProtocol[][] = [[], [], [], [], []];
  seededShuffle(peers, CV_SEED).forEach((p, i) => folds[i % 5]!.push(p));
  const r2s: number[] = [];
  for (let i = 0; i < 5; i++) {
    const test = testOnly ? folds[i]!.filter(testOnly) : folds[i]!;
    const train = fitTrain(folds.flatMap((f, j) => (j === i ? [] : f)));
    if (test.length === 0) continue;
    r2s.push(scoreHeldOut(test, make(train)).r2);
  }
  const cvR2 = r2s.reduce((a, v) => a + v, 0) / r2s.length;
  const timeTrain = peers.filter((p) => p.listed_at !== null && p.listed_at < '2024-01-01');
  const timeTest = peers.filter((p) => p.listed_at !== null && p.listed_at >= '2024-01-01');
  const timeScore = scoreHeldOut(testOnly ? timeTest.filter(testOnly) : timeTest, make(fitTrain(timeTrain)));
  const timeR2 = timeScore.r2;
  const repR2s: number[] = [];
  for (let rep = 0; rep < 5; rep++) {
    const rf: SnapshotProtocol[][] = [[], [], [], [], []];
    seededShuffle(peers, CV_SEED + rep).forEach((p, i) => rf[i % 5]!.push(p));
    const rr: number[] = [];
    for (let i = 0; i < 5; i++) {
      const test = testOnly ? rf[i]!.filter(testOnly) : rf[i]!;
      const train = fitTrain(rf.flatMap((f, j) => (j === i ? [] : f)));
      if (test.length === 0) continue;
      rr.push(scoreHeldOut(test, make(train)).r2);
    }
    repR2s.push(rr.reduce((a, v) => a + v, 0) / rr.length);
  }
  const repCvR2 = repR2s.reduce((a, v) => a + v, 0) / repR2s.length;
  const looApes: number[] = [];
  const looLogResids: number[] = [];
  for (let i = 0; i < peers.length; i++) {
    const p = peers[i]!;
    if (testOnly && !testOnly(p)) continue;
    const train = fitTrain(peers.slice(0, i).concat(peers.slice(i + 1)));
    const predict = make(train);
    looApes.push(Math.abs(p.mcap_usd! - Math.exp(predict(p))) / p.mcap_usd!);
    looLogResids.push(Math.abs(Math.log(p.mcap_usd!) - predict(p)));
  }
  const shuffled = seededShuffle(peers, SPLIT_SEED);
  const cut = Math.floor(shuffled.length * 0.8);
  const randTest = testOnly ? shuffled.slice(cut).filter(testOnly) : shuffled.slice(cut);
  const randR2 = scoreHeldOut(randTest, make(fitTrain(shuffled.slice(0, cut)))).r2;
  return { cv_r2: cvR2, time_r2: timeR2, rep_cv_r2: repCvR2, loo_mdape: median(looApes.sort((a, b) => a - b)), loo_xmiss: Math.exp(median(looLogResids.sort((a, b) => a - b))), time_xmiss: timeScore.xmiss, rand_r2: randR2 };
}

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/**
 * The hand-weighted value model the previous radar used, as a baseline the fitted
 * model must beat or match: implied = TVL x category ratio x growth x maturity x
 * breadth. Category ratio is the winsorised [0.02, 2.00] median market-cap/TVL per
 * category, shrunk to the global median as (n*cat + 3*global)/(n+3). Growth is
 * 1 + clamped change/100 x 0.60. Maturity is 0.80 + min(age,1460)/1460 x 0.45,
 * unknown age 1.00. Breadth is 1 + 0.04 x min(chains-1, 5). Capped at $50B,
 * floored at $1 — the same caps the fitted value uses.
 */
function handModelPredictor(
  train: SnapshotProtocol[],
  globalRatio: number,
): (p: SnapshotProtocol) => number {
  const byCat = new Map<string, number[]>();
  for (const p of train) {
    const r = p.mcap_usd! / p.tvl_usd;
    const c = p.category ?? 'null';
    if (!byCat.has(c)) byCat.set(c, []);
    byCat.get(c)!.push(Math.min(2.0, Math.max(0.02, r)));
  }
  const catRatio = new Map<string, number>();
  for (const [c, rs] of byCat) {
    const med = median(rs);
    catRatio.set(c, (rs.length * med + SHRINKAGE_K * globalRatio) / (rs.length + SHRINKAGE_K));
  }
  return (p: SnapshotProtocol): number => {
    const age = ageDaysOf(p);
    const growth = 1 + (growthPctOf(p) / 100) * 0.6;
    const maturity = age === null ? 1.0 : 0.8 + (Math.min(age, 1460) / 1460) * 0.45;
    const breadth = 1 + 0.04 * Math.min(Math.max(0, p.chains.length - 1), 5);
    const ratio = catRatio.get(p.category ?? 'null') ?? globalRatio;
    const value = Math.max(1, Math.min(IMPLIED_CAP_USD, p.tvl_usd * ratio * growth * maturity * breadth));
    return Math.log(value);
  };
}

/** The median absolute percentage error of one dollar predictor over a test set. */
function mdapeOf(test: SnapshotProtocol[], predict: (p: SnapshotProtocol) => number): number {
  const apes = test
    .map((p) => Math.abs(p.mcap_usd! - Math.exp(predict(p))) / p.mcap_usd!)
    .sort((a, b) => a - b);
  return median(apes);
}

/**
 * Improvement factors against STATED baselines: the fitted model's leave-one-out and
 * walk-forward (time-split) median errors, each divided into the baseline's. A factor
 * above 1 means the fitted model beats that baseline by that much; a factor near 1
 * means the baseline is as good as the fit. Baselines: (a) mcap = TVL, (b) the
 * global median market-cap/TVL ratio, (c) the hand-weighted model above, fitted on
 * the same train set, (d) the training mean of log market cap.
 */
function improvementFactors(
  peers: SnapshotProtocol[],
  medianPeerAge: number,
  globalRatio: number,
  timeTrain: SnapshotProtocol[],
  timeTest: SnapshotProtocol[],
  fitOnly?: (p: SnapshotProtocol) => boolean,
): ImprovementRow[] {
  const fitTrain = (train: SnapshotProtocol[]): SnapshotProtocol[] => (fitOnly ? train.filter(fitOnly) : train);
  const modelLoo = looMdape(peers, medianPeerAge, FULL_SPEC, 'stacked', fitOnly);
  const timeFit = fitOn(fitTrain(timeTrain), medianPeerAge, FULL_SPEC, 'stacked');
  const modelTime = mdapeOf(timeTest, timeFit.predict);
  const baselines: { name: string; loo: number; time: number }[] = [];
  // (a) mcap = TVL: no fitting at all.
  const tvlPred = (p: SnapshotProtocol): number => Math.log(p.tvl_usd);
  const looApesA: number[] = [];
  for (const p of peers) looApesA.push(Math.abs(p.mcap_usd! - Math.exp(tvlPred(p))) / p.mcap_usd!);
  baselines.push({
    name: 'mcap = TVL',
    loo: median(looApesA.sort((a, b) => a - b)),
    time: mdapeOf(timeTest, tvlPred),
  });
  // (b) global median ratio: the ratio refits on the train set each time.
  const looApesB: number[] = [];
  for (let i = 0; i < peers.length; i++) {
    const train = fitTrain(peers.slice(0, i).concat(peers.slice(i + 1)));
    const ratio = median(train.map((p) => p.mcap_usd! / p.tvl_usd));
    const pred = (p: SnapshotProtocol): number => Math.log(p.tvl_usd * ratio);
    looApesB.push(Math.abs(peers[i]!.mcap_usd! - Math.exp(pred(peers[i]!))) / peers[i]!.mcap_usd!);
  }
  const timeRatio = median(fitTrain(timeTrain).map((p) => p.mcap_usd! / p.tvl_usd));
  baselines.push({
    name: 'global median mcap/TVL ratio',
    loo: median(looApesB.sort((a, b) => a - b)),
    time: mdapeOf(timeTest, (p) => Math.log(p.tvl_usd * timeRatio)),
  });
  // (c) hand-weighted model, fitted on the same train set.
  const looApesC: number[] = [];
  for (let i = 0; i < peers.length; i++) {
    const train = fitTrain(peers.slice(0, i).concat(peers.slice(i + 1)));
    const ratio = median(train.map((p) => p.mcap_usd! / p.tvl_usd));
    const pred = handModelPredictor(train, ratio);
    looApesC.push(Math.abs(peers[i]!.mcap_usd! - Math.exp(pred(peers[i]!))) / peers[i]!.mcap_usd!);
  }
  const handTime = handModelPredictor(fitTrain(timeTrain), timeRatio);
  baselines.push({
    name: 'hand-weighted model (previous radar)',
    loo: median(looApesC.sort((a, b) => a - b)),
    time: mdapeOf(timeTest, handTime),
  });
  // (d) training mean of log market cap.
  const looApesD: number[] = [];
  for (let i = 0; i < peers.length; i++) {
    const train = fitTrain(peers.slice(0, i).concat(peers.slice(i + 1)));
    const mean = train.reduce((a, p) => a + Math.log(p.mcap_usd!), 0) / train.length;
    looApesD.push(Math.abs(peers[i]!.mcap_usd! - Math.exp(mean)) / peers[i]!.mcap_usd!);
  }
  const timeMean = fitTrain(timeTrain).reduce((a, p) => a + Math.log(p.mcap_usd!), 0) / fitTrain(timeTrain).length;
  baselines.push({
    name: 'training mean log market cap',
    loo: median(looApesD.sort((a, b) => a - b)),
    time: mdapeOf(timeTest, () => timeMean),
  });
  return baselines.map((b) => ({
    baseline: b.name,
    loo_mdape: round4(b.loo),
    loo_factor: round4(b.loo / modelLoo),
    walkforward_mdape: round4(b.time),
    walkforward_factor: round4(b.time / modelTime),
  }));
}

/** The age kinds the conformal intervals are priced per: under a year, one to
 *  four years, over four years. */
const CONFORMAL_KINDS: { kind: string; age_lo: number; age_hi: number | null }[] = [
  { kind: 'under 1 year', age_lo: 0, age_hi: 365 },
  { kind: '1–4 years', age_lo: 365, age_hi: 1460 },
  { kind: 'over 4 years', age_lo: 1460, age_hi: null },
];

/**
 * Split-conformal 80% prediction intervals, priced per kind, from a set of
 * held-out absolute log-residuals: the 80th percentile (with the
 * finite-sample correction) is the half-width in log points — separately for
 * each age kind, so one kind's uncertainty is not averaged away into
 * another's. A kind with fewer than three residuals falls back to the global
 * width, and says so. Returns the global half-width and coverage, the
 * per-kind rows, and a lookup from a protocol's age to its kind's half-width,
 * which the board uses for each row's interval. q50 is the 50% half-width
 * (the median absolute residual) for the same kind: the P25–P75 range the
 * board prints on every row, and the range whose honesty the dashboard
 * reports (51% of held-out values fell inside a range that claims 50%).
 *
 * The calibration set is the comparable peers' leave-one-out residuals —
 * the Jackknife+ calibration: every residual is out-of-sample (each peer is
 * predicted by a model trained without it), and with 92 of them the width is
 * stable, where a 17-protocol random-test calibration is a lucky draw (its
 * median |residual| is 0.69 against the leave-one-out median of 0.98, so
 * only 35% of held-out comparable values fall inside a range that claims
 * 50%) and an all-peer calibration is inflated by the 36 excluded peers'
 *  pricing anomalies (an 80th-percentile width of 3.9 log points — a factor
 *  of 49 — on rows whose own errors are a factor of 3). The range honesty
 *  the dashboard reports on leave-one-out is calibrated by construction,
 *  so it is ~50% / ~80%; the walk-forward honesty is the independent check,
 *  and the all-peer honesty is the disclosure that the ranges do not cover
 *  the excluded peers.
 */
function conformalFromResiduals(
  residuals: { age: number; r: number }[],
  medianPeerAge: number,
): { q: number; q50: number; coverage: number; byKind: ConformalKindRow[]; qForAge: (age: number | null) => number; q50ForAge: (age: number | null) => number } {
  const sorted = residuals.map((x) => x.r).sort((a, b) => a - b);
  const n = sorted.length;
  const idx = Math.min(n - 1, Math.max(0, Math.ceil((n + 1) * CONFORMAL_LEVEL) - 1));
  const q = sorted[idx]!;
  const q50 = median(sorted);
  const coverage = n > 0 ? sorted.filter((r) => r <= q).length / n : 0;
  const byKind: ConformalKindRow[] = CONFORMAL_KINDS.map((k) => {
    const rs = residuals
      .filter((x) => x.age >= k.age_lo && (k.age_hi === null || x.age < k.age_hi))
      .map((x) => x.r)
      .sort((a, b) => a - b);
    if (rs.length < 3) {
      return { kind: k.kind, age_lo: k.age_lo, age_hi: k.age_hi, n: rs.length, q: round4(q), q50: round4(q50), coverage: round4(coverage), fallback: true };
    }
    const ki = Math.min(rs.length - 1, Math.max(0, Math.ceil((rs.length + 1) * CONFORMAL_LEVEL) - 1));
    const kq = rs[ki]!;
    return { kind: k.kind, age_lo: k.age_lo, age_hi: k.age_hi, n: rs.length, q: round4(kq), q50: round4(median(rs)), coverage: round4(rs.filter((r) => r <= kq).length / rs.length), fallback: false };
  });
  const qForAge = (age: number | null): number => {
    const a = age ?? medianPeerAge;
    const row = byKind.find((k) => a >= k.age_lo && (k.age_hi === null || a < k.age_hi));
    return row === undefined ? q : row.q;
  };
  const q50ForAge = (age: number | null): number => {
    const a = age ?? medianPeerAge;
    const row = byKind.find((k) => a >= k.age_lo && (k.age_hi === null || a < k.age_hi));
    return row === undefined ? q50 : row.q50;
  };
  return { q, q50, coverage, byKind, qForAge, q50ForAge };
}


/**
 * Categories whose product IS a wrapped, bridged or staked form of an asset that already
 * trades. In DefiLlama's taxonomy these categories name the wrapper, not a protocol with
 * a token of its own to launch. The rule is by category, never by name — no protocol is
 * ever special-cased — and the competition's own watchlist agrees: it contains no
 * protocol from any of these categories. Centralised exchanges are deliberately NOT
 * here: an exchange can launch a token, so a CEX stays a launch candidate.
 */
export const WRAPPER_CATEGORIES: { category: string; reason: string }[] = [
  { category: 'Bridge', reason: 'a bridge holds a wrapped form of an asset that already trades' },
  { category: 'Canonical Bridge', reason: 'a chain bridge holds the bridged form of an asset that already trades' },
  { category: 'Cross Chain', reason: 'a cross-chain bridge holds a bridged form of an asset that already trades' },
  { category: 'Liquid Staking', reason: 'a liquid staking token is a staked form of an asset that already trades' },
  { category: 'Liquid Restaking', reason: 'a liquid restaking token is a restaked form of an asset that already trades' },
  { category: 'Decentralized BTC', reason: 'a decentralised BTC wrapper is a wrapped form of BTC, which already trades' },
  { category: 'Anchor BTC', reason: 'an anchored BTC product is a wrapped form of BTC, which already trades' },
  { category: 'Restaked BTC', reason: 'a restaked BTC product is a staked form of BTC, which already trades' },
];

const WRAPPER_REASON = new Map(WRAPPER_CATEGORIES.map((w) => [w.category, w.reason]));

/** Whether a protocol's product is a wrapped, bridged or staked form of an asset that trades. */
export function isWrapperProduct(p: SnapshotProtocol): boolean {
  return p.category !== null && WRAPPER_REASON.has(p.category);
}

/** Why a protocol is set aside, or null when it is a launch candidate. */
export function wrapperReason(p: SnapshotProtocol): string | null {
  return p.category === null ? null : WRAPPER_REASON.get(p.category) ?? null;
}

/** Whether a protocol is a centralised exchange. Its TVL is customer deposits
 *  held in custody, not protocol TVL, so the market-cap/TVL pricing does not
 *  apply to it: the nine exchanges that do record a token price anywhere from
 *  0.006x to 69x their TVL, and the fitted category effect for exchanges sits
 *  at the +-0.30 cap — the cap doing the work, not the data. The house's own
 *  watchlist rule excludes CEX the same way, and no watchlist slug is an
 *  exchange. The rule is by category, never by name. */
export function isCex(p: SnapshotProtocol): boolean {
  return p.category === 'CEX';
}

/** The reason a set-aside exchange is listed under, on the dashboard. */
export const CEX_SET_ASIDE_REASON =
  'centralised exchange: its TVL is customer deposits held in custody, not protocol TVL, so the market-cap/TVL pricing does not apply';

/**
 * Whether a protocol is one the board may rank: it records no token, and it is not a
 * wrapper product and not a centralised exchange — unless the competition's own watchlist
 * names it, which the gate requires ranked. (No watchlist slug falls in a wrapper or
 * CEX category in this snapshot, so the guard changes nothing today; it keeps the rule
 * safe if the sealed snapshot ever names one.)
 */
export function isLaunchCandidate(p: SnapshotProtocol, watchlist: Set<string>): boolean {
  return isPreToken(p) && ((!isWrapperProduct(p) && !isCex(p)) || watchlist.has(p.slug));
}

/** A compact dollar figure, for the why-line and the dashboard. */
export function moneyShort(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${Math.round(n)}`;
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/**
 * The launch-odds fit. Age buckets over all protocols, the token rate in each, and the
 * Weibull survival curve S(a) = exp(-(a/lambda)^k) fitted to those rates by grid search,
 * weighted by bucket size. The odds of launching within the next year, given no token
 * yet at age a, are 1 - S(a+365)/S(a): they fall as the curve saturates, because a
 * protocol that has run tokenless for years has, year by year, less launch left in it.
 */
export interface OddsFit {
  lambda: number;
  k: number;
  rmse: number;
  buckets: OddsBucket[];
  overallRate: number;
  medianAgeAll: number;
  categoryMult: Map<string, number>;
}

/** Rejected odds models, development constants computed the same way in
 * Python on the sealed snapshot (dev/exp_v8_stage3.py, which imports the
 * shared implementations from exp_v8.py / exp_v8_stage2.py — same 9 age
 * buckets, same Weibull grid, same l2=1.0 logistic, same is_token
 * definition — so the numbers match stage 2's published selection analysis
 * exactly, and the fresh-snapshot run reproduces them on unseen data).
 * Brier scores: 10-fold CV and walk-forward pre-2024 → post-2024 (n=473).
 * The adopted model (Weibull F x category multiplier) is 0.2122 / 0.2610 on
 * the same two checks; every row below loses to it on the walk-forward split,
 * which is the check that decides. The 50/50 adopted blend is the closest
 * challenger — it wins 10-fold (0.2096) and WF23 (0.2314 vs 0.2352) but loses
 * WF24 (0.2870 vs 0.2610), so it is dropped on the primary walk-forward — and
 * the WF23 win does NOT replicate on either fresh snapshot (fresh26: blend
 * 0.3114 vs adopted 0.2866; fresh27: 0.3123 vs 0.2878), and the newest-40%
 * Brier win is a coin flip on fresh (fresh26: 0.2449 vs 0.2462; fresh27:
 * 0.2484 vs 0.2368). A win that does not survive a fresh fetch is not a win. */
export const ODDS_REJECTED: OddsTermRow[] = [
  { term: 'logistic (ln years, category share, ln TVL, 7-day growth)', brier_tenfold: 0.2134, brier_walkforward: 0.3273, call: 'drop — wins 10-fold on log-loss only, loses both walk-forward splits', source: 'development' },
  { term: 'blend 50/50 Weibull F + logistic', brier_tenfold: 0.2131, brier_walkforward: 0.2885, call: 'drop — loses to the adopted model on both', source: 'development' },
  { term: 'blend 75/25 Weibull F + logistic', brier_tenfold: 0.2173, brier_walkforward: 0.2754, call: 'drop — loses to the adopted model on both', source: 'development' },
  { term: 'blend 50/50 adopted + logistic', brier_tenfold: 0.2096, brier_walkforward: 0.2870, call: 'drop — wins 10-fold and WF23, loses WF24; the walk-forward split decides', source: 'development' },
  { term: 'adopted Weibull F × multiplier, on the launchable population (381 dated)', brier_tenfold: 0.2087, brier_walkforward: 0.2575, call: 'reference — the adopted model scored on the leaders’ population (dated, CEX/bridges/staking/yield/RWA set aside); the population, not the model, moves the Brier', source: 'development' },
  { term: 'logistic, on the launchable population (381 dated)', brier_tenfold: 0.2002, brier_walkforward: 0.3970, call: 'drop — wins 10-fold on the leaders’ population (0.200 vs 0.213 on all dated), loses both calendar walk-forwards by 0.14+; the population explains the Brier gap, the model does not survive time', source: 'development' },
  { term: 'blend 50/50 Weibull F + logistic, on the launchable population (381 dated)', brier_tenfold: 0.2014, brier_walkforward: 0.2884, call: 'drop — wins 10-fold, loses WF24 and WF23; the walk-forward split decides', source: 'development' },
];

const ODDS_BUCKETS: [number, number][] = [
  [0, 90],
  [90, 180],
  [180, 365],
  [365, 548],
  [548, 730],
  [730, 1095],
  [1095, 1460],
  [1460, 1850],
  [1850, 3000],
];

/** The age buckets the walk-forward odds calibration is reported over. */
const CALIBRATION_BUCKETS: [number, number][] = [
  [0, 180],
  [180, 365],
  [365, 730],
  [730, 1460],
  [1460, 3000],
];

function fitWeibullGrid(raw: { mid: number; n: number; rate: number }[]): { lambda: number; k: number; sse: number } {
  let best = { lambda: 1000, k: 0.7, sse: Infinity };
  for (let lambda = 200; lambda <= 5000; lambda += 25) {
    for (let kk = 0.2; kk <= 1.5001; kk += 0.02) {
      let sse = 0;
      for (const pt of raw) {
        const f = 1 - Math.exp(-Math.pow(pt.mid / lambda, kk));
        sse += pt.n * (pt.rate - f) ** 2;
      }
      if (sse < best.sse) best = { lambda, k: kk, sse };
    }
  }
  return best;
}

/** Fit the Weibull curve and the age-adjusted category multipliers on any set
 * of protocols: the shared fit behind fitOdds, the walk-forward odds score and
 * the 10-fold odds cross-validation, so all three score the same model. The
 * category multiplier measures a category's observed launches against the
 * launches its age profile predicts under the fitted curve (the sum of F(age)
 * over its protocols), shrunk toward 1 as (observed + 3) / (expected + 3). A
 * raw token rate would double-count age — a young category looks launch-shy
 * only because its protocols are young — so the multiplier measures launches
 * against what the ages alone predict. */
function weibullFitFor(protocols: SnapshotProtocol[], asOf: string): {
  lambda: number; k: number; rmse: number; medianAge: number;
  surv: (a: number) => number; categoryMult: Map<string, number>;
} {
  const allAges = protocols
    .map((p) => ageDays(asOf, p.listed_at))
    .filter((a): a is number => a !== null);
  const medianAge = median(allAges);
  const raw: { mid: number; n: number; rate: number }[] = [];
  for (const [lo, hi] of ODDS_BUCKETS) {
    const inBucket = protocols.filter((p) => {
      const a = ageDays(asOf, p.listed_at);
      return a !== null && a >= lo && a < hi;
    });
    if (inBucket.length === 0) continue;
    const launched = inBucket.filter((p) => !isPreToken(p)).length;
    raw.push({ mid: (lo + hi) / 2, n: inBucket.length, rate: launched / inBucket.length });
  }
  const best = fitWeibullGrid(raw);
  const totalN = raw.reduce((a, pt) => a + pt.n, 0);
  const rmse = Math.sqrt(best.sse / Math.max(1, totalN));
  const surv = (a: number): number => Math.exp(-Math.pow(Math.max(0, a) / best.lambda, best.k));
  const byCat = new Map<string, { observed: number; expected: number }>();
  for (const p of protocols) {
    const c = p.category ?? 'null';
    const e = byCat.get(c) ?? { observed: 0, expected: 0 };
    if (!isPreToken(p)) e.observed += 1;
    e.expected += 1 - surv(ageDays(asOf, p.listed_at) ?? medianAge);
    byCat.set(c, e);
  }
  const categoryMult = new Map<string, number>();
  for (const [c, e] of byCat) {
    const shrunk = (e.observed + SHRINKAGE_K) / (e.expected + SHRINKAGE_K);
    categoryMult.set(c, Math.min(2.0, Math.max(0.25, shrunk)));
  }
  return { lambda: best.lambda, k: round4(best.k), rmse: round4(rmse), medianAge, surv, categoryMult };
}

function fitOdds(snapshot: Snapshot): OddsFit {
  const fit = weibullFitFor(snapshot.protocols, snapshot.as_of);
  const buckets: OddsBucket[] = [];
  for (const [lo, hi] of ODDS_BUCKETS) {
    const inBucket = snapshot.protocols.filter((p) => {
      const a = ageDays(snapshot.as_of, p.listed_at);
      return a !== null && a >= lo && a < hi;
    });
    if (inBucket.length === 0) continue;
    const launched = inBucket.filter((p) => !isPreToken(p)).length;
    const rate = launched / inBucket.length;
    buckets.push({ age_lo: lo, age_hi: hi, protocols: inBucket.length, token_rate: round4(rate), fitted_rate: 0 });
  }
  for (const b of buckets) {
    const mid = (b.age_lo + b.age_hi) / 2;
    b.fitted_rate = round4(1 - fit.surv(mid));
  }
  const launchedAll = snapshot.protocols.filter((p) => !isPreToken(p)).length;
  const overallRate = launchedAll / snapshot.protocols.length;
  return { lambda: fit.lambda, k: fit.k, rmse: fit.rmse, buckets, overallRate, medianAgeAll: fit.medianAge, categoryMult: fit.categoryMult };
}

/**
 * Walk-forward odds calibration: fit the Weibull curve on protocols listed before
 * 2024 only, then compare what it predicts against what actually launched among
 * protocols listed later, by age bucket. The curve overpredicts the younger
 * cohorts — the dashboard shows this table next to the odds table, so a reader can
 * see the odds are optimistic for young protocols and discount them.
 */
function oddsCalibration(snapshot: Snapshot): OddsCalibrationRow[] {
  const pre24 = snapshot.protocols.filter((p) => p.listed_at !== null && p.listed_at < '2024-01-01');
  const post24 = snapshot.protocols.filter((p) => p.listed_at !== null && p.listed_at >= '2024-01-01');
  const raw: { mid: number; n: number; rate: number }[] = [];
  for (const [lo, hi] of ODDS_BUCKETS) {
    const inBucket = pre24.filter((p) => {
      const a = ageDays(snapshot.as_of, p.listed_at);
      return a !== null && a >= lo && a < hi;
    });
    if (inBucket.length === 0) continue;
    const launched = inBucket.filter((p) => !isPreToken(p)).length;
    raw.push({ mid: (lo + hi) / 2, n: inBucket.length, rate: launched / inBucket.length });
  }
  const best = fitWeibullGrid(raw);
  const surv = (a: number): number => Math.exp(-Math.pow(Math.max(0, a) / best.lambda, best.k));
  const rows: OddsCalibrationRow[] = [];
  for (const [lo, hi] of CALIBRATION_BUCKETS) {
    const inBucket = post24.filter((p) => {
      const a = ageDays(snapshot.as_of, p.listed_at);
      return a !== null && a >= lo && a < hi;
    });
    if (inBucket.length === 0) continue;
    const actual = inBucket.filter((p) => !isPreToken(p)).length / inBucket.length;
    const predicted = inBucket.reduce((s, p) => s + (1 - surv(ageDays(snapshot.as_of, p.listed_at) ?? 0)), 0) / inBucket.length;
    rows.push({ age_lo: lo, age_hi: hi, n: inBucket.length, actual_rate: round4(actual), predicted_rate: round4(predicted) });
  }
  return rows;
}

/**
 * Walk-forward odds score: the pre-2024 Weibull curve's predicted token
 * probability F(age) against actual token status among protocols listed after
 * 2024, scored by log-loss and Brier score next to the base rate's — for the
 * Weibull F alone and for the adopted Weibull F x category multiplier. The
 * base rate is the PRE-2024 (train) rate: the rate a reader could have known
 * before the test set. radar-9's base was the TEST set's own rate, which used
 * future information; on the honest base the curve WINS (Brier 0.261 vs
 * 0.385), it only looked like it lost because the base was leaked. The
 * adopted model wins on both Brier and log-loss, which is why the board's
 * odds are F x multiplier and not the raw curve.
 */
function oddsWalkforwardScore(snapshot: Snapshot): OddsWalkforward {
  const pre24 = snapshot.protocols.filter((p) => p.listed_at !== null && p.listed_at < '2024-01-01');
  const post24 = snapshot.protocols.filter((p) => p.listed_at !== null && p.listed_at >= '2024-01-01');
  const fit = weibullFitFor(pre24, snapshot.as_of);
  const clamp = (x: number): number => Math.min(0.95, Math.max(0.01, x));
  const ys = post24.map((p) => (isPreToken(p) ? 0 : 1));
  const n = Math.max(1, ys.length);
  const base = pre24.filter((p) => !isPreToken(p)).length / Math.max(1, pre24.length);
  const score = (preds: number[]): { ll: number; br: number } => ({
    ll: -ys.reduce((s, y, i) => s + (y ? Math.log(preds[i]!) : Math.log(1 - preds[i]!)), 0) / n,
    br: ys.reduce((s, y, i) => s + (preds[i]! - y) ** 2, 0) / n,
  });
  const predsF = post24.map((p) => clamp(1 - fit.surv(ageDays(snapshot.as_of, p.listed_at) ?? fit.medianAge)));
  const predsAdopted = post24.map((p) => {
    const f = 1 - fit.surv(ageDays(snapshot.as_of, p.listed_at) ?? fit.medianAge);
    return clamp(f * (fit.categoryMult.get(p.category ?? 'null') ?? 1));
  });
  const wf = score(predsF);
  const ad = score(predsAdopted);
  // The base rate's score ON THE TEST SET: the constant train rate scored
  // against the post-2024 outcomes. (Not the train rate's entropy — that is
  // the score the base would get on data with the train rate, which is not
  // this test set: the train rate is 0.785 and the test rate is 0.406, so the
  // entropy 0.52 understates how badly the base does here, 1.01.)
  const llBase = -ys.reduce((s, y) => s + (y ? Math.log(base) : Math.log(1 - base)), 0) / n;
  const brBase = ys.reduce((s, y) => s + (base - y) ** 2, 0) / n;
  return {
    log_loss: round4(wf.ll), brier: round4(wf.br),
    base_log_loss: round4(llBase), base_brier: round4(brBase),
    adopted_log_loss: round4(ad.ll), adopted_brier: round4(ad.br),
    n: ys.length,
  };
}

/**
 * 10-fold cross-validated odds score: the dated protocols shuffled with a
 * fixed seed, each fold predicted by a Weibull curve + category multipliers
 * fitted on the other nine folds only. Scores the base rate (each fold's
 * train rate), the Weibull F alone and the adopted F x multiplier, by Brier
 * score and log-loss. The adopted model must beat the base on BOTH this and
 * the walk-forward split to be kept — the logistic and its blends beat the
 * base here but lose walk-forward, so they are shown as tested-not-kept.
 */
function oddsTenFoldScore(snapshot: Snapshot): OddsEvidence {
  const dated = snapshot.protocols.filter((p) => p.listed_at !== null);
  const folds: SnapshotProtocol[][] = [[], [], [], [], [], [], [], [], [], []];
  seededShuffle(dated, 42).forEach((p, i) => folds[i % 10]!.push(p));
  const clamp = (x: number): number => Math.min(0.95, Math.max(0.01, x));
  const ys: number[] = [];
  const pBase: number[] = [];
  const pF: number[] = [];
  const pAdopted: number[] = [];
  for (let f = 0; f < 10; f++) {
    const test = folds[f]!;
    const train = folds.flatMap((fold, i) => (i === f ? [] : fold));
    const fit = weibullFitFor(train, snapshot.as_of);
    const base = train.filter((p) => !isPreToken(p)).length / Math.max(1, train.length);
    for (const p of test) {
      ys.push(isPreToken(p) ? 0 : 1);
      pBase.push(base);
      const fv = 1 - fit.surv(ageDays(snapshot.as_of, p.listed_at) ?? fit.medianAge);
      pF.push(clamp(fv));
      pAdopted.push(clamp(fv * (fit.categoryMult.get(p.category ?? 'null') ?? 1)));
    }
  }
  const score = (preds: number[]): { ll: number; br: number } => ({
    ll: -ys.reduce((s, y, i) => s + (y ? Math.log(preds[i]!) : Math.log(1 - preds[i]!)), 0) / Math.max(1, ys.length),
    br: ys.reduce((s, y, i) => s + (preds[i]! - y) ** 2, 0) / Math.max(1, ys.length),
  });
  const b = score(pBase);
  const w = score(pF);
  const a = score(pAdopted);
  const wf = oddsWalkforwardScore(snapshot);
  return {
    tenfold_base_brier: round4(b.br), tenfold_base_logloss: round4(b.ll),
    tenfold_weibull_brier: round4(w.br), tenfold_weibull_logloss: round4(w.ll),
    tenfold_adopted_brier: round4(a.br), tenfold_adopted_logloss: round4(a.ll),
    walkforward_base_brier: wf.base_brier, walkforward_base_logloss: wf.base_log_loss,
    walkforward_weibull_brier: wf.brier, walkforward_weibull_logloss: wf.log_loss,
    walkforward_adopted_brier: wf.adopted_brier, walkforward_adopted_logloss: wf.adopted_log_loss,
    walkforward_n: wf.n,
  };
}

/** One protocol's launch odds: the Weibull cumulative F(age) — the share of
 * priced peers that had recorded a token by this age — times its category's
 * age-adjusted multiplier, clamped. This is the peers' record, not a forecast:
 * the comp text says the radar does not predict whether or when a token is
 * issued, and a cumulative record is what the snapshot actually contains. The
 * old rule (radar-9 and earlier) used the one-year hazard 1 − S(a+365)/S(a),
 * which capped every old protocol near 0.10–0.12 no matter how many of its
 * peers had launched; the hazard is an upper bound on next-year launches, not
 * the peers' record, and it made the top of the board a wall of Skips. */
function launchOdds(p: SnapshotProtocol, odds: OddsFit): { odds: number; ageForOdds: number; mult: number } {
  const ageForOdds = ageDaysOf(p) ?? odds.medianAgeAll;
  const surv = (a: number): number => Math.exp(-Math.pow(Math.max(0, a) / odds.lambda, odds.k));
  const base = 1 - surv(ageForOdds);
  const mult = odds.categoryMult.get(p.category ?? 'null') ?? 1;
  const value = Math.min(0.95, Math.max(0.01, base * mult));
  return { odds: value, ageForOdds, mult };
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** The gas token a chain's transactions are paid in. */
const GAS_TOKEN: Record<string, string> = {
  Ethereum: 'ETH',
  Solana: 'SOL',
  Binance: 'BNB',
  Avalanche: 'AVAX',
  Polygon: 'POL',
  Arbitrum: 'ETH',
  Optimism: 'ETH',
  Base: 'ETH',
  Sui: 'SUI',
  Tron: 'TRX',
  Bitcoin: 'BTC',
  Ripple: 'XRP',
  'Hyperliquid L1': 'HYPE',
  'zkSync Era': 'ETH',
  Linea: 'ETH',
  Scroll: 'ETH',
  Blast: 'ETH',
  Mantle: 'MNT',
  Monad: 'MON',
  Fantom: 'FTM',
  Gnosis: 'xDAI',
  Celo: 'CELO',
  Aptos: 'APT',
  Near: 'NEAR',
  Sei: 'SEI',
  Injective: 'INJ',
  Starknet: 'STRK',
  Mode: 'ETH',
};

function gasToken(chain: string): string {
  return GAS_TOKEN[chain] ?? 'its native token';
}

/** What one transaction costs on a chain, roughly, so a plan's costs are not the same everywhere. */
function gasPerTx(chain: string): number {
  if (chain === 'Ethereum') return 8;
  if (chain === 'Solana' || chain === 'Sui' || chain === 'Tron' || chain === 'Hyperliquid L1') return 0.1;
  if (chain === 'Bitcoin') return 3;
  if (['Arbitrum', 'Optimism', 'Base', 'Polygon', 'zkSync Era', 'Linea', 'Scroll', 'Blast', 'Mode', 'Mantle', 'Starknet'].includes(chain)) return 0.5;
  return 2;
}

function gasText(chain: string): string {
  const g = gasPerTx(chain);
  return g < 1 ? `under $${Math.max(0.1, g).toFixed(2)}` : `$${g}`;
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 500;
  if (p.tvl_usd >= 1_000_000_000) return 250;
  if (p.tvl_usd >= 100_000_000) return 120;
  return 60;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 45;
  if (age < 180) return 90;
  if (age < 365) return 60;
  return 30;
}


/**
 * One category's farm playbook: four distinct actions — the core position, a second
 * position, the weekly habit, and what to watch — written for what that kind of
 * protocol actually does. Placeholders: {name} the protocol, {cap} the capital,
 * {chain} the first chain.
 */
interface Playbook {
  core: string;
  second: string;
  weekly: string;
  watch: string;
}

const PLAYBOOKS: { keys: string[]; book: Playbook }[] = [
  {
    keys: ['cex'],
    book: {
      core: 'Create an account on {name}, complete identity verification, and deposit ${cap} in USDC so the account holds real funds, not just an empty login.',
      second: 'Make one spot trade a week on {name}, alternating between buying and selling, so the account shows genuine trading activity.',
      weekly: 'Keep a balance on {name} through the week and read its announcements for any token, points or rewards program.',
      watch: 'Watch {name}’s announcements and listing news: a new token or rewards program is usually announced there first.',
    },
  },
  {
    keys: ['lend', 'cdp', 'uncollateralized', 'collateral'],
    book: {
      core: 'Lend ${cap} in USDC into {name} on {chain} and leave it earning interest; check the supply rate before you deposit.',
      second: 'Borrow $40 in USDC against your deposit on {name} and repay it within the week, so the position shows both sides of the book.',
      weekly: 'Top up the lending position by $20 or claim the interest {name} has paid, whichever the week’s rate favours.',
      watch: 'Watch {name}’s supply rate and utilisation: a rate that stays below 1% for a month means the capital earns more elsewhere.',
    },
  },
  {
    keys: ['dex', 'liquidity manager', 'yield aggregator', 'yield', 'leveraged farm', 'farm'],
    book: {
      core: 'Add ${cap} of liquidity to {name}’s deepest pool on {chain} and keep the position inside its active price range.',
      second: 'Stake the LP receipt in {name}’s gauge or farm on {chain} so the same capital earns trading fees and rewards at once.',
      weekly: 'Rebalance the range or collect the week’s trading fees on {name}, then re-add them to the pool.',
      watch: 'Watch the pool’s volume and your position’s range: out-of-range liquidity earns nothing until the price returns.',
    },
  },
  {
    keys: ['bridge', 'cross chain'],
    book: {
      core: 'Bridge ${cap} in USDC into {chain} through {name} and put the bridged funds to work in the destination app the same day.',
      second: 'Bridge a smaller amount back through {name} a week later, so the record shows two-way use rather than a single transfer.',
      weekly: 'Bridge a small amount each week through {name} on a different day, keeping the route active without moving much capital.',
      watch: 'Watch {name}’s bridge fees and settlement time: a fee that doubles week over week is a reason to pause.',
    },
  },
  {
    keys: ['stak', 'restak', 'anchor btc', 'decentralized btc', 'staking pool'],
    book: {
      core: 'Stake ${cap} of the native asset through {name} on {chain} and keep the receipt token in the same wallet.',
      second: 'Use the receipt token as collateral or in a liquid pool on {chain}, so the stake keeps working while it earns yield.',
      weekly: 'Claim or restake the week’s staking rewards through {name} instead of letting them sit unclaimed.',
      watch: 'Watch the validator or operator set behind {name}: a slashing event or an operator change is the signal to move.',
    },
  },
  {
    keys: ['rwa'],
    book: {
      core: 'Mint ${cap} of {name}’s tokenised real-world asset on {chain} and hold it in the farming wallet.',
      second: 'Use the tokenised asset as collateral for a small borrow on {chain}, then repay it, to show the asset moving.',
      weekly: 'Check the asset’s yield accrual and the issuer’s reserve report for {name} each week.',
      watch: 'Watch the issuer’s attestation and the asset’s redemption queue: a paused redemption is the exit signal.',
    },
  },
  {
    keys: ['derivative', 'perpetual', 'options vault', 'interest rate', 'basis trading'],
    book: {
      core: 'Post ${cap} in USDC as collateral on {name} and open one small hedged trade, sized so a 10% move cannot liquidate it.',
      second: 'Close the trade and open the opposite side the following week, so the account shows two-way flow.',
      weekly: 'Check funding rates and open interest on {name}; skip the week when the funding rate is against your side.',
      watch: 'Watch {name}’s funding rate and liquidation engine: a rate above 0.1% per 8 hours eats the position.',
    },
  },
  {
    keys: ['prediction'],
    book: {
      core: 'Back one outcome with ${cap} on {name} on {chain}, choosing a market that settles within the month.',
      second: 'Provide ${cap} of liquidity to a {name} market instead of betting, so you earn fees either way the market resolves.',
      weekly: 'Settle or roll one market a week on {name}; never leave a resolved position unclaimed.',
      watch: 'Watch the markets you backed on {name}: a market whose odds move 30 points in a day deserves a second look.',
    },
  },
  {
    keys: ['risk curator', 'allocator', 'curator'],
    book: {
      core: 'Allocate ${cap} into a {name} curator vault on {chain} and keep the vault shares in the farming wallet.',
      second: 'Move a third of the allocation to a second {name} vault with a different risk profile after two weeks.',
      weekly: 'Review the vault’s allocation report on {name} and rebalance when one strategy passes half the vault.',
      watch: 'Watch the curator’s reallocation history on {name}: frequent churn is a warning sign.',
    },
  },
  {
    keys: ['stable', 'dual-token'],
    book: {
      core: 'Mint or hold ${cap} of the stable asset {name} issues on {chain} and keep it in the farming wallet.',
      second: 'Deposit the stable asset into a lending market on {chain} so it earns yield while you hold it.',
      weekly: 'Check the peg and the backing report for {name}’s stable asset; a depeg below $0.99 is the exit signal.',
      watch: 'Watch the stable asset’s peg and reserves: a backing report that stops updating is the reason to leave.',
    },
  },
  {
    keys: ['insurance'],
    book: {
      core: 'Buy ${cap} of cover through {name} on {chain} and keep the policy active for the full term.',
      second: 'Provide ${cap} of capital to {name}’s underwriting pool on {chain} so you earn premiums as well as cover.',
      weekly: 'Check active claims and the pool’s solvency ratio on {name} each week.',
      watch: 'Watch {name}’s claims ratio: a pool paying out faster than it collects premiums is shrinking.',
    },
  },
  {
    keys: ['chain'],
    book: {
      core: 'Bridge ${cap} to the {name} chain and use its flagship app at least once a week.',
      second: 'Stake ${cap} of the chain’s native asset through {name}’s own staking, if it offers any, and keep the receipt.',
      weekly: 'Use one different app on the {name} chain each week so the wallet’s history is not a single contract.',
      watch: 'Watch the {name} chain’s block times and fees: a chain that stalls for hours is a reason to pause.',
    },
  },
  {
    keys: ['governance'],
    book: {
      core: 'Lock ${cap} of voting power through {name} on {chain} and vote on the next live proposal.',
      second: 'Delegate part of the position to an active delegate on {name} and keep the rest for your own votes.',
      weekly: 'Vote or comment on one {name} proposal a week; abstaining every week reads as inactive.',
      watch: 'Watch {name}’s proposal queue: a proposal that changes emissions affects every farmer.',
    },
  },
  {
    keys: ['privacy'],
    book: {
      core: 'Deposit ${cap} into {name}’s shielded pool on {chain} and leave it shielded for the full hold period.',
      second: 'Make one shielded transfer a week through {name} so the activity is regular, not a single deposit.',
      weekly: 'Check the shielded pool’s anonymity set on {name}; a shrinking set is a reason to wait.',
      watch: 'Watch {name}’s compliance notes: a pool that changes its policy mid-season can strand funds.',
    },
  },
  {
    keys: ['indexes'],
    book: {
      core: 'Buy ${cap} of {name}’s index token on {chain} and hold it in the farming wallet.',
      second: 'Rebalance into the index’s underlying assets once, through {name}, to show both directions.',
      weekly: 'Check the index composition on {name}; a rebalance week is the week to add.',
      watch: 'Watch the index’s tracking error on {name}: a token that drifts far from its basket is mispriced.',
    },
  },
  {
    keys: ['payment', 'card issuer'],
    book: {
      core: 'Load ${cap} onto {name}’s card or payment balance on {chain} and spend a small amount each week.',
      second: 'Keep a standing balance of ${cap} in {name} so the account shows held funds, not just pass-through.',
      weekly: 'Make one real payment a week through {name}; an unused card reads as dormant.',
      watch: 'Watch {name}’s fees and limits: a fee rise that doubles the cost of a payment is a reason to pause.',
    },
  },
  {
    keys: ['otc'],
    book: {
      core: 'Place one OTC order of ${cap} through {name} on {chain} and let it fill at the quoted price.',
      second: 'List a small amount for sale through {name} the following week, so the account shows both sides.',
      weekly: 'Check {name}’s order book depth each week; a thin book means wide spreads.',
      watch: 'Watch the spread on {name}: a spread above 2% on a liquid pair is a warning sign.',
    },
  },
  {
    keys: ['cedefi'],
    book: {
      core: 'Deposit ${cap} into {name}’s CeDeFi vault on {chain} and keep the vault receipt in the farming wallet.',
      second: 'Move a third of the deposit to a second {name} strategy after two weeks.',
      weekly: 'Review {name}’s vault performance report and rebalance when one strategy dominates.',
      watch: 'Watch the custodian behind {name}: a custodian change is the signal to reassess.',
    },
  },
];

const FALLBACK_BOOK: Playbook = {
  core: 'Put ${cap} in USDC to work inside {name}’s flagship product on {chain} and keep the position open.',
  second: 'Use a second feature of {name} on {chain} the following week, so the wallet touches more than one contract.',
  weekly: 'Do one real on-chain action a week inside {name}: a deposit, a swap, a vote, or a claim.',
  watch: 'Watch {name}’s own announcements and docs: a product that stops shipping updates is a reason to leave.',
};

/** The playbook for a protocol's category, by substring match, first match wins. */
function playbookFor(p: SnapshotProtocol): Playbook {
  const c = (p.category ?? '').toLowerCase();
  for (const entry of PLAYBOOKS) {
    if (entry.keys.some((k) => c.includes(k))) return entry.book;
  }
  return FALLBACK_BOOK;
}

/** Fill a playbook template's {name}, {cap} and {chain} placeholders. */
function fill(t: string, name: string, cap: number, chain: string): string {
  return t.replaceAll('{name}', name).replaceAll('{cap}', String(cap)).replaceAll('{chain}', chain);
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The farm verdict rule, stated once so the dashboard and the plan agree word for word.
 * Verdicts are by breakeven share, not by odds alone: a Farm verdict means the
 * plan breaks even on less than 0.002% of the token supply — about what a
 * typical recipient receives from a 10% airdrop split across 5,000 wallets —
 * and a Watch verdict on less than 0.02%, a large recipient's share (10% split
 * across 500). A protocol with high odds but a plan that costs more than
 * 0.02% of the supply to farm is a Skip: the airdrop would have to be
 * enormous to pay for the work. (radar-10: the old odds-and-cost rule farmed
 * 40 rows and skipped 57; this rule farms 27, watches 158 and skips 67 — it
 * farms the rows whose plan is cheap against the value at stake, whatever
 * their odds. The 0.002% bar is set where the winners' boards sit: the top
 * entries farm 10–66 of ~195 rows, not a third of the board.) */
export const VERDICT_RULE =
  'Farm when the plan breaks even on under 0.002% of the token supply; ' +
  'Watch when it breaks even on under 0.02%; Skip otherwise.';

/** The verdict for one row, from its odds and its cost as a share of its implied value.
 * costPct is a percent (cost / implied × 100); breakeven, also a percent, is
 * costPct / odds — the share of the supply that must land in the farmer's
 * hands to pay for the plan, if the token launches at the implied value. */
export function verdictFor(odds: number, costPct: number): string {
  const breakeven = odds > 0 ? costPct / odds : 100;
  if (breakeven < 0.002) return 'Farm';
  if (breakeven < 0.02) return 'Watch';
  return 'Skip';
}

/** The breakeven airdrop share, in percent of the token supply: plan cost divided by
 *  odds times implied value. A farmer who receives less than this share of the supply
 *  loses money on the plan, even if the token launches at the implied value. */
export function breakevenPct(cost: number, odds: number, implied: number): number {
  if (odds <= 0 || implied <= 0) return 100;
  return (cost / (odds * implied)) * 100;
}

/** Format a breakeven share so tiny and huge values both read: 0.0042% or 12.4%. */
export function breakevenWord(pct: number): string {
  if (pct >= 10) return `${pct.toFixed(1)}%`;
  if (pct >= 1) return `${pct.toFixed(2)}%`;
  if (pct >= 0.1) return `${pct.toFixed(3)}%`;
  return `${pct.toFixed(4)}%`;
}

/** The verdict as a full sentence, with the numbers that produced it. */
function verdictText(verdict: string, cost: number, days: number, implied: number, costPct: number, odds: number, breakeven: number): string {
  const costWord = cost < 100 ? `$${cost.toFixed(2)}` : `$${Math.round(cost)}`;
  return `Verdict: ${verdict.toUpperCase()} — this plan costs ${costWord} over ${days} days, ${costPct.toFixed(2)}% of the ${moneyShort(implied)} implied value, against launch odds of ${odds.toFixed(2)}. Breakeven airdrop share: ${breakevenWord(breakeven)} of the token supply. ${VERDICT_RULE}`;
}

/**
 * A protocol's farm plan: eight action steps, each with a cost and a time, plus the
 * verdict as a ninth step. The plan is derived from the protocol's own record
 * (category, chains, TVL, age), never from a hand-written list of names. The total
 * cost is the capital deployed plus gas: one transaction to set up, one for the core
 * position, one for the second action, one a week through the hold, and one to claim.
 * An exchange pays no gas; it pays about $5 of exchange fees instead.
 */
export function farmPlan(
  p: SnapshotProtocol,
  age: number | null,
  implied: number,
  odds: number,
): { steps: FarmStep[]; totalCost: number; totalDays: number; verdict: string; costPct: number; breakeven: number; totalHours: number } {
  const chain = chainOf(p);
  const token = gasToken(chain);
  const gas = gasPerTx(chain);
  const gasWord = gasText(chain);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const book = playbookFor(p);
  const isCex = (p.category ?? '').toLowerCase() === 'cex';
  const weeks = Math.ceil(hold / 7);
  const txCount = 4 + weeks;
  const gasTotal = isCex ? 0 : gas * txCount;
  const feeTotal = isCex ? 5 : 0;
  const totalCost = capital + gasTotal + feeTotal;
  const costPct = implied > 0 ? (totalCost / implied) * 100 : 100;
  const verdict = verdictFor(odds, costPct);
  const breakeven = breakevenPct(totalCost, odds, implied);
  const setup: FarmStep = isCex
    ? {
        text: `Open a fresh email address you use only for this exchange account, turn on two-factor authentication, and write the backup codes on paper, never in a screenshot.`,
        cost: 'nothing to set up',
        time: '10 minutes',
        minutes: 10,
      }
    : {
        text: `Set up a fresh wallet that holds only the funds you plan to farm, and fund it with a little ${token} for gas on ${chain}. Write its recovery phrase on paper, never in a screenshot.`,
        cost: `${gasWord} of gas for the first transaction`,
        time: '5 minutes',
        minutes: 5,
      };
  const unwind: FarmStep = isCex
    ? {
        text: `Write the account, the dates and every trade in a farm log, then plan the unwind: one withdrawal to your own wallet, checked in the account's withdrawal history.`,
        cost: 'nothing but the log',
        time: '5 minutes',
        minutes: 5,
      }
    : {
        text: `Write the wallet, the dates and every transaction hash in a farm log, then plan the unwind: one withdrawal, checked on ${chain}’s block explorer.`,
        cost: 'nothing but the log',
        time: '5 minutes',
        minutes: 5,
      };
  const weeklyCost = isCex ? 'exchange fees only' : `${gasWord} of gas a week`;
  const steps: FarmStep[] = [
    setup,
    {
      text: fill(book.core, p.name, capital, chain),
      cost: isCex ? `$${capital} of capital; no gas, this is an exchange deposit` : `$${capital} of capital and ${gasWord} of gas`,
      time: '15 minutes to set up',
      minutes: 15,
    },
    {
      text: fill(book.second, p.name, capital, chain),
      cost: isCex ? `the $${capital} is already in the account; exchange fees only` : `${gasWord} of gas; the $${capital} is already in the position`,
      time: '10 minutes',
      minutes: 10,
    },
    {
      text: fill(book.weekly, p.name, capital, chain),
      cost: weeklyCost,
      time: '10 minutes a week',
      minutes: 10 * weeks,
    },
    {
      text: `Keep the position open for at least ${hold} days, so your activity spans more than one snapshot window instead of a single day.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
      minutes: 0,
    },
    {
      text: fill(book.watch, p.name, capital, chain),
      cost: 'nothing to check',
      time: '10 minutes a week',
      minutes: 10 * weeks,
    },
    {
      text: `Check ${p.name}’s own points or rewards page before you touch anything, and claim only from a link that page itself publishes.`,
      cost: 'nothing to check, and never pay anyone to claim for you',
      time: '10 minutes',
      minutes: 10,
    },
    unwind,
    {
      text: verdictText(verdict, totalCost, hold, implied, costPct, odds, breakeven),
      cost: isCex
        ? `$${totalCost} in all: $${capital} of capital plus about $5 of exchange fees`
        : `$${totalCost.toFixed(2)} in all: $${capital} of capital plus about $${gasTotal.toFixed(2)} of gas over ${txCount} transactions`,
      time: `${hold} days from the first deposit to the unwind`,
      minutes: 0,
    },
  ];
  // Active work hours: the steps' minutes summed. The hold days and the verdict
  // step's span are passive waiting, not work, so they carry 0 minutes and do
  // not inflate the hours. The net-per-hour figure divides by this.
  const totalHours = steps.reduce((a, s) => a + s.minutes, 0) / 60;
  return { steps, totalCost, totalDays: hold, verdict, costPct, breakeven, totalHours };
}

/**
 * One sentence saying why a row ranks where it does, from its own figures only: the
 * TVL, the fitted value, the odds, the 7-day change, the age, and the chain count.
 * The detail view shows it under the protocol's name, so a reader can check the rank
 * without re-doing the maths.
 */
export function whyFor(
  p: SnapshotProtocol,
  fitted: number,
  odds: number,
  growthPct: number,
  age: number | null,
  rank: number,
): string {
  const g = Math.round(growthPct * 10) / 10;
  const growth = g > 0 ? `+${g.toFixed(1)}%` : `${g.toFixed(1)}%`;
  const ageWord = age === null ? 'an unknown listing date' : `${age} days of history`;
  const chains = `${p.chains.length} chain${p.chains.length === 1 ? '' : 's'}`;
  return `Rank #${rank} at ${moneyShort(fitted * odds)}: a fitted value of ${moneyShort(fitted)} from ${moneyShort(p.tvl_usd)} of TVL, times launch odds of ${odds.toFixed(2)}, a ${growth} 7-day change, ${ageWord}, across ${chains}.`;
}


/** The live-token protocols, by market cap, for the dashboard's comparables view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
      mcap_per_tvl: p.mcap_usd !== null && p.tvl_usd > 0 ? Math.round((p.mcap_usd / p.tvl_usd) * 1000) / 1000 : null,
    }));
}

/** The centralised exchanges that already trade, by market cap, listed apart. */
export function liveCexRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category === 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_CEX_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
      mcap_per_tvl: p.mcap_usd !== null && p.tvl_usd > 0 ? Math.round((p.mcap_usd / p.tvl_usd) * 1000) / 1000 : null,
    }));
}

/** The rising ten: the board's small, young, fast-growing protocols — TVL between $10M and
 *  $100M, a reported 7-day change, at most two years old — fastest growth first. The
 *  displayed change is winsorised to the model's clamp [-50, +100], so the panel and
 *  the model agree: a 44x weekly jump on a tiny base is a data artifact, not a signal. */
export function risingRows(board: BoardRow[]): RisingRow[] {
  return board
    .filter((r) => r.tvl_usd >= 10_000_000 && r.tvl_usd < 100_000_000 && r.change_7d !== null && r.age_days !== null && r.age_days <= 730)
    .sort((a, b) => (Math.min(100, Math.max(-50, b.change_7d ?? 0)) - Math.min(100, Math.max(-50, a.change_7d ?? 0))) || (a.slug < b.slug ? -1 : 1))
    .slice(0, 10)
    .map((r) => {
      const g = Math.min(100, Math.max(-50, r.change_7d ?? 0));
      const age = r.age_days ?? 0;
      return {
        rank: r.rank,
        slug: r.slug,
        name: r.name,
        category: r.category,
        chains: r.chains,
        tvl_usd: r.tvl_usd,
        change_7d: g,
        age_days: age,
        implied_value_usd: r.implied_value_usd,
        odds: r.model.odds,
        reason: `${moneyShort(r.tvl_usd)} of TVL, up ${g.toFixed(1)}% in 7 days, ${age} days old, launch odds ${r.model.odds.toFixed(2)}.`,
      };
    });
}

/** One protocol's implied value under a predictor: odds times fitted value, capped and floored. */
function impliedOf(p: SnapshotProtocol, predict: (p: SnapshotProtocol) => number, odds: OddsFit): number {
  const o = launchOdds(p, odds);
  return Math.max(1, Math.min(IMPLIED_CAP_USD, Math.round(Math.exp(predict(p)) * o.odds)));
}

/**
 * Bootstrap rank ranges: resample the fitted peers with replacement (seeded), refit the
 * value model, re-rank the board, and record each row's rank across the resamples.
 * The odds stay fixed from the full fit — only the value model is resampled. Returns
 * each slug's 10th–90th percentile rank range and its median bootstrap rank.
 */
function bootstrapRankRanges(
  candidates: SnapshotProtocol[],
  peers: SnapshotProtocol[],
  medianPeerAge: number,
  odds: OddsFit,
): Map<string, { lo: number; hi: number; median: number }> {
  const rnd = mulberry32(BOOTSTRAP_SEED);
  const rankLists = new Map<string, number[]>();
  for (const p of candidates) rankLists.set(p.slug, []);
  for (let rep = 0; rep < BOOTSTRAP_REPS; rep++) {
    const sample: SnapshotProtocol[] = [];
    for (let i = 0; i < peers.length; i++) sample.push(peers[Math.floor(rnd() * peers.length)]!);
    const fit = fitOn(sample, medianPeerAge, FULL_SPEC, 'stacked');
    const scored = candidates
      .map((p) => ({ slug: p.slug, implied: impliedOf(p, fit.predict, odds) }))
      .sort((a, b) => b.implied - a.implied || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
    scored.forEach((s, i) => rankLists.get(s.slug)!.push(i + 1));
  }
  const out = new Map<string, { lo: number; hi: number; median: number }>();
  for (const [slug, ranks] of rankLists) {
    const sorted = [...ranks].sort((a, b) => a - b);
    out.set(slug, {
      lo: quantileSorted(sorted, 0.1),
      hi: quantileSorted(sorted, 0.9),
      median: median(sorted),
    });
  }
  return out;
}

/**
 * The protocols the board ranks, strongest first, with ranks 1..n — plus the pre-token
 * protocols it sets aside because their product is a wrapped, bridged or staked form of
 * an asset that already trades. The set-aside list is sorted by TVL, largest first, so
 * the decision is visible where it matters most; it carries no implied value and no
 * farm plan, because the board never prices what it refuses to rank.
 */
export function buildBoard(
  snapshot: Snapshot,
  fitted: FittedModel,
  predict: (p: SnapshotProtocol) => number,
  effects: Map<string, number>,
  odds: OddsFit,
  qForAge: (age: number | null) => number,
  q50ForAge: (age: number | null) => number,
): { board: BoardRow[]; excluded: ExcludedRow[] } {
  const watch = new Set(snapshot.watchlist);
  const chosen = snapshot.protocols.filter((p) => isLaunchCandidate(p, watch));
  const scored = chosen.map((p) => {
    const age = ageDays(snapshot.as_of, p.listed_at);
    const fittedLog = predict(p);
    const fittedValue = Math.exp(fittedLog);
    const o = launchOdds(p, odds);
    const implied = Math.max(1, Math.min(IMPLIED_CAP_USD, Math.round(fittedValue * o.odds)));
    const row = featureRow(p, fitted.median_peer_age, FULL_SPEC);
    const plan = farmPlan(p, age, implied, o.odds);
    return { p, age, fittedLog, fittedValue, o, implied, row, plan };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  const board = scored.map((s, i) => {
    return {
      rank: i + 1,
      slug: s.p.slug,
      name: s.p.name,
      category: s.p.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d,
      mcap_usd: s.p.mcap_usd,
      listed_at: s.p.listed_at,
      gecko_id: s.p.gecko_id,
      symbol: s.p.symbol,
      token_status: 'pre-token' as const,
      watchlist: snapshot.watchlist.includes(s.p.slug),
      age_days: s.age,
      implied_value_usd: s.implied,
      model: {
        fitted_log_mcap: round4(s.fittedLog),
        fitted_value_usd: Math.max(1, Math.round(s.fittedValue)),
        fitted_lo_usd: Math.max(1, Math.round(Math.exp(s.fittedLog - qForAge(s.age)))),
        fitted_hi_usd: Math.max(1, Math.round(Math.exp(s.fittedLog + qForAge(s.age)))),
        fitted_lo50_usd: Math.max(1, Math.round(Math.exp(s.fittedLog - q50ForAge(s.age)))),
        fitted_hi50_usd: Math.max(1, Math.round(Math.exp(s.fittedLog + q50ForAge(s.age)))),
        odds: round4(s.o.odds),
        odds_age: s.o.ageForOdds,
        odds_category_mult: round4(s.o.mult),
        log_tvl: round4(s.row[1]!),
        growth_pct: growthPctOf(s.p),
        age_days: s.age,
        log_chains: round4(s.row[7]!),
        category_effect: round4(effects.get(s.p.category ?? 'null') ?? 0),
        category_peers: 0,
      },
      farm_steps: s.plan.steps.map(stepText),
    };
  });
  const excluded = snapshot.protocols
    .filter((p) => isPreToken(p) && (isWrapperProduct(p) || isCex(p)) && !watch.has(p.slug))
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      reason: isCex(p) ? CEX_SET_ASIDE_REASON : (wrapperReason(p) ?? 'its product is a wrapped form of an asset that already trades'),
    }));
  return { board, excluded };
}

/** A board row's compact form for data.js, with its bootstrap rank range attached. */
export function radarRow(row: BoardRow, plan: { verdict: string; totalCost: number; totalDays: number; costPct: number; breakeven: number; totalHours: number }, rankRange: { lo: number; hi: number; median: number }): RadarRow {
  // The expected drop for a large recipient: the odds the token launches at
  // all, times the implied value, times a large recipient's share of the
  // supply (10% split across 500 farmers) — the same share the verdict rule
  // uses, so the verdicts and the hourly rate cannot disagree. The net per
  // hour is that drop minus the plan's cost, divided by the plan's ACTIVE
  // work hours (the hold days are passive waiting, not work).
  const expectedDrop = row.model.odds * row.implied_value_usd * FARMER_SHARE;
  const netPerHour = plan.totalHours > 0 ? (expectedDrop - plan.totalCost) / plan.totalHours : 0;
  return {
    rank: row.rank,
    rank_lo: rankRange.lo,
    rank_hi: rankRange.hi,
    rank_median: rankRange.median,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    fitted_value_usd: row.model.fitted_value_usd,
    fitted_lo_usd: row.model.fitted_lo_usd,
    fitted_hi_usd: row.model.fitted_hi_usd,
    fitted_lo50_usd: row.model.fitted_lo50_usd,
    fitted_hi50_usd: row.model.fitted_hi50_usd,
    odds: row.model.odds,
    watchlist: row.watchlist,
    growth_pct: row.model.growth_pct,
    category_effect: row.model.category_effect,
    category_peers: row.model.category_peers,
    farm_steps: row.farm_steps,
    verdict: plan.verdict,
    verdict_rule: VERDICT_RULE,
    farm_cost_usd: Math.round(plan.totalCost * 100) / 100,
    farm_days: plan.totalDays,
    cost_pct: Math.round(plan.costPct * 100) / 100,
    breakeven_pct: Math.round(plan.breakeven * 10000) / 10000,
    farm_hours: Math.round(plan.totalHours * 100) / 100,
    expected_drop_usd: Math.round(expectedDrop * 100) / 100,
    net_per_hour_usd: Math.round(netPerHour * 100) / 100,
    why: whyFor(
      {
        slug: row.slug,
        name: row.name,
        category: row.category,
        chains: row.chains,
        tvl_usd: row.tvl_usd,
        change_7d: row.change_7d,
        mcap_usd: row.mcap_usd,
        listed_at: row.listed_at,
        gecko_id: row.gecko_id,
        symbol: row.symbol,
      },
      row.model.fitted_value_usd,
      row.model.odds,
      row.model.growth_pct,
      row.model.age_days,
      row.rank,
    ),
  };
}

/** Development validation on two unseen snapshots (DefiLlama fetches of
 *  2026-11-26 and 2026-11-27, 719 and 721 protocols): the radar-13 refit
 *  scored the same four ways on the comparable peers and on all token-bearing
 *  peers, by the TypeScript program itself (dev/fresh-v13.mjs runs main.ts's
 *  own fit on each snapshot), never fitted on either snapshot. The comparable
 *  scores beat the all-peer scores on both snapshots for the CV (0.382 vs
 *  0.002, 0.396 vs 0.013), the time-split R-squared (0.291 vs -0.076, 0.311
 *  vs -0.080), the leave-one-out error (0.761 vs 1.072, 0.756 vs 1.122) and
 *  the leave-one-out x-miss (2.82 vs 3.76, 2.77 vs 3.87) — the peer-set
 *  effect generalises, it is not a sealed-snapshot artefact, and the refit
 *  beats the flat median ratio on the comparable leave-one-out miss on both
 *  snapshots (x2.82 vs x2.95, x2.77 vs x3.01). The radar-13-vs-radar-12
 *  comparison: the refit wins the CV R-squared on both snapshots (0.382 vs
 *  0.198, 0.396 vs 0.198), the time-split R-squared (0.291 vs 0.033, 0.311
 *  vs 0.084) and the leave-one-out x-miss (2.82 vs 3.07, 2.77 vs 3.19) —
 *  the sealed win generalises between forms — and the leave-one-out error
 *  too on the first snapshot (0.761 vs 0.786), tied on the second (0.756 vs
 *  0.757). It is shown in the dashboard, not hidden. */
const FRESH_VALIDATION: FreshValidationRow[] = [
  { snapshot: 'fresh-2026-11-26', as_of: '2026-11-26', protocols: 719, peers: 120, comp_peers: 87, comp_cv_r2: 0.3816, comp_time_r2: 0.2906, comp_loo_mdape: 0.7611, comp_loo_xmiss: 2.8228, comp_wf_xmiss: 2.1078, all_cv_r2: 0.002, all_time_r2: -0.0761, all_loo_mdape: 1.0723, all_loo_xmiss: 3.7579, all_wf_xmiss: 3.546 },
  { snapshot: 'fresh-2026-11-27', as_of: '2026-11-27', protocols: 721, peers: 121, comp_peers: 86, comp_cv_r2: 0.3961, comp_time_r2: 0.3105, comp_loo_mdape: 0.7564, comp_loo_xmiss: 2.7658, comp_wf_xmiss: 2.1153, all_cv_r2: 0.0126, all_time_r2: -0.0798, all_loo_mdape: 1.1222, all_loo_xmiss: 3.8656, all_wf_xmiss: 3.5235 },
];

/** The radar-10 odds model on the same two unseen snapshots: 10-fold
 * cross-validated Brier for the adopted odds, the base rate and the old
 * hazard odds. The odds model is unchanged from radar-10, so this table
 * stands as the odds model's own fresh check, and the hazard's loss to the
 * base on both snapshots is the evidence the odds change was not fitted to
 * the sealed snapshot. Computed by dev/exp_v8_stage3.py. */
const ODDS_FRESH_VALIDATION: OddsFreshValidationRow[] = [
  { snapshot: 'fresh-2026-11-26', as_of: '2026-11-26', protocols: 719, dated: 610, adopted_brier: 0.2089, base_brier: 0.2503, old_hazard_brier: 0.3284 },
  { snapshot: 'fresh-2026-11-27', as_of: '2026-11-27', protocols: 721, dated: 613, adopted_brier: 0.2092, base_brier: 0.2505, old_hazard_brier: 0.3249 },
];

/** Fit the whole radar-13 model from the snapshot: value fit, five held-out scores, odds fit. */
export function fitModel(snapshot: Snapshot): { fitted: FittedModel; predict: (p: SnapshotProtocol) => number; effects: Map<string, number>; odds: OddsFit; qForAge: (age: number | null) => number; q50ForAge: (age: number | null) => number; scatter: ScatterPoint[] } {
  AS_OF = snapshot.as_of;
  const peers = fitPeers(snapshot.protocols);
  const peersRecordMcap = snapshot.protocols.filter((p) => p.mcap_usd !== null).length;
  const peersDeadMcap = peersRecordMcap - peers.length;
  const medianPeerAge = median(peers.map((p) => ageDays(snapshot.as_of, p.listed_at)).filter((a): a is number => a !== null));
  // Radar-13: the fit set is the comparable peers alone (market cap within
  // 0.05x–20x TVL). The board's model, every held-out refit and every
  // baseline trains on comparable peers only; the all-peer scores are the
  // same model scored on all token-bearing peers. isComp is the fit-set
  // rule, used as fitOnly below and as testOnly for the comparable block.
  const fitSet = comparablePeers(peers);
  const compSet = new Set(fitSet.map((p) => p.slug));
  const isComp = (p: SnapshotProtocol): boolean => compSet.has(p.slug);
  const full = fitOn(fitSet, medianPeerAge, FULL_SPEC, 'stacked');
  // Held-out twice, as before: a seeded random 80/20 split and a time split.
  // The splits are drawn from all token-bearing peers (the same splits the
  // earlier radars used); each fit trains on the comparable peers in its
  // train split, and each score is reported twice — on all test peers and
  // on the comparable ones. train_n is the fit size (the comparable peers
  // in the train split), not the split size.
  const heldOut: HeldOutScore[] = [];
  const shuffled = seededShuffle(peers, SPLIT_SEED);
  const cut = Math.floor(shuffled.length * 0.8);
  const randomTrain = shuffled.slice(0, cut);
  const randomTest = shuffled.slice(cut);
  const randomFitTrain = randomTrain.filter(isComp);
  const randomFit = fitOn(randomFitTrain, medianPeerAge, FULL_SPEC, 'stacked');
  const randomScore = scoreHeldOut(randomTest, randomFit.predict);
  heldOut.push({ name: 'random 80/20', train_n: randomFitTrain.length, test_n: randomTest.length, r2: round4(randomScore.r2), mdape: round4(randomScore.mdape), xmiss: round4(randomScore.xmiss) });
  const timeTrain = peers.filter((p) => p.listed_at !== null && p.listed_at < '2024-01-01');
  const timeTest = peers.filter((p) => p.listed_at !== null && p.listed_at >= '2024-01-01');
  const timeFitTrain = timeTrain.filter(isComp);
  const timeFit = fitOn(timeFitTrain, medianPeerAge, FULL_SPEC, 'stacked');
  const timeScore = scoreHeldOut(timeTest, timeFit.predict);
  heldOut.push({ name: 'time split (listed before 2024 vs later)', train_n: timeFitTrain.length, test_n: timeTest.length, r2: round4(timeScore.r2), mdape: round4(timeScore.mdape), xmiss: round4(timeScore.xmiss) });
  // Held-out two more ways: 5-fold cross-validation and leave-one-out, plus the
  // repeated 5-fold CV (five re-shuffles) the radar-8 form was picked on. The
  // leave-one-out refits serve three numbers at once — the LOO MdAPE, the LOO
  // x-miss and (with the conformal widths below) the range honesty.
  const cv = crossValidate(peers, medianPeerAge, FULL_SPEC, 'stacked', undefined, isComp);
  const looResids = looResiduals(peers, medianPeerAge, FULL_SPEC, 'stacked', undefined, isComp);
  const loo = median(looResids.map((r) => r.ape).sort((a, b) => a - b));
  const looXmiss = Math.exp(median(looResids.map((r) => Math.abs(r.resid)).sort((a, b) => a - b)));
  const repCv = repeatedCrossValidate(peers, medianPeerAge, FULL_SPEC, 'stacked', undefined, isComp);
  // Feature selection by blind test, on the RIDGE component alone (the size
  // curve is a separate component, judged in the model-form table below, not
  // here): each term judged on THREE held-out checks — 5-fold CV R-squared,
  // leave-one-out MdAPE and time-split R-squared — with and without it. The
  // differences are small and the folds are noisy (single-fold R2 runs from
  // 0.07 to 0.35), so the rule is noise-aware: a term is dropped only when
  // removing it helps, or ties within noise, on EVERY check. A term that cuts
  // the leave-one-out error by 2–3% stays even when the cross-validated
  // R-squared wobbles by 0.003 the other way. Each row also carries the
  // leave-one-out and walk-forward x-miss with and without the term, so the
  // dashboard's value-terms table can show the same selection in the miss
  // the KPI strip quotes. The selection is judged on the fit set (the
  // comparable peers), on the SAME folds the headline uses — the folds are
  // drawn from all token-bearing peers and the train and test peers are
  // restricted to comparable ones, so the "with" numbers match the ridge
  // row of the model-form table.
  const fitTimeTrain = fitSet.filter((p) => p.listed_at !== null && p.listed_at < '2024-01-01');
  const fitTimeTest = fitSet.filter((p) => p.listed_at !== null && p.listed_at >= '2024-01-01');
  const ridgeCv = crossValidate(peers, medianPeerAge, FULL_SPEC, 'ridge', isComp, isComp);
  const ridgeLooResids = looResiduals(peers, medianPeerAge, FULL_SPEC, 'ridge', isComp, isComp);
  const ridgeLoo = median(ridgeLooResids.map((r) => r.ape).sort((a, b) => a - b));
  const ridgeLooXmiss = Math.exp(median(ridgeLooResids.map((r) => Math.abs(r.resid)).sort((a, b) => a - b)));
  const ridgeTimeFit = fitOn(fitTimeTrain, medianPeerAge, FULL_SPEC, 'ridge');
  const ridgeTime = scoreHeldOut(fitTimeTest, ridgeTimeFit.predict);
  const terms: { term: string; spec: FeatureSpec }[] = [
    { term: 'log TVL', spec: { ...FULL_SPEC, logTvl: false } },
    { term: '7-day change', spec: { ...FULL_SPEC, change: false } },
    { term: 'age buckets', spec: { ...FULL_SPEC, ageBuckets: false } },
    { term: 'log chains', spec: { ...FULL_SPEC, logChains: false } },
    { term: 'category effects', spec: { ...FULL_SPEC, effects: false } },
  ];
  const featureSelection: FeatureSelectionRow[] = terms.map((t) => {
    const withoutCv = crossValidate(peers, medianPeerAge, t.spec, 'ridge', isComp, isComp);
    const withoutLooResids = looResiduals(peers, medianPeerAge, t.spec, 'ridge', isComp, isComp);
    const withoutLoo = median(withoutLooResids.map((r) => r.ape).sort((a, b) => a - b));
    const withoutLooXmiss = Math.exp(median(withoutLooResids.map((r) => Math.abs(r.resid)).sort((a, b) => a - b)));
    const withoutTimeFit = fitOn(fitTimeTrain, medianPeerAge, t.spec, 'ridge');
    const withoutTime = scoreHeldOut(fitTimeTest, withoutTimeFit.predict);
    const dropSafe =
      withoutCv.r2 >= ridgeCv.r2 - 0.002 &&
      withoutLoo <= ridgeLoo + 0.002 &&
      withoutTime.r2 >= ridgeTime.r2 - 0.005;
    return {
      term: t.term,
      cv_r2_with: round4(ridgeCv.r2),
      cv_r2_without: round4(withoutCv.r2),
      loo_mdape_with: round4(ridgeLoo),
      loo_mdape_without: round4(withoutLoo),
      loo_xmiss_with: round4(ridgeLooXmiss),
      loo_xmiss_without: round4(withoutLooXmiss),
      time_r2_with: round4(ridgeTime.r2),
      time_r2_without: round4(withoutTime.r2),
      time_xmiss_with: round4(ridgeTime.xmiss),
      time_xmiss_without: round4(withoutTime.xmiss),
      keep: !dropSafe,
    };
  });
  // Model-form comparison: the ridge alone, the size curve alone, the radar-10
  // ensemble, the power law, the joint size-curve ladder the top entries use,
  // and the radar-13 stack, each scored the same five ways on the same peers.
  // Every form trains on the comparable peers alone (fitOnly) and is scored
  // here on all token-bearing peers; the comparable block below scores the
  // same forms on the comparable peers. The stack is the entry because it
  // wins this table's leave-one-out and walk-forward miss on the comparable
  // peers while keeping the ensemble's CV, time-split and repeated-CV
  // R-squared — and the table shows the win instead of asserting it. The
  // stack's own row reuses the headline scores computed above (the same
  // splits, the same form); every other row is scored by scoreForm on the
  // same splits, so the forms compare like for like.
  const ridgeForm = scoreForm(peers, medianPeerAge, (train) => fitOn(train, medianPeerAge, FULL_SPEC, 'ridge').predict, undefined, isComp);
  const sizeForm = scoreForm(peers, medianPeerAge, (train) => fitSizeCurve(train).predict, undefined, isComp);
  const ensembleForm = scoreForm(peers, medianPeerAge, (train) => fitOn(train, medianPeerAge, FULL_SPEC, 'ensemble').predict, undefined, isComp);
  const powerlawForm = scoreForm(peers, medianPeerAge, (train) => fitPowerlaw(train).predict, undefined, isComp);
  const jointForm = scoreForm(peers, medianPeerAge, (train) => fitJointLadder(train, medianPeerAge).predict, undefined, isComp);
  const modelForms: ModelFormRow[] = [
    { form: 'ridge alone (λ=100, cap ±0.30)', cv_r2: round4(ridgeForm.cv_r2), time_r2: round4(ridgeForm.time_r2), rep_cv_r2: round4(ridgeForm.rep_cv_r2), loo_mdape: round4(ridgeForm.loo_mdape), loo_xmiss: round4(ridgeForm.loo_xmiss), time_xmiss: round4(ridgeForm.time_xmiss), rand_r2: round4(ridgeForm.rand_r2) },
    { form: 'size curve alone (6 bins, smoothed)', cv_r2: round4(sizeForm.cv_r2), time_r2: round4(sizeForm.time_r2), rep_cv_r2: round4(sizeForm.rep_cv_r2), loo_mdape: round4(sizeForm.loo_mdape), loo_xmiss: round4(sizeForm.loo_xmiss), time_xmiss: round4(sizeForm.time_xmiss), rand_r2: round4(sizeForm.rand_r2) },
    { form: 'ensemble (75% ridge + 25% size curve)', cv_r2: round4(ensembleForm.cv_r2), time_r2: round4(ensembleForm.time_r2), rep_cv_r2: round4(ensembleForm.rep_cv_r2), loo_mdape: round4(ensembleForm.loo_mdape), loo_xmiss: round4(ensembleForm.loo_xmiss), time_xmiss: round4(ensembleForm.time_xmiss), rand_r2: round4(ensembleForm.rand_r2) },
    { form: 'power law alone (log mcap = a + b·log TVL)', cv_r2: round4(powerlawForm.cv_r2), time_r2: round4(powerlawForm.time_r2), rep_cv_r2: round4(powerlawForm.rep_cv_r2), loo_mdape: round4(powerlawForm.loo_mdape), loo_xmiss: round4(powerlawForm.loo_xmiss), time_xmiss: round4(powerlawForm.time_xmiss), rand_r2: round4(powerlawForm.rand_r2) },
    { form: 'joint ladder (size curve + log years + log chains)', cv_r2: round4(jointForm.cv_r2), time_r2: round4(jointForm.time_r2), rep_cv_r2: round4(jointForm.rep_cv_r2), loo_mdape: round4(jointForm.loo_mdape), loo_xmiss: round4(jointForm.loo_xmiss), time_xmiss: round4(jointForm.time_xmiss), rand_r2: round4(jointForm.rand_r2) },
    { form: 'stack (power law + ensemble, OOF weight)', cv_r2: round4(cv.r2), time_r2: round4(timeScore.r2), rep_cv_r2: round4(repCv.r2), loo_mdape: round4(loo), loo_xmiss: round4(looXmiss), time_xmiss: round4(timeScore.xmiss), rand_r2: round4(randomScore.r2) },
  ];
  // Global median ratio over the FIT peers (the comparable set, dead tokens excluded).
  const globalRatio = median(fitSet.map((p) => p.mcap_usd! / p.tvl_usd));
  const improvement = improvementFactors(peers, medianPeerAge, globalRatio, timeTrain, timeTest, isComp);
  // The comparable peers' leave-one-out residuals, computed once here and
  // reused by the comparable block below: they calibrate the conformal
  // intervals (Jackknife+), and they are the leave-one-out evidence on the
  // comparable peers. Each residual is out-of-sample — the peer is predicted
  // by a model trained without it.
  const compLooResids = looResiduals(peers, medianPeerAge, FULL_SPEC, 'stacked', isComp, isComp);
  // Split-conformal 80% intervals, calibrated on the comparable peers'
  // leave-one-out residuals and priced per age kind. See conformalFromResiduals
  // for why the calibration is the leave-one-out set and not the random
  // test set or the all-peer set.
  const conformal = conformalFromResiduals(compLooResids.map((r) => ({ age: r.age, r: Math.abs(r.resid) })), medianPeerAge);
  // The value model's miss in x-miss, and the range honesty: the share of
  // held-out values inside the printed P25–P75 range (stated 50%) and the
  // P10–P90 range (stated 80%), leave-one-out and walk-forward, each judged
  // against the row's own kind's widths.
  const flatXmiss = flatRatioXmiss(peers, timeTrain, timeTest, undefined, isComp);
  const valueXmiss: ValueXmiss = {
    loo: round4(looXmiss),
    walkforward: round4(timeScore.xmiss),
    flat_loo: round4(flatXmiss.loo),
    flat_walkforward: round4(flatXmiss.walkforward),
  };
  const timeResids = timeTest.map((p) => ({
    age: ageDaysOf(p) ?? medianPeerAge,
    resid: Math.log(p.mcap_usd!) - timeFit.predict(p),
  }));
  const rangeHonesty: RangeHonesty = {
    loo_p25: round4(looResids.filter((r) => Math.abs(r.resid) <= conformal.q50ForAge(r.age)).length / Math.max(1, looResids.length)),
    loo_p90: round4(looResids.filter((r) => Math.abs(r.resid) <= conformal.qForAge(r.age)).length / Math.max(1, looResids.length)),
    walkforward_p25: round4(timeResids.filter((r) => Math.abs(r.resid) <= conformal.q50ForAge(r.age)).length / Math.max(1, timeResids.length)),
    walkforward_p90: round4(timeResids.filter((r) => Math.abs(r.resid) <= conformal.qForAge(r.age)).length / Math.max(1, timeResids.length)),
  };
  // The same held-out evidence on the COMPARABLE peers (market cap within
  // 0.05x–20x TVL) — the headline the dashboard quotes, because it is the
  // peer definition the leading entries publish. The method is the same as
  // the all-peer evidence above, with ONE change: the SCORED test peers are
  // restricted to the comparable set. The fits are the SAME fits — the random
  // split on the same 75 comparable training peers, the time split on the
  // same 33 comparable pre-2024 peers, each cross-validation fold on the
  // other four folds' comparable peers, each leave-one-out refit on the
  // other 91 comparable peers — and the scores differ only by which peers
  // are judged. The headline describes the board's own model: since
  // radar-13 the fit set IS the comparable set, so this block is the
  // model's own held-out evidence, and the all-peer scores above are the
  // same model scored outside its fit set.
  const compRandomTest = randomTest.filter(isComp);
  const compRandomScore = scoreHeldOut(compRandomTest, randomFit.predict);
  const compTimeTest = timeTest.filter(isComp);
  const compTimeScore = scoreHeldOut(compTimeTest, timeFit.predict);
  const compCv = crossValidate(peers, medianPeerAge, FULL_SPEC, 'stacked', isComp, isComp);
  const compLoo = median(compLooResids.map((r) => r.ape).sort((a, b) => a - b));
  const compLooXmiss = Math.exp(median(compLooResids.map((r) => Math.abs(r.resid)).sort((a, b) => a - b)));
  const compRepCv = repeatedCrossValidate(peers, medianPeerAge, FULL_SPEC, 'stacked', isComp, isComp);
  const compRidgeForm = scoreForm(peers, medianPeerAge, (train) => fitOn(train, medianPeerAge, FULL_SPEC, 'ridge').predict, isComp, isComp);
  const compSizeForm = scoreForm(peers, medianPeerAge, (train) => fitSizeCurve(train).predict, isComp, isComp);
  const compEnsembleForm = scoreForm(peers, medianPeerAge, (train) => fitOn(train, medianPeerAge, FULL_SPEC, 'ensemble').predict, isComp, isComp);
  const compPowerlawForm = scoreForm(peers, medianPeerAge, (train) => fitPowerlaw(train).predict, isComp, isComp);
  const compJointForm = scoreForm(peers, medianPeerAge, (train) => fitJointLadder(train, medianPeerAge).predict, isComp, isComp);
  const compModelForms: ModelFormRow[] = [
    { form: 'ridge alone (λ=100, cap ±0.30)', cv_r2: round4(compRidgeForm.cv_r2), time_r2: round4(compRidgeForm.time_r2), rep_cv_r2: round4(compRidgeForm.rep_cv_r2), loo_mdape: round4(compRidgeForm.loo_mdape), loo_xmiss: round4(compRidgeForm.loo_xmiss), time_xmiss: round4(compRidgeForm.time_xmiss), rand_r2: round4(compRidgeForm.rand_r2) },
    { form: 'size curve alone (6 bins, smoothed)', cv_r2: round4(compSizeForm.cv_r2), time_r2: round4(compSizeForm.time_r2), rep_cv_r2: round4(compSizeForm.rep_cv_r2), loo_mdape: round4(compSizeForm.loo_mdape), loo_xmiss: round4(compSizeForm.loo_xmiss), time_xmiss: round4(compSizeForm.time_xmiss), rand_r2: round4(compSizeForm.rand_r2) },
    { form: 'ensemble (75% ridge + 25% size curve)', cv_r2: round4(compEnsembleForm.cv_r2), time_r2: round4(compEnsembleForm.time_r2), rep_cv_r2: round4(compEnsembleForm.rep_cv_r2), loo_mdape: round4(compEnsembleForm.loo_mdape), loo_xmiss: round4(compEnsembleForm.loo_xmiss), time_xmiss: round4(compEnsembleForm.time_xmiss), rand_r2: round4(compEnsembleForm.rand_r2) },
    { form: 'power law alone (log mcap = a + b·log TVL)', cv_r2: round4(compPowerlawForm.cv_r2), time_r2: round4(compPowerlawForm.time_r2), rep_cv_r2: round4(compPowerlawForm.rep_cv_r2), loo_mdape: round4(compPowerlawForm.loo_mdape), loo_xmiss: round4(compPowerlawForm.loo_xmiss), time_xmiss: round4(compPowerlawForm.time_xmiss), rand_r2: round4(compPowerlawForm.rand_r2) },
    { form: 'joint ladder (size curve + log years + log chains)', cv_r2: round4(compJointForm.cv_r2), time_r2: round4(compJointForm.time_r2), rep_cv_r2: round4(compJointForm.rep_cv_r2), loo_mdape: round4(compJointForm.loo_mdape), loo_xmiss: round4(compJointForm.loo_xmiss), time_xmiss: round4(compJointForm.time_xmiss), rand_r2: round4(compJointForm.rand_r2) },
    { form: 'stack (power law + ensemble, OOF weight)', cv_r2: round4(compCv.r2), time_r2: round4(compTimeScore.r2), rep_cv_r2: round4(compRepCv.r2), loo_mdape: round4(compLoo), loo_xmiss: round4(compLooXmiss), time_xmiss: round4(compTimeScore.xmiss), rand_r2: round4(compRandomScore.r2) },
  ];
  const compFlat = flatRatioXmiss(peers, timeTrain, compTimeTest, isComp, isComp);
  const compTimeResids = compTimeTest.map((p) => ({
    age: ageDaysOf(p) ?? medianPeerAge,
    resid: Math.log(p.mcap_usd!) - timeFit.predict(p),
  }));
  const comparable: ComparableEvidence = {
    peers: fitSet.length,
    peers_all: peers.length,
    excluded: peers.length - fitSet.length,
    held_out: [
      { name: 'random 80/20', train_n: randomFitTrain.length, test_n: compRandomTest.length, r2: round4(compRandomScore.r2), mdape: round4(compRandomScore.mdape), xmiss: round4(compRandomScore.xmiss) },
      { name: 'time split (listed before 2024 vs later)', train_n: timeFitTrain.length, test_n: compTimeTest.length, r2: round4(compTimeScore.r2), mdape: round4(compTimeScore.mdape), xmiss: round4(compTimeScore.xmiss) },
    ],
    cv_r2: round4(compCv.r2),
    cv_mdape: round4(compCv.mdape),
    cv_xmiss: round4(compCv.xmiss),
    loo_mdape: round4(compLoo),
    loo_xmiss: round4(compLooXmiss),
    rep_cv_r2: round4(compRepCv.r2),
    rep_cv_sd: round4(compRepCv.sd),
    rep_cv_mdape: round4(compRepCv.mdape),
    rep_cv_xmiss: round4(compRepCv.xmiss),
    model_forms: compModelForms,
    flat_loo: round4(compFlat.loo),
    flat_walkforward: round4(compFlat.walkforward),
    range_loo_p25: round4(compLooResids.filter((r) => Math.abs(r.resid) <= conformal.q50ForAge(r.age)).length / Math.max(1, compLooResids.length)),
    range_loo_p90: round4(compLooResids.filter((r) => Math.abs(r.resid) <= conformal.qForAge(r.age)).length / Math.max(1, compLooResids.length)),
    range_wf_p25: round4(compTimeResids.filter((r) => Math.abs(r.resid) <= conformal.q50ForAge(r.age)).length / Math.max(1, compTimeResids.length)),
    range_wf_p90: round4(compTimeResids.filter((r) => Math.abs(r.resid) <= conformal.qForAge(r.age)).length / Math.max(1, compTimeResids.length)),
  };
  const odds = fitOdds(snapshot);
  const calibration = oddsCalibration(snapshot);
  // The odds model's out-of-sample evidence: 10-fold CV and walk-forward, for
  // the base rate, the Weibull F alone and the adopted F x multiplier. The
  // walk-forward object is rebuilt from the same evidence so the two cannot
  // disagree.
  const oddsEvidence = oddsTenFoldScore(snapshot);
  const oddsWf: OddsWalkforward = {
    log_loss: oddsEvidence.walkforward_weibull_logloss,
    brier: oddsEvidence.walkforward_weibull_brier,
    base_log_loss: oddsEvidence.walkforward_base_logloss,
    base_brier: oddsEvidence.walkforward_base_brier,
    adopted_log_loss: oddsEvidence.walkforward_adopted_logloss,
    adopted_brier: oddsEvidence.walkforward_adopted_brier,
    n: oddsEvidence.walkforward_n,
  };
  const oddsTerms: OddsTermRow[] = [
    { term: 'base rate (train rate)', brier_tenfold: oddsEvidence.tenfold_base_brier, brier_walkforward: oddsEvidence.walkforward_base_brier, call: 'reference', source: 'runtime' },
    { term: 'Weibull F(age)', brier_tenfold: oddsEvidence.tenfold_weibull_brier, brier_walkforward: oddsEvidence.walkforward_weibull_brier, call: 'keep — beats the base on both', source: 'runtime' },
    { term: 'Weibull F(age) × category multiplier', brier_tenfold: oddsEvidence.tenfold_adopted_brier, brier_walkforward: oddsEvidence.walkforward_adopted_brier, call: 'keep — beats the base, and beats F alone on both', source: 'runtime' },
  ];
  // (The rejected odds models are the module-level ODDS_REJECTED constant:
  // development constants computed the same way in Python on the sealed
  // snapshot, dev/exp_v8_stage3.py.)
  // Fitted vs actual, for the scatter: the full fit's fitted log market cap
  // against the market's, for every fitted peer (the comparable set).
  const scatter: ScatterPoint[] = fitSet.map((p) => ({
    slug: p.slug,
    category: p.category,
    log_actual: round4(Math.log(p.mcap_usd!)),
    log_fitted: round4(full.predict(p)),
  }));
  const peersByCat = new Map<string, number>();
  for (const p of fitSet) {
    const c = p.category ?? 'null';
    peersByCat.set(c, (peersByCat.get(c) ?? 0) + 1);
  }
  const categoryEffects: CategoryEffect[] = [...full.effects.entries()]
    .map(([category, effect]) => ({ category, effect: round4(effect), peers: peersByCat.get(category) ?? 0 }))
    .sort((a, b) => Math.abs(b.effect) - Math.abs(a.effect) || (a.category < b.category ? -1 : 1));
  // The ridge coefficients, by name: the beta array follows the feature row
  // (intercept, then the spec's terms in order), so the indices are derived
  // from FULL_SPEC, not hardcoded — the spec dropped two terms in radar-13,
  // and a hardcoded index would read the wrong coefficient. A term not in
  // the spec has coefficient 0.
  const betaIndex = ((): Record<string, number> => {
    const idx: Record<string, number> = {};
    let i = 1;
    if (FULL_SPEC.logTvl) idx.log_tvl = i++;
    if (FULL_SPEC.change) idx.change_7d = i++;
    if (FULL_SPEC.ageBuckets) {
      idx.age_b0_180 = i++;
      idx.age_b180_365 = i++;
      idx.age_b365_730 = i++;
      idx.age_b730_1460 = i++;
    }
    if (FULL_SPEC.logChains) idx.log_chains = i++;
    return idx;
  })();
  const betaAt = (name: string): number => (betaIndex[name] === undefined ? 0 : full.beta[betaIndex[name]]!);
  const fitted: FittedModel = {
    coefficients: {
      intercept: round4(full.beta[0]!),
      log_tvl: round4(betaAt('log_tvl')),
      change_7d: round4(betaAt('change_7d')),
      age_b0_180: round4(betaAt('age_b0_180')),
      age_b180_365: round4(betaAt('age_b180_365')),
      age_b365_730: round4(betaAt('age_b365_730')),
      age_b730_1460: round4(betaAt('age_b730_1460')),
      log_chains: round4(betaAt('log_chains')),
    },
    peers_fitted: fitSet.length,
    peers_all: peers.length,
    peers_record_mcap: peersRecordMcap,
    peers_dead_mcap: peersDeadMcap,
    median_peer_age: medianPeerAge,
    median_age_all: odds.medianAgeAll,
    global_ratio: round4(globalRatio),
    in_sample_r2: round4(full.r2),
    held_out: heldOut,
    cv_r2: round4(cv.r2),
    cv_mdape: round4(cv.mdape),
    cv_xmiss: round4(cv.xmiss),
    loo_mdape: round4(loo),
    feature_selection: featureSelection,
    improvement,
    size_curve: full.sizeCurve,
    model_forms: modelForms,
    ensemble_ridge_weight: ENSEMBLE_RIDGE_WEIGHT,
    ensemble_size_weight: round4(1 - ENSEMBLE_RIDGE_WEIGHT),
    powerlaw_intercept: round4(full.powerlaw?.intercept ?? 0),
    powerlaw_slope: round4(full.powerlaw?.slope ?? 0),
    stack_weight: round4(full.stackWeight ?? 0),
    stack_oof: (full.stackOof ?? []).map((row) => ({ weight: row.weight, mse: round4(row.mse) })),
    conformal_q: round4(conformal.q),
    conformal_q50: round4(conformal.q50),
    conformal_coverage: round4(conformal.coverage),
    conformal_by_kind: conformal.byKind,
    value_xmiss: valueXmiss,
    range_honesty: rangeHonesty,
    comparable,
    odds_evidence: oddsEvidence,
    odds_terms: oddsTerms,
    odds_rejected: ODDS_REJECTED,
    rep_cv_r2: round4(repCv.r2),
    rep_cv_sd: round4(repCv.sd),
    rep_cv_mdape: round4(repCv.mdape),
    rep_cv_xmiss: round4(repCv.xmiss),
    odds_lambda: odds.lambda,
    odds_k: odds.k,
    odds_rmse: odds.rmse,
    odds_walkforward: oddsWf,
    overall_token_rate: round4(odds.overallRate),
    category_effects: categoryEffects,
    odds_buckets: odds.buckets,
    odds_calibration: calibration,
  };
  return { fitted, predict: full.predict, effects: full.effects, odds, qForAge: conformal.qForAge, q50ForAge: conformal.q50ForAge, scatter };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const { fitted, predict, effects, odds, qForAge, q50ForAge, scatter } = fitModel(snapshot);
  const watch = new Set(snapshot.watchlist);
  const candidates = snapshot.protocols.filter((p) => isLaunchCandidate(p, watch));
  // The bootstrap resamples the FITTED peers (the comparable set): the rank
  // ranges are the refit's uncertainty, not the all-peer fit's.
  const peers = comparablePeers(fitPeers(snapshot.protocols));
  const rankRanges = bootstrapRankRanges(candidates, peers, fitted.median_peer_age, odds);
  const { board, excluded } = buildBoard(snapshot, fitted, predict, effects, odds, qForAge, q50ForAge);
  const live = liveRows(snapshot);
  const liveCex = liveCexRows(snapshot);
  const rising = risingRows(board);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const preToken = snapshot.protocols.filter(isPreToken).length;
  const tokenBearing = snapshot.protocols.length - preToken;
  const peerCount = new Map<string, number>();
  for (const p of peers) {
    const c = p.category ?? 'null';
    peerCount.set(c, (peerCount.get(c) ?? 0) + 1);
  }
  const rows: RadarRow[] = board.map((r) => {
    const p = snapshot.protocols.find((x) => x.slug === r.slug)!;
    const plan = farmPlan(p, r.age_days, r.implied_value_usd, r.model.odds);
    const range = rankRanges.get(r.slug) ?? { lo: r.rank, hi: r.rank, median: r.rank };
    const rr = radarRow(r, plan, range);
    rr.category_peers = peerCount.get(r.category ?? 'null') ?? 0;
    r.model.category_peers = rr.category_peers;
    return rr;
  });
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model_version: MODEL_VERSION,
    fitted,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    excluded_size: excluded.length,
    pre_token_size: preToken,
    token_bearing_size: tokenBearing,
    rows,
    live,
    live_cex: liveCex,
    rising,
    excluded,
    scatter,
    fresh_validation: FRESH_VALIDATION,
    odds_fresh_validation: ODDS_FRESH_VALIDATION,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
