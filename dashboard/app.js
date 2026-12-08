// Token Radar's dashboard. It reads window.RADAR (written beside dashboard/ by main.ts) and renders
// the ranked board, filters, a per-protocol detail view with the model's full factor breakdown and
// farm plan, a compare tray and the live-token yardstick. No network: every byte it shows is in
// data.js, and the page recomputes each row's implied value from the model's published inputs to
// prove the page and board.json run the same arithmetic.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var M = DATA.model;
  var V = DATA.validation;
  var state = { q: '', category: 'all', chain: 'all', watch: false, tab: 'pre-token', sort: 'implied', dir: -1, selected: null, compare: {} };

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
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
  function fmtMult(n) { return 'x' + Number(n).toFixed(2); }

  // The model, recomputed in the page from the published fit: size curve x category premium x
  // growth x chains x maturity. If this number and board.json ever disagree, the page says so.
  function impliedOf(row) {
    var curve = Math.pow(10, V.curve_intercept + V.curve_slope * Math.log10(Math.max(row.tvl_usd, 1)));
    var growth = Math.min(M.growth_cap, Math.max(M.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * M.growth_weight;
    var chainMult = 1 + M.chain_step * Math.min(Math.max(row.chains.length - 1, 0), M.chain_extra_max);
    var age = row.age_days === null || row.age_days === undefined ? M.unknown_age_days : row.age_days;
    var maturity = M.maturity_floor + (Math.min(Math.max(age, 0), M.maturity_days) / M.maturity_days) * M.maturity_range;
    return Math.max(1, Math.round(curve * row.category_premium * growthMult * chainMult * maturity));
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

  // The farm plan is the same derivation main.ts writes to board.json: category, chains, TVL and
  // age decide the action, the capital, the weekly habit, the hold and every cost and time.
  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 250;
    if (p.tvl_usd >= 1e9) return 150;
    if (p.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ', then borrow a small amount against it and repay, so both sides of the market see the wallet.';
    if (c.indexOf('dex') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Provide $' + capital + ' of liquidity to ' + name + "'s main pool on " + chain + ' and make a few swaps through the same interface.';
    if (c.indexOf('yield') >= 0) return 'Deposit $' + capital + ' into ' + name + "'s highest-TVL vault on " + chain + ' and keep the vault shares in the wallet.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ' and use the bridged funds in one app on the far side.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return 'Stake $' + capital + " of the chain's staking asset through " + name + ' and keep the liquid receipt token.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0 || c.indexOf('options') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ', open one small hedged position and close it a day later.';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' and take one position in ' + name + "'s most liquid market.";
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) return 'Deposit $' + capital + ' into a curated ' + name + ' vault on ' + chain + ' and keep the shares.';
    if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + ' and hold it in the wallet.';
    if (c.indexOf('rwa') >= 0) return 'Mint $' + capital + ' of ' + name + "'s yield asset on " + chain + ' and hold it past the first distribution.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy for its full term.';
    if (c.indexOf('nft') >= 0 || c.indexOf('marketplace') >= 0) return 'List or buy one item through ' + name + ' on ' + chain + ' with about $' + capital + ' of volume.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }
  function weeklyFor(p) {
    var c = (p.category || '').toLowerCase();
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0) return 'Adjust the position once: add a small deposit, or borrow and repay a small amount.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0) return "Rebalance or top up the position with one small swap through the protocol's own interface.";
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0 || c.indexOf('options') >= 0) return "Open and close one small hedged trade so the week's volume is real, not wash.";
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return 'Claim any rewards and restake them, so the wallet shows an active staking history.';
    if (c.indexOf('bridge') >= 0) return "Bridge a small amount in the other direction and back, keeping both chains' activity alive.";
    return 'Make one qualifying action, such as a deposit, a swap, a claim or a governance vote.';
  }
  function stepText(step) {
    var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    if (s.length < 20) s = s + " Hold the position and check the protocol's own page.";
    return s;
  }
  function farmSteps(p) {
    var chain = chainOf(p);
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    var steps = [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
      { text: actionFor(p, capital, chain), cost: '$' + capital + ' of capital and about $' + (capital >= 150 ? 8 : 4) + ' of gas', time: '15 minutes to set up' },
      { text: weeklyFor(p), cost: 'about $2 of gas a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' }
    ];
    if (p.age_days !== null && p.age_days !== undefined && p.age_days < 180) {
      steps.push({ text: p.name + ' has only been tracked for ' + p.age_days + ' days, so start at half size and add the rest only after a month of clean operation.', cost: 'no extra cost, just patience', time: 'one review after 30 days' });
    }
    steps.push(
      { text: "Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.", cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
      { text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', cost: 'nothing but the log', time: '5 minutes' }
    );
    return steps.map(stepText);
  }
  // The plan's price tag: gas out of pocket over the whole hold, plus the capital at work.
  function farmCost(p) {
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    var weeks = Math.ceil(hold / 7);
    var gas = 3 + (capital >= 150 ? 8 : 4) + 2 * weeks;
    return { capital: capital, hold: hold, gas: gas };
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('tab')) state.tab = params.get('tab');
    if (params.get('watch')) state.watch = params.get('watch') === '1';
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.tab !== 'pre-token') params.set('tab', state.tab);
    if (state.watch) params.set('watch', '1');
    if (state.selected) params.set('p', state.selected);
    var h = params.toString();
    if (window.location.hash.replace(/^#/, '') !== h) history.replaceState(null, '', h ? '#' + h : window.location.pathname);
  }

  function categories() {
    var set = {};
    DATA.rows.forEach(function (r) { if (r.category) set[r.category] = true; });
    return Object.keys(set).sort();
  }
  function chains() {
    var set = {};
    DATA.rows.forEach(function (r) { r.chains.forEach(function (c) { set[c] = true; }); });
    return Object.keys(set).sort();
  }
  function visibleRows() {
    var rows = DATA.rows.filter(function (r) {
      if (state.watch && !r.watchlist) return false;
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.chain !== 'all' && r.chains.indexOf(state.chain) < 0) return false;
      if (state.q) {
        var q = state.q.toLowerCase();
        if (r.name.toLowerCase().indexOf(q) < 0 && r.slug.indexOf(q) < 0) return false;
      }
      return true;
    });
    var key = { implied: 'implied_value_usd', tvl: 'tvl_usd', growth: 'change_7d', age: 'age_days', premium: 'category_premium' }[state.sort] || 'implied_value_usd';
    rows.sort(function (a, b) {
      var av = a[key] === null || a[key] === undefined ? -Infinity : a[key];
      var bv = b[key] === null || b[key] === undefined ? -Infinity : b[key];
      return (av - bv) * state.dir || a.rank - b.rank;
    });
    return rows;
  }

  function header() {
    var total = DATA.rows.reduce(function (s, r) { return s + r.implied_value_usd; }, 0);
    return el('div', null,
      el('div', { class: 'hero' },
        el('h1', { text: 'Token Launch Radar' }),
        el('p', { class: 'lede', text: 'Every pre-token protocol in the snapshot, ranked by what a token would be worth if it launched at the value the market already pays its live peers. Each row carries its calibrated range and the steps to farm it.' }),
        el('p', { class: 'muted small', text: 'Model ' + DATA.model_version + ' · snapshot as of ' + DATA.as_of + ' · ' + DATA.source })
      ),
      el('div', { class: 'strip' },
        el('span', null, el('b', { text: String(DATA.board_size) }), ' protocols ranked'),
        el('span', null, el('b', { text: String(DATA.watchlist_size) }), ' on the $' + (DATA.floor_usd / 1e6) + 'M watchlist'),
        el('span', null, el('b', { text: String(DATA.early_size) }), ' early finds below the floor'),
        el('span', null, el('b', { text: fmtUsd(total) }), ' total implied value'),
        el('span', null, el('b', { text: String(V.examined) }), ' live protocols in the held-out exam'),
        el('span', { text: 'Static page: no network, every figure computed from the sealed snapshot.' })
      )
    );
  }

  function reportCards() {
    function card(big, cap, body) {
      return el('div', { class: 'card' }, el('div', { class: 'big', text: big }), el('div', { class: 'cap', text: cap }), el('p', { text: body }));
    }
    return el('div', { class: 'cards' },
      card('x' + V.typical_factor.toFixed(2), 'Median held-out error', 'The program replayed itself leave-one-out over ' + V.examined + ' live protocols, predicting each market cap without seeing it. Half its predictions landed within this multiple of the truth.'),
      card(V.spearman.toFixed(2), 'Rank correlation (Spearman)', 'How well the model\'s order matches the market\'s own order on protocols it never fitted. Honest, not heroic: TVL alone cannot see team, timing or narrative.'),
      card('÷' + V.band_low_factor.toFixed(1) + ' / x' + V.band_high_factor.toFixed(1), 'Calibrated range band', 'Every row\'s low and high come from the middle half of those same held-out errors, so the range is as wide as the model has earned, no wider.'),
      card(V.curve_slope.toFixed(2), 'Size-curve slope', 'Worth grows slower than TVL: doubling TVL multiplies fitted value by about x' + Math.pow(2, V.curve_slope).toFixed(2) + '. Category premia then move each kind of protocol to its own market price.')
    );
  }

  function controls() {
    var catSel = el('select', { onchange: function (e) { state.category = e.target.value; render(); } },
      [el('option', { value: 'all', text: 'All categories' })].concat(categories().map(function (c) {
        var o = el('option', { value: c, text: c });
        if (state.category === c) o.setAttribute('selected', 'selected');
        return o;
      })));
    var chainSel = el('select', { onchange: function (e) { state.chain = e.target.value; render(); } },
      [el('option', { value: 'all', text: 'All chains' })].concat(chains().map(function (c) {
        var o = el('option', { value: c, text: c });
        if (state.chain === c) o.setAttribute('selected', 'selected');
        return o;
      })));
    return el('div', { class: 'controls' },
      el('span', { class: 'tabs' },
        el('button', { class: state.tab === 'pre-token' ? 'on' : '', onclick: function () { state.tab = 'pre-token'; render(); }, text: 'Pre-token board' }),
        el('button', { class: state.tab === 'live' ? 'on' : '', onclick: function () { state.tab = 'live'; render(); }, text: 'Live yardstick' })
      ),
      el('input', { type: 'search', placeholder: 'Search name or slug…', value: state.q, oninput: function (e) { state.q = e.target.value; render(); } }),
      catSel, chainSel,
      el('label', null, el('input', { type: 'checkbox', checked: state.watch ? 'checked' : null, onchange: function (e) { state.watch = e.target.checked; render(); } }), ' Watchlist only'),
      el('button', { onclick: exportCsv, text: 'Export CSV' })
    );
  }

  function exportCsv() {
    var rows = [['rank', 'name', 'slug', 'category', 'chains', 'tvl_usd', 'change_7d_pct', 'implied_value_usd', 'implied_low_usd', 'implied_high_usd', 'category_premium', 'age_days', 'watchlist']];
    visibleRows().forEach(function (r) {
      rows.push([r.rank, r.name, r.slug, r.category || '', r.chains.join('|'), r.tvl_usd, r.change_7d === null ? '' : r.change_7d, r.implied_value_usd, r.implied_low_usd, r.implied_high_usd, r.category_premium, r.age_days === null ? '' : r.age_days, r.watchlist ? 'yes' : 'no']);
    });
    var text = rows.map(function (r) { return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(','); }).join('\n');
    var a = el('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/csv' })), download: 'token-radar-board.csv' });
    document.body.appendChild(a); a.click(); a.remove();
  }

  var minLog = Math.log10(Math.min.apply(null, DATA.rows.map(function (r) { return r.implied_low_usd; })));
  var maxLog = Math.log10(Math.max.apply(null, DATA.rows.map(function (r) { return r.implied_high_usd; })));
  function rangeBar(r) {
    function pos(v) { return ((Math.log10(v) - minLog) / (maxLog - minLog) * 100).toFixed(1) + '%'; }
    var bar = el('div', { class: 'rangebar' });
    var fill = el('i'); fill.style.left = pos(r.implied_low_usd); fill.style.right = (100 - parseFloat(pos(r.implied_high_usd))) + '%';
    var dot = el('b'); dot.style.left = pos(r.implied_value_usd);
    bar.appendChild(fill); bar.appendChild(dot);
    return bar;
  }

  function sortTh(label, key, cls) {
    return el('th', { class: cls || '', onclick: function () {
      if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; }
      render();
    }, text: label + (state.sort === key ? (state.dir < 0 ? ' ↓' : ' ↑') : '') });
  }

  function boardTable() {
    var rows = visibleRows();
    if (rows.length === 0) return el('div', { class: 'empty', text: 'No protocol matches these filters.' });
    var body = rows.map(function (r) {
      var cmp = el('input', { type: 'checkbox', checked: state.compare[r.slug] ? 'checked' : null, onclick: function (e) { e.stopPropagation(); }, onchange: function (e) {
        if (e.target.checked) {
          if (Object.keys(state.compare).length >= 3) { e.target.checked = false; return; }
          state.compare[r.slug] = true;
        } else delete state.compare[r.slug];
        render();
      } });
      return el('tr', { class: state.selected === r.slug ? 'sel' : '', onclick: function () { state.selected = state.selected === r.slug ? null : r.slug; render(); } },
        el('td', { class: 'cmp', onclick: function (e) { e.stopPropagation(); } }, cmp),
        el('td', { class: 'rank', text: String(r.rank) }),
        el('td', null, el('span', { class: 'name', text: r.name }), r.watchlist ? el('span', { class: 'badge', text: 'WATCHLIST' }) : el('span', { class: 'badge early', text: 'EARLY' })),
        el('td', { class: 'hideS', text: r.category || '—' }),
        el('td', { class: 'num hideS', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num hideS ' + (r.change_7d > 0 ? 'pos' : r.change_7d < 0 ? 'neg' : ''), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num' }, el('b', { text: fmtUsd(r.implied_value_usd) }), rangeBar(r), el('div', { class: 'muted small', text: fmtUsd(r.implied_low_usd) + ' – ' + fmtUsd(r.implied_high_usd) })),
        el('td', { class: 'num hideS', text: fmtMult(r.category_premium) }),
        el('td', { class: 'num hideS', text: fmtAge(r.age_days) })
      );
    });
    return el('table', null,
      el('thead', null, el('tr', null,
        el('th', { class: 'nosort', text: '✓' }),
        sortTh('#', 'implied'), sortTh('Protocol', 'implied'), sortTh('Category', 'premium', 'hideS'),
        sortTh('TVL', 'tvl', 'num hideS'), sortTh('7d', 'growth', 'num hideS'),
        sortTh('Implied value', 'implied', 'num'), sortTh('Premium', 'premium', 'num hideS'), sortTh('Age', 'age', 'num hideS')
      )),
      el('tbody', null, body)
    );
  }

  function liveTable() {
    var body = DATA.live.map(function (r) {
      return el('tr', null,
        el('td', null, el('span', { class: 'name', text: r.name })),
        el('td', { class: 'hideS', text: r.category || '—' }),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', { class: 'num hideS', text: r.tvl_usd > 0 && r.mcap_usd ? 'x' + (r.mcap_usd / r.tvl_usd).toFixed(2) : 'n/a' }),
        el('td', { class: 'num hideS ' + (r.change_7d > 0 ? 'pos' : r.change_7d < 0 ? 'neg' : ''), text: fmtPct(r.change_7d) })
      );
    });
    return el('div', null,
      el('p', { class: 'muted', text: 'The yardstick: protocols that already trade. The size curve and every category premium are fitted on this set, and the held-out exam replays the model over all ' + V.examined + ' of them. The board never ranks these rows; it learns from them.' }),
      el('table', null,
        el('thead', null, el('tr', null,
          el('th', { class: 'nosort', text: 'Protocol' }), el('th', { class: 'nosort hideS', text: 'Category' }),
          el('th', { class: 'nosort num', text: 'TVL' }), el('th', { class: 'nosort num', text: 'Market cap' }),
          el('th', { class: 'nosort num hideS', text: 'Cap / TVL' }), el('th', { class: 'nosort num hideS', text: '7d' })
        )),
        el('tbody', null, body)
      )
    );
  }

  function drawer() {
    if (!state.selected) return null;
    var r = null;
    DATA.rows.forEach(function (x) { if (x.slug === state.selected) r = x; });
    if (!r) return null;
    var check = impliedOf(r);
    var cost = farmCost(r);
    var steps = farmSteps(r).map(function (s) { return el('li', { text: s }); });
    var young = r.age_days !== null && r.age_days < 180;
    return el('section', { class: 'drawer' },
      el('h2', { text: r.name + ' — rank #' + r.rank }),
      el('p', { class: 'muted', text: (r.category || 'Uncategorised') + ' · ' + r.chains.join(', ') + ' · tracked since ' + (r.listed_at || 'unknown') + ' (' + fmtAge(r.age_days) + ')' + (r.watchlist ? ' · on the house watchlist' : ' · early find below the watchlist floor') }),
      el('div', { class: 'grid' },
        el('div', null,
          el('h3', { text: 'Why this value' }),
          el('div', { class: 'kv' }, el('span', { text: 'TVL' }), el('span', { text: fmtUsd(r.tvl_usd) })),
          el('div', { class: 'kv' }, el('span', { text: 'Size curve at this TVL' }), el('span', { text: fmtUsd(Math.pow(10, V.curve_intercept + V.curve_slope * Math.log10(Math.max(r.tvl_usd, 1)))) })),
          el('div', { class: 'kv' }, el('span', { text: 'Category premium (' + (r.peer_count > 0 ? r.peer_count + ' live peers' : 'no priced peers') + ')' }), el('span', { text: fmtMult(r.category_premium) })),
          el('div', { class: 'kv' }, el('span', { text: 'Growth, 7d ' + fmtPct(r.change_7d) }), el('span', { text: fmtMult(r.growth_multiplier) })),
          el('div', { class: 'kv' }, el('span', { text: 'Chains (' + r.chains.length + ')' }), el('span', { text: fmtMult(r.chain_multiplier) })),
          el('div', { class: 'kv' }, el('span', { text: 'Maturity' }), el('span', { text: fmtMult(r.maturity_multiplier) })),
          el('div', { class: 'kv' }, el('span', { text: 'Implied value' }), el('span', null, el('b', { text: fmtUsd(r.implied_value_usd) }))),
          el('div', { class: 'kv' }, el('span', { text: 'Calibrated range' }), el('span', { text: fmtUsd(r.implied_low_usd) + ' – ' + fmtUsd(r.implied_high_usd) })),
          el('p', { class: 'formula mono', text: 'Page recomputation: ' + fmtUsd(check) + (check === r.implied_value_usd ? ' — matches board.json exactly.' : ' — differs from board.json (' + fmtUsd(r.implied_value_usd) + '); trust board.json.') })
        ),
        el('div', null,
          el('h3', { text: 'Farm plan' }),
          el('ol', { class: 'steps' }, steps),
          el('div', { class: 'verdict' + (young ? ' warn' : ''), text: 'Plan cost: about $' + cost.gas + ' of gas over the ' + cost.hold + '-day hold, with $' + cost.capital + ' of capital at work (yours to withdraw at the end).' + (young ? ' Young protocol: the plan starts at half size for the first month.' : ' No token is promised by anyone; this prices the work, not the reward.') })
        )
      )
    );
  }

  function tray() {
    var slugs = Object.keys(state.compare);
    if (slugs.length === 0) return null;
    var rows = slugs.map(function (s) { return DATA.rows.filter(function (r) { return r.slug === s; })[0]; }).filter(Boolean);
    return el('div', { class: 'tray show' },
      el('h3', { text: 'Compare' }),
      el('table', null,
        el('thead', null, el('tr', null, [el('th', { text: '' })].concat(rows.map(function (r) { return el('th', { text: r.name }); })))),
        el('tbody', null, [
          ['Implied', 'implied_value_usd', fmtUsd], ['Range low', 'implied_low_usd', fmtUsd], ['Range high', 'implied_high_usd', fmtUsd],
          ['TVL', 'tvl_usd', fmtUsd], ['Premium', 'category_premium', fmtMult], ['Growth x', 'growth_multiplier', fmtMult], ['Age', 'age_days', fmtAge]
        ].map(function (spec) {
          return el('tr', null, [el('td', { text: spec[0] })].concat(rows.map(function (r) { return el('td', { text: spec[2](r[spec[1]]) }); })));
        }))
      ),
      el('button', { onclick: function () { state.compare = {}; render(); }, text: 'Clear compare' })
    );
  }

  function footer() {
    return el('footer', { class: 'muted small' },
      el('p', { text: 'How to read this board: implied value is a claim about worth if a token launched today at peer prices, never a prediction that one will launch. The model is one function for every row: fitted size curve x category premium x growth x chains x maturity, fitted only on the snapshot above. Ranges are the model\'s own held-out error band. Farm plans are derived from each protocol\'s category, chains, TVL and age; no protocol is special-cased.' }),
      el('p', { text: 'Data: ' + DATA.source + ' · Board: ' + DATA.board_size + ' pre-token protocols · Yardstick: ' + V.examined + ' live protocols · Model ' + DATA.model_version })
    );
  }

  function render() {
    writeHash();
    app.setAttribute('aria-busy', 'false');
    app.innerHTML = '';
    app.appendChild(header());
    app.appendChild(reportCards());
    app.appendChild(controls());
    if (state.tab === 'live') app.appendChild(liveTable());
    else {
      app.appendChild(boardTable());
      var d = drawer();
      if (d) app.appendChild(d);
    }
    var t = tray();
    if (t) app.appendChild(t);
    app.appendChild(footer());
  }

  readHash();
  render();
})();
