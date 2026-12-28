// Lo que muestra la gráfica: RSI y MACD en el panel de abajo, volumen, cuenta regresiva, colores,
// última vela, la posición que no ha entrado, y el teléfono apaisado. Con Binance de mentira
// (falso.mjs). Deja capturas gr-*.png.  node test/ui/grafica.mjs
import { createRequire } from 'node:module';
import { launch, ok, done, J, MOUSE } from './cdp.mjs';
import { falso, guardado, precio } from './falso.mjs';

const Ind = createRequire(import.meta.url)('../../indicators.js');
const uno = (s, iv, mas) => ({ v: 2, side: true, tabs: [{ s, iv }], tab: 0, ...mas });
const near = (a, b, e) => Math.abs(a - b) <= e;
const ready = async (b) => { for (let i = 0; i < 80 && await b.eval(`typeof velas === 'object' && velas.data.ms.length > 500 && red.socks.length > 0`) !== true; i++) await b.sleep(100); await b.sleep(200); };
const open = async (port, cfg, red, extra = {}) => { const b = await launch(undefined, { port, args: MOUSE, preload: falso(red) + ';' + guardado(cfg), ...extra }); await ready(b); return b; };
const poner = (b, k, v) => b.eval(`(() => { const f = document.querySelector('#cfg [data-k="${k}"]'); if (f.type === 'checkbox') f.checked = ${J(v)}; else f.value = ${J(v)}; f.dispatchEvent(new Event('input', { bubbles: true })); return new Promise((r) => setTimeout(r, 350)); })()`);
const leg = (b, i) => b.eval(`[...document.querySelectorAll('.legend')[${i}].children].filter((e) => !e.hidden && e.textContent).map((e) => e.textContent).join(' | ')`);

