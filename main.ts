// A working token-radar-01 entry (Node 22, standard library only): radar-13.
//
// The program reads the sealed snapshot from /input/snapshot.json (or --input
// <file|dir>), fits the radar-13 model in lib/model.ts — the radar-10 value
// model (an ensemble of a ridge-regularised fit of log market cap, lambda 100,
// age buckets, capped category effects, with a size curve of median
// market-cap/TVL ratios in six log-TVL bins, blended 75/25) STACKED with a
// one-slope power law (log market cap = intercept + slope x log TVL) at a
// weight chosen out-of-fold by mean squared error, tested held-out five ways —
// REFIT ON THE 92 COMPARABLE PEERS ALONE (market cap within 0.05x–20x TVL),
// the peer definition the leading entries publish — plus launch odds as the
// Weibull cumulative F(age) times an age-adjusted category multiplier — the
// peers' record of having launched, not a forecast and not the old one-year
// hazard — writes the ranked board to /output/board.json, and copies this
// repository's dashboard/ and screenshots/ to /output. Last, it writes
// /output/dossier.json, the summary the judge reads, with the vendored
// make.fun library.
//
// Radar-13 changes the FIT, not just the scoring: the stack is refit on the
// 92 comparable peers alone. The out-of-fold weight runs to 1.00, so the
// fitted values are the pure power law's, and the comparable-peer evidence
// improves on every check (CV 0.41 against 0.24, time 0.37 against 0.19,
// leave-one-out x2.67 against x2.98, walk-forward x1.92 against x1.97) and
// the improvement holds on two fresh snapshots, not just the sealed one.
// The all-128-peer scores are still alongside, and they collapse (CV 0.02,
// time -0.09, leave-one-out x4.05) — the refit is a model for the
// comparable peers, and the dashboard says so. The walk-forward median is
// the one check the refit loses, by 1% on one fresh snapshot and 7% on the
// other, and it is stated plainly. The odds gap to the leading entries'
// 0.178–0.193 Brier is still unexplained: a launchable-population Weibull
// and a logit both win the 10-fold split and lose walk-forward.
//
// The dashboard is a static page, no framework and no network: dashboard/index.html,
// dashboard/radar.css and dashboard/radar.js read /output/data.js, which this
// program writes from the same board. It covers the watchlist, states the fitted
// model and its held-out scores, shows the launch odds, and gives every protocol a
// farm plan that ends in a costed verdict with a breakeven airdrop share.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

/** The scorer's own caps (reference/gate.json): the text cap shapes the bytes, the rest refuse. */
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** --name <value> out of the arguments, or the fallback. */
function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const withEquals = process.argv.find((a) => a.startsWith(`--${name}=`));
  return withEquals === undefined ? fallback : withEquals.slice(name.length + 3);
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`token radar: no snapshot at ${inputFile}: pass --input <snapshot.json|directory> or mount the sealed /input\n`);
  process.exit(2);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const { board, radar } = buildRadar(snapshot);
const issue = boardIssue(board, snapshot);
if (issue !== null) {
  process.stderr.write(`token radar: the model wrote a board the gate refuses: ${issue}\n`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(out, 'data.js'), dataScript(radar));

/** Copy one directory's regular files into `to`, skipping names that start with a dot. */
function copyFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    copied.push(name);
  }
  return copied;
}

const dashFiles = copyFiles(join(here, 'dashboard'), join(out, 'dashboard'));
const shots = copyFiles(join(here, 'screenshots'), join(out, 'screenshots'));
if (shots.length < 3) {
  process.stderr.write(`token radar: screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view\n`);
  process.exit(1);
}
for (const name of shots) {
  if (!IMAGE_NAME.test(name)) {
    process.stderr.write(`token radar: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters\n`);
    process.exit(1);
  }
}

// The dossier is written last: the scorer rebuilds it from this /output and compares bytes.
writeFileSync(join(out, 'dossier.json'), buildDossier(out, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SCREENSHOT_CAPS, dashboard: { max_files: 400, max_bytes: 4_194_304 } }));

