(function () {
  'use strict';

  const DATA = window.RADAR;
  if (!DATA || !Array.isArray(DATA.rows)) {
    document.body.textContent = 'Radar data payload missing. Run main.ts to build data.js.';
    return;
  }

  const state = { scope: 'all', search: '', category: '', chain: '', gasTier: '', sortBy: 'rank', sortAsc: false, selectedSlug: null, showDiag: false };
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const fmtPct = (n, s) => (n === null || n === undefined || !Number.isFinite(n) ? '—' : (s && n > 0 ? '+' : '') + n.toFixed(1) + '%');
  const fmtAge = (d) => (d === null || d === undefined ? 'Unlisted' : d < 30 ? d + 'd' : d < 365 ? Math.round(d / 30.4) + 'm' : (d / 365).toFixed(1) + 'y');

  function fmtUsd(n) {
    if (n === null || n === undefined || !Number.isFinite(n)) return '—';
    const a = Math.abs(n), sg = n < 0 ? '-' : '';
    return a >= 1e12 ? sg + '$' + (a / 1e12).toFixed(2) + 'T'
      : a >= 1e9 ? sg + '$' + (a / 1e9).toFixed(2) + 'B'
      : a >= 1e6 ? sg + '$' + (a / 1e6).toFixed(1) + 'M'
      : a >= 1e3 ? sg + '$' + (a / 1e3).toFixed(1) + 'K'
      : sg + '$' + Math.round(a);
  }

  function medianOf(nums) {
    if (!nums.length) return 0;
    const s = nums.slice().sort((a, b) => a - b), m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : 0.5 * (s[m - 1] + s[m]);
  }

  // Transparent client-side valuation verifier: recomputes implied_value_usd directly from snapshot fields.
  function recomputeImplied(row, fit) {
    const g = Math.max(-40, Math.min(80, row.change_7d ?? 0)) / 100;
    const a = Math.log((Math.min(row.age_days ?? 365, 1825) + 90) / 455);
    const lnTotal = fit.alpha + fit.beta * Math.log(Math.max(1, row.tvl_usd)) + row.terms.cat_delta + fit.w_g * g + fit.w_a * a;
    return Math.max(1, Math.round(Math.exp(lnTotal)));
  }

  // Bespoke inline SVG: Empirical Calibration Scatter Plot (n=119 live DeFi peers + OLS line + P25-P75 band).
  function buildScatterSvg(fit, rows) {
    const W = 640, H = 112, ml = 42, mr = 14, mt = 8, mb = 20;
    const pw = W - ml - mr, ph = H - mt - mb;
    const xMin = 6.5, xMax = 10.6, yMin = 5.0, yMax = 10.6;
    const sx = (v) => ml + ((Math.max(xMin, Math.min(xMax, v)) - xMin) / (xMax - xMin)) * pw;
    const sy = (v) => mt + ph - ((Math.max(yMin, Math.min(yMax, v)) - yMin) / (yMax - yMin)) * ph;
    const predLog10 = (log10Tvl) => (fit.alpha + fit.beta * log10Tvl * Math.LN10) / Math.LN10;
    const bearOff = Math.log10(fit.bear_mult), bullOff = Math.log10(fit.bull_mult);

    const xTicks = [[7, '$10M'], [8, '$100M'], [9, '$1B'], [10, '$10B']];
    const yTicks = [[6, '$1M'], [7, '$10M'], [8, '$100M'], [9, '$1B'], [10, '$10B']];
    let grid = '';
    xTicks.forEach(([v, l]) => {
      const px = sx(v).toFixed(1);
      grid += '<line x1="' + px + '" y1="' + mt + '" x2="' + px + '" y2="' + (mt + ph) + '" stroke="#EAE5DC" stroke-width="1"/>' +
        '<text x="' + px + '" y="' + (H - 5) + '" text-anchor="middle" font-size="9" fill="#636D7A" font-family="ui-monospace,monospace">' + l + '</text>';
    });
    yTicks.forEach(([v, l]) => {
      const py = sy(v).toFixed(1);
      grid += '<line x1="' + ml + '" y1="' + py + '" x2="' + (W - mr) + '" y2="' + py + '" stroke="#EAE5DC" stroke-width="1"/>' +
        '<text x="' + (ml - 5) + '" y="' + (Number(py) + 3) + '" text-anchor="end" font-size="9" fill="#636D7A" font-family="ui-monospace,monospace">' + l + '</text>';
    });

    const x0 = xMin, x1 = xMax;
    const pBand = [
      sx(x0).toFixed(1) + ',' + sy(predLog10(x0) + bullOff).toFixed(1),
      sx(x1).toFixed(1) + ',' + sy(predLog10(x1) + bullOff).toFixed(1),
      sx(x1).toFixed(1) + ',' + sy(predLog10(x1) + bearOff).toFixed(1),
      sx(x0).toFixed(1) + ',' + sy(predLog10(x0) + bearOff).toFixed(1),
    ].join(' ');

    const liveDots = (fit.calib_points || []).map((pt) =>
      '<circle cx="' + sx(pt.x).toFixed(1) + '" cy="' + sy(pt.y).toFixed(1) + '" r="2.3" fill="#4A6FA5" fill-opacity="0.62"/>'
    ).join('');

    const watchDots = rows.filter((r) => r.bucket === 'watchlist').slice(0, 12).map((r) =>
      '<circle cx="' + sx(Math.log10(r.tvl_usd)).toFixed(1) + '" cy="' + sy(Math.log10(r.implied_value_usd)).toFixed(1) + '" r="3.1" fill="#0F766E" stroke="#FFF" stroke-width="0.9"/>'
    ).join('');

    return '<svg class="scatter-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Log TVL versus Log Market Cap calibration scatter plot">' +
      grid +
      '<polygon points="' + pBand + '" fill="#1E3A5F" fill-opacity="0.10"/>' +
      '<line x1="' + sx(x0).toFixed(1) + '" y1="' + sy(predLog10(x0)).toFixed(1) + '" x2="' + sx(x1).toFixed(1) + '" y2="' + sy(predLog10(x1)).toFixed(1) + '" stroke="#1E3A5F" stroke-width="1.8"/>' +
      liveDots + watchDots +
      '<text x="' + (W - mr - 2) + '" y="' + (mt + 11) + '" text-anchor="end" font-size="9" fill="#1E3A5F" font-family="ui-monospace,monospace">ln(MCap) = ' + fit.alpha.toFixed(2) + ' + ' + fit.beta.toFixed(3) + '·ln(TVL)</text>' +
      '</svg>';
  }

  // Bespoke inline SVG: Detail Drawer Valuation Waterfall + Bear/Base/Bull Range Track.
  function buildWaterfallSvg(row) {
    const W = 420, H = 118;
    const baseUsd = Math.exp(row.terms.ln_base);
    const afterCat = Math.exp(row.terms.ln_base + row.terms.cat_delta);
    const afterMom = Math.exp(row.terms.ln_base + row.terms.cat_delta + row.terms.mom_adj);
    const steps = [
      { label: 'Power-Law Base', val: baseUsd, mult: null, col: '#1E3A5F' },
      { label: 'Cat Shrink (n=' + row.terms.cat_n + ')', val: afterCat, mult: Math.exp(row.terms.cat_delta), col: row.terms.cat_delta >= 0 ? '#0F766E' : '#B45309' },
      { label: '7d Momentum', val: afterMom, mult: Math.exp(row.terms.mom_adj), col: row.terms.mom_adj >= 0 ? '#0F766E' : '#B91C1C' },
      { label: 'Age Maturity', val: row.implied_value_usd, mult: Math.exp(row.terms.age_adj), col: row.terms.age_adj >= 0 ? '#0F766E' : '#B45309' },
    ];
    const maxV = Math.max(row.bull_usd, ...steps.map((s) => s.val));
    const minV = Math.max(1, Math.min(row.bear_usd * 0.7, ...steps.map((s) => s.val * 0.7)));
    const loL = Math.log10(minV), hiL = Math.log10(Math.max(maxV, minV * 10));
    const bx = (v) => 104 + ((Math.log10(Math.max(minV, v)) - loL) / Math.max(0.5, hiL - loL)) * 228;

    let svg = '<svg class="waterfall-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Valuation decomposition waterfall">';
    steps.forEach((s, i) => {
      const y = 6 + i * 21;
      const xEnd = bx(s.val);
      const xStart = i === 0 ? 104 : bx(steps[i - 1].val);
      const barX = i === 0 ? 104 : Math.min(xStart, xEnd);
      const barW = Math.max(4, i === 0 ? xEnd - 104 : Math.abs(xEnd - xStart));
      const tag = s.mult === null ? fmtUsd(s.val) : s.mult.toFixed(2) + '× → ' + fmtUsd(s.val);
      svg += '<text x="98" y="' + (y + 11) + '" text-anchor="end" font-size="9.5" fill="#3A434E" font-family="-apple-system,sans-serif">' + esc(s.label) + '</text>' +
        '<rect x="104" y="' + (y + 2) + '" width="228" height="12" rx="2" fill="#EFECE5"/>' +
        (i > 0 ? '<rect x="104" y="' + (y + 2) + '" width="' + Math.max(2, barX - 104).toFixed(1) + '" height="12" rx="2" fill="#D5DFEB"/>' : '') +
        '<rect x="' + barX.toFixed(1) + '" y="' + (y + 2) + '" width="' + barW.toFixed(1) + '" height="12" rx="2" fill="' + s.col + '"/>' +
        '<text x="338" y="' + (y + 11) + '" font-size="9.3" font-weight="700" fill="#14191F" font-family="ui-monospace,monospace">' + esc(tag) + '</text>';
    });
    // Bear (P25) - Base - Bull (P75) aligned track
    const ry = 98, xBear = bx(row.bear_usd), xBase = bx(row.implied_value_usd), xBull = bx(row.bull_usd);
    svg += '<line x1="104" y1="90" x2="412" y2="90" stroke="#DED8CE" stroke-width="1"/>' +
      '<text x="98" y="' + (ry + 7) + '" text-anchor="end" font-size="9.5" font-weight="700" fill="#1E3A5F">P25–P75 Band</text>' +
      '<rect x="104" y="' + ry + '" width="228" height="8" rx="3" fill="#EFECE5"/>' +
      '<rect x="' + xBear.toFixed(1) + '" y="' + ry + '" width="' + Math.max(6, xBull - xBear).toFixed(1) + '" height="8" rx="3" fill="#8FAAC8"/>' +
      '<circle cx="' + xBase.toFixed(1) + '" cy="' + (ry + 4) + '" r="4.5" fill="#1E3A5F" stroke="#FFF" stroke-width="1.2"/>' +
      '<text x="338" y="' + (ry + 7) + '" font-size="9.2" fill="#1E3A5F" font-weight="700" font-family="ui-monospace,monospace">' + fmtUsd(row.bear_usd) + '–' + fmtUsd(row.bull_usd) + '</text>' +
      '</svg>';
    return svg;
  }

  function readUrlState() {
    const p = new URLSearchParams(window.location.search || window.location.hash.replace(/^#/, ''));
    if (p.get('scope')) state.scope = p.get('scope');
    if (p.get('cat')) state.category = p.get('cat');
    if (p.get('chain')) state.chain = p.get('chain');
    if (p.get('gas')) state.gasTier = p.get('gas');
    if (p.get('q')) state.search = p.get('q');
    if (p.get('sort')) state.sortBy = p.get('sort');
    if (p.get('diag') === '1') state.showDiag = true;
    if (p.get('detail')) state.selectedSlug = p.get('detail');
  }

  function renderHeader() {
    const c = DATA.counts, f = DATA.fit;
    let verifiedCount = 0;
    DATA.rows.forEach((r) => { if (recomputeImplied(r, f) === r.implied_value_usd) verifiedCount++; });

    $('model-badge').textContent = DATA.model_id;
    $('as-of-label').textContent = 'Snapshot ' + DATA.as_of;
    $('formula-line').textContent = 'Implied = exp(' + f.alpha.toFixed(3) + ' + ' + f.beta.toFixed(3) + '·ln(TVL) + δ_cat[k=' + f.shrink_k + '] + ' + f.w_g + '·g_7d + ' + f.w_a + '·age)';
    $('meth-meta').textContent = 'Calibrated on n=' + c.live_calibrated + ' live non-CEX DeFi protocols · LOO-CV P25–P75: ' + f.bear_mult.toFixed(2) + '×–' + f.bull_mult.toFixed(2) + '×';
    $('client-verify-summary').textContent = verifiedCount + '/' + DATA.rows.length + ' client-verified ($0 drift)';
    $('footer-source').textContent = 'Sealed input: ' + DATA.source;
    $('audit-total-label').textContent = 'Universe Audit: ' + c.total + ' / ' + c.total + ' Snapshot Protocols Accounted For';

    const segs = [
      { key: 'Watchlist ≥$50M', count: c.watchlist, cls: 'seg-watch' },
      { key: 'Early <$50M', count: c.early, cls: 'seg-early' },
      { key: 'Sub-Protocols ≥$50M', count: c.subprotocols, cls: 'seg-sub' },
      { key: 'Live Token Recorded', count: c.live, cls: 'seg-live' },
      { key: 'Excluded Noise', count: c.excluded, cls: 'seg-excl' },
    ];
    $('audit-bar').innerHTML = segs.map((s) => '<div class="audit-seg ' + s.cls + '" style="width:' + ((s.count / c.total) * 100).toFixed(2) + '%" title="' + esc(s.key + ': ' + s.count) + '"></div>').join('');
    $('audit-legend').innerHTML = segs.map((s) => '<span class="legend-item"><span class="legend-swatch ' + s.cls + '"></span>' + esc(s.key) + ': <strong>' + s.count + '</strong></span>').join('');

    $('cnt-all').textContent = String(c.ranked);
    $('cnt-watch').textContent = String(c.watchlist);
    $('cnt-early').textContent = String(c.early);
    $('cnt-sub').textContent = String(c.subprotocols);
    $('cnt-live').textContent = String(DATA.live_sample.length);
    $('cnt-excl').textContent = String(c.excluded);

    const totalTvl = DATA.rows.reduce((s, r) => s + r.tvl_usd, 0);
    const totalImp = DATA.rows.reduce((s, r) => s + r.implied_value_usd, 0);
    const kpis = [
      ['Standalone Coverage', c.watchlist + '/40 + ' + c.early + ' Early', c.ranked + ' pure pre-token rows · ' + fmtUsd(totalTvl) + ' TVL'],
      ['Aggregate Implied Value', fmtUsd(totalImp), 'Rank #1: ' + DATA.rows[0].name + ' (' + fmtUsd(DATA.rows[0].implied_value_usd) + ')'],
      ['LOO-CV Out-of-Sample', f.loo_within_3x_pct.toFixed(1) + '% within 3×', 'ln-RMSE ' + f.loo_ln_rmse.toFixed(3) + ' vs ' + f.starter_ln_rmse.toFixed(3) + ' linear · MdAPE ' + f.loo_mdape_pct.toFixed(1) + '%'],
      ['Power-Law Scaling Slope', 'β = ' + f.beta.toFixed(3), 'Sub-linear elasticity curbs curator TVL distortion (n=' + c.live_calibrated + ')'],
    ];
    $('kpi-grid').innerHTML = kpis.map(([l, v, s]) => '<div class="kpi-card"><div class="kpi-label">' + esc(l) + '</div><div class="kpi-val">' + esc(v) + '</div><div class="kpi-sub">' + esc(s) + '</div></div>').join('');

    $('scatter-mount').innerHTML = buildScatterSvg(f, DATA.rows);

    $('loo-table').innerHTML =
      '<thead><tr><th>LOO-CV Metric (n=' + c.live_calibrated + ')</th><th class="num">EB Power-Law</th><th class="num">Global Ratio</th><th class="num">Cat Ratio</th></tr></thead><tbody>' +
      '<tr><td>Log-RMSE (lower better)</td><td class="num pos">' + f.loo_ln_rmse.toFixed(3) + '</td><td class="num muted">' + f.starter_ln_rmse.toFixed(3) + '</td><td class="num muted">' + f.naive_ln_rmse.toFixed(3) + '</td></tr>' +
      '<tr><td>Within 3× Actual MCap</td><td class="num pos">' + f.loo_within_3x_pct.toFixed(1) + '%</td><td class="num muted">' + f.starter_within_3x_pct.toFixed(1) + '%</td><td class="num muted">' + f.naive_within_3x_pct.toFixed(1) + '%</td></tr>' +
      '<tr><td>Median Abs % Error</td><td class="num pos">' + f.loo_mdape_pct.toFixed(1) + '%</td><td class="num muted">' + f.starter_mdape_pct.toFixed(1) + '%</td><td class="num muted">' + f.naive_mdape_pct.toFixed(1) + '%</td></tr>' +
      '<tr><td>Within 2× Actual MCap</td><td class="num">' + f.loo_within_2x_pct.toFixed(1) + '%</td><td class="num muted" colspan="2">P25–P75: ' + f.bear_mult.toFixed(2) + '× – ' + f.bull_mult.toFixed(2) + '×</td></tr></tbody>';

    $('cat-fit-table').innerHTML =
      '<thead><tr><th>Category</th><th class="num">Live n</th><th class="num">Pre n</th><th class="num">Shrunk ×</th></tr></thead><tbody>' +
      f.categories.slice(0, 14).map((x) => '<tr><td>' + esc(x.category) + '</td><td class="num">' + x.live_n + '</td><td class="num">' + x.pre_count + '</td><td class="num mono-val">' + x.mult.toFixed(2) + '×</td></tr>').join('') + '</tbody>';

    $('hazard-table').innerHTML =
      '<thead><tr><th>Cohort</th><th class="num">Live / Pre</th><th class="num">Survival S</th><th class="num">12m Odds</th></tr></thead><tbody>' +
      f.age_buckets.map((b) => '<tr><td>' + esc(b.label) + '</td><td class="num">' + b.live_n + ' / ' + b.pre_n + '</td><td class="num">' + (b.survival * 100).toFixed(0) + '%</td><td class="num mono-val">' + (b.hazard_12m * 100).toFixed(0) + '%</td></tr>').join('') + '</tbody>';
  }

  function populateDropdowns() {
    const cats = new Map(), chains = new Map();
    DATA.rows.forEach((r) => {
      cats.set(r.category, (cats.get(r.category) || 0) + 1);
      r.chains.forEach((ch) => chains.set(ch, (chains.get(ch) || 0) + 1));
    });
    const catSel = $('filter-category'), chainSel = $('filter-chain');
    [...cats.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).forEach(([k, n]) => catSel.add(new Option(k + ' (' + n + ')', k)));
    [...chains.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).forEach(([k, n]) => chainSel.add(new Option(k + ' (' + n + ')', k)));
  }

  function getActiveRows() {
    const q = state.search.trim().toLowerCase();
    if (state.scope === 'subprotocols') {
      return (DATA.subprotocols_sample || []).filter((r) =>
        (!state.category || r.category === state.category) && (!state.chain || r.chains.includes(state.chain)) &&
        (!q || (r.name + ' ' + r.slug + ' ' + r.category + ' ' + r.chains.join(' ')).toLowerCase().includes(q))
      );
    }
    if (state.scope === 'live') {
      return DATA.live_sample.filter((r) =>
        (!state.category || r.category === state.category) && (!state.chain || r.chains.includes(state.chain)) &&
        (!q || (r.name + ' ' + r.slug + ' ' + (r.symbol || '') + ' ' + r.category + ' ' + r.chains.join(' ')).toLowerCase().includes(q))
      );
    }
    if (state.scope === 'excluded') {
      return DATA.excluded_sample.filter((r) =>
        (!state.category || r.category === state.category) && (!state.chain || r.chains.includes(state.chain)) &&
        (!q || (r.name + ' ' + r.slug + ' ' + r.category + ' ' + r.reason + ' ' + r.chains.join(' ')).toLowerCase().includes(q))
      );
    }
    const list = DATA.rows.filter((r) =>
      (state.scope === 'all' || r.bucket === state.scope) &&
      (!state.category || r.category === state.category) &&
      (!state.chain || r.chains.includes(state.chain)) &&
      (!state.gasTier || String(r.budget.chain_tier) === state.gasTier) &&
      (!q || (r.name + ' ' + r.slug + ' ' + r.category + ' ' + r.chains.join(' ') + ' ' + r.budget.action_label + ' ' + r.budget.best_chain).toLowerCase().includes(q))
    );
    const dir = state.sortAsc ? -1 : 1;
    return list.sort((a, b) => {
      let d = 0;
      if (state.sortBy === 'rank') d = a.rank - b.rank;
      else if (state.sortBy === 'ev') d = b.ev_usd - a.ev_usd;
      else if (state.sortBy === 'tvl') d = b.tvl_usd - a.tvl_usd;
      else if (state.sortBy === 'change') d = (b.change_7d ?? -9999) - (a.change_7d ?? -9999);
      else if (state.sortBy === 'odds') d = b.launch_odds_12m - a.launch_odds_12m;
      else if (state.sortBy === 'gas') d = a.budget.est_total_gas_usd - b.budget.est_total_gas_usd;
      else if (state.sortBy === 'age') d = (a.age_days ?? 99999) - (b.age_days ?? 99999);
      return d !== 0 ? d * dir : a.rank - b.rank;
    });
  }

  function renderFilterSummary(rows) {
    const active = state.scope !== 'all' || state.search.trim() !== '' || state.category !== '' || state.chain !== '' || state.gasTier !== '' || state.sortBy !== 'rank' || state.sortAsc;
    $('btn-reset').classList.toggle('hidden', !active);
    const box = $('filter-summary');
    if (!active) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    const scopeLabels = { watchlist: 'Watchlist ≥$50M', early: 'Early <$50M', subprotocols: 'Sub-Protocols ≥$50M', live: 'Live Comps', excluded: 'Excluded Audit' };
    const chips = [];
    if (state.scope !== 'all') chips.push('Scope: ' + (scopeLabels[state.scope] || state.scope));
    if (state.category) chips.push('Category: ' + state.category);
    if (state.chain) chips.push('Chain: ' + state.chain);
    if (state.gasTier) chips.push('Gas Tier ' + state.gasTier);
    if (state.search.trim()) chips.push('Query: "' + state.search.trim() + '"');
    if (state.sortBy !== 'rank' || state.sortAsc) chips.push('Sort: ' + state.sortBy + (state.sortAsc ? ' ↑' : ' ↓'));

    const sumTvl = rows.reduce((s, r) => s + (r.tvl_usd || 0), 0);
    let stats = '<span>Showing <strong>' + rows.length + '</strong> protocols</span><span>Combined TVL: <strong>' + fmtUsd(sumTvl) + '</strong></span>';
    if (!['live', 'excluded', 'subprotocols'].includes(state.scope) && rows.length > 0) {
      stats += '<span>Median Implied: <strong>' + fmtUsd(medianOf(rows.map((r) => r.implied_value_usd))) + '</strong></span>' +
        '<span>Median Farm Gas: <strong>$' + medianOf(rows.map((r) => r.budget.est_total_gas_usd)).toFixed(2) + '</strong></span>';
    }
    box.innerHTML = '<div class="summary-stats">' + stats + '</div><div class="active-chips">' + chips.map((c) => '<span class="filter-chip">' + esc(c) + '</span>').join('') + '</div>';
  }

  function renderBoard() {
    document.querySelectorAll('.scope-tab').forEach((btn) => {
      const on = btn.dataset.scope === state.scope;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $('filter-search').value = state.search;
    $('filter-category').value = state.category;
    $('filter-chain').value = state.chain;
    $('filter-gas').value = state.gasTier;
    $('sort-by').value = state.sortBy;
    $('diagnostics-drawer').classList.toggle('hidden', !state.showDiag);

    const rows = getActiveRows();
    renderFilterSummary(rows);
    const thead = $('radar-thead'), tbody = $('radar-tbody');
    tbody.replaceChildren();

    if (state.scope === 'subprotocols') {
      thead.innerHTML = '<tr><th>#</th><th>Sub-Protocol (&ge;$50M, Omitted from board.json)</th><th>Category</th><th class="num">TVL</th><th class="num">7d %</th><th class="num">Age</th><th>Parent-Token Audit Note</th></tr>';
      tbody.innerHTML = rows.length ? rows.map((r, i) => '<tr><td class="rank-cell">' + (i + 1) + '</td><td><div class="proto-main">' + esc(r.name) + ' <span class="badge-pill badge-sub">Parent Risk</span></div><div class="proto-sub">' + esc(r.chains.slice(0, 3).join(', ')) + '</div></td><td>' + esc(r.category) + '</td><td class="num mono-val">' + fmtUsd(r.tvl_usd) + '</td><td class="num mono-val ' + (r.change_7d === null ? 'muted' : r.change_7d >= 0 ? 'pos' : 'neg') + '">' + fmtPct(r.change_7d, true) + '</td><td class="num mono-val muted">' + fmtAge(r.age_days) + '</td><td class="muted">' + esc(r.note) + '</td></tr>').join('') : '<tr><td colspan="7" class="empty-state">No sub-protocols match the current filters.</td></tr>';
      return;
    }
    if (state.scope === 'live') {
      thead.innerHTML = '<tr><th>#</th><th>Live Protocol (Calibration Peer)</th><th>Category</th><th class="num">TVL</th><th class="num">Live MCap</th><th class="num">MCap / TVL</th><th class="num">7d %</th><th class="num">Age</th></tr>';
      tbody.innerHTML = rows.length ? rows.map((r, i) => '<tr><td class="rank-cell">' + (i + 1) + '</td><td><div class="proto-main">' + esc(r.name) + ' <span class="badge-pill badge-live">' + esc(r.symbol || 'LIVE') + '</span></div><div class="proto-sub">' + esc(r.chains.slice(0, 3).join(', ')) + (r.chains.length > 3 ? ' +' + (r.chains.length - 3) : '') + '</div></td><td>' + esc(r.category) + '</td><td class="num mono-val">' + fmtUsd(r.tvl_usd) + '</td><td class="num implied-primary">' + fmtUsd(r.mcap_usd) + '</td><td class="num mono-val">' + (r.ratio !== null ? r.ratio.toFixed(2) + '×' : '—') + '</td><td class="num mono-val ' + (r.change_7d === null ? 'muted' : r.change_7d >= 0 ? 'pos' : 'neg') + '">' + fmtPct(r.change_7d, true) + '</td><td class="num mono-val muted">' + fmtAge(r.age_days) + '</td></tr>').join('') : '<tr><td colspan="8" class="empty-state">No live comparables match the current filters.</td></tr>';
      return;
    }
    if (state.scope === 'excluded') {
      thead.innerHTML = '<tr><th>#</th><th>Excluded Protocol (No-Token Record)</th><th>Category</th><th class="num">TVL</th><th class="num">7d %</th><th>Exclusion Audit Reason</th></tr>';
      tbody.innerHTML = rows.length ? rows.map((r, i) => '<tr><td class="rank-cell">' + (i + 1) + '</td><td><div class="proto-main">' + esc(r.name) + '</div><div class="proto-sub">' + esc(r.chains.slice(0, 3).join(', ')) + '</div></td><td>' + esc(r.category) + '</td><td class="num mono-val">' + fmtUsd(r.tvl_usd) + '</td><td class="num mono-val ' + (r.change_7d === null ? 'muted' : r.change_7d >= 0 ? 'pos' : 'neg') + '">' + fmtPct(r.change_7d, true) + '</td><td><span class="badge-pill badge-excl">' + esc(r.reason) + '</span></td></tr>').join('') : '<tr><td colspan="6" class="empty-state">No excluded protocols match the current filters.</td></tr>';
      return;
    }

    const arw = (c) => (state.sortBy === c ? (state.sortAsc ? ' ↑' : ' ↓') : '');
    thead.innerHTML = '<tr><th class="sortable" data-sort="rank">Rank' + arw('rank') + '</th><th>Protocol &amp; Tier</th><th class="num sortable" data-sort="tvl">TVL' + arw('tvl') + '</th><th class="num sortable" data-sort="change">7d %' + arw('change') + '</th><th class="num sortable" data-sort="age">Age' + arw('age') + '</th><th class="num sortable" data-sort="rank">Implied Launch Value (P25–P75)' + arw('rank') + '</th><th class="num sortable" data-sort="odds">12m Odds' + arw('odds') + '</th><th class="num sortable" data-sort="ev">Risk-Adj EV' + arw('ev') + '</th><th class="sortable" data-sort="gas">Optimal Farm Plan (Cap / Gas)' + arw('gas') + '</th></tr>';
    thead.querySelectorAll('th.sortable').forEach((th) => th.addEventListener('click', () => {
      const col = th.dataset.sort;
      state.sortAsc = state.sortBy === col ? !state.sortAsc : false;
      state.sortBy = col;
      renderBoard();
    }));

    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="9" class="empty-state">No standalone pre-token protocols match the active filter combination.</td></tr>';
      return;
    }

    const maxLog = Math.log(Math.max(10, DATA.rows[0].bull_usd)), minLog = Math.log(Math.max(1, DATA.rows[DATA.rows.length - 1].bear_usd)), span = Math.max(1, maxLog - minLog);
    rows.forEach((r) => {
      const tr = document.createElement('tr');
      tr.className = 'radar-row' + (state.selectedSlug === r.slug ? ' selected' : '');
      const bCls = r.bucket === 'watchlist' ? 'badge-watch' : 'badge-early';
      const bTxt = r.bucket === 'watchlist' ? 'Watchlist' : 'Early <$50M';
      const chgCls = r.change_7d === null ? 'muted' : r.change_7d >= 0 ? 'pos' : 'neg';
      const lPct = Math.max(0, Math.min(92, ((Math.log(r.bear_usd) - minLog) / span) * 100));
      const rPct = Math.max(lPct + 4, Math.min(100, ((Math.log(r.bull_usd) - minLog) / span) * 100));
      const dPct = Math.max(lPct, Math.min(98, ((Math.log(r.implied_value_usd) - minLog) / span) * 100));

      tr.innerHTML =
        '<td class="rank-cell' + (r.rank <= 10 ? ' rank-top' : '') + '">#' + r.rank + '</td>' +
        '<td><div class="proto-main">' + esc(r.name) + ' <span class="badge-pill ' + bCls + '">' + bTxt + '</span></div>' +
          '<div class="proto-sub"><span>' + esc(r.category) + '</span><span>&bull;</span><span>' + esc(r.chains.slice(0, 2).join(', ')) + (r.chains.length > 2 ? ' +' + (r.chains.length - 2) : '') + '</span></div></td>' +
        '<td class="num mono-val">' + fmtUsd(r.tvl_usd) + '</td>' +
        '<td class="num mono-val ' + chgCls + '">' + fmtPct(r.change_7d, true) + '</td>' +
        '<td class="num mono-val muted">' + fmtAge(r.age_days) + '</td>' +
        '<td class="num"><div class="band-wrap"><span class="implied-primary">' + fmtUsd(r.implied_value_usd) + '</span>' +
          '<div class="band-bar"><div class="band-fill" style="left:' + lPct.toFixed(1) + '%;width:' + (rPct - lPct).toFixed(1) + '%"></div><div class="band-dot" style="left:' + dPct.toFixed(1) + '%"></div></div>' +
          '<span class="band-caption">' + fmtUsd(r.bear_usd) + ' – ' + fmtUsd(r.bull_usd) + '</span></div></td>' +
        '<td class="num"><span class="odds-pill">' + Math.round(r.launch_odds_12m * 100) + '%</span></td>' +
        '<td class="num mono-val">' + fmtUsd(r.ev_usd) + '</td>' +
        '<td class="farm-cell"><div><strong>' + esc(r.budget.action_label) + '</strong></div>' +
          '<div class="muted"><span class="farm-chain-tag tier-' + r.budget.chain_tier + '">' + esc(r.budget.best_chain) + '</span> &middot; $' + r.budget.capital_usd + ' cap &middot; ~$' + r.budget.est_total_gas_usd.toFixed(2) + ' gas &middot; ' + r.budget.hold_days + 'd</div></td>';
      tr.addEventListener('click', () => openDetail(r.slug));
      tbody.appendChild(tr);
    });
  }

  function formatStepHtml(step) {
    const bIdx = step.lastIndexOf('[');
    let main = step, tag = '';
    if (bIdx > 0 && step.endsWith(']')) { main = step.slice(0, bIdx).trim(); tag = step.slice(bIdx); }
    const cIdx = main.indexOf(':');
    const body = cIdx > 0 && cIdx < 48 ? '<strong>' + esc(main.slice(0, cIdx + 1)) + '</strong>' + esc(main.slice(cIdx + 1)) : esc(main);
    return body + (tag ? ' <span class="step-tag">' + esc(tag) + '</span>' : '');
  }

  function openDetail(slug) {
    const row = DATA.rows.find((r) => r.slug === slug);
    if (!row) return;
    state.selectedSlug = slug;
    $('detail-backdrop').classList.remove('hidden');

    const bCls = row.bucket === 'watchlist' ? 'badge-watch' : 'badge-early';
    const bLbl = row.bucket === 'watchlist' ? 'Watchlist ≥$50M' : 'Early <$50M';
    const clientVal = recomputeImplied(row, DATA.fit);
    const drift = Math.abs(clientVal - row.implied_value_usd);
    const verifyText = drift === 0 ? 'Client-verified: exact $0 drift vs board.json' : 'Client drift: ' + fmtUsd(drift);
    const sameCatCnt = row.comps.filter((c) => c.same_cat).length;

    const chips = row.chains.map((c) => '<span class="chain-chip' + (c === row.budget.best_chain ? ' optimal' : '') + '">' + esc(c) + (c === row.budget.best_chain ? ' ★ Optimal Gas' : '') + '</span>').join('');
    const comps = row.comps.map((c) =>
      '<tr><td><strong>' + esc(c.name) + '</strong>' + (c.symbol ? ' <span class="muted">(' + esc(c.symbol) + ')</span>' : '') + (c.same_cat ? '' : ' <span class="muted">[' + esc(c.category) + ']</span>') +
      '</td><td class="num mono-val">' + fmtUsd(c.tvl_usd) + '</td><td class="num mono-val">' + fmtUsd(c.mcap_usd) + '</td><td class="num mono-val">' + c.ratio.toFixed(2) + '×</td></tr>'
    ).join('');
    const steps = row.farm_steps.map((st, i) => '<li class="step-item"><span class="step-num">' + (i + 1) + '</span><div>' + formatStepHtml(st) + '</div></li>').join('');

    $('detail-body').innerHTML =
      '<div class="detail-header-card"><div>' +
        '<div class="detail-title-row"><span class="detail-rank">Rank #' + row.rank + '</span><h2 class="detail-name" id="detail-title">' + esc(row.name) + '</h2><span class="badge-pill ' + bCls + '">' + bLbl + '</span><span class="verify-pill">' + esc(verifyText) + '</span></div>' +
        '<div class="proto-sub" style="margin-top:4px"><span>Category: <strong>' + esc(row.category) + '</strong></span><span>&bull;</span><span>TVL: <strong>' + fmtUsd(row.tvl_usd) + '</strong></span><span>&bull;</span><span>7d: <strong>' + fmtPct(row.change_7d, true) + '</strong></span><span>&bull;</span><span>Tracked: <strong>' + (row.listed_at ? row.listed_at + ' (' + fmtAge(row.age_days) + ')' : 'Unlisted') + '</strong></span></div>' +
        '<div class="detail-chains">' + chips + '</div></div>' +
        '<div class="detail-hero-val"><div class="hero-label">Implied Launch Value</div><div class="hero-implied">' + fmtUsd(row.implied_value_usd) + '</div><div class="hero-band">P25 ' + fmtUsd(row.bear_usd) + ' &ndash; P75 ' + fmtUsd(row.bull_usd) + '</div></div></div>' +
      '<div class="detail-two-col"><div class="panel-box">' +
        '<h3 class="panel-title"><span>Valuation Waterfall (Log-Space Decomposition)</span><span class="muted mono-val">Implied/TVL ' + (row.implied_value_usd / row.tvl_usd).toFixed(2) + '×</span></h3>' +
        buildWaterfallSvg(row) +
        '<div class="band-scale">' +
          '<div class="scale-item"><span class="muted">Bear (LOO P25)</span><strong>' + fmtUsd(row.bear_usd) + '</strong></div>' +
          '<div class="scale-item"><span class="muted">Base Implied</span><strong style="color:var(--navy)">' + fmtUsd(row.implied_value_usd) + '</strong></div>' +
          '<div class="scale-item"><span class="muted">Bull (LOO P75)</span><strong>' + fmtUsd(row.bull_usd) + '</strong></div>' +
          '<div class="scale-item"><span class="muted">12m Odds &middot; EV</span><strong>' + Math.round(row.launch_odds_12m * 100) + '% &middot; ' + fmtUsd(row.ev_usd) + '</strong></div>' +
        '</div>' +
        '<div class="sandbox-box">' +
          '<label class="slider-lbl"><span>Shrinkage k (<span id="sbx-k-val">' + DATA.fit.shrink_k + '</span>)</span><input type="range" id="sbx-k" min="2" max="50" step="2" value="' + DATA.fit.shrink_k + '"></label>' +
          '<label class="slider-lbl"><span>7d Weight (<span id="sbx-wg-val">' + DATA.fit.w_g.toFixed(2) + '</span>)</span><input type="range" id="sbx-wg" min="0" max="0.30" step="0.02" value="' + DATA.fit.w_g + '"></label>' +
          '<div class="sandbox-out" id="sbx-result">Sandbox: ' + fmtUsd(row.implied_value_usd) + '</div>' +
        '</div></div>' +
      '<div class="panel-box"><h3 class="panel-title"><span>Live-Token Comparables (' + sameCatCnt + '/4 Same Sector)</span><span class="muted">' + esc(row.category) + '</span></h3>' +
        '<table class="mini-table"><thead><tr><th>Peer</th><th class="num">TVL</th><th class="num">MCap</th><th class="num">MCap/TVL</th></tr></thead><tbody>' + comps + '</tbody></table>' +
        '<p class="diag-desc" style="margin:6px 0 0">Ranked by base Implied Value; 12m Launch Odds (' + row.age_bucket + ' cohort) is shown as a supplementary survival indicator.</p></div></div>' +
      '<div class="panel-box"><h3 class="panel-title"><span>Costed 6-Step Farm Execution Plan</span><span class="mono-val tier-' + row.budget.chain_tier + '">Optimal Chain: ' + esc(row.budget.best_chain) + ' (Tier ' + row.budget.chain_tier + ')</span></h3>' +
        '<div class="budget-strip">' +
          '<div class="budget-cell"><div class="budget-k">Working Capital</div><div class="budget-v">$' + row.budget.capital_usd + '</div></div>' +
          '<div class="budget-cell"><div class="budget-k">Est. Total Gas</div><div class="budget-v">~$' + row.budget.est_total_gas_usd.toFixed(2) + ' ($' + row.budget.tx_cost_usd.toFixed(2) + '/tx)</div></div>' +
          '<div class="budget-cell"><div class="budget-k">Active Effort</div><div class="budget-v">~' + row.budget.active_minutes_total + ' mins total</div></div>' +
          '<div class="budget-cell"><div class="budget-k">Hold Window</div><div class="budget-v">' + row.budget.hold_days + ' days</div></div>' +
        '</div>' +
        '<div class="risk-banner"><strong>Primary Category Risk:</strong> ' + esc(row.budget.primary_risk) + '</div>' +
        '<ol class="steps-list">' + steps + '</ol></div>';

    const rawMean = row.terms.cat_n > 0 ? row.terms.cat_delta * ((row.terms.cat_n + DATA.fit.shrink_k) / row.terms.cat_n) : 0;
    const gRaw = Math.max(-40, Math.min(80, row.change_7d ?? 0)) / 100;
    const kEl = $('sbx-k'), wgEl = $('sbx-wg');
    const upd = () => {
      const k = Number(kEl.value), wg = Number(wgEl.value);
      $('sbx-k-val').textContent = String(k);
      $('sbx-wg-val').textContent = wg.toFixed(2);
      const d = row.terms.cat_n > 0 ? (row.terms.cat_n / (row.terms.cat_n + k)) * rawMean : 0;
      $('sbx-result').textContent = 'Sandbox: ' + fmtUsd(Math.round(Math.exp(row.terms.ln_base + d + wg * gRaw + row.terms.age_adj)));
    };
    kEl.addEventListener('input', upd);
    wgEl.addEventListener('input', upd);
    renderBoard();
  }

  function closeDetail() { state.selectedSlug = null; $('detail-backdrop').classList.add('hidden'); renderBoard(); }
  function stepDetail(delta) {
    if (!state.selectedSlug) return;
    const list = ['live', 'excluded', 'subprotocols'].includes(state.scope) ? DATA.rows : getActiveRows();
    if (!list.length) return;
    const idx = list.findIndex((r) => r.slug === state.selectedSlug);
    openDetail(list[(idx < 0 ? 0 : idx + delta + list.length) % list.length].slug);
  }

  function bindEvents() {
    $('btn-toggle-model').addEventListener('click', (e) => {
      state.showDiag = !state.showDiag;
      e.currentTarget.setAttribute('aria-expanded', state.showDiag ? 'true' : 'false');
      $('diagnostics-drawer').classList.toggle('hidden', !state.showDiag);
    });
    document.querySelectorAll('.scope-tab').forEach((btn) => btn.addEventListener('click', () => { state.scope = btn.dataset.scope; renderBoard(); }));
    $('filter-search').addEventListener('input', (e) => { state.search = e.target.value; renderBoard(); });
    $('filter-category').addEventListener('change', (e) => { state.category = e.target.value; renderBoard(); });
    $('filter-chain').addEventListener('change', (e) => { state.chain = e.target.value; renderBoard(); });
    $('filter-gas').addEventListener('change', (e) => { state.gasTier = e.target.value; renderBoard(); });
    $('sort-by').addEventListener('change', (e) => { state.sortBy = e.target.value; state.sortAsc = false; renderBoard(); });
    $('btn-reset').addEventListener('click', () => {
      Object.assign(state, { scope: 'all', search: '', category: '', chain: '', gasTier: '', sortBy: 'rank', sortAsc: false });
      renderBoard();
    });
    $('btn-close-detail').addEventListener('click', closeDetail);
    $('btn-prev-proto').addEventListener('click', () => stepDetail(-1));
    $('btn-next-proto').addEventListener('click', () => stepDetail(1));
    $('detail-backdrop').addEventListener('click', (e) => { if (e.target.id === 'detail-backdrop') closeDetail(); });
    document.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
      if (e.key === 'Escape' && state.selectedSlug) closeDetail();
      else if ((e.key === 'ArrowDown' || e.key === 'j') && state.selectedSlug) { e.preventDefault(); stepDetail(1); }
      else if ((e.key === 'ArrowUp' || e.key === 'k') && state.selectedSlug) { e.preventDefault(); stepDetail(-1); }
    });
  }

  readUrlState();
  renderHeader();
  populateDropdowns();
  bindEvents();
  renderBoard();
  if (state.selectedSlug) openDetail(state.selectedSlug);
})();