async function panel() {
  const b = await open(9620, uno('BTCUSDT', '4h'), {});
  try {
    ok('de fábrica, abajo van Squeeze y ADX, como siempre', /^Squeeze Momentum .*ADX 14\/14/.test(await leg(b, 1)), await leg(b, 1));
    const D = await b.eval(`({ c: velas.data.c, v: velas.data.v })`), n = D.c.length - 1, fmt = (x, p) => x.toLocaleString('en-US', { minimumFractionDigits: p, maximumFractionDigits: p });
    await b.click('#cfgBtn'); await poner(b, 'osc', 'rsi');
    let v = Ind.rsi(D.c, 14).val[n];
    ok('RSI: valor en la leyenda, escala de 0 a 100', (await leg(b, 1)).startsWith(`RSI 14 | ${fmt(v, 2)}`), await leg(b, 1));
    const R = await b.eval(`(() => { const r = velas.chart.priceScale('right', 1).getVisibleRange(), vis = (s) => velas.series[s].options().visible, d = (s) => velas.series[s].data().length; return { from: r.from, to: r.to, vis: [vis('sqz'), vis('adx'), vis('rsi'), vis('macd')], n: [d('sqz'), d('adx'), d('rsi') > 900], campos: [...document.querySelectorAll('#cfg [data-osc]')].map((e) => e.dataset.osc + (e.hidden ? '' : '*')).join(), ojo: indBtn.title }; })()`);
    ok('   solo se ve el RSI, y las demás series quedan vacías', J(R.vis) === '[false,false,true,false]' && J(R.n) === '[0,0,true]' && R.from <= 0 && R.to >= 100, J(R));
    ok('   con sus ajustes, y el ojo lo nombra', R.campos === 'rsi*,macd,sqz' && R.ojo === 'Ocultar RSI', J(R));
    await b.shot('gr-rsi');
    await b.eval(`red.tick(red.vela('BTCUSDT', '4h', velas.data.ms[${n}], Date.now() + 9e5))`); await b.sleep(350);
    const c2 = await b.eval(`velas.data.c`); v = Ind.rsi(c2, 14).val[n];
    ok('   un mensaje en vivo mueve su valor', c2[n] !== D.c[n] && (await leg(b, 1)).startsWith(`RSI 14 | ${fmt(v, 2)}`), await leg(b, 1));
    await poner(b, 'osc', 'macd');
    const m = Ind.macd(c2, { fast: 12, slow: 26, sig: 9 }), L = (await leg(b, 1)).split(' | ');
    ok('MACD: línea, señal e histograma', L[0] === 'MACD 12/26/9' && [m.line, m.signal, m.hist].every((a, k) => near(+L[k + 1].replace(/,/g, ''), a[n], 0.51)), J([L, m.line[n], m.signal[n], m.hist[n]]));
    await b.shot('gr-macd');
    // Una escala movida a mano es de lo que se veía: al cambiar de indicador vuelve en automático.
    const escala = () => b.eval(`(() => { const r = velas.chart.priceScale('right', 1).getVisibleRange(); return [r.from, r.to, velas.chart.priceScale('right', 1).options().autoScale]; })()`);
    await b.eval(`velas.chart.priceScale('right', 1).setVisibleRange({ from: 5000, to: 6000 })`); await b.sleep(100); const e1 = await escala(); await poner(b, 'osc', 'sqz'); const e2 = await escala();
    ok('   una escala movida a mano no se queda al cambiar de indicador', e1[0] >= 4000 && e2[2] && e2[1] < 200, J([e1, e2]));
    await b.eval(`velas.chart.priceScale('right', 1).setVisibleRange({ from: 20, to: 30 })`); await b.eval(`velas.tabs.open('ETHUSDT')`); await b.sleep(400); await poner(b, 'osc', 'macd'); await b.eval(`velas.tabs.show(0)`); await b.sleep(400); const e3 = await escala();
    ok('   ni al volver de otra pestaña donde se cambió', e3[2], J(e3)); await b.eval(`velas.tabs.close(1)`); await b.sleep(100);
    await b.click('#indBtn'); await b.sleep(150);
    ok('   el ojo lo oculta y lo devuelve', await b.eval(`velas.chart.panes().length === 1 && indBtn.title === 'Mostrar MACD'`) && (await b.click('#indBtn'), await b.sleep(150), await b.eval(`velas.chart.panes().length === 2 && velas.series.macd.options().visible`)));
    await b.eval(`velas.tabs.open('ETHUSDT')`); await b.sleep(500); await b.eval(`velas.tabs.show(0)`); await b.sleep(400);
    ok('   sigue al cambiar de pestaña', (await leg(b, 1)).startsWith('MACD') && await b.eval(`velas.series.macd.data().length > 900`));
    await b.send('Page.reload'); await ready(b);
    ok('   y al recargar', (await leg(b, 1)).startsWith('MACD'), await leg(b, 1));
    await b.eval(`velas.undo()`); // nada que deshacer tras recargar: no rompe

    // ---- volumen ----
    const V = D.v, avg = V.slice(n - 21, n - 1).reduce((a, x) => a + x) / 20;
    let t = await leg(b, 0);
    ok('el volumen de la vela en curso, sin compararla', /Vol [\d.]+K?( |$)/.test(t) && !/×/.test(t), t);
    const x = await b.eval(`(() => { const r = velas.chart.panes()[0].getHTMLElement().cells[1].getBoundingClientRect(); return { x: r.left + velas.chart.timeScale().logicalToCoordinate(${n - 1}), y: r.top + 200 }; })()`);
    await b.mouse('mouseMoved', x.x, x.y); await b.sleep(150); t = await leg(b, 0);
    ok('   de una cerrada, cuántas veces su promedio de 20', t.includes(`×${(V[n - 1] / avg).toFixed(1)}`), `${t} · ${V[n - 1] / avg}`);
    await b.mouse('mouseMoved', 5, 5);

    // ---- colores ----
    await b.click('#cfgBtn'); await poner(b, 'look', 'cvd');
    let o = await b.eval(`(() => { const q = velas.series.candle.options(); return { up: q.upColor, down: q.downColor, css: getComputedStyle(document.documentElement).getPropertyValue('--up'), ico: getComputedStyle(document.querySelector('#tools svg .up')).stroke }; })()`);
    ok('azul y naranja: velas, textos e íconos', o.up === '#56b4e9' && o.down === '#e8702a' && o.css === '#56b4e9' && o.ico === 'rgb(86, 180, 233)', J(o));
    await poner(b, 'hollow', true);
    o = await b.eval(`(() => { const q = velas.series.candle.options(), D = velas.data, n = D.c.length - 1; return { up: q.upColor, borde: q.borderVisible && q.borderUpColor, et: q.priceLineColor, debe: D.c[n] >= D.o[n] ? '#56b4e9' : '#e8702a' }; })()`);
    ok('   velas huecas: con borde, y la etiqueta del precio conserva su color', /, 0\)$/.test(o.up) && o.borde === '#56b4e9' && o.et === o.debe, J(o));
    await b.click('#cfgBtn'); await b.shot('gr-azul');
    await b.send('Page.reload'); await ready(b);
    ok('   quedan al recargar', await b.eval(`velas.series.candle.options().downColor`) === '#e8702a' && await b.eval(`velas.series.candle.options().borderVisible`));

    // ---- última vela ----
    const ver = () => b.eval(`(() => { const r = velas.chart.timeScale().getVisibleLogicalRange(); return { from: r.from, to: r.to, btn: !lastBtn.hidden, n: velas.data.t.length }; })()`);
    ok('en la última vela no sale el botón »', !(await ver()).btn);
    await b.eval(`velas.chart.timeScale().setVisibleLogicalRange({ from: 500, to: 620 })`); await b.sleep(150);
    let r = await ver(); const q = await b.box('#lastBtn'), hit = await b.eval(`(() => { const e = lastBtn.getBoundingClientRect(); return document.elementFromPoint(e.left + 18, e.top + 18).id; })()`);
    ok('al ir atrás en la historia, sale y se puede tocar', r.btn && hit === 'lastBtn' && q.w === 36, J([r, hit]));
    await b.shot('gr-atras');
    await b.click('#lastBtn'); r = await ver();
    ok('   lleva a la última vela con el mismo zoom', !r.btn && near(r.to - r.from, 120, 0.01) && r.to > r.n && r.to < r.n + 10, J(r));
    await b.eval(`velas.chart.timeScale().setVisibleLogicalRange({ from: 500, to: 620 })`); await b.key('End', 'End', 35); r = await ver();
    ok('   la tecla Fin también', !r.btn && near(r.to - r.from, 120, 0.01), J(r));
    ok('sin errores', !b.errors().length, J(b.errors()));
  } finally { await b.close(); }
}

