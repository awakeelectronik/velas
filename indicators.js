// Indicadores con la misma semántica de Pine Script (TradingView).
// Entradas: arreglos de números. Salidas: Float64Array, NaN donde aún no hay valor.
// Carga en el navegador (global `Ind`) y en node/bun (module.exports) para las pruebas.
(function (root) {
  'use strict';

  const nan = (n) => new Float64Array(n).fill(NaN);

  // ta.sma: NaN si la ventana tiene algún NaN.
  function sma(src, len) {
    const n = src.length, out = nan(n);
    for (let i = len - 1; i < n; i++) {
      let s = 0;
      for (let j = i - len + 1; j <= i; j++) s += src[j];
      out[i] = s / len;
    }
    return out;
  }

  // Media exponencial con alfa dado, sembrada con la SMA de los primeros `len`
  // valores válidos (así arrancan ta.ema y ta.rma).
  function expAvg(src, len, alpha) {
    const n = src.length, out = nan(n);
    let prev = NaN, sum = 0, cnt = 0;
    for (let i = 0; i < n; i++) {
      const v = src[i];
      if (v !== v) continue;
      if (prev !== prev) {
        sum += v;
        if (++cnt === len) { prev = sum / len; out[i] = prev; }
      } else {
        prev = alpha * v + (1 - alpha) * prev;
        out[i] = prev;
      }
    }
    return out;
  }
  const ema = (src, len) => expAvg(src, len, 2 / (len + 1));
  const rma = (src, len) => expAvg(src, len, 1 / len); // suavizado de Wilder

  // ta.stdev: desviación poblacional (divide por N).
  function stdev(src, len) {
    const n = src.length, out = nan(n);
    for (let i = len - 1; i < n; i++) {
      let s = 0;
      for (let j = i - len + 1; j <= i; j++) s += src[j];
      const m = s / len;
      let q = 0;
      for (let j = i - len + 1; j <= i; j++) { const d = src[j] - m; q += d * d; }
      out[i] = Math.sqrt(q / len);
    }
    return out;
  }

  function highest(src, len) {
    const n = src.length, out = nan(n);
    for (let i = len - 1; i < n; i++) {
      let m = -Infinity;
      for (let j = i - len + 1; j <= i; j++) if (src[j] > m) m = src[j];
      out[i] = m;
    }
    return out;
  }

  function lowest(src, len) {
    const n = src.length, out = nan(n);
    for (let i = len - 1; i < n; i++) {
      let m = Infinity;
      for (let j = i - len + 1; j <= i; j++) if (src[j] < m) m = src[j];
      out[i] = m;
    }
    return out;
  }

  // ta.linreg(src, len, 0): valor de la recta de mínimos cuadrados en la barra actual.
  function linreg(src, len) {
    const n = src.length, out = nan(n);
    const sx = (len * (len - 1)) / 2;
    const sxx = ((len - 1) * len * (2 * len - 1)) / 6;
    const den = len * sxx - sx * sx;
    for (let i = len - 1; i < n; i++) {
      let sy = 0, sxy = 0;
      for (let k = 0; k < len; k++) {
        const y = src[i - len + 1 + k];
        sy += y; sxy += k * y;
      }
      if (len === 1) { out[i] = sy; continue; }
      const slope = (len * sxy - sx * sy) / den;
      out[i] = (sy - slope * sx) / len + slope * (len - 1);
    }
    return out;
  }

  // ta.tr: NaN en la primera barra (no hay cierre previo).
  function trueRange(h, l, c) {
    const n = h.length, out = nan(n);
    for (let i = 1; i < n; i++) {
      out[i] = Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1]));
    }
    return out;
  }

  // Squeeze Momentum Indicator [LazyBear].
  // state: 1 = compresión (BB dentro de KC), 0 = liberado, -1 = sin compresión, -2 = sin dato.
  // `lazyBear: true` reproduce el script publicado, que calcula las bandas de Bollinger
  // con el multiplicador de Keltner (`dev = multKC * stdev`). Es lo que se ve en TradingView.
  function squeeze(h, l, c, opt) {
    const o = Object.assign({ bbLen: 20, bbMult: 2, kcLen: 20, kcMult: 1.5, useTR: true, lazyBear: true }, opt);
    const n = c.length;
    const basis = sma(c, o.bbLen);
    const sd = stdev(c, o.bbLen);
    const bbK = o.lazyBear ? o.kcMult : o.bbMult;

    const ma = sma(c, o.kcLen);
    let range;
    if (o.useTR) range = trueRange(h, l, c);
    else { range = new Float64Array(n); for (let i = 0; i < n; i++) range[i] = h[i] - l[i]; }
    const rangeMa = sma(range, o.kcLen);

    const hh = highest(h, o.kcLen), ll = lowest(l, o.kcLen);
    const delta = nan(n);
    for (let i = 0; i < n; i++) delta[i] = c[i] - ((hh[i] + ll[i]) / 2 + ma[i]) / 2;
    // linreg sobre una ventana con NaN da NaN: la suma los arrastra.
    const val = linreg(delta, o.kcLen);

    const state = new Int8Array(n).fill(-2);
    for (let i = 0; i < n; i++) {
      const dev = bbK * sd[i], kc = rangeMa[i] * o.kcMult;
      const upBB = basis[i] + dev, loBB = basis[i] - dev;
      const upKC = ma[i] + kc, loKC = ma[i] - kc;
      if (upBB !== upBB || upKC !== upKC) continue;
      if (loBB > loKC && upBB < upKC) state[i] = 1;
      else if (loBB < loKC && upBB > upKC) state[i] = 0;
      else state[i] = -1;
    }
    return { val, state };
  }

  // Color de cada barra del histograma, igual que LazyBear:
  // 0 sube sobre cero, 1 cae sobre cero, 2 cae bajo cero, 3 sube bajo cero.
  function squeezePhase(val, i) {
    const v = val[i], p = i > 0 && val[i - 1] === val[i - 1] ? val[i - 1] : 0;
    if (v > 0) return v > p ? 0 : 1;
    return v < p ? 2 : 3;
  }

  // ADX con +DI y -DI.
  // mode 'wilder': ta.dmi de TradingView (todo con RMA).
  // mode 'sma':    "ADX and DI" de BeikabuOyaji (suma de Wilder y ADX = SMA del DX).
  function adx(h, l, c, opt) {
    const o = Object.assign({ len: 14, smooth: 14, mode: 'wilder' }, opt);
    const n = h.length;
    const tr = trueRange(h, l, c);
    const pdm = nan(n), mdm = nan(n);
    for (let i = 1; i < n; i++) {
      const up = h[i] - h[i - 1], down = l[i - 1] - l[i];
      pdm[i] = up > down && up > 0 ? up : 0;
      mdm[i] = down > up && down > 0 ? down : 0;
    }
    const plus = nan(n), minus = nan(n), dx = nan(n);

    if (o.mode === 'sma') {
      // _s: lo que hace falta para seguir desde la penúltima barra (adxLast)
      const S = { mode: 'sma', dx, st: new Float64Array(n), sp: new Float64Array(n), sm: new Float64Array(n) };
      let st = 0, sp = 0, sm = 0;
      for (let i = 1; i < n; i++) {
        st = st - st / o.len + tr[i];
        sp = sp - sp / o.len + pdm[i];
        sm = sm - sm / o.len + mdm[i];
        S.st[i] = st; S.sp[i] = sp; S.sm[i] = sm;
        if (st === 0) continue;
        plus[i] = (sp / st) * 100;
        minus[i] = (sm / st) * 100;
        const s = plus[i] + minus[i];
        if (s !== 0) dx[i] = (Math.abs(plus[i] - minus[i]) / s) * 100;
      }
      return { adx: sma(dx, o.smooth), plus, minus, _s: S };
    }

    const trur = rma(tr, o.len), sp = rma(pdm, o.len), sm = rma(mdm, o.len);
    let lastP = NaN, lastM = NaN; // fixnan
    for (let i = 0; i < n; i++) {
      const p = (100 * sp[i]) / trur[i], m = (100 * sm[i]) / trur[i];
      if (Number.isFinite(p)) lastP = p;
      if (Number.isFinite(m)) lastM = m;
      plus[i] = lastP; minus[i] = lastM;
      if (lastP !== lastP || lastM !== lastM) continue;
      const s = lastP + lastM;
      dx[i] = Math.abs(lastP - lastM) / (s === 0 ? 1 : s);
    }
    const ar = rma(dx, o.smooth), a = new Float64Array(n);
    for (let i = 0; i < n; i++) a[i] = ar[i] * 100;
    return { adx: a, plus, minus, _s: { mode: 'wilder', tr, pdm, mdm, trur, sp, sm, dx, ar } };
  }

  // ta.rsi: medias de Wilder de las subidas y de las bajadas.
  const rsiOf = (up, down) => (up !== up || down !== down ? NaN : down === 0 ? 100 : up === 0 ? 0 : 100 - 100 / (1 + up / down));
  function rsi(src, len) {
    const n = src.length, u = nan(n), d = nan(n), val = nan(n);
    for (let i = 1; i < n; i++) { const x = src[i] - src[i - 1]; u[i] = Math.max(x, 0); d[i] = Math.max(-x, 0); }
    const ru = rma(u, len), rd = rma(d, len);
    for (let i = 0; i < n; i++) val[i] = rsiOf(ru[i], rd[i]);
    return { val, _s: { u, d, ru, rd } };
  }

  // ta.macd: line = EMA rápida − EMA lenta; signal = EMA de esa resta; hist = la diferencia.
  function macd(src, opt) {
    const n = src.length, f = ema(src, opt.fast), s = ema(src, opt.slow), line = nan(n), hist = nan(n);
    for (let i = 0; i < n; i++) line[i] = f[i] - s[i];
    const signal = ema(line, opt.sig);
    for (let i = 0; i < n; i++) hist[i] = line[i] - signal[i];
    return { line, signal, hist, _s: { f, s } };
  }

  // ---------- Solo cambió la última barra (un tick en vivo) ----------
  // Todo lo de arriba es causal: el valor en i depende solo de las barras hasta i. Si solo cambió
  // la última vela, lo anterior queda igual y basta rehacer la última posición con las mismas
  // operaciones en el mismo orden: el resultado es idéntico al de recalcular toda la historia.
  // Corrigen en su lugar el resultado anterior y devuelven false cuando no pueden; entonces el
  // resultado quedó a medias y hay que recalcular todo.

  function smaLast(src, len, out) {
    const i = src.length - 1;
    if (out.length !== src.length) return false;
    if (i < len - 1) return true; // aún sin valor
    let s = 0;
    for (let j = i - len + 1; j <= i; j++) s += src[j];
    out[i] = s / len;
    return true;
  }

  function expAvgLast(src, alpha, out) {
    const i = src.length - 1;
    if (out.length !== src.length || i < 1 || out[i - 1] !== out[i - 1]) return false; // sin sembrar todavía
    const v = src[i];
    out[i] = v !== v ? NaN : alpha * v + (1 - alpha) * out[i - 1];
    return true;
  }
  const emaLast = (src, len, out) => expAvgLast(src, 2 / (len + 1), out);

  // Solo ventanas: se recalcula sobre la cola que alcanza a pesar en la última barra.
  function squeezeLast(h, l, c, opt, r) {
    const n = c.length;
    if (!r || r.val.length !== n) return false;
    const o = Object.assign({ bbLen: 20, kcLen: 20 }, opt);
    const w = Math.min(n, 2 * Math.max(o.bbLen, o.kcLen) + 2); // linreg de una resta de ventanas, y el TR mira la barra previa
    const s = squeeze(h.slice(n - w), l.slice(n - w), c.slice(n - w), opt);
    r.val[n - 1] = s.val[w - 1];
    r.state[n - 1] = s.state[w - 1];
    return true;
  }

  function adxLast(h, l, c, opt, r) {
    const o = Object.assign({ len: 14, smooth: 14, mode: 'wilder' }, opt);
    const n = h.length, i = n - 1, S = r && r._s;
    if (!S || S.mode !== o.mode || r.adx.length !== n || i < 1) return false;
    const tr = Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1]));
    const up = h[i] - h[i - 1], down = l[i - 1] - l[i];
    const pdm = up > down && up > 0 ? up : 0, mdm = down > up && down > 0 ? down : 0;

    if (o.mode === 'sma') {
      const st = S.st[i - 1] - S.st[i - 1] / o.len + tr;
      const sp = S.sp[i - 1] - S.sp[i - 1] / o.len + pdm;
      const sm = S.sm[i - 1] - S.sm[i - 1] / o.len + mdm;
      S.st[i] = st; S.sp[i] = sp; S.sm[i] = sm;
      r.plus[i] = r.minus[i] = S.dx[i] = NaN;
      if (st !== 0) {
        r.plus[i] = (sp / st) * 100;
        r.minus[i] = (sm / st) * 100;
        const s = r.plus[i] + r.minus[i];
        if (s !== 0) S.dx[i] = (Math.abs(r.plus[i] - r.minus[i]) / s) * 100;
      }
      return smaLast(S.dx, o.smooth, r.adx);
    }

    S.tr[i] = tr; S.pdm[i] = pdm; S.mdm[i] = mdm;
    const k = 1 / o.len;
    if (!expAvgLast(S.tr, k, S.trur) || !expAvgLast(S.pdm, k, S.sp) || !expAvgLast(S.mdm, k, S.sm)) return false;
    const p = (100 * S.sp[i]) / S.trur[i], m = (100 * S.sm[i]) / S.trur[i];
    const P = Number.isFinite(p) ? p : r.plus[i - 1], M = Number.isFinite(m) ? m : r.minus[i - 1]; // fixnan
    r.plus[i] = P; r.minus[i] = M;
    if (P !== P || M !== M) S.dx[i] = NaN;
    else { const s = P + M; S.dx[i] = Math.abs(P - M) / (s === 0 ? 1 : s); }
    if (!expAvgLast(S.dx, 1 / o.smooth, S.ar)) return false;
    r.adx[i] = S.ar[i] * 100;
    return true;
  }

  function rsiLast(src, len, r) {
    const i = src.length - 1, S = r && r._s;
    if (!S || r.val.length !== src.length || i < 1) return false;
    const x = src[i] - src[i - 1];
    S.u[i] = Math.max(x, 0); S.d[i] = Math.max(-x, 0);
    if (!expAvgLast(S.u, 1 / len, S.ru) || !expAvgLast(S.d, 1 / len, S.rd)) return false;
    r.val[i] = rsiOf(S.ru[i], S.rd[i]);
    return true;
  }

  function macdLast(src, opt, r) {
    const i = src.length - 1, S = r && r._s;
    if (!S || r.line.length !== src.length || !emaLast(src, opt.fast, S.f) || !emaLast(src, opt.slow, S.s)) return false;
    r.line[i] = S.f[i] - S.s[i];
    if (!emaLast(r.line, opt.sig, r.signal)) return false;
    r.hist[i] = r.line[i] - r.signal[i];
    return true;
  }

  const api = { sma, ema, rma, stdev, highest, lowest, linreg, trueRange, squeeze, squeezePhase, adx, rsi, macd, smaLast, emaLast, squeezeLast, adxLast, rsiLast, macdLast };
  root.Ind = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
