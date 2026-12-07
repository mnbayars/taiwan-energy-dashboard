/* Web dashboard: reads the compiled workbook model and mirrors the Excel Dashboard tab. */
(function () {
  'use strict';
  const S = window.TAIWAN_SPEC, E = TaiwanEngine.create(window.TAIWAN_MODEL);
  const $ = id => document.getElementById(id);
  const D = ref => E.get('Dashboard', ref);
  const txt = v => E.isErr(v) ? '—' : E.toStr(v);
  const CUSTOM = S.presets[0];
  const state = Object.assign({ C8: null, C9: null, J123: null }, S.defaults);
  const base = {};
  const sel = {};          // control cell -> select element
  let charts = [], metricChart = null;

  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function fillSelect(s, opts, value) { s.innerHTML = ''; for (const o of opts) { const op = el('option', '', String(o)); op.value = String(o); s.appendChild(op); } s.value = String(value); }

  function buildControls() {
    const box = $('controls');
    const addCtl = (ref, label, opts, numeric) => {
      const row = el('div', 'ctl'); const lab = el('label', '', label); lab.htmlFor = 'in-' + ref;
      const s = el('select'); s.id = 'in-' + ref; fillSelect(s, opts, state[ref]);
      s.addEventListener('change', () => { setInput(ref, numeric ? Number(s.value) : s.value); });
      const note = el('div', 'note'); note.id = 'note-' + ref;
      row.append(lab, s, note); box.appendChild(row); sel[ref] = s;
    };
    // one of the user's own plants: GW to add and the first full year in operation
    const addPlant = r => {
      const gw = 'C' + r.r, yr = 'D' + r.r;
      const row = el('div', 'ctl u'); row.id = 'row-' + r.r; const lab = el('label', '', r.label); lab.htmlFor = 'in-' + gw;
      const inp = el('input'); inp.type = 'number'; inp.id = 'in-' + gw; inp.min = '0'; inp.max = '100'; inp.step = '0.1'; inp.value = state[gw]; inp.title = 'GW to add (0 = none)';
      inp.addEventListener('change', () => { let x = Number(inp.value); if (!(x >= 0)) x = 0; if (x > 100) x = 100; inp.value = x; setInput(gw, x); });
      const s = el('select'); s.id = 'in-' + yr; s.title = 'First full year in operation'; s.setAttribute('aria-label', r.label + ': first full year in operation'); fillSelect(s, r.years, state[yr]);
      s.addEventListener('change', () => setInput(yr, Number(s.value)));
      const pair = el('div', 'pair'); pair.append(inp, s);
      const note = el('div', 'note'); note.id = 'note-' + gw;
      row.append(lab, pair, note); box.appendChild(row); sel[gw] = inp; sel[yr] = s;
    };
    for (const r of S.rows) {
      const ref = 'C' + r.r;
      if (r.t === 'h') {
        box.appendChild(el('div', 'sec', r.label));
        if (r.cols) { const row = el('div', 'ctl cap'), pair = el('div', 'pair'); pair.append(el('span', '', r.cols[0]), el('span', '', r.cols[1])); row.append(el('span'), pair); box.appendChild(row); }
      }
      else if (r.t === 'u') addPlant(r);
      else if (r.t === 's') { const d = el('div', 'sum'); d.id = 'sum-' + r.r; box.appendChild(d); }
      else if (r.t === 'c') addCtl(ref, r.label, r.opts, r.num);
      else if (r.t === 'n') {
        const row = el('div', 'ctl'); const lab = el('label', '', r.label); const inp = el('input'); inp.type = 'number'; inp.step = '0.1'; inp.min = '20'; inp.max = '45'; inp.value = state[ref];
        inp.addEventListener('change', () => { const x = Number(inp.value); if (x > 0) setInput(ref, x); });
        row.append(lab, inp); box.appendChild(row); sel[ref] = inp;
      }
    }
    fillSelect($('metric'), S.compare.metric.opts, state.J123);
    $('metric').addEventListener('change', () => setInput('J123', $('metric').value));
    $('chk-notes').addEventListener('change', e => $('panel').classList.toggle('show-notes', e.target.checked));
    $('btn-reset').addEventListener('click', () => { for (const k of Object.keys(base)) apply(k, base[k]); refresh(); });
    $('btn-custom').addEventListener('click', customise);
    $('btn-link').addEventListener('click', () => {
      const url = location.href.split('#')[0] + '#' + encodeState();
      (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => { $('btn-link').textContent = 'Link copied'; }, () => { location.hash = encodeState(); $('btn-link').textContent = 'Link is in the address bar'; });
      setTimeout(() => { $('btn-link').textContent = 'Copy link to this scenario'; }, 2500);
    });
  }

  function apply(ref, v) { state[ref] = v; const i = ref.indexOf('!'); if (i < 0) E.set('Dashboard', ref, v); else E.set(ref.slice(0, i), ref.slice(i + 1), v); }
  function setInput(ref, v) { apply(ref, v); refresh(); }

  // Copy the preset's settings into the switches, then switch to Custom so they can be edited.
  function customise() {
    const picks = {};
    for (const r of S.rows) if (r.t === 'c' && r.r >= 10 && !r.free) { const lab = presetLabel(r); if (lab !== null) picks['C' + r.r] = lab; }
    for (const k of Object.keys(picks)) apply(k, picks[k]);
    apply('C8', CUSTOM); refresh();
  }
  function presetLabel(r) {
    const t = txt(D('E' + r.r));
    if (!t.startsWith('Preset: ')) return null;
    const lab = t.slice(8); const hit = r.opts.find(o => String(o) === lab);
    return hit === undefined ? null : hit;
  }

  function encodeState() { const o = {}; for (const k of Object.keys(base)) if (state[k] !== base[k]) o[k] = state[k]; return 's=' + encodeURIComponent(JSON.stringify(o)); }
  function decodeState() {
    const m = /^#s=(.*)$/.exec(location.hash); if (!m) return;
    try { const o = JSON.parse(decodeURIComponent(m[1])); for (const k of Object.keys(o)) if (k in base && typeof o[k] === typeof base[k]) apply(k, o[k]); } catch (e) { /* ignore a malformed link */ }
  }

  const DASH = { solid: [], sysDash: [5, 3], dash: [8, 4], sysDot: [2, 2], dashDot: [8, 3, 2, 3], lgDash: [10, 4] };
  function refParts(ref) { const i = ref.indexOf('!'); return [ref.slice(0, i).replace(/'/g, ''), ref.slice(i + 1)]; }
  function col(ref) { const [sh, rg] = refParts(ref); return E.range(sh, rg).map(r => r[0]).map(v => E.isErr(v) ? null : v); }
  function chartData(c) {
    return { labels: col(c.series[0].cat).map(v => E.toStr(v)), datasets: c.series.map((s, i) => { const colr = s.color || '#1B2A41'; return c.kind === 'bar' ?
      { label: seriesName(s, i), data: col(s.val), backgroundColor: colr, borderWidth: 0, stack: c.stacked ? 'a' : undefined } :
      { label: seriesName(s, i), data: col(s.val), borderColor: colr, backgroundColor: colr, borderWidth: Math.max(1.5, s.w), borderDash: DASH[s.dash] || [], pointRadius: 0, pointHoverRadius: 3, tension: 0 }; }) };
  }
  function seriesName(s, i) { if (s.name && s.name.ref) { const [sh, rg] = refParts(s.name.ref.replace(/\$/g, '')); return E.toStr(E.get(sh, rg)); } return s.name || ('Series ' + (i + 1)); }
  function chartOptions(c) {
    const f = v => E.fmt(v, c.yfmt === '0%' ? '0%' : (c.yfmt === 'General' ? '#,##0.0' : c.yfmt));
    return { responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: 'index', intersect: false },
      plugins: { title: { display: true, text: c.title, color: '#111', font: { size: 14, weight: 'bold', family: 'Arial' }, padding: { bottom: 6 } },
        legend: { position: 'bottom', labels: { boxWidth: c.kind === 'bar' ? 10 : 22, boxHeight: c.kind === 'bar' ? 10 : 1, font: { size: 10.5, family: 'Arial' }, padding: 8 } },
        tooltip: { callbacks: { label: ctx => ctx.dataset.label + ': ' + (ctx.parsed.y === null ? '—' : f(ctx.parsed.y)) }, filter: it => it.parsed.y !== 0 && it.parsed.y !== null } },
      scales: { x: { stacked: !!c.stacked, grid: { display: false }, ticks: { font: { size: 10.5, family: 'Arial' }, maxRotation: 45, autoSkip: true } },
        y: { stacked: !!c.stacked, title: { display: !!c.ytitle, text: c.ytitle, font: { size: 11, weight: 'bold', family: 'Arial' } }, grid: { color: '#e6e6e6' }, ticks: { font: { size: 10.5, family: 'Arial' }, callback: v => c.yfmt === '0%' ? E.fmt(v, '0%') : E.fmt(v, '#,##0') } } } };
  }
  function buildCharts() {
    const box = $('charts'); const list = S.charts.slice(0, S.charts.length - 1);
    for (const c of list) { const card = el('div', 'chart-card'); const cv = el('canvas'); card.appendChild(cv); box.appendChild(card); charts.push([c, new Chart(cv, { type: c.kind, data: chartData(c), options: chartOptions(c) })]); }
    const mc = S.charts[S.charts.length - 1];
    metricChart = new Chart($('metric-chart'), { type: 'bar', data: metricData(), options: Object.assign(chartOptions(Object.assign({}, mc, { title: '' })), {}) });
    metricChart.options.plugins.legend.display = false; metricChart.options.plugins.title.display = true; metricChart.options.scales.x.ticks.maxRotation = 0; metricChart.options.scales.x.ticks.autoSkip = false; metricChart.options.scales.x.ticks.font = { size: 9.5, family: 'Arial' };
  }
  function metricData() {
    const C = S.compare;
    return { labels: C.head.map(h => wrap(txt(D(h)), 20)), datasets: [{ label: state.J123, data: C.metric.row.map(h => { const v = D(h); return typeof v === 'number' ? v : null; }), backgroundColor: C.head.map((h, i) => i === 1 ? '#D62612' : i === 0 ? '#7F8C8D' : '#2E86C1') }] };
  }

  function wrap(t, n) { const out = []; let cur = ''; for (const w of t.split(' ')) { if (cur && (cur + ' ' + w).length > n) { out.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w; } if (cur) out.push(cur); return out; }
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
  function buildTiles() { const box = $('tiles'); S.tiles.forEach((t, i) => { const d = el('div', 'tile'); d.append(el('div', 'l', t.label), el('div', 'v'), el('div', 's')); d.id = 'tile-' + i; box.appendChild(d); }); }

  function refresh() {
    const preset = state.C8 !== CUSTOM;
    $('kpi-head').textContent = txt(D('G5')).replace(' (big number)', '').replace(' (small print)', '');
    S.tiles.forEach((t, i) => {
      const d = $('tile-' + i), v = D(t.value);
      d.children[1].textContent = E.isErr(v) ? '—' : (typeof v === 'number' ? E.fmt(v, t.nf) : v);
      d.children[1].className = 'v ' + (E.isErr(v) ? '' : tone(i, v));
      d.children[2].textContent = txt(D(t.sub));
    });
    const b = $('banner'); b.textContent = txt(D('G18')); b.className = 'band ' + (E.get('Engine_TY', 'F349') === 3 ? 'alert' : 'green');
    for (const r of S.rows) {
      const ref = 'C' + r.r;
      if (r.t === 's') $('sum-' + r.r).textContent = txt(D('B' + r.r));
      else if (r.t === 'c') {
        const s = sel[ref], locked = preset && r.r >= 10 && !r.free;
        if (locked) { const lab = presetLabel(r); s.value = String(lab === null ? state[ref] : lab); } else s.value = String(state[ref]);
        s.disabled = locked;
        const n = $('note-' + ref); if (n) n.textContent = r.r >= 10 ? txt(D('E' + r.r)) : '';
      }
      else if (r.t === 'u') {
        sel[ref].value = state[ref]; sel['D' + r.r].value = String(state['D' + r.r]);
        $('row-' + r.r).classList.toggle('off', state[S.custom.on] !== 'ON');
        $('note-' + ref).textContent = txt(D('E' + r.r));
      }
    }
    $('preset-msg').hidden = !preset; $('btn-custom').hidden = !preset;
    if (preset) $('preset-msg').textContent = 'Preset “' + state.C8 + '” is active, so the switches below show its settings and are locked. Choose “Edit these settings” to change them. Group ③, your own plants, stays open and is added on top.';
    for (const [c, ch] of charts) { ch.data = chartData(c); ch.options.plugins.title.text = c.title; ch.update(); }
    const C = S.compare; $('cmp-head').textContent = txt(D(C.title));
    let h = '<tr><th>Metric</th>' + C.head.map((x, i) => '<th' + (i === 1 ? ' class="act"' : '') + '>' + esc(txt(D(x))) + '</th>').join('') + '</tr>';
    for (const row of C.rows) h += '<tr><td>' + esc(row.label) + '</td>' + row.cells.map((x, i) => { const v = D(x); const s = E.isErr(v) ? '—' : typeof v === 'number' ? E.fmt(v, row.nf) : v; const cls = (i === 1 ? 'act ' : '') + (typeof v === 'string' ? (/SHORT/.test(v) ? 'bad' : /TIGHT/.test(v) ? 'neutral' : /SECURE/.test(v) ? 'good' : '') : ''); return '<td class="' + cls + '">' + esc(s) + '</td>'; }).join('') + '</tr>';
    $('cmp').innerHTML = h;
    metricChart.data = metricData(); metricChart.options.plugins.title.text = state.J123 + ' — every preset in ' + state.C9; metricChart.update();
    $('snap').innerHTML = S.snapshot.map(x => { const v = D(x.value); return '<tr><td>' + esc(txt(D(x.label))) + '</td><td>' + esc(typeof v === 'number' ? E.fmt(v, x.nf) : txt(v)) + '</td></tr>'; }).join('');
    segments(); costs();
    const ck = $('checks'); ck.textContent = 'Running the integrity checks…'; ck.className = 'checks';
    clearTimeout(refresh.t); refresh.t = setTimeout(() => { const v = txt(D(S.checks)); ck.textContent = v; ck.className = 'checks ' + (v.startsWith('✔') ? 'ok' : 'fail'); }, 30);
  }
  const SEG = [['Residential', 'Population × income × cooling', 53.747122, 93, 133], ['Services (excl. ICT)', 'GDP × cooling', 45.560883, 94, 134], ['ICT & existing data centres', 'GDP', 4.356676, 95, 135], ['New AI data centres', 'AI load path (GW) × utilisation', 0, 96, 136], ['Semiconductors (fabs & OSAT)', 'Semiconductor path (TWh)', 48, 97, 137], ['Other electronics & electrical', 'GDP', 21.649145, 98, 138], ['Traditional industry', 'Traditional-industry index', 87.727434, 99, 139], ['Rail & other transport', 'Trend', 1.559644, 100, 100], ['Road EVs', 'EV path', 0.480226, 101, 101], ['Agriculture', 'Constant', 3.335971, 102, 102], ['Energy-sector own use', 'Share of end use', 16.642418, 104, 141]];
  function segments() {
    // same cells as section C of the workbook's Model_Logic tab (Engine_TY: E = Reference, F = Active, at the target year)
    const y = state.C9, T = (c, r) => E.get('Engine_TY', c + r), f = v => typeof v === 'number' ? v.toFixed(1) : '—';
    const tot = T('F', 142); let h = '<tr><th>Segment</th><th>Driver</th><th>2025 (TWh)</th><th>Reference ' + y + ' (TWh)</th><th>Active ' + y + ', before demand-side measures (TWh)</th><th>Active ' + y + ', after (TWh)</th><th>Share of Active</th></tr>', s = [0, 0, 0, 0];
    for (const [n, d, b, r1, r2] of SEG) { const v = [b, T('E', r1), T('F', r1), T('F', r2)]; v.forEach((x, i) => s[i] += x); h += '<tr><td>' + esc(n) + '</td><td>' + esc(d) + '</td>' + v.map(x => '<td>' + f(x) + '</td>').join('') + '<td>' + (100 * v[3] / tot).toFixed(1) + '%</td></tr>';
      // TSMC: 2025 from its Sustainability Report (2,980 GWh renewable in Taiwan fabs = 11.5% of their electricity); later years keep its 2025 share of the segment
      if (r1 === 97) { const k = 2.98 / 0.115 / 48, t = v.map((x, i) => i ? x * k : 2.98 / 0.115); h += '<tr class="sub"><td>of which TSMC, Taiwan fabs (estimate)</td><td>2025 share of the segment (' + (100 * k).toFixed(0) + '%) held constant</td>' + t.map(x => '<td>' + f(x) + '</td>').join('') + '<td>' + (100 * t[3] / tot).toFixed(1) + '%</td></tr>'; }
    }
    h += '<tr class="tot"><td>Total electricity consumption</td><td>Sum of the segments</td>' + s.map(x => '<td>' + f(x) + '</td>').join('') + '<td>' + (100 * s[3] / tot).toFixed(1) + '%</td></tr>';
    $('seg').innerHTML = h; $('seg-title').textContent = 'C. Demand segments — live values for ' + y;
  }
  // Section D: unit investment costs of the custom plants (editable) and what the additions cost in the target year
  const gwf = x => typeof x === 'number' ? x.toFixed(2).replace(/0$/, '') : '—';
  const P = (sheetRef) => { const i = sheetRef.indexOf('!'); return E.get(sheetRef.slice(0, i), sheetRef.slice(i + 1)); };
  function buildCosts() {
    const t = $('cost'); let h = '<tr><th>Plant type</th><th>Unit investment cost (US$ bn per GW)</th><th>Same cost in US$ per kW</th><th>Model default (US$ bn per GW)</th><th>Basis</th><th>Capacity factor</th><th>Counted at peak</th><th id="cost-h-gw"></th><th id="cost-h-inv"></th></tr>';
    for (const p of S.custom.plants) { const m = /\((.+)\)/.exec(p.tech);
      h += '<tr id="cost-row-' + p.key + '"><td>' + esc(p.label) + (m ? '<small>' + esc(m[1]) + '</small>' : '') + '</td><td><input type="number" min="0" max="50" step="0.05" id="cost-' + p.key + '" aria-label="' + esc(p.label) + ': unit investment cost, US$ bn per GW"></td><td></td><td>' + E.fmt(base[p.cost], '0.00') + '</td><td class="basis">' + esc(p.basis) + '</td><td></td><td></td><td></td><td></td></tr>'; }
    h += '<tr class="tot" id="cost-row-total"><td>All custom additions</td><td></td><td></td><td></td><td class="basis"></td><td></td><td></td><td></td><td></td></tr>';
    t.innerHTML = h;
    for (const p of S.custom.plants) { const inp = $('cost-' + p.key);
      inp.addEventListener('change', () => { const x = Number(inp.value); if (inp.value === '' || !(x >= 0) || x > 50) { inp.value = state[p.cost]; return; } setInput(p.cost, x); }); }
    $('btn-costs').addEventListener('click', () => { for (const p of S.custom.plants) apply(p.cost, base[p.cost]); refresh(); });
  }
  function costs() {
    const y = state.C9, T = r => E.get('Engine_TY', 'F' + r), R = S.custom.rows, pct = v => typeof v === 'number' ? E.fmt(v, '0.0%') : '—';
    $('cost-h-gw').textContent = 'Your addition in operation in ' + y + ' (GW)'; $('cost-h-inv').textContent = 'Investment in ' + y + ' (US$ bn)';
    let changed = 0;
    for (const p of S.custom.plants) {
      const td = $('cost-row-' + p.key).children, c = state[p.cost], gw = T(p.add), inp = $('cost-' + p.key);
      if (document.activeElement !== inp || Number(inp.value) !== c) inp.value = c;
      const diff = c !== base[p.cost]; if (diff) changed++; td[1].className = diff ? 'chg' : '';
      td[2].textContent = E.fmt(c * 1000, '#,##0');
      td[5].textContent = p.cf ? pct(P(p.cf)) : '—'; td[6].textContent = pct(P(p.df));
      td[7].textContent = gwf(gw); td[8].textContent = typeof gw === 'number' ? E.fmt(gw * c, '#,##0.00') : '—';
    }
    const tt = $('cost-row-total').children; tt[7].textContent = gwf(T(R.add_total)); tt[8].textContent = E.fmt(T(R.inv_add), '#,##0.00');
    $('cost-msg').textContent = changed ? changed + (changed === 1 ? ' cost differs' : ' costs differ') + ' from the model default.' : 'All five costs are at the model defaults.';
    const on = state[S.custom.on] === 'ON', tot = T(R.add_total);
    $('cost-sum').textContent = !on ? 'Custom additions are switched off in group ③, so no plant is added.' : tot === 0 ? 'No custom plant is in operation in ' + y + '. Enter GW in group ③ of the control panel to see its investment here.'
      : 'In ' + y + ' your additions can produce up to ' + E.fmt(T(R.add_twh), '#,##0.0') + ' TWh a year, add ' + E.fmt(T(R.add_firm), '0.0') + ' GW of firm capacity at the peak and cost US$ ' + E.fmt(T(R.inv_add), '#,##0.0') + ' bn to build. This is already inside the “Investment since 2025” tile.';
    $('costs').textContent = 'D. Cost assumptions — custom capacity additions, live values for ' + y;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  state.C8 = E.get('Dashboard', 'C8'); state.C9 = E.get('Dashboard', 'C9'); state.J123 = E.get('Dashboard', 'J123');
  Object.assign(base, state);
  // the preset and target-year selectors sit in rows 8 and 9 of the control list
  for (const r of S.rows) { if (r.r === 8) r.opts = S.presets; if (r.r === 9) { r.opts = S.years; r.num = true; } }
  decodeState();
  buildControls(); buildTiles(); buildCharts(); buildCosts(); refresh();
  $('loading').hidden = true; $('app').hidden = false;
  for (const [, ch] of charts) ch.resize(); metricChart.resize();
  window.TaiwanDashboard = { engine: E, state, refresh, setInput };
})();