async function cuenta() { // 28 de diciembre de 2026, 15:30:40 UTC
  const b = await open(9621, uno('BTCUSDT', '1h'), { ahora: Date.UTC(2026, 11, 28, 15, 30, 40) });
  const seg = (t) => t.split(':').reduce((a, x) => a * 60 + +x, 0), son = () => b.eval(`velas.closesIn() + '|' + new Date(Date.now()).toISOString().slice(11, 19)`);
  try {
    let [t, h] = (await son()).split('|');
    ok('cuánto falta para que cierre la vela de 1h', near(seg(t) + seg(h), 16 * 3600, 1) && /^29:\d\d$/.test(t), `${t} a las ${h}`);
    await b.shot('gr-cuenta', { x: 900, y: 40, width: 500, height: 500 });
    await b.eval(`document.querySelector('#ivs [data-iv="1d"]').click()`); await b.sleep(400);
    ok('   en 1D, con horas', /^8:29:\d\d$/.test(await b.eval(`velas.closesIn()`)), await b.eval(`velas.closesIn()`));
    await b.eval(`document.querySelector('#ivs [data-iv="1w"]').click()`); await b.sleep(400);
    ok('   en 1S, con días', await b.eval(`velas.closesIn()`) === '6d 08h', await b.eval(`velas.closesIn()`));
    await b.eval(`document.querySelector('#ivs [data-iv="1h"]').click()`); await b.sleep(400);
    await b.eval(`red.tick(red.vela('BTCUSDT', '1h', velas.data.ms[velas.data.ms.length - 1], Date.now()), false, Date.now() + 600000)`);
    ok('   con el reloj del equipo atrasado 10 minutos, manda la hora de Binance', /^19:\d\d$/.test(await b.eval(`velas.closesIn()`)), await b.eval(`velas.closesIn()`));
    await b.eval(`velas.tabs.open('$AAPL')`); await b.sleep(500);
    ok('   en la bolsa no sale', await b.eval(`velas.closesIn()`) === '');
    ok('   sin errores', !b.errors().length, J(b.errors()));
  } finally { await b.close(); }
}

