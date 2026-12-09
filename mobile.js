/* Phone dashboard: the same compiled workbook model as the full page, on a simpler screen.
   Four views (Results, Charts, Settings, Compare); scenario and year stay in the bar at the top. */
(function () {
  'use strict';
  const S = window.TAIWAN_SPEC, E = TaiwanEngine.create(window.TAIWAN_MODEL);
  const $ = id => document.getElementById(id);
  const D = ref => E.get('Dashboard', ref);
  const txt = v => E.isErr(v) ? '—' : E.toStr(v);
  const minus = s => String(s).replace(/-(?=\d)/g, '−');
  const CUSTOM = S.presets[0];
  const state = Object.assign({ C8: null, C9: null, J123: null }, S.defaults), base = {};
  const ctl = {};          // control cell -> { r, node, kind, ... }
  const groups = [], sums = [];
  let view = 'results', chart = null, chartIdx = 0, toastTimer = 0;

  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function fillSelect(s, opts, value) { s.innerHTML = ''; for (const o of opts) { const op = el('option', '', String(o)); op.value = String(o); s.appendChild(op); } s.value = String(value); }
  function toast(t) { const b = $('toast'); b.textContent = t; b.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { b.hidden = true; }, 2600); }

  // ---- state (same keys and link format as the full dashboard, so links work on both)
  function apply(ref, v) { state[ref] = v; const i = ref.indexOf('!'); if (i < 0) E.set('Dashboard', ref, v); else E.set(ref.slice(0, i), ref.slice(i + 1), v); }
  function setInput(ref, v) { apply(ref, v); render(); }
  function encodeState() { const o = {}; for (const k of Object.keys(base)) if (state[k] !== base[k]) o[k] = state[k]; return Object.keys(o).length ? 's=' + encodeURIComponent(JSON.stringify(o)) : ''; }
  function decodeState() {
    const m = /^#s=(.*)$/.exec(location.hash); if (!m) return;
    try { const o = JSON.parse(decodeURIComponent(m[1])); for (const k of Object.keys(o)) if (k in base && typeof o[k] === typeof base[k]) apply(k, o[k]); } catch (e) { /* ignore a malformed link */ }
  }
  function presetLabel(r) {
    const t = txt(D('E' + r.r));
    if (!t.startsWith('Preset: ')) return null;
    const lab = t.slice(8), hit = r.opts.find(o => String(o) === lab);
    return hit === undefined ? null : hit;
  }
  // Copy the scenario's settings into the switches, then switch to Custom so they can be edited.
  function customise() {
    const picks = {};
    for (const r of S.rows) if (r.t === 'c' && r.r >= 10 && !r.free) { const lab = presetLabel(r); if (lab !== null) picks['C' + r.r] = lab; }
    for (const k of Object.keys(picks)) apply(k, picks[k]);
    apply('C8', CUSTOM); render(); toast('Settings unlocked. They start from the scenario you had.');
  }

  // ---- Results
  // "ELECTRICITY DEMAND (TWh)" -> name "Electricity demand", unit "TWh"
  function nice(label) {
    let t = label.toLowerCase(), unit = '';
    const fix = [[/\btwh\b/g, 'TWh'], [/\bgw\b/g, 'GW'], [/\bmt\b/g, 'Mt'], [/\blng\b/g, 'LNG'], [/\bco2\b/g, 'CO2'], [/\bgdp\b/g, 'GDP'], [/\bre\b/g, 'RE'], [/\bai\b/g, 'AI'], [/us\$ bn/g, 'US$ bn'], [/\bhormuz\b/g, 'Hormuz'], [/\bmiddle-east\b/g, 'Middle-East'], [/\bndc\b/g, 'NDC']];
    for (const [a, b] of fix) t = t.replace(a, b);
    const m = /^(.*) \((TWh|GW|Mt|days|US\$ bn)\)$/.exec(t); if (m) { t = m[1]; unit = m[2]; }
    return { name: t.charAt(0).toUpperCase() + t.slice(1), unit };
  }
  function tone(i, v) {
    // the workbook's traffic-light rules for the security tiles
    const rm = E.get(S.names.rm_target[0], S.names.rm_target[1]);
    if (i === 0) return /SHORT/.test(v) ? 'bad' : /TIGHT/.test(v) ? 'neutral' : 'good';
    if (i === 3) return v < 0.06 ? 'bad' : v < rm ? 'neutral' : 'good';
    if (i === 4) return v > 0.05 ? 'bad' : 'good';
    if (i === 5) return v < 30 ? 'bad' : v < 60 ? 'neutral' : 'good';
    if (i === 9) return v > 0.2 ? 'neutral' : '';
    if (i === 13) return E.get('Engine_TY', 'F307') > E.get('Engine_TY', 'F309') ? 'neutral' : '';
    return '';
  }
  const statusTone = s => /SHORT/.test(s) ? 'bad' : /TIGHT/.test(s) ? 'neutral' : /SECURE/.test(s) ? 'good' : '';
  const word = s => s.charAt(0) + s.slice(1).toLowerCase();
  const SETS = [['Demand and supply', [1, 2, 3, 4, 17]], ['Fuel security', [5, 8, 9, 10, 11]], ['Climate and cost', [6, 7, 12, 13, 14, 15, 16]]];
  function buildResults() {
    const used = new Set([0]); SETS.forEach(g => g[1].forEach(i => used.add(i)));
    S.tiles.forEach((t, i) => { if (!used.has(i)) SETS[SETS.length - 1][1].push(i); });
    const box = $('cards');
    for (const [name, idx] of SETS) {
      box.appendChild(el('h2', '', name)); const g = el('div', 'grid');
      for (const i of idx) { const t = S.tiles[i]; if (!t) continue; const n = nice(t.label), c = el('div', 'card'), v = el('div', 'v'); c.id = 'card-' + i;
        v.append(el('span', 'n'), el('span', 'u', n.unit)); c.append(el('div', 'l', n.name), v, el('div', 's')); g.appendChild(c); }
      box.appendChild(g);
    }
  }
  function renderResults() {
    const y = state.C9, st = D(S.tiles[0].value), rm = D(S.tiles[3].value), uns = D(S.tiles[4].value), target = E.get(S.names.rm_target[0], S.names.rm_target[1]);
    const ok = typeof st === 'string', tn = ok ? tone(0, st) : '', pct = v => minus(E.fmt(v, '0.0%'));
    $('hero').className = 'hero ' + tn;
    $('hero-when').textContent = 'Power supply in ' + y;
    $('hero-word').textContent = ok ? word(st) : '—';
    $('hero-why').textContent = !ok ? '' : tn === 'bad' ? (uns > 0.05 ? E.fmt(uns, '#,##0.0') + ' TWh of demand cannot be met.' : 'The reserve margin at peak, ' + pct(rm) + ', is below 6%.')
      : tn === 'neutral' ? 'The reserve margin at peak, ' + pct(rm) + ', is below the ' + E.fmt(target, '0%') + ' target.'
      : 'Reserve margin at peak ' + pct(rm) + ', above the ' + E.fmt(target, '0%') + ' target. ' + (uns > 0.0005 ? 'Unserved energy ' + E.fmt(uns, '0.00') + ' TWh.' : 'No demand goes unserved.');
    const ref = /^Ref:\s*(.+)$/.exec(txt(D(S.tiles[0].sub)));
    $('hero-ref').textContent = ref ? 'Reference (current policy): ' + word(ref[1]) : '';
    // stress tests that are switched on, from the workbook's status line
    const on = [];
    for (const part of txt(D('G18')).split('•').map(s => s.trim())) {
      const m = /^(NEW HORMUZ CLOSURE|BLOCKADE):\s*(.+)$/.exec(part);
      if (m && m[2] !== 'OFF') on.push((m[1] === 'BLOCKADE' ? 'Blockade' : 'New Hormuz closure') + ': ' + m[2].toLowerCase());
    }
    $('hero-shocks').hidden = !on.length; $('hero-shocks').textContent = 'Stress test. ' + on.join('. ') + '.';
    S.tiles.forEach((t, i) => {
      const c = $('card-' + i); if (!c) return; const v = D(t.value), vn = c.children[1], s = c.children[2];
      vn.firstChild.textContent = E.isErr(v) ? '—' : minus(typeof v === 'number' ? E.fmt(v, t.nf) : v);
      vn.className = 'v ' + (E.isErr(v) ? '' : tone(i, v));
      s.textContent = '';
      for (const part of txt(D(t.sub)).split(/\s{2,}/)) { const p = minus(part.replace(/^Ref:/, 'Reference')); s.appendChild(el(/^Δ/.test(p) ? 'b' : 'span', '', p.replace(/^Δ:\s*/, 'Δ '))); }
    });
    const st8 = encodeState(); $('lnk-full').href = './' + (st8 ? '#' + st8 : '');
    const ck = $('checks'); ck.textContent = 'Running the integrity checks…'; ck.className = 'checks';
    clearTimeout(renderResults.t); renderResults.t = setTimeout(() => { const v = txt(D(S.checks)); ck.textContent = v; ck.className = 'checks ' + (v.startsWith('✔') ? '' : 'fail'); }, 30);
  }

  // ---- Charts (one at a time)
  const DASH = { solid: [], sysDash: [5, 3], dash: [8, 4], sysDot: [2, 2], dashDot: [8, 3, 2, 3], lgDash: [10, 4] };
  const CH = S.charts.slice(0, S.charts.length - 1);      // the last one is the scenario comparison, shown under Compare
  function refParts(ref) { const i = ref.indexOf('!'); return [ref.slice(0, i).replace(/'/g, ''), ref.slice(i + 1)]; }
  function col(ref) { const [sh, rg] = refParts(ref); return E.range(sh, rg).map(r => r[0]).map(v => E.isErr(v) ? null : v); }
  function seriesName(s, i) { if (s.name && s.name.ref) { const [sh, rg] = refParts(s.name.ref.replace(/\$/g, '')); return E.toStr(E.get(sh, rg)); } return s.name || ('Series ' + (i + 1)); }
  function chartData(c) {
    return { labels: col(c.series[0].cat).map(v => E.toStr(v)), datasets: c.series.map((s, i) => { const colr = s.color || '#1B2A41'; return c.kind === 'bar' ?
      { label: seriesName(s, i), data: col(s.val), backgroundColor: colr, borderWidth: 0, stack: c.stacked ? 'a' : undefined } :
      { label: seriesName(s, i), data: col(s.val), borderColor: colr, backgroundColor: colr, borderWidth: Math.max(1.5, s.w), borderDash: DASH[s.dash] || [], pointRadius: 0, pointHoverRadius: 3, tension: 0 }; }) };
  }
  function chartOptions(c) {
    const pc = c.yfmt === '0%', f = v => E.fmt(v, pc ? '0%' : (c.yfmt === 'General' ? '#,##0.0' : c.yfmt));
    return { responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: 'index', intersect: false },
      plugins: { title: { display: false },
        legend: { position: 'bottom', labels: { boxWidth: c.kind === 'bar' ? 10 : 18, boxHeight: c.kind === 'bar' ? 10 : 1, font: { size: 11 }, padding: 8 } },
        tooltip: { callbacks: { label: ctx => ctx.dataset.label + ': ' + (ctx.parsed.y === null ? '—' : f(ctx.parsed.y)) }, filter: it => it.parsed.y !== 0 && it.parsed.y !== null } },
      scales: { x: { stacked: !!c.stacked, grid: { display: false }, ticks: { font: { size: 11 }, maxRotation: 0, autoSkip: true, autoSkipPadding: 10 } },
        y: { stacked: !!c.stacked, grid: { color: '#e6e6e6' }, ticks: { font: { size: 11 }, callback: v => pc ? E.fmt(v, '0%') : E.fmt(v, '#,##0') } } } };
  }
  function buildCharts() {
    const s = $('chart-pick'); CH.forEach((c, i) => { const op = el('option', '', c.title); op.value = String(i); s.appendChild(op); });
    const go = i => { chartIdx = (i + CH.length) % CH.length; renderCharts(); };
    s.addEventListener('change', () => go(Number(s.value)));
    $('ch-prev').addEventListener('click', () => go(chartIdx - 1)); $('ch-next').addEventListener('click', () => go(chartIdx + 1));
  }
  function renderCharts() {
    const c = CH[chartIdx]; $('chart-pick').value = String(chartIdx);
    if (chart && chart.config.type === c.kind) { chart.data = chartData(c); chart.options = chartOptions(c); chart.update(); }
    else { if (chart) chart.destroy(); chart = new Chart($('chart'), { type: c.kind, data: chartData(c), options: chartOptions(c) }); }
  }

  // ---- Settings
  const NAMES = { '①': 'Growth drivers', '②': 'Power supply', '③': 'Your own plants', '④': 'Fuel imports', '⑤': 'Geopolitics and disruptions', '⑥': 'Demand-side measures', '⑦': 'Policy and economics' };
  const gwf = x => typeof x === 'number' ? x.toFixed(2).replace(/0$/, '') : '—';
  function buildSettings() {
    const box = $('groups'); let g = null;
    for (const r of S.rows) {
      const ref = 'C' + r.r;
      if (r.t === 'h') {
        const d = el('details', 'grp'), sm = el('summary'), num = r.label.charAt(0);
        sm.append(el('span', 'num', num), el('span', 'name', NAMES[num] || r.label.slice(2)), el('span', 'lock', 'Set by the scenario'));
        g = { d, body: el('div', 'body'), free: false, buttons: [], dsm: [] }; d.append(sm, g.body); box.appendChild(d); groups.push(g);
      }
      else if (r.r === 8 || r.r === 9) continue;                    // scenario and year live in the top bar
      else if (r.t === 's') { const p = el('p', 'sum'); p.id = 'sum-' + r.r; g.body.appendChild(p); sums.push(r.r); }
      else if (r.t === 'u') {
        g.free = true;
        const yr = 'D' + r.r, row = el('div', 'ctl plant'), lab = el('label', '', r.label), line = el('div', 'line');
        const less = el('button', '', '−'), more = el('button', '', '+'), inp = el('input'), s = el('select');
        lab.htmlFor = 'in-' + ref; less.type = more.type = 'button'; less.setAttribute('aria-label', r.label + ': 0.5 GW less'); more.setAttribute('aria-label', r.label + ': 0.5 GW more');
        inp.type = 'number'; inp.inputMode = 'decimal'; inp.id = 'in-' + ref; inp.min = '0'; inp.max = '100'; inp.step = '0.5'; inp.value = state[ref];
        s.id = 'in-' + yr; s.setAttribute('aria-label', r.label + ': first full year in operation'); fillSelect(s, r.years, state[yr]);
        const setGW = x => { if (!(x >= 0)) x = 0; setInput(ref, Math.round(Math.min(100, x) * 100) / 100); };
        less.addEventListener('click', () => setGW(state[ref] - 0.5)); more.addEventListener('click', () => setGW(state[ref] + 0.5));
        inp.addEventListener('change', () => setGW(Number(inp.value)));
        s.addEventListener('change', () => setInput(yr, Number(s.value)));
        const step = el('div', 'stepper'), from = el('div', 'from'); step.append(less, inp, more); from.append(el('span', 'unit', 'GW from'), s);
        line.append(step, from); row.append(lab, line); g.body.appendChild(row);
        ctl[ref] = { r, node: inp, year: s, row, kind: 'plant' };
      }
      else if (r.t === 'n') {
        const row = el('div', 'ctl'), lab = el('label', '', r.label), inp = el('input');
        lab.htmlFor = 'in-' + ref; inp.type = 'number'; inp.inputMode = 'decimal'; inp.id = 'in-' + ref; inp.step = '0.1'; inp.min = '20'; inp.max = '45'; inp.value = state[ref];
        inp.addEventListener('change', () => { const x = Number(inp.value); if (x > 0) setInput(ref, x); else inp.value = state[ref]; });
        row.append(lab, inp); g.body.appendChild(row); ctl[ref] = { r, node: inp, kind: 'num' };
      }
      else if (r.t === 'c' && r.opts.length === 2 && r.opts.includes('ON') && r.opts.includes('OFF')) {
        const row = el('label', 'ctl sw'), i = el('input');
        i.type = 'checkbox'; i.id = 'in-' + ref; i.setAttribute('role', 'switch'); i.checked = state[ref] === 'ON';
        i.addEventListener('change', () => setInput(ref, i.checked ? 'ON' : 'OFF'));
        row.append(el('span', 't', r.label), i, el('span', 'knob')); g.body.appendChild(row); ctl[ref] = { r, node: i, kind: 'switch' };
        if (r.free) g.free = true;
        if (/^DSM \d+:/.test(r.label)) g.dsm.push(ref);
      }
      else if (r.t === 'c') {
        const row = el('div', 'ctl'), lab = el('label', '', r.label), s = el('select');
        lab.htmlFor = 'in-' + ref; s.id = 'in-' + ref; fillSelect(s, r.opts, state[ref]);
        s.addEventListener('change', () => setInput(ref, r.num ? Number(s.value) : s.value));
        row.append(lab, s); g.body.appendChild(row); ctl[ref] = { r, node: s, kind: 'select' };
      }
    }
    for (const gr of groups) {
      // the 18 demand-side measures: one tap for all of them
      if (gr.dsm.length > 4) {
        const bar = el('div', 'mini');
        for (const v of ['ON', 'OFF']) { const b = el('button', '', v === 'ON' ? 'Turn all 18 on' : 'Turn all 18 off'); b.type = 'button'; b.addEventListener('click', () => { for (const k of gr.dsm) apply(k, v); render(); }); bar.appendChild(b); gr.buttons.push(b); }
        gr.body.insertBefore(bar, gr.body.querySelector('.ctl.sw'));
      }
      // building costs of the user's own plants
      if (gr.body.querySelector('.plant')) {
        const d = el('details', 'costs'); d.appendChild(el('summary', '', 'Building costs (US$ bn per GW)'));
        for (const p of S.custom.plants) {
          const row = el('div', 'cost'), lab = el('label', '', p.label), inp = el('input'), res = el('span', 'res');
          row.id = 'cost-' + p.key; lab.htmlFor = 'costin-' + p.key; res.id = 'costres-' + p.key;
          inp.type = 'number'; inp.inputMode = 'decimal'; inp.id = 'costin-' + p.key; inp.min = '0'; inp.max = '50'; inp.step = '0.05';
          inp.addEventListener('change', () => { const x = Number(inp.value); if (inp.value === '' || !(x >= 0) || x > 50) { inp.value = state[p.cost]; return; } setInput(p.cost, x); });
          row.append(lab, inp, res); d.appendChild(row);
        }
        const tot = el('p'); tot.id = 'cost-total'; const b = el('button', '', 'Reset costs'); b.type = 'button'; b.id = 'btn-costs';
        b.addEventListener('click', () => { for (const p of S.custom.plants) apply(p.cost, base[p.cost]); render(); toast('Costs are back at the model values'); });
        d.append(tot, b, el('p', 'hint', 'The solar, wind and battery costs also apply to what every scenario builds, so changing them moves “Investment since 2025” for the Reference too. The coal cost applies only to a coal plant you add.'));
        gr.body.appendChild(d);
      }
    }
    $('btn-custom').addEventListener('click', customise);
    $('btn-reset').addEventListener('click', () => { for (const k of Object.keys(base)) apply(k, base[k]); render(); toast('Everything is back at the starting values'); });
  }
  function renderSettings() {
    const preset = state.C8 !== CUSTOM, on = state[S.custom.on] === 'ON';
    $('preset-msg').hidden = !preset;
    if (preset) $('preset-text').textContent = 'The scenario “' + state.C8 + '” sets these for you, so they are locked. Your own plants (③) stay open and are added on top.';
    for (const g of groups) { const locked = preset && !g.free; g.d.classList.toggle('locked', locked); for (const b of g.buttons) b.disabled = locked; }
    for (const ref of Object.keys(ctl)) {
      const c = ctl[ref], r = c.r;
      if (c.kind === 'plant') { if (document.activeElement !== c.node) c.node.value = state[ref]; c.year.value = String(state['D' + r.r]); c.row.classList.toggle('off', !on); continue; }
      if (c.kind === 'num') { if (document.activeElement !== c.node) c.node.value = state[ref]; continue; }
      const locked = preset && r.r >= 10 && !r.free; let v = state[ref];
      if (locked) { const lab = presetLabel(r); if (lab !== null) v = lab; }
      if (c.kind === 'switch') c.node.checked = v === 'ON'; else c.node.value = String(v);
      c.node.disabled = locked;
    }
    for (const r of sums) $('sum-' + r).textContent = txt(D('B' + r));
    const y = state.C9, T = r => E.get('Engine_TY', 'F' + r), R = S.custom.rows;
    for (const p of S.custom.plants) {
      const c = state[p.cost], gw = T(p.add), inp = $('costin-' + p.key);
      if (document.activeElement !== inp) inp.value = c;
      $('cost-' + p.key).classList.toggle('chg', c !== base[p.cost]);
      $('costres-' + p.key).textContent = 'US$ ' + E.fmt(c * 1000, '#,##0') + ' per kW. In ' + y + ': ' + gwf(gw) + ' GW, US$ ' + (typeof gw === 'number' ? E.fmt(gw * c, '#,##0.00') : '—') + ' bn.';
    }
    $('cost-total').textContent = 'All your plants in ' + y + ': ' + gwf(T(R.add_total)) + ' GW, US$ ' + E.fmt(T(R.inv_add), '#,##0.00') + ' bn to build.';
  }

  // ---- Compare: every scenario on one measure
  function renderCompare() {
    const C = S.compare, m = state.J123, y = state.C9; $('in-J123').value = m;
    const row = C.rows.find(r => r.label === m), status = C.rows.find(r => r.label === 'Adequacy status');
    const nf = row ? row.nf : /\(%\)$/.test(m) ? '0.0%' : /\(days\)$/.test(m) ? '0' : '#,##0.0';
    const vals = C.metric.row.map(D), max = Math.max(1e-12, ...vals.map(v => typeof v === 'number' ? Math.abs(v) : 0));
    const plants = E.get('Engine_TY', 'F' + S.custom.rows.add_total) > 0;      // the user's own plants are in operation this year
    $('cmp-hint').textContent = 'All scenarios in ' + y + '. Tap one to put it on screen.';
    const list = $('cmp'); list.textContent = '';
    C.head.forEach((h, i) => {
      const name = txt(D(h)), v = vals[i], pick = i >= 2 && S.presets[i - 1] === name ? name : null;
      const li = el('li', i === 0 ? 'ref' : i === 1 ? 'act' : ''), b = el(pick ? 'button' : 'div'), top = el('div', 'row'), n = el('span', 'n');
      n.textContent = i === 0 ? 'Reference (current policy)' : i === 1 ? 'On screen now: ' + (state.C8 === CUSTOM ? 'your own settings' : state.C8) + (plants ? ', with your own plants' : '') : name;
      if (pick && pick === state.C8) n.appendChild(el('span', 'now', 'on screen'));
      top.append(n, el('span', 'val', typeof v === 'number' ? minus(E.fmt(v, nf)) : '—'));
      const track = el('div', 'track'), fill = el('div', 'fill'); fill.style.width = (typeof v === 'number' ? 100 * Math.abs(v) / max : 0) + '%'; track.appendChild(fill);
      b.append(top, track);
      if (status) { const s = txt(D(status.cells[i])), tn = statusTone(s); if (tn) b.appendChild(el('span', 'tag ' + tn, word(s))); }
      if (pick) { b.type = 'button'; b.addEventListener('click', () => { setInput('C8', pick); toast('Now on screen: ' + pick); }); } else b.style.padding = '10px 0';
      li.appendChild(b); list.appendChild(li);
    });
  }

  // ---- frame: top bar, tabs, share
  // The arrows move through the years the workbook offers (2026-2030, then 2032, 2035, ...), not year by year.
  function yearStep(d) {
    const ys = S.years, i = ys.indexOf(state.C9);
    if (i >= 0) return ys[i + d];
    return d > 0 ? ys.find(y => y > state.C9) : ys.slice().reverse().find(y => y < state.C9);
  }
  function render() {
    $('in-C8').value = state.C8; $('in-C9').value = String(state.C9);
    $('yr-prev').disabled = yearStep(-1) === undefined; $('yr-next').disabled = yearStep(1) === undefined;
    ({ results: renderResults, charts: renderCharts, settings: renderSettings, compare: renderCompare })[view]();
  }
  function show(v) {
    view = v;
    for (const b of document.querySelectorAll('.tabs button')) b.setAttribute('aria-selected', String(b.dataset.view === v));
    for (const s of document.querySelectorAll('.view')) s.hidden = s.id !== 'view-' + v;
    window.scrollTo(0, 0); render();
  }
  function buildFrame() {
    fillSelect($('in-C8'), S.presets, state.C8); fillSelect($('in-C9'), S.years, state.C9); fillSelect($('in-J123'), S.compare.metric.opts, state.J123);
    $('in-C8').addEventListener('change', () => setInput('C8', $('in-C8').value));
    $('in-C9').addEventListener('change', () => setInput('C9', Number($('in-C9').value)));
    const stepYear = d => { const y = yearStep(d); if (y !== undefined) setInput('C9', y); };
    $('yr-prev').addEventListener('click', () => stepYear(-1)); $('yr-next').addEventListener('click', () => stepYear(1));
    $('in-J123').addEventListener('change', () => setInput('J123', $('in-J123').value));
    for (const b of document.querySelectorAll('.tabs button')) b.addEventListener('click', () => show(b.dataset.view));
    $('btn-share').addEventListener('click', () => {
      const st = encodeState(), url = location.href.split('#')[0] + (st ? '#' + st : '');
      const addr = () => { location.hash = st; toast('The link to this scenario is in the address bar'); };
      if (navigator.share) navigator.share({ title: document.title, url }).catch(() => {});
      else if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => toast('Link to this scenario copied'), addr);
      else addr();
    });
  }

  state.C8 = E.get('Dashboard', 'C8'); state.C9 = E.get('Dashboard', 'C9'); state.J123 = E.get('Dashboard', 'J123');
  Object.assign(base, state);
  decodeState();
  buildFrame(); buildResults(); buildCharts(); buildSettings();
  $('loading').hidden = true; $('app').hidden = false;
  show('results');
  window.TaiwanDashboard = { engine: E, state, render, setInput, show };
})();
