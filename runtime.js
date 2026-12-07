/* Small spreadsheet runtime: evaluates the compiled workbook formulas lazily, with Excel semantics. */
(function (root) {
  'use strict';
  const K = 1024;
  class XErr { constructor(t) { this.t = t; } toString() { return this.t; } }
  class Rng { constructor(s, r1, c1, r2, c2) { this.s = s; this.r1 = r1; this.c1 = c1; this.r2 = r2; this.c2 = c2; } }
  const BUSY = { busy: 1 }, EMPTY = { empty: 1 };
  const err = t => new XErr(t);

  function toStr(x) {
    if (x === null || x === undefined) return '';
    if (typeof x === 'number') return Number.isInteger(x) ? String(x) : String(parseFloat(x.toPrecision(15)));
    if (typeof x === 'boolean') return x ? 'TRUE' : 'FALSE';
    return String(x);
  }

  function fmtSection(v, sec) {
    // split a format section into literal prefix, numeric pattern, literal suffix
    let pre = '', pat = '', suf = '', i = 0, stage = 0;
    while (i < sec.length) {
      const ch = sec[i];
      if (ch === '"') { const j = sec.indexOf('"', i + 1); const lit = sec.slice(i + 1, j < 0 ? sec.length : j); if (stage === 0) pre += lit; else { stage = 2; suf += lit; } i = (j < 0 ? sec.length : j) + 1; continue; }
      if (ch === '\\') { const lit = sec[i + 1] || ''; if (stage === 0) pre += lit; else { stage = 2; suf += lit; } i += 2; continue; }
      if ('0#,.'.includes(ch) && stage < 2 && !(ch === ',' && stage === 0) && !(ch === '.' && stage === 0 && !/[0#]/.test(sec[i + 1] || ''))) { stage = 1; pat += ch; i++; continue; }
      if (stage === 0) pre += ch; else { stage = 2; suf += ch; }
      i++;
    }
    if (!pat) return pre + suf;
    const pct = (pre + suf).includes('%');
    let x = Math.abs(v) * (pct ? 100 : 1);
    const dot = pat.indexOf('.');
    const dec = dot < 0 ? 0 : pat.length - dot - 1;
    const ip = dot < 0 ? pat : pat.slice(0, dot);
    const minInt = (ip.match(/0/g) || []).length;
    const m = Math.pow(10, dec);
    x = Math.round(x * m + 1e-7) / m;
    let s = x.toFixed(dec), a = s, b = '';
    if (dec) { a = s.slice(0, s.length - dec - 1); b = s.slice(s.length - dec - 1); }
    if (minInt === 0 && a === '0') a = '';
    while (a.length < minInt) a = '0' + a;
    if (ip.includes(',')) a = a.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return pre + a + b + suf;
  }
  function fmtNum(v, fmt) {
    if (typeof v !== 'number') return toStr(v);
    if (!fmt || fmt === 'General') return toStr(v);
    const secs = []; let cur = '', q = false;
    for (let i = 0; i < fmt.length; i++) { const ch = fmt[i]; if (ch === '"') q = !q; if (ch === '\\') { cur += ch + (fmt[i + 1] || ''); i++; continue; } if (ch === ';' && !q) { secs.push(cur); cur = ''; } else cur += ch; }
    secs.push(cur);
    // Excel picks the section from the sign of the unrounded value
    if (v > 0) return fmtSection(v, secs[0]);
    if (v < 0) return secs.length >= 2 ? fmtSection(v, secs[1]) : '-' + fmtSection(v, secs[0]);
    return fmtSection(0, secs.length >= 3 ? secs[2] : secs[0]);
  }

  function create(factory) {
    let meta, F, val = [], fid = [], cst = [];
    function V(s, r, c) {
      const k = r * K + c, a = val[s];
      const v = a[k];
      if (v !== undefined) {
        if (v === BUSY) throw new Error('Circular reference at ' + meta.sheets[s] + ' R' + r + 'C' + c);
        if (v instanceof XErr) throw v;
        return v === EMPTY ? null : v;
      }
      const f = fid[s][k];
      if (f === undefined || f < 0) { const x = cst[s].get(k); return x === undefined ? null : x; }
      a[k] = BUSY; let out;
      try {
        out = F[f](r, c);
        if (out === null || out === undefined) out = 0;
        else if (out instanceof Rng) out = scalar(out);
        else if (Array.isArray(out)) out = out[0][0];
      } catch (e) { if (e instanceof XErr) out = e; else { a[k] = undefined; throw e; } }
      a[k] = out;
      if (out instanceof XErr) throw out;
      return out;
    }
    const R = (s, r1, c1, r2, c2) => new Rng(s, r1, c1, r2, c2);
    function scalar(x) { if (x.r1 === x.r2 && x.c1 === x.c2) return V(x.s, x.r1, x.c1); throw err('#VALUE!'); }
    function arr(x) {
      if (x instanceof Rng) { const o = []; for (let r = x.r1; r <= x.r2; r++) { const row = []; for (let c = x.c1; c <= x.c2; c++) row.push(V(x.s, r, c)); o.push(row); } return o; }
      if (Array.isArray(x)) return x;
      return [[x]];
    }
    const isArr = x => x instanceof Rng || Array.isArray(x);
    function num(x) {
      if (typeof x === 'number') return x;
      if (x === null || x === undefined) return 0;
      if (typeof x === 'boolean') return x ? 1 : 0;
      if (typeof x === 'string') { const t = x.trim(); if (t !== '' && !isNaN(Number(t))) return Number(t); throw err('#VALUE!'); }
      if (x instanceof Rng) return num(scalar(x));
      throw err('#VALUE!');
    }
    function bc(a, b, f) {
      if (!isArr(a) && !isArr(b)) return f(a, b);
      const A = arr(a), B = arr(b), n = Math.max(A.length, B.length), m = Math.max(A[0].length, B[0].length), o = [];
      for (let i = 0; i < n; i++) { const row = []; for (let j = 0; j < m; j++) row.push(f(A[A.length === 1 ? 0 : i][A[0].length === 1 ? 0 : j], B[B.length === 1 ? 0 : i][B[0].length === 1 ? 0 : j])); o.push(row); }
      return o;
    }
    const ADD = (a, b) => (typeof a === 'number' && typeof b === 'number') ? a + b : bc(a, b, (x, y) => num(x) + num(y));
    const SUB = (a, b) => (typeof a === 'number' && typeof b === 'number') ? a - b : bc(a, b, (x, y) => num(x) - num(y));
    const MUL = (a, b) => (typeof a === 'number' && typeof b === 'number') ? a * b : bc(a, b, (x, y) => num(x) * num(y));
    const dv = (x, y) => { x = num(x); y = num(y); if (y === 0) throw err('#DIV/0!'); return x / y; };
    const DIV = (a, b) => bc(a, b, dv);
    const POW = (a, b) => bc(a, b, (x, y) => { const z = Math.pow(num(x), num(y)); if (!isFinite(z) || isNaN(z)) throw err('#NUM!'); return z; });
    const NEG = a => isArr(a) ? arr(a).map(row => row.map(x => -num(x))) : -num(a);
    const CAT = (a, b) => toStr(isArr(a) ? scalarOf(a) : a) + toStr(isArr(b) ? scalarOf(b) : b);
    function scalarOf(a) { return a instanceof Rng ? scalar(a) : a[0][0]; }
    const rank = x => typeof x === 'number' ? 0 : typeof x === 'string' ? 1 : 2;
    function cmp(a, b) {
      if (a === null || a === undefined) a = typeof b === 'string' ? '' : typeof b === 'boolean' ? false : 0;
      if (b === null || b === undefined) b = typeof a === 'string' ? '' : typeof a === 'boolean' ? false : 0;
      const ra = rank(a), rb = rank(b);
      if (ra !== rb) return ra < rb ? -1 : 1;
      if (ra === 1) { a = a.toLowerCase(); b = b.toLowerCase(); }
      return a < b ? -1 : a > b ? 1 : 0;
    }
    const EQ = (a, b) => bc(a, b, (x, y) => cmp(x, y) === 0), NE = (a, b) => bc(a, b, (x, y) => cmp(x, y) !== 0);
    const LT = (a, b) => bc(a, b, (x, y) => cmp(x, y) < 0), GT = (a, b) => bc(a, b, (x, y) => cmp(x, y) > 0);
    const LE = (a, b) => bc(a, b, (x, y) => cmp(x, y) <= 0), GE = (a, b) => bc(a, b, (x, y) => cmp(x, y) >= 0);
    function T(x) {
      if (typeof x === 'boolean') return x;
      if (typeof x === 'number') return x !== 0;
      if (x === null || x === undefined) return false;
      if (isArr(x)) return T(scalarOf(x));
      if (typeof x === 'string') { const u = x.toUpperCase(); if (u === 'TRUE') return true; if (u === 'FALSE') return false; }
      throw err('#VALUE!');
    }
    const IFE = (f, g) => { try { const v = f(); return v instanceof Rng ? scalar(v) : v; } catch (e) { if (e instanceof XErr) return g(); throw e; } };
    const ISNA = f => { try { const v = f(); if (v instanceof Rng) scalar(v); return false; } catch (e) { if (e instanceof XErr) return e.t === '#N/A'; throw e; } };
    const ISERR = f => { try { const v = f(); if (v instanceof Rng) scalar(v); return false; } catch (e) { if (e instanceof XErr) return true; throw e; } };
    const ISNUM = f => { try { let v = f(); if (v instanceof Rng) v = scalar(v); return typeof v === 'number'; } catch (e) { if (e instanceof XErr) return false; throw e; } };
    const CHOOSE = (i, fs) => { const k = Math.trunc(num(i)); if (k < 1 || k > fs.length) throw err('#VALUE!'); return fs[k - 1](); };
    function nums(args) { const o = []; for (const a of args) { if (isArr(a)) { for (const row of arr(a)) for (const x of row) if (typeof x === 'number') o.push(x); } else if (a !== undefined) o.push(num(a)); } return o; }
    const XMIN = (...a) => { const n = nums(a); return n.length ? Math.min.apply(null, n) : 0; };
    const XMAX = (...a) => { const n = nums(a); return n.length ? Math.max.apply(null, n) : 0; };
    const XSUM = (...a) => { let s = 0; for (const x of nums(a)) s += x; return s; };
    function SUMPRODUCT(...a) {
      const A = a.map(arr), n = A[0].length, m = A[0][0].length; let s = 0;
      for (const x of A) if (x.length !== n || x[0].length !== m) throw err('#VALUE!');
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { let p = 1; for (const x of A) { const v = x[i][j]; p *= typeof v === 'number' ? v : 0; } s += p; }
      return s;
    }
    function bools(args) { const o = []; for (const a of args) { if (isArr(a)) { for (const row of arr(a)) for (const x of row) if (typeof x === 'number' || typeof x === 'boolean') o.push(T(x)); } else o.push(T(a)); } return o; }
    const XOR_ = (...a) => bools(a).some(x => x), XAND = (...a) => bools(a).every(x => x);
    const XABS = a => isArr(a) ? arr(a).map(row => row.map(x => Math.abs(num(x)))) : Math.abs(num(a));
    // Excel ROUND: half away from zero, on the value as Excel shows it (15 significant digits)
    const ROUND = (x, n) => { x = num(x); const m = Math.pow(10, n === undefined ? 0 : Math.trunc(num(n))); const y = Math.round(Number((Math.abs(x) * m).toPrecision(15))) / m; return x < 0 ? -y : y; };
    const TEXT = (v, f) => { if (isArr(v)) v = scalarOf(v); return typeof v === 'number' ? fmtNum(v, toStr(f)) : toStr(v); };
    function COUNTIF(r, crit) {
      let n = 0, op = '=', c = crit;
      if (typeof crit === 'string') { const m = crit.match(/^(<=|>=|<>|=|<|>)(.*)$/); if (m) { op = m[1]; c = m[2]; } if (typeof c === 'string' && c.trim() !== '' && !isNaN(Number(c))) c = Number(c); }
      for (const row of arr(r)) for (const x of row) {
        if (x === null || x === undefined) continue;
        if (typeof x !== typeof c) { if (op === '<>') n++; continue; }
        const d = cmp(x, c);
        if ((op === '=' && d === 0) || (op === '<>' && d !== 0) || (op === '<' && d < 0) || (op === '>' && d > 0) || (op === '<=' && d <= 0) || (op === '>=' && d >= 0)) n++;
      }
      return n;
    }
    function RANK(x, r, order) { x = num(x); const asc = order !== undefined && num(order) !== 0; let k = 1, found = false; for (const row of arr(r)) for (const y of row) if (typeof y === 'number') { if (y === x) found = true; if (asc ? y < x : y > x) k++; } if (!found) throw err('#N/A'); return k; }
    const COUNTA = (...a) => { let n = 0; for (const x of a) { if (isArr(x)) { for (const row of arr(x)) for (const y of row) if (y !== null && y !== undefined) n++; } else if (x !== null && x !== undefined) n++; } return n; };
    function INDEX(a, i, j) {
      if (!(a instanceof Rng)) { const A = arr(a); return A[Math.trunc(num(i)) - 1][j === undefined ? 0 : Math.trunc(num(j)) - 1]; }
      const rows = a.r2 - a.r1 + 1, cols = a.c2 - a.c1 + 1;
      let ri = i === undefined ? 0 : Math.trunc(num(i)), ci = j === undefined ? undefined : Math.trunc(num(j));
      if (ci === undefined) { if (rows === 1 && cols > 1) { ci = ri; ri = 1; } else ci = cols === 1 ? 1 : 0; }
      if (ri < 0 || ci < 0 || ri > rows || ci > cols) throw err('#REF!');
      if (ri === 0 && ci === 0) return a;
      if (ri === 0) return rows === 1 ? V(a.s, a.r1, a.c1 + ci - 1) : new Rng(a.s, a.r1, a.c1 + ci - 1, a.r2, a.c1 + ci - 1);
      if (ci === 0) return cols === 1 ? V(a.s, a.r1 + ri - 1, a.c1) : new Rng(a.s, a.r1 + ri - 1, a.c1, a.r1 + ri - 1, a.c2);
      return V(a.s, a.r1 + ri - 1, a.c1 + ci - 1);
    }
    function MATCH(v, a, t) {
      if (isArr(v)) v = scalarOf(v);
      const A = arr(a), flat = A.length === 1 ? A[0] : A.map(row => row[0]);
      const mode = t === undefined ? 1 : num(t);
      if (v === null || v === undefined) v = 0;
      const tv = rank(v);
      if (mode === 0) {
        const key = tv === 1 ? v.toLowerCase() : v;
        for (let i = 0; i < flat.length; i++) { const x = flat[i]; if (x === null || x === undefined || rank(x) !== tv) continue; if ((tv === 1 ? x.toLowerCase() : x) === key) return i + 1; }
        throw err('#N/A');
      }
      let best = -1;
      for (let i = 0; i < flat.length; i++) { const x = flat[i]; if (x === null || x === undefined || rank(x) !== tv) continue; const d = cmp(x, v); if (mode > 0 ? d <= 0 : d >= 0) best = i; else break; }
      if (best < 0) throw err('#N/A');
      return best + 1;
    }
    const m = factory({ V, R, T, ERR: t => { throw err(t); }, NEG, ADD, SUB, MUL, DIV, POW, CAT, EQ, NE, LT, GT, LE, GE, IFE, ISNA, ISNUM, ISERR, CHOOSE, XMIN, XMAX, XSUM, SUMPRODUCT, XOR_, XAND, XABS, TEXT, COUNTIF, RANK, COUNTA, INDEX, MATCH, ROUND });
    meta = m.meta; F = m.F;
    const sidx = {}; meta.sheets.forEach((n, i) => { sidx[n] = i; });
    meta.sheets.forEach((n, s) => {
      const size = meta.size[s] || K;
      const f = new Int32Array(size).fill(-1), runs = meta.runs[s];
      for (let i = 0; i < runs.length; i += 4) for (let c = runs[i + 1]; c <= runs[i + 2]; c++) f[runs[i] * K + c] = runs[i + 3];
      fid.push(f);
      const mp = new Map(), cs = meta.consts[s];
      for (let i = 0; i < cs.length; i += 2) mp.set(cs[i], cs[i + 1]);
      cst.push(mp);
      val.push(new Array(size).fill(undefined));
    });
    function colNum(a) { let n = 0; for (const ch of a) n = n * 26 + ch.charCodeAt(0) - 64; return n; }
    function a1(ref) { const mm = /^([A-Z]+)(\d+)$/.exec(ref); return [parseInt(mm[2], 10), colNum(mm[1])]; }
    return {
      sheets: meta.sheets,
      reset() { for (const a of val) a.fill(undefined); },
      set(sheet, ref, v) { const [r, c] = a1(ref); cst[sidx[sheet]].set(r * K + c, v); this.reset(); },
      rc(sheet, r, c) { try { return V(sidx[sheet], r, c); } catch (e) { if (e instanceof XErr) return e; throw e; } },
      get(sheet, ref) { const [r, c] = a1(ref); return this.rc(sheet, r, c); },
      range(sheet, ref) { const [p, q] = ref.split(':'); const [r1, c1] = a1(p), [r2, c2] = a1(q || p); const o = []; for (let r = r1; r <= r2; r++) { const row = []; for (let c = c1; c <= c2; c++) row.push(this.rc(sheet, r, c)); o.push(row); } return o; },
      isErr: x => x instanceof XErr, fmt: fmtNum, toStr
    };
  }
  root.TaiwanEngine = { create, fmtNum, toStr, XErr };
})(typeof window !== 'undefined' ? window : globalThis);