async function posicion() { // las velas se escriben a mano sobre lo cargado, para cada caso
  const b = await open(9622, uno('BTCUSDT', '4h', { draws: { BTCUSDT: [] } }), {});
  // V = velas [o, h, l, c] desde la vela en que se pone la posición; larga con entrada 100, objetivo 110, stop 95 (o corta: 100, 90, 105)
  const caso = (V, k = 'long', fin = 0, mas = 0) => b.eval(`(() => { const D = velas.data, n = D.ms.length, V = ${J(V)}, i0 = n - V.length - ${fin};
    for (let i = 0; i < n; i++) { D.o[i] = D.h[i] = D.l[i] = D.c[i] = V[0][0]; }
    V.forEach((r, k) => { [D.o[i0 + k], D.h[i0 + k], D.l[i0 + k], D.c[i0 + k]] = r; }); for (let i = i0 + V.length; i < n; i++) D.o[i] = D.h[i] = D.l[i] = D.c[i] = V[V.length - 1][3];
    const T = D.ms, L = ${k === 'long'}, d = { k: '${k}', t1: T[i0] / 1000 + ${mas}, p1: 100, t2: ${fin ? `T[i0 + V.length - 1] / 1000` : `velas.future(5) / 1000`}, p2: L ? 110 : 90, sl: L ? 95 : 105, acct: 1000, risk: 1 };
    velas.series.candle.setData(D.t.map((time, i) => ({ time, open: D.o[i], high: D.h[i], low: D.l[i], close: D.c[i] })));
    velas.chart.timeScale().setVisibleLogicalRange({ from: n - 60, to: n + 10 });
    return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => { const g = velas.draw.geom(d); r(g ? g.boxes[2].lines[2] || null : 'sin geometría'); }))); })()`);
  try {
    const es = async (name, want, ...a) => { const got = await caso(...a); ok(name, String(got).startsWith(want), got); };
    await es('la entrada queda lejos y el precio nunca llega: sin entrar', 'Sin entrar todavía', [[105, 106, 104, 105], [105, 112, 104, 111], [111, 112, 104, 106]]);
    await es('   si la posición ya terminó, «no entró»', 'No entró', [[105, 106, 104, 105], [105, 112, 104, 111], [111, 112, 104, 106]], 'long', 3);
    await es('puesta donde está el precio: igual que siempre', 'Objetivo alcanzado', [[100, 101, 99, 100], [100, 104, 99, 103], [103, 111, 102, 110]]);
    await es('   y el stop', 'Stop tocado', [[100, 101, 99, 100], [100, 104, 94, 103]]);
    await es('entra dos velas después y luego llega al objetivo', 'Objetivo alcanzado', [[105, 106, 104, 105], [105, 112, 104, 104], [104, 105, 99, 101], [101, 111, 100, 109]]);
    await es('la vela en que entra baja hasta el stop: tocado', 'Stop tocado', [[105, 106, 104, 105], [105, 106, 94, 97]]);
    await es('   pero un máximo de antes de entrar no es el objetivo', 'Abierta', [[105, 106, 104, 105], [105, 112, 99, 101]]);
    await es('   salvo que cierre más allá', 'Objetivo alcanzado', [[105, 106, 104, 105], [105, 112, 99, 111]]);
    await es('un hueco que salta la entrada también entra', 'Abierta', [[105, 106, 104, 105], [98, 99, 97, 98]]);
    await es('la vela en que entra toca objetivo y stop: no se sabe cuál fue primero', 'Objetivo y stop en la misma vela', [[105, 106, 104, 105], [105, 112, 94, 97]]);
    await es('   viniendo de abajo, igual', 'Objetivo y stop en la misma vela', [[96, 97, 95.5, 96], [96, 111, 94, 109]]);
    await es('un hueco que abre justo en la entrada: toda la vela cuenta', 'Objetivo alcanzado', [[105, 106, 104, 105], [100, 112, 99, 104]]);
    await es('corta: la vela en que entra toca los dos', 'Objetivo y stop en la misma vela', [[95, 96, 94, 95], [95, 106, 88, 103]], 'short');
    // Puesta a mitad de una vela (se dibujó en otra temporalidad): esa vela pudo pasar por la entrada antes.
    const aMedias = (V, mas) => caso(V, 'long', 0, mas);
    ok('puesta a mitad de una vela: lo que no se sabe no se dice', await aMedias([[99, 106, 98, 105], [105, 112, 104, 111]], 3600) === null, await aMedias([[99, 106, 98, 105], [105, 112, 104, 111]], 3600));
    ok('   y lo que resulta igual de las dos maneras, sí', /^Objetivo alcanzado/.test(await aMedias([[99, 106, 98, 105], [105, 112, 99, 111]], 3600)), await aMedias([[99, 106, 98, 105], [105, 112, 99, 111]], 3600));
    ok('empieza antes de la historia cargada: tampoco se afirma nada', await aMedias([[105, 106, 104, 105], [105, 112, 104, 111]], -86400 * 400) === null);
    await es('corta: sin entrar', 'Sin entrar todavía', [[95, 96, 94, 95], [95, 97, 89, 90]], 'short');
    await es('   entra subiendo y baja al objetivo', 'Objetivo alcanzado', [[95, 96, 94, 95], [95, 101, 94, 99], [99, 100, 89, 91]], 'short');
    ok('sin errores', !b.errors().length, J(b.errors()));
  } finally { await b.close(); }
}

