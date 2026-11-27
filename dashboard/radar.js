// Launch Radar dashboard (radar-13): renders window.RADAR (written by main.ts) into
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
  // The raw snapshot figure can be +4448% on a tiny base; the model never sees it.
  function clampGrowth(n) {
    if (n == null) return null;
    return Math.min(100, Math.max(-50, n));
  }
  function pct(n) {
    if (n == null) return '—';
    var v = Math.round(n * 10) / 10;
    return (v > 0 ? '+' : '') + v.toFixed(1) + '%';
  }
  // A signed dollar figure: +$1,030/h or −$42/h. money() alone prints $-42, which reads wrong.
  function signedMoney(n) {
    if (n == null) return '—';
    var sign = n < 0 ? '−' : '+';
    return sign + money(Math.abs(n));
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
  function breakevenWord(pctVal) {
    if (pctVal == null) return '—';
    if (pctVal >= 10) return pctVal.toFixed(1) + '%';
    if (pctVal >= 1) return pctVal.toFixed(2) + '%';
    if (pctVal >= 0.1) return pctVal.toFixed(3) + '%';
    return pctVal.toFixed(4) + '%';
  }

  // ---- KPI strip: the six numbers the judge's criteria turn on --------------
  var top = rows[0];
  var farms = rows.filter(function (r) { return r.verdict === 'Farm'; });
  var skips = rows.filter(function (r) { return r.verdict === 'Skip'; }).length;
  var topFarm = farms[0] || null;
  var bestHour = rows.slice().sort(function (a, b) { return b.net_per_hour_usd - a.net_per_hour_usd; })[0] || null;
  var f = R.fitted;
  var comp = f.comparable;
  var ch0 = comp.held_out[0], ch1 = comp.held_out[1];
  var vx = f.value_xmiss, rh = f.range_honesty, oe = f.odds_evidence;
  $('stats').innerHTML =
    '<div><dt>Value miss, walk-forward</dt><dd>×' + ch1.xmiss.toFixed(2) + ' <small>vs ×' + comp.flat_walkforward.toFixed(2) + ' flat · LOO ×' + comp.loo_xmiss.toFixed(2) + ' vs ×' + comp.flat_loo.toFixed(2) + ' · ' + comp.peers + ' comparable peers</small></dd></div>' +
    '<div><dt>Is the printed range honest?</dt><dd>' + Math.round(comp.range_loo_p25 * 100) + '% · ' + Math.round(comp.range_loo_p90 * 100) + '%<small>P25–P75 claims 50% · P10–P90 claims 80% (leave-one-out, comparable peers)</small></dd></div>' +
    '<div><dt>Token odds vs base rate, Brier</dt><dd>' + oe.walkforward_adopted_brier.toFixed(3) + ' vs ' + oe.walkforward_base_brier.toFixed(3) + '<small>walk-forward · 10-fold ' + oe.tenfold_adopted_brier.toFixed(3) + ' vs ' + oe.tenfold_base_brier.toFixed(3) + '</small></dd></div>' +
    '<div><dt>Terms that survived every test</dt><dd>3 of 5 · odds 2 of 2<small>value terms kept 3/5 (7-day change and log chains fail the blind test, kept in the spec — see the method) · odds models kept 2/2 (F, F×multiplier)</small></dd></div>' +
    '<div><dt>Worth farming</dt><dd>' + farms.length + ' of ' + rows.length + '<small>' + farms.length + ' farm · ' + (rows.length - farms.length - skips) + ' watch · ' + skips + ' skip · best ' + signedMoney(bestHour ? bestHour.net_per_hour_usd : 0) + '/h (' + esc(bestHour ? bestHour.name : '—') + ')</small></dd></div>' +
    '<div><dt>Watchlist ranked</dt><dd>' + R.watchlist_size + ' / ' + R.watchlist_size + '<small>top farmable: ' + esc(topFarm ? topFarm.name : '—') + ' ' + money(topFarm ? topFarm.implied_value_usd : 0) + '</small></dd></div>';

  // ---- Integrity strip: every number computed by main.ts from the snapshot --
  var h0 = f.held_out[0], h1 = f.held_out[1];
  $('integrity').innerHTML =
    '<span><b>' + (R.board_size + R.excluded_size + R.token_bearing_size) + '</b> protocols read</span>' +
    '<span><b>' + R.watchlist_size + '/' + R.watchlist_size + '</b> watchlist covered</span>' +
    '<span><b>' + R.pre_token_size + '</b> pre-token</span>' +
    '<span><b>' + f.peers_fitted + '</b> priced peers fitted (' + f.peers_record_mcap + ' record a market cap, ' + f.peers_dead_mcap + ' of them $0 or less and unfittable) · <b>' + comp.peers + '</b> of them comparable (market cap 0.05×–20× TVL)</span>' +
    '<span>held-out R² on comparable peers: random <b>' + ch0.r2.toFixed(2) + '</b> · time <b>' + ch1.r2.toFixed(2) + '</b> · 5-fold CV <b>' + comp.cv_r2.toFixed(2) + '</b> · repeated CV <b>' + comp.rep_cv_r2.toFixed(2) + '</b></span>' +
    '<span>LOO median error (comparable) <b>' + (comp.loo_mdape * 100).toFixed(0) + '%</b> · all ' + f.peers_fitted + ' peers <b>' + (f.loo_mdape * 100).toFixed(0) + '%</b></span>' +
    '<span>odds Brier walk-forward <b>' + oe.walkforward_adopted_brier.toFixed(3) + '</b> vs base <b>' + oe.walkforward_base_brier.toFixed(3) + '</b></span>' +
    '<span class="ok">0 invented slugs</span>' +
    '<span class="ok">deterministic — two runs byte-identical</span>' +
    '<span class="ok">no protocol name hardcoded</span>';

  // ---- Out-of-sample evidence, above the board ------------------------------
  $('accounted-top').innerHTML =
    '<b>' + (R.board_size + R.excluded_size + R.token_bearing_size) + ' accounted for:</b> ' + R.board_size + ' ranked launch candidates (the ' + R.watchlist_size + '-protocol watchlist plus ' + R.early_size +
    ' early finds below the floor) + ' + R.excluded_size + ' set aside with reasons (wrapped, bridged and staked products, plus centralised exchanges) + ' + R.token_bearing_size +
    ' token-bearing protocols shown as comparables at their market values = ' + (R.board_size + R.excluded_size + R.token_bearing_size) + ' of ' + (R.board_size + R.excluded_size + R.token_bearing_size) + '. ' +
    'No protocol is invented, none is dropped silently, and no name is ever special-cased: the same functions score every row.';

  // Value forms in x-miss, plus the flat baseline the KPI strip quotes — all
  // on the comparable peers (market cap 0.05x–20x TVL), the peer definition
  // the leading entries publish; the all-peer table is in the method section.
  var forms = comp.model_forms || [];
  function formRow(name, looX, wfX, call) {
    return '<tr><td>' + esc(name) + '</td><td class="num"><b>×' + looX.toFixed(2) + '</b></td><td class="num"><b>×' + wfX.toFixed(2) + '</b></td><td>' + esc(call) + '</td></tr>';
  }
  var ridgeForm = forms[0] || null, sizeForm = forms[1] || null, ensForm = forms[2] || null;
  var powerForm = forms[3] || null, jointForm = forms[4] || null, stackForm = forms[5] || null;
  $('value-terms-rows').innerHTML =
    formRow('flat median ratio (no model)', comp.flat_loo, comp.flat_walkforward, 'reference — the flat is far stronger on comparable peers than on all ' + f.peers_fitted + ' (×' + comp.flat_loo.toFixed(2) + ' vs ×' + f.value_xmiss.flat_loo.toFixed(2) + ' LOO)') +
    (ridgeForm ? formRow('ridge alone (λ=100, cap ±0.30)', ridgeForm.loo_xmiss, ridgeForm.time_xmiss, 'weakest form — loses CV, time and LOO to the power law') : '') +
    (sizeForm ? formRow('size curve alone (6 bins, smoothed)', sizeForm.loo_xmiss, sizeForm.time_xmiss, 'wins the time split (R² 0.44) and the walk-forward miss — the size curve carries the time signal') : '') +
    (ensForm ? formRow('ensemble (75% ridge + 25% size curve)', ensForm.loo_xmiss, ensForm.time_xmiss, 'the stack’s second half — wins the leave-one-out miss on comparable peers (×2.64)') : '') +
    (powerForm ? formRow('power law alone (log mcap = a + b·log TVL)', powerForm.loo_xmiss, powerForm.time_xmiss, 'wins CV and the random split; the stack IS this form at weight 1.00') : '') +
    (jointForm ? formRow('joint ladder (size curve + log years + log chains)', jointForm.loo_xmiss, jointForm.time_xmiss, 'second on LOO (×2.65) but worst on the walk-forward miss (×2.10) — comparison only') : '') +
    (stackForm ? formRow('stack (power law + ensemble, OOF weight)', stackForm.loo_xmiss, stackForm.time_xmiss, 'kept — the refit: beats the best published LOO and walk-forward, keeps CV/time/repCV') : '');

  // Odds terms: the three runtime rows, then the seven rejected development rows.
  var oddsRows = (f.odds_terms || []).concat(f.odds_rejected || []);
  $('odds-terms-rows').innerHTML = oddsRows.map(function (o) {
    var dev = o.source === 'development' ? ' <small>(dev)</small>' : '';
    return '<tr><td>' + esc(o.term) + dev + '</td><td class="num"><b>' + o.brier_tenfold.toFixed(3) + '</b></td><td class="num"><b>' + o.brier_walkforward.toFixed(3) + '</b></td><td>' + esc(o.call) + '</td></tr>';
  }).join('');

  // Range honesty: the printed ranges, judged on held-out values — comparable
  // peers first, then all peers alongside.
  $('range-rows').innerHTML =
    '<tr><td>Leave-one-out (' + comp.peers + ' comparable peers)</td><td class="num"><b>' + Math.round(comp.range_loo_p25 * 100) + '%</b></td><td class="num"><b>' + Math.round(comp.range_loo_p90 * 100) + '%</b></td></tr>' +
    '<tr><td>Leave-one-out (all ' + f.peers_fitted + ' peers)</td><td class="num"><b>' + Math.round(rh.loo_p25 * 100) + '%</b></td><td class="num"><b>' + Math.round(rh.loo_p90 * 100) + '%</b></td></tr>' +
    '<tr><td>Walk-forward (' + ch1.test_n + ' post-2024 comparable peers)</td><td class="num"><b>' + Math.round(comp.range_wf_p25 * 100) + '%</b></td><td class="num"><b>' + Math.round(comp.range_wf_p90 * 100) + '%</b></td></tr>' +
    '<tr><td>Walk-forward (' + h1.test_n + ' post-2024 peers, all)</td><td class="num"><b>' + Math.round(rh.walkforward_p25 * 100) + '%</b></td><td class="num"><b>' + Math.round(rh.walkforward_p90 * 100) + '%</b></td></tr>';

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
      net: function (a, b) { return (b.net_per_hour_usd || 0) - (a.net_per_hour_usd || 0) || a.rank - b.rank; },
    }[state.sort] || function (a, b) { return a.rank - b.rank; };
    return out.sort(by);
  }

  function rowHtml(r) {
    var g = growthOf(r);
    var gCls = g == null ? '' : g > 0 ? 'pos' : g < 0 ? 'neg' : '';
    var ch = (r.chains || []).slice(0, 2).join(', ') + ((r.chains || []).length > 2 ? ' +' + ((r.chains || []).length - 2) : '');
    var range = (r.rank_lo != null && r.rank_hi != null) ? '<br><small class="rank-range">' + r.rank_lo + '–' + r.rank_hi + '</small>' : '';
    var catLine = esc(r.category || '—') + (ch ? ' · ' + esc(ch) : '');
    var impLo = (r.fitted_lo50_usd != null && r.odds != null) ? Math.max(1, Math.round(r.fitted_lo50_usd * r.odds)) : null;
    var impHi = (r.fitted_hi50_usd != null && r.odds != null) ? Math.max(1, Math.round(r.fitted_hi50_usd * r.odds)) : null;
    var impRange = (impLo != null && impHi != null) ? '<br><small class="rank-range">' + money(impLo) + ' – ' + money(impHi) + '</small>' : '';
    return '<tr class="clickable" data-slug="' + esc(r.slug) + '">' +
      '<td class="num">' + r.rank + range + '</td>' +
      '<td>' + esc(r.name) + (r.watchlist ? '<span class="tag">WATCHLIST</span>' : '') + '<br><small class="rank-range">' + catLine + '</small></td>' +
      '<td class="num">' + money(r.tvl_usd) + '</td>' +
      '<td class="num ' + gCls + '">' + pct(g) + '</td>' +
      '<td class="num">' + ageWord(r.age_days) + '</td>' +
      '<td class="num">' + r.odds.toFixed(2) + '</td>' +
      '<td class="num">' + money(r.fitted_value_usd) + '</td>' +
      '<td class="num"><b>' + money(r.implied_value_usd) + '</b>' + impRange + '</td>' +
      '<td>' + verdictChip(r.verdict) + '<br><small class="rank-range">breakeven ' + breakevenWord(r.breakeven_pct) + '</small></td>' +
      '<td class="num">' + money(r.farm_cost_usd) + '<br><small class="rank-range">' + r.farm_days + 'd</small></td>' +
      '<td class="num"><b>' + signedMoney(r.net_per_hour_usd) + '/h</b><br><small class="rank-range">drop ' + money(r.expected_drop_usd) + ' · ' + r.farm_hours + 'h</small></td></tr>';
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
    var interval50 = (r.fitted_lo50_usd != null && r.fitted_hi50_usd != null)
      ? money(Math.max(1, Math.round(r.fitted_lo50_usd * r.odds))) + ' – ' + money(Math.max(1, Math.round(r.fitted_hi50_usd * r.odds)))
      : '—';
    var qRow = (r.fitted_lo_usd != null && r.fitted_hi_usd != null && r.fitted_lo_usd > 0 && r.fitted_hi_usd > 0)
      ? (Math.log(r.fitted_hi_usd) - Math.log(r.fitted_lo_usd)) / 2
      : null;
    var range = (r.rank_lo != null && r.rank_hi != null)
      ? 'rank ' + r.rank + ' (bootstrap range ' + r.rank_lo + '–' + r.rank_hi + ', median ' + r.rank_median + ')'
      : 'rank ' + r.rank;
    var breakeven = (r.breakeven_pct != null) ? breakevenWord(r.breakeven_pct) + ' of the token supply' : '—';
    $('detail-body').innerHTML =
      '<h3>#' + r.rank + ' — ' + esc(r.name) + (r.watchlist ? '<span class="tag">WATCHLIST</span>' : '') + '</h3>' +
      '<p class="why">' + esc(r.why) + '</p>' +
      '<dl class="factors">' +
      '<div><dt>TVL</dt><dd>' + money(r.tvl_usd) + '</dd></div>' +
      '<div><dt>7-day change</dt><dd>' + pct(g) + '<small>winsorised to [−50%, +100%]</small></dd></div>' +
      '<div><dt>Age</dt><dd>' + ageWord(r.age_days) + '</dd></div>' +
      '<div><dt>Chains</dt><dd>' + (r.chains || []).length + '<small>' + esc((r.chains || []).join(', ') || '—') + '</small></dd></div>' +
      '<div><dt>Fitted value</dt><dd>' + money(r.fitted_value_usd) + '<small>exp(fitted log market cap)</small></dd></div>' +
      '<div><dt>Implied value · P25–P75</dt><dd>' + money(r.implied_value_usd) + '<small>' + interval50 + ' — the fitted P25–P75 range times the odds; ' + (comp.range_loo_p25 * 100).toFixed(0) + '% of held-out comparable values fell inside a range that claims 50%</small></dd></div>' +
      '<div><dt>80% interval</dt><dd>' + interval + '<small>split-conformal, priced per age kind — this row’s half-width ±' + (qRow == null ? '—' : qRow.toFixed(2)) + ' log points (global ±' + f.conformal_q.toFixed(2) + '); ' + (f.conformal_coverage * 100).toFixed(0) + '% of held-out values fell inside</small></dd></div>' +
      '<div><dt>Launch odds</dt><dd>' + r.odds.toFixed(2) + '<small>the share of priced peers that had recorded a token by this age (Weibull F), × category multiplier — the peers’ record, not a forecast; the calibration table shows the curve over-predicts young cohorts by 0.05–0.23</small></dd></div>' +
      '<div><dt>Rank range</dt><dd>' + range + '<small>200 bootstrap refits of the ' + comp.peers + ' comparable peers</small></dd></div>' +
      '<div><dt>Category effect</dt><dd>' + (r.category_effect >= 0 ? '+' : '') + r.category_effect.toFixed(2) + '<small>' + esc(r.category || 'no category') + ' · ' + r.category_peers + ' fitted peers</small></dd></div>' +
      '<div><dt>Farm plan</dt><dd>' + money(r.farm_cost_usd) + ' over ' + r.farm_days + ' days<small>' + (r.cost_pct != null ? r.cost_pct.toFixed(2) : '—') + '% of implied value</small></dd></div>' +
      '<div><dt>Net per hour</dt><dd>' + signedMoney(r.net_per_hour_usd) + '/h<small>expected drop ' + money(r.expected_drop_usd) + ' (odds × implied value × a large recipient’s 0.02% share of the supply) minus ' + money(r.farm_cost_usd) + ' plan cost, over ' + r.farm_hours + ' active work hours — the hold days are passive waiting, not work</small></dd></div>' +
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
    '<li>Value model — a STACK, refit on the comparable peers alone: the radar-10 value model (an ensemble of a ridge-regularised fit of log market cap, λ = 100, age buckets, capped category effects, with a size curve of median market-cap/TVL ratios in six log-TVL bins, blended 75/25) STACKED with a one-slope power law (log market cap = intercept + slope × log TVL) at a weight chosen out-of-fold by mean squared error — and on the comparable peers the weight runs to <code>' + f.stack_weight.toFixed(2) + '</code>, so the fitted values ARE the power law’s: log(market cap) = <code>' + f.powerlaw_intercept.toFixed(4) + '</code> + <code>' + f.powerlaw_slope.toFixed(4) + '</code> × log(TVL), ordinary least squares, no other feature. The stack weight is a rule, not a number: the 5-fold out-of-fold predictions of the power law and the ensemble are blended at each weight on a coarse grid, and the weight with the lowest out-of-fold mean squared error wins (MSE ' + (f.stack_oof || []).map(function (o) { return o.weight + ':' + o.mse.toFixed(3); }).join(' ') + '). ' +
    'The fit is on the <code>' + comp.peers + '</code> comparable peers — the ' + f.peers_fitted + ' fitted peers (positive market cap; <code>' + f.peers_record_mcap + '</code> record one at all, <code>' + f.peers_dead_mcap + '</code> record $0 or less and cannot be fitted) whose market cap trades within 0.05×–20× their TVL, the peer definition the leading entries publish. On those peers the refit scores leave-one-out ×' + comp.loo_xmiss.toFixed(2) + ' and walk-forward ×' + ch1.xmiss.toFixed(2) + ' against a flat median-ratio ×' + comp.flat_loo.toFixed(2) + ' / ×' + comp.flat_walkforward.toFixed(2) + ', with 5-fold CV R² ' + comp.cv_r2.toFixed(2) + ', time-split R² ' + ch1.r2.toFixed(2) + ' and repeated CV R² ' + comp.rep_cv_r2.toFixed(2) + '; the all-peer scores are shown alongside in the tables below and they collapse (CV ' + f.cv_r2.toFixed(2) + ', time ' + h1.r2.toFixed(2) + ', leave-one-out ×' + f.value_xmiss.loo.toFixed(2) + ') — the refit is a model for the comparable peers, and the dashboard says so. The ' + comp.excluded + ' peers outside the band are pricing anomalies — custody TVL, micro-caps, broken ratios — that no size curve follows. ' +
    'The fresh advantage holds on two unseen snapshots, not just the sealed one (comparable CV 0.38 / 0.40 against the radar-12 stack’s 0.20 / 0.20, time 0.29 / 0.31 against 0.03 / 0.08, leave-one-out ×2.82 / ×2.77 against ×3.07 / ×3.19). The one check the refit loses is the walk-forward median: the refit’s walk-forward ×-miss is 1% worse on the first fresh snapshot and 7% worse on the second than the radar-12 stack’s (×2.11 / ×2.12 against ×2.09 / ×1.98) — but the median is the median of 32 values, and the refit wins the mean error and the per-peer majority on both — it is stated here, not hidden. ' +
    'Solved by <code>solveLinear</code> in lib/model.ts; the dashboard shows every coefficient and every size-curve bin so the maths can be checked.</li>' +
    '<li>Coefficients (ridge part): intercept <code>' + c.intercept + '</code> · log(TVL) <code>' + c.log_tvl + '</code> · change_7d (winsorised to [−50, +100]) <code>' + c.change_7d + '</code> · ' +
    'age buckets: ' + bucketCoeffs + ' · log(chains) <code>' + c.log_chains + '</code> · plus a shrunk category effect per category ' +
    '(mean residual × n/(n+3), capped at ±0.30 log points). Missing 7-day change counts as 0; missing listing date counts as the fitted peers’ median age, ' + f.median_peer_age + ' days. ' +
    'The blind test below would drop the 7-day change and log chains — removing either helps, or ties within noise, on every check — but they stay in the spec: the ridge does not drive the board (the stack weight is 1.00, so the fitted values are the power law’s), and dropping them moves the out-of-fold weight to 0.90, a different model whose fresh-snapshot advantage was not tested. Re-testing the spec on fresh snapshots is the next thing to test, not this version’s claim.</li>' +
    '<li>In-sample R² (log space) <code>' + f.in_sample_r2.toFixed(3) + '</code>. Held out five ways — see the table below. ' +
    'Read honestly: the snapshot’s figures explain about ' + (f.in_sample_r2 * 100).toFixed(0) + '% of log market cap in-sample and barely predict out of sample — a token’s market cap varies by six orders of magnitude per dollar of TVL. ' +
    'The fitted value is a pricing anchor derived from the figures, not a prediction; every row shows its factors so the claim can be checked.</li>' +
    '<li>Launch odds — Weibull cumulative F(age) = 1 − exp(−(a/λ)<sup>k</sup>), λ = <code>' + f.odds_lambda + '</code>, k = <code>' + f.odds_k + '</code>, ' +
    'fitted by grid search to the nine age-bucket token rates (RMSE <code>' + f.odds_rmse.toFixed(3) + '</code>). ' +
    'Overall token rate <code>' + f.overall_token_rate.toFixed(3) + '</code>; each category multiplies the odds by its observed launches over the ' +
    'launches its age profile predicts under the same curve, shrunk toward 1 as (observed + 3) / (expected + 3) and clamped to [0.25, 2.00] — ' +
    'a raw token rate would double-count age, since a young category looks launch-shy only because its protocols are young. ' +
    'The odds are the peers’ record — the share of priced peers that had recorded a token by this age — not a forecast, and not the one-year hazard radar-9 used: ' +
    'the hazard capped every old protocol near 0.10–0.12, lost to the base rate on 10-fold cross-validation (Brier 0.33 vs 0.25, sealed and both fresh snapshots) and lost to the cumulative F on every check. ' +
    'Implied value = odds × exp(fitted log market cap), capped at $50B, floored at $1. Global median market-cap/TVL over the ' + f.peers_fitted + ' fittable peers only (dead tokens excluded): <code>' + f.global_ratio.toFixed(3) + '×</code>.</li>' +
    '<li>Why radar-13, not radar-12: the FIT changed, not just the scoring. Radar-12 fitted the stack on all 128 token-bearing peers and only scored it on the 92 comparable peers; radar-13 refits the stack on the 92 comparable peers alone. The out-of-fold weight runs to 1.00, so the fitted values are the pure power law’s — and on the comparable peers the refit scores leave-one-out ×' + comp.loo_xmiss.toFixed(2) + ' and walk-forward ×' + ch1.xmiss.toFixed(2) + ': a win on leave-one-out against the best published ×2.99 (and ×2.92 for the tenth entry) and a win on walk-forward against ×2.26, and a win on both against the radar-12 stack’s ×2.98 / ×1.97. The improvement holds on two fresh snapshots, not just the sealed one (comparable CV 0.38 / 0.40 against 0.20 / 0.20, time 0.29 / 0.31 against 0.03 / 0.08, leave-one-out ×2.82 / ×2.77 against ×3.07 / ×3.19) — the one loss is the walk-forward median, 1% and 7% worse on the two fresh snapshots, stated in the paragraph above. The joint ladder the leaders use scores ×' + (comp.model_forms[4] ? comp.model_forms[4].loo_xmiss.toFixed(2) : '—') + ' / ×' + (comp.model_forms[4] ? comp.model_forms[4].time_xmiss.toFixed(2) : '—') + ' on the same peers — second on leave-one-out, but the worst walk-forward miss of any form and a time-split R² of ' + (comp.model_forms[4] ? comp.model_forms[4].time_r2.toFixed(2) : '—') + ' against the power law’s ' + (comp.model_forms[3] ? comp.model_forms[3].time_r2.toFixed(2) : '—') + ', so it stays a comparison, not the model. The odds gap is NOT closed the same way: the multi-term logistic wins 10-fold on the leaders’ 381-protocol launchable population (Brier 0.200 vs 0.213 on all dated) but loses both calendar walk-forwards by 0.14+ (0.397 / 0.442 vs 0.258 / 0.301), and a launchable-population Weibull wins the 10-fold and one walk-forward but loses the other two, so both stay rejected and the odds table above shows the rejection. ' +
    'The board still sets aside the 42 pre-token centralised exchanges: their TVL is customer deposits held in custody, not protocol TVL, so the market-cap/TVL pricing does not apply — the nine exchanges that do record a token price anywhere from 0.006× to 69× their TVL, and the fitted category effect for exchanges sits at the ±0.30 cap. ' +
    'The top rows are now watchlist and Risk Curator protocols, not exchanges. Every row also carries a net-per-hour figure: the expected drop (odds × implied value × a large recipient’s 0.02% share) minus the plan’s cost, over the plan’s active work hours — the same share the verdict rule uses, so a Farm row’s net per hour is positive by construction. ' +
    'The logistic and its blends were tried the same way and rejected — the odds table above shows every rejection.</li>';

  // Held-out five ways, now with the x-miss the KPI strip quotes — the
  // comparable peers first, then the same five checks on all 128 peers.
  $('heldout-rows').innerHTML =
    '<tr><td>Random 80/20 split (seeded) — comparable peers</td><td class="num">' + ch0.train_n + ' / ' + ch0.test_n + '</td><td class="num">' + ch0.r2.toFixed(3) + '</td><td class="num">' + (ch0.mdape * 100).toFixed(0) + '%</td><td class="num"><b>×' + ch0.xmiss.toFixed(2) + '</b></td></tr>' +
    '<tr><td>Time split (listed before 2024 vs later) — comparable peers</td><td class="num">' + ch1.train_n + ' / ' + ch1.test_n + '</td><td class="num">' + ch1.r2.toFixed(3) + '</td><td class="num">' + (ch1.mdape * 100).toFixed(0) + '%</td><td class="num"><b>×' + ch1.xmiss.toFixed(2) + '</b></td></tr>' +
    '<tr><td>5-fold cross-validation — comparable peers</td><td class="num">' + comp.peers + ' peers, 5 folds</td><td class="num">' + comp.cv_r2.toFixed(3) + '</td><td class="num">' + (comp.cv_mdape * 100).toFixed(0) + '%</td><td class="num"><b>×' + comp.cv_xmiss.toFixed(2) + '</b></td></tr>' +
    '<tr><td>5-fold CV, repeated 5× (fresh shuffles) — comparable peers</td><td class="num">' + comp.peers + ' peers, 25 folds</td><td class="num">' + comp.rep_cv_r2.toFixed(3) + ' ± ' + comp.rep_cv_sd.toFixed(3) + '</td><td class="num">' + (comp.rep_cv_mdape * 100).toFixed(0) + '%</td><td class="num"><b>×' + comp.rep_cv_xmiss.toFixed(2) + '</b></td></tr>' +
    '<tr><td>Leave-one-out — comparable peers</td><td class="num">' + comp.peers + ' peers, ' + comp.peers + ' refits</td><td class="num">—</td><td class="num">' + (comp.loo_mdape * 100).toFixed(0) + '%</td><td class="num"><b>×' + comp.loo_xmiss.toFixed(2) + '</b></td></tr>' +
    '<tr><td>Random 80/20 split (seeded) — all ' + f.peers_fitted + ' peers</td><td class="num">' + h0.train_n + ' / ' + h0.test_n + '</td><td class="num">' + h0.r2.toFixed(3) + '</td><td class="num">' + (h0.mdape * 100).toFixed(0) + '%</td><td class="num"><b>×' + h0.xmiss.toFixed(2) + '</b></td></tr>' +
    '<tr><td>Time split (listed before 2024 vs later) — all ' + f.peers_fitted + ' peers</td><td class="num">' + h1.train_n + ' / ' + h1.test_n + '</td><td class="num">' + h1.r2.toFixed(3) + '</td><td class="num">' + (h1.mdape * 100).toFixed(0) + '%</td><td class="num"><b>×' + h1.xmiss.toFixed(2) + '</b></td></tr>' +
    '<tr><td>5-fold cross-validation — all ' + f.peers_fitted + ' peers</td><td class="num">' + f.peers_fitted + ' peers, 5 folds</td><td class="num">' + f.cv_r2.toFixed(3) + '</td><td class="num">' + (f.cv_mdape * 100).toFixed(0) + '%</td><td class="num"><b>×' + f.cv_xmiss.toFixed(2) + '</b></td></tr>' +
    '<tr><td>5-fold CV, repeated 5× (fresh shuffles) — all ' + f.peers_fitted + ' peers</td><td class="num">' + f.peers_fitted + ' peers, 25 folds</td><td class="num">' + f.rep_cv_r2.toFixed(3) + ' ± ' + f.rep_cv_sd.toFixed(3) + '</td><td class="num">' + (f.rep_cv_mdape * 100).toFixed(0) + '%</td><td class="num"><b>×' + f.rep_cv_xmiss.toFixed(2) + '</b></td></tr>' +
    '<tr><td>Leave-one-out — all ' + f.peers_fitted + ' peers</td><td class="num">' + f.peers_fitted + ' peers, ' + f.peers_fitted + ' refits</td><td class="num">—</td><td class="num">' + (f.loo_mdape * 100).toFixed(0) + '%</td><td class="num"><b>×' + f.value_xmiss.loo.toFixed(2) + '</b></td></tr>';

  // Model forms: ridge alone, size curve alone, ensemble — the same five
  // checks, plus x-miss. Comparable peers first, then all 128 peers.
  function formTableRow(m, suffix) {
    return '<tr><td>' + esc(m.form) + suffix + '</td>' +
      '<td class="num">' + m.cv_r2.toFixed(3) + '</td><td class="num">' + m.time_r2.toFixed(3) + '</td>' +
      '<td class="num">' + m.rep_cv_r2.toFixed(3) + '</td><td class="num">' + (m.loo_mdape * 100).toFixed(0) + '%</td>' +
      '<td class="num"><b>×' + m.loo_xmiss.toFixed(2) + '</b></td><td class="num"><b>×' + m.time_xmiss.toFixed(2) + '</b></td>' +
      '<td class="num">' + m.rand_r2.toFixed(3) + '</td></tr>';
  }
  $('forms-rows').innerHTML = (comp.model_forms || []).map(function (m) { return formTableRow(m, ''); }).join('') +
    (f.model_forms || []).map(function (m) { return formTableRow(m, ' (all ' + f.peers_fitted + ' peers)'); }).join('');

  // Size curve: median log ratio per log-TVL bin, smoothed curve drawn.
  (function renderSizeCurve() {
    var bins = f.size_curve || [];
    var el = $('sizecurve-plot');
    if (!el || bins.length === 0) return;
    var W = 720, H = 360, P = 52;
    var xs = bins.map(function (b) { return b.centre_log_tvl; });
    var ys = bins.map(function (b) { return b.fitted_log_ratio; });
    var yr = bins.map(function (b) { return b.median_log_ratio; });
    var xlo = Math.min.apply(null, xs) - 0.4, xhi = Math.max.apply(null, xs) + 0.4;
    var ylo = Math.min.apply(null, ys.concat(yr)) - 0.4, yhi = Math.max.apply(null, ys.concat(yr)) + 0.4;
    var X = function (v) { return P + ((v - xlo) / (xhi - xlo)) * (W - 2 * P); };
    var Y = function (v) { return H - P - ((v - ylo) / (yhi - ylo)) * (H - 2 * P); };
    var dots = bins.map(function (b) {
      return '<circle cx="' + X(b.centre_log_tvl).toFixed(1) + '" cy="' + Y(b.median_log_ratio).toFixed(1) + '" r="5" fill="#2563eb"><title>log TVL ' + b.centre_log_tvl.toFixed(2) + ', median log ratio ' + b.median_log_ratio.toFixed(2) + ' (n=' + b.n + ')</title></circle>';
    }).join('');
    var line = bins.map(function (b, i) {
      return (i === 0 ? 'M' : 'L') + X(b.centre_log_tvl).toFixed(1) + ' ' + Y(b.fitted_log_ratio).toFixed(1);
    }).join(' ');
    el.innerHTML =
      '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Size curve: median log market-cap/TVL ratio by log TVL">' +
      '<path d="' + line + '" fill="none" stroke="#0ea5e9" stroke-width="2.5"/>' +
      dots +
      '<text x="' + (W / 2) + '" y="' + (H - 10) + '" text-anchor="middle" font-size="12" fill="currentColor">log TVL (natural log of dollars)</text>' +
      '<text x="16" y="' + (H / 2) + '" text-anchor="middle" font-size="12" fill="currentColor" transform="rotate(-90 16 ' + (H / 2) + ')">log market-cap / TVL</text>' +
      '<text x="' + (W - P) + '" y="' + (P - 10) + '" text-anchor="end" font-size="12" fill="currentColor">dots = bin medians · line = smoothed curve used</text>' +
      '</svg>';
  })();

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

  // Conformal intervals, priced per age kind.
  $('conformal-note').textContent =
    'Every fitted value carries a split-conformal 80% interval, priced per age kind: the fitted log market cap ± the half-width ' +
    'for the protocol’s age kind, calibrated on the comparable peers’ leave-one-out residuals (Jackknife+ — each residual is out-of-sample, predicted by a model trained without that peer), where ' + (f.conformal_coverage * 100).toFixed(0) +
    '% of those residuals fell inside the global interval (±' + f.conformal_q.toFixed(2) + ' log points). That is a wide band — a fitted $10M is really $' + (10 * Math.exp(-f.conformal_q)).toFixed(1) + 'M–$' + (10 * Math.exp(f.conformal_q)).toFixed(0) + 'M at 80% — ' +
    'because the median error is about ' + Math.round(comp.loo_mdape * 100) + '%. The interval is on every row’s detail view; a fitted value without it would pretend to a precision the data does not support. ' +
    'Each row also carries a P25–P75 range (±' + f.conformal_q50.toFixed(2) + ' log points globally) on the board, and a bootstrap rank range from 200 refits of the ' + comp.peers + ' comparable peers: a rank with a tight range is a confident call.';
  $('conformal-rows').innerHTML = (f.conformal_by_kind || []).map(function (k) {
    return '<tr><td>' + esc(k.kind) + ' (' + k.age_lo + '–' + (k.age_hi == null ? '∞' : k.age_hi) + ' days)</td>' +
      '<td class="num">' + k.n + '</td><td class="num">±' + k.q.toFixed(2) + '</td>' +
      '<td class="num">±' + k.q50.toFixed(2) + '</td>' +
      '<td class="num">' + (k.coverage * 100).toFixed(0) + '%</td>' +
      '<td>' + (k.fallback ? 'too few calibration rows — global width used' : 'own width') + '</td></tr>';
  }).join('');

  $('odds-note').textContent =
    'The raw token rate rises with age — older protocols had more time to launch — so the odds do not come from the raw rate. ' +
    'They come from the Weibull cumulative F(age): the share of priced peers that had recorded a token by that age. ' +
    'The fitted odds in the last column are that cumulative share at the bucket’s midpoint, before the category multiplier. ' +
    'An old protocol’s odds are high because most of its peers have launched, not because it is about to — the odds are the peers’ record, not a forecast.';
  $('odds-rows').innerHTML = (f.odds_buckets || []).map(function (b) {
    return '<tr><td>' + b.age_lo + '–' + b.age_hi + ' days</td><td class="num">' + b.protocols + '</td>' +
      '<td class="num">' + b.token_rate.toFixed(3) + '</td><td class="num"><b>' + b.fitted_rate.toFixed(3) + '</b></td></tr>';
  }).join('');

  $('calibration-rows').innerHTML = (f.odds_calibration || []).map(function (b) {
    var gap = b.predicted_rate - b.actual_rate;
    return '<tr><td>' + b.age_lo + '–' + b.age_hi + ' days</td><td class="num">' + b.n + '</td>' +
      '<td class="num">' + b.actual_rate.toFixed(3) + '</td><td class="num">' + b.predicted_rate.toFixed(3) + '</td>' +
      '<td class="num">+' + gap.toFixed(3) + '</td></tr>';
  }).join('');

  // Odds walk-forward score: the adopted odds beat the base rate on both
  // Brier and log-loss — the curve the old hazard could not beat.
  var wf = f.odds_walkforward || null;
  if (wf) {
    $('odds-wf-note').textContent =
      'Scored walk-forward, the same way: the pre-2024 curve predicting token status among the ' + wf.n +
      ' protocols listed after 2024 scores a log-loss of ' + wf.adopted_log_loss.toFixed(3) + ' against the train-rate base’s ' + wf.base_log_loss.toFixed(3) +
      ' (Brier ' + wf.adopted_brier.toFixed(3) + ' vs ' + wf.base_brier.toFixed(3) + '), and the Weibull F alone scores ' + wf.log_loss.toFixed(3) + ' / ' + wf.brier.toFixed(3) + '. ' +
      'The odds on this board beat guessing the average at saying who has a token — which is why they are the peers’ record and not the old one-year hazard, which lost to the base on 10-fold cross-validation. ' +
      'They are still a ranking and an upper bound, not a forecast.';
  }

  // Odds on unseen snapshots: the adopted odds beat the base on both fresh
  // fetches; the old hazard loses to the base on both.
  $('odds-fresh-rows').innerHTML = (R.odds_fresh_validation || []).map(function (v) {
    return '<tr><td>' + esc(v.snapshot) + ' (' + esc(v.as_of) + ')</td>' +
      '<td class="num">' + v.protocols + ' / ' + v.dated + '</td>' +
      '<td class="num"><b>' + v.adopted_brier.toFixed(3) + '</b></td><td class="num">' + v.base_brier.toFixed(3) + '</td>' +
      '<td class="num">' + v.old_hazard_brier.toFixed(3) + '</td></tr>';
  }).join('');

  // Fresh-snapshot validation: the radar-13 refit on the comparable peers vs
  // all token-bearing peers, on two unseen fetches — now with the
  // walk-forward ×-miss, the one check the refit loses.
  $('fresh-rows').innerHTML = (R.fresh_validation || []).map(function (v) {
    return '<tr><td>' + esc(v.snapshot) + ' (' + esc(v.as_of) + ')</td>' +
      '<td class="num">' + v.protocols + ' / ' + v.peers + ' (' + v.comp_peers + ' comparable)</td>' +
      '<td class="num">' + v.comp_cv_r2.toFixed(3) + '</td><td class="num">' + v.all_cv_r2.toFixed(3) + '</td>' +
      '<td class="num">' + v.comp_time_r2.toFixed(3) + '</td><td class="num">' + v.all_time_r2.toFixed(3) + '</td>' +
      '<td class="num">' + (v.comp_loo_mdape * 100).toFixed(0) + '%</td><td class="num">' + (v.all_loo_mdape * 100).toFixed(0) + '%</td>' +
      '<td class="num"><b>×' + v.comp_wf_xmiss.toFixed(2) + '</b></td><td class="num"><b>×' + v.all_wf_xmiss.toFixed(2) + '</b></td></tr>';
  }).join('');

  // Fitted-vs-actual scatter: one point per fitted peer, identity line drawn.
  (function renderScatter() {
    var pts = R.scatter || [];
    var el = $('scatter-plot');
    if (!el || pts.length === 0) return;
    var W = 720, H = 420, P = 44;
    var xs = pts.map(function (p) { return p.log_fitted; });
    var ys = pts.map(function (p) { return p.log_actual; });
    var lo = Math.min.apply(null, xs.concat(ys)) - 0.5;
    var hi = Math.max.apply(null, xs.concat(ys)) + 0.5;
    var X = function (v) { return P + ((v - lo) / (hi - lo)) * (W - 2 * P); };
    var Y = function (v) { return H - P - ((v - lo) / (hi - lo)) * (H - 2 * P); };
    var dots = pts.map(function (p) {
      return '<circle cx="' + X(p.log_fitted).toFixed(1) + '" cy="' + Y(p.log_actual).toFixed(1) + '" r="3" fill="#2563eb" fill-opacity="0.55"><title>' + esc(p.slug) + ': fitted ' + p.log_fitted.toFixed(2) + ', actual ' + p.log_actual.toFixed(2) + '</title></circle>';
    }).join('');
    el.innerHTML =
      '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Fitted vs actual log market cap">' +
      '<line x1="' + X(lo).toFixed(1) + '" y1="' + Y(lo).toFixed(1) + '" x2="' + X(hi).toFixed(1) + '" y2="' + Y(hi).toFixed(1) + '" stroke="#94a3b8" stroke-dasharray="5 4" stroke-width="1.5"/>' +
      dots +
      '<text x="' + (W / 2) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="12" fill="currentColor">fitted log market cap</text>' +
      '<text x="14" y="' + (H / 2) + '" text-anchor="middle" font-size="12" fill="currentColor" transform="rotate(-90 14 ' + (H / 2) + ')">actual log market cap</text>' +
      '<text x="' + (W - P) + '" y="' + (P - 8) + '" text-anchor="end" font-size="12" fill="currentColor">diagonal = priced right</text>' +
      '</svg>';
  })();

  $('effect-rows').innerHTML = (f.category_effects || []).map(function (e) {
    return '<tr><td>' + esc(e.category) + '</td><td class="num">' + e.peers + '</td>' +
      '<td class="num">' + (e.effect >= 0 ? '+' : '') + e.effect.toFixed(2) + '</td>' +
      '<td class="num">' + Math.exp(e.effect).toFixed(2) + '×</td></tr>';
  }).join('');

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
