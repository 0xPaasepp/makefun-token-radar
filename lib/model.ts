// The token radar's model, version "radar-6": a fitted value model with launch odds.
//
// A protocol that records no token has no market price, so the radar prices it from the
// snapshot's own figures — fitted, not hand-picked. Two fits, both computed at runtime
// from the sealed snapshot, deterministic, standard library only:
//
//   1. Value: an ordinary least-squares fit of log(market cap) on the protocols that
//      record a positive market cap (128 of the 144 that record one at all; the other 16
//      record a market cap of $0 or less — dead tokens — and log(0) is undefined, so they
//      cannot be fitted and are named here instead of silently dropped). Features, all
//      from the snapshot: log(TVL), the 7-day TVL change clamped to [-50, +100] with a
//      missing change counted as 0, age in days with a missing listing date counted as
//      the fitted peers' median age, and log(chain count). On top of the regression,
//      each category carries a shrunk residual effect: the mean residual of its fitted
//      peers, shrunk toward zero as (n * mean) / (n + 3), so a thin category cannot
//      swing a price on one protocol. The fit is solved with a small hand-rolled
//      Gaussian-elimination solver (solveLinear). Every fitted coefficient is shown on
//      the dashboard, so a reader can check the maths against this file.
//
//      The fit is tested held-out twice, and both scores are shown on the dashboard:
//      (a) a random 80/20 split, seeded and deterministic, and (b) a time split —
//      fitted on protocols listed before 2024-01-01, tested on protocols listed
//      later. Each reports R-squared (in log space) and the median absolute
//      percentage error (in dollars). The honest result on this snapshot: the
//      snapshot's figures explain about a third of log market cap in-sample, and the
//      held-out scores are near zero — a token's market cap varies by six orders of
//      magnitude per dollar of TVL, and no four features tame that. The dashboard
//      says so plainly. The fitted value is still the model's best pricing anchor:
//      it is derived from the snapshot's figures, not asserted, and every row shows
//      its fitted value and its factors so the claim can be checked.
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
//   implied_value_usd = odds x exp(fitted log market cap), capped at $50B, floored
//   at $1. Every row shows its fitted value, its odds, and each factor.
//
// The board ranks the launch candidates among the snapshot's 342 pre-token
// protocols: the watchlist (40, the floor) plus every other protocol that records
// no token AND could plausibly launch one. What it does NOT rank is the other half
// of "records no token": a protocol whose product is a wrapped, bridged or staked
// form of an asset that already trades has no token of its own to launch, however
// large its TVL. Those 90 are set aside, listed apart on the dashboard with the
// reason, and never ranked. A centralised exchange stays ranked: an exchange can
// launch a token. The rule is by category, never by name, and a watchlist slug is
// never set aside (the gate requires every watchlist row ranked).
//
// Every farm plan ends in a verdict, computed from the row: the plan's total cost
// (capital deployed plus gas across its steps) and total days against the implied
// value and the odds. Farm if odds >= 0.35 and cost < 1% of implied value; Skip if
// odds < 0.15 or cost > 2% of implied value; Watch otherwise. The rule is stated
// on the dashboard next to the verdicts, so the call can be checked.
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
export const MODEL_VERSION = 'radar-6';

/** How many live-token protocols the comparables view carries, by market cap. */
export const LIVE_ROWS = 24;

/** How many live-token exchanges the CEX comparables view carries, by market cap. */
export const LIVE_CEX_ROWS = 12;

/** The cap on an implied value, and its floor. */
export const IMPLIED_CAP_USD = 50_000_000_000;

/** The seed for the random held-out split: fixed, so every run splits the same way. */
export const SPLIT_SEED = 20261114;

/** The shrinkage constant for category effects and category token rates. */
export const SHRINKAGE_K = 3;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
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

/** One age bucket's token rate and fitted odds, for the dashboard's odds table. */
export interface OddsBucket {
  age_lo: number;
  age_hi: number;
  protocols: number;
  token_rate: number;
  fitted_rate: number;
  odds_1y: number;
}

/** One held-out evaluation: R-squared in log space, median absolute percentage error in dollars. */
export interface HeldOutScore {
  name: string;
  train_n: number;
  test_n: number;
  r2: number;
  mdape: number;
}