async function apaisado(w, h, lang, port) {
  const b = await open(port, uno('BTCUSDT', '4h', { side: false, draws: { BTCUSDT: [{ k: 'hline', t1: 1, p1: Math.round(precio('BTCUSDT', Date.now())), t2: 1, p2: Math.round(precio('BTCUSDT', Date.now())), color: '#4aa3ff', w: 1, lab: true }] } }), {}, { phone: { w, h, dpr: 2 }, args: [], lang });
  try {
    for (const sel of [false, true]) {
      if (sel) { const y = await b.eval(`(() => { const r = velas.chart.panes()[0].getHTMLElement().cells[1].getBoundingClientRect(); return r.top + velas.draw.geom(velas.draw.list[0]).y1; })()`); await b.tap({ x: w * 0.6, y }); }
      const bad = await b.eval(`[...document.querySelectorAll('#tabs button, #bar button, #bar select, #tools button, #indBtn')].filter((e) => { const r = e.getBoundingClientRect(); if (!r.width || e.closest('#ivs')) return false; const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.right > innerWidth + 0.5 || !at || !(e === at || e.contains(at)); }).map((e) => e.id || e.dataset.tool)`);
      const bar = await b.eval(`({ sw: bar.scrollWidth, cw: bar.clientWidth, leg: Math.round(document.querySelector('.legend.ind').getBoundingClientRect().left - indBtn.getBoundingClientRect().right), sel: !drawDel.hidden })`);
      ok(`apaisado ${w}x${h} (${lang})${sel ? ', con un dibujo elegido' : ''}: cada botón se puede tocar y la barra cabe`, !bad.length && bar.sw <= bar.cw && bar.leg >= 0 && bar.sel === sel, J([bad, bar]));
    }
    await b.shot(`gr-apaisado-${w}-${lang}`);
    if (w === 800) { // y en vertical, con BTC: la leyenda ocupa varios renglones
      for (const alto of [w, 640]) { // y en una pantalla baja, la paleta alcanza el ojo
      await b.metrics(h, alto, 2, true); await b.sleep(400);
      const v = await b.eval(`({ ojo: (() => { const r = indBtn.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e && indBtn.contains(e); })(), junto: Math.round(document.querySelector('.legend.ind').getBoundingClientRect().left - indBtn.getBoundingClientRect().right), leg: document.querySelector('.legend').getBoundingClientRect().bottom, tools: tools.getBoundingClientRect().top, fin: tools.getBoundingClientRect().bottom, eje: velas.chart.panes()[0].getHTMLElement().getBoundingClientRect().bottom })`);
      ok(`   en vertical ${h}x${alto} (${lang}), las herramientas no tapan la leyenda ni el ojo`, v.tools >= v.leg && v.ojo && v.junto >= 0 && (alto < 700 || v.fin < v.eje), J(v));
      }
    }
  } finally { await b.close(); }
}

const r = await Promise.allSettled([panel(), cuenta(), posicion()]);
r.push(...await Promise.allSettled([apaisado(800, 360, 'es', 9623), apaisado(800, 360, 'en-US', 9624), apaisado(915, 412, 'es', 9625)]));
for (const x of r) if (x.status === 'rejected') ok('la prueba terminó', false, x.reason.stack);
done();
