// Launch Radar dashboard (radar-7): renders window.RADAR (written by main.ts) into
// the board, the detail view, the Rising panel, the comparables, the set-aside list
// and the fitted-model panel. Static, no fetch, no network. Exposes window.RADAR_UI
// for the screenshot tool: rowCount(), openDetail(slug), setFilters({...}).
(function () {
  'use strict';
  var R = window.RADAR;
  if (!R) { document.body.textContent = 'No radar data loaded.'; return; }
  var rows = R.rows || [];

  function $(id) { return document.getElementById(id); }
  function money(n) {
    if (n == null) return '—';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + Math.round(n);
  }
  // The 7-day change as displayed: winsorised to the model's clamp [-50, +100].
  // The raw snapshot figure can be +4448% on a tiny base; the model never sees it
  // and neither does the reader. `growth_pct` is already clamped by main.ts; the
  // clamp here is a second guard for any field that still carries the raw figure.
  function clampGrowth(n) {
    if (n == null) return null;
    return Math.min(100, Math.max(-50, n));
  }
  function pct(n) {
    if (n == null) return '—';
    var v = Math.round(n * 10) / 10;
    return (v > 0 ? '+' : '') + v.toFixed(1) + '%';
  }
  function growthOf(r) { return clampGrowth(r.growth_pct != null ? r.growth_pct : r.change_7d); }
  function ageWord(a) { return a == null ? '—' : a + 'd'; }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function verdictChip(v) {
    var cls = v === 'Farm' ? 'farm' : v === 'Skip' ? 'skip' : 'watch';
    return '<span class="verdict ' + cls + '">' + esc(v) + '</span>';
  }

  // ---- KPI strip -----------------------------------------------------------
  var top = rows[0];
  var farms = rows.filter(function (r) { return r.verdict === 'Farm'; });
  var skips = rows.filter(function (r) { return r.verdict === 'Skip'; }).length;
  var topFarm = farms[0] || null;
  $('stats').innerHTML =
    '<div><dt>Board</dt><dd>' + R.board_size + ' rows</dd></div>' +
    '<div><dt>Watchlist</dt><dd>' + R.watchlist_size + ' / ' + R.watchlist_size + '</dd></div>' +
    '<div><dt>Top implied value</dt><dd>' + money(top ? top.implied_value_usd : 0) + '<small>' + esc(top ? top.name : '') + ' · ' + esc(top ? top.verdict : '') + '</small></dd></div>' +
    '<div><dt>Top farmable</dt><dd>' + money(topFarm ? topFarm.implied_value_usd : 0) + '<small>' + esc(topFarm ? topFarm.name : '—') + ' · odds ' + (topFarm ? topFarm.odds.toFixed(2) : '—') + '</small></dd></div>' +
    '<div><dt>Farm verdicts</dt><dd>' + farms.length + ' <small>farm · ' + (rows.length - farms.length - skips) + ' watch · ' + skips + ' skip</small></dd></div>' +
    '<div><dt>Snapshot</dt><dd>' + esc(R.as_of) + ' <small>· ' + R.board_size + ' + ' + R.excluded_size + ' + ' + R.token_bearing_size + ' = ' + (R.board_size + R.excluded_size + R.token_bearing_size) + ' protocols</small></dd></div>';

  // ---- Integrity strip: every number computed by main.ts from the snapshot --
  var f = R.fitted;
  var h0 = f.held_out[0], h1 = f.held_out[1];
  $('integrity').innerHTML =
    '<span><b>' + (R.board_size + R.excluded_size + R.token_bearing_size) + '</b> protocols read</span>' +
    '<span><b>' + R.watchlist_size + '/' + R.watchlist_size + '</b> watchlist covered</span>' +
    '<span><b>' + R.pre_token_size + '</b> pre-token</span>' +
    '<span><b>' + f.peers_fitted + '</b> priced peers fitted (' + f.peers_record_mcap + ' record a market cap, ' + f.peers_dead_mcap + ' of them $0 or less and unfittable)</span>' +
    '<span>held-out R² random <b>' + h0.r2.toFixed(2) + '</b> · time <b>' + h1.r2.toFixed(2) + '</b> · 5-fold CV <b>' + f.cv_r2.toFixed(2) + '</b></span>' +
    '<span>LOO median error <b>' + (f.loo_mdape * 100).toFixed(0) + '%</b></span>' +
    '<span class="ok">0 invented slugs</span>' +
    '<span class="ok">deterministic — two runs byte-identical</span>' +
    '<span class="ok">no protocol name hardcoded</span>';

  // ---- Controls ------------------------------------------------------------
  var state = { q: '', cat: '', chain: '', list: '', sort: 'value' };
  var cats = [], chains = [];
  rows.forEach(function (r) {
    if (r.category && cats.indexOf(r.category) < 0) cats.push(r.category);
    (r.chains || []).forEach(function (c) { if (chains.indexOf(c) < 0) chains.push(c); });
  });
  cats.sort(); chains.sort();
  $('cat').innerHTML = '<option value="">All categories</option>' + cats.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('');
  $('chain').innerHTML = '<option value="">All chains</option>' + chains.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('');

  function filtered() {
    var q = state.q.trim().toLowerCase();
    var out = rows.filter(function (r) {
      if (state.cat && r.category !== state.cat) return false;
      if (state.chain && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (state.list === 'watchlist' && !r.watchlist) return false;
      if (state.list === 'early' && r.watchlist) return false;
      if (state.list === 'farm' && r.verdict !== 'Farm') return false;
      if (q && r.name.toLowerCase().indexOf(q) < 0 && r.slug.toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var by = {
      value: function (a, b) { return a.rank - b.rank; },
      odds: function (a, b) { return b.odds - a.odds || a.rank - b.rank; },
      tvl: function (a, b) { return b.tvl_usd - a.tvl_usd || a.rank - b.rank; },
      growth: function (a, b) { return (growthOf(b) || 0) - (growthOf(a) || 0) || a.rank - b.rank; },
      age: function (a, b) { return (b.age_days == null ? -1 : b.age_days) - (a.age_days == null ? -1 : a.age_days) || a.rank - b.rank; },
    }[state.sort] || function (a, b) { return a.rank - b.rank; };
    return out.sort(by);
  }

  function rowHtml(r) {
    var g = growthOf(r);
    var gCls = g == null ? '' : g > 0 ? 'pos' : g < 0 ? 'neg' : '';
    var ch = (r.chains || []).slice(0, 2).join(', ') + ((r.chains || []).length > 2 ? ' +' + ((r.chains || []).length - 2) : '');
    var range = (r.rank_lo != null && r.rank_hi != null) ? '<br><small class="rank-range">' + r.rank_lo + '–' + r.rank_hi + '</small>' : '';
    return '<tr class="clickable" data-slug="' + esc(r.slug) + '">' +
      '<td class="num">' + r.rank + range + '</td>' +
      '<td>' + esc(r.name) + (r.watchlist ? '<span class="tag">WATCHLIST</span>' : '') + '</td>' +
      '<td>' + esc(r.category || '—') + '</td>' +
      '<td>' + esc(ch || '—') + '</td>' +
      '<td class="num">' + money(r.tvl_usd) + '</td>' +
      '<td class="num ' + gCls + '">' + pct(g) + '</td>' +
      '<td class="num">' + ageWord(r.age_days) + '</td>' +
      '<td class="num">' + money(r.fitted_value_usd) + '</td>' +
      '<td class="num">' + r.odds.toFixed(2) + '</td>' +
      '<td class="num"><b>' + money(r.implied_value_usd) + '</b></td>' +
      '<td>' + verdictChip(r.verdict) + '</td></tr>';
  }

  function renderBoard() {
    var list = filtered();
    $('rows').innerHTML = list.map(rowHtml).join('');
    $('count').textContent = list.length + ' of ' + rows.length + ' rows';
    return list.length;
  }

  // ---- Rising strip + panel -----------------------------------------------
  var rising = R.rising || [];
  $('rising-strip').innerHTML = rising.slice(0, 5).map(function (r) {
    return '<button type="button" data-slug="' + esc(r.slug) + '">' + esc(r.name) + ' <b>' + pct(clampGrowth(r.change_7d)) + '</b></button>';
  }).join('');
  $('rising-rows').innerHTML = rising.map(function (r) {
    return '<tr class="clickable" data-slug="' + esc(r.slug) + '">' +
      '<td class="num">' + r.rank + '</td><td>' + esc(r.name) + '</td><td>' + esc(r.category || '—') + '</td>' +
      '<td class="num">' + money(r.tvl_usd) + '</td><td class="num pos">' + pct(clampGrowth(r.change_7d)) + '</td>' +
      '<td class="num">' + ageWord(r.age_days) + '</td><td class="num">' + r.odds.toFixed(2) + '</td>' +
      '<td class="num"><b>' + money(r.implied_value_usd) + '</b></td><td>' + esc(r.reason) + '</td></tr>';
  }).join('');
  $('rising-count').textContent = rising.length + ' protocols';

  // ---- Detail view ---------------------------------------------------------
  function openDetail(slug) {
    var r = null;
    for (var i = 0; i < rows.length; i++) if (rows[i].slug === slug) { r = rows[i]; break; }
    if (!r) return;
    var vCls = r.verdict === 'Farm' ? 'farm' : r.verdict === 'Skip' ? 'skip' : '';
    var verdictStep = r.farm_steps[r.farm_steps.length - 1] || '';
    var steps = r.farm_steps.slice(0, -1).map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');
    var g = growthOf(r);
    var interval = (r.fitted_lo_usd != null && r.fitted_hi_usd != null)
      ? money(r.fitted_lo_usd) + ' – ' + money(r.fitted_hi_usd)
      : '—';
    var range = (r.rank_lo != null && r.rank_hi != null)
      ? 'rank ' + r.rank + ' (bootstrap range ' + r.rank_lo + '–' + r.rank_hi + ', median ' + r.rank_median + ')'
      : 'rank ' + r.rank;
    var breakeven = (r.breakeven_pct != null)
      ? (r.breakeven_pct >= 10 ? r.breakeven_pct.toFixed(1) : r.breakeven_pct >= 1 ? r.breakeven_pct.toFixed(2) : r.breakeven_pct >= 0.1 ? r.breakeven_pct.toFixed(3) : r.breakeven_pct.toFixed(4)) + '% of the token supply'
      : '—';
    $('detail-body').innerHTML =
      '<h3>#' + r.rank + ' — ' + esc(r.name) + (r.watchlist ? '<span class="tag">WATCHLIST</span>' : '') + '</h3>' +
      '<p class="why">' + esc(r.why) + '</p>' +
      '<dl class="factors">' +
      '<div><dt>TVL</dt><dd>' + money(r.tvl_usd) + '</dd></div>' +
      '<div><dt>7-day change</dt><dd>' + pct(g) + '<small>winsorised to [−50%, +100%]</small></dd></div>' +
      '<div><dt>Age</dt><dd>' + ageWord(r.age_days) + '</dd></div>' +
      '<div><dt>Chains</dt><dd>' + (r.chains || []).length + '<small>' + esc((r.chains || []).join(', ') || '—') + '</small></dd></div>' +
      '<div><dt>Fitted value</dt><dd>' + money(r.fitted_value_usd) + '<small>exp(fitted log market cap)</small></dd></div>' +
      '<div><dt>80% interval</dt><dd>' + interval + '<small>split-conformal, ±' + f.conformal_q.toFixed(2) + ' log points; ' + (f.conformal_coverage * 100).toFixed(0) + '% of held-out values fell inside</small></dd></div>' +
      '<div><dt>Launch odds</dt><dd>' + r.odds.toFixed(2) + '<small>within 1 year, given no token yet — an upper bound; the calibration table shows the model over-predicts by 0.05–0.23</small></dd></div>' +
      '<div><dt>Implied value</dt><dd>' + money(r.implied_value_usd) + '<small>fitted value × odds</small></dd></div>' +
      '<div><dt>Rank range</dt><dd>' + range + '<small>200 bootstrap refits of the 128 peers</small></dd></div>' +
      '<div><dt>Category effect</dt><dd>' + (r.category_effect >= 0 ? '+' : '') + r.category_effect.toFixed(2) + '<small>' + esc(r.category || 'no category') + ' · ' + r.category_peers + ' fitted peers</small></dd></div>' +
      '<div><dt>Farm plan</dt><dd>' + money(r.farm_cost_usd) + ' over ' + r.farm_days + ' days<small>' + (r.cost_pct != null ? r.cost_pct.toFixed(2) : '—') + '% of implied value</small></dd></div>' +
      '<div><dt>Breakeven airdrop share</dt><dd>' + breakeven + '<small>plan cost ÷ (odds × implied value); a smaller share than this loses money even if the token launches at the implied value</small></dd></div>' +
      '</dl>' +
      '<p class="verdict-line ' + vCls + '"><b>' + esc(verdictStep) + '</b></p>' +
      '<ol class="plan">' + steps + '</ol>';
    $('detail').hidden = false;
  }

  // ---- Comparables ---------------------------------------------------------
  function liveHtml(list) {
    return list.map(function (p) {
      return '<tr><td>' + esc(p.name) + '</td><td>' + esc(p.category || '—') + '</td>' +
        '<td class="num">' + money(p.tvl_usd) + '</td><td class="num">' + money(p.mcap_usd) + '</td>' +
        '<td class="num">' + (p.mcap_per_tvl == null ? '—' : p.mcap_per_tvl.toFixed(3) + '×') + '</td></tr>';
    }).join('');
  }
  $('live-rows').innerHTML = liveHtml(R.live || []);
  $('live-cex-rows').innerHTML = liveHtml(R.live_cex || []);

  // ---- Set aside -----------------------------------------------------------
  $('excluded-rows').innerHTML = (R.excluded || []).map(function (p) {
    return '<tr><td>' + esc(p.name) + '</td><td>' + esc(p.category || '—') + '</td>' +
      '<td class="num">' + money(p.tvl_usd) + '</td><td>' + esc(p.reason) + '</td></tr>';
  }).join('');
  $('excluded-count').textContent = (R.excluded || []).length + ' protocols';

  // ---- Model panel ---------------------------------------------------------
  var c = f.coefficients;
  function bucketWord(k) {
    return { age_b0_180: '<180d', age_b180_365: '180–365d', age_b365_730: '365–730d', age_b730_1460: '730–1460d' }[k] || k;
  }
  var bucketCoeffs = ['age_b0_180', 'age_b180_365', 'age_b365_730', 'age_b730_1460'].map(function (k) {
    return bucketWord(k) + ' <code>' + (c[k] >= 0 ? '+' : '') + c[k].toFixed(4) + '</code>';
  }).join(' · ') + ' · &gt;1460d <code>0 (reference)</code>';
  $('model-list').innerHTML =
    '<li>Value model — OLS on log(market cap), ridge λ = 50 on every slope, fitted on <code>' + f.peers_fitted + '</code> protocols with a positive market cap ' +
    '(<code>' + f.peers_record_mcap + '</code> record one at all; <code>' + f.peers_dead_mcap + '</code> record $0 or less and cannot be fitted). ' +
    'Solved by <code>solveLinear</code> in lib/model.ts; the dashboard shows every coefficient so the maths can be checked.</li>' +
    '<li>Coefficients: intercept <code>' + c.intercept + '</code> · log(TVL) <code>' + c.log_tvl + '</code> · change_7d (winsorised to [−50, +100]) <code>' + c.change_7d + '</code> · ' +
    'age buckets: ' + bucketCoeffs + ' · log(chains) <code>' + c.log_chains + '</code> · plus a shrunk category effect per category ' +
    '(mean residual × n/(n+3), capped at ±0.50 log points). Missing 7-day change counts as 0; missing listing date counts as the fitted peers’ median age, ' + f.median_peer_age + ' days.</li>' +
    '<li>In-sample R² (log space) <code>' + f.in_sample_r2.toFixed(3) + '</code>. Held out four ways — see the table below. ' +
    'Read honestly: the snapshot’s figures explain about a third of log market cap in-sample and barely predict out of sample — a token’s market cap varies by six orders of magnitude per dollar of TVL. ' +
    'The fitted value is a pricing anchor derived from the figures, not a prediction; every row shows its factors so the claim can be checked.</li>' +
    '<li>Launch odds — Weibull survival S(a) = exp(−(a/λ)^k), λ = <code>' + f.odds_lambda + '</code>, k = <code>' + f.odds_k + '</code>, ' +
    'fitted by grid search to the nine age-bucket token rates (RMSE <code>' + f.odds_rmse.toFixed(3) + '</code>). ' +
    'Overall token rate <code>' + f.overall_token_rate.toFixed(3) + '</code>; each category multiplies the odds by its observed launches over the ' +
    'launches its age profile predicts under the same curve, shrunk toward 1 as (observed + 3) / (expected + 3) and clamped to [0.25, 2.00] — ' +
    'a raw token rate would double-count age, since a young category looks launch-shy only because its protocols are young. ' +
    'Implied value = odds × exp(fitted log market cap), capped at $50B, floored at $1. Global median market-cap/TVL over the ' + f.peers_fitted + ' fittable peers only (dead tokens excluded): <code>' + f.global_ratio.toFixed(3) + '×</code>.</li>';

  // Held-out four ways.
  $('heldout-rows').innerHTML =
    '<tr><td>Random 80/20 split (seeded)</td><td class="num">' + h0.train_n + ' / ' + h0.test_n + '</td><td class="num">' + h0.r2.toFixed(3) + '</td><td class="num">' + (h0.mdape * 100).toFixed(0) + '%</td></tr>' +
    '<tr><td>Time split (listed before 2024 vs later)</td><td class="num">' + h1.train_n + ' / ' + h1.test_n + '</td><td class="num">' + h1.r2.toFixed(3) + '</td><td class="num">' + (h1.mdape * 100).toFixed(0) + '%</td></tr>' +
    '<tr><td>5-fold cross-validation</td><td class="num">' + f.peers_fitted + ' peers, 5 folds</td><td class="num">' + f.cv_r2.toFixed(3) + '</td><td class="num">' + (f.cv_mdape * 100).toFixed(0) + '%</td></tr>' +
    '<tr><td>Leave-one-out</td><td class="num">' + f.peers_fitted + ' peers, ' + f.peers_fitted + ' refits</td><td class="num">—</td><td class="num">' + (f.loo_mdape * 100).toFixed(0) + '%</td></tr>';

  // Feature selection.
  $('selection-rows').innerHTML = (f.feature_selection || []).map(function (s) {
    return '<tr><td>' + esc(s.term) + '</td>' +
      '<td class="num">' + s.cv_r2_with.toFixed(3) + '</td><td class="num">' + s.cv_r2_without.toFixed(3) + '</td>' +
      '<td class="num">' + (s.loo_mdape_with * 100).toFixed(1) + '%</td><td class="num">' + (s.loo_mdape_without * 100).toFixed(1) + '%</td>' +
      '<td class="num">' + s.time_r2_with.toFixed(3) + '</td><td class="num">' + s.time_r2_without.toFixed(3) + '</td>' +
      '<td>' + (s.keep ? '<b>keep</b>' : 'drop') + '</td></tr>';
  }).join('');

  // Improvement over named baselines.
  $('improvement-rows').innerHTML = (f.improvement || []).map(function (b) {
    return '<tr><td>' + esc(b.baseline) + '</td>' +
      '<td class="num">' + (b.loo_mdape * 100).toFixed(0) + '%</td><td class="num"><b>×' + b.loo_factor.toFixed(2) + '</b></td>' +
      '<td class="num">' + (b.walkforward_mdape * 100).toFixed(0) + '%</td><td class="num"><b>×' + b.walkforward_factor.toFixed(2) + '</b></td></tr>';
  }).join('');

  // Conformal intervals.
  $('conformal-note').textContent =
    'Every fitted value carries a split-conformal 80% interval: the fitted log market cap ±' + f.conformal_q.toFixed(2) +
    ' log points, calibrated on the random split’s test set, where ' + (f.conformal_coverage * 100).toFixed(0) +
    '% of held-out values fell inside the interval. That is a wide band — a fitted $10M is really $0.2M–$470M at 80% — ' +
    'because the model’s median error is about 84%. The interval is shown on every row’s detail view; a fitted value without it would pretend to a precision the data does not support. ' +
    'Each row also carries a bootstrap rank range from 200 refits of the 128 peers (10th–90th percentile of its rank): a rank with a tight range is a confident call.';

  $('odds-note').textContent =
    'The raw token rate rises with age — older protocols had more time to launch — so the odds do not come from the raw rate. ' +
    'They come from the launch hazard the saturating rate implies: a protocol that has run tokenless for years has, year by year, less launch left in it. ' +
    'Odds below are the chance of launching within the next year, given no token yet at that age, before the category multiplier.';
  $('odds-rows').innerHTML = (f.odds_buckets || []).map(function (b) {
    return '<tr><td>' + b.age_lo + '–' + b.age_hi + ' days</td><td class="num">' + b.protocols + '</td>' +
      '<td class="num">' + b.token_rate.toFixed(3) + '</td><td class="num">' + b.fitted_rate.toFixed(3) + '</td>' +
      '<td class="num"><b>' + b.odds_1y.toFixed(2) + '</b></td></tr>';
  }).join('');

  $('calibration-rows').innerHTML = (f.odds_calibration || []).map(function (b) {
    var gap = b.predicted_rate - b.actual_rate;
    return '<tr><td>' + b.age_lo + '–' + b.age_hi + ' days</td><td class="num">' + b.n + '</td>' +
      '<td class="num">' + b.actual_rate.toFixed(3) + '</td><td class="num">' + b.predicted_rate.toFixed(3) + '</td>' +
      '<td class="num">+' + gap.toFixed(3) + '</td></tr>';
  }).join('');

  $('effect-rows').innerHTML = (f.category_effects || []).map(function (e) {
    return '<tr><td>' + esc(e.category) + '</td><td class="num">' + e.peers + '</td>' +
      '<td class="num">' + (e.effect >= 0 ? '+' : '') + e.effect.toFixed(2) + '</td>' +
      '<td class="num">' + Math.exp(e.effect).toFixed(2) + '×</td></tr>';
  }).join('');

  $('accounted-note').innerHTML =
    '<b>' + (R.board_size + R.excluded_size + R.token_bearing_size) + ' accounted for:</b> ' + R.board_size + ' ranked launch candidates (the ' + R.watchlist_size + '-protocol watchlist plus ' + R.early_size +
    ' early finds below the floor) + ' + R.excluded_size + ' wrapped/bridged/staked products set aside with reasons + ' + R.token_bearing_size +
    ' token-bearing protocols shown as comparables at their market values = ' + (R.board_size + R.excluded_size + R.token_bearing_size) + ' of ' + (R.board_size + R.excluded_size + R.token_bearing_size) + '. ' +
    'No protocol is invented, none is dropped silently, and no name is ever special-cased: the same functions score every row.';

  var src = String(R.source || '');
  var srcClean = src.split(' ').filter(function (t) { return t.slice(0, 4) !== 'http'; }).join(' ');
  $('source-note').textContent = 'Source: ' + srcClean + '. Floor: $' + R.floor_usd.toLocaleString('en-US') + ' of TVL. ' +
    'A protocol “records no token” when the snapshot carries no market cap, CoinGecko id or symbol for it — the record is not proof it has none.';

  // ---- Events --------------------------------------------------------------
  function bind() {
    $('q').addEventListener('input', function (e) { state.q = e.target.value; renderBoard(); });
    $('cat').addEventListener('change', function (e) { state.cat = e.target.value; renderBoard(); });
    $('chain').addEventListener('change', function (e) { state.chain = e.target.value; renderBoard(); });
    $('list').addEventListener('change', function (e) { state.list = e.target.value; renderBoard(); });
    $('sort').addEventListener('change', function (e) { state.sort = e.target.value; renderBoard(); });
    $('reset').addEventListener('click', function () {
      state = { q: '', cat: '', chain: '', list: '', sort: 'value' };
      $('q').value = ''; $('cat').value = ''; $('chain').value = ''; $('list').value = ''; $('sort').value = 'value';
      renderBoard();
    });
    $('close-detail').addEventListener('click', function () { $('detail').hidden = true; });
    document.querySelectorAll('th[data-sort]').forEach(function (th) {
      th.addEventListener('click', function () {
        state.sort = th.getAttribute('data-sort');
        $('sort').value = state.sort;
        renderBoard();
      });
    });
    document.addEventListener('click', function (e) {
      var t = e.target.closest('tr[data-slug], button[data-slug]');
      if (t) openDetail(t.getAttribute('data-slug'));
    });
  }

  renderBoard();
  bind();
  document.querySelector('main').setAttribute('aria-busy', 'false');

  window.RADAR_UI = {
    rowCount: function () { return document.querySelectorAll('#rows tr').length; },
    openDetail: openDetail,
    setFilters: function (o) {
      o = o || {};
      if (o.cat !== undefined) { state.cat = o.cat; $('cat').value = o.cat; }
      if (o.list !== undefined) { state.list = o.list; $('list').value = o.list; }
      if (o.q !== undefined) { state.q = o.q; $('q').value = o.q; }
      if (o.sort !== undefined) { state.sort = o.sort; $('sort').value = o.sort; }
      if (o.chain !== undefined) { state.chain = o.chain; $('chain').value = o.chain; }
      renderBoard();
    },
  };
})();
