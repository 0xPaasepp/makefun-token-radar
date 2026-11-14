/* Launch Radar — renders window.RADAR (written by main.ts as data.js) into the board,
   the detail view, the comparables table and the model panel. No network, no fetch. */
(function () {
  'use strict';
  var D = window.RADAR;
  if (!D) { document.body.innerHTML = '<p class="empty">No radar data loaded.</p>'; return; }

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  function money(n) {
    if (n == null) return '—';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + Math.round(n);
  }
  function moneyFull(n) {
    if (n == null) return '—';
    return '$' + Math.round(n).toLocaleString('en-US');
  }
  function pct(n) {
    if (n == null) return '<span class="flat">—</span>';
    var cls = n > 0 ? 'up' : n < 0 ? 'down' : 'flat';
    var sign = n > 0 ? '+' : '';
    return '<span class="' + cls + '">' + sign + n.toFixed(1) + '%</span>';
  }
  function ageFmt(days) {
    if (days == null) return '—';
    if (days >= 365) { var y = Math.floor(days / 365); var m = Math.floor((days % 365) / 30); return y + 'y' + (m ? ' ' + m + 'm' : ''); }
    return days + 'd';
  }
  function chainList(chains) {
    return chains && chains.length ? chains.slice(0, 3).join(', ') + (chains.length > 3 ? ' +' + (chains.length - 3) : '') : '—';
  }

  /* ---- header stats ---- */
  $('stats').innerHTML =
    '<div><dt>Snapshot</dt><dd>' + esc(D.as_of) + '</dd></div>' +
    '<div><dt>Protocols</dt><dd>' + D.board_size + ' <em>ranked</em></dd></div>' +
    '<div><dt>Watchlist</dt><dd>' + D.watchlist_size + '</dd></div>' +
    '<div><dt>Early finds</dt><dd>' + D.early_size + '</dd></div>' +
    '<div><dt>Global anchor</dt><dd>' + D.global_ratio.toFixed(2) + '×</dd></div>';

  /* ---- filter options ---- */
  var cats = [], chains = [];
  D.rows.forEach(function (r) {
    if (r.category && cats.indexOf(r.category) < 0) cats.push(r.category);
    (r.chains || []).forEach(function (c) { if (chains.indexOf(c) < 0) chains.push(c); });
  });
  cats.sort(); chains.sort();
  cats.forEach(function (c) { $('cat').appendChild(new Option(c, c)); });
  chains.forEach(function (c) { $('chain').appendChild(new Option(c, c)); });

  /* ---- board ---- */
  var state = { q: '', cat: '', chain: '', list: '', sort: 'value' };

  function filtered() {
    var q = state.q.trim().toLowerCase();
    var rows = D.rows.filter(function (r) {
      if (q && r.name.toLowerCase().indexOf(q) < 0 && r.slug.toLowerCase().indexOf(q) < 0) return false;
      if (state.cat && r.category !== state.cat) return false;
      if (state.chain && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (state.list === 'watchlist' && !r.watchlist) return false;
      if (state.list === 'early' && r.watchlist) return false;
      return true;
    });
    var by = {
      value: function (a, b) { return b.implied_value_usd - a.implied_value_usd; },
      tvl: function (a, b) { return b.tvl_usd - a.tvl_usd; },
      growth: function (a, b) { return (b.change_7d == null ? -1e9 : b.change_7d) - (a.change_7d == null ? -1e9 : a.change_7d); },
      age: function (a, b) { return (b.age_days == null ? -1 : b.age_days) - (a.age_days == null ? -1 : a.age_days); }
    }[state.sort];
    rows.sort(by);
    return rows;
  }

  function renderBoard() {
    var rows = filtered();
    $('count').textContent = rows.length + ' of ' + D.rows.length + ' protocols · sorted by ' +
      ({ value: 'implied value', tvl: 'TVL', growth: '7-day change', age: 'age' }[state.sort]);
    if (!rows.length) {
      $('rows').innerHTML = '<tr><td colspan="9" class="empty">Nothing matches those filters — reset and try again.</td></tr>';
      return;
    }
    $('rows').innerHTML = rows.map(function (r) {
      return '<tr data-slug="' + esc(r.slug) + '">' +
        '<td class="rank">' + r.rank + '</td>' +
        '<td><span class="name">' + esc(r.name) + '</span><span class="slug">' + esc(r.slug) + '</span></td>' +
        '<td>' + esc(r.category || '—') + '</td>' +
        '<td>' + esc(chainList(r.chains)) + '</td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td>' +
        '<td class="num">' + pct(r.change_7d) + '</td>' +
        '<td class="num">' + ageFmt(r.age_days) + '</td>' +
        '<td class="num"><b>' + money(r.implied_value_usd) + '</b></td>' +
        '<td>' + (r.watchlist ? '<span class="badge watch">WATCHLIST</span>' : '<span class="badge early">EARLY</span>') + '</td>' +
        '</tr>';
    }).join('');
  }

  /* ---- detail view ---- */
  function openDetail(slug) {
    var r = null;
    D.rows.forEach(function (x) { if (x.slug === slug) r = x; });
    if (!r) return false;
    var anchors = D.anchors.filter(function (a) { return a.category === r.category; })[0];
    var ratioNote = r.comparables > 0
      ? 'median of ' + r.comparables + ' trading ' + esc(r.category || '') + ' protocols'
      : 'global median — too few ' + esc(r.category || 'category') + ' comparables';
    var steps = (r.farm_steps || []).map(function (s) {
      return '<li>' + esc(s) + '</li>';
    }).join('');
    $('detail-body').innerHTML =
      '<h3>' + esc(r.name) + ' <span class="slug">#' + r.rank + ' · ' + esc(r.slug) + '</span> ' +
      (r.watchlist ? '<span class="badge watch">WATCHLIST</span>' : '<span class="badge early">EARLY FIND</span>') + '</h3>' +
      '<div class="detail-grid">' +
      '<div class="stat-card"><div class="k">Implied value</div><div class="v">' + moneyFull(r.implied_value_usd) + '</div><div class="s">this radar’s claim</div></div>' +
      '<div class="stat-card"><div class="k">TVL</div><div class="v">' + moneyFull(r.tvl_usd) + '</div><div class="s">' + esc(chainList(r.chains)) + '</div></div>' +
      '<div class="stat-card"><div class="k">7-day change</div><div class="v">' + (r.change_7d == null ? '—' : (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(1) + '%') + '</div><div class="s">TVL momentum</div></div>' +
      '<div class="stat-card"><div class="k">Age</div><div class="v">' + ageFmt(r.age_days) + '</div><div class="s">tracked since ' + esc(r.listed_at || 'unknown') + '</div></div>' +
      '<div class="stat-card"><div class="k">Category</div><div class="v" style="font-size:15px">' + esc(r.category || '—') + '</div><div class="s">anchor ' + r.category_ratio.toFixed(3) + '×</div></div>' +
      '</div>' +
      '<h3>How the value is priced</h3>' +
      '<p class="math">' + money(r.tvl_usd) + ' × <b>' + r.category_ratio.toFixed(3) + '</b> (category ratio) × <b>' +
      r.growth_factor.toFixed(3) + '</b> (growth) × <b>' + r.maturity_factor.toFixed(3) + '</b> (maturity) × <b>' +
      r.breadth_factor.toFixed(3) + '</b> (breadth) = <b>' + moneyFull(r.implied_value_usd) + '</b></p>' +
      '<p class="note">Category ratio ' + r.category_ratio.toFixed(3) + '× — ' + ratioNote +
      (anchors ? ' (see the anchors table below).' : '.') +
      ' Growth factor from a ' + (r.change_7d == null ? 'unreported' : r.change_7d.toFixed(1) + '%') + ' 7-day TVL change; ' +
      'maturity from ' + (r.age_days == null ? 'an unknown listing date' : ageFmt(r.age_days) + ' of history') + '; ' +
      'breadth from ' + (r.chains || []).length + ' chain' + ((r.chains || []).length === 1 ? '' : 's') + '. ' +
      'The protocol records no token in the snapshot — that is the record, not proof it has none.</p>' +
      '<h3>Farm plan — six steps</h3>' +
      '<ol class="steps">' + steps + '</ol>';
    $('detail').hidden = false;
    document.querySelectorAll('#rows tr.sel').forEach(function (tr) { tr.classList.remove('sel'); });
    var tr = document.querySelector('#rows tr[data-slug="' + slug.replace(/"/g, '') + '"]');
    if (tr) tr.classList.add('sel');
    return true;
  }

  /* ---- comparables (live) table ---- */
  $('live-rows').innerHTML = D.live.map(function (p) {
    return '<tr><td><span class="name">' + esc(p.name) + '</span><span class="slug">' + esc(p.slug) + '</span></td>' +
      '<td>' + esc(p.category || '—') + '</td>' +
      '<td class="num">' + money(p.tvl_usd) + '</td>' +
      '<td class="num">' + money(p.mcap_usd) + '</td>' +
      '<td class="num">' + (p.mcap_per_tvl == null ? '—' : p.mcap_per_tvl.toFixed(3) + '×') + '</td></tr>';
  }).join('');

  /* ---- anchors table ---- */
  $('anchor-rows').innerHTML = D.anchors.map(function (a) {
    return '<tr><td>' + esc(a.category) + '</td><td class="num">' + a.ratio.toFixed(3) + '×</td><td class="num">' + a.comparables + '</td></tr>';
  }).join('');

  /* ---- model explainer ---- */
  $('model-list').innerHTML =
    '<li><b>Category ratio</b> — the median market-cap-per-TVL of the token-bearing protocols in the same category, each ratio winsorised to 0.02–2.00 first. Categories with fewer than 3 comparables use the global median of ' + D.global_ratio.toFixed(3) + '×.</li>' +
    '<li><b>Growth</b> — 1 + (7-day TVL change, clamped to −50…+100%) × 0.35. A protocol growing fast is worth more than a flat one of the same size.</li>' +
    '<li><b>Maturity</b> — 0.85 + min(age, 4 years) / 4 years × 0.30. Four years running with no token counts for more than a newborn; an unknown listing date scores 1.00.</li>' +
    '<li><b>Breadth</b> — 1 + 4% per extra chain, up to five extra chains. Multi-chain reach is distribution a launch inherits.</li>' +
    '<li><b>Cap</b> — implied value is capped at $50B and floored at $1. No protocol name is ever special-cased.</li>';
  $('source-note').textContent = 'Snapshot: ' + D.source + ' · as of ' + D.as_of + ' · watchlist floor ' +
    moneyFull(D.floor_usd) + ' · model ' + D.model_version + '.';

  /* ---- events ---- */
  $('rows').addEventListener('click', function (e) {
    var tr = e.target.closest('tr[data-slug]');
    if (tr) { openDetail(tr.getAttribute('data-slug')); $('detail').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  });
  $('close-detail').addEventListener('click', function () { $('detail').hidden = true; });
  $('q').addEventListener('input', function () { state.q = $('q').value; renderBoard(); });
  $('cat').addEventListener('change', function () { state.cat = $('cat').value; renderBoard(); });
  $('chain').addEventListener('change', function () { state.chain = $('chain').value; renderBoard(); });
  $('list').addEventListener('change', function () { state.list = $('list').value; renderBoard(); });
  $('sort').addEventListener('change', function () { state.sort = $('sort').value; renderBoard(); });
  $('reset').addEventListener('click', function () {
    state = { q: '', cat: '', chain: '', list: '', sort: 'value' };
    $('q').value = ''; $('cat').value = ''; $('chain').value = ''; $('list').value = ''; $('sort').value = 'value';
    $('detail').hidden = true; renderBoard();
  });
  document.querySelectorAll('#board thead th[data-sort]').forEach(function (th) {
    th.addEventListener('click', function () { state.sort = th.getAttribute('data-sort'); $('sort').value = state.sort; renderBoard(); });
  });

  /* ---- hash deep-links (used by the screenshot driver): #detail=<slug>, #cat=<category>, #list=watchlist|early ---- */
  function fromHash() {
    var h = location.hash.replace(/^#/, '');
    if (!h) return;
    h.split('&').forEach(function (part) {
      var kv = part.split('=');
      if (kv[0] === 'cat' && kv[1]) { state.cat = decodeURIComponent(kv[1]); $('cat').value = state.cat; }
      if (kv[0] === 'list' && kv[1]) { state.list = kv[1]; $('list').value = state.list; }
      if (kv[0] === 'q' && kv[1]) { state.q = decodeURIComponent(kv[1]); $('q').value = state.q; }
    });
  }
  fromHash();
  renderBoard();
  var m = location.hash.match(/detail=([^&]+)/);
  if (m) openDetail(decodeURIComponent(m[1]));

  /* Driver hooks for screenshots and tests. */
  window.RADAR_UI = {
    openDetail: openDetail,
    setFilters: function (f) {
      if (f.cat !== undefined) { state.cat = f.cat; $('cat').value = f.cat; }
      if (f.list !== undefined) { state.list = f.list; $('list').value = f.list; }
      if (f.q !== undefined) { state.q = f.q; $('q').value = f.q; }
      if (f.sort !== undefined) { state.sort = f.sort; $('sort').value = f.sort; }
      renderBoard();
    },
    rowCount: function () { return document.querySelectorAll('#rows tr[data-slug]').length; }
  };
})();
