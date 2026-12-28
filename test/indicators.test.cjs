// node --test test/
const test = require('node:test');
const assert = require('node:assert/strict');
const Ind = require('../indicators.js');
const fx = require('./fixture.json');

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} vs ${b}`);
const K = fx.klines;
const H = K.map((r) => r[2]), L = K.map((r) => r[3]), C = K.map((r) => r[4]);

test('sma', () => {
  const r = Ind.sma([1, 2, 3, 4, 5], 3);
  assert.ok(Number.isNaN(r[0]) && Number.isNaN(r[1]));
  assert.deepEqual([...r.slice(2)], [2, 3, 4]);
});

test('ema y rma arrancan con la SMA', () => {
  const e = Ind.ema([1, 2, 3, 4, 5], 3);
  assert.ok(Number.isNaN(e[1]));
  assert.deepEqual([...e.slice(2)], [2, 3, 4]);
  const r = Ind.rma([1, 2, 3, 4, 5], 3);
  near(r[2], 2, 1e-12); near(r[3], 8 / 3, 1e-12); near(r[4], 31 / 9, 1e-12);
});

test('rma se salta los NaN iniciales', () => {
  const r = Ind.rma([NaN, 1, 2, 3, 4], 3);
  assert.ok(Number.isNaN(r[2]));
  near(r[3], 2, 1e-12); near(r[4], 8 / 3, 1e-12);
});

test('stdev poblacional', () => {
  near(Ind.stdev([2, 4, 4, 4, 5, 5, 7, 9], 8)[7], 2, 1e-12);
});

test('linreg', () => {
  const lin = Array.from({ length: 30 }, (_, i) => 3 * i + 7);
  const r = Ind.linreg(lin, 10);
  for (let i = 9; i < 30; i++) near(r[i], lin[i], 1e-9);
  near(Ind.linreg([1, 2, 4], 3)[2], 23 / 6, 1e-12);
});

test('true range', () => {
  const tr = Ind.trueRange([10, 12, 11], [8, 9, 5], [9, 11, 6]);
  assert.ok(Number.isNaN(tr[0]));
  assert.deepEqual([...tr.slice(1)], [3, 6]);
});

test('EMA 55 contra numpy', () => {
  const e = Ind.ema(C, 55);
  for (let i = 0; i < C.length; i++) {
    if (fx.ref.ema55[i] === null) assert.ok(Number.isNaN(e[i]));
    else near(e[i], fx.ref.ema55[i], 1e-6, `ema i=${i}`);
  }
});

test('Squeeze Momentum (LazyBear) contra numpy', () => {
  const { val, state } = Ind.squeeze(H, L, C, {});
  let cmp = 0;
  for (let i = 0; i < C.length; i++) {
    assert.equal(state[i], fx.ref.sqzState[i], `estado i=${i}`);
    if (fx.ref.sqzVal[i] === null) assert.ok(Number.isNaN(val[i]), `val i=${i} debía ser NaN`);
    else { near(val[i], fx.ref.sqzVal[i], 1e-6, `val i=${i}`); cmp++; }
  }
  assert.ok(cmp > 900);
});

test('Squeeze: sin el bug de LazyBear, BB usa su propio multiplicador', () => {
  const a = Ind.squeeze(H, L, C, { lazyBear: true });
  const b = Ind.squeeze(H, L, C, { lazyBear: false });
  const on = (s) => s.reduce((n, v) => n + (v === 1), 0);
  assert.ok(on(b.state) < on(a.state)); // bandas más anchas: menos compresión
  assert.deepEqual([...a.val.slice(-50)], [...b.val.slice(-50)]); // el momentum no depende de BB
});

test('fases de color del histograma', () => {
  const v = [NaN, 1, 2, 1, -1, -2, -1];
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((i) => Ind.squeezePhase(v, i)), [0, 0, 1, 2, 2, 3]);
});

test('ADX Wilder contra technicalindicators', () => {
  const r = Ind.adx(H, L, C, { len: 14, smooth: 14, mode: 'wilder' });
  // Las semillas difieren; tras el calentamiento deben coincidir.
  for (let i = 500; i < C.length; i++) {
    near(r.adx[i], fx.ref.adx[i], 1e-3, `adx i=${i}`);
    near(r.plus[i], fx.ref.pdi[i], 1e-3, `+DI i=${i}`);
    near(r.minus[i], fx.ref.mdi[i], 1e-3, `-DI i=${i}`);
  }
});

test('ADX and DI (SMA): mismos DI que Wilder y ADX = SMA del DX', () => {
  const w = Ind.adx(H, L, C, { mode: 'wilder' });
  const s = Ind.adx(H, L, C, { mode: 'sma' });
  const dx = Array.from(w.plus, (p, i) => (Math.abs(p - w.minus[i]) / (p + w.minus[i])) * 100);
  const ref = Ind.sma(dx, 14);
  for (let i = 500; i < C.length; i++) {
    near(s.plus[i], w.plus[i], 1e-6, `+DI i=${i}`);
    near(s.minus[i], w.minus[i], 1e-6, `-DI i=${i}`);
    near(s.adx[i], ref[i], 1e-6, `adx i=${i}`);
    assert.ok(s.adx[i] >= 0 && s.adx[i] <= 100);
  }
});

// Referencias escritas de otra manera: el RSI con la fórmula de Wilder (promedio anterior × (n − 1) + el
// nuevo, entre n) y el MACD con cada media sembrada y recorrida aparte.
test('RSI y MACD contra otra forma de calcularlos', () => {
  const n = 14, g = [], p = [];
  for (let i = 1; i < C.length; i++) { g.push(Math.max(0, C[i] - C[i - 1])); p.push(Math.max(0, C[i - 1] - C[i])); }
  let ag = g.slice(0, n).reduce((a, b) => a + b) / n, ap = p.slice(0, n).reduce((a, b) => a + b) / n;
  const r = Ind.rsi(C, n).val;
  assert.ok(Number.isNaN(r[n - 1]));
  near(r[n], 100 * ag / (ag + ap), 1e-9, 'RSI, el primero');
  for (let i = n; i < g.length; i++) { ag = (ag * (n - 1) + g[i]) / n; ap = (ap * (n - 1) + p[i]) / n; near(r[i + 1], 100 * ag / (ag + ap), 1e-8, `RSI i=${i + 1}`); }

  const media = (src, len) => { const out = []; let v = src.slice(0, len).reduce((a, b) => a + b) / len; out[len - 1] = v; for (let i = len; i < src.length; i++) { v += (src[i] - v) * 2 / (len + 1); out[i] = v; } return out; };
  const f = media(C, 12), s = media(C, 26), line = s.map((x, i) => f[i] - x), sig = media(line.slice(25), 9);
  const m = Ind.macd(C, { fast: 12, slow: 26, sig: 9 });
  assert.ok(Number.isNaN(m.line[24]) && Number.isNaN(m.signal[32]) && !Number.isNaN(m.signal[33]));
  for (let i = 33; i < C.length; i++) {
    near(m.line[i], line[i], 1e-7, `MACD i=${i}`); near(m.signal[i], sig[i - 25], 1e-7, `señal i=${i}`);
    near(m.hist[i], m.line[i] - m.signal[i], 1e-12, `histograma i=${i}`);
  }
  assert.equal(Ind.rsi([1, 2, 3, 4], 2).val[3], 100); assert.equal(Ind.rsi([4, 3, 2, 1], 2).val[3], 0); // solo sube, solo baja
});

test('costo de recalcular todo en 5000 velas', () => {
  const big = (a) => Array.from({ length: 5000 }, (_, i) => a[i % a.length]);
  const h = big(H), l = big(L), c = big(C);
  const t0 = performance.now();
  Ind.ema(c, 10); Ind.ema(c, 55); Ind.ema(c, 200);
  Ind.squeeze(h, l, c, {}); Ind.adx(h, l, c, {});
  const ms = performance.now() - t0;
  console.log(`  recálculo completo: ${ms.toFixed(1)} ms`);
  assert.ok(ms < 50);
});

// Un tick en vivo solo cambia la última vela: la actualización de la cola tiene que dar
// exactamente lo mismo que recalcular toda la historia (bit a bit, NaN incluidos).
test('actualizar solo la última vela = recalcular todo', () => {
  const same = (a, b, msg) => { for (let i = 0; i < a.length; i++) assert.ok(Object.is(a[i], b[i]), `${msg} i=${i}: ${a[i]} vs ${b[i]}`); };
  const SQZ = { bbLen: 20, bbMult: 2, kcLen: 20, kcMult: 1.5, useTR: true, lazyBear: true };
  const sizes = [...Array.from({ length: 70 }, (_, k) => k + 1), 150, 400, C.length];
  for (const n of sizes) {
    const h = H.slice(0, n), l = L.slice(0, n), c = C.slice(0, n);
    const r = {
      sma: Ind.sma(c, 20), ema: Ind.ema(c, 10), sqz: Ind.squeeze(h, l, c, SQZ),
      w: Ind.adx(h, l, c, { len: 14, smooth: 14, mode: 'wilder' }), s: Ind.adx(h, l, c, { len: 14, smooth: 14, mode: 'sma' }),
    };
    const M = { fast: 12, slow: 26, sig: 9 }, osc = { rsi: Ind.rsi(c, 14), macd: Ind.macd(c, M) };
    for (const f of [1.003, 0.996, 1]) { // la vela sube, baja y vuelve
      const i = n - 1;
      c[i] = C[i] * f; h[i] = Math.max(H[i], c[i]); l[i] = Math.min(L[i], c[i]);
      if (Ind.rsiLast(c, 14, osc.rsi)) same(osc.rsi.val, Ind.rsi(c, 14).val, `rsi n=${n}`); else assert.ok(n < 17, `rsi n=${n}`);
      if (Ind.macdLast(c, M, osc.macd)) { const q = Ind.macd(c, M); for (const k of ['line', 'signal', 'hist']) same(osc.macd[k], q[k], `macd ${k} n=${n}`); } else { assert.ok(n < 36, `macd n=${n}`); osc.macd = Ind.macd(c, M); }
      const ok = Ind.smaLast(c, 20, r.sma) && Ind.emaLast(c, 10, r.ema) && Ind.squeezeLast(h, l, c, SQZ, r.sqz)
        && Ind.adxLast(h, l, c, { len: 14, smooth: 14, mode: 'wilder' }, r.w) && Ind.adxLast(h, l, c, { len: 14, smooth: 14, mode: 'sma' }, r.s);
      if (!ok) { assert.ok(n < 30, `n=${n}: no pudo seguir desde la penúltima`); break; } // sin sembrar: el que llama recalcula
      same(r.sma, Ind.sma(c, 20), `sma n=${n}`);
      same(r.ema, Ind.ema(c, 10), `ema n=${n}`);
      const q = Ind.squeeze(h, l, c, SQZ);
      same(r.sqz.val, q.val, `sqz n=${n}`); same(r.sqz.state, q.state, `estado n=${n}`);
      for (const [k, mode] of [['w', 'wilder'], ['s', 'sma']]) {
        const a = Ind.adx(h, l, c, { len: 14, smooth: 14, mode });
        same(r[k].adx, a.adx, `adx ${mode} n=${n}`); same(r[k].plus, a.plus, `+DI ${mode} n=${n}`); same(r[k].minus, a.minus, `-DI ${mode} n=${n}`);
      }
    }
  }
});

test('costo de actualizar solo la última vela en 5000 velas', () => {
  const big = (a) => Array.from({ length: 5000 }, (_, i) => a[i % a.length]);
  const h = big(H), l = big(L), c = big(C);
  const r = [Ind.ema(c, 10), Ind.ema(c, 55), Ind.ema(c, 200), Ind.squeeze(h, l, c, {}), Ind.adx(h, l, c, {})];
  const t0 = performance.now();
  for (let k = 0; k < 100; k++) {
    Ind.emaLast(c, 10, r[0]); Ind.emaLast(c, 55, r[1]); Ind.emaLast(c, 200, r[2]);
    Ind.squeezeLast(h, l, c, {}, r[3]); Ind.adxLast(h, l, c, {}, r[4]);
  }
  console.log(`  solo la última vela: ${((performance.now() - t0) / 100).toFixed(3)} ms`);
});