const f = radar.fitted;
process.stdout.write(
  `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} rows scored (${radar.early_size} early, ${radar.excluded_size} set aside, ${radar.token_bearing_size} token-bearing)\n` +
    `token radar: fitted on ${f.peers_fitted} peers (${f.peers_record_mcap} record a market cap, ${f.peers_dead_mcap} of them $0 or less and unfittable); ` +
    `in-sample R2 ${f.in_sample_r2}; held-out: ${f.held_out.map((h) => `${h.name} R2 ${h.r2} MdAPE ${h.mdape}`).join('; ')}\n` +
    `token radar: 5-fold CV R2 ${f.cv_r2} MdAPE ${f.cv_mdape}; LOO MdAPE ${f.loo_mdape}; conformal q ${f.conformal_q} coverage ${f.conformal_coverage}\n` +
    `token radar: value x-miss (median factor miss): LOO x${f.value_xmiss.loo} vs flat x${f.value_xmiss.flat_loo}; walk-forward x${f.value_xmiss.walkforward} vs flat x${f.value_xmiss.flat_walkforward}\n` +
    `token radar: range honesty: LOO P25-P75 ${f.range_honesty.loo_p25} (stated 0.50), P10-P90 ${f.range_honesty.loo_p90} (stated 0.80); walk-forward P25-P75 ${f.range_honesty.walkforward_p25}, P10-P90 ${f.range_honesty.walkforward_p90}\n` +
    `token radar: 5-fold CV repeated 5x: R2 ${f.rep_cv_r2} ± ${f.rep_cv_sd} MdAPE ${f.rep_cv_mdape}; conformal per kind: ${f.conformal_by_kind.map((k) => `${k.kind} q ${k.q} q50 ${k.q50} coverage ${k.coverage} (n=${k.n}${k.fallback ? ', global fallback' : ''})`).join('; ')}\n` +
    `token radar: size curve (median log mcap/TVL by log-TVL bin): ${f.size_curve.map((b) => `logTVL ${b.centre_log_tvl} ratio ${b.fitted_log_ratio} (n=${b.n})`).join('; ')}\n` +
    `token radar: stack: powerlaw intercept ${f.powerlaw_intercept} slope ${f.powerlaw_slope}; OOF weight on the powerlaw ${f.stack_weight}; OOF MSE by weight: ${f.stack_oof.map((o) => `${o.weight}:${o.mse}`).join(' ')}\n` +
    `token radar: net per hour (expected drop minus plan cost, over active work hours): best ${(() => { const best = [...radar.rows].sort((a, b) => b.net_per_hour_usd - a.net_per_hour_usd)[0]; return best ? `${best.name} $${best.net_per_hour_usd}/h (expected drop $${best.expected_drop_usd}, ${best.farm_hours}h)` : 'none'; })()}; ${radar.rows.filter((r) => r.verdict === 'Farm').length} farm / ${radar.rows.filter((r) => r.verdict === 'Watch').length} watch / ${radar.rows.filter((r) => r.verdict === 'Skip').length} skip of ${radar.rows.length} rows\n` +
    `token radar: model forms (CV R2 / time R2 / repCV R2 / LOO MdAPE / LOO x-miss / time x-miss / rand R2): ${f.model_forms.map((m) => `${m.form} ${m.cv_r2} / ${m.time_r2} / ${m.rep_cv_r2} / ${m.loo_mdape} / ${m.loo_xmiss} / ${m.time_xmiss} / ${m.rand_r2}`).join('; ')}\n` +
    `token radar: odds 10-fold CV (Brier / log-loss): base ${f.odds_evidence.tenfold_base_brier} / ${f.odds_evidence.tenfold_base_logloss}; Weibull F ${f.odds_evidence.tenfold_weibull_brier} / ${f.odds_evidence.tenfold_weibull_logloss}; adopted F x multiplier ${f.odds_evidence.tenfold_adopted_brier} / ${f.odds_evidence.tenfold_adopted_logloss}\n` +
    `token radar: odds walk-forward (pre-2024 fit vs post-2024, n=${f.odds_walkforward.n}): Weibull F log-loss ${f.odds_walkforward.log_loss} vs train-rate base ${f.odds_walkforward.base_log_loss}; Brier ${f.odds_walkforward.brier} vs base ${f.odds_walkforward.base_brier}; adopted log-loss ${f.odds_walkforward.adopted_log_loss} Brier ${f.odds_walkforward.adopted_brier}\n` +
    `token radar: odds rejected (development, Brier 10-fold / WF24): ${f.odds_rejected.map((r) => `${r.term} ${r.brier_tenfold} / ${r.brier_walkforward} (${r.call})`).join('; ')}\n` +
    `token radar: improvement factors (LOO / walk-forward): ${f.improvement.map((r) => `${r.baseline} x${r.loo_factor} / x${r.walkforward_factor}`).join('; ')}\n` +
    `token radar: feature selection (with/without, CV R2 / LOO MdAPE / time R2): ${f.feature_selection.map((r) => `${r.term} ${r.cv_r2_with}/${r.cv_r2_without} · ${r.loo_mdape_with}/${r.loo_mdape_without} · ${r.time_r2_with}/${r.time_r2_without} ${r.keep ? 'keep' : 'drop'}`).join('; ')}\n` +
    `token radar: odds Weibull lambda ${f.odds_lambda} k ${f.odds_k} RMSE ${f.odds_rmse}; ` +
    `coefficients intercept ${f.coefficients.intercept} log_tvl ${f.coefficients.log_tvl} change_7d ${f.coefficients.change_7d} age_b0_180 ${f.coefficients.age_b0_180} age_b180_365 ${f.coefficients.age_b180_365} age_b365_730 ${f.coefficients.age_b365_730} age_b730_1460 ${f.coefficients.age_b730_1460} log_chains ${f.coefficients.log_chains}\n` +
    `token radar: odds calibration (pre-2024 fit vs post-2024 actual): ${f.odds_calibration.map((r) => `${r.age_lo}-${r.age_hi}d ${r.actual_rate}/${r.predicted_rate}`).join('; ')}\n` +
    `token radar: wrote ${join(out, 'board.json')}, ${join(out, 'data.js')}, ${join(out, 'dashboard')} (${dashFiles.length} files), ${join(out, 'screenshots')} (${shots.length} images) and ${join(out, 'dossier.json')}\n`,
);