/** The fitted value model: coefficients, category effects, held-out scores, odds fit. */
export interface FittedModel {
  coefficients: { intercept: number; log_tvl: number; change_7d: number; age_days: number; log_chains: number };
  peers_fitted: number;
  peers_record_mcap: number;
  peers_dead_mcap: number;
  median_peer_age: number;
  median_age_all: number;
  global_ratio: number;
  in_sample_r2: number;
  held_out: HeldOutScore[];
  odds_lambda: number;
  odds_k: number;
  odds_rmse: number;
  overall_token_rate: number;
  category_effects: CategoryEffect[];
  odds_buckets: OddsBucket[];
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

/**
 * Solve A x = b by Gauss-Jordan elimination with partial pivoting. A small hand-rolled
 * solver, standard library only: the fit needs no dependency for five unknowns.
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
  return m.map((row, i) => row[n]! / m[i]![i]!);
}

/** Ordinary least squares: the coefficients minimising squared error for X rows and y targets. */
function ols(x: number[][], y: number[]): number[] {
  const k = x[0]!.length;
  const xtx: number[][] = Array.from({ length: k }, () => Array(k).fill(0));
  const xty: number[] = Array(k).fill(0);
  for (let i = 0; i < x.length; i++) {
    for (let a = 0; a < k; a++) {
      xty[a]! += x[i]![a]! * y[i]!;
      for (let b = 0; b < k; b++) xtx[a]![b]! += x[i]![a]! * x[i]![b]!;
    }
  }
  return solveLinear(xtx, xty);
}

/** The 7-day change as the model sees it: clamped to [-50, +100], missing counts as 0. */
function growthPctOf(p: SnapshotProtocol): number {
  return Math.min(100, Math.max(-50, finite(p.change_7d, 0)));
}

/** One protocol's feature row: [1, log TVL, clamped change, age, log chain count]. */
function featureRow(p: SnapshotProtocol, medianPeerAge: number): number[] {
  const age = ageDaysOf(p) ?? medianPeerAge;
  return [1, Math.log(p.tvl_usd), growthPctOf(p), age, Math.log(Math.max(1, p.chains.length))];
}

// ageDays needs the snapshot's as_of; keep a module-level binding set by fitValueModel.
let AS_OF = '';
function ageDaysOf(p: SnapshotProtocol): number | null {
  return ageDays(AS_OF, p.listed_at);
}

/** The protocols the value model can be fitted on: a positive market cap, so log(mcap) exists. */
function fitPeers(protocols: SnapshotProtocol[]): SnapshotProtocol[] {
  return protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0);
}

/**
 * Fit the value model on one set of peers: OLS on log(mcap), then each category's shrunk
 * residual effect. Returns the predictor and the in-sample R-squared, so held-out splits
 * can be fitted the same way and scored with the same function.
 */
function fitOn(
  peers: SnapshotProtocol[],
  medianPeerAge: number,
): { predict: (p: SnapshotProtocol) => number; beta: number[]; effects: Map<string, number>; r2: number } {
  const x = peers.map((p) => featureRow(p, medianPeerAge));
  const y = peers.map((p) => Math.log(p.mcap_usd!));
  const beta = ols(x, y);
  const base = (p: SnapshotProtocol): number => {
    const row = featureRow(p, medianPeerAge);
    return row.reduce((s, v, i) => s + v * beta[i]!, 0);
  };
  const residuals = new Map<string, number[]>();
  peers.forEach((p) => {
    const r = Math.log(p.mcap_usd!) - base(p);
    const c = p.category ?? 'null';
    if (!residuals.has(c)) residuals.set(c, []);
    residuals.get(c)!.push(r);
  });
  const effects = new Map<string, number>();
  for (const [c, rs] of residuals) {
    const mean = rs.reduce((a, v) => a + v, 0) / rs.length;
    effects.set(c, (rs.length * mean) / (rs.length + SHRINKAGE_K));
  }
  const predict = (p: SnapshotProtocol): number => base(p) + (effects.get(p.category ?? 'null') ?? 0);
  const ym = y.reduce((a, v) => a + v, 0) / y.length;
  const ssTot = y.reduce((a, v) => a + (v - ym) ** 2, 0);
  const ssRes = y.reduce((a, v, i) => a + (v - predict(peers[i]!)) ** 2, 0);
  return { predict, beta, effects, r2: ssTot > 0 ? 1 - ssRes / ssTot : 0 };
}

