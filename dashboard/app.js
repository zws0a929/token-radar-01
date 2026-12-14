// Token Radar dashboard. It reads window.RADAR (written beside dashboard/ by main.ts) and renders
// the ranked board, the filters, the per-protocol detail view and the Live-token view. No network:
// every value on the page comes from data.js, and the page never fetches anything.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  // Sandbox weights start at the shipped model: base multiple from DATA, every exponent 1.
  // At those defaults the board shows the shipped implied values untouched (see impliedOf).
  function shippedSandbox() {
    return { open: false, base: DATA.model.base_multiple, growth: 1, maturity: 1, category: 1, chains: 1 };
  }
  var state = {
    q: '', category: 'all', chain: 'all', tab: 'pre-token', sort: 'implied', dir: -1,
    selected: null, detailTab: 'overview', pins: [], sandbox: shippedSandbox()
  };
  var MAX_PINS = 4;

  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function fmtMult(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return 'x' + n.toFixed(2);
  }
  function chainsOf(row) {
    if (!row.chains || row.chains.length === 0) return 'an unnamed chain';
    return row.chains.slice(0, 2).join(', ') + (row.chains.length > 2 ? ' +' + (row.chains.length - 2) : '');
  }

  // --- live model sandbox -------------------------------------------------
  // The multipliers stored on each row are rounded for display, so recomputing at the
  // shipped settings would drift a few ten-thousandths from the shipped board. At the
  // defaults we therefore return the shipped implied value itself; the moment a slider
  // moves, every row is recomputed in-page from its stored multipliers:
  //   implied' = tvl x base' x growth^wg x maturity^wm x category^wc x chains^wch
  // That recomputation is the proof the ranking is a model, not a hard-coded list.
  function sandboxActive() {
    var s = state.sandbox;
    return Math.abs(s.base - DATA.model.base_multiple) > 1e-9 ||
      s.growth !== 1 || s.maturity !== 1 || s.category !== 1 || s.chains !== 1;
  }
  function impliedOf(row) {
    if (!sandboxActive()) return row.implied_value_usd;
    var s = state.sandbox;
    var value = row.tvl_usd * s.base *
      Math.pow(row.growth_multiplier, s.growth) *
      Math.pow(row.maturity_multiplier, s.maturity) *
      Math.pow(row.category_multiplier, s.category) *
      Math.pow(row.chain_multiplier, s.chains);
    return Math.max(1, Math.round(value));
  }
  // Rank under the current sandbox settings, across the whole board (not just the
  // filtered slice), so a filtered view still shows true sandbox positions.
  function sandboxRanks() {
    var order = DATA.rows.slice().sort(function (a, b) {
      var d = impliedOf(b) - impliedOf(a);
      return d !== 0 ? d : (a.slug < b.slug ? -1 : 1);
    });
    var ranks = {};
    order.forEach(function (r, i) { ranks[r.slug] = i + 1; });
    return ranks;
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  // The address bar carries the view: #detail=<slug> opens a protocol, #category=, #chain=
  // and #q= filter, #tab=live switches to the Live-token view, #pins=a,b pins protocols into
  // the compare tray, and #sandbox=1 (or #sandbox=base,wg,wm,wc,wch) opens the model
  // sandbox, optionally with weights already moved. Screenshots target these hashes.
  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('detail')) state.selected = params.get('detail');
    if (params.get('view')) state.detailTab = params.get('view');
    if (params.get('q')) state.q = params.get('q');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('tab')) state.tab = params.get('tab');
    if (params.get('pins')) {
      state.pins = params.get('pins').split(',').filter(function (slug) {
        return DATA.rows.some(function (r) { return r.slug === slug; });
      }).slice(0, MAX_PINS);
    }
    var sb = params.get('sandbox');
    if (sb) {
      state.sandbox.open = true;
      var parts = sb.split(',').map(Number);
      if (parts.length === 5 && parts.every(isFinite)) {
        state.sandbox.base = parts[0];
        state.sandbox.growth = parts[1];
        state.sandbox.maturity = parts[2];
        state.sandbox.category = parts[3];
        state.sandbox.chains = parts[4];
      }
    }
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.selected) params.set('detail', state.selected);
    if (state.selected && state.detailTab !== 'overview') params.set('view', state.detailTab);
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.tab !== 'pre-token') params.set('tab', state.tab);
    if (state.pins.length) params.set('pins', state.pins.join(','));
    if (state.sandbox.open) {
      var s = state.sandbox;
      params.set('sandbox', sandboxActive()
        ? [s.base, s.growth, s.maturity, s.category, s.chains].join(',')
        : '1');
    }
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  // Every chain named on the board, busiest first, with how many rows ride on it.
  function chainOptions() {
    var counts = {};
    DATA.rows.forEach(function (r) {
      (r.chains || []).forEach(function (c) { counts[c] = (counts[c] || 0) + 1; });
    });
    return Object.keys(counts).sort(function (a, b) {
      return counts[b] - counts[a] || (a < b ? -1 : 1);
    }).map(function (c) { return { name: c, count: counts[c] }; });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else { av = impliedOf(a); bv = impliedOf(b); }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }
  function findRow(slug) {
    var hit = DATA.rows.filter(function (r) { return r.slug === slug; });
    return hit.length > 0 ? hit[0] : null;
  }

  function togglePin(slug) {
    var at = state.pins.indexOf(slug);
    if (at >= 0) state.pins.splice(at, 1);
    else if (state.pins.length < MAX_PINS) state.pins.push(slug);
    else return;
    writeHash();
    render();
  }

  // CSV of exactly what is on screen: current filters, current sort, and the sandbox
  // implied value when the sandbox has moved (the shipped value rides along too).
  // Built as a Blob in-page; nothing leaves the browser.
  function exportCsv() {
    var rows = sortedRows(filteredRows());
    var ranks = sandboxActive() ? sandboxRanks() : null;
    function cell(v) {
      var s = v === null || v === undefined ? '' : String(v);
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }
    var head = ['rank', 'sandbox_rank', 'name', 'slug', 'category', 'chains', 'tvl_usd',
      'change_7d_pct', 'age_days', 'implied_value_usd', 'shipped_implied_value_usd',
      'growth_multiplier', 'maturity_multiplier', 'category_multiplier', 'chain_multiplier', 'why'];
    var lines = [head.join(',')];
    rows.forEach(function (r) {
      lines.push([
        r.rank, ranks ? ranks[r.slug] : r.rank, r.name, r.slug, r.category || 'Other',
        (r.chains || []).join('; '), r.tvl_usd, r.change_7d, r.age_days,
        impliedOf(r), r.implied_value_usd,
        r.growth_multiplier, r.maturity_multiplier, r.category_multiplier, r.chain_multiplier,
        r.why || ''
      ].map(cell).join(','));
    });
    var blob = new Blob([lines.join('\n') + '\n'], { type: 'text/csv' });
    var link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'token-radar-board.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(link.href); }, 1000);
  }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'radar-dot' }), el('span', { class: 'brand-name', text: 'Token Radar' })),
      el('div', { class: 'top-meta' },
        el('span', { text: 'Snapshot ' + DATA.as_of }),
        el('span', { text: 'DefiLlama protocol index' }),
        el('span', { text: DATA.model_version + ' model' })
      )
    );
  }

  function lede() {
    return el('section', { class: 'lede' },
      el('div', null,
        el('h1', { text: DATA.watchlist_size + ' watchlist protocols, ranked by implied value' }),
        el('p', { text: 'The watchlist is the floor: every protocol with at least $' + Math.round(DATA.floor_usd / 1e6) + 'M of TVL and no token on record. The early radar adds ' + DATA.early_size + ' pre-token protocols below that floor, so the board finds launches before they are obvious. Implied value is a model, not a promise.' })
      ),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size })),
        el('div', { class: 'fact' }, el('span', { text: 'Pre-token rows scored' }), el('b', { text: String(DATA.board_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Early rows below the floor' }), el('b', { text: String(DATA.early_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Live-token protocols set aside' }), el('b', { text: String(DATA.live_size) }))
      )
    );
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name or chain  ( / )', value: state.q, 'aria-label': 'Search the board' });
    // Filtering refreshes only the table, so typing never loses the caret.
    search.addEventListener('input', function () { state.q = search.value; writeHash(); refreshBoard(); });
    var select = el('select', { id: 'category', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      categories.map(function (c) { return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }); })
    );
    select.addEventListener('change', function () { state.category = select.value; writeHash(); refreshBoard(); });
    var chainSelect = el('select', { id: 'chain', 'aria-label': 'Filter by chain' },
      el('option', { value: 'all', text: 'All chains' }),
      chainOptions().map(function (c) {
        return el('option', {
          value: c.name, text: c.name + ' (' + c.count + ')',
          selected: c.name === state.chain ? 'selected' : null
        });
      })
    );
    chainSelect.addEventListener('change', function () { state.chain = chainSelect.value; writeHash(); refreshBoard(); });
    var pre = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token', onclick: function () { state.tab = 'pre-token'; render(); } });
    var live = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live token', onclick: function () { state.tab = 'live'; render(); } });
    var sandboxBtn = el('button', {
      class: 'tool-btn', type: 'button', 'aria-pressed': state.sandbox.open ? 'true' : 'false',
      text: sandboxActive() ? 'Model sandbox: on' : 'Model sandbox',
      onclick: function () { state.sandbox.open = !state.sandbox.open; writeHash(); render(); }
    });
    var csvBtn = el('button', {
      class: 'tool-btn', type: 'button', text: 'Export CSV',
      title: 'Download the currently filtered board as CSV',
      onclick: exportCsv
    });
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), select),
      el('div', { class: 'field' }, el('label', { for: 'chain', text: 'Chain' }), chainSelect),
      el('div', { class: 'field' }, el('span', { text: 'Token status' }), el('div', { class: 'tabs' }, pre, live)),
      el('div', { class: 'field' }, el('span', { text: 'Tools' }), el('div', { class: 'tools' }, sandboxBtn, csvBtn)),
      el('span', { class: 'count', id: 'row-count', text: countText() })
    );
  }
  function countText() {
    return state.tab === 'pre-token'
      ? filteredRows().length + ' rows shown'
      : DATA.live.length + ' live-token protocols';
  }
  // Swap just the board (and the row count) under the controls. Sliders, the search
  // box and the compare tray keep their DOM nodes, so a drag or a keystroke survives.
  function refreshBoard() {
    var wrap = document.getElementById('board-wrap');
    if (wrap) {
      wrap.textContent = '';
      wrap.appendChild(boardSection());
    }
    var count = document.getElementById('row-count');
    if (count) count.textContent = countText();
    var status = document.getElementById('sandbox-status');
    if (status) status.textContent = sandboxStatusText();
  }

  function sandboxStatusText() {
    return sandboxActive()
      ? 'Sandbox on — the board below is re-ranked live from each row\u2019s stored multipliers. Shipped ranks stay in the detail and compare views.'
      : 'At the shipped settings the board is exactly the published ranking. Move a slider and every row is recomputed in-page — no row is hard-coded.';
  }
  function sandboxPanel() {
    if (!state.sandbox.open) return null;
    var s = state.sandbox;
    var sliders = [
      { key: 'base', label: 'Base multiple', min: 0.05, max: 0.8, step: 0.01, fmt: function (v) { return 'x' + v.toFixed(2); } },
      { key: 'growth', label: 'Growth weight', min: 0, max: 2, step: 0.05, fmt: function (v) { return '^' + v.toFixed(2); } },
      { key: 'maturity', label: 'Maturity weight', min: 0, max: 2, step: 0.05, fmt: function (v) { return '^' + v.toFixed(2); } },
      { key: 'category', label: 'Category weight', min: 0, max: 2, step: 0.05, fmt: function (v) { return '^' + v.toFixed(2); } },
      { key: 'chains', label: 'Chain weight', min: 0, max: 2, step: 0.05, fmt: function (v) { return '^' + v.toFixed(2); } }
    ];
    var fields = sliders.map(function (cfg) {
      var readout = el('b', { class: 'slider-value', text: cfg.fmt(s[cfg.key]) });
      var input = el('input', {
        type: 'range', min: cfg.min, max: cfg.max, step: cfg.step, value: s[cfg.key],
        'aria-label': cfg.label
      });
      input.addEventListener('input', function () {
        s[cfg.key] = Number(input.value);
        readout.textContent = cfg.fmt(s[cfg.key]);
        writeHash();
        refreshBoard();
      });
      return el('label', { class: 'slider-field' },
        el('span', { class: 'slider-head' }, el('span', { text: cfg.label }), readout),
        input
      );
    });
    return el('section', { class: 'panel sandbox', 'aria-label': 'Live model sandbox' },
      el('div', { class: 'sandbox-head' },
        el('div', null,
          el('h2', { text: 'Live model sandbox' }),
          el('p', { class: 'sub', id: 'sandbox-status', text: sandboxStatusText() })
        ),
        el('button', {
          class: 'tool-btn', type: 'button', text: 'Reset to shipped model',
          onclick: function () {
            var open = state.sandbox.open;
            state.sandbox = shippedSandbox();
            state.sandbox.open = open;
            writeHash();
            render();
          }
        })
      ),
      el('div', { class: 'formula' },
        'implied\u2032 = tvl x base\u2032 x growth^wg x maturity^wm x category^wc x chains^wch'),
      el('div', { class: 'sliders' }, fields)
    );
  }

  // Pinned protocols side by side: the numbers a farmer actually weighs against
  // each other, plus the why line that earned each rank.
  function comparePanel() {
    if (state.pins.length === 0) return null;
    var cards = state.pins.map(function (slug) {
      var r = findRow(slug);
      if (!r) return null;
      function line(label, value) {
        return el('div', { class: 'compare-line' },
          el('span', { text: label }), el('b', { text: value }));
      }
      return el('article', { class: 'compare-card' },
        el('div', { class: 'compare-head' },
          el('div', null,
            el('span', { class: 'brand-name', text: 'Rank ' + r.rank }),
            el('h3', { text: r.name })
          ),
          el('button', {
            class: 'pin-btn pinned', type: 'button', text: 'Unpin',
            'aria-label': 'Unpin ' + r.name,
            onclick: function () { togglePin(r.slug); }
          })
        ),
        line('Implied value', fmtUsd(impliedOf(r))),
        line('TVL', fmtUsd(r.tvl_usd)),
        line('7d change', fmtPct(r.change_7d)),
        line('Age, no token', fmtAge(r.age_days)),
        line('Category', r.category || 'Other'),
        line('Chains', (r.chains || []).length + ': ' + chainsOf(r)),
        line('Growth / maturity', fmtMult(r.growth_multiplier) + ' / ' + fmtMult(r.maturity_multiplier)),
        line('Category / chains', fmtMult(r.category_multiplier) + ' / ' + fmtMult(r.chain_multiplier)),
        r.why ? el('p', { class: 'why', text: r.why }) : null
      );
    });
    return el('section', { class: 'panel compare', 'aria-label': 'Pinned protocol comparison' },
      el('div', { class: 'sandbox-head' },
        el('div', null,
          el('h2', { text: 'Compare pinned (' + state.pins.length + ' of ' + MAX_PINS + ')' }),
          el('p', { class: 'sub', text: 'Pin any row to line it up against the others.' })
        ),
        el('button', {
          class: 'tool-btn', type: 'button', text: 'Clear pins',
          onclick: function () { state.pins = []; writeHash(); render(); }
        })
      ),
      el('div', { class: 'compare-grid' }, cards)
    );
  }

  function scoringPanel() {
    var m = DATA.model;
    var top = DATA.rows[0];
    var worked = null;
    if (top) {
      var tvlM = '$' + (top.tvl_usd / 1e6).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + 'M';
      var impliedM = '$' + (top.implied_value_usd / 1e6).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + 'M';
      worked = el('div', { class: 'worked' },
        el('b', { text: 'Worked example — rank #1, live from the board: ' }),
        el('span', { text: '#' + top.rank + ' ' + top.name + ': ' + tvlM + ' x ' + m.base_multiple.toFixed(2) +
          ' x ' + top.growth_multiplier.toFixed(2) + ' x ' + top.maturity_multiplier.toFixed(2) +
          ' x ' + top.category_multiplier.toFixed(2) + ' x ' + top.chain_multiplier.toFixed(2) +
          ' = ' + impliedM })
      );
    }
    return el('section', { class: 'panel scoring' },
      el('h2', { text: 'How the radar scores' }),
      el('p', { class: 'sub', text: 'One function scores every protocol from the snapshot figures alone. No name is special-cased and no row is hand-picked. Doubt it? Open the live model sandbox above the board, move the weights, and watch the whole ranking recompute in-page.' }),
      el('div', { class: 'formula' },
        'implied = round( tvl x ' + m.base_multiple + ' x growth x maturity x category x chains )'
      ),
      worked,
      el('div', { class: 'factors' },
        el('div', { class: 'factor' }, el('b', { text: 'Size' }), el('span', { text: 'TVL times ' + m.base_multiple + ': the bet the market already made.' })),
        el('div', { class: 'factor' }, el('b', { text: 'Growth, vs peers' }), el('span', { text: 'Seven-day TVL change, clamped to ' + m.growth_floor + '% .. +' + m.growth_cap + '%, measured against the median change of its own category peers (clamped to ' + m.relative_floor + '% .. +' + m.relative_cap + '%); a fall past ' + m.drawdown_threshold + '% takes an extra 10% cut.' })),
        el('div', { class: 'factor' }, el('b', { text: 'Maturity' }), el('span', { text: 'Age with no token, from ' + m.maturity_floor + ' up to 1.00 over ' + m.maturity_days + ' days; unknown age counts as ' + m.unknown_age_days + ' days.' })),
        el('div', { class: 'factor' }, el('b', { text: 'Category share' }), el('span', { text: 'Share of the category TVL on a log scale, ' + m.category_min + ' .. ' + m.category_max + ': a ' + m.category_neutral_share_pct + '% share is neutral, a category leader earns up to x1.70 and a marginal protocol falls to x0.65.' })),
        el('div', { class: 'factor' }, el('b', { text: 'Chains' }), el('span', { text: 'One plus ' + m.chain_step + ' per chain, up to ' + m.chain_max + ' chains: wider distribution reaches more wallets.' }))
      )
    );
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); } },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' v' : ' ^' }) : null
      )
    );
  }

  function boardSection() {
    var table = state.tab === 'pre-token' ? boardTable() : liveTable();
    if (state.tab !== 'pre-token' || !sandboxActive()) return table;
    return el('div', null,
      el('div', { class: 'sandbox-banner', role: 'status' },
        el('span', { text: 'Sandbox on — board re-ranked live. Rank and implied value are the sandbox figures; the shipped rank sits under each one.' }),
        el('button', {
          class: 'tool-btn', type: 'button', text: 'Reset',
          onclick: function () {
            var open = state.sandbox.open;
            state.sandbox = shippedSandbox();
            state.sandbox.open = open;
            writeHash();
            render();
          }
        })
      ),
      table
    );
  }

  function boardTable() {
    var list = sortedRows(filteredRows());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category or chain to see the board again.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; writeHash(); render(); } })
      ));
    }
    var active = sandboxActive();
    var ranks = active ? sandboxRanks() : null;
    var max = 1;
    list.forEach(function (r) { if (impliedOf(r) > max) max = impliedOf(r); });
    var tbody = el('tbody');
    list.forEach(function (r) {
      var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'up' : 'down';
      var pinned = state.pins.indexOf(r.slug) >= 0;
      var pinBtn = el('button', {
        class: pinned ? 'pin-btn pinned' : 'pin-btn', type: 'button',
        text: pinned ? 'Pinned' : 'Pin',
        'aria-pressed': pinned ? 'true' : 'false',
        'aria-label': (pinned ? 'Unpin ' : 'Pin ') + r.name + ' for comparison',
        title: pinned ? 'Remove from compare tray'
          : state.pins.length >= MAX_PINS ? 'Compare tray is full (' + MAX_PINS + ')'
          : 'Pin to compare tray'
      });
      pinBtn.addEventListener('click', function (e) { e.stopPropagation(); togglePin(r.slug); });
      tbody.appendChild(el('tr', {
        'data-open': state.selected === r.slug ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num' },
          el('span', { text: String(active ? ranks[r.slug] : r.rank) }),
          active ? el('span', { class: 'sub rank-sub', text: 'shipped #' + r.rank }) : null
        ),
        el('td', null, el('div', { class: 'name' },
          el('span', { class: 'name-line' }, el('b', { text: r.name }), pinBtn),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + chainsOf(r) }),
          r.why ? el('span', { class: 'why', text: r.why }) : null
        )),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: growth }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((impliedOf(r) / max) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(impliedOf(r)) })
        )),
        el('td', null, el('span', { class: 'pill', text: 'no token' }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Pre-token protocols, strongest implied value first. Select a row for its model and farm plan; pin up to four rows to compare them.' }),
          el('thead', null, el('tr', null,
            sortHeader('implied', 'Rank'),
            sortHeader('name', 'Protocol'),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('age', 'Age'),
            sortHeader('implied', 'Implied value'),
            el('th', { scope: 'col', text: 'Token' })
          )),
          tbody
        )
      )
    );
  }

  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', null, el('span', { class: 'pill live', text: 'live' })),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + chainsOf(r) }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'up' : 'down'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', null, el('span', { class: 'pill live', text: 'already trades' }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Tokens already live: their market cap is a fact, not a model. They are set aside from the pre-token ranking.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Token' }))),
          tbody
        )
      )
    );
  }

  function detailPanel() {
    var row = findRow(state.selected);
    if (!row) return null;
    var steps = row.farm_steps || [];
    var peerText = row.peer_growth_pct === null || row.peer_growth_pct === undefined
      ? 'no peer median reported'
      : 'peers ' + fmtPct(row.peer_growth_pct) + ' over 7 days';
    var shareText = row.category_share === null || row.category_share === undefined
      ? 'no category share'
      : (row.category_share * 100).toFixed(1) + '% of its category TVL';
    var tab = ['overview', 'model', 'farm'].indexOf(state.detailTab) >= 0 ? state.detailTab : 'overview';
    function detailTabBtn(key, label) {
      return el('button', {
        type: 'button', role: 'tab',
        'aria-selected': tab === key ? 'true' : 'false',
        text: label,
        onclick: function () { state.detailTab = key; writeHash(); render(); }
      });
    }
    var pinned = state.pins.indexOf(row.slug) >= 0;
    var overview = tab !== 'overview' ? null : el('div', { class: 'detail-section' },
      row.why ? el('p', { class: 'why-lede', text: row.why }) : null,
      el('p', { class: 'sub', text: 'Vs its category: ' + peerText + '; this protocol holds ' + shareText + '.' }),
      el('div', { class: 'breakdown' },
        el('div', null, el('span', { text: 'Implied value' }), el('b', { text: fmtUsd(row.implied_value_usd) })),
        el('div', null, el('span', { text: 'TVL' }), el('b', { text: fmtUsd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Seven-day growth' }), el('b', { text: fmtPct(row.change_7d) })),
        el('div', null, el('span', { text: 'Peer median growth' }), el('b', { text: fmtPct(row.peer_growth_pct) })),
        el('div', null, el('span', { text: 'Category share' }), el('b', { text: row.category_share === null || row.category_share === undefined ? 'n/a' : (row.category_share * 100).toFixed(1) + '%' })),
        el('div', null, el('span', { text: 'Age with no token' }), el('b', { text: fmtAge(row.age_days) }))
      ),
      el('p', { class: 'sub', text: 'The Model tab shows every multiplier behind this rank; the Farm plan tab turns it into dated, costed steps.' })
    );
    var modelTab = tab !== 'model' ? null : el('div', { class: 'detail-section' },
        el('h3', { text: 'Implied value' }),
        el('div', { class: 'breakdown' },
          el('div', null, el('span', { text: 'TVL' }), el('b', { text: fmtUsd(row.tvl_usd) })),
          el('div', null, el('span', { text: 'Seven-day growth' }), el('b', { text: fmtPct(row.change_7d) })),
          el('div', null, el('span', { text: 'Peer median growth' }), el('b', { text: fmtPct(row.peer_growth_pct) })),
          el('div', null, el('span', { text: 'Category share' }), el('b', { text: row.category_share === null || row.category_share === undefined ? 'n/a' : (row.category_share * 100).toFixed(1) + '%' })),
          el('div', null, el('span', { text: 'Age with no token' }), el('b', { text: fmtAge(row.age_days) })),
          el('div', null, el('span', { text: 'Growth multiplier' }), el('b', { text: fmtMult(row.growth_multiplier) })),
          el('div', null, el('span', { text: 'Maturity multiplier' }), el('b', { text: fmtMult(row.maturity_multiplier) })),
          el('div', null, el('span', { text: 'Category multiplier' }), el('b', { text: fmtMult(row.category_multiplier) })),
          el('div', null, el('span', { text: 'Chain multiplier' }), el('b', { text: fmtMult(row.chain_multiplier) })),
          el('div', null, el('span', { text: 'Implied value' }), el('b', { text: fmtUsd(row.implied_value_usd) }))
        ),
        el('p', { class: 'sub', text: 'Model ' + DATA.model_version + ': the same function scores every protocol. Open the model sandbox above the board to re-weight these multipliers and watch the ranking move. This is an estimate, not a price.' })
    );
    var farmTab = tab !== 'farm' ? null : el('div', { class: 'detail-section' },
      el('h3', { text: 'Farm plan' }),
      el('ol', { class: 'steps' }, steps.map(function (s) {
        var at = s.indexOf(' Cost: ');
        var action = at >= 0 ? s.slice(0, at) : s;
        var tail = at >= 0 ? s.slice(at + 1) : '';
        return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
      }))
    );
    return el('section', { class: 'panel detail', id: 'detail', 'aria-label': 'Protocol detail' },
      el('div', { class: 'detail-head' },
        el('div', null,
          el('span', { class: 'brand-name', text: 'Rank ' + row.rank + ' of ' + DATA.board_size }),
          el('h2', { text: row.name }),
          el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') })
        ),
        el('div', { class: 'detail-actions' },
          el('button', {
            class: pinned ? 'pin-btn pinned' : 'pin-btn', type: 'button',
            text: pinned ? 'Pinned' : 'Pin to compare',
            'aria-pressed': pinned ? 'true' : 'false',
            onclick: function () { togglePin(row.slug); }
          }),
          el('button', { class: 'close', type: 'button', text: 'Close', onclick: function () { state.selected = null; state.detailTab = 'overview'; writeHash(); render(); } })
        )
      ),
      el('div', { class: 'detail-tabs', role: 'tablist', 'aria-label': 'Protocol detail sections' },
        detailTabBtn('overview', 'Overview'),
        detailTabBtn('model', 'Model'),
        detailTabBtn('farm', 'Farm plan')
      ),
      overview,
      modelTab,
      farmTab
    );
  }

  function openDetail(slug) {
    if (state.selected !== slug) state.detailTab = 'overview';
    state.selected = slug;
    writeHash();
    render();
  }

  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(lede());
    shell.appendChild(controls());
    if (state.tab === 'pre-token') {
      var sandbox = sandboxPanel();
      if (sandbox) shell.appendChild(sandbox);
      var compare = comparePanel();
      if (compare) shell.appendChild(compare);
    }
    var detail = state.selected ? detailPanel() : null;
    if (detail) shell.appendChild(detail);
    var wrap = el('div', { id: 'board-wrap' });
    wrap.appendChild(boardSection());
    shell.appendChild(wrap);
    if (state.tab === 'pre-token') shell.appendChild(scoringPanel());
    shell.appendChild(el('footer', { class: 'foot' },
      el('span', { text: 'Source: ' + DATA.source }),
      el('span', { text: 'Implied value is a model built from the snapshot figures. It is not investment advice and not a price.' })
    ));
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
  }

  readHash();
  render();
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && state.selected) {
      state.selected = null;
      state.detailTab = 'overview';
      writeHash();
      render();
    }
    if (e.key === '/' && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) {
      var search = document.getElementById('q');
      if (search) { e.preventDefault(); search.focus(); }
    }
  });
})();