/** R-squared in log space and median absolute percentage error in dollars, for one test set. */
function scoreHeldOut(
  peers: SnapshotProtocol[],
  predict: (p: SnapshotProtocol) => number,
): { r2: number; mdape: number } {
  const ys = peers.map((p) => Math.log(p.mcap_usd!));
  const ps = peers.map(predict);
  const ym = ys.reduce((a, v) => a + v, 0) / ys.length;
  const ssTot = ys.reduce((a, v) => a + (v - ym) ** 2, 0);
  const ssRes = ys.reduce((a, v, i) => a + (v - ps[i]!) ** 2, 0);
  const apes = ys
    .map((v, i) => Math.abs(Math.exp(v) - Math.exp(ps[i]!)) / Math.exp(v))
    .sort((a, b) => a - b);
  return { r2: ssTot > 0 ? 1 - ssRes / ssTot : 0, mdape: median(apes) };
}

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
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

/**
 * Whether a protocol is one the board may rank: it records no token, and it is not a
 * wrapper product — unless the competition's own watchlist names it, which the gate
 * requires ranked. (No watchlist slug falls in a wrapper category in this snapshot, so
 * the guard changes nothing today; it keeps the rule safe if the sealed snapshot ever
 * names one.)
 */
export function isLaunchCandidate(p: SnapshotProtocol, watchlist: Set<string>): boolean {
  return isPreToken(p) && (!isWrapperProduct(p) || watchlist.has(p.slug));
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

function fitOdds(snapshot: Snapshot): OddsFit {
  const allAges = snapshot.protocols
    .map((p) => ageDays(snapshot.as_of, p.listed_at))
    .filter((a): a is number => a !== null);
  const medianAgeAll = median(allAges);
  const raw: { mid: number; n: number; rate: number }[] = [];
  const buckets: OddsBucket[] = [];
  for (const [lo, hi] of ODDS_BUCKETS) {
    const inBucket = snapshot.protocols.filter((p) => {
      const a = ageDays(snapshot.as_of, p.listed_at);
      return a !== null && a >= lo && a < hi;
    });
    if (inBucket.length === 0) continue;
    const launched = inBucket.filter((p) => !isPreToken(p)).length;
    const rate = launched / inBucket.length;
    raw.push({ mid: (lo + hi) / 2, n: inBucket.length, rate });
    buckets.push({ age_lo: lo, age_hi: hi, protocols: inBucket.length, token_rate: round4(rate), fitted_rate: 0, odds_1y: 0 });
  }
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
  const totalN = raw.reduce((a, pt) => a + pt.n, 0);
  const rmse = Math.sqrt(best.sse / Math.max(1, totalN));
  const surv = (a: number): number => Math.exp(-Math.pow(Math.max(0, a) / best.lambda, best.k));
  const oddsAt = (a: number): number => 1 - surv(a + 365) / surv(a);
  for (const b of buckets) {
    const mid = (b.age_lo + b.age_hi) / 2;
    b.fitted_rate = round4(1 - surv(mid));
    b.odds_1y = round4(oddsAt(mid));
  }
  const launchedAll = snapshot.protocols.filter((p) => !isPreToken(p)).length;
  const overallRate = launchedAll / snapshot.protocols.length;
  // Age-adjusted category multipliers: a category's observed launches over the
  // launches its age profile predicts under the fitted curve (the sum of F(age)
  // over its protocols), shrunk toward 1 as (observed + 3) / (expected + 3).
  // A raw token rate would double-count age — a young category looks launch-shy
  // only because its protocols are young — so the multiplier measures launches
  // against what the ages alone predict.
  const byCat = new Map<string, { observed: number; expected: number }>();
  for (const p of snapshot.protocols) {
    const c = p.category ?? 'null';
    const e = byCat.get(c) ?? { observed: 0, expected: 0 };
    if (!isPreToken(p)) e.observed += 1;
    e.expected += 1 - surv(ageDays(snapshot.as_of, p.listed_at) ?? medianAgeAll);
    byCat.set(c, e);
  }
  const categoryMult = new Map<string, number>();
  for (const [c, e] of byCat) {
    const shrunk = (e.observed + SHRINKAGE_K) / (e.expected + SHRINKAGE_K);
    categoryMult.set(c, Math.min(2.0, Math.max(0.25, shrunk)));
  }
  return { lambda: best.lambda, k: round4(best.k), rmse: round4(rmse), buckets, overallRate, medianAgeAll, categoryMult };
}

/** One protocol's launch odds: the age hazard times its category's multiplier, clamped. */
function launchOdds(p: SnapshotProtocol, odds: OddsFit): { odds: number; ageForOdds: number; mult: number } {
  const ageForOdds = ageDaysOf(p) ?? odds.medianAgeAll;
  const surv = (a: number): number => Math.exp(-Math.pow(Math.max(0, a) / odds.lambda, odds.k));
  const base = 1 - surv(ageForOdds + 365) / surv(ageForOdds);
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
      core: 'Open an account on {name}, finish identity verification, and deposit ${cap} of USDC so the account holds real funds.',
      second: 'Place one spot trade a week on {name}, alternating buy and sell, so the account shows trading activity rather than a single deposit.',
      weekly: 'Hold a balance on {name} through the week and read its announcements for any token, points or rewards program.',
      watch: 'Watch {name}\u2019s announcements and listing news: a new token or rewards program is usually announced there first.',
    },
  },
  {
    keys: ['lend', 'cdp', 'uncollateralized', 'collateral'],
    book: {
      core: 'Lend ${cap} of USDC into {name} on {chain} and leave it earning interest; check the supply rate before you deposit.',
      second: 'Borrow $40 of USDC against your deposit on {name} and repay it within the week, so the position shows both sides of the book.',
      weekly: 'Top up the lending position by $20 or claim the interest {name} has paid, whichever the week\u2019s rate favours.',
      watch: 'Watch {name}\u2019s supply rate and utilisation: a rate that stays below 1% for a month means the capital earns more elsewhere.',
    },
  },
  {
    keys: ['dex', 'liquidity manager', 'yield aggregator', 'yield', 'leveraged farm', 'farm'],
    book: {
      core: 'Add ${cap} of liquidity to {name}\u2019s deepest pool on {chain} and keep the position inside its active price range.',
      second: 'Stake the LP receipt in {name}\u2019s gauge or farm on {chain} so the same capital earns trading fees and rewards at once.',
      weekly: 'Rebalance the range or collect the week\u2019s trading fees on {name}, then re-add them to the pool.',
      watch: 'Watch the pool\u2019s volume and your position\u2019s range: out-of-range liquidity earns nothing until the price returns.',
    },
  },
  {
    keys: ['bridge', 'cross chain'],
    book: {
      core: 'Bridge ${cap} of USDC into {chain} through {name} and put the bridged funds to work in the destination app the same day.',
      second: 'Bridge a smaller amount back through {name} a week later, so the record shows two-way use rather than a single transfer.',
      weekly: 'Bridge a small amount each week through {name} on a different day, keeping the route active without moving much capital.',
      watch: 'Watch {name}\u2019s bridge fees and settlement time: a fee that doubles week over week is a reason to pause.',
    },
  },
  {
    keys: ['stak', 'restak', 'anchor btc', 'decentralized btc', 'staking pool'],
    book: {
      core: 'Stake ${cap} of the native asset through {name} on {chain} and keep the receipt token in the same wallet.',
      second: 'Use the receipt token as collateral or in a liquid pool on {chain}, so the stake keeps working while it earns yield.',
      weekly: 'Claim or restake the week\u2019s staking rewards through {name} instead of letting them sit unclaimed.',
      watch: 'Watch the validator or operator set behind {name}: a slashing event or an operator change is the signal to move.',
    },
  },
  {
    keys: ['rwa'],
    book: {
      core: 'Mint ${cap} of {name}\u2019s tokenised real-world asset on {chain} and hold it in the farming wallet.',
      second: 'Use the tokenised asset as collateral for a small borrow on {chain}, then repay it, to show the asset moving.',
      weekly: 'Check the asset\u2019s yield accrual and the issuer\u2019s reserve report for {name} each week.',
      watch: 'Watch the issuer\u2019s attestation and the asset\u2019s redemption queue: a paused redemption is the exit signal.',
    },
  },
  {
    keys: ['derivative', 'perpetual', 'options vault', 'interest rate', 'basis trading'],
    book: {
      core: 'Post ${cap} of USDC as collateral on {name} and open one small hedged trade, sized so a 10% move cannot liquidate it.',
      second: 'Close the trade and open the opposite side the following week, so the account shows two-way flow.',
      weekly: 'Check funding rates and open interest on {name}; skip the week when the funding rate is against your side.',
      watch: 'Watch {name}\u2019s funding rate and liquidation engine: a rate above 0.1% per 8 hours eats the position.',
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
      weekly: 'Review the vault\u2019s allocation report on {name} and rebalance when one strategy passes half the vault.',
      watch: 'Watch the curator\u2019s reallocation history on {name}: frequent churn is a warning sign.',
    },
  },
  {
    keys: ['stable', 'dual-token'],
    book: {
      core: 'Mint or hold ${cap} of the stable asset {name} issues on {chain} and keep it in the farming wallet.',
      second: 'Deposit the stable asset into a lending market on {chain} so it earns yield while you hold it.',
      weekly: 'Check the peg and the backing report for {name}\u2019s stable asset; a depeg below $0.99 is the exit signal.',
      watch: 'Watch the stable asset\u2019s peg and reserves: a backing report that stops updating is the reason to leave.',
    },
  },
  {
    keys: ['insurance'],
    book: {
      core: 'Buy ${cap} of cover through {name} on {chain} and keep the policy active for the full term.',
      second: 'Provide ${cap} of capital to {name}\u2019s underwriting pool on {chain} so you earn premiums as well as cover.',
      weekly: 'Check active claims and the pool\u2019s solvency ratio on {name} each week.',
      watch: 'Watch {name}\u2019s claims ratio: a pool paying out faster than it collects premiums is shrinking.',
    },
  },
  {
    keys: ['chain'],
    book: {
      core: 'Bridge ${cap} to the {name} chain and use its flagship app at least once a week.',
      second: 'Stake ${cap} of the chain\u2019s native asset through {name}\u2019s own staking, if it offers any, and keep the receipt.',
      weekly: 'Use one different app on the {name} chain each week so the wallet\u2019s history is not a single contract.',
      watch: 'Watch the {name} chain\u2019s block times and fees: a chain that stalls for hours is a reason to pause.',
    },
  },
  {
    keys: ['governance'],
    book: {
      core: 'Lock ${cap} of voting power through {name} on {chain} and vote on the next live proposal.',
      second: 'Delegate part of the position to an active delegate on {name} and keep the rest for your own votes.',
      weekly: 'Vote or comment on one {name} proposal a week; abstaining every week reads as inactive.',
      watch: 'Watch {name}\u2019s proposal queue: a proposal that changes emissions affects every farmer.',
    },
  },
  {
    keys: ['privacy'],
    book: {
      core: 'Deposit ${cap} into {name}\u2019s shielded pool on {chain} and leave it shielded for the full hold period.',
      second: 'Make one shielded transfer a week through {name} so the activity is regular, not a single deposit.',
      weekly: 'Check the shielded pool\u2019s anonymity set on {name}; a shrinking set is a reason to wait.',
      watch: 'Watch {name}\u2019s compliance notes: a pool that changes its policy mid-season can strand funds.',
    },
  },
  {
    keys: ['indexes'],
    book: {
      core: 'Buy ${cap} of {name}\u2019s index token on {chain} and hold it in the farming wallet.',
      second: 'Rebalance into the index\u2019s underlying assets once, through {name}, to show both directions.',
      weekly: 'Check the index composition on {name}; a rebalance week is the week to add.',
      watch: 'Watch the index\u2019s tracking error on {name}: a token that drifts far from its basket is mispriced.',
    },
  },
  {
    keys: ['payment', 'card issuer'],
    book: {
      core: 'Load ${cap} onto {name}\u2019s card or payment balance on {chain} and spend a small amount each week.',
      second: 'Keep a standing balance of ${cap} in {name} so the account shows held funds, not just pass-through.',
      weekly: 'Make one real payment a week through {name}; an unused card reads as dormant.',
      watch: 'Watch {name}\u2019s fees and limits: a fee rise that doubles the cost of a payment is a reason to pause.',
    },
  },
  {
    keys: ['otc'],
    book: {
      core: 'Place one OTC order of ${cap} through {name} on {chain} and let it fill at the quoted price.',
      second: 'List a small amount for sale through {name} the following week, so the account shows both sides.',
      weekly: 'Check {name}\u2019s order book depth each week; a thin book means wide spreads.',
      watch: 'Watch the spread on {name}: a spread above 2% on a liquid pair is a warning sign.',
    },
  },
  {
    keys: ['cedefi'],
    book: {
      core: 'Deposit ${cap} into {name}\u2019s CeDeFi vault on {chain} and keep the vault receipt in the farming wallet.',
      second: 'Move a third of the deposit to a second {name} strategy after two weeks.',
      weekly: 'Review {name}\u2019s vault performance report and rebalance when one strategy dominates.',
      watch: 'Watch the custodian behind {name}: a custodian change is the signal to reassess.',
    },
  },
];

const FALLBACK_BOOK: Playbook = {
  core: 'Put ${cap} of USDC to work inside {name}\u2019s flagship product on {chain} and keep the position open.',
  second: 'Use a second feature of {name} on {chain} the following week, so the wallet touches more than one contract.',
  weekly: 'Do one real on-chain action a week inside {name}: a deposit, a swap, a vote, or a claim.',
  watch: 'Watch {name}\u2019s own announcements and docs: a product that stops shipping updates is a reason to leave.',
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

/** The farm verdict rule, stated once so the dashboard and the plan agree word for word. */
export const VERDICT_RULE =
  'Farm when launch odds are at least 0.35 and the whole plan costs under 1% of the implied value; ' +
  'Skip when odds are under 0.15 or the plan costs over 2% of the implied value; Watch otherwise.';

/** The verdict for one row, from its odds and its cost as a share of its implied value. */
export function verdictFor(odds: number, costPct: number): string {
  if (odds < 0.15 || costPct > 2) return 'Skip';
  if (odds >= 0.35 && costPct < 1) return 'Farm';
  return 'Watch';
}

/** The verdict as a full sentence, with the numbers that produced it. */
function verdictText(verdict: string, cost: number, days: number, implied: number, costPct: number, odds: number): string {
  const costWord = cost < 100 ? `$${cost.toFixed(2)}` : `$${Math.round(cost)}`;
  return `Verdict: ${verdict.toUpperCase()} — this plan costs ${costWord} over ${days} days, ${costPct.toFixed(2)}% of the ${moneyShort(implied)} implied value, against launch odds of ${odds.toFixed(2)}. ${VERDICT_RULE}`;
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
): { steps: FarmStep[]; totalCost: number; totalDays: number; verdict: string; costPct: number } {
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
  const setup: FarmStep = isCex
    ? {
        text: `Open a fresh email address you use only for this exchange account, turn on two-factor authentication, and write the backup codes on paper, never in a screenshot.`,
        cost: 'nothing to set up',
        time: '10 minutes',
      }
    : {
        text: `Set up a fresh wallet that holds only the funds you plan to farm, and fund it with a little ${token} for gas on ${chain}. Write its recovery phrase on paper, never in a screenshot.`,
        cost: `${gasWord} of gas for the first transaction`,
        time: '5 minutes',
      };
  const unwind: FarmStep = isCex
    ? {
        text: `Write the account, the dates and every trade in a farm log, then plan the unwind: one withdrawal to your own wallet, checked in the account's withdrawal history.`,
        cost: 'nothing but the log',
        time: '5 minutes',
      }
    : {
        text: `Write the wallet, the dates and every transaction hash in a farm log, then plan the unwind: one withdrawal, checked on ${chain}\u2019s block explorer.`,
        cost: 'nothing but the log',
        time: '5 minutes',
      };
  const weeklyCost = isCex ? 'exchange fees only' : `${gasWord} of gas a week`;
  const steps: FarmStep[] = [
    setup,
    {
      text: fill(book.core, p.name, capital, chain),
      cost: isCex ? `$${capital} of capital; no gas, this is an exchange deposit` : `$${capital} of capital and ${gasWord} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: fill(book.second, p.name, capital, chain),
      cost: isCex ? `the $${capital} is already in the account; exchange fees only` : `${gasWord} of gas; the $${capital} is already in the position`,
      time: '10 minutes',
    },
    {
      text: fill(book.weekly, p.name, capital, chain),
      cost: weeklyCost,
      time: '10 minutes a week',
    },
    {
      text: `Keep the position open for at least ${hold} days, so your activity spans more than one snapshot window instead of a single day.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: fill(book.watch, p.name, capital, chain),
      cost: 'nothing to check',
      time: '10 minutes a week',
    },
    {
      text: `Check ${p.name}\u2019s own points or rewards page before you touch anything, and claim only from a link that page itself publishes.`,
      cost: 'nothing to check, and never pay anyone to claim for you',
      time: '10 minutes',
    },
    unwind,
    {
      text: verdictText(verdict, totalCost, hold, implied, costPct, odds),
      cost: isCex
        ? `$${totalCost} in all: $${capital} of capital plus about $5 of exchange fees`
        : `$${totalCost.toFixed(2)} in all: $${capital} of capital plus about $${gasTotal.toFixed(2)} of gas over ${txCount} transactions`,
      time: `${hold} days from the first deposit to the unwind`,
    },
  ];
  return { steps, totalCost, totalDays: hold, verdict, costPct };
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

/** The rising ten: the board's small, young, fast-growing protocols — TVL under $100M, a reported
 *  7-day change, at most two years old — fastest growth first. */
export function risingRows(board: BoardRow[]): RisingRow[] {
  return board
    .filter((r) => r.tvl_usd < 100_000_000 && r.change_7d !== null && r.age_days !== null && r.age_days <= 730)
    .sort((a, b) => (b.change_7d ?? 0) - (a.change_7d ?? 0) || (a.slug < b.slug ? -1 : 1))
    .slice(0, 10)
    .map((r) => {
      const g = r.change_7d ?? 0;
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
): { board: BoardRow[]; excluded: ExcludedRow[] } {
  const watch = new Set(snapshot.watchlist);
  const chosen = snapshot.protocols.filter((p) => isLaunchCandidate(p, watch));
  const scored = chosen.map((p) => {
    const age = ageDays(snapshot.as_of, p.listed_at);
    const fittedLog = predict(p);
    const fittedValue = Math.exp(fittedLog);
    const o = launchOdds(p, odds);
    const implied = Math.max(1, Math.min(IMPLIED_CAP_USD, Math.round(fittedValue * o.odds)));
    const row = featureRow(p, fitted.median_peer_age);
    const plan = farmPlan(p, age, implied, o.odds);
    return { p, age, fittedLog, fittedValue, o, implied, row, plan };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  const board = scored.map((s, i) => ({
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
      odds: round4(s.o.odds),
      odds_age: s.o.ageForOdds,
      odds_category_mult: round4(s.o.mult),
      log_tvl: round4(s.row[1]!),
      growth_pct: growthPctOf(s.p),
      age_days: s.age,
      log_chains: round4(s.row[4]!),
      category_effect: round4(effects.get(s.p.category ?? 'null') ?? 0),
      category_peers: 0,
    },
    farm_steps: s.plan.steps.map(stepText),
  }));
  const excluded = snapshot.protocols
    .filter((p) => isPreToken(p) && isWrapperProduct(p) && !watch.has(p.slug))
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      reason: wrapperReason(p) ?? 'its product is a wrapped form of an asset that already trades',
    }));
  return { board, excluded };
}

/** A board row's compact form for data.js. */
export function radarRow(row: BoardRow, plan: { verdict: string; totalCost: number; totalDays: number; costPct: number }): RadarRow {
  return {
    rank: row.rank,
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

/** Fit the whole radar-6 model from the snapshot: value fit, both held-out scores, odds fit. */
export function fitModel(snapshot: Snapshot): { fitted: FittedModel; predict: (p: SnapshotProtocol) => number; effects: Map<string, number>; odds: OddsFit } {
  AS_OF = snapshot.as_of;
  const peers = fitPeers(snapshot.protocols);
  const peersRecordMcap = snapshot.protocols.filter((p) => p.mcap_usd !== null).length;
  const peersDeadMcap = peersRecordMcap - peers.length;
  const medianPeerAge = median(peers.map((p) => ageDays(snapshot.as_of, p.listed_at)).filter((a): a is number => a !== null));
  const full = fitOn(peers, medianPeerAge);
  const heldOut: HeldOutScore[] = [];
  const shuffled = seededShuffle(peers, SPLIT_SEED);
  const cut = Math.floor(shuffled.length * 0.8);
  const randomTrain = shuffled.slice(0, cut);
  const randomTest = shuffled.slice(cut);
  const randomFit = fitOn(randomTrain, medianPeerAge);
  const randomScore = scoreHeldOut(randomTest, randomFit.predict);
  heldOut.push({ name: 'random 80/20', train_n: randomTrain.length, test_n: randomTest.length, r2: round4(randomScore.r2), mdape: round4(randomScore.mdape) });
  const timeTrain = peers.filter((p) => p.listed_at !== null && p.listed_at < '2024-01-01');
  const timeTest = peers.filter((p) => p.listed_at !== null && p.listed_at >= '2024-01-01');
  const timeFit = fitOn(timeTrain, medianPeerAge);
  const timeScore = scoreHeldOut(timeTest, timeFit.predict);
  heldOut.push({ name: 'time split (listed before 2024 vs later)', train_n: timeTrain.length, test_n: timeTest.length, r2: round4(timeScore.r2), mdape: round4(timeScore.mdape) });
  const odds = fitOdds(snapshot);
  const ratios = snapshot.protocols.filter((p) => p.mcap_usd !== null).map((p) => p.mcap_usd! / p.tvl_usd).sort((a, b) => a - b);
  const globalRatio = median(ratios);
  const peersByCat = new Map<string, number>();
  for (const p of peers) {
    const c = p.category ?? 'null';
    peersByCat.set(c, (peersByCat.get(c) ?? 0) + 1);
  }
  const categoryEffects: CategoryEffect[] = [...full.effects.entries()]
    .map(([category, effect]) => ({ category, effect: round4(effect), peers: peersByCat.get(category) ?? 0 }))
    .sort((a, b) => Math.abs(b.effect) - Math.abs(a.effect) || (a.category < b.category ? -1 : 1));
  const fitted: FittedModel = {
    coefficients: {
      intercept: round4(full.beta[0]!),
      log_tvl: round4(full.beta[1]!),
      change_7d: round4(full.beta[2]!),
      age_days: round4(full.beta[3]!),
      log_chains: round4(full.beta[4]!),
    },
    peers_fitted: peers.length,
    peers_record_mcap: peersRecordMcap,
    peers_dead_mcap: peersDeadMcap,
    median_peer_age: medianPeerAge,
    median_age_all: odds.medianAgeAll,
    global_ratio: round4(globalRatio),
    in_sample_r2: round4(full.r2),
    held_out: heldOut,
    odds_lambda: odds.lambda,
    odds_k: odds.k,
    odds_rmse: odds.rmse,
    overall_token_rate: round4(odds.overallRate),
    category_effects: categoryEffects,
    odds_buckets: odds.buckets,
  };
  return { fitted, predict: full.predict, effects: full.effects, odds };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const { fitted, predict, effects, odds } = fitModel(snapshot);
  const { board, excluded } = buildBoard(snapshot, fitted, predict, effects, odds);
  const live = liveRows(snapshot);
  const liveCex = liveCexRows(snapshot);
  const rising = risingRows(board);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const preToken = snapshot.protocols.filter(isPreToken).length;
  const tokenBearing = snapshot.protocols.length - preToken;
  const peerCount = new Map<string, number>();
  for (const p of fitPeers(snapshot.protocols)) {
    const c = p.category ?? 'null';
    peerCount.set(c, (peerCount.get(c) ?? 0) + 1);
  }
  const rows: RadarRow[] = board.map((r) => {
    const p = snapshot.protocols.find((x) => x.slug === r.slug)!;
    const plan = farmPlan(p, r.age_days, r.implied_value_usd, r.model.odds);
    const rr = radarRow(r, plan);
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
